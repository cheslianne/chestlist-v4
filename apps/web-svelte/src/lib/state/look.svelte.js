import { navigateWithViewTransition } from '@chestlist/design-system/motion';
import { flushSync } from 'svelte';
import { normalizeTheme } from '../themes.js';

const THEME_KEY = 'chestlist_theme';
const MODE_KEY = 'chestlist_color_mode';
const DISCRETE_KEY = 'chestlist_discrete_mode';

const read = (storage, key) => {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
};

const write = (storage, key, value) => {
  try {
    window[storage].setItem(key, value);
  } catch {
    // Storage is blocked: the choice lasts until the page closes.
  }
};

const asMode = (raw) => (raw === 'dark' ? 'dark' : 'light');

/** Theme, Warm Dark and Discrete Mode. Discrete Mode lasts for the tab, the others for the device. */
export const look = $state({
  theme: normalizeTheme(read('localStorage', THEME_KEY)),
  mode: asMode(read('localStorage', MODE_KEY)),
  discrete: read('sessionStorage', DISCRETE_KEY) === 'true',
});

/** Set by the session, so a signed-in choice is saved to the account as well. */
let saveToAccount = () => {};
export const onLookSaved = (save) => {
  saveToAccount = save;
};

function paint() {
  const root = document.documentElement;
  root.dataset.theme = look.theme;
  root.dataset.mode = look.mode;
  root.dataset.discrete = String(look.discrete);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', look.mode);
}

function change(next) {
  void navigateWithViewTransition(() => {
    flushSync(() => Object.assign(look, next));
    paint();
  }, 'theme');
}

export function setTheme(theme) {
  if (theme === look.theme) return;
  change({ theme });
  write('localStorage', THEME_KEY, theme);
  saveToAccount({ theme });
}

export function toggleMode() {
  const mode = look.mode === 'dark' ? 'light' : 'dark';
  change({ mode });
  write('localStorage', MODE_KEY, mode);
  saveToAccount({ color_mode: mode });
}

export function toggleDiscrete() {
  look.discrete = !look.discrete;
  paint();
  write('sessionStorage', DISCRETE_KEY, String(look.discrete));
  saveToAccount({ discrete_mode: look.discrete });
}

/** Takes the look saved in the account. Fields the account does not have stay as they are. */
export function applyAccountLook({ theme, color_mode: mode, discrete_mode: discrete }) {
  if (theme) {
    look.theme = normalizeTheme(theme);
    write('localStorage', THEME_KEY, look.theme);
  }
  if (mode) {
    look.mode = asMode(mode);
    write('localStorage', MODE_KEY, look.mode);
  }
  if (typeof discrete === 'boolean') {
    look.discrete = discrete;
    write('sessionStorage', DISCRETE_KEY, String(discrete));
  }
  paint();
}

/** Follows a change made in another tab. */
window.addEventListener('storage', (event) => {
  if (event.key === THEME_KEY && event.newValue) look.theme = normalizeTheme(event.newValue);
  else if (event.key === MODE_KEY && event.newValue) look.mode = asMode(event.newValue);
  else return;
  paint();
});

paint();
