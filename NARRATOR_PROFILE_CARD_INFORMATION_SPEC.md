# Narrator Profile Card — Information, Data and Learning Specification

**Status:** Product and data decision document; no visual redesign or implementation  
**Audience:** Product owner, data engineering, frontend engineering, scholarly reviewers  
**Scope:** The 167 independently resolved Tier A narrators in the current deterministic build; Tier B records remain review-only

---

## 1. Executive recommendation

### Decision

The preferred visual concept should be retained as a direction, but its current information architecture should not be implemented literally. It combines source facts, derived interpretations and invented presentation prose without signalling the difference. It also gives equal visual weight to identity, geography, chronology, reliability, a mnemonic, a grading ladder and loosely selected contemporaries. That is too much simultaneous attention demand for a learning-feedback card.

The product should use one evidence-backed narrator record to serve three progressively disclosed layers:

1. **Identity:** familiar display name, kunyah, distinguishing nisbah, exact Ibn Hajar judgement with a visible qualification when material, tabaqah and concise death display.
2. **Connections:** the current chain position, up to three useful teachers and three useful students, recurring slide/chain appearances, and compact place context.
3. **Depth:** all date reports, full assessment wording, al-Dhahabi comparison, structured reliability flags, full names/alternatives, extended relationships and field-level provenance.

The main card should not permanently display a large map, a universal grading ladder, an isolated full-width timeline, or generic contemporaries. These can become contextual modules where they have a defined learning purpose. Direct teacher/student connections are more valuable than people who merely overlapped chronologically.

### Minimum reliable card

Always visible:

- familiar display name;
- primary kunyah, when available;
- one short disambiguating descriptor, normally a useful nisbah;
- exact headline Ibn Hajar judgement;
- a concise material qualification, when present;
- exact tabaqah wording;
- concise death date/range;
- current chain role and immediate verified neighbour(s);
- one evidence/provenance affordance.

Progressive disclosure:

- canonical full name and alternative names;
- alternative kunyahs;
- complete raw death/birth reports;
- al-Dhahabi wording;
- fuller teacher/student selection;
- place roles and map;
- approximately three reviewed memorable facts;
- slide/source context and exact provenance.

### Most important corrections to the supplied example

The raw record for AR-Sanad ID `1581`, قبيصة بن ذؤيب, shows that the visual mock-up currently contains material errors or unsupported interpretations:

- Birth is not unknown: `8 هـ، وقيل: أول سنة من الهجرة`.
- The source tabaqah is `له رؤية`, not `كبار التابعين`.
- `بصري` is unsupported by the available place/nasab fields.
- The raw teacher-ID list does not contain أنس بن مالك (source ID `8`), so `يروي عن أنس بن مالك` is unsupported.
- أحمد بن حنبل, who died in 241 هـ, cannot be a contemporary of someone who died around 86–89 هـ.
- `له رؤية` is not an ordinary ordinal reliability grade and should not be placed between `ثقة` and `صالح الحديث` on one scale.

These failures justify a hard data boundary between raw facts, derived facts, reviewed selections and presentation wording.

### Existing feasibility

The current deterministic build already supplies a strong base:

- 179 matched narrator profiles;
- 167 independently resolved Tier A profiles suitable for the default product;
- 12 Tier B profiles requiring review;
- 19 source fields copied character-for-character from the pinned raw CSV;
- 3,401 copied values verified with zero differences;
- 65 source-confirmed relationship pairs, with a stricter subset already used by the learning product;
- repeatable static JSON delivery and field-level source metadata.

No database server or AI enrichment service is needed for the first three phases. Extend the existing deterministic build and embedded/generated JSON contract.

---

## 2. Current field inventory

| Current visual element | Information actually asserted or implied | Learning purpose | Verdict |
|---|---|---|---|
| `بطاقة راوي` label | Object type | Orients the learner | Retain, low prominence |
| Large narrator name | Primary identity | Recognition and name-form familiarity | Always visible |
| Kunyah line | Kunyah and alternatives | Disambiguation and alternate-name recognition | Always show primary; alternatives on expansion |
| Grey descriptive quotation | Residence, regional identity, teacher link and status combined into prose | Compact narrative encoding | Remove in current form; replace with sourced structured summary or reviewed facts |
| `الجيل` box | Generation/category | Places narrator in broad historical succession | Retain, but use exact source tabaqah rather than an invented label |
| `التقييم` box | Reliability/biographical judgement | Trustworthiness recognition | Retain; preserve qualification and authority |
| `الوفاة` box | Death report/range | Chronological anchor | Retain |
| `الميلاد` box | Birth report or absence | Lifespan/overlap | Progressive disclosure; too sparse for a permanent equal-weight tile |
| `المواقع` box | Undifferentiated list of places | Regional association | Retain in compact form, but preserve place roles |
| Map | Geographical placement | Spatial memory and regional landscape | Progressive disclosure/contextual geography mode |
| Map primary pin | Implies one authoritative primary location | Strong spatial anchor | Do not show until a deterministic role rule exists |
| Related-place pins | Implies travel/residence relationships | Spatial network | Retain only when source roles support them |
| Activity-region shading | Implies a calculated activity area | Broad spatial impression | Remove for now; source does not directly define activity regions |
| Map legend | Defines primary/related/activity semantics | Interpretation support | Only needed if map semantics become valid |
| `مفتاح التذكر` | Curated mnemonic statement | Distinctiveness and encoding | Phase 2, reviewed enrichment only |
| Full-width timeline | Death interval on a global Hijri axis | Chronological positioning | Move to comparison/connection mode; compact century cue on main card |
| Timeline range marker | Implies parsed minimum/maximum dates | Visual uncertainty | Retain only when parser confidence is high and raw reports remain available |
| `رواة مرجعيون` panel | Selected comparison narrators | Relative chronology | Replace with verified chain neighbours or meaningful reference anchors |
| Reference narrator names | Implied contemporaries/comparators | Network/context memory | Never call them contemporaries unless overlap is validated |
| Reference dates | Lifespan comparisons | Temporal map | Useful only in a genuine comparison module |
| Reference descriptors | Short scholarly identity labels | Distinctiveness | Requires sourced or reviewed fact records |
| Grading ladder | Treats grades as one ordered scale | Rapid category recognition | Remove from default card; misleading for qualified/contextual assessments |
| Highlighted ladder row | Places current narrator at one rank | Salient reliability cue | Replace with authority-specific judgement plus qualification |
| Footer sentence | Claims the card supplies temporal, spatial and scholarly context | Product explanation | Remove from each card; use onboarding/help copy |

