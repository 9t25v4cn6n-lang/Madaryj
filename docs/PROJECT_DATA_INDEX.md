# Madarij Project and Data Index

Status: **consult before importing, analysing, matching, or serving project data**  
Last consolidated: **2026-07-30**

## 1. Product purpose

Madarij is a learning product for students of Islamic Hadith sciences. Its purpose is to help learners memorise and develop familiarity with:

- chains of transmission;
- narrator identities;
- teachers, students, and recurring relationships;
- chronology and generations;
- connections across the narrator network;
- the wider rijāl landscape.

It is a learning system, not a replacement for a complete scholarly biography or a full jarḥ wa-taʿdīl research interface. It should remain accurate while selecting information for memorability, recognition, retrieval practice, and repeated exposure.

## 2. Narrator-card objective

Narrator cards are specifically optimised for student memorability:

- **Who:** familiar name, canonical identity where useful, kunyah, and distinguishing nisbah.
- **Where:** principal geographic association when defensible, plus meaningful secondary locations with explicit roles.
- **When:** ṭabaqah, death period, and chronology through connected narrators.
- **How regarded:** conservative overall grade plus any material caveat.
- **Connections and distinctiveness:** selected teachers, selected students, current-chain context, and up to three worthwhile memorable facts.

The default experience should favour relationships and memorable distinctions over exhaustive detail. Alternatives, disputes, full source wording, extended relationships, and provenance belong in progressive disclosure.

Important product rules:

- Preserve canonical Arabic; do not transliterate narrator data.
- Do not use runtime AI to invent facts, biographies, grading summaries, places, relationships, or hints.
- Prefer deterministic transformations and transparent reviewed exceptions.
- Do not fill missing information merely to complete a visual module.
- Show zero to three memorable facts; never fill a quota.
- Direct teacher/student relationships are more useful than generic contemporaries.
- An honest missing or unresolved state is better than a generic fallback.

## 3. How to use this index

Before importing a file:

1. Find the required use in the source-precedence table below.
2. Use the highest-authority suitable source, not the newest or most polished file.
3. Check the related manifest, population, and evidence tier.
4. Distinguish raw values, canonical matches, derived values, selection decisions, and frontend wording.
5. Record any new durable input or output in this index.

### Asset labels

| Label | Meaning |
|---|---|
| `raw-authoritative` | Immutable factual source within its stated scope |
| `frozen-input` | Audited, hash-recorded operational input |
| `canonical-generated` | Reproducible derived data suitable for product consumption within its evidence tier |
| `compiled-output` | Consumer artefact; never use as an upstream factual source |
| `historical-reference` | Comparison or historical evidence only |
| `review-only` | Provisional material that requires inspection or approval |
| `partially-superseded` | File remains useful, but a conclusion or policy has since changed |

## 4. Source precedence by task

| Task | Start with | Supporting evidence | Do not start with |
|---|---|---|---|
| Narrator biography fields | `data/raw/ar_sanad/Narrators data.csv` | raw source manifest; generated Tier A identity | workbooks, HTML, screenshots, feasibility prose |
| Narrator identity in the curriculum | `generated/v2/run1/structured_context/narrators.csv`, Tier A only | occurrence matches and field provenance | historical 135 pilot |
| Complete teacher/student candidates | raw `narrated_from` and `narrated_to` arrays | reciprocal check, identity resolution, chronology validation | only the curriculum relationship subset |
| Relationship appearing in the PowerPoint | frozen PowerPoint relationship CSVs | generated confirmed relationships and occurrence evidence | raw graph alone |
| Relationship eligible for assessed quiz questions | `site/quiz-database.json` relationships | site manifest and build rules | all source relationships |
| Slide occurrence or context | frozen occurrence, node, semantic, context, and geometry CSVs | generated occurrence matches | a bare slide number in legacy output |
| Narrator-card feasibility | per-narrator feasibility CSV and machine-readable summary | this index and the analysis manifest | executive brief alone |
| Current site/frontend contract | `site/quiz-database.json`, schema 8 | `site/data-manifest.json` | data embedded in generated HTML |
| General visual design values | `design/design-settings.json` | `DESIGN_SYSTEM.md` | compiled CSS/HTML as source of truth |
| Narrator quick-card visual | `design/references/narrator-card/external-v1/narrator-card-exact-v2/` | `SITE_README.md`; visual QA captures | regenerated `.nc-*` markup or legacy card CSS |

## 5. Authoritative raw sources

| Path | Labels/tags | Description | Important limitations |
|---|---|---|---|
| `Most Famous Chains v2.1.pptx` | `raw-authoritative`, `curriculum`, `chains`, `slides` | Current teaching presentation containing SmartArt chains, narrator-centred sections, and slide context | Authority for what appears in the curriculum, not for the complete biography/network |
| `data/raw/ar_sanad/Narrators data.csv` | `raw-authoritative`, `rijal`, `biography`, `relationships` | Pinned AR-Sanad snapshot containing 18,298 narrator records plus header and 19 source fields | Primary source for biography and raw relationship arrays; source relationships still require identity-aware selection before display |
| `data/raw/ar_sanad/source_manifest.json` | `raw-authoritative`, `manifest`, `provenance` | Repository, commit, source path, size, row count, and SHA-256 for the raw narrator data | Must accompany use of the raw CSV. Upstream: `https://github.com/somaia02/Narrator-Disambiguation`; pinned commit: `ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4` |

