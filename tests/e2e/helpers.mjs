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
export function skipWiz(page){ if (page._wizSkip) return; page._wizSkip = true; return page.addInitScript(() => { if (!window.__wizOn) try { localStorage.setItem("liq-wiz", "1"); } catch {} if (!window.__simple) try { localStorage.setItem("liq-expand", "1"); } catch {} }); }
export async function signUp(page, addr, pw = "password123"){
  await skipWiz(page); await page.goto("/");
  await page.click("#gUp");
  await page.fill("#gEmail", addr); await page.fill("#gPw", pw); await page.click("#gGo");
  await expect(page.locator("#gJoin")).toBeVisible();
}
export async function createHousehold(page, name = "Robb"){
  await page.fill("#gHh", "Test house"); await page.fill("#gMe", name); await page.click("#gNew");
  await expect(page.locator("#gate")).toBeHidden();
}
export async function owner(page, tag = "owner"){
  const e = email(tag); await signUp(page, e); await createHousehold(page); return e;
}
export async function go(page, view){ await page.click(`nav button[data-v="${view}"]`); await expect(page.locator("#" + view)).toBeVisible(); }
// Waits for each photo to be counted, not just for a "Saved" toast (the last photo's toast can still be showing).
export async function shoot(page, files){
  for (const f of files) {
    const n = await page.evaluate(() => parseInt(document.getElementById("shotCount").textContent) || 0);
    await page.setInputFiles("#cam", `tests/fixtures/${f}`);
    await expect(page.locator("#shotCount")).toContainText(`${n + 1} photo`);
  }
}
export async function writeOne(page, files = ["p1.jpg", "p2.jpg"], sell = true){
  await go(page, "vShoot"); await shoot(page, files);
  await page.click("#reviewBtn"); await page.click("#write");
  await expect(page.locator("#editor")).toBeVisible({timeout: 20_000});
  await expect(page.locator("#edHead")).toHaveText("Undecided");
  if (sell) { await page.click('#statusBtns [data-s="sell"]'); await expect(page.locator("#edHead")).not.toHaveText("Undecided"); }
}
export async function closeEditor(page){ await page.click("#back"); await expect(page.locator("#editor")).toBeHidden(); }
export const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
