// Households: a family member joins with the QR link, waits for approval, adds an item that needs
// the owner's OK, and the owner sees it with photos. Two separate phones (browser contexts).
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, writeOne, closeEditor, watchErrors, email } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("join with QR link → owner approves person → member item needs OK → owner approves item", async ({ browser, page }, info) => {
  test.setTimeout(120_000);
  const errsO = watchErrors(page);
  await owner(page);
  await go(page, "vSetup");
  const code = (await page.locator("#hhBox .code").textContent()).trim();
  await expect(page.locator("#hhBox svg.qr")).toBeVisible();
  await page.click("#hhCopy");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("?join=" + code);

  // Friend's phone
  const fctx = await browser.newContext({...info.project.use, permissions: ["clipboard-read", "clipboard-write"]});
  const friend = await fctx.newPage(); const errsF = watchErrors(friend);
  await friend.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(friend.locator("#gEmail")).toBeVisible();
  await expect(friend.locator("#gGo")).toHaveText("Create account");   // invited people land on sign-up
  await friend.fill("#gEmail", email("friend")); await friend.fill("#gPw", "password123"); await friend.click("#gGo");
  await expect(friend.locator("#gCode")).toHaveValue(code);            // code carried from the link
  await friend.fill("#gName", "Sam"); await friend.click("#gJoin");
  await expect(friend.locator("#gateBody")).toContainText("Waiting for the owner to approve you");

  // Owner sees the request (banner + Setup) and approves
  await expect(page.locator("#hhBox")).toContainText("Asking to join", {timeout: 50_000});
  await expect(page.locator("#hhBox")).toContainText("Sam");
  await page.click("#hhBox [data-ok]");
  await expect(page.locator("#hhBox")).toContainText("Sam · member");

  // Friend moves on by itself
  await expect(friend.locator("#gate")).toBeHidden({timeout: 20_000});
  await go(friend, "vSetup");
  await expect(friend.locator("#acctBox")).toContainText("Member of");
  await expect(friend.locator("#famWhy")).toContainText("owner approves each item");

  // Friend writes a listing: it goes to review, photos back up
  await writeOne(friend, ["p5.jpg", "p6.jpg"]);
  await expect(friend.locator("#edHead")).toHaveText("Waiting for OK");
  await expect(friend.locator("#posts")).toContainText("once it's approved");
  await closeEditor(friend);
  await go(friend, "vSetup"); await friend.click("#cloudGo");
  await expect(friend.locator("#toast")).toContainText("backed up", {timeout: 15_000});
  await expect.poll(async () => (await state()).files.length).toBe(2);

  // Owner: Needs your OK tab shows Sam's item; open it, photos restore from backup, approve
  await go(page, "vPile");
  await expect(page.locator('#tabs [data-f="review"]')).toBeVisible({timeout: 15_000});
  await page.click('#tabs [data-f="review"]');
  await expect(page.locator("#list .item")).toHaveCount(1);
  await expect(page.locator("#list .item")).toContainText("Sam");
  await go(page, "vSetup"); await page.click("#cloudGo");
  await expect(page.locator("#toast")).toContainText(/restored|backed up/, {timeout: 15_000});
  await go(page, "vPile"); await page.click('#tabs [data-f="review"]');
  await page.locator("#list .item").first().click();
  await expect(page.locator("#revBox")).toContainText("From Sam: check and approve");
  await expect(page.locator("#savePh")).toHaveText("Save 2 photos to my phone");   // owner has the photos
  await page.click('#revBox [data-rv="ok"]');
  await expect(page.locator("#edHead")).toHaveText("Ready to post");
  await closeEditor(page);

  // Friend sees it approved
  await expect.poll(async () => (await state()).docs.find(d => d.path.startsWith("fam/"))?.data.status).toBe("draft");
  await friend.reload(); await expect(friend.locator("#gate")).toBeHidden();
  await go(friend, "vPile");
  await expect(friend.locator("#list .item")).toHaveCount(1, {timeout: 15_000});

  // Owner sends one back with a note
  await writeOne(friend, ["p1.jpg"]); await closeEditor(friend);
  await go(page, "vPile");
  await expect(page.locator('#tabs [data-f="review"]')).toBeVisible({timeout: 15_000});
  await page.click('#tabs [data-f="review"]'); await page.locator("#list .item").first().click();
  await page.click('#revBox [data-rv="back"]'); await page.fill("#rvNote", "Add a photo of the back"); await page.click("#mYes");
  await expect(page.locator("#revBox")).toContainText("Sent back to Sam");
  await expect.poll(async () => (await state()).docs.filter(d => d.data.status === "changes").length, {timeout: 15_000}).toBe(1);
  await closeEditor(page);

  // Owner removes Sam: access ends at once
  await go(page, "vSetup");
  await page.click("#hhBox [data-rm]"); await page.click("#mYes");
  await expect(page.locator("#hhBox")).not.toContainText("Sam · member");
  await friend.reload();
  await expect(friend.locator("#gJoin")).toBeVisible();   // back to the household screen
  expect(errsO).toEqual([]); expect(errsF).toEqual([]);
  await fctx.close();
});

