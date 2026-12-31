/* Prices and budget sums. No server code here, so the screens can use it too. */

/**
 * List prices in US dollars per million tokens, from Anthropic and OpenAI. The links are in providers.ts.
 * Microsoft and Amazon charge the same for their global routes, and 10% more to stay in one region.
 */
export const PRICES_CHECKED = '31 December 2026';

/** [new input, written to the cache, read from the cache, output] */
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
  'gpt-6.3-astra': [8, 10, 0.4, 40],
  'gpt-6.2-astra': [8, 10, 0.4, 40],
  'gpt-6-astra': [10, 12.5, 1, 50],
  'gpt-6.2-sol': [2, 2.5, 0.1, 10],
  'gpt-6.1-sol': [2, 2.5, 0.1, 10],
  'gpt-6-sol': [2, 2.5, 0.2, 10],
  'gpt-6.1-terra': [1, 1.25, 0.05, 5],
  'gpt-6-luna': [0.1, 0.125, 0.01, 0.5],
  'gpt-5.6-sol': [5, 6.25, 0.5, 30],
  'gpt-5.6-terra': [2, 2.5, 0.2, 12],
  'gpt-5.6-luna': [0.2, 0.25, 0.02, 1.2],
  // Before 5.6, writing to the cache costs nothing extra.
  'gpt-5.5': [5, 5, 0.5, 30],
  'gpt-5.4': [2.5, 2.5, 0.25, 15],
  'gpt-5.4-mini': [0.75, 0.75, 0.075, 4.5],
  'gpt-5.4-nano': [0.2, 0.2, 0.02, 1.25],
  'gpt-5.3-codex': [1.75, 1.75, 0.175, 14],
  'gpt-5.2': [1.75, 1.75, 0.175, 14],
  'gpt-5.1': [1.25, 1.25, 0.125, 10],
  'gpt-4.1': [2, 2, 0.5, 8],
  'gpt-4.1-mini': [0.4, 0.4, 0.1, 1.6],
};
/** Some models cost more for the whole request once its prompt passes a length: here, how long and how many times more. */
function longPrompt(id: string): { over: number; input: number; output: number } | null {
  if (id === 'claude-haiku-5-5') return { over: 100_000, input: 5, output: 5 };
  if (/^gpt-(5\.[456]|6)/.test(id) && !/mini|nano/.test(id)) return { over: 272_000, input: 2, output: 1.5 };
  return null;
}

/** Takes the parts of a model's name that don't change its price off, such as a date. Amazon's names also say which route it takes. */
function priceFor(model: string): { id: string; price: Price; times: number } | null {
  const [, route, amazon] = /^(?:([a-z-]+)\.)?(?:anthropic|openai)\.(.+)$/.exec(model) ?? [];
  const id = (amazon ?? model).replace(/-v\d+(:\d+)?$/, '').replace(/-(\d{8}|\d{4}-\d{2}-\d{2})$/, '');
  const price = Object.hasOwn(PRICES, id) ? PRICES[id] : null;
  return price && { id, price, times: amazon && route !== 'global' ? 1.1 : 1 };
}

/** What a million tokens cost to read and to write, for choosing a model. */
export function listPrice(model: string): { read: number; write: number } | null {
  const found = priceFor(model);
  return found && { read: found.price[0], write: found.price[3] };
}

export interface Tokens {
  /** New input, not from or to the cache */
  input: number;
  written: number;
  cached: number;
  output: number;
}

/** What one request cost in dollars, or null for a model with no known price. */
export function costOf(model: string, t: Tokens): number | null {
  const found = priceFor(model);
  if (!found) return null;
  const { id, price, times } = found;
  const long = longPrompt(id);
  const more = long && t.input + t.written + t.cached > long.over ? long : { input: 1, output: 1 };
  return (times * ((t.input * price[0] + t.written * price[1] + t.cached * price[2]) * more.input + t.output * price[3] * more.output)) / 1_000_000;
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
