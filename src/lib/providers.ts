/* The companies QA Ninja can get a model from, and what .env has to say for each. No server code here, so the setup guide uses it too. */

export interface Model { id: string; name: string }
export interface Provider {
  name: string;
  /** Whose models, and who sends the bill */
  about: string;
  /** The first one is the default. */
  models: Model[];
  prices: string;
  /** Where to see the account's credit or bill */
  billing: { name: string; url: string };
}

export const PROVIDERS = {
  anthropic: {
    name: 'Anthropic',
    about: 'Claude models, paid from credit you add first.',
    models: [{ id: 'claude-opus-5-6', name: 'Opus 5.6' }, { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6' }],
    prices: 'https://platform.claude.com/docs/en/about-claude/pricing',
    billing: { name: 'Claude Console', url: 'https://platform.claude.com/spending/billing' },
  },
  openai: {
    name: 'OpenAI',
    about: 'GPT models, paid from credit you add first.',
    models: [{ id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra' }, { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }],
    prices: 'https://developers.openai.com/api/docs/pricing',
    billing: { name: 'OpenAI Platform', url: 'https://platform.openai.com/settings/organization/billing/overview' },
  },
  microsoft: {
    name: 'Microsoft',
    about: 'GPT and Claude models through Microsoft Foundry, on your Azure bill.',
    models: [{ id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra' }, { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }, { id: 'claude-opus-5-6', name: 'Opus 5.6' }, { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6' }],
    prices: 'https://azure.microsoft.com/en-us/pricing/details/ai-foundry/',
    billing: { name: 'Azure portal', url: 'https://portal.azure.com/#view/Microsoft_Azure_CostManagement/Menu/~/overview' },
  },
  amazon: {
    name: 'Amazon',
    about: 'Claude and GPT models through Amazon Bedrock, on your AWS bill.',
    models: [{ id: 'global.anthropic.claude-opus-5-5', name: 'Opus 5.5' }, { id: 'global.anthropic.claude-sonnet-5-6', name: 'Sonnet 5.6' }, { id: 'global.openai.gpt-6.3-astra', name: 'GPT-6.3 Astra' }, { id: 'global.openai.gpt-6.2-sol', name: 'GPT-6.2 Sol' }],
    prices: 'https://aws.amazon.com/bedrock/pricing/',
    billing: { name: 'AWS console', url: 'https://console.aws.amazon.com/billing/home' },
  },
} as const satisfies Record<string, Provider>;

export type ProviderId = keyof typeof PROVIDERS;
export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

/** What the guide writes in .env for people to replace. Left as they are, they count as missing. */
export const KEY_PLACEHOLDER = 'paste-your-key-here';
export const ENDPOINT_PLACEHOLDER = 'https://your-resource-name.services.ai.azure.com';

/** The lines of a .env file for this choice. */
export function envLines(provider: ProviderId, model: string): string[] {
  return [
    `LLM_PROVIDER=${provider}`,
    `LLM_API_KEY=${KEY_PLACEHOLDER}`,
    `LLM_MODEL=${model}`,
    ...(provider === 'microsoft' ? [`LLM_ENDPOINT=${ENDPOINT_PLACEHOLDER}`] : []),
    ...(provider === 'amazon' ? ['LLM_REGION=us-east-1'] : []),
  ];
}

export interface Settings {
  provider: ProviderId;
  model: string;
  key: string | null;
  /** Where requests go. null means the provider's usual address. */
  url: string | null;
  /** Something in .env that can't work, and what to change */
  problem: string | null;
}

const isClaude = (model: string) => /claude/i.test(model);

/** Reads .env values, and catches the mix-ups that would otherwise only show once a review runs. */
export function readSettings(env: Record<string, string | undefined>): Settings {
  const value = (name: string) => env[name]?.trim() || null;
  const wanted = value('LLM_PROVIDER')?.toLowerCase() ?? 'anthropic';
  const known = (PROVIDER_IDS as string[]).includes(wanted);
  const provider = known ? (wanted as ProviderId) : 'anthropic';
  const { name } = PROVIDERS[provider];
  const key = value('LLM_API_KEY')?.replace(KEY_PLACEHOLDER, '') || null;
  const model = value('LLM_MODEL') ?? PROVIDERS[provider].models[0].id;
  const found = (over: Partial<Settings>): Settings => ({ provider, model, key, url: null, problem: null, ...over });

  if (!known) return found({ problem: `LLM_PROVIDER is “${wanted}”. Use anthropic, openai, microsoft or amazon.` });
  if (provider !== 'anthropic' && key?.startsWith('sk-ant-')) return found({ problem: `LLM_API_KEY is an Anthropic key, but LLM_PROVIDER is ${provider}. Change one of them.` });
  if (provider === 'anthropic' && key && /^sk-(proj|svcacct)-/.test(key)) return found({ problem: 'LLM_API_KEY is an OpenAI key. Add the line LLM_PROVIDER=openai, or use an Anthropic key.' });
  if ((provider === 'openai' && isClaude(model)) || (provider === 'anthropic' && /^gpt-/i.test(model))) return found({ problem: `${name} doesn’t have ${model}. Set LLM_MODEL to ${PROVIDERS[provider].models[0].id}.` });

  const endpoint = value('LLM_ENDPOINT')?.replace(ENDPOINT_PLACEHOLDER, '') || null;
  let origin: string | null = null;
  if (endpoint && (provider === 'microsoft' || provider === 'amazon')) {
    try {
      // The address Microsoft shows goes on past the host, and which path is right depends on the model.
      origin = new URL(endpoint).origin;
    } catch {
      /* explained below */
    }
    if (!origin?.startsWith('http')) return found({ problem: 'LLM_ENDPOINT isn’t a web address. It looks like https://your-resource-name.services.ai.azure.com.' });
  }
  if (provider === 'microsoft') {
    if (!origin) return found({ problem: key ? 'LLM_ENDPOINT is missing. It’s the Target URI next to your key in Microsoft Foundry.' : null });
    // A deployment can have any name, but the address of a Claude one says so.
    return found({ url: `${origin}/${isClaude(model) || /\/anthropic(\/|$)/.test(endpoint!) ? 'anthropic' : 'openai/v1'}` });
  }
  if (provider === 'amazon') {
    const region = value('LLM_REGION') ?? 'us-east-1';
    if (!/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) return found({ problem: `LLM_REGION is “${region}”. It looks like us-east-1.` });
    if (!/(^|\.)(anthropic|openai)\./.test(model)) return found({ problem: `On Amazon, model names look like ${PROVIDERS.amazon.models[0].id}. Change LLM_MODEL.` });
    return found({ url: `${origin ?? `https://bedrock-runtime.${region}.amazonaws.com`}/${isClaude(model) ? 'anthropic' : 'openai/v1'}` });
  }
  return found({});
}

/** Claude and GPT models are asked in different ways, whoever runs them. */
export const usesClaude = (s: Settings) => s.provider === 'anthropic' || Boolean(s.url?.endsWith('/anthropic'));
