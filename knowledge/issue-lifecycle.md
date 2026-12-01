---
type: Reference
title: "Issue lifecycle"
description: "Canonical agent skill, decision, delegation, discussion-screening and task-readiness references, issue forms, and contract test."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/SKILL.md"
    x-haichi-git-blob: "771d56ffae282141b67a9cc8a4d7cd5d459c3910"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/decisions.md"
    x-haichi-git-blob: "677cdab014bc322e5d8c53d6ecf306f2776fddb0"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/delegation.md"
    x-haichi-git-blob: "cf205b346c516d58b5fb08c840f3373bd0ca9a44"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/discussion-screening.md"
    x-haichi-git-blob: "4cfc9ae68c0e38e4ddf1d8ae1757d4a0b159a55f"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/task-readiness.md"
    x-haichi-git-blob: "dbbe2917c417188a64451b3dafdfdd2df6999d59"
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/ISSUE_TEMPLATE/bug.yml"
    x-haichi-git-blob: "a00804c2b253c87019e9c01b7260f3fdd31755ad"
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/ISSUE_TEMPLATE/decision.yml"
    x-haichi-git-blob: "0d78fc0f5560c5cabfae52f80b270d9d6e46db96"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/issue-lifecycle-contract.test.ts"
    x-haichi-git-blob: "111101e0d280f91d0b1185585ddc2e0be17dffe8"
---

# Issue lifecycle

For GitHub-native research, decisions, planning, and implementation, consult the [canonical issue-lifecycle skill](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/SKILL.md). Its [Decision reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/decisions.md) defines the portable approval mechanism, while its [task-readiness reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/task-readiness.md) helps form executable leaves. The [contract test](https://github.com/haichi-co/.github/blob/main/src/issue-lifecycle-contract.test.ts) keeps the mechanism canonical. These files govern skill-driven execution; the Bug and Decision forms provide lightweight GitHub input surfaces. Task and Feature remain native issue types without dedicated forms. The forms are starting points, not substitutes for the decision mechanism or the implementation-readiness checklist.

The [assignment-based delegation reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/delegation.md) defines bounded owner-issued authority, its provenance and revocation, and eligible independent PR review without altering the Decision mechanism. Delegated authority is not a permission grant or automatic merge approval; the [central repository policy](https://github.com/haichi-co/.github/blob/main/AGENTS.md) still requires personal owner approval for agent-authored central PRs. Consumers may opt in by manual pull of the catalog-selected skill, including this reference; local repository policy and native protections always take precedence. Distribution is guidance, not enforcement.

The [discussion-screening reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/discussion-screening.md) requires active agents to refresh relevant issue, ancestor, Decision and PR discussion at dependent transitions, including review bodies and edits. It separates structured approval from accompanying text and requires authorized, deduplicated dispositions of material feedback. It neither changes native approval rules nor detects feedback when no agent is running or eliminates read/action races.

The lifecycle's execution step also defines [test admission and maintenance](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/SKILL.md#execution): justify new or changed coverage by its observable contract in the owning issue or PR. This is a review convention, not a test-count quota or a new automated merge gate.
