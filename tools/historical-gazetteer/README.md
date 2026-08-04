# Historical gazetteer reconciliation module

This module evaluates external historical gazetteer records against Madarij's existing place authority and narrator-location assertions. It is deliberately isolated from the production application.

## Safety boundary

- Candidate scores alone never approve a place identity.
- The documented assisted rule may approve a city only when exactly one exact-Arabic, certain-coordinate settlement candidate is geographically plausible after regions and distant homonyms are excluded.
- Exact names do not resolve homonyms automatically.
- Fuzzy matching only creates review candidates.
- Historical regions are not converted into point pins.
- Raw narrator-source wording is immutable.
- The production `data/reference/historical_places.json` file is never written by these tools.

## Inputs

| Input | Purpose |
|---|---|
| `data/reference/external/althurayya/places.json` | Pinned external candidate catalogue |
| `data/reference/external/natural-earth/ne_110m_admin_0_countries.geojson` | Pinned public-domain orientation basemap for the review workbench |
| `data/reference/historical_places.json` | Current provisional Madarij authority |
| `generated/v2/run1/narrator_cards/locations.json` | Current source assertions and place matches |
| `review/approved_crosswalk.json` | Auditable assisted approvals plus explicit exception-review decisions |

## Outputs

`outputs/gazetteer-reconciliation/` contains:

- `reconciliation.json`: complete machine-readable candidate contract;
- `authority_crosswalk_review.csv`: one review row per current authority place;
- `assertion_reconciliation_review.csv`: one review row per normalized source fragment;
- `SUMMARY.md`: coverage and safety summary;
- `manifest.json`: input and output hashes;
- `review-workbench.html`: self-contained visual review queue with browser-local decisions and JSON export;
- `historical_places.approved-preview.json`: an exact-schema preview suitable for the current location builder after approval.

These outputs are not used by the application automatically.

## Workflow

### 1. Refresh the pinned external snapshot

Clone or update the official al-Thurayya repository outside this project, then run:

```sh
node tools/historical-gazetteer/import-althurayya.mjs --source /absolute/path/to/althurayya-repository
```

The importer aggregates only the official `places/*.geojson` records and records the source commit and checksums.

### 2. Generate review candidates

```sh
npm run gazetteer:reconcile
```

Reviewers should distinguish:

- `approved`: the external entity is the same place;
- `rejected`: candidate is not the same place;
- `parent_only`: candidate identifies a containing city or region, not the micro-place itself;
- `unresolved`: evidence remains insufficient.

Settlement (`_S`) and region (`_R`) records with the same spelling are intentionally separate candidates.

### 3. Record reviewed decisions

Refresh the strictly bounded assisted approvals after reconciliation:

```sh
npm run gazetteer:auto-approve
```

This records the rule ID, evidence, reviewer attribution and source reconciliation hash. It does not mark the authority production-ready. Regions, multiple plausible settlements, parent/child phrases, fuzzy matches and unresolved wording remain outside the rule.

Generate and open the lightweight review workbench:

```sh
npm run gazetteer:review
open outputs/gazetteer-reconciliation/review-workbench.html
```

The page opens with **Unreviewed** enabled and routes directly to the remaining exception queue when all city crosswalks are resolved. Decisions persist in that browser profile until exported. Use **Export approval JSON**, inspect the downloaded file, then deliberately transfer accepted exception decisions into `review/approved_crosswalk.json`. Every decision retains reviewer, review date and an optional note. Do not edit generated candidate scores to simulate approval.

The workbench never edits production data or the checked-in review file itself. It is a review aid, not a second application.

Its Natural Earth coastlines and present-day country boundaries provide geographic orientation only. They are explicitly not historical borders and are not the final student-facing historical map.

### 4. Build a promotion preview

```sh
npm run gazetteer:preview
```

The preview has the same place-array shape as `historical_places.json`. It replaces geometry only for explicitly approved crosswalks and leaves all other records unchanged. It still does not modify production.

### 5. Validate

```sh
npm run gazetteer:test
```

After product and scholarly approval, the preview can be supplied directly as the authority input to the location builder or promoted in a separately reviewed change.

```sh
node scripts/build_narrator_locations.mjs --authority outputs/gazetteer-reconciliation/historical_places.approved-preview.json
```

The location builder rejects an override unless its promotion summary is explicitly marked production-ready. With no `--authority` argument, the existing application build remains unchanged.

## Matching strategy

Candidate generation uses, in order:

1. normalized Arabic exact names;
2. conservative orthographic variants;
3. place names found inside compound source phrases;
4. edit similarity, with stricter thresholds for short names;
5. existing-coordinate proximity for authority crosswalk review.

Generic terms such as `قرية`, `ناحية`, `درب` and `طريق` are suppressed as place identities. They may describe a place but cannot identify one.

## Licence note

The upstream repository describes its material as open data but its README does not declare a repository licence. World Historical Gazetteer distributes dataset 830 under CC BY 4.0. The pinned snapshot remains reference-only until attribution and the public redistribution basis are confirmed.
