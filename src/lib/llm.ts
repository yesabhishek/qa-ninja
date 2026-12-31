import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { costOf, type Charge } from './costs';
import { UserError } from './types';

/* The only file that talks to a model. To support another provider, replace `ask`. */

export const model = () => process.env.LLM_MODEL?.trim() || 'claude-opus-5-6';
/** The setup page writes this in the .env it makes. Left as it is, it isn't a key. */
const PLACEHOLDER = 'paste-your-key-here';
const key = () => process.env.LLM_API_KEY?.trim().replace(PLACEHOLDER, '') || null;
export const hasKey = () => Boolean(key() || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

/** Without LLM_API_KEY the SDK looks for its own credentials, such as an `ant auth login` sign-in. */
const client = () => new Anthropic({ ...(key() ? { apiKey: key() } : {}), maxRetries: 4, timeout: 20 * 60_000 });

/** Security review can trip a safety refusal on harmless code. These models can hand the request to another one. */
const HAS_FALLBACK = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;

export class Declined extends Error {}
export class Stopped extends Error {}

type Message = Anthropic.Beta.BetaMessage;

/** A refusal before any output is only billed in these categories. */
const BILLED_REFUSALS = new Set<string | null | undefined>(['bio', 'frontier_llm', 'reasoning_extraction']);

/** What a response cost. When another model took over a declined request, each one that ran is billed at its own price. */
export function chargesFor(message: Message): Charge[] {
  const attempts = (message.usage.iterations ?? []).filter((i) => i.type === 'message' || i.type === 'fallback_message');
  const handovers = message.content.filter((b) => b.type === 'fallback');
  const charge = (id: string, u: { input_tokens: number; output_tokens: number; cache_creation_input_tokens: number | null; cache_read_input_tokens: number | null }): Charge => {
    const tokens = { input: u.input_tokens, written: u.cache_creation_input_tokens ?? 0, cached: u.cache_read_input_tokens ?? 0, output: u.output_tokens };
    return { model: id, ...tokens, cost: costOf(id, tokens) };
  };
  const all = attempts.length ? attempts.map((a) => charge(a.model ?? message.model, a)) : [charge(message.model, message.usage)];
  return all.filter((c, i) => {
    const last = i === all.length - 1;
    const declined = last ? message.stop_reason === 'refusal' : true;
    return !declined || c.output > 0 || BILLED_REFUSALS.has(last ? (message.stop_details?.type === 'refusal' ? message.stop_details.category : null) : handovers[i]?.trigger.category);
  });
}

export interface Ask<T> {
  schema: z.ZodType<T>;
  system: string;
  /** Text shared by several requests. Cached, so later requests with the same text cost far less. */
  shared: string;
  task: string;
  effort: 'low' | 'medium' | 'high';
  signal: AbortSignal;
}

export async function ask<T>({ schema, system, shared, task, effort, signal }: Ask<T>, onCharge: (charge: Charge) => Promise<void>): Promise<T> {
  const { type, schema: json } = betaZodOutputFormat(schema);
  const once = async () => {
    let seen: Message | null = null;
    const stream = client()
      .beta.messages.stream({
        model: model(),
        max_tokens: 64_000,
        system,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: shared, cache_control: { type: 'ephemeral' } },
              { type: 'text', text: task },
            ],
          },
        ],
        output_config: { effort, format: { type, schema: json } },
        ...(HAS_FALLBACK.test(model()) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      }, { signal })
      .on('streamEvent', (_event, soFar) => void (seen = soFar));
    try {
      const message = await stream.finalMessage();
      for (const charge of chargesFor(message)) await onCharge(charge);
      return message;
    } catch (error) {
      // What was used before the break is billed too. The part that never got reported can't be known.
      if (seen) for (const charge of chargesFor(seen)) await onCharge({ ...charge, partial: true });
      else if (signal.aborted) await onCharge({ model: model(), input: 0, written: 0, cached: 0, output: 0, cost: 0, partial: true });
      throw error;
    }
  };

  try {
    for (let attempt = 0; ; attempt++) {
      let message: Awaited<ReturnType<typeof once>>;
      try {
        message = await once();
      } catch (error) {
        // The SDK retries failed requests, but not an answer that breaks off halfway.
        const brokeOff = error instanceof Anthropic.APIError && error.status === undefined && !(error instanceof Anthropic.APIConnectionError);
        if (!brokeOff || signal.aborted || attempt >= 1) throw error;
        continue;
      }
      if (message.stop_reason === 'refusal') throw new Declined();
      if (message.stop_reason === 'max_tokens') throw new UserError('The model ran out of room for its answer. Continue to try that part again.', 502);
      if (message.stop_reason === 'end_turn') {
        const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
        try {
          return schema.parse(JSON.parse(text));
        } catch {
          /* fall through to the retry */
        }
      }
      if (attempt >= 1) throw new UserError('The model’s answer wasn’t usable twice in a row. Continue to try that part again.', 502);
    }
  } catch (error) {
    throw signal.aborted ? new Stopped() : explain(error);
  }
}

function explain(error: unknown): unknown {
  if (error instanceof Anthropic.AuthenticationError) return new UserError('The model key was rejected. Check LLM_API_KEY in .env, restart QA Ninja, then continue.', 502);
  if (error instanceof Anthropic.PermissionDeniedError) return new UserError(`Your key can’t use ${model()}. Choose another model with LLM_MODEL in .env.`, 502);
  if (error instanceof Anthropic.NotFoundError) return new UserError(`There’s no model called ${model()}. Check LLM_MODEL in .env.`, 502);
  if (error instanceof Anthropic.RateLimitError) return new UserError('Your model account hit its rate limit. Wait a minute, then continue.', 502);
  if (error instanceof Anthropic.APIError && /credit balance/i.test(error.message)) return new UserError('Your model account is out of credits. Add some in the Claude Console under Billing, then continue.', 502);
  if (error instanceof Anthropic.BadRequestError) return new UserError(`The model service rejected the request: ${(error.error as { error?: { message?: string } } | undefined)?.error?.message ?? error.message}`, 502);
  if (error instanceof Anthropic.APIConnectionError) return new UserError('We couldn’t reach the model service. Check your connection, then continue.', 502);
  if (error instanceof Anthropic.APIError) return new UserError(`The model service had a problem${error.status ? ` (${error.status})` : ''}. Continue in a minute.`, 502);
  if (error instanceof Error && /authentication|api key|credential/i.test(error.message) && !(error instanceof UserError)) return new UserError('No model key found. Add LLM_API_KEY to .env, restart QA Ninja, then continue.', 502);
  return error;
}
