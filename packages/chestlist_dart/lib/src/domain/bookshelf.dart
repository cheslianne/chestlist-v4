library;

import 'dates.dart';
import 'js_compat.dart';

/// Monthly photo books (ADR-017): at most five small WebP photos a day.

const int maxPhotosPerDay = 5;
const int maxMemoryPhotoBytes = 512000;

const List<String> spinePatterns = <String>[
  'linen',
  'stripes',
  'dots',
  'ribbon',
];
const List<String> frameStyles = <String>[
  'instant_print',
  'postage_stamp',
  'clean_minimal',
];
const List<String> _spineColors = <String>[
  '#B85D43',
  '#2C5E5A',
  '#7D4E57',
  '#C26D1F',
  '#526E3C',
  '#4A322D',
  '#A8445E',
  '#3D5A80',
];

String defaultBookTitle(int year, int month) =>
    '${monthNames[month.clamp(1, 12) - 1]} $year';

String defaultSpineColor(int month) =>
    _spineColors[month < 1 ? 0 : (month - 1) % _spineColors.length];

/// Why a photo is refused, or null when it is fine.
({int status, String code, String message})? checkMemoryPhoto({
  required String mimeType,
  required num byteSize,
  required int photosThatDay,
  required num width,
  required num height,
}) {
  if (photosThatDay >= maxPhotosPerDay) {
    return (
      status: 409,
      code: 'DAILY_PHOTO_LIMIT_REACHED',
      message:
          'Each day holds up to $maxPhotosPerDay photos so your monthly book stays light and fast.',
    );
  }
  if (mimeType.toLowerCase() != 'image/webp') {
    return (
      status: 400,
      code: 'INVALID_PHOTO_FORMAT',
      message: 'Photos must be compressed to WebP before uploading.',
    );
  }
  if (byteSize <= 0 || byteSize > maxMemoryPhotoBytes) {
    return (
      status: 413,
      code: 'PHOTO_TOO_LARGE',
      message: 'Compressed photo exceeds the 500 KB limit. Try a smaller crop.',
    );
  }
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) {
    return (
      status: 400,
      code: 'INVALID_PHOTO_DIMENSIONS',
      message: 'Photo dimensions look invalid. Please pick another image.',
    );
  }
  return null;
}

/// Where a photo and its small copy are stored: always in the person's folder.
({String storageKey, String thumbKey}) memoryPhotoKeys(
  String userId,
  int year,
  int month,
  String photoId,
) {
  final start = '$userId/$year-${pad2(month)}/$photoId';
  return (storageKey: '$start.webp', thumbKey: '${start}_thumb.webp');
}
