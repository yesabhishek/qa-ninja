'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { costText } from '@/lib/costs';
import { VERDICTS } from '@/lib/markdown';
import { byProject, filterReviews, NO_FILTERS, readFilters, type Filters, type Project } from '@/lib/projects';
import type { ReviewSummary } from '@/lib/types';
import { useLive } from './api';
import { Icon, Tag } from './brand';
import { Empty, Frame } from './frame';

const AT_ONCE = 10;
const plural = (n: number, one: string) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

export const shortDate = (iso: string) => {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `Today, ${time}`;
  return `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}, ${time}`;
};
export const outcome = (r: ReviewSummary) => (r.status === 'running' ? 'Reviewing now' : r.status === 'stopped' ? 'Stopped' : r.score === null ? VERDICTS[r.verdict!] : `${VERDICTS[r.verdict!]}, ${r.score}`);
export const projectHref = (project: string) => `/reviews?project=${encodeURIComponent(project)}`;

export const useReviews = (on = true) => useLive<ReviewSummary[]>(on ? '/api/reviews' : null, (list) => (list?.some((r) => r.status === 'running') ? 4000 : null));

/** The latest report of each project, for the import page. */
export function RecentProjects({ projects }: { projects: Project[] }) {
  return (
    <ul className="qn-rows">
      {projects.map(({ key, name, label, reviews: [r] }) => (
        <li key={key}><Link className="qn-row" href={`/reviews/${r.id}/report`}><Tag kind={r.verdict ?? 'waiting'} icon /><span>{name}<small>{label}</small></span><small>{outcome(r)}</small></Link></li>
      ))}
    </ul>
  );
}

function ProjectRow({ project, open }: { project: Project; open: boolean }) {
  const [all, setAll] = useState(false);
  const { name, label, reviews } = project;
  const shown = all ? reviews : reviews.slice(0, AT_ONCE);
  return (
    <details className="qn-project" open={open || undefined}>
      <summary><Icon name="right" /><Tag kind={reviews[0].verdict ?? 'waiting'} icon /><span>{name}<small>{label}</small></span><small>{outcome(reviews[0])}</small><small className="count">{plural(reviews.length, 'review')}</small></summary>
      <ul className="qn-rows">
        {shown.map((r) => (
          <li key={r.id}><Link className="qn-row" href={`/reviews/${r.id}/report`}><Tag kind={r.verdict ?? 'waiting'} icon /><span>{shortDate(r.createdAt)}</span><small>{outcome(r)}</small><small className="cost">{costText(r.usage) ?? ''}</small></Link></li>
        ))}
      </ul>
      {shown.length < reviews.length && <button type="button" className="qn-btn quiet" onClick={() => setAll(true)}>Show all {reviews.length}</button>}
    </details>
  );
}

export function AllReviews() {
  const { data, error } = useReviews();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pages, setPages] = useState(1);
  // Kept in the address, so coming back from a report finds the same list
  useEffect(() => setFilters(readFilters(window.location.search)), []);
  const apply = (next: Filters) => {
    setFilters(next);
    setPages(1);
    const query = new URLSearchParams(Object.entries(next).filter(([, v]) => v)).toString();
    window.history.replaceState(null, '', query ? `/reviews?${query}` : '/reviews');
  };
  const select = (key: keyof Filters, label: string, options: [string, string][]) => (
    <div className="qn-field"><label htmlFor={key}>{label}</label><select id={key} value={filters[key]} onChange={(e) => apply({ ...filters, [key]: e.target.value })}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></div>
  );
  if (error || !data || data.length === 0)
    return (
      <Frame>
        {error ? <Empty title={error} /> : !data ? <p className="qn-soft" role="status">Opening your reviews</p> : <Empty title="No reviews yet"><p className="qn-soft">Each project you review is listed here, with its verdict and every earlier report.</p><Link className="qn-btn primary" href="/">Review a project</Link></Empty>}
      </Frame>
    );
  const everyProject = byProject(data).sort((a, b) => a.name.localeCompare(b.name));
  const matching = filterReviews(data, filters);
  const projects = byProject(matching);
  const filtered = Boolean(filters.project || filters.verdict || filters.time);
  return (
    <Frame>
      <h1 className="qn-title">Your reviews</h1>
      <div className="filters three part">
        {select('project', 'Project', [['', 'All projects'], ...everyProject.map((p): [string, string] => [p.key, p.label])])}
        {select('verdict', 'Verdict', [['', 'Any verdict'], ['ship', VERDICTS.ship], ['fix', VERDICTS.fix], ['hold', VERDICTS.hold], ['unfinished', 'Not finished']])}
        {select('time', 'When', [['', 'Any time'], ['week', 'Last 7 days'], ['month', 'Last 30 days'], ['quarter', 'Last 90 days']])}
      </div>
      <div className="found"><p className="qn-soft qn-small" role="status">{matching.length === 0 ? 'No reviews match.' : `${plural(matching.length, 'review')} in ${plural(projects.length, 'project')}`}</p>{filtered && <button type="button" className="qn-btn quiet" onClick={() => apply(NO_FILTERS)}>Clear filters</button>}</div>
      <div className="projects">
        {projects.slice(0, pages * AT_ONCE).map((p) => <ProjectRow key={`${p.key} ${projects.length === 1}`} project={p} open={projects.length === 1} />)}
      </div>
      {projects.length > pages * AT_ONCE && <button type="button" className="qn-btn secondary after" onClick={() => setPages(pages + 1)}>Show more projects</button>}
    </Frame>
  );
}
