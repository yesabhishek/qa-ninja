'use client';
import Link from 'next/link';
import type { ReviewSummary } from '@/lib/types';
import { useLive } from './api';
import { Tag } from './brand';
import { Empty, Frame } from './frame';

const when = (iso: string) => {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString() ? `Today, ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
};

export const useReviews = () => useLive<ReviewSummary[]>('/api/reviews', (list) => (list?.some((r) => r.status === 'running') ? 4000 : null));

export function ReviewList({ reviews }: { reviews: ReviewSummary[] }) {
  return (
    <ul className="qn-rows">
      {reviews.map((r) => (
        <li key={r.id}><Link className="qn-row" href={`/reviews/${r.id}/report`}>
          <Tag kind={r.verdict ?? 'waiting'} icon /><span>{r.name}<small>{r.label}</small></span>
          <small>{r.status === 'running' ? 'Reviewing now' : r.status === 'stopped' ? 'Stopped' : { ship: 'Ship it', fix: 'Fix first', hold: 'Hold' }[r.verdict!]}, {when(r.createdAt).replace('Today', 'today')}</small>
        </Link></li>
      ))}
    </ul>
  );
}

export function AllReviews() {
  const { data, error } = useReviews();
  return (
    <Frame>
      {error ? <Empty title={error} /> : !data ? <p className="qn-soft" role="status">Opening your reviews</p> : data.length === 0 ? (
        <Empty title="No reviews yet"><p className="qn-soft">Each project you review is listed here, with its verdict.</p><Link className="qn-btn primary" href="/">Review a project</Link></Empty>
      ) : <><h1 className="qn-title">Your reviews</h1><section className="part"><ReviewList reviews={data} /></section></>}
    </Frame>
  );
}
