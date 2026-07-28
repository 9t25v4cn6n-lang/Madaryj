# Codex Handoff: Rijāl Learning System

**Status:** Audit-first handoff  
**Immediate phase:** Freeze v1/v2 and establish provenance  
**Do not begin v3 until the audit gate is passed**

---

## 1. Purpose of this handoff

This document transfers an existing prototype and its product decisions into a local Codex workflow.

The project has reached a deliberate stopping point. The next task is **not** to improve the quiz, add English assistance, redesign the interface, or implement v3. The next task is to inspect the actual local project files and determine whether v1 and v2 are genuinely reproducible from stored raw sources through transparent code transformations.

The user does not want reassuring language or a superficial code review. The user needs enough evidence to be confident that the factual foundation is clean before any further product development.

The audit is therefore a product gate.

---

## 2. How to work with the user

### 2.1 Interaction style

Act as a senior product engineer, data architect and critical collaborator.

Do not optimise for agreement. Challenge assumptions when:

- a proposed feature adds complexity without enough learning value;
- an architectural shortcut reduces traceability;
- an automated method creates false confidence;
- a manual decision is being hidden behind the appearance of determinism;
- a feature should be delayed until real use proves its value;
- the user's wording implies an unnecessarily absolute rule.

Distinguish clearly between:

- what is confirmed from the repository;
- what is inferred;
- what is merely documented in generated artefacts;
- what remains unproven;
- what you recommend.

Do not describe a component as “clean,” “deterministic,” or “source-backed” unless the code and rebuild evidence support that conclusion.

Keep answers top-loaded. State the key finding or decision first, then the supporting detail. Avoid long generic explanations. However, do not sacrifice completeness in audit artefacts.

### 2.2 Product collaboration rule

The goal is to build the best learning product, not to implement every requested feature.

A useful default principle that emerged during design is:

> Each release should introduce one major capability rather than many loosely tested features.

The user values conceptual improvements to the learning model more than feature count.

### 2.3 Arabic rule: absolute

**Never transliterate Arabic into Latin script.**

This applies to:

- narrator names;
- kunyahs;
- nisbahs;
- technical terms;
- narrator gradings;
- sanad text;
- labels taken from the source material.

Whenever Arabic is needed, retain the original Arabic script.

Do not create Latin-script approximations of Arabic names or terms in the database, UI, exports, display code or English-assisted version.

English may surround Arabic content, but it must not replace Arabic domain vocabulary through transliteration.

---

## 3. What is being built

The project is a deterministic **rijāl learning environment** built from a PowerPoint containing famous isnād chains and narrator-centred slides.

It began as a quiz prototype but is moving toward a broader learning product in which each interaction:

1. assesses recall;
2. explains the answer;
3. displays narrator information;
4. reconnects the narrator to the visual chain or source slide.

The product should remain source-disciplined and auditable.

The intended high-level pipeline is:

```text
Raw PowerPoint and downloaded source datasets
    ↓
Deterministic extraction
    ↓
Semantic chain / relationship graph
    ↓
Narrator identity matching
    ↓
Canonical narrator knowledge
    ↓
Optional semantic enrichment
    ↓
Deterministic question and card generation
    ↓
Arabic and English-assisted presentation builds
```

The underlying database should contain knowledge, not unnecessary prewritten UI sentences.

For example, the canonical data should store:

```text
Question type = teacher
Subject narrator ID = Cxxxx
Answer narrator ID = Cyyyy
Source relationship ID = Rzzzz
```

The renderer should produce the question wording. It should not require a separate stored sentence for every language or phrasing variant.

---

## 4. Core product architecture

### Layer 0 — Immutable raw sources

Examples:

- PowerPoint source files;
- AR-Sanad / Itqan CSV or structured datasets;
- downloaded source pages or snapshots;
- any other original reference files.

These files must never be silently altered.

Every raw source should have:

- a stable filename;
- a source description;
- acquisition date where known;
- checksum;
- licence or usage note where relevant.

### Layer 1 — Mechanical extraction

Direct copies and structural extraction only.

Examples:

- PowerPoint SmartArt nodes;
- SmartArt edges;
- slide text;
- slide titles;
- node paths;
- root-to-leaf chains;
- exact Arabic text occurrences.

No identity resolution, spelling correction or scholarly interpretation should overwrite this layer.

