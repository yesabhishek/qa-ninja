import { unzipSync } from 'fflate';
import { cleanPath, collectFiles, rootLength, skipReason } from './files';
import { UserError } from './types';

export const MAX_ZIP_BYTES = 100 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 60 * 1024 * 1024;
const MAX_ENTRY_BYTES = 2 * 1024 * 1024;

/** Reads a zip in memory. Skipped files are never unpacked, which also defuses zip bombs. */
export function readZip(bytes: Uint8Array) {
  if (bytes.length > MAX_ZIP_BYTES) throw new UserError('This zip is over 100 MB. Leave out dependencies and media, then try again.', 413);
  const skipped: { path: string; reason: string }[] = [];
  const all: string[] = [];
  let total = 0;
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        const path = cleanPath(name);
        if (!path || name.endsWith('/')) return false;
        if (!path.startsWith('__MACOSX/')) all.push(path);
        const skip = skipReason(path);
        if (skip) {
          if (!skip.quiet) skipped.push({ path, reason: skip.reason });
          return false;
        }
        if (originalSize > MAX_ENTRY_BYTES) {
          skipped.push({ path, reason: 'Too long to read in one go' });
          return false;
        }
        total += originalSize;
        if (total > MAX_UNZIPPED_BYTES) throw new UserError('This project is too large to review in one go. Zip one part of it and review that.', 413);
        return true;
      },
    });
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError('We couldn’t read this zip. It may be damaged. Export it again and retry.');
  }
  return collectFiles(Object.entries(unpacked).map(([name, data]) => [cleanPath(name)!, data]), skipped, rootLength(all));
}
