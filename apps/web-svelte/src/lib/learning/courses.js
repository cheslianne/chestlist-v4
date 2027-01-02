import { COURSE_STATUSES, COURSE_STATUS_LABEL, courseProgress } from '@chestlist/domain/pursuits';

export const STATUS_OPTIONS = COURSE_STATUSES.map((value) => ({
  value,
  label: COURSE_STATUS_LABEL[value],
}));

export function studyTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours}h`, (rest || !hours) && `${rest}m`].filter(Boolean).join(' ');
}

/** One lesson per line. Blank lines and list marks are dropped. */
export const parseModules = (text, max = 100) =>
  text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)
    .slice(0, max);

export const COLUMNS = [
  { key: 'title', label: 'Course', value: (course) => course.title.toLowerCase() },
  { key: 'platform', label: 'Where', value: (course) => course.platform?.toLowerCase() ?? '~' },
  { key: 'status', label: 'Status', value: (course) => COURSE_STATUSES.indexOf(course.status) },
  { key: 'progress', label: 'Progress', value: (course) => courseProgress(course).percent },
  { key: 'time', label: 'Studied', value: (course) => course.minutesLogged },
  { key: 'target', label: 'Target', value: (course) => course.targetDate ?? '9999' },
];

export function sortCourses(courses, { key, isDown }) {
  const { value } = COLUMNS.find((column) => column.key === key);
  const way = isDown ? -1 : 1;
  return [...courses].sort((a, b) => {
    const [left, right] = [value(a), value(b)];
    if (left === right) return a.title.localeCompare(b.title);
    return left < right ? -way : way;
  });
}
