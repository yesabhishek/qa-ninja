import 'server-only';
import { Circle, Document, Font, G, Image, Link, Page, Path, Rect, renderToBuffer, StyleSheet, Svg, Text, View } from '@react-pdf/renderer';
import path from 'node:path';
import type { ReactNode } from 'react';
import { costText } from './costs';
import { LOGOS, type LogoName, type Shape } from './logos';
import { githubUrl, placeOf, SEVERITY_NAMES, VERDICTS } from './markdown';
import { makerOf, PROVIDERS } from './providers';
import { HOLD_UNDER, resultOf, scoreReview, severityOf, SHIP_AT, type Score } from './score';
import { METHOD_NAMES, METHODS, SEVERITIES, type Citation, type Method, type Review, type Severity, type TestCase, type Verdict } from './types';

/* The audit report as a PDF: what was checked, what was found and where, and room to sign. The colours are the light ones in design/tokens.css. */

const C = { ink: '#1f1d1a', soft: '#5f5a50', line: '#e3ded3', wash: '#f4f1ea', pencil: '#2c4bb0', pencilWash: '#e2e8fb', ship: '#2c6b41', shipWash: '#e2eedf', fix: '#7f5000', fixWash: '#faecc9', hold: '#a8301c', holdWash: '#fbe6df' };
const SEAL: Record<Verdict, [seal: string, ink: string]> = { ship: ['#1b7a4b', '#ffffff'], fix: ['#f4b731', '#141b2e'], hold: ['#bd2f1b', '#ffffff'] };

/* Letters the first font doesn't have are taken from the next one. */
const BODY = ['Hanken Grotesk', 'JetBrains Mono'];
const DISPLAY = ['Gabarito', 'Hanken Grotesk', 'JetBrains Mono'];
const MONO = ['JetBrains Mono', 'Hanken Grotesk'];

/** The fonts and the logo are read from here. next.config.ts has the build bring them along. */
const print = (file: string) => path.join(process.cwd(), 'src/print', file);

type Glyphs = { hasGlyphForCodePoint: (code: number) => boolean };
let glyphs: Promise<Glyphs[]> | null = null;
function loadFonts() {
  const src = (font: string) => print(`${font}.ttf`);
  Font.register({ family: 'Gabarito', fonts: [{ src: src('gabarito-450'), fontWeight: 400 }, { src: src('gabarito-650'), fontWeight: 600 }] });
  Font.register({ family: 'Hanken Grotesk', fonts: [{ src: src('hanken-grotesk-400'), fontWeight: 400 }, { src: src('hanken-grotesk-600'), fontWeight: 600 }] });
  Font.register({ family: 'JetBrains Mono', src: src('jetbrains-mono-400') });
  // Words stay whole. Only paths and very long runs may break, and never with a hyphen that isn't in them.
  Font.registerHyphenationCallback((word) => word.split(/(?<=[/._-])/).flatMap((part) => part.match(/.{1,40}/gu) ?? [part]).map((string) => ({ string, hyphen: null })));
  return Promise.all(['Hanken Grotesk', 'JetBrains Mono'].map(async (fontFamily) => {
    await Font.load({ fontFamily, fontWeight: 400, fontStyle: 'normal' });
    return Font.getFont({ fontFamily, fontWeight: 400, fontStyle: 'normal' })!.data as unknown as Glyphs;
  }));
}

/** Swaps every character the fonts can't draw for a question mark, all through the review. */
function drawable(review: Review, fonts: Glyphs[]): { review: Review; swapped: boolean } {
  let swapped = false;
  const clean = (text: string) =>
    [...text.replace(/\t/g, '  ').replace(/\r/g, '')].map((ch) => {
      if (ch === '\n' || fonts.some((f) => f.hasGlyphForCodePoint(ch.codePointAt(0)!))) return ch;
      if (/[\p{Cf}\p{Mn}\p{Cc}]/u.test(ch)) return '';
      swapped = true;
      return '?';
    }).join('');
  const walk = <T,>(value: T): T =>
    (typeof value === 'string' ? clean(value) : Array.isArray(value) ? value.map(walk) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)])) : value) as T;
  return { review: walk(review), swapped };
}

