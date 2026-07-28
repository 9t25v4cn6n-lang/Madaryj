# Deterministic narrator-data rebuild

## Decision

Use `generated/v2/run1/structured_context/` as the regenerated candidate data layer, with its evidence tiers preserved. It contains 179 narrator profiles:

- 167 Tier A profiles independently resolved by exact name or name plus nasab/kunia;
- 12 Tier B profiles supported only by the teacher/student tie-breaker and therefore kept visibly reviewable;
- 134 of the historical 135 profiles recovered;
- 45 profiles not present in the historical 135.

The script starts from the frozen PowerPoint extraction and pinned raw AR-Sanad CSV every time. It does not edit the historical workbook or use its chosen IDs to make matches.

## Matching policy

1. Compare the PowerPoint name with raw canonical names and recorded name variants.
2. If the name alone is ambiguous, use nasab and kunia phrases present in the PowerPoint expression to select a unique best candidate.
3. For remaining ambiguity, make one non-circular teacher/student pass. An anchor must already have been resolved independently by step 1 or 2; a neighbour-resolved result can never become another anchor.
4. A one-word ambiguous name needs two independently resolved, source-confirmed neighbour edges. One edge is not enough.
5. Retain unresolved cases rather than force a choice.

There is no minimum token-count rule. A lineage-boundary guard rejects a candidate contained only as the father or ancestor inside a longer name. Only correction-register rows marked `Confirmed against source page` and carrying a URL can replace a PowerPoint spelling, and that URL remains in the occurrence audit.

## Data generation boundary

No biographical value is AI-generated. Every one of the 19 `source_` fields in `narrators.csv` is copied character-for-character from the pinned raw CSV. The verifier checked all 3,401 copied field values for the 179 selected profiles and found zero differences and zero provenance violations.

The pipeline does generate transformation metadata: candidate IDs, matching method/status, evidence phrases, evidence tier, source row and hashes, occurrence/slide aggregation, relationship checks, and manifests. Those values describe how source records were selected; they are not biographical source facts.

## Results

- 544 PowerPoint occurrences considered.
- 344 occurrences selected: 151 exact, 169 by structured nasab/kunia evidence, and 24 by teacher/student tie-breaker.
- 179 unique narrator profiles.
- 66 rebuilt relationship pairs, 65 confirmed in both directions by the pinned raw AR-Sanad edge fields.
- 37 selected occurrences use a URL-evidenced correction.
- 134/135 historical profiles recovered. The only missing historical profile is AR-Sanad ID 1789, أبو حصين عثمان بن عاصم.
- Zero direct-field differences for the 134 shared historical IDs.

The historical 135 is comparison evidence only. It neither seeds nor changes the new matcher.

## Source pin

- Repository: `https://github.com/somaia02/Narrator-Disambiguation`
- Commit: `ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4`
- Upstream path: `Narrators data.csv`
- Local path: `data/raw/ar_sanad/Narrators data.csv`
- SHA-256: `d66fa14aa1bba9500f914d20899de197391f6cb5fc16e86c63c856128f0e3545`
- Rows: 18,298 narrator records plus the header.

## Reproducibility

Two full runs were written to `generated/v2/run1` and `generated/v2/run2`. All 14 generated files are byte-identical. `generated/v2/reproducibility_report.json` records `all_checks_passed: true`.

Run both rebuilds and verify them:

```sh
npm run rebuild:verify
```

Regenerate the review workbook from the verified run:

```sh
npm run review:structured
```

The workbook is `outputs/structured_context_review/Structured_Context_Review.xlsx`. It includes the matched profiles, historical comparison, the 45 new profiles, occurrence-level matching audit, and methodology.

## Critical recommendation

Use Tier A as the default quiz data layer. Review the 12 Tier B profiles before including them in assessed quiz content. Teacher/student evidence is useful corroboration, but it is weaker than identity evidence and raw graph links can contain noise. Do not reduce the result back to 135 merely to preserve a historical count, and do not accept all 179 as equally strong.
