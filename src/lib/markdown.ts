import { resultOf, scoreReview, severityOf } from './score';
import { METHOD_NAMES, type Citation, type Review, type TestCase } from './types';

export const VERDICTS = { ship: 'Ship it', fix: 'Fix first', hold: 'Hold' } as const;
export const SEVERITY_NAMES = { blocker: 'Blocker', high: 'High', minor: 'Minor' } as const;

const fence = (code: string) => {
  const ticks = '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${ticks}\n${code}\n${ticks}`;
};

type Source = Review['source'];

export const lineRange = (c: Citation) => (c.end > c.start ? `${c.start}-${c.end}` : `${c.start}`);
export const placeOf = (c: Citation) => `${c.path}:${lineRange(c)}`;
export const place = (c: TestCase) => (c.citations[0] ? placeOf(c.citations[0]) : null);

/** A link to the cited lines at the exact commit that was read. */
export const githubUrl = (source: Source, c: Citation) =>
  source.commit ? `https://github.com/${source.label}/blob/${source.commit}/${c.path.split('/').map(encodeURIComponent).join('/')}#L${c.start}${c.end > c.start ? `-L${c.end}` : ''}` : null;

const cited = (c: Citation) => c.code.split('\n').slice(c.start - c.from, c.end - c.from + 1).map((l, i) => `${c.start + i}  ${l}`).join('\n');
const sources = (c: TestCase, source: Source) =>
  c.citations.map((x, i) => {
    const url = githubUrl(source, x);
    return `${i + 1}. ${url ? `[${placeOf(x)}](${url})` : `\`${placeOf(x)}\``}: ${x.note}\n\n${fence(cited(x))}`;
  }).join('\n\n');

export function findingText(c: TestCase, source: Source): string {
  const f = c.finding;
  const where = c.citations.length ? `Source:\n\n${sources(c, source)}` : '';
  const parts = f
    ? [
        `What happens: ${f.what}`,
        where,
        `See it yourself: ${f.reproduce}`,
        `How to fix it: ${f.fix}`,
        f.before || f.after ? `In \`${f.path}${f.line ? `:${f.line}` : ''}\`` : '',
        f.before ? `Now:\n\n${fence(f.before)}` : '',
        f.after ? `${f.before ? 'Change to' : 'Suggested code'}:\n\n${fence(f.after)}` : '',
      ]
    : [`Failed when a person ran it: ${c.title}`, `Steps:\n${c.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`, `Expected: ${c.expected}`, where];
  return parts.filter(Boolean).join('\n\n');
}

/** A request to paste into a coding assistant. */
export const fixPrompt = (c: TestCase, source: Source) =>
  `Fix this problem found in a QA review. Check that it's real first, make the smallest change that solves it, and add a test for it.\n\n${c.finding?.title ?? c.title}\n\n${findingText(c, source)}\n\nThe fix is right when: ${c.expected}`;

export function reportMarkdown(review: Review): string {
  const s = scoreReview(review);
  const out = [
    `# ${review.name}: ${VERDICTS[s.verdict]}`,
    `${s.headline}. ${s.detail}`,
    `Score: ${s.total ?? 'none yet'}${s.total === null ? '' : ' out of 100'}. ${review.cases.length} test cases, ${s.failed.length} failed, ${s.open.length} need a person.`,
    review.source.commit ? `Read from ${review.source.label} at commit \`${review.source.commit}\`.` : `Read from ${review.source.label}.`,
    `Results come from reading the code, plus anything a person marked by hand. QA Ninja did not run the project.`,
    `## Scores\n\n| Method | Score | Settled |\n|---|---|---|\n${s.methods.filter((m) => m.cases).map((m) => `| ${METHOD_NAMES[m.method]} | ${m.score ?? 'Not settled'} | ${m.settled} of ${m.cases} |`).join('\n')}`,
    `## What to fix`,
    ...(s.failed.length ? s.failed.map((c) => `### ${SEVERITY_NAMES[severityOf(c)!]}: ${c.finding?.title ?? c.title}\n\n${findingText(c, review.source)}`) : ['Nothing failed.']),
    `## Passed`,
    review.cases.filter((c) => resultOf(c) === 'passed').map((c) => `- ${c.title} (${place(c) && !c.manual ? `\`${place(c)}\`` : 'marked by a person'})`).join('\n') || 'Nothing passed yet.',
    `## Needs a person`,
    s.open.map((c) => `- [ ] ${c.title} (${c.priority}). ${c.why}`).join('\n') || 'Every case is settled.',
  ];
  return `${out.join('\n\n')}\n`;
}
