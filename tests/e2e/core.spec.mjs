// Core selling flow on a phone: sign up, Quick Shot with persistence, AI listings, editor features.
import { test, expect } from "@playwright/test";
import { mock, state, owner, go, shoot, writeOne, writeNow, bgDone, closeEditor, watchErrors, email, signUp } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });

test("sign-up gate validates and explains errors", async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto("/");
  await page.click("#gUp");
  await page.fill("#gEmail", "nope"); await page.fill("#gPw", "password123"); await page.click("#gGo");
  await expect(page.locator("#gateMsg")).toContainText("email");
  await page.fill("#gEmail", "a@example.com"); await page.fill("#gPw", "short"); await page.click("#gGo");
  await expect(page.locator("#gateMsg")).toContainText("8 characters");
  await page.fill("#gPw", "password123"); await page.click("#gGo");
  await expect(page.locator("#gJoin")).toBeVisible();
  await page.click("#gOut");
  await page.fill("#gEmail", "a@example.com"); await page.fill("#gPw", "wrongpass1"); await page.click("#gGo");
  await expect(page.locator("#gateMsg")).toContainText("don't match");
  await page.fill("#gPw", "password123"); await page.click("#gGo");
  await expect(page.locator("#gJoin")).toBeVisible();
  await page.fill("#gCode", "ZZZZ2222"); await page.fill("#gName", "Sam"); await page.click("#gJoin");
  await expect(page.locator("#gateMsg")).toContainText("doesn't match");
  expect(errs).toEqual([]);
});

test("quick shot photos survive a reload, then AI writes a full listing", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg", "p2.jpg"]);
  await page.fill("#shotNote", "Tested working, includes cord");
  await page.click("#nextItem");                         // Done with item: the AI writes it in the background
  await expect(page.locator("#aiChip")).toBeVisible();
  await shoot(page, ["p3.jpg"]);
  await expect(page.locator("#aiChip")).toBeHidden();
  await expect(page.locator("#shotCount")).toHaveText("1 photo saved, 1 item");
  await page.reload();
  await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vShoot");
  await expect(page.locator("#shotCount")).toHaveText("1 photo saved, 1 item");
  await page.click("#reviewBtn");
  await expect(page.locator("#groups .grp")).toHaveCount(1);
  await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await closeEditor(page);
  await expect(page.locator("#list .item")).toHaveCount(2);
  const s = await state();
  const listCalls = s.ai.calls.filter(c => /sell used items FAST/.test(c.head));
  expect(listCalls.length).toBe(2);
  expect(listCalls[0].n).toBe(2);                      // both photos of item 1 went to the AI
  expect(listCalls[0].types).toEqual(["image/jpeg", "image/jpeg"]);
  expect(listCalls[0].bytes).toBeLessThan(2 * 400_000); // shrunk before upload
  expect(s.docs.filter(d => d.path === "items").length).toBe(2); // synced to the server
  expect(errs).toEqual([]);
});

test("editor: platforms, fees, auction, notes, delivery, logistics, label scan", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page);
  await expect(page.locator("#title")).toHaveValue(/Fender Blues Junior/);
  await expect(page.locator("#auc")).toContainText("Auction pick");
  await expect(page.locator("#posts .post:has(a[data-k])")).toHaveCount(4);  // ranked per platform
  await expect(page.locator("#postAll")).toContainText("Post to all 3 sites");   // one flow for the top 3
  await expect(page.locator("#posts .post.main")).toContainText("Reverb");
  await page.locator("#dLogi summary").click();
  await expect(page.locator("#netTbl tr")).toHaveCount(5);                // header + 4 sites
  await expect(page.locator("#netTbl")).toContainText("eBay");
  // copy a site version and mark posted
  await page.locator("#posts a[data-k=ebay]").click({modifiers: []}).catch(() => {});
  await page.click("#posts [data-mark=reverb]");
  await expect(page.locator("#posts")).toContainText("Posted ✓");
  await expect(page.locator("#edHead")).toHaveText("Listed");
  // notes
  await page.locator("#dNotes summary").click();
  await page.click('#noteChips [data-n="Untested"]');
  await expect(page.locator("#noteRows input")).toHaveCount(1);
  // label scan reads the model into notes
  await page.setInputFiles("#scanLbl", "tests/fixtures/p4.jpg");
  await expect(page.locator("#scanNote")).toContainText("Model: Fender PR 295");
  // AI logistics
  await page.click("#logiAI");
  await expect(page.locator("#lBox")).toHaveValue("18x13x20");
  // local pickup only: shipping sites disappear
  await page.locator("summary", {hasText: "Delivery, site and condition"}).click();
  await page.selectOption("#ship", "local");
  await expect(page.locator("#posts .post:has(a[data-k])")).toHaveCount(2);
  await expect(page.locator("#posts")).not.toContainText("eBay");
  await closeEditor(page);
  // the change synced
  await expect.poll(async () => (await state()).docs.find(d => d.path === "items")?.data.ship).toBe("local");
  expect(errs).toEqual([]);
});

test("buyer coming: pickup scheduler, scam check, quick replies, pay QR, tag, sold, report", async ({ page, context }) => {
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vSetup");
  await page.fill("#aCity", "Springfield, IL"); await page.press("#aCity", "Tab");
  await page.fill("#homeAddr", "123 Main St, Springfield IL"); await page.press("#homeAddr", "Tab");
  await page.fill("#aVenmo", "sam-test"); await page.press("#aVenmo", "Tab");
  await writeOne(page);
  // scam check
  await page.locator("summary", {hasText: "Quick replies"}).click();
  await page.fill("#buyerMsg", "Hi, I'll send you a Google Voice verification code, please text me the 6 digit code");
  await page.click("#chkMsg");
  await expect(page.locator("#chkOut .scan.bad")).toContainText("Likely scam");
  await page.fill("#buyerMsg", "Would you take $50?");
  await page.click("#chkMsg");
  await expect(page.locator("#chkOut .scan.warn")).toContainText("Lowball");
  await page.locator("#replies .reply").first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/still available/);
  // pay QR
  await page.click("#payQr");
  await expect(page.locator("#modal svg.qr")).toBeVisible();
  await page.click("#mNo");
  // buyer coming + pickup
  await page.click('#statusBtns [data-s="pending"]');
  await expect(page.locator("#pickBox")).toBeVisible();
  await page.fill("#pkName", "Pat"); await page.press("#pkName", "Tab");
  await page.fill("#pkAt", "2026-12-05T18:30"); await page.press("#pkAt", "Tab");
  await page.click("#pkPropose");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/Pat.*Venmo/s);
  await page.click("#pkConfirm");
  await page.click("#pkAddr");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("123 Main St");
  await expect(page.locator("#pkCal")).toHaveAttribute("href", /calendar\.google\.com/);
  // sold
  await page.click('#statusBtns [data-s="sold"]');
  await page.fill("#soldAmt", "350"); await page.click("#mYes");
  await expect(page.locator("#editor")).toBeHidden();
  await expect(page.locator("#stats")).toContainText("$350");
  await page.click("#repBtn");
  await expect(page.locator("#modal .rep")).toContainText("Sold this week");
  await expect(page.locator("#modal .rep")).toContainText("$350");
  await page.click("#mNo");
  expect(errs).toEqual([]);
});

