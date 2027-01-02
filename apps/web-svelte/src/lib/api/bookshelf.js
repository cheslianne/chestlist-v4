import { compressPhoto, putPhoto } from '../photo.js';
import { api } from './client.js';

const SHELF = '/bookshelf';
const monthPath = (key) => `${SHELF}/books/${Number(key.slice(0, 4))}/${Number(key.slice(5, 7))}`;

/** A year of photo books, one per month. `key` is 'YYYY-MM'. */
export const bookshelf = {
  year: (year) => api(`${SHELF}/years?year=${year}`),
  book: (key) => api(monthPath(key)),
  saveBook: (key, fields) => api(monthPath(key), { method: 'PUT', body: fields }),
  saveDay: (date, fields) => api(`${SHELF}/days/${date}`, { method: 'PUT', body: fields }),
  deleteDay: (date) => api(`${SHELF}/days/${date}`, { method: 'DELETE' }),
  deletePhoto: (id) => api(`${SHELF}/photos/${id}`, { method: 'DELETE' }),

  async addPhoto(memoryDate, file) {
    const photo = await compressPhoto(file, { withThumb: true });
    const size = { width: photo.width, height: photo.height, byteSize: photo.blob.size };
    const grant = await api(`${SHELF}/upload-url`, {
      method: 'POST',
      body: { memoryDate, mimeType: 'image/webp', ...size },
    });
    const isDirect = grant.mode !== 'signed_url';
    if (!isDirect) {
      await Promise.all([
        putPhoto(grant.uploadUrl, photo.blob),
        putPhoto(grant.thumbUploadUrl, photo.thumb),
      ]);
    }
    return api(`${SHELF}/photos`, {
      method: 'POST',
      body: {
        photoId: grant.photoId,
        memoryDate,
        storageKey: grant.storageKey,
        thumbKey: grant.thumbKey,
        ...size,
        ...(isDirect && { imageBase64: photo.dataUrl, thumbBase64: photo.thumbDataUrl }),
      },
    });
  },
};
