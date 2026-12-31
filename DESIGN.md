# QA Ninja design system

Status: approved 31 December 2026. The app uses these files directly.

- See it: open [design/index.html](design/index.html) in a browser
- Values: [design/tokens.css](design/tokens.css)
- Components: [design/components.css](design/components.css)
- Logo files: [design/logo](design/logo)

## What we're designing for

QA Ninja is an open source tool that runs on your own machine. You connect GitHub or upload a zip. It works out the stack and structure, splits the project into areas, writes the test plan and test cases, and gives a release verdict with fixes.

It's for QA people and developers deciding whether a build, often one written with AI, can go to production.

**The one thing to remember:** the stamp. Every review ends in a clear verdict.

References: Notion (document-like, quiet interface), Granola (calm paper), Wispr Flow (personality). We share their calm and use our own mark, colour and stamp.

## Principles

1. **A desk, and paper on it.** The page is the desk. Lists lie on it with no box around them. Only the thing being read is a sheet.
2. **One main action per screen, in ink.** Everything else is outlined, quiet or a link.
3. **The indigo pencil means two things:** where you are, and what came from your code. It never decorates.
4. **Say it as a question or a plain sentence.** "Does this cover what matters?", not "Test plan overview".
5. **List on the left, open item on the right.** Picking a row never moves the list. On small screens the item covers it.
6. **Show the source next to the claim.** The cited lines come before the fix.
7. **Fold away what most people don't need.** It opens in place, and the summary says what's inside.
8. **The stamp is the only loud thing.**
9. **One line per project until it's opened.** Ten projects with ten reports each still fit on one screen. Filters narrow the list, and the address keeps them.
10. **Setup comes before everything.** Without a key, or on a website, every page is the setup guide and the menu holds only the theme. Nobody sees a page that can't work yet.

## Logo

The Q is a ninja. The masked head is the bowl, the headband knot is the tail.

- Use `mark.svg` on light, `mark-on-indigo.svg` on brand blue, `mark-dark.svg` on dark.
- Smallest size: 16px. Keep clear space of half the head's width around it.
- The eyes carry state: ready, reading, ship it, fix first, hold, asleep (empty). Only the reading state moves.
- Don't recolour the head, remove the knot, or use the mark as a bullet or pattern.

### Other companies' logos

Show the logo wherever a company or product is named as a choice, a source or a place your code goes: Anthropic, OpenAI, Microsoft, Amazon, Claude, GitHub, Docker, Git and Node.js. They're in [src/lib/logos.ts](src/lib/logos.ts).

- Always next to the name, never instead of it.
- In their own colours. One-colour logos take the text colour, so they work in both themes.
- Never larger than our own mark on the same screen.

## Colour

Warm paper, ink and one indigo pencil. Every token has a light and a dark value in [tokens.css](design/tokens.css).

| Token | Use |
|---|---|
| `--desk`, `--paper`, `--wash` | The page; the open item and floating bars; code, hover and notes |
| `--ink`, `--ink-2` | Text; secondary text |
| `--action` | The main button. Ink, not a colour |
| `--pencil`, `--pencil-wash` | Links, the current step, the chosen row, cited lines |
| `--ship`, `--fix`, `--hold` and `-wash` | Results and severities only |
| `--ship-seal`, `--fix-seal`, `--hold-seal` | Stamps. The same in both themes, like real ink |
| `--knot` | The headband. Never a status |

Never use colour alone: every status has a word and its own shape.

## Type

Sans-serif only.

| Role | Font | Notes |
|---|---|---|
| Titles, scores, logo | Gabarito 450 (logo 600, stamps 700) | Large and light, 24px and up |
| Interface and body | Hanken Grotesk 400 to 600 | Body 16px, labels 15px, small 14px |
| Code, commands, paths | JetBrains Mono 400 | Nowhere else |

Sentence case everywhere. No all-caps labels. The app ships its own copies of the fonts, so it works offline. Only `design/index.html` loads them from Google.

## Verdicts

| Verdict | Rule | Stamp shape |
|---|---|---|
| Ship it | 85 or more, no blockers, and every essential case settled | Circle |
| Fix first | 60 or more, with something above still missing | Rounded square |
| Hold | Under 60, or nothing settled yet | Octagon |

A blocker always prevents "Ship it", however high the score.

Methods scored: functional, security, data, performance, accessibility, error handling. The overall score is their average.

Findings are ranked blocker, high, minor. Each one says what happens, where it is, how to see it yourself and how to fix it, with code to copy.

Every passed or failed case cites its source: file, line range, the code itself with real line numbers, and one sentence on what it shows. Cited lines carry a pencil bar and tint, so they read without colour too. Red and green stay reserved for the suggested change. A result without a citation that matches the file is shown as "Needs a person".

## Costs

- Say what was spent, what's left and the share used, in that order. The bar has a notch at 80%, where the notice comes.
- A notice is one line under the header. It can be closed and comes back only at the next level, month or budget.
- Never show a cost as exact when it isn't: write "at least" or "Not known".

## The PDF report

The report on paper, for people who weren't in the app. A4, white, with the light colours above, the same three fonts and the same stamp.

- Page one answers the question: stamp, score, what was reviewed, and results by category.
- Then findings worst first, findings in detail by category, every test, what a person must check, scope and method, and a place to sign.
- Findings are numbered F-01 and tests T-01, so people can refer to them.
- Every page has the logo, the project and the page number.
- It always says the code was read and not run.

## Layout, shape and motion

- 4px spacing base. Reading pages are 688px wide, list-and-sheet pages 1240px.
- The header holds the logo, the three steps (Import, Test plan, Report) and a menu. There's no sidebar.
- Radius grows with size: tag 6, control 10, sheet 16.
- Separate with space and thin lines before reaching for a box. Shadows only on sheets and things that float.
- Controls are at least 44px tall, except compact ones inside code blocks, menus and switches (36px and up).
- Two moments move on their own: the eyes while reading, and the stamp landing once. Both stop under reduced motion.

## Voice

A calm colleague who has read the whole codebase.

- Say what broke, where, and what to do.
- Name buttons by what they do: "Start the review", not "Submit".
- No blame, no alarm, no exclamation marks, no ninja jokes in reports.

## Setup promise

Clone, fill in a short `.env`, run one command. The guide writes the `.env` text for you. Keys are never typed into a page. Settings:

| Setting | Needed? | What it does |
|---|---|---|
| `LLM_PROVIDER` | Has a default | The company the key is from |
| `LLM_API_KEY` | Yes | Key for the model that reads the code |
| `LLM_MODEL` | Has a default | Which model to use |
| `LLM_ENDPOINT`, `LLM_REGION` | Microsoft, Amazon | Where that company runs the model |
| `GITHUB_TOKEN` | To connect GitHub | Lists and reads repositories. Zip upload never needs it |

Any new required setting needs a strong reason.