The current design is not merely “information rich.” It contains several implicit data models—place roles, chronological overlap, grade ordering and mnemonic selection—that do not yet exist reliably.

---

## 3. Field-by-field sourcing and difficulty matrix

### Rating scale

- **Source availability / coverage:** 1 = poor, 5 = near-complete.
- **Ingestion, matching, transformation, maintenance and frontend complexity:** 1 = low, 5 = high.
- **Ambiguity risk:** 1 = low, 5 = high.

Coverage figures below refer to the 167 Tier A profiles unless stated otherwise.

| Proposed field | Source and transformation | Coverage | SA | IC | MC | TC | AR | EC | Maint. | FE | Investment | Visibility |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| Familiar display name | Independently resolved PowerPoint occurrence; deterministic preferred-name selection | 100% | 5 | 1 | 2 | 2 | 2 | 5 | 2 | 1 | **Quick win** | Always |
| Canonical full name | Raw `name` / generated `source_name`; direct copy | 100% | 5 | 1 | 2 | 1 | 2 | 5 | 1 | 1 | **Quick win** | Expandable |
| Kunyah | Raw `kunia`; split primary and alternatives without changing raw text | 93.4% | 5 | 1 | 1 | 2 | 3 | 5 | 2 | 2 | **Quick win** | Primary always; alternatives expanded |
| Alternative names | Raw `namings`; exclude generic pronouns and rank by curriculum relevance | High but noisy | 5 | 1 | 2 | 3 | 4 | 4 | 3 | 2 | **Moderate** | Depth |
| Nisbah/descriptors | Raw `nasab`, `laqab`, `shuhra`; select short discriminating terms | Near-complete nasab; other fields sparse | 5 | 1 | 1 | 3 | 3 | 4 | 3 | 2 | **Moderate** | One visible; full depth |
| Exact tabaqah | Raw `tabaqa`; direct copy | 98.2% | 5 | 1 | 1 | 1 | 2 | 5 | 1 | 1 | **Quick win** | Always |
| Normalized generation band | Rule table over tabaqah vocabulary; never replace raw value | High after review | 4 | 2 | 1 | 3 | 4 | 4 | 3 | 2 | **Moderate** | Optional compact cue |
| Ibn Hajar raw judgement | Raw `Ibnhajar_rank`; direct copy | 98.8% | 5 | 1 | 1 | 1 | 3 | 5 | 1 | 2 | **Quick win** | Always/expand depending length |
| Headline judgement | Conservative phrase extraction from Ibn Hajar raw text | About 98%, but not all values are ordinal grades | 5 | 2 | 1 | 3 | 4 | 5 | 3 | 2 | **Moderate** | Always when parser is safe |
| Concise qualification | Clause extraction plus controlled reliability flags | Material subset; about 20+ Tier A records match common caution terms | 5 | 2 | 1 | 4 | 5 | 3 | 4 | 3 | **Complex but high value** | Always when material |
| Al-Dhahabi assessment | Raw `zahabi_rank`; direct copy | 88.6% | 4 | 1 | 1 | 1 | 3 | 4 | 1 | 2 | **Quick win** | Depth |
| Death raw reports | Raw `death_year`; direct copy | 98.2% | 5 | 1 | 1 | 1 | 3 | 5 | 1 | 2 | **Quick win** | Depth/source tooltip |
| Death concise display | Deterministic candidate extraction and display rule | About 85–90% fully parseable; narrative remainder | 5 | 2 | 1 | 3 | 4 | 5 | 3 | 2 | **Moderate** | Always |
| Birth raw reports | Raw `birth_year`; direct copy | 37.1% | 2 | 1 | 1 | 1 | 4 | 2 | 1 | 2 | **Poor default investment** | Depth only when present |
| Birth concise display | Same parser as death | Below 37% overall | 2 | 2 | 1 | 3 | 4 | 2 | 3 | 2 | **Moderate but optional** | Depth |
| Place assertions | Raw `living_city`, `death_city`, `journey_city`; tokenize while preserving roles | living 64.1%; death 47.9%; journey 31.7% | 3 | 2 | 1 | 3 | 4 | 3 | 3 | 2 | **Moderate** | Compact connection layer |
| Geocoordinates/map | Controlled Arabic place authority joined to assertions | Only as good as place coverage | 3 | 3 | 3 | 4 | 4 | 3 | 4 | 4 | **Complex** | Progressive disclosure |
| Teachers | Raw `narrated_from` IDs plus PowerPoint relationships and identity join | Broad raw coverage; smaller trusted curriculum subset | 5 | 2 | 4 | 3 | 4 | 4 | 4 | 3 | **Moderate/high value** | Up to 3 visible |
| Students | Raw `narrated_to` IDs plus PowerPoint relationships and identity join | Broad raw coverage; smaller trusted curriculum subset | 5 | 2 | 4 | 3 | 4 | 4 | 4 | 3 | **Moderate/high value** | Up to 3 visible |
| Current chain position | PowerPoint occurrence + verified relationship IDs + slide context | 326 independent occurrences; 31 strict assessed relationship pairs | 5 | 2 | 3 | 2 | 2 | 4 | 3 | 3 | **Quick win** | Always when opened from a chain |
| Recurring-chain/slide count | Existing occurrence aggregation | 100% for in-scope profiles | 5 | 1 | 2 | 2 | 2 | 5 | 2 | 2 | **Quick win** | Connection/depth |
| Memorable facts | Source fields plus ranked candidate generator and review register | Variable; do not force three | 4 | 2 | 1 | 4 | 5 | 3 | 5 | 3 | **Complex but valuable** | Phase 2, progressive |
| Generic biography summary | Authored synthesis across fields | Variable | 4 | 2 | 1 | 5 | 5 | 3 | 5 | 2 | **Poor investment initially** | Remove |
| Timeline | Parsed dates and uncertainty semantics | Death high, birth low | 4 | 2 | 1 | 4 | 4 | 3 | 3 | 4 | **Moderate in comparison view** | Not default |
| Reference contemporaries | Computed lifespan overlap plus pedagogical ranking | Low due sparse births and uncertain dates | 2 | 3 | 3 | 5 | 5 | 2 | 5 | 4 | **Poor investment** | Remove/replace |
| Universal grading ladder | Synthetic cross-author ordering | Not meaningfully measurable | 2 | 2 | 1 | 5 | 5 | 3 | 5 | 3 | **Poor investment** | Remove |
| Field-level provenance | Source row, ID, field, commit/hash, occurrence and transform | 100% for canonical source facts | 5 | 2 | 1 | 2 | 1 | 5 | 2 | 2 | **Quick win** | Discreet control/depth |

