# Question Bank Audit and Deferred Roadmap

Status: product decision record  
Source deck: `Most Famous Chains v2.1.pptx`  
Current generated database reviewed: `site/quiz-database.json`

## Purpose

This file preserves the August 2026 audit of the quiz question bank, including ideas that may be useful later but are deliberately outside the present MVP.

## Explicit scope boundary: no Advanced Mode now

Do not build an Advanced Mode in the current phase. This means no difficulty selector, advanced navigation, advanced question pool, learner-level system or mode-specific UI.

The experimental question types explicitly approved below may be trialled inside the existing quiz, each behind a simple independent on/off configuration switch. Their switches are an editorial control, not an Advanced Mode. All other advanced ideas are documentation for a later phase only and must not be implemented now.

## Implemented MVP release

The August 2026 implementation now generates 663 questions from normalized values and relationship records. Question wording and ordered-chain display strings are composed at runtime; no complete question strings are stored in the database.

| Type | Count | State |
|---|---:|---|
| Death date | 161 | Enabled |
| Tabaqah | 173 | Enabled |
| Ibn Hajar grading | 173 | Enabled, full source wording preserved |
| Teacher | 37 | Enabled |
| Student | 37 | Enabled |
| Famous identifier | 20 | Enabled; PowerPoint-used kunya or repository `shuhra` only |
| Chain completion | 4 | Enabled; strict same-slide, independently anchored triples |
| Chain ordering | 4 | Enabled and independently switchable |
| Chronology comparison | 9 | Enabled and independently switchable; non-overlapping death ranges only |
| Companion teacher | 2 | Enabled and independently switchable |
| Successor teacher | 43 | Enabled and independently switchable |
| Broad kunya | 0 | Disabled |
| Nasab | 0 | Disabled |
| Old identity | 0 | Disabled |

The source-of-truth switches are in `config/question-types.json`. These are editorial build controls for one quiz, not learner-facing modes.

## Question bank before implementation

The current generated database contains 1,048 questions.

| Type | Count | Assessment | Current decision |
|---|---:|---|---|
| Death date | 161 | Useful chronological anchor | Keep |
| Tabaqah | 173 | Useful for the larger chronology | Keep |
| Ibn Hajar grading | 173 | Important, but sometimes text-heavy | Keep the source wording as-is |
| Teacher | 37 | Central relationship knowledge | Keep |
| Student | 37 | Central relationship knowledge | Keep |
| Kunya | 145 | Useful only when genuinely well known | Restrict heavily |
| Nasab | 169 | Current raw composite field is not a good quiz target | Remove from the MVP |
| Identity | 153 | Frequently tautological | Remove current implementation |
| Chain completion | 0 | High learning value | Add |

The `mixed` category is a session mode, not a question type.

## Findings by current question type

### Death date

The answer is copied from repository data and is suitable for recall. Some records contain multiple reported years or ranges, so the wording must not falsely imply a single exact date. Distractors may remain relatively accessible in the MVP; difficulty-aware distractors are deferred.

### Tabaqah

This is strong curriculum content and should remain. The source contains several textual formulations, including qualifiers such as `كبار` and `صغار`. Exact source values can remain for now. Normalized or adjacent-tabaqah distractors are a future difficulty feature.

### Ibn Hajar grading

Keep the complete source grading wording for the current phase. Do not replace it with a concise derived classification. A future advanced mode may separate the headline judgement from qualifications, but that is explicitly deferred.

### Teacher and student

These questions are based on confirmed relationships and should remain. The wording should say “Which of these narrators…” so it does not imply that a narrator had only one teacher or student.

The current distractor logic excludes other known valid teachers or students of the same subject. Preserve that safety rule.

### Kunya

The existing builder attempts to remove the kunya from the question subject. The audit found one definite live leak among 145 generated kunya questions:

```text
Subject: عروة بن الزبير بن العوام أبو عبد الله المدني
Answer:  أبو عبدالله
```

