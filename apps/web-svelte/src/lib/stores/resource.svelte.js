import { errorMessage } from '../errors.js';

const all = new Set();

/**
 * One piece of server data that depends on a key, such as a day or a year.
 * `data` stays on screen while it is read again, and a late answer for an older key is dropped.
 */
export class Resource {
  data = $state.raw(null);
  error = $state(null);
  isLoading = $state(false);
  key = $state(null);
  #read;
  #turn = 0;

  constructor(read) {
    this.#read = read;
    all.add(this);
  }

  /** Reads the data for `key`, unless it is already here. */
  load(key = 'all') {
    if (key === this.key && (this.data || this.isLoading)) return undefined;
    if (key !== this.key) this.data = null;
    this.key = key;
    return this.refresh();
  }

  /** Reads the same key again. */
  async refresh() {
    if (this.key === null) return;
    const turn = ++this.#turn;
    this.isLoading = true;
    try {
      const data = await this.#read(this.key);
      if (turn !== this.#turn) return;
      this.data = data;
      this.error = null;
    } catch (error) {
      if (turn !== this.#turn) return;
      console.error('[Chestlist][load]', error?.code ?? error?.name);
      this.error = errorMessage(error);
    }
    this.isLoading = false;
  }

  /** Changes what is on screen before the server answers. */
  patch(change) {
    if (this.data) this.data = change(this.data);
  }

  clear() {
    this.#turn += 1;
    this.data = null;
    this.error = null;
    this.key = null;
    this.isLoading = false;
  }
}

/** For a store of another shape that also holds private data. It needs a `clear()`. */
export const clearOnLogout = (store) => void all.add(store);

/** Logging out leaves nothing of the last person in memory. */
export const clearResources = () => all.forEach((resource) => resource.clear());
