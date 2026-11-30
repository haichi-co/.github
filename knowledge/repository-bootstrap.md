---
type: Reference
title: "Repository bootstrap"
description: "Organization repository onboarding guidance and the opt-in ignore-file scaffold."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/README.md"
    x-haichi-git-blob: "841b14b6bbcee9a9ec006c46a0b00c4fafbe300b"
  - resource: "https://github.com/haichi-co/.github/blob/main/templates/base.gitignore"
    x-haichi-git-blob: "62c28e7f5586361047d5638a6c7f3882d28e6a37"
---

# Repository bootstrap

For adopting shared GitHub resources, consult the [canonical repository README](https://github.com/haichi-co/.github/blob/main/README.md) for onboarding guidance and the [baseline ignore-file scaffold](https://github.com/haichi-co/.github/blob/main/templates/base.gitignore) when relevant. Actual source artifacts govern executable behavior; active requirements and decisions remain in GitHub issues.

## Key facts and constraints

- Organization-level resources do not make every file an inherited default. The Node CI starter is copied into a consumer's workflows, skills are opt-in, and the baseline ignore-file scaffold must be copied or adopted explicitly; none of those resources applies automatically.
- The baseline ignore file excludes `node_modules/`, local environment files and common operating-system artifacts, while allowing `.env.example` and `.env.sample`. It is a starter, not an enforced organization-wide policy.
- The root README is the onboarding guide. Canonical workflow, skill and scaffold files govern their own behavior, and GitHub issues record active requirements and decisions.
- Decision #3 selects consumer-initiated pull for future skill distribution. The shared skill catalog now defines flat profiles and the validated consumer-owned selector; the read-only pull check resolves an immutable Git snapshot and reports local differences without changing files or index. Explicit sync applies verified changes locally with a last-applied lock, refuses conflicts, preserves retired/unrelated files and leaves Git operations to the consumer. The README shows a reviewed tool checkout and disposable public-HTTPS onboarding (verified on Linux/Node 24 in #78), selectors, check/sync, normal local review and recovery. Pull requires no source-org write access; native Windows/private-source support is unverified. Legacy topic-based push is disabled by the reviewed policy (#89) pending staged retirement (#87/#88). No consumers remain enrolled; manual pull is the supported path.
- Shared OKF knowledge is centrally maintained and opt-in through a consumer-owned [index link](https://github.com/haichi-co/.github/blob/main/knowledge/index.md). Moving `main` is the default; an exact commit SHA is optional for a historical snapshot. Remove the pointer to opt out. Reading shared knowledge requires no consumer OKF layout, validator, enrollment, App credentials or copied concepts; actual skill files and required relative dependencies remain independently managed via skill sync. Consumer-local requirements and canonical source authority are unchanged.
- Managed external Action dependencies are pinned to verified full commit SHAs. The README documents deliberate review, updates, rollback and per-surface version policy: consumer commits for copied templates and skill syncs (manual pull or legacy push PRs), exact source provenance in the pull lock, independently reviewed tool checkout, current main or exact commit snapshots for knowledge, and conditional future reusable-workflow compatibility tags. No repository-wide semantic release is required.
- Central-main review and integrity policy is documented in the README and [Main protection](main-protection.md); it is specific to the shared repository and not an inherited consumer default.

- The disabled legacy push implementation retains the owner-reviewed main policy and separately configured main-only credential environment until separately authorized credential retirement; refer to [Skill synchronization](skill-sync.md) for the authorization rationale, staged migration and recovery requirements. Source policy alone does not establish live credential isolation.
- [Machine-user repository Admin reconciliation](repository-admin-reconciliation.md) keeps the machine user Admin on eligible repos except central. Deployment binds local reviewed IDs and an owner-controlled environment/App; copied source is not live configuration. See that concept for the bootstrap portability and credential-isolation decisions.

- For disposable same-repository PR heads, the [post-merge branch cleanup guidance](https://github.com/haichi-co/.github/blob/main/README.md#post-merge-branch-cleanup) prefers the repository-local GitHub automatic-deletion setting; it requires explicit Admin adoption and is not skill sync. Historical cleanup is a separate read-only audit followed by authorized, exact-SHA conditional deletion; report uncertain, in-use, protected, persistent, fork and unmerged branches instead. Source documentation does not enable the live setting.

- [Paseo CLI bootstrap](paseo-bootstrap.md) is a separate, opt-in user-local Linux package installer. It does not enroll or provision a daemon, provider credentials or the GitHub runner.
