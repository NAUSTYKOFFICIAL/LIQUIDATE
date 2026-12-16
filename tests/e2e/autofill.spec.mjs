// LiquiDate Autofill add-on on a computer: the real add-on is loaded into Chrome, the app hands it a listing,
// and practice copies of the eBay, Facebook, Craigslist and Reverb forms get filled (photos too), never posted.
import { test, expect, chromium, devices } from "@playwright/test";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { mock, owner, writeOne, watchErrors } from "./helpers.mjs";

const ROOT = path.resolve(new URL("../..", import.meta.url).pathname);
const EXT = path.join(ROOT, "extension");
const VER = JSON.parse(readFileSync(path.join(EXT, "manifest.json"), "utf8")).version;
const PAGES = {"www.ebay.com": "ebay", "www.facebook.com": "facebook", "post.craigslist.org": "craigslist", "reverb.com": "reverb"};
const URLS = {ebay: "https://www.ebay.com/lstng?mode=AddItem", facebook: "https://www.facebook.com/marketplace/create/item", craigslist: "https://post.craigslist.org/k/abc/dal?s=edit", reverb: "https://reverb.com/my/selling/listings/new"};

let ctx;
test.beforeAll(async () => {
  ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), "liq-ext-")), {
    channel: "chromium", baseURL: "http://localhost:4173", viewport: {width: 1280, height: 900},
    permissions: ["clipboard-read", "clipboard-write"],
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  // The selling sites are practice pages served from tests/fixtures/sites.
  await ctx.route(/^https:\/\/(www\.ebay\.com|www\.facebook\.com|post\.craigslist\.org|reverb\.com)\//, route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/fixtures/")) return route.fulfill({contentType: "text/javascript", body: readFileSync(path.join(ROOT, "tests", u.pathname))});
    return route.fulfill({contentType: "text/html", body: readFileSync(path.join(ROOT, "tests/fixtures/sites", PAGES[u.hostname] + ".html"))});
  });
});
test.afterAll(async () => { await ctx?.close(); });
test.beforeEach(async () => { await mock("/_reset"); });

const st = p => p.evaluate(() => window.state);