test("free pile suggests donation spots; bundle cheap items", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await writeOne(page, ["p1.jpg"]);
  await page.click('#statusBtns [data-s="free"]');
  await expect(page.locator("#others")).toContainText("Give it away or donate");
  await expect(page.locator("#others")).toContainText("Tax tip");
  await closeEditor(page);
  await writeOne(page, ["p2.jpg"]); await closeEditor(page);
  await writeOne(page, ["p3.jpg"]); await closeEditor(page);
  await go(page, "vPile");
  await page.click('#tabs [data-f="draft"]');
  await page.click("#bundleOn");
  await page.locator("#list .item").nth(0).click();
  await page.locator("#list .item").nth(1).click();
  await page.click("#bundleGo");
  await expect(page.locator("#editor")).toBeVisible({timeout: 15_000});
  await expect(page.locator("#title")).toHaveValue(/Lot of office supplies/);
  expect(errs).toEqual([]);
});

test("AI errors are explained and nothing is lost", async ({ page }) => {
  await owner(page);
  await go(page, "vShoot"); await shoot(page, ["p1.jpg"]);
  await mock("/_ai", {mode: "rate_limited!"});
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#toast")).toContainText("usage limit");
  await expect(page.locator("#writeErr")).toBeVisible();   // stays on screen, with details
  await expect(page.locator("#writeErr")).toContainText("rate_limited");
  await expect(page.locator("#shotCount")).toHaveText("1 photo saved, 1 item");  // photos kept
  await mock("/_ai", {mode: ""});
  await page.click("#write");
  await expect(page.locator("#writeErr")).toBeHidden();
  await expect(page.locator("#editor")).toBeVisible({timeout: 15_000});
});

test("phone-only mode works with no account", async ({ page }) => {
  const errs = watchErrors(page);
  await page.goto("/");
  await page.click("#gLocal");
  await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vShoot"); await shoot(page, ["p1.jpg"]);
  await expect(page.locator("#aiNote")).toContainText("needs an account");
  await go(page, "vSetup");
  await expect(page.locator("#acctBox")).toContainText("Phone-only mode");
  expect(errs).toEqual([]);
});

test("library import of many photos is AI-sorted into items", async ({ page }) => {
  await owner(page);
  await go(page, "vShoot");
  await page.setInputFiles("#file", ["p1.jpg", "p2.jpg", "p3.jpg", "p4.jpg", "p5.jpg", "p6.jpg"].map(f => "tests/fixtures/" + f));
  // no Review step: the AI sorts them into items, then writes each one in the background
  await expect.poll(() => page.evaluate(() => liqT.count()), {timeout: 30_000}).toBe(4);  // mock pairs photos within each 5-photo AI batch: [1,2][3,4][5] + [6]
  await bgDone(page);
  await expect(page.locator("#reviewBtn")).toBeHidden();
});

test("original box: toggle while shooting, AI uses it, editor toggle edits the listing", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page);
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg"]);
  await page.check("#shotBox");
  await expect(page.locator("#toast")).toContainText("original box noted");
  await page.click("#nextItem");
  await expect(page.locator("#shotBox")).not.toBeChecked();          // next item starts unchecked
  await shoot(page, ["p2.jpg"]);
  await page.reload(); await expect(page.locator("#gate")).toBeHidden(); await go(page, "vShoot");
  await bgDone(page);
  await page.click("#reviewBtn");
  await expect(page.locator("#groups .gbox")).toHaveCount(1);         // item 1 was already written in the background
  await expect(page.locator("#groups .gbox").nth(0)).not.toBeChecked();
  await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await closeEditor(page);
  const calls = (await state()).ai.calls.filter(c => /sell used items FAST/.test(c.head));
  expect(calls.map(c => c.box).sort()).toEqual([false, true]);
  await expect(page.locator("#list .item", {hasText: "Original box"})).toHaveCount(1);
  // open the boxed one
  await page.locator("#list .item", {hasText: "Original box"}).click();
  await expect(page.locator("#desc")).toHaveValue(/Comes in the original box/);
  await expect(page.locator("#price")).toHaveValue("420");             // priced up for the box
  await page.locator("summary", {hasText: "Delivery, site and condition"}).click();
  await expect(page.locator("#boxInc")).toBeChecked();
  await page.uncheck("#boxInc");
  await expect(page.locator("#desc")).not.toHaveValue(/original box/);
  await page.check("#boxInc");
  await expect(page.locator("#desc")).toHaveValue(/Comes in the original box/);
  // re-price and shipping estimate both tell the AI about the box
  await page.locator("#dNotes summary").click(); await page.click("#rewrite");
  await expect(page.locator("#price")).toHaveValue("420", {timeout: 15_000});
  await page.locator("#dLogi summary").click(); await page.click("#logiAI");
  await expect(page.locator("#lBox")).toHaveValue("18x13x20");
  await expect(page.locator("#logiAI")).toHaveText("Estimate size and shipping with AI");
  await expect.poll(async () => (await state()).ai.calls.filter(c => c.box).length).toBe(3);   // first write + re-price + shipping
  await closeEditor(page);
  await expect.poll(async () => (await state()).docs.filter(d => d.data.box === true).length).toBe(1);
  expect(errs).toEqual([]);
});

test("a new account lands on Shoot, and Setup has a way back to shooting", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "fresh");
  await expect(page.locator("#vShoot")).toBeVisible();
  await go(page, "vSetup");
  await page.fill("#aCity", "Springfield, IL"); await page.locator("#aCity").dispatchEvent("change");
  await expect(page.locator("#toast")).toContainText("Start shooting");
  await page.click("#goShoot");
  await expect(page.locator("#vShoot")).toBeVisible();
  await shoot(page, ["p1.jpg"]);
  expect(errs).toEqual([]);
});

