<script>
  import { normalizeCourseUrl } from '@chestlist/domain/pursuits';
  import { learning } from '../api/learning.js';
  import { UserSafeError } from '../errors.js';
  import { showToast } from '../state/toast.svelte.js';
  import { changeCourses } from '../stores/pursuits.svelte.js';
  import Field from '../ui/Field.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import TextArea from '../ui/TextArea.svelte';
  import { parseModules } from './courses.js';

  let { onclose } = $props();

  let form = $state({ title: '', platform: '', url: '', targetDate: '', lessons: '' });

  async function save() {
    const title = form.title.trim();
    if (!title) throw new UserSafeError('Give the course a name.');
    const url = normalizeCourseUrl(form.url);
    if (form.url.trim() && !url) throw new UserSafeError('The link must start with https://');
    await changeCourses(() =>
      learning.add({
        title,
        platform: form.platform.trim() || null,
        url,
        status: 'in_progress',
        targetDate: form.targetDate || null,
        modules: parseModules(form.lessons),
      })
    );
    showToast(`${title} added.`);
  }
</script>

<Sheet title="Add a course" submitLabel="Add course" onsubmit={save} {onclose}>
  <Field label="Course" maxlength="140" bind:value={form.title} />
  <div class="ui-pair">
    <Field label="Where" placeholder="Coursera, YouTube…" maxlength="60" bind:value={form.platform} />
    <Field label="Finish by" type="date" bind:value={form.targetDate} />
  </div>
  <Field label="Link" type="url" inputmode="url" placeholder="https://" bind:value={form.url} />
  <TextArea label="Lessons" hint="One per line. You can add more later." rows={5} bind:value={form.lessons} />
</Sheet>