test("tap a site in LiquiDate and its listing form fills itself, photos too; nothing gets posted", async () => {
  const page = await ctx.newPage(), errs = watchErrors(page);
  await owner(page);
  await writeOne(page, ["p1.jpg", "p2.jpg", "p3.jpg"]);
  const it = await page.evaluate(() => liqT.cur()), T = k => (it.site !== k && it.v?.[k]?.title) || it.title;   // each site gets its own version
  await page.evaluate(id => liqT.save({...liqT.item(id), cond: "Good", ins: {brand: "Fender", model: "Blues Junior"}}), it.id);
  await page.evaluate(() => { document.getElementById("aZip").value = "75019"; document.getElementById("aZip").dispatchEvent(new Event("change")); });

  // The app knows the add-on is installed and says so.
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.liqAutofill || "")).toBe(VER);
  const opened = ctx.waitForEvent("page");
  await page.click("#posts a[data-k=ebay]");
  const ebay = await opened; await ebay.waitForURL(/ebay\.com/);
  await expect(page.locator(".toast")).toContainText("fills in by itself");

  // eBay: the form shows up late; the add-on waits for it.
  await expect.poll(async () => (await st(ebay)).photos, {timeout: 15_000}).toBe(3);
  await expect.poll(async () => (await st(ebay)).title).toBe(T("ebay").slice(0, 80));
  const e = await st(ebay);
  expect(Number(e.price)).toBe(Math.round(it.price));
  expect(e.condition).toBe("Used");
  expect(e.minOffer).toBeUndefined();          // "Minimum offer price" is left alone
  expect(e.condDesc).toBeUndefined();          // so is "Condition description"
  expect(e.search).toBeUndefined();            // and the site's search box
  expect(await ebay.frameLocator("#df").locator("body").innerText()).toContain("ebay version. Fender Blues Junior");
  const panel = ebay.locator("liq-autofill");
  await expect(panel).toContainText("Title");
  await expect(panel).toContainText("Photos: 3");
  await expect(panel).toContainText("never posts for you");

  // Facebook: React-style boxes, a pop-up Condition menu, and a hidden photo picker.
  const fb = await ctx.newPage(); await fb.goto(URLS.facebook);
  await expect.poll(async () => (await st(fb)).condition, {timeout: 15_000}).toBe("Used - Good");
  const f = await st(fb);
  expect(f.title).toBe(T("facebook")); expect(Number(f.price)).toBe(Math.round(it.price)); expect(f.photos).toBe(3);
  expect(f.description).toContain("Pickup in");   // the local-pickup version of the text
  expect(f.search).toBeUndefined();

  // Craigslist: classic form, select menu, ZIP from Setup, brand and model.
  const cl = await ctx.newPage(); await cl.goto(URLS.craigslist);
  await expect.poll(() => cl.inputValue("[name=PostingTitle]"), {timeout: 15_000}).not.toBe("");
  expect(await cl.inputValue("[name=postal]")).toBe("75019");
  expect(await cl.inputValue("[name=condition]")).toBe("40");
  expect(await cl.inputValue("[name=sale_manufacturer]")).toBe("Fender");
  expect(await cl.inputValue("[name=sale_model]")).toBe("Blues Junior");
  expect(await cl.inputValue("[name=geographic_area]")).toBe("");
  expect(await cl.inputValue("[name=PostingBody]")).toContain("If the ad is up, it's available");
  expect(await cl.evaluate(() => document.querySelector("input[type=file]").files.length)).toBe(3);

  // Reverb: brand, model, condition, "Your price" (not "Original price"), rich-text description.
  const rv = await ctx.newPage(); await rv.goto(URLS.reverb);
  await expect.poll(() => rv.inputValue("#b"), {timeout: 15_000}).toBe("Fender");
  expect(await rv.inputValue("#mo")).toBe("Blues Junior");
  expect(await rv.inputValue("#y")).toBe("");
  expect(await rv.inputValue("#c")).toBe("Very Good");
  expect(Number(await rv.inputValue("#p"))).toBe(Math.round(it.price));
  expect(await rv.inputValue("#op")).toBe("");
  expect((await rv.locator("#d").innerText()).length).toBeGreaterThan(20);

  // Nothing you typed yourself gets overwritten; Fill again does replace it.
  const fb2 = await ctx.newPage(); await fb2.goto(URLS.facebook);
  await expect.poll(async () => (await st(fb2)).title, {timeout: 15_000}).toBeTruthy();
  await fb2.fill("#t", "My own title"); await fb2.locator("liq-autofill button", {hasText: "Fill again"}).click();
  await expect.poll(async () => (await st(fb2)).title).toBe(T("facebook"));
  await fb2.locator("liq-autofill button", {hasText: "Done with item"}).click();
  await expect(fb2.locator("liq-autofill")).toHaveCount(0);
  const cl2 = await ctx.newPage(); await cl2.goto(URLS.craigslist); await cl2.waitForTimeout(1500);
  expect(await cl2.inputValue("[name=PostingTitle]")).toBe("");   // cleared: no more filling
  expect(errs).toEqual([]);
});