### External repository availability

| Repository | Local state | What is available locally | Consequence |
|---|---|---|---|
| `https://github.com/somaia02/Narrator-Disambiguation` | **Shallow full working-tree clone at the pinned commit** | `sources/ar_sanad_repository/`; 183 MB including Git metadata; complete 18-file working tree at commit `ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4` | The clone is ignored by the main project Git and is an inspection source, not canonical input. Approved files must be separately manifested before entering the product pipeline. |

The current project Git repository also has no configured Git remote. That is separate from the AR-Sanad source repository above.

### Additional upstream assets now available in the local clone

The repository tree at the pinned commit has been inspected. In addition to the narrator CSV, it contains:

| Upstream asset | Approximate size | Potential product value | Recommendation |
|---|---:|---|---|
| `Large dataset/sanads.test` + `labels.test` | 5.3 MB | 27,056 real sanad strings from six major Hadith collections aligned to narrator IDs; useful for real-chain adjacency, recurrence, contextual name forms, motifs, and relationship ranking | **Highest-value new asset.** Prototype privately; do not describe counts as universal Hadith frequency |
| `Large dataset/sanads.train` + `sanads.val` and labels | 72.8 MB | Artificial training/validation sanads covering the large narrator population | Useful for disambiguation-model experiments, but **not valid evidence of historical frequency or educational prominence** |
| `v2/` training/validation sanads and labels | 61.9 MB | Updated artificial sanad corpus | Defer unless the product undertakes a dedicated identity-disambiguation model experiment |
| `Lite dataset/` and `Lite Narrators data.csv` | 11.1 MB | Smaller artificial subset covering 2,222 narrators | Redundant for the current 18,298-record source-backed product; useful only for lightweight model experiments |
| `EvaluateOnTest.ipynb` | 134 KB | Model-evaluation code and input-format evidence | Useful for understanding label alignment; not a factual narrator source |
| `README.md` | 1.3 KB | Dataset scope and links to the v1/v2 papers | Preserve if an upstream snapshot is created |

No licence file exists in the inspected pinned repository tree. A public GitHub repository is not, by itself, sufficient evidence of redistribution permission.

The existing local narrator CSV and the cloned `Narrators data.csv` are byte-identical. Do not replace the existing canonical snapshot. The clone is retained for inspection; if another repository file enters a build, copy or reference it through a separately approved source snapshot and manifest.

### Measured real-corpus findings

The reproducible audit at `outputs/source_discovery/ar_sanad_repository_audit.json` found:

- 27,056 sanad rows and 27,056 label rows, with zero alignment mismatches;
- zero invalid narrator labels and zero IDs missing from the 18,298-row narrator table;
- 6,378 distinct narrators in the real test corpus;
- chain length from 3 to 10 narrators, median 6;
- 25,713 unique directed adjacent narrator pairs;
- 41,564 unique ordered narrator triads;
- 23,441 unique complete narrator-ID sequences;
- 123,848 adjacency occurrences, of which 96.07% have reciprocal support in the raw relationship graph;
- 164/167 Tier A narrators present in 23,557 corpus rows;
- 1,556 distinct observed chain-context name forms for those Tier A narrators;
- 161 Tier A narrators observed with neighbours on both sides of at least one chain position;
- all 65 current curriculum-confirmed relationships occur at least once in the real test corpus.

These counts establish strong product potential, but the repository rows contain no book, chapter, hadith number, or external row-level source identifier.

### Current location, biographical-fact, and classical-entry availability

| Need | What is available now | Coverage/use | What is not available |
|---|---|---|---|
| Locations | Raw `living_city`, `death_city`, `journey_city`, plus location-bearing `nasab` fragments | Current Tier A feasibility scan recognizes at least one explicit map-usable place for 127/167 narrators; 90/167 have a conservatively supported dominant location | Historical coordinates, normalized place hierarchy, consistent origin/residence roles, and cited source passages |
| Compact identity/facts | `shuhra`, `laqab`, `nasab`, `selat_karaba`, `mazhab`, `kunia`, dates, places, and assessment wording | Useful for extractive distinctions such as family links, epithets, affiliations, journeys, and scholarly descriptions | A consistently rich anecdotal biography for every narrator |
| Ibn Ḥajar summary | `Ibnhajar_rank` field in the AR-Sanad narrator CSV | Often resembles a compact Taqrīb-style judgement and may contain material qualifications | The complete Taqrīb entry, book/edition/page, entry number, and proof of the precise transcription source |
| al-Dhahabī/critic summary | `zahabi_rank` field, which sometimes contains al-Dhahabī-style assessment and quotations attributed to other critics | Useful as a secondary structured assessment field | A guaranteed verbatim al-Dhahabī entry, exact work, edition/page, and clear separation of al-Dhahabī's own words from quoted critics |
| Full classical rijāl entries | No systematic local corpus | Occasional narrative source references appear inside raw fields, and a few workbook correction rows link to external pages | No stored full entry from Taqrīb al-Tahdhīb, Tahdhīb al-Tahdhīb, Tahdhīb al-Kamāl, al-Kāshif, Siyar Aʿlām al-Nubalāʾ, or another complete rijāl work |

The historical `Rijal_Pilot_135_With_Key_Facts_v1.xlsx` created three fact slots from the structured fields, but quota-filled facts are not authoritative product policy. The stricter current selector finds at least one worthwhile candidate for 71/167 Tier A narrators, at least two for 14, and three for only 2; richer book-entry data would materially improve this area.

