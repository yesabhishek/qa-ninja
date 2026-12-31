'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { alertFor, money, monthName, percentUsed, type Budget } from '@/lib/costs';
import { useLive } from './api';

const CHANGED = 'qa-ninja-budget';
const SEEN = 'qa-ninja-budget-seen';
export const zone = () => `zone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '')}`;
/** Tells every part of the page that shows the budget to load it again. */
export const budgetChanged = () => window.dispatchEvent(new Event(CHANGED));

/** Stays current while a review is spending, so the warning arrives during it and not after. */
export function useBudget(on = true) {
  const live = useLive<Budget>(on ? `/api/budget?${zone()}` : null, (b) => (b?.running ? 5000 : 30_000));
  const { reload } = live;
  useEffect(() => {
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);
  return live;
}

/** Shows at 80% and again at 100%. Closing it lasts for that level, that month and that budget. */
export function BudgetAlert({ budget }: { budget: Budget }) {
  const level = alertFor(budget);
  const key = `${budget.month} ${level} ${budget.amount}`;
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    try {
      setSeen(localStorage.getItem(SEEN));
    } catch {
      /* Private windows can refuse storage. Then the alert simply comes back. */
    }
  }, []);
  if (!level || seen === key) return null;
  const close = () => {
    setSeen(key);
    try {
      localStorage.setItem(SEEN, key);
    } catch {
      /* As above */
    }
  };
  const month = monthName(budget.month, 'long');
  const spent = `${budget.partial ? 'at least ' : ''}${money(budget.spent)}`;
  return (
    <div className={`qn-alert ${level}`} role="status">
      <p><b>{level === 'over' ? `You’ve gone past your ${month} budget.` : `You’ve used ${percentUsed(budget)}% of your ${month} budget.`}</b> {level === 'over' ? `You’ve spent ${spent} of ${money(budget.amount!)}. Reviews still run if you start them.` : `That’s ${spent} of ${money(budget.amount!)}.`}</p>
      <div className="row"><Link className="qn-btn quiet" href="/costs">See costs</Link><button type="button" className="qn-btn quiet" onClick={close}>Dismiss</button></div>
    </div>
  );
}
