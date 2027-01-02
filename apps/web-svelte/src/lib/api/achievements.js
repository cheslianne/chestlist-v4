import { savePhotoTo } from '../photo.js';
import { api } from './client.js';

const ROOT = '/achievements';

export const achievementsApi = {
  all: async () => (await api(ROOT)).achievements,
  save: async (id, fields) => {
    const path = id ? `${ROOT}/${id}` : ROOT;
    return (await api(path, { method: id ? 'PUT' : 'POST', body: fields })).achievement;
  },
  remove: (id) => api(`${ROOT}/${id}`, { method: 'DELETE' }),
  savePhoto: (id, file) => savePhotoTo(api, `${ROOT}/${id}/photo`, file),
  removePhoto: (id) => api(`${ROOT}/${id}/photo`, { method: 'DELETE' }),
};
