/**
 * Chestlist v4 — Progressive-Enhancement Motion & Top-Layer Helpers (ADR-072)
 * Zero external dependencies; gracefully degrades in older browsers and
 * strictly honors prefers-reduced-motion.
 */

export const CHESTLIST_SPRINGS = Object.freeze({
  springSoft: { type: 'spring', stiffness: 320, damping: 28, mass: 0.9 },
  springPop: { type: 'spring', stiffness: 460, damping: 24, mass: 0.8 },
  easeSoft: [0.22, 1, 0.36, 1],
  easeBounce: [0.22, 1.2, 0.36, 1],
  staggerStep: 0.045,
});

/**
 * Check whether the user prefers reduced motion.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Trigger a directional SPA View Transition with safe feature detection.
 * @param {() => void | Promise<void>} updateDom
 * @param {'forward' | 'backward' | 'theme'} [direction='forward']
 */
export function navigateWithViewTransition(updateDom, direction = 'forward') {
  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion()
  ) {
    return Promise.resolve(updateDom());
  }

  try {
    const transition = document.startViewTransition({
      update: updateDom,
      types: [direction],
    });
    return transition.finished.catch(() => {});
  } catch {
    // Fallback for browsers supporting startViewTransition(callback) without options object
    const transition = document.startViewTransition(updateDom);
    return transition.finished.catch(() => {});
  }
}

let cachedDisplayTransitionSupport;

/**
 * Reliably probe discrete display transition support (guards Firefox bug 1882408).
 */
export function canTransitionDisplay() {
  if (cachedDisplayTransitionSupport !== undefined) {
    return cachedDisplayTransitionSupport;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }

  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

/**
 * Check native top-layer exit animation support (overlay + discrete display).
 */
export function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

/**
 * Animate closing a <dialog> or [popover] element with cross-browser fallback.
 * @param {HTMLElement} element
 */
export async function closeTopLayer(element) {
  if (!element) return;

  if (!supportsTopLayerExit() && !prefersReducedMotion()) {
    element.setAttribute('data-closing', '');
    const animations = element.getAnimations?.({ subtree: true }) ?? [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
    if (!element.hasAttribute('data-closing')) return;
    element.removeAttribute('data-closing');
  }

  if (typeof element.close === 'function' && element.hasAttribute('open')) {
    element.close();
  } else if (typeof element.hidePopover === 'function') {
    try {
      element.hidePopover();
    } catch {
      // Already closed
    }
  }
}

/**
 * Attach an IntersectionObserver fallback ONLY when native CSS Scroll-Driven
 * Animations are unsupported and the user allows motion.
 * @param {string} [selector='.chest-scroll-reveal']
 * @returns {() => void} cleanup function
 */
export function observeScrollRevealsFallback(selector = '.chest-scroll-reveal') {
  if (
    typeof window === 'undefined' ||
    prefersReducedMotion() ||
    window.CSS?.supports?.('(animation-timeline: view()) and (animation-range: entry)')
  ) {
    return () => {};
  }

  const nodes = Array.from(document.querySelectorAll(selector));
  if (nodes.length === 0) return () => {};

  nodes.forEach((node) => node.setAttribute('data-reveal', 'pending'));

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.setAttribute('data-reveal', 'visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );

  nodes.forEach((node) => observer.observe(node));
  return () => observer.disconnect();
}