### Historical-place mapping policy

The reproducible audit at `outputs/source_discovery/tier_a_location_audit.json` inventories the exact Tier A vocabulary and source statements. It is produced by `scripts/audit_tier_a_locations.mjs`.

- The source schema has **no birth-city field**. Never convert `living_city` or a nisbah into a birth place.
- `living_city` is available for 107/167 Tier A narrators, `death_city` for 80/167, and `journey_city` for 53/167. At least one explicit location statement exists for 134/167.
- The three explicit fields contain 240 narrator-level assertions and 140 normalized fragments. Twenty-five fragments contain detected narrative or uncertainty language and require review.
- `journey_city` supplies a place list or narrative association, not dated itinerary stages. Preserve source order for audit only; do not represent it as travel chronology or draw a route between points.
- A geographic nisbah is an association, not proof of birth, residence, or death. Display it only with the role `nisbah_association` and inferred certainty.
- Broad regions such as الشام, خراسان, العراق, اليمن, and مصر must not be rendered as precise city pins. Use a region geometry when available or an explicitly approximate area marker.
- Historical sites such as واسط, مرو, and الري require historical-site coordinates and a precision statement, not an unexamined modern search result.

The recommended implementation is a local, versioned historical-place authority rather than runtime Google Maps geocoding. Seed it from a citable historical gazetteer, preserve external identifiers and licensing, and review only unmatched or ambiguous source phrases. Each place entity should retain Arabic canonical and alias forms, place type, historical parent region, coordinates or geometry, coordinate precision, temporal validity where known, source identifiers, provenance, and review status. Narrator-place assertions must remain separate and retain narrator ID, source field, exact raw wording, role, certainty, canonical place ID, and provenance.

The current hard-coded place list inside `scripts/analyze_narrator_card_feasibility.mjs` is a feasibility prototype only. Its substring matcher can conflate regions and cities and its coordinates lack field-level gazetteer provenance; refactor it into governed reference data before frontend use.

### Implemented narrator-location vertical slice

The first location contract is implemented and wired into the production quick-card and detailed directory profile. It establishes the data boundary consumed by the supplied quick-card component and expanded-profile view; it does not turn unordered source lists into routes.

| Path | Label/status | Purpose |
|---|---|---|
| `data/reference/historical_places.json` | `review-only`, `reference-data`, `locations` | Forty-five-place development seed with Arabic aliases, city/region type, provisional geometry and explicit non-production status |
| `scripts/build_narrator_locations.mjs` | `deterministic-generator` | Splits source statements, performs conservative exact alias resolution, preserves uncertainty and emits quick/detail selections |
| `generated/v2/run1/narrator_cards/locations.json` | `canonical-generated`, `private-preview` | Versioned `madarij-narrator-locations/v1` contract containing place entities, narrator-place assertions and per-profile quick/detail payloads |
| `generated/v2/run1/narrator_cards/location_review_queue.csv` | `review-only` | Review register for unresolved, ambiguous, narrative or disputed fragments; reviewer columns are intentionally separate from generated assertions |
| `generated/v2/run1/narrator_cards/locations.manifest.json` | `canonical-generated`, `manifest` | Input hashes, rule version, output hash and counts |
| `site/quiz-database.json` | `compiled-output`, schema 8 | Frontend delivery of `places`, `narratorPlaceAssertions` and `profileLocations` tables |

Current deterministic output:

- 167 Tier A profile-location rows;
- 45 provisional place entities;
- 371 fragment-level assertions from 240 source field values;
- 313 confidently resolved assertions;
- 14 candidate matches requiring review;
- 44 unresolved assertions;
- 134 narrators with at least one location source value;
- 58 narrators eligible for a single quick-card principal association under the conservative rule;
- 56 eligible for a single quick-card death place;
- 53 with at least one quick-card journey association.

The site build now runs `npm run locations:build` as part of the narrator-card build before compiling the frontend. Database schema 8 treats the location vocabulary and assertions as relational tables, not authored biography prose. The compact renderer uses only the conservative quick selection; the detailed profile displays every role and original source wording. Journey source order remains explicitly tagged `textual_only_not_chronological` throughout validation.

The place seed is deliberately marked provisional. Do not publish its geometries as reviewed historical coordinates until each production place is reconciled to a citable gazetteer record or approved override. Broad regions must eventually receive appropriate region geometry rather than relying on their development centroids.

### Isolated al-Thurayya reconciliation module

The external gazetteer evaluation is implemented separately under `tools/historical-gazetteer/`. It is not part of the site build and cannot silently replace canonical places.