### Layer 2 — Interpreted structure

Deterministic interpretation of source layout.

Examples:

- teacher → student direction;
- slide subject;
- section type such as `شيوخه (ص)`, `شيوخه (ت)` or `تلاميذه`;
- relationship category;
- occurrence context.

Every interpreted record must retain pointers to its Layer 1 evidence.

### Layer 3 — Identity resolution and canonical knowledge

Examples:

- local narrator ID;
- matched AR-Sanad profile ID;
- exact source expression;
- canonical full name;
- death information;
- tabaqah;
- Ibn Hajar grading;
- source-confirmed teachers and students.

This layer must distinguish:

- direct exact matches;
- uniquely resolved normalised matches;
- context-resolved matches;
- fuzzy matches;
- manually reviewed overrides;
- unmatched or ambiguous cases.

### Layer 4 — Semantic enrichment

Only content that requires human-style language or selection should live here.

Examples:

- key facts;
- concise explanations;
- learning hints;
- memory aids;
- English explanatory prose.

This layer may use AI later, but AI output must never be confused with canonical source data. It must retain the source field/value and review status.

### Layer 5 — Presentation

Deterministic rendering only.

Examples:

- Arabic quiz;
- English-assisted quiz;
- narrator cards;
- full source slide display;
- Anki export;
- printable cards;
- future mobile or web interfaces.

Presentation output is disposable and must be reproducible.

---

## 5. Known project artefacts

The following filenames have appeared in the work so far. Codex must locate the actual local files and determine which copies are current.

### PowerPoint sources

- `Most Famous Chains v1.pptx`
- A workbook README also refers to `Most Famous Chains v1(1).pptx`

There appear to be at least two uploaded/cached instances or versions of the PowerPoint. Do not assume they are identical. Compare hashes and content. Determine which file was used to generate each downstream workbook.

### Extraction and working workbooks

- `Most_Famous_Chains_SmartArt_Extraction.xlsx`
- `Most_Famous_Chains_Extraction_v2.xlsx`
- `Most_Famous_Chains_Working_Data_v3.xlsx`
- `Most_Famous_Chains_Itqan_Match_v4.xlsx`
- `Rijal_Pilot_High_Confidence_v1.xlsx`
- `Rijal_Pilot_135_With_Key_Facts_v1.xlsx`

### Quiz output

- `Rijal_Quiz_v2_With_Narrator_Cards.html`

Locate any additional v1 quiz files, question-pool workbooks, scripts, intermediate JSON files, slide images and generated exports. They were not all available in the preliminary chat-level review.

### Referenced but not yet confirmed raw sources

At least one workbook refers to:

- `AR-Sanad Narrators data.csv`
- an AR-Sanad teacher/student graph or equivalent structured relationship data;
- a Saaid webpage used in an earlier source spelling audit.

Locate the exact raw files or snapshots. A workbook that says a value came from a CSV is not a substitute for the CSV itself.

---

## 6. Current documented scope

The current conservative pilot is documented as containing approximately:

- 135 narrators;
- 159 confirmed teacher/student relationships;
- 241 high-confidence source occurrences.

The documented inclusion rule for the pilot was conservative:

- candidate count = 1;
- high-confidence occurrence;
- match method `exact_unique` or `token_subset_unique`;
- exclude one-word names;
- exclude bare kunyahs and laqabs;
- exclude network-resolved cases;
- exclude fuzzy, ambiguous and unmatched cases;
- deduplicate by AR-Sanad profile;
- retain a relationship only when both narrators pass and AR-Sanad confirms the link.

Codex must verify that the implementation actually follows this documented rule.

The wider question pool was described approximately as:

- chain completion: ~788;
- teacher: ~159;
- student: ~159;
- death year: ~23;
- tabaqah: ~134;
- Ibn Hajar grading: ~134;
- identity: ~127.

Birth-year questions were intentionally removed after review.

The current v2 HTML contains 105 quiz questions and narrator-card support. The previous work reported that 105/105 questions display a card. This statement is **not equivalent to 105 correct narrator mappings** and must not be treated as an audit success.

---

## 7. v1 and v2 product history

### v1

The first quiz established the basic question-based learning model.

Expected question families included:

- chain completion;
- teacher identification;
- student identification;
- death year;
- tabaqah;
- Ibn Hajar grading;
- identity.

