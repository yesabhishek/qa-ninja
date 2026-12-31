import 'server-only';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Budget, Charge, Run } from './costs';
import { projectOf } from './projects';
import { exists, live, writeAtomic } from './store';
import type { Review } from './types';

/*
 * What every request cost, one per line in data/usage.jsonl. It's kept apart from the
 * reviews, so deleting a review doesn't make the month look cheaper than it was.
 */

const data = path.join(process.cwd(), 'data');
const LEDGER = path.join(data, 'usage.jsonl');
const SETTINGS = path.join(data, 'settings.json');

interface Entry extends Charge {
  at: string;
  review: string;
  project: string;
  name: string;
  label: string;
}

/** Adds a charge to the review and to the ledger. A full disk must not end a review, so a failed write is only logged. */
export async function record(review: Review, charge: Charge) {
  const u = review.usage;
  // Reviews from before costs were kept have tokens but no cost
  if (charge.partial || charge.cost === null || (u.cost === undefined && u.output > 0)) u.partial = true;
  u.input += charge.input + charge.written;
  u.cached += charge.cached;
  u.output += charge.output;
  u.cost = (u.cost ?? 0) + (charge.cost ?? 0);
  const entry: Entry = { at: new Date().toISOString(), review: review.id, project: projectOf(review.source), name: review.name, label: review.source.label, ...charge };
  try {
    await mkdir(data, { recursive: true });
    // Starts with a line break, so a line cut short by a crash can't swallow this one
    await appendFile(LEDGER, `\n${JSON.stringify(entry)}`);
  } catch (error) {
    console.error('A cost couldn’t be saved, so this month’s total will be too low:', error);
  }
}

const readIfThere = (file: string) =>
  readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });

async function entries(): Promise<Entry[]> {
  return (await readIfThere(LEDGER)).split('\n').flatMap((line) => {
    try {
      const e = JSON.parse(line);
      return typeof e?.at === 'string' ? [e] : [];
    } catch {
      return [];
    }
  });
}

/** Months follow the clock of the person looking. With Docker, the server's own clock is on UTC. */
function monthIn(zone: string | null): (iso: string) => string {
  const make = (timeZone?: string) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone });
  let format: Intl.DateTimeFormat;
  try {
    format = make(zone || undefined);
  } catch {
    format = make();
  }
  return (iso) => format.format(new Date(iso));
}

export async function runs(zone: string | null): Promise<Run[]> {
  const month = monthIn(zone);
  const out = new Map<string, Run>();
  for (const e of await entries()) {
    const key = `${month(e.at)} ${e.review}`;
    let run = out.get(key);
    if (!run) out.set(key, (run = { month: month(e.at), review: e.review, project: e.project, name: e.name, label: e.label, at: e.at, models: [], input: 0, cached: 0, output: 0, cost: 0, partial: false, unpriced: [], deleted: false }));
    run.at = e.at > run.at ? e.at : run.at;
    run.input += e.input + e.written;
    run.cached += e.cached;
    run.output += e.output;
    run.cost += e.cost ?? 0;
    run.partial ||= Boolean(e.partial) || e.cost === null;
    if (!run.models.includes(e.model)) run.models.push(e.model);
    if (e.cost === null && !run.unpriced.includes(e.model)) run.unpriced.push(e.model);
  }
  const all = [...out.values()].sort((a, b) => b.at.localeCompare(a.at));
  await Promise.all(all.map(async (r) => void (r.deleted = !(await exists(r.review)))));
  return all;
}

export async function budget(zone: string | null): Promise<Budget> {
  const month = monthIn(zone);
  const now = month(new Date().toISOString());
  const mine = (await entries()).filter((e) => month(e.at) === now);
  const saved = await readIfThere(SETTINGS);
  return {
    month: now,
    amount: saved ? (JSON.parse(saved).monthlyBudget ?? null) : null,
    spent: mine.reduce((sum, e) => sum + (e.cost ?? 0), 0),
    partial: mine.some((e) => e.partial || e.cost === null),
    running: live.size > 0,
  };
}

export async function setBudget(amount: number | null) {
  await mkdir(data, { recursive: true });
  await writeAtomic(SETTINGS, JSON.stringify({ monthlyBudget: amount }));
}