| Path | Label/status | Purpose |
|---|---|---|
| `data/reference/external/althurayya/places.json` | `external-reference`, `pinned-snapshot`, `not-production` | Aggregated official al-Thurayya place records, preserving spellings, geometry, place type, region and coordinate certainty |
| `data/reference/external/althurayya/manifest.json` | `manifest` | Exact upstream commit, output checksum and deterministic import rule |
| `data/reference/external/althurayya/NOTICE.md` | `licensing`, `provenance` | Citation and the unresolved upstream-repository/WHG distribution-licence distinction |
| `data/reference/external/natural-earth/ne_110m_admin_0_countries.geojson` | `external-reference`, `public-domain`, `orientation-only` | Pinned low-resolution coastlines and present-day boundaries used only to make coordinate review geographically legible |
| `data/reference/external/natural-earth/NOTICE.md` | `licensing`, `provenance` | Natural Earth source, pinned commit, public-domain status and historical-boundary warning |
| `tools/historical-gazetteer/reconcile.mjs` | `deterministic-candidate-generator` | Produces exact, contextual and fuzzy candidates; never approves them |
| `tools/historical-gazetteer/auto-approve-high-confidence.mjs` | `assisted-review`, `deterministic`, `auditable` | Approves only the uniquely plausible exact-Arabic city candidate after entity-type, coordinate-certainty and distance gates; never promotes data |
| `tools/historical-gazetteer/review/approved_crosswalk.json` | `assisted-review`, `human-exceptions`, `authoritative-decision` | Versioned register of rule-attributed city approvals and explicit exception decisions |
| `outputs/gazetteer-reconciliation/reconciliation.json` | `generated-review-contract` | Machine-readable evaluation of the current place authority and all unique narrator place fragments |
| `outputs/gazetteer-reconciliation/review-workbench.html` | `generated-review-tool`, `browser-local`, `not-production` | Self-contained calibration and reconciliation queue; stores draft decisions locally and exports guarded approval JSON without mutating source data |
| `outputs/gazetteer-reconciliation/authority_crosswalk_review.csv` | `review-only` | Crosswalk queue for the 45 current provisional authority records |
| `outputs/gazetteer-reconciliation/assertion_reconciliation_review.csv` | `review-only` | Candidate queue for normalized narrator source fragments, retaining roles and current resolution state |
| `outputs/gazetteer-reconciliation/historical_places.approved-preview.json` | `promotion-preview`, `not-production` | Exact-shape authority preview built only from explicit approvals; current production authority is never modified |

Current pinned source: official al-Thurayya repository commit `558e9b8234c12178ae85e5d76fc8d1500e3bc4de`, containing 2,519 individual place records. The first isolated run evaluates 371 narrator-place assertions as 106 unique normalized fragments. Historical regions are explicitly routed away from point reconciliation. A settlement/region name collision may be resolved automatically only when the local entity is explicitly a city and exactly one settlement candidate passes the certainty and 75 km plausibility gates; multiple plausible settlements remain review-required.

Run `npm run gazetteer:review` to rebuild the workbench, or `npm run gazetteer:test` to regenerate candidates, rebuild both review artifacts, validate critical Arabic matching cases and build the non-production promotion preview. See `tools/historical-gazetteer/README.md` for the approval workflow.

### Implemented narrator-card vertical slice

The current learning-flow narrator card and its expanded profile are now served from a separate deterministic card contract. This is the primary narrator-card implementation; the directory reuses the expanded profile rather than maintaining a second factual model.

| Path | Label/status | Purpose |
|---|---|---|
| `scripts/build_narrator_cards.mjs` | `deterministic-generator`, `narrator-cards` | Resolves identity display fields, date assertions, grading headline/caveats, ranked relationships, fact candidates and field provenance |
| `data/overrides/narrator_card_reviews.json` | `reviewed-override`, currently empty | Stable reviewer decisions for complex grading, relationship display and memorable-fact approval; never edit generated JSON to override a decision |
| `design/references/narrator-card/external-v1/narrator-card-exact-v2/` | `production-component`, `visual-reference`, `external-html`, `not-a-data-source` | Measured HTML/CSS renderer consumed directly by the site build. The demo values remain placeholders and must never be imported as facts; narrow hardening supports real-data states without reconstructing the layout |
| `generated/v2/run1/narrator_cards/cards.json` | `canonical-generated` | Versioned `madarij-narrator-cards/v2` contract with quick/detail foreign keys, separate biographical-status/reliability fields and state flags for all 176 Tier A narrators |
| `generated/v2/run1/narrator_cards/cards.manifest.json` | `canonical-generated`, `manifest` | Input and output hashes, rule versions and coverage counts |
| `generated/v2/run1/narrator_cards/grading_review_queue.csv` | `review-only` | Complex grading wording requiring confirmation of the concise display interpretation |
| `generated/v2/run1/narrator_cards/relationship_review_queue.csv` | `review-only` | High-ranked reciprocal source relationships used as fallback display candidates but still needing better pedagogical ranking review |
| `generated/v2/run1/narrator_cards/memorable_fact_review_queue.csv` | `review-only` | Exact extractive fact candidates awaiting approval; the UI never fills three slots automatically |
| `site/quiz-database.json` | `compiled-output`, schema 8 | Portable frontend tables for cards, dates, grading flags, relationship selections, memorable-fact candidates and field provenance |
| `templates/quiz-site.html` | `presentation-template` | Source-safe view-model adapter and runtime composition of the measured quick card in the existing feedback position, plus the progressive-disclosure profile |
| `design/site.css` | `presentation-source`, `component-host` | General application styles plus only the outer sizing/placement rules for the quick-card Shadow DOM; it no longer contains regenerated narrator-card geometry |

Current deterministic output:

- 176 quick/detail narrator-card records;
- 352 birth/death assertions, including honest missing and multiple-report states;
- 165 usable grading headlines and 62 exact structured qualification flags;
- 31 grading records flagged for review because their context is materially complex;
- 3,864 chronology-safe ranked relationship records retained for detail/ranking, with complete source-list counts preserved separately;
- 174 narrators with at least one selected teacher and all 176 with at least one selected student after curriculum preference, reciprocal-source confirmation and chronology checks;
- 912 high-ranked source-only relationships in the review queue; the leading fallback may display, while the queue remains the place to improve or override pedagogical selection;
- 326 exact memorable-fact candidates, with zero approved at present and therefore zero displayed as learner facts;
- 1,958 field-level provenance records.