The spacing difference allowed the answer to remain visible. This must be fixed if the category remains.

More importantly, a recorded kunya is not necessarily a commonly used identifier. For the MVP, generate a kunya question only when common usage is evidenced deterministically by at least one of these signals:

1. The PowerPoint itself uses the kunya as the narrator's identifying label and that label resolves uniquely.
2. The repository explicitly records the expression as a `shuhra`.
3. A future reviewed override explicitly approves it as curriculum-worthy.

Do not infer “commonly used” merely because `source_kunia` is populated.

### Nasab

The repository field often combines lineage, nisbah, city, descriptors, alternative affiliations and prose. Decomposing it would add interpretation and complexity that is not wanted in the MVP. Remove nasab questions rather than attempting to decipher the field.

### Identity

The current identity logic is not effective. Among the 153 generated identity questions:

- 13 clues exactly equal the answer;
- 80 more contain, or are contained within, the answer;
- only 60 are materially different.

Remove the current implementation. A future identity category may use only genuinely famous and distinctive kunyahs, laqabs, shuhrah values or materially abbreviated curriculum labels.

## Current structural data available for chains

The current data contains:

- 526 extracted PowerPoint relationships;
- 297 PowerPoint `chain_edge` relationships;
- 229 explicitly classified semantic relationships:
  - 17 `teacher_companion`;
  - 100 `teacher_successor`;
  - 112 `student`;
- 80 PowerPoint relationship pairs confirmed in both directions by the repository;
- 59 confirmed edges whose two endpoints are inside the current trusted narrator scope;
- 14 in-scope three-narrator paths;
- 4 highest-confidence three-narrator paths where both independently anchored edges occur together on the same slide.

The older audit recorded 20 chain questions, but it also records that their selection, distractors and explanations could not be regenerated. Do not restore those stored strings. Rebuild chain questions deterministically from the v2.1 extraction.

## New question types and decisions

### 1. Chain completion — approved for the MVP

Use the four strict same-slide, fully in-scope triples first.

```text
أكمل السند:
[student] عن ______ عن [teacher]
```

The canonical relationship graph is stored as teacher -> student. The renderer must reverse the display into normal sanad reading order. Every question must retain both source relationship IDs and the relevant slide/node evidence.

### 2. Chain ordering — experimental and configurable

Ask the learner to identify the correctly ordered three-person chain. Implement this as a separate question type with an on/off configuration switch. It may be removed from the MVP after product review.

### 3. Chronological comparison — experimental question, not an Advanced Mode

Examples:

- Which narrator died earlier?
- Which of these narrators belongs earlier on the timeline?
- Put three narrators in chronological order.

Only generate a comparison when the reported numeric candidate ranges do not overlap. Implement this behind its own on/off switch in the existing quiz. Do not create an Advanced Mode around it.

### 4. Companion/successor teacher classification — approved subject to identity audit

The PowerPoint directly labels teacher relationships as Companion or Successor. Generate questions only after both endpoints resolve under the trusted identity policy. Preserve the PowerPoint semantic relationship ID as the direct evidence and record repository confirmation separately when it exists; do not require repository duplication, because the repository-confirmed chain-edge table does not reproduce these list relationships. Keep each type separately configurable.

### 5. Teacher — approved

Keep, with wording correction.

### 6. Student — approved

Keep, with wording correction.

### 7. Death — approved

Keep source values and current approachable distractor difficulty.

### 8. Tabaqah — approved

Keep source values and current approachable distractor difficulty.

### 9. Ibn Hajar grading — approved without simplification

Keep the complete source grading. Do not substitute concise classification.

### 10. Kunya, laqab and shuhrah — only when demonstrably famous

Common usage needs explicit evidence. Suitable evidence is a PowerPoint curriculum label, repository `shuhra`, or reviewed override. Do not create a broad laqab or kunya category merely from populated repository fields.

