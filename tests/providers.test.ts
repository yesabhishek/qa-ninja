import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { costOf, listPrice } from '@/lib/costs';
import { ENDPOINT_PLACEHOLDER, envLines, modelsAt, PROVIDER_IDS, PROVIDERS, readSettings, usesClaude } from '@/lib/providers';
import { mockModel, story, type Script } from './mock-model';

const none = { input: 0, written: 0, cached: 0, output: 0 };
const M = 1_000_000;

describe('what .env says', () => {
  const read = (env: Record<string, string>) => readSettings({ LLM_API_KEY: 'k', ...env });

  it('stays with Anthropic when no company is named', () => {
    expect(readSettings({ LLM_API_KEY: 'k' })).toEqual({ provider: 'anthropic', model: 'claude-opus-5-6', key: 'k', signedIn: false, url: null, problem: null });
    expect(read({ LLM_PROVIDER: ' OpenAI ' })).toMatchObject({ provider: 'openai', model: 'gpt-6.3-astra', url: null, problem: null });
  });

  it('takes the guide’s own text once the blanks are filled in, for every company and model', () => {
    for (const id of PROVIDER_IDS)
      for (const { id: model } of modelsAt(id)) {
        const env = Object.fromEntries(envLines(id, model).map((l) => l.split('=') as [string, string]));
        expect(readSettings(env).key).toBeNull();
        const s = readSettings({ ...env, LLM_API_KEY: 'k', ...(env.LLM_ENDPOINT ? { LLM_ENDPOINT: 'https://shop.services.ai.azure.com' } : {}) });
        expect(s).toMatchObject({ provider: id, model, problem: null });
        expect(usesClaude(s)).toBe(model.includes('claude'));
        expect(listPrice(model)).not.toBeNull();
      }
  });

  it('offers a long list, each model once, starting with one that’s on it', () => {
    for (const id of PROVIDER_IDS) {
      const ids = modelsAt(id).map((m) => m.id);
      expect(ids).toContain(PROVIDERS[id].start);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThanOrEqual(15);
    }
    // Amazon only takes our requests for Claude 4.7 and later
    expect(modelsAt('amazon').filter((m) => /4-[56]$|mini|gpt-5\.2/.test(m.id))).toEqual([]);
    expect(modelsAt('openai').map((m) => m.name)).toEqual(expect.arrayContaining(['GPT-6.3 Astra', 'GPT-6 Sol', 'GPT-6.1 Terra', 'GPT-6 Luna', 'GPT-5.4 mini']));
  });

  it('takes “ant” as a sign-in, at Anthropic only', () => {
    expect(readSettings({ LLM_API_KEY: 'ant' })).toMatchObject({ key: null, signedIn: true, problem: null });
    expect(readSettings({ LLM_API_KEY: 'ant', LLM_PROVIDER: 'openai' }).problem).toContain('only works with Anthropic');
  });

  it('works out the address from what Microsoft shows', () => {
    const at = (LLM_ENDPOINT: string, LLM_MODEL: string) => read({ LLM_PROVIDER: 'microsoft', LLM_ENDPOINT, LLM_MODEL });
    expect(at('https://shop.openai.azure.com/openai/v1/responses', 'gpt-6.3-astra').url).toBe('https://shop.openai.azure.com/openai/v1');
    expect(at('https://shop.services.ai.azure.com/api/projects/shop', 'gpt-6.3-astra').url).toBe('https://shop.services.ai.azure.com/openai/v1');
    expect(at('https://shop.services.ai.azure.com/', 'claude-opus-5-6').url).toBe('https://shop.services.ai.azure.com/anthropic');
    const named = at('https://shop.services.ai.azure.com/anthropic/v1/messages', 'reviewer');
    expect(named.url).toBe('https://shop.services.ai.azure.com/anthropic');
    expect(usesClaude(named)).toBe(true);
  });

  it('works out Amazon’s address from the region', () => {
    expect(read({ LLM_PROVIDER: 'amazon' }).url).toBe('https://bedrock-runtime.us-east-1.amazonaws.com/anthropic');
    expect(read({ LLM_PROVIDER: 'amazon', LLM_REGION: 'ap-south-1', LLM_MODEL: 'global.openai.gpt-6.2-sol' }).url).toBe('https://bedrock-runtime.ap-south-1.amazonaws.com/openai/v1');
  });

  it('explains mix-ups before a review runs', () => {
    const problem = (env: Record<string, string>) => read(env).problem;
    expect(problem({ LLM_PROVIDER: 'gemini' })).toContain('LLM_PROVIDER is “gemini”');
    expect(problem({ LLM_PROVIDER: 'openai', LLM_API_KEY: 'sk-ant-x' })).toContain('Anthropic key');
    expect(problem({ LLM_API_KEY: 'sk-proj-x' })).toContain('LLM_PROVIDER=openai');
    expect(problem({ LLM_PROVIDER: 'openai', LLM_MODEL: 'claude-opus-5-6' })).toContain('LLM_MODEL to gpt-6.3-astra');
    expect(problem({ LLM_MODEL: 'gpt-6.3-astra' })).toContain('LLM_MODEL to claude-opus-5-6');
    expect(problem({ LLM_PROVIDER: 'microsoft' })).toContain('LLM_ENDPOINT is missing');
    expect(problem({ LLM_PROVIDER: 'microsoft', LLM_ENDPOINT: ENDPOINT_PLACEHOLDER })).toContain('LLM_ENDPOINT is missing');
    expect(problem({ LLM_PROVIDER: 'microsoft', LLM_ENDPOINT: 'my resource' })).toContain('isn’t a web address');
    expect(problem({ LLM_PROVIDER: 'amazon', LLM_REGION: 'Mumbai' })).toContain('us-east-1');
    expect(problem({ LLM_PROVIDER: 'amazon', LLM_MODEL: 'claude-opus-5-5' })).toContain('global.anthropic.');
  });
});

