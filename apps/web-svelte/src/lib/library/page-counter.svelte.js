import { clampPage } from '@chestlist/domain/pursuits';

const PAUSE_MS = 700;

/**
 * Holds the page while someone taps plus and minus, then saves once after a short pause.
 * `save(page)` returns false when it failed, and the last saved page comes back.
 */
export class PageCounter {
  page = $state(0);
  #saved;
  #total;
  #save;
  #timer = null;

  constructor({ page, total, save }) {
    this.page = page;
    this.#saved = page;
    this.#total = total;
    this.#save = save;
  }

  set(page) {
    this.page = clampPage(Number(page), this.#total);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.flush(), PAUSE_MS);
  }

  step(by) {
    this.set(this.page + by);
  }

  /** Saves now if something changed, for example when the page closes. */
  async flush() {
    clearTimeout(this.#timer);
    const { page } = this;
    if (page === this.#saved) return;
    const before = this.#saved;
    this.#saved = page;
    if ((await this.#save(page)) !== false) return;
    this.#saved = before;
    if (this.page === page) this.page = before;
  }
}