Card servicing rules:

- **Presentation boundary:** the external demonstration object is never consumed by the build. A deterministic runtime adapter joins the canonical card, date, place, relationship and approved-fact tables into a presentation-only view model.
- **Identity:** the quick display may use the shorter curriculum-recognisable form, while the complete canonical source name remains in the expanded identity layer.
- **Dates:** quick display uses one deterministic exact value or min–max span; expanded view preserves the complete raw report. Birth is detail-only and omitted when absent.
- **Grading:** headline and exact concise qualification are separate fields. Non-reliability statuses such as `له رؤية` show as source descriptions with no rail marker. Material caveats receive their own readable band. Full Ibn Ḥajar and al-Dhahabī fields remain visible in depth.
- **Relationships:** quick/detail learner lists prefer curriculum-confirmed selections, then use the highest-ranked reciprocal source edge with resolved identity and no chronology conflict. Current-chain context takes priority during relationship questions. A source-only card relationship is not automatically eligible as an assessed quiz answer.
- **Locations:** map pins are projected from matched place entities. No line connects them because source ordering does not establish a journey route. The original Medina–Damascus visual is restricted to Qabīṣah, whose `nasab` explicitly states Medinan origin followed by Damascus; other narrators use the neutral basemap and conservative labels.
- **Distinctiveness:** approved memorable facts may use the fact panel. Until facts are approved, the same visual area is explicitly labelled `Memory key` and contains only deterministic source-backed identity, place and relationship fragments; it is not labelled as a biographical fact.
- **Memorable facts:** exact extracts remain candidates until approved in the override file. The UI shows fewer than three—including zero—rather than manufacture or quota-fill facts.
- **Locations:** points are unconnected geographic associations; source list order is never rendered as a journey route.
- **Presentation:** raw values, canonical facts, derived values, selection decisions and interface labels remain separate. Frontend prose is not stored as source data.

Build with `npm run cards:build`; `npm run site:build` invokes it automatically. The browser QA validates every narrator-card foreign key, prevents unapproved memorable facts from leaking into the quick card, pierces the component Shadow DOM, verifies that a non-ordinal status receives no grading marker, exercises quick-to-expanded interaction, checks progressive disclosure of long names, and tests desktop/mobile page rendering with zero horizontal overflow. The fixed reference composition is horizontally inspectable on narrow phones instead of being miniaturised.

## 6. Frozen operational inputs

These are the normal PowerPoint-derived inputs for deterministic rebuilds. Their hashes, source sheets, columns, and row-count invariants are recorded in `data/input/freeze_manifest.json`.

| Path | Tags | Rows | Purpose |
|---|---|---:|---|
| `data/input/ppt_occurrences.csv` | `frozen-input`, `occurrences`, `identity-context` | 532 | Every retained contextual name occurrence considered for identity resolution after the v2.1 reconciliation |
| `data/input/ppt_relationships.csv` | `frozen-input`, `curriculum-relationships` | 526 | Unified explicit and semantic Teacher → Student relationships retained in PowerPoint v2.1 |
| `data/input/ppt_semantic_relationships.csv` | `frozen-input`, `semantic-sections` | 229 | Relationships derived from narrator-centred teacher/student sections retained in PowerPoint v2.1 |
| `data/input/ppt_nodes.csv` | `frozen-input`, `smartart`, `chains` | 587 | Exact retained SmartArt nodes, hierarchy, paths, and stable IDs in PowerPoint v2.1 |
| `data/input/ppt_slide_context.csv` | `frozen-input`, `slide-context` | 174 | Slide text and contextual labels; use instead of bare slide numbers |
| `data/input/ppt_box_geometry.csv` | `frozen-input`, `geometry`, `highlighting` | 777 | Exact source boxes for deterministic slide highlighting in PowerPoint v2.1 |
| `data/input/source_corrections.csv` | `frozen-input`, `matching-corrections` | 47 | Matching-only correction register; raw PowerPoint text remains immutable |
| `data/input/freeze_manifest.json` | `frozen-input`, `manifest` | — | Hashes, schemas, source sheets, and invariants for the frozen inputs |

## 7. Canonical generated data

| Path | Tags | Description | Correct use |
|---|---|---|---|
| `generated/v2/run1/structured_context/narrators.csv` | `canonical-generated`, `narrators`, `tiered` | 190 matched profiles: 176 independently resolved Tier A and 14 neighbour-only Tier B | Use Tier A as the default product population; keep Tier B review-only |
| `generated/v2/run1/structured_context/occurrence_matches.csv` | `canonical-generated`, `matching-audit` | Occurrence-level candidates, selected identity, evidence, and status | Trace and audit curriculum identity matches |
| `generated/v2/run1/structured_context/relationships.csv` | `canonical-generated`, `curriculum-relationships` | 83 selected PowerPoint relationship pairs | Use the confirmed file for stronger reciprocal-source claims |
| `generated/v2/run1/structured_context/relationships_confirmed.csv` | `canonical-generated`, `curriculum-confirmed` | 80 PowerPoint relationships confirmed in both source directions | Strong curriculum subset, not the complete narrator network |
| `generated/v2/run1/structured_context/field_provenance.csv` | `canonical-generated`, `field-provenance` | Field-level raw-copy provenance for generated narrator records | Trace displayed values back to raw source fields |
| `generated/v2/run1/manifest.json` | `canonical-generated`, `manifest` | Input hashes, policies, outputs, source pin, and producing-script hash | Required companion to generated data |
| `generated/v2/reproducibility_report.json` | `canonical-generated`, `validation` | Confirms run1/run2 byte identity and zero direct-copy violations | Current `all_checks_passed` is true |

