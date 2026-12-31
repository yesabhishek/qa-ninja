'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { githubUrl, lineRange, placeOf } from '@/lib/markdown';
import type { Citation, Review } from '@/lib/types';
import { useLive } from './api';
import { Icon } from './brand';
import { CopyButton } from './copy';
import { Empty, Frame } from './frame';

/** Code with its real line numbers. Cited lines are marked with a bar and a tint. */
function Lines({ text, from, start, end }: { text: string; from: number; start: number; end: number }) {
  const lines = text.split('\n');
  return (
    <pre tabIndex={0} style={{ '--digits': String(from + lines.length).length } as React.CSSProperties}>
      {lines.map((l, i) => {
        const n = from + i;
        const hit = n >= start && n <= end;
        return <span key={n} className={hit ? 'ln hit' : 'ln'} data-first={n === start || undefined}><i>{n}</i>{l || ' '}{'\n'}</span>;
      })}
    </pre>
  );
}

export function Citations({ review, citations }: { review: Pick<Review, 'id' | 'source'>; citations: Citation[] }) {
  return (
    <div>
      <h3 className="qn-from">From your code</h3>
      <ol className="cites">
        {citations.map((c) => {
          const url = githubUrl(review.source, c);
          const place = <code>{placeOf(c)}</code>;
          return (
            <li key={placeOf(c)}>
              <p>{c.note}</p>
              <div className="qn-code numbered"><Lines text={c.code} from={c.from} start={c.start} end={c.end} /></div>
              <div className="cite-foot qn-small">
                {review.source.kind === 'sample' ? place : <Link href={`/reviews/${review.id}/source?path=${encodeURIComponent(c.path)}&lines=${lineRange(c)}`}>{place}</Link>}
                {url && <a href={url} target="_blank" rel="noreferrer">Open on GitHub</a>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function SourceFile({ id, path, start, end }: { id: string; path: string; start: number; end: number }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const { data, error } = useLive<{ path: string; text: string }>(`/api/reviews/${encodeURIComponent(id)}/source?path=${encodeURIComponent(path)}`);
  useEffect(() => {
    if (data) box.current?.querySelector('[data-first]')?.scrollIntoView({ block: 'center' });
  }, [data]);
  if (error) return <Frame><Empty title={error}><Link className="qn-btn primary" href={`/reviews/${id}/report`}>Back to the report</Link></Empty></Frame>;
  if (!data) return <Frame><p className="qn-soft" role="status">Opening the file</p></Frame>;
  return (
    <Frame wide>
      <button type="button" className="qn-btn quiet out" onClick={() => (history.length > 1 ? router.back() : router.push(`/reviews/${id}/report`))}><Icon name="back" />Back</button>
      <div className="path"><h1><code>{data.path}</code></h1><CopyButton className="qn-btn quiet" label="Copy location" text={`${data.path}${start ? `:${start}` : ''}`} /></div>
      <p className="qn-soft">{start ? `${end > start ? `Lines ${start} to ${end} are` : `Line ${start} is`} marked. ` : ''}This is the file as it was when the review read it.</p>
      <div className="qn-sheet whole" ref={box}><div className="qn-code numbered"><Lines text={data.text} from={1} start={start} end={end} /></div></div>
    </Frame>
  );
}
