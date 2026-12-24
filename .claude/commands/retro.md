---
description: Retrospective after a release: what to change in CLAUDE.md, the agents, the commands and the tests
---
Run a retrospective for the last release of Language Steps, using the coach subagent.
Evidence to read: git log since the previous release (git log --oneline -30), docs/ux-notes.md, open issues (gh issue list --state open), and any test failures or hook blocks mentioned in this conversation.
For each proposal give: the evidence (what went wrong or was repeated), the exact edit (file, old text, new text), and the expected effect.
Allowed targets: CLAUDE.md, .claude/agents/*.md, .claude/commands/*.md, tests/*.js (new checks only).
Start from docs/lessons.md. Apply the proposals on a branch and take it through /ship (docs/loop.md), then remove the lessons used.
Ask the owner first only for the files and cases in docs/loop.md, "What still needs the owner". Report the changes as a numbered list.
