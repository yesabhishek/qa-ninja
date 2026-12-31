import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mockModel, story, type Script } from './mock-model';

const files = {
  'src/orders/get.ts': 'export const get = (id) =>\n  db.order.findFirst({\n    where: { id },\n  });',
  'src/auth.ts': 'export const save = (p) => hash(p);',
  'package.json': '{}',
};
let engine: typeof import('@/lib/engine');
let store: typeof import('@/lib/store');
let server: ReturnType<typeof mockModel>;

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), 'qa-ninja-')));
  process.env.LLM_API_KEY = 'test';
  store = await import('@/lib/store');
  engine = await import('@/lib/engine');
});
afterEach(() => server?.close());

async function listen(script: Script) {
  server = mockModel(script);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
const settled = async (id: string) => {
  while (store.live.has(id)) await new Promise((r) => setTimeout(r, 10));
  return store.load(id);
};
const begin = async (script: Script) => {
  await listen(script);
  return settled(await engine.start({ name: 'shop', source: { kind: 'zip', label: 'shop.zip', ref: null, commit: null }, files, skipped: [] }));
};

describe('a whole review', () => {
  it('maps, plans, checks and saves', async () => {
    const r = await begin(story);
    expect(r).toMatchObject({ status: 'done', error: null });
    expect(r.areas.map((a) => [a.name, a.state])).toEqual([['Orders', 'checked'], ['Accounts', 'checked'], ['Everything else', 'checked']]);
    const byId = Object.fromEntries(r.cases.map((c) => [c.id, c]));
    expect(byId['a1-c1']).toMatchObject({ result: 'failed', finding: { line: 3, before: 'where: { id }' } });
    expect(byId['a1-c1'].citations).toEqual([{ path: 'src/orders/get.ts', start: 3, end: 3, note: 'These lines show it.', from: 1, code: files['src/orders/get.ts'] }]);
    expect(byId['a1-c2']).toMatchObject({ result: 'passed', citations: [{ start: 1, end: 2 }] });
    for (const c of r.cases) if (c.result !== 'unsure') expect(c.citations.length).toBeGreaterThan(0);
    expect(byId['a1-c3']).toMatchObject({ result: 'unsure', finding: null });
    expect(byId['a2-c2']).toMatchObject({ result: 'unsure', why: 'This case wasn’t settled. Run it by hand.' });
    // This area doesn't hold the file its result cites
    expect(byId['a3-c1']).toMatchObject({ result: 'unsure', citations: [] });
    expect(r.usage.output).toBe(7 * 200);
  });

  it('sends the same cached text for planning and checking', async () => {
    await begin(story);
    const orders = server.seen.filter((s) => s.body.messages[0].content[0].text.includes('<area name="Orders">')).map((s) => s.body);
    expect(orders).toHaveLength(2);
    expect(orders[0].messages[0].content[0]).toEqual(orders[1].messages[0].content[0]);
    expect(orders[0].output_config).toEqual(orders[1].output_config);
    expect(orders[0].system).toEqual(orders[1].system);
    expect(orders[0].messages[0].content[0].cache_control).toEqual({ type: 'ephemeral' });
  });

  it('stops with a clear message, then continues without repeating finished work', async () => {
    const stopped = await begin((task, shared, n) => (task.startsWith('Settle') ? { status: 401 } : story(task, shared, n)));
    expect(stopped.status).toBe('stopped');
    expect(stopped.error).toContain('LLM_API_KEY');
    server.close();
    await listen(story);
    await engine.resume(stopped);
    const done = await settled(stopped.id);
    expect(done.status).toBe('done');
    expect(server.seen.some((s) => s.body.messages[0].content[1].text.startsWith('Describe'))).toBe(false);
    expect(new Set(done.cases.map((c) => c.id)).size).toBe(done.cases.length);
  });

  it('stops on request without billing the rest, then continues', async () => {
    server = mockModel(story, 80);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const id = await engine.start({ name: 'shop', source: { kind: 'zip', label: 'shop.zip', ref: null, commit: null }, files, skipped: [] });
    while (server.seen.length < 2) await new Promise((r) => setTimeout(r, 5));
    engine.stop(id);
    const stopped = await settled(id);
    expect(stopped).toMatchObject({ status: 'stopped', error: expect.stringContaining('You stopped it') });
    const sent = server.seen.length;
    await new Promise((r) => setTimeout(r, 200));
    expect(server.seen.length).toBe(sent);
    await engine.resume(stopped);
    expect((await settled(id)).status).toBe('done');
  });

  it('tries again when an answer breaks off', async () => {
    const r = await begin((task, shared, n) => (n === 1 ? { broken: true } as never : story(task, shared, n)));
    expect(r).toMatchObject({ status: 'done', error: null });
  });

  it('retries once when the answer doesn’t fit the schema', async () => {
    const r = await begin((task, shared, n) => (n === 1 ? { stop: 'schema_enforcement_failed' } : story(task, shared, n)));
    expect(r.status).toBe('done');
  });

  it('marks an area the model declines, and leaves its cases to a person', async () => {
    const r = await begin((task, shared, n) => (task.startsWith('Settle') && shared.includes('<area name="Orders">') ? { stop: 'refusal' } : story(task, shared, n)));
    expect(r.status).toBe('done');
    expect(r.areas[0].state).toBe('declined');
    expect(r.cases.filter((c) => c.areaId === 'a1').every((c) => c.result === 'unsure')).toBe(true);
  });
});

describe('store', () => {
  it('keeps marks made at the same time', async () => {
    const r = await begin(story);
    await Promise.all(r.cases.map((c) => store.update(r.id, (x) => void (x.cases.find((y) => y.id === c.id)!.manual = 'passed'))));
    expect((await store.load(r.id)).cases.every((c) => c.manual === 'passed')).toBe(true);
  });
  it.each(['../../etc', 'nope', ''])('refuses the id "%s"', async (id) => expect(store.load(id)).rejects.toThrow('can’t find'));
});

describe('areas', () => {
  it('gives each file to the most exact path, once', () => {
    const areas = engine.assignFiles({ 'src/a/x.ts': '', 'src/a/b/y.ts': '', 'src/ab.ts': '', 'z.ts': '' }, [{ name: 'A', purpose: '', paths: ['src/a/'] }, { name: 'B', purpose: '', paths: ['./src/a/b/**'] }]);
    expect(areas.map((a) => [a.name, a.paths])).toEqual([['A', ['src/a/x.ts']], ['B', ['src/a/b/y.ts']], ['Everything else', ['src/ab.ts', 'z.ts']]]);
  });
  it('splits an area too big for one request', () => {
    const big = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`src/${i}.ts`, 'x'.repeat(150_000)]));
    const areas = engine.assignFiles(big, [{ name: 'Core', purpose: '', paths: ['src'] }]);
    expect(areas.map((a) => a.name)).toEqual(['Core, part 1', 'Core, part 2', 'Core, part 3']);
    expect(areas.flatMap((a) => a.paths)).toHaveLength(5);
  });
});

