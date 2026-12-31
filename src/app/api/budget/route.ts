import { z } from 'zod';
import { handler } from '@/lib/api';
import { budget, setBudget } from '@/lib/ledger';
import { UserError } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const GET = handler((req) => budget(new URL(req.url).searchParams.get('zone')));

const body = z.object({ amount: z.number().min(0.01).max(1_000_000).nullable() });

export const PUT = handler(async (req) => {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new UserError('Enter an amount in dollars, such as 50.');
  await setBudget(parsed.data.amount === null ? null : Math.round(parsed.data.amount * 100) / 100);
});
