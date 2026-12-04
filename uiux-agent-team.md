# UIUX Agent Team

The agent team automates the Figma-to-code process: a design goes in, implemented UI comes out, and two gates stand between them. It runs on Claude Code's Agent Teams feature: the main session is the team lead and orchestrator, the six agent definitions are the teammates, and the lead runs only the teammates a request needs, each spawned when its input exists.

The team lives in `.claude/agents/ui-team/`. The process lives in `.claude/skills/build-ui/SKILL.md`, which is both the command and the team lead's playbook.

Three commands run the same team:

| Command | Project mode | Use it for | Output |
|---|---|---|---|
| `/build-ui` | `new` | A standalone UI built from a mockup to the development standard in full, or a change to one | `build/<frame>/` |
| `/update-ui` | `existing` | A page, section, or component inside a project that has its own conventions | The project's own files, edited in place |
| `/convert-ui` | `new` | A whole prototype handed over by another team, converted page by page to the development standard | `build/<name>/` |

`/update-ui` (`.claude/skills/update-ui/SKILL.md`) and `/convert-ui` (`.claude/skills/convert-ui/SKILL.md`) hold only their differences and follow the `/build-ui` playbook for everything else.

Every run has an execution mode, which the lead picks from the request or takes from `--mode`:

| Mode | The request is | Who runs |
|---|---|---|
| `FAST` | A property-level change to elements that already exist: color, border, shadow, spacing, type, radius, icon size | The developer, then only the QA engineers the change touches |
| `STANDARD` | A change to one component or section, a new section or component in an existing page, a change in responsive behaviour or in an interaction | The analyst on the part that changes, the developer, the QA engineers the change touches, and the reviewer when the change adds or restructures markup, changes JavaScript, creates a file, or touches a shared file |
| `FULL` | A complete page, several connected components, a reskin, a structural change, a complex interactive UI. Always used for a new build and for every page of `/convert-ui` | All six |

A new build is written in HTML, SCSS, and JavaScript unless the command is given `--stack`. `/build-ui` and `/convert-ui` both take `--stack vue-tailwind` or `--stack react-tailwind`. `/update-ui` does not: it follows the stack the project already uses.

---

## Shape

```
                 ┌─────────────────────────────┐
                 │  Main session (team lead)   │  classifies the request, picks the
                 └──────────────┬──────────────┘  route, spawns each teammate when
                                │                 its input exists, merges QA findings,
                 ┌──────────────▼──────────────┐  decides both gates, reports
                 │   Route: FAST / STANDARD    │
                 │          / FULL             │  only the teammates the change needs,
                 └──┬─────────┬───────┬────────┘  one assignment and one handoff each
                    │         │       │
              ┌─────▼───┐ ┌───▼──────┐│
              │ analyst │◄►│developer ││          do the work, report to the lead,
              └─────────┘ └──────────┘│          ask the analyst about the spec
                    ▲                  │
       ┌────────────┼──────────────────┼───────────────┐
 ┌─────┴─────┐ ┌────┴────────┐ ┌───────┴───────┐ ┌─────▼────┐
 │ visual-qa │ │ behavior-qa │ │ responsive-qa │ │ reviewer │
 └───────────┘ └─────────────┘ └───────────────┘ └──────────┘
```

## Process

The diagram is the `FULL` route. `STANDARD` runs the same line with the analyst on only the part that changes, only the QA engineers the change touches, and the reviewer when warranted. `FAST` starts at the developer and ends at the QA gate.

```
Figma desktop frame (+ PNG) + mobile / tablet frames from their own sections
    │
    ▼
lead classifies the request: FAST / STANDARD / FULL
    │
    ▼
analyst ──► design spec file + saved reference screenshots ◄── developer and QA ask, analyst answers and updates
    │
    ▼
developer (build, every breakpoint) ◄── uiux-development-standard.md (+ project conventions in mode `existing`)
    │  reports the files and the surfaces it changed; the lead's change check picks the QA
    ├──────────────┬───────────────┐
    ▼              ▼               ▼
visual-qa     behavior-qa    responsive-qa     (those the change touches, in parallel)
    │              │               │
    └──────────────┼───────────────┘
                   ▼
lead merges deltas + issues ──► QA gate: all match? ── NO ──► "Fix: pass N" to developer ───┐
               │                                               then the QA the fix touches  │
              YES ◄─────────────────────────────────────────────────────────────────────────┘
               │                                        (loop, capped at 3 passes)
               ▼
reviewer ──► Approved? ◄── uiux-code-review-standard.md
               │
               ├── NO ──► "Fix: review round N" to developer ──► the QA the fix touches ──► review of the fixes
               │                                        (loop, capped at 3 rounds)
              YES
               │
               ▼
Ready for human review, commit, and PR
```

