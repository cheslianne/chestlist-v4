import {
  createHuaweiExportAccumulator,
  shouldParseHealthDetailFile,
} from '@chestlist/domain/huaweiExport';
import { UserSafeError } from '../errors.js';

/**
 * Reads the Huawei Health "Request your data" file. It is opened and added up on this device, and
 * only the small daily summary is sent to Chestlist (RA 10173, data minimization).
 */
const WANTED_FOLDERS = [
  'Health detail data',
  'Motion path detail data',
  'Sport per minute merged data',
];

const NEEDS_PASSWORD =
  'This Huawei export is password-protected. Enter the password you set when you requested your data.';
const WRONG_PASSWORD =
  'That password did not open the Huawei export. Check capital letters and symbols, then try again.';
const NOTHING_FOUND =
  'No steps, sleep or workouts were found in that file. Choose the ZIP that Huawei sent you.';

export class ExportPasswordError extends UserSafeError {}

export const isZip = (file) => /\.zip$/i.test(file.name) || file.type === 'application/zip';

const isWanted = (entry) =>
  !entry.directory &&
  /\.json$/i.test(entry.filename) &&
  WANTED_FOLDERS.some((folder) => entry.filename.includes(folder));

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null; // Huawei adds some empty files
  }
}

async function readZip(file, password, onText, onprogress) {
  const { ZipReader, BlobReader, TextWriter } = await import('@zip.js/zip.js');
  const zip = new ZipReader(new BlobReader(file), { password: password || undefined });
  try {
    const entries = (await zip.getEntries()).filter(isWanted);
    if (!password && entries.some((entry) => entry.encrypted)) {
      throw new ExportPasswordError(NEEDS_PASSWORD);
    }
    for (const [at, entry] of entries.entries()) {
      onprogress?.({ done: at, total: entries.length });
      try {
        onText(await entry.getData(new TextWriter()));
      } catch (error) {
        if (/password/i.test(error?.message)) throw new ExportPasswordError(WRONG_PASSWORD);
        throw error;
      }
    }
  } finally {
    await zip.close();
  }
}

/** What to send to the server for the chosen files. */
export async function readHuaweiExport(files, { password, onprogress } = {}) {
  const summary = createHuaweiExportAccumulator();
  let lastJson = null;
  const add = (text) => {
    // Some files hold 50 MB of heart rate that Chestlist does not use.
    if (!shouldParseHealthDetailFile(text)) return;
    const records = parse(text);
    if (records) summary.addRecords(records);
  };
  for (const file of files) {
    if (isZip(file)) await readZip(file, password, add, onprogress);
    else {
      const text = await file.text();
      lastJson = parse(text) ?? lastJson;
      add(text);
    }
  }
  const found = summary.finish();
  if (found.days.length > 0 || found.activities.length > 0) return found;
  // A JSON file in an older layout is read by the server instead.
  if (lastJson) return lastJson;
  throw new UserSafeError(NOTHING_FOUND);
}