Locate the actual v1 artefacts and generator. Do not reconstruct v1 from memory unless the original cannot be found; report that absence explicitly.

### v2

v2 added narrator cards after answering.

The card currently includes some or all of:

- canonical full name;
- source/common name;
- death information;
- tabaqah;
- Ibn Hajar grading;
- key facts;
- teachers;
- students;
- slide references.

Identity questions were changed because directly asking for the “full name of X” often revealed the answer. The intended identity prompt should use an alternative form already present in the source data, such as:

- kunyah;
- laqab;
- common name;
- abbreviated source form.

The answer is the fuller identity.

---

## 8. Preliminary audit findings

These findings come from inspection of generated artefacts and workbook documentation. They are not yet a repository-level certification.

### 8.1 What currently appears source-backed

The extraction workbooks state that SmartArt extraction used direct OOXML parsing:

- no OCR;
- no manual transcription;
- exact Arabic text preserved;
- raw nodes and edges retained;
- root-to-leaf chains generated deterministically.

The working data documents:

- 72 slides;
- 51 SmartArt diagrams;
- 599 text-bearing SmartArt nodes;
- 345 raw SmartArt edges;
- 232 semantic teacher/student relationships;
- 537 unified working relationships;
- 392 distinct exact name expressions;
- 6 current review flags.

The relationship logic is documented as:

- explicit SmartArt parent–child edges become relationships;
- later narrator-centred slides use the slide subject plus section headings such as `شيوخه (ص)`, `شيوخه (ت)` and `تلاميذه`;
- relationships are standardised into Teacher → Student direction;
- raw extraction remains available.

The high-confidence narrator metadata appears to be copied from AR-Sanad structured fields after matching.

### 8.2 What is not yet proven

The generator scripts were not available in the preliminary review.

Therefore the following claims remain unproven:

- that every workbook can be regenerated;
- that the current HTML was produced entirely by a script;
- that no workbook or HTML file was manually patched;
- that the documented inclusion rules exactly match the implementation;
- that every `narratorId` attached to a question was selected deterministically;
- that every key fact is generated through a transparent rule;
- that every final output was built from the latest PowerPoint source;
- that the raw AR-Sanad files are present and unchanged.

### 8.3 Key-fact issue

The key-fact workbook describes 405 records: three facts for each of 135 narrators.

The source values appear to come from structured biography fields, and a `Fact_Audit` sheet is documented as preserving the exact source field and source value.

However, the displayed facts include authored wrappers such as:

```text
من صلاته وأحواله العائلية: [source value]
من رحلاته أو مواطن انتقاله: [source value]
من أشهر ما قيل فيه: [source value]
```

These are deterministic sentence templates, not raw-source data.

This is not necessarily a factual error, but the current workbook mixes:

- source values;
- selection logic;
- presentation wording.

Target correction:

- canonical/enrichment data should store the source field, exact source value, selection score and provenance;
- renderer code should add reusable presentation labels;
- no authored wrapper should masquerade as part of the original source quotation.

### 8.4 Fallback narrator-card issue

The v2 HTML contains objects with identifiers such as:

```text
FALLBACK_069
FALLBACK_070
...
```

Some fallback cards use generic content such as:

```text
sourceName = الراوي المذكور
fullName = الراوي المذكور
death = 94 هـ
facts = ["سنة الوفاة المذكورة في البيانات: 94 هـ."]
```

This is a serious audit concern.

It suggests that “all 105 questions display narrator cards” may have been achieved partly by attaching generic cards rather than by resolving the correct narrator.

Codex must identify:

- how many fallback records exist;
- which questions use them;
- why they were created;
- whether their values came from a source field;
- whether the intended narrator can be identified;
- whether any fallback mapping was manually written;
- whether the fallback card can mislead the learner into thinking a narrator was identified.

Do not preserve generic fallback cards merely to maintain 105/105 display coverage. A transparent “not linked” state is better than a misleading card.

### 8.5 Embedded compiled data

The HTML contains embedded question and narrator-card objects.

This is acceptable only as compiled output.

The HTML must not become an authoritative database, and it must never be manually patched then used as the input for later versions.

### 8.6 Source corrections

The v4 matching workbook documents a `Source_Corrections` layer and says raw extraction remains unchanged.

Verify:

