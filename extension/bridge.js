// Runs on the LiquiDate app page only. It tells the app the add-on is here, and keeps the listing
// the app hands over (plus the app's current fill rules) until you open the selling site,
// and passes back which selling sites you're signed in to.
(() => {
  const V = chrome.runtime.getManifest().version;
  document.documentElement.dataset.liqAutofill = V;
  const str = (v, n) => typeof v === "string" ? v.slice(0, n) : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
  function clean(l){
    if (!l || typeof l !== "object" || !l.sites || typeof l.sites !== "object") return null;
    const sites = {};
    for (const [k, x] of Object.entries(l.sites).slice(0, 12)) {
      if (!/^[a-z0-9_-]{1,30}$/.test(k) || !x || typeof x !== "object") continue;
      sites[k] = {title: str(x.title, 300), price: str(x.price, 20), body: str(x.body, 20000), cond: str(x.cond, 80), make: str(x.make, 80), model: str(x.model, 120), zip: str(x.zip, 12)};
    }
    const photos = (Array.isArray(l.photos) ? l.photos : []).filter(u => typeof u === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(u) && u.length < 8e6).slice(0, 12);
    return {id: str(l.id, 80), title: str(l.title, 300), sites, photos, at: Date.now()};
  }
  // Which selling sites you're signed in to, as the add-on last saw on each site. Only yes/no and when.
  const tell = a => window.postMessage({source: "liq-ext", type: "accounts", accounts: a && typeof a === "object" ? a : {}}, location.origin);
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.accounts) tell(c.accounts.newValue); });
  window.addEventListener("message", async e => {
    if (e.source !== window || e.origin !== location.origin) return;
    const d = e.data; if (!d || d.source !== "liquidate") return;
    if (d.type === "accounts?") { tell((await chrome.storage.local.get("accounts")).accounts); return; }
    if (d.type !== "autofill") return;
    const listing = clean(d.listing); if (!listing) return;
    const st = await chrome.storage.local.get("rules"), r = d.rules;
    const set = {pending: listing};
    if (r && typeof r === "object" && r.sites && Number(r.version) >= Number(st.rules?.version || 0)) set.rules = r;
    await chrome.storage.local.set(set);
    window.postMessage({source: "liq-ext", type: "stored", id: listing.id, version: V}, location.origin);
  });
})();
