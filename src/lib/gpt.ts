import 'server-only';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { costOf, type Charge } from './costs';
import type { Answer, Ask } from './llm';
import type { Settings } from './providers';

/* Asks a GPT model, at OpenAI, Microsoft or Amazon. */

function client({ provider, key, url }: Settings) {
  const patience = { maxRetries: 4, timeout: 20 * 60_000 };
  // Organisation and project come from the computer's own OpenAI settings, so they only go to OpenAI.
  return provider === 'openai' ? new OpenAI({ apiKey: key ?? '', ...patience }) : new OpenAI({ apiKey: key ?? '', baseURL: url, organization: null, project: null, ...patience });
}

/** The answer stopped halfway for a reason that may not come back. */
export class BrokeOff extends Error {}

/** From GPT-5.6 on, we can say which part of a request to cache. Before that OpenAI decides. */
const MARKS_CACHE = /gpt-(5\.6|[6-9]|\d\d)/i;
/** Error codes for a request that was turned down for safety. */
const DECLINED = /^(content_filter|content_policy_violation|cyber_policy)$/;

/** OpenAI counts cached tokens inside the input. We keep them apart, because they're priced apart. */
export function gptCharge(usage: OpenAI.Responses.ResponseUsage, model: string): Charge {
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  const written = usage.input_tokens_details?.cache_write_tokens ?? 0;
  const tokens = { input: Math.max(0, usage.input_tokens - cached - written), written, cached, output: usage.output_tokens };
  return { model, ...tokens, cost: costOf(model, tokens) };
}

export async function askGpt<T>(settings: Settings, { schema, system, shared, task, effort, signal }: Ask<T>, onCharge: (charge: Charge) => Promise<void>): Promise<Answer> {
  const { model, provider } = settings;
  const marks = MARKS_CACHE.test(model);
  const { type, name, strict, schema: json } = zodTextFormat(schema, 'answer');
  let started = false;
  let charged = false;
  try {
    const response = await client(settings)
      .responses.stream({
        model,
        max_output_tokens: 64_000,
        // Otherwise the answer is kept on their side for 30 days
        store: false,
        input: [
          { role: 'developer', content: [{ type: 'input_text', text: system }] },
          {
            role: 'user',
            content: [
              { type: 'input_text', text: shared, ...(marks ? { prompt_cache_breakpoint: { mode: 'explicit' as const } } : {}) },
              { type: 'input_text', text: task },
            ],
          },
        ],
        ...(marks ? { prompt_cache_options: { mode: 'explicit' as const } } : {}),
        ...(/gpt-4/i.test(model) ? {} : { reasoning: { effort } }),
        text: { format: { type, name, strict, schema: json } },
      }, { signal })
      .on('event', () => void (started = true))
      .finalResponse();
    if (response.usage) {
      // A Microsoft deployment can have any name, and the answer says which model it really is.
      await onCharge(gptCharge(response.usage, provider === 'amazon' ? model : response.model));
      charged = true;
    }
    if (response.status === 'failed') {
      if (DECLINED.test(response.error?.code ?? '')) return { kind: 'declined' };
      throw new BrokeOff(response.error?.message ?? 'The answer failed');
    }
    if (response.status === 'incomplete') return { kind: response.incomplete_details?.reason === 'content_filter' ? 'declined' : 'too long' };
    if (response.status !== 'completed') throw new BrokeOff('The answer never finished');
    const parts = response.output.flatMap((item) => (item.type === 'message' ? item.content : []));
    if (parts.some((p) => p.type === 'refusal')) return { kind: 'declined' };
    return { kind: 'text', text: parts.map((p) => (p.type === 'output_text' ? p.text : '')).join('') };
  } catch (error) {
    // Usage only comes with the end of the answer, so all we know is that something was used.
    if (!charged && (started || signal.aborted)) await onCharge({ model, input: 0, written: 0, cached: 0, output: 0, cost: 0, partial: true });
    if (error instanceof OpenAI.APIError && DECLINED.test(error.code ?? '')) return { kind: 'declined' };
    throw error;
  }
}
