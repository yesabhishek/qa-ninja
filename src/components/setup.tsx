'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useLive } from './api';
import { Tag, Tick, Todo } from './brand';
import { Code } from './copy';
import { Frame } from './frame';
import { GET_CODE, Guide, More, WAYS, Ways, type Status, type Way } from './guide';

function Check({ name, state, done, children }: { name: string; state: string; done: boolean; children: ReactNode }) {
  return <li>{done ? <Tick /> : <Todo />}<div><header><h2 className="qn-label">{name}</h2><span className="qn-soft qn-small">{state}</span></header>{children}</div></li>;
}

const HELP: [string, string][] = [
  ['It says no model key was found', 'Check that the file is named .env, sits next to package.json, and has LLM_API_KEY filled in. Then restart. QA Ninja reads the file once, when it starts.'],
  ['Port 3000 is taken', 'Without Docker, start it with: npm start -- -p 3001. With Docker, change 127.0.0.1:3000:3000 to 127.0.0.1:3001:3000 in docker-compose.yml.'],
  ['The project is too large', 'QA Ninja reads up to about 4 million characters of code. Zip one app or service and review that.'],
  ['A review stopped halfway', 'Open it and choose Continue. Finished areas are kept, so you don’t pay for them twice.'],
];

export function Setup() {
  const { data: status, error, reload } = useLive<Status>('/api/status');
  const [way, setWay] = useState<Way>('docker');
  if (status && !status.hasKey) return <Guide onReady={reload} />;
  return (
    <Frame>
      <h1 className="qn-title">{status ? 'You’re ready to review' : 'Setup'}</h1>
      <p className="lead">QA Ninja runs on your computer and reads its settings from the <code>.env</code> file in its folder. No keys are typed on this page.</p>
      {error && <p className="problem" role="alert">{error}</p>}
      {status && (
        <ul className="qn-checks part">
          <Check name="AI model" done state="Key added">
            <p className="qn-soft">Reviews use {status.model}. The first one checks that the key works. To use another Claude model, set <code>LLM_MODEL</code>.</p>
          </Check>
          <Check name="GitHub" done={status.github} state={status.github ? 'Token added' : 'Optional'}>
            {status.github ? <p className="qn-soft">Your repositories are listed when you start a review.</p> : (
              <><p className="qn-soft">Public repositories and zip files work without it. Add it to list your own and open private ones.</p>
                <ol className="qn-steps">
                  <li><div><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create a fine-grained token</a>. Choose the repositories and give it read-only access to Contents.</div></li>
                  <li><div>Paste it after this line in <code>.env</code>, then restart<Code text="GITHUB_TOKEN=" /></div></li>
                </ol></>
            )}
          </Check>
        </ul>
      )}
      {status && <div className="part row"><Link className="qn-btn primary" href="/">Review a project</Link><Link className="qn-btn secondary" href="/costs">Set a budget</Link></div>}

      <section className="part">
        <h2 className="qn-heading">Good to know</h2>
        <More title="What it costs, and where your code goes">
          <p>Each review uses your Anthropic account and costs money: the bigger the project, the more it costs. Try a small project first. <Link href="/costs">Costs and budget</Link> shows what each review cost and warns you when a monthly budget is nearly used.</p>
          <p>Your code goes to the model for the review and nowhere else. Reviews and a copy of the code stay on this computer until you delete them.</p>
          <p>The default model needs 30-day data retention on your Anthropic account. If yours has zero data retention, set <code>LLM_MODEL=claude-opus-5-5</code>.</p>
        </More>
        <More title="How the verdict is decided">
          <p>QA Ninja splits the project into areas, writes test cases for each, and settles each case by reading the code. It never runs your project. Cases that reading can’t settle are left for you to run and mark.</p>
          <p>Every passed or failed case cites the lines behind it. Each quote is looked up in your files first, and a result whose quote isn’t there is left for a person.</p>
          <dl className="qn-facts">
            <div><dt><Tag kind="ship" /></dt><dd>85 or more, no blockers, and every essential case settled</dd></div>
            <div><dt><Tag kind="fix" /></dt><dd>60 or more, with something above still missing</dd></div>
            <div><dt><Tag kind="hold" /></dt><dd>Under 60, or nothing settled yet</dd></div>
          </dl>
          <p>The score is the average of the methods used. Essential cases count three times, important ones twice. It helps you decide, and it isn’t a guarantee.</p>
        </More>
        <More title="Run it on another computer">
          <Ways way={way} onPick={setWay} />
          <p>{WAYS[way].need}</p>
          <ol className="qn-steps">
            <li><div>Get the code and make your <code>.env</code><Code text={`${GET_CODE}\ncp .env.example .env`} /></div></li>
            <li><div>Paste your model key into <code>.env</code></div></li>
            <li><div>Start it<Code text={WAYS[way].start} /></div></li>
            <li><div>Open localhost:3000</div></li>
          </ol>
        </More>
        {HELP.map(([q, a]) => <More key={q} title={q}><p>{a}</p></More>)}
      </section>
    </Frame>
  );
}
