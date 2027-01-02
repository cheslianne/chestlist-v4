import { countWords, hashText } from './moods.js';

/** A diary mood for each check-in mood. It goes one way: diary moods never leave the diary. */
const FROM_CHECKIN = {
  excited: 'Excited',
  happy: 'Happy',
  productive: 'Inspired',
  normal: 'Calm',
  sad: 'Sad',
  stressed: 'Anxious',
  nervous: 'Anxious',
  annoyed: 'Frustrated',
  bored: 'Tired',
  tired: 'Tired',
  unwell: 'Tired',
};

export const newDraft = (date, checkinMood) => ({
  id: crypto.randomUUID(),
  isNew: true,
  date,
  content: '',
  mood: FROM_CHECKIN[checkinMood] ?? 'Calm',
  moodSource: 'auto',
  location: '',
  stickers: [],
  attachedSong: null,
  reading: null,
});

export const draftFrom = (entry) => ({
  id: entry.id,
  isNew: false,
  date: entry.date,
  content: entry.content,
  mood: entry.mood,
  moodSource: entry.moodSource,
  location: entry.location ?? '',
  stickers: entry.stickers ?? [],
  attachedSong: entry.attachedSong ?? null,
  reading: entry.analyzedHash
    ? {
        hash: entry.analyzedHash,
        language: entry.detectedLanguage,
        summary: entry.aiSummary,
        energy: entry.aiEnergy,
        themes: entry.aiThemes ?? [],
      }
    : null,
});

const COMPARED = ['date', 'content', 'mood', 'location', 'stickers', 'attachedSong'];

/** Whether leaving this page would lose something that was written. */
export function isUnsaved(draft, entry) {
  if (!entry) {
    return Boolean(
      draft.content.trim() ||
      draft.attachedSong ||
      draft.stickers.length > 0 ||
      draft.location.trim()
    );
  }
  const saved = draftFrom(entry);
  return COMPARED.some((key) => JSON.stringify(draft[key]) !== JSON.stringify(saved[key]));
}

/** What the server stores. A mood reading is kept only while the words are still the same. */
export function toEntry(draft, existing, now = Date.now()) {
  const content = draft.content.trim();
  const reading = draft.reading?.hash === hashText(content) ? draft.reading : null;
  const date = new Date(`${draft.date}T00:00:00Z`);
  return {
    id: draft.id,
    date: draft.date,
    formattedDate: date.toLocaleDateString('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
    content,
    body: content,
    title: content.slice(0, 30),
    wordCount: countWords(content),
    mood: draft.mood,
    moodSource: draft.moodSource,
    ...(reading && {
      detectedLanguage: reading.language,
      aiSummary: reading.summary,
      aiEnergy: reading.energy,
      aiThemes: reading.themes,
      analyzedHash: reading.hash,
    }),
    ...(draft.location.trim() && { location: draft.location.trim() }),
    stickers: draft.stickers,
    ...(draft.attachedSong && { attachedSong: draft.attachedSong }),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

/** Entries that match the search and the mood, newest day first. */
export function findEntries(entries, { text = '', mood = null } = {}) {
  const words = text.trim().toLowerCase();
  return entries.filter(
    (entry) =>
      (!mood || entry.mood === mood) &&
      (!words || `${entry.content} ${entry.location ?? ''}`.toLowerCase().includes(words))
  );
}
