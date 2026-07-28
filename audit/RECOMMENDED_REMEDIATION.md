# Recommended Remediation Before v3

## Priority 0 — preserve and identify sources

1. Recover the exact raw AR-Sanad narrator CSV and relationship graph used for v4.
2. Recover or record the acquisition commit/version, checksum, date and licence for each external source.
3. Store a local immutable snapshot of the Saaid page used for corrections.
4. Resolve the PowerPoint naming conflict. Record whether the present `Most Famous Chains v1.pptx` is the file previously called `Most Famous Chains v1(1).pptx`; do not rely on inferred content equivalence alone.
5. Preserve the eight audited files and their checksums as the pre-remediation baseline.

## Priority 1 — recover or rebuild the minimum pipeline

Implement only the transformations needed to reproduce v1/v2:

1. PowerPoint OOXML extraction with stable slide, diagram, node and occurrence IDs;
2. semantic section interpretation with occurrence-level evidence;
3. occurrence matching against pinned AR-Sanad inputs;
4. pilot filtering with the exact rule encoded and tested;
5. relationship confirmation against the pinned graph;
6. key-fact selection with source field/value preserved separately from display labels;
7. structured question records and deterministic renderer;
8. semantic output manifests.

Do not copy factual values from the current HTML back into a new canonical database. Use the current files only as comparison fixtures.

## Priority 2 — formalise human decisions

Move all manual decisions into an occurrence-level override register.

The four `User confirmed` correction rows are not sufficient. Each requires:

- occurrence ID;
- slide and section context;
- exact raw expression;
- selected canonical ID or corrected expression;
- candidate alternatives;
- evidence;
- reviewer and date;
- confidence and status;
- downstream impact.

Keep source correction values separate from immutable PowerPoint text.

## Priority 3 — remove misleading coverage

Replace `FALLBACK_061` through `FALLBACK_075` with one of two states:

1. the correct canonical narrator card, after the restored generator confirms the unique mapping; or
2. an explicit unlinked state.

Do not retain generic `الراوي المذكور` cards merely to claim complete display coverage.

## Priority 4 — separate data from presentation

For each key fact, store:

- source field;
- complete exact source value;
- selected extract, if any;
- selection rule/version;
- review status;
- reusable presentation label separately.

For questions, store structured subject ID, answer ID/value, relationship/fact ID, source occurrence and seed-derived distractors. Generate prompt and explanation text in the renderer.

## Priority 5 — add slide context

Replace bare card slide numbers with occurrence-level fields:

- `Slide_Number`;
- `Slide_Title_Exact`;
- `Section_Label_Exact`;
- `Section_Subject_Exact`;
- diagram/source-object ID;
- occurrence ID;
- deterministic display label.

## Gate

Do not begin v3 until a fresh-directory build succeeds twice with identical semantic outputs and every factual field is traceable to an immutable raw input or explicit reviewed override.
