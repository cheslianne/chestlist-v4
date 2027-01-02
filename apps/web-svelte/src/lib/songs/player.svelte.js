import { errorMessage } from '../errors.js';
import { showToast } from '../state/toast.svelte.js';
import { clearOnLogout } from '../stores/resource.svelte.js';
import { PREVIEW_SECONDS, clipWindow } from './clip.js';
import { songPreview } from './songs.js';
import {
  canStreamSpotifyHere,
  getSpotifySession,
  pauseSpotifyPlayback,
  playSpotifyClip,
  resolveSpotifyTrack,
} from './spotify.js';

const OWNER = 'chestlist-player';
const NO_SOUND = 'This song has no preview to play. Use "Open full" to hear it.';

/** Whole songs need Spotify Premium and a browser that can play them. */
export const canPlayFull = () => canStreamSpotifyHere() && Boolean(getSpotifySession()?.isPremium);

/** One player for the app, so two songs never play at once. Nothing plays until it is tapped. */
class SongPlayer {
  /** The id of what is playing, or null. */
  id = $state(null);
  position = $state(0);
  #audio = null;
  #turn = 0;

  toggle(id, song) {
    return this.id === id ? this.stop() : this.play(id, song);
  }

  async play(id, song) {
    this.stop();
    const turn = this.#turn;
    this.id = id;
    try {
      if (canPlayFull() && (await this.#playFull(song, turn))) return;
      if (turn !== this.#turn) return;
      await this.#playPreview(song, turn);
    } catch (error) {
      if (turn !== this.#turn) return;
      console.error('[Chestlist][song]', error?.name);
      this.stop();
      showToast(error?.name === 'NotAllowedError' ? 'Tap play again to start.' : NO_SOUND);
    }
  }

  stop() {
    this.#turn += 1;
    this.#audio?.pause();
    this.#audio = null;
    if (this.id !== null) void pauseSpotifyPlayback(OWNER).catch(() => {});
    this.id = null;
    this.position = 0;
  }

  clear() {
    this.stop();
  }

  async #playFull(song, turn) {
    const track = song.spotifyUri
      ? { uri: song.spotifyUri, durationMs: song.durationMs }
      : await resolveSpotifyTrack(song.title, song.artist);
    if (!track?.uri || turn !== this.#turn) return false;
    const total = (track.durationMs || song.durationMs) / 1000;
    const { start, end } = clipWindow(song, total, true);
    try {
      await playSpotifyClip({
        ownerId: OWNER,
        uri: track.uri,
        startSec: start,
        endSec: end,
        loop: false,
        onProgress: (seconds) => turn === this.#turn && (this.position = seconds),
        onEnded: () => turn === this.#turn && this.stop(),
      });
      return true;
    } catch (error) {
      // The preview plays instead.
      if (turn === this.#turn) showToast(errorMessage(error));
      return false;
    }
  }

  async #playPreview(song, turn) {
    const { start, end } = clipWindow(song, PREVIEW_SECONDS, false);
    const begin = async (url) => {
      const audio = new Audio(url);
      this.#audio = audio;
      audio.currentTime = start;
      audio.ontimeupdate = () => {
        if (turn !== this.#turn) return;
        this.position = audio.currentTime;
        if (audio.currentTime >= end) this.stop();
      };
      audio.onended = () => turn === this.#turn && this.stop();
      await audio.play();
    };
    if (song.previewUrl) {
      try {
        return await begin(song.previewUrl);
      } catch (error) {
        if (turn !== this.#turn || error?.name === 'NotAllowedError') throw error;
      }
    }
    // Preview links run out, so a new one is asked for once.
    const fresh = await songPreview(song);
    if (turn !== this.#turn) return undefined;
    if (!fresh?.previewUrl) throw new Error('no preview');
    return begin(fresh.previewUrl);
  }
}

export const player = new SongPlayer();
clearOnLogout(player);
