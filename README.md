<img src="design/logo/mark.svg" width="72" alt="">

# QA Ninja

AI writes code faster than anyone can check it. QA Ninja reads a project before you release it, writes the test plan, and stamps a verdict: **Ship it**, **Fix first** or **Hold**. Every problem comes with the lines that cause it and a way to fix it.

It runs on your own machine. You need one API key.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/report-dark.png">
  <img src="docs/screens/report.png" alt="A report: the Fix first stamp, a score of 71, the problems on the left, and the open one on the right with the code behind it">
</picture>

## Start

```bash
git clone https://github.com/yesabhishek/qa-ninja.git
cd qa-ninja
cp .env.example .env
```

Open `.env` and paste in your model key. Then start it one of two ways.

With Docker:

```bash
docker compose up --build
```

Without Docker (Node.js 22 or newer):

```bash
npm install
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). The Setup page ticks off what's connected and explains what's left. There's a sample report to look at before you add a key.

<img src="docs/screens/setup.png" alt="The setup page: the AI model is still to do, with a link to create a key and the line to paste it after. GitHub is optional">

## Settings

| Setting | Needed? | What it does |
|---|---|---|
| `LLM_API_KEY` | Yes | Your Anthropic API key, from the [Claude Console](https://platform.claude.com/settings/keys) |
| `LLM_MODEL` | Has a default | Which Claude model reads your code. Default: `claude-opus-5-6` |
| `GITHUB_TOKEN` | To connect GitHub | Lists your repositories and opens private ones. Use a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with read-only access to Contents |

Restart after changing `.env`.

## What a review does

**1. Import.** Paste a GitHub link, pick from your repositories, or drop in a zip.

<img src="docs/screens/import.png" alt="The import page asks “Is it ready for production?” with a choice of GitHub or a zip file">

**2. Map and plan.** It works out what the project is, its stack and its data model, splits it into areas, and writes test cases for each: functional, security, data, performance, accessibility and error handling. Then it settles each case by reading the code: passed, failed, or needs a person.

<img src="docs/screens/plan.png" alt="The test plan: cases grouped by area with their results, and the open case with its code, steps and expected result">

**3. Report.** A verdict, a score, and every problem with its cause, how to see it, and how to fix it.

<img src="docs/screens/finding.png" width="640" alt="One finding: what happens, the cited line of code, how to see it yourself, and the suggested change">

You can mark cases yourself after running them, and the verdict updates. Download the report as Markdown, or copy a single finding as a ticket or as a prompt for your coding assistant.

### Every result points at the code

Each passed or failed case cites the file and lines behind it. QA Ninja looks up every quote in your files and takes the line numbers from there, not from the model. If a quote can't be found, it's thrown away, and a result with no quotes left becomes "needs a person".

Click a citation to open the file at those lines. For GitHub projects it also links to the exact commit that was read.

This proves the cited code exists. It doesn't prove the model understood it, so read the lines before you act on them.

### How the verdict is decided

The model never picks the score. The app works it out from the case results.

| Verdict | When |
|---|---|
| Ship it | 85 or more, no blockers, and every essential case settled |
| Fix first | 60 or more, with something above still missing |
| Hold | Under 60, or nothing settled yet |

The score is the average of the methods used. Essential cases count three times, important ones twice.

## What it doesn't do

- **It never runs your project.** Anything that depends on timing, configuration, outside services or how a screen looks is left to a person.
- **It can be wrong.** It can miss problems or flag code that's fine. Use the verdict to help you decide, not to decide for you.
- It reads up to about 4 million characters of code at a time. For bigger repositories, zip one app or service.

## Cost and privacy

- Reviews use your own Anthropic account and cost money: bigger projects cost more. Every report shows the tokens it used. You can stop a review at any time and continue later without paying twice for finished areas.
- Your code goes to Anthropic for the review and nowhere else. Reviews and a copy of the code stay in `data/`, or in the `reviews` volume with Docker. Deleting a review deletes its copy.
- The default model needs 30-day data retention on your Anthropic account. If yours has zero data retention, set `LLM_MODEL=claude-opus-5-5`.
- If the model declines a request for safety reasons, the request can be answered by another Claude model instead.
- Files that usually hold secrets, such as `.env` and private keys, are never read. Secrets written inside ordinary source files are sent with the rest of the code.
- QA Ninja has no sign-in. It only answers on your own computer, so don't put it on a public server.

## Work on it

```bash
npm run dev
npm test
npm run typecheck
```

To try the whole flow without a key, run the stand-in model in one terminal:

```bash
node tests/mock-model.ts 4010
```

and QA Ninja in another:

```bash
ANTHROPIC_BASE_URL=http://127.0.0.1:4010 LLM_API_KEY=test npm run dev
```

| Where | What |
|---|---|
| `src/lib/engine.ts` | The review steps, prompts and citation checks |
| `src/lib/score.ts` | The score and verdict |
| `src/lib/llm.ts` | The only file that talks to a model |
| `src/lib/zip.ts`, `github.ts`, `files.ts` | Import, and which files are read |
| `src/components` | The screens |
| `design` | Brand, tokens and components. See [DESIGN.md](DESIGN.md) |

## Licence

[MIT](LICENSE)
