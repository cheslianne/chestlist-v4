// Records what apps/api answers, for test/route_parity_test.dart to hold the
// Dart server to. Run from the repository root:
//
//   npx tsx services/dart-engine/tool/record_route_parity.mjs
//
// Both servers talk to the same fake Supabase (test/support/fake_supabase.dart)
// with the same clock and the same outside answers.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const engine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(engine, 'test/fixtures/route_parity.json');

const ANA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BEN = 'bbbbbbbb-0000-4000-8000-000000000002';
const NO_ID = '99999999-0000-4000-8000-000000000009';
const NOW = '2026-07-15T04:00:00.000Z'; // Wednesday noon in Manila
const DAY = '2026-07-15';

const env = {
  NODE_ENV: 'test',
  APP_URL: 'http://localhost:3000',
  SUPABASE_URL: 'http://supabase.test',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  DIARY_ENCRYPTION_KEY: 'ab'.repeat(32),
  HEALTH_TOKEN_ENCRYPTION_KEY: 'cd'.repeat(32),
  GROQ_API_KEY: 'test-groq-key',
  HUAWEI_CLIENT_ID: 'test-huawei-id',
  HUAWEI_CLIENT_SECRET: 'test-huawei-secret',
  INTERVALS_API_KEY: 'test-intervals-key',
  INTERVALS_USER_EMAIL: 'ana@example.test',
};

// [method, path, body, { save, as, headers }]. `{{name}}` is a saved value.
const get = (url, more) => ['GET', url, undefined, more];
const post = (url, body, more) => ['POST', url, body, more];
const put = (url, body, more) => ['PUT', url, body, more];
const patch = (url, body, more) => ['PATCH', url, body, more];
const del = (url, more) => ['DELETE', url, undefined, more];
const save = (name, where) => ({ save: { [name]: where } });

const F = '/api/v1/finances';
const P = '/api/v1/planner';
const E = '/api/v1/energy-cycle';
const W = '/api/v1/integrations/huawei';
const I = '/api/v1/integrations/intervals';
const R = '/api/v1/reminders';
const C = '/api/v1/companion';

const groq = (answer) => ({
  match: 'api.groq.com',
  body: { choices: [{ message: { content: JSON.stringify(answer) } }] },
});

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:class-1',
  'SUMMARY:Biology class',
  'DTSTART;TZID=Asia/Manila:20260713T090000',
  'DTEND;TZID=Asia/Manila:20260713T103000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:party-1',
  'SUMMARY:Birthday\\, at home',
  'DTSTART:20260718T100000Z',
  'DTEND:20260718T120000Z',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64, 7),
]).toString('base64');

