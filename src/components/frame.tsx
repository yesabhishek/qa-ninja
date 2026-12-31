'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { percentUsed, type Budget } from '@/lib/costs';
import { Mark, Stroke, Tick } from './brand';
import { BudgetAlert, useBudget } from './budget';

const STEPS = ['Import', 'Test plan', 'Report'];
const THEMES = [['light', 'Light'], ['dark', 'Dark'], ['', 'Auto']] as const;

const LINKS = [['/', 'New review'], ['/reviews', 'Your reviews'], ['/costs', 'Costs and budget'], ['/reviews/sample/report', 'Sample report'], ['/setup', 'Setup']] as const;

function Menu({ bare, budget }: { bare: boolean; budget: Budget | null }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    setTheme(document.documentElement.dataset.theme ?? '');
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const choose = (value: string) => {
    setTheme(value);
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
    try {
      if (value) localStorage.setItem('qa-ninja-theme', value);
      else localStorage.removeItem('qa-ninja-theme');
    } catch {
      /* Private windows can refuse storage. The choice then lasts until the page closes. */
    }
  };
  return (
    <div className="qn-menu" ref={box}>
      <button type="button" className="qn-btn quiet" aria-expanded={open} ref={button} onClick={() => setOpen(!open)}>Menu</button>
      {open && (
        <div className="qn-pop">
          {!bare && LINKS.map(([href, name]) => <Link key={href} href={href} onClick={() => setOpen(false)}>{name}{href === '/costs' && budget?.amount && <small>{percentUsed(budget)}% used</small>}</Link>)}
          <div><span id="theme">Theme</span><div className="qn-seg" role="group" aria-labelledby="theme">{THEMES.map(([value, name]) => <button key={name} type="button" aria-pressed={theme === value} onClick={() => choose(value)}>{name}</button>)}</div></div>
        </div>
      )}
    </div>
  );
}

/** The page around every screen: the logo, where you are, and a quiet menu. `bare` leaves only the theme in the menu, for before setup is finished, and `alerts` is off where the budget is already on the page. */
export function Frame({ step, hrefs = [], wide = false, bare = false, alerts = true, children }: { step?: number; hrefs?: (string | null)[]; wide?: boolean; bare?: boolean; alerts?: boolean; children: ReactNode }) {
  const { data: budget } = useBudget(!bare);
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="qn-top">
        <Link className="qn-logo" href="/" aria-label="QA Ninja, new review"><Mark size={32} /><span>QA Ninja</span></Link>
        {step === undefined ? <span /> : (
          <nav className="qn-path" aria-label="Steps">
            {STEPS.map((name, i) => {
              const inside = <>{i < step && <Tick />}{name}{i === step && <Stroke />}</>;
              const href = hrefs[i];
              return i !== step && href ? <Link key={name} href={href}>{inside}</Link> : <span key={name} aria-current={i === step ? 'step' : undefined}>{inside}</span>;
            })}
          </nav>
        )}
        <Menu bare={bare} budget={budget} />
      </header>
      {budget && alerts && <BudgetAlert budget={budget} />}
      <main id="main" className={wide ? 'wide' : 'column'}>{children}</main>
    </>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="qn-empty"><Mark mood="sleep" size={72} /><h1 className="qn-title">{title}</h1>{children ?? <Link className="qn-btn primary" href="/">New review</Link>}</div>;
}
