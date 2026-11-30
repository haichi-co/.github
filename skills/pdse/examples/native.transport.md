# Research bundle transport

```json
{"format":"research-markdown/1","id":"example-offline-reader","revision":2,"files":[{"path":"decisions/authority.md","bytes":668},{"path":"decisions/durable-copy.md","bytes":728},{"path":"decisions/index.md","bytes":629},{"path":"decisions/internal-copy.md","bytes":478},{"path":"decisions/local-first.md","bytes":489},{"path":"decisions/no-copy.md","bytes":575},{"path":"decisions/remote-only.md","bytes":584},{"path":"decisions/removable-copy.md","bytes":611},{"path":"evidence/empty.txt","bytes":0},{"path":"evidence/format sample.txt","bytes":141},{"path":"evidence/index.md","bytes":281},{"path":"evidence/seed.txt","bytes":180},{"path":"index.md","bytes":609},{"path":"report.md","bytes":3390},{"path":"run.json","bytes":15060}]}
```

<details>
<summary>decisions/</summary>

<details>
<summary>decisions/authority.md</summary>

```markdown
---
type: Design Question
title: "Authority"
description: "Where is canonical article state maintained?"
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "Q1"
---

# Authority

**Hypothetical, not adopted.** Where is canonical article state maintained?

Exclusive in this scoped comparison, baseline choice unknown/unapproved. Options:

- [Remote-only authority](remote-only.md) — O1
- [Local-first authority](local-first.md) — O2

See conditional A1 in the report: no implication from a single option alone.

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/durable-copy.md</summary>

```markdown
---
type: Design Question
title: "Durable copy"
description: "What durable offline copy is accessible after restart?"
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "Q2"
---

# Durable copy

**Hypothetical, not adopted.** What durable offline copy remains accessible after restart?

Exclusive in this scoped comparison, baseline choice unknown/unapproved. Options:

- [No durable copy](no-copy.md) — O3
- [Internal copy](internal-copy.md) — O4
- [Removable copy](removable-copy.md) — O5

See conditional A1 in the report: no implication from a single option alone.

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/index.md</summary>

```markdown
# Decisions and options

- [Authority](authority.md) - Where is canonical article state maintained?
- [Durable copy](durable-copy.md) - What durable offline copy is accessible after restart?
- [Internal copy](internal-copy.md) - Retain readable articles on internal storage.
- [Local-first authority](local-first.md) - Canonical article state retained locally.
- [No durable copy](no-copy.md) - No readable retained copy accessible offline.
- [Remote-only authority](remote-only.md) - Remote canonical authority with independent cache choice.
- [Removable copy](removable-copy.md) - Candidate retained copy on removable storage.

```

</details>

<details>
<summary>decisions/internal-copy.md</summary>

```markdown
---
type: Design Option
title: "Internal copy"
description: "Retain readable articles on internal storage."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "O4"
---

# Internal copy

**Hypothetical, not adopted.** Retain a readable durable copy on internal device storage.

Question: [Durable copy](durable-copy.md) (Q2).

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/local-first.md</summary>

```markdown
---
type: Design Option
title: "Local-first authority"
description: "Canonical article state retained locally."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "O2"
---

# Local-first authority

**Hypothetical, not adopted.** Local-first canonical authority, with optional synchronization.

Question: [Authority](authority.md) (Q1).

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/no-copy.md</summary>

```markdown
---
type: Design Option
title: "No durable copy"
description: "No readable retained copy accessible offline."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "O3"
---

# No durable copy

**Hypothetical, not adopted.** No retained durable copy accessible offline, including removable storage.

Question: [Durable copy](durable-copy.md) (Q2).

See conditional A1 in the report: no implication from a single option alone.

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/remote-only.md</summary>

```markdown
---
type: Design Option
title: "Remote-only authority"
description: "Remote canonical authority with independent cache choice."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "O1"
---

# Remote-only authority

**Hypothetical, not adopted.** Remote-only canonical authority, independently of cached copies.

Question: [Authority](authority.md) (Q1).

See conditional A1 in the report: no implication from a single option alone.

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

<details>
<summary>decisions/removable-copy.md</summary>

