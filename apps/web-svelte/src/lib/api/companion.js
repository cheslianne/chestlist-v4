import { api } from './client.js';

/**
 * Stars for Chesty: kind is 'habit_bloom', 'sunday_reset' or 'savings_deposit'. Each day gives one
 * at most. What was saved stays saved if this fails, so a failure only means no stars are shown.
 */
export async function awardStars(kind, date) {
  try {
    const result = await api('/companion/reward', { method: 'POST', body: { kind, date } });
    return result.awarded ? result.starsAwarded : 0;
  } catch {
    return 0;
  }
}
