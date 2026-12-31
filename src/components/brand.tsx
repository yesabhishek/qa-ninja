import type { ReactNode } from 'react';
import { SEVERITY_NAMES, VERDICTS } from '@/lib/markdown';
import type { Severity, Verdict } from '@/lib/types';

/* The mark, the stamps and the small status pieces. Drawn from DESIGN.md. */

export type Mood = 'open' | 'scan' | Verdict | 'sleep';
const EYES = [22.5, 37.5];
const KNOT = 'M41 43c6 4 13 5 21 3-2 5-6 8-10 9 2 3 3 7 2 10-7-3-13-9-15-17z';

const lids = (d: (x: number) => string, cls: string) => EYES.map((x) => <path key={x} className={cls} d={d(x)} />);
const oval = EYES.map((x) => <ellipse key={x} className="eye" cx={x} cy="30" rx="3.1" ry="4.7" />);
const eyes: Record<Mood, ReactNode> = {
  open: oval,
  scan: oval,
  ship: lids((x) => `M${x - 4} 32c1.4-4.4 6.6-4.4 8 0`, 'lid'),
  fix: lids((x) => `M${x - 4.6} 28.4h9.2a4.6 4.6 0 0 1-9.2 0z`, 'eye'),
  hold: <path className="eye" d="M17 26.6l10.4 3.6a5.2 5.2 0 0 1-10.4-3.6zM43 26.6l-10.4 3.6a5.2 5.2 0 0 0 10.4-3.6z" />,
  sleep: lids((x) => `M${x - 4} 30c1.4 3 6.6 3 8 0`, 'lid'),
};

export function Mark({ mood = 'open', size }: { mood?: Mood; size: number }) {
  return (
    <svg className={`qn-mark${mood === 'scan' ? ' scan' : ''}`} width={size} height={size} viewBox="0 0 66 66" aria-hidden="true">
      <circle className="head" cx="30" cy="30" r="25" />
      <path className="knot" d={KNOT} />
      <rect className="slit" x="10" y="21" width="40" height="18" rx="9" />
      <g className="eyes">{eyes[mood]}</g>
    </svg>
  );
}

const shapes: Record<Verdict, ReactNode> = {
  ship: <><circle className="seal" cx="60" cy="60" r="56" /><circle className="ring" cx="60" cy="60" r="49" /></>,
  fix: <><rect className="seal" x="5" y="5" width="110" height="110" rx="16" /><rect className="ring" x="12" y="12" width="96" height="96" rx="10" /></>,
  hold: <><path className="seal" d="M37 4h46l33 33v46l-33 33H37L4 83V37z" /><path className="ring" d="M40 12h40l28 28v40l-28 28H40L12 80V40z" /></>,
};
const SPECKS = [[22, 30, 1.6], [96, 26, 1.1], [84, 97, 1.8], [31, 91, 1.2], [104, 68, 1.5], [15, 62, 1], [62, 17, 1.2], [70, 88, 0.9], [48, 34, 0.8], [90, 44, 0.8]];

export function Stamp({ verdict }: { verdict: Verdict }) {
  const words = VERDICTS[verdict].split(' ');
  return (
    <svg className={`qn-stamp ${verdict}`} viewBox="0 0 120 120" role="img" aria-label={`Verdict: ${VERDICTS[verdict]}`}>
      {shapes[verdict]}
      {SPECKS.map(([x, y, r]) => <circle key={`${x}-${y}`} className="speck" cx={x} cy={y} r={r} />)}
      {words.map((w, i) => <text key={w} x="60" y={words.length > 1 ? 54 + i * 33 : 71}>{w}</text>)}
    </svg>
  );
}

const oct = <path d="M3.5 0h5L12 3.5v5L8.5 12h-5L0 8.5v-5z" />;
const TAGS = {
  blocker: [SEVERITY_NAMES.blocker, oct],
  high: [SEVERITY_NAMES.high, <path key="s" d="M6 .5L12 11.5H0z" />],
  minor: [SEVERITY_NAMES.minor, <rect key="s" y="4" width="12" height="4" rx="1" />],
  passed: ['Passed', <path key="s" d="M1.6 5L0 6.7l4 4L12 2.8 10.4 1.2 4 7.5z" />],
  unsure: ['Needs a person', <circle key="s" cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.6 1.9" />],
  waiting: ['Not checked yet', <circle key="s" cx="6" cy="6" r="2" />],
  ship: [VERDICTS.ship, <circle key="s" cx="6" cy="6" r="6" />],
  fix: [VERDICTS.fix, <rect key="s" x=".5" y=".5" width="11" height="11" rx="2.5" />],
  hold: [VERDICTS.hold, oct],
} satisfies Record<string, [string, ReactNode]>;
export type TagKind = keyof typeof TAGS;
export const tagName = (kind: TagKind) => TAGS[kind][0] as string;

/** `icon` shows only the shape, for rows that spell the word out at the other end. */
export function Tag({ kind, icon = false }: { kind: TagKind; icon?: boolean }) {
  return <span className={`qn-tag ${kind}${icon ? ' icon' : ''}`}><svg viewBox="0 0 12 12" aria-hidden="true">{TAGS[kind][1]}</svg>{!icon && TAGS[kind][0]}</span>;
}

export function Bar({ name, value }: { name: string; value: number }) {
  return <div className={`qn-bar${value < 70 ? ' low' : ''}`}><span>{name}</span><b>{value}</b><i style={{ '--v': `${value}%` } as React.CSSProperties} /></div>;
}

/* Brush marks: one stroke, thick to thin, like a drawn blade */
export const Stroke = () => <svg className="qn-stroke" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5.6C24 2.2 62 .8 100 1.6 70 3 34 4.6 4 7.8z" /></svg>;
export const Tick = () => <svg className="qn-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2 12.4c1.7-.9 2.9-.3 4.6 3C11 10.6 15.5 6.2 21.6 3.2 16.6 8.4 12.4 14 9.2 20.6c-.7 1.2-2 1.1-2.6 0-1.1-2.9-2.2-5.3-3.4-8.2z" /></svg>;
export const Todo = () => <svg viewBox="0 0 22 22" aria-hidden="true"><circle className="qn-todo" cx="11" cy="11" r="8.5" /></svg>;

const ICONS = {
  right: 'M9 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  next: 'M5 12h14M13 6l6 6-6 6',
  save: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  zip: 'M5 4h9l5 5v11H5zM14 4v5h5M12 17v-5M9.5 14.5L12 12l2.5 2.5',
};
export function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[name]} /></svg>;
}
export const GitHubLogo = () => <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" /></svg>;