test("denied people stay out and see why", async ({ browser, page }, info) => {
  await owner(page);
  await go(page, "vSetup");
  const code = (await page.locator("#hhBox .code").textContent()).trim();
  const fctx = await browser.newContext(info.project.use); const f = await fctx.newPage(); watchErrors(f);
  await f.goto("/"); await f.click("#gUp"); await f.fill("#gEmail", email("x")); await f.fill("#gPw", "password123"); await f.click("#gGo");
  await f.fill("#gCode", code.toLowerCase()); await f.fill("#gName", "Rando"); await f.click("#gJoin");
  await expect(f.locator("#gateBody")).toContainText("Waiting for the owner");
  await expect(page.locator("#hhBox [data-no]")).toBeVisible({timeout: 50_000});
  await page.click("#hhBox [data-no]");
  await f.reload();
  await expect(f.locator("#gateBody")).toContainText("didn't approve");
  // rotating the code kills the old link
  await page.click("#hhRotate"); await page.click("#mYes");
  await expect(page.locator("#hhBox .code")).not.toHaveText(code);
  await f.fill("#gCode", code); await f.fill("#gName", "Rando"); await f.click("#gJoin");
  await expect(f.locator("#gateMsg")).toContainText("doesn't match");
  await fctx.close();
});

test("backend rules: a member can't touch the owner's listings or another person's photos", async ({ browser, page }, info) => {
  await owner(page);
  await writeOne(page); await closeEditor(page);
  await go(page, "vSetup");
  const code = (await page.locator("#hhBox .code").textContent()).trim();
  const fctx = await browser.newContext(info.project.use); const f = await fctx.newPage();
  await f.goto("/"); await f.click("#gUp"); await f.fill("#gEmail", email("m")); await f.fill("#gPw", "password123"); await f.click("#gGo");
  await f.fill("#gCode", code); await f.fill("#gName", "Mo"); await f.click("#gJoin");
  await expect(page.locator("#hhBox [data-ok]")).toBeVisible({timeout: 50_000});
  await page.click("#hhBox [data-ok]");
  await expect(f.locator("#gate")).toBeHidden({timeout: 20_000});
  const s = await state();
  const hh = Object.keys(s.hh)[0], ownerItem = s.docs.find(d => d.path === "items");
  const res = await f.evaluate(async ({hh, id}) => {
    const t = JSON.parse(localStorage.getItem("mock-session")).token;
    const call = (p, b) => fetch("/mock" + p, {method: "POST", headers: {"Content-Type": "application/json", "x-mock-token": t}, body: JSON.stringify(b)}).then(r => r.status);
    return {
      write: await call("/docs/upsert", {hh, path: "items", id, data: {hacked: true}}),
      read: await fetch("/mock/docs/list", {method: "POST", headers: {"Content-Type": "application/json", "x-mock-token": t}, body: JSON.stringify({hh, path: "items"})}).then(r => r.json()),
      approveSelf: await call("/hh/status", {hh, uid: JSON.parse(localStorage.getItem("mock-session")).uid, status: "approved"})
    };
  }, {hh, id: ownerItem.id});
  expect(res.write).toBe(403); expect(res.read).toEqual([]); expect(res.approveSelf).toBe(403);
  await fctx.close();
});

test("bring your own AI: others are locked until they connect a key; the key is never shown back", async ({ browser }) => {
  const own = await browser.newPage(); const errs = watchErrors(own);
  const ownerEmail = await owner(own, "byo-owner");
  await mock("/_ai", {byoOnly: true, serverEmail: ownerEmail});
  await go(own, "vSetup");
  await expect(own.locator("#aiBox")).toContainText("AI is on, using your server key");

  const p2 = await browser.newPage(); const errs2 = watchErrors(p2);
  await owner(p2, "byo-other");
  await go(p2, "vSetup");
  await expect(p2.locator("#aiBox")).toContainText("Connect your AI to unlock");
  await expect(p2.locator("#aiGet a")).toHaveText("Get a free Gemini key");
  // AI is refused on the server until they connect
  await go(p2, "vShoot"); await shoot(p2, ["p1.jpg"]);
  await p2.click("#reviewBtn"); await p2.click("#write");
  await expect(p2.locator("#toast")).toContainText("Connect your AI to unlock");
  // a bad key is reported, a good key unlocks it and only the last 4 show
  await go(p2, "vSetup");
  await p2.fill("#aiKey", "AIzaBAD-KEY-0123456789abcdef"); await p2.click("#aiSave");
  await expect(p2.locator("#toast")).toContainText("rejected the key");
  await expect(p2.locator("#aiBox")).toContainText("key ending cdef");
  await p2.click("#aiBox summary");
  await p2.fill("#aiKey", "AIzaGOOD-KEY-0123456789wxyz"); await p2.click("#aiSave");
  await expect(p2.locator("#toast")).toContainText("Connected. Your AI works.");
  await expect(p2.locator("#aiBox")).toContainText("key ending wxyz");
  expect(await p2.content()).not.toContain("AIzaGOOD-KEY");
  await go(p2, "vShoot"); await p2.click("#reviewBtn"); await p2.click("#write");
  await expect(p2.locator("#editor")).toBeVisible({timeout: 20_000});
  await mock("/_ai", {byoOnly: false});
  expect(errs).toEqual([]); expect(errs2).toEqual([]);
});