Material scoring reasons:

- Identity resolution has already been solved for Tier A, but it remains a matching dependency rather than a simple string join.
- Date and grading transformations have high ambiguity because Arabic prose includes alternatives, named authorities, approximate periods and context-specific clauses.
- Teacher/student arrays are technically available but can contain noisy or surprising edges. Curriculum relevance and independently anchored PowerPoint evidence are safer than raw graph popularity alone.
- Memorable-fact selection is not difficult to generate; it is difficult to select responsibly and consistently.

---

## 4. Three worked examples per proposed information field

### Example profiles used

The same three profiles demonstrate straightforward, moderate and difficult behaviour consistently:

- **Straightforward:** أيوب بن أبي تميمة, source ID `565` — rich dates, location and unqualified strong judgement.
- **Moderately complex:** أبو بكر بن عياش, source ID `527` — alternative dates and a later-life qualification.
- **Difficult/ambiguous:** عطاء بن السائب, source ID `23` — missing birth, multiple kunyahs, `اختلط`, and a stronger late-life qualification in al-Dhahabi.

قبيصة بن ذؤيب, source ID `1581`, is additionally used where the attached design itself needs proof or correction.

Notation:

`raw → interpretation → canonical → frontend`

### 4.1 Familiar display name

**Any ambiguity here is a curriculum-name decision, not a change to canonical identity.**

1. أيوب: PowerPoint names `أيوب | أيوب السختياني | أيوب بن أبي تميمة...` → choose the shortest independently resolved identifying curriculum form → `{displayName:"أيوب السختياني", sourceOccurrenceIds:[...]}` → `أيوب السختياني`.
2. أبو بكر بن عياش: one independently resolved PowerPoint form → retain familiar form → `{displayName:"أبو بكر بن عياش"}` → `أبو بكر بن عياش`.
3. عطاء: variant spellings `عطاء بن آلسائب... | عطآء بن السّائب` plus corrected form → use independently resolved corrected curriculum spelling and retain raw occurrence provenance → `{displayName:"عطاء بن السائب", rawForms:[...]}` → `عطاء بن السائب`.

### 4.2 Canonical full name

Source: raw `name`.

1. أيوب: `أيوب بن أبي تميمة : كيسان` → direct copy → identical canonical value → shown on expansion.
2. أبو بكر: long record ending `والصحيح أن اسمه كنيته` → direct copy without shortening → canonical full name assertion → expansion preserves scholarly wording.
3. عطاء: `عطاء بن السائب بن مالك، ويقال: زيد، ويقال: يزيد` → direct copy; do not decide silently between patronymic reports → expansion shows the full value.

### 4.3 Kunyah

Source: raw `kunia`.

1. أيوب: `أبو بكر، ويقال: أبو عثمان` → identify first phrase as display-primary only, not historical certainty → `{raw, displayPrimary:"أبو بكر", alternatives:["أبو عثمان"]}` → `أبو بكر` with “وقيل: أبو عثمان” expanded.
2. أبو بكر بن عياش: `أبو بكر` → no transform → `{displayPrimary:"أبو بكر", alternatives:[]}` → `أبو بكر`.
3. عطاء: four alternatives → safe split on controlled connectors while preserving raw → `{displayPrimary:"أبو السائب", alternatives:["أبو زيد","أبو يزيد","أبو محمد"]}` → primary plus `+3`/expand affordance.

### 4.4 Alternative names and forms

Source: raw `namings`, PowerPoint raw and corrected occurrences.

1. أيوب: recorded forms include `أيوب`, `أيوب السختياني`, `ابن أبي تميمة` → rank exact curriculum forms first → canonical alias assertions with `aliasType:"source_naming"` → show 2–3 useful forms in depth.
2. أبو بكر: includes `ابن عياش`, `أبو بكر الخياط`, `أبو بكر الحناط` → rank forms that disambiguate or recur in curriculum → show `ابن عياش` and occupational forms on expansion.
3. عطاء: raw naming list includes short `عطاء`, corrected source spellings and several expanded forms → exclude bare ambiguous form from prominent display, retain it for matching/provenance → show only identifying variants.

### 4.5 Nisbah and distinguishing descriptors

Source: raw `nasab`, optionally `laqab` and `shuhra`.

1. أيوب: `الحافظ، السختياني، البصري...` → score `السختياني` as high distinctiveness and `البصري` as place cue → `{featured:["السختياني","البصري"], raw:...}` → `السختياني البصري`.
2. أبو بكر: `الأسدي... الكوفي، المقرئ، الحناط، الخياط` → prefer `الكوفي المقرئ` for curricular value → compact descriptor, full list expanded.
3. عطاء: `الثقفي مولاهم، الكوفي، الأشعري، البكري` → do not concatenate every identity into the headline → feature `الثقفي الكوفي`; preserve full raw value.

### 4.6 Tabaqah and normalized generation

Source: raw `tabaqa`.

1. أيوب: `الخامسة` → direct exact value + lookup `generationBand:5` → `الطبقة الخامسة`.
2. أبو بكر: `السابعة` → same rule → `الطبقة السابعة`.
3. قبيصة: `له رؤية` → cannot map safely to `كبار التابعين` as though that were sourced → `{raw:"له رؤية", normalizedBand:null, reviewState:"special_category"}` → show `له رؤية`; explanation available.

### 4.7 Ibn Hajar judgement and qualifications

Source: raw `Ibnhajar_rank`.

1. أيوب: `ثقة ثبت حجة، من كبار الفقهاء العباد` → headline parser safely identifies `ثقة ثبت حجة`; remainder is positive description → canonical keeps raw plus headline → frontend headline and expandable full wording.
2. أبو بكر: `ثقة عابد، إلا أنه لما كبر ساء حفظه، وكتابه صحيح` → headline `ثقة عابد`; detect material clauses `late_life_memory_decline` and `book_transmission_sound` → frontend must show headline **and** `ساء حفظه لما كبر؛ وكتابه صحيح`.
3. عطاء: `صدوق اختلط` → headline `صدوق`; flag `ikhtilat` with the exact phrase → frontend shows `صدوق` plus a prominent `اختلط` qualification, never merely an amber dot.

### 4.8 Al-Dhahabi assessment

Source: raw `zahabi_rank`.

