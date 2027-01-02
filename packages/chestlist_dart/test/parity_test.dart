import 'dart:convert';
import 'dart:io';

import 'package:chestlist_dart/chestlist_dart.dart';
import 'package:test/test.dart';

/// Replays inputs and results recorded from the TypeScript calculators (see
/// tool/generate_parity_fixtures.mjs), so both backends give the same JSON.

typedef _Args = List<Object?>;

extension on _Args {
  Json row(int i) => (this[i]! as Map).cast<String, Object?>();
  Json? rowOrNull(int i) => this[i] == null ? null : row(i);
  List<Json> rows(int i) => jsonRows(this[i]);
  String text(int i) => this[i]! as String;
  String? textOrNull(int i) => this[i] as String?;
  num number(int i) => this[i]! as num;
  int whole(int i) => number(i).toInt();
  List<String> texts(int i) => (this[i]! as List).cast<String>();
}

List<List<Json>> _week(Object? raw) =>
    <List<Json>>[for (final day in raw! as List) jsonRows(day)];

final Map<String, Object? Function(_Args a)> _ports =
    <String, Object? Function(_Args a)>{
  'money.parsePesoToCentavos': (a) => parsePesoToCentavos(a[0]!),
  'money.formatPHP': (a) => formatPHP(
        a.whole(0),
        showDecimals: a.row(1)['showDecimals'] as bool?,
        discrete: a.row(1).flag('discrete'),
      ),
  'money.computeBalanceFromLedger': (a) =>
      computeBalanceFromLedger(a.whole(0), a.rows(1)),
  'money.maskPesos': (a) => maskPesos(a.text(0)),
  'dates.getManilaWeekBounds': (a) {
    final week = getManilaWeekBounds(a.text(0));
    return <String, Object?>{
      'weekStart': week.weekStart,
      'weekEnd': week.weekEnd,
      'isSunday': week.isSunday,
    };
  },
  'dates.friendlyDate': (a) =>
      friendlyDate(a.text(0), short: a[1] == 'short', today: a.text(2)),
  'dates.friendlyTime': (a) => friendlyTime(a.text(0)),
  'savings.computeSavingsProgress': (a) => computeSavingsProgress(
        targetCentavos: a.row(0).whole('targetCentavos'),
        savedCentavos: a.row(0).whole('savedCentavos'),
        startDate: a.row(0).text('startDate'),
        deadline: a.row(0).text('deadline'),
        todayDate: a.row(0).text('todayDate'),
      ),
  'savings.savingsGrowth': (a) => savingsGrowth(a.rows(0), a.text(1)),
  'savings.signedGoalMovementCentavos': (a) =>
      signedGoalMovementCentavos(a.number(0), a.textOrNull(1)),
  'savings.validateGoalWithdrawal': (a) => validateGoalWithdrawal(
        savedCentavos: a.row(0).whole('savedCentavos'),
        amountCentavos: a.row(0).whole('amountCentavos'),
      ),
  'debt.validateDebtPaymentAmount': (a) {
    final reason = validateDebtPaymentAmount(a.whole(0), a.whole(1));
    return reason == null
        ? <String, Object?>{'valid': true}
        : <String, Object?>{'valid': false, 'reason': reason};
  },
  'debt.computeDebtStatus': (a) => computeDebtStatus(
        totalCentavos: a.row(0).whole('totalCentavos'),
        paidCentavos: a.row(0).whole('paidCentavos'),
        dueDate: a.row(0).text('dueDate'),
        todayDate: a.row(0).text('todayDate'),
      ),
  'debtChannels.getMatchingChannelForAccount': (a) =>
      getMatchingChannelForAccount(a.row(0)),
  'debtChannels.validatePaymentChannelAccountMatch': (a) =>
      validatePaymentChannelAccountMatch(a.text(0), a.rowOrNull(1)),
  'budget.sanitizeWeeklyAllowanceCentavos': (a) =>
      sanitizeWeeklyAllowanceCentavos(a.number(0)),
  'budget.computeCategoryLimitUsage': (a) =>
      computeCategoryLimitUsage(a.whole(0), a.whole(1)),
  'budget.computeWeeklyBudgetSummary': (a) =>
      computeWeeklyBudgetSummary(a.whole(0), a.whole(1)),
  'budget.expensesInWeek': (a) => expensesInWeek(a.rows(0), a.text(1)),
  'budget.summarizeOtherWeeks': (a) =>
      summarizeOtherWeeks(a.rows(0), a.text(1)),
  'budget.shiftMonthKey': (a) => shiftMonthKey(a.text(0), a.whole(1)),
  'budget.compareMonthSpending': (a) =>
      compareMonthSpending(a.rows(0), a.text(1), a.text(2)),
  'budget.budgetPace': (a) => budgetPace(a.whole(0), a.whole(1), a.whole(2)),
  'achievementsCravings.computeCravingTotals': (a) =>
      computeCravingTotals(a.rows(0), a.whole(1)),
  'achievementsCravings.isCravingExpense': (a) => isCravingExpense(
        subcategoryId: a.row(0).textOrNull('subcategoryId'),
        subcategoryLabel: a.row(0).textOrNull('subcategoryLabel'),
      ),
  'achievementsCravings.combineCravingsWithExpenses': (a) =>
      combineCravingsWithExpenses(a.rows(0), a.rows(1), a.whole(2)),
  'achievementsCravings.daysWaiting': (a) => daysWaiting(a.text(0), a.text(1)),
  'financeMappers.normalizeDebtType': (a) => normalizeDebtType(a[0]),
  'financeMappers.pickLatestConfirmationDate': (a) =>
      pickLatestConfirmationDate(
        balanceConfirmedAt: a.row(0).textOrNull('balanceConfirmedAt'),
        lastConfirmedDate: a.row(0).textOrNull('lastConfirmedDate'),
        fallbackDate: a.row(0).textOrNull('fallbackDate'),
        latestAdjustmentDate: a.row(0).textOrNull('latestAdjustmentDate'),
        createdDate: a.row(0).text('createdDate'),
      ),
  'financeMappers.toDbTransactionDirection': (a) =>
      toDbTransactionDirection(a.text(0), a.text(1)),
  'financeMappers.fromDbTransactionDirection': (a) =>
      fromDbTransactionDirection(a[0], a[1]),
  'categoryLearning.normalizeLearningText': (a) =>
      normalizeLearningText(a.textOrNull(0)),
  'categoryLearning.tokenizeLearningText': (a) =>
      tokenizeLearningText(a.textOrNull(0)),
  'categoryLearning.matchLearnedRule': (a) => matchLearnedRule(
        description: a.row(0).text('description'),
        merchant: a.row(0).textOrNull('merchant'),
        rules: a.rows(1),
      ),
  'categoryLearning.expenseSimilarity': (a) => expenseSimilarity(
        description: a.row(0).text('description'),
        merchant: a.row(0).textOrNull('merchant'),
        past: a.row(1),
      ),
  'categoryLearning.predictFromHistory': (a) => predictFromHistory(
        description: a.row(0).text('description'),
        merchant: a.row(0).textOrNull('merchant'),
        history: a.rows(1),
        nowMs: a.whole(2),
      ),
  'activityHues.activityHue': (a) => activityHue(a.textOrNull(0), a.text(1)),
  'categories.normalizeCategoryName': (a) =>
      normalizeCategoryName(a.textOrNull(0)),
  'planner.formatMinuteOfDay': (a) => formatMinuteOfDay(a.number(0)),
  'planner.categorizeSmartQueues': (a) =>
      categorizeSmartQueues(a.rows(0), a.text(1)),
  'planner.detectUnaccomplishedWeekTasks': (a) {
    final week = detectUnaccomplishedWeekTasks(a.rows(0), a.text(1), a.text(2));
    return <String, Object?>{
      'completedInWeek': week.completed,
      'unaccomplishedInWeek': week.unaccomplished,
    };
  },
  'planner.buildWeeklyReviewSnapshot': (a) => buildWeeklyReviewSnapshot(
        referenceDate: a.row(0).text('referenceDate'),
        completedCount: a.row(0).whole('completedCount'),
        unaccomplishedTasks: a.row(0).rows('unaccomplishedTasks'),
        dispositions: a.row(0)['dispositions']! as Json,
      ),
  'planner.computeProjectProgress': (a) =>
      computeProjectProgress(a.row(0), a.rows(1), a.text(2)),
  'planner.buildQuietFinanceMarkers': (a) => buildQuietFinanceMarkers(
        debts: a.row(0).rows('debts'),
        savingsGoals: a.row(0).rows('savingsGoals'),
      ),
  'taskList.splitTaskList': (a) =>
      splitTaskList(a.rows(0), a.text(1), a.text(2)),
  'taskList.calendarDay': (a) => calendarDay(a.rows(0), a.rows(1), a.text(2)),
  'taskList.dayTaskProgress': (a) => dayTaskProgress(a.rows(0)),
  'taskList.canStarTask': (a) => canStarTask(a.rows(0), a.row(1)),
  'taskList.starPlace': (a) => starPlace(a.rows(0), a.row(1)),
  'taskList.planTaskArrange': (a) => planTaskArrange(a.rows(0), a.text(1)),
  'taskList.overdueLabel': (a) => overdueLabel(a.text(0), a.text(1)),
  'taskBlocks.taskFromBlock': (a) => taskFromBlock(a.row(0), a.text(1)),
  'taskBlocks.taskPatchFromBlock': (a) =>
      taskPatchFromBlock(a.row(0), a.row(1), a.rows(2), a.text(3)),
  'taskBlocks.blockPatchFromTask': (a) =>
      blockPatchFromTask(a.row(0), a.row(1), a.row(2)),
  'routineSuggestions.routineKindOf': (a) =>
      routineKindOf(name: a.row(0).text('name'), icon: a.row(0).text('icon')),
  'routineSuggestions.missingSuggestedSteps': (a) =>
      missingSuggestedSteps(a.text(0), a.texts(1), a.whole(2)),
  'checklist.computeChecklistProgress': (a) =>
      computeChecklistProgress(a.rows(0)),
  'meals.buildMealWeek': (a) => buildMealWeek(a.text(0), a.rows(1), a.rows(2)),
  'meals.mealsToCopy': (a) => mealsToCopy(_week(a[0]), _week(a[1]), a.text(2)),
  'meals.usualMeals': (a) => usualMeals(a.text(0), a.rows(1)),
  'focus.focusMinutesByCategory': (a) => focusMinutesByCategory(a.rows(0)),
  'focus.formatFocusMinutes': (a) => formatFocusMinutes(a.number(0)),
  'focus.computePlannedVsActual': (a) =>
      computePlannedVsActual(a.text(0), a.rows(1), a.rows(2)),
  'goals.computeGoalProgress': (a) => computeGoalProgress(a.row(0), a.rows(1)),
  'goals.computeSixAreaGoalSummary': (a) =>
      computeSixAreaGoalSummary(a.rows(0), a.rows(1)),
  'goals.computeYearGoalDonut': (a) => computeYearGoalDonut(a.rows(0)),
  'dayTimeline.formatDurationShort': (a) => formatDurationShort(a.number(0)),
  'dayTimeline.buildDayTimeline': (a) =>
      buildDayTimeline(a.rows(0), a[1] as int?, dayIsPast: a[2]! as bool),
  'dayTimeline.layoutTimeGrid': (a) => layoutTimeGrid(a.rows(0)),
  'dayTimeline.gridHourRange': (a) {
    final range = gridHourRange(a.rows(0));
    return <String, Object?>{
      'startHour': range.startHour,
      'endHour': range.endHour
    };
  },
  'energy.batteryCellFill': (a) =>
      batteryCellFill(a.textOrNull(0), cells: a.whole(1)),
  'energy.sleepMinutesBetween': (a) =>
      sleepMinutesBetween(a.text(0), a.text(1)),
  'energy.classifySleepQuality': (a) => classifySleepQuality(a[0] as num?),
  'energy.computeDailyFocusCapacityMinutes': (a) =>
      computeDailyFocusCapacityMinutes(
        energyLevel: a.row(0).textOrNull('energyLevel'),
        sleepMinutes: a.row(0).numOrNull('sleepMinutes'),
        cyclePhase: a.row(0).textOrNull('cyclePhase'),
      ),
  'energy.buildDeterministicDayPlan': (a) => buildDeterministicDayPlan(
        date: a.row(0).text('date'),
        energyLevel: a.row(0).textOrNull('energyLevel'),
        sleepMinutes: a.row(0).numOrNull('sleepMinutes'),
        cyclePhase: a.row(0).textOrNull('cyclePhase'),
        cycleDay: a.row(0)['cycleDay'] as int?,
        discreteMode: a.row(0).flag('discreteMode'),
        tasks: a.row(0).rows('tasks'),
      ),
  'energy.computePersonalPatternStats': (a) => computePersonalPatternStats(
        a.rows(0),
        a.row(1).map(
            (date, moods) => MapEntry(date, (moods! as List).cast<String>())),
      ),
  'sharedDay.resolveCheckinEnergy': (a) =>
      resolveCheckinEnergy(a[0] as int?, a.textOrNull(1)),
  'sharedDay.top3ForDate': (a) => top3ForDate(a.rows(0), a.text(1)),
  'sharedDay.resolvePriorities': (a) => resolvePriorities(a.rows(0), a.rows(1)),
  'sharedDay.planTop3Sync': (a) => planTop3Sync(a.rows(0), a.rows(1)),
  'sharedDay.shouldCopyPositiveToWin': (a) =>
      shouldCopyPositiveToWin(a.text(0), a.text(1), a.text(2)),
  'firstUse.normalizeWaterGoal': (a) => normalizeWaterGoal(a[0]),
  'firstUse.cleanDisplayName': (a) => cleanDisplayName(a.text(0)),
  'habits.getHabitTreeStage': (a) => getHabitTreeStage(a.number(0)),
  'habits.computeHabitStreaks': (a) {
    final s = computeHabitStreaks(a.texts(0), a.number(1), a.text(2));
    return <String, Object?>{
      'currentStreak': s.currentStreak,
      'bestStreak': s.bestStreak,
      'goalWeeksStreak': s.goalWeeksStreak,
    };
  },
  'habits.computeScheduledStreaks': (a) {
    final s = computeScheduledStreaks(
        a.texts(0), (a[1]! as List).cast<int>(), a.text(2));
    return <String, Object?>{
      'currentStreak': s.currentStreak,
      'bestStreak': s.bestStreak,
    };
  },
  'habits.normalizeDaysOfWeek': (a) => normalizeDaysOfWeek(a[0]),
  'habits.describeHabitDays': (a) => describeHabitDays(a[0]),
  'habits.computeMonthlyHabitAnalytics': (a) => computeMonthlyHabitAnalytics(
        habits: a.row(0).rows('habits'),
        logs: a.row(0).rows('logs'),
        year: a.row(0).whole('year'),
        month: a.row(0).whole('month'),
        todayStr: a.row(0).text('todayStr'),
      ),
  'habits.computeYearlyHabitDashboard': (a) => computeYearlyHabitDashboard(
        habits: a.row(0).rows('habits'),
        logs: a.row(0).rows('logs'),
        energyLogs: a.row(0).rows('energyLogs'),
        year: a.row(0).whole('year'),
        todayStr: a.row(0).text('todayStr'),
      ),
  'checkins.normalizeEmotions': (a) => normalizeEmotions(a.texts(0)),
  'checkins.normalizePriorities': (a) => normalizePriorities(a.rows(0)),
  'checkins.suggestedCheckinPart': (a) =>
      suggestedCheckinPart(a.row(0), a.whole(1)),
  'checkins.toGridDay': (a) => toGridDay(
        a.row(0),
        sleepMinutes: a.row(1).numOrNull('sleepMinutes'),
        steps: a.row(1).numOrNull('steps'),
        habitsDone: a.row(1).texts('habitsDone'),
      ),
  'checkins.waterTotals': (a) => waterTotals(a.rows(0)),
  'checkins.checkinMoodLabelsByDate': (a) => checkinMoodLabelsByDate(a.rows(0)),
  'checkins.applyCheckinPatch': (a) =>
      applyCheckinPatch(a.row(0), a.row(1), a.text(2)),
  'cycle.classifyCycleDayPhase': (a) =>
      classifyCycleDayPhase(a.number(0), a.number(1), a.number(2)),
  'cycle.computeCycleStatus': (a) =>
      computeCycleStatus(a.text(0), a.row(1), a.rows(2)),
  'cycle.buildCycleCalendarMap': (a) =>
      buildCycleCalendarMap(a.whole(0), a.whole(1), a.row(2), a.rows(3)),
  'fitness.clampDailyStepGoal': (a) => clampDailyStepGoal(a[0]),
  'fitness.computeFitnessStreak': (a) => computeFitnessStreak(
        today: a.row(0).text('today'),
        goalSteps: a.row(0)['goalSteps'],
        days: a.row(0).rows('days'),
        activityDates: a.row(0).texts('activityDates'),
      ),
  'fitness.dueWalkStreakRewards': (a) => dueWalkStreakRewards(a.row(0)),
  'intervals.parseIntervalsWellness': (a) => parseIntervalsWellness(a[0]),
  'intervals.parseIntervalsActivities': (a) => parseIntervalsActivities(a[0]),
  'intervals.mergeWatchDay': (a) => mergeIntervalsDay(a.row(0), a.rowOrNull(1)),
  'reminders.normalizeReminderSettings': (a) => normalizeReminderSettings(a[0]),
  'reminders.dueReminders': (a) =>
      dueReminders(a.row(0), a.row(1), a.texts(2).toSet()),
  'companion.computeStarsFromLedger': (a) {
    final stars = computeStarsFromLedger(a.rows(0));
    return <String, Object?>{
      'starsBalance': stars.starsBalance,
      'lifetimeStars': stars.lifetimeStars,
    };
  },
  'companion.resolveChestyStage': (a) => resolveChestyStage(a.whole(0)),
  'companion.computeNextCheckinStreak': (a) => computeNextCheckinStreak(
        todayStr: a.row(0).text('todayStr'),
        lastCheckinDate: a.row(0).textOrNull('lastCheckinDate'),
        currentStreak: a.row(0).whole('currentStreak'),
        bestStreak: a.row(0).whole('bestStreak'),
      ),
  'ics.parseIcsCalendar': (a) => parseIcsCalendar(a.text(0), a.text(1)),
  'icsFeed.parseIcsFeed': (a) => parseIcsFeed(
        a.text(0),
        fromDate: a.row(1).text('fromDate'),
        toDate: a.row(1).text('toDate'),
      ),
  'googleCalendar.buildGoogleCalendarAuthUrl': (a) =>
      buildGoogleCalendarAuthUrl(
        clientId: a.row(0).text('clientId'),
        redirectUri: a.row(0).text('redirectUri'),
        state: a.row(0).text('state'),
      ),
  'googleCalendar.pickVisibleCalendars': (a) => pickVisibleCalendars(a[0]),
  'googleCalendar.mapGoogleEvents': (a) => mapGoogleEvents(
        a.row(0),
        a[1],
        fromDate: a.row(2).text('fromDate'),
        toDate: a.row(2).text('toDate'),
      ),
  'huawei.buildHuaweiAuthorizeUrl': (a) => buildHuaweiAuthorizeUrl(
        clientId: a.row(0).text('clientId'),
        redirectUri: a.row(0).text('redirectUri'),
        state: a.row(0).text('state'),
      ),
  'huawei.parseHuaweiImport': (a) {
    final result = parseHuaweiImport(a[0]);
    return <String, Object?>{
      'days': result.days,
      'activities': result.activities
    };
  },
  'huawei.parseHuaweiCloudSamples': (a) =>
      parseHuaweiCloudSamples(a[0]! as List),
  'huawei.describeHuaweiCloudPayloadShape': (a) =>
      describeHuaweiCloudPayloadShape(a[0]! as List),
  'huawei.parseHuaweiCloudActivities': (a) =>
      parseHuaweiCloudActivities(a[0]! as List),
  'huawei.describeHuaweiActivityPayloadShape': (a) =>
      describeHuaweiActivityPayloadShape(a[0]! as List),
  'huaweiMovement.parseHuaweiMovementDays': (a) =>
      parseHuaweiMovementDays(a[0]! as List),
  'huaweiMovement.movementRings': (a) => movementRings(a.row(0), a[1] as int?),
  'huaweiMovement.movementYearTotals': (a) =>
      movementYearTotals(a.whole(0), a.rows(1), a.rows(2), a[3] as int?),
  'dayNotes.hasDayNotes': (a) => hasDayNotes(a.row(0)),
  'dayNotes.pastDayNotes': (a) => pastDayNotes(a.rows(0), a.text(1)),
  'dayNotes.findFirstThingTask': (a) =>
      findFirstThingTask(a.rows(0), a.text(1), a.text(2)),
  'dayNotes.planFirstThing': (a) =>
      planFirstThing(a.rows(0), a.text(1), a.text(2), a.text(3)),
  'achievementsCravings.normalizeProofUrl': (a) =>
      normalizeProofUrl(a.textOrNull(0)),
  'achievementsCravings.canWriteLetterFor': (a) =>
      canWriteLetterFor(a.whole(0), a.text(1)),
  'achievementsCravings.countWords': (a) => countWords(a.text(0)),
  'bookshelf.getDefaultBookTitle': (a) =>
      defaultBookTitle(a.whole(0), a.whole(1)),
  'bookshelf.getDefaultSpineColor': (a) => defaultSpineColor(a.whole(0)),
  'bookshelf.validateMemoryPhotoUpload': (a) {
    final photo = a.row(0);
    final problem = checkMemoryPhoto(
      mimeType: photo.text('mimeType'),
      byteSize: photo.numOrNull('byteSize')!,
      photosThatDay: photo.whole('existingPhotosCount'),
      width: photo.numOrNull('width')!,
      height: photo.numOrNull('height')!,
    );
    return problem == null
        ? <String, Object?>{'ok': true}
        : <String, Object?>{
            'ok': false,
            'code': problem.code,
            'message': problem.message,
            'status': problem.status,
          };
  },
  'bookshelf.buildMemoryStorageKeys': (a) {
    final keys = memoryPhotoKeys(a.text(0), a.whole(1), a.whole(2), a.text(3));
    return <String, Object?>{
      'storageKey': keys.storageKey,
      'thumbKey': keys.thumbKey,
    };
  },
  'pursuits.clampPage': (a) => clampPage(a.number(0), a[1] as int?),
  'pursuits.normalizeCourseUrl': (a) => normalizeCourseUrl(a.textOrNull(0)),
  'books.genresFromSubjects': (a) => genresFromSubjects(a.texts(0)),
  'books.parseOpenLibrarySearch': (a) => parseOpenLibrarySearch(a[0]),
  'books.parseHardcoverSearch': (a) => parseHardcoverSearch(a[0]),
  'books.mergeBookResults': (a) =>
      mergeBookResults(a.text(0), a.rows(1), a.rows(2)),
  'books.parseWorkDescription': (a) => parseWorkDescription(a[0]),
  'books.findSameBook': (a) =>
      findSameBook(a.rows(0), a.text(1), a.textOrNull(2)),
  'categorizer.classifyExpenseLocally': (a) => classifyExpenseLocally(
        description: a.row(0).text('description'),
        merchant: a.row(0).textOrNull('merchant'),
        useSubcategories: a.row(0).flag('useSubcategories'),
        categories: a.row(0).rows('categories'),
      ),
  'songs.normalizeTrackText': (a) => normalizeTrackText(a.text(0)),
  'songs.buildSpotifySearchUrl': (a) => spotifySearchUrl(a.text(0), a.text(1)),
  'songs.scoreLiveTrackMatch': (a) =>
      scoreLiveTrackMatch(a.text(0), a.text(1), a.row(2)),
  'songs.pickBestLiveTrackMatch': (a) =>
      pickBestLiveTrackMatch(a.text(0), a.text(1), a.rows(2), a.whole(3)),
  'songs.pickCuratedRealSongs': (a) {
    final ask = a.row(0);
    return pickCuratedRealSongs(
      mood: ask.text('mood'),
      energy: ask.textOrNull('energy'),
      content: ask.text('content'),
      themes: ask.texts('themes'),
      languagePreference: ask.text('languagePreference'),
      detectedLanguage: ask.textOrNull('detectedLanguage'),
      limit: ask.whole('limit'),
      favoriteArtists: ask.texts('favoriteArtists'),
      favoriteGenres: ask.texts('favoriteGenres'),
      likedSongs: ask.rows('likedSongs'),
      dislikedSongs: ask.rows('dislikedSongs'),
      excludeTitles: ask.texts('excludeTitles'),
    );
  },
  'songRanking.songKey': (a) => songKey(a.text(0), a.text(1)),
  'songRanking.rankSongs': (a) {
    final taste = a.row(1);
    final plays = taste['listening']! as Json;
    return rankSongs(
      a.rows(0),
      buildTasteSignals(
        mood: taste.text('mood'),
        likedSongs: taste.rows('likedSongs'),
        dislikedSongs: taste.rows('dislikedSongs'),
        skippedSongs: taste.rows('skippedSongs'),
        favoriteArtists: taste.texts('favoriteArtists'),
        topArtists: plays.texts('topArtists'),
        topTracks: plays.rows('topTracks'),
      ),
      limit: a.row(2).whole('limit'),
      maxPerArtist: a.row(2).whole('maxPerArtist'),
    );
  },
  'songRanking.listeningPoolTags': (a) => listeningPoolTags(
        mood: a.row(0).text('mood'),
        energy: a.row(0).textOrNull('energy'),
        languagePreference: a.row(0).text('languagePreference'),
      ),
  'songRanking.parseLastfmTracks': (a) => parseLastfmTracks(a[0]),
  'songRanking.buildListeningPool': (a) => buildListeningPool(
        <List<Json>>[for (final pool in a[0]! as List) jsonRows(pool)],
        a.texts(1).toSet(),
        a.texts(2).toSet(),
        a.whole(3),
      ),
  'charts.parseAppleChartFeed': (a) => parseAppleChartFeed(a[0]),
  'charts.parseItunesLookup': (a) => parseItunesLookup(a[0]),
  'lyrics.parseLrcLyrics': (a) => parseSyncedLyrics(a.text(0)),
  'lyrics.parsePlainLyrics': (a) => parsePlainLyrics(a.text(0)),
};

void main() {
  final path =
      Platform.environment['PARITY_FIXTURE'] ?? 'test/fixtures/parity.json';
  final cases = jsonRows(jsonDecode(File(path).readAsStringSync()));
  final byFunction = <String, List<Json>>{};
  for (final entry in cases) {
    byFunction.putIfAbsent(entry.text('fn'), () => <Json>[]).add(entry);
  }

  test('every recorded function has a Dart port', () {
    expect(_ports.keys.toSet(), byFunction.keys.toSet());
  });

  byFunction.forEach((name, recorded) {
    test('$name matches TypeScript', () {
      for (final entry in recorded) {
        final args = entry['args']! as List;
        if (entry.containsKey('error')) {
          expect(
            () => _ports[name]!(args),
            throwsA(isA<FormatException>()
                .having((e) => e.message, 'message', entry['error'])),
          );
          continue;
        }
        final actual = jsonDecode(jsonEncode(_ports[name]!(args)));
        expect(actual, entry['out'], reason: 'args: ${jsonEncode(args)}');
      }
    });
  });
}
