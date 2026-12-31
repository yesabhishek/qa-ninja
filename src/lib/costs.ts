/* Prices and budget sums. No server code here, so the screens can use it too. */

/** Anthropic's list prices in US dollars per million tokens. Check them at https://platform.claude.com/docs/en/about-claude/pricing */
export const PRICES_CHECKED = '31 December 2026';

/** [new input, written to the 5-minute cache, read from the cache, output] */
type Price = [number, number, number, number];
const PRICES: Record<string, Price> = {
  'claude-fable-5-2': [8, 10, 0.2, 40],
  'claude-fable-5-1': [10, 12.5, 0.25, 50],
  'claude-fable-5': [10, 12.5, 1, 50],
  'claude-mythos-5-2': [8, 10, 0.2, 40],
  'claude-mythos-5-1': [10, 12.5, 0.25, 50],
  'claude-mythos-5': [10, 12.5, 1, 50],
  'claude-opus-5-6': [4, 5, 0.2, 20],
  'claude-opus-5-5': [4, 5, 0.2, 20],
  'claude-opus-5': [5, 6.25, 0.5, 25],
  'claude-opus-4-8': [5, 6.25, 0.5, 25],
  'claude-opus-4-7': [5, 6.25, 0.5, 25],
  'claude-opus-4-6': [5, 6.25, 0.5, 25],
  'claude-opus-4-5': [5, 6.25, 0.5, 25],
  'claude-sonnet-5-6': [2, 2.5, 0.1, 10],
  'claude-sonnet-5-5': [2, 2.5, 0.1, 10],
  'claude-sonnet-5': [2, 2.5, 0.2, 10],
  'claude-sonnet-4-6': [3, 3.75, 0.3, 15],
  'claude-haiku-5-5': [0.1, 0.125, 0.01, 0.5],
  'claude-haiku-4-5': [1, 1.25, 0.1, 5],
};
/** Haiku 5.5 costs more for the whole request once its prompt passes 100,000 tokens. */
const LONG_PROMPT: Record<string, Price> = { 'claude-haiku-5-5': [0.5, 0.625, 0.05, 2.5] };

export interface Tokens {
  /** New input, not from or to the cache */
  input: number;
  written: number;
  cached: number;
  output: number;
}

/** What one request cost in dollars, or null for a model with no known price. */
export function costOf(model: string, t: Tokens): number | null {
  const id = model.replace(/-\d{8}$/, '');
  const price = (t.input + t.written + t.cached > 100_000 && LONG_PROMPT[id]) || PRICES[id];
  if (!price) return null;
  return (t.input * price[0] + t.written * price[1] + t.cached * price[2] + t.output * price[3]) / 1_000_000;
}

/** One request to a model, as kept in data/usage.jsonl. */
export interface Charge extends Tokens {
  model: string;
  /** null when the model has no known price */
  cost: number | null;
  /** The request was cut off, so some of what it used was never reported. */
  partial?: true;
}

/** One review's spending in one month. A review that carries on into the next month has two. */
export interface Run {
  month: string;
  review: string;
  project: string;
  name: string;
  label: string;
  /** When it last used the model that month */
  at: string;
  models: string[];
  input: number;
  cached: number;
  output: number;
  cost: number;
  /** The real cost is higher than `cost`: a request was cut off, or a model has no known price. */
  partial: boolean;
  /** Models with no known price */
  unpriced: string[];
  /** The review itself was deleted. What it cost still counts. */
  deleted: boolean;
}

export interface Budget {
  /** The current month, such as 2026-12 */
  month: string;
  /** Dollars a month, or null when none is set */
  amount: number | null;
  spent: number;
  partial: boolean;
  /** A review is using the model right now */
  running: boolean;
}

export const WARN_AT = 80;

/** How much of the budget is used, as a whole percentage. Rounds down, so 80% means it was really reached. */
export const percentUsed = (b: Pick<Budget, 'amount' | 'spent'>) => (b.amount ? Math.floor((b.spent / b.amount) * 100 + 1e-6) : 0);

export function alertFor(b: Pick<Budget, 'amount' | 'spent'>): 'near' | 'over' | null {
  if (!b.amount) return null;
  const used = percentUsed(b);
  return used >= 100 ? 'over' : used >= WARN_AT ? 'near' : null;
}

export const money = (dollars: number) => (dollars > 0 && dollars < 0.01 ? 'under $0.01' : dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));

/** "$0.42", "at least $0.42", or null when nothing is known. */
export function costText(c: { cost?: number; partial?: boolean }): string | null {
  if (c.cost === undefined || (c.partial && c.cost === 0)) return null;
  return c.partial ? `at least ${money(c.cost).replace('under ', '')}` : money(c.cost);
}

/** Month names come from the parts, so a time zone can't shift them. */
export const monthName = (month: string, style: 'long' | 'withYear' = 'withYear') =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC', ...(style === 'withYear' ? { year: 'numeric' } : {}) });