### 11. Nasab — rejected for the MVP

Do not decompose or interpret the raw nasab field. Disable current questions.

### 12. Current identity matching — rejected

Disable the tautological implementation. Preserve the idea for a future famous-identifier category.

### 13. Unreviewed detailed/derived grading — rejected

Do not add derived concise grading or unreviewed semantic grading bands. Preserve the copied source wording.

## Deferred ideas — record only; do not implement now

The following remain valuable but are not part of the immediate MVP and must not be implemented in this phase:

- connected-pair recognition;
- identify the broken link in a chain;
- chain direction questions;
- multi-step chain ordering beyond three narrators;
- chronological ordering and proximity;
- reverse tabaqah questions;
- Al-Dhahabi grading questions;
- birth-year questions;
- location-association questions;
- reviewed shuhrah and laqab questions;
- reviewed kinship questions;
- difficulty-specific distractor strategies.

## Data directly available but not currently quiz-ready

Within the 176-narrator trusted scope:

| Field | Coverage | Decision |
|---|---:|---|
| Al-Dhahabi grading | 156 | Advanced/deferred |
| Birth year | 67 | Lower priority |
| Living-city association | 112 | Defer while location semantics are under review |
| Death city | 83 | Requires normalization |
| Journey city | 54 | Do not imply journey order |
| Shuhrah | 24 | Use only when demonstrably famous |
| Laqab | 51 | Use only when demonstrably famous |
| Kinship description | 164 | Requires review/decomposition; deferred |
| Madhhab | 39 | Specialist and deferred |
| Alternative names | 176 | Require uniqueness and meaningful-difference gates |

There are 326 memorable-fact candidates and zero approved memorable facts. No factual quiz question should use these candidates until reviewed.

The current data does not establish friendships, personal anecdotes, historical encounters, birthplaces or ordered journeys. Chronological peers can be derived cautiously from tabaqah and non-overlapping dates, but they must not be described as friends.

## Distractor policy decision

The current distractors are acceptable for the MVP. Do not make the quiz substantially harder by forcing extremely similar alternatives.

Preserve these safeguards:

- four normalized-unique options;
- no other confirmed teacher/student of the subject used as a false distractor;
- deterministic option selection and order;
- no answer text exposed in the prompt.

Difficulty-aware distractor policies may later use nearby dates, adjacent tabaqāt, related grading bands and chain-neighbour narrators. They are not part of the current implementation phase.

## Configuration requirement

Experimental types must not be hard-coded into the default experience. Introduce one human-editable question-type policy file containing at least:

```json
{
  "chain_completion": { "enabled": true },
  "chain_order": { "enabled": true },
  "chronology_compare": { "enabled": true },
  "teacher_companion": { "enabled": true },
  "teacher_successor": { "enabled": true },
  "teacher": { "enabled": true },
  "student": { "enabled": true },
  "death": { "enabled": true },
  "tabaqa": { "enabled": true },
  "grade": { "enabled": true },
  "famous_identifier": { "enabled": true },
  "kunya": { "enabled": false },
  "nasab": { "enabled": false },
  "identity": { "enabled": false }
}
```

The exact schema may include a stable label and review note, but question truth and answers must remain in normalized source-backed tables rather than this configuration file.

## Recommended immediate implementation sequence

1. Add the question-type policy file and validation.
2. Disable current nasab and identity generation through policy.
3. Replace broad kunya generation with the famous-identifier eligibility gate.
4. Correct teacher/student wording.
5. Add deterministic same-slide chain triples and chain completion.
6. Add configurable chain ordering.
7. Add configurable, non-overlapping chronology comparisons.
8. Audit and add configurable Companion-teacher questions.
9. Rebuild twice and require byte-identical outputs.
10. Run question invariants, answer-leak checks and representative browser QA before release.

This sequence does not include building an Advanced Mode or difficulty system.
