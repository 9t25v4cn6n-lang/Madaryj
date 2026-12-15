# Majlis v0.2 — redesign tranche (15 December 2026)

## Release decisions
- What’s On is the default event-first landing screen: Soon, This weekend, New (catalogue additions, not announcement dates), UK/home-city filter, exceptional-event cards and collections.
- Explore remains unrestricted search with category/city/date filters. It creates persistent upcoming-event alerts from keyword/category/city criteria, independent of transient date and saved-only filters.
- My Feed has For you, Following, People and Alerts. Scholar follows generate speaker subscriptions. Alerts show existing and new matches, support pause/resume/edit/delete and read state. The header bell opens Alerts.
- Full-screen architectural entry replaces the previous large home hero. Enter skips for the browser session; permanent skip is localStorage-backed; replay and re-enable available in Saved. Theme toggle is present in both entry and persistent app header.
- Neutral porcelain light canvas and deep ink dark canvas; saturated collection/poster colours retained.
- Leaflet 1.9.4 loads on demand using OpenStreetMap tiles with attribution. Pins are city centres, not venues. City list and external OSM link remain usable when tiles/library are unavailable. Public tile-service policy applies; use an appropriate tile provider before material scaling.
- Original 32 entries preserved byte-for-byte; each maps to the common seed import date. Per-entry added date supported for future catalogue ingest. No fresh claims about announcements, availability, or event dates.
- No backend, tracking, background push, or automatic source collection. Existing local storage is preserved. Alerts are matched on app opening/render against the catalogue; they cannot notify users while closed.

## Workstreams and acceptance
1. UX architecture: distinct entry, discovery, search, and personal subscription flows; reviewed Eventbrite, Meetup and Bandsintown product patterns.
2. Visual: neutral background, existing rich card colours, layered arch illustration, accessible global theme toggle, responsive entry.
3. Implementation: retain catalogue, detail, calendar and saved logic; isolate v0.2 feature layer; retire schematic and original giant hero.
4. QA: JavaScript syntax check, all six views render in DOM stand-in; Arabic/transliterated search; rule matching, pause, read state; permanent entry skip, theme persistence, create alert from search, follow, calendar overlaps, weekend dates and exact catalogue preservation verified. Map integration checked with simulated Leaflet calls, eight city markers and real tile URL/attribution. PWA manifest and service-worker cache updated.
5. Release: isolated majlis-preview branch only. No changes to main or Scholar. Full real-browser screenshots, live tile rendering, iPhone installation, permanent Cloudflare Pages deployment and scheduled ingestion remain acceptance blockers. The runtime could not resolve the GitHub raw host for browser testing.

## References
https://www.eventbrite.co.uk/consumer/eventbrite-app/
https://help.meetup.com/hc/en-us/articles/39235072484109-Finding-an-event
https://apps.apple.com/gb/app/bandsintown-concerts/id471394851
https://leafletjs.com/examples-v1/quick-start/
https://operations.osmfoundation.org/policies/tiles/

## Original v0.1 hosting instructions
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