1. أيوب: `الإمام... كان سيد الفقهاء` → direct source assertion → depth panel labelled by authority.
2. أبو بكر: `قال أحمد: صدوق ثقة، ربما غلط...` → do not present as al-Dhahabi’s unqualified personal sentence; preserve exact raw attribution → depth panel.
3. عطاء: `أحد الأعلام على لين فيه، ثقة ساء حفظه بآخره` → extract a corroborating late-life flag only as derived metadata while showing full raw wording → depth panel reinforces chronology-sensitive reliability.

### 4.9 Death information

Source: raw `death_year`.

1. A single-date example, إسماعيل بن جعفر ID `14`: `180 هـ` → candidate `[180]`, precision `exact_report` → `{display:"180 هـ", alternatives:[]}` → `180 هـ`.
2. أبو بكر: `192، أو 193، أو 194 هـ` → candidates `[192,193,194]`, contiguous and no preferred report → `{display:"192–194 هـ", raw:...}` → `192–194 هـ`, “ثلاثة أقوال” expanded.
3. علقمة بن وقاص ID `18`: `في خلافة عبد الملك بن مروان` → no fabricated numeric conversion → `{display:"في خلافة عبد الملك بن مروان", precision:"period", range:null}` → text, no exact marker.

### 4.10 Birth information

Source: raw `birth_year`.

1. عبد الرزاق ID `44`: `126 هـ` → exact candidate → `{display:"126 هـ"}` → depth tile.
2. أيوب: `66 أو 68، ويقال 67 هـ` → candidates `[66,67,68]` → `{display:"66–68 هـ", alternativesRaw:...}` → compact range in depth.
3. عطاء: `-` → canonical assertion absent with `missingReason:"not_in_source"` → omit the row; do not render a large “غير محدد” tile.

For the attached narrator, قبيصة’s `8 هـ، وقيل: أول سنة من الهجرة` must display `نحو 1 أو 8 هـ` only if the product accepts a normalized summary; otherwise show the exact raw wording. It must not display “unknown.”

### 4.11 Locations and place roles

Sources: `living_city`, `death_city`, `journey_city`; nasab is supporting context, not interchangeable with those roles.

1. أيوب: living `البصرة`, death/journey absent → one assertion `{placeId:"basra", role:"residence", raw:"البصرة"}` → compact `البصرة`; one pin if map opened.
2. عطاء: living `الكوفة`, journey `البصرة` → two role-preserving assertions → `الكوفة · ورحل إلى البصرة`; map uses different role styles.
3. قبيصة: living `الشام، دمشق، المدينة`, death `الشام`, journey `الشام`, nasab says `المديني الأصل، ثم الدمشقي` → tokenization alone cannot determine one “primary” city → show `المدينة ← دمشق/الشام` only as a reviewed/derived movement summary; exact role lists in depth.

### 4.12 Teachers

Sources: raw `narrated_from`, canonical profile join, PowerPoint relationships and confirmation status.

1. عطاء: raw list contains سعيد بن جبير ID `536`; PowerPoint `R0203` explicitly anchors `سعيد بن جبير → عطاء بن السائب` and source confirms both directions → canonical verified relationship → show سعيد بن جبير first when relevant.
2. قبيصة: raw list includes عبادة بن الصامت ID `974`, أبو سلمة ID `303`, عمرو بن العاص ID `828`; no need to display all → score current-chain evidence, curriculum recurrence and identity confidence → show up to three with “عرض الكل”.
3. Raw graph anomaly case: a relationship may be chronologically surprising or lack an independent PowerPoint anchor → retain as source-reported relationship with lower product eligibility → exclude from assessed/main-card selection until reviewed.

### 4.13 Students

Sources: raw `narrated_to`, verified PowerPoint structure.

1. قبيصة: raw list contains الزهري ID `569`, and PowerPoint relationship `R0365` places قبيصة among الزهري’s teachers → canonical context relationship → show الزهري prominently in this chain context.
2. أبو بكر: selected source-known students include عبد الرزاق ID `44`, عبد الله بن المبارك ID `179`, and قتيبة بن سعيد ID `54` → rank by occurrence in the learning corpus rather than external fame → show top three with selection reason metadata.
3. عطاء: raw student list is very large and includes narrators with different pedagogical relevance → never dump the list; filter resolved profiles, confirmed edges and curriculum recurrence → show at most three; depth view may show more with evidence status.

### 4.14 Current chain position and recurring context

Sources: `ppt_occurrences.csv`, `ppt_relationships.csv`, confirmed relationship output and slide context.

1. أيوب: occurs on slides `3,14,21,51` → aggregate occurrence count and current occurrence → `{currentSlideId, occurrenceIds, recurringSlideCount:4}` → `يتكرر في 4 مواضع` plus current-chain breadcrumb.
2. عطاء: slides `32,66`; `R0203` supplies a verified incoming relationship on slide 32 → show the relevant local chain and `موضعان في المادة`.
3. قبيصة: one occurrence on slide 50 with a corrected PowerPoint spelling `ققبيصة...` → canonical identity remains source ID `1581`, raw typo remains in occurrence provenance → UI shows the correct name and optionally “عرض موضع المصدر”.

### 4.15 Memorable facts

Candidate source fields: `nasab`, `selat_karaba`, `shuhra`, `laqab`, `mazhab`, `zahabi_rank`, place-role assertions, date facts and verified relationship recurrence. `Ibnhajar_rank` qualifications belong primarily in grading, not duplicated as a generic fact.

1. أيوب candidate set: `السختياني البصري`; `من كبار الفقهاء العباد`; `كان سيد الفقهاء` → novelty/utility scorer rejects redundant phrasings and proposes three evidence-linked candidates → reviewer may retain two or three → concise fact chips.
2. أبو بكر candidate set: `الكوفي المقرئ`; `الصحيح أن اسمه كنيته`; `كتابه صحيح رغم سوء حفظه لما كبر` → third fact is a reviewed synthesis linked to the exact grading assertion, not a raw quote → show three if approved.
3. عطاء candidate set: `الثقفي الكوفي`; journey to البصرة; `اختلط/ساء حفظه بآخره` → because the last belongs in grading and the place fact may be weak, only one or two worthwhile separate facts may remain → show fewer than three. Never fill a quota with trivia.

### 4.16 Timeline/chronology cue

