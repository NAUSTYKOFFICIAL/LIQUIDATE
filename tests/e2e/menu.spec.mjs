// The item screen as a menu (the default for real users; most tests run with "Show all options" on).
import { test, expect } from "@playwright/test";
import { mock, owner, writeOne, clipped, watchErrors } from "./helpers.mjs";

test.beforeEach(async ({ page }) => { await mock("/_reset"); await page.addInitScript(() => { window.__simple = 1; try { localStorage.setItem("liq-expand", "0"); } catch {} }); });

test("item screen is a short menu; tap a row to open that part, Back returns", async ({ page }, info) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page, ["p1.jpg", "p2.jpg"], false);
  const ed = page.locator("#editor");
  await expect(ed).toHaveClass(/menu/);
  await expect(page.locator("#edMenu .mrow")).toHaveCount(9);
  await expect(page.locator("#desc")).toBeHidden();                       // parts are behind their rows
  await expect(page.locator("#statusBtns [data-s=sell] .tip")).toContainText("post it");   // plain-words line under the button
  expect(await clipped(page)).toEqual([]);
  await page.screenshot({path: `test-results/screens/${info.project.name}-menu-1.png`});
  await page.locator("#edMenu").scrollIntoViewIfNeeded(); await page.screenshot({path: `test-results/screens/${info.project.name}-menu-2.png`});
  await page.locator("#statusBtns").scrollIntoViewIfNeeded(); await page.screenshot({path: `test-results/screens/${info.project.name}-menu-3.png`});

  await page.click('#edMenu [data-pg="photos"]');
  await expect(page.locator("#pgHead")).toContainText("Photos");
  await expect(page.locator("#edHead")).toHaveText("Undecided");
  await expect(page.locator("#delRe")).toBeVisible();
  await expect(page.locator("#statusBtns")).toBeHidden();
  await expect(page.locator("#title")).toBeHidden();
  expect(await clipped(page)).toEqual([]);
  await page.waitForTimeout(400); await page.screenshot({path: `test-results/screens/${info.project.name}-menu-photos.png`});
  await page.click("#back");                                              // Back goes to the menu, not out of the item
  await expect(ed).toBeVisible(); await expect(page.locator("#edHead")).toHaveText("Undecided");
  await expect(page.locator("#edMenu")).toBeVisible();

  await page.click('#edMenu [data-pg="replies"]');
  await expect(page.locator("#replies")).toBeVisible();
  await page.click("#back");
  await page.click('#edMenu [data-pg="desc"]');
  await page.fill("#desc", "Works great, includes cable");
  await page.click("#back");
  await expect(page.locator('#edMenu [data-pg="desc"] .tip')).toContainText("Works great");
  await page.click("#back");                                              // second Back closes the item
  await expect(ed).toBeHidden();
  expect(errs).toEqual([]);
});
