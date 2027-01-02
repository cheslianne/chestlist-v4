import 'package:chestlist_dart/chestlist_dart.dart';

/// Request body rules. They accept, change and describe values the way the Zod
/// schemas in apps/api do, including the wording of each message.

class Issue {
  const Issue(this.path, this.message);

  final List<String> path;
  final String message;

  Json toJson() => <String, Object?>{'path': path, 'message': message};
}

/// A key that was not sent, which is different from one sent as null.
const Object absent = _Absent();

class _Absent {
  const _Absent();
}

String _typeName(Object? value) => switch (value) {
      _Absent() => 'undefined',
      null => 'null',
      bool() => 'boolean',
      num() => 'number',
      String() => 'string',
      List() => 'array',
      _ => 'object',
    };

abstract class Rule {
  const Rule();

  /// Returns the clean value (or [absent]) and adds to [issues] when wrong.
  Object? read(Object? value, List<String> path, List<Issue> issues);

  Rule get optional => _When(this, absentOk: true);
  Rule get nullable => _When(this, nullOk: true);
  Rule get nullish => _When(this, absentOk: true, nullOk: true);

  /// Reads empty text as nothing.
  Rule get blankAsNull => _BlankAsNull(this);

  /// The value to use when the key was not sent.
  Rule orElse(Object? fallback) => _Default(this, fallback);

  Object? _wrongType(
    String expected,
    Object? value,
    List<String> path,
    List<Issue> issues,
  ) {
    issues.add(
      Issue(path,
          'Invalid input: expected $expected, received ${_typeName(value)}'),
    );
    return value;
  }
}

class _When extends Rule {
  const _When(this.inner, {this.absentOk = false, this.nullOk = false});

  final Rule inner;
  final bool absentOk;
  final bool nullOk;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) =>
      (absentOk && identical(value, absent)) || (nullOk && value == null)
          ? value
          : inner.read(value, path, issues);
}

class _BlankAsNull extends Rule {
  const _BlankAsNull(this.inner);

  final Rule inner;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    final clean = inner.read(value, path, issues);
    return clean == '' ? null : clean;
  }
}

class _Default extends Rule {
  const _Default(this.inner, this.fallback);

  final Rule inner;
  final Object? fallback;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) =>
      identical(value, absent) ? fallback : inner.read(value, path, issues);
}

class Text extends Rule {
  const Text({
    this.trim = false,
    this.lower = false,
    this.collapse = false,
    this.min,
    this.max,
    this.pattern,
    this.test,
    this.message,
  });

  final bool trim;
  final bool lower;

  /// Trims, and turns each run of spaces into one.
  final bool collapse;
  final int? min;
  final int? max;
  final RegExp? pattern;
  final bool Function(String value)? test;

  /// What to say when [pattern] or [test] fails.
  final String? message;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (value is! String) return _wrongType('string', value, path, issues);
    var text = trim ? value.trim() : value;
    if (collapse) text = collapseSpaces(text);
    if (lower) text = text.toLowerCase();
    if (min != null && text.length < min!) {
      issues.add(
        Issue(path, 'Too small: expected string to have >=$min characters'),
      );
    }
    if (max != null && text.length > max!) {
      issues.add(
        Issue(path, 'Too big: expected string to have <=$max characters'),
      );
    }
    if (pattern != null && !pattern!.hasMatch(text)) {
      issues.add(
        Issue(
          path,
          message ?? 'Invalid string: must match pattern /${pattern!.pattern}/',
        ),
      );
    }
    if (test != null && !test!(text)) {
      issues.add(Issue(path, message ?? 'Invalid input'));
    }
    return text;
  }
}

class Number extends Rule {
  const Number({
    this.whole = false,
    this.min,
    this.max,
    this.above,
    this.wholeMessage,
    this.minMessage,
    this.maxMessage,
  });

  final bool whole;
  final num? min;
  final num? max;