const s = StyleSheet.create({
  page: { paddingVertical: 28, paddingHorizontal: 48, backgroundColor: '#ffffff', fontFamily: BODY, fontSize: 9.5, color: C.ink },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 18, marginBottom: 24 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: C.soft, marginTop: 20 },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  soft: { color: C.soft },
  small: { fontSize: 8.5 },
  bold: { fontWeight: 600 },
  mono: { fontFamily: MONO, fontSize: 8 },
  title: { fontFamily: DISPLAY, fontSize: 26, lineHeight: 1.15, letterSpacing: -0.5 },
  h2: { fontFamily: DISPLAY, fontSize: 16, lineHeight: 1.25, letterSpacing: -0.2, marginBottom: 6 },
  h3: { fontFamily: DISPLAY, fontSize: 12.5, lineHeight: 1.3 },
  section: { marginTop: 26 },
  row: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: C.line, paddingVertical: 5, gap: 8 },
  top: { borderTopWidth: 0.75, borderTopColor: C.line },
  label: { fontWeight: 600, fontSize: 9, marginTop: 7 },
  code: { backgroundColor: C.wash, borderRadius: 5, paddingVertical: 5, marginTop: 4 },
  link: { color: C.pencil, textDecoration: 'none' },
});

/* Brand pieces */

const Logo = ({ name, size = 11 }: { name: LogoName; size?: number }) => (
  <Svg viewBox="0 0 24 24" style={{ width: size, height: size }}>{(LOGOS[name].shapes as Shape[]).map(([d, colour]) => <Path key={d.slice(0, 40)} d={d} fill={colour ?? C.ink} fillRule="evenodd" />)}</Svg>
);
function Stamp({ verdict }: { verdict: Verdict }) {
  const [seal, ink] = SEAL[verdict];
  const words = VERDICTS[verdict].split(' ');
  const ring = { fill: 'none', stroke: ink, strokeWidth: 2 };
  return (
    <View style={{ width: 108, height: 108, transform: 'rotate(-7deg)' }}>
      <Svg viewBox="0 0 120 120" style={{ position: 'absolute', width: 108, height: 108 }}>
        {verdict === 'ship' && <G><Circle cx="60" cy="60" r="56" fill={seal} /><Circle cx="60" cy="60" r="49" {...ring} /></G>}
        {verdict === 'fix' && <G><Rect x="5" y="5" width="110" height="110" rx="16" fill={seal} /><Rect x="12" y="12" width="96" height="96" rx="10" {...ring} /></G>}
        {verdict === 'hold' && <G><Path d="M37 4h46l33 33v46l-33 33H37L4 83V37z" fill={seal} /><Path d="M40 12h40l28 28v40l-28 28H40L12 80V40z" {...ring} /></G>}
      </Svg>
      <View style={{ height: 108, alignItems: 'center', justifyContent: 'center' }}>{words.map((w) => <Text key={w} style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 25, lineHeight: 1.12, color: ink }}>{w}</Text>)}</View>
    </View>
  );
}

const TONE: Record<Severity | 'passed' | 'failed' | 'unsure', [ink: string, wash: string]> = { blocker: [C.hold, C.holdWash], high: [C.fix, C.fixWash], minor: [C.ink, C.wash], passed: [C.ship, C.shipWash], failed: [C.hold, C.holdWash], unsure: [C.soft, C.wash] };
const Tag = ({ kind, children }: { kind: keyof typeof TONE; children: ReactNode }) => (
  <View style={{ alignSelf: 'flex-start', backgroundColor: TONE[kind][1], borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1 }}><Text style={{ fontSize: 8, fontWeight: 600, color: TONE[kind][0] }}>{children}</Text></View>
);

/* Text that has to fit */

/** Every character in the code font is 0.6 wide, so we can cut lines ourselves and keep the indent. */
const CODE_SIZE = 7.5;
const PER_LINE = 98;
const chop = (line: string) => line.match(new RegExp(`.{1,${PER_LINE}}`, 'gu')) ?? [''];
/** No-break spaces, so the indent isn't trimmed. */
const solid = (text: string) => text.replace(/ /g, '\u00a0');

function Code({ lines }: { lines: { mark: string; text: string; tint?: string }[] }) {
  return (
    <View style={s.code}>
      {lines.flatMap(({ mark, text, tint }, n) => chop(text).map((part, i) => (
        <View key={`${n}-${i}`} wrap={false} style={{ flexDirection: 'row', paddingHorizontal: 8, backgroundColor: tint }}>
          <Text style={{ width: 28, fontFamily: MONO, fontSize: CODE_SIZE, lineHeight: 1.6, color: C.soft }}>{i ? '' : mark}</Text>
          <Text style={{ fontFamily: MONO, fontSize: CODE_SIZE, lineHeight: 1.6 }}>{solid(part) || '\u00a0'}</Text>
        </View>
      )))}
    </View>
  );
}

