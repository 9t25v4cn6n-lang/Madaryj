# External narrator-card reference

Place the supplied narrator-card HTML package in this directory for compatibility review.

Expected structure:

```text
index.html
styles.css        # when not embedded in index.html
script.js         # when required
assets/           # fonts, icons, images, and other local dependencies
```

Keep this reference version unchanged. Production integration belongs in
`templates/quiz-site.html` and `design/site.css` after the placeholder contract,
dependencies, responsiveness, and visual fidelity have been reviewed.

Do not place generated site output here.
