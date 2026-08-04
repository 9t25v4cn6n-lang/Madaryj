# Madarij presentation settings

`design-settings.json` is the single source of truth for user-adjustable presentation values. The generated HTML files must not be edited directly.

Schema version 3 deliberately uses one explicit pixel size for each desktop text role and one explicit pixel size for each phone text role. There is no editable minimum/maximum or viewport-clamp logic: changing a value changes that role immediately at its breakpoint.

The normal way to change these settings is the Design Studio, opened by adding `?design=1` before the page hash, for example:

```text
index.html?design=1#home
```

The editor docks to the right of the desktop viewport so the application reflows into the remaining preview canvas, and it has a labelled Collapse control for viewing the full-width site. When a typography setting changes, every affected visible item is temporarily outlined. If the relevant item is not on the current preview, the editor tells the user to open Quiz, Feedback, or Phone preview. The editor also supports undo, resetting, importing, exporting, and direct file saving in browsers that implement the File System Access API. Exported settings use the same schema as `design-settings.json`.

## Contracts

- Themes change semantic colour values, never layout geometry.
- Arabic and English learning typography have independent optical sizes.
- In the English question view, the English wording and embedded Arabic narrator name are separate editable roles.
- Answer choices use one Arabic role in both interface languages because every answer value is Arabic source data; there is no misleading English-answer control.
- Desktop and mobile learning typography have independent settings.
- Full-width page bands own backgrounds; bounded content frames own readable width and gutters.
- Component containers fill their content frame; only their internal grid changes at responsive breakpoints.
- All narrator-card facts use the same role size at a given viewport.
- Every content-bearing text selector maps to an editable role. Fixed sizes are reserved for non-text decoration such as icons, the hero monogram and the large question-number watermark; the Design Studio's own editor chrome is deliberately independent of the preview settings.
- Settings are validated by the build and by the Design Studio before application.
- Unique implementation details may remain local to a component. Repeated, user-adjustable, or system-defining values must reference design tokens.

## Output

`npm run site:build` validates the configuration, generates CSS custom properties, combines the readable presentation sources, and writes both `site/index.html` and `site/madarij-offline.html`.
