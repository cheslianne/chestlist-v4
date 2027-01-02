import { errorMessage } from '../errors.js';
import { showToast } from '../state/toast.svelte.js';

/**
 * Runs a small change that has no form to show an error in. Says what went wrong in the corner and
 * returns whether it worked.
 */
export async function act(change) {
  try {
    await change();
    return true;
  } catch (error) {
    console.error('[Chestlist][act]', error?.code ?? error?.name);
    showToast(errorMessage(error));
    return false;
  }
}
