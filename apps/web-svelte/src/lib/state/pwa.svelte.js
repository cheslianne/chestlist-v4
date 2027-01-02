const HIDE_KEY = 'chestlist_install_banner_dismissed';

/** The browser's own install prompt, kept so the banner can show it at a calm moment. */
let prompt = null;
export const install = $state({ isOffered: false });

export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function startPwa() {
  const isHidden = window.localStorage.getItem(HIDE_KEY) === '1';
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
    install.isOffered = !isHidden && !isInstalled();
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    install.isOffered = false;
  });
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      // Chestlist still works as a normal website without it.
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
}

/** Resolves true when the person installed the app. */
export async function installApp() {
  const event = prompt;
  prompt = null;
  install.isOffered = false;
  if (!event) return false;
  await event.prompt();
  return (await event.userChoice).outcome === 'accepted';
}

export function hideInstall() {
  install.isOffered = false;
  window.localStorage.setItem(HIDE_KEY, '1');
}
