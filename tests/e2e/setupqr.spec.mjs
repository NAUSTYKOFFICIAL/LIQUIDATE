import { test, expect } from "@playwright/test";
import { watchErrors, owner, go } from "./helpers.mjs";

test("setup steps have QR codes, a QR sheet, and app QRs that pick the right store", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "qr");
  await go(page, "vSetup");
  await page.locator("#fSteps").evaluate(d => d.open = true);
  await page.click('[data-qrs="ebay"]');
  await expect(page.locator("#modalBody svg.qr")).toBeVisible();
  await expect(page.locator("#modalBody [data-sq]")).toHaveCount(2);
  await page.click("#mNo");
  await page.click("#qrSheet");
  expect(await page.locator("#modalBody svg.qr").count()).toBeGreaterThan(4);
  await page.click("#mNo");
  await page.click("#qrPhone");
  await expect(page.locator("#modalBody svg.qr")).toBeVisible();
  await page.click("#mNo");
  expect(errs).toEqual([]);
});

test("app QR link sends an Android phone to Google Play", async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile" });
  const page = await ctx.newPage();
  await page.route("https://play.google.com/**", r => r.fulfill({ body: "play" }));
  await page.goto("/?app=com.ebay.mobile");
  await expect(page).toHaveURL(/play\.google\.com\/store\/apps\/details\?id=com\.ebay\.mobile/);
  await ctx.close();
});

test("an unknown app id does not redirect, and ?view=setup opens Setup", async ({ page }) => {
  watchErrors(page);
  await owner(page, "qrv");
  await page.goto("/?app=evil.example");
  await expect(page).toHaveURL(/localhost/);
  await page.goto("/?view=setup");
  await expect(page.locator("#vSetup")).toBeVisible();
  await expect(page.locator("#fSteps")).toHaveJSProperty("open", true);
});
