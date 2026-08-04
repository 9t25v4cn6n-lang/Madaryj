import fs from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const BASE_URL = process.env.QUIZ_BASE_URL || "http://127.0.0.1:4178";
const QA_URL = `${BASE_URL}/?qa=1`;
const OUTPUT_DIR = "outputs/site-qa";
const manifest = JSON.parse(await fs.readFile("site/data-manifest.json", "utf8"));
const portableDatabase = JSON.parse(await fs.readFile("site/quiz-database.json", "utf8"));
const designSettingsText = await fs.readFile("design/design-settings.json", "utf8");
const designSettings = JSON.parse(designSettingsText);
const siteCss = await fs.readFile("design/site.css", "utf8");
const builtHtml = await fs.readFile("site/index.html", "utf8");
const offlineHtml = await fs.readFile("site/madarij-offline.html", "utf8");
validateEmbeddedDatabase(portableDatabase, builtHtml, manifest);
validateEmbeddedDatabase(portableDatabase, offlineHtml, manifest);
validateEmbeddedSlideAssets(portableDatabase, offlineHtml);
validateEmbeddedDesignSettings(designSettings, designSettingsText, builtHtml, manifest);
validateEmbeddedDesignSettings(designSettings, designSettingsText, offlineHtml, manifest);
validateTypographySourceContract(siteCss);
await fs.mkdir(OUTPUT_DIR, { recursive: true });

