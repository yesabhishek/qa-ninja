import { describe, expect, it } from 'vitest';
import { githubUrl, reportMarkdown } from '@/lib/markdown';
import { SAMPLE } from '@/lib/sample';
import { scoreReview } from '@/lib/score';
import type { TestCase } from '@/lib/types';

const make = (over: Partial<TestCase>): TestCase => ({ id: 'x', areaId: 'a1', title: 't', method: 'functional', priority: 'essential', steps: [], expected: '', result: 'passed', why: '', finding: null, citations: [], manual: null, ...over });
const score = (...cases: Partial<TestCase>[]) => scoreReview({ cases: cases.map(make), areas: [] });

describe('verdict', () => {
  it('ships when everything passes', () => expect(score({}, {})).toMatchObject({ total: 100, verdict: 'ship' }));
  it('never ships with a blocker, however good the score', () => {
    const s = score(...Array.from({ length: 30 }, () => ({})), { result: 'failed' });
    expect(s.total).toBeGreaterThanOrEqual(85);
    expect(s).toMatchObject({ verdict: 'fix', blockers: 1 });
  });
  it('never ships while an essential case is open', () => expect(score({}, { result: 'unsure' })).toMatchObject({ total: 100, verdict: 'fix', openEssential: 1 }));
  it('ships with an open case that isn’t essential', () => expect(score({}, { result: 'unsure', priority: 'extra' }).verdict).toBe('ship'));
  it('holds under 60', () => expect(score({}, { result: 'failed' })).toMatchObject({ total: 50, verdict: 'hold' }));
  it('holds when nothing is settled', () => expect(score({ result: 'unsure' })).toMatchObject({ total: null, verdict: 'hold' }));
  it('weighs essential cases three times', () => expect(score({}, { result: 'failed', priority: 'extra' }).total).toBe(75));
  it('averages methods, not cases', () => expect(score({}, {}, {}, { method: 'data', result: 'failed', priority: 'extra' }).total).toBe(50));
  it('lets a person overrule the code reading', () => {
    expect(score({ result: 'failed', manual: 'passed' }).verdict).toBe('ship');
    expect(score({ manual: 'failed' })).toMatchObject({ blockers: 1, verdict: 'hold' });
  });
  it('never ships with an area nobody read', () => expect(scoreReview({ cases: [make({})], areas: [{ id: 'a1', name: '', purpose: '', paths: [], state: 'declined' }] }).verdict).toBe('fix'));
});

it('writes a report with every finding and open case', () => {
  const text = reportMarkdown(SAMPLE);
  for (const c of SAMPLE.cases.filter((x) => x.finding)) expect(text).toContain(c.finding!.title);
  expect(text).toContain('did not run the project');
  expect(text).toContain('- [ ] Apple Pay completes');
});

describe('sample', () => {
  it('cites every settled case, as real reviews must', () => {
    for (const c of SAMPLE.cases) expect(c.citations.length > 0, c.title).toBe(c.result !== 'unsure');
  });
  it('points each finding at the code it changes', () => {
    for (const c of SAMPLE.cases.filter((x) => x.finding)) {
      const [x] = c.citations;
      expect([x.path, x.start]).toEqual([c.finding!.path, c.finding!.line]);
      expect(x.code.split('\n')[x.start - x.from].trim()).toBe(c.finding!.before!.trim());
    }
  });
});

it('links citations to the exact commit and lines', () => {
  const source = { kind: 'github' as const, label: 'a/b', ref: 'main', commit: 'f'.repeat(40) };
  const at = { path: 'src/[id]/x y.ts', start: 4, end: 9, note: '', from: 1, code: '' };
  expect(githubUrl(source, at)).toBe(`https://github.com/a/b/blob/${'f'.repeat(40)}/src/%5Bid%5D/x%20y.ts#L4-L9`);
});
