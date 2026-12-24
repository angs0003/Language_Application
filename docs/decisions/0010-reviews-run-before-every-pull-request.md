# 0010: The team reviews run by themselves before every pull request

## Context
On 2026-12-24 a feature was built and its draft pull request opened without a review by the team: the Review workflow skips drafts, and /ship had no code review. The owner asked for the reviews, the pull request and the checks to run without a question.

## Decision
Pull request 107. Decision 0011 replaces the parts that say each merge needs the owner:
1. After an approved plan (or a small fix) is built on the owner's computer, the main session follows /ship steps 1 to 4 without a question to the owner. The merge still needs the owner's own message (decision 0009, point 2).
2. Every change gets an independent code review. Every change outside content/ and docs/ gets a security review. This replaces the list of files in decision 0009, point 4.
3. At most 2 review rounds. An open must fix stops the process before the pull request.
4. Docs are updated in the same pull request, not in a second one after Deploy.
5. If an agent is blocked during /ship, the main session tells the owner and then does the step itself without waiting (decision 0009, point 3).

## Consequence
The owner approves the plan and says when to merge. Each change uses more of the seat's usage limit. The rules do not apply in GitHub Actions, where the Review workflow reviews pull requests that are not drafts.
