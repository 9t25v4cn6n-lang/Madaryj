# Narrator card — measured production component

This folder is now the visual source consumed by `scripts/build_quiz_site.mjs`.
The site embeds this renderer and stylesheet inside an open Shadow DOM, then
feeds it a deterministic adapter built from `madarij-narrator-cards/v1`.
`narrator-data.js` remains demonstration data only.

## Use
Serve the folder over HTTP (ES modules do not load reliably from `file://`):

```bash
python3 -m http.server 8000 --directory narrator-card-exact-v2
```

Open `http://localhost:8000/`.

## Data integration
Replace the object in `narrator-data.js`, or import `renderNarratorCard()` and pass an equivalent object from the application.

The layout is narrator-independent. Dynamic fields include:
- name and kunya
- status
- death dates
- tabaqah
- grading marker and label
- map image or map pins
- origin and primary association
- teacher/student nodes
- memorable fact
- timeline labels and range

## Map modes
- `geography.mode: "image"`: closest to the approved mock-up. Supply a map image rendered from source locations.
- `geography.mode: "pins"`: draws HTML pins using the percentage coordinates in `geography.pins`.

`assets/map-placeholder.png` contains the approved Medina–Damascus example and
must not be reused for unrelated narrators. `assets/map-neutral-v1.png` is the
overlay-free basemap for data-driven pins. Do not add a route unless a source
establishes order.

## Comparison mode
Open `?compare=1` to overlay the approved reference using difference blending. This is retained for precise visual correction and should be disabled in production.