test("guided camera walks each shot, retakes, skips, and sealed-new flows to the listing", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "guide");
  await expect(page.locator("#gShot")).toHaveText("Front");
  await expect(page.locator("#retake")).toBeDisabled();
  await page.click('#condRow [data-cond="New, sealed"]');
  await expect(page.locator("#shotBox")).toBeChecked();
  await shoot(page, ["p1.jpg"]);
  await expect(page.locator("#gStep")).toHaveText("✓ Ready for inventory");
  await expect(page.locator("#gShot")).toHaveText("Label or model number");
  await shoot(page, ["p2.jpg"]);
  await page.click("#retake");
  await expect(page.locator("#gShot")).toHaveText("Label or model number");
  await shoot(page, ["p2.jpg"]);
  await expect(page.locator("#gShot")).toHaveText("The factory seal");
  await page.click("#skipShot");
  await expect(page.locator("#gShot")).toHaveText("All set for this item");
  await expect(page.locator("#shotCount")).toHaveText("2 photos saved, 1 item");
  await page.click("#nextItem");
  await expect(page.locator("#gShot")).toHaveText("Front");
  await expect(page.locator('#condRow [aria-pressed="true"]')).toHaveCount(0);
  await writeNow(page);
  await expect.poll(async () => (await state()).ai.calls.filter(c => c.sealed).length, {timeout: 20_000}).toBeGreaterThan(0);
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#cond")).toHaveValue("New, sealed");
  await expect(page.locator("#boxInc")).toBeChecked();
  await expect(page.locator("#laterBox")).toBeVisible();
  await expect(page.locator("#laterBox")).toContainText("Before you post");
  await page.click('#laterBox [data-later="Back"]');
  await expect(page.locator('#laterBox [data-later="Back"]')).toHaveCount(0);
  await page.click("#laterSkip");
  await expect(page.locator("#laterBox")).toBeHidden();
  expect(errs).toEqual([]);
});

test("insurance: rooms from the camera, AI replacement value, editable details, report and spreadsheet", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "ins");
  await page.fill("#shotRoom", "Garage"); await page.locator("#shotRoom").dispatchEvent("change");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("liq-room"))).toBe("Garage");
  await writeOne(page, ["p1.jpg"], false);
  await page.locator("#dIns summary").click();
  await expect(page.locator("#insRoom")).toHaveValue("Garage");
  await expect(page.locator("#insRepl")).toHaveValue("699");
  await expect(page.locator("#insBrand")).toHaveValue("Fender");
  await page.fill("#insSerial", "SN-778899"); await page.fill("#insPaid", "549"); await page.fill("#insBought", "2021-06-15");
  await closeEditor(page);
  await expect.poll(async () => (await state()).docs.find(d => d.path === "items")?.data.ins?.serial).toBe("SN-778899");
  await expect(page.locator("#list .item").first()).toContainText("new $699");
  await page.selectOption("#roomFilter", "Garage");
  await expect(page.locator("#list .item")).toHaveCount(1);
  await page.click("#insBtn");
  await expect(page.locator("#insReport")).toContainText("Garage");
  await expect(page.locator("#insReport")).toContainText("SN-778899");
  await expect(page.locator("#insReport")).toContainText("replacement value $699");
  await page.click("#insClose");
  await expect(page.locator("#insReport")).toHaveCount(0);
  expect(errs).toEqual([]);
});

test("add more photos to an item later, then refresh the listing with them", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "addph");
  await writeOne(page, ["p1.jpg"], false);
  await expect(page.locator("#edPics img")).toHaveCount(1);
  await page.setInputFiles("#addPh", ["tests/fixtures/p2.jpg", "tests/fixtures/p3.jpg"]);
  await expect(page.locator("#toast")).toContainText("2 photos added");
  await expect(page.locator("#edPics img")).toHaveCount(3);
  const before = (await state()).ai.calls.length;
  await expect(page.locator("#dNotes")).toHaveAttribute("open", "");   // opened for you
  await page.click("#rewrite");
  await expect.poll(async () => (await state()).ai.calls.length).toBe(before + 1);
  expect((await state()).ai.calls.at(-1).n).toBe(3);   // the new photos went to the AI
  await page.locator('#edPics [data-rmph]').first().click();
  await expect(page.locator("#edPics img")).toHaveCount(2);
  await closeEditor(page); await page.reload(); await expect(page.locator("#gate")).toBeHidden();
  await go(page, "vPile"); await page.locator("#list .item").first().click();
  await expect(page.locator("#edPics img")).toHaveCount(2);   // kept after a reload
  expect(errs).toEqual([]);
});

test("several items in one photo: split some, pair some, keep the lot", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "multi");
  await go(page, "vShoot"); await shoot(page, ["p5.jpg"]);
  await page.fill("#shotNote", "two pedals");
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#multiBox")).toContainText("2 separate items");
  await page.click('#multiBox [data-split="both"]');
  await expect(page.locator("#toast")).toContainText("2 listings added", {timeout: 20_000});
  await expect(page.locator("#multiBox")).toBeHidden();
  await closeEditor(page);
  await expect(page.locator("#list .item")).toHaveCount(3);
  await expect(page.locator("#list")).toContainText("EHX Big Muff pedal");
  expect(errs).toEqual([]);
});

test("split a stack of DVDs: AI gathers the titles first, checkboxes pair some, the rest go solo", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "dvds");
  await writeOne(page, ["p3.jpg"], false);
  await page.click("#splitBtn2");                     // no typing: the AI reads the titles right away
  await expect(page.locator("#splitRows .srow")).toHaveCount(3);
  await expect(page.locator("#splitNote")).toContainText("Found 3");
  await expect(page.locator("#splitRows input[type=text]").nth(1)).toHaveValue("Inception (DVD)");
  await page.locator("#splitRows .sb").nth(1).check(); await page.locator("#splitRows .sb").nth(2).check();
  await expect(page.locator("#mYes")).toHaveText("Split: 1 on their own + 1 bundle of 2");
  await mock("/_ai", {delay: 1500});
  await page.click("#mYes");
  await expect(page.locator("#busy")).toBeVisible();          // progress shows over the item screen
  await expect(page.locator("#busyTxt")).toContainText("Writing listing 1 of 2");
  await mock("/_ai", {delay: 0});
  await expect(page.locator("#toast")).toContainText("2 listings added", {timeout: 20_000});
  await expect(page.locator("#list .item")).toHaveCount(2);     // the original is replaced
  await expect(page.locator("#list")).toContainText("The Matrix (DVD)");
  // The Matrix got its own cropped photo first, and the AI saw the crop first
  await page.locator("#list .item", {hasText: "The Matrix (DVD)"}).click();
  await expect(page.locator("#edPics img")).toHaveCount(2);
  const sizes = await page.locator("#edPics img").evaluateAll(els => els.map(e => e.naturalWidth / e.naturalHeight));
  expect(sizes[0]).toBeLessThan(sizes[1]);   // the crop is a narrow slice of the wide group photo
  expect((await state()).ai.calls.filter(c => c.solo).length).toBe(2);   // each listing priced on its own
  await closeEditor(page);
  const docs = (await state()).docs.filter(d => d.path === "items").map(d => d.data);
  expect(docs.some(d => (d.notes || []).some(n => /Bundle: Inception \(DVD\), Up \(DVD\)/.test(n)))).toBe(true);
  expect(errs).toEqual([]);
});

