import { z } from 'zod';
import { handler } from '@/lib/api';
import { importRepo, importZip } from '@/lib/import';
import { list } from '@/lib/store';
import { UserError } from '@/lib/types';
import { MAX_ZIP_BYTES } from '@/lib/zip';

export const dynamic = 'force-dynamic';
export const GET = handler(() => list());

const repoBody = z.object({ repo: z.string().max(300), branch: z.string().max(200).nullish() });

export const POST = handler(async (req) => {
  if (req.headers.get('content-type')?.startsWith('application/json')) {
    const body = repoBody.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new UserError('Add a repository to review.');
    return { id: await importRepo(body.data.repo, body.data.branch?.trim() || null) };
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_ZIP_BYTES + 10_000) throw new UserError('This zip is over 100 MB. Leave out dependencies and media, then try again.', 413);
  const file = (await req.formData().catch(() => null))?.get('zip');
  if (!(file instanceof File)) throw new UserError('Add a .zip of your project.');
  return { id: await importZip(file) };
});