1. عبد الرزاق: birth `126`, death `211` → high-confidence endpoints → canonical interval `[126,211]` → full lifespan bar in comparison view.
2. أبو بكر: birth `[95,96,100]`, death `[192,193,194]` → uncertainty envelope → canonical earliest/latest plus raw alternatives → shaded range, not a single precise point.
3. عطاء: no birth, death `[133,134,136,137]` → death-only chronology → century/death marker only; no invented lifespan bar.

### 4.17 Provenance

1. أيوب judgement → raw file, source ID `565`, source row `567`, field `Ibnhajar_rank`, pinned commit and SHA-256 → canonical provenance object → “المصدر” disclosure.
2. أبو بكر concise death range → same source reference plus `transformId:"hijri-date-parser/v1"` and candidate list → UI can show both range and exact raw value.
3. قبيصة current-chain relationship → PowerPoint relationship `R0365`, slide 50, occurrence/node evidence plus AR-Sanad edge status → UI source context opens the exact slide highlight rather than a bare slide number.

### Fields intentionally not proposed as canonical facts

- **Universal grading position:** no defensible raw-to-canonical path exists because `له رؤية`, `صحابي`, `ثقة`, qualified reliability and teacher-specific weakness are not one dimension.
- **Generic contemporaries:** date overlap does not establish a pedagogical or transmission relationship, while missing births and disputed deaths make overlap unreliable.
- **Activity region:** the source provides place strings, not an activity-area polygon.
- **Automatically authored biography quotation:** it combines facts and interpretation into prose with no stable selection semantics.

---

## 5. Learning and information-psychology critique

### Overall diagnosis

The current card contains useful information, but too much of it is visible at once and too little is prioritised around a retrieval goal. A learner can admire the composition without knowing what must be remembered.

The card should normally appear after a question or deliberate profile lookup. In feedback mode, the learner’s attention window should be used to correct or strengthen the specific recalled association. Retrieval practice is more effective for delayed retention than repeated exposure alone, so the card should function as focused corrective feedback rather than a poster to be passively reread.

### Cognitive load and chunking

Current visual chunks include identity, four fact tiles, a prose statement, a mnemonic, map, legend, timeline, three reference narrators, grading ladder and footer. That is roughly ten competing regions.

Recommended initial chunks:

1. **Who:** display name, kunyah, disambiguating descriptor.
2. **When/which generation:** tabaqah and death cue.
3. **Reliability:** authority-specific judgement and material qualification.
4. **Connections:** current teacher/narrator/student segment.

The map, full alternatives, memorable facts and provenance should appear on interaction.

### Salience

The highest salience should go to information that prevents confusion between similar narrators:

- common identifying form;
- kunyah when commonly encountered;
- useful nisbah;
- tabaqah/century;
- one recurring teacher or student;
- a material reliability qualification.

Large decorative elements should not overpower these.

### Recognition versus recall

- The profile card supports **recognition**: “I know who this is.”
- Questions, masked fields and later reviews should support **recall**: “Which tabaqah?”, “Who narrated from him?”, “What was the qualification?”
- Do not permanently expose all answers before the learner attempts retrieval.
- The product should record which fact was tested so feedback can visually prioritise that fact.

### Interference between similar narrators

Names alone are poor discriminators. Learners need compact contrastive cues, for example:

`عطاء بن السائب — الكوفي — الخامسة — اختلط`

This is more useful than a generic flattering sentence. The product should later support “confusable narrator” comparisons based on shared name/kunyah, not generic contemporaries.

### Memorable distinctiveness

A fact is educationally memorable when it does at least one of the following:

- disambiguates the narrator;
- explains a grading qualification;
- connects the narrator to a recurring teacher/student;
- anchors a place or generational transition;
- explains why a chain variant matters;
- is an unusual but source-backed biographical hook.

A fact is not valuable merely because it is available.

### Progressive disclosure

Progressive disclosure is essential because source exactness often produces long text. The learner first receives a truthful concise representation, and can open:

- all reported dates;
- full authority wording;
- all alternative names;
- complete relationship evidence;
- exact source record and slide context.

This is not hiding uncertainty. It is sequencing it.

### Repeated exposure

The same canonical fact should recur consistently across:

- quiz feedback;
- narrator directory;
- chain exploration;
- spaced review;
- comparison views.

Wording and colours should be stable. The product should not invent a different “memory key” each time.

### Relationship-based learning

Teacher/student edges provide both meaning and retrieval cues. A learner is more likely to integrate a narrator into the rijal landscape through recurring local chains than through an isolated biography. The main relationship module should be contextual:

`teacher → current narrator → student`

The current chain should rank first. Other recurrent curriculum relationships come next.

### Chronology

Death year and tabaqah provide better value than birth year because they are much more complete and commonly used in rijal study. A timeline is most valuable when comparing connected narrators or detecting impossible chronology, not as a large isolated decoration.

### Spatial memory

Geography can help learners form clusters such as البصريون, الكوفيون and المدنيون. However, a map should be invoked when spatial learning is the task. On every default profile it competes with stronger identity and relationship cues. Place roles must also be honest: residence, journey and death place are not interchangeable.

### What the learner should retain

| Retained field | Intended memory outcome |
|---|---|
| Display/common name | Recognise the form likely to occur in chains |
| Canonical name | Understand that familiar and full forms refer to one person |
| Kunyah/nisbah | Disambiguate and recognise alternative references |
| Tabaqah | Place the narrator in generational order |
| Death cue | Form an approximate chronological anchor, not memorise every dispute initially |
| Ibn Hajar headline | Recall the broad judgement by a named authority |
| Material qualification | Avoid the dangerous oversimplification of the headline |
| Current chain position | Recall who connects immediately around this narrator |
| Selected teachers/students | Build a reusable transmission network |
| Place cue | Associate the narrator with a scholarly centre when supported |
| Memorable facts | Retain one to three discriminating hooks, not arbitrary trivia |
| Source context | Know where the learner encountered the narrator and how to verify the claim |

---

## 6. Difficult product decisions

### 6.1 Multiple dates

**Recommendation:** show a concise deterministic value initially and preserve all reports on expansion.

Rules, in order:

1. Preserve raw text unchanged.
2. Parse numeric Hijri candidates without interpreting named historical periods into fabricated exact years.
3. If one numeric report exists, display it.
4. If multiple contiguous reports span at most five years and none is explicitly preferred, display a range.
5. If reports are non-contiguous, display `نحو [median/central decade]` only when a documented rule is acceptable; safer default is `أقوال متعددة` plus the earliest–latest envelope.
6. If the source explicitly says `الصحيح`, `الأصح`, or attributes a preferred conclusion, show that report as primary and expose alternatives.
7. If the value is narrative (`في خلافة...`, `بعد...`, `كان في حدود...`), show the narrative text; do not force it onto a precise timeline.
8. Every concise form carries parser status and the raw string.

