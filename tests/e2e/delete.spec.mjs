// Delete an item, from the button under its photos or from More, with the photos going too.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, writeOne, watchErrors } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("Delete and reshoot removes the item and its photos, then opens the camera on a fresh item", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page, ["p1.jpg", "p2.jpg"], false);
  await page.evaluate(() => { const it = liqT.cur(); return liqT.save({...it, shotCat: "music", ins: {...(it.ins || {}), room: "Garage"}}); });
  await expect.poll(async () => (await state()).files.length, {timeout: 30_000}).toBeGreaterThan(0);   // photos backed up
  expect((await state()).docs.filter(d => /items/.test(d.path)).length).toBe(1);
  await expect(page.locator("#delRe")).toBeVisible();
  await page.click("#delRe");
  await expect(page.locator("#modal")).toContainText("Delete this item?");
  await expect(page.locator("#modal")).toContainText("2 photos will be deleted too");
  await page.click("#mNo");                                              // Keep it: nothing happens
  await expect(page.locator("#editor")).toBeVisible();
  expect(await page.evaluate(() => liqT.count())).toBe(1);

  await page.click("#delRe");
  const chooser = page.waitForEvent("filechooser");
  await page.click("#mYes");                                             // Delete and reshoot
  await chooser;                                                         // the camera opened
  await expect(page.locator("#editor")).toBeHidden();
  await expect(page.locator("#vShoot")).toBeVisible();
  await expect(page.locator("#shotCat")).toHaveValue("music");          // same shot list as the deleted item
  await expect.poll(() => page.evaluate(() => liqT.count())).toBe(0);
  await expect.poll(async () => (await state()).files.length, {timeout: 15_000}).toBe(0);   // backup photos gone
  await expect.poll(async () => (await state()).docs.filter(d => /items/.test(d.path)).length).toBe(0);   // gone from the cloud too
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.liqT ? liqT.count() : -1)).toBe(0);   // it doesn't come back
  expect(errs).toEqual([]);
});

test("Delete from More warns about live listings and asks first", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page);
  await page.evaluate(() => { const it = liqT.cur(); return liqT.save({...it, posted: {facebook: Date.now()}, status: "posted"}); });
  await page.evaluate(() => liqT.open(liqT.newest()[0]));
  await page.locator("#moreAct summary").click();
  await page.click("#statusBtns #del");
  await expect(page.locator("#modal")).toContainText("still posted on");
  await page.click("#mDel");
  await expect(page.locator("#editor")).toBeHidden();
  await expect(page.locator("#vShoot")).toBeHidden();                    // plain Delete stays in Inventory
  await expect.poll(() => page.evaluate(() => liqT.count())).toBe(0);
  expect(errs).toEqual([]);
});
