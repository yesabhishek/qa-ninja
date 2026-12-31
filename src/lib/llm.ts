import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { UserError, type Review } from './types';

/* The only file that talks to a model. To support another provider, replace `ask`. */

export const model = () => process.env.LLM_MODEL?.trim() || 'claude-opus-5-6';
const key = () => process.env.LLM_API_KEY?.trim() || null;
export const hasKey = () => Boolean(key() || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

/** Without LLM_API_KEY the SDK looks for its own credentials, such as an `ant auth login` sign-in. */
const client = () => new Anthropic({ ...(key() ? { apiKey: key() } : {}), maxRetries: 4, timeout: 20 * 60_000 });

/** Security review can trip a safety refusal on harmless code. These models can hand the request to another one. */
const HAS_FALLBACK = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;

export class Declined extends Error {}
export class Stopped extends Error {}

export interface Ask<T> {
  schema: z.ZodType<T>;
  system: string;
  /** Text shared by several requests. Cached, so later requests with the same text cost far less. */
  shared: string;
  task: string;
  effort: 'low' | 'medium' | 'high';
  signal: AbortSignal;
}

export async function ask<T>({ schema, system, shared, task, effort, signal }: Ask<T>, usage: Review['usage']): Promise<T> {
  const { type, schema: json } = betaZodOutputFormat(schema);
  const once = async () => {
    const message = await client()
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
      .finalMessage();
    usage.input += message.usage.input_tokens + (message.usage.cache_creation_input_tokens ?? 0);
    usage.cached += message.usage.cache_read_input_tokens ?? 0;
    usage.output += message.usage.output_tokens;
    return message;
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
