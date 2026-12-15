// Implements: FR-054. Writes the log to app storage and opens the share sheet.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { logFileName, serialiseLog } from './export';
import type { SessionLog } from './sessionLog';

export function saveLog(log: SessionLog): File {
  const file = new File(Paths.document, logFileName(log));
  file.create({ overwrite: true });
  file.write(serialiseLog(log));
  return file;
}

export async function shareLog(file: File): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Share session log' });
  }
}

/** Small free-form evidence note (for example, the sign-up human check outcome). Holds no account data. */
export function saveNote(prefix: string, data: Record<string, unknown>): File {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const file = new File(Paths.document, `${prefix.replace(/[^a-zA-Z0-9-]+/g, '-')}-${stamp}.json`);
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  return file;
}
