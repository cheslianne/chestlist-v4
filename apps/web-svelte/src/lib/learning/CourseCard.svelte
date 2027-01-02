<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { courseProgress, nextModule } from '@chestlist/domain/pursuits';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import { learning } from '../api/learning.js';
  import { showToast } from '../state/toast.svelte.js';
  import { act } from '../stores/act.js';
  import { clock } from '../stores/clock.svelte.js';
  import { changeCourses } from '../stores/pursuits.svelte.js';
  import ConfirmButton from '../ui/ConfirmButton.svelte';
  import KeycapButton from '../ui/KeycapButton.svelte';
  import Meter from '../ui/Meter.svelte';
  import SelectField from '../ui/SelectField.svelte';
  import Stamp from '../ui/Stamp.svelte';
  import { STATUS_OPTIONS, studyTime } from './courses.js';

  let { course } = $props();

  const TIMES = [
    { minutes: 15, label: '+15m' },
    { minutes: 30, label: '+30m' },
    { minutes: 60, label: '+1h' },
  ];
  let isBusy = $state(false);
  let newModule = $state('');

  const progress = $derived(courseProgress(course));
  const next = $derived(nextModule(course));
  const modules = $derived([...course.modules].sort((a, b) => a.sortOrder - b.sortOrder));

  async function change(run, message) {
    if (isBusy) return false;
    isBusy = true;
    const ok = await act(() => changeCourses(run));
    isBusy = false;
    if (ok && message) showToast(message);
    return ok;
  }

  const log = ({ minutes }) =>
    change(
      () => learning.logTime(course.id, minutes, clock.today),
      `${studyTime(minutes)} added to ${course.title}.`
    );

  async function addModule(event) {
    event.preventDefault();
    const title = newModule.trim();
    if (title && (await change(() => learning.addModule(course.id, title)))) newModule = '';
  }
</script>

<article class="sk-card at-card sect course" aria-labelledby="course-{course.id}">
  <header class="sect__head">
    <div class="hero-text">
      <h3 id="course-{course.id}" class="font-display sect__title">{course.title}</h3>
      <p class="quiet">
        {course.platform ?? 'Self-study'}{course.targetDate
          ? `, finish by ${friendlyDate(course.targetDate, 'short')}`
          : ''}
      </p>
    </div>
    <ConfirmButton
      label="Delete {course.title}"
      title="Delete this course?"
      description="{course.title}, its lessons and its study time are removed for good."
      onconfirm={() => changeCourses(() => learning.remove(course.id))}
    />
  </header>

  <div class="hero-text">
    <div class="split">
      <strong class="figure tabular">{progress.percent}%</strong>
      {#if progress.total > 0}
        <span class="quiet tabular">{progress.done} of {progress.total} lessons</span>
      {/if}
    </div>
    <Meter
      percent={progress.percent}
      label="Progress of {course.title}"
      text="{progress.percent}%"
    />
    {#if next}<p>Next: {next.title}</p>{/if}
  </div>

  {#if course.status !== 'done'}
    <div class="course__log">
      <span>
        Studied today?
        {#if course.minutesThisWeek > 0}
          <span class="quiet tabular">{studyTime(course.minutesThisWeek)} this week</span>
        {/if}
      </span>
      <div class="sect__tools">
        {#each TIMES as time (time.minutes)}
          <KeycapButton variant="porcelain" disabled={isBusy} onclick={() => log(time)}>
            {time.label}
          </KeycapButton>
        {/each}
      </div>
    </div>
  {/if}

  <div class="course__foot">
    <SelectField
      label="Status of {course.title}"
      quiet
      options={STATUS_OPTIONS}
      disabled={isBusy}
      bind:value={
        () => course.status, (status) => change(() => learning.save(course.id, { status }))
      }
    />
    {#if course.url}
      <a class="ui-link" href={course.url} target="_blank" rel="noopener noreferrer">
        Open course <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
      </a>
    {/if}
  </div>

  <details class="fold">
    <summary>Lessons <span class="quiet tabular">{progress.done}/{progress.total}</span></summary>
    <ul class="rows">
      {#each modules as lesson (lesson.id)}
        <li class="row">
          <Stamp
            done={lesson.done}
            label="{lesson.done ? 'Not done yet' : 'Done'}: {lesson.title}"
            disabled={isBusy}
            onclick={() => change(() => learning.tickModule(lesson.id, !lesson.done))}
          />
          <span class={['row__main', lesson.done && 'quiet']}>{lesson.title}</span>
          <ConfirmButton
            label="Delete {lesson.title}"
            title="Delete this lesson?"
            description="{lesson.title} is removed from the course."
            onconfirm={() => changeCourses(() => learning.removeModule(lesson.id))}
          />
        </li>
      {/each}
    </ul>
    <form class="add-row" onsubmit={addModule}>
      <input
        class="chest-input"
        aria-label="New lesson in {course.title}"
        placeholder="Add a lesson"
        maxlength="140"
        bind:value={newModule}
      />
      <KeycapButton type="submit" variant="porcelain" disabled={isBusy || !newModule.trim()}>
        Add
      </KeycapButton>
    </form>
  </details>
</article>
