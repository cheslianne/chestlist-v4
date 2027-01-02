<script>
  import { isPesoAmount } from '../money.js';
  import Field from './Field.svelte';

  /** A peso amount as it is typed. Read it with `typedCentavos(value)`. */
  let { label, value = $bindable(''), ...rest } = $props();
</script>

<Field
  {label}
  bind:value
  inputmode="decimal"
  autocomplete="off"
  placeholder="0.00"
  error={isPesoAmount(value) ? undefined : 'Type a number, like 120 or 120.50.'}
  {...rest}
/>
