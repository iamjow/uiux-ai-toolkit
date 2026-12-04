# UI team

The six agents in this folder are one agent team that automates the Figma-to-code
workflow: Figma MCP data or a mockup image goes in, together with the mobile and tablet
frames the designer hands over in their own Figma sections, HTML + SCSS + JavaScript comes
out (or Vue or React with Tailwind CSS when the command is given `--stack`), and nothing is
called complete until every QA check and review the change requires has passed.
The main session is the team lead and the team's orchestrator. It classifies the request,
decides which teammates it needs, spawns each one when its input exists, merges QA
findings, decides the gates, and reports. It never analyzes, builds, validates, or reviews
anything itself.

Each definition ends with an "On the team" section that names the teammate, who it may
message, and what it may edit. Two teammates never edit the same file. The developer is
the only teammate that edits implementation code. QA teammates report findings; they
never fix them.

| Agent | Teammate name | Role | Edits | Runs when |
|---|---|---|---|---|
| analyst | `analyst` | Reads the Figma MCP data, the PNG reference, and each breakpoint frame, and writes the design spec: layout, dimensions, spacing, padding, colors, typography, assets, breakpoints and their overrides, interaction states. Detects the reusable components (an existing one to reuse, or a new one to create) and records design inconsistencies without correcting them. Saves the reference screenshots QA compares against. At scope `delta` it specifies only the part of an existing UI that changes. Then answers questions about the spec | the spec file and the saved references | First, in STANDARD and FULL; in FAST only when a value must be read from a design; on call afterwards |
| developer | `developer` | Implements the spec at every breakpoint, as HTML + SCSS + JS by default (desktop as the base with every responsive style in `styles/responsive/`) or in the stack given with `--stack`, following the development standard and project conventions; in fix mode resolves only the numbered list the lead sends: QA findings, review findings, or the changes the user asked for. Reports the surfaces it changed, which decide who validates | the target files under the build location | After analysis, or first in FAST; a new spawn for every fix pass |
| visual-qa | `visual-qa` | Compares the rendered build at the desktop breakpoint with the desktop frame, the PNG, and the spec; reports layout, spacing, dimension, color, font, and alignment deltas with the fix needed | nothing in the project | After a build or fix that changes how the desktop frame looks, in parallel with the other QA engineers that run |
| behavior-qa | `behavior-qa` | Exercises every interaction, state, navigation, and keyboard path in the spec, at every breakpoint; reports functional issues and missing behaviours | nothing in the project | After a build or fix that changes behaviour or interactive markup, in parallel with the other QA engineers that run |
| responsive-qa | `responsive-qa` | Compares the build at the tablet and mobile breakpoints with their frames, sweeps the widths in between, and checks derived breakpoints against section 8 of the development standard; reports order, wrapping, visibility, overflow, and touch-target deltas per breakpoint | nothing in the project | After a build or fix that changes layout at any width, in parallel with the other QA engineers that run |
| code-reviewer | `reviewer` | Reviews the QA-passed implementation for quality, maintainability, accessibility, conventions, bugs, and regressions against the code review standard; in a later round verifies the fixes | nothing | After the QA gate passes, always in FULL, and in the other modes when the change adds or restructures markup, changes JavaScript, creates a file, or touches a shared file |

## Execution modes

The lead classifies every request before anyone is spawned, and says in one line which
teammates will run and which will not, with the reason. `--mode fast | standard | full`
sets the starting mode by hand.

| Mode | The request is | Route |
|---|---|---|
| `FAST` | A property-level change to elements that already exist: color, border, shadow, spacing, type, radius, icon size | `developer`, then only the QA engineers the change touches |
| `STANDARD` | A change to one component or section, a new section or component in an existing page, a change in responsive behaviour or in an interaction | `analyst` on the part that changes, `developer`, the QA engineers the change touches, `reviewer` when warranted |
| `FULL` | A complete page, several connected components, a reskin, a structural change, a complex interactive UI | `analyst`, `developer`, all three QA engineers, `reviewer` |

The mode is the first estimate. After every build or fix the developer reports the
**surfaces** it changed, and those decide who validates:

| Surface | QA engineers |
|---|---|
| `paint` (color, border color, background, shadow) | visual |
| `box` (size, spacing, typography, layout in the desktop rules) | visual; responsive when the element is fluid or has a breakpoint override |
| `responsive` (a rule inside a breakpoint) | responsive |
| `markup` (elements added, removed, moved, or changed to another tag) | visual, responsive; behavior when it holds an interactive control |
| `behavior` (JavaScript, events, links, forms, ARIA state, transitions) | behavior |
| `attribute` (alt text, accessible name, button type) | none; the reviewer verifies it |
| `asset` | visual |
| `shared` (a token, mixin, or component used outside the scope) | visual and responsive, in full, on everything that uses it; plus the reviewer |

