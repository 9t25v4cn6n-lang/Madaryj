# Madarij design system

## Product character

Madarij is a scholarly learning index, not a dashboard. The interface should feel calm, exact and editorial: paper, ink, rules, folio numbers and disciplined spacing. Ornament frames knowledge but never competes with it.

The system deliberately avoids generic SaaS signals: nested glass cards, neon glow, excessive pills, bouncing hover states, arbitrary radii and tiny metadata paired with oversized headings.

## Design-council record

**CEO:** We are not selling analytics software. The first impression should be a beautifully maintained scholarly index that makes a difficult subject feel approachable.

**Designer:** Then hierarchy comes from typography, rules and whitespace. We should stop putting every sentence in its own glowing container.

**Pedantic learner:** “Scholarly” cannot mean decorative beige. I need to find the question, answer, narrator facts and next action without deciphering the design.

**Designer:** Agreed. We borrow the structure of an index, not simulated historical distress. One flourish per screen; everything else helps comprehension.

**CTO:** This must be one component system. A theme may change semantic colour tokens and atmosphere, but never markup, spacing, information order or correctness semantics.

**Engineer:** The present debt is literal colour and radius values inside components. Components will consume semantic roles; each theme will be a single `data-theme` token block.

**CEO:** Can the dark brand character survive a paper theme?

**Designer:** Yes. The seal, folio numbering, Arabic display face and restrained saffron accent remain constant. Colour changes; identity does not.

**Pedantic learner:** Arabic must not look like a decorative insertion into English UI, narrator facts must share one size, and essential labels cannot depend on hover.

**Engineer:** Arabic is the optical baseline, facts use one semantic type role, touch targets remain at least 44px, and reading size stays independent of theme.

**CTO:** Ship three palettes only after the same interaction and contrast checks pass in each. No theme-specific component fixes.

## Non-negotiable rules

1. One dominant learning idea per viewport.
2. Arabic learning content is primary; English UI copy is supporting context.
3. Equivalent semantic roles must look optically equal even when their numeric font sizes differ.
4. All visible narrator-card text shares one size. Placement, weight and colour—not scale—create structure.
5. Essential meaning is visible. Tooltips may add explanation but never supply the only label.
6. Success, error and selection use text or shape as well as colour.
7. Theme changes never alter geometry, density, status meanings or evidence highlights.
8. Controls have a minimum 44px touch target and a visible focus ring.
9. Motion is restrained and disabled with `prefers-reduced-motion`.
10. The site remains fully generated from the template and deterministic database.

## Semantic tokens

Components consume these roles rather than theme-specific colour names:

- `--ds-canvas`: page background.
- `--ds-surface`: primary editorial field.
- `--ds-raised`: raised or selected field.
- `--ds-inset`: quiet evidence and secondary field.
- `--ds-ink`: primary text.
- `--ds-ink-soft`: supporting text.
- `--ds-muted`: metadata.
- `--ds-rule`: normal dividing rule.
- `--ds-rule-strong`: active or structural rule.
- `--ds-accent`: action, focus and selected state.
- `--ds-accent-soft`: selected background.
- `--ds-reference`: dates, folio numbers and precious reference detail.
- `--ds-success`: correct and verified.
- `--ds-danger`: incorrect only.
- `--ds-focus`: keyboard focus.

The editable token values are owned by `design/design-settings.json`, validated by `scripts/design_system.mjs`, and generated into both HTML deliverables. `design/site.css` contains component composition; it must reference these generated roles for repeated or user-adjustable values. `?design=1` opens the built-in Design Studio over the real application, so visual changes are tested against actual quiz states rather than a separate mock-up.

## Themes

### Archive

Deep ink-green surfaces, warm paper text, celadon action and saffron reference details. This is the default and the closest expression of the brand’s original character.

### Folio

Warm paper canvas, dark ink, lapis action and brass reference detail. It is a clean reading mode, not faux parchment.

### Manuscript Night

Charcoal paper, pale ink, cool lapis and warm saffron. It provides a neutral dark alternative without returning to green glass UI.

Themes are persisted as `settings.theme` and applied through `html[data-theme]`. Reading size is a separate preference.

## Typography

- Arabic learning content and narrator values: Naskh-family display face.
- English learning prompts and editorial section titles: literary serif where appropriate.
- Navigation, controls and metadata: neutral sans.
- The Arabic narrator name embedded in an English question has its own explicit optical size instead of a hidden multiplier.
- Answer values use one Arabic size in both interface languages because the stored answer values are Arabic source text.
- Narrator-card role, death, grading, name, location and kunya all use the same semantic size.

## Spacing and shape

- Base spacing unit: 4px.
- Working scale: 4, 8, 12, 16, 24, 32, 48 and 64px.
- Component radii: 4px for rows and tabs, 12px for grouped records, 20px for major compositions.
- Circles are reserved for the seal and compact utility controls.
- Shadows are reserved for truly raised elements; rules and material contrast define most hierarchy.
- Full-width page bands and bounded, aligned content frames are stable structural layers. Individual components stretch to their frame and own only their internal responsive layout.

## Component rules

### Entry

An editorial title page with one dominant action, one secondary action and one decorative seal/orbit. Trust metrics read as a ruled strip, not three dashboard widgets.

### Question

Prompt and answers form one ruled composition. Answer choices are indexed rows with subtle selected states, not floating rounded cards. The folio/question number is the single decorative flourish.

### Narrator record

One semantic boundary with internal rules. Facts share a single size. Labels remain visible or are conveyed by stable layout plus accessible text; no fact depends solely on hover.

### Appearances and slides

Appearance tabs are quiet indexed references. The active slide is visibly selected. Slide evidence remains subordinate to the learning result; relationship legends remain because they distinguish two people.

### Actions

Primary actions use the accent or reference colour with high-contrast text. Secondary actions use rules and transparent surfaces. Hover changes colour or rule weight without bouncing.

## Accessibility and validation

- WCAG AA contrast for text and controls in every theme.
- Keyboard-visible `3px` focus treatment.
- Correct `lang` and `dir` on Arabic values and mixed-language subjects.
- Zero horizontal overflow at 390px.
- Theme and reading-size preferences persist independently.
- Browser QA must exercise every theme in Arabic and English and confirm that data, question strings and component geometry do not change across themes.
