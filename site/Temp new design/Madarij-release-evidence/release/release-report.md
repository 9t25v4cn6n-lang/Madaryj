# Madarij public-release engineering report

## Release verdict

The final standalone HTML passes the automated release gates available in this environment. The embedded raw quiz/narrator database is byte-for-byte unchanged from the supplied baseline. No narrator records or narrator facts were added or hardcoded.

- Final artifact: `Madarij-public.html` (9,460,318 bytes)
- SHA-256: `08281b3a617858f057d787edefccb38255a8cccfb1a60268070de23f71ad0381`
- Embedded database SHA-256: `93b08a8a9e555e173f1c97d996cb629e9a417a74cce1eaecc82f358e5e19183e`
- Source profile count: 176
- Runtime packaging: one self-contained HTML file; no required external script, stylesheet, image, font or data request

## Data-integrity guarantees

- The `<script id="quizDatabase">` payload is byte-for-byte identical in T00 through T09.
- Raw narrator/profile rows were not rewritten, supplemented or normalised.
- UI view models only select, move, group or display source-backed values.
- Hardcoded generation narrator overrides were removed. Timeline context is read from a future pipeline-supplied generation table when present; otherwise it is deterministically selected from existing source tables without writing back to them.
- Unavailable values are omitted or shown as an explicit unavailable state; no synthetic dash facts or fabricated memory facts remain.

## Tranche delivery record

| Tranche | Checkpoint | Primary outcome | Runtime errors | Page overflow states | Card clipping | Card overlaps | Invalid SVG | Minimum name font | Directory cards |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|
| T00 | `T00-baseline.html` | Immutable copy of supplied updated standalone HTML. No user-facing changes. | 1 | 0 | 38 | 15 | 30 | 6.96 | 176 |
| T01 | `T01-semantic-contract.html` | Removed hardcoded generation narrator data; generation references now come from a pipeline table when present or are deterministically derived from embedded source tables.; Removed synthetic memory-fact fallback and empty dash fact cells.; Location footer rows are semantic and only render populated source-derived values. | 0 | 0 | 59 | 16 | 0 | 22 | 176 |
| T02 | `T02-responsive-shell.html` | Moved major page stack breakpoint to 920 px.; Removed fixed 50% seams and tied separation to actual grid children.; Converted narrator card viewport media queries to container queries.; Added narrow-header overflow control while preserving existing functions. | 0 | 0 | 62 | 12 | 0 | 22 | 176 |
| T03 | `T03-narrator-intrinsic.html` | Removed all shrink-to-7px behaviour from narrator content.; Rebuilt narrator card around intrinsic grid/flex sizing while retaining the approved composition.; Grade caveat, relationships, facts and metadata now grow to fit source text. | 0 | 0 | 0 | 11 | 0 | 20 | 176 |
| T04 | `T04-timeline-rebuild.html` | Reconstructed the timeline into explicit death, axis, range and generation-card tracks.; Removed active tag/title overlap and reduced terminal axis label density on narrow cards.; Retained three visible generations and source-derived hidden states with RTL-aware keyboard navigation. | 0 | 0 | 0 | 0 | 0 | 20 | 176 |
| T05 | `T05-geography-reliability.html` | Clamped and validated all projected coordinates and SVG path geometry.; Provisional map geometry now falls back to source-derived text locations.; Profile maps are omitted when their pipeline status is provisional. | 0 | 0 | 0 | 0 | 0 | 20 | 176 |
| T06 | `T06-typography-focus.html` | Reading-size custom property now propagates through the Shadow DOM.; English display typography has its own scale.; Programmatic route and modal focus no longer appears as an accidental public outline; keyboard focus remains intact.; Technical text can wrap safely on narrow screens. | 0 | 0 | 0 | 0 | 0 | 20 | 176 |
| T07 | `T07-public-surfaces.html` | Replaced platform-dependent category glyphs with a single embedded SVG system.; Directory now progressively renders source records in batches of 24 while searching the full dataset.; Public profile provenance is concise by default with full source details preserved under disclosure. | 0 | 0 | 0 | 0 | 0 | 20 | 24 |
| T08 | `T08-integrated-polish.html` | Applied final alignment, wrapping, visual-rhythm and mobile-density corrections without changing app function or narrator data. | 0 | 0 | 0 | 0 | 0 | 20 | 24 |
| T09 | `T09-release-candidate.html` | Standalone release candidate. Development launcher remains disabled.; No narrator database records were added, rewritten or hardcoded. | 0 | 0 | 0 | 0 | 0 | 20 | 24 |

T00–T03 intentionally retain defects owned by later tranches. T04 closes timeline collisions; T05 closes geography failures; T06 closes typography/focus defects; T07 closes directory and public-surface issues. T09 is the release gate.

## Final release gates

- PASS — `rawDatabaseUnchanged`: `True`
- PASS — `profileCountUnchanged`: `True`
- PASS — `noRequiredExternalMarkupAssets`: `True`
- PASS — `noHardcodedGenerationOverride`: `True`
- PASS — `noRuntimeErrors`: `True`
- PASS — `noPageOverflow`: `True`
- PASS — `noCardClipping`: `True`
- PASS — `noCardOverlaps`: `True`
- PASS — `noInvalidSvg`: `True`
- PASS — `minimumNameFont`: `20`
- PASS — `directoryProgressive`: `True`
- PASS — `quizFlowComplete`: `True`
- PASS — `focusCorrect`: `True`
- PASS — `narrowHeaderContained`: `True`
- PASS — `noRuntimeNetworkResources`: `True`
- PASS — `allPassed`: `True`

Additional checks completed:

- Full correct-answer quiz flow reaches the result screen.
- Directory initially renders 24 source records, expands to 48, and search still queries the complete dataset.
- Modal focus begins on the dialog heading and returns to the opening profile card.
- The 320 px header remains contained and exposes secondary controls through the compact menu.
- Large-text, English, Folio, Manuscript, longest visible source name, 320 px and 390 px narrator-card states were screenshot-tested.
- Every source-derived generation state currently present in the data was navigated; timeline panel height remained exactly 282 px across states in the desktop test.
- No invalid `NaN`/`Infinity` SVG paths were produced.

## Presentation review

The final sense check covered home, practice/category grid, quiz, feedback, narrator card, results, directory, profile dialog, About, theme menu, tablet and mobile layouts. The final screenshots show no unintended seams through text, floating empty icons, clipped primary data, timeline intersections, page-level horizontal overflow or accidental initial focus outlines.

## Environment limitation

Automated browser execution was available in Chromium only. The output uses standards-based HTML, CSS, SVG and JavaScript and contains no browser-specific runtime dependency, but an actual iOS Safari and Android Chrome smoke test should still be performed on the deployment target before the public URL is announced. No claim is made that those physical-device tests were executed here.

## Release contents

- `Madarij-public.html` — standalone release candidate
- `Madarij-public.sha256` — integrity checksum
- `qa/final-release-qa.json` — final automated gate evidence
- `review/` — desktop, responsive and special-state contact sheets
- tranche audit JSON files and build log — implementation evidence
