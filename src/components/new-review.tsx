'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type DragEvent, type FormEvent } from 'react';
import type { Repo } from '@/lib/github';
import { call, send, useLive } from './api';
import { GitHubLogo, Icon, Mark } from './brand';
import { Frame } from './frame';
import { ReviewList, useReviews } from './reviews';

interface Status { hasKey: boolean; model: string; github: boolean }

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days < 1 ? 'pushed today' : days === 1 ? 'pushed yesterday' : days < 30 ? `pushed ${days} days ago` : `pushed ${new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
};

export function NewReview() {
  const router = useRouter();
  const { data: status } = useLive<Status>('/api/status');
  const { data: repos, error: reposError } = useLive<Repo[]>('/api/repos');
  const { data: reviews } = useReviews();
  const [from, setFrom] = useState<'github' | 'zip'>('github');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [search, setSearch] = useState('');
  const [link, setLink] = useState('');
  const [branch, setBranch] = useState('');

  const begin = async (label: string, request: () => Promise<{ id: string }>) => {
    if (busy) return;
    setBusy(label);
    setError(null);
    try {
      router.push(`/reviews/${(await request()).id}/report`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };
  const fromZip = (file: File | undefined) => {
    if (!file) return;
    const body = new FormData();
    body.set('zip', file);
    void begin(file.name, () => call('/api/reviews', { method: 'POST', body }));
  };
  const fromRepo = (repo: string, ref?: string) => begin(repo, () => send('/api/reviews', 'POST', { repo, branch: ref || null }));
  const drag = (e: DragEvent) => {
    e.preventDefault();
    setOver(e.type === 'dragover');
    if (e.type === 'drop') fromZip(e.dataTransfer.files[0]);
  };
  const shown = repos?.filter((r) => r.name.toLowerCase().includes(search.toLowerCase())).slice(0, 8);

  const pick = (next: 'github' | 'zip') => {
    setFrom(next);
    setError(null);
  };

  return (
    <Frame step={0}>
      <h1 className="qn-title">Is it ready for production?</h1>
      <p className="lead">Choose a project. We read the code, write the test plan and give you a verdict. Nothing in it is changed or run.</p>
      {status && !status.hasKey && (
        <div className="qn-note part"><p><b>One thing to add first.</b> QA Ninja needs a model key to read your projects.</p><div className="row"><Link className="qn-btn secondary" href="/setup">Set it up</Link><Link className="qn-btn quiet" href="/reviews/sample/report">See a sample report</Link></div></div>
      )}
      <div className="qn-tiles part" role="group" aria-label="Where the project is">
        <button type="button" className="qn-tile" aria-pressed={from === 'github'} onClick={() => pick('github')} disabled={busy !== null}><GitHubLogo />From GitHub</button>
        <button type="button" className="qn-tile" aria-pressed={from === 'zip'} onClick={() => pick('zip')} disabled={busy !== null}><Icon name="zip" />From a zip file</button>
      </div>
      {from === 'github' ? (
        <section className="stack" aria-label="From GitHub">
          <form className="link" onSubmit={(e: FormEvent) => { e.preventDefault(); void fromRepo(link, branch); }}>
            <div className="qn-field"><label htmlFor="repo">Repository link</label><input id="repo" value={link} onChange={(e) => setLink(e.target.value)} placeholder="github.com/owner/repository" required autoComplete="off" spellCheck={false} /></div>
            <div className="qn-field"><label htmlFor="branch">Branch</label><input id="branch" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Main branch" autoComplete="off" spellCheck={false} /></div>
            <button className="qn-btn primary" disabled={busy !== null}>{busy === link && link ? 'Importing' : 'Start the review'}</button>
          </form>
          {status && !status.github && <p className="qn-soft qn-small">Public repositories work as they are. To list yours and open private ones, <Link href="/setup">connect GitHub</Link>.</p>}
          {reposError && <p className="problem" role="alert">{reposError}</p>}
          {shown && repos!.length > 0 && (
            <div>
              <div className="qn-field"><label htmlFor="search">Or pick one of yours</label><input id="search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" /></div>
              <ul className="qn-rows repos">
                {shown.map((r) => <li key={r.name}><button type="button" className="qn-row" disabled={busy !== null} onClick={() => fromRepo(r.name)}><GitHubLogo /><span>{r.name}</span><small>{busy === r.name ? 'Importing' : [r.language, r.private && 'private', ago(r.pushedAt)].filter(Boolean).join(', ')}</small></button></li>)}
              </ul>
              {shown.length === 0 && <p className="qn-soft qn-small">No repository matches “{search}”.</p>}
            </div>
          )}
        </section>
      ) : (
        <section className="stack" aria-label="From a zip file">
          <label className={`qn-drop${over ? ' over' : ''}`} onDragOver={drag} onDragLeave={drag} onDrop={drag}>
            <input type="file" accept=".zip" disabled={busy !== null} onChange={(e) => { fromZip(e.target.files?.[0]); e.target.value = ''; }} />
            <Mark mood={busy ? 'scan' : 'open'} size={56} />
            <span className="qn-label">{busy ? `Importing ${busy}` : 'Drop a .zip of your project'}</span>
            {!busy && <span className="qn-btn secondary">Choose a file</span>}
          </label>
        </section>
      )}
      {error && <p className="problem" role="alert">{error}</p>}
      <p className="qn-soft qn-small after">Dependencies, build output and files that may hold secrets, such as <code>.env</code>, are left out. The rest of the code goes to {status?.hasKey ? status.model : 'the model you choose'}.</p>
      {reviews && reviews.length > 0 && (
        <section className="part">
          <h2 className="qn-heading">Recent reviews</h2>
          <ReviewList reviews={reviews.slice(0, 5)} />
          {reviews.length > 5 && <p><Link href="/reviews">All {reviews.length} reviews</Link></p>}
        </section>
      )}
    </Frame>
  );
}
