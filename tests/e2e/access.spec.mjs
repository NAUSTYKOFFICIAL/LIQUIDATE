// Invite-only sign-up, one-time app invites, delete my account, and the terms page.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, writeOne, closeEditor, watchErrors, email } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });
test.afterEach(async () => { await mock("/_invite_only", {on: false}); });

test("invite-only: no invite is refused, a one-time invite link works once", async ({ browser, page }, info) => {
  const errs = watchErrors(page);
  await owner(page);
  await mock("/_invite_only", {on: true});
  await go(page, "vSetup");
  await page.click("#acInvite");
  await expect(page.locator("#acInvLink")).toBeVisible();
  const link = await page.locator("#acInvLink").inputValue();
  expect(link).toMatch(/\?invite=[A-Z0-9]{8}$/);

  // A walk-in with no invite gets a plain explanation
  const wctx = await browser.newContext(info.project.use);
  const walk = await wctx.newPage();
  await walk.goto("/"); await walk.click("#gUp");
  await expect(walk.locator("#gateBody")).toContainText("Terms of Use and Privacy");
  await walk.fill("#gEmail", email("walkin")); await walk.fill("#gPw", "password123"); await walk.click("#gGo");
  await expect(walk.locator("#gateMsg")).toContainText("Enter the invite code");
  await walk.fill("#gInv", "NOPE1234"); await walk.click("#gGo");
  await expect(walk.locator("#gateMsg")).toContainText("invite code didn't work");
  await wctx.close();

  // The friend opens the invite link: lands on sign-up with the code filled in, and gets in
  const fctx = await browser.newContext(info.project.use);
  const friend = await fctx.newPage(); const errsF = watchErrors(friend);
  await friend.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(friend.locator("#gGo")).toHaveText("Create account");
  await expect(friend.locator("#gInv")).toHaveValue(link.split("=")[1]);
  await friend.fill("#gEmail", email("friend")); await friend.fill("#gPw", "password123"); await friend.click("#gGo");
  await expect(friend.locator("#gJoin, #gNew").first()).toBeVisible();
  await fctx.close();

  // A phone that used "phone only, no account" before still lands on sign-up from an invite link
  const lctx = await browser.newContext(info.project.use);
  const loc = await lctx.newPage();
  await loc.goto("/"); await loc.click("#gLocal");
  await loc.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(loc.locator("#gGo")).toHaveText("Create account");
  await expect(loc.locator("#gInv")).toHaveValue(link.split("=")[1]);
  await lctx.close();

  // The same link can't be used twice
  const sctx = await browser.newContext(info.project.use);
  const second = await sctx.newPage();
  await second.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await second.fill("#gEmail", email("second")); await second.fill("#gPw", "password123"); await second.click("#gGo");
  await expect(second.locator("#gateMsg")).toContainText("already used");
  await sctx.close();
  expect(errs).toEqual([]); expect(errsF).toEqual([]);
});

test("delete my account removes the login, household and items", async ({ page }) => {
  const errs = watchErrors(page);
  const addr = await owner(page);
  await writeOne(page); await closeEditor(page);
  await expect.poll(async () => (await state()).docs.length).toBeGreaterThan(0);
  await go(page, "vSetup");
  await page.click("#acMore summary");
  await page.click("#acDel");
  await page.click("#delGo");                              // not typed yet: nothing happens
  await expect(page.locator("#modal")).toBeVisible();
  await page.fill("#delTyped", "delete"); await page.click("#delGo");
  await expect(page.locator("#gEmail")).toBeVisible({timeout: 15_000});
  const s = await state();
  expect(s.users.some(u => u.email === addr)).toBe(false);
  expect(Object.keys(s.hh)).toHaveLength(0);
  expect(s.docs).toHaveLength(0);
  expect(s.files).toHaveLength(0);
  expect(errs).toEqual([]);
});

test("terms and privacy page opens from Setup and loads cleanly", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vSetup");
  await page.click("#acMore summary");
  const [tp] = await Promise.all([page.context().waitForEvent("page"), page.click("#acTerms")]);
  await tp.waitForLoadState();
  await expect(tp.locator("h1")).toHaveText("Terms of Use and Privacy");
  await expect(tp.locator("body")).toContainText("never posts");
  expect(errs).toEqual([]);
});

test("Invite a friend card: QR, link and the friend's welcome", async ({ browser, page }, info) => {
  const errs = watchErrors(page);
  await owner(page, "invcard");
  await mock("/_invite_only", {on: true});
  await go(page, "vSetup");
  await expect(page.locator("#invCard")).toBeVisible();
  await page.click("#invGo");
  await expect(page.locator("#modalBody svg.qr")).toBeVisible();
  const link = await page.locator("#acInvLink").inputValue();
  expect(link).toMatch(/\?invite=[A-Z0-9]{8}$/);
  await page.click("#mNo");
  const fctx = await browser.newContext(info.project.use);
  const friend = await fctx.newPage(); watchErrors(friend);
  await friend.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(friend.locator("#gateBody h2")).toHaveText("You're invited to LiquiDate");
  await expect(friend.locator("#gInv")).toHaveValue(link.split("=")[1]);
  await fctx.close();
  expect(errs).toEqual([]);
});
