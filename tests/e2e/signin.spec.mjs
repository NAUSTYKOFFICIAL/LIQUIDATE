// Sign-in and per-user setup: password reset, first-run wizard for a second person,
// their own AI key, their own sites, and neither person seeing the other's items or key.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, writeOne, closeEditor, watchErrors, email, signUp, createHousehold } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("forgot password: reset link sets a new password, old one stops working", async ({ browser }) => {
  const p = await browser.newPage(); const errs = watchErrors(p);
  const e = await owner(p, "reset");
  await p.evaluate(() => { localStorage.removeItem("mock-session"); }); await p.goto("/");
  await expect(p.locator("#gEmail")).toBeVisible();
  await p.click("#gForgot");
  await expect(p.locator("#gateMsg")).toContainText("Type your email");
  await p.fill("#gEmail", e); await p.click("#gForgot");
  await expect(p.locator("#gateMsg")).toContainText("reset link is on its way");
  const t = (await state()).lastRecover; expect(t).toBeTruthy();
  await p.goto("/?reset=1#type=recovery&mock_token=" + t);
  await expect(p.locator("h2", {hasText: "Set a new password"})).toBeVisible();
  await p.fill("#gPw", "newpassword99"); await p.click("#gGo");
  await expect(p.locator("#gate")).toBeHidden();
  // sign in fresh with the new password; the old one is refused
  const q = await browser.newPage(); const errs2 = watchErrors(q);
  await q.goto("/");
  await q.fill("#gEmail", e); await q.fill("#gPw", "password123"); await q.click("#gGo");
  await expect(q.locator("#gateMsg")).toContainText("don't match");
  await q.fill("#gPw", "newpassword99"); await q.click("#gGo");
  await expect(q.locator("#gate")).toBeHidden();
  expect(errs).toEqual([]); expect(errs2.filter(x => !/400/.test(x))).toEqual([]);
});

test("second user: wizard, AI not connected until their own key, own sites, can't see the owner's items or key", async ({ browser }) => {
  // Sam: server key is theirs alone
  const a = await browser.newPage(); const errsA = watchErrors(a);
  const sam = await owner(a, "sam");
  await mock("/_ai", {byoOnly: true, serverEmail: sam});
  await a.reload(); await expect(a.locator("#gate")).toBeHidden();
  await expect(a.locator("#aiConn")).toBeHidden();
  await writeOne(a); await closeEditor(a);

  // Tester: fresh account, wizard on
  const b = await browser.newPage();
  await b.addInitScript(() => { window.__wizOn = true; });
  const errsB = watchErrors(b);
  await owner(b, "tester");
  await expect(b.locator("#wiz")).toBeVisible();
  await b.locator('.wsite input[value="ebay"]').uncheck();
  await b.locator('.wsite input[value="craigslist"]').check();
  await b.click("#wizNext");
  await expect(b.locator("#wizBody")).toContainText("Get my free key");
  await expect(b.locator("#wizBody")).toContainText("Google may use what you send");
  await b.click("#wizX");
  // not connected: banner shows, and writing is refused with a clear message
  await expect(b.locator("#aiConn")).toBeVisible();
  await go(b, "vShoot"); await shoot(b, ["p1.jpg"]);
  await b.click("#reviewBtn"); await b.click("#write");
  await expect(b.locator("#toast")).toContainText("Connect your AI");
  // connect through the banner; a rejected key is caught, a good key works
  await go(b, "vShoot"); await b.click("#aiConn");
  await expect(b.locator("#wizBody")).toContainText("Get my free key");
  await b.fill("#wizKey", "AIzaBAD-KEY-0123456789abcdef"); await b.click("#wizSave");
  await expect(b.locator("#wizKeyNote")).toContainText("rejected");
  await b.fill("#wizKey", "AIzaGOOD-KEY-0123456789wxyz"); await b.click("#wizSave");
  await expect(b.locator("#wizBody")).toContainText("You're set");
  await b.click("#wizDone");
  await expect(b.locator("#aiConn")).toBeHidden();
  await b.click("#reviewBtn"); await b.click("#write");
  await expect(b.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(b.locator("#posts")).not.toContainText("Post to eBay");
  await closeEditor(b);
  // the tester's AI calls ran on the tester's key, not Sam's
  const st = await state();
  const testerUid = st.users.find(u => u.email !== sam && u.email.startsWith("tester")).uid;
  expect(Object.keys(st.ai.keys)).toEqual([testerUid]);
  // each sees only their own items
  expect(await b.evaluate(() => liqT.count())).toBe(1);
  expect(await a.evaluate(() => liqT.count())).toBe(1);
  await a.reload(); await expect(a.locator("#gate")).toBeHidden();
  await go(a, "vSetup");
  await expect(a.locator("#aiBox")).toContainText("AI is on, using your server key");
  await expect(a.locator('#siteSw [data-sw="ebay"]')).toBeChecked();
  expect(await b.content()).not.toContain("AIzaGOOD-KEY");
  await mock("/_ai", {byoOnly: false});
  expect(errsA).toEqual([]); expect(errsB).toEqual([]);
});

test("iPhone in Safari: sign-in screen says to add to the Home Screen first; Android doesn't", async ({ page }, info) => {
  const errs = watchErrors(page);
  await page.goto("/");
  await expect(page.locator("#gEmail")).toBeVisible();
  if (info.project.name === "iphone") await expect(page.locator("#gA2hs")).toContainText("Add to Home Screen");
  else await expect(page.locator("#gA2hs")).toHaveCount(0);
  await page.click("#gUp");
  if (info.project.name === "iphone") await expect(page.locator("#gA2hs")).toBeVisible();
  expect(errs).toEqual([]);
});
