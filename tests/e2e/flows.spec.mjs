// The core flows, done the way a person does them on a phone, with menus folded as they are by default.
// Every publish waits for these to pass (see .github/workflows).
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, closeEditor, watchErrors } from "./helpers.mjs";

test.beforeEach(async ({ page }) => { await mock("/_reset"); await page.addInitScript(() => { window.__simple = true; }); });

const errorsLogged = page => page.evaluate(() => JSON.parse(localStorage.getItem("liq-errors") || "[]"));

test("split: shoot one pedal, add a group photo later, split into two listings", async ({ page }) => {
  test.setTimeout(120_000);
  const errs = watchErrors(page);
  await owner(page, "splitphone");
  await mock("/_ai", {scene: "pedals"});
  // a full shot list of the first pedal (5 photos), then write it
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg", "p2.jpg", "p3.jpg", "p4.jpg", "p5.jpg"]);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  // later: Add photos with one picture of both pedals side by side (the 6th photo)
  await page.setInputFiles("#addPh", "tests/fixtures/pedals.jpg");
  await expect(page.locator("#toast")).toContainText("1 photo added");
  await expect(page.locator("#edPics figure")).toHaveCount(6);
  // More > Split
  await page.locator("#moreAct summary").click();
  await page.click("#splitBtn2");
  await expect(page.locator("#splitNote")).toContainText("Found 2", {timeout: 20_000});
  await expect(page.locator("#splitRows .srow")).toHaveCount(2);
  const before = (await state()).ai.calls.length;
  await page.click("#mYes");
  await expect(page.locator("#toast")).toContainText("2 listings added", {timeout: 30_000});
  // both pedals are listed, each on its own, and the original lot is gone
  await expect(page.locator("#list .item")).toHaveCount(2);
  await expect(page.locator("#list")).toContainText("Boss DS-1");
  await expect(page.locator("#list")).toContainText("Blue chorus pedal");
  await expect(page.locator("#dupBar")).toBeHidden();
  // each listing was written from photos that included its crop and the group photo
  const writes = (await state()).ai.calls.slice(before).filter(c => c.solo);
  expect(writes.length).toBe(2);
  for (const w of writes) expect(w.wide).toBeGreaterThan(0);
  // each new listing has its own cropped photo first, plus all the originals
  await page.locator("#list .item").first().click();
  await expect(page.locator("#edPics figure")).toHaveCount(7);
  await closeEditor(page);
  // still there after reopening the app
  await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vPile");
  await expect(page.locator("#list .item")).toHaveCount(2);
  expect(await errorsLogged(page)).toEqual([]);
  expect(errs).toEqual([]);
});

test("shoot, list and sell one item end to end, surviving app restarts", async ({ page }) => {
  test.setTimeout(120_000);
  const errs = watchErrors(page);
  await owner(page, "flow");
  // shoot: three shots, close the app half way, the photos are still there
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg", "p2.jpg"]);
  await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vShoot");
  await shoot(page, ["p3.jpg"]);
  await expect(page.locator("#shotCount")).toContainText("3 photos saved");
  // the AI writes the listing
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#edHead")).toHaveText("Undecided");
  await expect(page.locator("#edPics figure")).toHaveCount(3);
  // list: Sell it, tap a site to copy its listing, mark it posted
  await page.click('#statusBtns [data-s="sell"]');
  await expect(page.locator("#edHead")).toHaveText("Ready to post");
  await page.click('#posts [data-copy="body"]');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Fender Blues Junior");
  await page.locator("#posts [data-mark]").first().click();
  await expect(page.locator("#edHead")).toHaveText("Listed");
  // a restart keeps it listed
  await closeEditor(page);
  await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vPile");
  await expect(page.locator("#stats")).toContainText("1listed");
  await page.locator("#list .item").first().click();
  await expect(page.locator("#edHead")).toHaveText("Listed");
  // sell: buyer coming, then sold for $350
  await page.click('#statusBtns [data-s="pending"]');
  await expect(page.locator("#edHead")).toHaveText("Buyer coming");
  await page.click('#statusBtns [data-s="sold"]');
  await page.fill("#soldAmt", "350"); await page.click("#mYes");
  await page.locator("#mNo").click({timeout: 3000}).catch(() => {});   // take-down checklist, if it shows
  await expect(page.locator("#stats")).toContainText("$350");
  const s = await state();
  const doc = s.docs.find(d => d.path === "items");
  expect(doc.data.status).toBe("sold");
  expect(await errorsLogged(page)).toEqual([]);
  expect(errs).toEqual([]);
});
