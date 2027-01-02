<script>
  /** A tear-off desk calendar page. The day is written beside it, so this is only the picture. */
  let { date } = $props();

  const month = $derived(
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' })
  );
</script>

<div class="at-dateblock" aria-hidden="true">
  <span class="at-dateblock__head">{month}</span>
  <span class="at-dateblock__day">{Number(date.slice(8))}</span>
</div>
