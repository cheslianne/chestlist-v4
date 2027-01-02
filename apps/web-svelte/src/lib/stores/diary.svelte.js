import { diaryApi } from '../api/diary.js';
import { draftFrom, toEntry } from '../diary/draft.js';
import { sessionStep } from '../diary/session.js';
import { errorMessage } from '../errors.js';
import { showToast } from '../state/toast.svelte.js';
import { clearOnLogout } from './resource.svelte.js';

const LOCKED = 423;
const CHECK_EVERY_MS = 20_000;
const LOCKED_ITSELF = 'Your diary locked itself. Enter your PIN to open it again.';
const COULD_NOT_LOAD = 'Your diary entries could not load. They are still saved.';

const newestFirst = (entries) =>
  [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

/**
 * The PIN-locked diary. Entries are in memory only while it is open. They are never put in a store
 * another space reads, and a locked diary says it is locked instead of looking empty.
 * `status` is 'loading', 'setup' (no PIN yet), 'locked', 'open' or 'error'.
 */
class Diary {
  status = $state('loading');
  entries = $state.raw(null);
  /** The page being written. It waits here, unseen, while the diary is locked. */
  draft = $state(null);
  problem = $state(null);
  lockedUntil = $state(0);
  #turn = 0;
  #timer = null;
  #lastActivity = 0;
  #lastRenewal = 0;

  /** Asks the server if the diary is already unlocked in this browser. */
  async check() {
    if (this.status === 'open') return;
    const turn = ++this.#turn;
    this.problem = null;
    try {
      const pin = await diaryApi.pinStatus();
      if (turn !== this.#turn) return;
      this.lockedUntil = pin.lockedUntil ?? 0;
      if (pin.isUnlocked) this.#open();
      else this.status = pin.isConfigured ? 'locked' : 'setup';
    } catch (error) {
      if (turn !== this.#turn) return;
      this.problem = errorMessage(error);
      this.status = 'error';
    }
  }

  /** Returns null when it opened, or what to tell the person. */
  async unlock(pin) {
    try {
      await diaryApi.unlock(pin);
      this.lockedUntil = 0;
      this.#open();
      return null;
    } catch (error) {
      const wait = error?.data?.isLocked ? error.data.remainingLockoutSeconds : 0;
      if (wait > 0) this.lockedUntil = Date.now() + wait * 1000;
      return errorMessage(error);
    }
  }

  async createPin(pin) {
    await diaryApi.setPin(pin);
    this.#open();
  }

  async resetPin(password, pin) {
    await diaryApi.resetPin(password, pin);
    this.lockedUntil = 0;
    await this.check(); // the server says if the new PIN also opened the diary
  }

  /** A failed load keeps what is on screen and says the entries are safe. */
  async load() {
    const turn = this.#turn;
    this.problem = null;
    try {
      const answer = await diaryApi.entries();
      if (turn !== this.#turn) return;
      this.entries = newestFirst(answer.entries);
    } catch (error) {
      if (turn !== this.#turn || this.#closedByServer(error)) return;
      this.problem = COULD_NOT_LOAD;
    }
  }

  async save(draft) {
    const existing = this.entries?.find((entry) => entry.id === draft.id);
    const entry = toEntry($state.snapshot(draft), existing);
    try {
      await diaryApi.save(entry);
    } catch (error) {
      this.#closedByServer(error);
      throw error;
    }
    if (this.status !== 'open') return entry; // locked while it was being saved
    this.entries = newestFirst([
      entry,
      ...(this.entries ?? []).filter((other) => other.id !== entry.id),
    ]);
    return entry;
  }

  async remove(id) {
    try {
      await diaryApi.remove(id);
    } catch (error) {
      this.#closedByServer(error);
      throw error;
    }
    if (this.entries) this.entries = this.entries.filter((entry) => entry.id !== id);
  }

  openEntry(entry) {
    this.draft = draftFrom(entry);
  }

  /** Locks at once on screen. The server is told too, but never waited for. */
  lock(message) {
    this.#close('locked');
    void diaryApi.lock().catch(() => {});
    if (message) showToast(message);
  }

  /** Something was typed, tapped or scrolled. */
  noteActivity = () => {
    this.#lastActivity = Date.now();
  };

  clear() {
    this.#close('loading');
    this.draft = null;
    this.problem = null;
    this.lockedUntil = 0;
  }

  #open() {
    this.#turn += 1;
    this.status = 'open';
    this.#lastActivity = Date.now();
    this.#lastRenewal = Date.now();
    for (const name of ['pointerdown', 'keydown', 'scroll']) {
      window.addEventListener(name, this.noteActivity, { passive: true, capture: true });
    }
    clearInterval(this.#timer);
    this.#timer = setInterval(() => void this.#tick(), CHECK_EVERY_MS);
    void this.load();
  }

  #close(status) {
    this.#turn += 1; // an answer still on its way must not fill a closed diary
    clearInterval(this.#timer);
    for (const name of ['pointerdown', 'keydown', 'scroll']) {
      window.removeEventListener(name, this.noteActivity, { capture: true });
    }
    this.entries = null;
    this.status = status;
  }

  #closedByServer(error) {
    if (error?.status !== LOCKED) return false;
    this.lock(LOCKED_ITSELF);
    return true;
  }

  async #tick() {
    const now = Date.now();
    const step = sessionStep({
      now,
      lastActivity: this.#lastActivity,
      lastRenewal: this.#lastRenewal,
    });
    if (step === 'lock') this.lock(LOCKED_ITSELF);
    if (step !== 'renew') return;
    this.#lastRenewal = now;
    const turn = this.#turn;
    const pin = await diaryApi.pinStatus().catch(() => null); // offline: try again later
    if (turn === this.#turn && pin && !pin.isUnlocked) this.lock(LOCKED_ITSELF);
  }
}

export const diary = new Diary();
clearOnLogout(diary);
