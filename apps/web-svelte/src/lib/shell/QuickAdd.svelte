<script>
  import { goToField } from '../state/focus.js';
  import { goTo } from '../state/router.svelte.js';
  import Medallion from '../ui/Medallion.svelte';
  import Sheet from '../ui/Sheet.svelte';

  /** The four things people add most (ADR-082). Each one opens its page with the first field ready. */
  let { onclose } = $props();

  const ACTIONS = [
    {
      label: 'Add expense',
      note: 'What you bought and how much',
      icon: 'receipt',
      color: 'var(--cat-food)',
      go: () => goToField('/finances/budget', 'expense-title'),
    },
    {
      label: 'Add task',
      note: 'Something to do today',
      icon: 'check',
      color: 'var(--cat-transport)',
      go: () => goToField('/planner/today', 'new-task-title'),
    },
    {
      label: 'Daily check-in',
      note: 'Sleep, energy and mood, in a minute',
      icon: 'heart',
      color: 'var(--cat-care)',
      go: () => goToField('/', 'daily-checkin'),
    },
    {
      label: 'Write diary',
      note: 'Opens behind your PIN',
      icon: 'book',
      color: 'var(--cat-school)',
      go: () => goTo('/keepsakes/diary'),
    },
  ];

  let next = null;
</script>

<!-- The page opens after the window has closed, so focus is not handed back to the button. -->
<Sheet
  title="Quick add"
  onclose={() => {
    onclose();
    next?.();
  }}
>
  {#snippet children(close)}
    <ul class="quick-add">
      {#each ACTIONS as action (action.label)}
        <li>
          <button
            type="button"
            class="sk-btn-porcelain quick-add__item"
            onclick={() => {
              next = action.go;
              close();
            }}
          >
            <Medallion icon={action.icon} color={action.color} size={46} />
            <span>
              <strong>{action.label}</strong>
              <span class="quiet">{action.note}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/snippet}
</Sheet>
