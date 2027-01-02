import { FOCUS_TIMER_PRESETS, MIN_LOGGABLE_FOCUS_SECONDS } from '@chestlist/domain/focus';

/**
 * The focus timer. It counts from the clock, not from ticks, so a sleeping tab stays right, and it
 * keeps going while you look at other pages.
 */
class FocusTimer {
  minutes = $state(FOCUS_TIMER_PRESETS.find((p) => p.minutes === 25)?.minutes ?? 25);
  isRunning = $state(false);
  elapsed = $state(0);
  startedAt = $state(null);
  total = $derived(this.minutes * 60);
  left = $derived(Math.max(0, this.total - this.elapsed));
  isDone = $derived(this.left === 0);
  canLog = $derived(!this.isRunning && this.elapsed >= MIN_LOGGABLE_FOCUS_SECONDS);
  #before = 0;
  #since = 0;
  #ticker;

  #read = () => {
    this.elapsed = Math.min(
      this.total,
      this.#before + Math.floor((Date.now() - this.#since) / 1000)
    );
    if (this.isDone) this.pause();
  };

  start() {
    if (this.isRunning) return;
    if (this.isDone) this.reset();
    this.startedAt ??= new Date().toISOString();
    this.#before = this.elapsed;
    this.#since = Date.now();
    this.isRunning = true;
    this.#ticker = setInterval(this.#read, 500);
  }

  pause() {
    clearInterval(this.#ticker);
    if (!this.isRunning) return;
    this.isRunning = false;
    if (!this.isDone) this.#read();
  }

  reset(minutes = this.minutes) {
    clearInterval(this.#ticker);
    this.isRunning = false;
    this.minutes = minutes;
    this.elapsed = 0;
    this.startedAt = null;
  }
}

export const focusTimer = new FocusTimer();
