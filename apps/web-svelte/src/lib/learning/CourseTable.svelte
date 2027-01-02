<script>
  import { friendlyDate } from '@chestlist/domain/dates';
  import { COURSE_STATUS_LABEL, courseProgress } from '@chestlist/domain/pursuits';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import { COLUMNS, sortCourses, studyTime } from './courses.js';

  let { courses } = $props();

  let sort = $state({ key: 'status', isDown: false });
  const sorted = $derived(sortCourses(courses, sort));
  const sortBy = (key) => (sort = { key, isDown: sort.key === key && !sort.isDown });
</script>

<!-- A wide table scrolls by itself, so it can be reached with the keyboard too. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="sk-card at-card scroll-box" role="region" aria-label="Courses" tabindex="0">
  <table class="course-table">
    <thead>
      <tr>
        {#each COLUMNS as { key, label } (key)}
          <th
            scope="col"
            aria-sort={sort.key !== key ? 'none' : sort.isDown ? 'descending' : 'ascending'}
          >
            <button type="button" onclick={() => sortBy(key)}>
              {label}
              {#if sort.key === key}
                {const Arrow = $derived(sort.isDown ? ArrowDown : ArrowUp)}
                <Arrow size={14} strokeWidth={2} aria-hidden="true" />
              {/if}
            </button>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each sorted as course (course.id)}
        {const { done, total, percent } = $derived(courseProgress(course))}
        <tr>
          <th scope="row">{course.title}</th>
          <td>{course.platform ?? 'Self-study'}</td>
          <td>{COURSE_STATUS_LABEL[course.status]}</td>
          <td class="tabular">{percent}%{total > 0 ? ` (${done} of ${total})` : ''}</td>
          <td class="tabular">{studyTime(course.minutesLogged)}</td>
          <td>{course.targetDate ? friendlyDate(course.targetDate, 'short') : 'Not set'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
