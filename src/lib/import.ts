import 'server-only';
import { start } from './engine';
import { downloadRepo } from './github';
import { UserError } from './types';
import { MAX_ZIP_BYTES, readZip } from './zip';

export async function importZip(file: File): Promise<string> {
  if (!/\.zip$/i.test(file.name)) throw new UserError('That isn’t a .zip. Compress the project folder and try again.');
  if (file.size > MAX_ZIP_BYTES) throw new UserError('This zip is over 100 MB. Leave out dependencies and media, then try again.', 413);
  const { files, skipped } = readZip(new Uint8Array(await file.arrayBuffer()));
  return start({ name: file.name.replace(/\.zip$/i, ''), source: { kind: 'zip', label: file.name, ref: null, commit: null }, files, skipped });
}

export async function importRepo(repo: string, branch: string | null): Promise<string> {
  const { bytes, label, ref, commit } = await downloadRepo(repo, branch);
  const { files, skipped } = readZip(bytes);
  return start({ name: label.split('/')[1], source: { kind: 'github', label, ref, commit }, files, skipped });
}
