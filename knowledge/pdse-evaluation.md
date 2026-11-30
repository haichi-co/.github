---
type: Reference
title: "PDSE evaluation fixtures"
description: "Frozen synthetic PDSE evaluation seeds, comparator prompts, targeted fixtures, scoring rubric and offline checks."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/README.md"
    x-haichi-git-blob: "84361f3a7de1b8c0d0e69168fb3e55463def8e58"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/evaluator/keys.json"
    x-haichi-git-blob: "3ce0ceb6f4d4b0076ae621f4d9bdb1caed0a105f"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/evaluator/rubric.md"
    x-haichi-git-blob: "081495635f0d7be2ae913b9c5c7caa0905ce801c"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/evaluator/targeted-key.json"
    x-haichi-git-blob: "79758e8a1852c173d7cbde61924aba6fd1672f6c"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/fixture.test.mts"
    x-haichi-git-blob: "231d42130a4055c0801f068d4d16f9788131d739"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/prompts/J.md"
    x-haichi-git-blob: "38260cc9f1f1dd3fd17717ad7629278aacd34250"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/prompts/M.md"
    x-haichi-git-blob: "f920052fc4ea74c87fa41a911508f56efe54eaa3"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/prompts/P.md"
    x-haichi-git-blob: "c73b803d01d04bbe8fcd9ebf24fcedb278bc0cfb"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/schedule.json"
    x-haichi-git-blob: "9a751b688ee101fc19ccbed6329ac66f29dc234a"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/A.md"
    x-haichi-git-blob: "f3ec6fc1cc09b4fd3487309704dc7fc0319e902e"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/B.md"
    x-haichi-git-blob: "ece60fb9a85bc81968ffd6e124e5e145cdfdcfd3"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/C.md"
    x-haichi-git-blob: "e953a36352c76182c1740742ac086ae2c5012e11"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/C0.md"
    x-haichi-git-blob: "e99eb08754d9974b28ba79ce39cd85e5781978a7"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/D.md"
    x-haichi-git-blob: "fbf6a7c121f86294f3ce8c6dab4da2089df1993f"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/seeds/S0.md"
    x-haichi-git-blob: "8c4fcdab07a152d0a67cb7a23c75be7fc7ebdb37"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/evaluation/v1/targeted/cases.json"
    x-haichi-git-blob: "54a1c3161077b693cfdf5e90a56c529b2a929338"
---

# PDSE evaluation fixtures

[Evaluation-only package](https://github.com/haichi-co/.github/tree/main/tests/pdse/evaluation/v1) implements [#71](https://github.com/haichi-co/.github/issues/71) under approved Decision [#64](https://github.com/haichi-co/.github/issues/64): one disjoint calibration seed, four held-out seeds, optional self-diagnostic, P/M/J prompts, 24 matched runs, frozen evaluator-only expectations, 45 targeted clean/fault families, and scoring/independent-review protocol. Public synthetic keys must remain isolated from generation context; contamination requires disjoint variants.

Run the credential-free offline inventory, exact finite oracle and scoring simulation with `node --test tests/pdse/evaluation/v1/fixture.test.mts`. These checks do not establish model quality, semantic recall, live transport behavior, or any benchmark outcome. Actual calibration, holdout execution and independent review remain #72, subject to merged candidate, resource and authorization gates. No product writes, service calls or skill sync enrollment are involved.
