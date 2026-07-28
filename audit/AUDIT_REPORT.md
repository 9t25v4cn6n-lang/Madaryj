# v1/v2 Provenance Audit

## Verdict

**Not reproducible**

The supplied workspace cannot regenerate v1 or v2 from raw inputs. It contains one PowerPoint, five generated workbooks, one compiled HTML file and the handoff, but no product generator, no pipeline entrypoint, no dependency manifest, no raw AR-Sanad narrator CSV, no AR-Sanad relationship graph, no stored Saaid snapshot, no v1 quiz and no second PowerPoint version.

The earliest PowerPoint extraction is independently verifiable, and the 105 correct answers in v2 reconcile internally to the supplied pilot workbooks. That is useful evidence of internal consistency, but it is not a reproducible source chain. The external biographical assertions, matching choices, question selection, distractor selection, explanations and card mappings cannot be regenerated or independently traced to immutable raw files from this workspace.

## Direct answer: is everything directly sourced?

No. The project contains a mixture of direct extraction, generated structure, externally sourced values whose raw source is missing, and authored/generated presentation content.

| Content | Audit classification | Finding |
|---|---|---|
| PowerPoint SmartArt text | Mechanical extraction | Current PowerPoint independently yields 72 slides, 51 diagrams and 599 text-bearing nodes. All 599 current node texts reconcile with `Raw_Nodes` in v4 after its documented line-break cleanup. |
| PowerPoint SmartArt connections | Mechanical extraction | All 345 text-to-text parent connections reconcile with v4 `Raw_Edges`. |
| Teacher/student structure | Parsed or inferred | 305 working relationships are stored as chain edges; 232 are inferred from slide subject plus section headings. All 537 link internally to a raw-edge or semantic-evidence row, but the original generator is missing. |
| Narrator identity matches | Generated matching decisions | 544 occurrence decisions, candidate counts, scores and selected IDs are stored. The raw AR-Sanad data and matching code are missing, so selections cannot be rerun. |
| Canonical biography fields | Claimed external-source values | Names, death data, tabaqah, gradings and biography fields are attributed to `AR-Sanad Narrators data.csv`, but that file is absent. |
| Source corrections | External comparison or manual decisions | 43 corrections record a Saaid URL but no immutable page snapshot. Four are merely marked `User confirmed` without reviewer, date, occurrence ID or evidence URL. |
| Key facts | Generated enrichment | Of 405 facts, 285 contain the complete stored source value inside an authored label. The other 120 contain selected/abridged fragments from the stored source value. All 120 were extractively reconcilable after punctuation/spacing normalization, but the selection and ordering are generated and the generator is missing. |
| Questions | Generated presentation | Question wording, sample selection, answer index, distractors and explanation text are embedded in the compiled HTML. Correct-answer values reconcile internally, but generation cannot be rerun. |
| Narrator cards | Compiled presentation | All 135 canonical cards semantically reconcile to the key-fact workbook after display cleanup. Fifteen additional cards are generic `FALLBACK_*` objects. |

No unsupported factual token was detected in the 120 abridged key facts by the audit's extractive comparison. This does **not** certify those facts against AR-Sanad because the raw AR-Sanad file is missing.

## Strong findings

### 1. The current PowerPoint and v4 raw extraction agree

An independent OOXML read of `Most Famous Chains v1.pptx` produced:

- 72 slides;
- 51 SmartArt data parts;
- 599 text-bearing SmartArt nodes;
- 345 text-to-text parent connections.

The current PowerPoint agrees with all 599 v4 `Raw_Nodes` values after applying the v4 extraction's stored line-break cleanup, and all 345 v4 `Raw_Edges` connections agree exactly by slide and node IDs.

The older `Most_Famous_Chains_SmartArt_Extraction.xlsx` and `Most_Famous_Chains_Extraction_v2.xlsx` contain ten node texts that differ from the current PowerPoint. v4's `Updated_Changes` sheet records exactly those ten changes. This demonstrates that the current local PowerPoint is the later content version, although its filename does not match v4's documented `Most Famous Chains v1(1).pptx` name.

### 2. The conservative pilot counts can be reconstructed internally

Using the stored occurrence audit fields, the documented core filter reconciles to:

