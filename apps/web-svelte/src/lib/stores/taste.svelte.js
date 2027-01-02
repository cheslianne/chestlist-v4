import { normalizeAiTasteProfile } from '@chestlist/domain/songs';
import { run, updateProfile } from '../api/tables.js';
import { fromStored, toStored } from '../songs/languages.js';
import { session } from '../state/session.svelte.js';
import { supabase } from '../supabase.js';
import { Resource } from './resource.svelte.js';

const KEPT = 120;

/** What songs the person likes, kept on their profile: language, favorites and past answers. */
export const taste = new Resource(async (userId) => {
  const row = await run(
    supabase
      .from('profiles')
      .select('song_language, ai_taste_profile, song_feedback')
      .eq('id', userId)
      .maybeSingle()
  );
  return {
    language: fromStored(row?.song_language),
    profile: normalizeAiTasteProfile(row?.ai_taste_profile),
    feedback: Array.isArray(row?.song_feedback) ? row.song_feedback : [],
  };
});

async function save(fields, patch) {
  await updateProfile(session.userId, fields);
  taste.patch((now) => ({ ...now, ...patch }));
}

export const saveSongLanguage = (language) =>
  save({ song_language: toStored(language) }, { language });

export function saveTasteProfile(changes) {
  const profile = normalizeAiTasteProfile({ ...changes, updatedAt: Date.now() });
  return save({ ai_taste_profile: profile }, { profile });
}

export const clearSongFeedback = () => save({ song_feedback: [] }, { feedback: [] });

/** `action` is 'picked', 'skipped', 'liked' or 'disliked'. */
export function rateSong(song, action, mood) {
  const { id: trackId, title, artist } = song;
  const answer = { trackId, action, mood, timestamp: Date.now(), title, artist };
  const feedback = [...(taste.data?.feedback ?? []), answer].slice(-KEPT);
  return save({ song_feedback: feedback }, { feedback });
}
