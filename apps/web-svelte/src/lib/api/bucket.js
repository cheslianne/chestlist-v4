import { savePhotoTo } from '../photo.js';
import { api } from './client.js';

const ROOT = '/bucket';

export const bucket = {
  all: async () => (await api(ROOT)).items,
  save: (id, fields) =>
    api(id ? `${ROOT}/${id}` : ROOT, { method: id ? 'PATCH' : 'POST', body: fields }),
  remove: (id) => api(`${ROOT}/${id}`, { method: 'DELETE' }),
  savePhoto: (id, file) => savePhotoTo(api, `${ROOT}/${id}/photo`, file),
  removePhoto: (id) => api(`${ROOT}/${id}/photo`, { method: 'DELETE' }),
};