Four deliberate rules:

1. **Only the lead sends findings to the developer.** Visual QA, Behavior QA, and Responsive QA each send a full verdict to the lead, which merges them into one fix list tagged `visual`, `behavior`, or `responsive`. The three QA streams never give the developer conflicting instructions.
2. **A fix returns through every QA check it can affect.** The developer reports the surfaces a fix changed (paint, box, responsive, markup, behaviour, attribute, asset, shared) and the lead's change check sends it back to the QA engineers whose findings were fixed and those whose surface it touched, on the fixed items and the touched elements. A fix that changed markup, a layout file, or a shared file can move pixels anywhere, so it sends every QA engineer that has run back through the full spec. A QA engineer that passed and was not touched is not run again. A review fix is revalidated the same way before it is re-reviewed.
3. **Both loops are capped.** When a cap is reached the lead stops the team and hands the remaining findings to a human instead of looping forever.
4. **Leaving a teammate out is a reported decision.** The lead says at the start who runs and who does not, with the reason, and the report repeats it. A run is never reported as successful because the developer finished: every QA check the change required must have reported. What a `FAST` or `STANDARD` run did not check is reported as outside its scope, never as matching. `--mode` never removes a check the actual change needs, and a change larger than its mode raises the mode.

---

## Team

| Teammate | Agent type | Role | Edits | Messages |
|---|---|---|---|---|
| `analyst` | `analyst` | Reads the Figma MCP data, the PNG reference, the related frames, each breakpoint frame, and the prototype wiring; writes the spec; detects the reusable components (an existing one to reuse, or a new one to create) and records design inconsistencies without correcting them; then on call for questions | The spec file | lead, developer, visual-qa, behavior-qa, responsive-qa |
| `developer` | `developer` | Implements the spec at every breakpoint, as HTML + SCSS + JS by default or in the stack given with `--stack`; the only one who edits implementation code; in fix mode resolves only the numbered list the lead sends; reports the surfaces it changed | Target files | lead, analyst |
| `visual-qa` | `visual-qa` | Compares the rendered build at desktop with the desktop frame, the PNG, and the spec: layout, spacing, dimensions, colors, fonts, alignment | Nothing | lead, analyst |
| `behavior-qa` | `behavior-qa` | Exercises every interaction, state, navigation, and keyboard path in the spec, at every breakpoint | Nothing | lead, analyst |
| `responsive-qa` | `responsive-qa` | Compares the build at tablet and mobile with their frames, sweeps the widths in between, checks derived breakpoints against section 8 | Nothing | lead, analyst |
| `reviewer` | `code-reviewer` | Reviews the QA-passed build for quality, accessibility, conventions, bugs, and regressions | Nothing | lead |

The team lead is the main session. It owns the task list, the pass and round counters, the merged fix list, and both gate decisions. It never does a teammate's work.

### How teammates interact

- Work moves forward as artifacts: spec file, file list, delta list, issue list, findings list. Teammates send each other results, never reasoning, so each verdict stays independent.
- The developer and the three QA engineers can ask the analyst about an ambiguous spec item. The analyst answers from Figma or the PNG and, if the spec changes, tells the developer, the QA engineers, and the lead.
- The developer reports to the lead, and the lead spawns the QA engineers the change touches, all at once. Each sends its verdict to the lead only.
- Each teammate is spawned for one assignment, when its input exists, with a five-part handoff (Task Summary, Scope, Implementation Details, Validation Requirements, Outstanding Issues), and reports under four headings (Result, Findings, Issues, Recommended Actions). A later pass is a new spawn with a new handoff, never a wake-up of a finished teammate, which would be sent its whole earlier context again.
- The analyst saves the reference screenshots once, in the run folder, and each QA engineer keeps its capture scripts there, so no frame is fetched twice and no script is written twice.
- The reviewer talks to the lead only. It never negotiates with the developer.
- Disagreement has one channel. In fix mode the developer may decline a finding and return it under `disputed` with evidence. It does not argue with QA or the reviewer. Disputed items go to the human at the end.
- No two teammates edit the same file.

### Gate rules