`generated/v2/run2/` is only the verification twin. Do not treat it as another dataset or merge it with run1.

## 8. Relationship evidence levels

Do not use the word “verified” without naming the evidence level.

| Level | Meaning | Current role |
|---|---|---|
| Raw source edge | An ID appears in one narrator’s `narrated_from` or `narrated_to` array | Candidate only until inverse direction and identity are checked |
| Reciprocal source relationship | Each narrator appears in the other’s inverse array | Broad narrator-card candidate pool |
| Curriculum-confirmed relationship | The relationship appears in the PowerPoint and is reciprocal in the source graph | Higher-priority learning relationship |
| Independently anchored relationship | Both exact PowerPoint endpoints meet the stricter site rule | Eligible for assessed relationship questions/current strict site contract |
| Display-selected relationship | Resolved, chronology-safe relationship chosen by a declared narrator-card ranking rule | What the narrator card should actually receive |

The existing Tier A feasibility scan found reciprocal candidates for:

- at least one teacher: **174/176**;
- at least one student: **176/176**;
- both sides: **174/176**.

The much lower figures of 36 with a teacher, 18 with a student, and 3 with both describe the strict curriculum subset used by the first feasibility interpretation. They do **not** describe total teacher/student availability.

Therefore relationships are a high-coverage field with selection and quality-control work. Rank narrator-card relationships in this order:

1. current chain;
2. independently anchored curriculum relationship;
3. other curriculum-confirmed relationship;
4. reciprocal source relationship with resolved identity and no chronology conflict;
5. reviewed override.

Never dump the complete raw arrays into the main card. Show no more than three teachers and three students.

## 9. Product opportunities enabled by the repository

These opportunities go beyond filling the current narrator card.

| Priority | Opportunity | Learning value | Data basis | Product caution |
|---:|---|---|---|---|
| 1 | **Real-chain atlas** | Explore a narrator inside full observed chains; move between people, pairs, triads, and alternative routes | 27,056 aligned real chains and 6,378 IDs | Private prototype until licensing and row provenance are resolved |
| 2 | **Recurring chain motifs** | Learn memorable two-, three-, and four-person “signature routes” through repeated exposure | 25,713 pairs and 41,564 ordered triads | “Frequent in this corpus” is defensible; “most famous historically” is not yet |
| 3 | **Authentic chain reconstruction exercises** | Order a chain fragment, select a missing narrator, or identify who transmitted from whom | Real ordered chains of 3–10 narrators | Avoid public redistribution and preserve chain context |
| 4 | **Contextual alias learning** | Recognise that one narrator appears as a short name, kunyah, patronymic, or contextual form such as `أبيه` | Surface form aligned to canonical ID at every chain position; 1,556 Tier A forms | Relational forms must never be shown without the chain that resolves them |
| 5 | **Evidence-based relationship salience** | Select teachers/students using observed real-corpus recurrence instead of raw graph degree or subjective fame | 123,848 adjacency occurrences; 96.07% reciprocal support | Counts represent this six-book test corpus, not universal transmission frequency |
| 6 | **Curriculum-to-corpus comparison** | Show which PowerPoint relationships recur strongly in the real corpus and connect lessons to broader patterns | All 65 curriculum-confirmed relationships are observed | Absence or low frequency would not disprove a valid relationship |
| 7 | **Narrator network fingerprints** | Distinguish similar narrators by common neighbours, routes, generation, and observed chain position | Ordered real adjacency plus biography and curriculum context | Chain position is descriptive, not automatically a formal scholarly role |
| 8 | **Network contrast practice** | Compare two narrators and recall which teachers, students, regions, or routes distinguish them | Real adjacency, raw graph, dates, places, and curriculum recurrence | Distractors must not be alternative true relationships |
| 9 | **Relationship quality laboratory** | Find missing, one-sided, or suspicious graph edges and create targeted review queues | 2,358 unique real adjacent pairs lack raw-graph support; 35 have only one-direction support | Corpus labels trigger investigation; they do not silently override the source graph |
| 10 | **Identity-disambiguation assistant** | Suggest candidates for unresolved short names using observed forms and neighbours | Real corpus, artificial corpora, and evaluation notebook | Model output remains candidate evidence, never canonical truth |

### Recommended expansion to the narrator card

After provenance review, the real corpus could add a compact **Observed chain context** layer:

- one or two high-value recurring teacher/student connections;
- a recurring triad containing the narrator;
- observed name forms in genuine chain context;
- a transparent label such as “recurs in the AR-Sanad six-book test corpus”;
- a link into the chain atlas rather than more permanent card density.

This should enrich the connection layer, not turn frequency into a reliability judgement or biographical fact.

## 10. Important gaps after cloning the repository

