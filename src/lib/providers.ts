/* The companies QA Ninja can get a model from, and what .env has to say for each. No server code here, so the setup guide uses it too. */

export interface Model { id: string; name: string }
/** Models that share a name and differ by version, newest first. */
export interface Family {
  name: string;
  /** How to choose between this family and the others */
  about: string;
  models: Model[];
}
/** Whose models they are. Microsoft and Amazon run both kinds. */
export type Maker = 'claude' | 'openai';
export const MAKERS: Record<Maker, string> = { claude: 'Claude, by Anthropic', openai: 'GPT, by OpenAI' };

export interface Provider {
  name: string;
  /** Whose models, and who sends the bill */
  about: string;
  /** The model used when .env names none */
  start: string;
  groups: { maker: Maker; families: Family[] }[];
  prices: string;
  /** Where to see the account's credit or bill */
  billing: { name: string; url: string };
}

/* Every model that takes the kind of request a review makes, except those with an end date. Checked 31 December 2026. Any other can still be named in LLM_MODEL. */

const family = (name: string, about: string, versions: string[], id: (version: string) => string, label = (version: string) => `${name} ${version}`): Family => ({ name, about, models: versions.map((v) => ({ id: id(v), name: label(v) })) });
const claude = (name: string, about: string, versions: string[]) => family(name, about, versions, (v) => `claude-${name.toLowerCase()}-${v.replace('.', '-')}`);
const gpt = (name: string, about: string, versions: string[]) => family(name, about, versions, (v) => `gpt-${v}-${name.toLowerCase()}`, (v) => `GPT-${v} ${name}`);

const CLAUDE = [
  claude('Opus', 'A good first choice', ['5.6', '5.5', '5', '4.8', '4.7', '4.6']),
  claude('Sonnet', 'Quicker, at about half the price', ['5.6', '5.5', '5', '4.6']),
  claude('Fable', 'For the hardest projects, at about twice the price', ['5.2', '5.1', '5']),
  claude('Haiku', 'The cheapest, for a first look', ['5.5', '4.5']),
];
const GPT = [
  gpt('Astra', 'For the hardest projects', ['6.3', '6.2', '6']),
  gpt('Sol', 'For everyday reviews, at a lower price', ['6.2', '6.1', '6', '5.6']),
  gpt('Terra', 'Quick, and cheaper again', ['6.1', '5.6']),
  gpt('Luna', 'The cheapest, for a first look', ['6', '5.6']),
  family('Earlier', 'Older GPT models', ['5.5', '5.4', '5.4 mini', '5.2'], (v) => `gpt-${v.replace(' ', '-')}`, (v) => `GPT-${v}`),
];
/** Amazon's names for them. It only takes our requests for Claude 4.7 and later, and doesn't run the smaller GPT models. */
const onAmazon = (families: Family[], by: 'anthropic' | 'openai', without: RegExp) =>
  families.map((f) => ({ ...f, models: f.models.filter((m) => !without.test(m.id)).map((m) => ({ ...m, id: `global.${by}.${m.id}` })) }));

export const PROVIDERS = {
  anthropic: {
    name: 'Anthropic',
    about: 'Claude models, paid from credit you add first.',
    start: 'claude-opus-5-6',
    groups: [{ maker: 'claude', families: CLAUDE }],
    prices: 'https://platform.claude.com/docs/en/about-claude/pricing',
    billing: { name: 'Claude Console', url: 'https://platform.claude.com/spending/billing' },
  },
  openai: {
    name: 'OpenAI',
    about: 'GPT models, paid from credit you add first.',
    start: 'gpt-6.3-astra',
    groups: [{ maker: 'openai', families: GPT }],
    prices: 'https://developers.openai.com/api/docs/pricing',
    billing: { name: 'OpenAI Platform', url: 'https://platform.openai.com/settings/organization/billing/overview' },
  },
  microsoft: {
    name: 'Microsoft',
    about: 'GPT and Claude models through Microsoft Foundry, on your Azure bill.',
    start: 'gpt-6.3-astra',
    groups: [{ maker: 'openai', families: GPT }, { maker: 'claude', families: CLAUDE }],
    prices: 'https://azure.microsoft.com/en-us/pricing/details/ai-foundry/',
    billing: { name: 'Azure portal', url: 'https://portal.azure.com/#view/Microsoft_Azure_CostManagement/Menu/~/overview' },
  },
  amazon: {
    name: 'Amazon',
    about: 'Claude and GPT models through Amazon Bedrock, on your AWS bill.',
    start: 'global.anthropic.claude-opus-5-5',
    groups: [{ maker: 'claude', families: onAmazon(CLAUDE, 'anthropic', /4-[56]$/) }, { maker: 'openai', families: onAmazon(GPT, 'openai', /mini$|5\.2$/) }],
    prices: 'https://aws.amazon.com/bedrock/pricing/',
    billing: { name: 'AWS console', url: 'https://console.aws.amazon.com/billing/home' },
  },
} as const satisfies Record<string, Provider>;