| Gate | Passes when | On failure |
|---|---|---|
| QA gate | Every QA engineer the change required has zero blocking items standing, per section 15 of the development standard | Developer fixes from the merged list, the QA engineers the fix touches revalidate |
| Review gate | `reviewer` reports `approved` true: zero Critical or High findings per section 23 of the review standard. Not run when the change does not warrant a review, and reported as such | Developer fixes the Critical and High findings, the QA engineers the fix touches revalidate, reviewer verifies the fixes |

Medium and Low findings never block. They are returned as advisory for the human reviewer.

**Derived is not matched.** A breakpoint with no frame is built from section 8 of the development standard and reported as "no design to compare", never as a match.

**Unverified is not passed.** Anything any QA engineer lists under `notChecked` is reported as unverified with the reason. A run with unverified items ends as `ready-for-human-review with unverified items`, never `complete`. A `static` comparison is reported as weaker evidence than a `rendered` one. **Pixel-perfect** is claimed only when the final visual deltas list is empty, including minor items.

---

## Running it

From a Claude Code session in the target project, with the `.claude/` folder of this repo copied into the project (it holds the skills, the agents, and the two standards in `.claude/standards/`):

```
/build-ui [<figma-url | image-path>] <what to build or change, and where> [--mode <fast | standard | full>] [--mobile <figma-url | image-path>] [--tablet <figma-url | image-path>] [--breakpoints <desktop>,<tablet>,<mobile>] [--stack <html-scss | vue-tailwind | react-tailwind>]
```

Examples:

```
/build-ui https://www.figma.com/design/ABC123/App?node-id=45-678 Login page in build/login-page/ --mobile https://www.figma.com/design/ABC123/App?node-id=91-204
/build-ui https://www.figma.com/design/ABC123/App?node-id=45-678 Login page in build/login-page/ --mobile https://www.figma.com/design/ABC123/App?node-id=91-204 --tablet https://www.figma.com/design/ABC123/App?node-id=91-310
/build-ui design/checkout-card.png Checkout summary card component in build/checkout-card/ --mobile design/checkout-card-mobile.png
/build-ui https://www.figma.com/design/ABC123/App?node-id=45-678 Login page in build/login-page/ --stack vue-tailwind
/build-ui change the card padding to 24px in build/checkout-card/
```

The last example has no design source: a change to a build that already exists may state the value to reach instead, and runs in `FAST` mode with the developer and the QA engineers that change touches.

To update a page, section, or component inside an existing project, use `/update-ui` instead. It takes the same arguments, except `--stack`, and runs the same team, modes, and gates in project mode `existing`: the target must be an existing file or directory, the project's own token file, breakpoint approach, and folder structure are followed, and nothing outside the named scope is edited.

```
/update-ui https://www.figma.com/design/ABC123/App?node-id=45-678 update the hero section of the Pricing page at resources/js/pages/Pricing.vue --mobile https://www.figma.com/design/ABC123/App?node-id=91-204
```

To convert a prototype another team handed over, use `/convert-ui`. It takes the prototype's folder (or a single page file, an image, or a Figma URL) and converts it page by page into `build/<name>/`, never editing the prototype. The prototype is the source of truth for what the user sees and does; only the tech stack and the coding standard change. `--page <name>` converts one page per run, `--keep-structure` keeps the prototype's folders and file names, and `--stack` chooses the stack to convert into. It does not take `--mobile`, `--tablet`, or `--breakpoints`: every breakpoint comes from the prototype rendered at that width.

```
/convert-ui prototypes/shop
/convert-ui prototypes/shop --page pricing,checkout --stack react-tailwind
```

The desktop frame is the first argument. The mobile and tablet frames live in their own Figma sections, so select each one in Figma, copy its link, and pass it with `--mobile` or `--tablet`. There is no need to copy the frames into the desktop section. A PNG export works in place of a URL, with values marked `estimated`. A breakpoint with no frame is still built and checked, from the section 8 defaults, and reported as derived.

| Input | Required | Default | Purpose |
|---|---|---|---|
| Figma URL | one of the two, for a new build | | Figma design URL including `node-id`. Optional for a change to something that exists, when the target states the value or behaviour to reach |
| Image path | one of the two, for a new build | | Mockup image when there is no Figma file. Values are extracted with reduced confidence and marked `estimated`. |
| `--mode` | no | chosen by the lead | `fast`, `standard`, or `full`: the execution mode to start in. It never removes a QA check the actual change needs. Not taken by `/convert-ui`, which is always `full`. |
| Target | yes | | What to build and where. With `/build-ui`, converted UIs go in `build/<frame>/`. With `/update-ui`, an existing file or directory, plus the section to change when it is not the whole page. |
| `--mobile` | no | derived | The mobile frame: Figma URL with `node-id`, or PNG path |
| `--tablet` | no | derived | The tablet frame: Figma URL with `node-id`, or PNG path |
| `--breakpoints` | no | `1440,768,375` | Viewport widths for desktop, tablet, mobile; a Figma frame's real width overrides its entry |
| `--stack` | no | `html-scss` | The tech stack of a new build: `html-scss` (HTML5, SCSS, JavaScript, the development standard as written), `vue-tailwind` (Vue 3 with Tailwind CSS), or `react-tailwind` (React with Tailwind CSS). Taken by `/build-ui` and `/convert-ui`, not by `/update-ui`. |

