import type { ProviderId } from './providers';

export const METHODS = ['functional', 'security', 'data', 'performance', 'accessibility', 'errors'] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_NAMES: Record<Method, string> = {
  functional: 'Functional',
  security: 'Security',
  data: 'Data',
  performance: 'Performance',
  accessibility: 'Accessibility',
  errors: 'Error handling',
};

/** Essential cases have to be settled before a release can be stamped "Ship it". */
export const PRIORITIES = ['essential', 'important', 'extra'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const SEVERITIES = ['blocker', 'high', 'minor'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** "unsure" means reading the code can't settle it and a person has to run it. */
export const RESULTS = ['passed', 'failed', 'unsure'] as const;
export type Result = (typeof RESULTS)[number];

/** A place in the source that backs a result. Only kept if the quoted code was really found there. */
export interface Citation {
  path: string;
  /** First and last cited line, counted from 1 */
  start: number;
  end: number;
  note: string;
  /** The cited lines with a little around them. `from` is the number of the first one. */
  from: number;
  code: string;
}

export interface Finding {
  severity: Severity;
  title: string;
  what: string;
  reproduce: string;
  fix: string;
  /** Where the change goes */
  path: string;
  line: number | null;
  before: string | null;
  after: string | null;
}

export interface TestCase {
  id: string;
  areaId: string;
  title: string;
  method: Method;
  priority: Priority;
  steps: string[];
  expected: string;
  /** null until the case has been checked */
  result: Result | null;
  why: string;
  finding: Finding | null;
  /** Every passed or failed result has at least one. The first is the main one. */
  citations: Citation[];
  /** What a person found when they ran it. Overrides `result`. */
  manual: 'passed' | 'failed' | null;
}

export type AreaState = 'waiting' | 'planning' | 'planned' | 'checking' | 'checked' | 'declined';

export interface Area {
  id: string;
  name: string;
  purpose: string;
  paths: string[];
  state: AreaState;
}

export interface Project {
  summary: string;
  stack: string[];
  entities: { name: string; description: string }[];
}

export interface Usage {
  /** New input and what was written to the cache */
  input: number;
  cached: number;
  output: number;
  /** Dollars at list prices. Missing on reviews from before costs were kept. */
  cost?: number;
  /** The real cost is higher than `cost` */
  partial?: boolean;
}

export interface Review {
  id: string;
  name: string;
  source: { kind: 'zip' | 'github' | 'sample'; label: string; ref: string | null; /** The exact GitHub commit that was read */ commit: string | null };
  createdAt: string;
  finishedAt: string | null;
  status: 'running' | 'done' | 'stopped';
  error: string | null;
  model: string;
  /** The company that ran the model. Missing on reviews from before there was a choice. */
  provider?: ProviderId;
  files: { read: number; skipped: { path: string; reason: string }[] };
  project: Project | null;
  areas: Area[];
  cases: TestCase[];
  usage: Usage;
}

export interface ReviewSummary {
  id: string;
  name: string;
  label: string;
  /** Reviews of the same project share this */
  project: string;
  createdAt: string;
  status: Review['status'];
  verdict: Verdict | null;
  score: number | null;
  usage: Usage;
}

export type Verdict = 'ship' | 'fix' | 'hold';

export type SourceFiles = Record<string, string>;

/** An error whose message is written for the person using the app. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}
