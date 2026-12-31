import { handler } from '@/lib/api';
import { githubConnected } from '@/lib/github';
import { modelStatus } from '@/lib/llm';

export const dynamic = 'force-dynamic';
/**
 * The setup page asks this every few seconds while people restart QA Ninja.
 * A stopped copy goes on answering connections that are still open, so each one is closed. The next question then reaches the new copy.
 */
export const GET = handler(async () => Response.json({ ...modelStatus(), github: githubConnected() }, { headers: { connection: 'close' } }));