let browser;
const errors = [];
try {
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  captureErrors(desktop, "desktop");

  await desktop.goto(`${QA_URL}#quiz`, { waitUntil: "networkidle" });
  await desktop.waitForTimeout(550);
  await assertLocationHash(desktop, "#home");
  await assertVisible(desktop, "#homeView .hero");
  await assertText(
    desktop,
    "#trustedCount",
    manifest.counts.trustedProfiles.toLocaleString("ar"),
  );
  await assertText(
    desktop,
    "#relationCount",
    manifest.counts.independentlyAnchoredRelationships.toLocaleString("ar"),
  );
  await assertCount(desktop, ".category-card", 1 + Object.values(manifest.counts.categories).filter((count) => count > 0).length);
  await assertAttribute(desktop, "#soundToggle", "aria-pressed", "true");
  await assertDesignFrameContract(desktop, designSettings.layout.contentMax);
  await assertHidden(desktop, "#designStudio");
  await assertHidden(desktop, "#designStudioLaunch");
  await desktop.screenshot({ path: `${OUTPUT_DIR}/home-desktop.png`, fullPage: true });

  await desktop.locator('[data-category="teacher"]').click();
  await desktop.locator(".option").first().click();
  await assertCount(desktop, ".narrator-card-reference-host", 1);
  await assertCount(desktop, ".slide-highlight", 2);
  await assertCount(desktop, ".highlight-legend", 1);
  await assertCount(desktop, ".highlight-legend em", 2);
  await assertDistinctHighlightPositions(desktop);
  await assertVisible(desktop, ".source-slide img");
  await assertLoadedImage(desktop, ".source-slide img");
  await assertAttribute(desktop, ".source-slide img", "loading", "eager");
  await desktop.screenshot({ path: `${OUTPUT_DIR}/relationship-feedback-desktop.png`, fullPage: true });
  await desktop.locator('.back[data-route="home"]').click();

  await desktop.locator('[data-start="quick"]').click();
  await assertCount(desktop, ".option", 4);
  await assertMinimumFontSize(desktop, ".option-label", 20);
  await assertFocused(desktop, "questionText");
  await desktop.locator(".option").first().click();
  await assertVisible(desktop, "#answerPanel.show");
  await assertVisible(desktop, "#nextQuestion.show");
  await assertFocused(desktop, "answerPanel");
  if (await desktop.locator(".slide-tab").count() < 1) throw new Error("Quiz feedback has no slide context tab.");
  await assertAttribute(desktop, '.slide-tab[data-slide-index="0"]', "aria-selected", "true");
  await assertCount(desktop, ".narrator-card-reference-host .nc-meta-row", 1);
  await assertVisible(desktop, ".narrator-card-reference-host .nc-title");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-grade");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-grade-line");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-map");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-relations");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-timeline");
  await assertVisible(desktop, ".narrator-card-reference-host .nc-tab");
  await assertMinimumFontSize(desktop, ".narrator-card-reference-host .nc-tab", 12);
  await assertMinimumFontSize(desktop, ".slide-key > strong", 20);
  await assertNarratorCardContainment(desktop);
  await assertNarratorCardGrid(desktop);
  await assertNarratorCardVisualThresholds(desktop);
  await desktop.locator(".narrator-card-reference-host .nc-tab").first().click();
  await assertVisible(desktop, "#profileDialog[open]");
  await assertVisible(desktop, "#dialogOverview .depth-fact:first-child");
  await assertVisible(desktop, "#dialogGrading .depth-grade-summary");
  await assertVisible(desktop, "#dialogChronology .depth-chronology-summary");
  await assertVisible(desktop, "#dialogRelationships .depth-relationship-columns");
  await desktop.locator("#profileDialog .dialog-close").click();
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "nonOrdinalCardFixture";
    fixture.style.width = "1010px";
    fixture.innerHTML = narratorContextCard(profileMap.get(1581), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertAttribute(desktop, "#nonOrdinalCardFixture .nc-grade", "data-grade-band", "unplaced");
  await assertCount(desktop, "#nonOrdinalCardFixture .nc-grade-marker", 0);
  await assertTextContains(desktop, "#nonOrdinalCardFixture .nc-generation-badge", "له رؤية");
  await assertTextContains(desktop, "#nonOrdinalCardFixture .nc-grade-value", "لا يورد المصدر حكماً مختصراً");
  await desktop.locator("#nonOrdinalCardFixture").evaluate((fixture) => fixture.remove());
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "difficultCardFixture";
    fixture.style.width = "1010px";
    fixture.innerHTML = narratorContextCard(profileMap.get(1921), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertTextContains(desktop, "#difficultCardFixture .nc-meta-row:first-child", "١٣٥–١٤٥ هـ");
  await assertTextContains(desktop, "#difficultCardFixture .nc-timeline-death-label", "١٣٥–١٤٥ هـ");
  await assertVisible(desktop, "#difficultCardFixture .nc-map.is-unavailable");
  await assertCount(desktop, "#difficultCardFixture .nc-map-projected", 0);
  await assertNarratorCardContentFits(desktop, "#difficultCardFixture");
  await desktop.locator("#difficultCardFixture").evaluate((fixture) => fixture.remove());
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "qualifiedCardFixture";
    fixture.style.width = "1400px";
    fixture.innerHTML = narratorContextCard(profileMap.get(44), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertTextContains(desktop, "#qualifiedCardFixture .nc-grade-caveat", "في آخر عمره فتغير");
  await assertVisible(desktop, "#qualifiedCardFixture .nc-map-projected");
  await assertCount(desktop, "#qualifiedCardFixture .nc-map-selected-pin", 1);
  await assertNarratorCardContentFits(desktop, "#qualifiedCardFixture");
  await desktop.locator("#qualifiedCardFixture").evaluate((fixture) => fixture.remove());
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "narrativeDateCardFixture";
    fixture.style.width = "1400px";
    fixture.innerHTML = narratorContextCard(profileMap.get(14289), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertTextContains(desktop, "#narrativeDateCardFixture .nc-meta-row:first-child", "غير محدد رقمياً");
  await assertNarratorCardContentFits(desktop, "#narrativeDateCardFixture");
  await desktop.locator("#narrativeDateCardFixture").evaluate((fixture) => fixture.remove());
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "mixedStatusCardFixture";
    fixture.style.width = "1400px";
    fixture.innerHTML = narratorContextCard(profileMap.get(1136), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertTextContains(desktop, "#mixedStatusCardFixture .nc-generation-badge", "مخضرم");
  await assertTextContains(desktop, "#mixedStatusCardFixture .nc-generation-badge", "الثانية");
  await assertTextContains(desktop, "#mixedStatusCardFixture .nc-grade-value", "تقديره: ثقة");
  if ((await desktop.locator("#mixedStatusCardFixture .nc-grade-value").textContent())?.includes("مخضرم")) throw new Error("Biographical status leaked into the reliability grading rail.");
  await assertCount(desktop, "#mixedStatusCardFixture .nc-timeline-range", 0);
  await assertVisible(desktop, "#mixedStatusCardFixture .nc-timeline-unknown-life");
  await assertTextContains(desktop, "#mixedStatusCardFixture .nc-timeline-death-label", "أقوال في الوفاة: ٧٤–٧٥ هـ");
  await assertCount(desktop, "#mixedStatusCardFixture .nc-map-selected-pin", 1);
  await assertVisible(desktop, "#mixedStatusCardFixture .nc-map-projected");
  await assertCount(desktop, "#mixedStatusCardFixture .nc-person-icon", 0);
  await assertNarratorCardContentFits(desktop, "#mixedStatusCardFixture");
  await desktop.screenshot({ path: `${OUTPUT_DIR}/narrator-card-semantic-fix-desktop.png`, fullPage: true });
  await desktop.locator("#mixedStatusCardFixture").evaluate((fixture) => fixture.remove());
  await desktop.evaluate(() => {
    const fixture = document.createElement("div");
    fixture.id = "knownBirthCardFixture";
    fixture.style.width = "1400px";
    fixture.innerHTML = narratorContextCard(profileMap.get(4), "QA");
    document.body.appendChild(fixture);
    mountNarratorCards(fixture);
  });
  await assertVisible(desktop, "#knownBirthCardFixture .nc-timeline-life");
  await assertCount(desktop, "#knownBirthCardFixture .nc-timeline-unknown-life", 0);
  await desktop.locator("#knownBirthCardFixture").evaluate((fixture) => fixture.remove());
  await assertCount(desktop, ".slide-caption span", 0);
  await assertCount(desktop, ".slide-note", 0);
  const firstSlideSrc = await desktop.locator(".source-slide img").getAttribute("src");
  if (await desktop.locator(".slide-tab").count() > 1) {
    await desktop.locator('.slide-tab[data-slide-index="1"]').click();
    await assertAttribute(desktop, '.slide-tab[data-slide-index="1"]', "aria-selected", "true");
    const secondSlideSrc = await desktop.locator(".source-slide img").getAttribute("src");
    if (!firstSlideSrc || !secondSlideSrc || firstSlideSrc === secondSlideSrc) {
      throw new Error("Multi-slide navigation did not switch to a different slide asset.");
    }
  }
  await desktop.screenshot({ path: `${OUTPUT_DIR}/quiz-feedback-desktop.png`, fullPage: true });
  await desktop.locator("#nextQuestion").click();
  await assertCount(desktop, ".option", 4);
  for (let index = 1; index < 10; index += 1) {
    await desktop.locator(".option").first().click();
    await desktop.locator("#nextQuestion").click();
  }
  await assertVisible(desktop, "#resultView:not(.hidden)");
  await assertFocused(desktop, "resultTitle");
  await desktop.waitForTimeout(550);
  await desktop.screenshot({ path: `${OUTPUT_DIR}/results-desktop.png`, fullPage: true });

  await desktop.locator('[data-route="explore"]').first().click();
  await desktop.locator("#profileSearch").fill("عطاء بن يسار");
  const searchResults = await desktop.locator(".profile-card").count();
  if (searchResults < 1) throw new Error("Narrator search returned no result for عطاء بن يسار.");
  await desktop.locator(".profile-card").first().click();
  await assertVisible(desktop, "#profileDialog[open]");
  await assertVisible(desktop, "#dialogGrading .depth-grade-summary");
  await assertVisible(desktop, "#dialogRelationships .depth-relationship-columns");
  await assertVisible(desktop, "#dialogLocations .location-group:first-child");
  await desktop.screenshot({ path: `${OUTPUT_DIR}/directory-dialog-desktop.png`, fullPage: true });
  await desktop.locator(".dialog-close").click();
  await desktop.locator('[data-route="about"]').first().click();
  const pinnedHref = await desktop.locator("#sourceLink").getAttribute("href");
  if (!pinnedHref?.includes(manifest.sourceCommit)) {
    throw new Error("About page does not link to the pinned source commit.");
  }
  await desktop.locator(".method-note summary").click();
  await desktop.screenshot({ path: `${OUTPUT_DIR}/about-desktop.png`, fullPage: true });

  const englishDesktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  captureErrors(englishDesktop, "english-desktop");
  await englishDesktop.goto(QA_URL, { waitUntil: "networkidle" });
  await englishDesktop.locator("#languageToggle").click();
  await assertAttribute(englishDesktop, "html", "lang", "en");
  await assertAttribute(englishDesktop, "html", "dir", "ltr");
  await assertText(englishDesktop, ".section-head h2", "What would you like to review?");
  await englishDesktop.reload({ waitUntil: "networkidle" });
  await assertAttribute(englishDesktop, "html", "lang", "en");
  await assertText(englishDesktop, ".section-head h2", "What would you like to review?");
  await englishDesktop.locator('[data-start="quick"]').click();
  await assertCount(englishDesktop, ".option", 4);
  const englishQuestion = (await englishDesktop.locator("#questionText").textContent())?.trim() || "";
  if (!/^(What|When|Which|Who|Complete)/.test(englishQuestion) || /source|presentation/i.test(englishQuestion)) {
    throw new Error(`English question template was not rendered: ${englishQuestion}`);
  }
  await assertQuestionTypeRoles(englishDesktop, designSettings.typography.desktop);
  await englishDesktop.locator(".option").first().click();
  await assertVisible(englishDesktop, "#answerPanel.show");
  await assertVisible(englishDesktop, ".source-slide img");
  if (await englishDesktop.locator(".slide-highlight").count() < 1) throw new Error("English quiz feedback has no slide highlight.");
  await englishDesktop.screenshot({ path: `${OUTPUT_DIR}/quiz-english-desktop.png`, fullPage: true });

  const auditContext = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const questionAudit = await auditContext.newPage();
  captureErrors(questionAudit, "question-audit");
  await questionAudit.goto(QA_URL, { waitUntil: "networkidle" });
  await auditQuestionLanguage(questionAudit, "ar");
  await questionAudit.locator("#languageToggle").click();
  await auditQuestionLanguage(questionAudit, "en");
  await auditContext.close();

  const sizeContext = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const sizePage = await sizeContext.newPage();
  captureErrors(sizePage, "reading-size");
  await sizePage.goto(QA_URL, { waitUntil: "networkidle" });
  await assertAttribute(sizePage, "html", "data-reading-size", "default");
  await sizePage.locator('[data-start="quick"]').click();
  const defaultReadingSize = await computedFontSize(sizePage, ".option-label");
  await sizePage.locator("#textSizeToggle").click();
  await assertAttribute(sizePage, "html", "data-reading-size", "large");
  const largeReadingSize = await computedFontSize(sizePage, ".option-label");
  if (largeReadingSize < defaultReadingSize + 2.5) {
    throw new Error(`Large reading preset did not increase learning text sufficiently: ${defaultReadingSize} -> ${largeReadingSize}.`);
  }
  await sizePage.reload({ waitUntil: "networkidle" });
  await assertAttribute(sizePage, "html", "data-reading-size", "large");
  await sizeContext.close();

  const themeContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const themePage = await themeContext.newPage();
  captureErrors(themePage, "theme-system");
  await themePage.goto(QA_URL, { waitUntil: "networkidle" });
  await assertAttribute(themePage, "html", "data-theme", "archive");
  const themeGeometry = await editorialGeometry(themePage);
  await assertThemeContrast(themePage, "archive");
  for (const theme of ["folio", "manuscript"]) {
    await themePage.locator("#themeToggle").click();
    await themePage.locator(`[data-theme-choice="${theme}"]`).click();
    await assertAttribute(themePage, "html", "data-theme", theme);
    await assertAttribute(themePage, `[data-theme-choice="${theme}"]`, "aria-checked", "true");
    await assertSameEditorialGeometry(themePage, themeGeometry, theme);
    await assertThemeContrast(themePage, theme);
    await themePage.waitForTimeout(200);
    await themePage.screenshot({ path: `${OUTPUT_DIR}/home-theme-${theme}-desktop.png`, fullPage: true });
  }
  await themePage.reload({ waitUntil: "networkidle" });
  await assertAttribute(themePage, "html", "data-theme", "manuscript");
  await themePage.locator("#languageToggle").click();
  await themePage.locator("#themeToggle").click();
  await assertText(themePage, '[data-theme-name="folio"]', "Folio");
  await themeContext.close();

  const designContext = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const designPage = await designContext.newPage();
  captureErrors(designPage, "design-studio");
  await designPage.goto(`${BASE_URL}/?qa=1&design=1#home`, { waitUntil: "networkidle" });
  await assertVisible(designPage, "#designStudio");
  await assertDesignStudioDock(designPage);
  await assertTextContains(designPage, "#designStudioClose", "Collapse");
  await designPage.locator('[data-design-path="typography.desktop.questionSubjectArabic"][type="number"]').focus();
  await assertTextContains(designPage, "#designTargetStatus", "open Quiz or Feedback");
  await designPage.locator("#designLanguage").click();
  await assertAttribute(designPage, "html", "lang", "en");
  await designPage.evaluate(() => startQuiz("focus", "death"));
  const defaultWordingSize = await computedFontSize(designPage, ".question-wording");
  await designPage.locator('[data-design-path="typography.desktop.questionSubjectArabic"][type="number"]').fill("50");
  const editedSubjectSize = await computedFontSize(designPage, ".question-subject");
  const unchangedWordingSize = await computedFontSize(designPage, ".question-wording");
  if (Math.abs(editedSubjectSize - 50) > 0.5 || Math.abs(unchangedWordingSize - defaultWordingSize) > 0.5) {
    throw new Error(`Design Studio did not independently update the embedded Arabic question name: ${JSON.stringify({ defaultWordingSize, editedSubjectSize, unchangedWordingSize })}.`);
  }
  await designPage.waitForFunction(() => document.getElementById("designTargetStatus")?.textContent.includes("highlighted"));
  await assertTextContains(designPage, "#designTargetStatus", "highlighted");
  if (await designPage.locator(".design-target-highlight").count() < 1) throw new Error("Design Studio did not outline the changed live text.");
  if (await designPage.locator('[data-design-path$="answerEnglish"]').count()) {
    throw new Error("Design Studio still exposes the dead English-answer control.");
  }
  await designPage.locator('[data-design-path="typography.desktop.answerArabic"][type="number"]').fill("32");
  await assertAllFontSizes(designPage, ".option-label", 32, "desktop Arabic answer role");
  await designPage.locator(".option").first().click();
  await assertTextContains(designPage, "#designStudioStatus", "Browser draft");
  await designPage.locator(".design-group").filter({ hasText: "Layout and shape" }).locator("summary").click();
  await designPage.locator('[data-design-path="layout.quizMax"][type="number"]').fill("1300");
  await assertTextContains(designPage, "#designStudioStatus", "Quiz width cannot exceed");
  await assertAttribute(designPage, "#designExport", "disabled", "");
  await designPage.locator("#designReset").click();
  await assertText(designPage, "#designStudioStatus", "Approved defaults");
  await designPage.locator("#designStudioClose").click();
  await assertHidden(designPage, "#designStudio");
  await assertVisible(designPage, "#designStudioLaunch");
  await designPage.locator("#designStudioLaunch").click();
  await assertVisible(designPage, "#designStudio");
  await designPage.screenshot({ path: `${OUTPUT_DIR}/design-studio-desktop.png`, fullPage: true });
  await designContext.close();

  const designMobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const designMobile = await designMobileContext.newPage();
  captureErrors(designMobile, "design-studio-mobile");
  await designMobile.goto(`${BASE_URL}/?qa=1&design=1#home`, { waitUntil: "networkidle" });
  await assertVisible(designMobile, "#designStudio");
  const designOverflow = await horizontalOverflow(designMobile);
  if (designOverflow > 1) throw new Error(`Mobile Design Studio has ${designOverflow}px horizontal overflow.`);
  await designMobile.locator(".design-group").filter({ hasText: "Phone · quiz and feedback" }).locator("summary").click();
  await designMobile.locator("#designLanguage").click();
  await assertAttribute(designMobile, "html", "lang", "en");
  await designMobile.evaluate(() => startQuiz("focus", "death"));
  await designMobile.locator('[data-design-path="typography.mobile.questionSubjectArabic"][type="number"]').fill("38");
  await assertAllFontSizes(designMobile, ".question-subject", 38, "phone embedded Arabic question name");
  await designMobile.locator('[data-design-path="typography.mobile.answerArabic"][type="number"]').fill("30");
  await assertAllFontSizes(designMobile, ".option-label", 30, "phone Arabic answer role");
  await designMobile.locator('[data-design-route="feedback"]').click();
  await designMobile.screenshot({ path: `${OUTPUT_DIR}/design-studio-mobile.png`, fullPage: true });
  await designMobileContext.close();

  const longNameDesktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  captureErrors(longNameDesktop, "long-name-desktop");
  await longNameDesktop.goto(QA_URL, { waitUntil: "networkidle" });
  await longNameDesktop.locator('[data-category="death"]').click();
  for (let index = 0; index < 10; index += 1) {
    await longNameDesktop.locator(".option").first().click();
    await longNameDesktop.locator("#nextQuestion").click();
  }
  await longNameDesktop.locator(".option").first().click();
  const longCardName = (await longNameDesktop.locator(".narrator-card-reference-host .nc-title").textContent())?.trim() || "";
  if (!longCardName) throw new Error("Progressive-disclosure narrator card did not render a name.");
  await assertNarratorCardGrid(longNameDesktop);
  await longNameDesktop.locator(".narrator-card-reference-host .nc-tab").click();
  const canonicalLongName = (await longNameDesktop.locator("#dialogOverview .depth-fact:first-child strong").textContent())?.trim() || "";
  if (!canonicalLongName || canonicalLongName.length < longCardName.length) throw new Error(`Expanded narrator profile did not preserve its canonical name: ${canonicalLongName}`);
  await longNameDesktop.locator("#profileDialog .dialog-close").click();
  await longNameDesktop.screenshot({ path: `${OUTPUT_DIR}/narrator-long-name-desktop.png`, fullPage: true });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  captureErrors(mobile, "mobile");
  await mobile.goto(`${QA_URL}#result`, { waitUntil: "networkidle" });
  await mobile.waitForTimeout(550);
  await assertLocationHash(mobile, "#home");
  await assertVisible(mobile, "#homeView .hero");
  await mobile.locator("#themeToggle").click();
  await mobile.locator('[data-theme-choice="folio"]').click();
  await assertAttribute(mobile, "html", "data-theme", "folio");
  await mobile.waitForTimeout(200);
  const homeOverflow = await horizontalOverflow(mobile);
  if (homeOverflow > 1) throw new Error(`Mobile home has ${homeOverflow}px horizontal overflow.`);
  await mobile.screenshot({ path: `${OUTPUT_DIR}/home-mobile.png`, fullPage: true });
  await mobile.locator('[data-start="quick"]').click();
  await assertCount(mobile, ".option", 4);
  await assertMinimumFontSize(mobile, ".option-label", 20);
  await mobile.waitForTimeout(550);
  if (await mobile.locator(".mobile-nav").isVisible()) {
    throw new Error("Mobile navigation should not overlap an active quiz.");
  }
  await mobile.locator('.back[data-route="home"]').click();
  await mobile.locator('[data-category="student"]').click();
  await mobile.locator(".option").first().click();
  await assertCount(mobile, ".narrator-card-reference-host", 1);
  await assertNarratorCardContainment(mobile);
  await assertNarratorCardVisualThresholds(mobile);
  await assertCount(mobile, ".slide-highlight", 2);
  await assertDistinctHighlightPositions(mobile);
  await assertLoadedImage(mobile, ".source-slide img");
  const quizOverflow = await horizontalOverflow(mobile);
  if (quizOverflow > 1) throw new Error(`Mobile quiz has ${quizOverflow}px horizontal overflow.`);
  await mobile.screenshot({ path: `${OUTPUT_DIR}/relationship-feedback-mobile.png`, fullPage: true });

  const offlineUrl = `${pathToFileURL(path.resolve("site/madarij-offline.html")).href}?qa=1#home`;
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const offlinePage = await browser.newPage({ viewport });
    captureErrors(offlinePage, `offline-${viewport.width}`);
    await offlinePage.goto(offlineUrl, { waitUntil: "load" });
    await offlinePage.locator('[data-start="quick"]').click();
    await offlinePage.locator(".option").first().click();
    await assertLoadedImage(offlinePage, ".source-slide img");
    await assertAttribute(offlinePage, ".source-slide img", "loading", "eager");
    const source = await offlinePage.locator(".source-slide img").getAttribute("src");
    if (!source?.startsWith("data:image/jpeg;base64,")) {
      throw new Error(`Offline ${viewport.width}px slide did not use an embedded image asset.`);
    }
    await offlinePage.close();
  }

  const offlineDesign = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  captureErrors(offlineDesign, "offline-design-studio");
  await offlineDesign.goto(`${pathToFileURL(path.resolve("site/madarij-offline.html")).href}?qa=1&design=1#home`, { waitUntil: "load" });
  await assertVisible(offlineDesign, "#designStudio");
  await offlineDesign.locator('[data-design-route="quiz"]').click();
  await assertCount(offlineDesign, ".option", 4);
  await offlineDesign.close();

  const englishMobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  captureErrors(englishMobile, "english-mobile");
  await englishMobile.goto(QA_URL, { waitUntil: "networkidle" });
  await englishMobile.locator("#languageToggle").click();
  await assertAttribute(englishMobile, "html", "dir", "ltr");
  const englishHomeOverflow = await horizontalOverflow(englishMobile);
  if (englishHomeOverflow > 1) {
    throw new Error(`English mobile home has ${englishHomeOverflow}px horizontal overflow.`);
  }
  await englishMobile.screenshot({ path: `${OUTPUT_DIR}/home-english-mobile.png`, fullPage: true });

  // Browser zoom reduces the effective CSS viewport. These widths model a
  // 1920px desktop at 100%, 125%, 150%, and 200% without relying on
  // browser-specific zoom controls.
  const layoutViewports = [1920, 1536, 1280, 960];
  for (const width of layoutViewports) {
    const layoutPage = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
    captureErrors(layoutPage, `narrator-layout-${width}`);
    await layoutPage.goto(QA_URL, { waitUntil: "networkidle" });
    await layoutPage.locator('[data-start="quick"]').click();
    await layoutPage.locator(".option").first().click();
    await assertVisible(layoutPage, ".narrator-card-reference-host");
    await assertNarratorCardContainment(layoutPage);
    await assertNarratorCardContentFits(layoutPage);
    await assertNarratorCardResponsiveFit(layoutPage);
    await assertNarratorCardVisualThresholds(layoutPage);
    await layoutPage.close();
  }

  if (errors.length) throw new Error(`Browser errors:\n${errors.join("\n")}`);
  console.log(JSON.stringify({
    passed: true,
    sourceCommit: manifest.sourceCommit,
    desktop: { categoryCards: 1 + Object.values(manifest.counts.categories).filter((count) => count > 0).length, searchResults },
    mobile: { width: 390, homeOverflow, quizOverflow },
    narratorCardLayoutViewports: layoutViewports,
    database: {
      schemaVersion: portableDatabase.schemaVersion,
      questions: portableDatabase.tables.questions.length,
      values: portableDatabase.tables.values.length,
      valueSources: portableDatabase.tables.valueSources.length,
      questionOptions: portableDatabase.tables.questionOptions.length,
      historicalPlaces: portableDatabase.tables.places.length,
      narratorPlaceAssertions: portableDatabase.tables.narratorPlaceAssertions.length,
      precomposedQuestionStrings: 0,
    },
    screenshots: [
      `${OUTPUT_DIR}/home-desktop.png`,
      `${OUTPUT_DIR}/relationship-feedback-desktop.png`,
      `${OUTPUT_DIR}/quiz-feedback-desktop.png`,
      `${OUTPUT_DIR}/results-desktop.png`,
      `${OUTPUT_DIR}/directory-dialog-desktop.png`,
      `${OUTPUT_DIR}/about-desktop.png`,
      `${OUTPUT_DIR}/quiz-english-desktop.png`,
      `${OUTPUT_DIR}/narrator-long-name-desktop.png`,
      `${OUTPUT_DIR}/home-theme-folio-desktop.png`,
      `${OUTPUT_DIR}/home-theme-manuscript-desktop.png`,
      `${OUTPUT_DIR}/design-studio-desktop.png`,
      `${OUTPUT_DIR}/design-studio-mobile.png`,
      `${OUTPUT_DIR}/home-mobile.png`,
      `${OUTPUT_DIR}/relationship-feedback-mobile.png`,
      `${OUTPUT_DIR}/home-english-mobile.png`,
    ],
  }, null, 2));
} finally {
  await browser?.close();
}

function validateEmbeddedSlideAssets(database, html) {
  const match = html.match(/<script id="slideAssets" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Offline HTML has no embedded slide-asset map.");
  const assets = JSON.parse(match[1]);
  if (Object.keys(assets).length !== database.tables.slides.length) {
    throw new Error(`Offline slide count differs from database: ${Object.keys(assets).length} != ${database.tables.slides.length}.`);
  }
  for (const slide of database.tables.slides) {
    if (!assets[slide.imagePath]?.startsWith("data:image/jpeg;base64,")) {
      throw new Error(`Offline HTML is missing embedded asset ${slide.imagePath}.`);
    }
  }
}

function validateEmbeddedDesignSettings(settings, settingsText, html, dataManifest) {
  const match = html.match(/<script id="designConfig" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Built HTML has no embedded design settings.");
  if (JSON.stringify(JSON.parse(match[1])) !== JSON.stringify(settings)) {
    throw new Error("Embedded design settings differ from the authoritative design file.");
  }
  const digest = crypto.createHash("sha256").update(settingsText).digest("hex");
  if (digest !== dataManifest.designArtifact?.settingsSha256) {
    throw new Error("Design-settings hash differs from the release manifest.");
  }
  if (/__[A-Z][A-Z0-9_]+__/.test(html)) throw new Error("Built HTML contains an unresolved template marker.");
  if (settings.schemaVersion !== 3 ||
      !html.includes("--type-question-desktop-ar:") ||
      !html.includes("--type-question-subject-desktop-ar:") ||
      !html.includes("--type-answer-desktop-ar:") ||
      html.includes("--type-answer-desktop-en:") ||
      !html.includes("Design Studio")) {
    throw new Error("Built HTML is missing generated design tokens or Design Studio.");
  }
}

function validateTypographySourceContract(css) {
  const forbidden = [
    ["--type-answer-desktop-en", "obsolete English-answer token"],
    ["--type-answer-mobile-en", "obsolete phone English-answer token"],
    ["font-size:1.16em", "hard-coded embedded Arabic desktop multiplier"],
    ["font-size:1.14em", "hard-coded embedded Arabic phone multiplier"],
  ];
  for (const [needle, label] of forbidden) {
    if (css.includes(needle)) throw new Error(`Typography source still contains ${label}.`);
  }
  const literalRules = [];
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim().replace(/\s+/g, " ");
    const declaration = match[2].match(/font-size\s*:\s*([^;\n}]+)/);
    if (!declaration || declaration[1].includes("var(") || declaration[1].trim() === "inherit") continue;
    const decorative = [
      ".monogram", ".category-icon", ".question-copy::before",
      ".option.correct::after", ".option.wrong::after", ".relationship-arrow strong",
    ].some((allowed) => selector.includes(allowed));
    if (!decorative) literalRules.push(`${selector} => ${declaration[1].trim()}`);
  }
  if (literalRules.length) {
    throw new Error(`Content typography contains hard-coded sizes:\n${literalRules.join("\n")}`);
  }
}

function validateEmbeddedDatabase(database, html, dataManifest) {
  if (database.schemaVersion !== 9 || database.format !== "madarij-portable-relational-json") {
    throw new Error("Portable quiz database schema is invalid.");
  }
  const match = html.match(/<script id="quizDatabase" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Embedded quiz database was not found in the built HTML.");
  const embedded = JSON.parse(match[1]);
  if (JSON.stringify(embedded) !== JSON.stringify(database)) {
    throw new Error("Embedded database differs from the portable JSON export.");
  }
  const forbidden = ["prompt", "evidence", "categoryLabel", "options", "answer", "answerPosition"];
  for (const question of database.tables.questions) {
    const found = forbidden.find((key) => Object.hasOwn(question, key));
    if (found) throw new Error(`${question.id}: portable question contains forbidden field ${found}.`);
  }
  if (database.tables.questions.length !== dataManifest.counts.questions) {
    throw new Error("Portable database question count differs from the release manifest.");
  }
  const canonicalHash = crypto.createHash("sha256").update(JSON.stringify(database)).digest("hex");
  if (canonicalHash !== dataManifest.databaseArtifact?.canonicalSha256) {
    throw new Error("Portable database canonical hash differs from the release manifest.");
  }
  const orderedQuestions = database.tables.questions.filter((question) => question.templateId === "chain_order");
  const valueQuestions = database.tables.questions.filter((question) => question.templateId !== "chain_order");
  if (database.tables.questionOptions.length !== valueQuestions.length * 4) {
    throw new Error("Portable database does not contain exactly four option links per question.");
  }
  if (database.tables.questionOrderOptions.length !== orderedQuestions.length * 4) {
    throw new Error("Portable database does not contain exactly four order-option links per chain-order question.");
  }
  const valueIds = new Set(database.tables.values.map((value) => value.id));
  const profileIds = new Set(database.tables.profiles.map((profile) => profile.id));
  const slideIds = new Set(database.tables.slides.map((slide) => slide.id));
  const occurrenceIds = new Set(database.tables.occurrences.map((occurrence) => occurrence.id));
  const occurrenceById = new Map(database.tables.occurrences.map((occurrence) => [occurrence.id, occurrence]));
  const placeIds = new Set(database.tables.places.map((place) => place.id));
  const profileLocationIds = new Set(database.tables.profileLocations.map((row) => row.profileId));
  if (profileLocationIds.size !== profileIds.size) throw new Error("Portable database lacks a location-contract row for one or more profiles.");
  for (const assertion of database.tables.narratorPlaceAssertions) {
    if (!profileIds.has(assertion.profileId)) throw new Error(`${assertion.id}: location profile foreign key is invalid.`);
    if (assertion.placeId && !placeIds.has(assertion.placeId)) throw new Error(`${assertion.id}: location place foreign key is invalid.`);
    if (assertion.sourceOrderMeaning !== "textual_only_not_chronological") throw new Error(`${assertion.id}: source order was incorrectly treated as chronology.`);
  }
  const narratorCardIds = new Set(database.tables.narratorCards.map((row) => row.profileId));
  if (narratorCardIds.size !== profileIds.size) throw new Error("Portable database lacks a narrator-card row for one or more profiles.");
  const dateAssertionIds = new Set(database.tables.cardDateAssertions.map((row) => row.id));
  const gradingFlagIds = new Set(database.tables.cardGradingFlags.map((row) => row.id));
  const cardRelationshipIds = new Set(database.tables.cardRelationshipSelections.map((row) => row.id));
  const factCandidateIds = new Set(database.tables.cardMemorableFactCandidates.map((row) => row.id));
  const provenanceIds = new Set(database.tables.cardFieldProvenance.map((row) => row.id));
  for (const card of database.tables.narratorCards) {
    if (!profileIds.has(card.profileId)) throw new Error(`${card.profileId}: narrator-card profile foreign key is invalid.`);
    if (!dateAssertionIds.has(card.detail.chronology.deathAssertionId) || !dateAssertionIds.has(card.detail.chronology.birthAssertionId)) throw new Error(`${card.profileId}: narrator-card date assertion is invalid.`);
    if (card.detail.grading.flagIds.some((id) => !gradingFlagIds.has(id))) throw new Error(`${card.profileId}: narrator-card grading flag is invalid.`);
    if ([...card.detail.teacherSelectionIds, ...card.detail.studentSelectionIds].some((id) => !cardRelationshipIds.has(id))) throw new Error(`${card.profileId}: narrator-card relationship selection is invalid.`);
    if ([...card.detail.memorableFactCandidateIds, ...card.detail.approvedMemorableFactIds].some((id) => !factCandidateIds.has(id))) throw new Error(`${card.profileId}: narrator-card memorable fact is invalid.`);
    if (card.detail.provenanceIds.some((id) => !provenanceIds.has(id))) throw new Error(`${card.profileId}: narrator-card provenance is invalid.`);
    if (card.quick.memorableFactIds.some((id) => database.tables.cardMemorableFactCandidates.find((fact) => fact.id === id)?.approvalStatus !== "approved")) throw new Error(`${card.profileId}: unapproved memorable fact leaked into the quick card.`);
  }
  if (database.tables.slides.length !== 50) throw new Error("Portable database must contain 50 relevant slides.");
  for (const occurrence of database.tables.occurrences) {
    if (!profileIds.has(occurrence.profileId) || !slideIds.has(occurrence.slideId)) {
      throw new Error(`${occurrence.id}: occurrence foreign key is invalid.`);
    }
    const highlight = occurrence.highlight;
    if (!highlight || ![highlight.x, highlight.y, highlight.width, highlight.height].every(Number.isFinite)) {
      throw new Error(`${occurrence.id}: occurrence highlight geometry is missing or invalid.`);
    }
    if (highlight.x < 0 || highlight.y < 0 || highlight.width <= 0 || highlight.height <= 0 ||
        highlight.x + highlight.width > 1.001 || highlight.y + highlight.height > 1.001) {
      throw new Error(`${occurrence.id}: occurrence highlight lies outside the slide canvas.`);
    }
  }
  const optionIdsByQuestion = new Map();
  for (const option of database.tables.questionOptions) {
    const ids = optionIdsByQuestion.get(option.questionId) || [];
    ids.push(option.valueId);
    optionIdsByQuestion.set(option.questionId, ids);
  }
  const orderIdsByQuestion = new Map();
  for (const option of database.tables.questionOrderOptions) {
    const ids = orderIdsByQuestion.get(option.questionId) || [];
    ids.push(option.orderId);
    orderIdsByQuestion.set(option.questionId, ids);
  }
  const chainOrderIds = new Set(database.tables.chainOrders.map((order) => order.id));
  for (const question of database.tables.questions) {
    if (!profileIds.has(question.profileId) ||
        (question.subjectProfileId != null && !profileIds.has(question.subjectProfileId)) ||
        (question.subjectProfileIds || []).some((id) => !profileIds.has(id))) {
      throw new Error(`${question.id}: question profile foreign key is invalid.`);
    }
    if (!occurrenceIds.has(question.contextOccurrenceId)) {
      throw new Error(`${question.id}: question context occurrence is invalid.`);
    }
    if (question.templateId === "chain_order") {
      const orderIds = orderIdsByQuestion.get(question.id) || [];
      if (!chainOrderIds.has(question.correctOrderId) || orderIds.filter((id) => id === question.correctOrderId).length !== 1) {
        throw new Error(`${question.id}: correctOrderId must occur exactly once among its options.`);
      }
      continue;
    }
    if (!valueIds.has(question.correctValueId)) {
      throw new Error(`${question.id}: correctValueId does not reference a known value.`);
    }
    const optionIds = optionIdsByQuestion.get(question.id) || [];
    if (optionIds.filter((id) => id === question.correctValueId).length !== 1) {
      throw new Error(`${question.id}: correctValueId must occur exactly once among its options.`);
    }
  }
  for (const relation of database.tables.relationships) {
    if (!Array.isArray(relation.anchors) || relation.anchors.length < 1) {
      throw new Error(`${relation.id}: relationship has no independently resolved anchors.`);
    }
    for (const anchor of relation.anchors) {
      const teacherOccurrence = occurrenceById.get(anchor.teacherOccurrenceId);
      const studentOccurrence = occurrenceById.get(anchor.studentOccurrenceId);
      if (!teacherOccurrence || !studentOccurrence ||
          teacherOccurrence.slideId !== anchor.contextSlideId ||
          studentOccurrence.slideId !== anchor.contextSlideId) {
        throw new Error(`${relation.id}: relationship anchor occurrence is invalid.`);
      }
    }
  }
  const valueById = new Map(database.tables.values.map((value) => [value.id, value]));
  const profileById = new Map(database.tables.profiles.map((profile) => [profile.id, profile]));
  for (const question of database.tables.questions.filter((item) => item.category === "kunya")) {
    const profile = profileById.get(question.profileId);
    const answer = valueById.get(question.correctValueId)?.text || "";
    if (!profile?.kunyaPromptName) throw new Error(`${question.id}: kunya prompt name is blank.`);
    const promptName = normalizeArabic(profile.kunyaPromptName);
    const answerVariants = answer.split(/[,،]|(?:\s+(?:ويقال|وقيل)\s*:\s*)/u)
      .map(normalizeArabic).filter(Boolean);
    if (answerVariants.some((variant) => promptName.includes(variant))) {
      throw new Error(`${question.id}: the kunya answer leaks through the prompt name.`);
    }
  }
}

function normalizeArabic(value) {
  return String(value || "").normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/gu, "")
    .replace(/[أإآ]/gu, "ا").replace(/[ىي]/gu, "ي")
    .replace(/\b(?:ابي|ابا)\b/gu, "ابو")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function captureErrors(page, label) {
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${label} console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${label} pageerror: ${error.message}`));
}

async function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function assertCount(page, selector, expected) {
  const actual = await page.locator(selector).count();
  if (actual !== expected) throw new Error(`${selector}: expected ${expected}, found ${actual}`);
}

async function assertVisible(page, selector) {
  if (!(await page.locator(selector).isVisible())) throw new Error(`${selector} is not visible.`);
}

async function assertHidden(page, selector) {
  if (await page.locator(selector).isVisible()) throw new Error(`${selector} should be hidden.`);
}

async function assertLoadedImage(page, selector) {
  const image = page.locator(selector);
  await image.waitFor({ state: "visible" });
  await image.scrollIntoViewIfNeeded();
  await page.waitForFunction((target) => target.complete && target.naturalWidth > 0, await image.elementHandle());
}

async function assertDistinctHighlightPositions(page) {
  const positions = await page.locator(".slide-highlight").evaluateAll((items) =>
    items.map((item) => `${item.style.getPropertyValue("--x")}:${item.style.getPropertyValue("--y")}`),
  );
  if (new Set(positions).size !== positions.length) {
    throw new Error("Relationship slide highlights overlap at the same indexed box.");
  }
}

async function assertText(page, selector, expected) {
  const value = (await page.locator(selector).textContent())?.trim();
  if (value !== expected) throw new Error(`${selector}: expected ${expected}, found ${value}`);
}

async function assertTextContains(page, selector, expected) {
  const value = (await page.locator(selector).textContent())?.trim() || "";
  if (!value.includes(expected)) throw new Error(`${selector}: expected text containing ${expected}, found ${value}`);
}

async function assertDesignFrameContract(page, maximumWidth) {
  const geometry = await page.evaluate(() => {
    const headerBand = document.querySelector('[data-ui="header-band"]').getBoundingClientRect();
    const headerFrame = document.querySelector('[data-ui="header-frame"]').getBoundingClientRect();
    const mainBand = document.querySelector('[data-ui="main-band"]').getBoundingClientRect();
    const mainFrame = document.querySelector('[data-ui="main-frame"]').getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      headerBandWidth: headerBand.width,
      mainBandWidth: mainBand.width,
      headerFrameWidth: headerFrame.width,
      mainFrameWidth: mainFrame.width,
      headerFrameLeft: headerFrame.left,
      mainFrameLeft: mainFrame.left,
    };
  });
  if (Math.abs(geometry.headerBandWidth - geometry.viewport) > 1 || Math.abs(geometry.mainBandWidth - geometry.viewport) > 1) {
    throw new Error(`Stable page bands do not span the viewport: ${JSON.stringify(geometry)}.`);
  }
  if (geometry.headerFrameWidth > maximumWidth + 1 || geometry.mainFrameWidth > maximumWidth + 1 || Math.abs(geometry.headerFrameLeft - geometry.mainFrameLeft) > 1) {
    throw new Error(`Content frames are not bounded and aligned: ${JSON.stringify(geometry)}.`);
  }
}

async function assertDesignStudioDock(page) {
  const geometry = await page.evaluate(() => {
    const panel = document.getElementById("designStudio").getBoundingClientRect();
    const main = document.querySelector('[data-ui="main-band"]').getBoundingClientRect();
    const header = document.querySelector('[data-ui="header-band"]').getBoundingClientRect();
    return { viewport: innerWidth, panel: { left: panel.left, right: panel.right, width: panel.width }, mainRight: main.right, headerRight: header.right };
  });
  if (Math.abs(geometry.panel.right - geometry.viewport) > 1 || geometry.panel.width < 300 ||
      geometry.mainRight > geometry.panel.left + 1 || geometry.headerRight > geometry.panel.left + 1) {
    throw new Error(`Design Studio is not docked beside the application preview: ${JSON.stringify(geometry)}.`);
  }
}

async function assertAttribute(page, selector, attribute, expected) {
  const value = await page.locator(selector).getAttribute(attribute);
  if (value !== expected) throw new Error(`${selector}[${attribute}]: expected ${expected}, found ${value}`);
}

async function assertFocused(page, expectedId) {
  await page.waitForTimeout(120);
  const id = await page.evaluate(() => document.activeElement?.id || "");
  if (id !== expectedId) throw new Error(`Expected focus on #${expectedId}, found #${id || "(none)"}.`);
}

async function assertLocationHash(page, expected) {
  const actual = await page.evaluate(() => location.hash);
  if (actual !== expected) throw new Error(`Expected location hash ${expected}, found ${actual || "(empty)"}.`);
}

async function assertMinimumFontSize(page, selector, minimum) {
  const sizes = await page.locator(selector).evaluateAll((items) =>
    items.map((item) => Number.parseFloat(getComputedStyle(item).fontSize)),
  );
  if (!sizes.length || sizes.some((size) => !Number.isFinite(size) || size < minimum)) {
    throw new Error(`${selector}: expected every rendered font to be at least ${minimum}px, found ${sizes.join(", ")}.`);
  }
}

async function assertQuestionTypeRoles(page, expected) {
  if (await page.locator("#questionText .question-subject").count() === 0) return;
  const sizes = await page.locator("#questionText").evaluate((element) => ({
    wording: Number.parseFloat(getComputedStyle(element.querySelector(".question-wording")).fontSize),
    subject: Number.parseFloat(getComputedStyle(element.querySelector(".question-subject")).fontSize),
  }));
  if (Math.abs(sizes.wording - expected.questionEnglish) > 0.5 ||
      Math.abs(sizes.subject - expected.questionSubjectArabic) > 0.5) {
    throw new Error(`Mixed question roles do not match the design settings: ${JSON.stringify(sizes)}.`);
  }
}

async function assertAllFontSizes(page, selector, expected, label) {
  const sizes = await page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
  );
  if (!sizes.length || sizes.some((size) => !Number.isFinite(size) || Math.abs(size - expected) > 0.5)) {
    throw new Error(`${label}: expected every ${selector} to render at ${expected}px, found ${sizes.join(", ")}.`);
  }
}

async function assertNarratorCardGrid(page) {
  const geometry = await page.locator(".narrator-card-reference-host").first().evaluate((card) => {
    const root = card.shadowRoot;
    const cardBox = card.getBoundingClientRect();
    const stage = root.querySelector(".nc-stage").getBoundingClientRect();
    const canvas = root.querySelector(".nc-canvas").getBoundingClientRect();
    const identity = root.querySelector(".nc-title").getBoundingClientRect();
    const map = root.querySelector(".nc-map").getBoundingClientRect();
    const relations = root.querySelector(".nc-relations").getBoundingClientRect();
    const timeline = root.querySelector(".nc-timeline-card").getBoundingClientRect();
    const heading = root.querySelector(".nc-title");
    return {
      card: { width: cardBox.width, height: cardBox.height },
      stage: { width: stage.width, height: stage.height },
      canvas: { width: canvas.width, height: canvas.height },
      identity: { width: identity.width, height: identity.height },
      map: { width: map.width, height: map.height },
      relations: { width: relations.width, height: relations.height },
      timeline: { width: timeline.width, height: timeline.height },
      headingOverflow: heading.scrollWidth - heading.clientWidth,
      cardOverflow: Math.max(0,card.scrollWidth - card.clientWidth),
    };
  });
  if (geometry.card.height > 650 || Math.abs(geometry.stage.width - geometry.card.width) > 2 ||
      geometry.canvas.width < geometry.card.width - 2 || geometry.map.width <= 0 ||
      geometry.relations.width <= 0 || geometry.timeline.width <= 0 ||
      geometry.headingOverflow > 1 || geometry.cardOverflow > 1) {
    throw new Error(`Narrator card hierarchy overflows or is not balanced: ${JSON.stringify(geometry)}.`);
  }
}

async function assertNarratorCardContainment(page) {
  const geometry = await page.locator(".narrator-card-reference-frame").first().evaluate((frame) => {
    const parent = frame.closest(".answer-context");
    const frameBox = frame.getBoundingClientRect();
    const parentBox = parent?.getBoundingClientRect();
    return {
      frame: { left: frameBox.left, right: frameBox.right, width: frameBox.width },
      parent: parentBox ? { left: parentBox.left, right: parentBox.right, width: parentBox.width } : null,
      viewportWidth: window.innerWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  if (!geometry.parent || geometry.frame.left < geometry.parent.left - 1 ||
      geometry.frame.right > geometry.parent.right + 1 || geometry.frame.left < -1 ||
      geometry.frame.right > geometry.viewportWidth + 1 || geometry.pageOverflow > 1 ||
      (geometry.viewportWidth >= 1200 && geometry.frame.width < geometry.viewportWidth * .72)) {
    throw new Error(`Narrator card escaped its parent or viewport: ${JSON.stringify(geometry)}.`);
  }
}

async function assertNarratorCardResponsiveFit(page) {
  const geometry = await page.locator(".narrator-card-reference-frame").first().evaluate((frame) => ({
    frameClientWidth: frame.clientWidth,
    frameScrollWidth: frame.scrollWidth,
    pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    overflowX: getComputedStyle(frame).overflowX,
  }));
  if (geometry.frameScrollWidth > geometry.frameClientWidth + 1 ||
      geometry.pageOverflow > 1 || geometry.overflowX === "scroll") {
    throw new Error(`Narrator card did not fit its responsive container: ${JSON.stringify(geometry)}.`);
  }
}

async function assertNarratorCardVisualThresholds(page, fixtureSelector = "") {
  const hostSelector = `${fixtureSelector} .narrator-card-reference-host`.trim();
  const report = await page.locator(hostSelector).first().evaluate((host) => {
    const root = host.shadowRoot;
    const groups = {
      grade: [".nc-grade-item:not(.is-selected)", ".nc-grade-marker", ".nc-grade-value", ".nc-grade-caveat"],
      timeline: [".nc-timeline-title", ".nc-timeline-label", ".nc-timeline-death-label", ".nc-timeline-birth-missing", ".nc-timeline-uncertainty", ".nc-tabaqa-chip", ".nc-era-group"],
      relations: [".nc-relations-title", ".nc-rel-eyebrow", ".nc-rel-name"],
      identity: [".nc-tab", ".nc-generation-label", ".nc-generation-badge strong", ".nc-title", ".nc-kunya", ".nc-meta-row"],
      map: [".nc-map-tbc", ".nc-map-meta-row"],
    };
    const collisions = [];
    for (const [group, selectors] of Object.entries(groups)) {
      const boxes = selectors.flatMap((selector) => [...root.querySelectorAll(selector)])
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width && rect.height && getComputedStyle(element).visibility !== "hidden";
        }).map((element) => {
          const rect = element.getBoundingClientRect();
          return { group, selector: element.className || element.tagName, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        });
      for (let a = 0; a < boxes.length; a += 1) for (let b = a + 1; b < boxes.length; b += 1) {
        const overlapX = Math.min(boxes[a].right, boxes[b].right) - Math.max(boxes[a].left, boxes[b].left);
        const overlapY = Math.min(boxes[a].bottom, boxes[b].bottom) - Math.max(boxes[a].top, boxes[b].top);
        if (overlapX > 1 && overlapY > 1) collisions.push({ group, a: boxes[a].selector, b: boxes[b].selector, overlapX, overlapY });
      }
    }
    const core = [...root.querySelectorAll(".nc-title,.nc-kunya,.nc-generation-badge strong,.nc-meta-row,.nc-grade-item:not(.is-selected),.nc-grade-value,.nc-rel-name,.nc-map-meta-row,.nc-timeline-title,.nc-fact-body")]
      .filter((element) => element.getBoundingClientRect().width && getComputedStyle(element).visibility !== "hidden")
      .map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    const auxiliary = [...root.querySelectorAll(".nc-generation-label,.nc-grade-caveat,.nc-rel-eyebrow,.nc-timeline-label,.nc-timeline-death-label,.nc-timeline-birth-missing,.nc-tabaqa-chip,.nc-era-group")]
      .filter((element) => element.getBoundingClientRect().width && getComputedStyle(element).visibility !== "hidden")
      .map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    return {
      collisions,
      coreMinimum: Math.min(...core),
      auxiliaryMinimum: Math.min(...auxiliary),
      viewportWidth: window.innerWidth,
    };
  });
  const requiredCore = report.viewportWidth <= 600 ? 12 : 11;
  if (report.collisions.length || report.coreMinimum < requiredCore || report.auxiliaryMinimum < 10) {
    throw new Error(`Narrator card missed visual thresholds: ${JSON.stringify(report)}.`);
  }
}

async function assertNarratorCardContentFits(page, fixtureSelector = "") {
  const hostSelector = `${fixtureSelector} .narrator-card-reference-host`.trim();
  const failures = await page.locator(hostSelector).first().evaluate((host) => {
    const root = host.shadowRoot;
    const selectors = [".nc-title", ".nc-kunya", ".nc-generation-badge", ".nc-meta-row", ".nc-map-meta-row", ".nc-grade-value", ".nc-rel-name", ".nc-fact-body", ".nc-timeline-death-label", ".nc-timeline-generation"];
    return selectors.flatMap((selector) => [...root.querySelectorAll(selector)].map((element) => ({
      selector,
      horizontal: element.scrollWidth - element.clientWidth,
      vertical: element.scrollHeight - element.clientHeight,
      text: element.textContent.trim().slice(0, 80),
    }))).filter((item) => item.horizontal > 1 || item.vertical > 1);
  });
  if (failures.length) throw new Error(`Narrator card text overflow: ${JSON.stringify(failures)}.`);
}

async function assertNoShadowBoxCollisions(page, fixtureSelector, itemSelector) {
  const collisions = await page.locator(`${fixtureSelector} .narrator-card-reference-host`).evaluate((host, selector) => {
    const boxes = [...host.shadowRoot.querySelectorAll(selector)].map((element, index) => {
      const rect = element.getBoundingClientRect();
      return { index, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
    });
    const overlaps = [];
    for (let a = 0; a < boxes.length; a += 1) for (let b = a + 1; b < boxes.length; b += 1) {
      const first = boxes[a], second = boxes[b];
      if (Math.min(first.right, second.right) - Math.max(first.left, second.left) > 1 && Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top) > 1) overlaps.push([first.index, second.index]);
    }
    return overlaps;
  }, itemSelector);
  if (collisions.length) throw new Error(`Narrator-card elements overlap: ${JSON.stringify(collisions)}.`);
}

async function auditQuestionLanguage(page, language) {
  const categories = Object.keys(manifest.counts.categories).filter((category) => manifest.counts.categories[category] > 0);
  for (const category of categories) {
    await page.locator(`[data-category="${category}"]`).click();
    await assertCount(page, ".option", 4);
    const prompt = (await page.locator("#questionText").textContent())?.trim() || "";
    if (/\b(?:source|presentation)\b/i.test(prompt) || /(?:المصدر|العرض)/u.test(prompt)) {
      throw new Error(`${language}/${category}: question contains prohibited provenance language: ${prompt}`);
    }
    await page.locator(".option").first().click();
    await assertVisible(page, "#answerPanel.show");
    await page.locator('.back[data-route="home"]').click();
  }
}

async function computedFontSize(page, selector) {
  return page.locator(selector).first().evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
}

async function editorialGeometry(page) {
  return page.locator("#homeView").evaluate((view) => {
    const rect = (selector) => {
      const box = view.querySelector(selector).getBoundingClientRect();
      return { width: box.width, height: box.height, top: box.top, left: box.left };
    };
    return { hero: rect(".hero"), category: rect(".category-card"), trust: rect(".trust-item") };
  });
}

async function assertSameEditorialGeometry(page, expected, theme) {
  const actual = await editorialGeometry(page);
  for (const key of Object.keys(expected)) {
    for (const measurement of ["width", "height", "top", "left"]) {
      if (Math.abs(actual[key][measurement] - expected[key][measurement]) > 1) {
        throw new Error(`${theme}: theme changed ${key}.${measurement}: ${expected[key][measurement]} -> ${actual[key][measurement]}.`);
      }
    }
  }
}

async function assertThemeContrast(page, theme) {
  const colors = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const read = (name) => style.getPropertyValue(name).trim();
    return {
      canvas: read("--ds-canvas"), ink: read("--ds-ink"),
      accent: read("--ds-accent"), onAccent: read("--ds-on-accent"),
      reference: read("--ds-reference"), onReference: read("--ds-on-reference"),
      success: read("--ds-success"), onSuccess: read("--ds-on-success"),
      danger: read("--ds-danger"), onDanger: read("--ds-on-danger"),
    };
  });
  for (const [foreground, background] of [[colors.ink, colors.canvas], [colors.onAccent, colors.accent], [colors.onReference, colors.reference], [colors.onSuccess, colors.success], [colors.onDanger, colors.danger]]) {
    const ratio = contrastRatio(foreground, background);
    if (ratio < 4.5) throw new Error(`${theme}: contrast ${foreground} on ${background} is ${ratio.toFixed(2)}:1.`);
  }
}

function contrastRatio(first, second) {
  const luminance = (hex) => {
    const value = hex.replace("#", "");
    const channels = [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16) / 255)
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const one = luminance(first);const two = luminance(second);
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}
