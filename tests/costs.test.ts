import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { alertFor, costOf, costText, money, monthName, percentUsed } from '@/lib/costs';
import { byProject, filterReviews, NO_FILTERS, projectOf, readFilters } from '@/lib/projects';
import type { ReviewSummary } from '@/lib/types';
import { mockModel, story, type Script } from './mock-model';

const none = { input: 0, written: 0, cached: 0, output: 0 };

describe('prices', () => {
  it('matches the worked example in the price list', () => {
    expect(costOf('claude-opus-5-6', { ...none, input: 10_000, cached: 40_000, output: 15_000 })).toBeCloseTo(0.348, 10);
  });
  it('charges more for writing to the cache and less for reading it', () => {
    expect(costOf('claude-opus-5-6', { ...none, written: 1_000_000 })).toBe(5);
    expect(costOf('claude-sonnet-5-6', { ...none, cached: 1_000_000 })).toBe(0.1);
  });
  it('uses the long prompt price of Haiku 5.5 only past 100,000 tokens, cache included', () => {
    expect(costOf('claude-haiku-5-5', { ...none, input: 100_000 })).toBeCloseTo(0.01, 10);
    expect(costOf('claude-haiku-5-5', { ...none, input: 60_000, cached: 60_000 })).toBeCloseTo(0.03 + 0.003, 10);
  });
  it('knows dated names, and says when it knows no price', () => {
    expect(costOf('claude-haiku-4-5-20251001', { ...none, output: 1_000_000 })).toBe(5);
    expect(costOf('my-own-model', { ...none, output: 1_000_000 })).toBeNull();
  });
});

describe('budget', () => {
  it('warns at 80% and again at 100%, and not a cent before', () => {
    expect(alertFor({ amount: 50, spent: 39.99 })).toBeNull();
    expect(alertFor({ amount: 50, spent: 40 })).toBe('near');
    expect(alertFor({ amount: 0.3, spent: 0.1 + 0.14 })).toBe('near');
    expect(alertFor({ amount: 50, spent: 49.99 })).toBe('near');
    expect(alertFor({ amount: 50, spent: 50 })).toBe('over');
    expect(alertFor({ amount: null, spent: 500 })).toBeNull();
    expect(percentUsed({ amount: 50, spent: 39.99 })).toBe(79);
  });
  it('writes money and months plainly', () => {
    expect([money(0), money(0.004), money(1234.5)]).toEqual(['$0.00', 'under $0.01', '$1,234.50']);
    expect(costText({ cost: 0.42, partial: true })).toBe('at least $0.42');
    expect(costText({})).toBeNull();
    expect(monthName('2026-12')).toBe('December 2026');
  });
});

describe('projects', () => {
  const at = (days: number) => new Date(Date.UTC(2026, 11, 31) - days * 86_400_000).toISOString();
  const review = (id: string, project: string, days: number, verdict: ReviewSummary['verdict']): ReviewSummary => ({ id, name: project, label: project, project, createdAt: at(days), status: verdict ? 'done' : 'stopped', verdict, score: null, usage: { input: 0, cached: 0, output: 0 } });
  const list = [review('1', 'a/shop', 0, 'fix'), review('2', 'a/blog', 3, 'ship'), review('3', 'a/shop', 20, 'hold'), review('4', 'a/shop', 60, null)];

  it('puts reviews of one repository or one zip together', () => {
    expect(projectOf({ kind: 'github', label: 'Fernway/Store' })).toBe(projectOf({ kind: 'github', label: 'fernway/store' }));
    expect(projectOf({ kind: 'zip', label: 'shop (2).zip' })).toBe(projectOf({ kind: 'zip', label: 'Shop.zip' }));
    expect(byProject(list).map((p) => [p.key, p.reviews.map((r) => r.id)])).toEqual([['a/shop', ['1', '3', '4']], ['a/blog', ['2']]]);
  });
  it('filters by project, verdict and time, together', () => {
    const ids = (f: object) => filterReviews(list, { ...NO_FILTERS, ...f }, Date.UTC(2026, 11, 31)).map((r) => r.id);
    expect(ids({})).toHaveLength(4);
    expect(ids({ project: 'a/shop' })).toEqual(['1', '3', '4']);
    expect(ids({ verdict: 'unfinished' })).toEqual(['4']);
    expect(ids({ time: 'week' })).toEqual(['1', '2']);
    expect(ids({ project: 'a/shop', time: 'month', verdict: 'hold' })).toEqual(['3']);
  });
  it('ignores filters it doesn’t know', () => {
    expect(readFilters('?project=a%2Fshop&verdict=nope&time=toString')).toEqual({ project: 'a/shop', verdict: '', time: '' });
  });
});

