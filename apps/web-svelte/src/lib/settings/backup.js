import { getManilaDateString } from '@chestlist/domain/dates';
import { achievementsApi } from '../api/achievements.js';
import { bucket } from '../api/bucket.js';
import { learning } from '../api/learning.js';
import { library } from '../api/library.js';
import { READ } from '../api/tables.js';

/** Everything that is not behind the diary PIN. The diary is left out on purpose. */
export async function readBackup(userId) {
  const today = getManilaDateString();
  const parts = {
    ...Object.fromEntries(Object.entries(READ).map(([name, read]) => [name, read(userId)])),
    achievements: achievementsApi.all(),
    library: library.year(Number(today.slice(0, 4))),
    courses: learning.all(),
    bucketList: bucket.all(),
  };
  const values = await Promise.all(Object.values(parts));
  const data = Object.fromEntries(Object.keys(parts).map((name, at) => [name, values[at]]));
  return { exportedOn: today, ...data };
}

export async function downloadBackup(userId) {
  const backup = await readBackup(userId);
  const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `chestlist_data_${backup.exportedOn}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
