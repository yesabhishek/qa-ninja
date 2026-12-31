'use client';
import { useState } from 'react';

export function CopyButton({ text, label = 'Copy', className = 'qn-btn quiet copy' }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState(label);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('Copied');
    } catch {
      setState('Couldn’t copy');
    }
    setTimeout(() => setState(label), 1600);
  };
  return <button type="button" className={className} onClick={copy} aria-live="polite">{state}</button>;
}

export function Code({ text }: { text: string }) {
  return <div className="qn-code"><pre tabIndex={0}>{text}</pre><CopyButton text={text} /></div>;
}

export function Change({ before, after }: { before: string | null; after: string | null }) {
  const rows = (text: string | null, sign: string) => text?.split('\n').map((l) => `${sign} ${l}`).join('\n');
  return (
    <div className="qn-code">
      <pre tabIndex={0}>
        {before && <span className="del">{rows(before, '-')}</span>}
        {after && <span className="add">{rows(after, '+')}</span>}
      </pre>
      {after && <CopyButton text={after} />}
    </div>
  );
}
