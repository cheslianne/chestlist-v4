import { getManilaDateString } from '@chestlist/domain/dates';
import { manilaMinuteOfDay } from '@chestlist/domain/dayTimeline';

/** The date and minute in Manila. Every page reads the day from here, so midnight moves them all. */
export const clock = $state({
  today: getManilaDateString(),
  minute: manilaMinuteOfDay(new Date()),
});

function tick() {
  const now = new Date();
  clock.today = getManilaDateString(now);
  clock.minute = manilaMinuteOfDay(now);
}

setInterval(tick, 20_000);
// A laptop that was asleep catches up as soon as it is looked at.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});