describe('citations', () => {
  const src = { 'a.ts': 'one\n  two( x )\n\nthree\n  two( x )\n}', 'constructor.ts': 'x' };
  const at = (quote: string, line = 1, path = 'a.ts') => engine.cite({ path, line, quote, note: '' }, src);
  it('takes line numbers from the file, not the model', () => expect(at('three', 77)).toMatchObject({ start: 4, end: 4 }));
  it('picks the closest match', () => {
    expect(at('two( x )', 1)?.start).toBe(2);
    expect(at('two( x )', 6)?.start).toBe(5);
  });
  it('matches several lines whatever the spacing or blank lines', () => {
    expect(at('  two( x )\nthree')).toMatchObject({ start: 2, end: 4 });
    expect(at('2|   two( x )\n3| \n4| three')).toMatchObject({ start: 2, end: 4 });
  });
  it('refuses code that isn’t there, spread out, or too short to mean anything', () => {
    for (const q of ['four()', 'one\nthree', '}', '', '  \n']) expect(at(q)).toBeNull();
  });
  it('refuses files that don’t exist', () => {
    expect(at('one', 1, 'b.ts')).toBeNull();
    expect(at('one', 1, 'constructor')).toBeNull();
  });
  it('shows the cited lines with context', () => expect(at('three')).toMatchObject({ from: 1, code: src['a.ts'] }));
});

describe('findings', () => {
  const src = { 'a.ts': 'one\n  two( x )\nthree' };
  const base = { severity: 'high' as const, title: '', what: '', reproduce: '', fix: '', path: 'a.ts', line: null, before: null, after: 'new()' };
  const cites = (at: number) => [engine.cite({ path: 'a.ts', line: at, quote: src['a.ts'].split('\n')[at - 1], note: '' }, src)!];
  it('places the change where the old code is', () => expect(engine.verifyFinding({ ...base, line: 9, before: 'two( x )' }, src, cites(1))).toMatchObject({ line: 2, before: 'two( x )' }));
  it('drops old code that isn’t in the file', () => expect(engine.verifyFinding({ ...base, line: 99, before: 'four()' }, src, cites(3))).toMatchObject({ line: 3, before: null, after: 'new()' }));
  it('drops a change to a file that doesn’t exist', () => expect(engine.verifyFinding({ ...base, path: 'b.ts' }, src, cites(1))).toMatchObject({ path: 'a.ts', line: 1, after: null }));
});
