// Selling tools: product lookup from a barcode, photo straighten and crop, shelf tags, profit over cost, relist.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, writeOne, closeEditor, watchErrors } from "./helpers.mjs";

test.beforeEach(async ({ page }) => {
  await mock("/_reset");
  await page.route("https://api.upcitemdb.com/**", r => r.fulfill({status: 200, contentType: "application/json", headers: {"Access-Control-Allow-Origin": "*"},
    body: JSON.stringify({items: [{title: "Boss DS-1 Distortion Pedal", brand: "Boss", model: "DS-1", lowest_recorded_price: 49.99, highest_recorded_price: 69.99}]})}));
});

test("photo cleanup finds a tilt and crops a plain backdrop to the item", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await page.waitForFunction(() => window.liqT?.cleanPlan);
  const r = await page.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 800; c.height = 600; const g = c.getContext("2d");
    g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, 800, 600);
    g.translate(400, 300); g.rotate(5 * Math.PI / 180); g.fillStyle = "#202830"; g.fillRect(-150, -90, 300, 180); g.fillStyle = "#c33"; g.fillRect(-120, -60, 60, 40);
    const im = new Image(); im.src = c.toDataURL("image/png"); await im.decode();
    const busy = document.createElement("canvas"); busy.width = 800; busy.height = 600; const b = busy.getContext("2d");
    for (let i = 0; i < 400; i++) { b.fillStyle = `hsl(${i * 37 % 360},60%,${30 + i % 40}%)`; b.fillRect(Math.random() * 800, Math.random() * 600, 60, 40); }
    const im2 = new Image(); im2.src = busy.toDataURL("image/png"); await im2.decode();
    return {plain: liqT.cleanPlan(im), busy: liqT.cleanPlan(im2)};
  });
  expect(Math.abs(Math.abs(r.plain.angle) - 5)).toBeLessThanOrEqual(1);
  expect(r.plain.crop).not.toBeNull();
  expect(r.plain.crop.w).toBeLessThan(0.85);
  expect(r.busy.crop).toBeNull();   // a cluttered backdrop is never cropped
  expect(errs).toEqual([]);
});

test("new photos are cleaned in the background, and Undo cleanup restores them", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page);
  await expect.poll(() => page.evaluate(() => (liqT.cur() && document.getElementById("unbright").hidden === false)), {timeout: 15_000}).toBe(true);
  await page.locator("#fPhoto summary").click();
  await expect(page.locator("#autoClean")).toBeChecked();
  await page.click("#unbright");
  await expect(page.locator("#toast")).toContainText("original photos");
  await page.locator("#autoClean").uncheck();
  expect(await page.evaluate(() => localStorage.getItem("liq-autoclean"))).toBe("0");
  expect(errs).toEqual([]);
});

test("barcode lookup names the exact product", async ({ page }) => {
  await owner(page);
  await page.waitForFunction(() => window.liqT?.upcLookup);
  const p = await page.evaluate(() => liqT.upcLookup("012345678905"));
  expect(p.t).toBe("Boss DS-1 Distortion Pedal");
  expect(p.m).toBe("DS-1");
  expect(await page.evaluate(() => liqT.upcLookup("abc"))).toBeNull();
});

test("shelf tag follows the item, shows when it sells, and profit counts what you paid", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vShoot");
  await page.fill("#shotRoom", "Garage"); await page.locator("#shotRoom").dispatchEvent("change");
  await page.fill("#shotSpot", "Bin 3"); await page.locator("#shotSpot").dispatchEvent("change");
  await writeOne(page);
  expect(await page.evaluate(() => liqT.cur().ins.spot)).toBe("Bin 3");
  await expect(page.locator("#insSpot")).toHaveValue("Bin 3");
  await closeEditor(page);
  await expect(page.locator("#list .item").first()).toContainText("Garage · Bin 3");
  await page.locator("#list .item").first().click();
  await page.click('#statusBtns [data-s="sold"]');
  await expect(page.locator("#modalBody")).toContainText("Find it: Garage · Bin 3");
  await page.fill("#soldAmt", "250"); await page.fill("#soldPaid", "100");
  await page.click("#mYes");
  await expect(page.locator("#editor")).toBeHidden();
  await expect.poll(async () => (await state()).docs.find(d => d.path === "items").data.ins?.paid, {timeout: 20_000}).toBe(100);
  await page.evaluate(() => document.getElementById("earnBtn").click());
  await expect(page.locator("#modalBody")).toContainText("Profit over what you paid");
  await expect(page.locator("#modalBody")).toContainText("$150");
  expect(errs).toEqual([]);
});

test("a week-old listing offers a one-tap relist, with or without AI", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page);
  const id = await page.evaluate(async () => { const c = liqT.cur(), t = Date.now() - 9 * 864e5; await liqT.save({...c, status: "posted", listedAt: t, posted: {facebook: t}, autoDrop: false}); return c.id; });
  await closeEditor(page);
  await page.evaluate(id => liqT.open(id), id);
  await expect(page.locator("#relistPlain")).toBeVisible();
  const calls = (await state()).ai.calls.length;
  await page.click("#relistPlain");
  await expect(page.locator("#toast")).toContainText("Ready to relist");
  expect((await state()).ai.calls.length).toBe(calls);   // "as is" uses no AI
  expect(await page.evaluate(id => liqT.item(id).reposts, id)).toBe(1);
  expect(await page.evaluate(id => liqT.item(id).status, id)).toBe("draft");
  expect(await page.evaluate(id => Object.keys(liqT.item(id).posted || {}).length, id)).toBe(0);
  expect(errs).toEqual([]);
});
