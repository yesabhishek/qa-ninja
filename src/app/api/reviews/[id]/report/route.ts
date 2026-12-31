import { handler } from '@/lib/api';
import { reportPdf } from '@/lib/report';
import { load } from '@/lib/store';
import { UserError } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const GET = handler(async (_req, { params }: { params: Promise<{ id: string }> }) => {
  const review = await load((await params).id);
  if (review.status !== 'done') throw new UserError('The report is ready once the review finishes.', 409);
  const name = review.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
  return new Response(new Uint8Array(await reportPdf(review)), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="qa-ninja-audit-${name}-${(review.finishedAt ?? review.createdAt).slice(0, 10)}.pdf"` },
  });
});
