import 'package:chestlist_dart/chestlist_dart.dart';

import '../data/extras_store.dart';
import '../data/photos.dart';
import '../http/api.dart';
import '../http/json.dart';
import '../http/schema.dart';
import '../security/crypto.dart';

const ApiError _noAchievement =
    ApiError(404, 'NOT_FOUND', 'That achievement was not found.');
const ApiError _noCraving =
    ApiError(404, 'NOT_FOUND', 'That craving was not found.');
const Json _deleted = <String, Object?>{'deleted': true};

const Refusal _badAchievement = (
  code: 'INVALID_ACHIEVEMENT',
  message: 'Please add a title and a date that is not in the future.',
);
const Refusal _badCraving = (
  code: 'INVALID_CRAVING',
  message: 'Please add what you want and its price.',
);
const Refusal _badLetter = (
  code: 'INVALID_LETTER',
  message: 'Write something (up to $maxLetterLength characters).',
);

/// One WebP of at most 500 KB, like the other photos (ADR-063).
final Rule photoUploadRule = Fields(const <String, Rule>{
  'mimeType': OneOf(<String>['image/webp']),
  'byteSize': Number(whole: true, above: 0, max: 524288),
});
final Rule photoSavedRule = Fields(const <String, Rule>{
  'storageKey': Text(min: 10, max: 200),
});

final Rule _achievement = Fields(<String, Rule>{
  'title': const Text(trim: true, min: 1, max: maxAchievementTitle),
  'kind': const OneOf(achievementKinds).orElse('milestone'),
  'achievedOn': dateText(),
  'proofUrl': const Text(max: maxProofUrl).nullish,
  'note': const Text(max: maxAchievementNote).orElse(''),
});
final Rule _craving = Fields(<String, Rule>{
  'item': const Text(trim: true, min: 1, max: maxCravingItem),
  'price': const Number(min: 0, max: maxCravingPrice),
  'wantedOn': dateText().optional,
});

ExtrasStore extrasStore(Call c) => ExtrasStore(
      c.serverDb,
      c.userId,
      c.now,
      c.config,
      photos: Photos(c.db),
    );

/// Achievements, cravings (ADR-031) and letters to future me (ADR-032).
void addExtrasRoutes(ApiRoutes routes) {
  _addAchievements(routes);
  _addCravings(routes);
  _addLetters(routes);
}

ApiError _refuse(Refusal refusal) =>
    ApiError(400, refusal.code, refusal.message!);

void _addAchievements(ApiRoutes routes) {
  Json checked(Call c) {
    if (c.body.text('achievedOn').compareTo(c.today) > 0) {
      throw _refuse(_badAchievement);
    }
    final proofUrl = normalizeProofUrl(c.body.textOrNull('proofUrl'));
    if (proofUrl == 'invalid') {
      throw const ApiError(
        400,
        'INVALID_PROOF_URL',
        'The proof link must start with https://',
      );
    }
    return <String, Object?>{
      ...c.body,
      'proofUrl': proofUrl,
      'note': c.body.text('note').trim(),
    };
  }

  const saveFailed = ApiError(
      500, 'ACHIEVEMENT_SAVE_ERROR', 'Could not save that achievement.');

  routes
    ..get(
      '/achievements',
      (c) async => ok(<String, Object?>{
        'achievements': await extrasStore(c).achievements(),
      }),
      fail: const ApiError(
          500, 'ACHIEVEMENTS_LOAD_ERROR', 'Could not load your achievements.'),
    )
    ..post(
      '/achievements',
      (c) async => ok(
        <String, Object?>{
          'achievement': await extrasStore(c).addAchievement(checked(c)),
        },
        status: 201,
      ),
      body: _achievement,
      invalid: _badAchievement,
      fail: saveFailed,
    )
    ..put(
      '/achievements/<id>',
      (c) async => ok(<String, Object?>{
        'achievement':
            await extrasStore(c).changeAchievement(c.param('id'), checked(c)) ??
                (throw _noAchievement),
      }),
      body: _achievement,
      invalid: _badAchievement,
      fail: saveFailed,
    )
    ..delete(
      '/achievements/<id>',
      (c) async => await extrasStore(c).deleteAchievement(c.param('id'))
          ? ok(_deleted)
          : throw _noAchievement,
      fail: const ApiError(500, 'ACHIEVEMENT_DELETE_ERROR',
          'Could not remove that achievement.'),
    )
    ..post(
      '/achievements/<id>/photo/upload-url',
      (c) async {
        final key =
            '${c.userId}/achievements/${c.param('id')}-${newUuid()}.webp';
        return ok(
          <String, Object?>{
            'storageKey': key,
            'mode': 'signed_url',
            'uploadUrl': await Photos(c.db).uploadLink(key),
          },
          status: 201,
        );
      },
      body: photoUploadRule,
      invalid: (
        code: 'INVALID_PROOF_PHOTO',
        message: 'Use a WebP photo under 500 KB.',
      ),
      fail: const ApiError(
          500, 'PROOF_UPLOAD_ERROR', 'Could not start the upload. Try again.'),
    )
    ..put(
      '/achievements/<id>/photo',
      (c) async {
        final id = c.param('id');
        final key = c.body.text('storageKey');
        if (!isPhotoOf(c.userId, 'achievements', id, key)) {
          throw const ApiError(
            403,
            'INVALID_STORAGE_SCOPE',
            'Storage path does not match your private account folder.',
          );
        }
        final store = extrasStore(c);
        if (!await store.photos.isUploaded(key)) {
          throw const ApiError(
            400,
            'PROOF_PHOTO_MISSING',
            'The photo did not finish uploading. Try again.',
          );
        }
        return ok(<String, Object?>{
          'achievement':
              await store.setProofPhoto(id, key) ?? (throw _noAchievement),
        });
      },
      body: photoSavedRule,
      invalid: (
        code: 'INVALID_PROOF_PHOTO',
        message: 'The photo details are incomplete.',
      ),
      fail:
          const ApiError(500, 'PROOF_PHOTO_ERROR', 'Could not save the photo.'),
    )
    ..delete(
      '/achievements/<id>/photo',
      (c) async => ok(<String, Object?>{
        'achievement':
            await extrasStore(c).setProofPhoto(c.param('id'), null) ??
                (throw _noAchievement),
      }),
      fail: const ApiError(
          500, 'PROOF_PHOTO_ERROR', 'Could not remove the photo.'),
    );
}

