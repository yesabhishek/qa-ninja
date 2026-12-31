import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import type { z } from 'zod';
import { askClaude } from './claude';
import type { Charge } from './costs';
import { askGpt, BrokeOff } from './gpt';
import { PROVIDERS, readSettings, usesClaude, type Settings } from './providers';
import { UserError } from './types';

/* Every request to a model goes through `ask`. claude.ts and gpt.ts do the talking, providers.ts says where it goes. */

export const settings = () => readSettings(process.env);
export const model = () => settings().model;
const hasKey = (s: Settings) => Boolean(s.key || (s.provider === 'anthropic' && (s.signedIn || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)));
/** What the screens need to know. `ready` means a review can start. */
export function modelStatus() {
  const s = settings();
  return { ready: hasKey(s) && !s.problem, provider: s.provider, model: s.model, problem: s.problem };
}

export class Declined extends Error {}
export class Stopped extends Error {}

export type Answer = { kind: 'text'; text: string } | { kind: 'declined' } | { kind: 'too long' };

export interface Ask<T> {
  schema: z.ZodType<T>;
  system: string;
  /** Text shared by several requests. Cached, so later requests with the same text cost far less. */
  shared: string;
  task: string;
  effort: 'low' | 'medium' | 'high';
  signal: AbortSignal;
}

type ApiError = InstanceType<typeof Anthropic.APIError> | InstanceType<typeof OpenAI.APIError>;
const isApiError = (e: unknown): e is ApiError => e instanceof Anthropic.APIError || e instanceof OpenAI.APIError;
const isConnectionError = (e: unknown) => e instanceof Anthropic.APIConnectionError || e instanceof OpenAI.APIConnectionError;

export async function ask<T>(request: Ask<T>, onCharge: (charge: Charge) => Promise<void>): Promise<T> {
  const { schema, signal } = request;
  const s = settings();
  if (s.problem) throw new UserError(`${s.problem} Then restart QA Ninja and continue.`, 502);
  try {
    for (let attempt = 0; ; attempt++) {
      let answer: Answer;
      try {
        answer = await (usesClaude(s) ? askClaude : askGpt)(s, request, onCharge);
      } catch (error) {
        // The SDKs retry failed requests, but not an answer that breaks off halfway.
        const brokeOff = error instanceof BrokeOff || (isApiError(error) && error.status === undefined && !isConnectionError(error));
        if (!brokeOff || signal.aborted || attempt >= 1) throw error;
        continue;
      }
      if (answer.kind === 'declined') throw new Declined();
      if (answer.kind === 'too long') throw new UserError('The model ran out of room for its answer. Continue to try that part again.', 502);
      try {
        return schema.parse(JSON.parse(answer.text));
      } catch {
        if (attempt >= 1) throw new UserError('The model’s answer wasn’t usable twice in a row. Continue to try that part again.', 502);
      }
    }
  } catch (error) {
    throw signal.aborted ? new Stopped() : explain(error, s);
  }
}

/** Turns a provider's error into what to do about it. */
function explain(error: unknown, { provider, model }: Settings): unknown {
  const { name, billing } = PROVIDERS[provider];
  const say = (text: string) => new UserError(text, 502);
  if (isConnectionError(error)) return say(`We couldn’t reach ${name}. Check your connection${provider === 'microsoft' ? ' and LLM_ENDPOINT in .env' : provider === 'amazon' ? ' and LLM_REGION in .env' : ''}, then continue.`);
  if (isApiError(error)) {
    const inner = error.error as { message?: string; code?: string; type?: string; error?: { message?: string; code?: string; type?: string } } | undefined;
    const detail = inner?.error?.message ?? inner?.message ?? error.message;
    if (/credit balance/i.test(detail) || /insufficient_quota|credit_balance_exhausted|spend_limit/.test(`${inner?.code} ${inner?.type}`)) return say(`Your ${name} account is out of credit or at its spending limit. Check it in the ${billing.name} under Billing, then continue.`);
    switch (error.status) {
      case 401:
        return say(`${name} rejected the key. Check LLM_API_KEY in .env, restart QA Ninja, then continue.${provider === 'amazon' ? ' Short-term Amazon keys stop working after 12 hours or less.' : ''}`);
      case 403:
        return say(provider === 'amazon'
          ? `Amazon won’t let this key use ${model}. The key may have expired, or your account may not have access to the model in this region. Check both in the Amazon Bedrock console, or choose another model with LLM_MODEL in .env.`
          : `Your key can’t use ${model}. Choose another model with LLM_MODEL in .env.`);
      case 404:
        return say(provider === 'microsoft' ? `There’s no deployment called ${model} at your LLM_ENDPOINT. LLM_MODEL has to match the deployment’s name in Microsoft Foundry.` : `${name} has no model called ${model}. Check LLM_MODEL in .env.`);
      case 429:
        return say(`Your ${name} account hit its rate limit. Wait a minute, then continue.`);
      case 400:
        return say(`${name} rejected the request: ${detail}`);
      default:
        return say(`${name} had a problem${error.status ? ` (${error.status})` : ''}. Continue in a minute.`);
    }
  }
  if (error instanceof BrokeOff) return say(`${name} had a problem. Continue in a minute.`);
  if (error instanceof Error && !(error instanceof UserError) && /authentication|api key|credential/i.test(error.message)) return say('No model key found. Add LLM_API_KEY to .env, restart QA Ninja, then continue.');
  return error;
}
