import { prefersReducedMotion } from 'svelte/motion';

/** A transition length, or 0 when the person asked for less motion. */
export const ms = (duration) => (prefersReducedMotion.current ? 0 : duration);
