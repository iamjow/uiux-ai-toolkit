---
name: update-ui
description: Run the UI implementation agent team to update a page, section, or component inside an existing project. Same team, modes, and gates as /build-ui, in project mode `existing`, so the project's own styling stack, token file, breakpoint approach, and folder structure are followed and no second structure is created. Takes the existing file or directory to update and what to change, with a Figma URL or a mockup image path when a design shows it. Small changes run in FAST mode with only the teammates they need.
argument-hint: "[<figma-url | image-path>] <what to update and in which existing file or directory> [--mode <fast | standard | full>] [--mobile <figma-url | image-path>] [--tablet <figma-url | image-path>] [--breakpoints <desktop>,<tablet>,<mobile>]"
disable-model-invocation: true
---

The user ran `/update-ui` with these arguments:

```
$ARGUMENTS
```

You are the team lead. This command runs the same team, modes, routing, gates, caps, shutdown, and report as `/build-ui`, in project mode `existing`.

Read `.claude/skills/build-ui/SKILL.md` in full now and follow it exactly, using the arguments above wherever it refers to its own arguments. If that file is missing, tell the user `/update-ui` needs the `build-ui` skill beside it and stop. The differences below override the playbook wherever the two disagree. Nothing else changes.

## 1. Project mode

The project mode is `existing`. Write `Project mode: existing` in every spawn brief and in every task description.

## 2. Target

- The target must name something that already exists in the project: the file to update, or the directory a new file belongs in. Find the path in the target text and check that it exists. If the target names no path, or the path does not exist, ask the user one question: "Which existing file or directory should be updated?" Do not guess, and never fall back to `build/<frame>/`.
- **Scope** is what the target text says changes: the whole page, or the section or component it names. Put the scope in the brief on the Target line, in the user's words. When the target names only part of a page, the rest of that page is out of scope.
- **Run name.** The run folder is `.ui-run/<name>/`, where `<name>` is the target file's base name without the extension, in kebab-case (`resources/js/pages/Pricing.vue` gives `pricing`), or the last folder of the target when it is a directory. When the scope is a named section, append it (`pricing-hero`), so updates to different sections of one page keep separate specs and reports.
- Run `git status --short`. If the working tree has uncommitted changes, tell the user in one line that the team's changes will be mixed with them in the diff, and continue. Keep the list: the playbook's change check compares the developer's file list with `git status`, and a file that was already changed before the run is not the developer's.
- **Mode.** Classify the request as the playbook's section 3 says. An update is never `FULL` because of the playbook's empty-build-location rule, since the target exists; it is `FULL` when the scope is a whole page built anew, a reskin, or a structural change. The design source is optional, as in the playbook: with none, the target text must say what to reach.

## 3. What mode `existing` means for the team

Append these lines to every spawn brief, after the role-specific lines:

```
Project mode: existing. The project's established styling stack, token file, breakpoint approach, component directory, naming convention, and folder structure are the rule. Where the development standard names a file or folder (`_variables.scss`, `_mixins.scss`, `styles/`, `responsive/`), read it as the project's equivalent, which the spec's Project conventions section records. Sections 4, 7, and 9 of the standard apply as principles: tokens over raw literals, no duplicated styles, shared breakpoints. Section 14 applies to new projects only. Sections 2, 3, 10, 12, and 15 apply unchanged.
Scope: <scope>. Nothing outside it is edited, except a shared token or component the spec marks NEW.
```

- **analyst:** also write the Project conventions section of the spec, as its definition describes for mode `existing`. At scope `delta` with a spec that already has the section, check it is still true and leave it.
- **developer:** edits only the files in scope, plus the project's token file and shared components where the spec marks an item NEW. When the run has no spec (`FAST` with no analyst and no earlier run), find the project's token file, breakpoint mechanism, and where its responsive styles live yourself, as build step 2 says, follow them, and report them as `conventions`.

When the developer reports `conventions`, put them in every QA handoff under Implementation Details, so the QA engineers judge tokens and responsive placement against the project's own structure.

## 4. Dev server

A page inside a real project usually cannot be opened as a static file. If no probed port responds, tell the user in one line that the QA checks will be `static`, which is weaker evidence, and that starting the project's dev server before the run gives rendered checks. Then continue.

## 5. Report

Report as the playbook says, with these changes:

- **Files changed** are the project's own files, edited in place. Do not mention `build/<frame>/` or an `index.html`. Tell the user which page or route to open on the dev server to see the change.
- Add **Outside scope**: any file the developer changed that is outside the scope, with the reason it gave. An empty list is stated as "none".
- Add **Project conventions followed**: one line each for the token file, the breakpoint approach, and where the responsive styles went, taken from the spec's Project conventions section, or from the developer's `conventions` when the run had no spec.
