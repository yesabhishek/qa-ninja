'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { costText } from '@/lib/costs';
import { findingText, fixPrompt, place } from '@/lib/markdown';
import { projectOf } from '@/lib/projects';
import { resultOf, scoreReview, severityOf } from '@/lib/score';
import { METHOD_NAMES, type Area, type Review, type TestCase } from '@/lib/types';
import { send, useLive } from './api';
import { Bar, Icon, Mark, Stamp, Tag, tagName, Tick, Todo } from './brand';
import { Change, CopyButton } from './copy';
import { Empty, Frame } from './frame';
import { outcome, projectHref, shortDate, useReviews } from './reviews';
import { Citations } from './source';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const kindOf = (c: TestCase) => severityOf(c) ?? (resultOf(c) === 'passed' ? 'passed' : resultOf(c) === 'unsure' ? 'unsure' : 'waiting');
const areaName = (review: Review, c: TestCase) => review.areas.find((a) => a.id === c.areaId)!.name;

export function ReviewScreen({ id, view }: { id: string; view: 'plan' | 'report' }) {
  const { data: review, error, reload, setData } = useLive<Review>(`/api/reviews/${encodeURIComponent(id)}`, (r) => (r === null || r.status === 'running' ? 1500 : null));
  if (!review) return <Frame>{error ? <Empty title={error} /> : <p className="qn-soft" role="status">Opening the review</p>}</Frame>;
  const setCase = (next: TestCase) => setData((r) => r && { ...r, cases: r.cases.map((c) => (c.id === next.id ? next : c)) });
  if (view === 'plan' && review.areas.length > 0) return <Plan review={review} setCase={setCase} />;
  return review.status === 'done' ? <Report review={review} /> : <Progress review={review} reload={reload} lost={error} />;
}

const hrefs = (review: Review) => ['/', review.areas.length ? `/reviews/${review.id}/plan` : null, `/reviews/${review.id}/report`];

/* While it runs */

function Progress({ review, reload, lost }: { review: Review; reload: () => void; lost: string | null }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const stopped = review.status === 'stopped';
  const at = (states: Area['state'][]) => review.areas.filter((a) => states.includes(a.state)).length;
  const planned = at(['planned', 'checking', 'checked', 'declined']);
  const checked = at(['checked', 'declined']);
  const total = review.areas.length;
  const steps = [
    { name: 'Open the project', note: plural(review.files.read, 'file'), done: true },
    { name: 'Split it into areas', note: total ? plural(total, 'area') : '', done: total > 0 },
    { name: 'Write the test cases', note: total ? `${plural(review.cases.length, 'case')}, ${planned} of ${total} areas` : '', done: total > 0 && planned === total },
    { name: 'Check each case against the code', note: total ? `${checked} of ${total} areas` : '', done: total > 0 && checked === total },
    { name: 'Stamp the verdict', note: '', done: false },
  ];
  const now = steps.findIndex((s) => !s.done);
  const run = async (method: 'POST' | 'DELETE') => {
    setProblem(null);
    setStopping(method === 'DELETE');
    try {
      await send(`/api/reviews/${review.id}/run`, method);
      reload();
    } catch (e) {
      setProblem((e as Error).message);
      setStopping(false);
    }
  };
  return (
    <Frame step={1} hrefs={hrefs(review)}>
      <Mark mood={stopped ? 'sleep' : 'scan'} size={88} />
      <h1 className="qn-title working">{stopped ? 'This review has stopped' : `Reading ${review.name}`}</h1>
      <p className="lead">{stopped ? review.error : 'You can leave this page. The review carries on as long as QA Ninja is running.'}</p>
      {(problem ?? lost) && <p className="problem" role="alert">{problem ?? lost}</p>}
      <ol className="qn-checks part" aria-label="Progress">
        {steps.map((s, i) => (
          <li key={s.name} aria-current={i === now ? 'step' : undefined}>
            {s.done ? <Tick /> : i === now && !stopped ? <Mark mood="scan" size={22} /> : <Todo />}
            <header><span className={i === now ? 'qn-label' : s.done ? '' : 'qn-soft'}>{s.name}</span><span className="qn-soft qn-small">{s.note}</span></header>
          </li>
        ))}
      </ol>
      <div className="row part">
        {stopped ? <button type="button" className="qn-btn primary" onClick={() => run('POST')}>Continue</button> : <button type="button" className="qn-btn secondary" onClick={() => run('DELETE')} disabled={stopping}>{stopping ? 'Stopping' : 'Stop the review'}</button>}
        {total > 0 && <Link className="qn-btn quiet" href={`/reviews/${review.id}/plan`}>See the test plan so far</Link>}
        {stopped && total === 0 && <Link className="qn-btn quiet" href="/setup">Check the setup</Link>}
      </div>
      {review.usage.output > 0 && <p className="qn-soft qn-small after">So far {(review.usage.input + review.usage.cached).toLocaleString()} tokens read and {review.usage.output.toLocaleString()} written with {review.model}{costText(review.usage) && `, which cost ${costText(review.usage)}`}.</p>}
    </Frame>
  );
}

