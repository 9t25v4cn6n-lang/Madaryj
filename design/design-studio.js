(() => {
  const params = new URLSearchParams(location.search);
  const mode = params.get("design");
  if (mode !== "1" && mode !== "preview") return;

  const defaults = JSON.parse(document.getElementById("designConfig").textContent);
  const storageKey = "madarij-design-draft-v3";
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const get = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
  const set = (object, path, value) => {
    const keys = path.split(".");
    const final = keys.pop();
    const parent = keys.reduce((value, key) => value[key], object);
    parent[final] = value;
  };
  const numberField = (path, label, min, max, step = 1) => ({ path, label, min, max, step, type: "number" });
  const GROUPS = [
    { title: "Font families", description: "Changing a family highlights the visible text that uses it.", fields: [
      { path: "typography.families.arabic", label: "Arabic and narrator font", type: "select", options: [
        [defaults.typography.families.arabic, "Current Arabic stack"],
        ['"Noto Naskh Arabic", "Geeza Pro", serif', "Noto Naskh Arabic"],
        ['"Geeza Pro", "Traditional Arabic", serif', "Geeza Pro"],
        ['"Traditional Arabic", "Noto Naskh Arabic", serif', "Traditional Arabic"],
      ] },
      { path: "typography.families.interface", label: "Interface font", type: "select", options: [
        [defaults.typography.families.interface, "Current interface stack"],
        ['"SF Arabic", "Segoe UI", Tahoma, Arial, sans-serif', "SF Arabic"],
        ['"Noto Sans Arabic", "Segoe UI", Arial, sans-serif', "Noto Sans Arabic"],
        ['"Segoe UI", Tahoma, Arial, sans-serif', "Segoe UI"],
      ] },
    ] },
    { title: "Desktop · quiz and feedback", description: "Question wording and its embedded Arabic name are separate. Answer values are Arabic source text in both interface languages.", fields: [
      numberField("typography.desktop.questionEnglish", "Question wording · English", 24, 56),
      numberField("typography.desktop.questionSubjectArabic", "Narrator name inside English question · Arabic", 26, 68),
      numberField("typography.desktop.questionArabic", "Full question · Arabic interface", 26, 60),
      numberField("typography.desktop.answerArabic", "Answer choices · Arabic (both languages)", 20, 44),
      numberField("typography.desktop.narratorCard", "Narrator card · all six values", 14, 28),
      numberField("typography.desktop.feedbackHeading", "Feedback result heading", 18, 36),
      numberField("typography.desktop.feedbackBody", "Feedback explanation", 12, 26),
      numberField("typography.desktop.slideHeading", "Appearances / slide heading", 16, 34),
      numberField("typography.desktop.slideTab", "Appearance-tab text", 10, 22),
    ] },
    { title: "Desktop · pages and interface", description: "The remaining content roles. Decorative symbols and the giant question-number watermark are intentionally fixed.", fields: [
      numberField("typography.desktop.heroTitle", "Home title", 42, 140),
      numberField("typography.desktop.heroBody", "Home description", 13, 30),
      numberField("typography.desktop.sectionHeading", "Home section heading", 26, 72),
      numberField("typography.desktop.pageHeading", "Directory / About heading", 32, 88),
      numberField("typography.desktop.cardHeading", "Card heading", 17, 34),
      numberField("typography.desktop.featuredCardHeading", "Featured-card heading", 21, 46),
      numberField("typography.desktop.profileHeading", "Narrator-directory name", 16, 34),
      numberField("typography.desktop.body", "Body text", 11, 24),
      numberField("typography.desktop.brandTitle", "Madarij brand title", 18, 34),
      numberField("typography.desktop.metricValue", "Counters and score values", 14, 30),
      numberField("typography.desktop.resultTitle", "Results heading", 26, 60),
      numberField("typography.desktop.dialogTitle", "Narrator-dialog title", 22, 48),
      numberField("typography.desktop.interface", "Interface text", 10, 20),
      numberField("typography.desktop.caption", "Captions", 9, 18),
    ] },
    { title: "Phone · quiz and feedback", description: "These apply at phone width. Use Phone preview to see and highlight them live.", fields: [
      numberField("typography.mobile.questionEnglish", "Question wording · English", 24, 44),
      numberField("typography.mobile.questionSubjectArabic", "Narrator name inside English question · Arabic", 26, 54),
      numberField("typography.mobile.questionArabic", "Full question · Arabic interface", 26, 50),
      numberField("typography.mobile.answerArabic", "Answer choices · Arabic (both languages)", 20, 38),
      numberField("typography.mobile.narratorCard", "Narrator card · all six values", 14, 26),
      numberField("typography.mobile.feedbackHeading", "Feedback result heading", 17, 32),
      numberField("typography.mobile.feedbackBody", "Feedback explanation", 12, 24),
      numberField("typography.mobile.slideHeading", "Appearances / slide heading", 16, 30),
      numberField("typography.mobile.slideTab", "Appearance-tab text", 10, 20),
    ] },
    { title: "Phone · pages and interface", description: "Phone equivalents of the page and interface roles.", fields: [
      numberField("typography.mobile.heroTitle", "Home title", 38, 88),
      numberField("typography.mobile.heroBody", "Home description", 13, 24),
      numberField("typography.mobile.sectionHeading", "Section heading", 26, 52),
      numberField("typography.mobile.pageHeading", "Page heading", 30, 58),
      numberField("typography.mobile.cardHeading", "Card heading", 17, 30),
      numberField("typography.mobile.featuredCardHeading", "Featured-card heading", 20, 36),
      numberField("typography.mobile.profileHeading", "Narrator-directory name", 16, 30),
      numberField("typography.mobile.body", "Body text", 11, 22),
      numberField("typography.mobile.brandTitle", "Madarij brand title", 18, 32),
      numberField("typography.mobile.metricValue", "Counters and score values", 14, 26),
      numberField("typography.mobile.resultTitle", "Results heading", 24, 50),
      numberField("typography.mobile.dialogTitle", "Narrator-dialog title", 20, 42),
      numberField("typography.mobile.interface", "Interface text", 10, 18),
      numberField("typography.mobile.caption", "Captions", 9, 16),
    ] },
    { title: "Reading-size button", fields: [
      numberField("typography.readingAdjustment.small", "Small adjustment", -6, 0),
      numberField("typography.readingAdjustment.large", "Large adjustment", 0, 10),
    ] },
    { title: "Layout and shape", fields: [
      numberField("layout.contentMax", "Maximum content width", 900, 1800, 10),
      numberField("layout.quizMax", "Maximum quiz width", 760, 1500, 10),
      numberField("layout.desktopGutter", "Desktop page gutter", 12, 80),
      numberField("layout.mobileGutter", "Phone page gutter", 8, 28),
      numberField("layout.sectionGapDesktop", "Desktop section spacing", 40, 150),
      numberField("layout.sectionGapMobile", "Phone section spacing", 32, 100),
      numberField("layout.touchTarget", "Minimum control size", 44, 64),
      numberField("layout.controlRadius", "Control corners", 0, 20),
      numberField("layout.cardRadius", "Card corners", 0, 32),
      numberField("layout.panelRadius", "Panel corners", 0, 48),
      numberField("layout.motionScale", "Motion level", 0, 2, .1),
    ] },
  ];
  const THEME_FIELDS = [
    ["canvas", "Page canvas"], ["surface", "Primary surface"], ["raised", "Raised surface"],
    ["inset", "Inset surface"], ["ink", "Main text"], ["inkSoft", "Supporting text"],
    ["muted", "Muted text"], ["accent", "Accent"], ["accentStrong", "Strong accent"],
    ["onAccent", "Text on accent"], ["reference", "Reference colour"],
    ["onReference", "Text on reference"], ["success", "Correct"],
    ["onSuccess", "Text on correct"], ["danger", "Incorrect"],
    ["onDanger", "Text on incorrect"], ["focus", "Keyboard focus"],
  ];
  const THEME_LABELS = { archive: "Archive", folio: "Folio", manuscript: "Manuscript Night" };
  const allFields = GROUPS.flatMap((group) => group.fields);
  let selectedTheme = document.documentElement.dataset.theme || "archive";
  let history = [];
  let state = loadDraft();

  const launch = document.getElementById("designStudioLaunch");
  const panel = document.getElementById("designStudio");
  const sections = document.getElementById("designStudioSections");
  const status = document.getElementById("designStudioStatus");
  const targetStatus = document.getElementById("designTargetStatus");
  const undo = document.getElementById("designUndo");
  const saveButton = document.getElementById("designSave");
  const exportButton = document.getElementById("designExport");
  const override = document.createElement("style");
  let highlightTimer;
  override.id = "designOverrides";
  document.head.append(override);

  applyState();
  if (mode === "preview") return;
  launch.hidden = false;
  panel.hidden = false;
  document.documentElement.dataset.designPanel = "open";
  launch.setAttribute("aria-expanded", "true");
  render();

  launch.addEventListener("click", () => openPanel());
  document.getElementById("designStudioClose").addEventListener("click", closePanel);
  document.getElementById("designUndo").addEventListener("click", undoChange);
  document.getElementById("designReset").addEventListener("click", resetDesign);
  document.getElementById("designExport").addEventListener("click", exportDesign);
  document.getElementById("designImport").addEventListener("click", () => document.getElementById("designImportFile").click());
  document.getElementById("designImportFile").addEventListener("change", importDesign);
  document.getElementById("designSave").addEventListener("click", saveDesignFile);
  document.getElementById("designLanguage").addEventListener("click", () => document.getElementById("languageToggle").click());
  document.getElementById("designPhonePreview").addEventListener("click", openPhonePreview);
  document.querySelectorAll("[data-design-route]").forEach((button) => button.addEventListener("click", () => previewRoute(button.dataset.designRoute)));
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue);
      if (validate(incoming).length) return;
      state = incoming;
      applyState();
      if (mode === "1") render();
    } catch {}
  });

  function render() {
    sections.innerHTML = GROUPS.map((group, index) => `
      <details class="design-group" ${index === 1 ? "open" : ""}>
        <summary>${escape(group.title)}</summary>
        ${group.description ? `<p class="design-group-description">${escape(group.description)}</p>` : ""}
        <div class="design-fields">${group.fields.map(renderField).join("")}</div>
      </details>`).join("") + renderThemes();
    sections.querySelectorAll("[data-design-path]").forEach((input) => {
      input.addEventListener("input", fieldChanged);
      input.addEventListener("change", fieldChanged);
      input.addEventListener("focus", () => describeField(allFields.find((field) => field.path === input.dataset.designPath)));
    });
    sections.querySelectorAll("[data-design-theme]").forEach((button) => button.addEventListener("click", () => {
      selectedTheme = button.dataset.designTheme;
      document.querySelector(`[data-theme-choice="${selectedTheme}"]`)?.click();
      render();
    }));
    syncStatus();
  }

  function renderField(field) {
    const value = get(state, field.path);
    const id = `design-${field.path.replaceAll(".", "-")}`;
    if (field.type === "select") {
      return `<div class="design-field"><label for="${id}">${escape(field.label)}</label><select id="${id}" data-design-path="${field.path}">${field.options.map(([option, label]) => `<option value="${escape(option)}" ${option === value ? "selected" : ""}>${escape(label)}</option>`).join("")}</select></div>`;
    }
    return `<div class="design-field"><label for="${id}">${escape(field.label)}</label><input id="${id}" type="number" value="${value}" min="${field.min}" max="${field.max}" step="${field.step}" data-design-path="${field.path}"><input class="design-range" type="range" value="${value}" min="${field.min}" max="${field.max}" step="${field.step}" data-design-path="${field.path}" aria-label="${escape(field.label)}"></div>`;
  }

  function renderThemes() {
    return `<details class="design-group"><summary>Theme colours</summary><div class="design-fields"><div class="design-theme-select">${Object.keys(THEME_LABELS).map((theme) => `<button type="button" data-design-theme="${theme}" class="${theme === selectedTheme ? "active" : ""}">${THEME_LABELS[theme]}</button>`).join("")}</div>${THEME_FIELDS.map(([key, label]) => {
      const path = `themes.${selectedTheme}.${key}`;
      return `<div class="design-field"><label for="design-${selectedTheme}-${key}">${label}</label><input id="design-${selectedTheme}-${key}" type="color" value="${get(state, path)}" data-design-path="${path}"></div>`;
    }).join("")}</div></details>`;
  }

  function fieldChanged(event) {
    const path = event.currentTarget.dataset.designPath;
    const field = allFields.find((candidate) => candidate.path === path);
    const value = field?.type === "number" ? Number(event.currentTarget.value) : event.currentTarget.value;
    if (Object.is(get(state, path), value)) return;
    const visibleTypeBefore = path.startsWith("typography.") ? captureVisibleType() : null;
    const snapshot = JSON.stringify(state);
    if (history.at(-1) !== snapshot) history.push(snapshot);
    if (history.length > 40) history.shift();
    set(state, path, value);
    persist();
    applyState();
    document.querySelectorAll("[data-design-path]").forEach((control) => {
      if (control.dataset.designPath !== path) return;
      if (control !== event.currentTarget) control.value = value;
    });
    syncStatus();
    if (visibleTypeBefore) requestAnimationFrame(() => highlightChangedType(visibleTypeBefore, field));
  }

  function captureVisibleType() {
    const snapshot = new Map();
    const candidates = document.querySelectorAll("h1,h2,h3,p,span,strong,small,button,a,label,summary,code");
    for (const element of candidates) {
      if (panel.contains(element) || !element.getClientRects().length || !element.textContent.trim()) continue;
      const style = getComputedStyle(element);
      snapshot.set(element, `${style.fontSize}|${style.fontFamily}`);
    }
    return snapshot;
  }

  function highlightChangedType(before, field) {
    clearTypeHighlight();
    const changed = [];
    for (const [element, previous] of before) {
      if (!element.isConnected || !element.getClientRects().length) continue;
      const style = getComputedStyle(element);
      if (`${style.fontSize}|${style.fontFamily}` !== previous) changed.push(element);
    }
    changed.forEach((element) => element.classList.add("design-target-highlight"));
    if (changed.length) {
      targetStatus.classList.add("active");
      targetStatus.textContent = `${field?.label || "Typography"}: ${changed.length} visible ${changed.length === 1 ? "item" : "items"} highlighted.`;
      highlightTimer = setTimeout(() => {
        changed.forEach((element) => element.classList.remove("design-target-highlight"));
        targetStatus.classList.remove("active");
      }, 2200);
    } else {
      targetStatus.classList.remove("active");
      targetStatus.textContent = noVisibleTargetMessage(field);
    }
  }

  function clearTypeHighlight() {
    clearTimeout(highlightTimer);
    document.querySelectorAll(".design-target-highlight").forEach((element) => element.classList.remove("design-target-highlight"));
  }

  function describeField(field) {
    if (!field?.path.startsWith("typography.")) return;
    targetStatus.classList.remove("active");
    if (field.path.includes(".mobile.") && innerWidth > 560) {
      targetStatus.textContent = `${field.label}: this is a phone setting. Open Phone preview to see it.`;
    } else if (/question|answer|narratorCard|feedback|slide/i.test(field.path) && document.getElementById("quizView").classList.contains("hidden")) {
      targetStatus.textContent = `${field.label}: open Quiz or Feedback above to see this text.`;
    } else {
      targetStatus.textContent = `${field.label}: adjust it and every affected visible item will be outlined.`;
    }
  }

  function noVisibleTargetMessage(field) {
    if (field?.path.includes(".mobile.") && innerWidth > 560) return `${field.label}: this only appears in Phone preview.`;
    if (/question|answer|narratorCard|feedback|slide/i.test(field?.path || "") && document.getElementById("quizView").classList.contains("hidden")) {
      return `${field.label}: open Quiz or Feedback above to see this text.`;
    }
    return `${field?.label || "This setting"}: no affected text is visible in the current preview.`;
  }

  function applyState() {
    override.textContent = designVariables(state);
  }

  function designVariables(value) {
    const desktop = value.typography.desktop;
    const mobile = value.typography.mobile;
    const layout = value.layout;
    const variables = [
      ["serif", value.typography.families.arabic], ["sans", value.typography.families.interface],
      ["reading-small", `${value.typography.readingAdjustment.small}px`], ["reading-large", `${value.typography.readingAdjustment.large}px`],
      ["type-hero-title-desktop", `${desktop.heroTitle}px`],
      ["type-hero-body-desktop", `${desktop.heroBody}px`],
      ["type-section-heading-desktop", `${desktop.sectionHeading}px`],
      ["type-page-heading-desktop", `${desktop.pageHeading}px`],
      ["type-card-heading-desktop", `${desktop.cardHeading}px`], ["type-featured-card-heading-desktop", `${desktop.featuredCardHeading}px`],
      ["type-profile-heading-desktop", `${desktop.profileHeading}px`], ["type-body-desktop", `${desktop.body}px`],
      ["type-brand-title-desktop", `${desktop.brandTitle}px`], ["type-metric-value-desktop", `${desktop.metricValue}px`],
      ["type-result-title-desktop", `${desktop.resultTitle}px`], ["type-dialog-title-desktop", `${desktop.dialogTitle}px`],
      ["type-question-desktop-en", `${desktop.questionEnglish}px`],
      ["type-question-subject-desktop-ar", `${desktop.questionSubjectArabic}px`],
      ["type-question-desktop-ar", `${desktop.questionArabic}px`],
      ["type-answer-desktop-ar", `${desktop.answerArabic}px`],
      ["type-narrator-desktop", `${desktop.narratorCard}px`], ["type-feedback-heading-desktop", `${desktop.feedbackHeading}px`],
      ["type-feedback-body-desktop", `${desktop.feedbackBody}px`], ["type-slide-heading-desktop", `${desktop.slideHeading}px`],
      ["type-slide-tab-desktop", `${desktop.slideTab}px`], ["type-interface-desktop", `${desktop.interface}px`],
      ["type-caption-desktop", `${desktop.caption}px`], ["type-hero-title-mobile", `${mobile.heroTitle}px`],
      ["type-hero-body-mobile", `${mobile.heroBody}px`], ["type-section-heading-mobile", `${mobile.sectionHeading}px`],
      ["type-page-heading-mobile", `${mobile.pageHeading}px`], ["type-card-heading-mobile", `${mobile.cardHeading}px`],
      ["type-featured-card-heading-mobile", `${mobile.featuredCardHeading}px`], ["type-profile-heading-mobile", `${mobile.profileHeading}px`],
      ["type-body-mobile", `${mobile.body}px`], ["type-brand-title-mobile", `${mobile.brandTitle}px`],
      ["type-metric-value-mobile", `${mobile.metricValue}px`], ["type-result-title-mobile", `${mobile.resultTitle}px`],
      ["type-dialog-title-mobile", `${mobile.dialogTitle}px`],
      ["type-question-mobile-en", `${mobile.questionEnglish}px`], ["type-question-subject-mobile-ar", `${mobile.questionSubjectArabic}px`],
      ["type-question-mobile-ar", `${mobile.questionArabic}px`], ["type-answer-mobile-ar", `${mobile.answerArabic}px`],
      ["type-narrator-mobile", `${mobile.narratorCard}px`], ["type-feedback-heading-mobile", `${mobile.feedbackHeading}px`],
      ["type-feedback-body-mobile", `${mobile.feedbackBody}px`],
      ["type-slide-heading-mobile", `${mobile.slideHeading}px`], ["type-slide-tab-mobile", `${mobile.slideTab}px`],
      ["type-interface-mobile", `${mobile.interface}px`], ["type-caption-mobile", `${mobile.caption}px`],
      ["layout-content-max", `${layout.contentMax}px`], ["layout-quiz-max", `${layout.quizMax}px`],
      ["layout-gutter", `${layout.desktopGutter}px`], ["layout-gutter-mobile", `${layout.mobileGutter}px`],
      ["layout-section-gap", `${layout.sectionGapDesktop}px`], ["layout-section-gap-mobile", `${layout.sectionGapMobile}px`],
      ["layout-touch-target", `${layout.touchTarget}px`], ["radius-control", `${layout.controlRadius}px`],
      ["radius-card", `${layout.cardRadius}px`], ["radius-panel", `${layout.panelRadius}px`],
      ["motion-scale", layout.motionScale], ["motion-enter", `${(.55 * layout.motionScale).toFixed(2)}s`],
      ["motion-fast", `${(.2 * layout.motionScale).toFixed(2)}s`], ["motion-slow", `${(.45 * layout.motionScale).toFixed(2)}s`],
    ];
    for (const [theme, colours] of Object.entries(value.themes)) {
      for (const [key, colour] of Object.entries(colours)) variables.push([`theme-${theme}-${kebab(key)}`, colour]);
    }
    return `:root{${variables.map(([key, item]) => `--${key}:${item}`).join(";")}}`;
  }

  function validate(value) {
    const warnings = [];
    if (!value?.typography?.desktop || !value?.typography?.mobile || !value?.layout || !value?.themes) {
      return ["This file is missing required design settings."];
    }
    for (const field of allFields.filter((candidate) => candidate.type === "number")) {
      const current = get(value, field.path);
      if (!Number.isFinite(current) || current < field.min || current > field.max) warnings.push(`${field.label} is outside its safe range.`);
    }
    if (value.layout.quizMax > value.layout.contentMax) warnings.push("Quiz width cannot exceed the content width.");
    for (const [theme, colours] of Object.entries(value.themes)) {
      if (!THEME_LABELS[theme] || !colours) {
        warnings.push("This file contains an unsupported theme.");
        continue;
      }
      for (const [key] of THEME_FIELDS) {
        if (!/^#[0-9a-f]{6}$/i.test(colours[key] || "")) warnings.push(`${THEME_LABELS[theme]} ${key} must be a six-digit hex colour.`);
      }
      for (const [foreground, background, label] of [["ink", "canvas", "text"], ["onAccent", "accent", "accent"], ["onReference", "reference", "reference"], ["onSuccess", "success", "correct"], ["onDanger", "danger", "incorrect"]]) {
        if (/^#[0-9a-f]{6}$/i.test(colours[foreground] || "") && /^#[0-9a-f]{6}$/i.test(colours[background] || "") && contrast(colours[foreground], colours[background]) < 4.5) warnings.push(`${THEME_LABELS[theme]} ${label} contrast is below 4.5:1.`);
      }
    }
    for (const theme of Object.keys(THEME_LABELS)) if (!value.themes[theme]) warnings.push(`${THEME_LABELS[theme]} theme is missing.`);
    return warnings;
  }

  function syncStatus() {
    const warnings = validate(state);
    const changed = JSON.stringify(state) !== JSON.stringify(defaults);
    status.classList.toggle("warning", Boolean(warnings.length));
    status.textContent = warnings.length ? warnings[0] : changed ? "Browser draft · export or save to make it authoritative" : "Approved defaults";
    undo.disabled = history.length === 0;
    saveButton.disabled = Boolean(warnings.length);
    exportButton.disabled = Boolean(warnings.length);
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {}
  }

  function loadDraft() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (stored?.schemaVersion === 3 && validate(stored).length === 0) return stored;
      const previous = JSON.parse(localStorage.getItem("madarij-design-draft-v2") || "null");
      const legacy = previous || JSON.parse(localStorage.getItem("madarij-design-draft-v1") || "null");
      const migrated = migrateLegacyDraft(legacy);
      return migrated && validate(migrated).length === 0 ? migrated : clone(defaults);
    } catch {
      return clone(defaults);
    }
  }

  function migrateLegacyDraft(legacy) {
    if (legacy?.schemaVersion !== 1 && legacy?.schemaVersion !== 2) return null;
    const migrated = clone(defaults);
    migrated.typography.families = { ...migrated.typography.families, ...legacy.typography?.families };
    migrated.typography.readingAdjustment = { ...migrated.typography.readingAdjustment, ...legacy.typography?.readingAdjustment };
    migrated.layout = { ...migrated.layout, ...legacy.layout };
    migrated.themes = { ...migrated.themes, ...legacy.themes };
    for (const viewport of ["desktop", "mobile"]) {
      for (const key of Object.keys(migrated.typography[viewport])) {
        if (Number.isFinite(legacy.typography?.[viewport]?.[key])) migrated.typography[viewport][key] = legacy.typography[viewport][key];
      }
    }
    if (legacy.schemaVersion === 1) {
      for (const [key, legacyKey] of Object.entries({
        heroTitle: "heroTitleMax", heroBody: "heroBodyMax", sectionHeading: "sectionHeadingMax",
        pageHeading: "pageHeadingMax", questionEnglish: "questionEnglishMax", questionArabic: "questionArabicMax",
        answerArabic: "answerArabicMax",
      })) {
        if (Number.isFinite(legacy.typography?.desktop?.[legacyKey])) migrated.typography.desktop[key] = legacy.typography.desktop[legacyKey];
      }
    }
    const desktopEnglish = migrated.typography.desktop.questionEnglish;
    const mobileEnglish = migrated.typography.mobile.questionEnglish;
    migrated.typography.desktop.questionSubjectArabic = Math.min(68, Math.max(26, Math.round(desktopEnglish * 1.16)));
    migrated.typography.mobile.questionSubjectArabic = Math.min(54, Math.max(26, Math.round(mobileEnglish * 1.14)));
    migrated.schemaVersion = 3;
    return migrated;
  }

  function undoChange() {
    if (!history.length) return;
    clearTypeHighlight();
    state = JSON.parse(history.pop());
    persist();
    applyState();
    render();
  }

  function resetDesign() {
    clearTypeHighlight();
    history.push(JSON.stringify(state));
    state = clone(defaults);
    persist();
    applyState();
    render();
  }

  async function importDesign(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const incoming = JSON.parse(await file.text());
      const imported = incoming.schemaVersion === 3 ? incoming : migrateLegacyDraft(incoming);
      if (!imported) throw new Error("Unsupported design-settings version.");
      const warnings = validate(imported);
      if (warnings.length) throw new Error(warnings[0]);
      history.push(JSON.stringify(state));
      state = imported;
      persist();
      applyState();
      render();
    } catch (error) {
      status.classList.add("warning");
      status.textContent = `Import rejected: ${error.message}`;
    }
  }

  function exportDesign() {
    download(JSON.stringify(state, null, 2) + "\n", "madarij-design.json");
    status.textContent = "Design settings exported";
  }

  async function saveDesignFile() {
    if (!("showSaveFilePicker" in window)) {
      exportDesign();
      status.textContent = "Direct saving is unavailable here; settings were downloaded instead";
      return;
    }
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: "design-settings.json", types: [{ description: "Madarij design settings", accept: { "application/json": [".json"] } }] });
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(state, null, 2) + "\n");
      await writable.close();
      status.textContent = "Design settings saved";
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = `Save failed: ${error.message}`;
    }
  }

  function openPanel() {
    panel.hidden = false;
    document.documentElement.dataset.designPanel = "open";
    launch.setAttribute("aria-expanded", "true");
  }

  function closePanel() {
    clearTypeHighlight();
    panel.hidden = true;
    delete document.documentElement.dataset.designPanel;
    launch.setAttribute("aria-expanded", "false");
    launch.focus();
  }

  function previewRoute(name) {
    if (name === "home" || name === "explore") document.querySelector(`[data-route="${name}"]`)?.click();
    if (name === "quiz") {
      if (document.getElementById("quizView").classList.contains("hidden")) document.querySelector('[data-start="quick"]')?.click();
    }
    if (name === "feedback") {
      if (document.getElementById("quizView").classList.contains("hidden")) document.querySelector('[data-start="quick"]')?.click();
      document.querySelector(".option:not(:disabled)")?.click();
    }
  }

  function openPhonePreview() {
    persist();
    const url = new URL(location.href);
    url.searchParams.set("design", "preview");
    window.open(url.href, "madarij-phone-preview", "popup,width=390,height=844");
  }

  function download(text, name) {
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  }

  function contrast(first, second) {
    const luminance = (hex) => {
      const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
        .map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
      return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    };
    const one = luminance(first);const two = luminance(second);
    return (Math.max(one, two) + .05) / (Math.min(one, two) + .05);
  }

  function kebab(value) {
    return value.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
  }

  function escape(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  }
})();
