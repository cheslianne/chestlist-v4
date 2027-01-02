import { MAX_MEMORY_PHOTO_BYTES, MAX_RAW_UPLOAD_BYTES } from '@chestlist/domain/bookshelf';
import { UserSafeError } from './errors.js';

/** Largest side and quality, tried in order until the photo is small enough to store. */
const ATTEMPTS = [
  [1440, 0.84],
  [1440, 0.72],
  [1200, 0.62],
  [960, 0.52],
];

const toWebp = (canvas, quality) =>
  new Promise((done) => canvas.toBlob(done, 'image/webp', quality));

const toDataUrl = (blob) =>
  new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result);
    reader.onerror = () => fail(new UserSafeError('That photo could not be read.'));
    reader.readAsDataURL(blob);
  });

/**
 * Makes a photo small enough to send, as WebP. Drawing it again also drops what the camera wrote
 * into the file, such as the place it was taken (ADR-017).
 */
export async function compressPhoto(file) {
  if (!file.type.startsWith('image/')) {
    throw new UserSafeError('Choose a photo (JPEG, PNG or WebP).');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new UserSafeError('That photo is over 8 MB. Choose a smaller one.');
  }
  const picture = await createImageBitmap(file).catch(() => {
    throw new UserSafeError('That file could not be opened. Try a JPEG, PNG or WebP photo.');
  });
  try {
    for (const [side, quality] of ATTEMPTS) {
      const scale = Math.min(1, side / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
      const blob = await toWebp(canvas, quality);
      if (blob && blob.size <= MAX_MEMORY_PHOTO_BYTES) {
        return { blob, dataUrl: await toDataUrl(blob), width: canvas.width, height: canvas.height };
      }
    }
  } finally {
    picture.close();
  }
  throw new UserSafeError('That photo is still too large. Try cropping it a little.');
}