test("pricing tiers, sell-or-wait advice, codes and included accessories show on the item", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "tiers");
  await go(page, "vShoot");
  await page.selectOption("#shotCat", "music");
  await expect(page.locator("#gShot")).toHaveText("Front");
  await shoot(page, ["p1.jpg"]);
  await expect(page.locator("#gShot")).toHaveText("Serial or model plate");
  await shoot(page, ["p2.jpg"]);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#tiers .tier")).toHaveCount(3);
  await expect(page.locator("#tiers")).toContainText("Patient max");
  await expect(page.locator("#tiers")).toContainText("~30 days");
  // the red-to-green slider sets the price
  await page.locator("#priceSlide").fill("340");
  await expect(page.locator("#price")).toHaveValue("340");
  await expect(page.locator("#tiers .advice")).toContainText("Worth the wait");
  await expect(page.locator("#tiers .advice")).toContainText("$90 more");
  await expect(page.locator("#codesLine")).toContainText("UPC: 885978123456");
  await expect(page.locator("#codesLine")).toContainText("Includes: power cord");
  await page.locator("#tiers .tier", {hasText: "Quick sale"}).click();
  await expect(page.locator("#price")).toHaveValue("300");
  await expect(page.locator("#tiers .tier.on")).toContainText("Quick sale");
  // photo check flags dark and blurry shots
  const q = await page.evaluate(async () => {
    const mk = draw => { const c = document.createElement("canvas"); c.width = 400; c.height = 300; const x = c.getContext("2d"); draw(x); return new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = c.toDataURL(); }); };
    const dark = await mk(x => { x.fillStyle = "#050505"; x.fillRect(0, 0, 400, 300); });
    const flat = await mk(x => { x.fillStyle = "#888"; x.fillRect(0, 0, 400, 300); });
    const sharp = await mk(x => { for (let i = 0; i < 400; i += 8) { x.fillStyle = i % 16 ? "#fff" : "#000"; x.fillRect(i, 0, 8, 300); } });
    return [photoQuality(dark), photoQuality(flat), photoQuality(sharp)];
  });
  expect(q).toEqual(["too dark", "blurry", ""]);
  expect(errs).toEqual([]);
});

test("setup says which selling site to set up first, from where the items sell best", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "first");
  await go(page, "vSetup");
  await expect(page.locator("#setupHint")).toContainText("Set up Facebook Marketplace first");
  await writeOne(page); await closeEditor(page);
  await go(page, "vSetup");
  await expect(page.locator("#setupHint")).toContainText("Set up Reverb first");
  await expect(page.locator("#setupHint")).toContainText("1 of your 1 item sell best there");
  await expect(page.locator("#steps .step h3").first()).toHaveText("Reverb");
  expect(errs).toEqual([]);
});

test("damage close-ups, saved replies, white background and weekly auto price drop", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "extras");
  await writeOne(page);
  await expect(page.locator("#flawBox")).toContainText("scratch on top panel");
  await page.setInputFiles("#flawCam", "tests/fixtures/p3.jpg");
  await expect(page.locator("#flawBox")).toBeHidden();
  await expect(page.locator("#edPics img")).toHaveCount(3);
  // saved reply
  await page.locator("summary", {hasText: "Quick replies to buyers"}).click();
  await page.click("#addReply");
  await page.fill("#nrL", "Venmo only"); await page.fill("#nrT", "I take Venmo for the {item}, {price}.");
  await page.click("#nrSave");
  await expect(page.locator("#replies .reply").first()).toContainText("Venmo only");
  await expect(page.locator("#replies .reply").first()).toContainText("$380");
  // white background on a photo with a plain backdrop
  const blob = await page.evaluate(async () => { const c = document.createElement("canvas"); c.width = 800; c.height = 600; const x = c.getContext("2d"); x.fillStyle = "#9a8f7c"; x.fillRect(0, 0, 800, 600); x.fillStyle = "#202a60"; x.fillRect(250, 150, 300, 300); const b = await new Promise(r => c.toBlob(r, "image/jpeg", .9)); const r2 = await liqT.whiteBg(b, 400); if (!r2) return null; const d = r2.cv.getContext("2d").getImageData(0, 0, 400, 300).data, px = (X, Y) => [...d.slice((Y * 400 + X) * 4, (Y * 400 + X) * 4 + 3)]; return {corner: px(5, 5), mid: px(200, 150)}; });
  expect(blob.corner.every(v => v > 240)).toBe(true);
  expect(blob.mid[2]).toBeGreaterThan(70); expect(blob.mid[0]).toBeLessThan(60);
  // price drop: after 7 days unsold it is only suggested (10% off), until the seller turns on auto drop
  const id = await page.evaluate(async () => { const c = liqT.cur(), t = Date.now() - 8 * 864e5; await liqT.save({...c, status: "posted", price: 380, listedAt: t, posted: {reverb: t}}); await liqT.autoDrops(); return c.id; });
  expect(await page.evaluate(id => liqT.item(id).price, id)).toBe(380);
  await page.evaluate(async id => { const it = liqT.item(id); await liqT.save({...it, autoDrop: true}); await liqT.autoDrops(); }, id);
  await expect(page.locator("#toast")).toContainText("Lowered 1 price toward quick sale");
  expect(await page.evaluate(id => liqT.item(id).price, id)).toBe(340);
  await page.evaluate(async id => { const it = liqT.item(id); await liqT.save({...it, lastDrop: Date.now() - 8 * 864e5}); await liqT.autoDrops(); }, id);
  expect(await page.evaluate(id => liqT.item(id).price, id)).toBe(305);
  // next week it stops at the quick-sale price ($300), not below
  await page.evaluate(async id => { const it = liqT.item(id); await liqT.save({...it, lastDrop: Date.now() - 8 * 864e5}); await liqT.autoDrops(); }, id);
  expect(await page.evaluate(id => liqT.item(id).price, id)).toBe(300);
  await page.evaluate(async id => { const it = liqT.item(id); await liqT.save({...it, lastDrop: Date.now() - 8 * 864e5}); await liqT.autoDrops(); }, id);
  expect(await page.evaluate(id => liqT.item(id).price, id)).toBe(300);
  expect(errs).toEqual([]);
});

test("AI hints fix a wrong listing, and local only switches to pickup sites", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "hints");
  await writeOne(page);
  await page.locator("#hintBox summary").click();
  await page.fill("#hintIn", "50 slot rack cabinet, no screws incl");
  await page.click('#hintChips [data-h="local only"]');
  await expect(page.locator("#hintIn")).toHaveValue("50 slot rack cabinet, no screws incl, local only");
  await page.click("#hintGo");
  await expect(page.locator("#toast")).toContainText("local pickup only");
  const last = (await state()).ai.calls.at(-1);
  expect(last.hints).toContain("50 slot rack cabinet");
  expect(last.local).toBe(true);
  await expect(page.locator("#ship")).toHaveValue("local");
  expect(["facebook", "craigslist"]).toContain(await page.locator("#site").inputValue());
  expect(errs).toEqual([]);
});