A change larger than its mode raises the mode: a FAST run that touched markup, behaviour, a
shared file, or created a file becomes STANDARD. A `--mode` flag never removes a QA check
the actual change needs. A new build and every page of `/convert-ui` are always FULL.

## Breakpoint frames

Designers hand over the desktop and mobile (and sometimes tablet) versions of a screen as
separate frames in separate Figma sections. The analyst's sibling search never leaves the
desktop frame's section, so the other frames must be passed in explicitly: `/build-ui`
takes them as `--mobile` and `--tablet`, each a Figma URL with a `node-id` or a PNG path.
A breakpoint with no frame is still built and checked; it is marked `derived` in the spec,
implemented from the section 8 defaults, and reported as "no design to compare" rather
than as a match.

## Workflow the lead runs

```
Request ──► classify: FAST / STANDARD / FULL ──► route

FULL      analyst ──► developer ──► Visual QA ─────┐
                                    Behavior QA ───┼──► merged findings ──► developer fixes ──► the QA the fix touches ─┐
                                    Responsive QA ─┘                                                                    │
                          ▲                                                                                             │
                          └──────────────────────── loop while any blocking finding remains, capped ◄───────────────────┘
                                                                     │
                                                                QA gate passes
                                                                     │
                                                                     ▼
                                                           code review ──► approved, or fix round ──► QA the fix touches ──► review of the fixes

STANDARD  analyst (the part that changes) ──► developer ──► the QA the change touches ──► code review when warranted
FAST      developer ──► the QA the change touches
```

1. **Classify and route.** The lead picks the mode from the request and announces who runs and who does not.
2. **Mockup analysis** (STANDARD and FULL). `analyst` writes the spec, or the part of it that changes, and saves the reference screenshots. If it reports `blockers`, the run is blocked; stop and report.
3. **UI development.** `developer` builds from the spec, or in FAST makes the requested changes, and reports the files and the surfaces it changed.
4. **Change check.** The lead reads the surfaces and spawns the QA engineers they name. In FULL, the first pass is all three in full.
5. **QA.** The QA engineers that run do so in parallel and each send a verdict to the lead.
6. **Developer fixes.** The lead merges the findings into one numbered fix list, tagged `visual`, `behavior`, or `responsive`, and spawns `developer` in fix mode with it. Only the lead sends findings to the developer, so the QA streams never produce conflicting instructions.
7. **Revalidation.** After a fix, the QA engineers whose findings were fixed, and those whose surface the fix touched, run again on the fixed items and the touched elements. A fix that changed markup, a layout file, or a shared file sends every QA engineer that has run back through the full spec, because that kind of fix can move pixels anywhere.
8. **Code review.** `reviewer` runs once the QA gate passes, when the change warrants it. Critical and High findings go back to `developer` as a fix round, followed by the QA the fix touches and a review round that verifies the fixes. Medium and Low are advisory.

Each teammate is spawned for one assignment, when its input exists, with a short handoff
(Task Summary, Scope, Implementation Details, Validation Requirements, Outstanding Issues),
and reports under four headings (Result, Findings, Issues, Recommended Actions). A later
pass is a new spawn with a new handoff. The playbook holds both formats and the brief.

## Gates and caps

- **QA gate** passes when every QA engineer the change required has zero blocking items standing. Cap: 3 QA passes (2 fix passes). At the cap the run is `escalated` at the QA gate.
- **Review gate** passes when `reviewer` reports `approved` true. Cap: 3 review rounds. At the cap the run is `escalated` at the review gate. When the change does not warrant a review, the report says `Review: not run` with the reason.
- **Done by the developer is not passed.** A run is never reported as successful because the developer finished. Every required QA check must have reported first.
- **Not run is not matched.** What a FAST or STANDARD run did not check, because the change did not touch it, is reported as outside the run's scope, never as matching. Every teammate left out is named in the report with the reason.
- **Derived is not matched.** A breakpoint with no frame is checked against section 8, and the report says "no design to compare" for it, never "matches".
- **Unverified is not passed.** Anything any QA engineer lists under `notChecked` is reported as `unverified` with the reason. A run with unverified items is `ready-for-human-review with unverified items`, never `complete`. A `static` method is reported as weaker evidence than `rendered`.
- **Pixel-perfect** is claimed only when the final visual `deltas` list is empty, including minor items, and visual QA ran on the full spec. Otherwise the report lists every unmatched item, blocking first.