const quoted = (c: Citation) => c.code.split('\n').map((text, i) => ({ mark: String(c.from + i), text, tint: c.from + i >= c.start && c.from + i <= c.end ? C.pencilWash : undefined }));

function Source({ review, c }: { review: Review; c: Citation }) {
  const url = githubUrl(review.source, c);
  return (
    <View style={{ marginTop: 6 }}>
      <Text minPresenceAhead={30}>{c.note}</Text>
      <Code lines={quoted(c)} />
      <Text style={[s.mono, { marginTop: 3 }]}>{url ? <Link src={url} style={s.link}>{placeOf(c)}</Link> : placeOf(c)}</Text>
    </View>
  );
}

/* The report's own parts */

/** Lists a heading in the PDF reader's side panel. The library supports this on any element, but its types only list it on pages. */
const entry = (bookmark: string) => ({ bookmark });

const when = (iso: string) => `${new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`;
const plural = (n: number, one: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : `${one}s`}`;
const Section = ({ title, about, children }: { title: string; about?: string; children: ReactNode }) => (
  <View style={s.section}><View wrap={false} minPresenceAhead={70}><Text style={s.h2} {...entry(title)}>{title}</Text>{about && <Text style={[s.soft, { marginBottom: 6 }]}>{about}</Text>}</View>{children}</View>
);
const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <View style={s.row} wrap={false}><Text style={[s.soft, { width: 104 }]}>{name}</Text><View style={{ flex: 1 }}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View></View>
);
const Cell = ({ width, right, bold, soft, children }: { width?: number; right?: boolean; bold?: boolean; soft?: boolean; children: ReactNode }) => (
  <Text style={{ ...(width ? { width } : { flex: 1 }), textAlign: right ? 'right' : 'left', fontWeight: bold ? 600 : 400, color: soft ? C.soft : C.ink }}>{children}</Text>
);

interface Numbered { c: TestCase; test: string; finding: string | null }

function Categories({ score, tests }: { score: Score; tests: Numbered[] }) {
  const head = ['Score', 'Tests', 'Passed', 'Failed', 'To check', 'Blocker', 'High', 'Minor'];
  return (
    <View style={s.top}>
      <View style={s.row}><Cell bold>Category</Cell>{head.map((h) => <Cell key={h} width={44} right bold>{h}</Cell>)}</View>
      {score.methods.filter((m) => m.cases).map((m) => {
        const mine = tests.filter(({ c }) => c.method === m.method).map(({ c }) => c);
        const count = (test: (c: TestCase) => boolean) => mine.filter(test).length;
        const cells = [m.score ?? '–', mine.length, count((c) => resultOf(c) === 'passed'), count((c) => resultOf(c) === 'failed'), mine.length - m.settled, ...SEVERITIES.map((x) => count((c) => severityOf(c) === x))];
        return <View key={m.method} style={s.row} wrap={false}><Cell>{METHOD_NAMES[m.method]}</Cell>{cells.map((v, i) => <Cell key={head[i]} width={44} right bold={i === 0} soft={v === 0 && i > 0}>{v}</Cell>)}</View>;
      })}
    </View>
  );
}

/** `category` is there on the first finding of each, so its heading never ends a page alone. */
function FindingDetail({ review, category, item: { c, test, finding } }: { review: Review; category: string | null; item: Numbered }) {
  const f = c.finding;
  const severity = severityOf(c)!;
  const change = f ? [...(f.before?.split('\n') ?? []).map((text) => ({ mark: '-', text, tint: C.holdWash })), ...(f.after?.split('\n') ?? []).map((text) => ({ mark: '+', text, tint: C.shipWash }))] : [];
  const area = review.areas.find((a) => a.id === c.areaId)?.name;
  return (
    <View style={category ? { marginTop: 18 } : { marginTop: 14, paddingTop: 10, borderTopWidth: 0.75, borderTopColor: C.line }} id={finding!}>
      <View wrap={false} minPresenceAhead={60}>
        {category && <Text style={[s.h3, { color: C.soft, marginBottom: 6 }]}>{category}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={s.bold}>{finding}</Text><Tag kind={severity}>{SEVERITY_NAMES[severity]}</Tag><Text style={[s.soft, s.small]}>{area}, test {test}</Text></View>
        <Text style={[s.h3, { marginTop: 3 }]}>{f?.title ?? c.title}</Text>
      </View>
      <Text style={{ marginTop: 3 }}>{f ? f.what : 'A person ran this test and marked it as failed.'}</Text>
      {c.citations.length > 0 && <Text style={[s.label, { color: C.pencil }]} minPresenceAhead={50}>From the code</Text>}
      {c.citations.map((x, i) => <Source key={i} review={review} c={x} />)}
      <Text style={s.label} minPresenceAhead={20}>{f ? 'How to see it' : 'What should happen'}</Text>
      <Text>{f ? f.reproduce : c.expected}</Text>
      {f && <><Text style={s.label} minPresenceAhead={20}>How to fix it</Text><Text>{f.fix}</Text></>}
      {f && change.length > 0 && <><Text style={[s.mono, s.soft, { marginTop: 4 }]} minPresenceAhead={30}>{`${f.path}${f.line ? `:${f.line}` : ''}`}</Text><Code lines={change} /></>}
    </View>
  );
}

const RESULT = { passed: 'Passed', failed: 'Failed', unsure: 'To check' } as const;

function Record({ items }: { items: Numbered[] }) {
  return items.map(({ c, test, finding }) => {
    const result = resultOf(c) ?? 'unsure';
    return (
      <View key={c.id} style={s.row} wrap={false}>
        <Cell width={30} soft>{test}</Cell>
        <View style={{ flex: 1 }}>
          <Text>{c.title}</Text>
          <Text style={[s.soft, { fontFamily: c.manual ? BODY : MONO, fontSize: 7.5 }]}>{c.manual ? 'Run and marked by a person' : c.citations[0] ? placeOf(c.citations[0]) : ''}</Text>
        </View>
        <Cell width={54} soft>{c.priority[0].toUpperCase() + c.priority.slice(1)}</Cell>
        <View style={{ width: 48 }}><Tag kind={result}>{RESULT[result]}</Tag></View>
        <Text style={{ width: 28 }}>{finding && <Link src={`#${finding}`} style={s.link}>{finding}</Link>}</Text>
      </View>
    );
  });
}

