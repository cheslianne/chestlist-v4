import { vi } from 'vitest';

/** The few browser pieces the stores touch. Import this before any module from `src`. */
export const storage = new Map();

const fakeStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

vi.stubGlobal('window', {
  localStorage: fakeStorage,
  sessionStorage: fakeStorage,
  location: { href: 'http://localhost/' },
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
});
vi.stubGlobal('document', { addEventListener: () => {}, hidden: false });

/** Answers `fetch` with the next item: a body, `{ status, body }`, or an Error. */
export function fakeFetch(...answers) {
  const calls = [];
  vi.stubGlobal('fetch', async (path, options) => {
    calls.push({ path, ...options, body: options.body && JSON.parse(options.body) });
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    const { status = 200, body = answer } = answer;
    return { ok: status < 400, status, json: async () => body };
  });
  return calls;
}
