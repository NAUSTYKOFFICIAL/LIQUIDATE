import { chromium, devices } from "@playwright/test";
const b = await chromium.launch(); const ctx = await b.newContext({...devices["Pixel 7"]}); const page = await ctx.newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text()); });
const B = "http://localhost:4173"; const M = (r, body = {}) => fetch(B + "/mock" + r, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
await M("/_reset"); await M("/_ai", {delay: 4000});
await page.goto(B + "/"); await page.click("#gUp"); await page.fill("#gEmail", "slow@example.com"); await page.fill("#gPw", "password123"); await page.click("#gGo");
await page.fill("#gHh", "H"); await page.fill("#gMe", "R"); await page.click("#gNew"); await page.waitForSelector("#gate", {state: "hidden"});
await page.setInputFiles("#cam", "tests/fixtures/p1.jpg"); await page.waitForTimeout(800);
await page.click("#reviewBtn"); await page.click("#write");
for (let i = 0; i < 4; i++) { await page.waitForTimeout(1100); console.log(await page.locator("#busyTxt").innerText()); }
await page.waitForTimeout(2000); console.log("errs", errs);
await M("/_ai", {delay: 0}); await b.close();