test("first-run wizard: pick sites, connect your own free AI key, start shooting", async ({ page }) => {
  await mock("/_ai", {byoOnly: true});
  await page.addInitScript(() => { window.__wizOn = true; });
  const errs = watchErrors(page);
  await owner(page, "wiz");
  await expect(page.locator("#wiz")).toBeVisible();
  await expect(page.locator("#wizBody")).toContainText("Where do you want to sell?");
  await page.locator('.wsite input[value="ebay"]').uncheck();
  await page.locator('.wsite input[value="craigslist"]').check();
  await page.click("#wizNext");
  await expect(page.locator("#wizBody")).toContainText("Get my free key");
  await page.fill("#wizKey", "short");
  await page.click("#wizSave");
  await expect(page.locator("#wizKeyNote")).toContainText("doesn't look like a full key");
  await page.fill("#wizKey", "AIzaTESTKEY_abcdefghijklmnop1234");
  await page.click("#wizSave");
  await expect(page.locator("#wizBody")).toContainText("You're set");
  await page.click("#wizDone");
  await expect(page.locator("#wiz")).toBeHidden();
  await expect(page.locator("#vShoot")).toBeVisible();
  await go(page, "vSetup");
  await expect(page.locator("#steps .step h3", {hasText: "eBay"})).toHaveCount(0);
  await expect(page.locator("#steps .step h3", {hasText: "Craigslist"})).toHaveCount(1);
  await expect(page.locator("#aiBox")).toContainText(/your own|Gemini/i);
  expect(errs).toEqual([]);
});

test("LiquiDate look, more categories, Talk button, and site switches filter Post to", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "look");
  await expect(page.locator(".top h1")).toHaveText("LiquiDate");
  await go(page, "vShoot");
  expect(await page.locator("#shotCat option").count()).toBeGreaterThanOrEqual(15);
  await page.selectOption("#shotCat", "office");
  await expect(page.locator("#gShot")).toHaveText("Front");
  await shoot(page, ["p1.jpg"]);
  await expect(page.locator("#gShot")).toHaveText("Model and serial label");
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  const call = (await state()).ai.calls.at(-1); expect(call.head.length).toBeGreaterThan(0);
  await page.locator("#hintBox summary").click();
  await expect(page.locator("#hintMic")).toContainText("Talk");
  await page.click("#back");
  await go(page, "vSetup");
  await page.locator('#siteSw [data-sw="reverb"]').uncheck();
  await page.locator('#siteSw [data-sw="ebay"]').uncheck();
  await expect(page.locator("#steps .step h3", {hasText: "Reverb"})).toHaveCount(0);
  await go(page, "vPile");
  await page.locator("#list .item").first().click();
  await expect(page.locator("#editor")).toBeVisible();
  const opts = await page.locator("#posts").innerText();
  expect(opts).not.toMatch(/Post to (Reverb|eBay)/);
  expect(errs).toEqual([]);
});

test("QR: open an item on another device by link, and a printable tag sheet with pay codes", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "qr");
  await go(page, "vSetup"); await page.fill("#aVenmo", "sam-sells"); await page.locator("#aVenmo").dispatchEvent("change");
  await writeOne(page);
  await page.click("#handoff");
  await expect(page.locator("#modalBody .qr")).toBeVisible();
  const link = await page.evaluate(() => `${location.origin}${location.pathname}#item=${encodeURIComponent(liqT.cur().id)}`);
  const title = await page.locator("#title").inputValue();
  await page.click("#mNo");
  await closeEditor(page);
  // same account, deep link opens the item
  await page.goto(link.replace("#", "?x=1#")); 
  await expect(page.locator("#editor")).toBeVisible({timeout: 10_000});
  await expect(page.locator("#title")).toHaveValue(title);
  await closeEditor(page);
  await go(page, "vPile");
  await page.click("#tagsBtn");
  await expect(page.locator("#insReport .ptag")).toHaveCount(1);
  await expect(page.locator("#insReport .ptag")).toContainText("Scan to pay with Venmo");
  await expect(page.locator("#insReport .ptag .pp")).toContainText("$380");
  await page.click("#insClose");
  expect(errs).toEqual([]);
});

test("split: draw a box by hand around an item the AI missed, and it gets its own crop", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "drawbox");
  await writeOne(page, ["p3.jpg"], false);
  await page.click("#splitBtn2");
  await expect(page.locator("#splitRows .srow")).toHaveCount(3);
  for (let i = 0; i < 2; i++) await page.locator("#splitRows [data-rm]").first().click();
  await page.click("#splitAdd");
  await page.locator("#splitRows .srow").last().locator("input[type=text]").fill("Blu-ray box set");
  await page.locator("#splitRows .srow").last().locator("[data-bx]").click();
  const img = page.locator("#boxPick img"); await expect(img).toBeVisible();
  const b = await img.boundingBox();
  await page.mouse.move(b.x + b.width * .6, b.y + b.height * .2); await page.mouse.down();
  await page.mouse.move(b.x + b.width * .9, b.y + b.height * .8, {steps: 5}); await page.mouse.up();
  await page.click("#bpOk");
  await expect(page.locator("#splitRows .srow").last().locator("[data-bx]")).toHaveText("Box ✓");
  const loc = JSON.parse(await page.locator("#splitRows .srow").last().getAttribute("data-loc"));
  expect(loc.box[1]).toBeGreaterThan(550); expect(loc.box[3]).toBeGreaterThan(850);
  await page.click("#mYes");
  await expect(page.locator("#toast")).toContainText("2 listings added", {timeout: 20_000});
  await page.locator("#list .item", {hasText: "Blu-ray box set"}).first().click();
  await expect(page.locator("#edPics img")).toHaveCount(2);
  await expect.poll(() => page.locator("#edPics img").evaluateAll(els => els.every(e => e.naturalWidth > 0))).toBe(true);
  const sizes = await page.locator("#edPics img").evaluateAll(els => els.map(e => e.naturalWidth / e.naturalHeight));
  expect(sizes[0]).toBeLessThan(sizes[1]);
  expect(errs).toEqual([]);
});

test("duplicates: same item twice is caught, delete has undo, merge keeps photos, near-identical photos keep the sharpest", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "dups");
  await writeOne(page, ["p1.jpg", "p2.jpg"], false); await closeEditor(page);
  await writeOne(page, ["p1.jpg"], false); await closeEditor(page);
  await go(page, "vPile");
  await expect(page.locator("#dupBar")).toBeVisible();
  await expect(page.locator("#dupBar")).toContainText("Possible duplicate");
  // delete the extra, then undo
  await page.click('#dupBar [data-dup="del"]');
  await expect(page.locator("#list .item")).toHaveCount(1);
  await expect(page.locator("#undoBar")).toBeVisible();
  await page.click("#undoBtn");
  await expect(page.locator("#list .item")).toHaveCount(2);
  // merge: one item left, with all 3 photos
  await page.click('#dupBar [data-dup="merge"]');
  await expect(page.locator("#list .item")).toHaveCount(1);
  await expect(page.locator("#undoBar")).toBeHidden({timeout: 15_000});
  expect((await state()).docs.filter(d => d.path === "items").length).toBe(1);
  await page.locator("#list .item").first().click();
  await expect(page.locator("#edPics img")).toHaveCount(3);
  // p1 is in there twice: offered for removal
  await expect(page.locator("#dupPh")).toContainText("nearly the same");
  await page.click("#dupPhGo");
  await expect(page.locator("#edPics img")).toHaveCount(2);
  await page.click("#undoBtn");
  await expect(page.locator("#edPics img")).toHaveCount(3);
  await page.click("#dupPhKeep");
  await expect(page.locator("#dupPh")).toBeHidden();
  expect(errs).toEqual([]);
});

