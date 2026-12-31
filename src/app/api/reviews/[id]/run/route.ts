import { handler } from '@/lib/api';
import { resume, stop } from '@/lib/engine';
import { load } from '@/lib/store';

type Ctx = { params: Promise<{ id: string }> };
export const POST = handler(async (_req, { params }: Ctx) => resume(await load((await params).id)));
export const DELETE = handler(async (_req, { params }: Ctx) => stop((await params).id));
