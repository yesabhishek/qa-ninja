import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { costOf, type Charge } from './costs';
import type { Answer, Ask } from './llm';
import type { Settings } from './providers';

/* Asks a Claude model, at Anthropic, Microsoft or Amazon. */

type Message = Anthropic.Beta.BetaMessage;

/** Without a key the SDK looks for its own credentials, such as an `ant auth login` sign-in. Those only ever go to Anthropic. */
function client({ provider, key, url }: Settings) {
  const patience = { maxRetries: 4, timeout: 20 * 60_000 };
  if (provider === 'anthropic') return new Anthropic({ ...(key ? { apiKey: key } : {}), ...patience });
  // Microsoft reads a bearer token as a sign-in and not as a key, so the key goes in its own header.
  const microsoft = provider === 'microsoft' ? { defaultHeaders: { 'x-api-key': key, authorization: null } } : {};
  return new Anthropic({ apiKey: key ?? '', baseURL: url, ...microsoft, ...patience });
}

/** Security review can trip a safety refusal on harmless code. At Anthropic, these models can hand the request to another one. */
const HAS_FALLBACK = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;

/** These only think before they answer when asked to. Later ones always do. */
const ASK_TO_THINK = /claude-(opus-4-[678]|sonnet-4-6)/;
/** These turn down a request that says how hard to try. */
const NO_EFFORT = /claude-(haiku|sonnet)-4-5/;

/** A refusal before any output is only billed in these categories. */
const BILLED_REFUSALS = new Set<string | null | undefined>(['bio', 'frontier_llm', 'reasoning_extraction']);

/** What a response cost. When another model took over a declined request, each one that ran is billed at its own price. */
export function chargesFor(message: Message, billedAs?: string): Charge[] {
  const attempts = (message.usage.iterations ?? []).filter((i) => i.type === 'message' || i.type === 'fallback_message');
  const handovers = message.content.filter((b) => b.type === 'fallback');
  const charge = (id: string, u: { input_tokens: number; output_tokens: number; cache_creation_input_tokens: number | null; cache_read_input_tokens: number | null }): Charge => {
    const tokens = { input: u.input_tokens, written: u.cache_creation_input_tokens ?? 0, cached: u.cache_read_input_tokens ?? 0, output: u.output_tokens };
    return { model: billedAs ?? id, ...tokens, cost: costOf(billedAs ?? id, tokens) };
  };
  const all = attempts.length ? attempts.map((a) => charge(a.model ?? message.model, a)) : [charge(message.model, message.usage)];
  return all.filter((c, i) => {
    const last = i === all.length - 1;
    const declined = last ? message.stop_reason === 'refusal' : true;
    return !declined || c.output > 0 || BILLED_REFUSALS.has(last ? (message.stop_details?.type === 'refusal' ? message.stop_details.category : null) : handovers[i]?.trigger.category);
  });
}

export async function askClaude<T>(settings: Settings, { schema, system, shared, task, effort, signal }: Ask<T>, onCharge: (charge: Charge) => Promise<void>): Promise<Answer> {
  const { type, schema: json } = betaZodOutputFormat(schema);
  const { model, provider } = settings;
  // Amazon's price depends on the route in the model's name, which its answers leave out.
  const billedAs = provider === 'amazon' ? model : undefined;
  const fallback = provider === 'anthropic' && HAS_FALLBACK.test(model);
  const api = client(settings);
  // Without a beta feature the plain endpoint does the same, and every provider has it.
  const messages = provider === 'anthropic' ? api.beta.messages : (api.messages as unknown as typeof api.beta.messages);
  let seen: Message | null = null;
  try {
    const message = await messages
      .stream({
        model,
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
        ...(ASK_TO_THINK.test(model) ? { thinking: { type: 'adaptive' as const } } : {}),
        output_config: { ...(NO_EFFORT.test(model) ? {} : { effort }), format: { type, schema: json } },
        ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      }, { signal })
      .on('streamEvent', (_event, soFar) => void (seen = soFar))
      .finalMessage();
    for (const charge of chargesFor(message, billedAs)) await onCharge(charge);
    if (message.stop_reason === 'refusal') return { kind: 'declined' };
    if (message.stop_reason === 'max_tokens') return { kind: 'too long' };
    return { kind: 'text', text: message.stop_reason === 'end_turn' ? message.content.map((b) => (b.type === 'text' ? b.text : '')).join('') : '' };
  } catch (error) {
    // What was used before the break is billed too. The part that never got reported can't be known.
    if (seen) for (const charge of chargesFor(seen, billedAs)) await onCharge({ ...charge, partial: true });
    else if (signal.aborted) await onCharge({ model, input: 0, written: 0, cached: 0, output: 0, cost: 0, partial: true });
    throw error;
  }
}
