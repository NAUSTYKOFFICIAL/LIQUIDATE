import { expect } from "@playwright/test";
export const BASE = "http://localhost:4173";
export const mock = async (route, body = {}) => (await fetch(BASE + "/mock" + route, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})).json();
export const state = () => mock("/_state");
let n = 0;
export const email = tag => `${tag}-${Date.now().toString(36)}-${n++}@example.com`;

export function watchErrors(page){
  const errs = []; skipWiz(page);
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); if (m.type() === "warning" && /^LiquiDate error/.test(m.text())) errs.push(m.text()); });
  page.on("dialog", d => d.accept());
  return errs;
}
// Most tests skip the first-run wizard; the wizard test turns it back on.
export function skipWiz(page){ if (page._wizSkip) return; page._wizSkip = true; return page.addInitScript(() => { if (!window.__wizOn) try { localStorage.setItem("liq-wiz", "1"); localStorage.setItem("liq-a2hs", "1"); } catch {} if (!window.__simple) try { localStorage.setItem("liq-expand", "1"); } catch {} }); }
export async function signUp(page, addr, pw = "password123"){
  await skipWiz(page); await page.goto("/");
  await page.click("#gUp");
  await page.fill("#gEmail", addr); await page.fill("#gPw", pw); await page.click("#gGo");
  await expect(page.locator("#gJoin")).toBeVisible();
}
export async function createHousehold(page, name = "Sam"){
  await page.fill("#gHh", "Test house"); await page.fill("#gMe", name); await page.click("#gNew");
  await expect(page.locator("#gate")).toBeHidden();
}
export async function owner(page, tag = "owner"){
  const e = email(tag); await signUp(page, e); await createHousehold(page); return e;
}
export async function go(page, view){ await page.click(`nav button[data-v="${view}"]`); await expect(page.locator("#" + view)).toBeVisible(); }
// Waits for each photo to be counted, not just for a "Saved" toast (the last photo's toast can still be showing).
export async function shoot(page, files){
  await expect.poll(() => page.evaluate(() => window.liqT ? liqT.bg() : 0), {timeout: 30_000}).toBe(0);   // tray counts are stable once the background writer is idle
  for (const f of files) {
    const n = await page.evaluate(() => parseInt(document.getElementById("shotCount").textContent) || 0);
    await page.setInputFiles("#cam", `tests/fixtures/${f}`);
    await expect(page.locator("#shotCount")).toContainText(`${n + 1} photo`);
  }
}
// Done with item hands items to the AI in the background. Wait for it, then (like the old Write) open a single
// new item in the editor, or show Inventory for several.
export const bgDone = (page, timeout = 30_000) => expect.poll(() => page.evaluate(() => liqT.bg()), {timeout}).toBe(0);
export async function writeNow(page){
  const before = await page.evaluate(() => liqT.count());
  if (await page.locator("#nextItem").isVisible()) await page.click("#nextItem");
  await expect.poll(() => page.evaluate(() => liqT.bg()), {timeout: 30_000}).toBe(0);
  const made = await page.evaluate(() => liqT.count()) - before;
  await page.evaluate(() => liqT.view("vPile"));
  if (made <= 1) await page.evaluate(() => liqT.open(liqT.newest()[0]));
  return made;
}
export async function writeOne(page, files = ["p1.jpg", "p2.jpg"], sell = true){
  await go(page, "vShoot"); await shoot(page, files);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#edHead")).toHaveText("Undecided");
  if (sell) { await page.click('#statusBtns [data-s="sell"]'); await expect(page.locator("#edHead")).not.toHaveText("Undecided"); }
}
export async function closeEditor(page){ const deep = await page.locator("#editor.drill").count(); await page.click("#back"); if (deep) await page.click("#back"); await expect(page.locator("#editor")).toBeHidden(); }   // in menu mode the first Back leaves the open part
// Opens one part of the item screen. In menu mode that's a tap on its row; with "Show all options" on it's already on screen.
export async function openPart(page, k){ if (await page.locator("#editor.menu").count()) { if (await page.locator("#editor.drill").count()) await page.click("#back"); await page.click(`#edMenu [data-pg="${k}"]`); } }
export const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
// Buttons, links and fold headers that are cut off: past the screen's left or right edge, or text wider than the button.
// A row that scrolls sideways on purpose counts too: on a phone it reads as cut off.
export const clipped = page => page.evaluate(() => [...document.querySelectorAll("button, a.btn, label.btn, summary")].filter(el => {
  if (!el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true})) return false;
  const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  return r.right > window.innerWidth + 1 || r.left < -1 || el.scrollWidth > el.clientWidth + 2;
}).map(el => { let p = el.parentElement, sc = ""; while (p) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll") { sc = (p.id || p.className).toString().slice(0, 20); break; } p = p.parentElement; } return (el.id ? "#" + el.id + " " : "") + (el.textContent || "").trim().slice(0, 30) + (sc ? " [in " + sc + "]" : ""); }));
