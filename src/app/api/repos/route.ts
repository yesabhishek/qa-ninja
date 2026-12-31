import { handler } from '@/lib/api';
import { githubConnected, listRepos } from '@/lib/github';

export const dynamic = 'force-dynamic';
export const GET = handler(async () => (githubConnected() ? listRepos() : []));
