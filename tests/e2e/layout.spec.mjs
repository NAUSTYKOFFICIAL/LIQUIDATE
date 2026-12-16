// Phone-size checks: every screen fits the width (no sideways scrolling), key controls are thumb-sized,
// and a screenshot of each screen is saved under test-results/screens/ for a visual once-over.
import { test, expect } from "@playwright/test";
import { mock, owner, go, writeOne, closeEditor, noOverflow, watchErrors, clipped } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });
const snap = (page, info, name) => page.screenshot({path: `test-results/screens/${info.project.name}-${name}.png`});

test("all screens fit the phone", async ({ page }, info) => {
  const errs = watchErrors(page);
  await page.goto("/");
  await expect(page.locator("#gEmail")).toBeVisible();
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "1-signin");
  await page.click("#gUp"); await page.fill("#gEmail", `l${Date.now()}@example.com`); await page.fill("#gPw", "password123"); await page.click("#gGo");
  await expect(page.locator("#gJoin")).toBeVisible();
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "2-household");
  await page.fill("#gHh", "Test house"); await page.fill("#gMe", "Sam"); await page.click("#gNew");
  await expect(page.locator("#gate")).toBeHidden();
  await expect(page.locator("#vShoot")).toBeVisible(); await go(page, "vSetup");
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "3-setup");
  await page.locator("#famCard").scrollIntoViewIfNeeded(); await snap(page, info, "3b-family");
  await writeOne(page);
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "5-editor");
  for (const s of ["Notes and market price", "Shipping, fees and pickup", "Quick replies to buyers"]) await page.locator("summary", {hasText: s}).first().click();
  expect(await noOverflow(page)).toBe(true);
  await page.locator("#netTbl").scrollIntoViewIfNeeded(); await snap(page, info, "6-fees");
  await page.click('#statusBtns [data-s="pending"]');
  await page.locator("#pickBox").scrollIntoViewIfNeeded(); expect(await noOverflow(page)).toBe(true); await snap(page, info, "7-pickup");
  await closeEditor(page);
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "8-pile");
  await page.click("#repBtn"); await snap(page, info, "9-report"); await page.click("#mNo");
  await go(page, "vShoot");
  expect(await noOverflow(page)).toBe(true); await snap(page, info, "4-shoot");
  // thumb-sized controls
  for (const sel of ["nav button", "#capture", "#reviewBtn:visible", "#nextItem"]) {
    const boxes = await page.locator(sel).evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    for (const h of boxes) expect(h).toBeGreaterThanOrEqual(44);
  }
  // bottom menu sits fully on screen
  const nav = await page.locator("nav.nav").boundingBox(), vp = page.viewportSize();
  expect(nav.y + nav.height).toBeLessThanOrEqual(vp.height + 1);
  expect(errs).toEqual([]);
});

test("dark mode is readable", async ({ page }, info) => {
  await page.emulateMedia({colorScheme: "dark"});
  await owner(page);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(18, 20, 24)");
  await snap(page, info, "dark-setup");
});

test("no button is cut off at the screen edge, and Delete is always in sight", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  for (const v of ["vShoot", "vSetup"]) { await go(page, v); expect(await clipped(page), v).toEqual([]); }
  await writeOne(page, ["p1.jpg", "p2.jpg"], false);
  await expect(page.locator("#statusBtns #del")).toBeVisible();          // not tucked under More
  await expect(page.locator("#delRe")).toBeVisible();
  await page.locator("#moreAct summary").click();
  expect(await clipped(page), "undecided item").toEqual([]);
  await page.click('#statusBtns [data-s="sell"]');
  await expect(page.locator("#statusBtns #del")).toBeVisible();
  expect(await clipped(page), "item to post").toEqual([]);
  await closeEditor(page); await go(page, "vPile");
  expect(await clipped(page), "inventory").toEqual([]);
  expect(errs).toEqual([]);
});
