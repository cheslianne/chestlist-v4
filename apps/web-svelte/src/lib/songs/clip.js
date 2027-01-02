export const PREVIEW_SECONDS = 30;
export const CLIP_LENGTHS = [10, 15, 30];

/** Where a clip starts and ends inside a 30-second preview or the whole song. */
export function clipWindow(song, total, isFull) {
  const length = Math.min(
    total,
    Math.max(5, (song.clipEndSec ?? NaN) - (song.clipStartSec ?? NaN) || (isFull ? 30 : total))
  );
  const wanted =
    song.clipSource === (isFull ? 'spotify' : 'preview') ? (song.clipStartSec ?? 0) : 0;
  const start = Math.max(0, Math.min(wanted, total - length));
  return { start, end: start + length };
}

/** Keeps a moved clip inside the song. */
export const moveClip = (start, length, total) =>
  Math.round(Math.max(0, Math.min(start, total - length)) * 10) / 10;

/** Bars that stand in for a waveform. The same song always gets the same ones. */
export function waveform(seed, count = 42) {
  let value = [...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: count }, (_, at) => {
    value = (value * 1103515245 + 12345) >>> 0;
    const swell = 0.55 + 0.45 * Math.sin((at / count) * Math.PI * 3);
    return Math.round((28 + ((value >>> 16) % 72) * swell) * 10) / 10;
  });
}

export const clockText = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
