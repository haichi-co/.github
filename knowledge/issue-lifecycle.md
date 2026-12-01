---
type: Reference
title: "Issue lifecycle"
description: "Canonical agent skill, decision, delegation and task-readiness references, issue forms, and contract test."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/SKILL.md"
    x-haichi-git-blob: "a3d073ce3497dac2612c41a8d7fb3a290fb04a6e"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/decisions.md"
    x-haichi-git-blob: "677cdab014bc322e5d8c53d6ecf306f2776fddb0"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/delegation.md"
    x-haichi-git-blob: "cf205b346c516d58b5fb08c840f3373bd0ca9a44"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/task-readiness.md"
    x-haichi-git-blob: "dbbe2917c417188a64451b3dafdfdd2df6999d59"
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/ISSUE_TEMPLATE/bug.yml"
    x-haichi-git-blob: "a00804c2b253c87019e9c01b7260f3fdd31755ad"
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/ISSUE_TEMPLATE/decision.yml"
    x-haichi-git-blob: "0d78fc0f5560c5cabfae52f80b270d9d6e46db96"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/issue-lifecycle-contract.test.ts"
    x-haichi-git-blob: "5ca82e3315fe78da060d62a934cc3e03db1782d8"
---

# Issue lifecycle

For GitHub-native research, decisions, planning, and implementation, consult the [canonical issue-lifecycle skill](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/SKILL.md). Its [Decision reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/decisions.md) defines the portable approval mechanism, while its [task-readiness reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/task-readiness.md) helps form executable leaves. The [contract test](https://github.com/haichi-co/.github/blob/main/src/issue-lifecycle-contract.test.ts) keeps the mechanism canonical. These files govern skill-driven execution; the Bug and Decision forms provide lightweight GitHub input surfaces. Task and Feature remain native issue types without dedicated forms. The forms are starting points, not substitutes for the decision mechanism or the implementation-readiness checklist.

The [assignment-based delegation reference](https://github.com/haichi-co/.github/blob/main/skills/issue-lifecycle/references/delegation.md) defines bounded owner-issued authority, its provenance and revocation, and eligible independent PR review without altering the Decision mechanism. Delegated authority is not a permission grant or automatic merge approval; the [central repository policy](https://github.com/haichi-co/.github/blob/main/AGENTS.md) still requires personal owner approval for agent-authored central PRs. Consumers may opt in by manual pull of the catalog-selected skill, including this reference; local repository policy and native protections always take precedence. Distribution is guidance, not enforcement.
