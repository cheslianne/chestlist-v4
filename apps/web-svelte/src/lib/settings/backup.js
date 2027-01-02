import { getManilaDateString } from '@chestlist/domain/dates';
import { api } from '../api/client.js';
import { READ, everyRowBy } from '../api/tables.js';

const BY_ID = ['id'];

/** The tables of each space that the browser may read, with the columns that name a row once. */
export const TABLES = {
  planner: {
    tasks: BY_ID,
    projects: BY_ID,
    time_blocks: BY_ID,
    daily_plans: BY_ID,
    focus_sessions: BY_ID,
    weekly_reviews: BY_ID,
    monthly_learnings: BY_ID,
    checklist_items: BY_ID,
    activity_categories: BY_ID,
    routines: BY_ID,
    routine_items: BY_ID,
    routine_item_checks: ['item_id', 'check_date'],
    meal_plans: BY_ID,
    grocery_items: BY_ID,
    habits: BY_ID,
    habit_logs: BY_ID,
    life_goals: BY_ID,
    life_subgoals: BY_ID,
    life_compass_items: BY_ID,
    vision_board_years: BY_ID,
  },
  energy: { daily_energy_logs: BY_ID, ai_energy_insights: BY_ID },
  bookshelf: { memory_books: BY_ID, memory_days: BY_ID, memory_photos: BY_ID },
  library: {
    books: BY_ID,
    reading_logs: BY_ID,
    book_quotes: BY_ID,
    reading_goals: ['year'],
  },
  learning: { courses: BY_ID, course_modules: BY_ID, learning_logs: BY_ID },
  bucketList: { bucket_items: BY_ID },
  companion: {
    companion: ['user_id'],
    reward_events: BY_ID,
    user_inventory: BY_ID,
    calm_reset_snapshots: BY_ID,
  },
};

async function together(parts) {
  const values = await Promise.all(Object.values(parts));
  return Object.fromEntries(Object.keys(parts).map((name, at) => [name, values[at]]));
}

/** Codes for a table that this database does not have, so it holds nothing to lose. */
const NO_SUCH_TABLE = ['42P01', 'PGRST205'];

async function readTable(table, userId, order) {
  try {
    const rows = await everyRowBy(table, userId, order);
    return rows.filter((row) => !row.deleted_at); // what was deleted stays deleted
  } catch (error) {
    if (NO_SUCH_TABLE.includes(error.code)) return [];
    throw error;
  }
}

const readTables = (tables, userId) =>
  together(
    Object.fromEntries(
      Object.entries(tables).map(([table, order]) => [table, readTable(table, userId, order)])
    )
  );

/**
 * Everything except the diary, which stays behind its PIN. If one part cannot be read the whole
 * export fails, because a file with a gap would look complete.
 */
export async function readBackup(userId) {
  const {
    private: fromServer,
    finances,
    ...spaces
  } = await together({
    finances: together(
      Object.fromEntries(Object.entries(READ).map(([name, read]) => [name, read(userId)]))
    ),
    // Check-ins, watch data and encrypted notes can only be read by the server.
    private: api('/export'),
    ...Object.fromEntries(
      Object.entries(TABLES).map(([space, tables]) => [space, readTables(tables, userId)])
    ),
  });
  const { profile, ...money } = finances;
  return {
    exportedOn: getManilaDateString(),
    notIncluded: ['Diary entries', 'Photo files'],
    profile,
    finances: money,
    ...spaces,
    ...fromServer,
  };
}

export async function downloadBackup(userId) {
  const backup = await readBackup(userId);
  const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `chestlist_data_${backup.exportedOn}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
