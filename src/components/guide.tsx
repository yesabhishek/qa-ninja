'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useLive } from './api';
import { Icon, Logo, Mark, Named } from './brand';
import { Code } from './copy';
import { Frame } from './frame';
import { listPrice, money } from '@/lib/costs';
import { ENDPOINT_PLACEHOLDER, envLines, keepsData, KEY_PLACEHOLDER, MAKERS, modelsAt, PROVIDER_IDS, PROVIDERS, SIGNED_IN, type Model, type ProviderId } from '@/lib/providers';

export interface Status { ready: boolean; provider: ProviderId; model: string; problem: string | null; github: boolean }

const REPO = 'https://github.com/yesabhishek/qa-ninja';
export const GET_CODE = `git clone ${REPO}.git\ncd qa-ninja`;
export const WAYS = {
  docker: { name: 'Docker', logo: 'docker', need: <>You need <Named logo="git"><a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Git</a></Named> and <Named logo="docker"><a href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noreferrer">Docker Desktop</a></Named>, with Docker open.</>, start: 'docker compose up --build', again: 'Run this in the qa-ninja folder. If it’s already running, press Ctrl+C there first.' },
  local: { name: 'Without Docker', logo: 'node', need: <>You need <Named logo="git"><a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Git</a></Named> and <Named logo="node"><a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">Node.js</a></Named> 22 or newer.</>, start: 'npm install\nnpm run build\nnpm start', again: 'In the terminal where QA Ninja runs, press Ctrl+C, then start it again.' },
} as const;
export type Way = keyof typeof WAYS;

export function Ways({ way, onPick }: { way: Way; onPick: (way: Way) => void }) {
  return <div className="qn-seg" role="group" aria-label="How to run it">{(Object.keys(WAYS) as Way[]).map((k) => <button key={k} type="button" aria-pressed={way === k} onClick={() => onPick(k)}><Logo name={WAYS[k].logo} />{WAYS[k].name}</button>)}</div>;
}

export const More = ({ title, children }: { title: string; children: ReactNode }) => <details className="qn-more"><summary><Icon name="right" />{title}</summary><div className="inside">{children}</div></details>;

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;

/** How to get a key from each company, as its own site has it. */
const KEY_STEPS: Record<ProviderId, (model: Model) => ReactNode[]> = {
  anthropic: () => [
    <>Sign in to the <Out to="https://platform.claude.com/settings/keys">Claude Console</Out>, or create an account. It’s separate from a claude.ai login.</>,
    <>Add credit under <Out to={PROVIDERS.anthropic.billing.url}>Billing</Out>. Reviews are paid from it.</>,
    <>Choose Create key and copy it. You only see it once.</>,
  ],
  openai: () => [
    <>Sign in to the <Out to="https://platform.openai.com/api-keys">OpenAI Platform</Out>, or create an account. A ChatGPT plan doesn’t cover this.</>,
    <>Add credit under <Out to={PROVIDERS.openai.billing.url}>Billing</Out>. Reviews are paid from it.</>,
    <>On the API keys page, choose Create new secret key and copy it. You only see it once. The first key may ask you to verify a phone number.</>,
  ],
  microsoft: (model) => [
    <>Sign in to <Out to="https://ai.azure.com/">Microsoft Foundry</Out> and create a project. You need an <Out to="https://azure.microsoft.com/pricing/purchase-options/azure-account">Azure account</Out> with a payment method{model.id.startsWith('claude') && '. Free trial and student accounts can’t use Claude models'}.</>,
    <>Find {model.name} in the model catalog, choose Deploy, and keep the name it suggests, <code>{model.id}</code>.{model.id.startsWith('claude') && ' The first time, you also accept the Azure Marketplace terms.'}</>,
    <>Under Build, open Models and choose your deployment. Its Details tab has the two things to copy: the Key and the Target URI.</>,
  ],
  amazon: () => [
    <>Sign in to the <Out to="https://console.aws.amazon.com/bedrock/home">Amazon Bedrock console</Out> with an AWS account that has a payment method.</>,
    <>Open <Out to="https://console.aws.amazon.com/bedrock/home#/api-keys/long-term/create">Generate long-term API keys</Out>. It’s in the left menu under API keys. Choose when the key should expire.</>,
    <>Generate it and copy it. You only see it once. The first review with a new model can take up to 15 minutes to be let in.</>,
  ],
};

export interface Choice { provider: ProviderId; model: string }
export const FIRST_CHOICE: Choice = { provider: 'anthropic', model: PROVIDERS.anthropic.start };

/** Every model a company has, a line for each family. The last line takes any other name. */
function Models({ choice, onPick }: { choice: Choice; onPick: (choice: Choice) => void }) {
  const { groups } = PROVIDERS[choice.provider];
  const listed = modelsAt(choice.provider).some((m) => m.id === choice.model);
  const [other, setOther] = useState(!listed);
  const [text, setText] = useState(listed ? '' : choice.model);
  const pick = (model: string) => {
    setOther(false);
    onPick({ ...choice, model });
  };
  return (
    <div className="qn-models" role="group" aria-labelledby="model">
      {groups.map(({ maker, families }) => (
        <div key={maker}>
          {groups.length > 1 && <h3><Named logo={maker}>{MAKERS[maker]}</Named></h3>}
          {families.map((f) => (
            <div className="family" key={f.name}>
              <p><b>{f.name}</b><small>{f.about}</small></p>
              <div className="qn-seg">{f.models.map((m) => <button key={m.id} type="button" aria-label={m.name} aria-pressed={!other && choice.model === m.id} onClick={() => pick(m.id)}>{m.name.replace(`${f.name} `, '').replace(` ${f.name}`, '').replace('GPT-', '')}</button>)}</div>
            </div>
          ))}
        </div>
      ))}
      <div className="family">
        <p><b>Another model</b><small>{choice.provider === 'microsoft' ? 'Or a deployment with its own name' : 'Any other the company offers'}</small></p>
        <div className="qn-seg"><button type="button" aria-pressed={other} aria-expanded={other} onClick={() => setOther(true)}>Type its name</button></div>
      </div>
      {other && <div className="qn-field"><label htmlFor="other-model">Model name, as {PROVIDERS[choice.provider].name} writes it</label><input id="other-model" value={text} onChange={(e) => { setText(e.target.value); onPick({ ...choice, model: e.target.value.trim() || PROVIDERS[choice.provider].start }); }} placeholder={PROVIDERS[choice.provider].start} autoComplete="off" spellCheck={false} /></div>}
    </div>
  );
}

/** Pick a company and a model, then see how to get a key for it. */
export function ModelKey({ choice, onPick }: { choice: Choice; onPick: (choice: Choice) => void }) {
  const { name, about, start } = PROVIDERS[choice.provider];
  const model: Model = modelsAt(choice.provider).find((m) => m.id === choice.model) ?? { id: choice.model, name: choice.model };
  const price = listPrice(model.id);
  return (
    <>
      <div className="pick">
        <span id="company" className="qn-label">Company</span>
        <div className="qn-tiles four" role="group" aria-labelledby="company">{PROVIDER_IDS.map((id) => <button key={id} type="button" className="qn-tile" aria-pressed={choice.provider === id} onClick={() => onPick({ provider: id, model: PROVIDERS[id].start })}><Logo name={id} />{PROVIDERS[id].name}</button>)}</div>
        <p className="qn-soft qn-small">{about}</p>
      </div>
      <div className="pick">
        <span id="model" className="qn-label">Model</span>
        <Models key={choice.provider} choice={choice} onPick={onPick} />
        <p className="qn-small" role="status"><b>{model.name}</b><span className="qn-soft">{price ? `: ${money(price.read)} per million tokens it reads, ${money(price.write)} per million it writes.` : ': we don’t know its price, so its reviews won’t count towards a budget.'}{keepsData(model.id) && ` It needs an account that keeps data for 30 days${choice.provider === 'amazon' ? ', which you turn on at Amazon first' : ''}.`}{model.id === start && ' This is the one we start with.'}</span></p>
      </div>
      <h3 className="qn-label">Get your key from <Named logo={choice.provider}>{name}</Named></h3>
      <ol className="qn-steps">{KEY_STEPS[choice.provider](model).map((step, i) => <li key={i}><div>{step}</div></li>)}</ol>
    </>
  );
}

/** Writes the .env for them. The keys themselves are never typed into a page. */
function EnvFile({ choice: { provider, model } }: { choice: Choice }) {
  const [github, setGithub] = useState(false);
  const text = [...envLines(provider, model), ...(github ? ['GITHUB_TOKEN=paste-your-token-here'] : [])].join('\n');
  return (
    <>
      <div className="choices one">
        <div><span id="hub" className="qn-label"><Named logo="github">Private GitHub repositories</Named></span><div className="qn-seg" role="group" aria-labelledby="hub">{[false, true].map((on) => <button key={String(on)} type="button" aria-pressed={github === on} onClick={() => setGithub(on)}>{on ? 'Yes' : 'Not now'}</button>)}</div><p className="qn-soft qn-small">Public repositories and zip files work without it.</p></div>
      </div>
      {github && <p><Out to="https://github.com/settings/personal-access-tokens/new">Create a fine-grained GitHub token</Out>. Choose the repositories, and under Permissions give it read-only access to Contents.</p>}
      <p>Copy the example file, then open <code>.env</code> in a text editor:</p>
      <Code text="cp .env.example .env" />
      <p>Replace everything in it with this:</p>
      <Code text={text} />
      <EnvBlanks provider={provider} github={github} />
      <More title="I can’t see the .env file">
        <p>Files that start with a dot are often hidden. In Finder, press Cmd+Shift+. to show them. In Windows Explorer, turn on View, Show, Hidden items. It sits next to <code>package.json</code>.</p>
      </More>
      <More title="What each line is for">
        <dl className="qn-facts">
          <div><dt><code>LLM_PROVIDER</code></dt><dd>The company your key is from.</dd></div>
          <div><dt><code>LLM_API_KEY</code></dt><dd>Required. Lets QA Ninja use the model, billed to your {PROVIDERS[provider].name} account.</dd></div>
          <div><dt><code>LLM_MODEL</code></dt><dd>Which model reads your code.{provider === 'microsoft' && ' It has to match your deployment’s name.'}</dd></div>
          {provider === 'microsoft' && <div><dt><code>LLM_ENDPOINT</code></dt><dd>Required. The address of your own Microsoft resource.</dd></div>}
          {provider === 'amazon' && <div><dt><code>LLM_REGION</code></dt><dd>The AWS region to use. Any region that has Amazon Bedrock works.</dd></div>}
          <div><dt><code>GITHUB_TOKEN</code></dt><dd>Optional. Lists your repositories and opens private ones.</dd></div>
        </dl>
      </More>
    </>
  );
}

/** What to fill in after pasting the text. */
export function EnvBlanks({ provider, github = false }: { provider: ProviderId; github?: boolean }) {
  return <p>Put your real key in place of <code>{KEY_PLACEHOLDER}</code>{provider === 'microsoft' && <>{github ? ',' : ' and'} the Target URI in place of <code>{ENDPOINT_PLACEHOLDER}</code></>}{github && <>{provider === 'microsoft' && ','} and your token in place of <code>paste-your-token-here</code></>}. Save the file.</p>;
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return <li><div><h2 className="qn-heading">{title}</h2>{children}</div></li>;
}

/**
 * Everything needed before the first review, in order. Shown in place of every page until a key is there.
 * `hosted` is for a copy that was put on a website: it can't review anything, so it explains how to run your own.
 */
export function Guide({ hosted = false }: { hosted?: boolean }) {
  const { data: status } = useLive<Status>(hosted ? null : '/api/status', () => 3000);
  const [way, setWay] = useState<Way>('docker');
  // Until they pick one here, show the company their .env already names.
  const [picked, setPicked] = useState<Choice | null>(null);
  const choice = picked ?? (status ? { provider: status.provider, model: status.model } : FIRST_CHOICE);
  const ready = status?.ready ?? false;
  // The server decides what each page shows, so ask it again.
  useEffect(() => {
    if (ready) window.location.reload();
  }, [ready]);
  return (
    <Frame bare>
      <Mark size={64} />
      <h1 className="qn-title working">{hosted ? 'Run QA Ninja on your computer' : 'Set up QA Ninja'}</h1>
      <p className="lead">{hosted
        ? 'QA Ninja reads a project, writes the test plan and tells you if it’s ready to release. It reads private code and has no sign-in, so it runs on your own computer and not on this website. These steps get you there.'
        : 'It’s running, and it needs one thing from you: a key for the AI model that reads your code. Three steps, and this page moves on by itself once the key is there.'}</p>
      <ol className="qn-guide part">
        {hosted && (
          <Step title="Get the code">
            <p>How do you want to run it?</p>
            <Ways way={way} onPick={setWay} />
            <p>{WAYS[way].need} Then open a terminal and run:</p>
            <Code text={GET_CODE} />
          </Step>
        )}
        <Step title="Choose a model and get a key"><ModelKey choice={choice} onPick={setPicked} /></Step>
        <Step title="Fill in your .env file"><p>This file holds your settings and stays on your computer. We’ve written it for what you chose above.</p><EnvFile choice={choice} /></Step>
        <Step title={hosted ? 'Start it' : 'Restart QA Ninja'}>
          {!hosted && <><p>It reads <code>.env</code> once, when it starts.</p><Ways way={way} onPick={setWay} /><p>{WAYS[way].again}</p></>}
          <Code text={hosted || way === 'docker' ? WAYS[way].start : 'npm start'} />
          {hosted ? <p>Then open <code>http://localhost:3000</code> in your browser. The first start takes a few minutes.</p> : <p className="qn-soft" role="status">{status ? status.problem ?? 'No key found yet. This page checks every few seconds.' : 'Waiting for QA Ninja to start again.'}</p>}
        </Step>
      </ol>
      <section className="part">
        <h2 className="qn-heading">Good to know</h2>
        <More title="What it costs">
          <p>Each review is billed to your {PROVIDERS[choice.provider].name} account, and bigger projects cost more. Try a small one first. QA Ninja keeps track of what every review cost, and you can set a monthly budget.</p>
        </More>
        <More title="Where your code goes">
          <p>To {PROVIDERS[choice.provider].name} for the review, and nowhere else. Reviews and a copy of the code stay on your computer until you delete them.</p>
        </More>
        {!hosted && choice.provider === 'anthropic' && <More title="I’m signed in with the ant command line tool"><p>Then you don’t need a key. In <code>.env</code>, write <code>LLM_API_KEY={SIGNED_IN}</code> and start QA Ninja without Docker.</p></More>}
      </section>
      {hosted && <div className="part"><a className="qn-btn secondary" href={REPO} target="_blank" rel="noreferrer"><Logo name="github" />See it on GitHub</a></div>}
    </Frame>
  );
}
