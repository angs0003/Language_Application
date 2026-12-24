/* Accessibility check with axe (WCAG 2.2 level A and AA rules) on every registered screen (tests/phone/screens.js), in both languages, in light and dark mode (setting “Colours: Same as the phone”). One more test checks the default colours (dark).
   It runs once, on the Pixel 9 Pro project only (the owner uses an Android phone). It is skipped on the iPhone 15 Pro project and in the WebKit run.
   A violation that cannot be fixed at once is listed in a11y-baseline.json ("<language> <screen>|<mode>": [rule ids]): it is reported, not failed. A new violation fails the test.
   The file does not exist while there are none. Create or refresh it with: UPDATE_A11Y_BASELINE=1 npx playwright test a11y --workers=1 --project="Pixel 9 Pro" */
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;
const fs = require("fs"), path = require("path");
const BASE_FILE = path.join(__dirname, "a11y-baseline.json");
const BASELINE = fs.existsSync(BASE_FILE) ? JSON.parse(fs.readFileSync(BASE_FILE, "utf8")) : {};
const found = {};
const UPDATE = process.env.UPDATE_A11Y_BASELINE === "1";

for (const lang of ["zh", "ja"]) {
  for (const sc of require("./screens.js").selected) {
    if (sc.langs && !sc.langs.includes(lang)) continue;
    test(`a11y ${lang} ${sc.name}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "Pixel 9 Pro", "runs once, on the Pixel 9 Pro project");
      if (sc.name === "Kanji list") test.setTimeout(90000); // the Japanese kanji list takes about 27 to 35 s in axe; the default 30 s fails on a loaded machine
      await page.addInitScript(() => { window.LS_HOME = "tabs"; });
      await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
      await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
      await page.goto("/");
      await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4);
      await page.evaluate(l => { if (S.lang !== l) setLang(l); S[l].placed = true; save(); render(); }, lang);
      if (sc.setup) await page.evaluate(sc.setup);
      await page.evaluate(sc.open); await page.waitForTimeout(150);
      const report = [];
      for (const mode of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: mode });
        await page.evaluate(() => { S.settings.colours = "phone"; lsColours("phone"); });
        await expect(page.locator("html[data-theme]")).toHaveCount(0);
        const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        const key = `${lang} ${sc.name}|${mode}`, ids = [...new Set(res.violations.map(v => v.id))].sort();
        found[key] = ids;
        const fresh = ids.filter(id => !(BASELINE[key] || []).includes(id));
        res.violations.filter(v => fresh.includes(v.id)).forEach(v => report.push(`${key}: ${v.id} (${v.impact}): ${v.help}; e.g. ${v.nodes[0].target.join(" ")}`));
      }
      if (!UPDATE) expect(report, "new accessibility violations").toEqual([]);
    });
  }
}
test("a11y default colours are dark", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "Pixel 9 Pro", "runs once, on the Pixel 9 Pro project");
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => { window.LS_HOME = "tabs"; });
  await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
  await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await page.goto("/");
  await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(res.violations.map(v => v.id)).toEqual([]);
});
test.afterAll(({}, testInfo) => {
  if (UPDATE && testInfo.project.name === "Pixel 9 Pro") {
    const out = {}; Object.keys(found).sort().forEach(k => { if (found[k].length) out[k] = found[k]; });
    if (Object.keys(out).length) fs.writeFileSync(BASE_FILE, JSON.stringify(out, null, 1) + "\n"); else if (fs.existsSync(BASE_FILE)) fs.unlinkSync(BASE_FILE);
  }
});