test("crossposting: sold opens a take-down checklist, the reminder stays until every site is ticked, same price everywhere", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "takedown");
  await writeOne(page);
  await expect(page.locator("#posts")).toContainText("$380");
  expect(await page.locator("#posts").innerText()).not.toMatch(/\$300|\$280|\$400/);
  for (const k of ["facebook", "craigslist", "ebay"]) { const b = page.locator(`#posts [data-mark="${k}"]`); if (await b.count()) await b.click(); }
  await expect(page.locator("#toast")).toContainText("3 sites");
  await page.locator("summary", {hasText: "Quick replies to buyers"}).click();
  await expect(page.locator("#replies")).toContainText("Pending");
  await page.click('#statusBtns [data-s="sold"]');
  await page.click("#mYes");
  await expect(page.locator("#modalBody")).toContainText("take down the other listings");
  await expect(page.locator("#tdRows [data-td]")).toHaveCount(3);
  await page.locator('#tdRows [data-td="facebook"]').check();
  await page.click("#mNo");
  await closeEditor(page).catch(() => {});
  await go(page, "vPile");
  await expect(page.locator("#tdBar")).toContainText("still listed");
  await page.click("#tdGo");
  await page.locator('#tdRows [data-td="craigslist"]').check();
  await page.locator('#tdRows [data-td="ebay"]').check();
  await expect(page.locator("#toast")).toContainText("All listings are down");
  await expect(page.locator("#tdBar")).toBeHidden();
  expect(errs).toEqual([]);
});

test("safe meeting spots: save favorites, Meet at reply, and pick a spot when a buyer is coming", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "spots");
  await go(page, "vSetup");
  await expect(page.locator("#spotFind a")).toHaveCount(4);
  await expect(page.locator("#spotFind a").first()).toHaveAttribute("href", /google\.com\/maps\/search\/police%20safe%20exchange%20zone/);
  await page.fill("#spotIn", "Police station lobby, 100 Main St"); await page.click("#spotAdd");
  await page.fill("#spotIn", "Kroger entrance, 5th Ave"); await page.click("#spotAdd");
  await expect(page.locator("#spotList")).toContainText("Default spot");
  await page.fill("#homeAddr", "12 Secret Lane"); await page.locator("#homeAddr").dispatchEvent("change");
  await writeOne(page);
  await page.locator("summary", {hasText: "Quick replies to buyers"}).click();
  await expect(page.locator("#replies")).toContainText("I can meet at Police station lobby, 100 Main St");
  await page.click('#statusBtns [data-s="pending"]');
  await expect(page.locator("#meetBox")).toContainText("Where are you meeting?");
  await page.click('#meetRows [data-meet="1"]');
  await expect(page.locator("#toast")).toContainText("Meeting at Kroger entrance");
  await expect(page.locator("#pkSpot")).toHaveValue("public");
  await expect(page.locator("#pkPublic")).toHaveValue("Kroger entrance, 5th Ave");
  expect(JSON.stringify((await state()).docs)).not.toContain("12 Secret Lane");
  expect(errs).toEqual([]);
});

test("feedback button, pickup check-in and no-show, polite lowball reply", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "fb");
  await page.click("#fbBtn");
  await expect(page.locator("#modalBody")).toContainText("Send feedback");
  await page.click("#fbSend");
  await expect(page.locator("#toast")).toContainText("Type a note");
  await page.fill("#fbTxt", "Split missed my pedal");
  await page.evaluate(() => { navigator.share = undefined; });
  await page.click("#fbSend");
  await expect(page.locator("#toast")).toContainText(/Feedback copied|Couldn't share/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("liq-feedback"))[0].note)).toBe("Split missed my pedal");
  await writeOne(page);
  await page.click('#statusBtns [data-s="pending"]');
  const soon = new Date(Date.now() + 45 * 60e3), pad = n => String(n).padStart(2, "0");
  await page.fill("#pkName", "Sam");
  await page.fill("#pkAt", `${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`);
  await page.locator("#pkAt").dispatchEvent("change");
  await page.click("#pkConfirm");
  await expect(page.locator("#pkCheck")).toBeVisible();
  await closeEditor(page);
  await go(page, "vShoot");
  await expect(page.locator("#pkSoon")).toContainText("Pickup in");
  await page.click("#pkSoon");
  await page.click("#pkNoShow");
  await expect(page.locator("#edHead")).not.toHaveText("Buyer coming");
  // lowball
  await page.locator("summary", {hasText: "Quick replies to buyers"}).click();
  await page.fill("#buyerMsg", "would you take $150?"); await page.click("#chkMsg");
  await expect(page.locator("#chkOut")).toContainText("Lowball");
  expect(errs).toEqual([]);
});

test("Anyone looking? opens wanted-post searches that fit the item, with a reply to send", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "wanted");
  await writeOne(page);
  await page.click("#wanted");
  await expect(page.locator("#modalBody")).toContainText("Anyone looking for this?");
  await expect(page.locator("#wantRows a", {hasText: "Facebook ISO posts"})).toHaveAttribute("href", /facebook\.com\/search\/posts\/\?q=ISO/);
  await expect(page.locator("#wantRows a", {hasText: "Craigslist wanted"})).toBeVisible();
  await expect(page.locator("#wantRows a", {hasText: "r/Gear4Sale"})).toBeVisible();   // music gear gets gear-swap sources
  await expect(page.locator("#wantRows a", {hasText: "r/hardwareswap"})).toHaveCount(0);
  await expect(page.locator("#modalBody")).toContainText("I saw you're looking for");
  await page.click("#wantCopy");
  await expect(page.locator("#toast")).toContainText(/Reply copied|Couldn't copy/);
  expect(errs).toEqual([]);
});

test("schedule a listing: presets, available-from line, clock tag, due reminder opens it, spread over the week", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "sched");
  await writeOne(page);
  await page.click('#schedChips [data-sched="sat"]');
  await expect(page.locator("#schedNow")).toContainText("Scheduled for");
  await expect(page.locator('#schedChips [data-sched="sat"]')).toHaveClass(/yel/);
  const d = new Date(Date.now() + 3 * 864e5), p = n => String(n).padStart(2, "0");
  await page.fill("#availFrom", `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`); await page.locator("#availFrom").dispatchEvent("change");
  await closeEditor(page);
  await go(page, "vPile");
  await expect(page.locator("#list .item").first()).toContainText("⏰");
  // make it due now
  await page.evaluate(async () => { const c = liqT.item(document.querySelector("#list .item").dataset.id); await liqT.save({...c, postAt: Date.now() - 1000}); });
  await go(page, "vShoot");
  await expect(page.locator("#dueBar")).toContainText("Time to post");
  await page.click("#dueBar");
  await expect(page.locator("#editor")).toBeVisible();
  await closeEditor(page);
  // a second item, spread over the week
  await writeOne(page); await closeEditor(page);
  await page.evaluate(async () => { for (const el of document.querySelectorAll("#list .item")) { const c = liqT.item(el.dataset.id); await liqT.save({...c, postAt: null}); } });
  await go(page, "vPile");
  await page.click("#spreadWk");
  await expect(page.locator("#toast")).toContainText(/Scheduled 2 items over the week/);
  expect(errs).toEqual([]);
});

