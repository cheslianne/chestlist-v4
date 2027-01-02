import { Spring, prefersReducedMotion } from 'svelte/motion';

/**
 * A porcelain pill that springs to whichever child is marked current. Attach it to the list and
 * call `find` to get the current child; spread `pill.style` on an absolutely placed element.
 */
export function createGlide(find) {
  const box = new Spring({ x: 0, y: 0, w: 0, h: 0 }, { stiffness: 0.16, damping: 0.72 });
  let isPlaced = $state(false);

  function place(list, instant) {
    const el = find(list);
    if (!el) {
      isPlaced = false;
      return;
    }
    const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    void box.set(next, { instant: instant || !isPlaced || prefersReducedMotion.current });
    isPlaced = true;
  }

  return {
    get style() {
      const { x, y, w, h } = box.current;
      return `translate:${x}px ${y}px;inline-size:${w}px;block-size:${h}px;opacity:${isPlaced ? 1 : 0}`;
    },
    /** Follows a change of the current child with a spring. */
    move: (list) => place(list, false),
    /** Follows resizes and late-loading fonts at once, without a spring. */
    watch(list) {
      const observer = new ResizeObserver(() => place(list, true));
      observer.observe(list);
      for (const child of list.children) observer.observe(child);
      return () => observer.disconnect();
    },
  };
}
