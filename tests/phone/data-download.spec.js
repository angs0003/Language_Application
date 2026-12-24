/* Settings > Your data > Download my data in a real browser: the file arrives with the right name and content, and nothing is sent. */
const { test, expect } = require("@playwright/test");
const fs = require("fs");
for (const lang of ["ja", "zh"]) {
  test(`${lang} Settings: Download my data`, async ({ page }) => {
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.route("**/config.js", r => r.fulfill({ contentType: "text/javascript", body: "window.LS_CONFIG={};" }));
    await page.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await page.goto("/");
    await page.waitForFunction(() => document.querySelectorAll(".tabb").length === 4);
    await page.evaluate(l => { if (S.lang !== l) setLang(l); S[l].placed = true; S.zh.srs["你好"] = { b: 2, d: 5, u: 6 }; S.ja.srs["水"] = { b: 3, d: 7, u: 8 }; save(); }, lang);
    await page.locator("[aria-label='Profile and settings']").click();
    const before = await page.evaluate(() => JSON.stringify(S));
    const sent = []; page.on("request", r => { if (!r.url().startsWith("blob:")) sent.push(r.url()); });
    const waiting = page.waitForEvent("download");
    await page.locator("button", { hasText: "Download my data" }).click();
    const file = await waiting;
    const name = await page.evaluate(() => dataFileName(new Date()));
    expect(file.suggestedFilename()).toBe(name);
    const data = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    expect(JSON.stringify(data.progress)).toBe(before);
    await expect(page.locator("#main [role=status]")).toHaveText(`The file ${name} was made on this device.`);
    // The card with the message line fits the phone, also with a wide font (the long file name has to wrap). The generic checks of Settings are in phone.spec.js.
    const btn = await page.locator("button", { hasText: "Download my data" }).boundingBox();
    expect(btn.width).toBeGreaterThanOrEqual(44); expect(btn.height).toBeGreaterThanOrEqual(44);
    const over = () => page.evaluate(vw => document.documentElement.scrollWidth - vw, page.viewportSize().width);
    expect(await over(), "sideways scroll").toBeLessThanOrEqual(1);
    await page.addStyleTag({ content: "*{font-family:'Courier New',monospace !important}" });
    expect(await over(), "sideways scroll with a wide font").toBeLessThanOrEqual(1);
    expect(await page.locator(".btn.pri:visible").count(), "primary buttons").toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => JSON.stringify(S)), "progress is unchanged").toBe(before);
    expect(await page.evaluate(() => view.s), "Settings stays open").toBe("settings");
    expect(sent, "requests after the tap").toEqual([]);
    expect(errors, "script errors").toEqual([]);
  });
}
