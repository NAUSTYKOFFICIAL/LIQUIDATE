// Stress: big piles, rapid edits, a long shooting session, and the AI daily cap.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, closeEditor, watchErrors, bgDone } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("400 items load and stay smooth", async ({ page }) => {
  test.setTimeout(120_000);
  const errs = watchErrors(page);
  await owner(page);
  const hh = Object.keys((await state()).hh)[0];
  await page.evaluate(async hh => {
    const t = JSON.parse(localStorage.getItem("mock-session")).token, thumb = "data:image/jpeg;base64," + "A".repeat(6000);
    const st = ["draft", "posted", "pending", "sold", "free"];
    await Promise.all(Array.from({length: 400}, (_, i) => fetch("/mock/docs/upsert", {method: "POST", headers: {"Content-Type": "application/json", "x-mock-token": t},
      body: JSON.stringify({hh, path: "items", id: "s" + i, data: {id: "s" + i, title: `Stress item ${i}`, status: st[i % 5], price: 10 + i, soldFor: 9 + i, site: "facebook", ship: "local", posted: i % 5 === 1 ? {facebook: Date.now() - i * 864e5} : {}, listedAt: Date.now() - (i % 30) * 864e5, created: Date.now(), updated: Date.now() - i, thumb, cond: "Good", autoDrop: true, desc: "x".repeat(400), logi: {lb: 5, vehicle: "Car", people: 1}}})})));
  }, hh);
  const t0 = Date.now();
  await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vPile"); await page.click('#tabs [data-f="draft"]');
  await expect(page.locator("#list .item")).toHaveCount(80, {timeout: 20_000});
  const loadMs = Date.now() - t0;
  const t1 = Date.now();
  for (const f of ["posted", "pending", "sold", "free", "draft"]) await page.click(`#tabs [data-f="${f}"]`);
  const tabMs = Date.now() - t1;
  console.log(`400 items: load ${loadMs} ms, 5 tab switches ${tabMs} ms`);
  expect(loadMs).toBeLessThan(10_000); expect(tabMs).toBeLessThan(5_000);
  await expect(page.locator("#toast")).toContainText(/Lowered \d+ prices toward quick sale/);
  await page.click("#repBtn"); await expect(page.locator("#modal .rep")).toContainText("Sold all time"); await page.click("#mNo");
  expect(errs).toEqual([]);
});

test("rapid typing and status flips end in the right synced state", async ({ page }) => {
  await owner(page);
  await go(page, "vShoot"); await page.setInputFiles("#cam", "tests/fixtures/p1.jpg");
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 15_000});
  await page.click('#statusBtns [data-s="sell"]');
  for (let i = 0; i < 40; i++) await page.fill("#price", String(100 + i));
  await page.click('#statusBtns [data-s="pending"]');
  await page.click('#statusBtns [data-s="posted"]');
  await page.click('#statusBtns [data-s="pending"]');
  await closeEditor(page);
  await expect.poll(async () => { const d = (await state()).docs.find(x => x.path === "items")?.data; return d && `${d.price}/${d.status}`; }, {timeout: 20_000}).toBe("139/pending");
});

test("long shooting session: 24 photos, 12 items, all written", async ({ page }) => {
  test.setTimeout(180_000);
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vShoot");
  for (let i = 0; i < 12; i++) {
    await page.setInputFiles("#cam", `tests/fixtures/p${(i % 6) + 1}.jpg`); await expect(page.locator("#toast")).toContainText("Saved");
    await page.setInputFiles("#cam", `tests/fixtures/p${((i + 1) % 6) + 1}.jpg`); await expect(page.locator("#toast")).toContainText("add a flaws or wear shot");
    await page.click("#nextItem");
  }
  // a reload mid-way doesn't lose anything: the background writer picks up where it was
  await page.reload(); await expect(page.locator("#gate")).toBeHidden(); await go(page, "vShoot");
  // if the app closed before it noted the last Done tap, that item is simply still the one being shot: finish it
  await page.waitForTimeout(3000);
  if (await page.evaluate(() => liqT.tray() > 0 && liqT.bg() === 0)) await page.click("#nextItem");
  await bgDone(page, 150_000);
  await expect.poll(() => page.evaluate(() => liqT.count())).toBe(12);
  await go(page, "vPile");
  await expect(page.locator("#list .item")).toHaveCount(12);
  await expect.poll(async () => (await state()).docs.filter(d => d.path === "items").length).toBe(12);
  expect(errs).toEqual([]);
});

test("daily AI cap stops cleanly", async ({ page }) => {
  await owner(page);
  await mock("/_ai", {limit: 1});
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg"]); await page.click("#nextItem");
  await shoot(page, ["p2.jpg"]);
  await bgDone(page);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#toast")).toContainText("usage limit", {timeout: 15_000});
  await expect(page.locator("#shotCount")).toHaveText("1 photo saved, 1 item");
  await mock("/_ai", {limit: 300});
});
