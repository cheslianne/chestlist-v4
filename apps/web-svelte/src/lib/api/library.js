import { api } from './client.js';

const ROOT = '/library';
const send = (method) => (path, body) => api(`${ROOT}${path}`, { method, body });
const post = send('POST');
const put = send('PUT');
const patch = send('PATCH');
const remove = send('DELETE');

export const library = {
  year: (year) => api(`${ROOT}?year=${year}`),
  search: async (text, signal) =>
    (await api(`${ROOT}/search?q=${encodeURIComponent(text)}`, { signal })).results,
  description: (id) => api(`${ROOT}/books/${id}/description`),
  addBook: (book) => post('/books', book),
  saveBook: (id, fields) => patch(`/books/${id}`, fields),
  deleteBook: (id) => remove(`/books/${id}`),
  savePage: (id, page, date) => post(`/books/${id}/page`, { page, date }),
  addQuote: (quote) => post('/quotes', quote),
  deleteQuote: (id) => remove(`/quotes/${id}`),
  saveGoal: (year, targetBooks) => put('/goal', { year, targetBooks }),
};
