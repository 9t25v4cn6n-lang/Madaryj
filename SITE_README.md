# Madarij narrator quiz

`site/` is a generated, responsive Arabic quiz application. Do not edit `site/index.html` directly.

## Data boundary

- The public directory contains the 176 Tier A narrator profiles from the deterministic PowerPoint v2.1 rebuild.
- Assessed field answers are verbatim source values of at most 100 characters. Longer raw values remain visible in the directory but are not turned into questions.
- General teacher/student and chain questions use independently anchored, source-confirmed pairs. Companion/Successor teacher questions use the PowerPoint's explicit semantic category after both names resolve independently; repository confirmation is recorded separately when present.
- Every assessed question carries a foreign key to a verified PowerPoint occurrence. Answer feedback shows the exact relevant slide plus the narrator in the question and, for relationship questions, the distinct answer narrator.
- Biographical feedback provides an earliest-first navigator for every independently resolved slide appearance of that narrator. Relationship feedback is deliberately narrower: it lists only slides where that exact teacher/student pair is independently anchored.
- Broad kunya, nasab and old identity questions are disabled. Famous-identifier questions are generated only when the PowerPoint itself uses the kunya as an identifying label or the repository explicitly supplies `shuhra`, and the clue is materially different from the answer.
- The build rejects normalized duplicate options, alternative true neighbours, overlong assessed choices, unknown profiles, or an unverified data rebuild.
- Complete question and evidence sentences are not stored in the data. Question rows contain a template ID and foreign keys, including a `correctValueId` that points to the sourced answer value. The interface inserts source values into audited Arabic or English templates at render time.
- Narrator feedback cards use the separate `madarij-narrator-cards/v2` contract. The quick card is rendered in the existing answer-feedback position; its button opens the expanded identity, grading, chronology, relationship, location and provenance layers. Version 2 separates source-reported biographical statuses from reliability judgements and keeps birth/death assertions semantically distinct.
- The measured component under `design/references/narrator-card/external-v1/narrator-card-exact-v2/` is the production quick-card renderer, not merely a screenshot reference. Its markup and CSS are embedded by the build and isolated in a Shadow DOM; `design/site.css` controls only the outer host and placement. Narrow source-safety hardening supports non-ordinal judgements, material caveats, variable narrator names and missing values without reconstructing the approved composition.
- Production ignores the component's demo data object. `templates/quiz-site.html` deterministically adapts the normalized narrator-card, relationship and location tables to the component contract. The original Medina–Damascus map is used only for the matching Qabīṣah record, whose source wording supports that transition; other records use a neutral basemap with data-driven pins and never imply journey order.
- A grading headline never discards a material qualification. Exact qualifications such as later memory deterioration, ikhtilāṭ or teacher-specific limitations are stored separately and displayed beneath the headline. Biographical statuses are not forced onto a universal reliability ladder.
- Static teacher/student selections prefer curriculum-confirmed relationships, then fall back to ranked relationships recorded reciprocally in the Excel/AR-Sanad source graph after identity and chronology checks. Source-only fallbacks remain in the review queue for better pedagogical ranking; they are not used as assessed quiz answers merely because they appear on a card. Memorable facts are learner-visible only after review, and the UI does not fill empty slots.

## Embedded portable database

The generated site contains a schema-versioned relational JSON database in two record-equivalent forms:

- Embedded inside `site/index.html` as `<script id="quizDatabase" type="application/json">` so the single HTML file works without a server or fetch request.
- Exported as `site/quiz-database.json` so the same records can be imported into SQLite, PostgreSQL or an API later.

There are two HTML deliverables:

- `site/index.html` is the normal web build. Its active slide loads eagerly from the adjacent `site/slides/` folder, so the whole `site` directory must remain together.
- `site/madarij-offline.html` is a genuinely standalone file. It embeds all 50 slide images as data assets as well as the database, and is the version to copy by itself to a phone, tablet or another computer.

The Arabic/English switch changes authored interface copy and question templates only. Names, narrator attributes and relationship values remain verbatim Arabic source data in both modes. The preference is saved locally in the browser.

The schema-version 9 database uses normalized quiz, relationship, chain, location and narrator-card tables:

- `profiles`: direct source fields and matching metadata for the 176 independently resolved narrators.
- `slides`: the 50 relevant presentation slides, exact extracted subject/section text, and a hashed image-asset link.
- `occurrences`: 339 independently resolved links between a narrator profile and its exact location in PowerPoint v2.1, including a deterministic box-geometry link used for highlighting.
- `relationships`: the 37 independently anchored teacher/student relationships used by assessed questions.
- `classifiedRelationships`: independently resolved PowerPoint relationships explicitly labelled as Companion or Successor teachers.
- `chains`: strict three-narrator paths whose two independently anchored edges occur on the same slide.
- `chainOrders`: normalized profile-ID sequences used by chain-order options.
- `values`: a deduplicated catalogue of assessed source values.
- `valueSources`: provenance links from each assessed value back to its profile or relationship field.
- `questions`: template IDs, categories and foreign keys only, including `correctValueId` or `correctOrderId`.
- `questionOptions`: four ordered links from value-answer questions to records in `values`.
- `questionOrderOptions`: four ordered links from chain-order questions to records in `chainOrders`.
- `places`, `narratorPlaceAssertions`, `profileLocations`: the provisional historical-place authority, exact source assertions and conservative quick/detail location selection.
- `narratorCards`: one quick/detail delivery record for each Tier A profile.
- `cardDateAssertions`: exact birth/death source reports, parsed candidates and deterministic display state.
- `cardGradingFlags`: exact qualification extracts with review state and provenance.
- `cardRelationshipSelections`: ranked chronology-safe teacher/student candidates with evidence level and learner-display status.
- `cardMemorableFactCandidates`: exact source extracts whose approval state controls whether they may appear as learner facts.
- `cardFieldProvenance`: field-level links back to the pinned source row and raw value.

