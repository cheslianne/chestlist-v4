import { MAX_EMOTIONS_PER_DAY } from '@chestlist/domain/checkins';

/** Ticks or unticks a mood. A fourth mood is left out, because a day holds three. */
export function toggleMood(emotions, key) {
  if (emotions.includes(key)) return emotions.filter((mood) => mood !== key);
  return emotions.length < MAX_EMOTIONS_PER_DAY ? [...emotions, key] : emotions;
}

/** How often each mood was picked in one month, most often first. */
export function countMoods(moodsByDate, month) {
  const counts = new Map();
  for (const [date, moods] of Object.entries(moodsByDate)) {
    if (!date.startsWith(month)) continue;
    for (const mood of moods) counts.set(mood, (counts.get(mood) ?? 0) + 1);
  }
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The notes saved with the moods, newest first, as days for `NoteList`. */
export const moodNotes = (logs) =>
  logs
    .filter((log) => log.moodReflection?.trim())
    .sort((a, b) => b.logDate.localeCompare(a.logDate))
    .map((log) => ({
      date: log.logDate,
      sub: log.weather,
      lines: [{ label: '', text: log.moodReflection }],
    }));
