import { z } from 'zod';
import { handler } from '@/lib/api';
import { update } from '@/lib/store';
import { UserError } from '@/lib/types';

const body = z.object({ manual: z.enum(['passed', 'failed']).nullable() });

/** Records what a person found when they ran a case. */
export const PATCH = handler(async (req, { params }: { params: Promise<{ id: string; caseId: string }> }) => {
  const { id, caseId } = await params;
  const input = body.safeParse(await req.json().catch(() => null));
  if (!input.success) throw new UserError('Mark the case as passed or failed.');
  if (id === 'sample') throw new UserError('The sample can’t be changed. Review a project of your own to mark results.', 409);
  return update(id, (review) => {
    const target = review.cases.find((c) => c.id === caseId);
    if (!target) throw new UserError('We can’t find that test case.', 404);
    target.manual = input.data.manual;
    return target;
  });
});
