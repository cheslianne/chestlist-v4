import { getManilaDateString } from '@chestlist/domain/dates';
import { diaryApi } from '../api/diary.js';
import { UserSafeError } from '../errors.js';
import { DIARY_MOODS, countWords, hashText } from './moods.js';

export const DAILY_LIMIT = 50;
export const MIN_WORDS = 3;
export const PRIVACY_NOTE =
  'When you save an entry or tap Find songs, your entry is sent to our AI service to read its mood. You can turn this off in settings.';
const LIMIT_REACHED = 'Daily reading limit reached. You can still pick a mood yourself.';
const COULD_NOT_READ = "Couldn't read your entry. Using a simple estimate instead.";

const LANGUAGES = [
  [/taglish/i, 'Taglish'],
  [/tagalog|filipino|^tl$/i, 'Tagalog'],
];
const ENERGIES = ['low', 'medium', 'high'];

const countKey = (userId) => `chestlist_ai_reads_${userId}_${getManilaDateString()}`;
const autoKey = (userId) => `chestlist_auto_read_mood_${userId}`;

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Without storage the setting lasts until the page closes.
  }
}

/** Whether saving may send an entry out to have its mood read. On unless turned off. */
export const readsOnSave = (userId) => read(autoKey(userId)) !== 'false';
export const setReadsOnSave = (userId, isOn) => write(autoKey(userId), isOn);

/** Sends one entry to have its mood read. Errors say what happens instead. */
export async function readMood(content, { userId, personalContext = '' }) {
  const text = content.trim();
  if (countWords(text) < MIN_WORDS) throw new UserSafeError(COULD_NOT_READ);
  const used = Number(read(countKey(userId))) || 0;
  if (used >= DAILY_LIMIT) throw new UserSafeError(LIMIT_REACHED);
  write(countKey(userId), used + 1);
  const answer = await diaryApi.readMood(text, personalContext).catch(() => null);
  const found = DIARY_MOODS.find(
    ({ mood }) => mood.toLowerCase() === String(answer?.mood).trim().toLowerCase()
  );
  if (!found) throw new UserSafeError(COULD_NOT_READ);
  return {
    mood: found.mood,
    hash: hashText(text),
    language: LANGUAGES.find(([name]) => name.test(answer.language))?.[1] ?? 'English',
    summary: answer.summary?.trim() ?? '',
    energy: ENERGIES.includes(answer.energy) ? answer.energy : 'medium',
    themes: Array.isArray(answer.themes) ? answer.themes.filter((t) => typeof t === 'string') : [],
  };
}