Frontend examples:

- `180 هـ`
- `192–194 هـ · ثلاثة أقوال`
- `في خلافة عبد الملك بن مروان`

### 6.2 Birth dates

**Recommendation:** remove birth as an always-visible equal-weight tile. Show it in depth when present, and use it in timeline comparisons when parseable.

Reasons:

- only 62/167 Tier A profiles have any birth information;
- death data is available for 164/167;
- tabaqah plus death plus direct relationships generally provides the desired generational understanding;
- many birth values are disputed or narrative;
- repeatedly displaying “unknown” teaches nothing and wastes salience.

Birth remains valuable for a subset of chronology questions and lifespan comparisons, but it is not a core profile field.

### 6.3 Grading

**Recommendation:** four-part authority-specific model.

1. `headlineJudgement`: concise broad phrase where safely extractable.
2. `conciseQualification`: one or two material clauses shown beside the headline.
3. `reliabilityFlags`: controlled derived metadata for filtering, warnings and QA.
4. `rawWording`: full source wording available immediately on expansion.

Flags may include:

- `ikhtilat`;
- `late_life_change`;
- `memory_errors`;
- `tadlis`;
- `irsal`;
- `teacher_specific_limitation`;
- `memory_vs_book_distinction`;
- `context_specific_weakness`;
- `non_ordinal_biographical_status`.

Each flag must include the exact evidence phrase and parser/reviewer status. Flags are not independent scholarly verdicts.

Do not merge Ibn Hajar and al-Dhahabi into a single synthetic judgement. Display authorities separately.

### 6.4 Memorable facts

**Recommendation:** approximately three, never exactly three by force.

Eligible source fields:

- `nasab`, `laqab`, `shuhra`;
- `selat_karaba`;
- `mazhab` when relevant and clearly sourced;
- `zahabi_rank`;
- structured place assertions;
- deterministic date/generation facts;
- verified relationship recurrence and source-slide context;
- a grading qualification only when used as the principal distinguishing lesson rather than duplicated.

Selection pipeline:

1. Generate extractive candidates with exact source spans.
2. Reject facts that duplicate name, kunyah, headline grade or one another.
3. Score candidates for disambiguation, curricular recurrence, chain relevance, unusualness and brevity.
4. Penalise generic praise, long lineage lists, trivia and uncertain interpretation.
5. Require human approval for synthesis, abridgement that changes grammar, or claims combining multiple fields.
6. Store selection reason and source fact IDs.
7. Display zero, one, two or three facts according to quality.

AI may propose candidates offline, but it should not be a production dependency or final authority.

### 6.5 Relationships

**Recommendation:** show at most three teachers and three students on the default profile, but initially emphasise the one or two relationships relevant to the current chain.

Ranking formula should be deterministic and inspectable:

1. current chain relationship: highest priority;
2. independently anchored PowerPoint relationship;
3. confirmed both directions in source graph;
4. recurrence count across curriculum slides;
5. number of distinct famous-chain contexts;
6. both endpoint identities Tier A;
7. stable tie-break by source ID.

Do not use external “fame” as an unrecorded judgement. If scholarly prominence is later curated, store it as reviewed ranking metadata.

---

## 7. Recommended final learning hierarchy

### Layer 1 — Identity

Initially visible:

- familiar display name;
- primary kunyah;
- one compact nisbah/descriptor;
- exact tabaqah;
- concise death cue;
- Ibn Hajar headline plus any material concise qualification;
- current chain role when context exists.

Learner retains:

- “Who is this?”
- “Which generation/period?”
- “What is the broad assessment and its essential caveat?”
- “Where did I just encounter him?”

### Layer 2 — Connections

Visible after one interaction, or partly visible beneath the identity layer:

- current teacher → narrator → student segment;
- up to three ranked teachers;
- up to three ranked students;
- recurring slide/chain count;
- compact residence/journey cues;
- approximately three memorable facts when approved;
- optional compact chronology comparison.

Learner retains:

- “Who is this narrator connected to?”
- “Which chains or scholarly centre help me place him?”
- “What makes him distinguishable?”

### Layer 3 — Depth

Expandable reference view:

- canonical full name and all useful alternatives;
- all kunyahs and descriptors;
- full death and birth reports;
- complete Ibn Hajar wording;
- al-Dhahabi wording;
- structured reliability flags and evidence phrases;
- full place assertions with roles and optional map;
- extended relationship lists with confidence/evidence;
- exact PowerPoint occurrences and highlighted source slide;
- field-level raw-source provenance;
- review/override history.

Learner retains only as needed; this layer supports accuracy, curiosity and verification rather than compulsory memorisation.

### Important currently missing fields

- **Current-chain role and exact local neighbours.** This is more educationally valuable than generic contemporaries.
- **Authority label on every grading.** A judgement must not appear authorless.
- **Material qualification indicator.** It must not be hidden inside long prose.
- **Evidence state:** source fact, derived value or reviewed selection.
- **Recurrence cue:** how often/where the learner encounters this narrator in the curriculum.
- **Confusable identities:** future comparison of similarly named narrators, likely more useful than contemporaries.
- **Learner state:** familiarity/confidence and spaced-review status belong to the learning system, though not to the canonical narrator biography.

---

## 8. Proposed canonical data model and frontend contract

### Model boundaries

1. **Raw source values:** immutable bytes and exact raw fields.
2. **Canonical facts:** direct source assertions attached to a resolved narrator.
3. **Derived fields:** deterministic parsing/normalization with transform version.
4. **Selection decisions:** ranked relationship/fact choices with scores and reasons.
5. **Reviewed overrides:** explicit human decisions that never overwrite raw facts.
6. **Presentation wording:** frontend templates only; never stored as source biography.

### Core entities

- `Narrator`
- `NarratorNameAssertion`
- `SourceAssertion`
- `DateAssertion`
- `AssessmentAssertion`
- `ReliabilityFlag`
- `PlaceAssertion`
- `NarrationRelationship`
- `CurriculumOccurrence`
- `MemorableFactCandidate`
- `MemorableFactSelection`
- `ReviewedOverride`
- `ProvenanceReference`

### Straightforward example JSON — أيوب بن أبي تميمة