## Run folder

Everything a run writes besides the UI lives in `.ui-run/<name>/`:

| File | Written by | Holds |
|---|---|---|
| `design-spec.md` | analyst | The spec. A FAST run that changes a recorded value adds a line under "Changes since extraction" |
| `ref/` | analyst | The reference screenshots QA compares against, so nobody fetches a frame twice |
| `qa/<lane>/` | each QA engineer | Its capture scripts, reused by its later passes |
| `fidelity-report.md` | lead | The QA result, with the mode and the scope that was checked |
| `metrics.md` | lead | Mode, teammates that ran, passes, rounds, first-pass results, and tokens and minutes per agent |
| `team-tasks.md` | lead | The task list, only when the shared task tools are unavailable |

`.ui-run/metrics-log.md` holds one row per run, so runs can be compared over time. The
tokens and minutes come from `.claude/skills/build-ui/run-metrics.mjs`, which reads the
session transcripts.

Prerequisites are the same as for `/build-ui`: `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in `.claude/settings.local.json`, `SendMessage` and `ListAgents` loaded with ToolSearch, and the task tools loaded for the shared task list.

## Report

- **Status** first: complete, ready for human review with unverified items, escalated at which gate, or blocked.
- **Mode**: the mode, who ran, who did not and why, and any escalation.
- **Visual match**: `Pixel-perfect` only when the final visual deltas list is empty after a full pass; otherwise every unmatched item, blocking first, one line each as area, expected, actual, file. A scoped or skipped check is named as such.
- **Responsive match**, per breakpoint: matches its frame, derived with no design to compare, or every unmatched item the same way with its breakpoint.
- **Behaviour match**: every open issue the same way.
- **Unverified**: every `notChecked` item from the QA engineers that ran, with its reason, and each one's comparison method (`rendered` or `static`).
- **Review**: advisory Medium and Low findings, or not run with the reason; disputed findings with the developer's reason.
- **Open spec questions** from the analyst, including one question for each design inconsistency it recorded.
- **Files changed** as clickable paths, the metrics in one line, and a one-line-per-decision team log.
- **Next step**: the user reviews the diff, then commits and opens the PR. The team never commits.

Outputs land in `build/<frame>/` (the source of truth for converted UIs) and `.ui-run/<name>/`.
This team is run by the `/build-ui` command (`.claude/skills/build-ui/SKILL.md`), which is
both the command and the lead's playbook. It uses these six agents and no others.

## Project mode

The same six agents run in one of two modes, set by the command and written in every spawn
brief as `Project mode: <new | existing>`.

| Command | Mode | Use it for | Output |
|---|---|---|---|
| `/build-ui` | `new` | A standalone UI built to the development standard in full, or a change to one | `build/<frame>/` |
| `/update-ui` | `existing` | A page, section, or component inside a project that has its own conventions | The project's own files, edited in place |
| `/convert-ui` | `new` | A whole prototype handed over by another team, converted page by page | `build/<name>/` |

In mode `existing` the analyst records the project's token file, breakpoint approach, and
responsive-style location in a Project conventions section of the spec. The developer
follows those instead of creating `styles/`, `_variables.scss`, or `responsive/`, and stays
inside the scope the command gives. Visual QA, Responsive QA, and the reviewer judge tokens
and responsive placement against the project's conventions. Markup, accessibility,
behaviour, and fidelity rules are the same in both modes. `/update-ui`
(`.claude/skills/update-ui/SKILL.md`) holds only the differences and follows the
`/build-ui` playbook for everything else. So does `/convert-ui`
(`.claude/skills/convert-ui/SKILL.md`), which runs the team once per page of the prototype,
always in execution mode FULL.

## Stack

A new build is HTML + SCSS + JavaScript, the development standard as written, unless the
command is given `--stack vue-tailwind` or `--stack react-tailwind`. `/build-ui` and
`/convert-ui` take the flag; `/update-ui` follows the stack the project already uses. The
agent definitions are written for the default stack. For a Tailwind stack the playbook
appends stack lines to every spawn brief that say how the SCSS-specific rules are read:
tokens in the Tailwind theme, breakpoints as shared variants with desktop as the base, and
the build served by a preview server the developer starts. The spec, the fidelity
tolerance, and both gates are the same in every stack.