- 241 qualifying high-confidence occurrences;
- 135 distinct AR-Sanad profiles;
- the same 135 profiles present in the pilot workbook.

This required interpreting `exact_unique` and `token_subset_unique` as values in `Match_Status`, not `Match_Method`, and excluding the two-word bare kunyah `أبو زبير`. The workbook documentation therefore describes the intent, but does not precisely name the column implementing it.

All 159 pilot relationships are marked `Confirmed both directions`. That confirmation cannot be independently rerun because the raw AR-Sanad graph is absent.

### 3. The v2 factual cores are internally consistent

All 105 correct answers reconcile to the supplied pilot tables:

- 20 chain-completion questions;
- 20 teacher questions;
- 20 student questions;
- 15 death questions;
- 10 tabaqah questions;
- 10 Ibn Hajar grading questions;
- 10 identity questions.

This does not verify distractor selection, question sampling, wording or explanations, because no generator or structured question bank is present.

### 4. Fifteen fallback cards are misleading and unnecessary at the stored-data level

The HTML contains `FALLBACK_061` through `FALLBACK_075`, used by questions 61–75. Each is a death-year question. Every subject narrator resolves uniquely to a canonical pilot narrator, yet the HTML maps it to a generic object such as `الراوي المذكور` instead of the canonical card.

Therefore:

- 90 question-to-card mappings resolve correctly;
- 15 question-to-card mappings use generic fallbacks;
- all 15 fallback subjects have a unique candidate in the supplied pilot workbook;
- “105/105 questions display a card” is not a valid mapping-quality result.

### 5. Slide references fail the contextual-source requirement

All 135 canonical card slide lists match the pilot workbook's stored slide-number lists. Across 244 card-to-slide references, the compiled card data provides bare numbers only. It does not provide occurrence IDs, exact section labels, section subjects, diagram IDs or contextual display labels.

## Source corrections

The correction layer is separate from `Raw_Nodes`, so it does not overwrite current PowerPoint text. This is the correct architectural direction.

However:

- 43 rows point to the live Saaid page without preserving a local snapshot or acquisition hash;
- four rows are marked `User confirmed` with no reviewer, review date, occurrence ID or stored evidence;
- six unresolved review flags remain;
- the matching code that applies corrections is absent.

The live Saaid page was accessible during the audit and representative values were spot-checked. That check does not replace the required immutable source snapshot.

## Required verdict questions

| Question | Answer |
|---|---|
| Can all generated outputs be deleted and regenerated? | **No.** No runnable product pipeline exists in the workspace. |
| Are all raw inputs present? | **No.** AR-Sanad narrator data, the relationship graph, Saaid snapshot and the documented second PowerPoint are missing. |
| Are any domain assertions silently authored? | **Yes/unknown.** Four manual corrections lack formal override evidence; question/card mappings and enrichment selection have no generator. |
| Are any mappings manually embedded? | **The compiled HTML embeds every mapping.** Without generator code, whether each was automated or manually patched is unprovable. |
| Are fallback cards misleading? | **Yes.** Fifteen generic cards imply coverage without identifying the narrator. |
| Is the latest PowerPoint source unambiguous? | **No.** The present filename conflicts with v4's documented source filename, although its content matches v4. |
| Are source corrections transparent? | **Partly.** Raw values remain separate, but evidence snapshots and complete manual-review metadata are missing. |
| Can every displayed fact link to a source field/location? | **Not to an immutable raw file.** The workbook stores source-field claims and exact values, but the underlying dataset is absent. |
| Can every slide reference show title/section context? | **No.** Current card data contains bare slide numbers only. |
| Is v2 safe to use for learning in its current state? | **No, not as a trusted source-backed learning product.** Correct answers are internally consistent, but provenance is incomplete and fallback cards are misleading. |

## Audit limitations

This audit did not silently repair outputs or reconstruct the missing product generator. It independently validated the PowerPoint OOXML layer and compared stored datasets semantically. External AR-Sanad facts and graph confirmations remain unverified because their raw files are absent.

The detailed evidence is in the CSV registers in this directory, especially `FIELD_PROVENANCE.csv`, `MATCH_AUDIT.csv`, `QUESTION_AUDIT.csv`, `FALLBACK_AUDIT.csv` and `REBUILD_DIFF.md`.
