# Madarij narrator quiz

`site/` is a generated, responsive Arabic quiz application. Do not edit `site/index.html` directly.

## Data boundary

- The public directory contains the 167 Tier A narrator profiles from the deterministic rebuild.
- Assessed field answers are verbatim source values of at most 100 characters. Longer raw values remain visible in the directory but are not turned into questions.
- Relationship questions use only source-confirmed pairs whose two PowerPoint endpoints were independently resolved. Teacher/student-only matches never seed another match or enter assessed questions.
- The build rejects normalized duplicate options, alternative true neighbours, overlong assessed choices, unknown profiles, or an unverified data rebuild.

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
