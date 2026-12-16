# Majlis Pages settings for owner review

Prepared for a new static Pages project in the owner's Cloudflare account. Apply after release approval. Project creation can trigger a first deployment.

| Setting | Value |
| --- | --- |
| New project name (subject to availability) | majlis-uk |
| Git repository | 9t25v4cn6n-lang/Madaryj |
| Production branch for this pilot | majlis-pilot-dec16 |
| Preview branches | None |
| Automatic production deployments | Disabled during review |
| Build watch include paths | majlis/* |
| Root directory | majlis |
| Framework | None |
| Build command | mkdir -p dist && cp index.html icon.svg manifest.webmanifest sw.js dist/ |
| Output directory relative to root | dist |
| Environment variables, bindings, custom domains | None |

Use the existing repository grant only. The four-file build excludes the repository, review material and README from the public assets. On approval record the exact commit and URL from the new project's deployment detail, compare the served HTML and service worker with the reviewed commit, and test Save, reload, source links and calendar export at phone width. Check Safari on a physical phone separately.

Saved IDs and preferences use localStorage on the site's origin. A new Pages hostname starts with its own storage. Existing saves on the temporary preview remain there. An already downloaded calendar file cannot be corrected by updating Majlis.