- the correction source;
- whether every correction is evidence-backed;
- whether corrections are applied only to matching;
- whether corrected names ever overwrite the exact PowerPoint form;
- whether any correction was manually inserted without an audit row.

### 8.7 Match-method inconsistency risk

The v4 canonical workbook appears to contain some methods beyond the conservative pilot rule, including network/fuzzy resolution in the broader matching layer.

That is acceptable only if:

- the high-confidence pilot correctly excludes them;
- later code does not accidentally reintroduce them;
- each resolution remains occurrence-specific;
- ambiguous short names are not globally collapsed.

---

## 9. The governing provenance rule

The user's initial formulation was:

> Code should reference stored raw files, and code should only perform transformations. No factual data should be manually written.

Use the following refined rule:

> No domain assertion may be silently authored.

A domain assertion includes:

- narrator identity;
- spelling correction;
- teacher/student relationship;
- death information;
- tabaqah;
- grading;
- biographical fact;
- source occurrence → narrator mapping;
- question → narrator-card mapping;
- slide or section attribution.

Handwritten content is still legitimate for:

- UI labels;
- question templates;
- HTML/CSS;
- formatting logic;
- deterministic category descriptions;
- renderer text;
- quality thresholds;
- documented configuration.

### 9.1 Human judgement is permitted, but only as an explicit override

Some identities cannot be resolved safely by code alone. Short names such as `مالك`, `شعبة` or `الأعمش` may require context.

Do not force every case into an automated match merely to claim purity.

A human-reviewed override is acceptable when stored separately with:

- override ID;
- exact source occurrence ID;
- slide number;
- slide title/section context;
- source expression;
- selected canonical narrator ID;
- candidate alternatives;
- evidence;
- reason;
- reviewer;
- review date;
- confidence;
- status;
- affected downstream records.

The override file is part of the auditable transformation inputs, not part of the immutable raw source.

Undocumented manual editing is not acceptable.

---

## 10. New slide-context requirement

A bare slide number is insufficient.

Every narrator, relationship, fact or question that refers to a slide must expose the slide's meaningful context.

### 10.1 Required source fields

At minimum, preserve:

- `Slide_Number`
- `Slide_Title_Exact`
- `Section_Label_Exact`
- `Section_Subject_Exact`
- `Diagram_ID` or source object ID where available
- `Occurrence_ID`
- `Slide_Display_Label`

### 10.2 Display rule

The number remains the stable identifier, but the UI and audit outputs should show something like:

```text
Slide 46 — قتادة بن دعامة — شيوخه (ت)
```

or, for an early chain slide:

```text
Slide 3 — أبو هريرة — أصح الأسانيد
```

The exact format may vary, but it must communicate:

- where the user is in the presentation;
- what the slide is about;
- which subsection supplied the occurrence.

Do not invent a title if the PowerPoint has no formal title. Derive a deterministic display label from exact extracted text and mark the component type, for example:

- formal title;
- inferred subject;
- section heading;
- fallback first meaningful text.

### 10.3 Multi-section slides

A single slide may contain multiple chain groups or sections.

Therefore slide context must be occurrence-level, not merely slide-level.

Two records from the same slide may require different section labels.

### 10.4 Product requirement

Narrator cards and future slide views must never show only:

```text
46
```

They should show the contextual label and may also offer the full slide.

---

## 11. Language and English-assisted direction

This is a future stage. Do not implement it during the provenance audit.

### 11.1 Canonical Arabic remains untouched

Existing Arabic columns remain.

English assistance must be added through new columns or deterministic presentation templates. It must never replace canonical Arabic data.

### 11.2 No transliteration

Names, technical terms and narrator gradings remain in Arabic.

For example, do not replace or transliterate narrator names, `ثقة`, `صدوق`, `ضعيف`, `الطبقة`, `الكنية`, or other domain terminology.

### 11.3 Hybrid questions

Questions in the assisted version will often be hybrid:

```text
Who was a teacher of قتادة بن دعامة؟
```

The grammatical scaffolding may be English while the narrator name and technical terms remain Arabic.

Questions should therefore be generated from structured data and templates, not translated as opaque complete sentences.

### 11.4 Grading display

Ibn Hajar grading and technical terms should remain Arabic.

An English explanation may optionally appear alongside the Arabic, but the Arabic must remain the primary displayed value.

### 11.5 One-time AI enrichment

