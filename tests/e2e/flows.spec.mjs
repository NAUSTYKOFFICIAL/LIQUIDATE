// The core flows, done the way a person does them on a phone, with menus folded as they are by default.
// Every publish waits for these to pass (see .github/workflows).
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, closeEditor, openPart, watchErrors } from "./helpers.mjs";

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
  await openPart(page, "post");
  await page.click("#posts .pmore summary");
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

test("one photo of several items: set the count, get one listing each", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "multicount");
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg"]);
  await page.click("#reviewBtn");
  await expect(page.locator(".cntrow .cnt")).toHaveText("1");
  await page.click(".cntrow [data-cp]"); await page.click(".cntrow [data-cp]");
  await expect(page.locator(".cntrow .cnt")).toHaveText("3");
  await expect(page.locator(".cntnote")).toContainText("Check items");
  await page.click("#write");
  // the AI's finds show as cropped thumbnails with names; untick the one that isn't for sale
  await expect(page.locator("#modal h2")).toHaveText("Found 3 items", {timeout: 20_000});
  await expect(page.locator(".pvrow img")).toHaveCount(2);
  await expect(page.locator("#mYes")).toHaveText("Write 3 separate listings");
  await page.locator(".pvk").nth(2).uncheck();
  await expect(page.locator("#mYes")).toHaveText("Write 2 separate listings");
  await page.click("#mYes");
  await expect(page.locator("#vPile")).toBeVisible({timeout: 60_000});
  await expect(page.locator("#list .item")).toHaveCount(2, {timeout: 60_000});
  await expect(page.locator("#list")).toContainText("Matrix");
  await expect(page.locator("#list")).toContainText("Inception");
  await expect(page.locator("#list")).not.toContainText("Up (DVD)");
  expect(errs).toEqual([]);
});

test("box select: drag a box around each item, each box becomes its own listing", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "boxsel");
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg"]);
  await page.click("#reviewBtn");
  await page.click("[data-boxsel]");
  const img = page.locator("#bsImg"); await expect(img).toBeVisible();
  const b = await img.boundingBox();
  const drag = async (x0, y0, x1, y1) => { await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0); await page.mouse.down(); await page.mouse.move(b.x + b.width * x1, b.y + b.height * y1, {steps: 4}); await page.mouse.up(); };
  await drag(.05, .1, .45, .9); await drag(.55, .1, .95, .9);
  await expect(page.locator("#bsWrap .bpr")).toHaveCount(2);
  await expect(page.locator("#mYes")).toHaveText("Make 2 listings");
  await page.click("#mYes");
  await expect(page.locator(".cntrow .cnt")).toHaveText("2");
  await expect(page.locator("[data-boxsel]")).toHaveText("Boxes ✓ (2)");
  const before = (await state()).ai.calls.length;
  await page.click("#write");
  await expect(page.locator("#vPile")).toBeVisible({timeout: 60_000});
  await expect(page.locator("#list .item")).toHaveCount(2, {timeout: 60_000});
  expect((await state()).ai.calls.slice(before).some(c => /List every separate item|separate items for sale in these photos/.test(c.head || ""))).toBe(false);
  expect(errs).toEqual([]);
});

test("box select on a tall photo of 5 pedals: many boxes, move, resize, delete, buttons stay on screen", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "boxtall");
  await go(page, "vShoot");
  await shoot(page, ["pedals-tall.jpg"]);
  await page.click("#reviewBtn");
  await page.click("[data-boxsel]");
  const img = page.locator("#bsImg"); await expect(img).toBeVisible();
  await expect(page.locator("#mYes")).toBeInViewport();
  const b = await img.boundingBox(), vh = page.viewportSize().height;
  expect(b.y + b.height).toBeLessThanOrEqual(vh);   // the whole photo fits, no scrolling while drawing
  const P = (x, y) => [b.x + b.width * x, b.y + b.height * y];
  const drag = async (a, z) => { await page.mouse.move(...P(...a)); await page.mouse.down(); await page.mouse.move(...P(...z), {steps: 5}); await page.mouse.up(); };
  // the five pedals, laid out like the real photo
  await drag([.33, .22], [.66, .42]); await drag([.07, .45], [.40, .64]); await drag([.60, .44], [.94, .63]);
  await drag([.09, .66], [.42, .85]); await drag([.54, .64], [.86, .82]);
  await expect(page.locator("#bsWrap .bpr")).toHaveCount(5);
  // a stray tap or tiny drag doesn't add a box
  await drag([.5, .95], [.51, .955]);
  await expect(page.locator("#bsWrap .bpr")).toHaveCount(5);
  // tap box 1 to pick it, drag it to move it
  const box1 = page.locator('#bsWrap .bpr[data-k="0"]'), before = await box1.boundingBox();
  await drag([.5, .32], [.5, .30]);
  await expect(page.locator("#bsWrap .bpr.sel")).toHaveCount(1);
  const moved = await box1.boundingBox(); expect(moved.y).toBeLessThan(before.y);
  // drag its bottom-right corner to make it bigger
  const h = await page.locator("#bsWrap .bpr.sel .h.br").boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(h.x + 30, h.y + 30, {steps: 4}); await page.mouse.up();
  const grown = await box1.boundingBox(); expect(grown.width).toBeGreaterThan(moved.width + 10);
  // add a wrong sixth box, then pick it and delete it
  await drag([.05, .02], [.3, .15]);
  await expect(page.locator("#bsWrap .bpr")).toHaveCount(6);
  await page.locator('#bsWrap .bpr[data-k="5"]').click();
  await page.click("#bsDel");
  await expect(page.locator("#bsWrap .bpr")).toHaveCount(5);
  await expect(page.locator("#mYes")).toHaveText("Make 5 listings");
  await page.click("#mYes");
  await expect(page.locator(".cntrow .cnt")).toHaveText("5");
  await page.click("#write");
  await expect(page.locator("#vPile")).toBeVisible({timeout: 90_000});
  await expect(page.locator("#list .item")).toHaveCount(5, {timeout: 90_000});
  expect(errs).toEqual([]);
});

test("every dialog has a close button, and the phone Back button closes dialogs and items instead of leaving", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "backbtn");
  await go(page, "vShoot");
  await shoot(page, ["pedals-tall.jpg"]);
  await page.click("#reviewBtn");
  await page.click("[data-boxsel]");
  await expect(page.locator("#modal")).toBeVisible();
  await page.click("#mX");
  await expect(page.locator("#modal")).toBeHidden();
  await page.click("[data-boxsel]");
  await expect(page.locator("#modal")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#modal")).toBeHidden();
  await expect(page.locator("#review")).toBeVisible();   // still in the app, on the same screen
  await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 30_000});
  await page.goBack();
  await expect(page.locator("#editor")).toBeHidden();
  await expect(page.locator("#vPile")).toBeVisible();
  expect(errs).toEqual([]);
});
