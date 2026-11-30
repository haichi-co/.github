---
type: Reference
title: "PDSE artifact contract"
description: "Portable PDSE research bundle, record, Markdown transport contracts and synthetic conformance fixture."
sources:
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/.gitattributes"
    x-haichi-git-blob: "cfd178010a63b5334e15075509a4aaf89effe911"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native.transport.md"
    x-haichi-git-blob: "05825443d99e309589c97cbfbff901b2b15cb706"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/authority.md"
    x-haichi-git-blob: "f121eef507a586715e966809e742f6978c04d0bf"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/durable-copy.md"
    x-haichi-git-blob: "668c6509ff0a2d81575c70b5dbe4b46da7218670"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/index.md"
    x-haichi-git-blob: "92a98fb97be27035b3cc58006d7063e37ad516df"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/internal-copy.md"
    x-haichi-git-blob: "e5c6ed6f2bfd0cde90977e99fec398b44246c8f8"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/local-first.md"
    x-haichi-git-blob: "969209ff79284426d7ebd40f6038210c96a7f36a"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/no-copy.md"
    x-haichi-git-blob: "378ee4690ac4aeb18de8268c76016d388f06bff8"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/remote-only.md"
    x-haichi-git-blob: "1af91e87bcf1075af1ded33214473944b6b89241"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/decisions/removable-copy.md"
    x-haichi-git-blob: "5f49b48ea8c151817c77b956f669af2417fb365d"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/evidence/empty.txt"
    x-haichi-git-blob: "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/evidence/format%20sample.txt"
    x-haichi-git-blob: "98f6bb869826cda4f5390052a38e6332b724554b"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/evidence/index.md"
    x-haichi-git-blob: "be4fd656555c087a2f706bb8d9f1bc345ba6297d"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/evidence/seed.txt"
    x-haichi-git-blob: "291131cac373cee37f3582371259e7deaed281b8"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/index.md"
    x-haichi-git-blob: "561479f9e26c7a0303f6f60703580e061ee94add"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/report.md"
    x-haichi-git-blob: "ba795ca8bc0e385d9d424d0c20598003090be4c9"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native/run.json"
    x-haichi-git-blob: "959dd3c08cdc8903624c781f07bf3d93c47ba8ba"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/references/record.md"
    x-haichi-git-blob: "b692741ce1f308208e384f9a71271b1dd71509de"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/references/research-bundle.md"
    x-haichi-git-blob: "ec84c0f7ac44ffcacae58b9f237c765974777a2b"
  - resource: "https://github.com/haichi-co/.github/blob/main/skills/pdse/references/single-file-transport.md"
    x-haichi-git-blob: "954f3ce3e88edece30532c107a7a982fcd893c5d"
  - resource: "https://github.com/haichi-co/.github/blob/main/tests/pdse/contract.test.mts"
    x-haichi-git-blob: "660c186f2c3fc8b29a28aad51d0c284c01d912fc"
---

# PDSE artifact contract

The [research bundle profile](https://github.com/haichi-co/.github/blob/main/skills/pdse/references/research-bundle.md), [PDSE run record](https://github.com/haichi-co/.github/blob/main/skills/pdse/references/record.md), and [Markdown transport](https://github.com/haichi-co/.github/blob/main/skills/pdse/references/single-file-transport.md) implement the source contract in [#69](https://github.com/haichi-co/.github/issues/69) under approved Decisions #51, #53, #63, #64 and #68. The source references govern the contract. Native OKF v0.3 or a complete reconstructable Markdown transport is mandatory for PDSE output; the run-local JSON record remains authoritative for recorded propositions and frontier state, never product requirements or approval. The generic research profile is separate from PDSE-specific obligations.

The [synthetic native fixture](https://github.com/haichi-co/.github/tree/main/skills/pdse/examples/native) and [single-file equivalent](https://github.com/haichi-co/.github/blob/main/skills/pdse/examples/native.transport.md) illustrate independent questions/options, a scoped conjunctive effect, an expanded scope with reopened work, and a partial checkpoint. The example is hand-authored, not measured exploration quality or an independent semantic review. The transport's path inventory and delimiter grammar preserve file bytes with or without measured lengths; byte counts are optional for hosts without measurement tools. The scoped Git attributes preserve LF in fixture checkouts. Use safe native/archive alternatives for unsupported text assets; do not silently truncate or rename.

The [offline conformance tests](https://github.com/haichi-co/.github/blob/main/tests/pdse/contract.test.mts) execute under the existing credential-free [validate-okf workflow](https://github.com/haichi-co/.github/blob/main/.github/workflows/validate-okf.yml). After installing the existing scoped validator dependencies, run:

```sh
npm ci --prefix src/okf --ignore-scripts --no-audit --no-fund
node --test src/okf/validate.test.mts tests/pdse/contract.test.mts
node src/okf/validate.mts --bundle skills/pdse/examples/native
node src/okf/validate.mts --repo .
```

The fixture tests compare native and reconstructed inventories and raw bytes, check nested/flat forms, reject malformed and unsafe paths or invalid fixture records, and validate both native and reconstructed bundles using the generic OKF validator. They are not an exported parser, a production validator, an orchestration engine or a skill dependency. The central source-pin mode separately validates this curated knowledge bundle. Actual GitHub issue artifact rendering, live delivery, benchmark execution, discovery quality, general semantic validation and skill registration are not implemented here. Later tasks #70–#72 build and evaluate the candidate before any evidence-gated expansion.