The user strongly prefers high-quality AI translation over conventional machine translation.

The likely approach is:

1. retain canonical Arabic fields;
2. add new English or assisted fields only where valuable;
3. generate those fields once with AI;
4. preserve source Arabic beside each output;
5. run a second verification pass;
6. flag uncertain or interpretive outputs;
7. manually review flagged rows;
8. freeze approved results;
9. keep runtime fully deterministic and offline.

Do not create live AI translation in the quiz.

### 11.6 Mode names unresolved

Earlier labels such as “Study” and “Reference” were rejected because they imply different functions rather than clearly describing the language/presentation difference.

Do not choose final mode names without further product discussion.

---

## 12. v3 backlog — frozen until audit passes

### 12.1 Dual narrator cards

For a relational question such as:

```text
Who taught قتادة بن دعامة؟
```

show both:

```text
Question narrator
    ↓
Answer narrator
```

The current version generally shows only the answer narrator.

### 12.2 Full relevant slide

The source slide has educational value because it visually reinforces the chain.

For the first v3 implementation:

- show the full relevant slide;
- keep it simple;
- no automatic cropping;
- no node highlighting;
- no expand/collapse complexity.

Cropping and highlighting are possible later enhancements only after use proves they are valuable.

### 12.3 Deterministic hints

Possible hint sources:

- death century;
- famous teacher;
- famous student;
- kunyah;
- generation;
- source-derived key fact;
- slide context.

Hints should be generated once or deterministically rendered. No runtime AI.

### 12.4 English-assisted presentation

Future capability only after the Arabic source foundation is proven and the English enrichment model is defined.

---

## 13. Product principles already agreed

1. **One source of truth.** Canonical knowledge is maintained once. Quiz, cards, English assistance and exports are views.
2. **Knowledge is not presentation.** Store facts and relationships, not every possible sentence.
3. **Original columns are immutable.** Transformations add derived fields or outputs. They do not overwrite source values.
4. **Deterministic content should be generated by code.** Do not spend AI effort creating sentence templates that code can assemble safely.
5. **AI is for semantic value, not mechanical formatting.**
6. **No transliteration.**
7. **Full provenance beats apparent coverage.** An honest missing card is better than a generic fallback.
8. **Visual source context matters.** Every slide reference includes title/section context.
9. **Start simple.** Prove the learning value of a feature before adding technical sophistication.
10. **Challenge the product, not merely implement requests.**

---

## 14. Codex's immediate mission

### Audit v1 and v2. Do not develop v3.

The audit must determine whether every domain value can be reproduced from stored raw sources through code plus transparent reviewed overrides.

### 14.1 Preserve evidence first

Before modifying anything:

- initialise or inspect version control;
- create an audit branch;
- record hashes of all current files;
- copy generated outputs to a read-only snapshot directory if needed;
- do not clean or rename files until inventory is complete;
- do not overwrite current workbooks or HTML.

### 14.2 Inventory every file

Classify each file as:

- raw source;
- external source snapshot;
- configuration;
- override;
- script;
- intermediate output;
- final compiled output;
- manual working file;
- unknown.

Record:

- path;
- filename;
- checksum;
- size;
- modified time;
- producing script if known;
- inputs if known;
- whether it is reproducible;
- whether it contains domain assertions.

### 14.3 Reconstruct the actual dependency graph

For every output, identify:

- exact inputs;
- exact script/function;
- parameters;
- transformation type;
- output path;
- downstream consumers.

Do not infer the pipeline solely from workbook README tabs. Verify it against code.

### 14.4 Search for hard-coded domain data

Search all scripts, HTML, JSON, CSV, notebooks and workbooks for:

- Arabic narrator names;
- dates;
- gradings;
- tabaqah values;
- relationship pairs;
- AR-Sanad IDs;
- local narrator IDs;
- question answers;
- `narratorId` assignments;
- `FALLBACK_`;
- manually written key facts;
- manual slide numbers;
- source corrections;
- dictionaries or lookup maps.

Classify each finding as:

- legitimate test fixture;
- presentation template;
- transparent configuration;
- reviewed override;
- unexplained hard-coded domain value.

### 14.5 Audit identity matching

For each source occurrence:

- reproduce candidate generation;
- reproduce scoring/normalisation;
- reproduce the selected match;
- retain occurrence context;
- confirm that identical short names are not globally collapsed;
- distinguish automated and manually reviewed selections;
- verify pilot inclusion filtering.