```json
{
  "schemaVersion": 1,
  "profileId": "ar-sanad:565",
  "identityConfidence": "tier_a",
  "identity": {
    "displayName": "أيوب السختياني",
    "canonicalName": "أيوب بن أبي تميمة : كيسان",
    "primaryKunya": "أبو بكر",
    "alternativeKunyahs": ["أبو عثمان"],
    "featuredDescriptors": ["السختياني", "البصري"]
  },
  "generation": {
    "raw": "الخامسة",
    "normalizedBand": 5,
    "transform": "tabaqa-map/v1"
  },
  "death": {
    "raw": "130 هـ ، أو 131 هـ ، أو 132 هـ ، ويقال : 124 هـ ، ويقال : 125 هـ ، ويقال : 129 هـ",
    "calendar": "hijri",
    "candidates": [124, 125, 129, 130, 131, 132],
    "display": "أقوال بين 124 و132 هـ",
    "precision": "multiple_reports"
  },
  "birth": {
    "raw": "66 هـ ، أو 68 هـ ، ويقال : 67 هـ",
    "candidates": [66, 67, 68],
    "display": "66–68 هـ",
    "precision": "multiple_reports"
  },
  "assessments": [
    {
      "authority": "ابن حجر",
      "raw": "ثقة ثبت حجة ، من كبار الفقهاء العباد",
      "headline": "ثقة ثبت حجة",
      "qualification": null,
      "flags": []
    },
    {
      "authority": "الذهبي",
      "raw": "الإمام ، وقال شعبة : ما رأيت مثله ، كان سيد الفقهاء",
      "headline": null,
      "qualification": null,
      "flags": []
    }
  ],
  "places": [
    {"placeId": "basra", "label": "البصرة", "role": "residence", "raw": "البصرة"}
  ],
  "curriculum": {
    "slideIds": [3, 14, 21, 51],
    "occurrenceCount": 5,
    "currentContext": null
  },
  "provenance": {
    "sourceDataset": "ar_sanad_narrators",
    "sourceId": "565",
    "sourceRow": 567,
    "repositoryCommit": "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4"
  }
}
```

### Ambiguous example JSON — عطاء بن السائب

```json
{
  "schemaVersion": 1,
  "profileId": "ar-sanad:23",
  "identityConfidence": "tier_a",
  "identity": {
    "displayName": "عطاء بن السائب",
    "canonicalName": "عطاء بن السائب بن مالك ، ويقال : زيد ، ويقال : يزيد",
    "primaryKunya": "أبو السائب",
    "alternativeKunyahs": ["أبو زيد", "أبو يزيد", "أبو محمد"],
    "featuredDescriptors": ["الثقفي", "الكوفي"]
  },
  "generation": {
    "raw": "الخامسة",
    "normalizedBand": 5,
    "transform": "tabaqa-map/v1"
  },
  "death": {
    "raw": "133 هـ ، أو 134 هـ ، أو 136 هـ ، أو 137 هـ",
    "calendar": "hijri",
    "candidates": [133, 134, 136, 137],
    "display": "133–137 هـ",
    "precision": "multiple_reports"
  },
  "birth": null,
  "assessments": [
    {
      "authority": "ابن حجر",
      "raw": "صدوق اختلط",
      "headline": "صدوق",
      "qualification": "اختلط",
      "flags": [
        {
          "code": "ikhtilat",
          "evidenceText": "اختلط",
          "derivation": "grade-qualifier-parser/v1",
          "reviewStatus": "rule_verified"
        }
      ]
    },
    {
      "authority": "الذهبي",
      "raw": "أحد الأعلام على لين فيه ، ثقة ساء حفظه بآخره",
      "headline": null,
      "qualification": "ساء حفظه بآخره",
      "flags": [
        {
          "code": "late_life_memory_decline",
          "evidenceText": "ساء حفظه بآخره",
          "derivation": "grade-qualifier-parser/v1",
          "reviewStatus": "rule_verified"
        }
      ]
    }
  ],
  "places": [
    {"placeId": "kufa", "label": "الكوفة", "role": "residence", "raw": "الكوفة"},
    {"placeId": "basra", "label": "البصرة", "role": "journey", "raw": "البصرة"}
  ],
  "featuredRelationships": {
    "teachers": [
      {
        "profileId": "ar-sanad:536",
        "displayName": "سعيد بن جبير",
        "selectionReason": ["current_curriculum_edge", "confirmed_both_directions"],
        "sourceRelationshipId": "R0203"
      }
    ],
    "students": []
  },
  "missing": [
    {"field": "birth", "reason": "not_in_source"}
  ],
  "provenance": {
    "sourceDataset": "ar_sanad_narrators",
    "sourceId": "23",
    "sourceRow": 25,
    "repositoryCommit": "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4"
  }
}
```

### Frontend contract

The frontend receives display-safe projections and provenance keys, not authored biography paragraphs:

```json
{
  "cardId": "narrator-card:23",
  "profileId": "ar-sanad:23",
  "mode": "feedback",
  "identity": {},
  "chronology": {},
  "assessmentSummaries": [],
  "connectionSummary": {},
  "memorableFacts": [],
  "disclosures": {
    "hasAlternativeNames": true,
    "hasFullDateReports": true,
    "hasAssessmentDepth": true,
    "hasMap": true,
    "hasSourceContext": true
  },
  "focus": {
    "testedField": "ibn_hajar_assessment",
    "testedRelationshipId": null
  }
}
```

Frontend rules:

- Render missing optional fields by omission, not a large placeholder.
- Use `unknown` only when the product must distinguish “source explicitly says unknown” from “field absent.”
- Show `disputed`/`multiple reports` when candidates exist.
- Never calculate scholarly meaning in the browser.
- Never concatenate raw fields into unsourced prose in the browser.
- Always retain an accessible route from derived display text to exact raw wording.

---

## 9. Implementation pipeline

```text
Pinned PowerPoint + pinned AR-Sanad CSV
        |
        v
Immutable raw layer + manifests/hashes
        |
        v
Existing deterministic occurrences, identity resolution and relationship matching
        |
        v
Canonical source assertions
  - exact values
  - source ID/row/field
  - identity confidence
        |
        +-------------------------+
        |                         |
        v                         v
Deterministic derivations     Review registers
  - date candidates            - memorable facts
  - grade flags                - exceptional parses
  - place roles                - featured overrides
  - generation map             - reviewer/date/reason
        |                         |
        +------------+------------+
                     v
Ranked card selections
  - current relationships first
  - recurrence scoring
  - non-duplicate facts
  - transparent reasons
                     |
                     v
Validated card JSON projection
                     |
             +-------+-------+
             |               |
             v               v
        Embedded JSON     Portable JSON
             |               |
             +-------+-------+
                     v
          Deterministic frontend templates
```

