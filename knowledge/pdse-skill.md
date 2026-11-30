---
type: Reference
title: "PDSE exploration skill"
description: "Portable report-only PDSE skill, exploration method, discovery catalog and development-only verification."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/SKILL.md"
    x-haichi-git-blob: "562271b5c23768657ea047efac1904404ee4e638"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/references/discovery-catalog.md"
    x-haichi-git-blob: "566de66f7752b35fdb0b28f1a39d43a89babd444"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/references/exploration-method.md"
    x-haichi-git-blob: "a19d447ceb65b02fc6bc1d2025364f88d5a53a93"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/skill-walkthrough.md"
    x-haichi-git-blob: "9ca1236e31ae0db7c1522d79c2d4c36116b9acf9"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/skill.test.mts"
    x-haichi-git-blob: "7401c9a1c3a83b07bf9b639cbb7a3f6ffa174c28"
---

# PDSE exploration skill

The [PDSE skill entrypoint](https://github.com/haichi-co/.github/blob/main/skills/pdse/SKILL.md) implements the report-only candidate under [#70](https://github.com/haichi-co/.github/issues/70) and approved Decisions #51, #53, #63, #64 and #68. Its [exploration method](https://github.com/haichi-co/.github/blob/main/skills/pdse/references/exploration-method.md) specifies four bounded profiles, breadth-first adaptive frontier, separate meta-discovery and critique, scoped interactions and transitions, honest termination and report projection. The [discovery catalog](https://github.com/haichi-co/.github/blob/main/skills/pdse/references/discovery-catalog.md) supplies reusable operators/lenses, templates and breadth prompts; it is not an exhaustive model or an answer key.

The source contracts remain [the PDSE artifact contract](pdse-contract.md). Mandatory native OKF or complete reconstructable Markdown, authoritative run-local record, immutable source authority, report projection, destination authorization and limitations are inherited rather than duplicated into another schema. The skill is not a product implementer, solver, service, runtime helper, automatic publication or work-order generator. No manifest enrollment or distribution is introduced.

Development-only validation: [portable package checks](https://github.com/haichi-co/.github/blob/main/tests/pdse/skill.test.mts) test discovery metadata and relative reference resolution after isolation from the repository. They run in credential-free validate-okf with the existing conformance tests. A [paper walkthrough](https://github.com/haichi-co/.github/blob/main/tests/pdse/skill-walkthrough.md) outside the skill traces illustrative necessity, alternative mechanisms/pivots, n-ary constraints, missing dimensions, critique, a paused frontier, malicious source directives and limited host output. No empirical model run or independent semantic review is claimed. The comparative pilot and any release/distribution remain separate tasks.