### 14.6 Audit relationship generation

For every retained relationship:

- identify whether it came from an explicit SmartArt edge or a semantic section rule;
- preserve source node IDs;
- preserve slide and section context;
- verify Teacher → Student direction;
- verify any AR-Sanad confirmation step;
- identify duplicates and deduplication rules.

### 14.7 Audit question generation

For every v1/v2 question:

- identify question type;
- identify subject and answer IDs;
- identify source relationship/fact;
- reproduce distractor selection;
- reproduce explanation text;
- identify narrator-card target logic;
- identify slide-context logic;
- confirm whether wording is template-generated or manually embedded.

The question bank should ultimately be represented structurally, not as an unexplained list of complete sentences.

### 14.8 Audit fallback mappings

Produce a dedicated report covering every `FALLBACK_*` record.

For each fallback:

- question ID;
- question type;
- prompt;
- current fallback ID;
- values displayed;
- original source value;
- intended narrator if resolvable;
- reason matching failed;
- whether manually inserted;
- remediation recommendation.

### 14.9 Clean rebuild

From an empty generated-output directory:

1. run the documented pipeline;
2. regenerate all intermediate workbooks/data;
3. regenerate v1 if possible;
4. regenerate v2;
5. compare regenerated outputs to the preserved originals.

Use semantic comparisons as well as binary hashes because spreadsheets and HTML may include ordering or metadata changes.

### 14.10 Field-level provenance

For every canonical and displayed factual field, assign one of:

- raw exact copy;
- mechanically parsed;
- normalised;
- deterministically inferred;
- matched from external source;
- source-confirmed;
- manually reviewed override;
- AI-generated enrichment;
- presentation template;
- unknown.

No field may remain unclassified before the audit passes.

---

## 15. Required audit deliverables

Create the following inside an `audit/` directory.

### `AUDIT_REPORT.md`

Executive findings, risks, verdict and remediation priorities.

### `FILE_INVENTORY.csv`

One row per file with classification and checksum.

### `PIPELINE.md`

Actual dependency graph and rebuild commands.

### `FIELD_PROVENANCE.csv`

Suggested columns:

```text
Dataset
Table_or_Sheet
Field
Record_Key
Value_Category
Raw_Source_File
Raw_Source_Location
Transformation
Script
Override_ID
Confidence
Audit_Status
Notes
```

### `HARDCODED_DOMAIN_VALUES.csv`

Every domain value found in code or compiled output, with classification.

### `MATCH_AUDIT.csv`

Occurrence-level identity matching evidence.

### `RELATIONSHIP_AUDIT.csv`

Relationship-level source and direction evidence.

### `FALLBACK_AUDIT.csv`

Every fallback card and question link.

### `SLIDE_CONTEXT_AUDIT.csv`

Verify slide number, exact title/subject, section and display label.

### `OVERRIDE_REGISTER.csv`

Create even if currently empty. Any legitimate human decision should move here.

### `REBUILD_DIFF.md`

What rebuilt identically, what changed and why.

### `BUILD_INSTRUCTIONS.md`

Exact environment and commands needed to rebuild from raw sources.

### `RECOMMENDED_REMEDIATION.md`

Smallest safe changes needed before v3.

---

## 16. Required audit verdict

Use one of these exact verdict categories:

1. **Clean and reproducible**
2. **Reproducible with documented overrides**
3. **Partially reproducible**
4. **Not reproducible**

Do not invent a softer conclusion.

The report should also answer:

- Can all generated outputs be deleted and regenerated?
- Are all raw inputs present?
- Are any domain assertions silently authored?
- Are any mappings manually embedded?
- Are fallback cards misleading?
- Is the latest PowerPoint source unambiguous?
- Are source corrections transparent?
- Can every displayed fact link back to a source field/location?
- Can every slide reference show title/section context?
- Is v2 safe to use for learning in its current state?

---

## 17. Acceptance gate before v3

v3 may begin only when all of the following are true:

- every raw input is identified and preserved;
- a clean rebuild completes;
- every canonical field has provenance;
- every relationship has source evidence;
- every narrator mapping is automated or explicitly overridden;
- fallback narrator cards are removed, resolved or transparently marked;
- generated HTML is not treated as source;
- key-fact source values are separated from presentation wrappers;
- slide references include contextual labels;
- build instructions work from a fresh output directory;
- unresolved ambiguities are listed, not hidden;
- the user reviews the audit verdict and authorises the next phase.

