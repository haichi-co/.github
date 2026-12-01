---
type: Reference
title: "Skill synchronization"
description: "Canonical skill catalog, manual pull synchronization, retired push execution, retained credential risk and regression checks."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/skill-sync.json"
    x-haichi-git-blob: "6562fd1db38cbcad372655f8f86b1615be6c1471"
  - resource: "https://github.com/haichi-co/.github/blob/main/.github/workflows/verify.yml"
    x-haichi-git-blob: "c1f714729b8678cbc5b2e66a700b7f477c382c21"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/skill-catalog.ts"
    x-haichi-git-blob: "35264e696c1b9469fabb7904c8d88d989b8a39d6"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/skill-catalog.test.ts"
    x-haichi-git-blob: "ab27e7b56c47600e808673355ff5ad9572a5f9aa"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/skill-pull.ts"
    x-haichi-git-blob: "af61ad8baca42bf6f2f2487a2cac098ffc5bc1d8"
  - resource: "https://github.com/haichi-co/.github/blob/main/src/skill-pull.test.ts"
    x-haichi-git-blob: "3027fc5a3fecb217e36f2361b25b941fa2fd5592"
  - resource: "https://github.com/haichi-co/.github/blob/main/tsconfig.json"
    x-haichi-git-blob: "dbd56b258297799bb598ed6ea861187cf5468e2b"
---

# Skill synchronization

Manual consumer pull is the only supported distribution mechanism. Consult the [canonical v3 catalog](https://github.com/haichi-co/.github/blob/main/.github/skill-sync.json), [pull engine](https://github.com/haichi-co/.github/blob/main/src/skill-pull.ts), [README onboarding](https://github.com/haichi-co/.github/blob/main/README.md#manual-consumer-pull) and [credential-free verification workflow](https://github.com/haichi-co/.github/blob/main/.github/workflows/verify.yml).

## Key facts and constraints

- The v3 catalog retains its existing schema, owner, skill IDs, sources, destinations, profiles and unique legacy `opt_in_topic` fields for compatibility with older pull tools; explicit managed-file lists can grow when a skill gains a reference. Topics have no enrollment or execution effect. The catalog test validates the actual canonical text files and rejects invalid metadata.
- Decision #3 selects consumer-initiated manual pull as the target architecture. The shared v3 catalog supports flat named profiles, with `core` containing issue-lifecycle and reserved `all` resolving all catalog entries. The [catalog and selector](https://github.com/haichi-co/.github/blob/main/src/skill-catalog.ts) validate the consumer-owned `.haichi/skills.json` declaration; absent selection is an error, explicitly empty selection enrolls none. The [read-only planner](https://github.com/haichi-co/.github/blob/main/src/skill-pull.ts) resolves a public HTTPS Git ref once in a temporary bare object store, reads the catalog and selected regular text blobs from the exact commit and reports differences. It rejects unsafe paths and malformed ownership state, normalizes CRLF to LF for SHA-256 text comparison, and never writes consumer files or index. The last-applied lock contract records source URL/ref/commit, effective selection and per-file ownership digest. Check does not adopt, prune or change topic enrollment. Explicit sync (#77) uses that immutable plan to install missing files, update unchanged owned files, adopt matching unowned bytes, and publish last-applied state only after verifying content; conflicts refuse the operation. Retired/deselected ownership is retained, unchanged effective selection/content is a no-op, and no Git operations occur. Safe per-file staging/replacement and a local guard reduce races, not a multi-file transaction; interrupted installs remain, ordinary failures restore prior bytes if safe, and stale guard/staging artifacts require inspection/recovery as documented in the root README. The README demonstrates a reviewed tool checkout, public HTTPS source/ref pin, declaration examples, check/sync/no-op and optional consumer Git review; source trust and tool trust are independent. #78 records disposable Linux public-HTTPS evidence and changed-source/failure fixtures; native Windows and private sources remain unverified. Consumer commits version declaration, last-applied state and skill files; the lock records exact applied source commit/content digests, not unrelated upstream updates.
- The credential-free `verify` workflow checks TypeScript, catalog/pull, repository Admin reconciliation and issue-lifecycle contracts on every PR to main and main push. The public HTTPS smoke tests exact-commit check/sync/current/no-op on central main and same-repository PRs; fork PRs use offline fixtures. `validate-okf` remains independent; both required status names are unchanged. No scheduler, dispatch, organization discovery, writer token or remote skill write path remains in the current workflow.

## Historical push retirement

Decision #3 and #74 adopted local pull. The sole enrolled consumer transitioned, with no pending push PRs or active writer work. #89 disabled the former policy and verified both token steps and all discovery/write steps skipped. #91 removes the legacy execution code; the owner explicitly excluded credential retirement (#90, amendment to #88). Retained App registration, installation, keys, Doppler configuration/sync, environment and secret/variable metadata are not changed by source retirement. This retains potential privileges outside the removed workflow; do not describe the key or App as revoked.

## Credential provisioning and recovery decision

Historical rationale (not provisioning or activation instructions): #38 reserves central Admin and exact-head approval to the owner; #37 protects main. #39 isolated the former skill-sync PEM in an owner-controlled main-only environment with no repo/org-level duplicate, because ordinary repository writers can execute branch workflows and main protection alone does not protect repository secrets. A scoped Doppler sync and same-environment owner-direct provisioning were primary/fallback methods; a broader sync was rejected because it expanded secret access. #50 chose reviewed JSON enablement instead of merged Actions variable contexts, whose scope provenance cannot be proven from the workflow. The former writer minted read-only discovery tokens followed by target-scoped write tokens, rechecked current main, and never auto-merged; these were mitigations, not protection against an already disclosed App key or a compromised owner. The independent Admin App and its separate environment must not reuse these credentials.

The complete [historical reviewed README](https://github.com/haichi-co/.github/blob/b2b36a335814812b58f041eedfd40e6ef95c09bd/README.md#agent-skill-synchronization), [historical OKF rationale](https://github.com/haichi-co/.github/blob/b2b36a335814812b58f041eedfd40e6ef95c09bd/knowledge/skill-sync.md), [#39](https://github.com/haichi-co/.github/issues/39), [#50](https://github.com/haichi-co/.github/issues/50), and [#87–91 retirement record](https://github.com/haichi-co/.github/issues/87) preserve the design, cutover and recovery evidence. Git history is not a live fallback; any restoration, credential revocation or repurposing needs separate owner authorization, renewed dependency and privilege audit, reviewed code and live verification. Never restore broad-scope credential copies or bypass review.