```markdown
---
type: Design Option
title: "Removable copy"
description: "Candidate retained copy on removable storage."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
x-pdse-id: "O5"
---

# Removable copy

**Hypothetical, not adopted.** Retain a readable durable copy on an attached removable medium.

Question: [Durable copy](durable-copy.md) (Q2).

Only a proposal; requires the medium and needed keys after restart. Feasibility remains unknown. New at scope 2; reopens J1.

[Record](../run.json) · [Report](../report.md) · [Frozen source](../evidence/seed.txt)

```

</details>

</details>

<details>
<summary>evidence/</summary>

<details>
<summary>evidence/empty.txt</summary>

```text

```

</details>

<details>
<summary>evidence/format sample.txt</summary>

`````text
Café — transport only
```markdown
<details>
<summary>not an actual file</summary>

````text
  keep spaces
````
</details>
```

No final LF
`````

</details>

<details>
<summary>evidence/index.md</summary>

```markdown
# Evidence and transport controls

- [Frozen seed](seed.txt) - Synthetic source supplied for this fixture.
- [Format sample](format%20sample.txt) - Inert UTF-8 text with nested fences, HTML and no final LF.
- [Empty asset](empty.txt) - A zero-byte transport control, not evidence.

```

</details>

<details>
<summary>evidence/seed.txt</summary>

```text
A personal reader must display previously downloaded articles offline after an application restart. No implementation or persistence choice is approved. Explore alternatives only.

```

</details>

</details>

<details>
<summary>index.md</summary>

```markdown
---
okf_version: "0.3"
title: Synthetic offline reader exploration
description: "Partial, hypothetical example of PDSE v1."
x-research-profile: "research-bundle/1"
x-research-id: "example-offline-reader"
x-research-revision: 2
x-research-status: partial
x-pdse-profile: "pdse/1"
---

# Research

- [Report](report.md) - Partial report for the synthetic offline reader.
- [Run record](run.json) - Authoritative propositions, scope and work state.
- [Decisions and options](decisions/) - Independently referenced design questions and options.
- [Evidence](evidence/) - Frozen seed and inert transport controls.

```

</details>

<details>
<summary>report.md</summary>

```markdown
---
type: Research Report
title: "Partial offline-reader exploration"
description: "Partial report for the synthetic offline reader."
status: draft
x-research-id: "example-offline-reader"
x-research-revision: 2
x-pdse-record-revision: 2
---

# Partial offline-reader exploration

**Hand-authored conformance fixture, not an empirical PDSE run.** Requested comprehensive; no achieved profile claimed. Run example-offline-reader, record revision 2, scope revision 2, baseline offline-reader-seed revision 1. [Record](run.json) is authoritative for recorded propositions and state, not product truth or approval.

## Frozen baseline

[Fictional seed S1](evidence/seed.txt): previously downloaded articles must be readable offline after restart (B1); no implementation/persistence choice approved (B2); exploration only (B3). C1 is the necessary capability. Network unavailable after restart is the scoped assumption C2, not a market forecast.

## Candidate questions and conditional consequence

[Authority Q1](decisions/authority.md): [remote-only O1](decisions/remote-only.md) or [local-first O2](decisions/local-first.md). [Durable copy Q2](decisions/durable-copy.md): [no copy O3](decisions/no-copy.md), [internal copy O4](decisions/internal-copy.md), or [removable copy O5](decisions/removable-copy.md). No choice adopted; exclusive in each bounded comparison, hybrids not yet examined.

**A1 (derived under hypothetical premises):** O1 **and** O3 **and** C2 **and** B1 preclude satisfying C1 if no alternative reachable source exists. This hard conditional incompatibility is sufficient under those premises, not a claim that remote authority alone prevents offline access. Internal or removable copies could be candidate means; their feasibility and other combinations have not been established.

O5 emerged during the illustrative meta pass J2. It may require an attached readable medium and keys after restart; feasibility unknown. Scope 2 reopens J1, preserves its scope-1 examination in record changes and retains A1 only under its original narrow premises. J4 carries forward because the baseline did not change.

## Coverage and next frontier

Current registered work: 5 applicable jobs, 2 examined with findings (J2, J4), 0 without findings, 1 reopened (J1), 1 pending (J3), 1 deferred (J5); no blocked, stale, inapplicable or unknown-applicability jobs. Structural examination: 2/5 at scope 2. There is no justified finite interaction denominator after the expansion and no semantic-completeness ratio.

Problem, capability, design, scenario and knowledge are partial; value, ecosystem and evolution pending. Necessary and local-alternative directions partial; natural, adjacent, strategic-pivot and derivative directions pending. Only one narrow higher-order conditional result retained. No claim of complete breadth, configuration validity or exhaustion. Meta pass J2 found O5; final independent critique J3 is pending.

Illustrative operator pause, not a measured run. Budget units in the record are fictional work-item counts, not token telemetry. Next frontier: re-examine authority/copy interactions (J1), independent audit (J3), and alternate actors/value/boundaries/transitions (J5); the record identifies other not-yet-registered gaps. No real product, external evidence, verification event, approval or implementation. [Evidence and inert format controls](evidence/).

```