test("earnings log with CSV, backup and restore on a new phone, easy mode", async ({ page, browser }) => {
  const errs = watchErrors(page);
  await owner(page, "earn");
  await writeOne(page);
  await page.click('#statusBtns [data-s="sold"]'); await page.fill("#soldAmt", "350"); await page.click("#mYes");
  await go(page, "vPile");
  await page.click("#earnBtn");
  await expect(page.locator("#earn")).toContainText("kept from 1 sales");
  await expect(page.locator("#earn table").first()).toContainText("$350");
  const [csv] = await Promise.all([page.waitForEvent("download"), page.click("#earnCsv")]);
  expect(csv.suggestedFilename()).toMatch(/liquidate-earnings-.*\.csv/);
  await page.click("#mNo");
  // backup
  await go(page, "vSetup");
  const [bk] = await Promise.all([page.waitForEvent("download"), page.click("#bkSave")]);
  const file = await bk.path();
  await expect(page.locator("#bkNote")).toContainText("Backup of 1 items");
  // restore on a fresh account (another phone)
  const p2 = await browser.newPage(); const errs2 = watchErrors(p2);
  await owner(p2, "restore");
  await go(p2, "vSetup");
  await p2.setInputFiles("#bkLoad", file);
  await expect(p2.locator("#modalBody")).toContainText("1 aren't on this phone");
  await p2.click("#mYes");
  await expect(p2.locator("#toast")).toContainText("Restored 1 item");
  expect(await p2.evaluate(() => liqT.count())).toBe(1);
  // easy mode
  await page.locator("#easyOn").check();
  expect(await page.evaluate(() => document.documentElement.classList.contains("easy"))).toBe(true);
  expect(errs).toEqual([]); expect(errs2).toEqual([]);
});

test("reopening the app with items already there shows no error (startup order)", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "reopen");
  await writeOne(page); await closeEditor(page);
  await writeOne(page, ["p3.jpg"]); await closeEditor(page);
  for (let i = 0; i < 2; i++) { await page.reload(); await expect(page.locator("#gate")).toBeHidden(); await go(page, "vShoot"); await expect(page.locator("#gShot")).toHaveText("Front"); }
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("liq-errors") || "[]").length)).toBe(0);
  expect(errs).toEqual([]);
});

test("split retries a busy AI so no item is dropped", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "splitsafe");
  // 1) one write times out once: it's retried and all three are made, original replaced
  await writeOne(page, ["p3.jpg"], false);
  await mock("/_ai", {failMatch: 'ONLY for this one: "Up (DVD)"', failCode: "timeout", failTimes: 1});
  await page.click("#splitBtn2");
  await expect(page.locator("#splitRows .srow")).toHaveCount(3);
  await page.click("#mYes");
  await expect(page.locator("#toast")).toContainText("3 listings added", {timeout: 30_000});
  await expect(page.locator("#list .item")).toHaveCount(3);
  // the three split siblings are not flagged as duplicates
  await expect(page.locator("#dupBar")).toBeHidden();
  await mock("/_ai", {failMatch: ""});
  expect(errs).toEqual([]);
});

test("split with a write that keeps failing keeps the original", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "splitkeep");
  await writeOne(page, ["p3.jpg"], false);
  await mock("/_ai", {failMatch: 'ONLY for this one: "Inception (DVD)"', failCode: "bad_request", failTimes: 99});
  await page.click("#splitBtn2");
  await expect(page.locator("#splitRows .srow")).toHaveCount(3);
  await page.click("#mYes");
  await expect(page.locator("#toast")).toContainText("2 of 3 listings added", {timeout: 30_000});
  await expect(page.locator("#toast")).toContainText("Inception (DVD)");
  await expect(page.locator("#list .item")).toHaveCount(3);   // 2 new + the original kept
  await mock("/_ai", {failMatch: ""});
  expect(errs.filter(e => !/Split Inception/.test(e))).toEqual([]);
});

test("room sweep: shoot without Done between items, the AI sorts them at Review; demo clip and dashboard", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "sweep");
  await go(page, "vShoot");
  await page.locator("#sweepOn").check();
  await expect(page.locator("#gShot")).toHaveText("Room sweep");
  for (const f of ["p1.jpg", "p2.jpg", "p3.jpg", "p4.jpg"]) { await page.setInputFiles("#cam", `tests/fixtures/${f}`); await expect(page.locator("#toast")).toContainText("in this sweep"); }
  await expect(page.locator("#shotCount")).toContainText("4 photos");
  await page.click("#reviewBtn");
  await expect.poll(async () => (await state()).ai.calls.length, {timeout: 15_000}).toBeGreaterThan(0);   // the AI was asked to sort the sweep
  await expect(page.locator("#write")).toBeVisible({timeout: 15_000});
  await page.locator("#sweepOn").uncheck();
  await expect(page.locator("#gShot")).not.toHaveText("Room sweep");
  // demo clip on music gear
  await page.click("#write");
  await go(page, "vPile").catch(() => {});
  await expect(page.locator("#list .item").first()).toBeVisible({timeout: 30_000});
  await page.locator("#list .item").first().click();
  await expect(page.locator("#editor")).toBeVisible();
  await expect(page.locator("#clipBtn")).toBeVisible();
  const clip = Buffer.from("fake video");
  const dl = page.waitForEvent("download").catch(() => null);
  await page.setInputFiles("#clipIn", {name: "demo.mp4", mimeType: "video/mp4", buffer: clip});
  await expect(page.locator("#toast")).toContainText(/Clip/);
  expect(await page.evaluate(() => liqT.cur().clip)).toBe(true);
  await closeEditor(page);
  await go(page, "vPile");
  await page.click("#earnBtn");
  await expect(page.locator("#earn")).toContainText("Dashboard");
  await expect(page.locator("#earn")).toContainText("Still to sell");
  expect(errs).toEqual([]);
});

