/**
 * The part of "Export my data" that only the server can read: tables the browser has no access to,
 * and text that is encrypted at rest. Read-only.
 *
 *   GET /api/v1/export
 *
 * The diary is never read here, because it stays behind its PIN (ADR-006). Login tokens, the
 * calendar link and push addresses are left out too: they are keys, not the person's records.
 */
import { Hono } from 'hono';
import { getManilaDateString } from '@chestlist/domain/dates';
import type { HuaweiMovementDay } from '@chestlist/domain/huaweiMovement';
import type { DailyCheckin, FitnessActivity } from '@chestlist/domain/types';
import type { TokenVerifier } from '../../middleware/authJwt.ts';
import type { CheckinStore } from '../../services/checkinStore.ts';
import type { ExtrasStore, StoredLetter } from '../../services/extrasStore.ts';
import type { LifeStore } from '../../services/lifeStore.ts';
import type { ReminderStore } from '../../services/reminderStore.ts';
import { createHonoAuthMiddleware, type HonoAuthEnv } from '../middleware.ts';

/** The first year any part of Chestlist accepts. */
const FIRST_YEAR = 2020;

export function createHonoExportRouter(options: {
  checkinStore: CheckinStore;
  lifeStore: LifeStore;
  extrasStore: ExtrasStore;
  reminderStore: ReminderStore;
  verifyToken: TokenVerifier;
}) {
  const { checkinStore, lifeStore, extrasStore, reminderStore, verifyToken } = options;

  /** One year at a time, because the database stops at 1,000 rows without a word. */
  const readYears = async (userId: string, lastYear: number) => {
    const checkins: DailyCheckin[] = [];
    const movement: HuaweiMovementDay[] = [];
    const workouts: FitnessActivity[] = [];
    const letters: StoredLetter[] = [];
    for (let year = FIRST_YEAR; year <= lastYear; year++) {
      const from = `${year}-01-01`;
      const to = `${year}-12-31`;
      const [days, moves, activities, letter] = await Promise.all([
        checkinStore.listCheckins(userId, from, to),
        lifeStore.listMovementDays(userId, from, to),
        lifeStore.listFitnessActivities(userId, from, to),
        extrasStore.getLetter(userId, year),
      ]);
      checkins.push(...days);
      movement.push(...moves);
      workouts.push(...activities);
      if (letter) letters.push(letter);
    }
    return { checkins, movement, workouts, letters };
  };

  return new Hono<HonoAuthEnv>().get('/', createHonoAuthMiddleware(verifyToken), async (c) => {
    const userId = c.get('auth').userId;
    const today = getManilaDateString();
    try {
      const [years, cycleLogs, cycleSettings, stepGoal, achievements, cravings, reminders] =
        await Promise.all([
          // A letter can already be written for next year.
          readYears(userId, Number(today.slice(0, 4)) + 1),
          lifeStore.listCycleLogs(userId),
          lifeStore.getCycleSettings(userId),
          lifeStore.getFitnessSettings(userId),
          extrasStore.listAchievements(userId),
          extrasStore.listCravings(userId),
          reminderStore.getSettings(userId),
        ]);
      const letters = years.letters.map((letter) =>
        // A sealed letter stays sealed until its date, also in the export (ADR-032).
        today >= letter.opensOn ? letter : { ...letter, body: null, isSealed: true }
      );
      c.header('Cache-Control', 'no-store');
      return c.json(
        {
          data: {
            ...years,
            letters,
            cycleLogs,
            cycleSettings,
            stepGoal,
            achievements,
            cravings,
            reminders,
          },
          error: null,
        },
        200
      );
    } catch {
      // A file with a part missing would look complete, so nothing is sent.
      return c.json(
        {
          data: null,
          error: {
            code: 'EXPORT_ERROR',
            message: 'Could not prepare your export. Please try again.',
          },
        },
        500
      );
    }
  });
}