const SignLine = ({ name, width }: { name: string; width: number }) => <View style={{ width }}><View style={{ height: 30, borderBottomWidth: 0.75, borderBottomColor: C.soft }} /><Text style={[s.soft, s.small, { marginTop: 3 }]}>{name}</Text></View>;

function Audit({ review, swapped }: { review: Review; swapped: boolean }) {
  const score = scoreReview(review);
  const pad = (n: number) => String(n).padStart(2, '0');
  const findings = new Map(score.failed.map((c, i) => [c.id, `F-${pad(i + 1)}`]));
  const tests: Numbered[] = review.cases.map((c, i) => ({ c, test: `T-${pad(i + 1)}`, finding: findings.get(c.id) ?? null }));
  const failed = score.failed.map((c) => tests.find((t) => t.c.id === c.id)!);
  const open = tests.filter(({ c }) => score.open.includes(c));
  const byCategory = (items: Numbered[]): [Method, Numbered[]][] => METHODS.map((m): [Method, Numbered[]] => [m, items.filter(({ c }) => c.method === m)]).filter(([, list]) => list.length > 0);
  const { source, files, project } = review;
  const sample = source.kind === 'sample';
  const maker = makerOf(review.model);
  const cost = costText(review.usage);
  const from = source.kind === 'github' ? 'github' : null;
  return (
    <Document title={`${review.name}: release audit report`} author="QA Ninja" subject={`Verdict: ${VERDICTS[score.verdict]}`} creator="QA Ninja" producer="QA Ninja" language="en" pageMode="useOutlines">
      {/* The library multiplies a line height by the text size each time it measures. The header and footer are measured again on every page, so only the body has one.
          With `layout`, the body is measured once. The older way measures it again and again, which is slow and makes big reviews fail. */}
      <Page size="A4" style={s.page} layout={({ children, pageNumber, totalPages }) => (
        <>
          <View style={s.head}>
            {/* A picture, as drawings aren’t supported up here */}
            <View style={s.logo}><Image src={print('mark.png')} style={{ width: 20, height: 20 }} /><Text style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 14 }}>QA Ninja</Text></View>
            <Text style={[s.soft, s.small]}>Release audit report{pageNumber === 1 ? '' : `: ${review.name.slice(0, 60)}`}</Text>
          </View>
          <View style={{ flexGrow: 1 }}>{children}</View>
          <View style={s.foot}><Text>{sample ? 'Sample report' : `Report ${review.id}`}. Made by reading the code, which was not run.</Text><Text>Page {pageNumber} of {totalPages}</Text></View>
        </>
      )}>
        <View style={{ fontSize: 9.5, lineHeight: 1.5 }}>
          <View style={{ flexDirection: 'row', gap: 26, alignItems: 'center', marginTop: 10 }}>
            <Stamp verdict={score.verdict} />
            <View style={{ flex: 1 }}>
              <Text style={[s.soft, { marginBottom: 3 }]}>{review.name}</Text>
              <Text style={s.title} {...entry('Summary')}>{score.headline}</Text>
              <Text style={{ marginTop: 6 }}>{score.detail}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 26, alignItems: 'center', marginTop: 22, paddingVertical: 14, borderTopWidth: 0.75, borderBottomWidth: 0.75, borderColor: C.line }} wrap={false}>
            <View style={{ width: 108 }}><Text style={{ fontFamily: DISPLAY, fontSize: 46, lineHeight: 1 }}>{score.total ?? '–'}</Text><Text style={[s.soft, s.small, { marginTop: 4 }]}>{score.total === null ? 'No score yet' : 'out of 100'}</Text></View>
            <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8 }}>
              {score.methods.filter((m) => m.score !== null).map((m) => (
                <View key={m.method} style={{ width: 105 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.small}>{METHOD_NAMES[m.method]}</Text><Text style={[s.small, s.bold]}>{m.score}</Text></View>
                  <View style={{ height: 3, borderRadius: 1.5, backgroundColor: C.line, marginTop: 2 }}><View style={{ height: 3, borderRadius: 1.5, width: `${m.score}%`, backgroundColor: m.score! < 70 ? C.hold : C.ink }} /></View>
                </View>
              ))}
            </View>
          </View>

          <View style={{ marginTop: 16 }}>
            <Fact name="Project"><View style={s.logo}>{from && <Logo name={from} />}<Text style={{ flex: 1 }}>{sample ? `${review.name}, a made-up project that shows what a report looks like` : source.label}{source.ref ? `, branch ${source.ref}` : ''}</Text></View></Fact>
            {source.commit && <Fact name="Commit"><Text style={s.mono}><Link src={`https://github.com/${source.label}/commit/${source.commit}`} style={s.link}>{source.commit}</Link></Text></Fact>}
            <Fact name="Reviewed">{when(review.finishedAt ?? review.createdAt)}</Fact>
            {!sample && <Fact name="Reviewed by"><View style={s.logo}>{maker && <Logo name={maker} />}<Text>QA Ninja, with {review.model}</Text>{review.provider && <><Text>at</Text><Logo name={review.provider} /><Text>{PROVIDERS[review.provider].name}</Text></>}</View></Fact>}
            <Fact name="Read">{`${plural(files.read, 'file')} in ${plural(review.areas.length, 'area')}${files.skipped.length ? `, ${files.skipped.length} left out` : ''}`}</Fact>
            <Fact name="Tested">{`${plural(tests.length, 'test case')}: ${tests.length - score.failed.length - open.length} passed, ${score.failed.length} failed, ${open.length} for a person to check`}</Fact>
            {cost && <Fact name="Cost of the review">{cost}</Fact>}
          </View>

          <Section title="Results by category" about={`A category’s score is the share of its settled tests that passed. Essential tests count three times, important ones twice.`}><Categories score={score} tests={tests} /></Section>

          <Section title="Findings at a glance" about={failed.length ? 'Worst first.' : undefined}>
            {failed.length === 0 ? <Text>Nothing failed.</Text> : (
              <View style={s.top}>{failed.map(({ c, finding }) => (
                <View key={c.id} style={s.row} wrap={false}>
                  <Text style={{ width: 30 }}><Link src={`#${finding}`} style={s.link}>{finding}</Link></Text>
                  <View style={{ width: 46 }}><Tag kind={severityOf(c)!}>{SEVERITY_NAMES[severityOf(c)!]}</Tag></View>
                  <View style={{ flex: 1 }}><Text>{c.finding?.title ?? c.title}</Text>{c.citations[0] && <Text style={[s.soft, { fontFamily: MONO, fontSize: 7.5 }]}>{placeOf(c.citations[0])}</Text>}</View>
                  <Cell width={76} soft>{METHOD_NAMES[c.method]}</Cell>
                </View>
              ))}</View>
            )}
          </Section>

          {failed.length > 0 && (
            <Section title="Findings in detail">
              {byCategory(failed).map(([method, items]) => items.map((item, i) => <FindingDetail key={item.c.id} review={review} category={i ? null : METHOD_NAMES[method]} item={item} />))}
            </Section>
          )}

          <Section title="Every test, by category" about="Each passed or failed test points at the first line of code behind its result.">
            {byCategory(tests).map(([method, items]) => <View key={method} style={{ marginTop: 10 }}><Text style={[s.h3, { marginBottom: 3 }]} minPresenceAhead={50}>{METHOD_NAMES[method]}</Text><View style={s.top}><Record items={items} /></View></View>)}
          </Section>

          {open.length > 0 && (
            <Section title="For a person to check" about="Reading the code can’t settle these. Run them, then mark the result in the test plan or here.">
              {open.map(({ c, test }) => (
                <View key={c.id} style={{ flexDirection: 'row', gap: 8, marginTop: 8 }} wrap={false}>
                  <View style={{ width: 10, height: 10, marginTop: 2, borderWidth: 0.75, borderColor: C.soft, borderRadius: 2 }} />
                  <View style={{ flex: 1 }}><Text><Text style={s.bold}>{test} {c.title}</Text><Text style={s.soft}>, {c.priority}</Text></Text><Text>{c.why}</Text>{c.steps.map((step, i) => <Text key={i}>{i + 1}. {step}</Text>)}<Text>Should happen: {c.expected}</Text></View>
                </View>
              ))}
            </Section>
          )}

          <Section title="Scope and method">
            {project && <Text>{project.summary}{project.stack.length > 0 && ` Built with ${project.stack.join(', ')}.`}</Text>}
            <View style={[s.top, { marginTop: 8 }]}>{review.areas.map((a) => <Fact key={a.id} name={a.name}>{`${a.purpose} ${a.state === 'declined' ? 'The model declined to read this area.' : `${plural(tests.filter(({ c }) => c.areaId === a.id).length, 'test')}.`}`}</Fact>)}</View>
            <Text style={{ marginTop: 10 }}>QA Ninja read the code, wrote the tests, and settled each one by reading. It did not run the project. Every quoted line was looked up in the files, and a result whose quote wasn’t there was left for a person. This finds problems but can’t prove there are none, so use it to help you decide.</Text>
            <Text style={{ marginTop: 6 }}>Ship it: {SHIP_AT} or more, no blockers, and every essential test settled. Fix first: {HOLD_UNDER} or more, with something above still missing. Hold: under {HOLD_UNDER}, or nothing settled yet.</Text>
            {files.skipped.length > 0 && <Text style={{ marginTop: 6 }}>Left out: {files.skipped.slice(0, 30).map((f) => `${f.path} (${f.reason[0].toLowerCase()}${f.reason.slice(1)})`).join(', ')}{files.skipped.length > 30 && `, and ${files.skipped.length - 30} more`}.</Text>}
            {swapped && <Text style={{ marginTop: 6 }}>A question mark stands in for each character this file’s fonts can’t draw. The report in QA Ninja shows them.</Text>}
          </Section>

          <View style={s.section} wrap={false}>
            <Text style={s.h2} {...entry('Release decision')}>Release decision</Text>
            <View style={{ flexDirection: 'row', gap: 22, marginTop: 4 }}>{['Release', 'Release with conditions', 'Don’t release'].map((d) => <View key={d} style={[s.logo, { alignItems: 'center' }]}><View style={{ width: 10, height: 10, borderWidth: 0.75, borderColor: C.soft, borderRadius: 2 }} /><Text>{d}</Text></View>)}</View>
            <View style={{ flexDirection: 'row', gap: 18, marginTop: 8 }}><SignLine name="Name and role" width={180} /><SignLine name="Signature" width={180} /><SignLine name="Date" width={100} /></View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function reportPdf(original: Review): Promise<Buffer> {
  glyphs ??= loadFonts();
  const { review, swapped } = drawable(original, await glyphs.catch((e) => { glyphs = null; throw e; }));
  return renderToBuffer(<Audit review={review} swapped={swapped} />);
}
