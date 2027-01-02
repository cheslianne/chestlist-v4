/** One message at a time, in the corner. */
export const toast = $state({ message: null, actions: [] });

let timer;

export function showToast(message, { actions = [], seconds = 5 } = {}) {
  clearTimeout(timer);
  toast.message = message;
  toast.actions = actions;
  timer = setTimeout(hideToast, seconds * 1000);
}

export function hideToast() {
  clearTimeout(timer);
  toast.message = null;
  toast.actions = [];
}