describe('what a review costs', () => {
  let engine: typeof import('@/lib/engine');
  let store: typeof import('@/lib/store');
  let ledger: typeof import('@/lib/ledger');
  let claude: typeof import('@/lib/claude');
  let server: ReturnType<typeof mockModel>;
  const PER_CALL = (1000 * 4 + 500 * 0.2 + 200 * 20) / 1_000_000;

  beforeAll(async () => {
    process.chdir(mkdtempSync(path.join(tmpdir(), 'qa-ninja-')));
    process.env.LLM_API_KEY = 'test';
    store = await import('@/lib/store');
    engine = await import('@/lib/engine');
    ledger = await import('@/lib/ledger');
    claude = await import('@/lib/claude');
  });
  beforeEach(() => writeFileSync('data/usage.jsonl', '', { flag: 'w' }));
  afterEach(() => {
    server?.close();
    delete process.env.LLM_MODEL;
  });
  beforeAll(() => ledger.setBudget(null));

  const listen = async (script: Script, delay = 0) => {
    server = mockModel(script, delay);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const start = () => engine.start({ name: 'shop', source: { kind: 'zip', label: 'shop.zip', ref: null, commit: null }, files: { 'src/orders/get.ts': 'where: { id },', 'src/auth.ts': 'hash(p)' }, skipped: [] });
  const settled = async (id: string) => {
    while (store.live.has(id)) await new Promise((r) => setTimeout(r, 10));
    return store.load(id);
  };

  it('is on the review, in the ledger and in the month, and they agree', async () => {
    await listen(story);
    const r = await settled(await start());
    expect(r.usage.cost).toBeCloseTo(server.seen.length * PER_CALL, 10);
    expect(r.usage.partial).toBeUndefined();
    const [run] = await ledger.runs('UTC');
    expect(run).toMatchObject({ review: r.id, project: 'shop.zip', models: ['claude-opus-5-6'], partial: false, deleted: false, output: r.usage.output });
    expect(run.cost).toBeCloseTo(r.usage.cost!, 10);
    expect((await ledger.budget('UTC')).spent).toBeCloseTo(r.usage.cost!, 10);
    expect((await store.list()).find((x) => x.id === r.id)).toMatchObject({ project: 'shop.zip', score: expect.any(Number), usage: { cost: r.usage.cost } });
  });

  it('still counts after the review is deleted', async () => {
    await listen(story);
    const id = await start();
    const { usage } = await settled(id);
    await store.remove(id);
    expect((await ledger.budget('UTC')).spent).toBeCloseTo(usage.cost!, 10);
    expect((await ledger.runs('UTC'))[0].deleted).toBe(true);
    expect((await store.list()).some((r) => r.id === id)).toBe(false);
  });

  it('says “at least” when a review is stopped halfway through a request', async () => {
    await listen(story, 80);
    const id = await start();
    while (server.seen.length < 2) await new Promise((r) => setTimeout(r, 5));
    engine.stop(id);
    const r = await settled(id);
    expect(r.usage.partial).toBe(true);
    expect(r.usage.cost).toBeCloseTo(PER_CALL, 10);
  });

  it('counts an answer that broke off as well as the one that replaced it', async () => {
    await listen((task, shared, n) => (n === 1 ? ({ broken: true } as never) : story(task, shared, n)));
    const r = await settled(await start());
    expect(r.usage.input).toBe(server.seen.length * 1000);
    expect(r.usage.partial).toBe(true);
  });

  it('counts tokens but no dollars for a model without a price', async () => {
    process.env.LLM_MODEL = 'my-own-model';
    await listen(story);
    const r = await settled(await start());
    expect(r.usage).toMatchObject({ cost: 0, partial: true });
    expect(r.usage.output).toBeGreaterThan(0);
    expect((await ledger.runs('UTC'))[0].unpriced).toEqual(['my-own-model']);
  });

  it('puts spending in the month of the person looking', async () => {
    const entry = (at: string, cost: number) => JSON.stringify({ at, review: 'aaaaaaaaaaaa', project: 'x', name: 'x', label: 'x', model: 'claude-opus-5-6', ...none, cost });
    writeFileSync('data/usage.jsonl', `\n${entry('2026-11-30T20:00:00.000Z', 1)}\n${entry('2026-12-02T00:00:00.000Z', 2)}`);
    expect((await ledger.runs('UTC')).map((r) => [r.month, r.cost])).toEqual([['2026-12', 2], ['2026-11', 1]]);
    expect((await ledger.runs('Asia/Kolkata')).map((r) => [r.month, r.cost])).toEqual([['2026-12', 3]]);
    expect(await ledger.runs('Not/AZone')).not.toHaveLength(0);
  });

  it('survives a line cut short by a crash', async () => {
    appendFileSync('data/usage.jsonl', '\n{"at":"2026-12-0');
    await listen(story);
    const r = await settled(await start());
    expect((await ledger.budget('UTC')).spent).toBeCloseTo(r.usage.cost!, 10);
  });

  it('keeps the budget, and removes it', async () => {
    await ledger.setBudget(50);
    expect((await ledger.budget('UTC')).amount).toBe(50);
    await ledger.setBudget(null);
    expect((await ledger.budget('UTC')).amount).toBeNull();
    expect(readFileSync('data/settings.json', 'utf8')).toBe('{"monthlyBudget":null}');
  });

  it('marks a review from before costs were kept when it continues', async () => {
    const review = { id: 'bbbbbbbbbbbb', name: 'old', source: { kind: 'zip', label: 'old.zip' }, usage: { input: 10, cached: 0, output: 10 } } as never;
    await ledger.record(review, { model: 'claude-opus-5-6', ...none, output: 100, cost: 0.002 });
    expect((review as { usage: object }).usage).toMatchObject({ cost: 0.002, partial: true, output: 110 });
  });

  describe('refusals', () => {
    const usage = (input: number, output: number) => ({ input_tokens: input, output_tokens: output, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 });
    const message = (over: object) => ({ model: 'claude-opus-5-6', content: [], stop_reason: 'end_turn', stop_details: null, usage: { ...usage(1000, 100), iterations: null }, ...over }) as never;
    const refused = (category: string, output: number) => message({ stop_reason: 'refusal', stop_details: { type: 'refusal', category }, usage: { ...usage(1000, output), iterations: null } });

    it('are free before any output, except in the billed categories', () => {
      expect(claude.chargesFor(refused('cyber', 0))).toEqual([]);
      expect(claude.chargesFor(refused('bio', 0))).toHaveLength(1);
      expect(claude.chargesFor(refused('cyber', 5))).toHaveLength(1);
    });
    it('are billed per model when another one took over', () => {
      const handed = (category: string) => message({
        model: 'claude-opus-4-8', content: [{ type: 'fallback', trigger: { type: 'refusal', category } }],
        usage: { ...usage(2000, 1000), iterations: [{ type: 'message', model: 'claude-opus-5-6', ...usage(2000, 0) }, { type: 'fallback_message', model: 'claude-opus-4-8', ...usage(2000, 1000) }] },
      });
      expect(claude.chargesFor(handed('cyber')).map((c) => [c.model, c.cost])).toEqual([['claude-opus-4-8', 0.035]]);
      expect(claude.chargesFor(handed('bio')).map((c) => [c.model, c.cost])).toEqual([['claude-opus-5-6', 0.008], ['claude-opus-4-8', 0.035]]);
    });
  });
});