Authored Arabic and English templates remain in `templates/quiz-site.html`; they are not mixed into the source-data tables. They render concise field-specific prompts such as “What is Ibn Hajar’s grading for {narrator}?” at runtime. The build rejects question rows containing `prompt`, `evidence`, `categoryLabel`, `options` or `answer` fields, validates every foreign key and correct-answer resolution, and ensures the embedded and standalone database representations are identical during QA.

Assessed wording is narrator-centred. Question prompts must not refer to the presentation, repository or source; those concepts belong only in provenance and methodology UI. Famous-identifier questions connect an evidenced familiar identifier to the full name, while relationship questions use the source-faithful “transmitted from” wording.

Question types are controlled at build time in `config/question-types.json`. These switches allow experimental types to be enabled or removed without code changes; they do not create an Advanced Mode or any learner-facing difficulty system.

The header reading-size control provides small, default and large presets for learning content while leaving navigation and application chrome stable. The approved quick-card typography is intentionally isolated from that global control so its measured composition is not silently regenerated. The preference is stored locally alongside language and sound settings.

## Design system and themes

The interface follows the scholarly editorial system documented in `DESIGN_SYSTEM.md`. That file is the product and visual contract for future changes: restrained ornament, ruled information architecture, equal Arabic/English status, consistent narrator-card typography, accessible controls, and no unnecessary glass, glow or pill-shaped SaaS styling.

The current visual design is intentionally preserved, but its adjustable presentation values now live in `design/design-settings.json`. That file is the authoritative, build-validated source for Arabic and English typography, desktop and phone sizes, reading-size presets, content widths and gutters, section spacing, minimum touch size, radii, motion and the three colour themes. Component code consumes generated design tokens instead of owning copies of those values.

For no-code editing, open the local preview with `?design=1` before the hash—for example `http://127.0.0.1:4178/?design=1#home`. Design Studio docks beside the desktop app and can be collapsed for a full-width check. It previews Home, Quiz, Feedback and Directory states; switches Arabic/English; uses one explicit rendered size per desktop or phone text role; separately controls English question wording, an Arabic narrator name embedded inside that wording, full-Arabic questions and Arabic answer values; outlines affected visible text after a change; provides undo/reset; warns about invalid widths and inaccessible colour contrast; and can import or export the same JSON schema. A browser draft is only a preview. Export or save it over `design/design-settings.json`, then run the build to make it authoritative in both HTML outputs.

Page structure follows a two-layer contract: full-width `site-band` containers own the page regions, while aligned `content-frame` containers own readable width and page gutters. Components fill those frames and change only their internal layout at responsive breakpoints.

Three token-only themes are available from the header without changing markup or layout:

- `Archive`: deep green ink, celadon and saffron.
- `Folio`: warm paper, lapis and antique brass.
- `Manuscript Night`: charcoal, quiet lapis and gold.

Theme, language, reading size and sound are independent browser preferences saved in `madarij-settings`. A theme may only override semantic colour and shadow tokens; spacing, typography, component geometry and behaviour remain shared so every palette receives the same QA coverage.

Slide images are not recreated or interpreted by AI. The extraction reads stable SmartArt node and ordinary shape IDs plus native EMU geometry from `Most Famous Chains v2.1.pptx` into the `Box_Geometry` sheet of `Most_Famous_Chains_Extraction_v2.xlsx`; the re-index step reconciles the audited occurrences and relationships against those stable node IDs, and the freeze step exports the result as `data/input/ppt_box_geometry.csv`. The website database links each narrator occurrence to one of those boxes, so the browser draws highlights from stored coordinates and never searches slide pixels or guesses a name. The asset build separately opens the v2.1 deck in Microsoft PowerPoint, exports it to PDF using the native renderer, rasterises only the relevant pages to optimised JPEGs, and records the source PowerPoint and image SHA-256 hashes in `site/slides/manifest.json`.

## Rebuild

Regenerate both data runs, verify byte identity and direct-copy provenance, then build the site:

```sh
npm run site:release
```

The site build reads the pinned commit and raw-file SHA-256 from the generated pipeline manifest. It refuses to run if the reproducibility report is not passing.

## Local preview and QA

In one terminal:

```sh
npm run site:serve
```

In another:

```sh
npm run site:qa
```

The QA suite completes a full desktop session, answers one question from every enabled category in Arabic and English, exercises narrator search and the expanded profile, verifies every database foreign key and blocks unapproved fact leakage. It pierces the quick card's open Shadow DOM to check the approved component structure, grading, map, chronology, internal teacher–student network, keyboard focus and accessibility states, reading-size persistence, relationship feedback, loaded source-slide images and minimum answer typography. It also switches through all themes, verifies preference persistence, checks their core WCAG AA contrast pairs and confirms that theme changes do not move the editorial layout. Design Studio receives its own live-edit, guardrail, reset, stable-band and mobile-overflow checks. Mobile home and quiz flows are checked at 390 px with zero page overflow. The standalone offline HTML is additionally opened through `file://` at desktop and phone sizes, and its rendered slide is required to come from the embedded asset map.

## Release gate

The pinned upstream repository does not currently contain a licence file or explicit data-reuse terms. `site/robots.txt` therefore blocks indexing and the generated manifest marks this as a private preview. Confirm a licence or obtain written permission from the dataset owner before public deployment; then record the permission/licence in the site and change the release status and robots policy.
