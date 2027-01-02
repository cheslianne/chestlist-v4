import { achievementsApi } from '../api/achievements.js';
import { Resource } from './resource.svelte.js';

export const achievements = new Resource(achievementsApi.all);
