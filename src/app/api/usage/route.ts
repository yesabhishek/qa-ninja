import { handler } from '@/lib/api';
import { runs } from '@/lib/ledger';

export const dynamic = 'force-dynamic';
export const GET = handler((req) => runs(new URL(req.url).searchParams.get('zone')));
