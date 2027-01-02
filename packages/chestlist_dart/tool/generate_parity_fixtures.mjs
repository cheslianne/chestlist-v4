// Runs the TypeScript calculators in packages/domain over seeded inputs and
// writes `[{fn, args, out}]`, which test/parity_test.dart replays in Dart.
//
//   node packages/chestlist_dart/tool/generate_parity_fixtures.mjs [cases] [outFile]
//
// The committed fixture uses the default case count. Pass a larger count and a
// temporary file (then PARITY_FIXTURE=<file> dart test) for a deeper check.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const domain = resolve(here, '../../domain/src');
const cases = Number(process.argv[2] ?? 8);
const outFile = resolve(process.argv[3] ?? resolve(here, '../test/fixtures/parity.json'));

const modules =
  'money dates savings debt debtChannels budget achievementsCravings financeMappers categoryLearning activityHues categories planner taskList taskBlocks routineSuggestions checklist meals focus goals dayTimeline energy sharedDay firstUse habits checkins cycle fitness intervals reminders companion ics icsFeed googleCalendar huawei huaweiExport huaweiMovement dayNotes bookshelf pursuits books categorizer songs songRanking charts lyrics'.split(
    ' '
  );
const bundle = await build({
  stdin: {
    contents: modules.map((m) => `export * as ${m} from './${m}.ts';`).join('\n'),
    resolveDir: domain,
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const d = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

// Seeded random values, so the file only changes when behaviour does.
let seed = 20261231;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (...xs) => xs[int(0, xs.length - 1)];
const maybe = (x, p = 0.3) => (rnd() < p ? null : x);
const bool = () => rnd() < 0.5;
const list = (n, make) => Array.from({ length: int(0, n) }, (_, i) => make(i));
const TODAY = '2026-12-16'; // a Wednesday
const day = (span = 20) => d.dates.addCalendarDays(TODAY, int(-span, span));
const past = (span = 60) => d.dates.addCalendarDays(TODAY, -int(0, span));
const iso = () => new Date(Date.parse(`${day()}T00:00:00Z`) + int(0, 86399) * 1000).toISOString();
const clock = () => `${String(int(0, 23)).padStart(2, '0')}:${pick('00', '15', '30', '45')}`;
const word = () =>
  pick('Jollibee', 'Grab ride', 'milk tea', 'Café Mary Grace', 'Beep card load', 'Spotify', 'Review notes', 'Skincare', 'load', 'Clean dishes', 'Pay bills', 'GCash 500', 'Gym', '', '  Spaced   out ', 'Study for thesis');
const PRI = ['very_high', 'high', 'medium', 'low'];
const AREA = ['finances', 'career', 'growth', 'health', 'relationships', 'home'];
const category = () => maybe(pick('General', 'Meals', 'Walk', 'Family & friends', 'Thesis class', 'Hobby'), 0.2);

const task = (i) => ({
  id: `t${i}`,
  projectId: maybe(`p${int(0, 1)}`),
  title: word() || 'Task',
  category: category() ?? 'General',
  priority: pick(...PRI),
  status: pick('done', 'not_started', 'in_progress'),
  isTopThree: bool(),
  scheduledDate: maybe(day(4)),
  dueDate: maybe(day(4)),
  estimatedMinutes: pick(0, 15, 30, 45, 90, 200),
  completedAt: maybe(iso()),
  createdAt: iso(),
  sortOrder: pick(0, 0, 1, 2, 3),
});
const block = (i) => {
  const startMinute = int(0, 90) * 15;
  return {
    id: `b${i}`,
    taskId: maybe(`t${int(0, 4)}`),
    title: word() || 'Block',
    planDate: day(2),
    startMinute,
    endMinute: startMinute + int(0, 8) * 15,
    priority: pick(...PRI),
    category: category() ?? undefined,
    isCompleted: bool(),
    source: pick('manual', 'ics_import'),
  };
};
const expense = (i) => ({
  id: `e${i}`,
  title: word(),
  merchant: maybe(word()),
  amountCentavos: int(0, 300000),
  date: past(),
  createdAt: Date.parse(`${past(400)}T04:00:00Z`) + i,
  categoryId: maybe(pick('food', 'transport')),
  subcategoryId: maybe(pick('s1', 's2', d.achievementsCravings.CRAVINGS_SUBCATEGORY_ID)),
  subcategoryLabel: pick('Lunch', 'midnight snack', 'Dinner', 'Cravings', ' breakfast', 'Other'),
  confirmed: bool(),
});
const craving = (i) => ({
  id: `c${i}`,
  item: word(),
  price: pick(0, 99, 149.5, 1234.56, 20.05),
  wantedOn: past(),
  decidedOn: maybe(past()),
  status: pick('waiting', 'bought', 'resisted'),
});
const goal = (i) => ({ id: `g${i}`, status: pick('achieved', 'in_progress', 'not_started'), lifeArea: pick(...AREA) });
const habit = (i) => ({
  id: `h${i}`,
  title: `Habit ${i}`,
  cadence: pick('daily', 'daily', 'daily', 'weekly'),
  weeklyGoalCount: int(1, 7),
  daysOfWeek: maybe(list(7, () => int(0, 6)), 0.5),
  lifeArea: pick(...AREA),
  icon: 'x',
  color: '#fff',
  isArchived: rnd() < 0.1,
  sortOrder: i,
});
const habitLog = (i) => ({
  id: `l${i}`,
  habitId: `h${int(0, 3)}`,
  logDate: past(50),
  completed: rnd() < 0.85,
  durationMinutes: maybe(int(1, 90)),
});
const energyLog = () => ({
  logDate: past(50),
  sleepMinutes: maybe(int(0, 700)),
  mood: maybe(pick('Happy', 'Calm', 'Tired')),
  weather: maybe(pick('Sunny', 'Rainy')),
  energyLevel: pick('rest', '30', '50', '100', null),
});
const cycleSettings = () => ({ trackingEnabled: rnd() < 0.85, avgCycleLength: int(15, 50), avgPeriodLength: int(1, 12) });
const cycleLogs = () =>
  [...new Set(list(4, () => past(120)))].map((s, i) => ({
    id: `y${i}`,
    periodStartDate: s,
    periodEndDate: maybe(d.dates.addCalendarDays(s, int(0, 7)), 0.5),
  }));
const checkin = () => ({
  ...d.checkins.emptyCheckin(day()),
  energy: maybe(int(1, 5)),
  emotions: list(3, () => pick('happy', 'sad', 'tired')),
  priorities: list(3, () => ({ text: word(), done: bool() })),
  positive: word(),
  waterGlasses: maybe(int(0, 10)),
  morningDoneAt: maybe(iso()),
  nightDoneAt: maybe(iso()),
});
const sleepMin = () => pick(null, 0, 300, 330, 400, 419.5, 450, 480, 541, 700);
const level = () => pick('rest', '30', '50', '100', null);
const phase = () => pick('Menstrual', 'Follicular', 'Ovulatory', 'Luteal', null);
const mealWeek = (start) =>
  d.meals.buildMealWeek(start, list(10, (i) => ({ id: `m${i}`, date: d.dates.addCalendarDays(start, int(0, 6)), slot: pick(...d.meals.MEAL_SLOTS), title: word() })), list(10, (i) => ({ ...expense(i), date: d.dates.addCalendarDays(start, int(0, 6)) })));

const ICS_ZONES = ['', ';TZID=America/New_York', ';TZID=Asia/Manila', ';TZID=Europe/London', ';TZID=Made/Up'];
const stamp = () => `202${pick(5, 6)}${String(int(1, 12)).padStart(2, '0')}${String(int(1, 28)).padStart(2, '0')}`;
const vevent = (i) => {
  const zone = pick(...ICS_ZONES);
  const date = rnd() < 0.5 ? TODAY.replaceAll('-', '').slice(0, 6) + String(int(1, 28)).padStart(2, '0') : stamp();
  const hour = int(0, 22);
  const at = (h) => (rnd() < 0.1 ? 'bad' : `${date}T${String(h).padStart(2, '0')}3000`);
  const allDay = rnd() < 0.25;
  const utc = zone === '' && bool() ? 'Z' : '';
  const rule = pick(
    null,
    null,
    'FREQ=WEEKLY;BYDAY=MO,WE,FR',
    'FREQ=WEEKLY;INTERVAL=2;COUNT=9',
    'FREQ=DAILY;COUNT=30',
    `FREQ=DAILY;INTERVAL=3;UNTIL=${TODAY.replaceAll('-', '')}`,
    'FREQ=MONTHLY;BYDAY=2MO',
    'FREQ=MONTHLY;BYDAY=-1FR',
    'FREQ=MONTHLY;BYMONTHDAY=-1,15',
    'FREQ=YEARLY',
    'FREQ=YEARLY;BYMONTH=12;BYDAY=3SU',
    'FREQ=HOURLY'
  );
  return [
    'BEGIN:VEVENT',
    `UID:uid-${int(0, 6)}@x`,
    `SUMMARY:${pick('Class\\, lab', 'Team sync', 'Long line that is', '')}`,
    ' folded here',
    `LOCATION:${pick('Room 1\\nA', '')}`,
    allDay ? `DTSTART;VALUE=DATE:${date}` : `DTSTART${zone}:${at(hour)}${utc}`,
    allDay ? '' : pick(`DTEND${zone}:${at(hour + 1)}${utc}`, 'DURATION:PT1H30M', ''),
    rule ? `RRULE:${rule}` : '',
    rnd() < 0.2 ? `EXDATE${zone}:${date}T${String(hour).padStart(2, '0')}3000${utc}` : '',
    rnd() < 0.15 ? `RECURRENCE-ID${zone}:${date}T${String(hour).padStart(2, '0')}3000${utc}` : '',
    rnd() < 0.1 ? 'STATUS:CANCELLED' : '',
    'BEGIN:VALARM',
    'DESCRIPTION:skip',
    'END:VALARM',
    'END:VEVENT',
  ].filter(Boolean);
};
const calendar = () =>
  ['BEGIN:VCALENDAR', 'X-WR-CALNAME:My Calendar', ...Array.from({ length: int(1, 6) }, (_, i) => vevent(i)).flat(), 'END:VCALENDAR'].join('\r\n');

const T0 = Date.parse('2026-12-10T14:00:00Z');
const ms = () => T0 + int(0, 7 * 1440) * 60000;
const rawExport = () =>
  list(8, (i) => {
    const s = ms();
    return pick(
      { type: 300002, samplePoints: [{ key: 'SPORT_GOAL_ACHIEVEMENT_DATA', startTime: s, endTime: s + 1000, value: JSON.stringify({ stepUserValue: int(0, 12000) }) }] },
      { type: 9, samplePoints: Array.from({ length: 4 }, (_, k) => ({ key: pick('PROFESSIONAL_SLEEP_DEEP', 'PROFESSIONAL_SLEEP_SHALLOW', 'PROFESSIONAL_SLEEP_WAKE', 'PROFESSIONAL_SLEEP_NOON'), startTime: s + k * 3000000, endTime: s + (k + 1) * 3000000 })) },
      { type: 500024, samplePoints: [{ key: 'RESTING_HEART_RATE', startTime: s, endTime: s, value: `{"restBpm":${int(20, 90)}}` }] },
      { recordDay: 20261210 + int(0, 6), sportDataUserData: [{ deviceCode: 1, startTime: s, sportType: 4, sportBasicInfos: [{ steps: int(0, 200) }, { steps: '30' }] }] },
      { startTime: s, summaryData: { sportType: pick(257, 258, 999), sportId: `s${i}`, totalTime: int(1, 90) * 60000, totalDistance: int(0, 9000), totalSteps: int(0, 9000) } }
    );
  });
const genericDays = () => ({
  data: list(6, () => ({
    ...pick({ date: '2026-12-11' }, { recordDay: 20261212 }, { endTime: ms(), startTime: ms() - 28800000 }, { logDate: '20261213' }),
    ...pick({ sleepHours: 7.25, score: 88, deepSleepTime: 90 }, { value: '{"steps":"5400","avgStress":33}' }, { restingHr: 61.4 }, { totalSleepTime: 2000 }),
  })),
});
const samplePayload = () => ({
  group: [
    {
      sampleSet: [
        {
          samplePoints: list(8, () => {
            const s = ms();
            const [dataTypeName, fieldName, v] = pick(
              ['com.huawei.continuous.steps.delta', 'steps_delta', int(1, 500)],
              ['com.huawei.continuous.sleep.fragment', 'sleep_state', int(1, 5)],
              ['com.huawei.daily_activity_summary', pick('steps', 'exerciseTime', 'stepsGoal', 'activeCalories'), int(0, 9000)],
              ['com.huawei.continuous.distance.delta', 'distance', int(0, 900) + 0.5],
              ['com.huawei.continuous.calories.burnt', 'calories_total', int(0, 300)],
              ['com.huawei.instantaneous.resting_heart_rate', 'bpm', int(40, 90)],
              ['com.huawei.instantaneous.stress', 'score', int(1, 99)]
            );
            return { dataTypeName, startTime: s * 1e6, endTime: (s + 5400000) * 1e6, value: [{ fieldName, integerValue: v }] };
          }),
        },
      ],
    },
  ],
});
const activityPayload = () => ({
  activityRecord: list(4, (i) => {
    const s = ms();
    return {
      id: maybe(`a${i}`),
      name: pick('Morning walk', 'Trail', ''),
      activityType: 5,
      startTime: s,
      endTime: s + int(1, 100) * 60000,
      activitySummary: { dataSummary: [{ dataTypeName: 'com.huawei.distance.total', value: [{ fieldName: 'distance', floatValue: int(0, 9000) + 0.4 }] }, { dataTypeName: 'com.huawei.steps.total', value: [{ fieldName: 'steps', integerValue: int(0, 9000) }] }] },
    };
  }),
});
const googleItems = () => ({
  items: list(6, (i) => ({
    id: `ev${i}`,
    status: pick('confirmed', 'cancelled'),
    summary: word(),
    eventType: pick('default', 'birthday', 'workingLocation'),
    start: pick({ date: day(5) }, { dateTime: `${day(5)}T09:30:00+08:00` }),
    end: pick({ dateTime: `${day(5)}T18:00:00-05:00` }, undefined),
  })),
});
const movementDay = () => ({ logDate: past(), steps: maybe(int(0, 12000)), distanceMeters: maybe(int(0, 9000)), activeCalories: maybe(int(0, 500)), activeMinutes: maybe(int(0, 90)), stepsGoal: maybe(pick(0, 5000)), activeCaloriesGoal: maybe(300), activeMinutesGoal: maybe(30) });
const reminderContext = () => ({
  date: TODAY,
  minutesNow: int(0, 1439),
  weekday: pick(0, 0, 3),
  morningDone: bool(),
  nightDone: bool(),
  waterCups: int(0, 8),
  waterGoal: pick(0, 8),
  debts: list(3, (i) => ({ id: `d${i}`, title: 'SPayLater', remainingCentavos: pick(0, 123456, 100000), dueDate: d.dates.addCalendarDays(TODAY, int(0, 4)) })),
  week: { spentCentavos: int(0, 900000), budgetCentavos: maybe(500000), checkinStreak: int(0, 20), steps: maybe(int(0, 90000)) },
});
const reminderRaw = () => pick(null, {}, { water: false, waterEveryHours: pick('3', 9, 1), morningTime: pick('07:15', '7:15'), billDaysBefore: [1, 3, '0', 99, 3] }, { nightTime: '23:00', bills: bool(), billDaysBefore: 'x' });
const intervalsDay = () => ({ logDate: TODAY, sleepMinutes: maybe(pick(400, 430)), sleepScore: maybe(pick(80, 81)), restingHr: maybe(pick(55, 60)), steps: maybe(int(1, 9000)) });
const sixBlocks = () => Array.from({ length: int(0, 6) }, (_, i) => block(i));
const sessions = () => list(4, () => ({ category: pick('studies', 'work', 'learning', null), durationSeconds: int(0, 9000) }));
const learn = () => ({ description: word(), merchant: maybe(word()) });
const rules = () => list(5, () => ({ keyword: word(), categoryId: pick('food', 'transport'), subcategoryId: maybe('s1') }));
const account = () => ({ name: pick('GCash', 'Maya Wallet', 'BPI', 'Coins'), type: pick('ewallet', 'bank', 'Digital Bank', 'cash_stash', 'cash') });
const channel = () => pick('GCash', 'Maya', 'Bank', 'Cash', 'Other');

// Diary songs, books and notes.
const planNotes = (i) => ({ planDate: d.dates.addCalendarDays(TODAY, int(-4, 2)), id: `p${i}`, hydrationCups: 3, dailyNotes: pick('', ' ', 'Bought rice'), eodWin: pick('', 'Passed'), eodGratitude: '', eodTomorrowPlan: pick('', 'Call  Nanay ') });
const firstThing = () => pick('', '  ', 'Clean dishes', ' clean   DISHES ', 'Pay bills', 'x'.repeat(200));
const link = () => pick('https://a.test/x?y=1', ' https://A.test ', 'http://a.test', 'https://me:pw@a.test/', 'javascript:alert(1)', 'https://', 'nope', '', null, 'https://a.test/a b', `https://a.test/${'y'.repeat(600)}`);
const songTitle = () => pick('Multo', 'Tingin (feat. Janine Teñoso)', 'Raining in Manila', 'Pano', '夜に駆ける', 'がんばれ', '밤편지 (Through the Night)', 'Multo - Karaoke Version', 'Love Story [Live]', 'Ангел', 'Lemon', '', 'mine!!', 'Love wins all');
const songArtist = () => pick('Cup of Joe', 'Cup of Joe & Janine Teñoso', 'Lola Amour', 'IU', 'IV of Spades ft. Someone', 'YOASOBI', 'Zack Tabudlo, Moira', 'Taylor Swift', 'Kenshi Yonezu', '', 'Ben&Ben');
const song = () => ({ title: songTitle(), artist: songArtist() });
const moodWord = () => pick('Happy', 'Calm', 'Excited', 'Grateful', 'Inspired', 'Tired', 'Anxious', 'Sad', 'Frustrated', 'Yearning');
const songHit = () => ({ provider: 'deezer', id: '1', ...song(), album: pick('Silakbo', 'Karaoke Hits', 'Single'), durationMs: 1, previewUrl: maybe('https://p.test/a'), artworkUrl: null, externalUrl: null });
const songScope = () => pick('All', 'Mixed', 'OPM', 'Western', 'Korean', 'Chinese', 'Japanese');
const tasteInput = () => ({ mood: moodWord(), likedSongs: list(4, () => ({ ...song(), mood: pick('Happy', 'sad', '') })), dislikedSongs: list(2, song), skippedSongs: list(3, song), favoriteArtists: list(3, songArtist), listening: { topArtists: list(12, songArtist), topTracks: list(3, song) } });
const rankable = () => ({ ...song(), origin: pick('ai', 'ai', 'curated'), aiRank: int(0, 14), fromListeningPool: bool(), hasPreview: bool() });
const spending = () => pick('Angkas to school', 'grab food jollibee', 'Grab', 'iced coffee', 'print thesis', 'GLOBE load', 'bo\'s coffee', 'random thing', 'Mercury Drug biogesic', 'netflix', 'pet food', 'gift', 'SM', 'halo-halo', 't-shirt', '7-eleven', '');
const spendCategories = () => [
  { key: 'food', label: 'Food & Drinks', subcategories: [{ key: 'beverages', label: 'Drinks' }, { key: 'x1', label: 'Cravings' }, { key: 'eating_out', label: 'Eating out' }] },
  { key: pick('transport', 'c-9'), label: 'Transport', subcategories: pick([], [{ key: 'grab_taxi', label: 'Grab' }, { key: 'motor_taxi', label: 'Angkas' }]) },
  ...pick([], [{ key: 'bills', label: 'Bills', subcategories: [{ key: 'load', label: 'Load' }] }, { key: 'culture', label: 'Fun' }, { key: 'Education', label: 'School' }]),
];
const subject = () => pick('Romance fiction', 'Fantasy fiction', 'Magic', 'Science fiction', 'Mystery', 'History', 'Poetry', 'Fiction', 'Nonfiction', 'Programming', 'Self-help', 'Love stories', 'Cats');
const bookTitle = () => pick('ABNKKBSNPLAko?!', 'Dekada ’70', 'The Hobbit', 'The Hobbit: or There and Back', 'Noli Me Tángere', 'Ang Mutya ng Section E', '', 'Æsop', 'Harry Potter: Book 1', 'Harry Potter: Book 2');
const writer = () => pick('Bob Ong', 'Lualhati Bautista', 'J. R. R. Tolkien', 'José Rizal', 'Rizal, José', 'eatmore2behappy');
const openLibrary = () => ({ docs: list(5, (i) => ({ key: pick(`/works/OL${i + 1}W`, `/works/OL${i + 1}W`, 7), title: pick(bookTitle(), null), author_name: pick([writer()], [writer(), 'X'], undefined), first_publish_year: pick(1999, '2001', undefined), number_of_pages_median: pick(310, 0, 1.5, undefined), cover_i: pick(5, -1, undefined), subject: pick([subject(), subject()], undefined), language: pick(['eng'], ['tgl', 'eng'], undefined) })) });
const hardcover = () => ({ data: { search: { results: { hits: list(5, (i) => ({ document: pick(null, { id: pick(`${i + 20}`, i + 20, 'x'), title: bookTitle(), author_names: pick([writer()], []), release_year: pick(2011, null), pages: pick(200, null), genres: pick([subject()], undefined), tags: pick(['Filipino'], ['cosy'], undefined), image: pick({ url: 'https://assets.hardcover.app/edition/1/a.jpg' }, { url: 'https://evil.test/a.jpg' }, null), contributions: [] }) })) } } } });
const description = () => ({ description: pick('A tale.\r\n\r\n\r\nOf two [cities](https://a.test).', { type: '/type/text', value: '**Bold** and *soft* <b>x</b> ([source][1])\n\n[1]: https://a.test\n\n----------\nAlso in:' }, `${'Long words here. '.repeat(120)}`, 'x'.repeat(1300), '', null, 5) });
const appleFeed = () => ({ feed: { results: list(5, (i) => ({ id: pick(`${i}`, i), name: ` ${songTitle()} `, artistName: songArtist(), artworkUrl100: pick('https://a.test/a.jpg', undefined), url: pick('https://a.test', null), genres: pick([{ name: 'OPM' }], [{ name: 'K-Pop' }, { name: 'Music' }], [{ name: 'Anime' }], [{ name: 'Mandopop' }], [{}, null], undefined) })) } });
const lrc = () => list(9, () => pick('[ar:Someone]', '[00:12.50] Hello  there', '[01:02.345][00:10] Twice', '♪', '[00:20.1] ♪ ♪', 'No time', '[Chorus]', '[verse 2: IU]', '', '[00:59.96]Near a minute')).join(pick('\n', '\r\n'));

const specs = {
  'money.parsePesoToCentavos': () => [pick('₱1,234.50', '12.345', 'abc', '-7.5', 19.99, 0.285, -2.505, '', ' 1 000 ', '90071992547409931')],
  'money.formatPHP': () => [int(-9999999, 99999999), pick({}, { showDecimals: true }, { showDecimals: false }, { discrete: true })],
  'money.computeBalanceFromLedger': () => [int(0, 9999), list(5, () => ({ direction: pick('inflow', 'outflow'), amountCentavos: int(-10, 9999) }))],
  'money.maskPesos': () => [pick('Pay ₱1,200.50 and ₱ 5 now', 'none', '₱.5')],
  'dates.getManilaWeekBounds': () => [day(500)],
  'dates.friendlyDate': () => [pick(day(400), 'x'), pick('long', 'short'), TODAY],
  'dates.friendlyTime': () => [pick(clock(), 'noon')],
  'savings.computeSavingsProgress': () => [{ targetCentavos: int(0, 1000000), savedCentavos: int(-5, 1100000), startDate: past(), deadline: day(90), todayDate: TODAY }],
  'savings.savingsGrowth': () => [list(3, () => ({ targetCentavos: int(0, 1000000), startDate: past(90), deadline: day(90), deposits: list(5, () => ({ date: past(), amountCentavos: int(-5000, 90000) })) })), TODAY],
  'savings.signedGoalMovementCentavos': () => [int(-999, 999), pick('withdrawal', 'deposit', null)],
  'savings.validateGoalWithdrawal': () => [{ savedCentavos: int(-5, 50), amountCentavos: int(-5, 50) }],
  'debt.validateDebtPaymentAmount': () => [int(-5, 50), int(-5, 50)],
  'debt.computeDebtStatus': () => [{ totalCentavos: int(0, 9999), paidCentavos: int(0, 12000), dueDate: day(6), todayDate: TODAY }],
  'debtChannels.getMatchingChannelForAccount': () => [account()],
  'debtChannels.validatePaymentChannelAccountMatch': () => [channel(), maybe(account(), 0.1)],
  'budget.sanitizeWeeklyAllowanceCentavos': () => [pick(-1, 0, 100.5, 2e10, 99)],
  'budget.computeCategoryLimitUsage': () => [int(0, 1200), pick(0, 1000)],
  'budget.computeWeeklyBudgetSummary': () => [int(-5, 9999), int(-5, 12000)],
  'budget.expensesInWeek': () => [list(8, expense), past(20)],
  'budget.summarizeOtherWeeks': () => [list(12, expense), TODAY],
  'budget.shiftMonthKey': () => [`2026-${String(int(1, 12)).padStart(2, '0')}`, int(-20, 20)],
  'budget.compareMonthSpending': () => [list(20, expense), pick('2026-12', '2026-11', '2026-10'), TODAY],
  'budget.budgetPace': () => [pick(0, 10000), int(0, 11000), int(0, 8)],
  'achievementsCravings.computeCravingTotals': () => [list(8, craving), 2026],
  'achievementsCravings.isCravingExpense': () => [expense(0)],
  'achievementsCravings.combineCravingsWithExpenses': () => {
    const cs = list(5, craving);
    const es = list(5, expense);
    if (cs[0] && es[0]) Object.assign(es[0], { title: cs[0].item.toUpperCase(), amountCentavos: Math.round(cs[0].price * 100), date: cs[0].wantedOn });
    return [cs, es, 2026];
  },
  'achievementsCravings.daysWaiting': () => [day(), TODAY],
  'financeMappers.normalizeDebtType': () => [pick('PayLater', 'pay later', 'LOAN', null, 'other', 'x')],
  'financeMappers.pickLatestConfirmationDate': () => [{ balanceConfirmedAt: maybe(iso()), lastConfirmedDate: maybe(day()), fallbackDate: maybe(day()), latestAdjustmentDate: maybe(day()), createdDate: TODAY }],
  'financeMappers.toDbTransactionDirection': () => [pick('Adjustment', 'expense'), pick('inflow', 'outflow')],
  'financeMappers.fromDbTransactionDirection': () => [pick('in', 'OUT', null, 'inflow'), pick('income', 'expense', null)],
  'categoryLearning.normalizeLearningText': () => [pick(word(), 'Cafe\u0301 ₱250 3pcs', 'ＦＵＬＬ width', 'SM-Hypermarket #12', null)],
  'categoryLearning.tokenizeLearningText': () => [word()],
  'categoryLearning.matchLearnedRule': () => [learn(), rules()],
  'categoryLearning.expenseSimilarity': () => [learn(), expense(0)],
  'categoryLearning.predictFromHistory': () => [learn(), list(14, expense), Date.parse('2026-12-16T04:00:00Z')],
  'activityHues.activityHue': () => [category(), word()],
  'categories.normalizeCategoryName': () => [pick('  A   b ', '', null, 'x'.repeat(50))],
  'planner.formatMinuteOfDay': () => [pick(0, 719.5, 720, 1440, 2000, -4, 605)],
  'planner.categorizeSmartQueues': () => [list(8, task), TODAY],
  'planner.detectUnaccomplishedWeekTasks': () => [list(8, task), '2026-12-14', '2026-12-20'],
  'planner.buildWeeklyReviewSnapshot': () => [{ referenceDate: day(), completedCount: int(-1, 5), unaccomplishedTasks: list(4, task), dispositions: { t0: 'dropped' } }],
  'planner.computeProjectProgress': () => [{ id: 'p0', targetDate: maybe(day()) }, list(8, task), TODAY],
  'planner.buildQuietFinanceMarkers': () => [{ debts: list(4, (i) => ({ id: `d${i}`, title: 'Loan', dueDate: day(), remainingCentavos: pick(0, 500), status: pick('active', 'paid') })), savingsGoals: list(4, (i) => ({ id: `s${i}`, title: 'Trip', deadline: day(), remainingCentavos: 900, isCompleted: bool() })) }],
  'taskList.splitTaskList': () => [list(10, task), pick(TODAY, day(3)), TODAY],
  'taskList.calendarDay': () => [list(8, task), list(6, block), TODAY],
  'taskList.dayTaskProgress': () => [list(8, task)],
  'taskList.canStarTask': () => [list(8, task), task(1)],
  'taskList.starPlace': () => [list(8, task), task(1)],
  'taskList.planTaskArrange': () => [list(8, task), `t${int(0, 8)}`],
  'taskList.overdueLabel': () => [past(), TODAY],
  'taskBlocks.taskFromBlock': () => [block(0), '2026-12-16T01:00:00.000Z'],
  'taskBlocks.taskPatchFromBlock': () => {
    const b = block(0);
    return [b, { ...b, ...pick({ title: 'New' }, { isCompleted: !b.isCompleted }, { endMinute: b.endMinute + 30, category: 'Walk' }, {}) }, list(3, block), '2026-12-16T01:00:00.000Z'];
  },
  'taskBlocks.blockPatchFromTask': () => {
    const t = task(0);
    return [t, { ...t, ...pick({ title: 'N'.repeat(170) }, { status: pick('done', 'not_started') }, { scheduledDate: maybe(day(2)) }, { priority: 'low', category: 'Walk' }) }, { ...block(0), planDate: t.scheduledDate ?? TODAY }];
  },
  'routineSuggestions.routineKindOf': () => [{ name: pick('Morning', 'Evening reset', 'Gym'), icon: pick('sun', 'moon', 'x') }],
  'routineSuggestions.missingSuggestedSteps': () => [pick('morning', 'night'), pick([], ['STUDY', 'read a book: 3 pages', ' Night  skincare']), pick(0, 1, 10, 500)],
  'checklist.computeChecklistProgress': () => [list(9, () => pick({ completed: bool() }, { status: 'Done' }))],
  'meals.buildMealWeek': () => ['2026-12-14', list(6, (i) => ({ id: `m${i}`, date: d.dates.addCalendarDays('2026-12-14', int(0, 6)), slot: pick(...d.meals.MEAL_SLOTS), title: 'Adobo' })), list(10, expense)],
  'meals.mealsToCopy': () => [mealWeek('2026-12-07'), mealWeek('2026-12-14'), TODAY],
  'meals.usualMeals': () => [pick('lunch', 'dinner', 'breakfast'), list(30, expense)],
  'focus.focusMinutesByCategory': () => [sessions()],
  'focus.formatFocusMinutes': () => [pick(-3, 0, 25, 60, 95.5, 180)],
  'focus.computePlannedVsActual': () => [TODAY, sixBlocks(), sessions()],
  'goals.computeGoalProgress': () => [goal(0), list(4, () => ({ completed: bool() }))],
  'goals.computeSixAreaGoalSummary': () => [list(8, goal), list(10, (i) => ({ id: `s${i}`, goalId: `g${int(0, 7)}`, completed: bool() }))],
  'goals.computeYearGoalDonut': () => [list(8, goal)],
  'dayTimeline.formatDurationShort': () => [pick(0, 15, 59.6, 60, 90, 120, -5)],
  'dayTimeline.buildDayTimeline': () => [sixBlocks(), maybe(int(0, 1440)), bool()],
  'dayTimeline.layoutTimeGrid': () => [sixBlocks()],
  'dayTimeline.gridHourRange': () => [sixBlocks()],
  'energy.batteryCellFill': () => [level(), pick(4, 3, 5)],
  'energy.sleepMinutesBetween': () => [pick(clock(), '9:30', 'x'), clock()],
  'energy.classifySleepQuality': () => [sleepMin()],
  'energy.computeDailyFocusCapacityMinutes': () => [{ energyLevel: level(), sleepMinutes: sleepMin(), cyclePhase: phase() }],
  'energy.buildDeterministicDayPlan': () => [{ date: TODAY, energyLevel: level(), sleepMinutes: sleepMin(), cyclePhase: phase(), cycleDay: maybe(int(0, 30)), discreteMode: bool(), tasks: list(7, task) }],
  'energy.computePersonalPatternStats': () => [list(12, energyLog), pick({}, { [TODAY]: ['Happy', 'Tired'], [past(5)]: [] })],
  'sharedDay.resolveCheckinEnergy': () => [maybe(int(1, 5)), level()],
  'sharedDay.top3ForDate': () => [list(10, task), TODAY],
  'sharedDay.resolvePriorities': () => [list(2, () => ({ text: 'a', done: bool() })), list(2, (i) => ({ id: `${i}`, title: 'b', done: bool() }))],
  'sharedDay.planTop3Sync': () => [list(4, () => ({ text: word(), done: bool() })), list(3, (i) => ({ id: `t${i}`, title: word(), done: bool() }))],
  'sharedDay.shouldCopyPositiveToWin': () => [pick('a', ' '), pick('b', ''), pick('b ', '', 'c')],
  'firstUse.normalizeWaterGoal': () => [pick(8, '12', 0, 21, 'x', 7.5)],
  'firstUse.cleanDisplayName': () => [pick('  Ana  Maria ', '', 'y'.repeat(60))],
  'habits.getHabitTreeStage': () => [pick(-1, 0, 0.4, 39.5, 40, 69, 70, 99.5, 100, 140)],
  'habits.computeHabitStreaks': () => [list(30, () => past(40)), int(0, 7), TODAY],
  'habits.computeScheduledStreaks': () => [list(30, () => past(40)), [1, 3, 5], TODAY],
  'habits.normalizeDaysOfWeek': () => [pick(null, [], [1, 1, 9, 2.5, 0], [0, 1, 2, 3, 4, 5, 6])],
  'habits.describeHabitDays': () => [pick(null, [0], [1, 2, 3, 4, 5], [6, 0], [1, 3, 5])],
  'habits.computeMonthlyHabitAnalytics': () => [{ habits: list(4, habit), logs: list(40, habitLog), year: 2026, month: pick(2, 11, 12), todayStr: TODAY }],
  'habits.computeYearlyHabitDashboard': () => [{ habits: list(4, habit), logs: list(40, habitLog), energyLogs: list(10, energyLog), year: 2026, todayStr: TODAY }],
  'checkins.normalizeEmotions': () => [list(6, () => pick('happy', 'sad', 'bogus', 'tired', 'bored'))],
  'checkins.normalizePriorities': () => [list(5, () => pick({ text: word(), done: bool() }, { text: 'z'.repeat(130) }))],
  'checkins.suggestedCheckinPart': () => [checkin(), int(0, 23)],
  'checkins.toGridDay': () => [checkin(), { sleepMinutes: maybe(400), steps: maybe(5000), habitsDone: ['h1'] }],
  'checkins.waterTotals': () => [list(5, checkin)],
  'checkins.checkinMoodLabelsByDate': () => [list(4, checkin)],
  'checkins.applyCheckinPatch': () => [checkin(), pick({ part: 'morning', energy: null, priorities: [{ text: ' a ' }] }, { part: 'night', emotions: ['sad', 'x'], habits: { read: true }, song: { title: 'A', artist: 'B' } }, { part: 'edit', positive: ' ok ', moments: { friends: false } }), '2026-12-16T01:00:00.000Z'],
  'cycle.classifyCycleDayPhase': () => [int(-1, 60), int(15, 50), int(1, 12)],
  'cycle.computeCycleStatus': () => [TODAY, cycleSettings(), cycleLogs()],
  'cycle.buildCycleCalendarMap': () => [2026, pick(2, 12), cycleSettings(), cycleLogs()],
  'fitness.clampDailyStepGoal': () => [pick(null, 'x', 5049, 5050, 1, 99999, '7000')],
  'fitness.computeFitnessStreak': () => [{ today: TODAY, goalSteps: 5000, days: list(25, () => ({ date: day(15), steps: maybe(int(3000, 9000), 0.1) })), activityDates: list(10, () => day(15)) }],
  'fitness.dueWalkStreakRewards': () => [{ currentStreak: pick(0, 7, 31, 100), currentStreakStartDate: maybe('2026-09-01', 0.2) }],
  'intervals.parseIntervalsWellness': () => [pick(null, {}, list(6, () => ({ id: pick(past(), 'bad', 5), sleepSecs: pick(0, 27000, 99999, null), sleepScore: pick(80, 0), restingHR: pick(55, 500), steps: pick(0, 4321, '9') })))],
  'intervals.parseIntervalsActivities': () => [list(5, (i) => ({ id: pick(`i${i}`, i, null), ...pick({ start_date: '2026-12-15T22:30:00Z' }, { start_date_local: '2026-12-16T05:10:00' }, {}), moving_time: pick(0, 1800, null), elapsed_time: pick(2000, null), type: pick('Walk', 'Hike', 'VirtualRide', 'Swim'), distance: pick(0, 2500.6) }))],
  'intervals.mergeWatchDay': () => [intervalsDay(), maybe({ ...intervalsDay(), bedtime: maybe('22:00', 0.7), source: pick('huawei_api', 'manual') }, 0.2)],
  'reminders.normalizeReminderSettings': () => [reminderRaw()],
  'reminders.dueReminders': () => [d.reminders.normalizeReminderSettings(reminderRaw()), reminderContext(), pick([], [`checkin-morning:${TODAY}`])],
  'companion.computeStarsFromLedger': () => [list(8, () => ({ deltaStars: int(-20, 20) }))],
  'companion.resolveChestyStage': () => [pick(-4, 0, 39, 40, 119, 259, 400, 500, 999)],
  'companion.computeNextCheckinStreak': () => [{ todayStr: TODAY, lastCheckinDate: maybe(past(2)), currentStreak: int(0, 9), bestStreak: int(0, 9) }],
  'ics.parseIcsCalendar': () => [pick('', 'hello', calendar(), calendar(), calendar()), TODAY],
  'icsFeed.parseIcsFeed': () => [calendar(), { fromDate: '2026-10-17', toDate: '2027-06-14' }],
  'googleCalendar.buildGoogleCalendarAuthUrl': () => [{ clientId: 'id.apps', redirectUri: 'https://a.test/cb', state: 'a.b-c_d' }],
  'googleCalendar.pickVisibleCalendars': () => [{ items: list(5, (i) => ({ id: `c${i}`, summary: pick('School', 'holidays', 'Ánimo', ''), summaryOverride: maybe('Mine', 0.7), selected: pick(true, false, undefined), primary: i === 2, backgroundColor: maybe('#fff') })) }],
  'googleCalendar.mapGoogleEvents': () => [{ id: 'c', name: 'School', color: null, primary: true }, googleItems(), { fromDate: '2026-12-01', toDate: '2026-12-31' }],
  'huawei.buildHuaweiAuthorizeUrl': () => [{ clientId: '1', redirectUri: 'https://a.test/cb', state: 's.t' }],
  'huawei.parseHuaweiImport': () => [pick(rawExport(), rawExport(), genericDays(), null, 'x')],
  'huawei.parseHuaweiCloudSamples': () => [[samplePayload(), null, samplePayload()]],
  'huawei.describeHuaweiCloudPayloadShape': () => [[samplePayload()]],
  'huawei.parseHuaweiCloudActivities': () => [[activityPayload()]],
  'huawei.describeHuaweiActivityPayloadShape': () => [[activityPayload()]],
  'huaweiMovement.parseHuaweiMovementDays': () => [[samplePayload(), samplePayload()]],
  'huaweiMovement.movementRings': () => [movementDay(), pick(null, 6000)],
  'huaweiMovement.movementYearTotals': () => [2026, list(20, movementDay), list(6, () => ({ activityDate: past(), kind: pick('walk', 'run', 'hike', 'other'), distanceMeters: maybe(int(0, 9999)), durationMinutes: 30 })), pick(null, 5000)],
  'dayNotes.hasDayNotes': () => [planNotes(0)],
  'dayNotes.pastDayNotes': () => [list(6, planNotes), TODAY],
  'dayNotes.findFirstThingTask': () => [list(8, task), day(3), firstThing()],
  'dayNotes.planFirstThing': () => [list(8, task), day(3), firstThing(), firstThing()],
  'achievementsCravings.normalizeProofUrl': () => [link()],
  'achievementsCravings.canWriteLetterFor': () => [int(2025, 2028), pick('2026-11-30', '2026-12-01', '2027-01-04', '2026-06-01')],
  'achievementsCravings.countWords': () => [pick('', '  ', 'one', ' two  words ', 'a\nb\tc')],
  'bookshelf.getDefaultBookTitle': () => [2026, int(0, 13)],
  'bookshelf.getDefaultSpineColor': () => [int(0, 13)],
  'bookshelf.validateMemoryPhotoUpload': () => [{ mimeType: pick('image/webp', 'image/webp', 'image/png', ' IMAGE/WEBP '), byteSize: pick(1, 0, 512000, 512001, 400000), existingPhotosCount: pick(0, 4, 5), width: pick(800, 0, 1600, 5000), height: pick(600, 1601, 99) }],
  'bookshelf.buildMemoryStorageKeys': () => ['u1', 2026, int(1, 12), 'photo'],
  'pursuits.clampPage': () => [pick(-4, 10.5, 99999999, 30), pick(null, 20, 300)],
  'pursuits.normalizeCourseUrl': () => [link()],
  'books.genresFromSubjects': () => [list(6, subject)],
  'books.parseOpenLibrarySearch': () => [pick(openLibrary(), openLibrary(), null, { docs: 'x' })],
  'books.parseHardcoverSearch': () => [pick(hardcover(), hardcover(), null, {})],
  'books.mergeBookResults': () => [pick('hobbit', 'bob ong', 'noli me tangere', ''), d.books.parseOpenLibrarySearch(openLibrary()), d.books.parseHardcoverSearch(hardcover())],
  'books.parseWorkDescription': () => [description()],
  'books.findSameBook': () => [list(6, () => ({ title: bookTitle(), author: maybe(writer()) })), bookTitle(), maybe(writer())],
  'categorizer.classifyExpenseLocally': () => [{ description: spending(), merchant: maybe(spending(), 0.6), useSubcategories: rnd() < 0.8, categories: spendCategories() }],
  'songs.normalizeTrackText': () => [pick(songTitle(), songArtist(), 'Ñ É ΐ Ё Å')],
  'songs.buildSpotifySearchUrl': () => [songTitle(), songArtist()],
  'songs.scoreLiveTrackMatch': () => [songTitle(), songArtist(), songHit()],
  'songs.pickBestLiveTrackMatch': () => [songTitle(), songArtist(), list(8, songHit), pick(28, 35)],
  'songs.pickCuratedRealSongs': () => [{ mood: moodWord(), energy: pick('low', 'medium', 'high'), content: pick('', 'Miss ko na siya, quiet longing and soft nights', 'Finally free! Dancing with friends, joyful'), themes: list(2, () => pick('affection', 'growth', 'heartbreak')), languagePreference: songScope(), detectedLanguage: pick('Taglish', 'English'), limit: pick(6, 8), favoriteArtists: list(3, songArtist), favoriteGenres: list(2, () => pick('K-Pop', 'OPM Indie', 'J-Pop / City Pop', 'Mandopop / C-Pop', ' ')), likedSongs: list(3, song), dislikedSongs: list(2, song), excludeTitles: list(5, () => pick(...d.songs.CURATED_REAL_SONGS).title) }],
  'songRanking.songKey': () => [songTitle(), songArtist()],
  'songRanking.rankSongs': () => [list(14, rankable), tasteInput(), { limit: 6, maxPerArtist: pick(1, 2) }],
  'songRanking.listeningPoolTags': () => [{ mood: moodWord(), energy: pick('low', 'high'), languagePreference: songScope() }],
  'songRanking.parseLastfmTracks': () => [pick(null, {}, { tracks: { track: [{ name: ' A ', artist: { name: 'B' } }, { name: 'C', artist: 'D' }, { name: 5 }, { name: 'E' }] } }, { similartracks: { track: { name: 'One', artist: { name: 'Two' } } } })],
  'songRanking.buildListeningPool': () => [list(3, () => list(9, song)), ['multo::cup of joe'], ['lemon'], pick(45, 5)],
  'charts.parseAppleChartFeed': () => [pick(appleFeed(), appleFeed(), null)],
  'charts.parseItunesLookup': () => [{ results: list(4, (i) => ({ trackId: pick(i, `${i}`), previewUrl: pick('https://p.test', '', undefined), trackTimeMillis: pick(1000, undefined), collectionName: pick('Album', undefined) })) }],
  'lyrics.parseLrcLyrics': () => [lrc()],
  'lyrics.parsePlainLyrics': () => [lrc()],
};

const out = [];
for (const [fn, make] of Object.entries(specs)) {
  const [mod, name] = fn.split('.');
  const seen = new Set();
  for (let i = 0; i < cases; i += 1) {
    const args = JSON.parse(JSON.stringify(make()));
    const key = JSON.stringify(args);
    if (seen.has(key)) continue;
    seen.add(key);
    const call = structuredClone(args);
    if (fn === 'reminders.dueReminders') call[2] = new Set(call[2]);
    if (fn === 'songRanking.rankSongs') call[1] = d.songRanking.buildTasteSignals(call[1]);
    if (fn === 'songRanking.buildListeningPool') {
      call[1] = new Set(call[1]);
      call[2] = new Set(call[2]);
    }
    let result;
    try {
      let value = d[mod][name](...call);
      if (value instanceof Map) value = Object.fromEntries(value);
      result = { out: JSON.parse(JSON.stringify(value) ?? 'null') };
    } catch (error) {
      result = { error: error.message };
    }
    out.push({ fn, args, ...result });
  }
}
writeFileSync(outFile, `[\n${out.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`${out.length} cases for ${Object.keys(specs).length} functions`);