test("the add-on uses the newest fill rules the app sends, so a fix needs no reinstall", async () => {
  const page = await ctx.newPage(); watchErrors(page);
  await page.goto("/config.js");    // any LiquiDate page: the add-on's bridge runs there
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.liqAutofill || "")).toBe(VER);
  const rules = JSON.parse(readFileSync(path.join(ROOT, "public/autofill-rules.json"), "utf8"));
  // A site renamed "Your price" to "Asking": the app ships a rules update with the new wording.
  rules.version += 1;
  rules.sites.reverb.fields.find(f => f.key === "price").labels.unshift("^asking$");
  const listing = {id: "x1", title: "Boss DS-1", sites: {reverb: {title: "Boss DS-1 Distortion", price: 40, body: "Works great.", cond: "Excellent", make: "Boss", model: "DS-1"}}, photos: []};
  await page.evaluate(([listing, rules]) => new Promise(res => { addEventListener("message", e => e.data?.source === "liq-ext" && res()); postMessage({source: "liquidate", type: "autofill", listing, rules}, location.origin); }), [listing, rules]);
  const rv = await ctx.newPage();
  await rv.route("https://reverb.com/my/selling/listings/new", r => r.fulfill({contentType: "text/html", body: `<label for="a">Asking</label><input id="a"><label for="t">Title</label><input id="t">`}));
  await rv.goto(URLS.reverb);
  await expect.poll(() => rv.inputValue("#a"), {timeout: 15_000}).toBe("40");
  expect(await rv.inputValue("#t")).toBe("Boss DS-1 Distortion");
  // Older rules never replace newer ones.
  await page.evaluate(([listing, rules]) => new Promise(res => { addEventListener("message", e => e.data?.source === "liq-ext" && res()); postMessage({source: "liquidate", type: "autofill", listing, rules: {...rules, version: 0, sites: {}}}, location.origin); }), [listing, rules]);
  const rv2 = await ctx.newPage();
  await rv2.route("https://reverb.com/my/selling/listings/new", r => r.fulfill({contentType: "text/html", body: `<label for="a">Asking</label><input id="a">`}));
  await rv2.goto(URLS.reverb);
  await expect.poll(() => rv2.inputValue("#a"), {timeout: 15_000}).toBe("40");
});

test("Setup explains the add-on on a computer and on a phone, and shows it's on", async () => {
  const page = await ctx.newPage(); watchErrors(page);
  await page.goto("/"); await page.waitForTimeout(1500);
  if (await page.locator("#gUp").isVisible()) await owner(page);   // still signed in from the first test otherwise
  await page.click('nav button[data-v="vSetup"]');
  await expect(page.locator("#afBox")).toContainText("Auto-fill on this computer");
  await expect(page.locator("#afBox .tg.ok")).toHaveText("On");
  const plain = await chromium.launch(); const p2 = await (await plain.newContext({baseURL: "http://localhost:4173", viewport: {width: 1280, height: 900}})).newPage();
  await owner(p2);
  await p2.click('nav button[data-v="vSetup"]');
  await expect(p2.locator("#afBox a[download]")).toHaveAttribute("href", "liquidate-autofill.zip");
  await expect(p2.locator("#afBox")).toContainText("Load unpacked");
  const phone = await (await plain.newContext({...devices["Pixel 7"], baseURL: "http://localhost:4173"})).newPage();
  await owner(phone);
  await phone.click('nav button[data-v="vSetup"]');
  await expect(phone.locator("#afBox")).toContainText("Open LiquiDate in Chrome on your PC");
  await expect(phone.locator("#afBox a[download]")).toHaveCount(0);
  await plain.close();
});

