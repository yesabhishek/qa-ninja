import 'server-only';
import { randomBytes } from 'node:crypto';
import { access, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { projectOf } from './projects';
import { SAMPLE } from './sample';
import { scoreReview } from './score';
import { UserError, type Review, type ReviewSummary, type SourceFiles } from './types';

/* Reviews are plain JSON files in ./data, one folder each. */

const root = path.join(process.cwd(), 'data', 'reviews');
const dir = (id: string) => {
  if (!/^[a-f0-9]{12}$/.test(id)) throw new UserError('We can’t find that review.', 404);
  return path.join(root, id);
};

/** Reviews being worked on right now, and the save queue. Kept on globalThis so dev reloads don't lose them. */
const shared = globalThis as typeof globalThis & { qaNinja?: { live: Map<string, Review>; queue: Map<string, Promise<void>> } };
const { live, queue } = (shared.qaNinja ??= { live: new Map(), queue: new Map() });
export { live };

export const newId = () => randomBytes(6).toString('hex');

export async function writeAtomic(file: string, data: string | Buffer) {
  const temp = `${file}.${randomBytes(4).toString('hex')}.tmp`;
  await writeFile(temp, data);
  await rename(temp, file);
}

export function save(review: Review): Promise<void> {
  const next = (queue.get(review.id) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      await mkdir(dir(review.id), { recursive: true });
      await writeAtomic(path.join(dir(review.id), 'review.json'), JSON.stringify(review));
    });
  queue.set(review.id, next);
  return next;
}

export async function load(id: string): Promise<Review> {
  if (id === SAMPLE.id) return SAMPLE;
  const running = live.get(id);
  if (running) return running;
  let review: Review;
  try {
    review = JSON.parse(await readFile(path.join(dir(id), 'review.json'), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new UserError('We can’t find that review.', 404);
    throw error;
  }
  if (review.status === 'running')
    return { ...review, status: 'stopped', error: 'QA Ninja was closed during this review. Continue to pick up where it stopped.' };
  return review;
}

/** Changes a saved review. Runs in the save queue, so quick changes in a row can't overwrite each other. */
export async function update<T>(id: string, change: (review: Review) => T): Promise<T> {
  const running = live.get(id);
  if (running) {
    const out = change(running);
    await save(running);
    return out;
  }
  let out: T;
  const next = (queue.get(id) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const review = await load(id);
      out = change(review);
      await writeAtomic(path.join(dir(id), 'review.json'), JSON.stringify(review));
    });
  queue.set(id, next);
  await next;
  return out!;
}

export async function list(): Promise<ReviewSummary[]> {
  const ids = await readdir(root).catch(() => [] as string[]);
  const reviews = await Promise.all(ids.map((id) => summary(id).catch(() => null)));
  return reviews.filter((r) => r !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Finished reviews are large and rarely change, so their summaries are kept until the file does. */
const summaries = new Map<string, { stamp: string; summary: ReviewSummary }>();

async function summary(id: string): Promise<ReviewSummary> {
  const running = live.has(id);
  const file = running ? null : await stat(path.join(dir(id), 'review.json'));
  const stamp = file ? `${file.ino} ${file.mtimeMs} ${file.size}` : '';
  const kept = summaries.get(id);
  if (file && kept?.stamp === stamp) return kept.summary;
  const r = await load(id);
  const score = r.status === 'done' ? scoreReview(r) : null;
  const out: ReviewSummary = { id: r.id, name: r.name, label: r.source.label, project: projectOf(r.source), createdAt: r.createdAt, status: r.status, verdict: score?.verdict ?? null, score: score?.total ?? null, usage: r.usage };
  if (file && r.status !== 'running') summaries.set(id, { stamp, summary: out });
  return out;
}

export const exists = (id: string) => access(path.join(dir(id), 'review.json')).then(() => true, () => false);

export async function remove(id: string) {
  if (live.has(id)) throw new UserError('This review is still running. Wait for it to finish, then delete it.', 409);
  await queue.get(id)?.catch(() => {});
  queue.delete(id);
  summaries.delete(id);
  await rm(dir(id), { recursive: true, force: true });
}

export async function saveSource(id: string, files: SourceFiles) {
  await mkdir(dir(id), { recursive: true });
  await writeAtomic(path.join(dir(id), 'source.json.gz'), await promisify(gzip)(JSON.stringify(files)));
}

export async function loadSource(id: string): Promise<SourceFiles> {
  let packed: Buffer;
  try {
    packed = await readFile(path.join(dir(id), 'source.json.gz'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new UserError('The copy of the code for this review is gone. Start a new review.', 404);
    throw error;
  }
  return JSON.parse((await promisify(gunzip)(packed)).toString('utf8'));
}
