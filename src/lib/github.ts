import 'server-only';
import { UserError } from './types';
import { MAX_ZIP_BYTES } from './zip';

const API = 'https://api.github.com';
const token = () => process.env.GITHUB_TOKEN?.trim().replace('paste-your-token-here', '') || null;
export const githubConnected = () => token() !== null;

export interface Repo {
  name: string;
  language: string | null;
  pushedAt: string;
  private: boolean;
}

/** Accepts "owner/repo", a github.com link, or a git@ address. */
export function parseRepo(input: string): { owner: string; repo: string } {
  const text = input.trim().replace(/^git@github\.com:/i, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
  const [owner, name] = text.split(/[/?#]/);
  const repo = name?.replace(/\.git$/i, '');
  if (!owner || !repo || !/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(repo) || /^\.+$/.test(repo))
    throw new UserError('Add the owner and repository name, like github.com/fernway/store.');
  return { owner, repo };
}

async function call(path: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'code-review-tool',
        'x-github-api-version': '2022-11-28',
        ...(token() ? { authorization: `Bearer ${token()}` } : {}),
      },
      signal: AbortSignal.timeout(120_000),
      cache: 'no-store',
    });
  } catch {
    throw new UserError('We couldn’t reach GitHub. Check your connection and try again.', 502);
  }
  if (res.ok) return res;
  if (res.status === 401) throw new UserError('GitHub rejected your token. Create a new one and update GITHUB_TOKEN in .env.', 502);
  if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0'))
    throw new UserError('GitHub’s request limit was reached. Wait a few minutes, or add GITHUB_TOKEN to .env for a higher limit.', 502);
  if (res.status === 409) throw new UserError('That repository is empty.', 404);
  if (res.status === 404 || res.status === 403 || res.status === 422)
    throw new UserError(token() ? 'GitHub can’t find that repository or branch, or your token can’t open it.' : 'GitHub can’t find that repository or branch. If it’s private, add GITHUB_TOKEN to .env.', 404);
  throw new UserError(`GitHub answered with an error (${res.status}). Try again in a minute.`, 502);
}

export async function listRepos(): Promise<Repo[]> {
  const rows: { full_name: string; language: string | null; pushed_at: string; private: boolean }[] = [];
  for (let page = 1; page <= 10; page++) {
    const next = (await (await call(`/user/repos?sort=pushed&per_page=100&page=${page}`)).json()) as typeof rows;
    rows.push(...next);
    if (next.length < 100) break;
  }
  return rows.map((r) => ({ name: r.full_name, language: r.language, pushedAt: r.pushed_at, private: r.private }));
}

export async function downloadRepo(input: string, ref: string | null) {
  const { owner, repo } = parseRepo(input);
  if (ref && (!/^[\w./-]{1,200}$/.test(ref) || ref.includes('..'))) throw new UserError('That branch name isn’t valid.');
  const base = `/repos/${owner}/${repo}`;
  const branch = ref || ((await (await call(base)).json()) as { default_branch: string }).default_branch;
  // Pin the exact commit, so links in the report keep pointing at the lines that were read.
  const { sha } = (await (await call(`${base}/commits/${encodeURIComponent(branch)}`)).json()) as { sha: string };
  const res = await call(`${base}/zipball/${sha}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_ZIP_BYTES) throw new UserError('This repository is over 100 MB. Zip the part you want reviewed and upload that.', 413);
    chunks.push(chunk);
  }
  return { bytes: new Uint8Array(Buffer.concat(chunks)), label: `${owner}/${repo}`, ref: branch, commit: sha };
}
