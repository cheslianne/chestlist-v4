import { reminders } from '../api/reminders.js';
import { UserSafeError } from '../errors.js';

/** 'unsupported', or what the person allowed: 'default' (not asked yet), 'granted' or 'denied'. */
export function pushSupport() {
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return can ? window.Notification.permission : 'unsupported';
}

/** The server's public key, in the bytes the browser asks for. */
export function keyBytes(base64Url) {
  const padded = base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob(padded.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(raw, (letter) => letter.charCodeAt(0));
}

export function deviceLabel(agent) {
  const model = /Android [\d.]+; ([^;)]+)/.exec(agent)?.[1];
  if (model) return model.trim().slice(0, 60);
  return /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : 'This browser';
}

const worker = async () =>
  (await navigator.serviceWorker.getRegistration()) ??
  (await navigator.serviceWorker.register('/sw.js').catch(() => null));

export async function isDeviceOn() {
  if (pushSupport() !== 'granted') return false;
  return Boolean(await (await worker())?.pushManager.getSubscription());
}

/** Asks for permission, so it has to start from a tap. */
export async function turnDeviceOn(publicKey) {
  const answer = await window.Notification.requestPermission();
  if (answer === 'denied') {
    throw new UserSafeError(
      'Notifications are blocked for Chestlist. Allow them in your phone settings, then try again.'
    );
  }
  if (answer !== 'granted') {
    throw new UserSafeError('Chestlist needs permission to send notifications.');
  }
  const registration = await worker();
  if (!registration) {
    throw new UserSafeError('This browser cannot receive Chestlist notifications.');
  }
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey),
    }));
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    throw new UserSafeError('This device could not be added.');
  }
  await reminders.subscribe({
    endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
    deviceLabel: deviceLabel(navigator.userAgent),
  });
}

export async function turnDeviceOff() {
  const subscription = await (await worker())?.pushManager.getSubscription();
  if (!subscription) return;
  // The browser stops either way, and the server drops an address that no longer answers.
  await reminders.unsubscribe(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe();
}
