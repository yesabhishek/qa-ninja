import { handler } from '@/lib/api';
import { load, remove } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';
export const GET = handler(async (_req, { params }: Ctx) => load((await params).id));
export const DELETE = handler(async (_req, { params }: Ctx) => remove((await params).id));
