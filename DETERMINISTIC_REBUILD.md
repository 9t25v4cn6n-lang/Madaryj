# Deterministic narrator-data rebuild

## Decision

Use `generated/run1/strict_direct/` as the clean candidate data layer for the next product stage. Do not use the historical 135-person workbook as a canonical input, and do not regenerate the quiz yet.

The strict rebuild starts with the already-audited PowerPoint occurrence extraction and rematches it against a pinned copy of the upstream AR-Sanad narrator table. It accepts only a unique exact match for a source name that contains at least three tokens. It does not use corrections, token-subset matching, relationship-network matching, fuzzy matching, AI selection, or historical selected IDs.

This gives:

- 544 verified PowerPoint-derived occurrences considered;
- 118 uniquely matched occurrences;
- 83 unique narrator profiles;
- 16 PowerPoint relationship pairs for which both endpoint occurrences matched strictly;
- 16 of those 16 relationship pairs confirmed in both directions by the raw AR-Sanad edge fields;
- 1,577 copied raw field values (83 narrators × 19 source columns);
- zero direct-copy verification failures.

This is smaller than the old 135-person set by design. It is the subset that the current evidence can regenerate without identity inference.

## Source pin

- Repository: `https://github.com/somaia02/Narrator-Disambiguation`
- Commit: `ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4`
- Upstream path: `Narrators data.csv`
- Local path: `data/raw/ar_sanad/Narrators data.csv`
- SHA-256: `d66fa14aa1bba9500f914d20899de197391f6cb5fc16e86c63c856128f0e3545`
- Rows: 18,298 narrator records plus the header

Earlier project material called the file `AR-Sanad Narrators data.csv`. The upstream Git history shows `Narrators data.csv` under that name from the initial commit. There is no present evidence that the earlier filename referred to different bytes, so it is recorded as an unproven local rename.

## What is source data and what is transformation metadata

In each generated `narrators.csv`, every column beginning `source_` is copied character-for-character from the pinned raw CSV. The verifier checks all 19 fields for every selected narrator.

Generated transformation metadata is limited to:

- matching status and method;
- source row, commit, and hashes;
- PowerPoint occurrence IDs, slide numbers, and aggregated source-name expressions;
- counts and deterministic relationship status;
- output manifests and verification results.

No key-fact prose, narrator identity, biography, date, grade, relationship, or other domain assertion is AI-generated. No wrapper sentences are stored in the clean data layer.

## Why the old 135 is not the rebuilt answer

The second policy, `historical_conservative_reimplementation`, is diagnostic only. It reimplements the documented outline of the old policy (corrected names, exact match, then conservative token-subset matching), but the original matcher is missing.

Its result is 160 narrators, of which 125 overlap the historical 135. Ten historical IDs are absent and 35 new IDs appear. For the 125 shared IDs, every compared biographical field is identical to the currently pinned raw source (zero field differences).

That tells us two different things:

1. The historical profile facts for the shared IDs are strongly supported as direct source copies.
2. The historical selection boundary is not independently reproducible from the available documentation. We should not force the new script to return 135 merely to match the old count.

The historical workbook also has 159 confirmed relationship pairs, while this occurrence-by-occurrence rematch yields far fewer. The old relationship set appears to have benefited from broader identity propagation or matching decisions that are not present in the surviving code. Those relationships remain historical evidence, not clean regenerated data.

## Reproducibility result

The pipeline was run twice into separate empty logical output trees (`generated/run1` and `generated/run2`). Fourteen output files were compared. They are byte-identical.

`generated/reproducibility_report.json` also verifies:

- both directories have identical file hashes;
- all 1,577 strict-policy source fields equal the pinned raw CSV values;
- all 3,040 diagnostic-policy source fields equal the pinned raw CSV values;
- every field-provenance row identifies `direct_copy` and the exact raw source column;
- no direct-copy or provenance violation was found.

## Commands

Run the complete two-run verification:

```sh
npm run rebuild:verify
```

Run a single rebuild:

```sh
node scripts/rebuild_narrator_data.mjs --output generated/run1
```

The frozen PowerPoint inputs were exported with `scripts/freeze_verified_inputs.mjs` from the audited workbook. That script intentionally exports only PowerPoint-derived fields; prior selected narrator IDs and matching results are not exported into the rebuild input. Re-freezing requires `@oai/artifact-tool` and should happen only if the audited extraction workbook changes.

## Recommended next step

Review the 83 strict-direct narrators as a learning-scope sanity check, without changing any IDs. If that scope is acceptable, make it the canonical product dataset and build quiz/card renderers from its `source_` columns. If it is too narrow, add narrators only through a separate, source-evidenced override register; do not loosen the canonical matcher or silently restore the old 135.
