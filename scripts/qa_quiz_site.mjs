import fs from "node:fs/promises";
import crypto from "node:crypto";
import { chromium } from "playwright";

const BASE_URL = process.env.QUIZ_BASE_URL || "http://127.0.0.1:4178";
const QA_URL = `${BASE_URL}/?qa=1`;
const OUTPUT_DIR = "outputs/site-qa";
const manifest = JSON.parse(await fs.readFile("site/data-manifest.json", "utf8"));
const portableDatabase = JSON.parse(await fs.readFile("site/quiz-database.json", "utf8"));
const builtHtml = await fs.readFile("site/index.html", "utf8");
validateEmbeddedDatabase(portableDatabase, builtHtml, manifest);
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

  await desktop.goto(QA_URL, { waitUntil: "networkidle" });
  await desktop.waitForTimeout(550);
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
  await assertCount(desktop, ".category-card", 9);
  await assertAttribute(desktop, "#soundToggle", "aria-pressed", "true");
  await desktop.screenshot({ path: `${OUTPUT_DIR}/home-desktop.png`, fullPage: true });

  await desktop.locator('[data-start="quick"]').click();
  await assertCount(desktop, ".option", 4);
  await assertFocused(desktop, "questionText");
  await desktop.locator(".option").first().click();
  await assertVisible(desktop, "#answerPanel.show");
  await assertVisible(desktop, "#nextQuestion.show");
  await assertFocused(desktop, "answerPanel");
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
  await desktop.screenshot({ path: `${OUTPUT_DIR}/directory-dialog-desktop.png`, fullPage: true });
  await desktop.locator(".dialog-close").click();
  await desktop.locator('[data-route="about"]').first().click();
  const pinnedHref = await desktop.locator("#sourceLink").getAttribute("href");
  if (!pinnedHref?.includes(manifest.sourceCommit)) {
    throw new Error("About page does not link to the pinned source commit.");
  }
  await desktop.locator(".method-note summary").click();
  await desktop.screenshot({ path: `${OUTPUT_DIR}/about-desktop.png`, fullPage: true });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  captureErrors(mobile, "mobile");
  await mobile.goto(QA_URL, { waitUntil: "networkidle" });
  await mobile.waitForTimeout(550);
  const homeOverflow = await horizontalOverflow(mobile);
  if (homeOverflow > 1) throw new Error(`Mobile home has ${homeOverflow}px horizontal overflow.`);
  await mobile.screenshot({ path: `${OUTPUT_DIR}/home-mobile.png`, fullPage: true });
  await mobile.locator('[data-start="quick"]').click();
  await assertCount(mobile, ".option", 4);
  await mobile.waitForTimeout(550);
  if (await mobile.locator(".mobile-nav").isVisible()) {
    throw new Error("Mobile navigation should not overlap an active quiz.");
  }
  const quizOverflow = await horizontalOverflow(mobile);
  if (quizOverflow > 1) throw new Error(`Mobile quiz has ${quizOverflow}px horizontal overflow.`);
  await mobile.screenshot({ path: `${OUTPUT_DIR}/quiz-mobile.png`, fullPage: true });

  if (errors.length) throw new Error(`Browser errors:\n${errors.join("\n")}`);
  console.log(JSON.stringify({
    passed: true,
    sourceCommit: manifest.sourceCommit,
    desktop: { categoryCards: 9, searchResults },
    mobile: { width: 390, homeOverflow, quizOverflow },
    database: {
      schemaVersion: portableDatabase.schemaVersion,
      questions: portableDatabase.tables.questions.length,
      values: portableDatabase.tables.values.length,
      valueSources: portableDatabase.tables.valueSources.length,
      questionOptions: portableDatabase.tables.questionOptions.length,
      precomposedQuestionStrings: 0,
    },
    screenshots: [
      `${OUTPUT_DIR}/home-desktop.png`,
      `${OUTPUT_DIR}/quiz-feedback-desktop.png`,
      `${OUTPUT_DIR}/results-desktop.png`,
      `${OUTPUT_DIR}/directory-dialog-desktop.png`,
      `${OUTPUT_DIR}/about-desktop.png`,
      `${OUTPUT_DIR}/home-mobile.png`,
      `${OUTPUT_DIR}/quiz-mobile.png`,
    ],
  }, null, 2));
} finally {
  await browser?.close();
}

function validateEmbeddedDatabase(database, html, dataManifest) {
  if (database.schemaVersion !== 2 || database.format !== "madarij-portable-relational-json") {
    throw new Error("Portable quiz database schema is invalid.");
  }
  const match = html.match(/<script id="quizDatabase" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Embedded quiz database was not found in the built HTML.");
  const embedded = JSON.parse(match[1]);
  if (JSON.stringify(embedded) !== JSON.stringify(database)) {
    throw new Error("Embedded database differs from the portable JSON export.");
  }
  const forbidden = ["prompt", "evidence", "categoryLabel", "options", "answer"];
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
  if (database.tables.questionOptions.length !== database.tables.questions.length * 4) {
    throw new Error("Portable database does not contain exactly four option links per question.");
  }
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

async function assertText(page, selector, expected) {
  const value = (await page.locator(selector).textContent())?.trim();
  if (value !== expected) throw new Error(`${selector}: expected ${expected}, found ${value}`);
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