const scenarios = [
  {
    name: 'sign-in',
    steps: [
      get(`${F}/snapshot`, { as: null }),
      get(`${F}/snapshot`, { as: 'jwt-nobody' }),
      get(`${P}/dashboard`, { as: null }),
      get('/api/v1/habits', { as: null, headers: { authorization: 'Basic abc' } }),
      get('/api/v1/checkins/day', { as: 'jwt-nobody' }),
      get(C, { as: null }),
      get(R, { as: null }),
      get(`${E}/dashboard`, { as: null }),
      get(`${W}/status`, { as: null }),
      post(`${I}/sync`, {}, { as: null }),
      get('/api/v1/compass/goals', { as: 'jwt-nobody' }),
    ],
  },
  {
    name: 'finances',
    steps: [
      get(`${F}/snapshot`),
      post(`${F}/accounts`, { name: ' GCash ', type: 'ewallet', openingBalanceCentavos: 150000, last4: '1234' }, save('wallet', 'data.id')),
      post(`${F}/accounts`, { name: 'BPI', type: 'bank', openingBalanceCentavos: 1000000 }, save('bank', 'data.id')),
      post(`${F}/accounts`, { name: '', type: 'wallet', openingBalanceCentavos: 1.5 }),
      post(`${F}/accounts`, { type: 'bank', last4: '12345' }),
      post(`${F}/transactions`, { accountId: '{{wallet}}', type: 'expense', direction: 'outflow', amountCentavos: 12345, description: 'Jollibee lunch', category: 'food', date: DAY, time: '12:30' }, save('tx', 'data.id')),
      post(`${F}/transactions`, { accountId: '{{bank}}', type: 'income', direction: 'inflow', amountCentavos: 2500000, description: 'Allowance', date: '2026-07-13' }),
      post(`${F}/transactions`, { accountId: '{{bank}}', toAccountId: '{{wallet}}', type: 'transfer', direction: 'outflow', amountCentavos: 50000, description: 'Top up' }),
      post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: 99.5, description: 'x' }),
      post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: 0, description: ' ' }),
      post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: -5, description: 'x', date: '2026-02-30', category: 'Bad Key' }),
      post(`${F}/transactions`, { accountId: NO_ID, type: 'expense', direction: 'outflow', amountCentavos: 100, description: 'Not my account' }),
      post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: 100, description: 'Coffee', externalRef: 'ref-1' }),
      post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: 100, description: 'Coffee', externalRef: 'ref-1' }),
      ...[1, 2].map(() => post(`${F}/transactions`, { type: 'expense', direction: 'outflow', amountCentavos: 700, description: 'Jeep' }, { headers: { 'idempotency-key': 'tap-1' } })),
      post(`${F}/accounts/{{wallet}}/balance`, { targetBalanceCentavos: 200000, confirmedDate: DAY }),
      post(`${F}/accounts/{{wallet}}/balance`, { targetBalanceCentavos: 200000, confirmedDate: DAY }),
      post(`${F}/accounts/${NO_ID}/balance`, { targetBalanceCentavos: 1 }),
      post(`${F}/accounts/not-an-id/balance`, { targetBalanceCentavos: 1 }),
      put(`${F}/budget`, { weeklyBudgetCentavos: 300000 }),
      put(`${F}/budget`, { weeklyBudgetCentavos: -1 }),
      post(`${F}/goals`, { title: 'Laptop', targetCentavos: 100000, startDate: '2026-07-01', deadline: '2026-12-31', backingAccount: 'BPI' }, save('goal', 'data.id')),
      post(`${F}/goals`, { title: 'Laptop', targetCentavos: 0, deadline: 'soon' }),
      post(`${F}/goals/{{goal}}/deposits`, { amountCentavos: 60000, date: DAY, fromAccountName: 'GCash', fromAccountId: '{{wallet}}', backingAccountId: '{{bank}}', externalRef: 'dep-1' }),
      post(`${F}/goals/{{goal}}/deposits`, { amountCentavos: 60000, date: DAY, fromAccountId: '{{wallet}}', backingAccountId: '{{bank}}', externalRef: 'dep-1' }),
      post(`${F}/goals/{{goal}}/deposits`, { amountCentavos: 40000 }),
      post(`${F}/goals/${NO_ID}/deposits`, { amountCentavos: 1 }),
      post(`${F}/goals/{{goal}}/withdrawals`, { amountCentavos: 25000, date: DAY, toAccountId: '{{wallet}}', backingAccountId: '{{bank}}' }),
      post(`${F}/goals/{{goal}}/withdrawals`, { amountCentavos: 900000 }),
      post(`${F}/debts`, { title: 'SPayLater', type: 'paylater', totalCentavos: 90000, dueDate: '2026-07-20', installmentCount: 3 }, save('debt', 'data.id')),
      post(`${F}/debts`, { title: 'x', totalCentavos: 1, dueDate: '2026-07-20', installmentCount: 0 }),
      post(`${F}/debts/{{debt}}/payments`, { amountCentavos: 30000, date: DAY, time: '09:15', channel: 'Maya', accountId: '{{wallet}}' }),
      post(`${F}/debts/{{debt}}/payments`, { amountCentavos: 70000 }),
      post(`${F}/debts/{{debt}}/payments`, { amountCentavos: 60000, channel: 'Cash' }),
      post(`${F}/debts/${NO_ID}/payments`, { amountCentavos: 1 }),
      get(`${F}/snapshot`),
      del(`${F}/transactions/{{tx}}`),
      del(`${F}/transactions/{{tx}}`),
      del(`${F}/transactions/nope`),
      get(`${F}/snapshot`),
      get(`${F}/snapshot`, { as: 'jwt-ben' }),
      post(`${F}/goals/{{goal}}/deposits`, { amountCentavos: 1 }, { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'tasks, projects and time blocks',
    steps: [
      post('/api/v1/compass/goals', { title: 'Graduate', lifeArea: 'career' }, save('goal', 'data.goal.id')),
      post('/api/v1/projects', { title: 'Thesis', lifeArea: 'career', goalId: '{{goal}}', targetDate: '2026-08-30' }, save('project', 'data.project.id')),
      post('/api/v1/projects', { title: '' }),
      get('/api/v1/projects'),
      patch('/api/v1/projects/{{project}}', { title: 'Thesis draft', status: 'completed' }),
      patch(`/api/v1/projects/${NO_ID}`, { title: 'x' }),
      post('/api/v1/tasks', { title: 'Write chapter 1', projectId: '{{project}}', priority: 'very_high', isTopThree: true, scheduledDate: DAY, estimatedMinutes: 90 }, save('task', 'data.task.id')),
      post('/api/v1/tasks', { title: 'Laundry', category: 'Home', dueDate: '2026-07-14' }, save('chore', 'data.task.id')),
      post('/api/v1/tasks', { title: 'x', estimatedMinutes: 2 }),
      post('/api/v1/tasks', { title: 'x', projectId: 'nope' }),
      get('/api/v1/tasks'),
      patch('/api/v1/tasks/{{chore}}', { status: 'done' }),
      patch('/api/v1/tasks/{{chore}}', { status: 'in_progress', scheduledDate: '2026-07-16' }),
      patch(`/api/v1/tasks/${NO_ID}`, { status: 'done' }),
      patch('/api/v1/tasks/{{chore}}', { status: 'later' }),
      post(`${P}/time-blocks`, { planDate: DAY, title: 'Deep work', taskId: '{{task}}', startMinute: 540, endMinute: 660, category: 'School' }, save('block', 'data.timeBlock.id')),
      post(`${P}/time-blocks`, { planDate: DAY, title: 'Gym', startMinute: 1020, endMinute: 1080, addToTasks: true }, save('gym', 'data.timeBlock.id')),
      post(`${P}/time-blocks`, { planDate: DAY, title: 'Walk', startMinute: 1100, endMinute: 1130 }, save('walk', 'data.timeBlock.id')),
      post(`${P}/time-blocks`, { planDate: DAY, title: 'Bad', startMinute: 600, endMinute: 600 }),
      get(`${P}/time-blocks?date=${DAY}`),
      get(`${P}/time-blocks`),
      patch(`${P}/time-blocks/{{block}}`, { isCompleted: true }),
      patch(`${P}/time-blocks/{{block}}`, { startMinute: 700 }),
      patch(`${P}/time-blocks/${NO_ID}`, { title: 'x' }),
      post(`${P}/time-blocks/{{walk}}/task`),
      post(`${P}/time-blocks/{{walk}}/task`),
      post(`${P}/time-blocks/${NO_ID}/task`),
      patch('/api/v1/tasks/{{task}}', { title: 'Write chapter one', status: 'done' }),
      get(`${P}/dashboard?date=${DAY}`),
      get(`${P}/dashboard`),
      del(`${P}/time-blocks/{{gym}}`),
      del(`${P}/time-blocks/{{gym}}`),
      del('/api/v1/tasks/{{task}}'),
      del('/api/v1/tasks/{{task}}'),
      del('/api/v1/projects/{{project}}'),
      del('/api/v1/projects/{{project}}'),
      get(`${P}/dashboard?date=${DAY}`, { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'meals, groceries, routines and categories',
    upstream: [groq({ readable: true, items: [{ name: 'Rice 5kg', price: 275.5 }, { name: 'Eggs', price: 120 }], total: 395.5 })],
    steps: [
      put(`${P}/meals`, { date: DAY, slot: 'lunch', title: 'Adobo' }),
      put(`${P}/meals`, { date: DAY, slot: 'lunch', title: 'Sinigang' }),
      put(`${P}/meals`, { date: '2026-07-08', slot: 'dinner', title: 'Tinola' }),
      put(`${P}/meals`, { date: DAY, slot: 'brunch', title: 'x' }),
      get(`${P}/meals?date=${DAY}`),
      get(`${P}/meals`),
      put(`${P}/meals`, { date: DAY, slot: 'lunch', title: '' }),
      post(`${P}/groceries`, { name: 'Rice', priceCentavos: 25000 }, save('rice', 'data.item.id')),
      post(`${P}/groceries`, { name: 'Eggs' }),
      post(`${P}/groceries`, { name: '', priceCentavos: -1 }),
      patch(`${P}/groceries/{{rice}}`, { bought: true }),
      patch(`${P}/groceries/{{rice}}`, {}),
      patch(`${P}/groceries/${NO_ID}`, { bought: true }),
      get(`${P}/meals?date=${DAY}`),
      post(`${P}/groceries/clear-bought`),
      del(`${P}/groceries/{{rice}}`),
      post(`${P}/groceries/scan-receipt`, { imageBase64: png }),
      post(`${P}/groceries/scan-receipt`, { imageBase64: 'x' }),
      get(`${P}/routines`),
      get(`${P}/routines?date=${DAY}`),
      post(`${P}/routines`, { name: 'Morning', icon: 'sun' }, save('routine', 'data.routine.id')),
      post(`${P}/routines`, { name: 'Night', icon: 'bed' }),
      post(`${P}/routines/{{routine}}/items`, { title: 'Drink water' }),
      get(`${P}/routines?date=${DAY}`, save('step', 'data.routines.2.items.0.id')),
      post(`${P}/routines/${NO_ID}/items`, { title: 'x' }),
      patch(`${P}/routines/{{routine}}`, { name: 'Slow morning' }),
      patch(`${P}/routines/{{routine}}`, {}),
      patch(`${P}/routine-items/{{step}}`, { title: 'Drink warm water' }),
      put(`${P}/routine-items/{{step}}/check`, { date: DAY, done: true }),
      put(`${P}/routine-items/{{step}}/check`, { date: DAY, done: true }),
      put(`${P}/routine-items/${NO_ID}/check`, { date: DAY, done: true }),
      put(`${P}/routine-items/{{step}}/check`, { date: 'x', done: true }),
      get(`${P}/routines?date=${DAY}`),
      put(`${P}/routine-items/{{step}}/check`, { date: DAY, done: false }),
      del(`${P}/routine-items/{{step}}`),
      del(`${P}/routine-items/{{step}}`),
      del(`${P}/routines/{{routine}}`),
      del(`${P}/routines/{{routine}}`),
      get(`${P}/categories`),
      post(`${P}/categories`, { name: '  Org   work ', color: 'sky', lifeArea: 'career' }, save('category', 'data.category.id')),
      post(`${P}/categories`, { name: 'org work' }),
      post(`${P}/categories`, { name: '', color: 'red' }),
      patch(`${P}/categories/{{category}}`, { name: 'Org', isArchived: true }),
      patch(`${P}/categories/${NO_ID}`, { name: 'Zzz' }),
      get(`${P}/categories`),
    ],
  },
  {
    name: 'day plan, focus, Sunday Reset and calendar file',
    steps: [
      get(`${P}/daily/${DAY}`),
      put(`${P}/daily/${DAY}`, { hydrationCups: 4, topFocus: 'Chapter 1', eodWin: 'Finished it' }),
      put(`${P}/daily/${DAY}`, { hydrationCups: 40 }),
      put(`${P}/daily/2026-7-1`, {}),
      get(`${P}/daily/${DAY}`),
      post(`${P}/focus-sessions`, { durationSeconds: 1500, label: 'Read', category: 'studies' }, save('focus', 'data.session.id')),
      post(`${P}/focus-sessions`, { durationSeconds: 0 }),
      post(`${P}/focus-sessions`, { durationSeconds: 600, sessionDate: '2026-07-14', startedAt: '2026-07-14T02:00:00Z', endedAt: '2026-07-14T02:10:00Z' }),
      del(`${P}/focus-sessions/{{focus}}`),
      del(`${P}/focus-sessions/{{focus}}`),
      post('/api/v1/tasks', { title: 'Move me', scheduledDate: '2026-07-14' }, save('a', 'data.task.id')),
      post('/api/v1/tasks', { title: 'Inbox me', scheduledDate: '2026-07-14' }, save('b', 'data.task.id')),
      get('/api/v1/reviews/sunday-reset'),
      get('/api/v1/reviews/sunday-reset?date=2026-07-19'),
      post('/api/v1/reviews/sunday-reset/complete', { weekDate: DAY, dispositions: { '{{a}}': 'moved_next_week', '{{b}}': 'inbox' }, nextWeekFocus: 'Rest', totalSpentCentavos: 120000, habitCompletionPct: 62.5 }),
      post('/api/v1/reviews/sunday-reset/complete', { dispositions: { '{{a}}': 'burned' } }),
      get('/api/v1/reviews/sunday-reset'),
      get('/api/v1/reviews/weekly'),
      get('/api/v1/tasks'),
      post(`${P}/import-ics`, { icsContent: ics, referenceDate: DAY }),
      post(`${P}/import-ics`, { icsContent: ics, preview: false, referenceDate: DAY }),
      post(`${P}/import-ics`, { icsContent: ics, preview: false, referenceDate: DAY }),
      post(`${P}/import-ics`, { icsContent: '' }),
      post(`${P}/import-ics`, { icsContent: 'hello' }),
      get(`${P}/dashboard?date=${DAY}`),
      get(`${P}/google-calendar/auth-url`),
      put(`${P}/google-calendar`, { url: 'https://example.test/feed.ics' }),
      post(`${P}/google-calendar/sync`),
      del(`${P}/google-calendar`),
    ],
  },
  {
    name: 'Google Calendar link',
    upstream: [{ match: 'calendar.google.com', text: ics }],
    steps: [
      put(`${P}/google-calendar`, { url: 'https://calendar.google.com/calendar/ical/test%40group.calendar.google.com/private-abc123/basic.ics' }),
      get(`${P}/google-calendar`),
      post(`${P}/google-calendar/sync`),
      get(`${P}/dashboard?date=${DAY}`),
      get(`${P}/dashboard?date=${DAY}`, { as: 'jwt-ben' }),
      del(`${P}/google-calendar`),
      get(`${P}/google-calendar`),
    ],
  },
  {
    name: 'Google Calendar link refused',
    upstream: [{ match: 'calendar.google.com', status: 404, body: {} }],
    steps: [
      put(`${P}/google-calendar`, { url: 'https://calendar.google.com/calendar/ical/test%40group.calendar.google.com/private-abc123/basic.ics' }),
      get(`${P}/google-calendar`),
    ],
  },
  {
    name: 'habits',
    steps: [
      get('/api/v1/habits'),
      post('/api/v1/habits', { title: 'Read', weeklyGoalCount: 7 }, save('read', 'data.habit.id')),
      post('/api/v1/habits', { title: 'Gym', daysOfWeek: [5, 1, 3, 1], color: '#123456' }, save('gym', 'data.habit.id')),
      post('/api/v1/habits', { title: 'Call lola', cadence: 'weekly', daysOfWeek: [0] }),
      post('/api/v1/habits', { title: 'Pay rent', cadence: 'monthly' }, save('rent', 'data.habit.id')),
      post('/api/v1/habits', { title: ' ', cadence: 'hourly' }),
      post('/api/v1/habits', { title: 'x', weeklyGoalCount: 9, daysOfWeek: [8] }),
      put('/api/v1/habits/{{read}}/tick', { completed: true }),
      put('/api/v1/habits/{{gym}}/tick', { completed: true, logDate: '2026-07-13', durationMinutes: 45, note: 'Legs' }),
      put('/api/v1/habits/{{gym}}/tick', { completed: false, logDate: '2026-07-13' }),
      put('/api/v1/habits/{{rent}}/tick', { completed: true }),
      put(`/api/v1/habits/${NO_ID}/tick`, { completed: true }),
      put('/api/v1/habits/{{read}}/tick', {}),
      patch('/api/v1/habits/{{gym}}', { daysOfWeek: [2, 4], title: 'Gym day' }),
      patch('/api/v1/habits/{{gym}}', { daysOfWeek: null }),
      patch('/api/v1/habits/{{gym}}', { cadence: 'weekly' }),
      patch('/api/v1/habits/{{gym}}', { weeklyGoalCount: 0 }),
      patch(`/api/v1/habits/${NO_ID}`, { title: 'x' }),
      get('/api/v1/habits/monthly'),
      get('/api/v1/habits/monthly?year=2026&month=6'),
      get('/api/v1/habits/monthly?year=abc&month=99'),
      put('/api/v1/habits/monthly/2026/7/notes', { learnings: ['Sleep first'], habitReflection: 'Ok' }),
      put('/api/v1/habits/monthly/2026/7/notes', { reminders: ['Buy tea'] }),
      put('/api/v1/habits/monthly/2026/13/notes', {}),
      put('/api/v1/habits/monthly/2026/13/notes', { learnings: [''] }),
      get('/api/v1/habits/yearly/2026'),
      get('/api/v1/habits/yearly/1999'),
      get('/api/v1/habits/yearly/soon'),
      patch('/api/v1/habits/{{read}}', { isArchived: true }),
      get('/api/v1/habits?includeArchived=false'),
      del('/api/v1/habits/{{gym}}'),
      del('/api/v1/habits/{{gym}}'),
      get('/api/v1/habits', { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'check-ins',
    steps: [
      get('/api/v1/checkins/day'),
      get('/api/v1/checkins/day?date=nope'),
      put('/api/v1/checkins/day', { part: 'morning', sleepQuality: 4, energy: 3, priorities: [{ text: 'Chapter 1' }, { text: ' ' }, { text: 'Gym', done: true }] }),
      get('/api/v1/tasks'),
      put('/api/v1/checkins/day', { part: 'night', emotions: ['happy', 'tired'], criedCount: 0, positive: ' Good lunch ', song: { title: 'Ligaya', artist: 'Eraserheads' }, waterGlasses: 25, screenTimeMinutes: 200, habits: { studied: true }, moments: { friends: true, newPlace: false }, bookTitle: 'Dune' }),
      put('/api/v1/checkins/day', { part: 'night', positive: 'Great lunch', priorities: [{ text: 'Chapter 1', done: true }] }),
      put('/api/v1/checkins/day', { part: 'edit', song: { title: ' ', artist: '' }, energy: null }),
      put('/api/v1/checkins/day', { part: 'edit', date: '2026-07-10', waterGlasses: 6, positive: 'Slept in' }),
      put('/api/v1/checkins/day', { part: 'edit', date: '2026-07-16' }),
      put('/api/v1/checkins/day', { part: 'noon' }),
      put('/api/v1/checkins/day', { part: 'edit', emotions: ['angry'] }),
      get('/api/v1/checkins/day'),
      get('/api/v1/checkins/day?date=2026-07-11'),
      get(`${P}/daily/${DAY}`),
      get('/api/v1/checkins/year'),
      get('/api/v1/checkins/year?year=2025'),
      get('/api/v1/checkins/year?year=10'),
      get(`${E}/dashboard`),
      get(C),
      get('/api/v1/checkins/day', { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'compass and vision',
    steps: [
      post('/api/v1/compass/items', { lifeArea: 'health', dimension: 'current_reality', title: 'Walk daily' }),
      post('/api/v1/compass/items', { lifeArea: 'health', dimension: 'current_reality', title: 'Strong and calm', description: 'By 30' }, save('card', 'data.item.id')),
      post('/api/v1/compass/items', { lifeArea: 'moon', title: '' }),
      get('/api/v1/compass/items'),
      patch('/api/v1/compass/items/{{card}}', { title: 'Strong' }),
      patch(`/api/v1/compass/items/${NO_ID}`, { title: 'x' }),
      patch('/api/v1/compass/items/{{card}}', { title: '' }),
      post('/api/v1/compass/goals', { title: 'Run 5k', lifeArea: 'health', month: 9 }, save('goal', 'data.goal.id')),
      post('/api/v1/compass/goals', { title: '' }),
      post('/api/v1/compass/goals/{{goal}}/subgoals', { title: 'Run 1k' }, save('one', 'data.subgoal.id')),
      post('/api/v1/compass/goals/{{goal}}/subgoals', { title: 'Run 3k' }, save('two', 'data.subgoal.id')),
      post('/api/v1/compass/goals/{{goal}}/subgoals', { title: '' }),
      post(`/api/v1/compass/goals/${NO_ID}/subgoals`, { title: 'x' }),
      patch('/api/v1/compass/subgoals/{{one}}', { completed: true }),
      get('/api/v1/compass/goals'),
      patch('/api/v1/compass/subgoals/{{two}}', { completed: true }),
      get('/api/v1/compass/goals?year=2026'),
      get('/api/v1/compass/goals?year=2024'),
      patch('/api/v1/compass/goals/{{goal}}', { title: 'Run 10k', status: 'in_progress' }),
      patch(`/api/v1/compass/goals/${NO_ID}`, { title: 'x' }),
      patch('/api/v1/compass/goals/{{goal}}', { month: 13 }),
      del('/api/v1/compass/subgoals/{{two}}'),
      del('/api/v1/compass/subgoals/{{two}}'),
      del('/api/v1/compass/goals/{{goal}}'),
      del('/api/v1/compass/goals/{{goal}}'),
      del('/api/v1/compass/items/{{card}}'),
      del('/api/v1/compass/items/{{card}}'),
      get('/api/v1/vision/2026'),
      put('/api/v1/vision/2026', { wordOfYear: 'Soft', bigVision: ['Graduate'] }),
      put('/api/v1/vision/2026', { nonNegotiables: ['Sleep'] }),
      put('/api/v1/vision/1999', { wordOfYear: 'x' }),
      put('/api/v1/vision/1999', { wordOfYear: 5 }),
      post('/api/v1/vision/2026/photo/upload-url', { mimeType: 'image/webp', byteSize: 1000, width: 10, height: 10 }, save('key', 'data.storageKey')),
      post('/api/v1/vision/2026/photo/upload-url', { mimeType: 'image/png', byteSize: 1000, width: 10, height: 10 }),
      put('/api/v1/vision/2026/photo', { storageKey: '{{key}}' }),
      put('/api/v1/vision/2026/photo', { storageKey: `${BEN}/vision/2026/x.webp` }),
      put('/api/v1/vision/2026/photo', {}),
      get('/api/v1/vision/2026'),
    ],
  },
  {
    name: 'companion',
    seed: {
      reward_events: [
        { user_id: ANA, kind: 'habit_bloom', delta_stars: 60, label: 'Seed stars', dedupe_key: 'seed', created_at: '2026-07-01T00:00:00Z' },
      ],
    },
    steps: [
      get(C),
      post(`${C}/checkin`),
      post(`${C}/checkin`),
      post(`${C}/reward`, { kind: 'habit_bloom' }),
      post(`${C}/reward`, { kind: 'habit_bloom', date: DAY }),
      post(`${C}/reward`, { kind: 'free_stars' }),
      patch(`${C}/profile`, { name: ' Chesty Jr ' }),
      patch(`${C}/profile`, { name: '' }),
      patch(`${C}/profile`, { equippedHat: 'crown_gold' }),
      post(`${C}/closet/nothing/unlock`),
      ...['{{cheap}}', '{{cheap}}', '{{dear}}'].map((id) => post(`${C}/closet/${id}/unlock`)),
      patch(`${C}/profile`, { equippedHat: null, equippedAccessory: null, equippedAura: null }),
      get(C, { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'energy and cycle',
    upstream: [groq({ summary: 'A calm day ahead.', gentleHabitFocus: 'Stretch.', observations: ['You slept well', ''], gentleSuggestions: ['Rest'], readable: true, sleepMinutes: 432.4, bedtime: '23:10', wakeTime: '6:20', sleepScore: 81, deepMin: 90, confidence: 2 })],
    steps: [
      get(`${E}/dashboard`),
      get(`${E}/dashboard?date=bad`),
      put(`${E}/daily/${DAY}`, { sleepMinutes: 450, energyLevel: '50', mood: 'happy', weather: 'sunny', moodReflection: 'Okay day', bedtime: '23:00', sleepStages: { deepMin: 80 } }),
      put(`${E}/daily/${DAY}`, { steps: 6200, restingHr: 62 }),
      put(`${E}/daily/2026-07-14`, { sleepMinutes: 300, energyLevel: '30', steps: 7000 }),
      put(`${E}/daily/bad`, {}),
      put(`${E}/daily/${DAY}`, { sleepMinutes: 5000 }),
      put(`${E}/daily/${DAY}`, '{oops', { raw: true }),
      get(`${E}/cycle/settings`),
      put(`${E}/cycle/settings`, { trackingEnabled: true }),
      post(`${E}/cycle/logs`, { periodStartDate: '2026-07-01' }),
      put(`${E}/cycle/settings`, { trackingEnabled: true, consentAccepted: true, avgCycleLength: 30 }),
      put(`${E}/cycle/settings`, { trackingEnabled: true, avgCycleLength: 90 }),
      post(`${E}/cycle/logs`, { periodStartDate: '2026-07-01', periodEndDate: '2026-07-05', notes: 'Cramps' }, save('log', 'data.log.id')),
      post(`${E}/cycle/logs`, { periodStartDate: '2026-06-02' }),
      post(`${E}/cycle/logs`, { periodStartDate: '2026-07-05', periodEndDate: '2026-07-01' }),
      post(`${E}/cycle/logs`, { periodStartDate: 'x' }),
      get(`${E}/cycle/logs`),
      get(`${E}/dashboard?date=${DAY}`),
      del(`${E}/cycle/logs/{{log}}`),
      del(`${E}/cycle/logs/{{log}}`),
      get(`${E}/fitness`),
      put(`${E}/fitness/settings`, { dailyStepGoal: 6000 }),
      put(`${E}/fitness/settings`, { dailyStepGoal: 10 }),
      post(`${E}/day-plan`, { date: DAY }),
      post(`${E}/day-plan`, { date: 'x' }),
      post(`${E}/patterns`, {}),
      post(`${E}/patterns`, { days: 5 }),
      post(`${E}/import-huawei-screenshot`, { imageBase64: png }),
      post(`${E}/import-huawei-screenshot`, { imageBase64: Buffer.alloc(40, 1).toString('base64') }),
      post(`${E}/import-huawei-screenshot`, {}),
      post(`${E}/import-huawei-json`, { exportData: [] }),
      post(`${E}/import-huawei-json`, { exportData: [{ date: '2026-07-12', steps: 8123, sleepMinutes: 410 }, { date: '2026-07-13', steps: 5100, restingHr: 60 }] }),
      get(`${E}/dashboard`),
      get(`${E}/health-sync/status`),
      post(`${E}/health-sync/token`, undefined, save('sync', 'data.token')),
      post(`${E}/health-sync`, { steps: 9000, sleepMinutes: 400 }, { as: null, headers: { 'x-health-sync-token': '{{sync}}' } }),
      post(`${E}/health-sync`, { steps: -1 }, { as: null, headers: { 'x-health-sync-token': '{{sync}}' } }),
      post(`${E}/health-sync`, { steps: 1 }, { as: null }),
      post(`${E}/health-sync`, { steps: 1 }, { as: null, headers: { 'x-health-sync-token': 'wrong-token-wrong-token' } }),
      get(`${E}/health-sync/status`),
      del(`${E}/health-sync/token`),
      post(`${E}/health-sync`, { steps: 1 }, { as: null, headers: { 'x-health-sync-token': '{{sync}}' } }),
      get(`${E}/dashboard`, { as: 'jwt-ben' }),
    ],
  },
  {
    name: 'Huawei Health',
    upstream: [
      { match: 'oauth2/v3/token', body: { access_token: 'hw-access', refresh_token: 'hw-refresh', expires_in: 3600, scope: 'a b' } },
      { match: 'activityRecords', body: { activityRecord: [{ id: 'run-1', activityType: 1, startTime: Date.parse('2026-07-15T03:00:00Z'), endTime: Date.parse('2026-07-15T03:40:00Z') }] } },
      { match: 'healthkit', body: { group: [] } },
    ],
    steps: [
      get(`${W}/status`),
      get(`${W}/auth-url`, save('link', 'data.authUrl')),
      post(`${W}/sync`, {}),
      get(`${W}/callback`, { as: null }),
      get(`${W}/callback?code=abc&state=forged`, { as: null }),
      get(`${W}/callback?code=abc&state={{link|state}}`, { as: null, headers: { accept: 'application/json' } }),
      get(`${W}/callback?code=abc&state={{link|state}}`, { as: null }),
      get(`${W}/status`),
      post(`${W}/sync`, {}),
      post(`${W}/sync`, { auto: true }),
      post(`${W}/sync`, { days: 2, date: '2026-07-20' }),
      post(`${W}/sync`, { days: 9 }),
      get(`${W}/movement?date=${DAY}`),
      get(`${W}/movement`),
      del(`${W}/disconnect`),
      get(`${W}/status`),
    ],
  },
  {
    name: 'Huawei Health not approved',
    upstream: [{ match: 'healthkit', status: 403, body: {} }, { match: 'oauth2', status: 400, body: {} }],
    steps: [
      get(`${W}/auth-url`, save('link', 'data.authUrl')),
      get(`${W}/callback?code=abc&state={{link|state}}`, { as: null }),
    ],
  },
  {
    name: 'Intervals.icu',
    upstream: [
      { match: '/wellness', body: [{ id: '2026-07-14', sleepSecs: 25200, restingHR: 58, steps: 9100, sleepScore: 80 }, { id: '2026-07-15', steps: 3000 }] },
      { match: '/activities', body: [{ id: 'i1', type: 'Run', start_date: '2026-07-14T22:00:00Z', start_date_local: '2026-07-15T06:00:00', moving_time: 1800, distance: 4000 }] },
    ],
    steps: [
      get(`${I}/status`),
      get(`${I}/status`, { as: 'jwt-ben' }),
      post(`${I}/sync`, {}, { as: 'jwt-ben' }),
      post(`${I}/sync`, { auto: 'yes' }),
      post(`${I}/sync`, {}),
      post(`${I}/sync`, { auto: true }),
      post(`${I}/sync`, {}),
      get(`${I}/status`),
      get(`${E}/dashboard`),
      get(`${W}/movement?date=${DAY}`),
    ],
  },
  {
    name: 'Intervals.icu refused',
    upstream: [{ match: 'intervals.icu', status: 403, body: {} }],
    steps: [post(`${I}/sync`, {})],
  },
  {
    name: 'reminders',
    seed: { app_secrets: [{ name: 'reminders_cron_token', value: 'cron-secret' }] },
    upstream: [{ match: 'googleapis.com', status: 201, body: {} }],
    steps: [
      get(R),
      put(`${R}/settings`, { morning: { enabled: true, time: '11:55' }, water: { enabled: false } }),
      put(`${R}/settings`, { morning: 'x', junk: 1 }),
      post(`${R}/subscribe`, { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, deviceLabel: 'Phone' }),
      post(`${R}/subscribe`, { endpoint: 'https://evil.test/push', keys: { p256dh: 'BCVxsr7N_eNgVRqv', auth: 'BTBZMqHH6r4' } }),
      post(`${R}/subscribe`, { endpoint: 'https://fcm.googleapis.com:8443/x', keys: { p256dh: 'BCVxsr7N_eNgVRqv', auth: 'BTBZMqHH6r4' } }),
      get(R),
      post(`${R}/test`),
      post(`${R}/run`, undefined, { as: null }),
      post(`${R}/run`, undefined, { as: null, headers: { 'x-cron-token': 'wrong' } }),
      post(`${R}/run`, undefined, { as: null, headers: { 'x-cron-token': 'cron-secret' } }),
      post(`${R}/run`, undefined, { as: null, headers: { 'x-cron-token': 'cron-secret' } }),
      post(`${R}/unsubscribe`, { endpoint: 'nope' }),
      post(`${R}/unsubscribe`, { endpoint: 'https://fcm.googleapis.com/fcm/send/abc' }),
      get(R),
    ],
  },
  {
    name: 'request handling',
    steps: [
      get('/api/v1/habits', { headersToo: true }),
      post('/api/v1/tasks', '{oops', { raw: true }),
      post('/api/v1/habits', '[]', { raw: true }),
      post('/api/v1/habits', 'null', { raw: true }),
      post(`${F}/accounts`, '"text"', { raw: true }),
      post('/api/v1/compass/goals', '{oops', { raw: true }),
      post(`${C}/reward`, '{oops', { raw: true }),
      post(`${I}/sync`, '{oops', { raw: true }),
      put(`${R}/settings`, '{oops', { raw: true }),
      post(`${W}/sync`, '{oops', { raw: true }),
      get('/api/v1/tasks'),
      post('/api/v1/tasks', { title: 'x'.repeat(70000) }),
      get('/api/v1/habits/'),
    ],
  },
].map((s) => ({ now: NOW, ...s }));

// ---- One clock and no real network ----
const RealDate = Date;
let clock = RealDate.parse(NOW);
globalThis.Date = class extends RealDate {
  constructor(...args) {
    if (args.length) super(...args);
    else super(clock);
  }
  static now() {
    return clock;
  }
};
const realFetch = globalThis.fetch;
let base = '';
let upstream = [];
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url ?? String(input);
  if (url.startsWith(env.SUPABASE_URL)) {
    const response = await realFetch(url.replace(env.SUPABASE_URL, base), init);
    if (!response.ok && process.argv.includes('--show')) {
      console.log('  database:', init?.method, url, await response.clone().text());
    }
    return response;
  }
  const answer = upstream.find((u) => url.includes(u.match));
  if (!answer) throw new TypeError(`No answer prepared for ${new URL(url).host}`);
  return new Response(answer.text ?? JSON.stringify(answer.body), {
    status: answer.status ?? 200,
    headers: { 'content-type': 'application/json' },
  });
};
// web-push uses node:https, not fetch.
const https = (await import('node:https')).default;
const { EventEmitter } = await import('node:events');
https.request = (_options, done) => {
  const req = new EventEmitter();
  req.write = () => true;
  req.setTimeout = () => req;
  req.end = () => {
    const res = new EventEmitter();
    res.statusCode = upstream[0]?.status ?? 201;
    res.headers = {};
    setImmediate(() => {
      done(res);
      res.emit('data', '');
      res.emit('end');
    });
  };
  return req;
};

const fake = spawn('dart', ['test/support/serve_fake_supabase.dart', '../..'], {
  cwd: engine,
  shell: process.platform === 'win32',
  stdio: ['pipe', 'pipe', 'inherit'],
});
const port = await new Promise((resolve, reject) => {
  fake.stdout.on('data', (chunk) => {
    const found = /PORT (\d+)/.exec(String(chunk));
    if (found) resolve(found[1]);
  });
  fake.on('exit', () => reject(new Error('The fake Supabase did not start.')));
});
base = `http://127.0.0.1:${port}`;

const { createApp } = await import('../../../apps/api/src/app.ts');
const { loadServerConfig } = await import('../../../apps/api/src/config.ts');
const { getDefaultSecurityHeaderPairs } = await import('../../../apps/api/src/hono/security.ts');
const { CHESTY_CLOSET_CATALOG } = await import('../../../packages/domain/src/companion.ts');
const paid = CHESTY_CLOSET_CATALOG.filter((i) => i.costStars > 0).sort((a, b) => a.costStars - b.costStars);

const read = (value, where) => where.split('.').reduce((v, key) => v?.[key], value);
const known = ['content-security-policy', 'cross-origin-opener-policy', 'referrer-policy', 'x-content-type-options', 'x-frame-options', 'permissions-policy', 'strict-transport-security', 'cross-origin-resource-policy', 'origin-agent-cluster', 'x-dns-prefetch-control', 'x-download-options', 'x-permitted-cross-domain-policies', 'x-xss-protection'];

for (const scenario of scenarios) {
  upstream = scenario.upstream ?? [];
  clock = RealDate.parse(scenario.now);
  await realFetch(`${base}/__reset`, { method: 'POST', body: JSON.stringify(scenario) });
  const { honoApp } = createApp({ config: loadServerConfig(env), enableRateLimits: false });
  const vars = { cheap: paid[0].id, dear: paid.at(-1).id };
  scenario.vars = { ...vars };
  const fill = (text) =>
    text.replace(/\{\{(\w+)(?:\|(\w+))?\}\}/g, (_, name, query) =>
      query ? encodeURIComponent(new URL(vars[name]).searchParams.get(query)) : vars[name]
    );
  const steps = [];
  for (const [method, url, body, more = {}] of scenario.steps) {
    const headers = { ...more.headers };
    if (more.as !== null) headers.authorization = `Bearer ${more.as ?? 'jwt-ana'}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const text = body === undefined ? undefined : more.raw ? body : JSON.stringify(body);
    const response = await honoApp.request(fill(url), {
      method,
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, fill(v)])),
      body: text === undefined ? undefined : fill(text),
    });
    const answer = await response.text();
    let json;
    try {
      json = JSON.parse(answer);
    } catch {
      json = answer;
    }
    for (const [name, where] of Object.entries(more.save ?? {})) {
      vars[name] = read(json, where);
      if (!vars[name]) {
        console.error(`${scenario.name}: ${method} ${url} gave no ${where}: ${answer.slice(0, 300)}`);
        process.exitCode = 1;
        vars[name] = NO_ID;
      }
    }
    steps.push({
      method,
      url,
      headers,
      ...(text === undefined ? {} : { body: text }),
      ...(more.save ? { save: more.save } : {}),
      status: response.status,
      answer: json,
      ...(response.headers.get('location') ? { location: response.headers.get('location') } : {}),
      ...(more.headersToo
        ? { answerHeaders: Object.fromEntries(known.map((k) => [k, response.headers.get(k)])) }
        : {}),
    });
  }
  scenario.steps = steps;
}
const productionHeaders = Object.fromEntries(
  getDefaultSecurityHeaderPairs({ isProd: true, supabaseUrl: env.SUPABASE_URL }).map(([k, v]) => [k.toLowerCase(), v])
);
fake.stdin.end(); // The fake stops when its input closes.
fs.writeFileSync(out, `${JSON.stringify({ env, productionHeaders, scenarios }, null, 1)}\n`);
const all = scenarios.flatMap((s) => s.steps.map((x) => [s.name, x]));
console.log(`${all.length} requests recorded`);
if (process.argv.includes('--show')) {
  for (const [name, x] of all) console.log(name, x.method, x.url, x.status, JSON.stringify(x.answer).slice(0, 110));
}
process.exit();