| Gap | Why it matters | What would close it |
|---|---|---|
| Row-level book and hadith provenance | We cannot open a corpus row in its original collection or make source-citable learning claims | Book, chapter, hadith number, source edition, or a deterministic join back to the six collections |
| Licence or written permission | Public availability does not establish redistribution rights | Explicit licence from the repository owner or written permission covering our use |
| Edge-level classical-source citation | Raw `narrated_from`/`narrated_to` arrays identify relationships but not the textual evidence for each edge | A cited rijāl source or edition/page/record link per relationship |
| Rich memorable biography | The repository adds network recurrence, not distinctive anecdotes or life events | Additional licensed biographical sources with structured provenance and scholarly review |
| Geographic authority | No coordinates, normalized place hierarchy, or explicit origin/residence/journey ontology is supplied | Controlled historical place authority and reviewed place-role mappings |
| Grading source detail | Ibn Ḥajar and al-Dhahabī wording lacks edition/page-level citation and structured qualification types | Source citations, controlled caveat taxonomy, and scholarly review |
| Transmission-event chronology | Birth/death and ṭabaqah exist, but individual meetings or transmissions are not dated | Explicit samāʿ/meeting/travel evidence from cited sources |
| Hadith text and subject context | The repository contains chains, not matn, topic, chapter, or legal/thematic classification | Licensed Hadith collection data linked by stable hadith identifiers |
| Authenticity/judgement context | A chain’s presence does not provide the Hadith’s grading or explain variants | Collection-level and scholarly judgement data with provenance |
| Complete trained models | The README says AraBERT models are provided, but no model weights appear in the pinned repository tree | Verified model download location, version, licence, and reproducible evaluation |
| Documentation consistency | README claims 279,625 large artificial train/validation rows; observed files contain 279,328 | Author clarification or corrected repository documentation |

## 11. Workbooks and historical data

| Path | Labels/tags | Contains | How to use it |
|---|---|---|---|
| `Most_Famous_Chains_Extraction_v2.xlsx` | `working-workbook`, `extraction`, `geometry` | PowerPoint extraction and geometry used by the freeze process | Prefer its frozen CSV exports in code |
| `Most_Famous_Chains_Itqan_Match_v4.xlsx` | `working-workbook`, `matching`, `broad-analysis` | Working relationships, match audit, 180 canonical rows, relationship counts, and provenance | Valuable diagnostic workbook. Teacher/student counts are populated for all 180 rows, but counts are not selected display names |
| `Most_Famous_Chains_SmartArt_Extraction.xlsx` | `historical-reference`, `extraction` | Earlier SmartArt extraction | Historical comparison only unless revalidated |
| `Rijal_Pilot_High_Confidence_v1.xlsx` | `historical-reference`, `pilot-135` | Historical 135-narrator pilot and 159 relationship rows | Must not define the current population or complete relationship availability |
| `Rijal_Pilot_135_With_Key_Facts_v1.xlsx` | `historical-reference`, `review-only`, `facts` | Pilot plus three filled fact slots and source audit | Useful for source-field exploration; quota-filled facts are not current product policy |
| `data/reference/historical/` | `historical-reference`, `comparison` | CSV exports of the historical pilot | Never use to seed current identity resolution |
| `outputs/structured_context_review/Structured_Context_Review.xlsx` | `review-only`, `generated-review` | Current match review surface | Inspection aid, not an upstream data source |
| `outputs/deterministic_scope_review/Scope_Review_83_vs_135.xlsx` | `review-only`, `historical-comparison` | Earlier scope comparison | Do not use to choose the current Tier A population |

## 12. Product, analysis, and compiled outputs

| Path | Labels/tags | Description | Import rule |
|---|---|---|---|
| `site/quiz-database.json` | `compiled-output`, `frontend-contract`, `quiz` | Schema-versioned database consumed by the current quiz site | Valid current site contract; not an upstream biography source. Its relationship table is intentionally stricter than narrator-card needs |
| `site/data-manifest.json` | `compiled-output`, `manifest`, `release` | Site input/output hashes, schema version, counts, and release status | Use to validate a site build |
| `site/index.html` | `compiled-output`, `web` | Generated application with embedded database | Never import factual data back from HTML |
| `site/madarij-offline.html` | `compiled-output`, `offline` | Standalone generated application with embedded slides | Distribution artefact only |
| `outputs/narrator_card_feasibility/tier_a_feasibility.csv` | `analysis-output`, `narrator-card`, `per-record` | One row per 167 Tier A narrator with availability and display states | Best current per-record scan; interpret relationships using the evidence levels in this document |
| `outputs/narrator_card_feasibility/summary.json` | `analysis-output`, `partially-superseded` | Reproducible coverage counts and initial recommendations | Counts are useful, but the relationship recommendation underweights reciprocal source coverage |
| `outputs/narrator_card_feasibility/executive_decision_brief.md` | `analysis-output`, `partially-superseded` | Human-readable Sprint 3 summary | Do not quote its strict relationship figures as total source coverage |
| `outputs/narrator_card_feasibility/fifteen_example_payloads.json` | `analysis-output`, `examples` | Fifteen complete example payloads | Useful edge cases; review relationships using the corrected policy |
| `outputs/narrator_card_feasibility/manifest.json` | `analysis-output`, `manifest` | Input/output hashes, deterministic rules, and effort model | Required when reproducing or revising the feasibility analysis |
| `outputs/source_discovery/ar_sanad_repository_audit.json` | `analysis-output`, `source-discovery`, `machine-readable` | Reproducible inventory, validation, corpus statistics, requirement coverage, opportunities, gaps, and hashes for the full clone | Consult before using any repository asset beyond the existing narrator CSV |
| `Rijal_Quiz_v2_With_Narrator_Cards.html` | `historical-reference`, `legacy-output` | Earlier compiled quiz containing known fallback-card problems | Never use as a data source |