Three things are not arguments, because the lead works them out:

- **Dev server.** The lead probes the project's usual ports (Vite on 5173, Laravel on 8000, and whatever `vite.config` or `.env` names) and uses the first that responds, so the QA engineers can render and drive the page. If none responds they fall back to a static comparison and say so. With a Tailwind stack the developer serves the build itself.
- **Standards.** Read from `.claude/standards/`. If they are elsewhere in the project the lead locates them; if they are not in the project the run stops.
- **Spec.** Always written to `.ui-run/<name>/design-spec.md`.

Caps are fixed at 3 QA passes per gate and 3 review rounds.

The team never commits or opens a pull request. The run ends in one of four states:

- `complete`: both gates passed and nothing is unverified.
- `ready-for-human-review with unverified items`: both gates passed, but a QA engineer could not check something. The report lists each item and why.
- `escalated`: a loop cap was reached. The report says which gate and what remains.
- `blocked`: the analyst could not read the design, or a teammate stopped responding.

### Outputs

- `/build-ui`: `build/<frame>/` in the repo, the source of truth for every converted UI. Open its `index.html` to see the result. With a Tailwind stack the folder is a self-contained Vite project instead: `cd` into it, then `npm install` and `npm run dev`.
- `/update-ui`: the project's own files, edited in place. The report names the page or route to open on the dev server, and lists any file changed outside the named scope.
- `/convert-ui`: `build/<name>/`, named after the prototype folder and added to by later runs. Its run folder also holds `pages.md` (every page of the prototype with its status, and the build's structure and stack) and one spec per page in `specs/`.
- `.ui-run/<name>/`: one git-ignored folder per build, named after it (`build/clr-0/` pairs with `.ui-run/clr-0/`; an update to `Pricing.vue` writes to `.ui-run/pricing/`). Running the same build again overwrites only its own folder.
- `.ui-run/<name>/design-spec.md`: the spec the build was made from. Its Components table says, for each reusable component, whether an existing one is reused, an existing one gets a new variant, or a new one is created. Its Design inconsistencies section lists every place the design disagrees with itself or with the project; each is built as drawn and raised as a question for the designer. In project mode `existing` it carries a Project conventions section: the project's token file, breakpoint approach, and where responsive styles live.
- `.ui-run/<name>/fidelity-report.md`: whether the UI matches the mockup at every breakpoint and behaves as designed, every unmatched item, and what was not checked. It names the mode and the scope that was checked.
- `.ui-run/<name>/metrics.md`: the mode, the teammates that ran and did not, QA passes, review rounds, first-pass results, issues found, and tokens and minutes for each agent, read from the session transcripts by `.claude/skills/build-ui/run-metrics.mjs`. It has a `Manual corrections` line for you to fill in after reviewing the diff. `.ui-run/metrics-log.md` keeps one row per run, so runs can be compared.
- `.ui-run/<name>/ref/` and `.ui-run/<name>/qa/`: the reference screenshots the analyst saved and the QA engineers' capture scripts, reused by later passes and later runs.
- `.ui-run/<name>/team-tasks.md`: the task list, only when the shared task list tools are unavailable.

### Using agents on their own

Each agent also works outside the team. Mention it by name in a Claude Code session, for example asking the `code-reviewer` to review the current diff, or the `visual-qa` to check a component against a spec. Used this way it runs as an ordinary subagent and the main session holds the loop.

---

## Requirements

- **Agent Teams enabled.** `.claude/settings.local.json` must contain `"env": {"CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"}`. The feature is experimental and needs an interactive session; under `claude -p` named spawns run as plain subagents and no team forms.
- **Shared task list tools.** On current models the `TaskCreate`, `TaskList`, `TaskUpdate`, and `TaskGet` tools are off by default. Add `"CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"` to the same `env` block. The VS Code extension also launches Claude Code with `CLAUDE_CODE_ENABLE_TASKS=0`, which swaps the shared list for a private TodoWrite; add `"CLAUDE_CODE_ENABLE_TASKS": "1"` to the env block to override it. Without both, the lead keeps the task list in `.ui-run/<name>/team-tasks.md` and teammates coordinate by message only, which works but loses self-claiming.
- **Session restart after edits.** Agent definitions and skills load when a session starts. After editing anything in `.claude/agents` or `.claude/skills`, start a new session before running `/build-ui`, `/update-ui`, or `/convert-ui`.
- **Figma access.** Agents that must reach the Figma connector (`analyst`, `visual-qa`, `behavior-qa`, `responsive-qa`) have no `tools:` whitelist. A whitelist hides the connector's tools from the agent, and in the current build it also drops Glob, Grep, and ToolSearch. Their read-only behaviour is enforced by instruction, not by tool restriction.
- The Figma MCP connector, authorized in Claude Code. Without it the analyst reports a blocker, or extracts from a supplied image with reduced confidence.
- For rendered QA: a dev server already running on one of the project's usual ports when the command starts, and Playwright or Puppeteer available in the project. Without them the QA engineers use the static method.
- The two standard files in `.claude/standards/`.
- **For `--stack vue-tailwind` or `react-tailwind`:** Node.js `^20.19.0` or `>=22.12.0` in the shell the session starts from, and network access for `npm install`. The lead checks the Node version and stops before spawning the team if it is older. The developer serves the build with a local preview server for the QA engineers, and the lead stops it when the run ends.
- **For `/update-ui` and `/convert-ui`:** the `build-ui` skill beside them, since both follow that playbook.
- **For `/update-ui`:** a running dev server is strongly advised, because a page inside a real project usually cannot be opened as a static file.
- **Cost.** Each teammate is a separate Claude instance, and each spawn carries a fixed overhead before it does any work. A `FULL` run spawns all six, and again for each fix pass. `FAST` and `STANDARD` runs spawn only what the change needs. Every teammate is spawned when its input exists, so none waits idle.

## History

Until 2026-10-15 this process ran as a scripted Workflow (`figma-to-ui.js`), with the gates decided in code. It was replaced by the Agent Teams model so the lead can coordinate live, teammates can message each other, and the task list is visible while the run is in progress. The retired script was removed from the repo on 2026-11-12. It remains in git history at `.claude/workflows/retired/figma-to-ui.js` (commit `a1b1488`).

Until 2026-10-26 the team was the six-agent "design to UI implementation" team (extractor, builder, fidelity validator, three code reviewers with a verifier, packager) in `.claude/agents/design-to-ui-implementation/`. It was replaced by the UI team, which splits fidelity QA into visual, behaviour, and responsive engineers, uses one code reviewer, takes the mobile and tablet frames as explicit inputs, and keeps the delivered UI in `build/<frame>/` instead of a Desktop delivery folder.

On 2026-11-12 the `/update-ui` command was added. It runs the same six agents in project mode `existing`, so a page or section in a project with its own conventions can be updated without creating the `styles/` structure the development standard describes for new projects.

On 2026-11-19 the `/convert-ui` command was added. It runs the same six agents once per page of a prototype handed over by another team, with the prototype as the source of truth for the design and the development standard as the basis of the code.

On 2026-11-27 the `--png`, `--server`, `--standards`, and `--spec` flags were removed from `/build-ui`. The lead now probes for the dev server, locates the standards, and always writes the spec to the run folder.

On 2026-12-01 the `--stack` flag was added to `/build-ui` and `/convert-ui`, so a new build can be written in Vue or React with Tailwind CSS instead of HTML, SCSS, and JavaScript. The stack rules live in the `/build-ui` playbook, which appends them to every teammate's brief; the agent definitions and the standards are unchanged by it. On the same day the analyst gained two steps: detecting reusable components (reuse an existing one, add a variant to it, or create a new one) and recording design inconsistencies without correcting them.

On 2026-12-03 the lead became the team's orchestrator. It classifies each request as `FAST`, `STANDARD`, or `FULL` and runs only the teammates the change needs; the developer reports the surfaces it changed and those decide which QA engineers validate; teammates are spawned for one assignment when its input exists, with a five-part handoff, instead of all at the start; revalidation after a fix covers what the fix touched instead of always the full spec; and each run writes `metrics.md`. The measurement behind it: in the CLR 0 run of 2026-10-23 about half of the teammates' fresh input tokens were whole contexts sent again when an idle teammate was woken for the next pass, and one review fix cycle cost about a third of the run.
