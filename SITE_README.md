# Madarij narrator quiz

`site/` is a generated, responsive Arabic quiz application. Do not edit `site/index.html` directly.

## Data boundary

- The public directory contains the 167 Tier A narrator profiles from the deterministic rebuild.
- Assessed field answers are verbatim source values of at most 100 characters. Longer raw values remain visible in the directory but are not turned into questions.
- Relationship questions use only source-confirmed pairs whose two PowerPoint endpoints were independently resolved. Teacher/student-only matches never seed another match or enter assessed questions.
- The build rejects normalized duplicate options, alternative true neighbours, overlong assessed choices, unknown profiles, or an unverified data rebuild.
- Complete question and evidence sentences are not stored in the data. Question rows contain a template ID, foreign keys and an answer position; the interface inserts source values into the audited Arabic templates at render time.

## Embedded portable database

The generated site contains a schema-versioned relational JSON database in two record-equivalent forms:

- Embedded inside `site/index.html` as `<script id="quizDatabase" type="application/json">` so the single HTML file works without a server or fetch request.
- Exported as `site/quiz-database.json` so the same records can be imported into SQLite, PostgreSQL or an API later.

The database uses six normalized tables:

- `profiles`: direct source fields and matching metadata for the 167 independently resolved narrators.
- `relationships`: the 31 independently anchored teacher/student relationships used by assessed questions.
- `values`: a deduplicated catalogue of assessed source values.
- `valueSources`: provenance links from each assessed value back to its profile or relationship field.
- `questions`: template IDs, categories, foreign keys and answer positions only.
- `questionOptions`: four ordered links from each question to records in `values`.

Authored Arabic templates remain in `templates/quiz-site.html`; they are not mixed into the source-data tables. The build rejects question rows containing `prompt`, `evidence`, `categoryLabel`, `options` or `answer` fields, validates every foreign key and correct-answer resolution, and ensures the embedded and standalone database representations are identical during QA.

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

The QA suite completes a full desktop session, exercises narrator search and the profile dialog, verifies keyboard focus and accessibility states, and checks the mobile home and quiz at 390 px with zero horizontal overflow.

## Release gate

The pinned upstream repository does not currently contain a licence file or explicit data-reuse terms. `site/robots.txt` therefore blocks indexing and the generated manifest marks this as a private preview. Confirm a licence or obtain written permission from the dataset owner before public deployment; then record the permission/licence in the site and change the release status and robots policy.