test("eBay's first steps: the item box and the condition question get filled", async () => {
  const page = await ctx.newPage(); watchErrors(page);
  await page.goto("/"); await expect.poll(() => page.evaluate(() => document.documentElement.dataset.liqAutofill || "")).toBe(VER);
  const listing = {id: "e1", title: "Amp", sites: {ebay: {title: "Fender Blues Junior III", price: 380, body: "Works.", cond: "Used"}}, photos: []};
  await page.evaluate(listing => new Promise(res => { addEventListener("message", e => e.data?.source === "liq-ext" && res()); postMessage({source: "liquidate", type: "autofill", listing}, location.origin); }), listing);
  // Shaped like eBay's real prelist page and its "Confirm details" condition dialog (checked on ebay.com).
  const eb = await ctx.newPage();
  await eb.route("https://www.ebay.com/sl/prelist/suggest", r => r.fulfill({contentType: "text/html", body: `
    <input type="text" aria-label="Search for anything" id="gh">
    <input type="text" id="kw" aria-label="Tell us what you're selling" placeholder="Tell us what you're selling">
    <div class="se-field"><fieldset><legend class="clipped"><span>Select the condition of your item</span></legend>
      ${["New", "Open box", "Used", "For parts or not working"].map((t, i) => `<div><input type="radio" name="condition" id="c${i}" value="${i}"><label for="c${i}">${t}</label></div>`).join("")}
    </fieldset></div>`}));
  await eb.goto("https://www.ebay.com/sl/prelist/suggest");
  await expect.poll(() => eb.inputValue("#kw"), {timeout: 15_000}).toBe("Fender Blues Junior III");
  await expect.poll(() => eb.evaluate(() => document.querySelector("input[name=condition]:checked")?.value)).toBe("2");
  expect(await eb.inputValue("#gh")).toBe("");
});

test("Setup lists a Sign in button per site, and each site turns green once you're signed in there", async () => {
  const page = await ctx.newPage(), errs = watchErrors(page);
  await page.goto("/"); await page.waitForTimeout(1500);
  if (await page.locator("#gUp").isVisible()) await owner(page);
  await page.click('nav button[data-v="vSetup"]');
  const box = page.locator("#signBox"), row = k => box.locator(`[data-site=${k}]`);
  await expect(row("reverb")).toContainText("Not checked yet");
  await expect(row("reverb").locator("a[data-signin]")).toHaveAttribute("href", /^https:\/\/reverb\.com\/signin/);
  await expect(row("ebay").locator("a[data-signin]")).toHaveAttribute("href", /^https:\/\/signin\.ebay\.com\//);
  await expect(row("facebook").locator("a[data-signin]")).toHaveAttribute("href", /^https:\/\/www\.facebook\.com\/login/);
  await expect(row("craigslist")).toContainText("optional");
  const site = async (url, body) => { const p = await ctx.newPage(); await p.route(url, r => r.fulfill({contentType: "text/html", body})); await p.goto(url); return p; };
  // Signed in on Reverb (its header has a Sign out link): the row turns green by itself, and the Reverb setup step counts as done.
  await site("https://reverb.com/", `<header><a href="/my/account">Account</a><a href="/signout">Sign out</a></header>`);
  await expect(row("reverb")).toContainText("Signed in", {timeout: 15_000});
  await expect(row("reverb").locator("a")).toHaveText("Open");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("liq-setup") || "{}").reverb)).toBe(true);
  // Facebook's sign-in page: not signed in.
  await site("https://www.facebook.com/login/", `<form action="/login/"><input name="email"><input name="pass" type="password"></form>`);
  await expect(row("facebook")).toContainText("Not signed in", {timeout: 15_000});
  // A page that shows both a greeting and a Sign in link counts as signed out.
  await site("https://www.ebay.com/", `<header><span class="gh-identity__greeting">Hi! <a href="https://signin.ebay.com/ws/eBayISAPI.dll?SignIn">Sign in</a></span></header>`);
  await expect(row("ebay")).toContainText("Not signed in", {timeout: 15_000});
  await site("https://www.ebay.com/", `<header><span class="gh-identity__greeting">Hi Robb!</span><a href="https://www.ebay.com/mys/home">My eBay</a></header>`);
  await expect(row("ebay")).toContainText("Signed in", {timeout: 15_000});
  // A fresh visit to LiquiDate asks the add-on and shows the same.
  const again = await ctx.newPage(); await again.goto("/"); await again.click('nav button[data-v="vSetup"]');
  await expect(again.locator("#signBox [data-site=reverb]")).toContainText("Signed in");
  expect(errs).toEqual([]);
});