/* A list on the left, the open item on the right. On small screens the item covers the list. */

function useOpen(ids: string[]) {
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // The open item is in the address, so Back from a source file returns to it.
    const id = decodeURIComponent(location.hash.slice(1));
    if (!id || id === 'main') return;
    setPicked(id);
    setOpen(true);
  }, []);
  const put = (hash: string) => history.replaceState(history.state, '', location.pathname + location.search + hash);
  return {
    id: picked && ids.includes(picked) ? picked : (ids[0] ?? null),
    open,
    pick: (id: string) => {
      row.current = document.activeElement as HTMLElement;
      setPicked(id);
      setOpen(true);
      put(`#${id}`);
    },
    close: () => {
      setOpen(false);
      put('');
      row.current?.focus();
    },
  };
}

function Row({ c, title, note, current, onPick }: { c: TestCase; title: string; note?: string | null; current: boolean; onPick: () => void }) {
  return <li><button type="button" className="qn-row" aria-current={current || undefined} onClick={onPick}><Tag kind={kindOf(c)} icon /><span>{title}{note && <small>{note}</small>}</span><small>{tagName(kindOf(c))}</small></button></li>;
}

function Side({ id, label, open, close, children }: { id: string; label: string; open: boolean; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
    if (!open || !matchMedia('(max-width: 940px)').matches) return;
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, open]);
  return (
    <section className={`side${open ? ' open' : ''}`} aria-label={label} ref={box} tabIndex={-1}>
      <button type="button" className="qn-btn quiet back" onClick={close}><Icon name="back" />Back to the list</button>
      <article className="qn-sheet">{children}</article>
    </section>
  );
}

/* The test plan */

const STATES: Partial<Record<Area['state'], string>> = { waiting: 'Waiting', planning: 'Writing cases', planned: 'Not checked yet', checking: 'Being checked', declined: 'Couldn’t be reviewed' };