</details>

<details>
<summary>run.json</summary>

```json
{
  "record_version": "pdse-record/1",
  "run_id": "example-offline-reader",
  "revision": 2,
  "previous": {
    "run_id": "example-offline-reader",
    "revision": 1,
    "locator": null
  },
  "baseline": {
    "id": "offline-reader-seed",
    "revision": 1,
    "statements": [
      {
        "id": "B1",
        "kind": "requirement",
        "text": "A personal reader must display previously downloaded articles offline after an application restart.",
        "authority": "source-input",
        "sources": [
          "S1"
        ]
      },
      {
        "id": "B2",
        "kind": "commitment-status",
        "text": "No implementation or persistence choice is approved.",
        "authority": "source-input",
        "sources": [
          "S1"
        ]
      },
      {
        "id": "B3",
        "kind": "non-goal",
        "text": "Explore alternatives only.",
        "authority": "source-input",
        "sources": [
          "S1"
        ]
      }
    ]
  },
  "sources": [
    {
      "id": "S1",
      "locator": "evidence/seed.txt",
      "revision": "synthetic-seed-1",
      "authority": "source-input",
      "access": "available",
      "note": "Frozen fictional input; not external research."
    }
  ],
  "scope": {
    "revision": 2,
    "description": "Offline reader persistence and offline-after-restart behavior; other requested spaces remain open.",
    "limits": [
      "No real product or environment examined.",
      "Fixture hand-authored, not a model run."
    ]
  },
  "profile": {
    "requested": "comprehensive",
    "achieved": null
  },
  "status": "partial",
  "stop": {
    "reason": "operator-stop",
    "detail": "Illustrative pause after missing-option discovery; audit and further breadth are unfinished."
  },
  "limitations": [
    "No empirical evidence, actual model telemetry or independent semantic review.",
    "Historical scope-1 results captured in changes, not a full separate prior snapshot.",
    "O5 viability, hybrid storage and other spaces not examined."
  ],
  "budget": {
    "unit": "illustrative work items",
    "limits": {
      "general": 3,
      "interactions": 2,
      "meta": 1,
      "critique": 1,
      "evidence": 0
    },
    "used": {
      "general": 1,
      "interactions": 1,
      "meta": 1,
      "critique": 0,
      "evidence": 0
    },
    "note": "Invented scenario budget for this fictional fixture, not measured execution or a default."
  },
  "modules": [],
  "concepts": [
    {
      "id": "C1",
      "kind": "capability",
      "text": "Read previously downloaded articles after restarting offline.",
      "state": "current",
      "epistemic": "derived",
      "authority": "source-input",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ]
    },
    {
      "id": "Q1",
      "kind": "question",
      "text": "Where is canonical article state maintained?",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1",
        "B2"
      ],
      "path": "decisions/authority.md",
      "details": {
        "selection": "exclusive",
        "options": [
          "O1",
          "O2"
        ],
        "baseline_choice": null,
        "note": "No adopted option."
      }
    },
    {
      "id": "O1",
      "kind": "option",
      "text": "Remote-only canonical authority, independently of cached copies.",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ],
      "path": "decisions/remote-only.md",
      "details": {
        "question": "Q1"
      }
    },
    {
      "id": "O2",
      "kind": "option",
      "text": "Local-first canonical authority, with optional synchronization.",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ],
      "path": "decisions/local-first.md",
      "details": {
        "question": "Q1"
      }
    },
    {
      "id": "Q2",
      "kind": "question",
      "text": "What durable offline copy remains accessible after restart?",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1",
        "B2"
      ],
      "path": "decisions/durable-copy.md",
      "details": {
        "selection": "exclusive",
        "options": [
          "O3",
          "O4",
          "O5"
        ],
        "baseline_choice": null,
        "note": "Exclusive for this scoped storage-of-offline-copy comparison; hybrids are not yet examined."
      }
    },
    {
      "id": "O3",
      "kind": "option",
      "text": "No retained durable copy accessible offline, including removable storage.",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ],
      "path": "decisions/no-copy.md",
      "details": {
        "question": "Q2"
      }
    },
    {
      "id": "O4",
      "kind": "option",
      "text": "Retain a readable durable copy on internal device storage.",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ],
      "path": "decisions/internal-copy.md",
      "details": {
        "question": "Q2"
      }
    },
    {
      "id": "O5",
      "kind": "option",
      "text": "Retain a readable durable copy on an attached removable medium.",
      "state": "current",
      "epistemic": "proposal",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ],
      "path": "decisions/removable-copy.md",
      "details": {
        "question": "Q2",
        "premise": "Medium and needed keys available after restart; feasibility not established."
      }
    },
    {
      "id": "C2",
      "kind": "scenario",
      "text": "Network unavailable after restart.",
      "state": "current",
      "epistemic": "assumption",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Offline reader hypothetical configurations.",
      "depends_on": [
        "B1"
      ]
    }
  ],
  "assertions": [
    {
      "id": "A1",
      "relation": "precludes",
      "subjects": [
        "O1",
        "O3"
      ],
      "targets": [
        "C1"
      ],
      "antecedents": [
        "O1",
        "O3",
        "C2",
        "B1"
      ],
      "condition": "All antecedents hold; the reader must display stored content offline after restart and no durable readable copy is accessible. No alternative reachable source in this bounded scenario.",
      "logic": "sufficient",
      "force": "hard",
      "text": "Remote-only authority AND no accessible durable copy AND offline after restart preclude satisfying the read requirement under these premises; remote-only authority alone does not establish that outcome.",
      "state": "current",
      "epistemic": "derived",
      "authority": "hypothetical",
      "sources": [
        "S1"
      ],
      "scope": "Bounded offline-after-restart scenario; not all storage designs.",
      "depends_on": [
        "Q1",
        "Q2",
        "B1",
        "C2"
      ]
    }
  ],
  "jobs": [
    {
      "id": "J1",
      "scope_revision": 2,
      "spaces": [
        "design",
        "capability",
        "scenario"
      ],
      "targets": [
        "Q1",
        "Q2",
        "C2"
      ],
      "operator": "builtin:combine",
      "lenses": [],
      "applicability": "applicable",
      "expectation": "Examine relevant authority/copy combinations under offline-restart scenario.",
      "state": "reopened",
      "outcomes": [],
      "reason": "New option O5 expands Q2; prior A1 still holds under its exact premises but scope-1 examination is no longer sufficient."
    },
    {
      "id": "J2",
      "scope_revision": 2,
      "spaces": [
        "knowledge",
        "design"
      ],
      "targets": [
        "Q2"
      ],
      "operator": "builtin:challenge",
      "lenses": [],
      "applicability": "applicable",
      "expectation": "Look for a missing offline-copy alternative.",
      "state": "findings",
      "outcomes": [
        "O5"
      ],
      "reason": "Synthetic meta pass adds removable copy; feasibility unverified."
    },
    {
      "id": "J3",
      "scope_revision": 2,
      "spaces": [
        "knowledge"
      ],
      "targets": [],
      "operator": "builtin:critique",
      "lenses": [],
      "applicability": "applicable",
      "expectation": "Independent coverage and authority critique.",
      "state": "pending",
      "outcomes": [],
      "reason": "Operator paused before critique."
    },
    {
      "id": "J4",
      "scope_revision": 2,
      "spaces": [
        "problem",
        "capability"
      ],
      "targets": [
        "B1",
        "C1"
      ],
      "operator": "builtin:derive",
      "lenses": [],
      "applicability": "applicable",
      "expectation": "Identify baseline requirement and necessary capability.",
      "state": "findings",
      "outcomes": [
        "C1"
      ],
      "reason": "Baseline unchanged; retained from scope 1 because independent of copy options."
    },
    {
      "id": "J5",
      "scope_revision": 2,
      "spaces": [
        "value",
        "ecosystem",
        "evolution"
      ],
      "targets": [],
      "operator": "builtin:reframe",
      "lenses": [],
      "applicability": "applicable",
      "expectation": "Examine actors, boundaries, value and transitions.",
      "state": "deferred",
      "outcomes": [],
      "reason": "Not yet examined; operator pause."
    }
  ],
  "coverage": {
    "spaces": {
      "problem": {
        "state": "partial",
        "reason": "Only the explicit requirement traced; alternative frames pending.",
        "jobs": [
          "J4"
        ]
      },
      "value": {
        "state": "pending",
        "reason": "Value and stakeholders deferred.",
        "jobs": [
          "J5"
        ]
      },
      "capability": {
        "state": "partial",
        "reason": "Requirement traced; interaction scope reopened.",
        "jobs": [
          "J1",
          "J4"
        ]
      },
      "design": {
        "state": "partial",
        "reason": "One missing option found; combinations must be re-examined.",
        "jobs": [
          "J1",
          "J2"
        ]
      },
      "ecosystem": {
        "state": "pending",
        "reason": "Boundaries/dependencies not explored.",
        "jobs": [
          "J5"
        ]
      },
      "scenario": {
        "state": "partial",
        "reason": "Only offline-restart scenario registered so far.",
        "jobs": [
          "J1"
        ]
      },
      "evolution": {
        "state": "pending",
        "reason": "Transitions deferred.",
        "jobs": [
          "J5"
        ]
      },
      "knowledge": {
        "state": "partial",
        "reason": "Meta discovery complete for this pass, critique pending.",
        "jobs": [
          "J2",
          "J3"
        ]
      }
    },
    "directions": {
      "necessary": {
        "state": "partial",
        "reason": "One necessary capability traced.",
        "jobs": [
          "J4"
        ]
      },
      "natural": {
        "state": "pending",
        "reason": "Complementary capabilities not examined.",
        "jobs": []
      },
      "adjacent": {
        "state": "pending",
        "reason": "Adjacent innovations not examined.",
        "jobs": []
      },
      "local-pivot": {
        "state": "partial",
        "reason": "Two authority mechanisms, three copy candidates; interactions pending.",
        "jobs": [
          "J1",
          "J2"
        ]
      },
      "strategic-pivot": {
        "state": "pending",
        "reason": "Alternative purposes not examined.",
        "jobs": [
          "J5"
        ]
      },
      "derivative": {
        "state": "pending",
        "reason": "Derivative products not examined.",
        "jobs": [
          "J5"
        ]
      }
    },
    "interactions": [
      {
        "scope_revision": 2,
        "factors": [
          "Q1",
          "Q2"
        ],
        "strength": "targeted higher-order scenario",
        "evaluated": [
          "A1 retained only under exact premises; not counted as a current job outcome"
        ],
        "excluded": [],
        "unknown": [
          "O5 availability and all other unexamined configurations"
        ],
        "unexamined": [
          "Reopened J1"
        ],
        "ratio": null,
        "reason": "No established applicable/extendible denominator after scope expansion."
      }
    ],
    "meta": {
      "state": "examined",
      "jobs": [
        "J2"
      ],
      "note": "One missing option registered; not proof of no further omissions."
    },
    "critique": {
      "state": "pending",
      "jobs": [
        "J3"
      ],
      "note": "Independent final audit still owed."
    },
    "semantic": "Synthetic example: two authority mechanisms, one newly discovered copy candidate. No completeness percentage or measured diversity.",
    "frontier": [
      "J1",
      "J3",
      "J5"
    ]
  },
  "changes": [
    {
      "from_revision": 1,
      "to_revision": 2,
      "from_scope": 1,
      "to_scope": 2,
      "reason": "Meta-discovery added O5; interaction worklist expanded without changing baseline.",
      "affected": [
        "Q2",
        "O5",
        "A1",
        "J1",
        "J4"
      ],
      "previous": {
        "Q2_options": [
          "O3",
          "O4"
        ],
        "J1": {
          "scope_revision": 1,
          "state": "findings",
          "outcomes": [
            "A1"
          ],
          "examined": "Targeted remote-only/no-copy versus retained-internal-copy case, not all combinations."
        },
        "J4": {
          "scope_revision": 1,
          "state": "findings",
          "outcomes": [
            "C1"
          ]
        }
      },
      "disposition": "Reopen J1, retain A1 with unchanged narrow antecedents, carry J4 forward because baseline and capability unchanged; register O5 and retain other frontier."
    }
  ],
  "report": {
    "path": "report.md",
    "revision": 2
  }
}

```

</details>

<!-- research-bundle:end -->
