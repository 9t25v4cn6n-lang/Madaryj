# Sprint 3 — Narrator Card Data Feasibility: Executive Decision Brief

## Decision

The five-pillar narrator card can be populated faithfully only as a **progressively disclosed, evidence-state-aware card**. Identity and core chronology have strong coverage and should be implemented now. The map, grading summaries, relationship timeline and memorable facts are feasible only with explicit fallbacks and controlled review. No pillar requires AI generation.

The analysis covers all 167 Tier A narrators. Tier B narrators are excluded and remain review-only.

Scorecard dimensions are intentionally non-exclusive: the same narrator can have direct raw data, a deterministic display derivation and a review-required ambiguity within one pillar.

## What the data supports

- **Who:** Core identity (display/canonical name, exact tabaqah and death information) is complete for 161/167 (96.4%). Kunyah and descriptors remain optional rather than blocking.
- **Where:** 127/167 (76%) have at least one recognized explicit place suitable for a role-labelled map. Only 90/167 (53.9%) have a conservatively supported dominant location. 86 (51.5%) need geographic review because of multiple, disputed, inferred or unrecognized place semantics.
- **When:** Exact tabaqah and death wording are nearly complete. Relationship comparison timelines are supported for 51/167 (30.5%): 3 full two-sided and 48 partial one-sided. Birth is too sparse to be a core requirement.
- **How regarded:** 145/167 (86.8%) allow a conservative broad reliability headline. 40 (24%) contain a material caveat detected from exact wording. 42 (25.1%) require review because the wording is non-ordinal, missing or contextually complex.
- **Connections:** The strict curriculum-confirmed subset gives 36 (21.6%) narrators a high-confidence teacher, 18 (10.8%) a high-confidence student and 3 (1.8%) both. The broader reciprocal raw graph supplies candidates for nearly all narrators, but contains 575 machine-detected impossible edges across 97 profiles. It is therefore a review pool, not display-ready truth.
- **Distinctiveness:** The strict extractive selector finds three eligible fact candidates for 2 (1.2%), two for 12 (7.2%), one for 57 (34.1%) and none for 96 (57.5%). These are candidates, not approved prose; facts should be “up to three” and reviewed, never quota-filled.

## Simplest honest treatment

1. Implement identity, exact tabaqah, exact/concise death and full Ibn Hajar wording now.
2. Pilot a **role-labelled multi-place map**. Do not require a main pin; show a dominant pin only when the machine-readable rule marks it directly supported.
3. Show a grading headline only when extraction is safe. Always show a visible caveat indicator when detected and retain full wording on expansion. Non-ordinal values such as `له رؤية` remain descriptions, not ladder positions.
4. Show up to three curriculum-verified teachers and students, with current-chain anchors first. Keep reciprocal raw-graph candidates separate for review and automatically exclude impossible chronology.
5. Show relationship timelines only where real verified neighbours and parseable chronology exist. Default chronology remains tabaqah + death.
6. Pilot zero-to-three extractive memorable facts through a small review register.

## Product decisions required

- Approve one-sided relationship modules as a valid final state.
- Approve maps without a compulsory primary pin.
- Approve “up to three” facts rather than exactly three.
- Name the scholarly reviewer/authority for grade decomposition, ambiguous geography and fact selection.
- Decide whether the card is primarily quiz feedback or a directory profile; the recommended answer is compact feedback with deeper profile disclosure.
- Confirm that public redistribution of the pinned source dataset is licensed or permissioned.

## Module recommendations

| Module | Decision | Coverage/risk/fallback |
|---|---|---|
| Identity | **Implement now** | Strong coverage; omit optional missing kunyah/descriptor. |
| Map | **Pilot with review** | 76% explicit usable coverage; multi-pin roles; omit or review inferred-only cases. |
| Timeline | **Pilot with review** | 30.5% full/partial relationship support; otherwise show tabaqah/death only. |
| Grading | **Implement raw now; pilot derived summary** | 86.8% safe headline; full wording is authoritative fallback. |
| Relationships | **Implement verified subset now** | Strict two-sided coverage is low; broader reciprocal graph is candidate-only because 575 impossible edges were detected. |
| Memorable facts | **Pilot with review** | Variable coverage; zero-to-three facts, exact source links, no AI. |

## Reproducible effort model

- One-off engineering: 164 hours (20.5 eight-hour person-days) across canonical projection, parsers, ranking, review registers, tests and documentation.
- One-off scholarly review: 34.6 hours from record counts and per-record review constants stored in the manifest.
- Ongoing maintenance: 6 review minutes per changed/new record plus deterministic rebuild and QA; no per-card runtime maintenance.

These are workload-model outputs, not delivery commitments; every constant is machine-readable in `manifest.json`.

The complete counts, rules, 167-row dataset, 15 payloads and exceptions are adjacent to this brief.
