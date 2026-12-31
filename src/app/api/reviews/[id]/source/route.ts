import { handler } from '@/lib/api';
import { loadSource } from '@/lib/store';
import { UserError } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** One file, exactly as it was read for this review. */
export const GET = handler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const files = await loadSource((await params).id);
  const path = new URL(req.url).searchParams.get('path') ?? '';
  if (!Object.hasOwn(files, path)) throw new UserError('That file isn’t part of this review.', 404);
  return { path, text: files[path] };
});