void _addCravings(ApiRoutes routes) {
  routes
    ..get(
      '/cravings',
      (c) async {
        final year = _year(c.query('year') ?? c.today.substring(0, 4)) ??
            (throw const ApiError(400, 'INVALID_YEAR', 'Invalid year.'));
        final cravings = await extrasStore(c).cravings();
        return ok(<String, Object?>{
          'cravings': <Json>[
            for (final craving in cravings)
              if (craving.text('wantedOn').startsWith('$year-') ||
                  craving['status'] == 'waiting')
                craving,
          ],
          'totals': computeCravingTotals(cravings, year),
        });
      },
      fail: const ApiError(
          500, 'CRAVINGS_LOAD_ERROR', 'Could not load your cravings.'),
    )
    ..post(
      '/cravings',
      (c) async {
        final wantedOn = c.body.textOrNull('wantedOn') ?? c.today;
        if (wantedOn.compareTo(c.today) > 0) throw _refuse(_badCraving);
        final centavos = jsRound(c.body.numOrNull('price')! * 100);
        return ok(
          <String, Object?>{
            'craving': await extrasStore(c)
                .addCraving(c.body.text('item'), centavos / 100, wantedOn),
          },
          status: 201,
        );
      },
      body: _craving,
      invalid: _badCraving,
      fail: const ApiError(
          500, 'CRAVING_SAVE_ERROR', 'Could not save that craving.'),
    )
    ..put(
      '/cravings/<id>/decision',
      (c) async {
        final status = c.body.text('status');
        return ok(<String, Object?>{
          'craving': await extrasStore(c).decideCraving(
                c.param('id'),
                status,
                status == 'waiting' ? null : c.today,
              ) ??
              (throw _noCraving),
        });
      },
      body: Fields(const <String, Rule>{
        'status': OneOf(<String>['waiting', 'bought', 'resisted']),
      }),
      invalid: (
        code: 'INVALID_DECISION',
        message: 'Choose bought, resisted or waiting.',
      ),
      fail: const ApiError(
          500, 'CRAVING_SAVE_ERROR', 'Could not update that craving.'),
    )
    ..delete(
      '/cravings/<id>',
      (c) async => await extrasStore(c).deleteCraving(c.param('id'))
          ? ok(_deleted)
          : throw _noCraving,
      fail: const ApiError(
          500, 'CRAVING_DELETE_ERROR', 'Could not remove that craving.'),
    );
}

int? _year(String raw) {
  final year = jsNumber(raw);
  return year >= 2020 && year <= 2100 && year == year.truncateToDouble()
      ? year.toInt()
      : null;
}

void _addLetters(ApiRoutes routes) {
  routes
    ..get(
      '/letters/<year>',
      (c) async {
        final year = _year(c.param('year')) ??
            (throw const ApiError(400, 'INVALID_YEAR', 'Invalid year.'));
        final letter = (await extrasStore(c).letters(year: year)).firstOrNull;
        final opensOn = letter?.opensOn ?? letterOpensOn(year);
        final isOpen = c.today.compareTo(opensOn) >= 0;
        // The words of a sealed letter never leave the server.
        final body = isOpen ? letter?.body : null;
        return ok(<String, Object?>{
          'year': year,
          'written': letter != null,
          'writtenOn': letter?.writtenOn,
          'opensOn': opensOn,
          'isOpen': isOpen,
          'body': body,
          'wordCount': body == null ? null : countWords(body),
        });
      },
      fail: const ApiError(
          500, 'LETTER_LOAD_ERROR', 'Could not load your letter.'),
    )
    ..put(
      '/letters/<year>',
      (c) async {
        final year = _year(c.param('year')) ?? (throw _refuse(_badLetter));
        if (!canWriteLetterFor(year, c.today)) {
          throw ApiError(
            409,
            'LETTER_LOCKED',
            "The $year letter can't be written now. Letters are written during "
                'their year and open on December 1.',
          );
        }
        final opensOn = letterOpensOn(year);
        await extrasStore(c).saveLetter((
          year: year,
          body: c.body.text('body'),
          writtenOn: c.today,
          opensOn: opensOn,
        ));
        return ok(<String, Object?>{
          'year': year,
          'written': true,
          'writtenOn': c.today,
          'opensOn': opensOn,
          'isOpen': false,
          'body': null,
          'wordCount': null,
        });
      },
      body: Fields(const <String, Rule>{
        'body': Text(trim: true, min: 1, max: maxLetterLength),
      }),
      invalid: _badLetter,
      fail: const ApiError(500, 'LETTER_SAVE_ERROR',
          'Could not seal your letter. Please try again.'),
    );
}