## 13. Existing Markdown: what is still useful

| Document | Status | Use |
|---|---|---|
| `CODEX_HANDOFF.md` | Historical, partially superseded | Project history, provenance philosophy, and original audit brief |
| `DESIGN_SYSTEM.md` | Current specialist reference | Visual character, typography, accessibility, and component rules |
| `DETERMINISTIC_REBUILD.md` | Current technical reference | Matching policy, source pin, population, and reproducibility |
| `NARRATOR_PROFILE_CARD_INFORMATION_SPEC.md` | Detailed working specification, partially superseded | Field analysis, learning critique, payload model, and implementation plan; apply this document’s corrected relationship policy |
| `SITE_README.md` | Current specialist reference | Site schema, build boundary, design studio, QA, and release gate |
| `design/DESIGN_SETTINGS.md` | Current specialist reference | Editing and validating design settings |
| `audit/*.md` | Historical audit evidence | v1/v2 provenance investigation; later rebuilds resolved some limitations |
| `outputs/narrator_card_feasibility/README.md` | Current generated-output guide | Lists feasibility files and generator |

## 14. Data and presentation boundaries

Maintain these layers separately:

1. **Raw source value:** exact, immutable source content.
2. **Canonical fact:** a raw value attached to a resolved narrator identity.
3. **Derived value:** deterministic parse or classification, such as date candidates or grade flags.
4. **Selection decision:** ranked choice such as featured teacher, principal place, or memorable fact; retain score, reason, rule version, and review state.
5. **Presentation wording:** interface labels and templates added at render time.

No domain assertion may be silently authored. Human judgement is allowed only through a transparent reviewed override containing the occurrence or field, alternatives, evidence, reviewer, date, and status.

## 15. Key serving rules for narrator cards

- Names: use a recognisable independently resolved curriculum form for display and preserve canonical source identity separately.
- Dates: preserve exact reports; derive a concise display without deleting alternatives.
- Birth: optional depth unless it creates a useful chronological anchor.
- Places: store place and role separately; a nisbah-based association is inferred, not explicit residence.
- Grading: store full Ibn Ḥajar wording, conservative headline, structured material caveats, and review state separately.
- Relationships: use the ranked evidence levels above; show at most three per side.
- Memorable facts: source-backed, distinguishing, non-duplicative, zero to three, and reviewable.
- Missing optional values: omit cleanly rather than displaying filler.
- Disputed values: show concise primary treatment with expandable exact alternatives.
- Frontend: receive structured data, not stored biography prose masquerading as source text.

## 16. Rebuild commands

| Purpose | Command | Output |
|---|---|---|
| Rebuild twice and verify | `npm run rebuild:verify` | `generated/v2/run1`, `generated/v2/run2`, reproducibility report |
| Refresh audited inputs | `npm run inputs:refresh` | frozen PowerPoint-derived CSVs and manifest |
| Generate review workbook | `npm run review:structured` | `outputs/structured_context_review/Structured_Context_Review.xlsx` |
| Regenerate narrator-card feasibility | `node scripts/analyze_narrator_card_feasibility.mjs` | `outputs/narrator_card_feasibility/` |
| Audit full AR-Sanad repository | `node scripts/audit_ar_sanad_repository.mjs` | `outputs/source_discovery/ar_sanad_repository_audit.json` |
| Build verified site release | `npm run site:release` | site database, HTML outputs, and slide assets |
| Serve site locally | `npm run site:serve` | local server on the configured port |
| Run browser QA | `npm run site:qa` | automated site validation and screenshots |

The feasibility generator should next be revised to output separate relationship states for reciprocal-source availability, curriculum confirmation, current-chain anchoring, chronology, and final display eligibility.

## 17. Current settled decisions and open issues

Settled:

- Use 167 Tier A narrators as the default trusted population.
- Keep 12 Tier B narrators review-only.
- Use the pinned raw CSV for canonical biography fields.
- Treat relationships as high-coverage but selected/ranked information.
- Implement identity and core chronology first.
- Preserve exact grading wording and pilot derived headline/caveat logic.
- Pilot geography and memorable facts with controlled review.
- Resolve the information model before redesigning narrator cards.
- Treat the real test corpus as a high-value source for new chain-learning features, not merely a relationship fallback.

Open:

- name the scholarly reviewer/authority for ambiguous grading, geography, and final fact selection;
- define the display threshold for reciprocal source relationships absent from the curriculum;
- decide how many non-current-chain relationships appear initially;
- decide whether the deepest reference view exposes all source-reported relationships or reviewed ones only;
- confirm source-data reuse permission before public deployment;
- choose the first learner outcome to measure: identity recognition, chain reconstruction, relationship recall, or delayed retention.

## 18. Maintenance rule

Update this document in the same change whenever the project adds or changes:

- a durable source or frozen input;
- a canonical dataset or evidence tier;
- a generated output consumed by the product;
- a manifest or rebuild command;
- a definition such as “verified relationship”;
- a product decision that changes data selection or display.

Do not add temporary screenshots, duplicate verification runs, or ad hoc working files unless they become durable dependencies.
