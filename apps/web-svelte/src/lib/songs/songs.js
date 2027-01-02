import { CURATED_REAL_SONGS, pickCuratedRealSongs } from '@chestlist/domain/songs';
import { rawApi } from '../api/client.js';
import { getSpotifyListeningTaste } from './spotify.js';

const SHOWN = 6;
const TASTE_WAIT_MS = 2500;
const TRENDING_FOR_MS = 30 * 60 * 1000;
const KEPT_FOR_MS = 14 * 24 * 60 * 60 * 1000;
const KEPT_KEY = 'chestlist_instant_songs_v1';

const songKey = ({ title, artist }) => `${title}::${artist}`.toLowerCase();
const get = (path, ms) => rawApi(path, { signal: AbortSignal.timeout(ms) });

function readKept() {
  try {
    return JSON.parse(window.localStorage.getItem(KEPT_KEY)) ?? {};
  } catch {
    return {};
  }
}

function keep(key, songs) {
  const live = songs.filter((song) => song.provider !== 'curated').slice(0, SHOWN);
  try {
    window.localStorage.setItem(
      KEPT_KEY,
      JSON.stringify({ ...readKept(), [key]: { songs: live, savedAt: Date.now() } })
    );
  } catch {
    // Storage is full or blocked: the first songs then come from the built-in list.
  }
}

/** The person's latest answers, each song once, newest last. */
export function ratedSongs(feedback, actions, count) {
  const songs = new Map();
  for (const { action, title, artist, mood } of feedback) {
    if (actions.includes(action) && title && artist) {
      songs.set(songKey({ title, artist }), { title, artist, ...(mood && { mood }) });
    }
  }
  return [...songs.values()].slice(-count);
}

const withoutDisliked = (songs, feedback) => {
  const disliked = new Set(
    feedback.filter((f) => f.action === 'disliked').map((f) => f.title?.toLowerCase())
  );
  const seen = new Set();
  return songs.filter((song) => {
    const title = song.title.toLowerCase();
    if (disliked.has(title) || seen.has(title)) return false;
    seen.add(title);
    return true;
  });
};

/** Songs to show at once, before the server answers. */
export function instantSongs({ mood, content, language, feedback }) {
  const kept = readKept()[`${mood}|${language}`];
  const before =
    kept && Date.now() - kept.savedAt < KEPT_FOR_MS
      ? kept.songs.map((song) => ({
          ...song,
          whyItFits: `A ${mood.toLowerCase()} pick you got before.`,
        }))
      : [];
  const curated = pickCuratedRealSongs({
    mood,
    content,
    languagePreference: language,
    limit: SHOWN,
  });
  return withoutDisliked([...before.slice(0, 3), ...curated, ...before.slice(3)], feedback).slice(
    0,
    SHOWN
  );
}

/** Songs for an entry, chosen on the server. Without it, real songs from the built-in list. */
export async function suggestSongs({ content, mood, reading, language, taste, exclude = [] }) {
  const { profile, feedback } = taste;
  const liked = ratedSongs(feedback, ['liked', 'picked'], 20);
  const disliked = ratedSongs(feedback, ['disliked'], 25);
  const { favoriteArtists, favoriteGenres, favoriteSongs, avoidVibes, personalContext } = profile;
  const energy = reading?.energy ?? 'medium';
  const themes = reading?.themes ?? [];
  const listeningTaste = await Promise.race([
    getSpotifyListeningTaste().catch(() => null),
    new Promise((done) => setTimeout(done, TASTE_WAIT_MS, null)),
  ]);
  try {
    const { songs } = await rawApi('/recommend-songs', {
      method: 'POST',
      signal: AbortSignal.timeout(16_000),
      body: {
        content,
        mood,
        energy,
        themes,
        language: reading?.language,
        summary: reading?.summary,
        songLanguagePreference: language,
        tasteProfile: {
          favoriteArtists,
          favoriteGenres,
          favoriteSongs,
          avoidVibes,
          personalContext,
        },
        likedSongs: liked,
        dislikedSongs: disliked,
        skippedSongs: ratedSongs(feedback, ['skipped'], 30),
        ...(listeningTaste && { listeningTaste }),
        excludeTitles: exclude,
      },
    });
    if (songs?.length > 0) {
      keep(`${mood}|${language}`, songs);
      return withoutDisliked(songs, feedback).slice(0, SHOWN);
    }
  } catch (error) {
    console.error('[Chestlist][songs]', error?.code ?? error?.name);
  }
  return pickCuratedRealSongs({
    mood,
    energy,
    content,
    themes,
    languagePreference: language,
    limit: SHOWN,
    favoriteArtists,
    favoriteGenres,
    likedSongs: liked,
    dislikedSongs: disliked,
    excludeTitles: exclude,
  });
}

export async function searchSongs(text) {
  const words = text.trim();
  try {
    const { songs } = await get(`/search-songs?q=${encodeURIComponent(words)}`, 7000);
    if (Array.isArray(songs)) return songs;
  } catch (error) {
    console.error('[Chestlist][songs]', error?.code ?? error?.name);
  }
  return CURATED_REAL_SONGS.filter((song) =>
    `${song.title} ${song.artist} ${song.album}`.toLowerCase().includes(words.toLowerCase())
  );
}

let trending = null;
export async function trendingSongs() {
  if (trending && Date.now() - trending.at < TRENDING_FOR_MS) return trending.songs;
  const { songs = [] } = await get('/trending-songs', 8000);
  if (songs.length > 0) trending = { songs, at: Date.now() };
  return songs;
}

const query = (fields) => new URLSearchParams(Object.entries(fields).filter(([, v]) => v));

/** Words of a song with their times, or no lines when they are not found. */
export const songLyrics = ({ title, artist, album }) =>
  get(`/song-lyrics?${query({ title, artist, album })}`, 6000)
    .then(({ synced, lines }) => ({ isSynced: Boolean(synced), lines: lines ?? [] }))
    .catch(() => ({ isSynced: false, lines: [] }));

/** A fresh 30-second preview. Old preview links stop working after a while. */
export const songPreview = ({ title, artist }) =>
  get(`/song-preview?${query({ title, artist })}`, 6000).catch(() => null);

/** A song from a list, the way a diary entry keeps it. */
export const toAttachedSong = (song) => ({
  provider: song.provider ?? 'curated',
  trackId: song.id,
  title: song.title,
  artist: song.artist,
  album: song.album,
  durationMs: song.durationMs,
  previewUrl: song.previewUrl ?? null,
  artworkUrl: song.artworkUrl ?? null,
  externalUrl: song.externalUrl ?? null,
  coverColor: song.coverColor,
  clipStyle: 'card',
});