export type ProviderId = keyof typeof PROVIDERS;
export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

const isClaude = (model: string) => /claude/i.test(model);
export const modelsAt = (provider: ProviderId): Model[] => PROVIDERS[provider].groups.flatMap((g) => g.families.flatMap((f) => f.models));
/** Whose model this is, or null when its name doesn't say, such as a deployment with a name of its own. */
export const makerOf = (model: string): Maker | null => (isClaude(model) ? 'claude' : /gpt-/i.test(model) ? 'openai' : null);
/** Anthropic only offers these to accounts that keep data for 30 days, whoever runs them. */
export const keepsData = (model: string) => /claude-(opus-5-6|fable-)/.test(model);

/** Put in place of an Anthropic key by people who signed in with the ant command line tool. */
export const SIGNED_IN = 'ant';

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
  /** Use this computer's `ant auth login` sign-in instead of a key */
  signedIn: boolean;
  /** Where requests go. null means the provider's usual address. */
  url: string | null;
  /** Something in .env that can't work, and what to change */
  problem: string | null;
}

/** Reads .env values, and catches the mix-ups that would otherwise only show once a review runs. */
export function readSettings(env: Record<string, string | undefined>): Settings {
  const value = (name: string) => env[name]?.trim() || null;
  const wanted = value('LLM_PROVIDER')?.toLowerCase() ?? 'anthropic';
  const known = (PROVIDER_IDS as string[]).includes(wanted);
  const provider = known ? (wanted as ProviderId) : 'anthropic';
  const { name } = PROVIDERS[provider];
  const given = value('LLM_API_KEY')?.replace(KEY_PLACEHOLDER, '') || null;
  const signedIn = given === SIGNED_IN;
  const key = signedIn ? null : given;
  const model = value('LLM_MODEL') ?? PROVIDERS[provider].start;
  const found = (over: Partial<Settings>): Settings => ({ provider, model, key, signedIn, url: null, problem: null, ...over });

  if (!known) return found({ problem: `LLM_PROVIDER is “${wanted}”. Use anthropic, openai, microsoft or amazon.` });
  if (provider !== 'anthropic' && signedIn) return found({ problem: `LLM_API_KEY=${SIGNED_IN} only works with Anthropic. Use a key from ${name}.` });
  if (provider !== 'anthropic' && key?.startsWith('sk-ant-')) return found({ problem: `LLM_API_KEY is an Anthropic key, but LLM_PROVIDER is ${provider}. Change one of them.` });
  if (provider === 'anthropic' && key && /^sk-(proj|svcacct)-/.test(key)) return found({ problem: 'LLM_API_KEY is an OpenAI key. Add the line LLM_PROVIDER=openai, or use an Anthropic key.' });
  if ((provider === 'openai' && isClaude(model)) || (provider === 'anthropic' && /^gpt-/i.test(model))) return found({ problem: `${name} doesn’t have ${model}. Set LLM_MODEL to ${PROVIDERS[provider].start}.` });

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
    if (!/(^|\.)(anthropic|openai)\./.test(model)) return found({ problem: `On Amazon, model names look like ${PROVIDERS.amazon.start}. Change LLM_MODEL.` });
    return found({ url: `${origin ?? `https://bedrock-runtime.${region}.amazonaws.com`}/${isClaude(model) ? 'anthropic' : 'openai/v1'}` });
  }
  return found({});
}

/** Claude and GPT models are asked in different ways, whoever runs them. */
export const usesClaude = (s: Settings) => s.provider === 'anthropic' || Boolean(s.url?.endsWith('/anthropic'));
