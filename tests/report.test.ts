import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { reportPdf } from '@/lib/report';
import { SAMPLE } from '@/lib/sample';
import type { Review, TestCase } from '@/lib/types';

/** The words in a PDF. Its fonts number their letters, and each font's own table says which letter is which. */
function read(pdf: Buffer): { text: string; pages: number; links: string[] } {
  const raw = pdf.toString('latin1');
  const objects = new Map([...raw.matchAll(/(\d+) 0 obj\n([\s\S]*?)\nendobj/g)].map((m) => [m[1], m[2]]));
  const stream = (body: string) => {
    const [, data] = /stream\n([\s\S]*?)\nendstream/.exec(body)!;
    const bytes = Buffer.from(data, 'latin1');
    return (body.includes('FlateDecode') ? inflateSync(bytes) : bytes).toString('latin1');
  };
  const fonts = new Map<string, Map<string, string>>();
  for (const body of objects.values()) {
    for (const [, name, ref] of body.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const table = /\/ToUnicode (\d+) 0 R/.exec(objects.get(ref) ?? '')?.[1];
      if (!table || fonts.has(name)) continue;
      const letters = new Map<string, string>();
      for (const [, from, , list] of stream(objects.get(table)!).matchAll(/<(\w{4})> <(\w{4})> \[([^\]]*)\]/g))
        [...list.matchAll(/<([\w ]*)>/g)].forEach(([, hex], i) => letters.set((Number.parseInt(from, 16) + i).toString(16).padStart(4, '0'), Buffer.from(hex.replace(/ /g, ''), 'hex').swap16().toString('utf16le')));
      fonts.set(name, letters);
    }
  }
  let text = '';
  for (const body of objects.values()) {
    if (!body.includes('stream\n') || /\/(Length1|Subtype)|CMapName/.test(body)) continue;
    let letters = new Map<string, string>();
    for (const [, font, shown] of stream(body).matchAll(/\/(F\d+) [\d.]+ Tf|\[([^\]]*)\] TJ/g)) {
      if (font) letters = fonts.get(font) ?? letters;
      else for (const [, hex] of shown.matchAll(/<(\w+)>/g)) text += hex.match(/.{4}/g)!.map((h) => letters.get(h) ?? '').join('');
    }
  }
  return { text: text.replace(/[\s\u00a0]+/g, ''), pages: (raw.match(/\/Type \/Page\n/g) ?? []).length, links: [...raw.matchAll(/\/URI \(([^)]*)\)/g)].map((m) => m[1]) };
}
const tight = (t: string) => t.replace(/\s+/g, '');
const clone = (over: Partial<Review>): Review => ({ ...structuredClone(SAMPLE), ...over });

describe('the PDF report', () => {
  it('has every finding, test, category and open case', async () => {
    const pdf = await reportPdf(SAMPLE);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const { text, pages } = read(pdf);
    // More pages than this means that something is taking up space it shouldn't
    expect(pages).toBe(7);
    expect(pdf.includes('/Subtype /Image')).toBe(true);
    for (const c of SAMPLE.cases) {
      expect(text).toContain(tight(c.title));
      if (c.finding) for (const part of [c.finding.title, c.finding.what, c.finding.fix, c.finding.reproduce]) expect(text).toContain(tight(part));
    }
    for (const part of ['Release audit report', 'Fix first', 'Results by category', 'Error handling', 'Release decision', 'did not run the project']) expect(text).toContain(tight(part));
    expect(text).not.toContain('questionmarkstandsin');
  }, 20_000);

  it('names the model and company, and links GitHub code to the commit that was read', async () => {
    const { text, links } = read(await reportPdf(clone({ model: 'gpt-6.3-astra', provider: 'microsoft', source: { kind: 'github', label: 'fernway/store', ref: 'main', commit: 'a'.repeat(40) } })));
    expect(text).toContain('gpt-6.3-astraatMicrosoft');
    expect(links).toContain(`https://github.com/fernway/store/blob/${'a'.repeat(40)}/src/app/api/checkout/route.ts#L48`);
  }, 20_000);

  it('keeps long lines and other alphabets, and says when it can’t draw something', async () => {
    const long = `    const url = "${'abcdefghij'.repeat(40)}";`;
    const one = (over: Partial<TestCase>) => ({ ...structuredClone(SAMPLE.cases[0]), ...over });
    const review = clone({ cases: [one({ title: 'Привет, naïve → Ωmega 你好', citations: [{ path: `src/${'deep/'.repeat(40)}file.ts`, start: 1, end: 1, from: 1, note: 'n', code: `\t${long}` }] })] });
    const { text } = read(await reportPdf(review));
    expect(text).toContain(tight(long));
    expect(text).toContain('deep/'.repeat(40));
    expect(text).toContain('Привет,naïve→Ωmega??');
    expect(text).toContain(tight('A question mark stands in'));
  }, 20_000);

  it('works for a review with nothing in it, and for a very big one', async () => {
    const empty = read(await reportPdf(clone({ cases: [], areas: [], project: null })));
    expect(empty.text).toContain('Nothingfailed.');
    const many = Array.from({ length: 25 }, (_, n) => SAMPLE.cases.map((c) => ({ ...c, id: `${n}-${c.id}` }))).flat();
    const big = read(await reportPdf(clone({ cases: many })));
    expect(big.text).toContain('T-475');
    expect(big.pages).toBeGreaterThan(20);
  }, 20_000);

  // Page breaks land somewhere else in each of these
  it('works at every size in between', async () => {
    for (let n = 1; n <= 60; n += 3) {
      const cases = Array.from({ length: n }, (_, i) => {
        const c = SAMPLE.cases[(i * 7) % SAMPLE.cases.length];
        return { ...c, id: String(i), why: `${c.why} `.repeat(1 + (i % 9)), finding: c.finding && { ...c.finding, what: `${c.finding.what} `.repeat(1 + (i % 40)) } };
      });
      const { text } = read(await reportPdf(clone({ cases })));
      expect(text).toContain(`T-${String(n).padStart(2, '0')}`);
      expect(text).toContain('SignatureDate');
    }
  }, 30_000);
});