### Validation and automated tests

Build must fail when:

- a canonical raw value differs from its pinned source field;
- an output profile lacks Tier A identity for public/default delivery;
- a derived value lacks raw provenance and transform version;
- a grade qualification drops a detected material clause;
- a non-ordinal status is put on an ordinal grade scale;
- a concise date falls outside parsed source candidates;
- an exact timeline point is emitted for an unresolved narrative date;
- a featured relationship lacks the declared evidence status;
- more than three teachers or three students are marked main-card featured;
- a memorable fact has no source assertion IDs;
- two memorable facts are semantic/normalized duplicates;
- a reviewed override lacks reviewer, date, reason and superseded value;
- the frontend payload contains prewritten full biography prose presented as source data;
- optional missing data produces a misleading assertion such as “unknown” without a missing-state reason.

### Serving recommendation

Continue the existing static build:

- generated normalized JSON;
- embedded JSON for offline delivery;
- adjacent portable JSON for future import/API use;
- frontend templates for Arabic/English interface wording;
- no runtime AI;
- no database server until multi-user authoring or remote synchronization genuinely requires it.

---

## 10. Prioritised delivery plan

### Phase 1 — Minimum reliable card

Objective: source-accurate identity and chronology without enrichment.

Deliver:

- card projection schema;
- familiar and canonical names;
- primary/alternative kunyah handling;
- exact tabaqah;
- death raw value and conservative concise parser;
- full Ibn Hajar wording;
- safe headline judgement;
- first-pass material-qualification detector;
- current occurrence/chain context already supported by the site;
- field-level provenance disclosure;
- missing/multiple-report states;
- build-time validation.

Explicitly exclude:

- full map;
- memorable facts;
- generic contemporaries;
- grading ladder;
- universal summary prose;
- compulsory birth tile.

### Phase 2 — Relationships and memorable facts

Objective: form the learner’s narrator network and distinctive memory cues.

Deliver:

- deterministic relationship ranking;
- contextual teacher → narrator → student display;
- up to three featured teachers/students;
- recurrence counts and chain/slide links;
- memorable-fact candidate generator;
- review workbook/register;
- zero-to-three fact display;
- compact role-preserving place cues.

Evaluation:

- delayed recall of narrator identity;
- teacher/student connection recall;
- confusion rate between similar narrator names;
- whether learners open relationship/fact disclosures;
- whether facts improve recall rather than merely attract attention.

### Phase 3 — Richer qualifications and progressive disclosure

Objective: preserve scholarly nuance without overwhelming the default card.

Deliver:

- expanded controlled reliability flags;
- al-Dhahabi comparison;
- teacher/context-specific limitation modelling;
- full date-report disclosure and comparison timeline;
- place authority and map module;
- extended relationship evidence;
- reviewed exception interface;
- confusable-narrator comparison;
- learner-state/spaced-review integration.

Only after these decisions should visual redesign begin.

---

## 11. Open decisions requiring product-owner judgement

### Decisions with a recommended default

1. **Primary use mode:** Make the compact card primarily post-question feedback; use a denser variant in the directory. One layout density cannot optimally serve both.
2. **Core memory target:** Prioritise identity, generation, essential grading nuance and current chain position over complete biography.
3. **Authority wording:** Always label assessments by authority. Do not present a synthetic universal grade.
4. **Relationship count:** Maximum three teachers and three students, with current-chain relationships first.
5. **Birth visibility:** Depth only when present; not a permanent tile.
6. **Multiple dates:** Concise primary/range plus expandable exact reports.
7. **Fact quota:** “Up to three,” not “exactly three.”
8. **Map:** Progressive/contextual, not default.
9. **Timeline:** Comparison mode, not a large isolated main-card component.
10. **Contemporaries:** Replace with chain neighbours and later add confusable-narrator comparisons.
11. **Grading ladder:** Remove. Use headline, qualification, flags and full source wording.
12. **Enrichment:** Human-approved reviewed register; AI suggestion may be optional offline assistance only.

### Decisions that genuinely require ownership

- Who has authority to approve grading clause decompositions and memorable facts?
- Is the source dataset licensed or permissioned for public redistribution? Until resolved, maintain private-preview release controls.
- Which curriculum occurrences define “relevance”: the current PowerPoint only, future hadith corpora, or both?
- Should learner-authored personal mnemonics be supported? This may be more valuable than a universal mnemonic but belongs to user data, not canonical biography.
- Which outcome will gate later visual modules: delayed recall, chain reconstruction, narrator discrimination, or a weighted combination?
- Will the product distinguish a **learning card**, **directory profile** and **reference view** as separate modes over the same record? Recommended answer: yes.

---

## 12. Source references used for this specification

- Raw narrator dataset: `data/raw/ar_sanad/Narrators data.csv`
- Pinned source manifest: `data/raw/ar_sanad/source_manifest.json`
- Deterministic narrator output: `generated/v2/run1/structured_context/narrators.csv`
- Confirmed relationships: `generated/v2/run1/structured_context/relationships_confirmed.csv`
- PowerPoint occurrences: `data/input/ppt_occurrences.csv`
- PowerPoint relationships: `data/input/ppt_relationships.csv`
- Semantic PowerPoint relationships: `data/input/ppt_semantic_relationships.csv`
- Source corrections: `data/input/source_corrections.csv`
- Rebuild methodology: `DETERMINISTIC_REBUILD.md`
- Current portable frontend contract: `site/quiz-database.json`
- Current build and data boundary: `SITE_README.md`

Learning-science basis used in the product critique:

- Roediger & Karpicke, test-enhanced learning and delayed retention: https://pubmed.ncbi.nlm.nih.gov/16507066/
- Castro-Alonso et al., multimedia, coherence, signalling, spatial contiguity and segmenting: https://pubmed.ncbi.nlm.nih.gov/33716467/
- Choi & Lee, attention allocation and seductive details: https://pubmed.ncbi.nlm.nih.gov/24445112/
- Eitel et al., diversion caused by seductive details: https://pubmed.ncbi.nlm.nih.gov/37362861/
- Izci & Acikgoz Akkoc, concept-map meta-analysis: https://pubmed.ncbi.nlm.nih.gov/38163243/

These findings guide hypotheses and design priorities; they do not replace product-specific learner testing.
