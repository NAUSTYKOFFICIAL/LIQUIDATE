// Phone posting: Reverb drafts made straight from the phone with your own Reverb token (Reverb's API is mocked),
// and the one-box-at-a-time copy buttons for the sites a phone can't fill.
import { test, expect } from "@playwright/test";
import { mock, owner, writeOne, watchErrors, go, closeEditor } from "./helpers.mjs";

test.beforeEach(async () => { await mock("/_reset"); });
const TOKEN = "rvTOKEN_abcdefghijklmnopqrstuvwxyz0123";
const CONDS = {conditions: [{display_name: "Excellent", uuid: "uuid-excellent"}, {display_name: "Very Good", uuid: "uuid-very-good"}, {display_name: "Good", uuid: "uuid-good"}]};

async function reverbApi(page, {listing = 200} = {}){
  const sent = [];
  await page.route("https://api.reverb.com/api/**", async route => {
    const r = route.request(), u = new URL(r.url());
    if (r.method() === "OPTIONS") return route.fulfill({status: 204, headers: {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST"}});
    const cors = {"access-control-allow-origin": "*", "content-type": "application/hal+json"};
    if (u.pathname === "/api/listing_conditions") return route.fulfill({headers: cors, body: JSON.stringify(CONDS)});
    if (u.pathname === "/api/my/account") return route.fulfill({status: r.headers().authorization === "Bearer " + TOKEN ? 200 : 401, headers: cors, body: "{}"});
    if (u.pathname === "/api/listings" && r.method() === "POST") {
      sent.push({auth: r.headers().authorization, body: r.postDataJSON()});
      if (listing !== 200) return route.fulfill({status: listing, headers: cors, body: JSON.stringify({message: "Make can't be blank", errors: {make: ["can't be blank"]}})});
      return route.fulfill({status: 201, headers: cors, body: JSON.stringify({listing: {id: 777, _links: {web: {href: "https://reverb.com/item/777-fender"}}}})});
    }
    return route.fulfill({status: 404, headers: cors, body: "{}"});
  });
  return sent;
}

test("connect Reverb once, then Send to Reverb makes the draft with brand, model, condition and photos", async ({ page }) => {
  const errs = watchErrors(page), sent = await reverbApi(page);
  await owner(page);
  await go(page, "vSetup");
  await expect(page.locator("#rvBox")).toContainText("Send drafts to Reverb");
  await page.fill("#rvTok", "short");
  await page.click("#rvSave");
  await expect(page.locator(".toast")).toContainText("doesn't look like a Reverb token");
  await page.fill("#rvTok", TOKEN); await page.click("#rvSave");
  await expect(page.locator("#rvBox .tg.ok")).toHaveText("On");
  expect(await page.evaluate(() => localStorage.getItem("liq-reverb"))).toBe(TOKEN);   // stays on this phone

  await writeOne(page, ["p1.jpg", "p2.jpg"]);
  const it = await page.evaluate(() => liqT.cur());
  await page.click("#posts [data-rvsend]");
  await expect(page.locator("#rvMake")).toHaveValue("Fender");
  await page.fill("#rvModel", "Blues Junior III");
  await page.click("#rvGo");
  await expect(page.locator("#posts a[data-rvopen]")).toHaveAttribute("href", "https://reverb.com/item/777-fender");
  await expect(page.locator(".toast")).toContainText("Draft saved on Reverb with 2 photos");
  expect(sent).toHaveLength(1);
  const b = sent[0].body;
  expect(sent[0].auth).toBe("Bearer " + TOKEN);
  expect(b.make).toBe("Fender"); expect(b.model).toBe("Blues Junior III");
  expect(b.title).toBe(it.title);                                  // Reverb is this item's main site
  expect(b.price).toEqual({amount: Math.round(it.price).toFixed(2), currency: "USD"});
  expect(b.photos).toHaveLength(2);
  expect(b.photos[0]).toMatch(/^https:\/\/photos\.example\.test\/.+expires=259200/);
  expect(b.description).toMatch(/^<p>/);
  expect(b.publish).toBeUndefined();                               // a draft: you publish on Reverb
  await page.waitForTimeout(4000);   // background photo cleanup and sync finish
  const after = await page.evaluate(id => liqT.item(id), it.id);
  expect(after.ins).toMatchObject({brand: "Fender", model: "Blues Junior III"});   // remembered for next time
  expect(after.reverbDraft?.id).toBe(777);
  expect(errs).toEqual([]);
});

test("Reverb errors are explained and the item can be sent again; disconnect removes the token", async ({ page }) => {
  watchErrors(page); await reverbApi(page, {listing: 422});
  await owner(page);
  await page.evaluate(t => localStorage.setItem("liq-reverb", t), TOKEN);
  await writeOne(page);
  await page.click("#posts [data-rvsend]");
  await page.click("#rvGo");
  await expect(page.locator("#rvErr")).toContainText("Reverb didn't save it.");
  await expect(page.locator("#rvErr")).toContainText("make: can't be blank");
  await expect(page.locator("#rvGo")).toHaveText("Try again");
  await page.click("#mNo");
  await closeEditor(page);
  await go(page, "vSetup");
  await page.click("#rvOff");
  expect(await page.evaluate(() => localStorage.getItem("liq-reverb"))).toBeNull();
  await expect(page.locator("#rvBox")).toContainText("Send drafts to Reverb");
});

test("on a phone, Post to all gives one-box-at-a-time copy buttons", async ({ page }) => {
  watchErrors(page);
  await page.context().route(/^https:\/\/(www\.ebay\.com|www\.facebook\.com|post\.craigslist\.org|reverb\.com)\//, r => r.fulfill({contentType: "text/html", body: "<p>sell page</p>"}));
  await owner(page);
  await writeOne(page);
  const it = await page.evaluate(() => liqT.cur());
  await page.click("#postAll");
  await page.click("#paOpen").catch(() => {});
  await expect(page.locator("#paCopy")).toBeVisible();
  await page.click('#paCopy [data-pc="price"]');
  await expect(page.locator(".toast")).toContainText("Price copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(String(Math.round(it.price)));
  await page.click('#paCopy [data-pc="title"]');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(it.title);
  await expect(page.locator('#paCopy [data-pc="title"]')).toHaveClass(/yel/);
  await expect(page.locator('#paCopy [data-pc="photos"]')).toBeVisible();
});
