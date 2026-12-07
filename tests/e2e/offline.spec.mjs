// Offline: edits queue on the phone and sync later; AI fails gracefully; the installed app opens with no signal.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, writeOne, closeEditor, watchErrors } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("edits made offline sync when the signal comes back", async ({ page, context }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page); await closeEditor(page);
  await context.setOffline(true);
  await page.locator("#list .item").first().click();
  await page.fill("#price", "275"); await page.fill("#title", "Fender Blues Jr offline edit");
  await closeEditor(page);
  await go(page, "vSetup");
  await expect(page.locator("#syncState")).toContainText("Offline");
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith("liq-outbox:"))) || "{}")).length)).toBeGreaterThan(0);
  expect((await state()).docs.find(d => d.path === "items").data.price).not.toBe(275);
  // still there after closing the app while offline
  await context.setOffline(false);
  await expect.poll(async () => (await state()).docs.find(d => d.path === "items").data.price, {timeout: 25_000}).toBe(275);
  expect((await state()).docs.find(d => d.path === "items").data.title).toBe("Fender Blues Jr offline edit");
  await expect(page.locator("#syncState")).toContainText("Everything is synced", {timeout: 20_000});
  expect(errs).toEqual([]);
});

test("writing listings offline keeps the photos, says why, and writes them once back online", async ({ page, context }) => {
  await owner(page);
  await go(page, "vShoot"); await shoot(page, ["p1.jpg", "p2.jpg"]);
  await context.setOffline(true);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#toast")).toContainText("offline");
  await expect(page.locator("#shotCount")).toHaveText("2 photos saved, 1 item");
  // back online: the waiting listing gets written without tapping Write again
  await context.setOffline(false);
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
});

test("installed app opens with no signal (service worker)", async ({ page, context }) => {
  await context.addCookies([{name: "sw", value: "1", url: "http://localhost:4173"}]);
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page); await closeEditor(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#gate")).toBeHidden({timeout: 15_000});
  await go(page, "vPile");
  await expect(page.locator("#list .item")).toHaveCount(1);
  await context.setOffline(false);
  expect(errs.filter(e => !/fetch|network|offline/i.test(e))).toEqual([]);
});

test("manifest and icons are valid for install", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone"); expect(m.start_url).toBeTruthy();
  expect(m.icons.some(i => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
  for (const i of m.icons) expect((await request.get("/" + i.src)).status()).toBe(200);
  expect((await request.get("/icons/apple-touch-icon.png")).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
});
