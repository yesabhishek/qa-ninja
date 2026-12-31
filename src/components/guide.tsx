'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useLive } from './api';
import { Icon, Mark } from './brand';
import { Code } from './copy';
import { Frame } from './frame';

export interface Status { hasKey: boolean; model: string; github: boolean }

const REPO = 'https://github.com/yesabhishek/qa-ninja';
export const GET_CODE = `git clone ${REPO}.git\ncd qa-ninja`;
export const WAYS = {
  docker: { name: 'Docker', need: <>You need <a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Git</a> and <a href="https://www.docker.com/products/docker-desktop/" target="_blank" rel="noreferrer">Docker Desktop</a>, with Docker open.</>, start: 'docker compose up --build', again: 'Run this in the qa-ninja folder. If it’s already running, press Ctrl+C there first.' },
  local: { name: 'Without Docker', need: <>You need <a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer">Git</a> and <a href="https://nodejs.org/en/download" target="_blank" rel="noreferrer">Node.js</a> 22 or newer.</>, start: 'npm install\nnpm run build\nnpm start', again: 'In the terminal where QA Ninja runs, press Ctrl+C, then start it again.' },
} as const;
export type Way = keyof typeof WAYS;

export function Ways({ way, onPick }: { way: Way; onPick: (way: Way) => void }) {
  return <div className="qn-seg" role="group" aria-label="How to run it">{(Object.keys(WAYS) as Way[]).map((k) => <button key={k} type="button" aria-pressed={way === k} onClick={() => onPick(k)}>{WAYS[k].name}</button>)}</div>;
}

export const More = ({ title, children }: { title: string; children: ReactNode }) => <details className="qn-more"><summary><Icon name="right" />{title}</summary><div className="inside">{children}</div></details>;

const MODELS = [
  ['claude-opus-5-6', 'Opus 5.6', 'The default.'],
  ['claude-sonnet-5-6', 'Sonnet 5.6', 'Half the price of Opus for the same number of tokens.'],
] as const;

/** Writes the .env for them. The keys themselves are never typed into a page. */
function EnvFile() {
  const [model, setModel] = useState<string>(MODELS[0][0]);
  const [github, setGithub] = useState(false);
  const text = [`LLM_API_KEY=paste-your-key-here`, `LLM_MODEL=${model}`, ...(github ? ['GITHUB_TOKEN=paste-your-token-here'] : [])].join('\n');
  return (
    <>
      <div className="choices">
        <div><span id="model" className="qn-label">Model</span><div className="qn-seg" role="group" aria-labelledby="model">{MODELS.map(([id, name]) => <button key={id} type="button" aria-pressed={model === id} onClick={() => setModel(id)}>{name}</button>)}</div><p className="qn-soft qn-small">{MODELS.find(([id]) => id === model)![2]}</p></div>
        <div><span id="hub" className="qn-label">Private GitHub repositories</span><div className="qn-seg" role="group" aria-labelledby="hub">{[false, true].map((on) => <button key={String(on)} type="button" aria-pressed={github === on} onClick={() => setGithub(on)}>{on ? 'Yes' : 'Not now'}</button>)}</div><p className="qn-soft qn-small">Public repositories and zip files work without it.</p></div>
      </div>
      {github && <p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create a fine-grained GitHub token</a>. Choose the repositories, and under Permissions give it read-only access to Contents.</p>}
      <p>Copy the example file, then open <code>.env</code> in a text editor:</p>
      <Code text="cp .env.example .env" />
      <p>Replace everything in it with this:</p>
      <Code text={text} />
      <p>Put your real key in place of <code>paste-your-key-here</code>{github && <>, and your token in place of <code>paste-your-token-here</code></>}. Save the file.</p>
      <More title="I can’t see the .env file">
        <p>Files that start with a dot are often hidden. In Finder, press Cmd+Shift+. to show them. In Windows Explorer, turn on View, Show, Hidden items. It sits next to <code>package.json</code>.</p>
      </More>
      <More title="What each line is for">
        <dl className="qn-facts">
          <div><dt><code>LLM_API_KEY</code></dt><dd>Required. Lets QA Ninja use a Claude model, billed to your Anthropic account.</dd></div>
          <div><dt><code>LLM_MODEL</code></dt><dd>Optional. Which Claude model reads your code.</dd></div>
          <div><dt><code>GITHUB_TOKEN</code></dt><dd>Optional. Lists your repositories and opens private ones.</dd></div>
        </dl>
      </More>
    </>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return <li><div><h2 className="qn-heading">{title}</h2>{children}</div></li>;
}

/**
 * Everything needed before the first review, in order. Shown until a key is there.
 * `hosted` is for a copy that was put on a website: it can't review anything, so it explains how to run your own.
 */
export function Guide({ hosted = false, onReady }: { hosted?: boolean; onReady?: () => void }) {
  const { data: status } = useLive<Status>(hosted ? null : '/api/status', () => 3000);
  const [way, setWay] = useState<Way>('docker');
  const ready = status?.hasKey ?? false;
  useEffect(() => {
    if (ready) onReady?.();
  }, [ready, onReady]);
  return (
    <Frame bare={hosted}>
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
        <Step title="Create your model key">
          <ol className="qn-steps">
            <li><div>Sign in to the <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">Claude Console</a>, or create an account. It’s separate from a claude.ai login.</div></li>
            <li><div>Add credit under <a href="https://platform.claude.com/spending/billing" target="_blank" rel="noreferrer">Billing</a>. Reviews are paid from it.</div></li>
            <li><div>Choose Create key and copy it. You only see it once.</div></li>
          </ol>
        </Step>
        <Step title="Fill in your .env file"><p>This file holds your settings and stays on your computer. Choose what you want and we’ll write it for you.</p><EnvFile /></Step>
        <Step title={hosted ? 'Start it' : 'Restart QA Ninja'}>
          {!hosted && <><p>It reads <code>.env</code> once, when it starts.</p><Ways way={way} onPick={setWay} /><p>{WAYS[way].again}</p></>}
          <Code text={hosted || way === 'docker' ? WAYS[way].start : 'npm start'} />
          {hosted ? <p>Then open <code>http://localhost:3000</code> in your browser. The first start takes a few minutes.</p> : <p className="qn-soft" role="status">{status ? 'No key found yet. This page checks every few seconds.' : 'Waiting for QA Ninja to start again.'}</p>}
        </Step>
      </ol>
      <section className="part">
        <h2 className="qn-heading">Good to know</h2>
        <More title="What it costs">
          <p>Each review is paid from your Anthropic account, and bigger projects cost more. Try a small one first. QA Ninja keeps track of what every review cost, and you can set a monthly budget.</p>
        </More>
        <More title="Where your code goes">
          <p>To the model for the review, and nowhere else. Reviews and a copy of the code stay on your computer until you delete them.</p>
        </More>
        {!hosted && <More title="I’m signed in with the ant command line tool"><p>Then you don’t need a key here. <a href="/?skip">Go to the import page</a>.</p></More>}
      </section>
      <div className="part">{hosted ? <a className="qn-btn secondary" href={REPO} target="_blank" rel="noreferrer">See it on GitHub</a> : <Link className="qn-btn secondary" href="/reviews/sample/report">Look at a sample report first</Link>}</div>
    </Frame>
  );
}