function Plan({ review, setCase }: { review: Review; setCase: (c: TestCase) => void }) {
  const [show, setShow] = useState<'all' | 'failed' | 'unsure'>('all');
  const matches = (c: TestCase, by = show) => by === 'all' || (by === 'failed' ? severityOf(c) !== null : kindOf(c) === 'unsure');
  const shown = review.areas.flatMap((a) => review.cases.filter((c) => c.areaId === a.id && matches(c)));
  const view = useOpen(shown.map((c) => c.id));
  const current = shown.find((c) => c.id === view.id) ?? null;
  const { failed, open } = scoreReview(review);
  const project = review.project!;
  const checked = review.areas.filter((a) => a.state === 'checked' || a.state === 'declined').length;
  const done = review.status === 'done';
  return (
    <Frame step={1} hrefs={hrefs(review)} wide>
      <h1 className="qn-title">Does this cover what matters?</h1>
      <p className="lead">{project.summary} {plural(review.files.read, 'file')} read, {plural(review.cases.length, 'test case')} in {plural(review.areas.length, 'area')}.</p>
      {review.status === 'stopped' && <div className="qn-note bad part"><p>{review.error}</p><div><Link className="qn-btn secondary" href={`/reviews/${review.id}/report`}>Go and continue it</Link></div></div>}
      <div className="facts">
        <details className="qn-more"><summary><Icon name="right" />{project.entities.length ? `What it’s built with, and ${plural(project.entities.length, 'kind')} of data` : 'What it’s built with'}</summary>
          <dl className="qn-facts"><div><dt>Built with</dt><dd>{project.stack.join(', ')}</dd></div>{project.entities.map((e) => <div key={e.name}><dt>{e.name}</dt><dd>{e.description}</dd></div>)}</dl>
        </details>
        {review.files.skipped.length > 0 && (
          <details className="qn-more"><summary><Icon name="right" />{plural(review.files.skipped.length, 'file')} left out</summary>
            <dl className="qn-facts">{review.files.skipped.slice(0, 100).map((s) => <div key={s.path}><dt><code>{s.path}</code></dt><dd>{s.reason}</dd></div>)}</dl>
          </details>
        )}
      </div>
      <div className="split">
        <div className="list">
          <div className="qn-seg" role="group" aria-label="Show">{([['all', 'All'], ['failed', 'Failed'], ['unsure', 'Needs a person']] as const).map(([k, name]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{name} {review.cases.filter((c) => matches(c, k)).length}</button>)}</div>
          {review.areas.map((a) => {
            const own = shown.filter((c) => c.areaId === a.id);
            if (!own.length && show !== 'all') return null;
            const bad = review.cases.filter((c) => c.areaId === a.id && severityOf(c)).length;
            return (
              <section className="qn-group" key={a.id}>
                <header><h2 className="qn-heading">{a.name}</h2><span>{STATES[a.state] ?? (bad ? `${bad} failed` : 'None failed')}</span></header>
                {own.length > 0 && <ul className="qn-rows">{own.map((c) => <Row key={c.id} c={c} title={c.title} current={c.id === view.id} onPick={() => view.pick(c.id)} />)}</ul>}
              </section>
            );
          })}
          {shown.length === 0 && show !== 'all' && <p className="qn-soft">{show === 'failed' ? 'Nothing has failed.' : 'Nothing needs a person.'}</p>}
          <div className="qn-foot">
            <div role="status">{done ? <><b>{failed.length ? `${failed.length} failed` : 'Nothing failed'}{open.length ? `, ${open.length} for you to run` : ''}</b><p>Mark what you run, and the verdict updates.</p></> : <><b>{checked} of {plural(review.areas.length, 'area')} checked</b><p>{review.status === 'running' ? 'New results appear on their own.' : 'The rest is waiting.'}</p></>}</div>
            <Link className={`qn-btn ${done ? 'primary' : 'secondary'}`} href={`/reviews/${review.id}/report`}>{done ? <>See the report<Icon name="next" /></> : 'See progress'}</Link>
          </div>
        </div>
        {current && <Side id={current.id} label={current.title} open={view.open} close={view.close}><CaseSheet key={current.id} review={review} c={current} setCase={setCase} /></Side>}
      </div>
    </Frame>
  );
}

function CaseSheet({ review, c, setCase }: { review: Review; c: TestCase; setCase: (c: TestCase) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const mark = async (manual: TestCase['manual']) => {
    setProblem(null);
    try {
      setCase(await send<TestCase>(`/api/reviews/${review.id}/cases/${c.id}`, 'PATCH', { manual }));
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  return (
    <>
      <div className="sheet-top"><Tag kind={kindOf(c)} /><span className="qn-soft qn-small">{areaName(review, c)}, {METHOD_NAMES[c.method].toLowerCase()}, {c.priority}</span></div>
      <h2 className="qn-heading">{c.title}</h2>
      {c.manual && <p className="qn-from">You ran this and marked it as {c.manual}</p>}
      {c.why && <p>{c.why}</p>}
      {c.citations.length > 0 && <Citations review={review} citations={c.citations} />}
      <div><h3 className="qn-label">To check it yourself</h3><ol className="qn-steps">{c.steps.map((s, i) => <li key={i}><div>{s}</div></li>)}</ol></div>
      <div><h3 className="qn-label">What should happen</h3><p>{c.expected}</p></div>
      {(c.finding || (review.source.kind !== 'sample' && c.result !== null)) && (
        <div className="sheet-end">
          {review.source.kind !== 'sample' && c.result !== null && (
            <><h3 className="qn-label">Ran it?</h3><div className="row">
              <button type="button" className="qn-btn secondary" aria-pressed={c.manual === 'passed'} onClick={() => mark('passed')}>It passed</button>
              <button type="button" className="qn-btn secondary" aria-pressed={c.manual === 'failed'} onClick={() => mark('failed')}>It failed</button>
              {c.manual && <button type="button" className="qn-btn quiet" onClick={() => mark(null)}>Clear</button>}
            </div></>
          )}
          {severityOf(c) && c.finding && review.status === 'done' && <Link href={`/reviews/${review.id}/report#${c.id}`}>See how to fix it</Link>}
          {problem && <p className="problem" role="alert">{problem}</p>}
        </div>
      )}
    </>
  );
}

/* The report */

/** The report before this one, and the way to the rest. */
function Earlier({ review }: { review: Review }) {
  const { data } = useReviews(review.source.kind !== 'sample');
  const project = projectOf(review.source);
  const same = data?.filter((r) => r.project === project) ?? [];
  const last = same.find((r) => r.status === 'done' && r.createdAt < review.createdAt);
  if (same.length < 2) return null;
  return <p className="earlier">{last && <Link href={`/reviews/${last.id}/report`}>Previous report: {outcome(last)}, {shortDate(last.createdAt).replace('Today', 'today')}</Link>}<Link href={projectHref(project)}>All {same.length} reports</Link></p>;
}

function Report({ review }: { review: Review }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const s = scoreReview(review);
  const view = useOpen(s.failed.map((c) => c.id));
  const current = s.failed.find((c) => c.id === view.id) ?? null;
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await fn();
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };
  const again = () => act(async () => router.push(`/reviews/${(await send<{ id: string }>('/api/reviews', 'POST', { repo: review.source.label, branch: review.source.ref })).id}/report`));
  const remove = () => act(async () => { await send(`/api/reviews/${review.id}`, 'DELETE'); router.push('/reviews'); });
  const unscored = s.methods.filter((m) => m.cases && m.score === null).map((m) => METHOD_NAMES[m.method].toLowerCase());
  const { commit, label } = review.source;
  return (
    <Frame step={2} hrefs={hrefs(review)} wide>
      <div className="verdict"><Stamp verdict={s.verdict} /><div>
        <p className="qn-soft">{review.name}{review.source.kind === 'sample' && ', a made-up shop to look around in'}</p>
        <h1 className="qn-title">{s.headline}</h1><p className="lead">{s.detail}</p>
        <Earlier review={review} />
      </div></div>
      <div className="score">
        <div><strong>{s.total ?? '–'}</strong><span className="qn-soft qn-small">{s.total === null ? 'no score yet' : 'out of 100'}</span></div>
        <div><div className="qn-bars">{s.methods.filter((m) => m.score !== null).map((m) => <Bar key={m.method} name={METHOD_NAMES[m.method]} value={m.score!} />)}</div>
          {unscored.length > 0 && <p className="qn-soft qn-small">Not scored yet: {unscored.join(', ')}.</p>}</div>
      </div>
      <div className="split">
        <div className="list">
          <section className="qn-group">
            <header><h2 className="qn-heading">{s.failed.length ? 'What to fix' : 'Nothing to fix'}</h2>{s.failed.length > 1 && <span>Worst first</span>}</header>
            {s.failed.length > 0 ? <ul className="qn-rows">{s.failed.map((c) => <Row key={c.id} c={c} title={c.finding?.title ?? c.title} note={place(c)} current={c.id === view.id} onPick={() => view.pick(c.id)} />)}</ul> : <p className="qn-soft">Every case that could be settled passed. <Link href={`/reviews/${review.id}/plan`}>See the test plan</Link> for the code behind each one.</p>}
          </section>
          {s.open.length > 0 && (
            <section className="qn-group">
              <header><h2 className="qn-heading">For you to run</h2>{s.openEssential > 0 && <span>{s.openEssential} essential</span>}</header>
              <ul className="qn-rows">{s.open.slice(0, 6).map((c) => <li key={c.id}><Link className="qn-row" href={`/reviews/${review.id}/plan#${c.id}`}><Tag kind="unsure" icon /><span>{c.title}</span><small>{areaName(review, c)}</small></Link></li>)}</ul>
              {s.open.length > 6 && <p><Link href={`/reviews/${review.id}/plan`}>All {s.open.length} in the test plan</Link></p>}
            </section>
          )}
          <section className="about">
            <p className="qn-soft qn-small">These results come from reading {commit ? <>commit <a href={`https://github.com/${label}/commit/${commit}`} target="_blank" rel="noreferrer"><code>{commit.slice(0, 7)}</code></a> of {label}</> : 'the code'}{review.cases.some((c) => c.manual) ? ', plus the cases you marked' : ''}. Nothing was run. Each quoted line was found in your files.{review.usage.output > 0 && ` ${review.model} read ${(review.usage.input + review.usage.cached).toLocaleString()} tokens and wrote ${review.usage.output.toLocaleString()}${costText(review.usage) ? `, which cost ${costText(review.usage)}` : ''}.`}</p>
            {review.source.kind !== 'sample' && !asking && (
              <div className="row">
                {review.source.kind === 'github' ? <button type="button" className="qn-btn secondary" onClick={again} disabled={busy}>{busy ? 'Importing' : 'Review it again'}</button> : <Link className="qn-btn secondary" href="/">Review a newer zip</Link>}
                <button type="button" className="qn-btn quiet" onClick={() => setAsking(true)}>Delete</button>
              </div>
            )}
            {asking && <div className="qn-note"><p>Delete this review and its copy of the code? This can’t be undone.</p><div className="row"><button type="button" className="qn-btn danger" onClick={remove} disabled={busy}>Delete review</button><button type="button" className="qn-btn quiet" onClick={() => setAsking(false)}>Keep it</button></div></div>}
            {problem && <p className="problem" role="alert">{problem}</p>}
          </section>
          <div className="qn-foot">
            <div><b>{s.blockers ? plural(s.blockers, 'blocker') : s.failed.length ? 'No blockers' : 'Nothing failed'}{s.failed.length > s.blockers ? `, ${s.failed.length - s.blockers} ${s.blockers ? 'more ' : ''}to fix` : !s.failed.length && s.open.length ? `, ${s.open.length} for you to run` : ''}</b><p>The file has every finding, with its source.</p></div>
            <a className="qn-btn primary" href={`/api/reviews/${review.id}/report`}><Icon name="save" />Download report</a>
          </div>
        </div>
        {current && <Side id={current.id} label={current.finding?.title ?? current.title} open={view.open} close={view.close}><FindingSheet key={current.id} review={review} c={current} /></Side>}
      </div>
    </Frame>
  );
}

function FindingSheet({ review, c }: { review: Review; c: TestCase }) {
  const f = c.finding;
  return (
    <>
      <div className="sheet-top"><Tag kind={severityOf(c)!} /><span className="qn-soft qn-small">{areaName(review, c)}, {METHOD_NAMES[c.method].toLowerCase()}</span></div>
      <h2 className="qn-heading">{f?.title ?? c.title}</h2>
      <p>{f ? f.what : 'You ran this and marked it as failed.'}</p>
      {c.citations.length > 0 && <Citations review={review} citations={c.citations} />}
      <div><h3 className="qn-label">{f ? 'See it yourself' : 'What should happen'}</h3><p>{f ? f.reproduce : c.expected}</p></div>
      {f && <div><h3 className="qn-label">How to fix it</h3><p>{f.fix}</p>{(f.before || f.after) && <><p className="qn-soft qn-small where">In <code>{f.path}{f.line ? `:${f.line}` : ''}</code></p><Change before={f.before} after={f.after} /></>}</div>}
      <div className="sheet-end"><div className="row"><CopyButton className="qn-btn secondary" label="Copy for your coding assistant" text={fixPrompt(c, review.source)} /><CopyButton className="qn-btn quiet" label="Copy as a ticket" text={`${f?.title ?? c.title}\n\n${findingText(c, review.source)}`} /></div>
        <Link href={`/reviews/${review.id}/plan#${c.id}`}>See the test behind it</Link></div>
    </>
  );
}
