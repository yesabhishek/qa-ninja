'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { alertFor, costText, money, monthName, percentUsed, PRICES_CHECKED, WARN_AT, type Budget, type Run } from '@/lib/costs';
import { send, useLive } from './api';
import { Icon, Named } from './brand';
import { budgetChanged, useBudget, zone } from './budget';
import { Empty, Frame } from './frame';
import { More, type Status } from './guide';
import { PROVIDERS } from '@/lib/providers';
import { shortDate } from './reviews';

const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

function BudgetForm({ amount, onDone }: { amount: number | null; onDone: () => void }) {
  const [value, setValue] = useState(amount === null ? '' : String(amount));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (next: number | null) => {
    setBusy(true);
    setProblem(null);
    try {
      await send('/api/budget', 'PUT', { amount: next });
      budgetChanged();
      onDone();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const dollars = Number(value.replace(/[$,\s]/g, ''));
    // Not a number would be sent as null, and null removes the budget
    if (dollars > 0) void save(dollars);
    else setProblem('Enter an amount in dollars, such as 50.');
  };
  return (
    <form className="budget-form" onSubmit={submit}>
      <div className="qn-field"><label htmlFor="budget">Monthly budget in US dollars</label><input id="budget" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="50" autoComplete="off" required /></div>
      <button className="qn-btn primary" disabled={busy}>Save budget</button>
      {amount !== null && <><button type="button" className="qn-btn quiet" onClick={onDone}>Cancel</button><button type="button" className="qn-btn quiet" disabled={busy} onClick={() => save(null)}>Remove budget</button></>}
      <p className="qn-soft qn-small">You get a notice in the app at {WARN_AT}%, and again when it’s used up. Reviews aren’t stopped.</p>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </form>
  );
}

function ThisMonth({ budget }: { budget: Budget }) {
  const [editing, setEditing] = useState(false);
  const { amount, spent, partial } = budget;
  const used = percentUsed(budget);
  return (
    <section className="month part" aria-label="This month">
      <p className="spent"><strong>{money(spent)}</strong><span className="qn-soft">{partial && 'or a little more, '}spent in {monthName(budget.month, 'long')}{amount !== null && ` of a ${money(amount)} budget`}</span></p>
      {amount !== null && (
        <><div className={`qn-meter ${alertFor(budget) ?? ''}`} role="img" aria-label={`${used}% of the budget used`}><i style={{ width: `${Math.min(used, 100)}%` }} /><b style={{ left: `${WARN_AT}%` }} /></div>
          <div className="meter-foot"><p>{spent > amount ? `${money(spent - amount)} over budget` : `${money(amount - spent)} left`}<span className="qn-soft">, {used}% used</span></p>{!editing && <button type="button" className="qn-btn secondary" onClick={() => setEditing(true)}>Change budget</button>}</div></>
      )}
      {(amount === null || editing) && <BudgetForm key={String(amount)} amount={amount} onDone={() => setEditing(false)} />}
    </section>
  );
}

const runCost = (r: Run) => costText(r) ?? 'Not known';

function Spending({ runs, now }: { runs: Run[]; now: string }) {
  const months = [...new Set([now, ...runs.map((r) => r.month)])].sort().reverse();
  const [month, setMonth] = useState(now);
  const [project, setProject] = useState('');
  const inMonth = runs.filter((r) => !month || r.month === month);
  const projects = [...new Map(inMonth.map((r) => [r.project, r])).values()].sort((a, b) => a.name.localeCompare(b.name));
  // The chosen project may have nothing in the chosen month
  const chosen = projects.some((p) => p.project === project) ? project : '';
  const shown = inMonth.filter((r) => !chosen || r.project === chosen);
  const sum = (list: Run[], key: 'input' | 'cached' | 'output' | 'cost') => list.reduce((n, r) => n + r[key], 0);
  const groups = projects
    .map((p) => ({ ...p, runs: shown.filter((r) => r.project === p.project) }))
    .filter((g) => g.runs.length > 0)
    .sort((a, b) => sum(b.runs, 'cost') - sum(a.runs, 'cost'));
  const total = { cost: sum(shown, 'cost'), partial: shown.some((r) => r.partial) };
  const unpriced = [...new Set(shown.flatMap((r) => r.unpriced))];
  return (
    <section className="part">
      <h2 className="qn-heading">Where it went</h2>
      <div className="filters">
        <div className="qn-field"><label htmlFor="month">Month</label><select id="month" value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}<option value="">All months</option></select></div>
        <div className="qn-field"><label htmlFor="project">Project</label><select id="project" value={chosen} onChange={(e) => setProject(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p.project} value={p.project}>{p.label}</option>)}</select></div>
      </div>
      {shown.length === 0 ? <p className="qn-soft">No reviews {month ? `in ${monthName(month)}` : 'yet'}.</p> : (
        <>
          <dl className="qn-facts">
            <div><dt>Total</dt><dd><b>{costText(total) ?? 'Not known'}</b> for {plural(new Set(shown.map((r) => r.review)).size, 'review')}</dd></div>
            <div><dt>Tokens read</dt><dd>{(sum(shown, 'input') + sum(shown, 'cached')).toLocaleString()}<span className="qn-soft">, {sum(shown, 'cached').toLocaleString()} of them from the cache at a lower price</span></dd></div>
            <div><dt>Tokens written</dt><dd>{sum(shown, 'output').toLocaleString()}</dd></div>
          </dl>
          {unpriced.length > 0 && <p className="qn-note">We don’t know the price of {unpriced.join(', ')}, so its cost isn’t in these totals or in your budget.</p>}
          <div className="projects">
            {groups.map((g) => (
              <details className="qn-project" key={g.project + month + chosen} open={groups.length === 1 || undefined}>
                <summary><Icon name="right" /><span>{g.name}<small>{g.label}</small></span><small>{plural(g.runs.length, 'review')}</small><b>{costText({ cost: sum(g.runs, 'cost'), partial: g.runs.some((r) => r.partial) }) ?? 'Not known'}</b></summary>
                <ul className="qn-rows">
                  {g.runs.map((r) => {
                    const inside = <><span>{shortDate(r.at)}{r.deleted && <span className="qn-soft">, deleted</span>}</span><small>{(r.input + r.cached + r.output).toLocaleString()} tokens</small><small className="cost">{runCost(r)}</small></>;
                    return <li key={r.month + r.review}>{r.deleted ? <div className="qn-row plain">{inside}</div> : <Link className="qn-row plain" href={`/reviews/${r.review}/report`}>{inside}</Link>}</li>;
                  })}
                </ul>
              </details>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

export function Costs() {
  const { data: budget, error } = useBudget();
  const { data: runs, error: runsError } = useLive<Run[]>(`/api/usage?${zone()}`, () => (budget?.running ? 5000 : null));
  const { data: status } = useLive<Status>('/api/status');
  const { name, billing } = PROVIDERS[status?.provider ?? 'anthropic'];
  const problem = error ?? runsError;
  return (
    <Frame alerts={false}>
      {!budget || !runs ? (problem ? <Empty title={problem} /> : <p className="qn-soft" role="status">Adding it up</p>) : (
        <>
          <h1 className="qn-title">What have reviews cost?</h1>
          <ThisMonth budget={budget} />
          <Spending runs={runs} now={budget.month} />
          <section className="part">
            <h2 className="qn-heading">Good to know</h2>
            <More title="How the cost is worked out">
              <p>Every answer comes with the number of tokens it used. We multiply them by the list prices of <Named logo="anthropic"><a href={PROVIDERS.anthropic.prices} target="_blank" rel="noreferrer">Anthropic</a></Named> and <Named logo="openai"><a href={PROVIDERS.openai.prices} target="_blank" rel="noreferrer">OpenAI</a></Named>, as they were on {PRICES_CHECKED}. Taxes and discounts aren’t included, so your invoice can differ.</p>
              <p><Named logo="microsoft">Microsoft</Named> and <Named logo="amazon">Amazon</Named> charge the same for their global routes. Amazon’s regional ones cost 10% more, and that’s counted. Microsoft doesn’t say which kind a deployment is, so a regional one there costs about 10% more than shown.</p>
              <p>If you stop a review, the last requests are cut off before their full use is reported. Those say “at least”.</p>
              <p>Deleting a review doesn’t take its cost off the month.</p>
            </More>
            <More title="How much credit is left on my account">
              <p>QA Ninja can’t see that. It only knows what its own reviews used. Your <Named logo={status?.provider ?? 'anthropic'}>{name}</Named> balance or bill is in the <a href={billing.url} target="_blank" rel="noreferrer">{billing.name}</a>.</p>
            </More>
          </section>
        </>
      )}
    </Frame>
  );
}
