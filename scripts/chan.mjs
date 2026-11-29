import { chromium } from "@playwright/test";
const b = await chromium.launch(); const p = await b.newPage();
await p.goto("http://localhost:4173/vendor/supabase.js?raw"); // any same-origin page
const r = await p.evaluate(async () => {
  await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "/vendor/supabase.js"; s.onload = res; s.onerror = rej; document.head.append(s); });
  const sb = supabase.createClient("https://example.invalid", "sb_publishable_x");
  const sub = name => sb.channel(name).on("postgres_changes", {event: "*", schema: "public", table: "docs"}, () => {}).subscribe();
  const out = {};
  try { sub("hh-1"); sub("hh-1"); out.same = "no error"; } catch (e) { out.same = e.message; }
  try { sub("hh-2-a"); sub("hh-2-b"); out.unique = "no error"; } catch (e) { out.unique = e.message; }
  return out;
});
console.log(r); await b.close();