test("seasonal timing, offer coach counter, repost a stale listing, garage sale stickers, tax summary", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "five");
  await writeOne(page);
  await expect(page.locator("#seasonLine")).toBeVisible();          // an amp: holiday season
  await expect(page.locator("#seasonLine")).toContainText("holidays");
  // offer coach
  await page.locator("summary", {hasText: "Quick replies to buyers"}).click();
  await page.fill("#buyerMsg", "would you take $150?"); await page.click("#chkMsg");
  await expect(page.locator("#chkOut .coach")).toContainText("Coach: counter at");
  await page.fill("#buyerMsg", "can you do $350?"); await page.click("#chkMsg");
  await expect(page.locator("#chkOut .coach")).toContainText("counter at $365");
  await expect(page.locator("#chkCounter")).toBeVisible();
  // stale listing -> repost
  const id = await page.evaluate(async () => { const c = liqT.cur(), t = Date.now() - 20 * 864e5; await liqT.save({...c, status: "posted", listedAt: t, posted: {facebook: t}, autoDrop: false}); return c.id; });
  await closeEditor(page); await go(page, "vPile");
  await page.evaluate(id => liqT.open(id), id);
  await expect(page.locator("#repostBtn")).toBeVisible();
  await page.click("#repostBtn");
  await expect(page.locator("#toast")).toContainText("Fresh title");
  expect((await state()).ai.calls.at(-1).head.length).toBeGreaterThan(0);
  expect(await page.evaluate(id => liqT.item(id).reposts, id)).toBe(1);
  expect(await page.evaluate(id => Object.keys(liqT.item(id).posted || {}).length, id)).toBe(0);
  // sold one for the tax summary
  await closeEditor(page);
  await page.evaluate(async id => { const it = liqT.item(id); await liqT.save({...it, status: "sold", soldFor: 400, soldAt: Date.now(), ins: {...(it.ins || {}), paid: 300}}); }, id);
  await writeOne(page); await closeEditor(page);
  await go(page, "vPile");
  await page.click("#garageBtn");
  await expect(page.locator("#insReport h1")).toHaveText("Garage sale stickers");
  await expect(page.locator("#insReport .ptag .pp").first()).toContainText("$300");   // quick-sale price
  await page.click("#insClose");
  await page.click("#taxBtn");
  await expect(page.locator("#earn")).toContainText("Tax summary");
  await expect(page.locator("#earn")).toContainText("1 items, $100");
  expect(errs).toEqual([]);
});

test("simple by default: extra options are folded away until opened", async ({ page }) => {
  await page.addInitScript(() => { window.__simple = true; });
  const errs = watchErrors(page);
  await owner(page, "simple");
  await go(page, "vShoot");
  await expect(page.locator("#sweepOn")).toBeHidden();
  await page.locator("#fShoot summary").click();
  await expect(page.locator("#sweepOn")).toBeVisible();
  await writeOne(page, ["p1.jpg", "p2.jpg"], false);
  await expect(page.locator('#statusBtns [data-s="sell"]')).toBeVisible();
  await expect(page.locator("#wanted")).toBeHidden();
  await expect(page.locator("#brighten")).toBeHidden();
  const visibleButtons = await page.locator("#editor button:visible").count();
  await page.locator("#moreAct summary").click();
  await expect(page.locator("#splitBtn2")).toBeVisible();
  await closeEditor(page);
  await go(page, "vSetup");
  await expect(page.locator("#bkSave")).toBeHidden();
  await expect(page.locator("#fSteps summary")).toContainText("Selling accounts");
  expect(visibleButtons).toBeLessThan(30);
  expect(errs).toEqual([]);
});

// Swipe the first list row right. The list can re-render under us, so find the row again until it holds still.
async function swipeRight(page){
  let b = null;
  await expect.poll(async () => { const r = page.locator("#list .item").first(); try { await r.evaluate(e => e.scrollIntoView({block: "center"}), null, {timeout: 1000}); b = await r.boundingBox({timeout: 1000}); } catch { b = null; } return !!b; }, {timeout: 10_000}).toBe(true);
  await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + 120, b.y + b.height / 2, {steps: 4}); await page.mouse.move(b.x + 220, b.y + b.height / 2, {steps: 4}); await page.mouse.up();
}
test("fewer taps: note sets condition, swipe to sell, post to all sites in one flow, No AI mode", async ({ page, context }) => {
  test.setTimeout(120_000);
  const errs = watchErrors(page);
  await owner(page, "fewtaps");
  await go(page, "vShoot");
  await shoot(page, ["p1.jpg"]);
  await page.fill("#shotNote", "doesn't power on, cord included"); await page.locator("#shotNote").blur();
  await expect(page.locator('#condRow [data-cond="For parts / not working"]')).toHaveAttribute("aria-pressed", "true");
  await page.click("#nextItem");
  await bgDone(page);
  expect((await state()).ai.calls.at(-1).head.length).toBeGreaterThan(0);
  await go(page, "vPile");
  await expect(page.locator("#invBar")).toContainText("Swipe right to sell");
  // swipe right on the row: it moves to To post
  await swipeRight(page);
  await expect(page.locator("#toast")).toContainText("Moved to To post");
  await page.click('#tabs [data-f="draft"]');
  // swipe right on a To post row: the post-to-all flow starts
  await page.waitForTimeout(600);
  await swipeRight(page);
  await expect(page.locator("#modal")).toBeVisible();
  const n = await page.locator("#modal .gdots i").count(); expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) {
    const link = page.locator(i ? "#paNext" : "#paOpen");
    const pop = context.waitForEvent("page").catch(() => null);
    await link.click(); const p = await pop; await p?.close();
    await expect(page.locator("#modal h2")).toContainText("Posted on");
  }
  await page.click("#paDone");
  await expect(page.locator("#modal")).toBeHidden();
  await expect(page.locator("#edHead")).toHaveText("Listed");
  await expect(page.locator("#posts .done")).toHaveCount(n);
  await closeEditor(page);
  // No AI: Done with item puts it straight in inventory, with a way to let the AI write it later
  await go(page, "vShoot");
  await page.locator("#fShoot summary").click().catch(() => {});
  await page.click('#aiLvl [data-ai="none"]');
  await expect(page.locator("#fShootWhy")).toContainText("AI: No AI");
  const before = (await state()).ai.calls.length;
  await shoot(page, ["p2.jpg"]); await page.fill("#shotNote", "Box of printer paper"); await page.click("#nextItem");
  await bgDone(page);
  expect((await state()).ai.calls.length).toBe(before);
  await page.evaluate(() => liqT.open(liqT.newest()[0]));
  await expect(page.locator("#title")).toHaveValue("Box of printer paper");
  await expect(page.locator("#why")).toContainText("No AI used");
  expect(errs).toEqual([]);
});

test("turn a photo: the ↻ on an item's photo turns it a quarter turn", async ({ page }) => {
  const errs = watchErrors(page);
  await owner(page, "turn");
  await go(page, "vShoot"); await shoot(page, ["p1.jpg"]);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  const size = () => page.evaluate(async () => { const p = document.querySelector("#edPics img"); await p.decode().catch(() => {}); return [p.naturalWidth, p.naturalHeight]; });
  const [w, h] = await size();
  await page.click("#edPics [data-rotph]");
  await expect.poll(async () => (await size()).join("x")).toBe(`${h}x${w}`);
  expect(errs).toEqual([]);
});
