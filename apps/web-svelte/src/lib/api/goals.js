import { ApiError, api } from './client.js';

const q = encodeURIComponent;

export const goals = {
  year: (year) => api(`/compass/goals?year=${year}`),
  create: (goal) => api('/compass/goals', { method: 'POST', body: goal }),
  update: (id, fields) => api(`/compass/goals/${q(id)}`, { method: 'PATCH', body: fields }),
  remove: (id) => api(`/compass/goals/${q(id)}`, { method: 'DELETE' }),
  addStep: (id, title) =>
    api(`/compass/goals/${q(id)}/subgoals`, { method: 'POST', body: { title } }),
  checkStep: (id, completed) =>
    api(`/compass/subgoals/${q(id)}`, { method: 'PATCH', body: { completed } }),
  removeStep: (id) => api(`/compass/subgoals/${q(id)}`, { method: 'DELETE' }),
  addCompassItem: (item) => api('/compass/items', { method: 'POST', body: item }),
  removeCompassItem: (id) => api(`/compass/items/${q(id)}`, { method: 'DELETE' }),
};

export const vision = {
  year: (year) => api(`/vision/${year}`).then((r) => r.visionYear),
  save: (year, fields) =>
    api(`/vision/${year}`, { method: 'PUT', body: fields }).then((r) => r.visionYear),

  /** Sends a compressed photo to the private bucket, then puts it on the year's board. */
  async savePhoto(year, { blob, dataUrl, width, height }) {
    const grant = await api(`/vision/${year}/photo/upload-url`, {
      method: 'POST',
      body: { mimeType: 'image/webp', byteSize: blob.size, width, height },
    });
    if (grant.mode === 'signed_url') {
      const upload = await fetch(grant.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: blob,
      }).catch(() => null);
      if (!upload?.ok) throw new ApiError('The photo could not be uploaded. Please try again.');
    }
    const saved = await api(`/vision/${year}/photo`, {
      method: 'PUT',
      body: {
        storageKey: grant.storageKey,
        ...(grant.mode === 'direct' && { imageBase64: dataUrl }),
      },
    });
    return saved.visionYear;
  },
};

export const letters = {
  year: (year) => api(`/letters/${year}`),
  save: (year, body) => api(`/letters/${year}`, { method: 'PUT', body: { body } }),
};
