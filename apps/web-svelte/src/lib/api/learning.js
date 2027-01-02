import { api } from './client.js';

const ROOT = '/learning';
const send = (method) => (path, body) => api(`${ROOT}${path}`, { method, body });
const post = send('POST');
const patch = send('PATCH');
const remove = send('DELETE');

export const learning = {
  all: async () => (await api(`${ROOT}/courses`)).courses,
  add: (course) => post('/courses', course),
  save: (id, fields) => patch(`/courses/${id}`, fields),
  remove: (id) => remove(`/courses/${id}`),
  addModule: (id, title) => post(`/courses/${id}/modules`, { title }),
  tickModule: (id, done) => patch(`/modules/${id}`, { done }),
  removeModule: (id) => remove(`/modules/${id}`),
  logTime: (id, minutes, date) => post(`/courses/${id}/log`, { minutes, date }),
};
