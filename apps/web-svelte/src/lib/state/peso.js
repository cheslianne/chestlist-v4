import { maskPesos } from '@chestlist/domain/money';
import { formatPHP } from '../money.js';
import { look } from './look.svelte.js';

/** An amount for the page. Discrete Mode shows dots in its place. */
export const peso = (centavos) => formatPHP(centavos, { discrete: look.discrete });

/** A sentence for the page. Discrete Mode hides the amounts inside it (ADR-085). */
export const hush = (text) => (look.discrete && text ? maskPesos(text) : text);
