import { handler } from '@/lib/api';
import { githubConnected } from '@/lib/github';
import { modelStatus } from '@/lib/llm';

export const dynamic = 'force-dynamic';
export const GET = handler(async () => ({ ...modelStatus(), github: githubConnected() }));