The strongest acceptance test is:

> Delete all generated outputs, run one documented workflow, and reproduce the factual content of v1/v2 from immutable raw files plus transparent code and explicitly documented overrides.

---

## 18. Remediation direction if the audit fails

Prefer the smallest correction that restores trust.

Likely remediation may include:

- placing raw files under `data/raw/`;
- placing immutable source hashes in a manifest;
- rebuilding extraction scripts;
- introducing stable occurrence IDs;
- separating canonical source values from display text;
- creating explicit override files;
- removing generic fallback cards;
- replacing embedded question facts with structured question records;
- generating the HTML from canonical data;
- adding automated provenance checks;
- adding slide-context fields and display labels;
- adding regression tests for narrator counts, relationship counts and question mappings.

Do not refactor the whole product before the audit identifies the real failure points.

---

## 19. Suggested future repository shape

This is a direction, not a mandatory immediate refactor.

```text
project/
├── CODEX_HANDOFF.md
├── README.md
├── pyproject.toml or requirements.txt
├── data/
│   ├── raw/
│   │   ├── powerpoint/
│   │   ├── ar_sanad/
│   │   └── external_sources/
│   ├── overrides/
│   ├── canonical/
│   ├── enrichment/
│   └── generated/
├── src/
│   ├── extract/
│   ├── interpret/
│   ├── match/
│   ├── provenance/
│   ├── questions/
│   └── render/
├── templates/
│   ├── arabic/
│   └── assisted/
├── tests/
├── audit/
└── dist/
```

Raw data should not live inside scripts. Generated data should not be committed as though it were canonical unless there is a clear reason and provenance metadata.

---

## 20. Testing expectations

Add or recommend tests for:

- source-file hashes;
- PowerPoint slide count;
- SmartArt diagram count;
- raw node and edge counts;
- deterministic relationship count;
- no duplicate stable IDs;
- no relationship direction reversal;
- no unmatched question answer;
- every question source exists;
- every narrator card target exists or is explicitly null;
- no `FALLBACK_*` records in production output unless visibly marked unresolved;
- every slide reference has number + context;
- no Latin transliteration fields;
- original Arabic exact-value columns remain unchanged;
- English-assisted data never overwrites Arabic;
- clean-build repeatability.

Tests should fail loudly rather than silently filling missing values.

---

## 21. Decisions that remain open

Do not resolve these during the audit unless required for remediation:

- final names for Arabic vs English-assisted modes;
- exact English translation workflow;
- which enrichment fields deserve translation;
- final hint policy;
- whether narrator cards show all or selected teachers/students;
- exact dual-card layout;
- whether slide crops/highlighting are worth implementing;
- mastery tracking;
- spaced repetition;
- search and narrator encyclopedia;
- statistics dashboards.

---

## 22. First Codex instruction

Use this as the first operational prompt after opening the local project folder:

```text
Read CODEX_HANDOFF.md in full.

Do not implement v3 or change the product yet.

First preserve the existing state, inventory all files, locate every raw source and generator, and perform the v1/v2 provenance audit defined in the handoff.

Treat workbook README statements as claims to verify, not proof.

Pay particular attention to:
- missing generator scripts;
- multiple PowerPoint versions;
- source corrections;
- occurrence-level narrator matching;
- hard-coded domain values;
- generic FALLBACK narrator cards;
- question-to-card mappings;
- separation of source values from authored fact wrappers;
- clean rebuild reproducibility;
- slide references including slide number plus exact title/section context.

Produce the required audit deliverables and one of the four specified verdicts.

Do not silently repair evidence while auditing. Record the original issue first, then recommend remediation.
```

---

## 23. Final orientation

This project is not merely a quiz generator.

The intended product is a trustworthy learning system whose educational value depends on its ability to preserve and expose the underlying source structure.

The correct next move is not more features. It is to prove that the current foundation deserves to be extended.

Trust should come from:

- immutable sources;
- explicit transformations;
- occurrence-level context;
- transparent human judgement;
- reproducible builds;
- honest unresolved states;
- no transliteration;
- no hidden domain assertions.
