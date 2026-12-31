import type { Review, ReviewSummary, Verdict } from './types';

/** Reviews with the same key are of the same project: one repository, or zips with the same name. */
export function projectOf(source: Pick<Review['source'], 'kind' | 'label'>): string {
  if (source.kind === 'github') return source.label.toLowerCase();
  // Browsers save a second download as "shop (1).zip"
  return source.label.toLowerCase().replace(/\.zip$/, '').replace(/ ?\(\d+\)$/, '').concat('.zip');
}

export interface Project {
  key: string;
  name: string;
  label: string;
  /** Newest first */
  reviews: ReviewSummary[];
}

/** Expects reviews newest first. Projects keep that order. */
export function byProject(reviews: ReviewSummary[]): Project[] {
  const out = new Map<string, Project>();
  for (const r of reviews) {
    const found = out.get(r.project);
    if (found) found.reviews.push(r);
    else out.set(r.project, { key: r.project, name: r.name, label: r.label, reviews: [r] });
  }
  return [...out.values()];
}

export const VERDICT_FILTERS = ['ship', 'fix', 'hold', 'unfinished'] as const;
export const TIME_FILTERS = { week: 7, month: 30, quarter: 90 } as const;
export interface Filters {
  project: string;
  verdict: '' | Verdict | 'unfinished';
  time: '' | keyof typeof TIME_FILTERS;
}
export const NO_FILTERS: Filters = { project: '', verdict: '', time: '' };

export function readFilters(search: string): Filters {
  const q = new URLSearchParams(search);
  const verdict = q.get('verdict') ?? '';
  const time = q.get('time') ?? '';
  return {
    project: q.get('project') ?? '',
    verdict: (VERDICT_FILTERS as readonly string[]).includes(verdict) ? (verdict as Filters['verdict']) : '',
    time: Object.hasOwn(TIME_FILTERS, time) ? (time as Filters['time']) : '',
  };
}

export const filterReviews = (reviews: ReviewSummary[], f: Filters, now = Date.now()) =>
  reviews.filter(
    (r) =>
      (!f.project || r.project === f.project) &&
      (!f.verdict || (f.verdict === 'unfinished' ? r.verdict === null : r.verdict === f.verdict)) &&
      (!f.time || now - Date.parse(r.createdAt) <= TIME_FILTERS[f.time] * 86_400_000),
  );
