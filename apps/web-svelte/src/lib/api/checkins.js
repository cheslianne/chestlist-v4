import { applyCheckinPatch, emptyCheckin } from '@chestlist/domain/checkins';
import { ApiError, api } from './client.js';

/**
 * Daily check-ins (ADR-030). The last three days stay on this device so the card opens without a
 * connection, and a save made offline waits here and is sent in order later (ADR-037).
 */
const KEY = 'chestlist_checkin_offline_v1';
const DAYS_KEPT = 3;

function readKept() {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY)) ?? {};
    return { days: kept.days ?? {}, queue: Array.isArray(kept.queue) ? kept.queue : [] };
  } catch {
    return { days: {}, queue: [] };
  }
}

function keep({ days, queue }) {
  const latest = Object.keys(days).sort().slice(-DAYS_KEPT);
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ days: Object.fromEntries(latest.map((d) => [d, days[d]])), queue })
    );
  } catch {
    // Storage is full or blocked: check-ins then need a connection.
  }
}

const isOffline = (error) => error instanceof ApiError && error.code === 'OFFLINE';

const emptyDay = (date) => ({
  checkin: emptyCheckin(date),
  auto: { sleepMinutes: null, deepSleepMinutes: null, steps: null, hydrationCups: null },
  streak: { current: 0, best: 0 },
});

function remember({ starsAwarded: _stars, ...day }) {
  const kept = readKept();
  const date = day.checkin.logDate;
  // A save that is still waiting is newer than what the server has.
  if (kept.queue.some((save) => save.date === date)) return;
  kept.days[date] = day;
  keep(kept);
}

export async function fetchCheckin(date) {
  try {
    const day = await api(`/checkins/day?date=${encodeURIComponent(date)}`);
    remember(day);
    return day;
  } catch (error) {
    if (!isOffline(error)) throw error;
    return { ...(readKept().days[date] ?? emptyDay(date)), offline: true };
  }
}

/** `part` is 'morning', 'night' or 'edit'. Offline, the answer has `queued: true`. */
export async function saveCheckin(save) {
  try {
    const day = await api('/checkins/day', { method: 'PUT', body: save });
    remember(day);
    return day;
  } catch (error) {
    if (!isOffline(error)) throw error;
    const kept = readKept();
    const before = kept.days[save.date] ?? emptyDay(save.date);
    const day = {
      ...before,
      checkin: applyCheckinPatch(before.checkin, save, new Date().toISOString()),
    };
    kept.days[save.date] = day;
    kept.queue.push(save);
    keep(kept);
    return { ...day, starsAwarded: 0, offline: true, queued: true };
  }
}

const REFUSED = [400, 409, 422];
let isSending = false;

/** Sends waiting saves in order and returns how many went through. */
export async function sendWaitingCheckins() {
  if (isSending) return 0;
  isSending = true;
  let sent = 0;
  try {
    for (let next = readKept().queue[0]; next; next = readKept().queue[0]) {
      let isRefused = false;
      try {
        await api('/checkins/day', { method: 'PUT', body: next });
      } catch (error) {
        // Only a save the server calls invalid is dropped. Anything else waits for the next try.
        isRefused = REFUSED.includes(error.status);
        if (!isRefused) break;
      }
      const kept = readKept();
      kept.queue.shift();
      delete kept.days[next.date];
      keep(kept);
      if (!isRefused) sent += 1;
    }
  } finally {
    isSending = false;
  }
  return sent;
}
