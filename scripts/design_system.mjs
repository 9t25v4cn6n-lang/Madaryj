const THEME_NAMES = ["archive", "folio", "manuscript"];
const COLOR_KEYS = [
  "canvas", "surface", "raised", "inset", "ink", "inkSoft", "muted",
  "accent", "accentStrong", "onAccent", "reference", "onReference",
  "success", "onSuccess", "danger", "onDanger", "focus",
];

export function validateDesignSettings(settings) {
  if (settings?.schemaVersion !== 3) throw new Error("Unsupported design-settings schema.");
  const errors = [];
  const number = (path, minimum, maximum) => {
    const value = get(settings, path);
    if (!Number.isFinite(value) || value < minimum || value > maximum) {
      errors.push(`${path} must be between ${minimum} and ${maximum}.`);
    }
  };
  const text = (path) => {
    if (typeof get(settings, path) !== "string" || !get(settings, path).trim()) errors.push(`${path} is required.`);
  };
  const colour = (path) => {
    if (!/^#[0-9a-f]{6}$/i.test(get(settings, path) || "")) errors.push(`${path} must be a six-digit hex colour.`);
  };

  text("typography.families.arabic");
  text("typography.families.interface");
  number("typography.readingAdjustment.small", -6, 0);
  number("typography.readingAdjustment.large", 0, 10);

  const typographyRanges = {
    "desktop.heroTitle": [42, 140], "desktop.heroBody": [13, 30],
    "desktop.sectionHeading": [26, 72], "desktop.pageHeading": [32, 88],
    "desktop.cardHeading": [17, 34], "desktop.featuredCardHeading": [21, 46],
    "desktop.profileHeading": [16, 34], "desktop.body": [11, 24],
    "desktop.brandTitle": [18, 34], "desktop.metricValue": [14, 30],
    "desktop.resultTitle": [26, 60], "desktop.dialogTitle": [22, 48],
    "desktop.questionEnglish": [24, 56], "desktop.questionSubjectArabic": [26, 68],
    "desktop.questionArabic": [26, 60], "desktop.answerArabic": [20, 44],
    "desktop.narratorCard": [14, 28], "desktop.feedbackHeading": [18, 36],
    "desktop.feedbackBody": [12, 26], "desktop.slideHeading": [16, 34],
    "desktop.slideTab": [10, 22], "desktop.interface": [10, 20], "desktop.caption": [9, 18],
    "mobile.heroTitle": [38, 88], "mobile.heroBody": [13, 24],
    "mobile.sectionHeading": [26, 52], "mobile.pageHeading": [30, 58],
    "mobile.cardHeading": [17, 30], "mobile.featuredCardHeading": [20, 36],
    "mobile.profileHeading": [16, 30], "mobile.body": [11, 22],
    "mobile.brandTitle": [18, 32], "mobile.metricValue": [14, 26],
    "mobile.resultTitle": [24, 50], "mobile.dialogTitle": [20, 42],
    "mobile.questionEnglish": [24, 44], "mobile.questionSubjectArabic": [26, 54],
    "mobile.questionArabic": [26, 50], "mobile.answerArabic": [20, 38],
    "mobile.narratorCard": [14, 26],
    "mobile.feedbackHeading": [17, 32], "mobile.feedbackBody": [12, 24],
    "mobile.slideHeading": [16, 30],
    "mobile.slideTab": [10, 20], "mobile.interface": [10, 18], "mobile.caption": [9, 16],
  };
  for (const [key, range] of Object.entries(typographyRanges)) number(`typography.${key}`, ...range);

  number("layout.contentMax", 900, 1800);
  number("layout.quizMax", 760, 1500);
  number("layout.desktopGutter", 12, 80);
  number("layout.mobileGutter", 8, 28);
  number("layout.sectionGapDesktop", 40, 150);
  number("layout.sectionGapMobile", 32, 100);
  number("layout.touchTarget", 44, 64);
  number("layout.controlRadius", 0, 20);
  number("layout.cardRadius", 0, 32);
  number("layout.panelRadius", 0, 48);
  number("layout.motionScale", 0, 2);
  if (settings.layout.quizMax > settings.layout.contentMax) {
    errors.push("layout.quizMax cannot exceed layout.contentMax.");
  }

  for (const theme of THEME_NAMES) {
    for (const key of COLOR_KEYS) colour(`themes.${theme}.${key}`);
  }
  if (errors.length) throw new Error(`Invalid design settings:\n- ${errors.join("\n- ")}`);
  return settings;
}

export function generateDesignTokens(settings) {
  validateDesignSettings(settings);
  const desktop = settings.typography.desktop;
  const mobile = settings.typography.mobile;
  const layout = settings.layout;
  const themeVariables = THEME_NAMES.map((theme) => {
    const values = settings.themes[theme];
    return COLOR_KEYS.map((key) => `--theme-${theme}-${kebab(key)}:${values[key]}`).join(";");
  }).join(";");
  const themeRules = THEME_NAMES.map((theme) => {
    const light = theme === "folio" ? "light" : "dark";
    return `html[data-theme="${theme}"]{color-scheme:${light};${COLOR_KEYS.map((key) => `--ds-${kebab(key)}:var(--theme-${theme}-${kebab(key)})`).join(";")};--ds-rule:color-mix(in srgb,var(--ds-ink) 12%,transparent);--ds-rule-strong:color-mix(in srgb,var(--ds-reference) 36%,var(--ds-ink) 8%);--ds-accent-soft:color-mix(in srgb,var(--ds-accent) 13%,transparent);--ds-reference-soft:color-mix(in srgb,var(--ds-reference) 13%,transparent);--ds-grid:color-mix(in srgb,var(--ds-ink) 4%,transparent);--ds-shadow:color-mix(in srgb,var(--ds-canvas) 34%,transparent)}`;
  }).join("\n");

  return `:root{
  --serif:${settings.typography.families.arabic};
  --sans:${settings.typography.families.interface};
  --reading-step:0px;
  --reading-small:${settings.typography.readingAdjustment.small}px;
  --reading-large:${settings.typography.readingAdjustment.large}px;
  --type-hero-title-desktop:${desktop.heroTitle}px;
  --type-hero-body-desktop:${desktop.heroBody}px;
  --type-section-heading-desktop:${desktop.sectionHeading}px;
  --type-page-heading-desktop:${desktop.pageHeading}px;
  --type-card-heading-desktop:${desktop.cardHeading}px;
  --type-featured-card-heading-desktop:${desktop.featuredCardHeading}px;
  --type-profile-heading-desktop:${desktop.profileHeading}px;
  --type-body-desktop:${desktop.body}px;
  --type-brand-title-desktop:${desktop.brandTitle}px;
  --type-metric-value-desktop:${desktop.metricValue}px;
  --type-result-title-desktop:${desktop.resultTitle}px;
  --type-dialog-title-desktop:${desktop.dialogTitle}px;
  --type-question-desktop-en:${desktop.questionEnglish}px;
  --type-question-subject-desktop-ar:${desktop.questionSubjectArabic}px;
  --type-question-desktop-ar:${desktop.questionArabic}px;
  --type-answer-desktop-ar:${desktop.answerArabic}px;
  --type-narrator-desktop:${desktop.narratorCard}px;
  --type-feedback-heading-desktop:${desktop.feedbackHeading}px;
  --type-feedback-body-desktop:${desktop.feedbackBody}px;
  --type-slide-heading-desktop:${desktop.slideHeading}px;
  --type-slide-tab-desktop:${desktop.slideTab}px;
  --type-interface-desktop:${desktop.interface}px;
  --type-caption-desktop:${desktop.caption}px;
  --type-hero-title-mobile:${mobile.heroTitle}px;
  --type-hero-body-mobile:${mobile.heroBody}px;
  --type-section-heading-mobile:${mobile.sectionHeading}px;
  --type-page-heading-mobile:${mobile.pageHeading}px;
  --type-card-heading-mobile:${mobile.cardHeading}px;
  --type-featured-card-heading-mobile:${mobile.featuredCardHeading}px;
  --type-profile-heading-mobile:${mobile.profileHeading}px;
  --type-body-mobile:${mobile.body}px;
  --type-brand-title-mobile:${mobile.brandTitle}px;
  --type-metric-value-mobile:${mobile.metricValue}px;
  --type-result-title-mobile:${mobile.resultTitle}px;
  --type-dialog-title-mobile:${mobile.dialogTitle}px;
  --type-question-mobile-en:${mobile.questionEnglish}px;
  --type-question-subject-mobile-ar:${mobile.questionSubjectArabic}px;
  --type-question-mobile-ar:${mobile.questionArabic}px;
  --type-answer-mobile-ar:${mobile.answerArabic}px;
  --type-narrator-mobile:${mobile.narratorCard}px;
  --type-feedback-heading-mobile:${mobile.feedbackHeading}px;
  --type-feedback-body-mobile:${mobile.feedbackBody}px;
  --type-slide-heading-mobile:${mobile.slideHeading}px;
  --type-slide-tab-mobile:${mobile.slideTab}px;
  --type-interface-mobile:${mobile.interface}px;
  --type-caption-mobile:${mobile.caption}px;
  --layout-content-max:${layout.contentMax}px;
  --layout-quiz-max:${layout.quizMax}px;
  --layout-gutter:${layout.desktopGutter}px;
  --layout-gutter-mobile:${layout.mobileGutter}px;
  --layout-section-gap:${layout.sectionGapDesktop}px;
  --layout-section-gap-mobile:${layout.sectionGapMobile}px;
  --layout-touch-target:${layout.touchTarget}px;
  --radius-control:${layout.controlRadius}px;
  --radius-card:${layout.cardRadius}px;
  --radius-panel:${layout.panelRadius}px;
  --motion-scale:${layout.motionScale};
  --motion-enter:${(0.55 * layout.motionScale).toFixed(2)}s;
  --motion-fast:${(0.2 * layout.motionScale).toFixed(2)}s;
  --motion-slow:${(0.45 * layout.motionScale).toFixed(2)}s;
  ${themeVariables};
  --night:#06100e;--night-2:#0a1815;--forest:#143f35;--forest-2:#1b5f4d;--forest-3:#42b989;
  --cream:#071310;--paper:rgba(13,31,26,.78);--paper-2:#132b25;--ink:#f2f6ee;--muted:#9aafa7;
  --gold:#f2c46e;--gold-soft:#f7d895;--aqua:#74efc0;--line:rgba(213,244,229,.12);
  --success:#43d399;--success-bg:rgba(35,129,94,.2);--danger:#ff897e;--danger-bg:rgba(161,57,50,.19);
  --shadow:0 32px 100px rgba(0,0,0,.4);--glass:linear-gradient(145deg,rgba(255,255,255,.105),rgba(255,255,255,.025));
}
${themeRules}
html[data-theme]{--night:var(--ds-canvas);--night-2:var(--ds-surface);--forest:var(--ds-accent-strong);--forest-2:var(--ds-accent);--forest-3:var(--ds-accent);--cream:var(--ds-surface);--paper:var(--ds-surface);--paper-2:var(--ds-raised);--ink:var(--ds-ink);--muted:var(--ds-muted);--gold:var(--ds-reference);--gold-soft:var(--ds-reference);--aqua:var(--ds-accent);--line:var(--ds-rule);--success:var(--ds-success);--danger:var(--ds-danger);--shadow:0 24px 70px var(--ds-shadow);--glass:var(--ds-surface)}
`;
}

function get(object, path) {
  return path.split(".").reduce((value, key) => value?.[key], object);
}

function kebab(value) {
  return value.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
}
