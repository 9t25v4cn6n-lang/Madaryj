# Rollback — 15 December 2026

Restored the original v0.1 visual and functional baseline at user request. The v0.2 redesign remains in Git history. Cache version advanced to avoid serving the retired shell. Temporary preview hosting remains unverified.

# Majlis public preview v0.1
A static, zero-dependency mobile-first Islamic events discovery app. The `majlis-preview` branch is isolated from Madaryj's main branch; only the `majlis/` directory belongs to this preview. No existing production files were modified.

## Host
Publish the contents of this directory (not the entire repository) with a static HTTPS host, for example Cloudflare Pages or Netlify. No build command or environment variables are needed. Use `majlis` as the publish directory if deploying from this branch. For an independent repository, copy only this directory's contents.

Local run: from this directory, `python3 -m http.server 8080`. Open http://localhost:8080/index.html. On iPhone with a deployed HTTPS URL, open Safari, Share, Add to Home Screen. Offline shell is supported by the service worker on hosts that support it; third-party HTML previews may not support installation or offline caching.

## Scope
32 seed listings from the 12 December 2026 conversation and earlier research. The links, dates and access arrangements have not been independently rechecked for this build. The user must verify with organisers. Some month-only and undated leads are included deliberately. Tour windows are not exact daily schedules. All map positions are schematic. No accounts, analytics, payments, live crawler, server or automated notifications. Preferences, saved items and followed speakers are stored locally in the browser.

## Future data ingestion
Replace the embedded DATA array in index.html with a validated JSON catalogue fetched from a separate file. Record source URL, last seen, date precision, event occurrence segments, verification state, audience evidence, speaker IDs and cancellation status. Use separate event-, organiser- and scholar-led collectors, with a review queue and deduplication. Never publish private or unverified data as confirmed. Keep source updates independent of UI deployments.

## Smoke tests
Open each of the six tabs; filter by Maqraʾ, search Muslim, open a result, save and reload, check saved list, follow a scholar and reload, change interests and night mode, compare December date windows and export an ICS file. Check at narrow phone and desktop widths. Full device and browser tests not yet performed.
