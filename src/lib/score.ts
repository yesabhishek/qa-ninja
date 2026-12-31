import { METHODS, type Method, type Priority, type Result, type Review, type Severity, type TestCase, type Verdict } from './types';

/* The verdict is worked out here, from the case results. The model never picks the score. */

const WEIGHT: Record<Priority, number> = { essential: 3, important: 2, extra: 1 };
const RANK: Record<Severity, number> = { blocker: 0, high: 1, minor: 2 };

export const SHIP_AT = 85;
export const HOLD_UNDER = 60;

export const resultOf = (c: TestCase): Result | null => c.manual ?? c.result;

/** Severity of a failed case, or null if it isn't failing. */
export function severityOf(c: TestCase): Severity | null {
  if (resultOf(c) !== 'failed') return null;
  if (c.finding) return c.finding.severity;
  return c.priority === 'essential' ? 'blocker' : c.priority === 'important' ? 'high' : 'minor';
}

export interface Score {
  /** null when nothing has been settled either way */
  total: number | null;
  verdict: Verdict;
  headline: string;
  detail: string;
  methods: { method: Method; score: number | null; settled: number; cases: number }[];
  failed: TestCase[];
  blockers: number;
  /** Cases that still need a person */
  open: TestCase[];
  openEssential: number;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function scoreReview(review: Pick<Review, 'cases' | 'areas'>): Score {
  const { cases, areas } = review;
  const methods = METHODS.map((method) => {
    const mine = cases.filter((c) => c.method === method);
    const settled = mine.filter((c) => resultOf(c) === 'passed' || resultOf(c) === 'failed');
    const all = settled.reduce((n, c) => n + WEIGHT[c.priority], 0);
    const good = settled.reduce((n, c) => n + (resultOf(c) === 'passed' ? WEIGHT[c.priority] : 0), 0);
    return { method, score: all ? Math.round((good / all) * 100) : null, settled: settled.length, cases: mine.length };
  });
  const scored = methods.flatMap((m) => (m.score === null ? [] : [m.score]));
  const total = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;

  const failed = cases
    .filter((c) => severityOf(c))
    .sort((a, b) => RANK[severityOf(a)!] - RANK[severityOf(b)!]);
  const blockers = failed.filter((c) => severityOf(c) === 'blocker').length;
  const open = cases.filter((c) => resultOf(c) === 'unsure' || resultOf(c) === null);
  const openEssential = open.filter((c) => c.priority === 'essential').length;
  const unread = areas.filter((a) => a.state === 'declined').length;

  const base = { total, methods, failed, blockers, open, openEssential };
  if (total === null)
    return { ...base, verdict: 'hold', headline: 'Nothing has been confirmed yet', detail: 'Every case still needs a person to run it. Mark results in the test plan and the verdict updates.' };
  if (total < HOLD_UNDER)
    return { ...base, verdict: 'hold', headline: 'Too much is failing to release this', detail: `${count(failed.length, 'case')} failed, ${count(blockers, 'blocker')} among them. Start with the first finding below.` };
  if (blockers)
    return { ...base, verdict: 'fix', headline: `${count(blockers, 'blocker')} ${blockers === 1 ? 'stands' : 'stand'} between this release and production`, detail: `Fix ${blockers === 1 ? 'it' : 'them'} and review again.${failed.length > blockers ? ` The other ${count(failed.length - blockers, 'finding')} can follow.` : ''}` };
  if (unread)
    return { ...base, verdict: 'fix', headline: `${count(unread, 'area')} couldn’t be reviewed`, detail: 'The model declined to read part of this project. Test that part by hand before releasing.' };
  if (total < SHIP_AT)
    return { ...base, verdict: 'fix', headline: 'Close, with a few things to fix first', detail: `No blockers, but ${count(failed.length, 'case')} failed. Work down the list below.` };
  if (openEssential)
    return { ...base, verdict: 'fix', headline: `${count(openEssential, 'essential case')} still ${openEssential === 1 ? 'needs' : 'need'} a person`, detail: 'The code reads well, but these can’t be settled without running the app. Run them and mark the result.' };
  return { ...base, verdict: 'ship', headline: 'Nothing stands in the way of this release', detail: failed.length ? `${count(failed.length, 'smaller finding')} can be fixed afterwards.` : 'Every settled case passed.' };
}
