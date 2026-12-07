import { test, expect } from "@playwright/test";
import { watchErrors, owner, writeOne, go, noOverflow } from "./helpers.mjs";
const clip = page => page.evaluate(() => navigator.clipboard.readText());

test("after the sale: replies, lowball polite no, delisted, sold-on sync, pickup slots, eBay label, alerts", async ({ page }) => {
  const errs = watchErrors(page);
  // headless Chromium can't grant notifications on http, so stand in for the phone's permission prompt
  await page.addInitScript(() => { window.__notes = []; window.Notification = class { constructor(t, o){ window.__notes.push(t); } static permission = "default"; static requestPermission(){ Notification.permission = "granted"; return Promise.resolve("granted"); } }; });
  await owner(page, "aftersale");
  await go(page, "vSetup");
  await page.fill("#homeAddr", "9 Elm St, Springfield IL"); await page.press("#homeAddr", "Tab");
  // alerts: all off by default, one switch per kind
  await page.locator("#fAlerts summary").click();
  await expect(page.locator("#alertSum")).toHaveText("all off");
  await expect(page.locator("#alertSw [data-al]")).toHaveCount(5);
  expect(await page.locator("#alertSw [data-al]:checked").count()).toBe(0);
  await page.locator('#alertSw [data-al="pickup"]').click();
  await expect(page.locator("#alertSum")).toHaveText("1 on");
  expect(await page.evaluate(() => Notification.permission)).toBe("granted");
  expect(await noOverflow(page)).toBe(true);

  await writeOne(page);
  for (const k of ["facebook", "ebay"]) { const b = page.locator(`#posts [data-mark="${k}"]`); if (await b.count()) await b.click(); }
  // eBay label
  await page.locator("#dLogi summary").click();
  await page.fill("#lLb", "5.25"); await page.press("#lLb", "Tab");
  await page.fill("#lBox", "18x14x10"); await page.press("#lBox", "Tab");
  await page.click("#ebayLbl");
  expect(await clip(page)).toMatch(/Package: 18 x 14 x 10 in\nWeight: 5 lb 4 oz/);
  // lowball: checks on paste, offers a polite no
  await page.locator("summary", {hasText: "Quick replies"}).click();
  await page.fill("#buyerMsg", "would you take $20?");
  await expect(page.locator("#chkOut .scan.warn")).toContainText("Lowball");
  await page.click("#chkNope");
  expect(await clip(page)).toMatch(/pass at \$20/);
  // a site email: listing removed from eBay
  await page.fill("#buyerMsg", "eBay: We removed your listing because it violates our policy on electronics.");
  await expect(page.locator("#chkOut")).toContainText("eBay: removed by the site");
  await page.click("#offYes");
  await expect(page.locator("#posts")).toContainText("Came down");
  await expect(page.locator('#posts [data-mark="ebay"]')).toHaveText("Relisted it");
  // pickup slots: offer 2, buyer picks one, then the address
  await page.click('#statusBtns [data-s="pending"]');
  await expect(page.locator("#replies .reply").first()).toContainText("Pending");
  const slots = page.locator("#pkSlots [data-slot]");
  await slots.nth(0).click(); await slots.nth(2).click();
  await expect(page.locator("#pkSlots .yel")).toHaveCount(2);
  await page.click("#pkPropose");
  expect(await clip(page)).toMatch(/1\) .*2\) .*Reply with the number/s);
  await expect(page.locator("#pkAfter")).toBeHidden();
  await page.click("#pkConfirm");
  await page.locator("#slotPick [data-sp]").nth(1).click();
  await expect(page.locator("#pkAfter")).toBeVisible();
  await expect(page.locator("#pkSlots")).toBeHidden();
  await page.click("#pkAddr");
  expect(await clip(page)).toContain("9 Elm St");
  expect(await noOverflow(page)).toBe(true);
  // sold on Facebook: takedown lists only what's left
  await page.click('#statusBtns [data-s="sold"]');
  await expect(page.locator("#modal #soldOn")).toHaveCount(0); // only one site still up
  await page.click("#mYes");
  await expect(page.locator("#tdRows [data-td]")).toHaveCount(1);
  await page.locator('#tdRows [data-td="facebook"]').check();
  await expect(page.locator("#toast")).toContainText("All listings are down");
  expect(errs).toEqual([]);
});

test("sold on eBay: eBay is already ticked, the rest are listed to take down", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "soldon");
  await writeOne(page);
  for (const k of ["facebook", "craigslist", "ebay"]) { const b = page.locator(`#posts [data-mark="${k}"]`); if (await b.count()) await b.click(); }
  await page.click('#statusBtns [data-s="sold"]');
  await page.click('#soldOn [data-on="ebay"]');
  await page.click("#mYes");
  await expect(page.locator("#modalBody h2")).toContainText("Sold on eBay");
  await expect(page.locator("#tdRows [data-td]")).toHaveCount(2);
  await page.click("#tdReply");
  expect(await clip(page)).toMatch(/sold/);
  await page.click("#mNo");
  expect(errs).toEqual([]);
});
