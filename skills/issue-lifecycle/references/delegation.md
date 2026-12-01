# Assignment-based delegation

An owner-issued assignment of a bounded issue to a non-owner contributor is, by default, authority to execute that issue's approved scope without routine owner reapproval. Apply the repository's actual policies first: this convention delegates work and approval authority, not GitHub permissions or protected operations.

## Establish and recheck the grant

- Identify the owner or repository-authorized delegator from applicable policy and authenticated GitHub evidence. Inspect the current assignees, assignment actor/history, issue and discussion, approved baseline, explicit remit and exclusions. Record the grant and its scope when the handoff is ambiguous; if provenance or authority cannot be established, stop before relying on it. Do not infer a grant from self-assignment of an ordinary issue, assignment by an unauthorized actor, issue edits, labels, milestones or project status.
- Distinguish a pre-approved implementation plan (execute it and make ordinary implementation choices) from an explicit remit to investigate and decide material alternatives. Assignment alone is not permission to change architecture, enlarge product scope, redelegate, release/deploy, alter credentials, roles or protections, or override a reserved approval. Honor narrower instructions, approved decisions and native prerequisites. A delegated root covers eligible descendants only within its remit; it cannot override a child's explicit restrictions.
- Re-read live assignment provenance, scope, restrictions and approval evidence before a dependent action. Revocation or reassignment ends the previous assignment's grant for further actions; an unauthorized edit or new assignee does not expand the grant. If a necessary new decision exceeds the remit, stop that part and obtain authority. Do not repeat owner approval for routine work already authorized.
- Work in independently verifiable units, respecting the operator's selected execution mode. Assignment is not permission to ignore an incremental-mode instruction; continue sequentially across eligible units only when the solo remit authorizes that.

## Decisions and PR review are distinct

- Use the existing [Decision mechanism](decisions.md) unchanged. A sole eligible non-owner decider may resolve an authorized Decision without an extra owner vote. Additional assignees, explicit decider restrictions and disagreement follow that mechanism. Its self-assignment convention affects Decision participation only, not a new execution or review grant.
- An authorized, eligible assignee's genuine independent GitHub approving review of the exact current PR head may satisfy the delegated approval layer where repository policy allows. Confirm the PR implements the delegated scope, reviewer identity and eligibility, current assignment/grant and review validity. Act only as the authenticated identity. PR authors cannot independently approve their own PRs; self-verification is evidence, not an approving review.
- Keep required CI, current-base and stale-review requirements, branch protections, CODEOWNERS and any stronger owner-only review gate intact. If an independent or reserved approval is required, obtain it before merge. Never bypass it, borrow another identity, or confuse an issue grant, Decision closure or passing CI with permission to merge. Repository-specific governance and live native rules govern actual integration.

## Contract cases

| Case | Expected action |
| --- | --- |
| Owner-assigned pre-approved task | Execute the approved plan and ordinary implementation choices without another owner confirmation. |
| Explicit decision-discretion remit | Investigate and decide only material alternatives expressly inside the remit. |
| Sole delegated decider | Resolve the authorized Decision without an extra owner vote. |
| Mixed-assignee quorum or restriction | Apply the Decision mechanism; stop on missing concurrence or disagreement among eligible deciders. |
| Owner-reserved decision | Obtain the reserved approval; delegation does not override it. |
| Self-assignment or unauthorized assignment | Ordinary issue: no new execution or review grant. Decision: participation only under its existing mechanism. |
| Revoked or reassigned grant | Recheck and stop relying on the former grant for further actions. |
| Scope escalation | Stop the outside-scope part; obtain separately authorized scope. |
| PR author is the assignee | Self-verification only; obtain independent review if required. |
| Eligible independent review | Accept a genuine exact-head review at the delegated layer only; fulfill all remaining merge gates. |
| Stronger central owner-review exception | Prepare and verify the PR; wait for personal owner approval and required native checks under the repository policy. |

These cases guide agent behavior; the skill does not enforce permissions, automate votes or change native GitHub protections.
