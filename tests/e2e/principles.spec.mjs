// Principles: no calls to outside companies, honest-listing rules in the AI prompt, optional donate/source/GitHub links, and erasing the phone's copy.
import { test, expect } from "@playwright/test";
import { mock, owner, go, writeOne, closeEditor, watchErrors } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("no third-party requests; About line shows, optional links stay hidden by default", async ({ page }) => {
  const errs = watchErrors(page), outside = [];
  page.on("request", r => { const u = new URL(r.url()); if (!/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:/.test(u.protocol)) outside.push(u.hostname); });
  await owner(page);
  await go(page, "vSetup");
  await expect(page.locator("#aboutLine")).toContainText("no ads or tracking");
  await expect(page.locator("#donateWrap")).toBeHidden();
  await expect(page.locator("#sourceWrap")).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("h1")).fontFamily)).toMatch(/Archivo|Exo/);
  await page.click("#fbBtn"); await expect(page.locator("#fbGh")).toHaveCount(0); await page.click("#mNo");
  expect(outside).toEqual([]);
  expect(errs).toEqual([]);
});

test("donate, source and GitHub feedback links appear when set in config", async ({ page }) => {
  const errs = watchErrors(page);
  await page.route(/\/config\.js(\?|$)/, async r => { const res = await r.fetch(); const body = (await res.text()).replace('version: "test"', 'version: "test", donateUrl: "https://ko-fi.com/example", sourceUrl: "https://github.com/example/liquidate", issuesUrl: "https://github.com/example/liquidate/issues"'); await r.fulfill({response: res, body}); });
  await owner(page);
  await go(page, "vSetup");
  await expect(page.locator("#donateLink")).toHaveAttribute("href", "https://ko-fi.com/example");
  await expect(page.locator("#sourceLink")).toHaveAttribute("href", "https://github.com/example/liquidate");
  await page.click("#fbBtn"); await page.fill("#fbTxt", "Split button missed a pedal");
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.click("#fbGh")]);
  expect(popup.url()).toContain("https://github.com/example/liquidate/issues/new?title=Split%20button%20missed%20a%20pedal");
  await popup.close();
  expect(errs).toEqual([]);
});

test("erase this phone's copy clears local data; a signed-in account's items come back from the cloud", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page); await closeEditor(page);
  await expect(page.locator("#list .item")).toHaveCount(1);
  await go(page, "vSetup");
  await page.click("#eraseGo"); await expect(page.locator("#modal")).toContainText("Erase this phone's copy?");
  await Promise.all([page.waitForEvent("load"), page.click("#mYes")]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => /^liq-(items|setup|area)/.test(k)).length)).toBe(0);
  await go(page, "vPile");
  await expect(page.locator("#list .item")).toHaveCount(1);
  expect(errs).toEqual([]);
});

test("the AI is told to list in good faith", async ({ page }) => {
  await owner(page);
  const src = await (await page.request.get("/app.js")).text();
  expect(src).toContain("GOOD FAITH:");
  expect(src).toContain("keep the flaw in and keep the listing true");
});
