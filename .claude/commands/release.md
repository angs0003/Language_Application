---
description: Security check, tests, commit to a branch and open a pull request (the Deploy workflow publishes after the merge)
---
First use the security-reviewer subagent. Stop if it says "Not safe to release".
Before starting, show git status and ask for confirmation if there are changes the owner has not mentioned in this conversation.
Then commit the changes to a branch (never main) and follow /ship from step 1 (reviews, docs, pull request, test runs, merge). The owner does not review or merge it.
Who does each step: the role table in docs/claude-code-team.md section 3a ("Who does each role"); the main session coordinates and does not do the agents’ steps itself.
