# Build Instructions

## Current status

There is no valid product build command for the supplied workspace.

Do **not** delete the current workbooks or HTML. They cannot presently be regenerated.

## Missing prerequisites

A rebuild requires, at minimum:

1. the exact current PowerPoint with its stable filename and checksum;
2. the earlier PowerPoint if version-to-version reconstruction is required;
3. `AR-Sanad Narrators data.csv` with checksum, acquisition date and licence note;
4. the exact AR-Sanad teacher/student graph used by v4;
5. a stored Saaid page snapshot with checksum;
6. occurrence-level reviewed overrides;
7. all extraction, interpretation, matching, pilot-filter, enrichment, question and renderer scripts;
8. a pinned Python/package environment;
9. the question sampling seed/configuration;
10. HTML templates and static assets.

## Required future build contract

Once those inputs are restored, the repository should expose one clean command, for example:

```text
build --raw-dir data/raw --override-dir data/overrides --output-dir data/generated
```

The exact command must come from the restored code; the example above is a contract, not an instruction to run an invented pipeline.

The command must:

- refuse to run when a raw-source checksum differs;
- write only to a fresh generated-output directory;
- never overwrite raw files;
- fail on unresolved question/card mappings instead of creating generic cards;
- emit field-level provenance and an override register;
- accept an explicit deterministic seed for question sampling;
- produce semantic manifests for every output.

## Clean-build acceptance procedure

After restoration:

1. verify every raw-source checksum;
2. create an empty output directory;
3. run the single documented build command;
4. run it a second time into a second empty directory with the same seed;
5. compare semantic manifests and normalized tables;
6. compare workbook/HTML binary hashes where packaging is stable;
7. compare every question answer, explanation, narrator target and slide-context field;
8. fail if any `FALLBACK_*`, unexplained mapping or missing provenance remains.

Until the prerequisites and command exist, any newly written pipeline would be a remediation project rather than a reproducibility test.