describe('prices from other companies', () => {
  it('charges GPT’s long price for the whole request past 272,000 tokens, cache included', () => {
    expect(costOf('gpt-6.3-astra', { ...none, input: 272_000, output: 1000 })).toBeCloseTo(0.272 * 8 + 0.04, 10);
    expect(costOf('gpt-6.3-astra', { input: 200_000, written: 0, cached: 100_000, output: 1000 })).toBeCloseTo(0.2 * 16 + 0.1 * 0.8 + 0.06, 10);
  });
  it('adds 10% for Amazon’s regional routes only', () => {
    expect(costOf('global.anthropic.claude-opus-5-5', { ...none, input: M })).toBe(4);
    expect(costOf('us.anthropic.claude-opus-5-5', { ...none, input: M })).toBeCloseTo(4.4, 10);
    expect(costOf('anthropic.claude-haiku-4-5-20251001-v1:0', { ...none, input: M })).toBeCloseTo(1.1, 10);
    expect(costOf('global.openai.gpt-6.2-sol', { ...none, input: 100_000 })).toBeCloseTo(0.2, 10);
    expect(costOf('gpt-6.2-sol-2026-11-17', { ...none, input: 100_000 })).toBeCloseTo(0.2, 10);
  });
});

describe('a review at each company', () => {
  let engine: typeof import('@/lib/engine');
  let store: typeof import('@/lib/store');
  let ledger: typeof import('@/lib/ledger');
  let server: ReturnType<typeof mockModel>;
  const before = { ...process.env };

  beforeAll(async () => {
    process.chdir(mkdtempSync(path.join(tmpdir(), 'qa-ninja-')));
    store = await import('@/lib/store');
    engine = await import('@/lib/engine');
    ledger = await import('@/lib/ledger');
  });
  afterEach(() => {
    server?.close();
    process.env = { ...before };
  });

  const run = async (env: Record<string, string>, script: Script = story, stopEarly = false) => {
    server = mockModel(script, stopEarly ? 80 : 0);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    Object.assign(process.env, { LLM_API_KEY: 'my-key', ANTHROPIC_BASE_URL: url, OPENAI_BASE_URL: `${url}/v1`, OPENAI_ORG_ID: 'org-x', LLM_ENDPOINT: url, ...env });
    const id = await engine.start({ name: 'shop', source: { kind: 'zip', label: 'shop.zip', ref: null, commit: null }, files: { 'src/orders/get.ts': 'export const get = (id) =>\n  db.order.findFirst({\n    where: { id },', 'src/auth.ts': 'hash(p)' }, skipped: [] });
    if (stopEarly) {
      while (server.seen.length < 2) await new Promise((r) => setTimeout(r, 5));
      engine.stop(id);
    }
    while (store.live.has(id)) await new Promise((r) => setTimeout(r, 10));
    return store.load(id);
  };
  const cost = (n: number, [read, cached, write]: number[]) => (n * (1000 * read + 500 * cached + 200 * write)) / M;

  it.each([
    ['anthropic', 'claude-opus-5-6', '/v1/messages', [4, 0.2, 20]],
    ['openai', 'gpt-6.3-astra', '/v1/responses', [8, 0.4, 40]],
    ['microsoft', 'gpt-6.2-sol', '/openai/v1/responses', [2, 0.1, 10]],
    ['microsoft', 'claude-sonnet-5-6', '/anthropic/v1/messages', [2, 0.1, 10]],
    ['amazon', 'global.anthropic.claude-opus-5-5', '/anthropic/v1/messages', [4, 0.2, 20]],
    ['amazon', 'us.openai.gpt-6.2-sol', '/openai/v1/responses', [2.2, 0.11, 11]],
  ])('%s, %s', async (provider, model, url, price) => {
    const r = await run({ LLM_PROVIDER: provider, LLM_MODEL: model });
    expect(r).toMatchObject({ status: 'done', error: null });
    expect(r.cases.find((c) => c.id === 'a1-c1')).toMatchObject({ result: 'failed', finding: { line: 3 } });
    for (const s of server.seen) {
      expect(s.url).toBe(url);
      expect(s.model).toBe(model);
      // Claude at Microsoft takes the key in its own header. Everyone else takes it as a bearer token.
      const own = provider === 'microsoft' && url.includes('messages');
      expect([s.headers['x-api-key'], s.headers.authorization]).toEqual(own ? ['my-key', undefined] : [undefined, 'Bearer my-key']);
      // Only Anthropic can hand a declined request to another model, and only OpenAI knows the organisation.
      expect('fallbacks' in s.body || 'anthropic-beta' in s.headers).toBe(provider === 'anthropic');
      expect(s.headers['openai-organization']).toBe(provider === 'openai' ? 'org-x' : undefined);
    }
    expect(r.usage).toMatchObject({ input: server.seen.length * 1000, cached: server.seen.length * 500 });
    expect(r.usage.partial).toBeUndefined();
    expect(r.usage.cost).toBeCloseTo(cost(server.seen.length, price), 10);
  });

  it.each([
    ['claude-opus-5-6', undefined, true],
    ['claude-opus-4-6', { type: 'adaptive' }, true],
    ['claude-haiku-4-5', undefined, false],
  ])('asks %s only for what it takes', async (model, thinking, effort) => {
    const r = await run({ LLM_MODEL: model });
    expect(r).toMatchObject({ status: 'done', model, provider: 'anthropic' });
    for (const { body } of server.seen) {
      expect(body.thinking).toEqual(thinking);
      expect('effort' in body.output_config).toBe(effort);
      expect(body.output_config.format.type).toBe('json_schema');
    }
  });

  it('asks GPT for exact JSON, marks what to cache, and keeps nothing at OpenAI', async () => {
    await run({ LLM_PROVIDER: 'openai' });
    const strict = (s: any): void => {
      if (s.type === 'object') {
        expect(s.additionalProperties).toBe(false);
        expect([...s.required].sort()).toEqual(Object.keys(s.properties).sort());
      }
      for (const v of Object.values(s)) if (v && typeof v === 'object') strict(v);
    };
    for (const { body } of server.seen) {
      expect(body).toMatchObject({ store: false, stream: true, prompt_cache_options: { mode: 'explicit' }, text: { format: { type: 'json_schema', strict: true } } });
      expect(body.input[1].content.map((c: object) => 'prompt_cache_breakpoint' in c)).toEqual([true, false]);
      expect(body.text.format.schema.type).toBe('object');
      strict(body.text.format.schema);
    }
  });

  it('prices a Microsoft deployment by the model behind its name', async () => {
    const r = await run({ LLM_PROVIDER: 'microsoft', LLM_MODEL: 'my-deployment' });
    expect(r.usage.cost).toBeCloseTo(cost(server.seen.length, [2, 0.1, 10]), 10);
    expect((await ledger.runs('UTC')).find((x) => x.review === r.id)).toMatchObject({ models: ['gpt-6.2-sol-2026-11-17'], unpriced: [] });
  });

  it('retries a GPT answer that broke off, and counts it', async () => {
    for (const first of [{ broken: true }, { failed: 'server_error' }]) {
      const r = await run({ LLM_PROVIDER: 'openai' }, (task, shared, n) => (n === 1 ? first : story(task, shared, n)));
      expect(r.status).toBe('done');
      if ('broken' in first) expect(r.usage).toMatchObject({ partial: true, input: (server.seen.length - 1) * 1000 });
      else expect(r.usage.input).toBe(server.seen.length * 1000);
      server.close();
    }
  });

  it('says “at least” when a GPT review is stopped', async () => {
    const r = await run({ LLM_PROVIDER: 'openai' }, story, true);
    expect(r).toMatchObject({ status: 'stopped', usage: { partial: true, input: 1000 } });
  });

  it.each([
    ['openai', { refuse: true }, 'declined'],
    ['openai', { failed: 'cyber_policy' }, 'declined'],
    ['openai', { stop: 'content_filter' }, 'declined'],
    ['openai', { stop: 'max_output_tokens' }, 'ran out of room'],
    ['microsoft', { status: 400, code: 'content_filter' }, 'declined'],
    ['openai', { status: 401 }, 'OpenAI rejected the key'],
    ['openai', { status: 429, code: 'credit_balance_exhausted' }, 'out of credit'],
    ['openai', { status: 429, code: 'rate_limit_exceeded' }, 'rate limit'],
    ['openai', { status: 404 }, 'no model called gpt-6.3-astra'],
    ['microsoft', { status: 404 }, 'no deployment called gpt-6.3-astra'],
    ['amazon', { status: 403 }, 'Amazon won’t let this key use global.anthropic.claude-opus-5-5'],
    ['amazon', { status: 401 }, 'Short-term Amazon keys'],
    ['openai', { failed: 'server_error' }, 'OpenAI had a problem'],
  ])('%s %j: %s', async (provider, answer, text) => {
    const r = await run({ LLM_PROVIDER: provider }, () => answer);
    expect(r.status).toBe('stopped');
    expect(r.error).toContain(text);
  });

  it('stops with the reason when the settings can’t work', async () => {
    const r = await run({ LLM_PROVIDER: 'amazon', LLM_REGION: 'Mumbai' });
    expect(r.error).toContain('LLM_REGION is “Mumbai”');
    expect(server.seen).toHaveLength(0);
  });
});
