import { handler } from '@/lib/api';
import { githubConnected } from '@/lib/github';
import { hasKey, model } from '@/lib/llm';

export const dynamic = 'force-dynamic';
export const GET = handler(async () => ({ hasKey: hasKey(), model: model(), github: githubConnected() }));