  /// Must be greater than this.
  final num? above;
  final String? wholeMessage;
  final String? minMessage;
  final String? maxMessage;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (value is! num) return _wrongType('number', value, path, issues);
    if (whole && value is! int) {
      issues.add(
        Issue(path,
            wholeMessage ?? 'Invalid input: expected int, received number'),
      );
      return value;
    }
    if (above != null && value <= above!) {
      issues.add(
        Issue(path, minMessage ?? 'Too small: expected number to be >$above'),
      );
    }
    if (min != null && value < min!) {
      issues.add(
        Issue(path, minMessage ?? 'Too small: expected number to be >=$min'),
      );
    }
    if (max != null && value > max!) {
      issues.add(
        Issue(path, maxMessage ?? 'Too big: expected number to be <=$max'),
      );
    }
    return value;
  }
}

class Flag extends Rule {
  const Flag();

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) =>
      value is bool ? value : _wrongType('boolean', value, path, issues);
}

class OneOf extends Rule {
  const OneOf(this.values);

  final List<String> values;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (!values.contains(value)) {
      final options = values.map((v) => '"$v"').join('|');
      issues.add(
        Issue(
          path,
          values.length == 1
              ? 'Invalid input: expected $options'
              : 'Invalid option: expected one of $options',
        ),
      );
    }
    return value;
  }
}

class Items extends Rule {
  const Items(this.item, {this.min, this.max});

  final Rule item;
  final int? min;
  final int? max;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (value is! List) return _wrongType('array', value, path, issues);
    final out = <Object?>[
      for (var i = 0; i < value.length; i += 1)
        item.read(value[i], <String>[...path, '$i'], issues),
    ];
    if (min != null && value.length < min!) {
      issues.add(Issue(path, 'Too small: expected array to have >=$min items'));
    }
    if (max != null && value.length > max!) {
      issues.add(Issue(path, 'Too big: expected array to have <=$max items'));
    }
    return out;
  }
}

/// An object with known keys; other keys are dropped.
class Fields extends Rule {
  const Fields(this.fields,
      {this.check, this.checkMessage = '', this.checkPath});

  final Map<String, Rule> fields;

  /// A rule across fields, asked only when each field is fine.
  final bool Function(Json value)? check;
  final String checkMessage;
  final String? checkPath;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (value is! Map) return _wrongType('object', value, path, issues);
    final before = issues.length;
    final out = <String, Object?>{};
    fields.forEach((key, rule) {
      final read = rule.read(
        value.containsKey(key) ? value[key] : absent,
        <String>[...path, key],
        issues,
      );
      if (!identical(read, absent)) out[key] = read;
    });
    if (check != null && issues.length == before && !check!(out)) {
      issues.add(
        Issue(
            <String>[...path, if (checkPath != null) checkPath!], checkMessage),
      );
    }
    return out;
  }
}

/// An object whose keys are free and whose values all follow one rule.
class MapOf extends Rule {
  const MapOf(this.item);

  final Rule item;

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) {
    if (value is! Map<String, Object?>) {
      return _wrongType('record', value, path, issues);
    }
    return <String, Object?>{
      for (final MapEntry(:key, value: entry) in value.entries)
        key: item.read(entry, <String>[...path, key], issues),
    };
  }
}

/// Any object, kept as sent.
class AnyObject extends Rule {
  const AnyObject();

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) =>
      value is Map<String, Object?>
          ? value
          : _wrongType('record', value, path, issues);
}

/// Anything at all, including nothing.
class Anything extends Rule {
  const Anything();

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) => value;
}

final RegExp isoDateOnly = RegExp(r'^\d{4}-\d{2}-\d{2}$');
final RegExp _uuid = RegExp(
  r'^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$',
);

bool isUuid(String value) => _uuid.hasMatch(value);

Text dateText([String? message]) =>
    Text(pattern: isoDateOnly, message: message);
Text uuidText([String message = 'Invalid UUID']) =>
    Text(test: isUuid, message: message);

/// The whole body as sent, under `body`. It may be a list or any other value.
class Whole extends Rule {
  const Whole();

  @override
  Object? read(Object? value, List<String> path, List<Issue> issues) =>
      <String, Object?>{'body': value};
}
