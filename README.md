<img src="design/logo/mark.svg" width="72" alt="">

# QA Ninja

AI writes code faster than anyone can check it. QA Ninja reads a project before you release it, writes the test plan, and stamps a verdict: **Ship it**, **Fix first** or **Hold**. Every problem comes with the lines that cause it and a way to fix it.

It runs on your own machine. You need one API key, from one of these companies:

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/anthropic-dark.svg"><img src="docs/logos/anthropic.svg" width="20" height="20" alt=""></picture> Anthropic &nbsp;&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" width="20" height="20" alt=""></picture> OpenAI &nbsp;&nbsp; <img src="docs/logos/microsoft.svg" width="20" height="20" alt=""> Microsoft &nbsp;&nbsp; <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/amazon-dark.svg"><img src="docs/logos/amazon.svg" width="20" height="20" alt=""></picture> Amazon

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

Open `.env` and paste in your key ([where to get one](#get-a-key)). Then start it one of two ways.

<img src="docs/logos/docker.svg" width="20" height="20" alt=""> With Docker:

```bash
docker compose up --build
```

Without Docker (Node.js 22 or newer):

```bash
npm install
npm run build
npm start
```

Open [localhost:3000](http://localhost:3000). Until there's a key, every page is a step-by-step guide: where to get one, a ready-made `.env` to copy, and how to restart. Once the key is there, it moves on by itself and the rest of the app opens, with a sample report in the menu.

<img src="docs/screens/setup.png" alt="The setup guide. Step 1: choose Anthropic, OpenAI, Microsoft or Amazon, then one of its models. OpenAI is chosen, with its Astra, Sol, Terra, Luna and earlier models listed by version, the price of the chosen one, and how to get a key">

## Settings

| Setting | Needed? | What it does |
|---|---|---|
| `LLM_PROVIDER` | Has a default | The company your key is from: `anthropic` (default), `openai`, `microsoft` or `amazon` |
| `LLM_API_KEY` | Yes | Your key from that company |
| `LLM_MODEL` | Has a default | Which model reads your code ([the list](#models)) |
| `LLM_ENDPOINT` | Microsoft only | The Target URI shown next to your key |
| `LLM_REGION` | Amazon only | The AWS region. Default: `us-east-1` |
| `GITHUB_TOKEN` | To connect GitHub | Lists your repositories and opens private ones. Use a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with read-only access to Contents |

Restart after changing `.env`.

### Get a key

Pick one. The setup page has the same steps and writes the `.env` text for your choice.

#### <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/anthropic-dark.svg"><img src="docs/logos/anthropic.svg" width="20" height="20" alt=""></picture> Anthropic

Create a key in the [Claude Console](https://platform.claude.com/settings/keys) and add credit under [Billing](https://platform.claude.com/spending/billing). If you've signed in on this computer with `ant auth login` and run QA Ninja without Docker, write `LLM_API_KEY=ant` instead of a key.

```bash
LLM_PROVIDER=anthropic
LLM_API_KEY=paste-your-key-here
LLM_MODEL=claude-opus-5-6
```

#### <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" width="20" height="20" alt=""></picture> OpenAI

Create a key on the [OpenAI Platform](https://platform.openai.com/api-keys) and add credit under [Billing](https://platform.openai.com/settings/organization/billing/overview). A ChatGPT plan doesn't cover this.

```bash
LLM_PROVIDER=openai
LLM_API_KEY=paste-your-key-here
LLM_MODEL=gpt-6.3-astra
```

#### <img src="docs/logos/microsoft.svg" width="20" height="20" alt=""> Microsoft

In [Microsoft Foundry](https://ai.azure.com/), deploy a GPT or Claude model. Then open it under Build, Models: the Details tab has the Key and the Target URI. `LLM_MODEL` is the deployment's name. Claude models need a paid Azure subscription.

```bash
LLM_PROVIDER=microsoft
LLM_API_KEY=paste-your-key-here
LLM_MODEL=gpt-6.3-astra
LLM_ENDPOINT=https://your-resource-name.services.ai.azure.com
```

#### <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/amazon-dark.svg"><img src="docs/logos/amazon.svg" width="20" height="20" alt=""></picture> Amazon

Create a [long-term API key](https://console.aws.amazon.com/bedrock/home#/api-keys/long-term/create) in the Amazon Bedrock console. Claude and GPT models both work, with the names Bedrock uses.

```bash
LLM_PROVIDER=amazon
LLM_API_KEY=paste-your-key-here
LLM_MODEL=global.anthropic.claude-opus-5-5
LLM_REGION=us-east-1
```

### Models

The setup page lists these with their prices and writes the exact name for you. You can also type the name of any other model.

| Family | Versions | Good for |
|---|---|---|
| Claude Opus | 5.6, 5.5, 5, 4.8, 4.7, 4.6 | A good first choice |
| Claude Sonnet | 5.6, 5.5, 5, 4.6 | Quicker, at about half the price |
| Claude Fable | 5.2, 5.1, 5 | The hardest projects |
| Claude Haiku | 5.5, 4.5 | A cheap first look |
| GPT Astra | 6.3, 6.2, 6 | The hardest projects |
| GPT Sol | 6.2, 6.1, 6, 5.6 | Everyday reviews |
| GPT Terra | 6.1, 5.6 | Quick and cheaper |
| GPT Luna | 6, 5.6 | A cheap first look |
| Earlier GPT | 5.5, 5.4, 5.4 mini, 5.2 | |

Anthropic has the Claude models, OpenAI the GPT ones, and Microsoft both. Amazon has both too, except Claude Opus 4.6, Sonnet 4.6 and Haiku 4.5, and GPT-5.4 mini and 5.2.

## What a review does

**1. Import.** Paste a GitHub link, pick from your repositories, or drop in a zip.

<img src="docs/screens/import.png" alt="The import page asks “Is it ready for production?” with a choice of GitHub or a zip file">

**2. Map and plan.** It works out what the project is, its stack and its data model, splits it into areas, and writes test cases for each: functional, security, data, performance, accessibility and error handling. Then it settles each case by reading the code: passed, failed, or needs a person.

<img src="docs/screens/plan.png" alt="The test plan: cases grouped by area with their results, and the open case with its code, steps and expected result">

**3. Report.** A verdict, a score, and every problem with its cause, how to see it, and how to fix it.

<img src="docs/screens/finding.png" width="640" alt="One finding: what happens, the cited line of code, how to see it yourself, and the suggested change">

**4. Keep track.** Your reviews are grouped by project, newest first. Filter them by project, verdict or date, and open any earlier report. Each report links to the one before it.

<img src="docs/screens/reviews.png" alt="Your reviews: 103 reviews in 12 projects, one line each, with filters for project, verdict and date. One project is open and lists its earlier reports with what each cost">

You can mark cases yourself after running them, and the verdict updates. You can also copy a single finding as a ticket or as a prompt for your coding assistant.

**5. Share it.** Download the report as a PDF audit report: the verdict, results by category, every finding with its code and fix, every test, what's left for a person to check, and a place to sign.

<img src="docs/screens/pdf.png" alt="Three pages of the PDF audit report: the summary with the Fix first stamp and the results by category, the list of findings, and findings in detail with the code behind them">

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

## Costs and budget

Reviews use your own account with the company you chose and cost money: bigger projects cost more. **Menu, Costs and budget** shows the tokens and dollars each review used, by month and by project.

<img src="docs/screens/costs.png" alt="Costs: $77.17 spent in December of a $92 budget, 83% used, then the total, tokens and cost of each project">

Set a monthly budget and a notice appears in the app at 80%, and again when it's used up. It's a warning only: it doesn't stop a review.

- Costs are the tokens each answer reports, multiplied by the list prices of [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) and [OpenAI](https://developers.openai.com/api/docs/pricing). Microsoft and Amazon charge the same for their global routes. Amazon's regional routes cost 10% more, which is counted; Microsoft's do too, but QA Ninja can't tell which kind you have. Taxes and discounts aren't included, so your invoice can differ. The prices are in `src/lib/costs.ts`.
- If you stop a review, the last requests are cut off before their full use is reported. Those costs say "at least".
- Deleting a review keeps its cost in the month.
- It can't see the credit left on your account. The Costs page links to where yours is.

## Privacy

- You can stop a review at any time and continue later without paying twice for finished areas.
- Your code goes to the company you chose for the review and nowhere else. Reviews, costs and a copy of the code stay in `data/`, or in the `reviews` volume with Docker. Deleting a review deletes its copy.
- Claude Opus 5.6 and the Fable models need 30-day data retention on your account. If yours has zero data retention, use Opus 5.5 with `LLM_MODEL=claude-opus-5-5`. On Amazon, Opus 5.5 is already the default.
- Requests to GPT models ask for the answer not to be stored.
- If a Claude model at Anthropic declines a request for safety reasons, another Claude model can answer it instead.
- Files that usually hold secrets, such as `.env` and private keys, are never read. Secrets written inside ordinary source files are sent with the rest of the code.
- QA Ninja has no sign-in. It only answers on your own computer, so don't put it on a public server. If you do, for example on Vercel, visitors only see how to run their own copy.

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
| `src/lib/llm.ts`, `claude.ts`, `gpt.ts` | The only files that talk to a model |
| `src/lib/providers.ts` | The companies, their models and what `.env` has to say |
| `src/lib/report.tsx`, `src/print` | The PDF report, its fonts and logo |
| `src/lib/costs.ts`, `ledger.ts` | Prices, the budget, and the record of what was spent |
| `src/lib/zip.ts`, `github.ts`, `files.ts` | Import, and which files are read |
| `src/components` | The screens |
| `design` | Brand, tokens and components. See [DESIGN.md](DESIGN.md) |

## Licence

[MIT](LICENSE). The fonts are under the [SIL Open Font License](src/print/OFL.txt).

Company and product logos belong to their owners. They're here to show what QA Ninja works with, and don't mean those companies endorse it.
