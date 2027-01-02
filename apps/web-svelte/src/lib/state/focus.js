import { tick } from 'svelte';
import { goTo } from './router.svelte.js';

const WAIT_MS = 4000;

/** Opens a page and moves to one field on it. The field can arrive later, when its data is read. */
export async function goToField(path, id) {
  await goTo(path);
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    await tick();
    const field = document.getElementById(id);
    if (field?.checkVisibility()) {
      field.scrollIntoView({ block: 'center' });
      field.focus();
      return;
    }
    await new Promise((done) => setTimeout(done, 60));
  }
}
