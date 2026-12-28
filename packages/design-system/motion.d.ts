export interface SpringConfig {
  readonly type: 'spring';
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
}

export interface ChestlistSprings {
  readonly springSoft: SpringConfig;
  readonly springPop: SpringConfig;
  readonly easeSoft: readonly [number, number, number, number];
  readonly easeBounce: readonly [number, number, number, number];
  readonly staggerStep: number;
}

export declare const CHESTLIST_SPRINGS: ChestlistSprings;
export declare function prefersReducedMotion(): boolean;
export declare function navigateWithViewTransition(
  updateDom: () => void | Promise<void>,
  direction?: 'forward' | 'backward' | 'theme'
): Promise<void>;
export declare function canTransitionDisplay(): boolean;
export declare function supportsTopLayerExit(): boolean;
export declare function closeTopLayer(element: HTMLElement | null): Promise<void>;
export declare function observeScrollRevealsFallback(selector?: string): () => void;
