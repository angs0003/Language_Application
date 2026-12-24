---
description: Security check, tests, commit to a branch and open a pull request (the Deploy workflow publishes after the merge)
---
First use the security-reviewer subagent. Stop if it says "Not safe to release".
Then run npm test and npm run lint, commit the changes to a branch (never main), write tmp/pr-body.md, and use the pr-watcher subagent to open the draft pull request and report its checks, following CLAUDE.md section 8.
Before starting, show git status and ask for confirmation if there are changes the owner has not mentioned in this conversation.
After the pull request is open, tell the owner the pull request link, then continue with /ship from step 4 (docs/loop.md). The owner does not review it; they say when to merge.
Who does each step: the role table in docs/claude-code-team.md section 3a ("Who does each role"); the main session coordinates and does not do the agents’ steps itself.
