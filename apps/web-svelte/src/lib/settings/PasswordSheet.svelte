<script>
  import { changePassword } from '../auth.js';
  import { UserSafeError } from '../errors.js';
  import { PASSWORD_HINT, newPasswordProblem } from '../password.js';
  import { showToast } from '../state/toast.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';

  let { onclose } = $props();

  let current = $state('');
  let next = $state('');
  let repeat = $state('');

  async function save() {
    if (!current) throw new UserSafeError('Enter your current password.');
    const problem = newPasswordProblem(next);
    if (problem) throw new UserSafeError(problem);
    if (next !== repeat) throw new UserSafeError('The two new passwords are different.');
    await changePassword(current, next);
    showToast('New password saved. Your other devices are logged out.');
  }
</script>

<Sheet
  title="Change password"
  description="Your other devices will be logged out. Your diary PIN stays the same."
  submitLabel="Save password"
  onsubmit={save}
  {onclose}
>
  <Field
    label="Current password"
    type="password"
    autocomplete="current-password"
    bind:value={current}
  />
  <Field
    label="New password"
    type="password"
    autocomplete="new-password"
    hint={PASSWORD_HINT}
    bind:value={next}
  />
  <Field
    label="New password again"
    type="password"
    autocomplete="new-password"
    bind:value={repeat}
  />
</Sheet>
