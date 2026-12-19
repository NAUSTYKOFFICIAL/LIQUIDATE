{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => (n || n === 0) && !isNaN(n) ? "$" + Math.round(Number(n)).toLocaleString() : "";
const DAY = 86400000;
function AIL(){ try { return localStorage.getItem("liq-ai") || "heavy"; } catch { return "heavy"; } }
const AILN = {none: "No AI", light: "Light", heavy: "Heavy"};
const LIVE = false;
const REFS = {card: "a credit card (3.37 x 2.13 in)", paper: "a sheet of letter printer paper (8.5 x 11 in)", bill: "a US dollar bill (6.14 x 2.61 in)", can: "a 12 oz soda can (4.83 in tall, 2.6 in wide)", phone: "a smartphone (about 6.3 x 3 in)"};
let REF = ""; try { REF = localStorage.getItem("liq-ref") || ""; } catch {}
const refTxt = () => REF && REFS[REF] ? `SIZE REFERENCE: the seller put ${REFS[REF]} in at least one photo of each item. Find it and use it to scale the item's real size and the box size. Don't mention it in the listing.` : "";
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const BROWSER = IOS ? "Safari" : "Chrome";
const PL = window.LiqPlatform || {mode: "local", ctx: {}};
let hhMembers = [], seenPending = null, syncState = {pending: 0, online: navigator.onLine};
let ROLE = "solo", MEM = {}, famItems = {}, ownRemote = null, dbRef = null, myUid = null, myName = "";
let PEOPLE = [], me = "";
try { PEOPLE = JSON.parse(localStorage.getItem("liq-people") || "[]"); me = localStorage.getItem("liq-me") || ""; } catch {}
const NAMES = () => { const m = [...new Set(Object.values(MEM).filter(Boolean))]; return m.length ? [...new Set([...(PEOPLE.length ? PEOPLE : ["Me"]), ...m])] : PEOPLE; };
const ownerOf = x => x._fam ? (MEM[x._fam] || "Family member") : PEOPLE.includes(x.who) ? x.who : (PEOPLE[0] || (Object.keys(MEM).length ? "Me" : ""));
const goneSoon = new Set();  // items removed with Undo still possible; hidden even if a sync brings them back
const mine = () => (ROLE === "member" || NAMES().length < 2 && !PEOPLE.length || me === "*" ? items : items.filter(x => ownerOf(x) === me)).filter(x => !goneSoon.has(x.id));
const inReview = x => x.status === "review" || x.status === "changes";
const newWho = () => PEOPLE.length ? (me === "*" || !PEOPLE.includes(me) ? PEOPLE[0] : me) : undefined;
let A = {city: "", metro: "", cl: ""};
try { A = {...A, ...JSON.parse(localStorage.getItem("liq-area") || "{}")}; } catch {}
const town = () => (A.city || "").split(",")[0].trim() || "my area";
const near = q => `https://www.google.com/maps/search/${encodeURIComponent(q + " near " + (A.city || ""))}`;
const SITES = {
  ebay:{name:"eBay", url:"https://www.ebay.com/sl/prelist/suggest", local:false},
  reverb:{name:"Reverb", url:"https://reverb.com/my/selling/listings/new", local:false},
  facebook:{name:"Facebook Marketplace", short:"Facebook", url:"https://www.facebook.com/marketplace/create/item", local:true},
  craigslist:{name:"Craigslist", short:"Craigslist", get url(){ return A.cl ? `https://post.craigslist.org/c/${encodeURIComponent(A.cl.trim().toLowerCase())}` : "https://post.craigslist.org/"; }, local:true}
};
const OTHER = {
  offerup:{n:"OfferUp", u:"https://offerup.com", app:"com offerup"},
  mercari:{n:"Mercari", u:"https://www.mercari.com"},
  poshmark:{n:"Poshmark", u:"https://poshmark.com"},
  depop:{n:"Depop", u:"https://www.depop.com"},
  etsy:{n:"Etsy (vintage)", u:"https://www.etsy.com/sell"},
  discogs:{n:"Discogs", u:"https://www.discogs.com"},
  swappa:{n:"Swappa", u:"https://swappa.com"},
  backmarket:{n:"Back Market trade-in", u:"https://www.backmarket.com"},
  decluttr:{n:"Decluttr", u:"https://www.decluttr.com"},
  chairish:{n:"Chairish", u:"https://www.chairish.com"},
  aptdeco:{n:"AptDeco", u:"https://www.aptdeco.com"},
  kaiyo:{n:"Kaiyo", u:"https://kaiyo.com"},
  firstdibs:{n:"1stDibs", u:"https://www.1stdibs.com"},
  nextdoor:{n:"Nextdoor", u:"https://nextdoor.com"},
  fbgroups:{n:"Facebook buy/sell groups", u:"https://www.facebook.com/groups/discover"},
  sweetwater:{n:"Sweetwater Gear Exchange", u:"https://www.sweetwater.com/used/"},
  guitarcenter:{n:"Guitar Center trade-in", u:"https://www.guitarcenter.com"},
  officebuyers:{n:"Local office furniture buyers", get u(){ return near("used office furniture buyers"); }},
  ewaste:{n:"Electronics recycling / parts buyers", get u(){ return near("electronics recycling"); }, give:1},
  donate:{n:"Donation drop-off", get u(){ return near("donation center"); }, give:1},
  habitat:{get n(){ return /dallas/i.test(A.metro + A.city) ? "Dallas Habitat ReStore (free pickup)" : "Habitat ReStore"; }, get u(){ return /dallas/i.test(A.metro + A.city) ? "https://dallasareahabitat.org" : "https://www.habitat.org/restores"; }, give:1, tip:"Takes furniture, appliances, tools and building materials, with a tax receipt. Many ReStores pick up free."},
  salvation:{n:"Salvation Army free pickup", u:"https://satruck.org", give:1, tip:"Schedule online for furniture and household goods."},
  vva:{n:"Vietnam Veterans of America pickup", u:"https://pickupplease.org", give:1, tip:"Porch pickup for clothes and small household items. Check that they cover your area."},
  goodwill:{n:"Goodwill drop-off", get u(){ return near("Goodwill donation"); }, give:1, tip:"Drive-up drop-off, ask for a receipt."},
  bestbuy:{n:"Best Buy recycling (free)", u:"https://www.bestbuy.com/ecycle", give:1, tip:"Free for printers, scanners, ink and toner. Up to 3 per household per day."},
  staples:{n:"Staples ink and toner rewards", u:"https://www.staples.com/sbd/cre/noheader/sustainability-center/recycling-services/electronics", give:1, tip:"Earn store credit for empty or extra cartridges. Printers cost $9.99 to recycle here, so take those to Best Buy."},
  buynothing:{n:"Buy Nothing group", u:"https://buynothingproject.org", give:1, tip:"Neighbors pick up free stuff fast. Great for office supplies and odds and ends."},
  schools:{n:"Local schools and churches", get u(){ return near("schools"); }, give:1, tip:"Teachers and churches often want paper, binders, toner and office supplies. Call first."}
};
$("site").innerHTML = Object.entries(SITES).map(([k,s]) => `<option value="${k}">${esc(s.name)}</option>`).join("");
function renderQuick(){ $("quick").innerHTML = [["ebay","eBay"],["reverb","Reverb"],["facebook","Facebook"],["craigslist","Craigslist"]].map(([k,l]) => `<a class="btn" href="${SITES[k].url}" target="_blank" rel="noopener">${l}</a>`).join(""); } renderQuick();

let tabPicked = false, busyStop = null, deepDone = false;
function reportErr(e){ const m = String(e?.message || e?.reason?.message || e?.reason || e || "error").slice(0, 300); console.warn("LiquiDate error:", e);
  try { const L = JSON.parse(localStorage.getItem("liq-errors") || "[]"); L.unshift({t: Date.now(), m, v: window.LIQ_CONFIG?.version || ""}); localStorage.setItem("liq-errors", JSON.stringify(L.slice(0, 8))); } catch {}
  const el = document.getElementById("toast"); if (el) { el.textContent = "Something went wrong: " + m.slice(0, 140); el.hidden = false; setTimeout(() => el.hidden = true, 9000); } }
window.addEventListener("error", e => reportErr(e.error || e.message));
window.addEventListener("unhandledrejection", e => reportErr(e.reason));
let items = [], filter = "inv", cur = null, photoMem = {}, sample = null, store = null, imgMax = 4, imgLimit = 0, dl = null, lastSite = null;
let setup = {}, extras = {};   // declared early: an item opened from a link at startup reads them
let tray = [], meta = {}, curN = 1, groups = [], bundling = false, picked = new Set();

/* ---------- photo storage on this phone (IndexedDB) ---------- */
let idbP = null;
function idb(){
  if (!idbP) idbP = new Promise(res => {
    try {
      const r = indexedDB.open("liquidate", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("photos", {keyPath: "id"}); r.result.createObjectStore("kv"); };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch { res(null); }
  });
  return idbP;
}
async function tx(storeName, mode, fn){
  const d = await idb(); if (!d) return null;
  return new Promise(res => { try { const t = d.transaction(storeName, mode), s = t.objectStore(storeName); const out = fn(s); t.oncomplete = () => res(out?.result ?? true); t.onerror = () => res(null); } catch { res(null); } });
}
const putPhoto = p => tx("photos", "readwrite", s => s.put({id: p.id, n: p.n, itemId: p.itemId || null, blob: p.blob, small: p.small, thumb: p.thumb, t: p.t, aid: p.aid || null, orig: p.orig || null, origSmall: p.origSmall || null, origThumb: p.origThumb || null}));
const delPhoto = id => tx("photos", "readwrite", s => s.delete(id));
const allPhotos = () => tx("photos", "readonly", s => s.getAll());
const saveMeta = () => tx("kv", "readwrite", s => s.put({meta, curN}, "tray"));
const loadMeta = () => tx("kv", "readonly", s => s.get("tray"));
const withUrl = p => ({...p, u: URL.createObjectURL(p.blob)});

(async () => {
  const [ph, m] = await Promise.all([allPhotos(), loadMeta()]);
  if (m) { meta = m.meta || {}; curN = m.curN || 1; for (const k in meta) if (meta[k]?.sorting) { delete meta[k].sorting; meta[k].lib = true; } }
  for (const p of (ph || []).sort((a,b) => a.t - b.t)) {
    if (p.itemId) (photoMem[p.itemId] ||= []).push(withUrl(p));
    else tray.push(withUrl(p));
  }
  renderShot(); setTimeout(bgPump, 2500); setTimeout(() => { try { writeLater(); } catch {} }, 4000);   // after the item list has loaded
  if (cur) renderSave();
})();

/* ---------- listings: private per-person db, else this browser ---------- */
const local = {
  all(){ try { return JSON.parse(localStorage.getItem("liq-items") || "[]"); } catch { return []; } },
  put(list){ try { localStorage.setItem("liq-items", JSON.stringify(list)); } catch {} }
};
async function save(it){
  it.updated = Date.now();
  const i = items.findIndex(x => x.id === it.id);
  if (i >= 0 && (items[i].liveAt || 0) > (it.liveAt || 0)) { it.live = items[i].live; it.liveAt = items[i].liveAt; if (cur && cur.id === it.id) { cur.live = it.live; cur.liveAt = it.liveAt; } }
  if (i < 0) items.unshift(it); else items[i] = it;
  render();
  const tgt = it._fam && ROLE === "owner" && dbRef ? dbRef.collection("fam/" + it._fam + "/items") : store;
  if (tgt) { try { const o = JSON.parse(JSON.stringify(it)); delete o._fam; await tgt.doc(it.id).set(o); } catch(e){ toast(e.code === "quota_exceeded" ? "Storage is full. Delete some sold items." : "Couldn't sync that change. It's saved on this phone."); local.put(items); } }
  else local.put(items);
}
async function remove(id){
  await dropCloud(id);
  items = items.filter(x => x.id !== id); render();
  for (const p of photoMem[id] || []) delPhoto(p.id);
  delete photoMem[id];
  const x = [...(Object.values(famItems).flat())].find(v => v.id === id);
  const tgt = x && ROLE === "owner" && dbRef ? dbRef.collection("fam/" + x._fam + "/items") : store;
  if (tgt) { try { await tgt.doc(id).delete(); } catch {} } else local.put(items);
  const left = local.all(); if (left.some(x => x.id === id)) local.put(left.filter(x => x.id !== id));   // a leftover offline copy must not bring it back
}
items = local.all(); render();
function mergeAll(){
  const base = ownRemote || local.all();
  items = [...base, ...Object.values(famItems).flat()].sort((a,b) => (b.updated||0) - (a.updated||0));
  render();
  if (cur && cur._fam) { const f = items.find(x => x.id === cur.id); if (f && f.updated > cur.updated && document.activeElement?.closest?.("#editor") == null) cur = f; }
}
(async () => {
  try {
    const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
    const uid = user && await user.id();
    if (!db || !uid) { $("syncNote").textContent = "Listings are saved on this phone only."; return; }
    dbRef = db; myUid = uid;
    const isOwn = await (user.isOwner ? user.isOwner().catch(() => null) : null);
    if (isOwn === false) {
      ROLE = "member"; myName = localStorage.getItem("liq-myname") || ""; $("meName").value = myName; setRoleUI();
      try { const m = await db.doc("members/" + uid).get(); if (m.exists) { myName = m.data()?.name || myName; $("meName").value = myName; } await db.doc("members/" + uid).set({name: myName || "Family member", joined: m.exists ? (m.data()?.joined || Date.now()) : Date.now()}); }
      catch { ROLE = "solo"; setRoleUI(); $("syncNote").textContent = "Listings are saved on this phone only. Ask the owner for Contributor access to share items with them."; return; }
      store = db.collection("fam/" + uid + "/items");
      store.onSnapshot(snap => {
        const remote = snap.docs.map(d => d.data()).filter(Boolean), keepLocal = local.all().filter(l => !remote.some(r => r.id === l.id));
        if (keepLocal.length && !snap.metadata.fromCache) { keepLocal.forEach(it => { it.status = it.status === "draft" ? "review" : it.status; store.doc(it.id).set(it).catch(() => {}); }); local.put([]); }
        items = [...remote, ...keepLocal].sort((a,b) => (b.updated||0) - (a.updated||0)); render();
        $("syncNote").textContent = "Your items sync with the household. New items need an OK before posting.";
      }, () => { store = null; local.put(items); $("syncNote").textContent = "Listings are saved on this phone only."; });
      return;
    }
    ROLE = "owner"; setRoleUI();
    db.collection("members").onSnapshot(ms => {
      for (const d of ms.docs) {
        const id = d.id; MEM[id] = d.data()?.name || "Family member";
        if (famItems[id]) continue; famItems[id] = [];
        db.collection("fam/" + id + "/items").onSnapshot(fs => { famItems[id] = fs.docs.map(x => ({...x.data(), _fam: id})).filter(v => v.id); mergeAll(); }, () => {});
      }
      setRoleUI(); mergeAll();
    }, () => {});
    store = db.collection("items");
    try { const old = await db.collection("data/users/" + uid).get(); for (const d of old.docs) { const v = d.data(); if (v?.id) { await store.doc(v.id).set(v); await db.collection("data/users/" + uid).doc(d.id).delete(); } } } catch {}
    const timer = setTimeout(() => $("syncNote").textContent = "Can't reach your saved listings yet. Showing what's on this phone.", 10000);
    store.onSnapshot(snap => {
      if (!snap.metadata.fromCache) { clearTimeout(timer); $("syncNote").textContent = ""; }
      const remote = snap.docs.map(d => d.data()).filter(Boolean);
      const keepLocal = local.all().filter(l => !remote.some(r => r.id === l.id));
      if (keepLocal.length && !snap.metadata.fromCache) { keepLocal.forEach(it => store.doc(it.id).set(it).catch(() => {})); local.put([]); }
      ownRemote = [...remote, ...keepLocal]; mergeAll();
      if (cur) { const fresh = items.find(x => x.id === cur.id); if (fresh && fresh.updated > cur.updated && document.activeElement?.closest?.("#editor") == null) { cur = fresh; } }
    }, () => { clearTimeout(timer); store = null; local.put(items); $("syncNote").textContent = "Listings are saved on this phone only."; });
  } catch { $("syncNote").textContent = "Listings are saved on this phone only."; }
})();
(async () => {
  try {
    sample = await claude.use("sample");
    if (!sample) { aiOff(); return; }
    const lim = await sample.limits().catch(() => null);
    if (!lim?.images) aiOff("Photo reading isn't available here, so add notes on each item and I'll write from those.");
    else { imgLimit = lim.images.maxCount || 4; imgMax = Math.min(5, imgLimit); }
    setTimeout(bgPump, 2500); renderShot();
  } catch { aiOff(); }
})();
(async () => { try { dl = await claude.use("downloads"); } catch {} if (cur) renderSave(); })();
/* ---------- backups: photos to your account, inventory as a spreadsheet file ---------- */
let assets = null, cloudBusy = false, cloudErr = "";
const ACTIVE = s => !["gone"].includes(s);
(async () => { try { assets = await claude.use("assets"); } catch {} cloudNote(); if (assets) { setTimeout(cloudSync, 5000); setInterval(cloudSync, 60000); } })();
function cloudNote(){
  const n = $("cloudNote"); if (!n) return;
  if (!assets) { n.textContent = "Photos stay on this phone. Sign in with an account to back them up."; $("cloudGo").hidden = true; return; }
  const mine = items.filter(x => !x._fam && ACTIVE(x.status));
  const local = mine.reduce((a, x) => a + (photoMem[x.id] || []).length, 0), safe = mine.reduce((a, x) => a + (photoMem[x.id] || []).filter(p => p.aid).length, 0);
  const cloud = mine.reduce((a, x) => a + (x.pics || []).length, 0);
  $("cloudGo").hidden = false;
  n.textContent = cloudErr || (cloudBusy ? `Backing up photos… ${safe} of ${local} done.` : local && safe >= local ? `${safe === 1 ? "Your 1 photo is" : `All ${safe} photos on this phone are`} backed up. A new phone gets them back automatically.` : cloud ? `${cloud} photos are backed up${local - safe > 0 ? `, ${local - safe} still to go` : ""}.` : "No photos backed up yet.");
}
async function fromCloud(c, itemId){
  try {
    const blob = await assets.fetch(c.id); if (!blob) return null;
    const {im, u} = await loadImg(blob); URL.revokeObjectURL(u);
    const p = {id: "r" + c.id, n: 0, itemId, aid: c.id, t: Date.now(), blob, small: await shrink(im, 640, "blob", .7), thumb: shrink(im, 220, "url", .6)};
    await putPhoto(p); return withUrl(p);
  } catch { return null; }
}
async function cloudSync(force){
  if (!assets || cloudBusy || document.hidden && !force) return;
  cloudBusy = true; cloudErr = ""; cloudNote();
  let up = 0, back = 0;
  try {
    for (const it0 of items.filter(x => ACTIVE(x.status))) {
      const ph = photoMem[it0.id] || [], pics = [...(it0.pics || [])];
      for (const p of it0._fam ? [] : ph) {
        if (!p.aid) { const had = pics.find(c => c.p === p.id); if (had) p.aid = had.id; else { const r = await assets.upload(p.blob); p.aid = r.id; up++; } if (p.itemId === it0.id || !p.itemId) await putPhoto(p); cloudNote(); }
        if (!pics.some(c => c.id === p.aid)) pics.push({id: p.aid, p: p.id});
      }
      if (!it0._fam && pics.length !== (it0.pics || []).length) {
        const it = items.find(x => x.id === it0.id) || it0;
        if (cur && cur.id === it.id) cur = {...cur, pics};
        await save({...it, pics});
      }
      if (!ph.length && pics.length && ["draft", "posted", "pending", "review", "changes", "free"].includes(it0.status)) {
        const got = [];
        for (const c of pics) { const p = await fromCloud(c, it0.id); if (p) got.push(p); }
        if (got.length) { photoMem[it0.id] = got; back += got.length; if (cur && cur.id === it0.id) renderSave(); }
      }
    }
    if (back) { render(); toast(`${back} photo${back === 1 ? "" : "s"} restored from your backup.`); }
    if (force) toast(up ? `${up} photo${up === 1 ? "" : "s"} backed up.` : "Photos are already backed up.");
  } catch (e) {
    cloudErr = /quota|storage|too_large|limit/i.test((e?.code || "") + (e?.message || "")) ? "Backup storage is full. Delete sold or given-away items to free space." : e?.code === "offline" || !navigator.onLine ? "You're offline. Photo backup resumes when you're back online." : "Photo backup paused. It will try again in a minute.";
  } finally { cloudBusy = false; cloudNote(); }
}
$("cloudGo").onclick = () => cloudSync(true);
document.addEventListener("visibilitychange", () => { if (!document.hidden) cloudSync(); });
async function dropCloud(id){
  if (!assets) return;
  const it = items.find(x => x.id === id), keep = new Set(items.filter(x => x.id !== id).flatMap(x => (x.pics || []).map(c => c.id)));
  for (const c of it?.pics || []) if (!keep.has(c.id) && (ROLE === "owner" || String(c.id).includes("/" + myUid + "/"))) assets.delete(c.id).catch(() => {});
}

const csvCell = v => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = rows => rows.map(r => r.map(csvCell).join(",")).join("\r\n");
const day = t => t ? new Date(t).toISOString().slice(0, 10) : "";
const STATUS = {draft: "To post", review: "Needs OK", changes: "Sent back", posted: "Listed", pending: "Buyer coming", sold: "Sold", free: "Free pile", gone: "Given away", bundled: "In a bundle"};
function inventoryCsv(){
  const head = ["Title", "Status", "Owner", "Asking price", "Sold for", "Sold date", "Low", "High", "Best site", "Posted on", "Condition", "Category", "Delivery", "Weight (lb)", "Box", "Photos backed up", "Original box", "Room", "Shelf or bin", "Brand", "Model", "Serial", "Bought on", "Price paid", "Replacement value", "Receipt notes", "Added", "Updated", "Description"];
  const rows = items.map(x => [x.title, STATUS[x.status] || x.status, ownerOf(x), x.price || "", x.soldFor || "", day(x.soldAt), x.low || "", x.high || "", SITES[x.site]?.name || x.site || "",
    Object.keys(x.posted || {}).map(k => SITES[k]?.name || k).join(", "), x.cond || "", x.cat || "", x.ship === "local" ? "Pickup only" : "Will ship", x.logi?.lb || "", x.logi?.box || "", (x.pics || []).length, x.box ? "Yes" : "", x.ins?.room || "", x.ins?.spot || "", x.ins?.brand || "", x.ins?.model || "", x.ins?.serial || "", x.ins?.bought || "", x.ins?.paid || "", x.ins?.repl || "", x.ins?.note || "", day(x.created), day(x.updated), (x.desc || "").slice(0, 2000)]);
  return toCsv([head, ...rows]);
}
$("sheetGo").onclick = async () => {
  const out = $("sheetNote");
  if (!items.length) { out.textContent = "Nothing to back up yet."; return; }
  const name = `liquidate-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  try {
    await (dl || {save: async () => { throw 0; }}).save({filename: name, data: new Blob(["\ufeff" + inventoryCsv()], {type: "text/csv"})});
    out.textContent = `Saved ${items.length} items as ${name}. Open it in Google Sheets (File, Import, Upload) or Excel.`;
    try { localStorage.setItem("liq-sheet-at", String(Date.now())); } catch {}
  } catch { out.textContent = (await copy(inventoryCsv())) ? "Couldn't save a file here, so the spreadsheet text was copied. Paste it into a new Google Sheet." : "Couldn't save the spreadsheet on this phone."; }
};

/* Pirate Ship: one-label upload file from the buyer's address */
let addrT;
function parseAddr(t){
  const L = t.split(/\n+/).map(s => s.trim()).filter(Boolean); if (L.length < 3) return null;
  const m = L[L.length - 1].match(/^(.+?),?\s+([A-Za-z]{2})\.?,?\s+(\d{5}(?:-\d{4})?)$/); if (!m) return null;
  return {name: L[0], a1: L[1], a2: L.slice(2, -1).join(", "), city: m[1].replace(/,$/, ""), st: m[2].toUpperCase(), zip: m[3]};
}
$("lAddr").addEventListener("input", () => { if (!cur) return; cur = {...cur, addr: $("lAddr").value}; clearTimeout(addrT); addrT = setTimeout(() => save(cur), 700); });
$("psFile").onclick = async () => {
  if (!cur) return;
  let a = parseAddr($("lAddr").value);
  if (!a && sample && $("lAddr").value.trim()) {
    try { const r = await sample.json(`Split this US mailing address into parts. Reply with only JSON {"name":"","a1":"street line","a2":"apt/suite or empty","city":"","st":"2-letter state","zip":""}.\n${$("lAddr").value.slice(0, 500)}`, {cache: false}); if (r?.a1 && r?.zip) a = r; } catch {}
  }
  if (!a) { toast("Paste the buyer's name, street, and City, ST ZIP on separate lines."); return; }
  const [L, W, H] = String(cur.logi?.box || "").split(/\s*[x×*]\s*/i).map(Number);
  const csv = toCsv([["Name", "Address", "Address Line 2", "City", "State", "Zipcode", "Country", "Pounds", "Length", "Width", "Height", "Order ID"],
    [a.name, a.a1, a.a2 || "", a.city, a.st, a.zip, "US", cur.logi?.lb || "", L || "", W || "", H || "", (cur.title || "").slice(0, 40)]]);
  const name = `pirate-ship-${(cur.title || "item").replace(/[^a-z0-9]+/gi, "-").slice(0, 30)}.csv`;
  if (dl) { try { await dl.save({filename: name, data: new Blob([csv], {type: "text/csv"})}); toast("Saved. On Pirate Ship tap Import, then upload this file."); return; } catch {} }
  try { await navigator.clipboard.writeText(csv); toast("Copied. Paste it into a spreadsheet, save as CSV, and import on Pirate Ship."); } catch { toast("Couldn't save the file here. Open LiquiDate in Chrome."); }
};
function aiOff(msg){ const n = $("aiNote"); n.hidden = false; n.textContent = msg || (window.LiqPlatform?.mode === "local" ? "AI writing needs an account. You're using this phone-only mode, so add notes and write listings yourself, or sign in from Setup." : "AI writing isn't available right now."); }

/* ---------- quick shot ---------- */
function loadImg(file){ return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => res({im, u}); im.onerror = () => { URL.revokeObjectURL(u); rej(); }; im.src = u; }); }
function shrink(im, max, type, q){
  const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
  c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
  return type === "url" ? c.toDataURL("image/jpeg", q) : new Promise(r => c.toBlob(r, "image/jpeg", q));
}
async function addFiles(e){
  const fromCam = e.target.id === "cam", files = [...e.target.files].slice(0, 80); e.target.value = "";
  if (!files.length) return;
  let bad = 0, n = fromCam ? curN : null, badShot = "";
  if (!fromCam) { n = trayCount(curN) ? nextN() : curN; }
  for (const [i, f] of files.entries()) {
    if (files.length > 1) busy(`Saving photos… ${i + 1} of ${files.length}`, {pct: (i + 1) / files.length * 100});
    try {
      const {im, u} = await loadImg(f); URL.revokeObjectURL(u);
      const p = {id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2,6), n, t: Date.now(), room: curRoom || undefined, spot: curSpot || undefined, blob: await shrink(im, 1600, "blob", .86), small: await shrink(im, 640, "blob", .7), thumb: shrink(im, 220, "url", .6)};
      await putPhoto(p); tray.push(withUrl(p)); if (!(meta[n] ||= {}).room && curRoom) meta[n].room = curRoom; if (!meta[n].spot && curSpot) meta[n].spot = curSpot; if (!meta[n].cat) meta[n].cat = curCat; if (fromCam && sweep()) meta[n].lib = true;
      if (fromCam) { const qa = photoQuality(im); if (qa) badShot = qa; }
      scanCodes(f).then(found => { if (!found.length) return; const m = (meta[n] ||= {}); m.codes = [...(m.codes || [])]; for (const c of found) if (!m.codes.some(x => x.value === c.value)) m.codes.push(c); saveMeta(); if (n === curN) { renderShot(); toast(`Read ${found.map(c => c.kind).join(" and ")}: ${found[0].value.slice(0, 30)}. It'll be used to find the exact product.`); } }).catch(() => {});
    } catch { bad++; }
  }
  busy();
  if (!fromCam) { curN = n; meta[n] ||= {}; meta[n].lib = files.length > 1; }
  saveMeta(); renderShot();
  if (!fromCam && !bad && await importBatch(n)) return;
  if (bad) toast(`${bad} photo${bad === 1 ? "" : "s"} couldn't be read.`);
  else if (fromCam && badShot) { toast(`That photo looks ${badShot}. Tap Retake last to try again, or keep going.`); $("retake").classList.add("pulse"); setTimeout(() => $("retake").classList.remove("pulse"), 4000); }
  else if (fromCam && sweep()) toast(`Saved (${trayCount(n)} in this sweep). Keep shooting: 1 to 3 photos of each thing. Tap Review when the room is done.`);
  else if (fromCam) { const g = shotGuide(); const k = (itemNums().indexOf(n) + 1) || itemNums().length; toast(g.extra ? `Saved. Tap Done with item for the next thing.` : `Saved. Done with item, or add a ${g.shot[0].toLowerCase()} shot.`); }
  else toast(`${files.length} photo${files.length === 1 ? "" : "s"} added. Review will sort them into items.`);
}
// Quick photo check on a 160px copy: average brightness, and edge sharpness (variance of a Laplacian).
function photoQuality(im){
  try {
    const w = 160, h = Math.max(1, Math.round(160 * im.naturalHeight / im.naturalWidth)), c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
    let sum = 0; for (let i = 0; i < w * h; i++) { g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; sum += g[i]; }
    const mean = sum / (w * h); let m2 = 0, n = 0, acc = 0;
    for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) { const i = yy * w + xx, L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; acc += L; m2 += L * L; n++; }
    const v = m2 / n - (acc / n) ** 2;
    return mean < 28 ? "too dark" : mean > 245 ? "washed out" : v < 25 ? "blurry" : "";
  } catch { return ""; }
}
// Barcodes and QR codes, read on the phone where the browser supports it (Android Chrome does).
let bcd = null;
async function scanCodes(file){
  if (!("BarcodeDetector" in window)) return [];
  try { bcd ||= new BarcodeDetector({formats: (await BarcodeDetector.getSupportedFormats()).filter(f => ["ean_13", "ean_8", "upc_a", "upc_e", "qr_code", "code_128", "code_39", "data_matrix"].includes(f))}); } catch { return []; }
  const bmp = await createImageBitmap(file);
  const r = await bcd.detect(bmp); bmp.close?.();
  return r.map(b => ({kind: b.format === "qr_code" ? "QR" : /ean|upc/.test(b.format) ? "UPC" : "Barcode", value: String(b.rawValue || "").trim()})).filter(c => c.value);
}
const trayCount = n => tray.filter(p => p.n === n).length;
const nextN = () => Math.max(curN, ...tray.map(p => p.n)) + 1;
function itemNums(){ return [...new Set(tray.map(p => p.n))].sort((a,b) => a - b); }
const SHOTS = [
  ["Front", "Whole item, straight on, in good light."],
  ["Back", "Turn it around. Show ports, cords and any stickers."],
  ["Label or model number", "Close-up of the brand, model or serial plate. This is how the AI prices it exactly."],
  ["Flaws or wear", "Scratches, dents, stains or missing parts. Skip if there are none."],
  ["Size reference", "Put a card, soda can or your phone next to it. Skip if you'll measure it."]];
const SHOTCATS = {
  general: {n: "General", s: SHOTS},
  electronics: {n: "Electronics", s: [["Front", "Whole item, straight on. Screen on if it powers up."], ["Back and ports", "Ports, jacks and any stickers."], ["Model or serial label", "Close-up of the label, usually underneath. Barcodes get read too."], ["Accessories", "Power supply, cables, remote, all together. They'll be listed as included."], ["Flaws", "Scratches, dead pixels, missing feet. Skip if none."]], ask: "storage, battery health, whether it powers on, accessories"},
  music: {n: "Music gear", s: [["Front", "Whole item, knobs and controls visible."], ["Back and jacks", "Inputs, outputs, power jack."], ["Serial or model plate", "Close-up. This is how Reverb buyers check the exact model and year."], ["Accessories", "Power supply, cables, case. They'll be listed as included."], ["Wear", "Scratches, rust, worn knobs. Skip if none."]], ask: "brand, model, year, mods, any noise or crackle"},
  media: {n: "DVDs, games, books", s: [["Front covers", "Lay them out so every title can be read. One photo can hold several."], ["Spines", "Stack them with the spines facing you."], ["Discs or pages", "Open one to show the disc or the pages."], ["Barcode", "The UPC on the back, for the exact edition."]], ask: "titles, edition, disc condition, cases included"},
  furniture: {n: "Furniture", s: [["Front", "Whole piece, from a few steps back."], ["Side", "Shows depth."], ["Size reference", "A tape measure or a door in the frame."], ["Maker label or tag", "Usually under a drawer or on the back."], ["Wear", "Scratches, stains, wobbly legs. Skip if none."]], ask: "width x depth x height, material, pet and smoke free, assembly needed"},
  tools: {n: "Tools", s: [["Whole tool", "With the battery if it has one."], ["Model plate", "Close-up of the model and voltage label."], ["Battery and charger", "They'll be listed as included."], ["Wear", "Cracks, missing guards, worn blades. Skip if none."]], ask: "corded or battery, voltage, battery and charger included, runs fine"},
  clothing: {n: "Clothing, shoes", s: [["Front", "Laid flat or on a hanger."], ["Back", ""], ["Tag", "Brand, size and material tag."], ["Flaws", "Stains, pilling, holes. Skip if none."]], ask: "size, measurements, material, worn how many times"},
  office: {n: "Office and printing", s: [["Front", "Whole machine, trays in."], ["Display or test page", "Power it on. A printed test or config page shows page count and that it works."], ["Model and serial label", "Usually on the back or inside the front door."], ["Toner, ink and trays", "What's included. Open the door to show the toner."], ["Wear", "Cracks, missing trays, error lights. Skip if none."]], ask: "page count, whether it powers on and prints, any error codes, toner or ink level"},
  phones: {n: "Phones and tablets", s: [["Screen on", "Settings → About, showing model and storage."], ["Back", "Camera and casing."], ["Battery health", "Settings → Battery → Battery Health."], ["Charger and box", "They'll be listed as included."], ["Scratches or cracks", "Tilt it toward a light. Skip if none."]], ask: "storage size, carrier or unlocked, battery health %, any cracks, iCloud or Google lock removed"},
  home: {n: "Home and kitchen", s: [["Front", "Whole item, clean counter or floor."], ["Brand and model label", "Usually underneath."], ["In use", "Powered on or set up if you can."], ["Parts and accessories", "Lids, blades, attachments. They'll be listed as included."], ["Wear", "Stains, chips, scratches. Skip if none."]], ask: "brand, model, size or capacity, all parts present, smoke and pet free"},
  appliances: {n: "Appliances", s: [["Front", "Whole appliance, doors closed."], ["Inside", "Doors open, shelves and drum."], ["Model and serial sticker", "Inside the door or on the back."], ["Running", "Powered on, display or light showing."], ["Dents or rust", "Skip if none."]], ask: "model number, size, age, works fully, gas or electric, dimensions for doorways, needs a truck"},
  sports: {n: "Sports and outdoors", s: [["Whole item", "Laid out or set up."], ["Brand and size", "Label, size tag or frame size."], ["Details", "Grips, laces, strings, zippers."], ["Wear", "Scuffs, tears, rust. Skip if none."]], ask: "brand, size, right or left handed, how much use"},
  bikes: {n: "Bikes and scooters", s: [["Drive side", "Whole bike from the chain side."], ["Frame size and brand", "Sticker or stamp on the frame."], ["Drivetrain", "Gears, chain, brakes up close."], ["Serial under the bottom bracket", "Buyers check it isn't stolen."], ["Wear", "Rust, worn tires, scratches. Skip if none."]], ask: "frame size, wheel size, gears, brakes, battery range if electric, recent tune-up"},
  kids: {n: "Kids and baby", s: [["Whole item", "Set up if it folds."], ["Label", "Brand, model and the date of manufacture sticker."], ["Parts", "Straps, inserts, covers."], ["Wear", "Stains, tears. Skip if none."]], ask: "brand, model, manufacture date (car seats expire), smoke and pet free, all parts present"},
  auto: {n: "Auto parts", s: [["Whole part", "On a plain floor or bench."], ["Part number", "Stamped or on a sticker."], ["Connectors and mounts", "Close-up."], ["Wear or damage", "Skip if none."]], ask: "part number, what make, model and years it fits, new or used, core charge"},
  collectibles: {n: "Collectibles", s: [["Front", "Whole item, good light, plain background."], ["Back", ""], ["Marks and numbers", "Maker marks, edition numbers, signatures."], ["Box and papers", "Original box, certificates."], ["Flaws", "Chips, scratches, fading. Skip if none."]], ask: "maker, edition, year, box and papers"}};
let curCat = localStorage.getItem("liq-cat") || "general";
// Shots that matter for getting an item into inventory and priced: the first photo, labels and flaws. Back, side, size and the rest wait until posting.
const nowShot = (s, i) => i === 0 || /label|model|serial|tag|plate|number|barcode|seal|flaw|wear|scratch|crack|dent|rust|marks|screen on/i.test(s[0]);
const laterShots = cat => (SHOTCATS[cat] || SHOTCATS.general).s.filter((s, i) => !nowShot(s, i));
const SEALSHOT = ["The factory seal", "Show the shrink wrap, seal tape or unopened flaps up close."];
const condLabel = c => ({"New, sealed": "new, factory sealed", "New": "new, open box", "Like new": "like new", "Good": "used", "For parts / not working": "broken or for parts"})[c] || c;
function shotGuide(n = curN){
  const m = meta[n] || {}, skip = m.skip || [], took = trayCount(n), list = (SHOTCATS[m.cat || curCat] || SHOTCATS.general).s.filter(nowShot).map(s => m.cond === "New, sealed" && /flaw|wear/i.test(s[0]) ? SEALSHOT : s);
  let i = 0, t = took; const marks = list.map((_, k) => skip.includes(k) ? "sk" : "");
  for (; i < list.length; i++) { if (skip.includes(i)) continue; if (t > 0) { marks[i] = "ok"; t--; } else break; }
  if (i < list.length) marks[i] = "now";
  return {i, list, marks, extra: i >= list.length, shot: i < list.length ? list[i] : ["All set for this item", "Tap Done with item for the next one."]};
}
// Small chip over every tab while the AI writes in the background. Tap it to see Inventory.
function renderChip(){
  const n = typeof bgCount === "function" ? bgCount() + itemNums().filter(k => meta[k]?.sorting).length : 0, c = $("aiChip"); if (!c) return;
  if (c.classList.contains("done") && !n) return; c.classList.remove("done");
  c.hidden = !n; if (n) $("aiChipTxt").textContent = itemNums().some(k => meta[k]?.sorting) && !bgCount() ? "AI sorting photos…" : `AI writing ${n} listing${n === 1 ? "" : "s"}…`;
  if ($("fShootWhy")) $("fShootWhy").textContent = `AI: ${AILN[AIL()]} · sweep, box, size`;
  for (const b of $("aiLvl")?.querySelectorAll("[data-ai]") || []) b.setAttribute("aria-pressed", String(b.dataset.ai === AIL()));
}
$("aiChip").onclick = () => { showView("vPile"); setTab("inv"); };
$("aiLvl").addEventListener("click", e => { const b = e.target.closest("[data-ai]"); if (!b) return; try { localStorage.setItem("liq-ai", b.dataset.ai); } catch {} renderShot(); toast({none: "No AI: items go to inventory as is. You fill in title and price.", light: "Light AI: quick title, price and short description.", heavy: "Heavy AI: every photo, exact model, sold comps and lot value."}[b.dataset.ai]); });
function renderShot(){
  renderChip();
  const nums = itemNums(), has = tray.length > 0;
  const bs = $("bShoot"); bs.hidden = !has; bs.textContent = nums.length;
  const g = shotGuide(), m = meta[curN] || {};
  $("gItem").textContent = `Item ${(nums.indexOf(curN) + 1) || nums.length + 1}${m.cond ? " · " + condLabel(m.cond) : ""}`;
  const took = trayCount(curN);
  $("gStep").textContent = took ? "✓ Ready for inventory" : "1 photo is enough";
  $("gShot").textContent = g.shot[0]; $("gHint").textContent = !took ? g.shot[1] : g.extra ? g.shot[1] : "Optional. Or tap Done with item.";
  if (localStorage.getItem("liq-sweep") === "1") { $("gShot").textContent = "Room sweep"; $("gHint").textContent = "Shoot each thing in the room, 1 to 3 photos each. No need to tap Done between items. Tap Review when you're finished and the AI sorts them."; $("gStep").textContent = `${trayCount(curN)} photo${trayCount(curN) === 1 ? "" : "s"} in this sweep`; }
  $("gDots").innerHTML = g.marks.map(k => `<i class="${k}"></i>`).join("");
  $("shotBig").textContent = took ? "Add photo" : "Take photo";
  if ($("shotCat")) $("shotCat").value = m.cat || curCat;
  const cd = m.codes || [], q = m.q || [];
  if ($("shotCodes")) { $("shotCodes").hidden = !cd.length && !q.length; $("shotCodes").innerHTML = cd.map(c => `<span class="tg ok">${esc(c.kind)}: ${esc(c.value.slice(0, 40))}</span>`).join("") + q.map(t => `<span class="tg warn">${esc(t)}</span>`).join(""); }
  for (const b of $("condRow").querySelectorAll("[data-cond]")) b.setAttribute("aria-pressed", String(m.cond === b.dataset.cond));
  $("retake").disabled = !trayCount(curN); $("skipShot").disabled = g.extra;
  $("nextItem").classList.toggle("go", trayCount(curN) > 0);
  $("shotNow").textContent = trayCount(curN) ? `Item ${nums.indexOf(curN) + 1}: ${trayCount(curN)} photo${trayCount(curN) === 1 ? "" : "s"}` : `Item ${nums.length + 1}: ready`;
  const left = leftNums(), wip = bgCount() + itemNums().filter(n => meta[n]?.sorting).length;
  $("shotCount").textContent = `${tray.length} photo${tray.length === 1 ? "" : "s"} saved${wip ? ` · AI writing ${wip}…` : `, ${nums.length} item${nums.length === 1 ? "" : "s"}`}`;
  // Review is only for a room sweep, no AI, or items the AI couldn't write. Otherwise Done with item does it all.
  const failed = left.filter(n => meta[n]?.err).length;
  $("reviewBtn").hidden = !left.length; $("reviewBtn").disabled = !left.length; $("reviewBtn").classList.toggle("go", !autoWrite() || failed > 0); syncShotNote();
  $("reviewBtn").textContent = failed ? `Retry ${failed}` : left.length ? `Review ${left.length} item${left.length === 1 ? "" : "s"}` : "Review";
  $("shotSub").textContent = ""; document.querySelector("#shotBar .shotinfo").hidden = !has;
  // show the item you're on: its photos, newest first
  const mine = tray.filter(p => p.n === curN).sort((a, b) => b.t - a.t);
  $("curPics").innerHTML = mine.map(p => `<img alt="" src="${esc(p.thumb && String(p.thumb).startsWith("data:") ? p.thumb : p.u)}">`).join("");
}
$("cam").addEventListener("change", addFiles);
let curRoom = localStorage.getItem("liq-room") || "";
$("shotRoom").value = curRoom;
let curSpot = localStorage.getItem("liq-spot") || "";
$("shotSpot").value = curSpot;
$("shotSpot").addEventListener("change", () => { curSpot = $("shotSpot").value.trim(); try { localStorage.setItem("liq-spot", curSpot); } catch {} (meta[curN] ||= {}).spot = curSpot; saveMeta(); toast(curSpot ? `Shelf or bin set: ${curSpot}. New items get tagged with it, so you can find them when they sell.` : "Shelf or bin cleared."); });
$("shotRoom").addEventListener("change", () => { curRoom = $("shotRoom").value.trim(); try { localStorage.setItem("liq-room", curRoom); } catch {} for (const n of itemNums()) if (n === curN) (meta[n] ||= {}).room = curRoom; saveMeta(); toast(curRoom ? `Room set: ${curRoom}. New items go here until you change it.` : "Room cleared."); });
let dict = null, micOn = false;
// A spoken or typed note like "doesn't power on" or "still sealed" sets the Condition, so there's nothing else to tap.
const COND_WORDS = [[/\b(does ?n[o']?t|won'?t|will not|no) (power|turn|boot|work)|\bnot working|\bbroken|\bfor parts|\bdead\b/i, "For parts / not working"], [/\b(still |factory )?sealed\b|never opened|in (the )?shrink ?wrap/i, "New, sealed"], [/\bnew in box|\bopen(ed)? box|\bnever used/i, "New"], [/\blike new|\bmint\b|barely used/i, "Like new"], [/\bscratch|\bdent|\bcrack|\bchip(ped)?\b|\bstain|\btear|\bworn\b|\bwear\b/i, "Fair"], [/\b(works|working) (great|fine|perfectly|well)|\btested\b|\bworks\b/i, "Good"]];
function noteCond(){ const m = meta[curN]; if (!m?.note || m.condSet) return; const hit = COND_WORDS.find(([re]) => re.test(m.note)); if (!hit || m.cond === hit[1]) return; m.cond = hit[1]; if (m.cond === "New, sealed") m.box = true; renderShot(); toast(`Condition set from your note: ${condLabel(m.cond)}.`); }
function syncShotNote(){ $("shotBox").checked = !!meta[curN]?.box; const el = $("shotNote"); if (document.activeElement !== el) el.value = meta[curN]?.note || ""; $("shotNote").placeholder = `Note for item ${(itemNums().indexOf(curN) + 1) || itemNums().length + 1}. ${dict ? "Tap the mic to talk." : "Tap the keyboard mic to talk."}`; }
$("shotNote").addEventListener("input", () => { (meta[curN] ||= {}).note = $("shotNote").value; clearTimeout($("shotNote")._t); $("shotNote")._t = setTimeout(saveMeta, 400); });
$("shotNote").addEventListener("change", () => { noteCond(); saveMeta(); });
(async () => { try { dict = await claude.use("dictation"); } catch {} if (dict) { $("micBtn").hidden = false; syncShotNote();
  dict.onFinal(({text}) => { const m = (meta[curN] ||= {}); m.note = [m.note, String(text || "").trim()].filter(Boolean).join(" "); $("shotNote").value = m.note; noteCond(); saveMeta(); });
  dict.onPartial(({text}) => { $("shotNote").placeholder = String(text || "…"); });
  dict.onState(({state, reason}) => { micOn = state === "listening"; $("micBtn").classList.toggle("on", micOn); $("micBtn").textContent = micOn ? "■" : "🎤"; if (!micOn) syncShotNote(); if (reason === "not_granted") { $("micBtn").hidden = true; toast("No mic access. Use the keyboard mic instead."); } });
} })();
$("micBtn").onclick = () => { if (!dict) return; if (micOn) { dict.stop().catch(() => {}); return; } dict.start().catch(e => { if (e?.code === "not_granted") { $("micBtn").hidden = true; } }); };
$("file").addEventListener("change", addFiles);
$("shotBox").addEventListener("change", () => { (meta[curN] ||= {}).box = $("shotBox").checked; saveMeta(); toast($("shotBox").checked ? `Item ${(itemNums().indexOf(curN) + 1) || itemNums().length + 1}: original box noted.` : "Box unchecked."); });
$("nextItem").onclick = () => { if (!trayCount(curN)) { toast("Shoot this item first."); return; } const was = curN, done = (itemNums().indexOf(curN) + 1) || itemNums().length; curN = nextN(); saveMeta(); const bg = queueWrite(was); renderShot(); toast(bg ? "Got it. The AI is writing that one. Shoot the next thing." : `Item ${done} saved. Item ${itemNums().length + 1}: start with the front.`); };
$("retake").onclick = async () => { const ph = tray.filter(p => p.n === curN).sort((a, b) => a.t - b.t), last = ph[ph.length - 1]; if (!last) return; tray = tray.filter(p => p !== last); await delPhoto(last.id); saveMeta(); renderShot(); toast("Last photo removed. Take it again."); $("cam").click(); };
$("skipShot").onclick = () => { const m = (meta[curN] ||= {}), g = shotGuide(); if (g.extra) { toast("All shots done. Tap Done with item."); return; } (m.skip ||= []).push(g.i); saveMeta(); renderShot(); };
$("shotCat")?.addEventListener("change", () => { curCat = $("shotCat").value; try { localStorage.setItem("liq-cat", curCat); } catch {} (meta[curN] ||= {}).cat = curCat; saveMeta(); renderShot(); toast(`Shot list: ${SHOTCATS[curCat].n}. New items use it until you change it.`); });
$("condRow").addEventListener("click", e => { const b = e.target.closest("[data-cond]"); if (!b) return; const m = (meta[curN] ||= {}); m.cond = m.cond === b.dataset.cond ? "" : b.dataset.cond; m.condSet = true; if (m.cond === "New, sealed") m.box = true; saveMeta(); renderShot(); toast(m.cond ? `Item ${(itemNums().indexOf(curN) + 1) || itemNums().length + 1}: ${condLabel(m.cond)}.${m.cond === "New, sealed" ? " Original box checked." : ""}` : "Condition cleared. The AI will judge it from the photos."); });

/* ---------- review ---------- */
const GROUP = (n, known) => `These ${n} photos were taken by someone photographing a pile of used items to sell. Each item usually has several photos (front, back, labels, damage), mostly taken one after another. Photos are numbered 1 to ${n} in the order attached.
Group the photos by physical item: every photo of the same object goes in one group. A close-up of a label, serial plate, or damage belongs with the item it is on, usually the item in the photos just before or after it. Separate items that are different, even if similar (two different printers are two groups).
${known ? `Items already found in earlier photos (reuse an id if a photo shows one of these same objects):\n${known}\n` : ""}A single photo can show SEVERAL separate items for sale (for example 4 pedals laid out together, or a stack of DVDs). Keep that photo as one group, and set "count" to how many separate items for sale it shows: each pedal, tool, game or book counts as one; power supplies, cables, cases, boxes and foam pads do not. Labels name only the item(s), never the table, floor or background.
Reply with only JSON: {"groups":[{"id":"${known ? "G1 if it is an existing item, else " : ""}new","label":"short name, e.g. 'Black Fender guitar amp' or '4 guitar effects pedals'","count":1,"photos":[1,2,3]}]}. Every photo number must appear exactly once.`;
async function aiSortPhotos(list, quiet){
  const size = Math.max(2, Math.min(imgLimit, 20)), found = [];
  for (let s = 0; s < list.length; s += size) {
    const chunk = list.slice(s, s + size);
    if (!quiet) busy(list.length <= size ? `AI is sorting ${list.length} photos into items…` : `AI is sorting photos ${s + 1}–${Math.min(s + size, list.length)} of ${list.length} into items…`, {pct: s / list.length * 100 + 2, to: Math.min(s + size, list.length) / list.length * 100, steps: SORT_STEPS, restart: true});
    const known = found.map((g, i) => `G${i + 1}: ${g.label || "item"}`).join("\n");
    const r = await sample.json(GROUP(chunk.length, known), {images: chunk.map(p => p.small)});
    const used = new Set();
    for (const g of (Array.isArray(r?.groups) ? r.groups : [])) {
      const nums = (Array.isArray(g.photos) ? g.photos : []).map(Number).filter(n => n >= 1 && n <= chunk.length && !used.has(n));
      if (!nums.length) continue;
      nums.forEach(n => used.add(n));
      const m = /^G(\d+)$/i.exec(String(g.id || ""));
      let tgt = m ? found[Number(m[1]) - 1] : null;
      if (!tgt) { tgt = {label: cleanLabel(String(g.label || "Item")).slice(0, 60) || "Item", ph: []}; found.push(tgt); }
      tgt.count = Math.max(tgt.count || 1, Math.min(20, Math.round(Number(g.count)) || 1));
      nums.forEach(n => tgt.ph.push(chunk[n - 1]));
    }
    chunk.forEach((p, i) => { if (!used.has(i + 1)) found.push({label: "", ph: [p]}); });
  }
  return found;
}
async function reassign(found, keepNums){
  let n = keepNums ? 0 : Math.max(0, ...tray.map(p => p.n));
  for (const g of found) { n++; meta[n] = {...(meta[n] || {}), label: g.label || meta[n]?.label || "", count: g.count > 1 ? g.count : undefined, boxes: undefined}; meta[n].room ||= g.ph.find(p => p.room)?.room; meta[n].spot ||= g.ph.find(p => p.spot)?.spot; for (const p of g.ph) { p.n = n; await putPhoto(p); } }
  curN = n + 1; await saveMeta();
}
$("reviewBtn").onclick = async () => {
  cur = null; $("editor").hidden = true; showView("vShoot");
  // library batches with many photos in one item get AI-sorted first
  const libNs = itemNums().filter(n => meta[n]?.lib && trayCount(n) > 1);
  if (libNs.length && sample && imgLimit) {
    try { for (const n of libNs) { const found = await aiSortPhotos(tray.filter(p => p.n === n)); meta[n].lib = false; await reassign(found); } }
    catch (e) { toast(errMsg(e) || "Couldn't sort automatically. Move photos by hand."); }
    finally { busy(); }
  }
  openReview();
};
$("aiSort").onclick = async () => {
  if (!sample || !imgLimit) { aiOff(); return; }
  try { const found = await aiSortPhotos([...tray].sort((a,b) => a.t - b.t)); meta = {}; await reassign(found, true); }
  catch (e) { toast(errMsg(e) || "Couldn't sort automatically."); }
  finally { busy(); }
  openReview();
};
function openReview(){
  renderShot(); renderGroups();
  $("review").hidden = !tray.length;
  if (tray.length) $("review").scrollIntoView({behavior: "smooth", block: "start"});
}
$("reviewClose").onclick = () => { $("review").hidden = true; window.scrollTo({top: 0, behavior: "smooth"}); };
function renderGroups(){
  const nums = leftNums();
  groups = nums.map(n => ({n, ph: tray.filter(p => p.n === n), ...(meta[n] || {})}));
  $("groupHead").textContent = `${nums.length} item${nums.length === 1 ? "" : "s"} to list`;
  $("write").textContent = nums.length === 1 ? "Write the listing" : `Write all ${nums.length} listings`;
  $("groups").innerHTML = groups.map((g, gi) => `<div class="grp"><div class="gh"><b>${gi + 1}. ${esc(g.label || "Item")}</b><span>${g.ph.length} photo${g.ph.length === 1 ? "" : "s"}</span></div>
    <div class="cntrow"><span>Separate items in ${g.ph.length === 1 ? "this photo" : "these photos"}</span><button class="small" data-cm="${g.n}" aria-label="One fewer item"${(g.count || 1) <= 1 ? " disabled" : ""}>−</button><b class="cnt">${g.count || 1}</b><button class="small" data-cp="${g.n}" aria-label="One more item">+</button>${(g.count || 1) > 1 ? `<button class="small yel" data-check="${g.n}">Check items</button>` : ""}<button class="small" data-boxsel="${g.n}">${(g.boxes || []).length ? `Boxes ✓ (${g.boxes.length})` : "Box select"}</button></div>
    ${(g.count || 1) > 1 ? `<p class="note cntnote">${(g.boxes || []).length ? `${g.boxes.length} items checked: ${esc(g.boxes.map(b => b.label).filter(Boolean).join(", ").slice(0, 160)) || "each box becomes its own listing"}.` : `Tap Check items to see what the AI finds, untick anything that isn't for sale, then Write.`}</p>` : ""}
    <div class="thumbs">${g.ph.map(p => `<figure><img alt="" src="${esc(p.u)}"><select data-p="${esc(p.id)}" aria-label="Move this photo">${groups.map((x, k) => `<option value="${x.n}"${x.n === g.n ? " selected" : ""}>Item ${k + 1}</option>`).join("")}<option value="new">New item</option><option value="x">Delete photo</option></select></figure>`).join("")}</div>
    <details class="more"><summary>${g.note || g.ship || g.box ? "Notes: " + esc([g.note, g.box ? "original box" : "", g.ship === "local" ? "pickup only" : g.ship === "ship" ? "will ship" : ""].filter(Boolean).join(", ")) : "Add notes, box or delivery"}</summary>
      <input type="text" class="gnote" data-n="${g.n}" value="${esc(g.note || "")}" placeholder="e.g. no HDD, no GPU / doesn't power on">
      <label class="chk"><input type="checkbox" class="gbox" data-n="${g.n}"${g.box ? " checked" : ""}> Original box included</label>
      <select class="gship" data-n="${g.n}" aria-label="Delivery" style="margin-top:8px">${[["","Delivery: let AI decide"],["local","Local pickup only"],["ship","Will ship"]].map(([v,l]) => `<option value="${v}"${(g.ship||"") === v ? " selected" : ""}>${l}</option>`).join("")}</select>
    </details></div>`).join("");
}
$("groups").addEventListener("change", async e => {
  const t = e.target;
  if (t.classList.contains("gship")) { (meta[t.dataset.n] ||= {}).ship = t.value; saveMeta(); return; }
  if (t.classList.contains("gbox")) { (meta[t.dataset.n] ||= {}).box = t.checked; saveMeta(); if (Number(t.dataset.n) === curN) syncShotNote(); return; }
  if (!t.dataset.p) return;
  const p = tray.find(x => x.id === t.dataset.p); if (!p) return;
  if (t.value === "x") { tray = tray.filter(x => x !== p); await delPhoto(p.id); }
  else { p.n = t.value === "new" ? nextN() : Number(t.value); await putPhoto(p); }
  renderShot(); renderGroups();
});
$("groups").addEventListener("click", e => {
  const b = e.target.closest("[data-cm],[data-cp],[data-boxsel],[data-check]"); if (!b) return;
  if (b.dataset.boxsel) { boxSelect(Number(b.dataset.boxsel)); return; }
  if (b.dataset.check) { previewItems(Number(b.dataset.check)); return; }
  const n = Number(b.dataset.cm || b.dataset.cp), m = (meta[n] ||= {});
  m.count = Math.max(1, Math.min(20, (m.count || 1) + (b.dataset.cp ? 1 : -1))); if ((m.boxes || []).length && m.boxes.length !== m.count) m.boxes = undefined;
  saveMeta(); renderGroups();
});
// Check items: the AI picks out each item, the seller sees each one cropped with its name and unticks what isn't for sale.
// Resolves true when the seller confirms, false on cancel.
async function previewItems(n){
  const ph = tray.filter(p => p.n === n), m = (meta[n] ||= {}); if (!ph.length) return false;
  if (!sample) { aiOff(); return false; }
  let found = [];
  busy("AI is picking out each item in the photo…", {steps: ["Looking at the photo…", "Picking out each item…", "Leaving out boxes, pads and cables…", "Drawing a box around each one…", "Almost done…"], restart: true});
  try { found = await findItems(ph); } catch (e) { reportErr(e?.message || e?.code || e); toast(errMsg(e) || "Couldn't pick out the items. Tap Box select to mark them yourself."); }
  busy();
  if (!found.length) { if (!$("modal").hidden) $("modal").hidden = true; toast("Couldn't pick out the items. Tap Box select and drag a box around each one."); return false; }
  const crops = await Promise.all(found.map(async x => { try { return x.box ? (await cropPhoto(ph[(x.photo || 1) - 1] || ph[0], x.box))?.thumb : null; } catch { return null; } }));
  const turn = k => `transform:rotate(${found[k].rot || 0}deg)`;
  return new Promise(done => {
    ask(`<h2 style="margin-top:0">Found ${found.length} item${found.length === 1 ? "" : "s"}</h2><p class="why" style="margin:0 0 8px">Untick anything that isn't for sale or that's counted twice. Fix a name if it's wrong.</p>
      <div class="pvrows">${found.map((x, k) => `<div class="pvrow"><input type="checkbox" class="pvk" data-k="${k}" checked aria-label="Sell this one">${crops[k] ? `<button class="pvrot" data-rot="${k}" aria-label="Turn this photo"><img alt="" src="${crops[k]}" style="${turn(k)}"><i>↻</i></button>` : `<span class="pvnum">${k + 1}</span>`}<textarea class="pvl" data-k="${k}" rows="2" aria-label="Item name">${esc(x.label)}</textarea></div>`).join("")}</div>
      <div class="chips" style="margin-top:8px"><button class="small" id="pvBox">Draw boxes myself</button></div>
      <div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto"></button></div>`, () => {});
    const upd = () => { const k = $("modalBody").querySelectorAll(".pvk:checked").length; $("mYes").textContent = k >= 2 ? `Write ${k} separate listings` : k === 1 ? "Write 1 listing" : "Tick at least one"; };
    $("modalBody").querySelector(".pvrows").addEventListener("change", upd); upd();
    $("modalBody").querySelector(".pvrows").addEventListener("click", e => { const b = e.target.closest("[data-rot]"); if (!b) return; e.preventDefault(); const k = Number(b.dataset.rot); found[k].rot = ((found[k].rot || 0) + 90) % 360; b.querySelector("img").style.transform = `rotate(${found[k].rot}deg)`; });
    $("mNo").onclick = () => { $("modal").hidden = true; done(false); };
    $("pvBox").onclick = () => { $("modal").hidden = true; done(false); boxSelect(n); };
    $("mYes").onclick = () => {
      const keep = [...$("modalBody").querySelectorAll(".pvk:checked")].map(c => Number(c.dataset.k)).map(k => ({...found[k], label: $("modalBody").querySelector(`.pvl[data-k="${k}"]`).value.trim() || found[k].label}));
      if (!keep.length) { toast("Tick at least one item."); return; }
      $("modal").hidden = true;
      if (keep.length === 1) { m.count = 1; m.boxes = undefined; m.label = keep[0].label; }
      else { m.count = keep.length; m.boxes = keep.map(x => ({photo: x.photo || 1, box: x.box || [0, 0, 1000, 1000], label: x.label, rot: x.rot || 0})); }
      saveMeta(); renderGroups(); done(true);
    };
  });
}
// Box select: drag on an empty spot to draw a box around each item. Drag a box to move it, drag its corners to resize, Delete removes the picked one.
function boxSelect(n){
  const ph = tray.filter(p => p.n === n); if (!ph.length) return;
  const m = (meta[n] ||= {}); let pi = 0, boxes = (m.boxes || []).map(b => ({...b, box: [...b.box]})), sel = -1, act = null;
  ask(`<h2 style="margin-top:0">Box select</h2>
    <div class="chips bsbar"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto"></button></div>
    <p class="why" id="bsTip" style="margin:4px 0 6px;height:4.5em;line-height:1.5em;overflow:hidden;font-size:14px"></p>
    <div class="bsouter"><div class="bpwrap" id="bsWrap"><img alt="Photo" draggable="false" id="bsImg"></div></div>
    <div class="chips">${ph.length > 1 ? `<button class="small" id="bsPrev">‹ Photo</button><button class="small" id="bsNext">Photo ›</button>` : ""}<button class="small" id="bsDel">Delete picked box</button><button class="small" id="bsClear">Clear all</button></div>`, () => {});
  const wrap = $("bsWrap"), img = $("bsImg"), C = v => Math.max(0, Math.min(1000, Math.round(v)));
  const show = () => {
    if (img.getAttribute("src") !== (ph[pi].u || ph[pi].url || ph[pi].thumb)) img.src = ph[pi].u || ph[pi].url || ph[pi].thumb;
    wrap.querySelectorAll(".bpr").forEach(x => x.remove());
    boxes.forEach((b, k) => { if (b.photo !== pi + 1) return; const r = document.createElement("i"); r.className = "bpr" + (k === sel ? " sel" : ""); r.dataset.k = k; r.innerHTML = `<span>${k + 1}</span>` + (k === sel ? ["tl", "tr", "bl", "br"].map(h => `<b class="h ${h}" data-h="${h}"></b>`).join("") : ""); Object.assign(r.style, {top: b.box[0] / 10 + "%", left: b.box[1] / 10 + "%", height: (b.box[2] - b.box[0]) / 10 + "%", width: (b.box[3] - b.box[1]) / 10 + "%"}); wrap.appendChild(r); });
    const nb = boxes.length - (act?.kind === "draw" ? 1 : 0); $("mYes").textContent = nb >= 2 ? `Make ${nb} listings` : nb ? "Box 1 more" : "Box 2 or more";
    $("bsDel").disabled = sel < 0;
    $("bsTip").textContent = !boxes.length ? "Drag across one item to box it. Then do the next one." : sel >= 0 ? `Box ${sel + 1} picked. Drag to move it, drag a yellow corner to resize, or tap Delete.` : "Drag on an empty spot for the next box. Tap a box to fix it.";
  };
  const at = e => { const b = img.getBoundingClientRect(); return [(e.clientY - b.top) / b.height * 1000, (e.clientX - b.left) / b.width * 1000]; };
  wrap.addEventListener("pointerdown", e => {
    e.preventDefault(); wrap.setPointerCapture?.(e.pointerId);
    const p = at(e), h = e.target.closest(".h"), r = e.target.closest(".bpr");
    if (h && sel >= 0) act = {kind: "size", h: h.dataset.h, b0: [...boxes[sel].box]};
    else if (r) { sel = Number(r.dataset.k); act = {kind: "move", p0: p, b0: [...boxes[sel].box]}; }
    else { sel = -1; act = {kind: "draw", p0: p, box: [C(p[0]), C(p[1]), C(p[0]), C(p[1])]}; boxes.push({photo: pi + 1, box: act.box}); act.k = boxes.length - 1; }
    show();
  });
  wrap.addEventListener("pointermove", e => {
    if (!act) return; e.preventDefault(); const p = at(e);
    if (act.kind === "draw") { const b = boxes[act.k].box; b[0] = C(Math.min(act.p0[0], p[0])); b[1] = C(Math.min(act.p0[1], p[1])); b[2] = C(Math.max(act.p0[0], p[0])); b[3] = C(Math.max(act.p0[1], p[1])); }
    else if (act.kind === "move") { const [y0, x0, y1, x1] = act.b0, dy = Math.max(-y0, Math.min(1000 - y1, p[0] - act.p0[0])), dx = Math.max(-x0, Math.min(1000 - x1, p[1] - act.p0[1])); boxes[sel].box = [y0 + dy, x0 + dx, y1 + dy, x1 + dx].map(C); }
    else { let [y0, x0, y1, x1] = act.b0; if (act.h[0] === "t") y0 = p[0]; else y1 = p[0]; if (act.h[1] === "l") x0 = p[1]; else x1 = p[1]; boxes[sel].box = [Math.min(y0, y1), Math.min(x0, x1), Math.max(y0, y1), Math.max(x0, x1)].map(C); }
    show();
  });
  const end = () => {
    if (!act) return;
    if (act.kind === "draw") { const b = boxes[act.k].box; if (b[2] - b[0] < 40 || b[3] - b[1] < 40) boxes.splice(act.k, 1); else { sel = -1; toast(`Box ${boxes.length} saved. Drag around the next item.`); } }
    act = null; show();
  };
  wrap.addEventListener("pointerup", end); wrap.addEventListener("pointercancel", end);
  $("modalBody").addEventListener("click", e => {
    if (e.target.id === "bsPrev" || e.target.id === "bsNext") { pi = (pi + (e.target.id === "bsNext" ? 1 : ph.length - 1)) % ph.length; sel = -1; show(); }
    if (e.target.id === "bsDel" && sel >= 0) { boxes.splice(sel, 1); sel = -1; show(); }
    if (e.target.id === "bsClear") { boxes = []; sel = -1; show(); }
  });
  $("mYes").onclick = () => {
    if (boxes.length === 1) { toast("Draw a box around each item, at least 2. Or tap Cancel."); return; }
    $("modal").hidden = true; m.boxes = boxes.length ? boxes : undefined; m.count = boxes.length || m.count; saveMeta(); renderGroups();
    if (boxes.length) toast(`${boxes.length} items boxed. Each gets its own listing when you tap Write.`);
  };
  show();
}
$("groups").addEventListener("input", e => { if (e.target.classList.contains("gnote")) { (meta[e.target.dataset.n] ||= {}).note = e.target.value; clearTimeout(e.target._t); e.target._t = setTimeout(saveMeta, 500); } });

/* ---------- AI writing ---------- */
const RULESF = () => `You help a person in ${A.city || "the United States"}${A.metro ? ` (${A.metro})` : ""} sell used items FAST with as little hassle as possible. They want it gone, at a fair price.
Pick the ONE site where this item sells fastest for a fair price: "ebay", "reverb", "facebook" (Marketplace, local pickup) or "craigslist" (local pickup).
Starting points only. Judge each item on its own (condition, size, value, local demand) rather than defaulting by category:
- Music gear (guitars, amps, pedals, keyboards, pro audio, DJ, recording): reverb if it ships easily and is worth about $100+; facebook if bulky, heavy, or cheap. Also list on ebay or facebook as backup.
- Furniture and big or heavy things: facebook first, craigslist as backup. Local pickup only.
- Printers or electronics that don't power on, or are untested: ebay, condition "For parts / not working", unless heavy and worth under about $40, then facebook as cheap or free for parts.
- Printing and office supplies (toner, ink, paper, labels, desk accessories): ebay if sealed, name-brand and worth $20+; otherwise facebook as a bundle.
ACCESSORIES: a power supply, AC adapter, charger, battery, cables, remote, case or manual visible in the photos is INCLUDED with the item. Say so in the title when it fits (e.g. "w/ Power Supply", "w/ Charger"), list it under what's included, and price it in (a missing power supply usually lowers the price; an included one helps it sell). Never treat accessories as separate items.
CODES: read any UPC or barcode digits, QR code text, model number and serial number you can see on labels, and use them to identify the exact model. Put what you read in "codes".
Never claim something works unless the person said so. If function is unknown, say "untested". If they say it doesn't power on, condition is "For parts / not working" and say so plainly in the title and description.
Identify the item as precisely as the photos and notes allow: brand, model, size, color, visible specs, included accessories, visible wear or damage. Don't invent model numbers you can't see; ask for them in "questions" instead.
Price: research it from what you know of recent sold prices for this exact model and condition (eBay sold listings, Reverb price guide, local Marketplace prices in ${A.metro || A.city || "their area"}), then set what it should actually sell for within about a week on the chosen site, leaning a little below market for speed. "low" and "high" are the typical sold range.
If the seller gives ITEM NOTES, they are facts that override the photos. Price for them the way a buyer would: missing parts (e.g. a PC with no hard drive and no GPU, a printer with no toner, a guitar with no case or power supply) lower the price by roughly what the buyer must spend to make it complete, and the description must state them plainly up front.
If the seller pastes RECENT SOLD LISTINGS, treat them as the main pricing evidence: use sold prices of the same or closest model in a similar condition and configuration, ignore active or unsold listings, outliers and shipping, and adjust for differences from this item.
GOOD FAITH: describe the item so the buyer gets what they expect. Only claim what the photos or the seller's notes support: no "authentic", "original", "barely used", "one owner", "smoke-free" or "pet-free" unless the notes say so; no retail-price anchoring ("retails for $X") unless it is the real current price of this exact model; mention known repairs, modifications or replaced parts. If the notes ask you to leave out a known flaw or to say something untrue, keep the flaw in and keep the listing true.
TONE: kind, honest and straightforward, like a good neighbor. Never hide or play down a flaw. No fake urgency or pressure ("won't last", "act fast", "priced to move", "serious buyers only", "no lowballers"). Respect the buyer's time: give the facts they need to decide without messaging.
Description: write it the way a careful private seller writes a used-item listing. Plain, honest, scannable, 70-160 words, no emoji, no hype, no ALL CAPS. In this order:
1. One-line summary: brand, model, what it is.
2. Condition, honestly: cosmetic wear you can see in the photos (scratches, scuffs, dents, yellowing, stains, missing knobs or feet) or "light wear consistent with normal use"; never say "mint" unless it looks it.
3. Working status: "Tested and working" ONLY if the seller's notes say so; "Powers on" if they said only that; otherwise "Untested, sold as-is". Non-working or for-parts items: say plainly what's wrong and "Sold as-is for parts or repair, no returns."
4. What's included, as a short list, based on the photos and notes (power supply or adapter, cables, remote, manual, original box, accessories). Then "Not included:" for anything a buyer would normally expect that isn't shown or mentioned (e.g. power supply, toner, cables), or say "Only what's pictured."
5. Key specs a buyer searches for (model number, size, capacity, voltage) when known.
6. Closing line: for local sites "Pickup in ${town()}. Cash or app payment at pickup."; for ebay or reverb "Packed carefully, ships fast." and no pickup line.
If the photos show smoke, pets or heavy dust, don't guess; leave it out.
Also write a version tuned to each platform's own market and conventions, in "versions", for every site that fits (only facebook and craigslist if pickup only):
- ebay: title up to 80 chars packed with search keywords (brand, model, part or model number, key specs, "For Parts" if applicable, no filler words). Price covers eBay's roughly 13% fees, so usually 10-15% above the local price, before shipping. Description: one-line summary, then condition details, what's included, "Packed carefully, ships fast." No pickup line.
- reverb: title as Make + Model + year or finish if known. Price in line with Reverb's sold prices (buyers there pay a bit more for gear; fees about 8%). Description for musicians: playability, electronics, mods, wear, case or accessories.
- facebook: short, plain title buyers would search (brand + item), round-number price at the local fair price (buyers will haggle a little), 2-5 short lines, ends with "Pickup in ${town()}."
- craigslist: title brand + model + item, round price, plain concise text, ends with "Pickup in ${town()}. If the ad is up, it's available."
BOUTIQUE AND SMALL MAKERS: read the maker's name printed on the item. Boutique, small-batch and artist brands (e.g. Solar Guitars, JHS, EarthQuaker Devices, Walrus Audio, Chase Bliss, Strymon, Wampler, Fortin, Revv, Keeley, Mesa) hold value far better than mass-market gear. Price them from sold prices of that exact model, never from generic or mass-market prices (an MXR-type price for a boutique pedal is wrong). Used in good working shape they usually sell for about 65-85% of the current new price; say the new price in "basis". If it can ship, rank Reverb first for music gear like this.
AUCTION CHECK: fixed price is the default. Recommend an eBay auction only when the item is likely to fetch MORE at auction than at a fixed price: rare, collectible, vintage, discontinued, high demand with several bidders likely, or prices currently rising (e.g. vintage or boutique music gear, collectible electronics). Never for ordinary used goods, office supplies, or anything worth under about $75. If recommended, give a starting bid (low enough to attract bidders, usually 40-60% of expected), a reserve only if the expected price is high and a low final would really hurt (else 0), length 7 days, and an end time when bidders are online (e.g. "Sunday 7-9 PM Central"). If you recommend an auction and the item can ship, set "site" to "ebay".
RANKING: rank every site that fits this item, best first, for selling fast at a fair price (all four unless pickup only; leave out a site only if it truly makes no sense, e.g. Reverb for non-music items). For each give: site, price (realistic listing price on that site), days (typical days to sell there), why (12 words max). "site" must equal the first ranked site.
OTHER PLATFORMS: only if this item would do NOTICEABLY better (more money or much faster) somewhere other than the four sites, add up to 2 entries to "other", using keys from: ${Object.keys(OTHER).join(", ")}. Examples: clothing or shoes to poshmark/depop/mercari, records to discogs, phones and tablets to swappa or backmarket, designer or vintage furniture to chairish/aptdeco/kaiyo, high-end antiques to firstdibs, mass-market small items to offerup/mercari, music gear trade-ins to sweetwater/guitarcenter when faster, office furniture lots to officebuyers, dead electronics with no resale to ewaste, and for anything NOT worth selling (low_value "free", dead with no parts value) suggest where to give or recycle it instead: furniture, appliances, tools or building materials to habitat (free pickup) or salvation; clothes and small housewares to goodwill, salvation or vva; dead printers, scanners and electronics to bestbuy (free); ink and toner cartridges to staples (rewards) or bestbuy; office and school supplies to schools or buynothing; random usable odds and ends to buynothing. For each: key, why (15 words max), price (expected there, 0 if not a sale), gain (short, e.g. "+$40" or "sells in days, not weeks"). Usually leave "other" empty.
LOGISTICS: estimate how it moves. Judge size from the photos, using any known object for scale (credit card 3.4x2.1 in, letter paper 8.5x11 in, soda can 4.8 in tall, door 80 in tall, standard outlet cover 4.5 in tall). Packed shipping weight in pounds and a sensible box size in inches (LxWxH); the cheapest sensible way to ship it (e.g. "USPS Ground Advantage", "UPS Ground", "eBay label", "Reverb label", "Freight" for over about 70 lb or very large); a typical label cost to ship it about 1,000 miles; a short packing note; fragile and freight flags. For pickup: what vehicle it needs ("Car", "SUV", "Truck or van") and whether it takes 2 people to carry, plus a short pickup note (e.g. "Legs unscrew", "Bring straps").
LOTS: a box or pile of many similar things (office supplies, DVDs, CDs, games, magazines, books, cables, craft supplies) is a LOT. Value it as one lot for resellers, collectors and bulk buyers: a lot is often worth far more than the per-piece price (sealed bulk office or printer supplies, toner, complete or vintage magazine runs, out-of-print, boutique, horror, anime or box-set DVDs, first editions). Look hard for STANDOUT pieces worth pulling out and selling on their own, and list them in "standouts" (label, price, why in 10 words max); otherwise leave it empty. Never call a lot low value just because each piece is cheap.
LOW VALUE: only if the item (or the lot as a whole) is worth under about $10: set "low_value" to "bundle" if it would sell grouped with similar cheap things or as a freebie with a bigger sale, or "free" if it is worth under about $5 or not worth listing (then suggest a donation or recycling spot in "other"). Otherwise "".
Reply with only JSON of this shape:
{"codes":{"upc":"digits if readable","model":"model number if readable","serial":"serial if readable","qr":"QR text if readable"},"included":["accessories visible and included, e.g. 'power supply'"],"flaws":["each visible flaw, or a spot a buyer will want a close-up of, e.g. 'scratch on top panel', 'check the battery contacts'; empty for new or sealed items"],"tiers":{"quick":{"price":number,"days":number,"sites":["facebook"]},"fair":{"price":number,"days":number,"sites":["ebay"]},"patient":{"price":number,"days":number,"sites":["reverb"]}} (quick = sells within about 3 days; fair = typical sold price, about 1-2 weeks; patient = top realistic price for a well-presented listing, may take a month; days = expected days to sell),"advice":{"action":"sell_now" or "wait","why":"one sentence for the seller, e.g. 'Patient sellers get about $60 more on Reverb; worth the wait'","gain":number (patient price minus quick price, after fees)},"items_in_photos":[] or, ONLY if the photos clearly show MORE THAN ONE separate item that could be sold on its own (e.g. two different pedals side by side), one entry each: {"label":"short name, e.g. 'EHX Big Muff pedal'","price":number}; leave it empty for one item with its accessories,"title":"string, max 70 chars, brand + model + key spec","brand":"brand or maker, empty if unknown","model":"model name or number, empty if unknown","serial":"serial number ONLY if clearly readable in a photo, else empty","replacement_value":number (what a NEW equivalent costs to buy today in the US, for insurance; for discontinued items use the closest current model),"ebay_title":"string, max 80 chars, keyword-rich","description":"string","condition":"New, sealed|New|Like new|Good|Fair|For parts / not working","category":"short category","site":"ebay|reverb|facebook|craigslist","also":["other good sites, 0-2"],"why":"one sentence on why that site","price":number,"low":number,"high":number,"fast":number,"questions":["0-3 short things to check that would raise the price or prevent returns"],"search":"short search phrase for checking sold prices","basis":"one sentence on how you got the price, e.g. which comps or adjustments","shippable":true or false (false if heavy, bulky, fragile or too cheap to be worth shipping),"ranking":[{"site":"facebook","price":0,"days":3,"why":""}],"other":[{"key":"","why":"","price":0,"gain":""}],"low_value":"" or "bundle" or "free","standouts":[{"label":"","price":0,"why":""}],"logistics":{"dims":"item LxWxH inches","lb":0,"box":"18x14x10","carrier":"","ship_cost":0,"pack":"","fragile":false,"freight":false,"vehicle":"Car|SUV|Truck or van","people":1,"pickup_note":""},"auction":{"recommend":false,"why":"one sentence","start":0,"reserve":0,"days":7,"end":"Sunday 7-9 PM Central","expect":0},"versions":{"ebay":{"title":"","price":0,"description":""},"reverb":{...},"facebook":{...},"craigslist":{...}}}`;
const ERR = {timeout:"The AI was too slow on this item, so I skipped it for now. Your photos are kept. Tap Write to try again, or try fewer photos.", needs_own_key:"Connect your AI to unlock this. Go to Setup, then Your AI. Your photos are saved.", bad_key:"Your AI key was rejected. Check it in Setup, then Your AI.", not_granted:"This account can't use AI writing. Ask the household owner.", offline:"You're offline. Your photos are saved. Write the listings when you're back online.", ai_not_configured:"AI writing isn't set up on the server yet. The owner needs to add the AI key (see the setup guide).", upstream_error:"The AI service didn't answer. Try again in a minute.", bad_request:"That request was too big. Try fewer photos.", sampling_disabled:"AI writing isn't available on this account.", rate_limited:"You've hit a usage limit. Try again in a bit.", refused:"The AI wouldn't write this one. Try different photos or notes.", invalid_json:"A listing came back garbled. Tap again to retry.", image_rejected:"One of those photos couldn't be read.", session_expired:"You've been signed out. Sign in again from Setup, then retry."};
const errMsg = e => ERR[e?.code] && (["ai_not_configured", "upstream_error", "bad_key"].includes(e.code) && e.message ? `${ERR[e.code]} Server said: ${String(e.message).slice(0, 160)}` : ERR[e.code]);
const STOP = ["needs_own_key", "bad_key", "not_granted", "sampling_disabled", "rate_limited", "session_expired", "offline", "ai_not_configured"];
const BOXTXT = `ORIGINAL BOX: INCLUDED. The item comes with its original retail box/packaging. Say so plainly in every platform version, e.g. "Comes in the original box." Raise the price where buyers pay for packaging: collectibles, vintage, electronics, music gear, cameras, toys, games, tools, sealed or like-new items (typically 5-15% more; 15-30% for collectible or complete-in-box items); little or no bump for furniture, bulk office supplies or parts-only items. Include it in the title only where buyers search for it (e.g. "with box", "CIB", "in original box"). LOGISTICS: if the original box is sturdy it can ship in it inside a slightly larger outer box; size box and weight for that.`;
const NOBOXTXT = "ORIGINAL BOX: NOT included. Don't claim original packaging.";
const BOXLINE = "Comes in the original box.";
function addBoxLine(d){ d = String(d || ""); if (/original (box|packaging)/i.test(d)) return d; const m = /(\n+[^\n]*\b(pickup|ships fast|packed carefully)\b[^\n]*)\s*$/i.exec(d); return m ? d.slice(0, m.index).replace(/\s*$/, "") + "\n" + BOXLINE + m[1] : d.replace(/\s*$/, "") + "\n\n" + BOXLINE; }
const SEALTXT = `CONDITION (seller confirmed, trust it over the photos): NEW, FACTORY SEALED in the original box, never opened. Set "condition" to "New, sealed". Price it as NEW using sold prices of new or sealed units, not used ones, and keep it close to new market value (sealed usually sells for 70-95% of current retail; more for discontinued or collectible items). Say "Brand new, factory sealed" in the title and the first line of every version. Don't describe wear or testing, and don't call it used or untested.`;
const condTxt = c => !c ? "" : c === "New, sealed" ? SEALTXT : `CONDITION (seller set it, trust it over the photos): ${c === "New" ? "New, open box (unused, but the box has been opened)" : c}. Set "condition" to "${c}" and price for that condition.`;
const boxTxt = b => b === true ? BOXTXT : b === false ? NOBOXTXT : "";
const SHIPTXT = {get local(){ return `DELIVERY: LOCAL PICKUP ONLY. The seller will not ship this. Choose facebook or craigslist only, and end the description with "Local pickup only, ${town()}."`; }, ship: "DELIVERY: the seller is willing to ship this. Weigh shipping cost against local demand when choosing the site: heavy, bulky or low-value items can still sell faster locally."};
// How hard the AI works on a new listing. none: no AI, light: 2 photos and a short listing, heavy: every photo and a deep look.
const AILTXT = {light: "LIGHT MODE: the seller wants a quick, cheap answer. Identify the item, give a fair price and a short description (3-5 lines). Keep versions short. Leave auction, other, standouts and questions empty.", heavy: "DEEP MODE: take your time. Pin down the exact make, model, edition and specs from every photo, label and code. Price it from sold comps of that exact product, and for a lot, value the lot as a whole and look hard for standout pieces."};
async function draft(imgs, notes, edited){
  const lvl = AIL(); if (lvl === "light" && imgs.length > 2) imgs = imgs.slice(0, 2);
  let ask = RULESF() + "\n\n" + (refTxt() ? refTxt() + "\n\n" : "") + (AILTXT[lvl] ? AILTXT[lvl] + "\n\n" : "");
  ask += imgs.length ? `There are ${imgs.length} photos of ONE item attached.\n` : "No photos this time; work from the text.\n";
  if (notes) ask += `${notes}\n`;
  if (edited) ask += `The seller edited the draft. Keep their facts, fix and improve the rest:\n${edited}\n`;
  const r = await sample.json(ask, {images: imgs.length ? imgs : undefined, cache: false});
  if (!r || typeof r !== "object" || !r.title) throw {code: "invalid_json"};
  const rank = (Array.isArray(r.ranking) ? r.ranking : []).filter((x, i, a) => SITES[x?.site] && a.findIndex(y => y.site === x.site) === i).map(x => ({site: x.site, price: Number(x.price) || 0, days: Number(x.days) || 0, why: String(x.why || "").slice(0, 120)}));
  if (rank.length) r.site = rank[0].site;
  const site = SITES[r.site] ? r.site : "facebook";
  const pv = r.versions?.[site];
  if (pv?.title) { r.title = pv.title; if (pv.description) r.description = pv.description; if (Number(pv.price)) r.price = Number(pv.price); }
  return {
    title: String(r.title).slice(0,120), ebayTitle: String(r.ebay_title || r.title).slice(0,80),
    desc: String(r.description || ""), cond: String(r.condition || "Good"), cat: String(r.category || ""),
    codes: Object.entries(r.codes || {}).filter(([k, v]) => v && String(v).trim() && !/^(digits|model|serial|qr)/i.test(String(v))).map(([k, v]) => ({kind: {upc: "UPC", model: "Model", serial: "Serial", qr: "QR"}[k] || k, value: String(v).slice(0, 80)})),
    flaws: (Array.isArray(r.flaws) ? r.flaws : []).map(x => String(x).slice(0, 60)).filter(Boolean).slice(0, 4),
    included: (Array.isArray(r.included) ? r.included : []).map(x => String(x).slice(0, 40)).filter(Boolean).slice(0, 8),
    tiers: Object.fromEntries(["quick", "fair", "patient"].map(k => [k, {price: Math.max(0, Math.round(Number(r.tiers?.[k]?.price) || 0)), days: Math.max(0, Math.round(Number(r.tiers?.[k]?.days) || 0)), sites: (Array.isArray(r.tiers?.[k]?.sites) ? r.tiers[k].sites : []).filter(x => SITES[x]).slice(0, 3)}])),
    advice: r.advice && /sell_now|wait/.test(r.advice.action) ? {action: r.advice.action, why: String(r.advice.why || "").slice(0, 200), gain: Math.round(Number(r.advice.gain) || 0)} : null,
    multi: (Array.isArray(r.items_in_photos) ? r.items_in_photos : []).map(x => ({label: String(x?.label || "").slice(0, 80), price: Math.max(0, Number(x?.price) || 0)})).filter(x => x.label).slice(0, 20),
    ins: {brand: String(r.brand || "").slice(0, 60), model: String(r.model || "").slice(0, 80), serial: String(r.serial || "").slice(0, 60), repl: Math.max(0, Math.round(Number(r.replacement_value) || 0))},
    site, siteAI: site, also: Array.isArray(r.also) ? r.also.filter(s => SITES[s] && s !== site) : [],
    why: String(r.why || ""), price: Number(r.price) || 0, low: Number(r.low) || 0, high: Number(r.high) || 0, fast: Number(r.fast) || 0,
    qs: Array.isArray(r.questions) ? r.questions.map(String).slice(0,3) : [], search: String(r.search || r.title), basis: String(r.basis || ""), shippable: r.shippable !== false,
    other: (Array.isArray(r.other) ? r.other : []).filter(x => OTHER[x?.key]).slice(0, 2).map(x => ({key: x.key, why: String(x.why || "").slice(0, 140), price: Number(x.price) || 0, gain: String(x.gain || "").slice(0, 60)})),
    logi: parseLogi(r.logistics), rank, low_value: ["bundle","free"].includes(r.low_value) ? r.low_value : "",
    standouts: (Array.isArray(r.standouts) ? r.standouts : []).map(x => ({label: String(x?.label || "").slice(0, 60), price: Math.max(0, Math.round(Number(x?.price) || 0)), why: String(x?.why || "").slice(0, 80)})).filter(x => x.label).slice(0, 5),
    auction: r.auction?.recommend ? {why: String(r.auction.why || ""), start: Number(r.auction.start) || 0, reserve: Number(r.auction.reserve) || 0, days: Number(r.auction.days) || 7, end: String(r.auction.end || "Sunday evening"), expect: Number(r.auction.expect) || 0} : null,
    v: Object.fromEntries(Object.keys(SITES).filter(k => r.versions?.[k]?.title).map(k => { const x = r.versions[k]; return [k, {title: String(x.title).slice(0, k === "ebay" ? 80 : 120), price: Number(x.price) || 0, desc: String(x.description || "")}]; }))
  };
}
let stopWrite = false;
const newId = () => "i" + Date.now().toString(36) + Math.random().toString(36).slice(2,6);
$("write").onclick = async () => { try { await writeAll(); } catch (e) { reportErr(e); clearInterval(window._wt); busy(); $("write").disabled = false; const w = $("writeErr"); if (w) { w.hidden = false; w.innerHTML = `Something broke while writing. Your photos are kept.<small>Details: ${esc(String(e?.message || e?.code || e).slice(0, 200))}</small>`; } } };
// Shot with no signal: once it's back, write whatever is waiting, without being asked.
function writeLater(){
  if (localStorage.getItem("liq-writeLater") !== "1" || !navigator.onLine || !sample || $("write").disabled || !$("busy").hidden) return;
  if (!tray.length) { localStorage.removeItem("liq-writeLater"); return; }
  toast("Back online. Writing the listings you shot offline…"); $("write").click();
}
window.addEventListener("online", () => setTimeout(writeLater, 1500));
// Write one item's listing from its tray photos and move it into inventory. Used by Write and by the background writer.
async function writeOne(g, all = ""){
  const notes = [(g.codes || []).length ? `CODES READ FROM THE PHOTOS by the phone (exact, trust these over guesses): ${g.codes.map(c => `${c.kind} ${c.value}`).join("; ")}. Use a UPC or model number to identify the exact product, edition and specs, and price it from sold listings of that exact product. If a QR code is a product or manufacturer link, use what it tells you.` : "", g.cat && g.cat !== "general" ? `Category: ${SHOTCATS[g.cat]?.n}.${SHOTCATS[g.cat]?.ask ? ` For this kind of item, buyers want: ${SHOTCATS[g.cat].ask}. Mention what you can see, and put what you can't confirm in "questions".` : ""}` : "", g.label ? `Rough guess at what it is (may be wrong): ${g.label}` : "", g.note ? `ITEM NOTES (facts, override photos): ${g.note}` : "", g.box ? BOXTXT : "", condTxt(g.cond), SHIPTXT[g.ship] || "", all ? `Seller's notes for every item: ${all}` : ""].filter(Boolean).join("\n");
  const f = await draft(imgLimit ? aiPick(g.ph).map(p => p.blob) : [], notes + await upcNotes(g.codes));
  const it = {id: newId(), who: newWho(), status: "inv", posted: {}, created: Date.now(), thumb: g.ph[0]?.thumb || "", hint: all, notes: (g.note || "").split(/[,;\n]+/).map(x => x.trim()).filter(Boolean), ...f};
  it.ship = g.ship || (f.shippable ? "ship" : "local"); fixSite(it);
  if (g.cond) it.cond = g.cond;
  it.codes = [...(g.codes || []), ...(it.codes || [])].filter((c, i, a) => c.value && a.findIndex(x => x.value === c.value) === i).slice(0, 12);
  it.ins = {...(it.ins || {}), room: g.room || "", spot: g.spot || ""}; it.shotCat = g.cat || "general";
  if (g.box) { it.box = true; it.notes = [...it.notes.filter(n => !/original box/i.test(n)), "Original box included"]; }
  // save the item before moving its photos to it, so closing the app mid-way can't lose either
  it.fromPh = g.ph[0]?.id; await save(it); photoMem[it.id] = g.ph;
  for (const p of g.ph) { p.itemId = it.id; await putPhoto(p); }
  tray = tray.filter(p => !g.ph.includes(p)); delete meta[g.n]; await saveMeta();
  autoClean(it.id);
  return it;
}
// No AI: the item goes straight into inventory with its photos and notes, for the seller to fill in.
async function addPlain(g){
  const note = (g.note || "").trim(), it = {id: newId(), who: newWho(), status: "inv", posted: {}, created: Date.now(), thumb: g.ph[0]?.thumb || "", title: cleanLabel(g.label) || note.split(/[.,;\n]/)[0].slice(0, 70) || "New item", desc: note, price: 0, cond: g.cond || "Good", cat: "", site: "facebook", also: [], notes: note.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean), ship: g.ship || "local", ins: {room: g.room || ""}, shotCat: g.cat || "general", manual: true};
  if (g.box) it.box = true;
  fixSite(it); it.fromPh = g.ph[0]?.id; await save(it); photoMem[it.id] = g.ph;
  for (const p of g.ph) { p.itemId = it.id; await putPhoto(p); }
  tray = tray.filter(p => !g.ph.includes(p)); delete meta[g.n]; await saveMeta();
  return it;
}
async function writeAll(){
  if (!sample && AIL() !== "none") { aiOff(); return; }
  renderGroups();
  for (const g of groups.filter(g => g.ph.length && (g.count || 1) > 1 && !(g.boxes || []).length)) { if (!(await previewItems(g.n))) return; }
  renderGroups();
  const all = $("hint").value.trim(), todo = groups.filter(g => g.ph.length);
  if (!todo.length) { toast("Shoot some items first."); return; }
  if (!navigator.onLine) { localStorage.setItem("liq-writeLater", "1"); toast(`You're offline. Your ${todo.length === 1 ? "item is" : todo.length + " items are"} saved on this phone and get written automatically when the signal is back. Keep shooting.`); return; }
  localStorage.removeItem("liq-writeLater");
  let done = 0, last = null, lastErr = null; stopWrite = false;
  if ($("writeErr")) $("writeErr").hidden = true;
  $("write").disabled = true;
  for (const [i, g] of todo.entries()) {
    const t0 = Date.now(), lbl = () => `AI is identifying and valuing item ${i + 1} of ${todo.length}…`;
    if (stopWrite) break;
    busy(lbl(), {pct: (i + .15) / todo.length * 100, steps: WRITE_STEPS, restart: true, stop: () => { stopWrite = true; }}); clearInterval(window._wt); window._wt = setInterval(() => { if (!$("busy").hidden && !stopWrite) { $("busyTxt").textContent = lbl(); $("busyBar").firstChild.style.width = Math.min(98, (i + Math.min(.9, .15 + (Date.now() - t0) / 40000)) / todo.length * 100) + "%"; } }, 1000);
    try {
      if ((g.count || 1) > 1 || (g.boxes || []).length > 1) { const k = await writeMulti(g, i, todo.length); done += k; if (k) last = null; continue; }
      const it = AIL() === "none" ? await addPlain(g) : await writeOne(g, all);
      last = it; done++;
    } catch (e) { lastErr = e instanceof Error ? {code: "app_error", message: e.message} : e; console.warn("write failed", e); if (e?.code === "offline") localStorage.setItem("liq-writeLater", "1"); if (STOP.includes(e?.code)) { toast(e?.code === "offline" ? "Lost the signal. The rest are saved and get written automatically when you're back online." : errMsg(e)); break; } }
  }
  clearInterval(window._wt);
  await saveMeta();
  busy(); $("write").disabled = false; renderShot();
  if (lastErr && $("writeErr")) { const w = $("writeErr"); w.hidden = false; w.innerHTML = `${esc(errMsg(lastErr) || "The AI couldn't write this one.")}<small>Details: ${esc(lastErr.code || "error")}${lastErr.message ? " · " + esc(String(lastErr.message).slice(0, 200)) : ""}</small>`; setTimeout(() => w.scrollIntoView({behavior: "smooth", block: "center"}), 100); }
  if (leftNums().length) { renderGroups(); toast(!done && lastErr ? (errMsg(lastErr) || "Couldn't write the listings. Your photos are kept. Tap Write to try again.") : `${done} written. ${itemNums().length} still to do. Tap Write again for those.${lastErr && errMsg(lastErr) ? " " + errMsg(lastErr) : ""}`); }
  else {
    if (!tray.length) curN = 1; saveMeta(); $("review").hidden = true; $("hint").value = "";
    if (done === 1 && last) { setTab("inv"); showView("vPile"); openEditor(last); }
    else { setTab("inv"); showView("vPile"); toast(`${done} items added to your inventory, with values. Decide what to sell.`); }
  }
}

// A photo with several items: park it as one placeholder, find each item (or use the seller's boxes), then write one listing per item.
// If anything fails the placeholder stays in inventory with its photos, so Split can finish later.
async function writeMulti(g, i, total){
  clearInterval(window._wt);
  const n = g.boxes?.length > 1 ? g.boxes.length : g.count;
  busy(g.boxes?.length > 1 ? `Cropping your ${n} boxes…` : `AI is finding the ${n} items in the photo…`, {pct: (i + .1) / total * 100, steps: ["Looking at the photo…", "Picking out each item…", "Drawing a box around each one…", "Almost done…"], restart: true});
  const it = {id: newId(), who: newWho(), status: "inv", posted: {}, created: Date.now(), thumb: g.ph[0]?.thumb || "", title: cleanLabel(g.label) || `Lot of ${n} items`, desc: "", price: 0, cond: g.cond || "Good", cat: "", site: "facebook", also: [], notes: (g.note || "").split(/[,;\n]+/).map(x => x.trim()).filter(Boolean), ship: g.ship || "ship", multi: [], ins: {room: g.room || "", spot: g.spot || ""}, shotCat: g.cat || "general"};
  if (g.box) it.box = true;
  photoMem[it.id] = g.ph;
  for (const p of g.ph) { p.itemId = it.id; await putPhoto(p); }
  tray = tray.filter(p => !g.ph.includes(p)); delete meta[g.n];
  await save(it);
  let list = [];
  if (g.boxes?.length > 1) list = g.boxes.map((b, k) => ({label: b.label || `the item in the cropped photo (item ${k + 1} of ${n}${g.label ? `, from: ${cleanLabel(g.label)}` : ""})`, photo: b.photo, box: b.box, rot: b.rot || 0}));
  else { try { list = await findItems(g.ph, n); } catch (e) { reportErr(e?.message || e?.code || e); } }
  if (list.length < 2) { toast(`Couldn't pick out the ${n} items. It's in your inventory as one lot: open it and tap Split, then Box to mark each one.`); return 0; }
  it.multi = list; await save(it);
  return await splitItem(it, list, "each");
}

/* ---------- background writer ----------
   Done with item hands the item to the AI right away, so there is no Review or Write step: listings land in
   inventory while the seller keeps shooting. Failures stay on the phone and show up under Review. */
function leftNums(){ return itemNums().filter(n => !meta[n]?.bg && !meta[n]?.sorting); }
let bgRun = false, bgDone = 0, bgFail = 0;
function bgCount(){ return itemNums().filter(n => meta[n]?.bg).length; }
function autoWrite(){ return (AIL() === "none" || !!sample) && !sweep(); }
function queueWrite(n){
  if (!autoWrite() || !trayCount(n)) return false;
  const m = (meta[n] ||= {}); m.bg = 1; delete m.err; saveMeta(); bgPump(); return true;
}
async function bgPump(){
  if (bgRun || !autoWrite()) return; bgRun = true;
  try {
    for (;;) {
      if (!navigator.onLine && AIL() !== "none") break;   // picks up again when the phone is back online
      const n = itemNums().find(k => meta[k]?.bg && k !== curN); if (n == null) break;
      const g = {n, ph: tray.filter(p => p.n === n), ...(meta[n] || {})};
      // the app closed after this item was saved but before its photos moved: finish the move, don't write it twice
      const was = items.find(x => x.fromPh && x.fromPh === g.ph[0]?.id);
      if (was) { photoMem[was.id] = [...(photoMem[was.id] || []), ...g.ph]; for (const p of g.ph) { p.itemId = was.id; await putPhoto(p); } tray = tray.filter(p => !g.ph.includes(p)); delete meta[n]; await saveMeta(); renderShot(); render(); continue; }
      renderShot();
      try {
        // several things in one photo: one listing now, and the item offers Split (the AI lists what it saw)
        if (AIL() === "none") await addPlain(g); else await writeOne({...g, note: [g.note, (g.count || 1) > 1 ? `About ${g.count} separate items in these photos.` : ""].filter(Boolean).join(" ")}, "");
        bgDone++;
      } catch (e) {
        console.warn("background write failed", e);
        if (e?.code === "offline") break;
        const m = (meta[n] ||= {}); delete m.bg; m.err = errMsg(e) || "The AI couldn't write it"; bgFail++;
        if (STOP.includes(e?.code)) { for (const k of itemNums()) delete meta[k]?.bg; toast(errMsg(e) || "AI stopped. Your photos are kept: tap Review to try again."); bgDone = bgFail = 0; }
      }
      await saveMeta(); renderShot(); render();
    }
  } finally {
    bgRun = false; renderShot();
    if (!bgCount() && (bgDone || bgFail)) {
      if (bgFail) toast(`${bgDone ? bgDone + " added to inventory. " : ""}${bgFail} couldn't be written: tap Retry on Shoot.`);
      else { const c = $("aiChip"); c.hidden = false; c.classList.add("done"); $("aiChipTxt").textContent = `✓ ${bgDone} in inventory`; clearTimeout(c._t); c._t = setTimeout(() => { c.classList.remove("done"); renderChip(); }, 3500); }
      bgDone = bgFail = 0;
    }
  }
}
window.addEventListener("online", () => bgPump());
// Photos picked from the gallery: the AI sorts them into items, then each one is written in the background.
async function importBatch(n){
  const ph = tray.filter(p => p.n === n);
  if (!autoWrite() || AIL() !== "none" && !imgLimit) return false;
  if (AIL() === "none") { curN = nextN(); queueWrite(n); renderShot(); toast("Added. Fill in the title and price in Inventory."); return true; }
  if (ph.length < 2) { curN = nextN(); queueWrite(n); renderShot(); toast("Got it. The AI is writing that one."); return true; }
  meta[n].sorting = 1; renderShot();   // keep it out of Review while sorting
  let found;
  try { found = await aiSortPhotos(ph, true); delete meta[n]; await reassign(found); for (let k = 0; k < found.length; k++) (meta[curN - found.length + k] ||= {}).bg = 1; await saveMeta(); }
  catch (e) { delete meta[n].sorting; meta[n].lib = true; saveMeta(); renderShot(); toast(errMsg(e) || "Couldn't sort them automatically. Tap Review to sort by hand."); return true; }
  renderShot(); toast(`Found ${found.length} item${found.length === 1 ? "" : "s"}. The AI is writing ${found.length === 1 ? "it" : "them"} now.`);
  bgPump(); return true;
}

/* ---------- editor ---------- */
function photosOf(it){ return photoMem[it.id] || []; }
// Which photos the AI gets (it takes at most imgMax): the ones that must be seen, then the first shot, then the newest.
// The newest matter: a group photo added later with Add photos sits at the end and must not be left out.
function aiPick(ph, must = []){ const out = []; for (const p of [...must, ph[0], ...ph.slice(1).reverse()]) if (p && !out.includes(p) && out.length < imgMax) out.push(p); return out.sort((a, b) => (must.includes(b) - must.includes(a)) || (ph.indexOf(a) - ph.indexOf(b))); }
function openEditor(it){
  if (cur?.id !== it?.id) undrill(true);
  cur = it; setTimeout(renderFlow, 0); lastSite = null; const ed = $("editor"); const fresh = ed.hidden; ed.hidden = false; if (fresh) ed.scrollTop = 0; document.body.style.overflow = "hidden";
  $("edHead").textContent = {inv: "Undecided", keep: "Keeping", review: ROLE === "member" ? "Waiting for OK" : "Review", changes: "Sent back", sold: "Sold", posted: "Listed", pending: "Buyer coming", free: "Free pile", gone: "Given away"}[it.status] || "Ready to post";
  renderRev(); renderLogi(); renderPick(); renderPhFix(); $("floor").value = it.floor || ""; $("floor").placeholder = String(floorOf(it)); $("buyerMsg").value = ""; $("chkOut").innerHTML = ""; $("scanNote").textContent = "Shoot the model sticker, barcode or serial plate up close. I'll read the exact model and add it to the notes.";
  $("ownWrap").hidden = PEOPLE.length < 2 || !!it._fam || ROLE === "member"; $("own").innerHTML = PEOPLE.map(n => `<option>${esc(n)}</option>`).join(""); $("own").value = ownerOf(it);
  $("ship").value = it.ship === "local" ? "local" : "ship"; syncSiteOpts(); $("boxInc").checked = !!it.box;
  const I = it.ins || {}; $("insRoom").value = I.room || ""; $("insSpot").value = I.spot || ""; $("insRepl").value = I.repl || ""; $("insBrand").value = I.brand || ""; $("insModel").value = I.model || ""; $("insSerial").value = I.serial || ""; $("insBought").value = I.bought || ""; $("insPaid").value = I.paid || ""; $("insNote").value = I.note || "";
  $("site").value = it.site;
  $("title").value = it.title || ""; $("price").value = it.price || "";
  $("cond").value = it.cond; $("cat").value = it.cat || ""; $("desc").value = it.desc || "";
  $("why").textContent = it.status === "free" ? "Free pile: post it on Facebook or Craigslist as free, or donate it." : "";
  // one quiet line: standout pieces in a lot, or what to do with something worth under $10
  const so = it.standouts || [], cheap = ["inv", "draft"].includes(it.status) && (it.low_value || Number(it.price) > 0 && Number(it.price) < 10);
  if (it.manual && !it.aiDone) $("why").insertAdjacentHTML("beforeend", `No AI used on this one. <button class="small" id="lvAI">Let AI write it</button>`);
  else if (so.length && !["sold", "gone"].includes(it.status)) $("why").insertAdjacentHTML("beforeend", `<br><b>Worth pulling out:</b> ${esc(so.map(x => `${x.label}${x.price ? " ~" + money(x.price) : ""}`).join(", "))}. <button class="small" id="lvSplit">Split them out</button>`);
  else if (cheap) $("why").insertAdjacentHTML("beforeend", `<br><b>Under $10.</b> Faster as part of a bundle, a freebie with a bigger sale, free pickup, or a donation receipt. <span class="chips" style="margin-top:4px"><button class="small" data-lv="bundle">Bundle it</button><button class="small" data-lv="free">Free or donate</button></span>`);
  $("range").textContent = (it.low && it.high ? `Sells ${money(it.low)} to ${money(it.high)}` : "") + (it.liveAt ? ` · live check ${ago(it.liveAt)}` : LIVE ? " · estimate, live check pending" : " · AI estimate");
  const T = it.tiers || {}, tierOk = T.quick?.price && T.fair?.price && T.patient?.price;
  $("tiers").hidden = !tierOk || it.status === "free";
  if (tierOk) $("tiers").innerHTML = [["quick", "Quick sale"], ["fair", "Fair market"], ["patient", "Patient max"]].map(([k, l]) => `<button class="tier${Number(it.price) === T[k].price ? " on" : ""}" data-p="${T[k].price}"><small>${l}</small><b>${money(T[k].price)}</b><span>${T[k].days ? `~${T[k].days} day${T[k].days === 1 ? "" : "s"}` : ""}${T[k].sites.length ? " · " + T[k].sites.map(x => SITES[x].name).join(", ") : ""}</span></button>`).join("") +
    (() => { const lo = Math.max(1, Math.floor(T.quick.price * 0.8)), hi = Math.max(lo + 1, Math.ceil(T.patient.price * 1.15)); return `<div class="pslide"><input type="range" id="priceSlide" min="${lo}" max="${hi}" step="${hi - lo > 200 ? 5 : 1}" value="${Math.min(hi, Math.max(lo, Number(it.price) || T.fair.price))}" aria-label="Slide to set the price"><div class="plab"><span>Sells faster</span><span>More money</span></div></div>`; })() +
    (it.advice ? `<p class="advice ${it.advice.action}"><b>${it.advice.action === "wait" ? "Worth the wait" : "Sell now"}</b>${it.advice.gain > 0 ? ` · waiting could earn about ${money(it.advice.gain)} more` : ""}. ${esc(it.advice.why)}</p>` : "");
  const fl = (it.flaws || []).filter(f => !(it.flawShots || []).includes(f)), fb = $("flawBox"); fb.hidden = !fl.length || ["sold","gone"].includes(it.status);
  fb.innerHTML = fl.length ? `<b>Close-ups buyers want.</b> Tap one once it is shot:<div class="chips">${fl.map(f => `<button class="small" data-flaw="${esc(f)}">${esc(f)} ✓</button>`).join("")}</div><label class="btn small yel" style="position:relative;margin-top:6px">Take a close-up<input id="flawCam" type="file" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0"></label>` : "";
  const lt = laterShots(it.shotCat).filter(s => !(it.laterDone || []).includes(s[0])), lb = $("laterBox");
  if (lb) { lb.hidden = !lt.length || it.laterSkip || ["sold", "gone", "free", "keep"].includes(it.status);
    lb.innerHTML = lt.length ? `<b>More angles sell faster.</b> Tap one once it is shot:<div class="chips">${lt.map(s => `<button class="small" data-later="${esc(s[0])}" title="${esc(s[1])}">${esc(s[0])} ✓</button>`).join("")}</div><div class="chips" style="margin-top:6px"><label class="btn small yel" style="position:relative">Take ${esc(lt[0][0].toLowerCase())} photo<input id="laterCam" type="file" accept="image/*" capture="environment" style="position:absolute;width:1px;height:1px;opacity:0"></label><button class="small" id="laterSkip">Skip, post as is</button></div><small>${esc(lt[0][1])}</small>` : ""; }
  $("hintIn").value = it.hints || "";
  $("codesLine").hidden = !(it.codes || []).length && !(it.included || []).length;
  $("codesLine").innerHTML = (it.codes || []).map(c => `<span class="tg ok">${esc(c.kind)}: ${esc(c.value)}</span>`).join("") + ((it.included || []).length ? `<span class="tg">Includes: ${esc(it.included.join(", "))}</span>` : "");
  $("priceChips").innerHTML = it.status === "free" || tierOk ? "" : [["Live price", it.live?.[it.site]?.price], ["Quick sale", it.fast], ["Middle", it.low && it.high ? (it.low + it.high) / 2 : 0], ["Top", it.high]]
    .filter(x => x[1]).map(([l,v]) => `<button class="small" data-p="${Math.round(v)}">${esc(l)} ${money(v)}</button>`).join("");
  const qs = $("qs"); qs.hidden = !it.qs?.length;
  qs.innerHTML = `<b>Worth checking</b><ul>${(it.qs||[]).map(q => `<li>${esc(q)}</li>`).join("")}</ul>`;
  const q = encodeURIComponent(it.search || it.title);
  $("comps").href = `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`; $("comps").textContent = "eBay sold prices";
  $("compsRv").href = `https://reverb.com/marketplace?query=${q}&show_only_sold=true`; $("compsRv").hidden = !(it.site === "reverb" || (it.also || []).includes("reverb") || /music|guitar|amp|audio|keyboard|synth|drum|pedal|mic|speaker|instrument/i.test((it.cat || "") + " " + (it.title || "")));
  $("lAddr").value = it.addr || "";
  $("compsFb").href = /dallas/i.test(A.metro + A.city) ? `https://www.facebook.com/marketplace/dallas/search?query=${q}` : `https://www.facebook.com/marketplace/search?query=${q}`;
  $("compsFb").textContent = "Local Marketplace prices";
  $("soldPaste").value = it.sold || ""; $("basis").textContent = [it.basis ? "How it was priced: " + it.basis : "", it.liveNote ? `Live check ${ago(it.liveAt)}: ${it.liveNote}` : ""].filter(Boolean).join(" ");
  const au = it.auction, ac = $("auc"); ac.hidden = !au || it.status === "free";
  if (au) ac.innerHTML = `<details><summary><b>Auction pick: eBay${au.expect ? `, likely ${money(au.expect)}` : ""}</b></summary><div>${esc(au.why)}${it.ship === "local" ? " Switch Delivery to Will ship to auction it." : ""}</div>
    <dl><dt>Format</dt><dd>eBay auction, ${esc(au.days)} days</dd><dt>Start bid</dt><dd>${money(au.start)}</dd><dt>Reserve</dt><dd>${au.reserve ? money(au.reserve) : "None"}</dd><dt>End it</dt><dd>${esc(au.end)}</dd>${au.expect ? `<dt>Likely final</dt><dd>${money(au.expect)}</dd>` : ""}</dl></details>`;
  renderOthers(); renderNudge(); renderNotes(); setTimeout(renderDupPh, 0); renderSched(); renderSeason();
  $("clipBtn").hidden = !/music|guitar|bass|amp|pedal|synth|keyboard|drum|audio|speaker|instrument|dj|mixer|mic/i.test((it.cat || "") + " " + (it.title || "")) || ["sold", "gone"].includes(it.status); titleNote(); renderPosts(); renderSave(); renderMulti(); renderReplies(); renderStatus(); renderMenu();
}
function titleNote(){ const n = $("title").value.length; $("titleNote").textContent = cur?.site === "ebay" ? `${n}/80 characters` : ""; }
// Price slider: red (quick sale) to green (patient max). Dragging sets the price.
$("tiers").addEventListener("input", e => { if (e.target.id !== "priceSlide") return; const v = Number(e.target.value); $("price").value = v; flushSoon(); for (const b of $("tiers").querySelectorAll(".tier[data-p]")) b.classList.toggle("on", Number(b.dataset.p) === v); });
$("price").addEventListener("input", () => { const s = $("priceSlide"); if (s) s.value = $("price").value; });
$("tiers").onclick = e => { const b = e.target.closest("button[data-p]"); if (b) { $("price").value = b.dataset.p; flush(); openEditor(cur); toast(`Price set to ${money(Number(b.dataset.p))}.`); } };
$("priceChips").onclick = e => { const b = e.target.closest("button"); if (b) { $("price").value = b.dataset.p; flush(); renderPosts(); } };
let t; const flushSoon = () => { clearTimeout(t); t = setTimeout(flush, 700); };
function flush(){
  clearTimeout(t); if (!cur) return;
  const next = {...cur, title:$("title").value, price:Number($("price").value)||0, cond:$("cond").value, cat:$("cat").value, desc:$("desc").value, sold:$("soldPaste").value, ins:{...(cur.ins || {}), room:$("insRoom").value.trim(), spot:$("insSpot").value.trim(), repl:Number($("insRepl").value)||0, brand:$("insBrand").value.trim(), model:$("insModel").value.trim(), serial:$("insSerial").value.trim(), bought:$("insBought").value, paid:Number($("insPaid").value)||0, note:$("insNote").value.trim()}, notes:[...$("noteRows").querySelectorAll("input")].map(i => i.value.trim()).filter(Boolean)};
  if (JSON.stringify(next) !== JSON.stringify(cur)) { cur = next; save(cur); }
}
["title","price","cat","desc"].forEach(id => $(id).addEventListener("input", () => { flushSoon(); if (id === "title") titleNote(); }));
$("cond").addEventListener("change", flush);
["insRoom","insSpot","insRepl","insBrand","insModel","insSerial","insBought","insPaid","insNote"].forEach(id => $(id).addEventListener("input", flushSoon));
$("soldPaste").addEventListener("input", flushSoon);

/* notes */
function renderNotes(){
  const n = cur.notes || [];
  $("noteRows").innerHTML = n.map((x, i) => `<tr><td><input type="text" value="${esc(x)}" aria-label="Note ${i + 1}"></td><td><button class="small" data-del="${i}" aria-label="Remove note">×</button></td></tr>`).join("") || `<tr><td colspan="2" class="why" style="padding:8px 0">No notes yet.</td></tr>`;
}
$("noteChips").onclick = e => {
  const b = e.target.closest("[data-n]"); if (!b) return;
  flush(); const v = b.dataset.n;
  cur = {...cur, notes: [...(cur.notes || []), v || " "]}; renderNotes();
  const ins = $("noteRows").querySelectorAll("input"), last = ins[ins.length - 1];
  if (!v) last.value = "";
  last.focus(); last.setSelectionRange(last.value.length, last.value.length);
  if (!/: $/.test(v) && v) flush();
};
$("noteRows").addEventListener("input", flushSoon);
$("noteRows").addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (!b) return; flush(); const n = [...(cur.notes || [])]; n.splice(Number(b.dataset.del), 1); cur = {...cur, notes: n}; save(cur); renderNotes(); });
// Seller hints: short keywords that correct the AI. "local only" also switches the item to pickup only.
$("hintChips").addEventListener("click", e => { const b = e.target.closest("[data-h]"); if (!b) return; const v = $("hintIn").value.trim(); if (!v.toLowerCase().includes(b.dataset.h)) $("hintIn").value = v ? `${v}, ${b.dataset.h}` : b.dataset.h; });
// Talk: the phone's own speech-to-text fills the hint box, then the AI folds it into the listing.
let rec = null;
$("hintMic").onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (rec) { rec.stop(); return; }
  if (!SR) { $("hintIn").focus(); toast("Tap the mic on your keyboard and talk. Then tap Fix the listing."); return; }
  const before = $("hintIn").value.trim(); let said = "";
  rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true; rec.continuous = false;
  rec.onresult = e => { said = [...e.results].map(r => r[0].transcript).join(" ").trim(); $("hintIn").value = [before, said].filter(Boolean).join(", "); };
  rec.onerror = e => { toast(e.error === "not-allowed" ? "Allow the microphone for this app, or tap the mic on your keyboard." : "Didn't catch that. Try again."); };
  rec.onend = () => { rec = null; $("hintMic").classList.remove("rec"); $("hintMic").lastChild.textContent = "Talk"; if (said) { toast(`Heard: "${said.slice(0, 60)}". Fixing the listing…`); $("hintGo").click(); } };
  try { rec.start(); $("hintMic").classList.add("rec"); $("hintMic").lastChild.textContent = "Stop"; toast("Listening. Say what it is, what's missing, flaws, or local only."); } catch { rec = null; }
};
$("hintIn").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("hintGo").click(); } });
$("hintGo").onclick = async () => {
  const h = $("hintIn").value.trim(); if (!h) { toast("Type a few words about the item first, like what it is or what's missing."); $("hintIn").focus(); return; }
  flush(); if (!sample) { aiOff(); return; }
  const local = /\b(local( pickup)? only|pickup only|no ship(ping)?)\b/i.test(h), parts = /\b(not working|for parts|broken)\b/i.test(h), sealed = /\bsealed\b/i.test(h);
  cur = {...cur, hints: h, ...(local ? {ship: "local"} : {}), ...(parts ? {cond: "For parts / not working"} : sealed ? {cond: "New, sealed", box: true} : {})}; await save(cur);
  busy("Fixing the listing with your hints…"); $("hintGo").disabled = true;
  try {
    const ph = photosOf(cur), pick = aiPick(ph);
    const extra = [`SELLER HINTS (typed or spoken by the seller; spoken notes can be loose, so pull out the facts: what it is, what\'s included or missing, flaws, whether it works, delivery. The seller is correcting you. These are facts and override the photos and your earlier guess. Re-identify the item from them, then rebuild the title, every description, the category, condition, price tiers and best sites to match): ${h}`,
      SHIPTXT[cur.ship] || "", condTxt(cur.cond), (cur.notes || []).filter(Boolean).length ? `ITEM NOTES:\n- ${cur.notes.filter(Boolean).join("\n- ")}` : "", boxTxt(cur.box)].filter(Boolean).join("\n");
    const f = await draft(imgLimit ? pick.map(p => p.blob) : [], extra, `Earlier guess (may be wrong): ${cur.title}`);
    cur = {...cur, ...f, ...(local ? {ship: "local"} : {})}; fixSite(cur); await save(cur); openEditor(cur);
    $("hintBox").open = false; toast(local ? "Listing fixed. Set to local pickup only, so it'll go on Facebook and Craigslist." : "Listing fixed with your hints.");
  } catch (e) { toast(errMsg(e) || "Couldn't fix it. Tap to try again."); }
  finally { busy(); $("hintGo").disabled = false; }
};
$("rewrite").onclick = async () => {
  flush(); if (!sample) { aiOff(); return; }
  const ph = photosOf(cur);
  busy("Updating price and description…"); $("rewrite").disabled = true;
  try {
    const notes = (cur.notes || []).filter(Boolean), extra = [SHIPTXT[cur.ship] || "", cur.hint ? `Seller's general notes: ${cur.hint}` : "", cur.hints ? `SELLER HINTS (facts, override photos): ${cur.hints}` : "",
      notes.length ? `ITEM NOTES (facts, override photos):\n- ${notes.join("\n- ")}` : "",
      cur.sold ? `RECENT SOLD LISTINGS pasted by the seller:\n${cur.sold.slice(0, 6000)}` : "",
      boxTxt(cur.box), cur.bundleOf ? "This is a BUNDLE (one lot) of several items." : ""].filter(Boolean).join("\n");
    const pick = aiPick(ph);  // first shot plus the newest ones
    const f = await draft(imgLimit ? pick.map(p => p.blob) : [], extra, `Title: ${cur.title}\nCondition: ${cur.cond}${cur.cond === "New, sealed" ? " (factory sealed, price as new)" : ""}\nPrice they set: ${cur.price} (replace it if the notes or sold listings say otherwise)\nDescription: ${cur.desc}`);
    cur = {...cur, ...f, aiDone: true}; fixSite(cur); await save(cur); openEditor(cur);
  } catch (e) { toast(errMsg(e) || "Something went wrong. Tap to try again."); }
  finally { busy(); $("rewrite").disabled = false; }
};

/* delivery and site */
function adoptSite(it, k){
  if (k === it.site) return it;
  const v = {...(it.v || {})};
  v[it.site] = {title: it.title, price: it.price, desc: it.desc};
  const x = v[k]; it = {...it, site: k, v};
  if (x) { it.title = x.title; it.price = x.price || it.price; it.desc = x.desc || it.desc; }
  return it;
}
function fixSite(it){
  const my = Array.isArray(A.sites) && A.sites.length ? A.sites : null;
  if (my && !my.includes(it.site)) { const alt = [...(it.ranking || []).map(r => r.site), ...(it.also || []), ...my].find(k => my.includes(k) && SITES[k] && (it.ship !== "local" || SITES[k].local)); if (alt) { Object.assign(it, adoptSite(it, alt)); it.why = `Best of the sites you sell on. ${it.why || ""}`.trim(); } }
  if (my) it.also = (it.also || []).filter(k => my.includes(k));
  if (it.ship !== "local" && it.status !== "free") return;
  if (!SITES[it.site].local) { Object.assign(it, adoptSite(it, "facebook")); it.why = "Local pickup only, so Facebook Marketplace, with Craigslist as backup."; }
  it.also = ["facebook","craigslist"].filter(k => k !== it.site && (!my || my.includes(k)));
}
function syncSiteOpts(){ for (const o of $("site").options) o.disabled = (cur?.ship === "local" || cur?.status === "free") && !SITES[o.value].local; }
$("own").addEventListener("change", () => { flush(); cur = {...cur, who: $("own").value}; save(cur); toast(`Moved to ${cur.who}'s items.`); });
$("boxInc").addEventListener("change", () => {
  flush(); const on = $("boxInc").checked; let desc = cur.desc || "";
  const lineRe = new RegExp("\\n*" + BOXLINE.replace(/\./g, "\\.") + "[ \\t]*", "g");
  if (on) desc = addBoxLine(desc);
  if (!on) desc = desc.replace(lineRe, "");
  const v = Object.fromEntries(Object.entries(cur.v || {}).map(([k, x]) => [k, {...x, desc: on ? addBoxLine(x.desc) : (x.desc || "").replace(lineRe, "")}]));
  const notes = (cur.notes || []).filter(n => !/^original box included$/i.test(n)); if (on) notes.push("Original box included");
  cur = {...cur, box: on, desc, v, notes}; $("desc").value = desc; save(cur); renderNotes(); renderPosts();
  toast(on ? "Box added to the listing. Tap Update price and description (in Notes) to re-price for it." : "Box removed from the listing.");
});
$("ship").addEventListener("change", () => {
  flush(); cur = {...cur, ship: $("ship").value}; fixSite(cur); save(cur); openEditor(cur);
  toast(cur.ship === "local" ? "Pickup only: Facebook and Craigslist, and the listing says no shipping." : "Will ship: eBay and Reverb are open again.");
});
$("site").addEventListener("change", () => {
  flush(); cur = adoptSite(cur, $("site").value); save(cur); openEditor(cur);
});

/* posting */
const SITECOND = {
  ebay: {"New, sealed": "New", "New": "Open box", "Like new": "Used", "Good": "Used", "Fair": "Used", "For parts / not working": "For parts or not working"},
  reverb: {"New, sealed": "Brand New", "New": "Mint", "Like new": "Excellent", "Good": "Very Good", "Fair": "Good", "For parts / not working": "Non Functioning"},
  facebook: {"New, sealed": "New", "New": "New", "Like new": "Used - Like New", "Good": "Used - Good", "Fair": "Used - Fair", "For parts / not working": "Used - Fair (for parts)"},
  craigslist: {"New, sealed": "new", "New": "new", "Like new": "like new", "Good": "good", "Fair": "fair", "For parts / not working": "salvage"},
  offerup: {"New, sealed": "New (never used)", "New": "Open box (never used)", "Like new": "Reconditioned/Certified", "Good": "Used (normal wear)", "Fair": "Used (normal wear)", "For parts / not working": "For parts"}};
const siteCond = (k, c) => SITECOND[k]?.[c] || c || "";
function listingText(it, k){
  if (k !== it.site && it.v?.[k]) { const x = it.v[k]; it = {...it, title: x.title, desc: x.desc || it.desc}; }  // same fair price on every site
  let title = it.title || "", price = it.price, body = (it.desc || "").trim().replace(new RegExp(`\\n*\\s*(Local )?pickup (only )?(in )?,? ?${town().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.?( No shipping\\.)?( If the ad is up, it's available\\.)?\\s*$`, "i"), "");
  if (it.status === "free") { title = "FREE: " + title.replace(/^free:?\s*/i, ""); price = 0; body += `\n\nFree. Pickup in ${town()}, first come first served.`; }
  else if (it.ship === "local") body += `\n\nLocal pickup only, ${town()}. No shipping.`;
  if (it.status !== "free" && SITES[k]?.local) body += `\nIt goes to the first person who picks it up with payment. Happy to hold it with a small deposit.`;
  if ((it.ship === "local" || it.status === "free" || SITES[k]?.local) && it.logi && (it.logi.people > 1 || it.logi.vehicle === "Truck or van")) body += `\n${it.logi.vehicle === "Truck or van" ? "Bring a truck or van" : it.logi.vehicle === "SUV" ? "Needs an SUV or bigger" : ""}${it.logi.people > 1 ? (it.logi.vehicle !== "Car" ? " and a helper" : "Bring a helper") : ""}.${it.logi.pnote ? " " + it.logi.pnote.replace(/\.$/, "") + "." : ""}`;
  else if (SITES[k].local) body += k === "craigslist" ? `\n\nPickup in ${town()}. If the ad is up, it's available.` : `\n\nPickup in ${town()}.`;
  if (it.clip) body += `\nDemo video available. Message me and I'll send it.`;
  if (it.availFrom && new Date(it.availFrom + "T23:59") > new Date()) body += `\nAvailable from ${new Date(it.availFrom + "T12:00").toLocaleDateString([], {weekday: "short", month: "short", day: "numeric"})}.`;
  if (k === "ebay" && title.length > 80) title = it.ebayTitle || title.slice(0, 80);
  return {title, body, price, all: `${title}\n${it.status === "free" ? "Free" : money(price)}\nCondition: ${siteCond(k, it.cond)}${SITECOND[k] && siteCond(k, it.cond) !== it.cond ? ` (pick "${siteCond(k, it.cond)}" in the ${SITES[k]?.name || k} condition menu)` : ""}\n\n${body}`, cond: siteCond(k, it.cond)};
}
function siteOrder(it){
  const local = it.ship === "local" || it.status === "free";
  const ranked = (it.rank || []).map(x => x.site);
  const out = [it.site, ...ranked, ...(it.also||[]), ...Object.keys(SITES)].filter((v,i,a) => a.indexOf(v) === i).filter(k => !local || SITES[k].local).filter(k => k === it.site || !it.rank?.length || ranked.includes(k) || local);
  const my = Array.isArray(A.sites) && A.sites.length ? A.sites : null, f = my ? out.filter(k => my.includes(k)) : out;
  return f.length ? f : out;
}
function ago(t){ const h = Math.round((Date.now() - t) / 3600000); return h < 1 ? "just now" : h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; }
function sitePrice(it, k){ const lv = it.live?.[k]; return lv?.price || (it.price || 0); }
const LF = {lDims: "dims", lLb: "lb", lBox: "box", lCost: "cost", lCarrier: "carrier", lPack: "pack", lVeh: "vehicle", lPeople: "people", lPnote: "pnote"};
function renderLogi(){
  const it = cur, L = it.logi || {};
  for (const [id, k] of Object.entries(LF)) $(id).value = k === "people" ? String(L.people || 1) : k === "vehicle" ? (L.vehicle || "Car") : (L[k] ?? "") === 0 ? "" : (L[k] ?? "");
  $("payer").value = it.payer === "seller" ? "seller" : "buyer";
  const shipping = it.ship !== "local" && it.status !== "free";
  $("logiShip").hidden = !shipping;
  $("logiSum").textContent = "Shipping, fees and pickup";
  const rows = siteOrder(it).map(k => { const n = netFor(it, k); return `<tr><td>${esc(SITES[k].short || SITES[k].name)}</td><td>${money(n.price) || "?"}</td><td>${n.fee ? "−" + money(n.fee) : "$0"}</td><td>${n.sh ? (it.payer === "seller" ? "−" + (money(n.shipCost) || "?") : "buyer") : "pickup"}</td><td><b>${money(n.keep) || "$0"}</b></td></tr>`; }).join("");
  $("netTbl").innerHTML = it.status === "free" ? `<p class="why">Free item: nothing to keep but the space.</p>` : `<table class="ntbl"><tr><th>Site</th><th>Price</th><th>Fees</th><th>Ship</th><th>Keep</th></tr>${rows}</table>`;
  $("logiAI").hidden = !sample;
}
Object.keys(LF).forEach(id => $(id).addEventListener("change", () => {
  if (!cur) return; flush(); const L = {...(cur.logi || {})};
  for (const [i, k] of Object.entries(LF)) { const v = $(i).value.trim(); L[k] = ["lb","cost","people"].includes(k) ? Math.max(0, Number(v) || 0) : v; }
  L.people = L.people >= 2 ? 2 : 1; cur = {...cur, logi: L}; save(cur); renderLogi(); renderPosts();
}));
$("payer").addEventListener("change", () => { if (!cur) return; flush(); cur = {...cur, payer: $("payer").value}; save(cur); renderLogi(); });
async function sizeLogi(extra){
  if (!sample || !cur) { toast("AI isn't available in this view."); return; } flush(); const b = $("logiAI"); b.disabled = true; b.textContent = "Estimating…";
  try {
    const imgs = [...(extra ? [extra] : []), ...photosOf(cur).map(p => p.small).filter(Boolean)].slice(0, Math.min(imgMax || 4, 4));
    const dims = (cur.logi?.dims || "").trim();
    const r = await sample.json(`Estimate shipping and pickup logistics for this used item being sold from ${A.city || "the US"}.\nItem: ${cur.title}\nCategory: ${cur.cat || ""}\nDetails: ${(cur.desc || "").slice(0, 600)}\nNotes: ${(cur.notes || []).join(", ")}\n${cur.box ? "The ORIGINAL retail box is included: if it's sturdy, ship the item in it inside a slightly larger outer box (about 1-2 inches bigger each side), and count its weight.\n" : ""}${dims ? `MEASURED item size (trust this over the photos): ${dims} inches.\n` : imgs.length && refTxt() ? refTxt() + "\n" : imgs.length ? "Judge the size from the photos. Use any known object for scale: credit card 3.4x2.1 in, letter paper 8.5x11 in, soda can 4.8 in tall, standard door 80 in tall, outlet cover 4.5 in tall. If there's no reference, use typical sizes for this exact model.\n" : ""}Pick a box about 2 inches bigger than the item on every side (more if fragile), and estimate the packed weight. Price a typical label for about 1,000 miles with the cheapest sensible service.\nReply with only JSON: {"dims":"item LxWxH inches","lb":packed weight in pounds,"box":"LxWxH inches","carrier":"cheapest sensible way to ship, e.g. USPS Ground Advantage, UPS Ground, eBay label, Freight","ship_cost":typical label cost in USD to ship about 1000 miles,"pack":"short packing note","fragile":true/false,"freight":true/false,"vehicle":"Car|SUV|Truck or van","people":1 or 2,"pickup_note":"short note"}`, {images: imgs.length ? imgs : undefined, cache: false});
    const L = parseLogi(r); if (L) { if (dims) L.dims = dims; cur = {...cur, logi: L}; await save(cur); renderLogi(); renderPosts(); toast(dims ? "Box and shipping figured from your measurement." : "Size and shipping estimated from the photos. A tape measure and scale make it exact."); }
  } catch { toast("Couldn't estimate right now. Fill it in by hand."); }
  b.disabled = false; b.textContent = "Estimate size and shipping with AI";
}
$("logiAI").onclick = () => sizeLogi();
function syncRef(){ $("refObj").value = REF; $("refHint").textContent = `Put ${REF && REFS[REF] ? REFS[REF].replace(/ \(.*\)/, "") : "a credit card or a sheet of printer paper"} right next to the item, at the same distance from the camera, and shoot from the front.`; }
$("refObj").addEventListener("change", () => { REF = $("refObj").value; try { localStorage.setItem("liq-ref", REF); } catch {} syncRef(); toast(REF ? `Got it. I'll use the ${REFS[REF].replace(/^an? |^a 12 oz | \(.*\)/g, "")} for scale.` : "OK, no size reference."); });
syncRef();
$("lCam").addEventListener("change", async e => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
  try { const {im, u} = await loadImg(f); const sc = Math.min(1, 1024 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
    cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
    const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.85)); await sizeLogi(blob);
  } catch { toast("Couldn't read that photo."); }
});
function renderRev(){
  const it = cur, box = $("revBox"); box.hidden = !inReview(it); if (box.hidden) return;
  const who = esc(ownerOf(it));
  if (ROLE === "member") box.innerHTML = it.status === "review"
    ? `<b>Waiting for an OK</b><p class="why">The account owner checks it before it's posted. You can still edit it.</p>`
    : `<b>Sent back</b><p class="why">${esc(it.reviewNote || "Needs a few changes.")}</p><div class="chips"><button class="yel small" data-rv="resend">Fixed. Send for OK</button></div>`;
  else box.innerHTML = it.status === "review"
    ? `<b>From ${who}: check and approve</b><p class="why">Edit anything below, then approve so it can be posted.</p><div class="chips"><button class="go small" data-rv="ok" style="width:auto">Approve</button><button class="small" data-rv="back">Send back</button></div>`
    : `<b>Sent back to ${who}</b><p class="why">${esc(it.reviewNote || "")}</p><div class="chips"><button class="go small" data-rv="ok" style="width:auto">Approve anyway</button></div>`;
}
$("revBox").addEventListener("click", async e => {
  const b = e.target.closest("[data-rv]"); if (!b) return; flush();
  const v = b.dataset.rv;
  if (v === "ok") { cur = {...cur, status: "draft", reviewNote: "", okAt: Date.now()}; await save(cur); openEditor(cur); toast("Approved. It's ready to post."); }
  if (v === "resend") { cur = {...cur, status: "review", reviewNote: ""}; await save(cur); openEditor(cur); toast("Sent for an OK."); }
  if (v === "back") ask(`<h2 style="margin-top:0">What should change?</h2><input type="text" id="rvNote" placeholder="e.g. Price too low, add a photo of the back"><div class="chips"><button id="mNo">Cancel</button><button class="yel" id="mYes">Send back</button></div>`,
    async () => { cur = {...cur, status: "changes", reviewNote: $("rvNote").value.trim() || "Needs a few changes."}; await save(cur); openEditor(cur); toast("Sent back."); });
});
function renderPosts(){
  const it = cur, order = siteOrder(it);
  if (inReview(it)) { $("posts").innerHTML = `<p class="why">Post buttons show up once it's approved.</p>`; return; }
  if (["sold","gone"].includes(it.status)) { $("posts").innerHTML = ""; return; }
  const ls = lastSite && order.includes(lastSite) ? lastSite : it.site, todo = allTodo(it), one = todo.length > 1;
  const prices = order.map(k => listingText(it, k).price), same = prices.every(p => p === prices[0]), nm = k => SITES[k].short || SITES[k].name;
  // One clear action on top; each site is a small row (tap = copy and open); the reasons and copy buttons are tucked away.
  const top = one ? `<div class="post main"><button class="go" id="postAll">Post to ${todo.length === order.slice(0, 3).length ? "all " : ""}${todo.length} sites ›<small>${esc(todo.map(nm).join(", "))}${same && prices[0] && it.status !== "free" ? " · " + money(prices[0]) : ""}</small></button></div>` : "";
  const rows = order.map((k, i) => {
    const done = it.posted?.[k], pr = listingText(it, k).price, main = i === 0 && !one;
    const rvd = k === "reverb" && it.reverbDraft, rvSend = k === "reverb" && RVTOK() && !done && it.status !== "free";
    return `<div class="post ${main ? "main" : ""}">${rvd ? `<a class="btn" href="${esc(rvd.url)}" target="_blank" rel="noopener" data-rvopen="1">Open Reverb draft${pr ? ` · ${money(pr)}` : ""}</a>` : rvSend ? `<button class="btn${main ? " go" : ""}" data-rvsend="1" style="flex:1;justify-content:flex-start">Send to Reverb${pr ? ` · ${money(pr)}` : ""}</button>` : `<a class="btn" href="${SITES[k].url}" target="_blank" rel="noopener" data-k="${k}">${main ? "Post to " : ""}${esc(nm(k))}${it.status === "free" ? " · free" : pr && (!same || main) ? ` · ${money(pr)}` : ""}</a>`}${done ? `<button class="small done" data-off="${k}" aria-label="Posted. Tap if it came down">Posted ✓</button>` : `<button class="small" data-mark="${k}">${it.off?.[k] ? "Relisted it" : "Posted it"}</button>`}${it.off?.[k] && !done ? `<div class="pinfo"><b>Came down ${esc(ago(it.off[k].at))}: ${esc(OFFWHY[it.off[k].why] || it.off[k].why)}.</b></div>` : ""}</div>`;
  }).join("");
  const why = order.map((k, i) => { const rk = it.rank?.find(x => x.site === k), lv = it.live?.[k]; const t = [rk?.days ? `~${rk.days} day${rk.days === 1 ? "" : "s"}` : "", rk?.why || "", lv ? `live comps ${money(lv.low)}–${money(lv.high)} (${lv.n} sold)` : ""].filter(Boolean).join(" · "); return t ? `<li><b>${esc(nm(k))}${i === 0 ? " (best)" : ""}:</b> ${esc(t)}</li>` : ""; }).join("");
  $("posts").innerHTML = top + `<div class="prows">${rows}</div>` + `<details class="more pmore"><summary>Why these sites · copy text</summary>${why ? `<ul class="pwhy">${why}</ul>` : ""}<p class="why" style="margin:6px 0 0">Tap a site: the listing is copied and the site opens. Paste, add photos, post.</p><div class="chips"><button class="small" data-copy="title">Copy title</button><button class="small" data-copy="price">Copy price</button><button class="small" data-copy="body">Copy description</button></div><p class="why" style="margin:4px 0 0">${esc(SITES[ls].name)} version</p></details>`;
}
async function copy(text){ try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
$("posts").addEventListener("click", async e => {
  const a = e.target.closest("a[data-k]"), m = e.target.closest("[data-mark]"), c = e.target.closest("[data-copy]"), off = e.target.closest("[data-off]");
  if (off) { flush(); offAsk(off.dataset.off); return; }
  if (e.target.closest("[data-rvsend]")) { flush(); reverbAsk(); return; }
  if (a) { flush(); const k = a.dataset.k; lastSite = k; const filled = sendFill(cur), ok = await copy(listingText(cur, k).all); renderPosts();
    toast(await filled ? `${SITES[k].name} fills in by itself, photos too. Check it, post it, then tap Posted it.` : ok ? `Copied. Paste into ${SITES[k].name}, add photos, then tap Posted it.` : "Couldn't copy automatically. Use the Copy buttons."); }
  if (e.target.closest("#postAll")) { flush(); postAll(); return; }
  if (m) { flush(); const nSites = Object.keys(cur.posted || {}).length + 1; if (nSites === 3) toast("That's 3 sites. More than that gets hard to keep in sync, and buyers get let down when it's already sold elsewhere."); else if (nSites > 3) toast(`That's ${nSites} sites. Remember to take down every one when it sells.`);
    cur = {...cur, posted: {...cur.posted, [m.dataset.mark]: Date.now()}, status: ["free","pending"].includes(cur.status) ? cur.status : "posted", listedAt: cur.listedAt || Date.now()}; await save(cur); openEditor(cur); }
  if (c) { flush(); const k = lastSite && SITES[lastSite] ? lastSite : cur.site, txt = listingText(cur, k); const v = c.dataset.copy === "price" ? String(Math.round(txt.price||0)) : txt[c.dataset.copy]; toast(await copy(v) ? "Copied." : "Couldn't copy. Long-press the field instead."); }
});

/* ---------- LiquiDate Autofill: the computer add-on that fills each site's listing form ----------
   The add-on marks the page when it's installed. Tapping a site hands it every site's version of the listing,
   the photos, and the current fill rules (autofill-rules.json), so fixes to the rules ship with the app. */
const EXT = () => document.documentElement.dataset.liqAutofill || "";
const DESKTOP = !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !IOS;
let fillRules = null;
async function loadRules(){ if (!fillRules) try { fillRules = await (await fetch("autofill-rules.json", {cache: "no-cache"})).json(); } catch {} return fillRules; }
async function photoData(p){
  const {im, u} = await loadImg(p.blob), sc = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement("canvas");
  cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u);
  return cv.toDataURL("image/jpeg", 0.86);
}
async function sendFill(it){
  if (!EXT() || !it) return false;
  const sites = {};
  for (const k of Object.keys(SITES)) { const t = listingText(it, k); sites[k] = {title: t.title, price: it.status === "free" ? 0 : Math.round(t.price || 0), body: t.body, cond: t.cond, make: it.ins?.brand || "", model: it.ins?.model || "", zip: A.zip || ""}; }
  await loadRules();
  const photos = [];
  for (const p of photosOf(it).slice(0, 10)) { try { if (p.blob) photos.push(await photoData(p)); } catch {} }
  window.postMessage({source: "liquidate", type: "autofill", listing: {id: it.id, title: it.title || "", sites, photos}, rules: fillRules}, location.origin);
  return true;
}
function renderAf(){
  const b = $("afBox"); if (!b) return;
  b.innerHTML = EXT() ? `<h3>Auto-fill on this computer <span class="tg ok">On</span></h3><p class="why" style="margin-top:2px">Open an item and tap a site. Its listing form fills in by itself, photos too. You check it and press Post. Add-on version ${esc(EXT())}.</p>`
    : DESKTOP ? `<h3>Auto-fill listings on this computer</h3><p class="why" style="margin-top:2px">A free Chrome add-on fills in eBay, Facebook Marketplace, Craigslist and Reverb for you, photos included. Install it once, about 2 minutes:</p>
      <ol class="wsteps"><li><a class="btn small yel" href="liquidate-autofill.zip" download>Download the add-on</a></li><li>Right-click the downloaded file and pick <b>Extract All</b>.</li><li>In Chrome, open <code>chrome://extensions</code> and turn on <b>Developer mode</b> (top right).</li><li>Click <b>Load unpacked</b> and pick the extracted <b>liquidate-autofill</b> folder.</li><li>Come back here and reload this page.</li></ol>`
    : `<h3>Auto-fill listings on your computer</h3><p class="why" style="margin-top:2px">Phones don't let any app type into other sites, but Chrome on a computer does. Open LiquiDate in Chrome on your PC, sign in, and add the free auto-fill add-on from Setup. Shoot on your phone, then post from the PC: your items and photos sync.</p>`;
}

/* ---------- Selling-site sign-ins ----------
   One Sign in button per site opens that site's own sign-in page. You sign in there, once, in this browser.
   On a computer with the add-on, each site then reports back whether you're signed in and turns green.
   LiquiDate never sees or keeps your passwords. Where to sign in comes from autofill-rules.json, so it updates with the app. */
const SIGN_SITES = ["ebay", "facebook", "reverb", "craigslist"];
let siteAcct = {};
const signInfo = k => fillRules?.sites?.[k]?.account || {};
function renderSign(){
  const b = $("signBox"); if (!b) return;
  const my = Array.isArray(A.sites) && A.sites.length ? A.sites : SITEK, ext = !!EXT();
  const list = SIGN_SITES.filter(k => my.includes(k));
  if (!list.length) { b.hidden = true; return; } b.hidden = false;
  const n = k => signInfo(k).name || SITES[k]?.n || k;
  const ins = list.filter(k => siteAcct[k]?.in).length;
  const row = k => {
    const a = signInfo(k), s = siteAcct[k], opt = a.optional;
    const tag = !ext ? "" : s?.in ? `<span class="tg ok">Signed in</span>` : s && !s.in ? `<span class="tg warn">Not signed in</span>` : `<span class="tg">Not checked yet</span>`;
    const btn = s?.in ? (a.sell ? `<a class="btn small" href="${esc(a.sell)}" target="_blank" rel="noopener">Open</a>` : "")
      : a.login ? `<a class="btn small${opt ? "" : " yel"}" data-signin="${k}" href="${esc(a.login)}" target="_blank" rel="noopener">Sign in</a>` : "";
    return `<div class="signrow" data-site="${k}" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid var(--line,#3332)">
      <span><b>${esc(n(k))}</b>${opt ? ` <small class="why">optional, posting works without it</small>` : ""}<br>${tag}</span>${btn}</div>`;
  };
  b.innerHTML = `<h3>Sign in to your selling sites${ext && ins === list.length ? ` <span class="tg ok">All set</span>` : ""}</h3>
    <p class="why" style="margin-top:2px">${ext ? "Tap Sign in, sign in on the site, then come back here. Each site turns green once you're signed in, and stays signed in for auto-fill."
      : DESKTOP ? "Tap Sign in and sign in on each site once, in this Chrome. Add the auto-fill add-on above and this list shows which sites you're signed in to."
      : "Tap Sign in and sign in on each site once in this browser, or in the site's app."} LiquiDate never sees your passwords.</p>
    ${list.map(row).join("")}`;
}
$("signBox")?.addEventListener("click", e => { const a = e.target.closest("[data-signin]"); if (a && EXT()) toast(`Sign in on ${signInfo(a.dataset.signin).name || "the site"}, then come back. It turns green here by itself.`); });
window.addEventListener("message", async e => {
  if (e.source !== window || e.origin !== location.origin) return;
  const d = e.data; if (!d || d.source !== "liq-ext" || d.type !== "accounts" || !d.accounts || typeof d.accounts !== "object") return;
  const a = {}; for (const k of SIGN_SITES) { const x = d.accounts[k]; if (x && typeof x === "object") a[k] = {in: !!x.in, at: Number(x.at) || 0}; }
  siteAcct = a;
  // signed in on a site counts as that site's setup step done
  const fresh = SIGN_SITES.filter(k => a[k]?.in && !setup[k]);
  if (fresh.length) { for (const k of fresh) setup[k] = true; await saveSetup(); renderSetup(); } else renderSign();
});
const askAccounts = () => { if (EXT()) window.postMessage({source: "liquidate", type: "accounts?"}, location.origin); };
loadRules().then(() => { renderSign(); askAccounts(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) askAccounts(); });

/* ---------- Reverb: make the draft listing straight from the phone ----------
   Reverb has an API anyone can use with their own personal token. The token stays on this phone only
   (never synced, cleared by "Erase this phone's copy"). Reverb fetches the photos itself from short-lived
   links to your own photo backup. The listing is saved as a draft: you add shipping and publish on Reverb. */
const RVAPI = "https://api.reverb.com/api";
const RVTOK = () => { try { return localStorage.getItem("liq-reverb") || ""; } catch { return ""; } };
const rvHead = () => ({"Content-Type": "application/hal+json", "Accept": "application/hal+json", "Accept-Version": "3.0", "Authorization": "Bearer " + RVTOK()});
function rvGuess(it){
  const w = String(it.title || "").replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean);
  return {make: it.ins?.brand || w[0] || "", model: it.ins?.model || w.slice(1, 4).join(" ")};
}
function reverbAsk(){
  if (!cur) return; const g = rvGuess(cur);
  ask(`<h2 style="margin-top:0">Send to Reverb</h2><p class="why">Reverb needs the brand and model. Check them, then send. It's saved on Reverb as a draft, with ${photosOf(cur).length || "no"} photo${photosOf(cur).length === 1 ? "" : "s"}.</p>
    <label class="f" for="rvMake">Brand</label><input type="text" id="rvMake" value="${esc(g.make)}">
    <label class="f" for="rvModel">Model</label><input type="text" id="rvModel" value="${esc(g.model)}">
    <div class="werr" id="rvErr" role="alert" hidden></div>
    <div class="chips"><button id="mNo">Cancel</button><button class="go" id="rvGo" style="width:auto">Send to Reverb</button></div>`);
  $("rvGo").onclick = async () => {
    const make = $("rvMake").value.trim(), model = $("rvModel").value.trim(), err = $("rvErr");
    if (!make || !model) { err.hidden = false; err.textContent = "Fill in both the brand and the model."; return; }
    $("rvGo").disabled = true; $("rvGo").textContent = "Sending…"; err.hidden = true;
    try {
      cur = {...cur, ins: {...(cur.ins || {}), brand: make, model}}; $("insBrand").value = make; $("insModel").value = model;   // the editor's own boxes, so an autosave keeps them
      const r = await sendReverb(cur, make, model);
      cur = {...cur, reverbDraft: {id: r.id, url: r.url, at: Date.now()}}; await save(cur);
      $("modal").hidden = true; openEditor(cur);
      toast(`Draft saved on Reverb${r.photos ? ` with ${r.photos} photo${r.photos === 1 ? "" : "s"}` : ""}. Open it to add shipping and publish, then tap Posted it.`);
    } catch (e) { err.hidden = false; err.innerHTML = esc(e.message || "Reverb didn't take it.") + (e.detail ? `<small>${esc(e.detail)}</small>` : ""); $("rvGo").disabled = false; $("rvGo").textContent = "Try again"; }
  };
}
let rvConds = null;
async function sendReverb(it, make, model){
  const t = listingText(it, "reverb");
  if (!rvConds) { try { const j = await (await fetch(RVAPI + "/listing_conditions", {headers: {"Accept": "application/hal+json", "Accept-Version": "3.0"}})).json(); rvConds = j.conditions || []; } catch { rvConds = []; } }
  const cond = rvConds.find(c => (c.display_name || "").toLowerCase() === (t.cond || "").toLowerCase());
  // Photos: Reverb downloads them from links to your backup, so back up any that aren't yet.
  const photos = [];
  if (assets) for (const p of photosOf(it).slice(0, 12)) {
    try { let aid = p.aid; const b = p.blob; if (!aid && b) { aid = (await assets.upload(b)).id; if (!p.aid && p.blob === b) { p.aid = aid; await putPhoto(p); } } if (aid) photos.push(await assets.link(aid)); } catch {}   // a photo cleaned meanwhile still goes, just as it was
  }

  const esc2 = x => String(x).replace(/[&<>]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[c]);
  const body = {make, model, title: t.title, description: t.body.split(/\n{2,}/).map(par => `<p>${esc2(par).replace(/\n/g, "<br>")}</p>`).join(""),
    price: {amount: (Math.round(t.price || 0)).toFixed(2), currency: "USD"}, offers_enabled: true, photos, ...(cond ? {condition: {uuid: cond.uuid}} : {})};
  let r;
  try { r = await fetch(RVAPI + "/listings", {method: "POST", headers: rvHead(), body: JSON.stringify(body)}); }
  catch { throw {message: navigator.onLine ? "Couldn't reach Reverb. Try again in a minute." : "You're offline. Try again when you have signal."}; }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 403) throw {message: "Reverb didn't accept your token. Make a new one in Setup with write_listings ticked."};
  if (!r.ok) throw {message: "Reverb didn't save it.", detail: Object.entries(j.errors || {}).map(([k, v]) => `${k}: ${[].concat(v).join(", ")}`).join("; ") || j.message || `Error ${r.status}`};
  const L = j.listing || j, id = L.id || "";
  return {id, url: L._links?.edit?.href || L._links?.web?.href || (id ? `https://reverb.com/item/${id}` : "https://reverb.com/my/selling/listings?state=draft"), photos: photos.length};
}
function renderRv(){
  const b = $("rvBox"); if (!b) return; const on = !!RVTOK();
  b.innerHTML = on ? `<h3>Reverb from your phone <span class="tg ok">On</span></h3><p class="why" style="margin-top:2px">Items for Reverb get a <b>Send to Reverb</b> button. It makes the draft on Reverb with the photos, ready to publish.</p><div class="chips"><button class="small" id="rvOff">Disconnect Reverb</button></div>`
    : `<h3>Send drafts to Reverb from your phone</h3><p class="why" style="margin-top:2px">Optional. One tap makes the Reverb listing for you, photos included, saved as a draft.</p>
      <ol class="wsteps"><li><a class="btn small" href="https://reverb.com/my/api_settings" target="_blank" rel="noopener">Open Reverb API settings</a> (My Profile, then API &amp; Integrations).</li><li>Tap <b>Generate New Token</b>, name it LiquiDate, tick <b>read_listings</b> and <b>write_listings</b>.</li><li>Copy the token and paste it here. It stays on this phone.</li></ol>
      <input type="password" id="rvTok" placeholder="Paste your Reverb token" autocomplete="off"><div class="chips"><button class="small yel" id="rvSave">Connect Reverb</button></div>`;
}
$("rvBox")?.addEventListener("click", async e => {
  if (e.target.id === "rvOff") { try { localStorage.removeItem("liq-reverb"); } catch {} renderRv(); toast("Reverb disconnected on this phone."); }
  if (e.target.id === "rvSave") {
    const tok = $("rvTok").value.trim(); if (!/^[A-Za-z0-9._-]{20,200}$/.test(tok)) { toast("That doesn't look like a Reverb token. Copy the whole thing."); return; }
    e.target.disabled = true; e.target.textContent = "Checking…";
    try { const r = await fetch(RVAPI + "/my/account", {headers: {...rvHead(), Authorization: "Bearer " + tok}}); if (r.status === 401 || r.status === 403) { toast("Reverb didn't accept that token."); e.target.disabled = false; e.target.textContent = "Connect Reverb"; return; } } catch {}
    try { localStorage.setItem("liq-reverb", tok); } catch {} renderRv(); if (cur) renderPosts(); toast("Reverb connected. Reverb items now have a Send to Reverb button.");
  }
});

// Post to all: one site after another. Each tap copies that site's version and opens its sell page;
// coming back, one tap marks it posted and moves on to the next.
const allTodo = it => siteOrder(it).slice(0, 3).filter(k => !it.posted?.[k]);
let pa = null;
async function markPosted(k){ cur = {...cur, posted: {...cur.posted, [k]: Date.now()}, status: ["free","pending"].includes(cur.status) ? cur.status : "posted", listedAt: cur.listedAt || Date.now()}; await save(cur); }
function postAll(){ if (!cur) return; const list = allTodo(cur); if (!list.length) { toast("Already posted on your sites."); return; } pa = {id: cur.id, list, i: 0, opened: false}; paDraw(); }
function paDraw(){
  if (!pa || !cur || cur.id !== pa.id) { pa = null; return; }
  const k = pa.list[pa.i], s = SITES[k], nx = pa.list[pa.i + 1], dots = pa.list.map((x, j) => `<i class="${j < pa.i ? "ok" : j === pa.i ? "now" : ""}"></i>`).join("");
  $("modalBody").innerHTML = `<div class="gdots" style="margin:0 0 8px">${dots}</div><h2 style="margin:0 0 4px">${pa.opened ? `Posted on ${esc(s.name)}?` : `${pa.i + 1} of ${pa.list.length}: ${esc(s.name)}`}</h2>
    <p class="why" style="margin:0 0 12px">${EXT() ? (pa.opened ? "The add-on filled it in, photos too. Check it and post. Then come back here." : `The ${esc(s.short || s.name)} form fills in by itself, photos too. Check it, post it.`) : pa.opened ? "Paste the listing there, add photos and post. Then come back here." : `The ${esc(s.short || s.name)} listing gets copied. Paste it, add photos, post.`}</p>
    ${pa.opened ? (nx ? `<a class="btn go" id="paNext" href="${SITES[nx].url}" target="_blank" rel="noopener">Yes. Next: ${esc(SITES[nx].short || SITES[nx].name)} ›</a>` : `<button class="go" id="paDone">Yes, all done</button>`)
      : `<a class="btn go" id="paOpen" href="${s.url}" target="_blank" rel="noopener">Copy and open ${esc(s.short || s.name)} ›</a>`}
    ${pa.opened && !EXT() ? `<p class="why" style="margin:10px 0 4px">Copy one box at a time:</p><div class="chips" id="paCopy"><button class="small" data-pc="title">Title</button><button class="small" data-pc="price">Price</button><button class="small" data-pc="body">Description</button>${photosOf(cur).length ? `<button class="small" data-pc="photos">Save photos</button>` : ""}</div>` : ""}
    <div class="chips"><button class="small" id="paSkip">${pa.opened ? "Not posted, skip it" : "Skip " + esc(s.short || s.name)}</button><button class="small" id="mNo">Stop</button></div>`;
  $("modal").hidden = false;
  $("mNo").onclick = () => { $("modal").hidden = true; pa = null; openEditor(cur); };
}
$("modalBody").addEventListener("click", async e => {
  if (!pa || !cur) return;
  const pc = e.target.closest("[data-pc]");
  if (pc) { const x = listingText(cur, pa.list[pa.i]), w = pc.dataset.pc;
    if (w === "photos") { const files = photosOf(cur).filter(p => p.blob).map((p, i) => new File([p.blob], `photo-${i + 1}.jpg`, {type: "image/jpeg"}));
      if (navigator.canShare?.({files})) { try { await navigator.share({files}); } catch {} } else toast("Use Save photos on the item, then add them from your gallery."); return; }
    const ok = await copy(w === "price" ? String(Math.round(x.price || 0)) : x[w]);
    pc.parentElement.querySelectorAll("[data-pc]").forEach(b => b.classList.remove("yel")); if (ok) pc.classList.add("yel");
    toast(ok ? `${{title: "Title", price: "Price", body: "Description"}[w]} copied. Paste it in.` : "Couldn't copy. Long-press the field instead."); return; }
  const t = e.target.closest("#paOpen, #paNext, #paDone, #paSkip"); if (!t) return;
  const k = pa.list[pa.i], cp = t.id === "paNext" ? copy(listingText(cur, pa.list[pa.i + 1]).all) : null;   // copy first, while the tap still counts
  if (t.id === "paOpen" || t.id === "paNext") sendFill(cur);
  if (t.id === "paOpen") { lastSite = k; const ok = await copy(listingText(cur, k).all); pa.opened = true; paDraw(); if (!ok) toast("Couldn't copy. Use Copy title and description on the item."); return; }
  if (t.id === "paSkip" && !pa.opened) { pa.i++; }
  else { if (t.id !== "paSkip") await markPosted(k); pa.i++; }
  if (pa.i >= pa.list.length) { $("modal").hidden = true; const n = Object.keys(cur.posted || {}).length; pa = null; openEditor(cur); toast(n ? `Listed on ${n} site${n === 1 ? "" : "s"}. Take them all down when it sells.` : "Nothing posted."); return; }
  if (t.id === "paNext") { lastSite = pa.list[pa.i]; const ok = await cp; pa.opened = true; paDraw(); if (!ok) toast("Couldn't copy. Use Copy title and description on the item."); return; }
  pa.opened = false; paDraw();
});

$("why").addEventListener("click", async e => {
  if (!cur) return; flush();
  if (e.target.id === "lvAI") { if (!sample) { toast("AI isn't connected yet. Connect it in Setup."); return; } $("rewrite").click(); return; }
  if (e.target.id === "lvSplit") { const so = cur.standouts || []; cur = {...cur, multi: [{label: cleanLabel(cur.title) || "The rest of the lot", price: cur.price}, ...so.map(x => ({label: x.label, price: x.price}))], multiDone: false}; await save(cur); openEditor(cur); $("multiBox").scrollIntoView({behavior: "smooth", block: "center"}); return; }
  const b = e.target.closest("[data-lv]"); if (!b) return;
  if (b.dataset.lv === "free") { await decide([cur.id], "free"); openEditor(items.find(x => x.id === cur.id) || cur); return; }
  if (cur.status === "inv") await decide([cur.id], "sell");
  const id = cur.id; closeEditor(); showView("vPile"); setTab("draft"); bundling = true; picked = new Set([id]); render(); toast("Tap the other cheap things to bundle with it, then Bundle.");
});

/* other platforms */
function renderOthers(){
  let o = (cur.other || []).filter(x => OTHER[x.key]);
  if (cur.status === "free") o = o.filter(x => OTHER[x.key].give);
  if (cur.status === "free" && !o.length) o = [...["buynothing", "habitat", "goodwill"].map(key => ({key, why: OTHER[key].tip, price: 0, gain: ""}))];
  const box = $("others"), giving = o.some(x => OTHER[x.key].give);
  box.hidden = !o.length || ["sold","gone"].includes(cur.status);
  const free = cur.status === "free";
  box.innerHTML = (free ? `<h3 style="margin-top:18px">Give it away or donate</h3>` : `<details class="more" style="margin-top:12px"><summary>Other places to sell (${o.length})</summary>`) + o.map(x => { const P = OTHER[x.key], added = extras[x.key] ? true : undefined;
    return `<div class="oth"><b>${esc(P.n)}</b>${x.gain ? `<span class="gain">${esc(x.gain)}</span>` : ""}${x.price ? ` <span class="why">· about ${money(x.price)}</span>` : ""}<p class="why">${esc(x.why || P.tip || "")}</p>
      <div class="chips"><a class="btn small" href="${P.u}" target="_blank" rel="noopener">${P.give || x.key === "officebuyers" ? (P.u.includes("/maps/") ? "Find nearby" : "How it works") : "Set up account"}</a>${P.give ? "" : added !== undefined ? `<span class="done">In your setup ✓</span>` : `<button class="small yel" data-addp="${x.key}">Add to my setup</button>`}${P.give ? "" : `<button class="small" data-copyl="1">Copy listing</button>`}</div></div>`; }).join("") + (giving ? `<p class="note">Tax tip: ask for a donation receipt and keep this item's photos. Donations only lower your taxes if you itemize deductions. Value used items at thrift-store prices, and if your donated goods total over $500 in a year, the IRS wants Form 8283.</p>` : "") + (free ? "" : "</details>");
}
$("others").addEventListener("click", async e => {
  const a = e.target.closest("[data-addp]"), c = e.target.closest("[data-copyl]");
  if (a) { setup["x_" + a.dataset.addp] = false; extras[a.dataset.addp] = true; await saveSetup(); renderSetup(); renderOthers(); toast(`${OTHER[a.dataset.addp].n} added to Setup.`); }
  if (c) { flush(); toast(await copy(listingText(cur, cur.site).all) ? "Listing copied. Paste it on the new site." : "Couldn't copy."); }
});

/* delete an item: its photos go too (this phone and the backup). "Delete and reshoot" opens the camera on a fresh item with the same shot list. */
function delAsk(){
  const it = cur; if (!it) return;
  const n = Math.max(photosOf(it).length, (it.pics || []).length);
  const live = ["sold","gone"].includes(it.status) ? [] : Object.keys(it.posted || {}).map(k => SITES[k]?.short || SITES[k]?.name || k);
  ask(`<h2 style="margin-top:0">Delete this item?</h2><p><b>${esc(it.title || "This item")}</b></p><p class="why">${n ? `Its ${n === 1 ? "photo" : n + " photos"} will be deleted too. ` : ""}This can't be undone.</p>${live.length ? `<p class="why">⚠️ It's still posted on ${esc(live.join(", "))}. Take ${live.length === 1 ? "that listing" : "those listings"} down too.</p>` : ""}<div class="chips"><button id="mNo">Keep it</button><button class="small" id="mDel" style="background:var(--alert);color:#fff">Delete</button><button class="go" id="mYes" style="width:auto">Delete and reshoot</button></div>`, () => delItem(it, true));
  $("mDel").onclick = () => { $("modal").hidden = true; delItem(it, false); };
}
async function delItem(it, reshoot){
  closeEditor();
  if (reshoot) {
    showView("vShoot");
    if (trayCount(curN) && !meta[curN]?.sorting) { const was = curN; curN = nextN(); queueWrite(was); }   // photos of another item stay with that item
    const m = (meta[curN] ||= {}); m.cat = it.shotCat || curCat; if (it.ins?.room) m.room = it.ins.room; if (it.ins?.spot) m.spot = it.ins.spot;
    saveMeta(); renderShot();
    $("cam").click();   // must run in the tap itself, before any await, or the phone blocks the camera
  }
  await remove(it.id);
  toast(reshoot ? "Deleted. Shoot it again from the top." : "Deleted.");
}

/* ---------- item screen as a menu: one row per part, tap to open it, Back returns. "Show all options" turns it off. ---------- */
const PG = {price: ["💲", "Price and how fast it sells"], photos: ["📷", "Photos"], desc: ["📝", "Description"], post: ["🚀", "Post it"], ins: ["📍", "Where it is, cost and insurance"], notes: ["🔎", "Notes and market price"], deliv: ["🚚", "Delivery, site and condition"], logi: ["📦", "Shipping, fees and pickup"], replies: ["💬", "Quick replies to buyers"]};
function pgSum(k){
  const it = cur || {}, n = Math.max(photosOf(it).length, (it.pics || []).length), on = Object.keys(it.posted || {}).length;
  return {price: ($("range")?.textContent || "").trim() ? `${$("range").textContent.trim()}. Quick sale or more money` : "Quick sale or more money: pick a price",
    photos: n ? `${n} photo${n === 1 ? "" : "s"}. Add more, turn, clean up, or delete and reshoot` : "Add photos",
    desc: (it.desc || "").trim().replace(/\s+/g, " ").slice(0, 90) || "Write what it is. The AI can fix it from your hints",
    post: on ? `Posted on ${on} site${on === 1 ? "" : "s"}. Copy the listing to post on more` : "Pick the sites and post it, or post later",
    ins: whereIs(it) || "Which room it's in, what you paid, insurance value",
    notes: (it.notes || []).length ? `${it.notes.length} note${it.notes.length === 1 ? "" : "s"}. Check what it sells for nearby` : "Add notes and check what it sells for nearby",
    deliv: [condLabel(it.cond || "Good"), it.ship === "local" ? "pickup only" : it.ship ? "can ship" : ""].filter(Boolean).join(", ") + ". Change how it's sold",
    logi: "What shipping costs, site fees, and where to meet",
    replies: "Ready-made answers to copy and send to buyers"}[k] || "";
}
const TIPS = {sell: "Write it up and post it on selling sites", keep: "Not selling it. Moves it to Keeping", inv: "Back to undecided", free: "Give it away or donate it", pending: "Someone's coming to buy it. Plan the pickup", posted: "The buyer bailed. Put it back up for sale", sold: "Write down what it sold for", gone: "Someone picked it up. All done", draft: "Put it back up for sale",
  del: "Removes it and its photos for good", delRe: "Removes it, then opens the camera to start over", splitBtn: "One photo of several things? Make each its own item", splitBtn2: "One photo of several things? Make each its own item", wanted: "Find people who posted that they want one", payQr: "A code the buyer scans to pay you", tagQr: "A price tag picture with a code", handoff: "Open this item on your computer or another phone", brighten: "Brighter, straighter photos", whiteBg: "Plain white background on the first photo", hintGo: "The AI rewrites the listing with what you typed"};
const tipHtml = t => t ? `<span class="tip"><span>${esc(t)}</span></span>` : "";
function addTips(root){
  if (foldOpen() || !root) return;
  for (const b of root.querySelectorAll("button")) { if (b.querySelector(".tip")) continue; const t = TIPS[b.dataset.s] || TIPS[b.id]; if (t) b.insertAdjacentHTML("beforeend", tipHtml(t)); }
  runTips(root);
}
// a tip longer than its button scrolls slowly back and forth instead of being cut off
function runTips(root){ requestAnimationFrame(() => { for (const t of root.querySelectorAll(".tip")) { const s = t.firstElementChild, over = s.scrollWidth - t.clientWidth; t.classList.toggle("run", over > 2); if (over > 2) { t.style.setProperty("--x", -over + "px"); t.style.setProperty("--d", Math.max(6, over / 18 + 4).toFixed(1) + "s"); } } }); }
function renderMenu(){
  const ed = $("editor"), on = !foldOpen() && !!cur; ed.classList.toggle("menu", on);
  if (!on) { undrill(true); $("edMenu").innerHTML = ""; return; }
  $("edMenu").innerHTML = [...ed.querySelectorAll(".pg")].filter(p => !p.hidden && PG[p.dataset.pg]).map(p => { const k = p.dataset.pg, [i, t] = PG[k]; const ph = k === "photos" && (photosOf(cur)[0]?.u || photosOf(cur)[0]?.thumb || cur.thumb); return `<button class="mrow" data-pg="${k}"><span class="mi" aria-hidden="true">${ph ? `<img alt="" src="${esc(ph)}">` : i}</span><span class="mt"><b>${esc(t)}</b>${tipHtml(pgSum(k))}</span><span class="mc" aria-hidden="true">›</span></button>`; }).join("");
  runTips($("edMenu")); addTips(ed.querySelector(".in"));
}
function drill(k){
  const ed = $("editor"), p = ed.querySelector(`.pg[data-pg="${k}"]`); if (!p) return;
  for (const x of ed.querySelectorAll(".pg")) x.classList.toggle("on", x === p);
  if (p.tagName === "DETAILS") p.open = true;
  $("pgHead").innerHTML = `<span aria-hidden="true">${PG[k][0]}</span> ${esc(PG[k][1])}`;
  ed.classList.add("drill"); ed.scrollTop = 0;
  runTips(p);
}
function undrill(quiet){
  const ed = $("editor"); if (!ed.classList.contains("drill")) return false;
  ed.classList.remove("drill"); for (const x of ed.querySelectorAll(".pg.on")) x.classList.remove("on");
  if (!quiet) { renderMenu(); ed.scrollTop = 0; }
  return true;
}
$("edMenu").addEventListener("click", e => { const b = e.target.closest("[data-pg]"); if (b) { flush(); drill(b.dataset.pg); } });

/* save photos */
function renderSave(){
  if (!cur) return;
  const ph = photosOf(cur);
  const own = !cur._fam || ROLE === "owner";
  $("delRe").hidden = !own || ["sold","gone"].includes(cur.status);
  $("edPics").innerHTML = ph.map(p => `<figure><img alt="" src="${esc(p.u || p.thumb || "")}">${own ? `<button class="small rotph" data-rotph="${esc(p.id)}" aria-label="Turn this photo">↻</button>` : ""}${own && ph.length > 1 ? `<button class="small" data-rmph="${esc(p.id)}" aria-label="Remove this photo">✕</button>` : ""}</figure>`).join("") || (cur.thumb ? `<figure><img alt="" src="${esc(cur.thumb)}"></figure>` : "");
  $("savePh").hidden = !ph.length || ["sold","gone"].includes(cur.status);
  $("savePh").textContent = ph.length === 1 ? "Save the photo to my phone" : `Save ${ph.length} photos to my phone`;
}
/* ---------- several items in one photo ---------- */
function renderMulti(){
  const b = $("multiBox"); if (!b || !cur) return;
  const m = cur.multi || [], show = m.length > 1 && !cur.multiDone && ["inv", "draft", "keep", "review", "changes"].includes(cur.status);
  b.hidden = !show; if (!show) return;
  b.innerHTML = `<b>These photos show ${m.length} separate items:</b> ${esc(m.map(x => x.label).join(", "))}. How do you want to sell them?
    <div class="chips" style="margin-top:8px"><button class="go small" data-split="each" style="width:auto">Choose: split or pair…</button><button class="small" data-split="bundle">Keep as one bundle</button><button class="small" data-split="both">Both: bundle and each</button><button class="small" data-split="ignore">Only the ${esc(m[0].label)}, the rest is background</button></div>`;
}
// Pick out each separate item in a photo set, with a box around each for cropping. count: what the seller says, when they set it.
async function findItems(all, count = 0){
  const ph = aiPick(all);
  if (!ph.length) throw {code: "no_photos", message: "This item's photos aren't on this phone yet."};
  const r = await Promise.race([new Promise((_, rej) => setTimeout(() => rej({code: "timeout"}), 80000)), sample.json(`${count > 1 ? `The seller says there are exactly ${count} separate items for sale in these photos. Return exactly ${count} entries. ` : ""}List every separate item for sale visible in these photos (for example each DVD, game, book, pedal or tool), one entry per physical item. Count carefully: two similar pedals side by side are TWO items, even if they look alike. Names describe only the item itself, never the table, floor or background. Accessories that belong to an item (power supply, AC adapter, cables, case, remote) are NOT separate items; leave them out. Foam pads, boxes, stands, mats and packaging under or around an item are NOT items either. Look closely before counting: a box with a picture of a pedal on it is packaging, not a second pedal. READ THE PRINTED NAME ON EACH ITEM FIRST and use it exactly (brand and model as printed, e.g. "MXR Sugar Drive", "Solar CHUG"); never guess a model from colour or shape when a name is printed on it, even sideways or upside down. Small and boutique makers count: name the maker (e.g. Solar Guitars, JHS, EarthQuaker, Walrus Audio). Read titles from spines and covers too; if a name can't be read, describe it briefly ("Unreadable DVD, blue spine"). Photos are numbered 1 to ${Math.min(ph.length, imgMax)} in the order attached. For each item also give where it is, so it can be cropped: "photo" (which photo shows it best) and "box" [ymin, xmin, ymax, xmax] scaled 0 to 1000 around the WHOLE item (all of it, not the table next to it), and "rot": how many degrees to turn the cropped item clockwise (0, 90, 180 or 270) so its printed name reads upright. Reply with only JSON {"items":[{"label":"short name with format, e.g. 'The Matrix (DVD)'","photo":1,"box":[0,0,1000,1000],"rot":0}]}. Up to 20 items.`, {images: imgLimit ? ph.map(p => p.blob) : undefined, cache: false})]);
  return (r?.items || []).map(x => ({label: cleanLabel(String(x?.label || "").trim()), photo: all.indexOf(ph[Math.min(ph.length, Math.max(1, Number(x?.photo) || 1)) - 1]) + 1 || 1, box: Array.isArray(x?.box) && x.box.length === 4 && x.box.every(n => Number.isFinite(Number(n))) ? x.box.map(Number) : null, rot: [90, 180, 270].includes(Number(x?.rot)) ? Number(x.rot) : 0})).filter(x => x.label).slice(0, 20);
}
// "Pedal on wooden table" -> "Pedal": the table is not for sale.
const cleanLabel = t => String(t || "").replace(/\s+(?:sitting |resting |laid out |lying )?(?:on|atop|against|in front of)\s+(?:a |an |the )?(?:[a-z-]+ ){0,2}(?:table|floor|desk|counter|countertop|carpet|rug|bed|shelf|surface|background|wall|blanket|couch|tabletop)\b.*$/i, "").trim();
function splitAsk(){
  const it = cur, start = (it.multi || []).map(x => x.label);
  ask(`<h2 style="margin-top:0">Split into separate items</h2>
    <p class="why" id="splitNote">Looking at the photos…</p>
    <div id="splitRows" class="srows"></div>
    <div class="chips" style="margin:6px 0"><button class="small" id="splitAdd">+ Add a line</button><button class="small" id="splitFind">Look at the photos again</button></div>
    <p class="note" style="margin:0">Unticked items get their own listing. Tick <b>Bundle</b> on 2 or more to sell those together as one lot.</p>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="splitKeep"> Also keep the original as one lot of everything</label>
    <div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto">Split</button></div>`, () => {});
  const rowH = (x = "", bundle = false) => { const label = typeof x === "string" ? x : x.label, loc = typeof x === "object" && x.box ? ` data-loc="${esc(JSON.stringify({photo: x.photo, box: x.box}))}"` : ""; return `<div class="srow"${loc}><input type="text" value="${esc(label)}" aria-label="Item name" placeholder="Item name"><label class="chk"><input type="checkbox" class="sb"${bundle ? " checked" : ""}> Bundle</label><button class="small" data-bx aria-label="Draw a box around this item">${loc ? "Box ✓" : "Box"}</button><button class="small" data-rm aria-label="Remove this line">✕</button></div>`; };
  const rows = $("splitRows"), setRows = L => { rows.innerHTML = L.map(l => rowH(l)).join(""); upd(); };
  const upd = () => { const n = rows.querySelectorAll(".srow").length, b = rows.querySelectorAll(".sb:checked").length; $("mYes").textContent = !n ? "Split" : b >= 2 ? `Split: ${n - b} on their own + 1 bundle of ${b}` : `Split into ${n} listings`; };
  rows.addEventListener("click", e => { if (e.target.closest("[data-rm]")) { e.target.closest(".srow").remove(); upd(); } const bx = e.target.closest("[data-bx]"); if (bx) boxPick(bx.closest(".srow")); });
  // Draw a box by hand: drag over the photo around one item. Saved as 0-1000 coords like the AI's boxes.
  const boxPick = row => {
    const ph = photosOf(it); if (!ph.length) { toast("This item's photos aren't on this phone."); return; }
    let pi = 0, box = null; try { const l = JSON.parse(row.dataset.loc || "null"); if (l) { pi = (l.photo || 1) - 1; box = l.box; } } catch {}
    $("boxPick")?.remove();
    row.insertAdjacentHTML("afterend", `<div id="boxPick" class="boxpick"><p class="why" style="margin:0 0 6px">Drag a box around <b>${esc(row.querySelector("input").value || "this item")}</b>.</p><div class="bpwrap"><img alt="Photo" draggable="false"><i class="bpr" hidden></i></div><div class="chips">${ph.length > 1 ? `<button class="small" id="bpPrev">‹ Photo</button><button class="small" id="bpNext">Photo ›</button>` : ""}<button class="go small" id="bpOk" style="width:auto">Use this box</button><button class="small" id="bpX">Cancel</button></div></div>`);
    const w = $("boxPick"), img = w.querySelector("img"), r = w.querySelector(".bpr");
    const show = () => { img.src = ph[pi].url || ph[pi].thumb; r.hidden = !box; if (box) Object.assign(r.style, {top: box[0] / 10 + "%", left: box[1] / 10 + "%", height: (box[2] - box[0]) / 10 + "%", width: (box[3] - box[1]) / 10 + "%"}); };
    show();
    let st = null; const at = e => { const b = img.getBoundingClientRect(); return [Math.min(1000, Math.max(0, (e.clientY - b.top) / b.height * 1000)), Math.min(1000, Math.max(0, (e.clientX - b.left) / b.width * 1000))]; };
    img.parentElement.addEventListener("pointerdown", e => { e.preventDefault(); st = at(e); img.parentElement.setPointerCapture?.(e.pointerId); box = [st[0], st[1], st[0], st[1]]; show(); });
    img.parentElement.addEventListener("pointermove", e => { if (!st) return; const p = at(e); box = [Math.min(st[0], p[0]), Math.min(st[1], p[1]), Math.max(st[0], p[0]), Math.max(st[1], p[1])].map(Math.round); show(); });
    img.parentElement.addEventListener("pointerup", () => { st = null; });
    w.addEventListener("click", e => {
      if (e.target.id === "bpPrev" || e.target.id === "bpNext") { pi = (pi + (e.target.id === "bpNext" ? 1 : ph.length - 1)) % ph.length; box = null; show(); }
      if (e.target.id === "bpX") w.remove();
      if (e.target.id === "bpOk") { if (!box || box[2] - box[0] < 20 || box[3] - box[1] < 20) { toast("Drag across the item to draw a box first."); return; } row.dataset.loc = JSON.stringify({photo: pi + 1, box}); row.querySelector("[data-bx]").textContent = "Box ✓"; w.remove(); toast("Box saved. That item gets its own cropped photo."); }
    });
  };
  rows.addEventListener("change", upd);
  $("splitAdd").onclick = () => { rows.insertAdjacentHTML("beforeend", rowH()); rows.lastElementChild.querySelector("input").focus(); upd(); };
  const find = async () => {
    if (!sample) { $("splitNote").textContent = "AI is off. Add the items yourself."; if (!rows.children.length) $("splitAdd").click(); return; }
    const b = $("splitFind"); b.disabled = true;
    const t0 = Date.now(), tick = () => { const n = $("splitNote"); if (!n) return clearInterval(tk); const sec = Math.round((Date.now() - t0) / 1000); n.innerHTML = `<span class="dot" style="display:inline-block;vertical-align:middle;margin-right:8px"></span>Looking at the photos… ${sec}s${sec > 15 ? " (can take up to a minute)" : ""}`; };
    const tk = setInterval(tick, 1000); tick();
    try {
      const items2 = await findItems(photosOf(it));
      const L = items2.map(x => x.label);
      if (!$("splitRows")) return;
      if (L.length) { setRows(items2); $("splitNote").textContent = `Found ${L.length}. Fix any names, untick or remove what you don't want, tick Bundle to pair items.`; }
      else { $("splitNote").textContent = "Couldn't pick out separate items. Add them below."; if (!rows.children.length) $("splitAdd").click(); }
    } catch (e) { clearInterval(tk); reportErr(e?.message || e?.code || e); if ($("splitNote")) $("splitNote").textContent = (e?.code === "timeout" ? "The AI took too long. Tap Look at the photos again, or add the items below." : e?.code === "no_photos" ? e.message + " Open Setup and tap Back up photos now on the phone that took them, or add the items below." : (errMsg(e) || "Couldn't check the photos.") + " You can add the items below."); if ($("splitRows") && !$("splitRows").children.length) $("splitAdd").click(); }
    if ($("splitFind")) b.disabled = false;
  };
  $("splitFind").onclick = find;
  if (start.length > 1) setRows(start);
  find();   // always look again, to get where each item sits in the photo for cropping
  $("mYes").onclick = () => {
    const R = [...rows.querySelectorAll(".srow")].map(r => { let loc = null; try { loc = r.dataset.loc ? JSON.parse(r.dataset.loc) : null; } catch {} return {label: r.querySelector("input[type=text]").value.trim(), bundle: r.querySelector(".sb").checked, ...(loc || {})}; }).filter(x => x.label).slice(0, 20);
    let own = R.filter(x => !x.bundle), bun = R.filter(x => x.bundle);
    if (bun.length === 1) { own = [...own, ...bun]; bun = []; }
    if (own.length + (bun.length ? 1 : 0) < 2 && !$("splitKeep").checked) { toast("Split needs at least 2 listings. Add a line or tick Bundle on fewer items."); return; }
    const keep = $("splitKeep").checked; $("modal").hidden = true;
    splitItem(it, own, keep ? "both" : "each", bun);
  };
}
// Turn a canvas by 90, 180 or 270 degrees clockwise.
function turnCanvas(c, deg){
  deg = ((deg % 360) + 360) % 360; if (!deg) return c;
  const o = document.createElement("canvas"), side = deg % 180 !== 0; o.width = side ? c.height : c.width; o.height = side ? c.width : c.height;
  const x = o.getContext("2d"); x.translate(o.width / 2, o.height / 2); x.rotate(deg * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o;
}
async function cropPhoto(p, box, rot = 0){
  const {im, u} = await loadImg(p.blob); URL.revokeObjectURL(u);
  const W = im.naturalWidth, H = im.naturalHeight;
  let [y0, x0, y1, x1] = box.map(n => Math.max(0, Math.min(1000, n)) / 1000);
  if (y1 <= y0 || x1 <= x0) return null;
  const padY = (y1 - y0) * .08, padX = (x1 - x0) * .08;
  y0 = Math.max(0, y0 - padY); x0 = Math.max(0, x0 - padX); y1 = Math.min(1, y1 + padY); x1 = Math.min(1, x1 + padX);
  const sw = Math.round((x1 - x0) * W), sh = Math.round((y1 - y0) * H); if (sw < 40 || sh < 40) return null;
  let c = document.createElement("canvas"); c.width = sw; c.height = sh; c.getContext("2d").drawImage(im, Math.round(x0 * W), Math.round(y0 * H), sw, sh, 0, 0, sw, sh);
  c = turnCanvas(c, rot); return canvasPhoto(c, {crop: true});
}
// A photo record (full, small and thumb) from a canvas.
async function canvasPhoto(c, extra = {}){
  const sw = c.width, sh = c.height;
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .88));
  const t = document.createElement("canvas"), sc = Math.min(1, 220 / Math.max(sw, sh)); t.width = Math.round(sw * sc); t.height = Math.round(sh * sc); t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
  const sm = document.createElement("canvas"), s2 = Math.min(1, 640 / Math.max(sw, sh)); sm.width = Math.round(sw * s2); sm.height = Math.round(sh * s2); sm.getContext("2d").drawImage(c, 0, 0, sm.width, sm.height);
  return {id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: 0, t: Date.now(), blob, small: await new Promise(r => sm.toBlob(r, "image/jpeg", .7)), thumb: t.toDataURL("image/jpeg", .6), ...extra};
}
async function splitItem(it, list, mode, bundle = []){
  if (!sample) { aiOff(); return 0; }
  const src = photosOf(it), made = [], jobs = [...list.map(x => ({x})), ...(bundle.length > 1 ? [{bundle}] : [])];
  for (const [i, job] of jobs.entries()) {
    const name = job.bundle ? `bundle of ${job.bundle.length}` : job.x.label;
    busy(`Writing listing ${i + 1} of ${jobs.length}: ${name}…`, {pct: (i + .3) / jobs.length * 100});
    try {
      const focus = job.bundle ? `SEVERAL ITEMS ARE IN THESE PHOTOS. Write ONE listing that sells ONLY these together as a single lot: ${job.bundle.map(b => `"${b.label}"`).join(", ")}. List each one in the description. Ignore any other items in the photos, and set "items_in_photos" to [].`
        : `SEVERAL ITEMS ARE IN THESE PHOTOS. Write the listing ONLY for this one: "${job.x.label}". Ignore the other items completely, and set "items_in_photos" to [].`;
      let crop = null;
      if (job.x?.box && src[(job.x.photo || 1) - 1]) { try { crop = await cropPhoto(src[(job.x.photo || 1) - 1], job.x.box, job.x.rot || 0); } catch {} }
      const price = `PRICE THIS ITEM ON ITS OWN: research recent sold prices for this exact item (its own make, model or title, and condition). Do NOT divide a price for the whole group.${crop ? " The FIRST photo is a close crop of this item; the others show the whole group." : ""}`;
      const notes = [focus, price, (it.notes || []).length ? `ITEM NOTES (facts, may cover several items): ${it.notes.join(", ")}` : "", condTxt(it.cond !== "Good" ? it.cond : ""), SHIPTXT[it.ship] || ""].filter(Boolean).join("\n");
      const shows = job.x?.photo ? src[job.x.photo - 1] : null, use = crop ? [crop, ...aiPick(src, shows ? [shows] : []).slice(0, imgMax - 1)] : aiPick(src, shows ? [shows] : []);
      let f = null;
      for (let t = 0; t < 3 && !f; t++) {   // busy or slow AI: wait and try again instead of dropping the item
        try { f = await draft(imgLimit ? use.map(p => p.blob) : [], notes); }
        catch (e) { if (t < 2 && ["rate_limited", "timeout", "upstream_error", "invalid_json"].includes(e?.code)) { busy(`The AI is busy. Trying ${name} again in a moment…`, {pct: (i + .5) / jobs.length * 100}); await new Promise(r => setTimeout(r, e?.code === "rate_limited" ? 20000 : 3000)); } else throw e; }
      }
      const n = {id: newId(), who: it.who || newWho(), status: "inv", posted: {}, created: Date.now(), thumb: crop ? crop.thumb : it.thumb, notes: job.bundle ? ["Bundle: " + job.bundle.map(b => b.label).join(", ")] : [], ...f, multi: [], splitFrom: it.id};
      n.ship = f.shippable ? "ship" : "local"; fixSite(n); n.ins = {...(n.ins || {}), room: it.ins?.room || "", spot: it.ins?.spot || ""};
      photoMem[n.id] = [];
      for (const p of crop ? [crop, ...src] : src) { const c = {...p, id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), itemId: n.id, aid: null}; await putPhoto(c); photoMem[n.id].push(withUrl(c)); }
      await save(n); made.push(n); job.done = true;
    } catch (e) { reportErr(`Split ${name}: ${e?.code || ""} ${e?.message || e}`); toast(errMsg(e) || `Couldn't write ${name}.`); if (STOP.includes(e?.code)) break; }
  }
  busy();
  if (!made.length) return 0;
  const left = jobs.filter(j => !j.done && j.x).map(j => j.x);
  if (left.length || jobs.some(j => !j.done)) {
    // never lose an item: keep the original, holding the ones still to do, so Split can finish them later
    const b = {...it, multi: left, multiDone: !left.length};
    await save(b); if (cur?.id === it.id) { cur = b; openEditor(cur); }
    setTab("inv"); toast(`${made.length} of ${jobs.length} listings added. ${left.length ? `Couldn't finish ${left.map(x => x.label).join(", ")}, so the original photo is kept. Open it and tap Split again for the rest.` : ""}`);
    return made.length;
  }
  if (mode === "each") { closeEditor(); await remove(it.id); }
  else { const b = {...it, multiDone: true, notes: [...new Set([...(it.notes || []), "Lot of everything"])]}; await save(b); if (cur?.id === it.id) { cur = b; renderMulti(); } }
  cloudSync?.();
  setTab("inv"); toast(`${made.length} listing${made.length === 1 ? "" : "s"} added to Undecided${mode === "both" ? ", and the original lot is kept" : ""}.`);
  return made.length;
}
async function addItemPhotos(e){
  const files = [...e.target.files].slice(0, 20); e.target.value = "";
  if (!files.length || !cur) return;
  const it = cur, list = photoMem[it.id] ||= []; let added = 0;
  for (const [i, f] of files.entries()) {
    busy(`Adding photos… ${i + 1} of ${files.length}`, {pct: (i + 1) / files.length * 100});
    try { const {im, u} = await loadImg(f); URL.revokeObjectURL(u);
      const p = {id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: 0, itemId: it.id, t: Date.now(), blob: await shrink(im, 1600, "blob", .86), small: await shrink(im, 640, "blob", .7), thumb: shrink(im, 220, "url", .6)};
      await putPhoto(p); list.push(withUrl(p)); added++; } catch {}
  }
  busy();
  if (!it.thumb && list[0]) { cur = {...cur, thumb: list[0].thumb}; await save(cur); }
  renderSave();
  toast(added ? `${added} photo${added === 1 ? "" : "s"} added. Tap Update price and description to refresh the listing with them.` : "Couldn't read that photo.");
  if (added) { $("dNotes").open = true; $("rewrite").classList.add("pulse"); setTimeout(() => $("rewrite").classList.remove("pulse"), 4000); cloudSync?.(); }
}
$("addPh").addEventListener("change", addItemPhotos);
$("delRe").onclick = () => { flush(); delAsk(); };
$("multiBox").addEventListener("click", async e => { const b = e.target.closest("[data-split]"); if (!b || !cur) return; flush();
  if (b.dataset.split === "bundle") { cur = {...cur, multiDone: true}; await save(cur); renderMulti(); toast("Kept as one bundle."); return; }
  if (b.dataset.split === "ignore") { const main = cur.multi[0].label; cur = {...cur, multiDone: true}; await save(cur); renderMulti(); $("hintIn").value = [$("hintIn").value.trim(), `only the ${main} is for sale, other things in the photo are background and not included`].filter(Boolean).join(", "); $("hintGo").click(); return; }
  if (b.dataset.split === "both") { splitItem(cur, cur.multi, "both"); return; }
  splitAsk(); });
$("splitBtn").onclick = () => { flush(); splitAsk(); };
$("addCam").addEventListener("change", addItemPhotos);
$("laterBox")?.addEventListener("change", async e => { if (e.target.id !== "laterCam" || !cur) return; const s = laterShots(cur.shotCat).find(x => !(cur.laterDone || []).includes(x[0])); await addItemPhotos(e); if (s && cur) { cur = {...cur, laterDone: [...(cur.laterDone || []), s[0]]}; await save(cur); openEditor(cur); toast(`${s[0]} added.`); } });
$("laterBox")?.addEventListener("click", async e => { if (!cur) return; if (e.target.id === "laterSkip") { cur = {...cur, laterSkip: true}; await save(cur); openEditor(cur); return; } const b = e.target.closest("[data-later]"); if (!b) return; cur = {...cur, laterDone: [...(cur.laterDone || []), b.dataset.later]}; await save(cur); openEditor(cur); });
$("flawBox").addEventListener("change", async e => { if (e.target.id !== "flawCam") return; const f = (cur.flaws || []).find(x => !(cur.flawShots || []).includes(x)); await addItemPhotos(e); if (f && cur) { cur = {...cur, flawShots: [...(cur.flawShots || []), f]}; await save(cur); openEditor(cur); } });
$("flawBox").addEventListener("click", async e => { const b = e.target.closest("[data-flaw]"); if (!b) return; cur = {...cur, flawShots: [...(cur.flawShots || []), b.dataset.flaw]}; await save(cur); openEditor(cur); });
$("edPics").addEventListener("click", async e => {
  const r = e.target.closest("[data-rotph]");
  if (r && cur) { const p = (photoMem[cur.id] || []).find(x => x.id === r.dataset.rotph); if (!p) return; r.disabled = true;
    try { const {im, u} = await loadImg(p.blob); URL.revokeObjectURL(u); const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext("2d").drawImage(im, 0, 0);
      const np = await canvasPhoto(turnCanvas(c, 90)); Object.assign(p, {blob: np.blob, small: np.small, thumb: np.thumb}); if (p.u) URL.revokeObjectURL(p.u); p.u = URL.createObjectURL(p.blob); await putPhoto(p);
      if ((photoMem[cur.id] || [])[0] === p) { cur = {...cur, thumb: p.thumb}; await save(cur); } renderSave(); } catch (err) { reportErr(err); toast("Couldn't turn that photo."); }
    return; }
  const b = e.target.closest("[data-rmph]"); if (!b || !cur) return;
  const list = photoMem[cur.id] || [], p = list.find(x => x.id === b.dataset.rmph); if (!p) return;
  photoMem[cur.id] = list.filter(x => x !== p); await delPhoto(p.id);
  if (p.aid) { const pics = (cur.pics || []).filter(c => c.id !== p.aid); cur = {...cur, pics}; await save(cur); assets?.delete(p.aid).catch(() => {}); }
  if (photoMem[cur.id][0] && cur.thumb !== photoMem[cur.id][0].thumb) { cur = {...cur, thumb: photoMem[cur.id][0].thumb}; await save(cur); }
  renderSave(); toast("Photo removed.");
});
function showPhotosToSave(ph){
  const urls = ph.map(p => URL.createObjectURL(p.blob));
  ask(`<h2 style="margin-top:0">Save photos</h2><p class="why">${IOS ? "Press and hold each photo, then tap Save to Photos." : "Press and hold each photo, then tap Download image."}</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;max-height:60vh;overflow:auto">${urls.map((u, i) => `<img src="${u}" alt="Photo ${i + 1}" style="width:100%;border-radius:10px">`).join("")}</div><div class="chips" style="margin-top:10px"><button id="mNo">Done</button><button id="mYes" hidden></button></div>`, () => {});
  const done = () => urls.forEach(u => URL.revokeObjectURL(u)); const no = $("mNo").onclick; $("mNo").onclick = () => { no(); done(); };
}
$("savePh").onclick = async () => {
  if (!dl || IOS) { const ph = photosOf(cur); if (!ph.length) return;
    try { const base0 = (cur.title || "item").replace(/[^a-z0-9]+/gi, "-").slice(0, 30) || "item"; const files = ph.map((p, i) => new File([p.blob], `${base0}-${i + 1}.jpg`, {type: "image/jpeg"}));
      if (navigator.canShare && navigator.canShare({files})) { await navigator.share({files}); toast(IOS ? "Tap Save Images to put them in Photos." : "Shared."); return; } } catch (e) { if (e?.name === "AbortError") return; }
    showPhotosToSave(ph); return; }
  const ph = photosOf(cur), base = (cur.title || "item").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
  let saved = 0; $("savePh").disabled = true;
  for (const [i, p] of ph.entries()) {
    $("savePh").textContent = `Saving ${i + 1} of ${ph.length}…`;
    const name = `${base}-${i + 1}.jpg`;
    try { await dl.save({filename: name, data: p.blob}); saved++; }
    catch (e) {
      if (e?.code === "rate_limited") { await new Promise(r => setTimeout(r, 1500)); try { await dl.save({filename: name, data: p.blob}); saved++; continue; } catch { break; } }
      if (e?.code === "host_unavailable") { showPhotosToSave(ph.slice(i)); }
      break;
    }
  }
  $("savePh").disabled = false; renderSave();
  if (saved) toast(`${saved} saved to Downloads (Google Photos, Library, Download).`);
};

/* price drop nudge */
function dropInfo(it){
  if (it.status !== "posted" || !it.price) return null;
  const since = it.lastDrop || it.listedAt || Math.min(...Object.values(it.posted || {}).map(Number).filter(Boolean), Infinity);
  if (!isFinite(since)) return null;
  const days = Math.floor((Date.now() - since) / DAY);
  if (days < 7) return null;
  const q = Number(it.tiers?.quick?.price) || 0;
  // suggest 10% off, rounded to a tidy price
  let to = it.price >= 50 ? Math.floor(it.price * 0.9 / 5) * 5 : Math.max(1, Math.floor(it.price * 0.9));
  if (q) to = Math.max(to, q);
  return to < it.price ? {days, to, floor: q && to === q} : null;
}
// Weekly auto drop (only when the seller turns it on for an item): steps down 10% after 7 days, never below its quick-sale price.
let autoDropAt = 0;
async function autoDrops(){
  if (Date.now() - autoDropAt < 10 * 60e3 || ROLE === "member") return; autoDropAt = Date.now();
  const done = [];
  for (const it of items) {
    if (it.autoDrop !== true || ownerOf(it) !== me && me !== "*" && NAMES().length) continue;
    const d = dropInfo(it); if (!d) continue;
    const r = d.to / it.price, v = Object.fromEntries(Object.entries(it.v || {}).map(([k, x]) => [k, {...x, price: Math.max(1, Math.round((x.price || 0) * r))}]));
    const nx = {...it, price: d.to, v, lastDrop: Date.now(), drops: (it.drops || 0) + 1, dropNote: `Auto-dropped from ${money(it.price)} after ${d.days} days`};
    try { await save(nx); done.push(nx); } catch {}
  }
  if (done.length) { render(); toast(`Lowered ${done.length} price${done.length === 1 ? "" : "s"} toward quick sale (no sale in 7 days). Update ${done.length === 1 ? "it" : "them"} on the sites: ${done.slice(0, 3).map(x => `${x.title.slice(0, 24)} ${money(x.price)}`).join(", ")}${done.length > 3 ? "…" : ""}`); }
}
function renderNudge(){
  const d = dropInfo(cur), n = $("nudge"); n.hidden = !d;
  if (d) n.innerHTML = `<b>${d.days} days, no sale.</b> Try 10% off: ${money(d.to)}${d.floor ? " (your quick-sale price)" : ""} to get it moving.<div class="chips"><button class="yel small" id="doDrop">Drop to ${money(d.to)}</button><button class="small" id="skipDrop">Not yet</button></div>`;
  const posted = cur?.status === "posted";
  n.hidden = !d && !posted;
  if (!d && posted) n.innerHTML = cur.dropNote ? `<b>${esc(cur.dropNote)}.</b> Change the price on each site where it's listed.` : "";
  if (posted && cur.cond === "For parts / not working" && Date.now() - (cur.listedAt || Date.now()) > 21 * DAY) { n.hidden = false; n.insertAdjacentHTML("beforeend", `<p class="why" style="margin:6px 0 0"><b>Three weeks with no takers.</b> Parts items often go faster free to a tinkerer, or recycle it for free. <button class="small" id="partsFree">Offer it free</button> <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent("electronics recycling " + (A.city || "near me"))}">Recycling near me ›</a></p>`); }
  if (posted && Date.now() - (cur.listedAt || cur.created || Date.now()) > RELIST_DAYS * DAY) { n.hidden = false; n.insertAdjacentHTML("beforeend", `<p class="why" style="margin:6px 0 0">Listed ${Math.floor((Date.now() - (cur.listedAt || cur.created)) / DAY)} days. A fresh listing shows up near the top again.</p><div class="chips" style="flex-wrap:nowrap;overflow-x:auto"><button class="small" id="relistPlain" title="No AI">Relist as is</button><button class="small yel" id="repostBtn" title="Light AI: new title and wording">Relist, new title</button><button class="small" id="relistFull" title="Heavy AI: rewrite from the photos">Rewrite from photos</button></div>`); }
  if (posted && Date.now() - (cur.wantedAt || cur.listedAt || Date.now()) > 7 * DAY) { n.hidden = false; n.insertAdjacentHTML("beforeend", `<p class="why" style="margin:6px 0 0">Still here after a week? <button class="small" id="wantAgain">Check for wanted posts</button></p>`); }
  if (posted) n.insertAdjacentHTML("beforeend", `<label class="why" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="autoDrop" ${cur.autoDrop === true ? "checked" : ""}> Auto-drop 10% each week it doesn't sell, down to ${cur.tiers?.quick?.price ? money(cur.tiers.quick.price) + " (quick sale)" : "the quick-sale price"}</label>`);
}
$("nudge").addEventListener("click", async e => { if (e.target.id === "wantAgain") wantedAsk(cur); if (e.target.id === "repostBtn") repost("light"); if (e.target.id === "relistPlain") repost("none"); if (e.target.id === "relistFull") repost("heavy"); if (e.target.id === "partsFree") { cur = {...cur, status: "free", prevShip: cur.ship}; fixSite(cur); await save(cur); openEditor(cur); toast("Moved to the free pile. Post it free for parts. Take down the paid listings."); } });
$("nudge").addEventListener("change", async e => { if (e.target.id !== "autoDrop") return; cur = {...cur, autoDrop: e.target.checked}; await save(cur); toast(e.target.checked ? "Auto price drop is on for this item." : "Auto price drop is off for this item."); });
$("nudge").addEventListener("click", async e => {
  if (e.target.id === "doDrop") {
    const d = dropInfo(cur), r = d.to / cur.price;
    const v = Object.fromEntries(Object.entries(cur.v || {}).map(([k, x]) => [k, {...x, price: Math.max(1, Math.round((x.price || 0) * r))}]));
    cur = {...cur, price: d.to, v, lastDrop: Date.now(), drops: (cur.drops || 0) + 1}; await save(cur); openEditor(cur);
    toast(`Price is now ${money(d.to)}. Change it on ${Object.keys(cur.posted || {}).map(k => SITES[k].name).join(" and ") || "each site"} too.`);
  }
  if (e.target.id === "skipDrop") { cur = {...cur, lastDrop: Date.now() - 3 * DAY}; await save(cur); renderNudge(); }
});

/* quick replies */
function renderReplies(){
  const it = cur, p = it.price || 0, low = it.status === "free" ? 0 : floorOf(it);
  const R = it.status === "free" ? [
    ["Still free?", `Yes, it's still available and free. Pickup in ${town()}. When can you come get it?`],
    ["First come", "It goes to whoever picks it up first. I'll send the address when you're on your way."],
    ["Gone", "Sorry, it's been picked up. Thanks!"]
  ] : [
    ["Available", `Hi! Yes, the ${it.title.split(/[,(–-]/)[0].trim()} is still available.${it.ship === "local" ? ` Pickup in ${town()}. When works for you?` : ""}`],
    ["Lowest price", `Thanks for the offer. The lowest I can do is ${money(low)}.`],
    ["Price is firm", `Thanks! The price is firm at ${money(p)}.`],
    ["Pickup time", `I can do pickup in ${town()} this evening or tomorrow. Tell me a time and I'll send the address.`],
    ["No holds", "I can't hold it, but it's yours if you're the first one here with cash."],
    ...(it.ship !== "local" ? [["Shipping", "Yes, I can ship. Buy through the listing and it goes out within 2 business days."]] : []),
    ["Does it work?", it.cond === "For parts / not working" ? "It's sold as-is for parts. It doesn't work fully, and the listing says what's wrong." : /new/i.test(it.cond || "") ? "It's new and unused." : "Yes, it works. I tested it, and you're welcome to check it at pickup."],
    ...(mySpots().length && !bigItem(it) ? [["Meet at…", `I can meet at ${mySpots()[0]}. It's a busy public spot. What time works for you?`]] : bigItem(it) ? [["Porch pickup", `It's porch or garage pickup in ${town()}. I'll send the address once we set a time. Please bring ${it.logi?.people > 1 ? "a helper and " : ""}a vehicle that fits it.`]] : []),
    ["Pending", "Someone's coming to pick it up. If it falls through, I'll message you first."],
    ["Bundle deal", "If you're interested in more of my listings, I'll give you a better price on the bundle. Let me know which ones."],
    ["Sold", "Sorry, it's sold. Thanks for asking!"]
  ];
  if (it.status === "pending" || it.status === "sold") { const k = it.status === "pending" ? "Pending" : "Sold", i = R.findIndex(r => r[0] === k); if (i > 0) R.unshift(...R.splice(i, 1)); }
  const fill = t => t.replace(/\{item\}/g, it.title.split(/[,(–-]/)[0].trim()).replace(/\{price\}/g, money(p)).replace(/\{lowest\}/g, money(low)).replace(/\{town\}/g, town());
  const mineR = myReplies().map(([l, t]) => [l, fill(t), true]), all = [...mineR, ...R];
  $("replies").innerHTML = all.map(([l, txt, own], i) => `<button class="reply" data-r="${i}"><b>${esc(l)}${own ? ` <span class="tg" data-rmr="${i}" role="button" aria-label="Delete saved reply">×</span>` : ""}</b><span>${esc(txt)}</span></button>`).join("") + `<button class="small" id="addReply" style="margin-top:6px">Save my own reply</button>`;
  $("replies")._r = all;
}
const myReplies = () => { try { const r = JSON.parse(localStorage.getItem("liq-replies") || "[]"); return Array.isArray(r) ? r : []; } catch { return []; } };
$("replies").addEventListener("click", async e => {
  const rm = e.target.closest("[data-rmr]");
  if (rm) { const r = myReplies(); r.splice(Number(rm.dataset.rmr), 1); localStorage.setItem("liq-replies", JSON.stringify(r)); renderReplies(); toast("Saved reply deleted."); return; }
  if (e.target.id === "addReply") {
    const box = document.createElement("div"); box.className = "nudge"; box.innerHTML = `<input id="nrL" placeholder="Short name, e.g. Venmo only" maxlength="30"><textarea id="nrT" rows="3" placeholder="Reply text. You can use {item}, {price}, {lowest} and {town}."></textarea><div class="chips"><button class="yel small" id="nrSave">Save reply</button><button class="small" id="nrX">Cancel</button></div>`;
    e.target.replaceWith(box); $("nrL").focus();
    box.addEventListener("click", ev => { ev.stopPropagation(); if (ev.target.id === "nrX") renderReplies(); if (ev.target.id === "nrSave") { const l = $("nrL").value.trim(), t = $("nrT").value.trim(); if (!l || !t) { toast("Give it a name and the text."); return; } localStorage.setItem("liq-replies", JSON.stringify([...myReplies(), [l.slice(0, 30), t.slice(0, 600)]].slice(-12))); renderReplies(); toast("Reply saved. It shows on every item."); } });
    return;
  }
  const b = e.target.closest("[data-r]"); if (b) toast(await copy($("replies")._r[Number(b.dataset.r)][1]) ? "Reply copied. Paste it to the buyer." : "Couldn't copy.");
});

/* status */
function parseLogi(l){
  if (!l || typeof l !== "object") return null;
  const veh = ["Car","SUV","Truck or van"].includes(l.vehicle) ? l.vehicle : "Car";
  return {dims: String(l.dims || "").slice(0, 24), lb: Math.max(0, Number(l.lb) || 0), box: String(l.box || "").slice(0, 20), carrier: String(l.carrier || "").slice(0, 40), cost: Math.max(0, Number(l.ship_cost) || 0),
    pack: String(l.pack || "").slice(0, 120), fragile: !!l.fragile, freight: !!l.freight, vehicle: veh, people: Number(l.people) >= 2 ? 2 : 1, pnote: String(l.pickup_note || "").slice(0, 80)};
}
function shipsOn(it, k){ return it.ship !== "local" && it.status !== "free" && !SITES[k]?.local; }
function feeFor(k, p){ return k === "ebay" ? p * 0.1325 + 0.4 : k === "reverb" ? p * 0.0819 + 0.49 : 0; }
function netFor(it, k){
  const L = it.logi || {}, pr = Number(sitePrice(it, k)) || 0, sh = shipsOn(it, k), cost = sh ? (L.cost || 0) : 0, sellerPays = it.payer === "seller";
  const gross = pr + (sh && !sellerPays ? cost : 0), fee = feeFor(k, gross);
  return {price: pr, fee, ship: sh ? (sellerPays ? cost : 0) : 0, shipCost: cost, keep: Math.max(0, pr + (sh && !sellerPays ? cost : 0) - fee - cost), sh};
}
function logiLine(it){
  const L = it.logi; if (!L) return "";
  if (it.ship === "local" || it.status === "free") return [L.vehicle === "Car" ? "Fits in a car" : L.vehicle === "SUV" ? "Needs an SUV" : "Needs a truck", L.people > 1 ? "2 people" : "", L.lb ? L.lb + " lb" : ""].filter(Boolean).join(" · ");
  return [L.freight ? "Freight" : "", L.lb ? L.lb + " lb" : "", L.box || "", L.cost ? `ship ~${money(L.cost)} (${it.payer === "seller" ? "you pay" : "buyer pays"})` : "", L.fragile ? "fragile" : ""].filter(Boolean).join(" · ");
}
function payLinks(it){
  const amt = Math.max(0, Math.round(Number(it.price) || 0)), note = encodeURIComponent((it.title || "item").slice(0, 40)), L = [];
  if (A.venmo) L.push(["Venmo", `https://venmo.com/?txn=pay&recipients=${encodeURIComponent(A.venmo.replace(/^@/, ""))}${amt ? "&amount=" + amt : ""}&note=${note}`]);
  if (A.cash) L.push(["Cash App", `https://cash.app/$${encodeURIComponent(A.cash.replace(/^\$/, ""))}${amt ? "/" + amt : ""}`]);
  if (A.pp) L.push(["PayPal", `https://paypal.me/${encodeURIComponent(A.pp)}${amt ? "/" + amt + "USD" : ""}`]);
  return L;
}
function qrSvg(text){
  try { const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return `<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR code"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch { return `<p class="why">Couldn't make a QR for that.</p>`; }
}
function showPay(it, i = 0){
  const L = payLinks(it); if (!L.length) { toast("Add your Venmo, Cash App or PayPal in Setup first."); return; }
  ask(`<h2 style="margin-top:0">Scan to pay ${esc(money(it.price) || "")}</h2><div class="qrtabs">${L.map(([n], j) => `<button class="small${j === i ? " yel" : ""}" data-pq="${j}">${esc(n)}</button>`).join("")}</div>${qrSvg(L[i][1])}<p class="why" style="text-align:center">${esc(it.title || "")}<br>Check the payment shows up before they leave.</p><div class="chips"><button id="mNo">Done</button><button id="mYes" hidden></button></div>`, () => {});
  $("modalBody").querySelectorAll("[data-pq]").forEach(b => b.onclick = () => showPay(it, +b.dataset.pq));
}
async function saveTag(it){
  const L = payLinks(it), code = (it.id || "").slice(-4).toUpperCase(), cv = document.createElement("canvas"), W = 600, H = 800; cv.width = W; cv.height = H;
  const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#111"; g.textAlign = "center";
  g.font = "bold 96px system-ui, sans-serif"; g.fillText(it.status === "free" ? "FREE" : money(it.price) || "", W / 2, 120);
  g.font = "bold 34px system-ui, sans-serif"; const t = (it.title || "").slice(0, 60); const words = t.split(" "); let line = "", y = 180;
  for (const w of words) { if (g.measureText(line + w).width > W - 60) { g.fillText(line.trim(), W / 2, y); y += 42; line = ""; } line += w + " "; } g.fillText(line.trim(), W / 2, y);
  const text = L.length && it.status !== "free" ? L[0][1] : `${it.title || "Item"} ${it.status === "free" ? "FREE" : money(it.price)} #${code}`;
  try { const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(), s = Math.floor(400 / n), x0 = (W - s * n) / 2, y0 = y + 30;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(x0 + c * s, y0 + r * s, s, s);
    g.font = "28px system-ui, sans-serif"; g.fillText(L.length && it.status !== "free" ? `Scan to pay with ${L[0][0]}` : "Ask me about this one", W / 2, y0 + s * n + 44);
  } catch {}
  g.font = "bold 30px system-ui, sans-serif"; g.fillText("#" + code, W / 2, H - 30);
  const blob = await new Promise(r => cv.toBlob(r, "image/png"));
  const name = `tag-${(it.title || "item").replace(/[^a-z0-9]+/gi, "-").slice(0, 30)}-${code}.png`;
  if (dl) { try { await dl.save({filename: name, data: blob}); toast("Tag saved to Downloads. Print it or tape your phone screen to the item."); return; } catch {} }
  const u = URL.createObjectURL(blob); ask(`<h2 style="margin-top:0">Item tag</h2><img src="${u}" alt="Tag" style="width:100%;border-radius:12px"><p class="why">Long-press the tag to save or share it.</p><div class="chips"><button id="mNo">Done</button><button id="mYes" hidden></button></div>`, () => {});
}
function renderStatus(){
  const s = cur.status, B = [], M = [];   // B: the main actions, M: tucked under More
  if (inReview(cur)) { $("statusBtns").innerHTML = `<button class="small" id="del">🗑 Delete</button>`; return; }
  if (s === "inv" || s === "keep") { B.push(`<button class="go small" data-s="sell" style="width:auto">Sell it</button>`, s === "inv" ? `<button class="small" data-s="keep">Keep it</button>` : `<button class="small" data-s="inv">Undecided</button>`, `<button class="small" data-s="free">Donate / give free</button>`); M.push(`<button class="small" id="splitBtn2">Split into separate items</button>`); }
  if (s === "draft" || s === "posted") B.push(`<button class="small" data-s="pending">Buyer coming</button>`);
  if (s === "pending") B.push(`<button class="small" data-s="posted">Fell through</button>`);
  if (!["sold","gone","free","inv","keep"].includes(s)) B.push(`<button class="yel small" data-s="sold">Sold</button>`);
  if (s === "free") B.push(`<button class="yel small" data-s="gone">It's gone</button>`, `<button class="small" data-s="draft">Back to selling</button>`);
  if (s === "draft") M.push(`<button class="small" data-s="inv">Not selling yet</button>`);
  if (["sold"].includes(s) === false && ["inv","keep"].includes(s)) M.push(`<button class="yel small" data-s="sold">Sold</button>`);
  if (!["sold","gone","free","inv","keep"].includes(s)) M.push(`<button class="small" data-s="free">Give away free</button>`);
  if (!["sold","gone","keep"].includes(s)) M.push(`<button class="small" id="wanted">Anyone looking?</button>`);
  if (!["sold","gone"].includes(s)) { if (s !== "free" && payLinks(cur).length) M.push(`<button class="small" id="payQr">Pay QR</button>`); M.push(`<button class="small" id="tagQr">Save tag</button>`); }
  M.push(`<button class="small" id="handoff">Open on another device</button>`);
  B.push(`<button class="small" id="del">🗑 Delete</button>`);   // always in sight, not tucked under More
  B.push(`<details class="fold more-act" id="moreAct"${foldOpen() ? " open" : ""}><summary><b>More</b></summary><div class="chips">${M.join("")}</div></details>`);
  $("statusBtns").innerHTML = B.join("");
  addTips($("statusBtns"));
}
$("statusBtns").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; flush();
  if (b.id === "close") { closeEditor(); return; }
  if (b.id === "payQr") { showPay(cur); return; }
  if (b.id === "splitBtn2") { splitAsk(); return; }
  if (b.id === "tagQr") { saveTag(cur); return; }
  if (b.id === "handoff") { showHandoff(cur); return; }
  if (b.id === "wanted") { wantedAsk(cur); return; }
  if (b.id === "del") { delAsk(); return; }
  const s = b.dataset.s;
  if (s === "sell" || s === "keep" || s === "inv") { await decide([cur.id], s); cur = items.find(x => x.id === cur.id) || cur; setTab(cur.status); openEditor(cur); return; }
  if (s === "sold") { const P = Object.keys(cur.posted || {}); let on = P.length === 1 ? P[0] : "";
    ask(`<h2 style="margin-top:0">Sold for how much?</h2><input type="number" id="soldAmt" inputmode="decimal" value="${esc(cur.price||"")}">${whereIs(cur) ? `<p class="why" style="margin:8px 0 0">📍 Find it: <b>${esc(whereIs(cur))}</b></p>` : ""}${P.length > 1 ? `<p class="why" style="margin:8px 0 0">Where did it sell?</p><div class="hrow" id="soldOn">${[...P, "other"].map(k => `<button class="small" data-on="${k}">${esc(k === "other" ? "Somewhere else" : SITES[k]?.short || SITES[k]?.name || k)}</button>`).join("")}</div>` : ""}<label class="f" for="soldPaid">What you paid (optional, for profit and taxes)</label><input type="number" id="soldPaid" inputmode="decimal" placeholder="Skip if you don't know" value="${esc(cur.ins?.paid || "")}"><p class="note">${P.length ? "Next I'll list the other sites to take it down from." : ""}</p><div class="chips"><button id="mNo">Cancel</button><button class="yel" id="mYes">Mark sold</button></div>`,
      async () => { const td = Object.fromEntries(P.map(k => [k, k === on && !!SITES[k] && !SITES[k].local])); cur = {...cur, status: "sold", soldFor: Number($("soldAmt").value) || cur.price, soldAt: Date.now(), soldOn: on && on !== "other" ? on : "", takedown: td, ins: {...(cur.ins || {}), paid: Number($("soldPaid").value) || cur.ins?.paid || 0}}; await save(cur); if (tdLeft(cur).length) takedownAsk(cur); else { toast("Nice. One less thing."); closeEditor(); } });
    $("soldOn")?.addEventListener("click", e => { const b = e.target.closest("[data-on]"); if (!b) return; on = b.dataset.on; $("soldOn").querySelectorAll("[data-on]").forEach(x => x.classList.toggle("yel", x === b)); });
    return; }
  if (s === "free") { cur = {...cur, status: "free", prevShip: cur.ship}; fixSite(cur); await save(cur); openEditor(cur); toast("Moved to the free pile. Post it free on Facebook or Craigslist."); return; }
  if (s === "draft" && cur.status === "free") { cur = {...cur, status: Object.keys(cur.posted || {}).length ? "posted" : "draft", ship: cur.prevShip || cur.ship}; await save(cur); openEditor(cur); return; }
  cur = {...cur, status: s, [s + "At"]: Date.now()}; await save(cur);
  if (s === "gone") { toast("Gone. Nice."); closeEditor(); return; }
  openEditor(cur);
  if (s === "pending") { const L = Object.keys(cur.posted || {}), w = whereIs(cur) ? ` It's in ${whereIs(cur)}.` : ""; toast((L.length > 1 ? `Marked buyer coming. Mark it pending on ${L.map(k => SITES[k]?.short || SITES[k]?.name).join(" and ")} too, and copy the Pending reply for other buyers.` : "Marked buyer coming. Copy the Pending reply for other buyers.") + w); }
});
function closeEditor(){ undrill(true); cur = null; $("editor").hidden = true; document.body.style.overflow = ""; render(); }
function ask(html, yes){
  $("modalBody").innerHTML = `<button class="mx" id="mX" aria-label="Close">✕</button>` + html; $("modal").hidden = false;
  $("mX").onclick = () => { const no = $("mNo"); if (no) no.click(); else $("modal").hidden = true; };
  $("mNo").onclick = () => $("modal").hidden = true;
  if ($("mYes")) $("mYes").onclick = () => { $("modal").hidden = true; yes?.(); };
}


const whereIs = x => [x?.ins?.room, x?.ins?.spot].filter(Boolean).join(" · ");
/* ---------- product lookup: a UPC or EAN names the exact product (free UPCitemdb lookup, no key, ~100 a day) ---------- */
const upcOk = v => /^\d{8}$|^\d{12,14}$/.test(String(v || "").replace(/\s/g, ""));
async function upcLookup(code){
  code = String(code || "").replace(/\s/g, ""); if (!upcOk(code) || !navigator.onLine) return null;
  const key = "liq-upc:" + code; try { const c = JSON.parse(localStorage.getItem(key) || "null"); if (c) return c.t ? c : null; } catch {}
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`, {signal: ac.signal}); if (!r.ok) return null;
    const x = (await r.json())?.items?.[0], out = x ? {t: String(x.title || "").slice(0, 140), b: String(x.brand || "").slice(0, 60), m: String(x.model || "").slice(0, 60), lo: Number(x.lowest_recorded_price) || 0, hi: Number(x.highest_recorded_price) || 0} : {t: ""};
    try { localStorage.setItem(key, JSON.stringify(out)); } catch {}
    return out.t ? out : null;
  } catch { return null; } finally { clearTimeout(t); }
}
async function upcNotes(codes){
  const c = (codes || []).find(x => /UPC|EAN|Barcode/i.test(x.kind) && upcOk(x.value)); if (!c) return "";
  const r = await upcLookup(c.value); if (!r) return "";
  return `\nPRODUCT DATABASE MATCH for barcode ${c.value} (exact product, trust it for identity, not for condition): ${r.t}${r.b ? `; brand ${r.b}` : ""}${r.m ? `; model ${r.m}` : ""}${r.hi ? `; new retail seen $${r.lo}-$${r.hi}` : ""}.`;
}
/* ---------- label scan ---------- */
async function shrinkFile(f, max = 1400){ const {im, u} = await loadImg(f); const sc = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); return {blob: await new Promise(r => cv.toBlob(r, "image/jpeg", 0.88)), cv}; }
$("scanLbl").addEventListener("change", async e => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f || !cur) return; flush();
  const n = $("scanNote"); n.textContent = "Reading the label…";
  try {
    const {blob, cv} = await shrinkFile(f, 1600); let code = "";
    if ("BarcodeDetector" in window) { try { const bd = new BarcodeDetector(); const r = await bd.detect(cv); code = r[0]?.rawValue || ""; } catch {} }
    const prod = code ? await upcLookup(code) : null;
    if (!sample) { if (code) { addNotes([`Barcode: ${code}`, prod ? `Product: ${prod.t}` : ""].filter(Boolean)); idFromProd(prod); n.textContent = prod ? `Found it: ${prod.t}. Added to notes.` : `Barcode ${code} added to notes.`; } else n.textContent = "AI isn't available here. Type the model into a note instead."; return; }
    const r = await sample.json(`Read this product label, barcode sticker or serial plate photo for a used item ("${cur.title || "unknown item"}").${code ? ` A barcode scanner read: ${code}.` : ""} Copy exactly what's printed; don't guess characters you can't read.
Reply with only JSON: {"brand":"","model":"exact model number","serial":"","upc":"barcode digits if visible","specs":"key specs printed, e.g. voltage, wattage, capacity, year","title":"better listing title using brand + model if this changes it, else \"\""}`, {images: [blob], cache: false});
    const p2 = prod || (!code && r.upc ? await upcLookup(r.upc) : null);
    const add = [p2 ? `Product: ${p2.t}` : "", r.brand && r.model ? `Model: ${String(r.brand).trim()} ${String(r.model).trim()}` : r.model ? `Model: ${String(r.model).trim()}` : "", r.specs ? `Label specs: ${String(r.specs).trim()}` : "", (r.upc || code) ? `UPC: ${String(r.upc || code).trim()}` : "", r.serial ? `Serial: ${String(r.serial).trim()}` : ""].filter(Boolean).map(x => x.slice(0, 120));
    if (!add.length) { n.textContent = "Couldn't read it. Try closer, with more light and no glare."; return; }
    addNotes(add); idFromProd(p2, r);
    if (r.title && String(r.title).trim() && !cur.titleLocked) { cur = {...cur, title: String(r.title).trim().slice(0, 120)}; $("title").value = cur.title; save(cur); }
    n.textContent = `Added: ${add.join(" · ")}. Tap Update price and description to use it.`;
  } catch { n.textContent = "Couldn't read that photo. Try again closer, with more light."; }
});
// Exact brand, model and serial from a scan go straight into the item's details (never over what the seller typed).
function idFromProd(p, r = {}){
  if (!cur) return; const I = {...(cur.ins || {})}, set = (k, v) => { v = String(v || "").trim(); if (v && !I[k]) I[k] = v.slice(0, 80); };
  set("brand", r.brand || p?.b); set("model", r.model || p?.m); set("serial", r.serial);
  if (p?.hi && !I.repl) I.repl = Math.round(p.hi);
  cur = {...cur, ins: I}; save(cur);
  $("insBrand").value = I.brand || ""; $("insModel").value = I.model || ""; $("insSerial").value = I.serial || ""; $("insRepl").value = I.repl || "";
}
function addNotes(add){ const have = cur.notes || []; cur = {...cur, notes: [...have, ...add.filter(a => !have.includes(a))]}; save(cur); renderNotes(); }

/* ---------- photo cleanup: straighten, crop to the item, then brighten ---------- */
// Geometry is worked out once on a small copy: the tilt (from the strongest near-level edges, like a table or a box side)
// and a crop around the item (only when the backdrop is plain, so a busy room never gets cut wrong).
function cleanPlan(im){
  const S = 360, sc = Math.min(1, S / Math.max(im.width, im.height)), W = Math.max(8, Math.round(im.width * sc)), H = Math.max(8, Math.round(im.height * sc));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", {willReadFrequently: true}); g.drawImage(im, 0, 0, W, H);
  const a = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11;
  // tilt: magnitude-weighted histogram of edge directions within 10 degrees of level or plumb
  const bins = new Float32Array(41); let tot = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, gx = L[i + 1 - W] + 2 * L[i + 1] + L[i + 1 + W] - L[i - 1 - W] - 2 * L[i - 1] - L[i - 1 + W], gy = L[i + W - 1] + 2 * L[i + W] + L[i + W + 1] - L[i - W - 1] - 2 * L[i - W] - L[i - W + 1];
    const m = Math.hypot(gx, gy); if (m < 120) continue;
    let d = Math.atan2(gy, gx) * 180 / Math.PI + 90; d = ((d % 90) + 90) % 90; if (d > 45) d -= 90;
    if (Math.abs(d) <= 10) { bins[Math.round((d + 10) * 2)] += m; tot += m; }
  }
  let pk = 20; for (let k = 0; k < 41; k++) if (bins[k] > bins[pk]) pk = k;
  const sm = k => (bins[k - 1] || 0) + bins[k] + (bins[k + 1] || 0), mean = tot / 41;
  let angle = (pk - 20) / 2; if (!(tot > 0 && sm(pk) > mean * 6 && Math.abs(angle) >= 1 && Math.abs(angle) <= 8)) angle = 0;
  // crop: backdrop color from the border; skip when the border isn't plain
  const border = []; for (let x = 0; x < W; x += 2) border.push(x, (H - 1) * W + x); for (let y = 0; y < H; y += 2) border.push(y * W, y * W + W - 1);
  const med = c => { const v = border.map(i => a[i * 4 + c]).sort((p, q) => p - q); return v[v.length >> 1]; }, bg = [med(0), med(1), med(2)];
  const off = i => Math.abs(a[i * 4] - bg[0]) + Math.abs(a[i * 4 + 1] - bg[1]) + Math.abs(a[i * 4 + 2] - bg[2]);
  const plain = border.filter(i => off(i) < 60).length / border.length;
  let crop = null;
  if (plain > .8) {
    const rows = new Uint16Array(H), cols = new Uint16Array(W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (off(y * W + x) > 70) { rows[y]++; cols[x]++; }
    const rT = Math.max(2, W * .02), cT = Math.max(2, H * .02);
    let y0 = 0, y1 = H - 1, x0 = 0, x1 = W - 1; while (y0 < H && rows[y0] < rT) y0++; while (y1 > y0 && rows[y1] < rT) y1--; while (x0 < W && cols[x0] < cT) x0++; while (x1 > x0 && cols[x1] < cT) x1--;
    const mx = (x1 - x0) * .1 + W * .03, my = (y1 - y0) * .1 + H * .03;
    x0 = Math.max(0, x0 - mx); x1 = Math.min(W, x1 + mx); y0 = Math.max(0, y0 - my); y1 = Math.min(H, y1 + my);
    const area = (x1 - x0) * (y1 - y0) / (W * H);
    if (x1 > x0 && y1 > y0 && area > .12 && area < .85) crop = {x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H};
  }
  return {angle, crop};
}
// Draw the photo rotated by -angle (zoomed so no corners show), then cut to the crop box.
function cleanDraw(im, max, plan){
  const r = -(plan?.angle || 0) * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), iw = im.width, ih = im.height;
  const z = r ? 1 / Math.min(iw / (iw * c + ih * s), ih / (iw * s + ih * c)) : 1;
  const k = plan?.crop || {x: 0, y: 0, w: 1, h: 1}, sw = iw * k.w, sh = ih * k.h, sc = Math.min(1, max / Math.max(sw, sh));
  const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(sw * sc)); cv.height = Math.max(1, Math.round(sh * sc));
  const g = cv.getContext("2d", {willReadFrequently: true}); g.imageSmoothingQuality = "high";
  g.scale(sc, sc); g.translate(-iw * k.x, -ih * k.y); g.translate(iw / 2, ih / 2); g.rotate(r); g.scale(z, z); g.drawImage(im, -iw / 2, -ih / 2);
  return cv;
}
async function enhanceBlob(blob, max, plan){
  const {im, u} = await loadImg(blob); const cv = cleanDraw(im, max, plan), W = cv.width, H = cv.height, g = cv.getContext("2d", {willReadFrequently: true}); URL.revokeObjectURL(u);
  const d = g.getImageData(0, 0, W, H), a = d.data, hist = new Uint32Array(256), n = W * H;
  for (let i = 0; i < a.length; i += 4) hist[(a[i] * 77 + a[i + 1] * 150 + a[i + 2] * 29) >> 8]++;
  let lo = 0, hi = 255, c = 0; while (lo < 255 && (c += hist[lo]) < n * 0.01) lo++; c = 0; while (hi > 0 && (c += hist[hi]) < n * 0.01) hi--;
  if (hi - lo < 40) { lo = Math.max(0, lo - 20); hi = Math.min(255, hi + 20); }
  let mean = 0; for (let v = 0; v < 256; v++) mean += v * hist[v]; mean /= n;
  const gamma = Math.max(0.6, Math.min(1.2, Math.log(0.5) / Math.log(Math.max(0.05, Math.min(0.95, (mean - lo) / Math.max(1, hi - lo))))));
  const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo))), gamma);
  for (let i = 0; i < a.length; i += 4) { const r = lut[a[i]], gg = lut[a[i + 1]], b = lut[a[i + 2]], y = (r + gg + b) / 3; a[i] = y + (r - y) * 1.12; a[i + 1] = y + (gg - y) * 1.12; a[i + 2] = y + (b - y) * 1.12; }
  g.putImageData(d, 0, 0);
  return {blob: await new Promise(r => cv.toBlob(r, "image/jpeg", 0.9)), cv};
}
// Clean one photo in place, keeping the original so Undo cleanup can put it back. Returns what changed.
async function cleanPhoto(p){
  const src = p.orig || p.blob; const {im, u} = await loadImg(src); const plan = cleanPlan(im); URL.revokeObjectURL(u);
  const big = await enhanceBlob(src, 1600, plan), sm = await enhanceBlob(src, 640, plan);
  const tc = document.createElement("canvas"), ts = Math.min(1, 220 / Math.max(sm.cv.width, sm.cv.height)); tc.width = Math.round(sm.cv.width * ts); tc.height = Math.round(sm.cv.height * ts); tc.getContext("2d").drawImage(sm.cv, 0, 0, tc.width, tc.height);
  if (!p.orig) { p.orig = p.blob; p.origSmall = p.small; p.origThumb = p.thumb; }
  p.blob = big.blob; p.small = sm.blob; p.thumb = tc.toDataURL("image/jpeg", 0.7); p.aid = null; p.cleaned = 1;
  if (p.url) { try { URL.revokeObjectURL(p.url); } catch {} p.url = URL.createObjectURL(p.blob); }
  await putPhoto(p); return plan;
}
async function cleanItemPhotos(ph, onStep){
  let tilt = 0, cropped = 0;
  for (const [i, p] of ph.entries()) { onStep?.(i); const pl = await cleanPhoto(p); if (pl.angle) tilt++; if (pl.crop) cropped++; }
  return {tilt, cropped};
}
// New photos get cleaned in the background after an item is saved (Photo tools has the switch). Never blocks anything.
const autoCleanOn = () => localStorage.getItem("liq-autoclean") !== "0";
let cleanQ = Promise.resolve();
function autoClean(itemId){
  if (!autoCleanOn()) return;
  cleanQ = cleanQ.then(async () => {
    await new Promise(r => setTimeout(r, 400));
    const ph = (photoMem[itemId] || []).filter(p => !p.cleaned && !p.orig); if (!ph.length) return;
    await cleanItemPhotos(ph);
    const it = items.find(x => x.id === itemId);
    if (it && photoMem[itemId]?.[0]?.thumb && it.thumb !== photoMem[itemId][0].thumb) { await save({...it, thumb: photoMem[itemId][0].thumb}); if (cur?.id === itemId) { cur = items.find(x => x.id === itemId) || cur; renderPhFix(); } }
  }).catch(e => console.warn("auto clean", e));
}
function renderPhFix(){ const ph = photosOf(cur); $("phFix").hidden = !ph.length || ["sold","gone"].includes(cur.status); $("unbright").hidden = !ph.some(p => p.orig); $("autoClean").checked = autoCleanOn(); }
$("autoClean").onchange = () => { localStorage.setItem("liq-autoclean", $("autoClean").checked ? "1" : "0"); toast($("autoClean").checked ? "New photos get brightened, straightened and cropped automatically. Undo cleanup puts any item back." : "New photos stay as you shot them."); };
$("brighten").onclick = async () => {
  const ph = photosOf(cur); if (!ph.length) return; const b = $("brighten"); b.disabled = true;
  try {
    const r = await cleanItemPhotos(ph, i => { b.textContent = `Cleaning ${i + 1} of ${ph.length}…`; });
    cur = {...cur, thumb: ph[0].thumb}; await save(cur); openEditor(cur); toast(`Photos cleaned up${r.tilt ? `, ${r.tilt} straightened` : ""}${r.cropped ? `, ${r.cropped} cropped to the item` : ""}. Undo if you liked them better before.`);
  } catch { toast("Couldn't clean up these photos."); }
  b.disabled = false; b.textContent = "Clean up photos";
};
$("unbright").onclick = async () => {
  const ph = photosOf(cur);
  for (const p of ph) if (p.orig) { p.blob = p.orig; p.small = p.origSmall || p.small; p.thumb = p.origThumb || p.thumb; delete p.orig; delete p.origSmall; delete p.origThumb; p.cleaned = 1; p.aid = null; if (p.url) { try { URL.revokeObjectURL(p.url); } catch {} p.url = URL.createObjectURL(p.blob); } await putPhoto(p); }
  cur = {...cur, thumb: ph[0]?.thumb || cur.thumb}; await save(cur); openEditor(cur); toast("Back to the original photos.");
};
// White background for the cover photo: flood-fills the plain backdrop from the edges and turns it white.
// Works best when the item was shot on a plain sheet, wall or floor that contrasts with it.
async function whiteBg(blob, max){
  const {im, u} = await loadImg(blob); const sc = Math.min(1, max / Math.max(im.width, im.height)), W = Math.round(im.width * sc), H = Math.round(im.height * sc);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d", {willReadFrequently: true}); g.drawImage(im, 0, 0, W, H); URL.revokeObjectURL(u);
  const mw = Math.min(W, 320), mh = Math.max(1, Math.round(H * mw / W)), mc = document.createElement("canvas"); mc.width = mw; mc.height = mh;
  const mg = mc.getContext("2d", {willReadFrequently: true}); mg.drawImage(cv, 0, 0, mw, mh); const md = mg.getImageData(0, 0, mw, mh).data;
  const bg = new Uint8Array(mw * mh), q = [], near = (i, j) => Math.abs(md[i*4]-md[j*4]) + Math.abs(md[i*4+1]-md[j*4+1]) + Math.abs(md[i*4+2]-md[j*4+2]) < 30;
  const ref = [];
  for (let x = 0; x < mw; x++) { q.push(x, (mh - 1) * mw + x); } for (let y = 0; y < mh; y++) { q.push(y * mw, y * mw + mw - 1); }
  for (const i of q) ref.push(i);
  const close = i => { for (let k = 0; k < ref.length; k += 7) { const r = ref[k]; if (Math.abs(md[i*4]-md[r*4]) + Math.abs(md[i*4+1]-md[r*4+1]) + Math.abs(md[i*4+2]-md[r*4+2]) < 70) return true; } return false; };
  for (const i of q) bg[i] = 1;
  while (q.length) { const i = q.pop(), x = i % mw, y = (i / mw) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < mw - 1 ? i + 1 : -1, y > 0 ? i - mw : -1, y < mh - 1 ? i + mw : -1]) if (j >= 0 && !bg[j] && near(i, j) && close(j)) { bg[j] = 1; q.push(j); } }
  const cover = bg.reduce((a, b) => a + b, 0) / bg.length;
  if (cover < 0.15 || cover > 0.92) return null;
  const mask = document.createElement("canvas"); mask.width = mw; mask.height = mh; const xg = mask.getContext("2d"), xd = xg.createImageData(mw, mh);
  for (let i = 0; i < bg.length; i++) { xd.data[i*4] = xd.data[i*4+1] = xd.data[i*4+2] = 255; xd.data[i*4+3] = bg[i] ? 255 : 0; }
  xg.putImageData(xd, 0, 0);
  g.filter = "blur(1.5px)"; g.drawImage(mask, 0, 0, W, H); g.filter = "none";
  return {blob: await new Promise(r => cv.toBlob(r, "image/jpeg", 0.9)), cv};
}
// Hooks the tests use to reach code inside this block.
window.liqT = {bg: () => bgCount() + itemNums().filter(k => meta[k]?.sorting).length, tray: () => tray.length, newest: n => [...items].sort((a, b) => b.created - a.created).slice(0, n || 1).map(x => x.id), view: v => { showView(v); if (v === "vPile") setTab("inv"); }, count: () => items.length, open: id => openEditor(items.find(x => x.id === id)), whiteBg, autoDrops: async () => { autoDropAt = 0; await autoDrops(); }, cur: () => cur, item: id => items.find(x => x.id === id), save: async it => { await save(it); if (cur?.id === it.id) cur = it; }};
$("whiteBg").onclick = async () => {
  const p = photosOf(cur)[0]; if (!p) return; const b = $("whiteBg"); b.disabled = true; b.textContent = "Making the background white…";
  try {
    const src = p.orig || p.blob, big = await whiteBg(src, 1600);
    if (!big) { toast("Couldn't find a plain background in the cover photo. Retake it on a plain sheet, wall or floor."); }
    else {
      const sm = await whiteBg(src, 640), tc = document.createElement("canvas"), ts = Math.min(1, 160 / Math.max(big.cv.width, big.cv.height)); tc.width = Math.round(big.cv.width * ts); tc.height = Math.round(big.cv.height * ts); tc.getContext("2d").drawImage(big.cv, 0, 0, tc.width, tc.height);
      if (!p.orig) { p.orig = p.blob; p.origSmall = p.small; p.origThumb = p.thumb; }
      p.blob = big.blob; p.small = (sm || big).blob; p.thumb = tc.toDataURL("image/jpeg", 0.7); p.aid = null;
      if (p.url) { try { URL.revokeObjectURL(p.url); } catch {} p.url = URL.createObjectURL(p.blob); }
      await putPhoto(p); cur = {...cur, thumb: p.thumb}; await save(cur); openEditor(cur); toast("Cover photo now has a white background. Tap Undo cleanup if it cut into the item.");
    }
  } catch { toast("Couldn't change this photo."); }
  b.disabled = false; b.textContent = "White background on cover photo";
};

/* ---------- pickup scheduler ---------- */
let HOME = ""; try { HOME = localStorage.getItem("liq-home") || ""; } catch {}
$("homeAddr").value = HOME;
$("homeAddr").addEventListener("change", () => { HOME = $("homeAddr").value.trim(); try { localStorage.setItem("liq-home", HOME); } catch {} toast(HOME ? "Address saved on this phone only." : "Address cleared."); });
function fmtWhen(v){ if (!v) return ""; const d = new Date(v); return isNaN(d) ? "" : d.toLocaleString([], {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}); }
function renderPick(){
  const it = cur, show = it.status === "pending" || (it.status === "free" && it.pick); $("pickBox").hidden = !show; if (!show) return;
  const k = it.pick || {}; $("pkName").value = k.name || ""; $("pkAt").value = k.at || "";
  $("pkSpot").innerHTML = `<option value="home">${bigItem(it) ? "Porch or garage pickup (my address)" : "My pickup address"}</option><option value="public">A public spot</option>`;
  $("pkSpot").value = k.spot || "home"; renderMeet(it); $("pkPublic").value = k.place || ""; $("pkPublic").hidden = (k.spot || "home") !== "public";
  $("pkAfter").hidden = !k.ok; $("pkConfirm").textContent = k.ok ? "Confirmed ✓" : "Buyer confirmed"; $("pkConfirm").disabled = !!k.ok;
  $("pkWhy").textContent = k.ok ? `Confirmed${k.at ? " for " + fmtWhen(k.at) : ""}. Now send the address.` : (k.spot || "home") === "home" && !HOME ? "Add your pickup address in Setup. It's only shared after the buyer confirms." : "Your address is only shared after the buyer confirms a time.";
  if (k.ok && k.at) { const d = new Date(k.at), e = new Date(d.getTime() + 30 * 60000), z = x => x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    $("pkCal").href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent("Pickup: " + (it.title || "item") + (k.name ? " (" + k.name + ")" : ""))}&dates=${z(d)}/${z(e)}&details=${encodeURIComponent("LiquiDate pickup. Price " + (money(it.price) || "free"))}`; $("pkCal").hidden = false; } else $("pkCal").hidden = true;
  renderSlots(it, k);
}
function savePick(patch){ cur = {...cur, pick: {...(cur.pick || {}), ...patch}}; save(cur); renderPick(); }
$("pkName").addEventListener("change", () => savePick({name: $("pkName").value.trim().slice(0, 40)}));
$("pkAt").addEventListener("change", () => savePick({at: $("pkAt").value}));
$("pkSpot").addEventListener("change", () => savePick({spot: $("pkSpot").value}));
$("pkPublic").addEventListener("change", () => savePick({place: $("pkPublic").value.trim().slice(0, 100)}));
$("pkPropose").onclick = async () => { const k = cur.pick || {}; const when = fmtWhen(k.at);
  const t = `Hi${k.name ? " " + k.name : ""}! ${when ? `Does ${when} work for picking up the ${cur.title}?` : `When can you pick up the ${cur.title}?`}${cur.status !== "free" && cur.price ? ` It's ${money(cur.price)}${payLinks(cur).length ? ", cash or " + payLinks(cur).map(x => x[0]).join(" or ") : ", cash"}.` : ""} Reply to confirm and I'll send the ${(k.spot || "home") === "public" ? "meeting spot" : "address"}.`;
  toast(await copy(t) ? "Copied. Paste it to the buyer." : "Couldn't copy."); };
$("pkConfirm").onclick = () => { savePick({ok: Date.now()}); toast("Confirmed. Now copy the address for them."); };
$("pkAddr").onclick = async () => { const k = cur.pick || {}; const where = (k.spot || "home") === "public" ? (k.place || "") : HOME;
  if (!where) { toast((k.spot || "home") === "public" ? "Type the meeting spot first." : "Add your pickup address in Setup first."); return; }
  const t = `See you ${fmtWhen(k.at) || "soon"}. ${(k.spot || "home") === "public" ? "Meet at" : "Address"}: ${where}. Please message me when you're on your way.${cur.logi && (cur.logi.people > 1 || cur.logi.vehicle === "Truck or van") ? ` Heads up: bring ${cur.logi.vehicle === "Truck or van" ? "a truck or van" : "enough room"}${cur.logi.people > 1 ? " and a helper" : ""}.` : ""}`;
  toast(await copy(t) ? "Address message copied." : "Couldn't copy."); };

/* ---------- scam and lowball filter ---------- */
const FLAGS = [
  [/\b(verification|verify|google voice|6[- ]?digit)\b.*\bcode\b|\bcode\b.*\b(verify|verification|text(ed)?|sent)\b/i, "Asks for a verification code. This is the #1 Marketplace scam. Never share it."],
  [/\bzelle\b|\bcash ?app\b.*\b(business|upgrade)\b|\bupgrade\b.*\baccount\b/i, "Payment-app trick (Zelle or 'upgrade your account'). Take cash or pay in person only."],
  [/\b(cashier'?s?|certified) check\b|\bmoney order\b|\bcheck\b.*\bmail/i, "Check or money order. These bounce days later."],
  [/\bover ?pa(y|id)|\bextra\b.*\b(refund|send back)\b|\bsend (me )?(the )?(difference|change|rest)\b/i, "Overpayment refund scam."],
  [/\b(shipping|moving) (agent|company)\b|\bmy (mover|agent|courier)\b|\bpick ?up agent\b/i, "Fake shipping agent or mover."],
  [/\bpaypal\b.*\b(friends|family|invoice|email)\b/i, "PayPal email or invoice trick."],
  [/https?:\/\/|bit\.ly|tinyurl/i, "Contains a link. Don't click links from buyers."],
  [/\b(email|e-mail) me\b|@\w+\.\w+|\btext me (at|on)\b|\bwhats ?app\b|\btelegram\b/i, "Wants to move off the app. Scammers do this to avoid platform protection."],
  [/\b(out of town|offshore|abroad|overseas|deployed|at sea)\b/i, "Buyer 'out of town' and can't meet. Common scam setup."],
  [/\bdeposit\b.*\bhold\b|\bhold\b.*\bdeposit\b/i, "Deposit-to-hold request. Fine only if they pay in person."],
  [/\bis this (still )?available\??\s*$/i, "Just 'Is this available?'. Often a bot. Reply once and see if they engage."]
];
function floorOf(it){ return Number(it.floor) || Math.max(1, Math.round((it.fast || (it.price || 0) * 0.85) / 5) * 5); }
$("floor").addEventListener("change", () => { if (!cur) return; flush(); cur = {...cur, floor: Math.max(0, Number($("floor").value) || 0)}; save(cur); renderReplies(); });
$("chkMsg").onclick = () => {
  if (!cur) return; const t = $("buyerMsg").value.trim(), out = $("chkOut"); if (!t) { out.innerHTML = ""; return; }
  if (offFromText(t)) return;
  const hits = FLAGS.filter(([re]) => re.test(t)).map(([, m]) => m);
  const nums = [...t.matchAll(/\$\s?(\d{1,6}(?:\.\d{2})?)|\b(\d{1,6})\s?(?:dollars|bucks|cash)\b|\b(?:do|take|offer|give you|pay)\s+\$?(\d{1,6})\b/gi)].map(m => Number(m[1] || m[2] || m[3])).filter(n => n > 0 && n < 1e6);
  const offer = nums.length ? Math.min(...nums) : 0, fl = floorOf(cur), p = Number(cur.price) || 0;
  let cls = "ok", head = "Looks normal.", reply = "", reply2 = "", nope = "";
  const scam = hits.filter(h => !/^Just/.test(h));
  // offer coach: counter halfway between their offer and your price, never under your floor or quick-sale price
  const q = Number(cur.tiers?.quick?.price) || 0, r5 = v => Math.round(v / 5) * 5 || Math.round(v), counter = Math.min(p, Math.max(fl, q, r5((offer + p) / 2)));
  let coach = "";
  if (scam.length) { cls = "bad"; head = "Likely scam. Don't reply with personal info, codes or links."; reply = "Sorry, cash or in-app payment at pickup only."; }
  else if (offer && offer < fl) { cls = "warn"; head = `Lowball: ${money(offer)} is under your floor of ${money(fl)}.`; reply = `Thanks so much for the offer! I can't go quite that low, but I could do ${money(counter)} if that works for you.`; coach = `Coach: counter at ${money(counter)}${q ? ` (quick-sale price ${money(q)})` : ""}, or send a polite no.`; nope = `Thanks for the offer! I'm going to pass at ${money(offer)}, but I appreciate you asking. If my price changes, I'll let you know.`; }
  else if (offer && offer < p) { head = `Fair offer: ${money(offer)} is at or above your floor (${money(fl)}).`; const ask2 = r5((offer + p) / 2); coach = ask2 > offer && ask2 < p ? `Coach: take it if you want it gone, or counter at ${money(ask2)}. Buyers usually meet in the middle.${cur.tiers?.patient?.days ? ` Waiting for full price may take ~${cur.tiers.patient.days} days.` : ""}` : ""; reply = `Deal at ${money(offer)}. ${cur.ship === "local" || cur.status === "free" ? "When can you pick it up?" : "Send the offer through the listing and I'll accept."}`; if (coach) reply2 = `Thanks for the offer! Could you do ${money(ask2)}? If so, it's yours.`; }
  else if (hits.length) { cls = "warn"; head = hits[0]; reply = cur.status === "sold" ? "Sorry, it's sold. Thanks for asking!" : cur.status === "pending" ? "Someone's coming to pick it up. If it falls through, I'll message you first." : `Yes, it's available.${cur.ship === "local" ? " When can you pick it up?" : ""}`; }
  out.innerHTML = `<div class="scan ${cls}"><b>${esc(head)}</b>${scam.length > 1 || (scam.length && hits.length > 1) ? `<ul style="margin:6px 0 0 18px;padding:0">${hits.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : scam.length ? `<div>${esc(scam[0])}</div>` : ""}${reply ? `<div class="chips" style="margin-top:8px"><button class="small" id="chkCopy">Copy reply</button>${nope ? `<button class="small" id="chkNope">Copy: polite no</button>` : ""}</div>` : ""}</div>`;
  if (coach) out.insertAdjacentHTML("beforeend", `<p class="why coach" style="margin:6px 0 0">${esc(coach)}</p><p class="note" style="margin:2px 0 0">${esc(reply2 || reply)}</p>${reply2 ? `<button class="small" id="chkCounter">Copy counteroffer</button>` : ""}`);
  if ($("chkCounter")) $("chkCounter").onclick = async () => toast(await copy(reply2) ? "Counteroffer copied." : "Couldn't copy.");
  if (reply) $("chkCopy").onclick = async () => toast(await copy(reply) ? "Reply copied." : "Couldn't copy.");
  if (nope) $("chkNope").onclick = async () => toast(await copy(nope) ? "Polite no copied." : "Couldn't copy.");
};

/* ---------- weekly report ---------- */
function weekReport(){
  const now = Date.now(), wk = now - 7 * 864e5, pool = mine();
  const sold = pool.filter(x => x.status === "sold" && (x.soldAt || x.updated || 0) >= wk), gone = pool.filter(x => x.status === "gone" && (x.goneAt || x.updated || 0) >= wk);
  const soldSum = sold.reduce((a, x) => a + (Number(x.soldFor) || 0), 0);
  const keep = sold.reduce((a, x) => { const k = Object.keys(x.posted || {})[0] || x.site; return a + Math.max(0, (Number(x.soldFor) || 0) - feeFor(k, Number(x.soldFor) || 0) - (x.payer === "seller" && shipsOn(x, k) ? (x.logi?.cost || 0) : 0)); }, 0);
  const newL = pool.filter(x => (x.listedAt || 0) >= wk).length, live = pool.filter(x => x.status === "posted" || x.status === "pending");
  const days = sold.filter(x => x.listedAt && x.soldAt).map(x => (x.soldAt - x.listedAt) / 864e5), avg = days.length ? days.reduce((a, b) => a + b, 0) / days.length : 0;
  const stale = live.filter(x => x.listedAt && now - x.listedAt > 14 * 864e5);
  const bySite = {}; for (const x of sold) { const k = Object.keys(x.posted || {})[0] || x.site; bySite[k] = (bySite[k] || 0) + (Number(x.soldFor) || 0); }
  const best = Object.entries(bySite).sort((a, b) => b[1] - a[1])[0];
  const allSold = pool.filter(x => x.status === "sold").reduce((a, x) => a + (Number(x.soldFor) || 0), 0);
  const people = NAMES().length > 1 && me === "*" ? NAMES().map(n => [n, items.filter(x => ownerOf(x) === n && x.status === "sold" && (x.soldAt || 0) >= wk).reduce((a, x) => a + (Number(x.soldFor) || 0), 0)]) : [];
  const rows = [["Sold this week", `${sold.length} · ${money(soldSum) || "$0"}`], ["You kept (after fees)", money(keep) || "$0"], ["Given away", String(gone.length)], ["Newly listed", String(newL)], ["Still listed", `${live.length} · ${money(live.reduce((a, x) => a + (Number(x.price) || 0), 0)) || "$0"}`], ["Average days to sell", avg ? avg.toFixed(1) : "–"], ["Best site this week", best ? `${SITES[best[0]]?.short || SITES[best[0]]?.name || best[0]} (${money(best[1])})` : "–"], ["Sold all time", money(allSold) || "$0"], ...people.map(([n, v]) => [`${n} this week`, money(v) || "$0"])];
  const todo = [...stale.slice(0, 5).map(x => `Drop the price on ${x.title} (listed ${Math.round((now - x.listedAt) / 864e5)} days)`), ...pool.filter(x => x.status === "draft").slice(0, 3).map(x => `Post ${x.title}`), ...pool.filter(inReview).filter(x => x.status === "review").slice(0, 3).map(x => `Review ${x.title} from ${ownerOf(x)}`)];
  const text = `LiquiDate weekly report (${new Date(wk).toLocaleDateString()} – ${new Date(now).toLocaleDateString()})\n` + rows.map(([a, b]) => `${a}: ${b}`).join("\n") + (todo.length ? "\n\nTo do:\n- " + todo.join("\n- ") : "");
  return {rows, todo, text};
}
$("roomFilter").onchange = () => render();
const HAVE = ["inv", "keep", "draft", "review", "changes", "posted", "pending", "free"];
// Deep link to one item: scan on another device signed in to the same account and it opens there.
const itemLink = it => `${location.origin}${location.pathname}#item=${encodeURIComponent(it.id)}`;
function showHandoff(it){
  ask(`<h2 style="margin-top:0">Open this item on another device</h2>${qrSvg(itemLink(it))}<p class="why">Scan with your other phone or computer. It opens this item there when you're signed in to the same account.</p><div class="chips"><button class="small" id="hoCopy">Copy link</button><button id="mNo">Done</button></div>`, null);
  $("hoCopy").onclick = async () => toast(await copy(itemLink(it)) ? "Link copied." : "Couldn't copy.");
}
function openDeepLink(){
  if (deepDone) return; const m = location.hash.match(/item=([^&]+)/); if (!m) { deepDone = true; return; }
  const it = items.find(x => x.id === decodeURIComponent(m[1])); if (!it) return;
  deepDone = true; history.replaceState(null, "", location.pathname + location.search); openEditor(it);
}
// A printable sheet of tags for the items on screen: price, title, and a QR (pay at the exact price, or the item link).
async function tagSheet(list){
  const its = list.filter(x => !["sold", "gone"].includes(x.status)); if (!its.length) { toast("No items to tag on this tab."); return; }
  const el = document.createElement("section"); el.id = "insReport";
  el.innerHTML = `<div class="bar"><button class="go small" id="insPrint" style="width:auto">Print tags</button><button class="small" id="insClose">Close</button></div><h1>Item tags</h1><p style="font-size:12px;color:#555">Cut them out and tape one to each item. Buyers scan to pay you at the tag price${payLinks({price: 1}).length ? "" : " (add Venmo, Cash App or PayPal in Setup to put a pay code on each tag)"}.</p>
    <div class="tagsheet">${its.map(x => { const L = x.status !== "free" ? payLinks(x) : []; return `<div class="ptag"><div class="pp">${x.status === "free" ? "FREE" : esc(money(x.price) || "")}</div><div class="pt">${esc((x.title || "").slice(0, 70))}</div>${qrSvg(L.length ? L[0][1] : itemLink(x))}<div class="pc">${L.length ? "Scan to pay with " + esc(L[0][0]) : "Ask me about this one"} · #${esc((x.id || "").slice(-4).toUpperCase())}</div></div>`; }).join("")}</div>`;
  document.body.append(el);
  el.querySelector("#insClose").onclick = () => el.remove();
  el.querySelector("#insPrint").onclick = () => { document.body.classList.add("printing"); setTimeout(() => { window.print(); document.body.classList.remove("printing"); }, 50); };
}
async function insuranceReport(){
  const its = items.filter(x => HAVE.includes(x.status));
  if (!its.length) { toast("Nothing in your inventory yet."); return; }
  busy("Building your insurance report…", {pct: 20});
  const byRoom = {}; for (const x of its) (byRoom[x.ins?.room || "No room set"] ||= []).push(x);
  const tot = arr => arr.reduce((a, x) => a + (Number(x.ins?.repl) || 0), 0), res = arr => arr.reduce((a, x) => a + (Number(x.price) || 0), 0);
  const pics = async x => { try { const ph = photosOf(x).slice(0, 4); if (ph.length) return ph.map(p => p.thumb).filter(t => typeof t === "string"); } catch {} return x.thumb ? [x.thumb] : []; };
  let html = "";
  for (const [room, arr] of Object.entries(byRoom).sort()) {
    const rowsH = [];
    for (const x of arr) { const I = x.ins || {}, th = await pics(x);
      rowsH.push(`<tr><td>${th.map(t => `<img alt="" src="${esc(t)}">`).join("")}</td><td><b>${esc(x.title)}</b><br>${esc([I.brand, I.model].filter(Boolean).join(" "))}${I.serial ? `<br>Serial: ${esc(I.serial)}` : ""}<br>Condition: ${esc(x.cond || "")}${x.box ? ", original box" : ""}${I.note ? `<br>${esc(I.note)}` : ""}</td><td>${esc(I.bought || "")}${I.paid ? `<br>${esc(money(I.paid))}` : ""}</td><td class="num">${I.repl ? esc(money(I.repl)) : "?"}</td><td class="num">${x.price ? esc(money(x.price)) : ""}</td></tr>`); }
    html += `<h2>${esc(room)} <span style="font-weight:400">(${arr.length} item${arr.length === 1 ? "" : "s"}, replacement ${esc(money(tot(arr)) || "$0")})</span></h2><table><tr><th>Photos</th><th>Item</th><th>Bought</th><th class="num">Replace new</th><th class="num">Resale</th></tr>${rowsH.join("")}</table>`;
  }
  busy();
  const el = document.createElement("section"); el.id = "insReport";
  el.innerHTML = `<div class="bar"><button class="go small" id="insPrint" style="width:auto">Print or save as PDF</button><button class="small" id="insCsv">Download spreadsheet</button><button class="small" id="insClose">Close</button></div>
    <h1>Home inventory for insurance</h1><p>${esc(PL.ctx?.hhName || "Household")}${A.city ? " · " + esc(A.city) : ""} · ${esc(new Date().toLocaleDateString())}<br><b>${its.length} items · replacement value ${esc(money(tot(its)) || "$0")}</b> · estimated resale ${esc(money(res(its)) || "$0")}</p>
    <p style="font-size:12px;color:#555">Replacement values are AI estimates of what a new equivalent costs today unless edited. Check them against receipts for high-value items.</p>${html}`;
  document.body.append(el);
  el.querySelector("#insClose").onclick = () => el.remove();
  el.querySelector("#insPrint").onclick = () => { document.body.classList.add("printing"); setTimeout(() => { window.print(); document.body.classList.remove("printing"); }, 50); };
  el.querySelector("#insCsv").onclick = () => $("sheetGo").click();
}
$("insBtn").onclick = insuranceReport;
$("garageBtn").onclick = () => garageSale();
$("taxBtn").onclick = () => showTax();
$("tagsBtn").onclick = () => tagSheet(mine().filter(x => x.status === filter || (filter === "draft" && x.status === "posted")));
$("repBtn").onclick = () => {
  const r = weekReport();
  ask(`<div class="rep"><h2 style="margin-top:0">Your week</h2><table>${r.rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>${r.todo.length ? `<h3 style="margin:12px 0 4px">Next up</h3><ul style="margin:0 0 0 18px;padding:0">${r.todo.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}</div><div class="chips" style="margin-top:12px"><button id="mNo">Done</button><button class="yel" id="mYes">Copy report</button></div>`,
    async () => toast(await copy(r.text) ? "Report copied. Paste it anywhere." : "Couldn't copy."));
};

/* ---------- bundles ---------- */
async function makeBundle(){
  const its = items.filter(x => picked.has(x.id));
  if (its.length < 2) { toast("Pick at least 2 items."); return; }
  const sum = its.reduce((a, x) => a + (Number(x.price) || 0), 0);
  let it = {id: newId(), who: ownerOf(its[0]), status: "draft", posted: {}, created: Date.now(), thumb: its[0].thumb, bundleOf: its.map(x => x.id), notes: [], ship: its.some(x => x.ship === "local") ? "local" : "ship",
    title: `Lot of ${its.length}: ` + its.map(x => x.title.split(/[,(–-]/)[0].trim()).join(", ").slice(0, 90), price: Math.max(5, Math.round(sum * 0.75 / 5) * 5), cond: "Good", cat: its[0].cat || "Bundle", site: "facebook", also: ["craigslist"],
    desc: "Selling these together as one lot:\n" + its.map(x => `- ${x.title} (${x.cond})`).join("\n"), why: "Cheap items move faster together.", search: its[0].search || its[0].title};
  if (sample) {
    busy("Writing the bundle listing…");
    try {
      const f = await draft([], `This is a BUNDLE: sell these ${its.length} separate items together as ONE lot, priced below the sum of their individual prices (${money(sum)}) so it moves fast. Items:\n` + its.map(x => `- ${x.title}, ${x.cond}, about ${money(x.price)}. ${x.desc.slice(0, 200)}`).join("\n") + (it.ship === "local" ? "\n" + SHIPTXT.local : ""));
      it = {...it, ...f, ship: it.ship}; fixSite(it);
    } catch (e) { toast(errMsg(e) || "Wrote a simple bundle listing. Tap Update to improve it."); }
    finally { busy(); }
  }
  photoMem[it.id] = its.flatMap(x => photoMem[x.id] || []);
  for (const x of its) await save({...x, status: "bundled", bundledInto: it.id});
  await save(it); bundling = false; picked.clear(); render(); openEditor(it);
}

/* ---------- pile ---------- */

// Cheap items (under $25) in the same category sell faster as one lot.
function bundleIdea(list){
  const g = {};
  for (const x of list) { if (x.bundleOf || !(Number(x.price) > 0 && Number(x.price) < 25 || x.low_value === "bundle")) continue; const c = String(x.cat || "other").toLowerCase().split(/[,/>]/)[0].trim() || "other"; (g[c] ||= []).push(x); }
  const best = Object.entries(g).filter(([, a]) => a.length >= 2).sort((a, b) => b[1].length - a[1].length)[0];
  return best ? {cat: best[0], ids: best[1].map(x => x.id), sum: best[1].reduce((a, x) => a + (Number(x.price) || 0), 0)} : null;
}
function setTab(f){ tabPicked = true; filter = f; bundling = false; picked.clear(); [...$("tabs").children].forEach(x => x.setAttribute("aria-pressed", x.dataset.f === f)); render(); }
$("tabs").onclick = e => { const b = e.target.closest("button"); if (b) setTab(b.dataset.f); };
const sellStatus = () => ROLE === "member" ? "review" : "draft";
async function decide(ids, d){
  for (const id of ids) { const x = items.find(i => i.id === id); if (!x) continue; const n = {...x, decidedAt: Date.now()};
    if (d === "sell") n.status = sellStatus(); else if (d === "keep") n.status = "keep"; else if (d === "free") { n.status = "free"; n.prevShip = n.ship; fixSite(n); } else if (d === "inv") n.status = "inv";
    await save(n); }
  render();
  toast(ids.length > 1 ? `${ids.length} items moved to ${d === "sell" ? (ROLE === "member" ? "Waiting for OK" : "To post") : "Keeping"}.` : d === "sell" ? (ROLE === "member" ? "Sent to the owner for an OK." : "Moved to To post.") : d === "keep" ? "Keeping it. It stays in your inventory." : "Moved to the free pile.");
}
$("invBar").onclick = e => { const ids = mine().filter(x => x.status === "inv").map(x => x.id);
  if (e.target.id === "sellAll") ask(`<h2 style="margin-top:0">Sell all ${ids.length}?</h2><p>They move to To post, with prices and listings ready.</p><div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto">Sell all</button></div>`, () => decide(ids, "sell"));
  if (e.target.id === "keepAll") decide(ids, "keep");
  if (e.target.id === "earnGo") $("earnBtn").click();
  if (e.target.id === "relistGo") { const it = items.find(x => x.id === e.target.dataset.id); if (it) { openEditor(it); setTimeout(() => $("nudge").scrollIntoView({behavior: "smooth", block: "center"}), 150); } } };
/* ---------- profit at a glance on the Sold tab, and one-tap relist for listings that went stale ---------- */
function soldBar(){
  const R = earnRows().filter(r => r.got && mine().some(y => y.id === r.x.id)); if (!R.length) return "";
  const kept = R.reduce((a, r) => a + r.net, 0), P = R.filter(r => r.profit !== null), pr = P.reduce((a, r) => a + r.profit, 0);
  return `<div><b class="money">${esc(money(kept) || "$0")}</b> kept from ${R.length} sale${R.length === 1 ? "" : "s"}${P.length ? `, <b>${esc(pr < 0 ? "−" + money(-pr) : money(pr) || "$0")}</b> profit over cost` : ""}.</div><div class="chips"><button class="small" id="earnGo">Earnings and taxes</button></div>`;
}
if (window.liqT) Object.assign(window.liqT, {cleanPlan, cleanDraw, upcLookup, repost});
const RELIST_DAYS = 7;
const staleOf = () => mine().filter(x => x.status === "posted" && Date.now() - (x.listedAt || x.created || Date.now()) > RELIST_DAYS * DAY).sort((a, b) => (a.listedAt || a.created) - (b.listedAt || b.created));
function staleBar(){
  const st = staleOf(); if (!st.length) return "";
  return `<div><b>${st.length} listing${st.length === 1 ? " is" : "s are"} over a week old.</b> A relist shows up near the top again.</div><div class="chips"><button class="small yel" id="relistGo" data-id="${esc(st[0].id)}">Relist ${esc(st[0].title.slice(0, 26))}</button></div>`;
}
$("list").onclick = e => {
  const dec = e.target.closest("[data-dec]"); if (dec) { e.stopPropagation(); decide([dec.dataset.did], dec.dataset.dec); return; }
  const b = e.target.closest("[data-id]"); if (!b) return;
  if (bundling) { const id = b.dataset.id; picked.has(id) ? picked.delete(id) : picked.add(id); render(); return; }
  flush(); openEditor(items.find(x => x.id === b.dataset.id));
};

// Swipe a row: right sells it (Undecided) or starts posting (To post), left opens it to edit.
(() => {
  const L = $("list"); let sx = 0, sy = 0, el = null, dx = 0, on = false, swiped = 0;
  const act = x => ({inv: "Sell", draft: "Post", review: "", changes: ""}[x.status]);
  L.addEventListener("pointerdown", e => { if (bundling || e.pointerType === "mouse" && e.button) return; el = e.target.closest(".item[data-id]"); if (!el) return; sx = e.clientX; sy = e.clientY; dx = 0; on = false; });
  window.addEventListener("pointermove", e => {
    if (!el) return; const mx = e.clientX - sx, my = e.clientY - sy;
    if (!on) { if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { el = null; return; } if (Math.abs(mx) < 14) return; on = true; el.setPointerCapture?.(e.pointerId); }
    dx = mx; const it = items.find(x => x.id === el.dataset.id), r = dx > 0 ? act(it || {}) : "Edit";
    el.style.transform = `translateX(${dx > 0 && !r ? Math.min(dx, 20) : dx}px)`; el.classList.add("swiping");
    el.dataset.sw = Math.abs(dx) > 90 && r ? (dx > 0 ? "go" : "ed") : ""; el.style.setProperty("--swl", JSON.stringify(dx > 0 ? (r ? r + " ›" : "") : "‹ Edit"));
  });
  const end = async () => {
    const x = el; el = null; if (!x || !on) return; on = false; swiped = Date.now();
    const go = x.dataset.sw; x.style.transform = ""; x.classList.remove("swiping"); x.dataset.sw = "";
    const it = items.find(i => i.id === x.dataset.id); if (!it || !go) return;
    try { localStorage.setItem("liq-swiped", "1"); } catch {}
    if (go === "ed") { flush(); openEditor(it); return; }
    if (it.status === "inv") { decide([it.id], "sell"); return; }
    if (it.status === "draft") { flush(); openEditor(it); postAll(); }
  };
  window.addEventListener("pointerup", end); window.addEventListener("pointercancel", () => { if (el) { el.style.transform = ""; el.classList.remove("swiping"); } el = null; on = false; });
  L.addEventListener("dragstart", e => e.preventDefault());
  L.addEventListener("click", e => { if (Date.now() - swiped < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
$("bundleBar").onclick = e => {
  if (e.target.id === "bundleGo") makeBundle();
  if (e.target.id === "bundleOn") { bundling = true; picked.clear(); render(); }
  if (e.target.id === "spreadWk") { spreadWeek(); return; }
  if (e.target.id === "bundleIdea") { bundling = true; picked = new Set(e.target.dataset.ids.split(",")); render(); toast("Picked the cheap items that go well together. Tap to change, then Bundle."); }
  if (e.target.id === "bundleOff") { bundling = false; picked.clear(); render(); }
};
// Shoot screen: what you just added, as photos you can tap (so a photo split into 5 pedals shows 5 pedals)
function renderRecent(){
  const el = $("recent"); if (!el) return;
  const list = mine().filter(x => x.created && Date.now() - x.created < 6 * 3600e3 && !["gone"].includes(x.status)).sort((a, b) => b.created - a.created).slice(0, 20);
  el.hidden = !list.length;
  el.innerHTML = list.length ? `<div class="rh"><b>Just added</b><span class="why">${list.length} item${list.length === 1 ? "" : "s"} · tap to open</span></div><div class="rrow">${list.map(x => `<button class="rc" data-id="${esc(x.id)}">${typeof x.thumb === "string" && x.thumb.startsWith("data:image/") ? `<img alt="" src="${esc(x.thumb)}">` : `<span class="ph"></span>`}<span class="rt">${esc(String(x.title || "Item").slice(0, 28))}</span><span class="rp">${x.price ? money(x.price) : "—"} · ${esc({inv: "decide", draft: "post", posted: "listed", pending: "buyer", sold: "sold", free: "free", keep: "keep"}[x.status] || "")}</span></button>`).join("")}</div>` : "";
}
$("recent").addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (!b) return; const it = items.find(x => x.id === b.dataset.id); if (it) openEditor(it); });
$("stats").addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (!b) return; if (b.dataset.go === "shoot") { showView("vShoot"); return; } showView("vPile"); setTab(b.dataset.go); });
// One line at the top of an item: where it is on the way to a sale, and the one thing to do next.
function renderFlow(){
  const it = cur, el = $("edFlow"); if (!el || !it) return;
  const st = it.status, steps = ["Photos", "Listing", "Decide", "Post", "Sold"];
  const at = {inv: 2, keep: 2, review: 2, changes: 2, draft: 3, posted: 4, pending: 4, sold: 5, gone: 5, free: 3}[st] ?? 2;
  const next = {inv: ["Sell it", "sell"], draft: ["Post it", "post"], posted: ["Mark sold", "sold"], pending: ["Mark sold", "sold"], free: ["It's gone", "gone"]}[st];
  el.innerHTML = `<ol class="flow">${steps.map((x, i) => `<li class="${i < at ? "ok" : i === at ? "now" : ""}">${i < at ? "✓ " : ""}${x}</li>`).join("")}</ol>` + (next ? `<button class="go" id="flowNext">Next: ${esc(next[0])} ›</button>` : st === "sold" ? `<p class="why" style="margin:6px 0 0">Sold${it.soldFor ? " for " + money(it.soldFor) : ""}. Done.</p>` : "");
  el.dataset.next = next ? next[1] : "";
}
$("edFlow").addEventListener("click", e => {
  if (e.target.id !== "flowNext" || !cur) return; const n = $("edFlow").dataset.next; flush();
  if (n === "post") { if (allTodo(cur).length) $("posts").scrollIntoView({behavior: "smooth", block: "center"}); else toast("Already posted on your sites."); return; }
  $("statusBtns").querySelector(`[data-s="${n}"]`)?.click();
});
function render(){
  renderWho(); renderPeople(); try { renderDups(mine()); renderTakedown(); if (typeof renderPkSoon === "function") renderPkSoon(); if (typeof renderDue === "function") renderDue(); } catch (e) { reportErr(e); } if (!deepDone && items.length) setTimeout(openDeepLink, 0); if (items.some(x => x.status === "posted")) setTimeout(autoDrops, 0);
  const pool = mine(), by = (...s) => pool.filter(x => s.includes(x.status));
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(x[f]) || 0), 0);
  const drops = by("posted").filter(dropInfo).length;
  // The header is the road to a sale: shoot › decide › post › listed › sold. Tap a step to see those items.
  const shooting = itemNums().length, arrow = `<i class="arr">›</i>`;
  $("stats").innerHTML = [`<button class="stat" data-go="shoot"><b>${shooting}</b>shooting</button>`, `<button class="stat" data-go="inv"><b>${by("inv").length}</b>to decide${by("inv").length ? " · " + (money(sum(by("inv"), "price")) || "$0") : ""}</button>`, `<button class="stat" data-go="draft"><b>${by("draft").length}</b>to post</button>`, `<button class="stat" data-go="posted"><b>${by("posted").length}</b>listed · ${money(sum(by("posted"), "price")) || "$0"}</button>`, ...(by("pending").length ? [`<button class="stat" data-go="pending"><b>${by("pending").length}</b>buyer coming</button>`] : []), `<button class="stat" data-go="sold"><b>${money(sum(by("sold"), "soldFor")) || "$0"}</b>sold (${by("sold").length})</button>`].join(arrow) + (drops ? `<button class="stat hot" data-go="posted"><b>${drops}</b>need a price drop</button>` : "");
  renderRecent();
  const revN = (ROLE === "owner" ? items : pool).filter(inReview).length;
  const inv = by("inv"), invVal = sum(inv, "price");
  if (!tabPicked && pool.length && filter === "inv" && !inv.length) { const f = ["draft", "posted", "pending", "keep"].find(f => by(f).length); if (f) { filter = f; [...$("tabs").children].forEach(x => x.setAttribute("aria-pressed", x.dataset.f === f)); } }
  const counts = {inv: inv.length, keep: by("keep").length, review: revN, draft: by("draft").length, posted: by("posted").length, pending: by("pending").length, sold: by("sold", "gone").length, free: by("free").length};
  const rt = $("tabs").querySelector('[data-f="review"]'); rt.hidden = !revN; if (!revN && filter === "review") { filter = "draft"; [...$("tabs").children].forEach(x => x.setAttribute("aria-pressed", x.dataset.f === "draft")); }
  for (const b of $("tabs").children) { const c = counts[b.dataset.f]; b.innerHTML = esc({inv: "Undecided", keep: "Keeping", review: ROLE === "member" ? "Waiting for OK" : "Needs your OK", draft: "To post", posted: "Listed", pending: "Buyer coming", sold: "Sold", free: "Free pile"}[b.dataset.f]) + (c ? ` <span class="ct">${c}</span>` : ""); }
  const bpN = ROLE === "owner" && revN ? revN : (counts.inv || counts.draft); const bp = $("bPile"); bp.hidden = !bpN; bp.textContent = bpN;
  const rooms = [...new Set(items.map(x => x.ins?.room).filter(Boolean))].sort();
  $("roomList").innerHTML = rooms.map(r => `<option value="${esc(r)}">`).join("");
  $("shelfList").innerHTML = [...new Set(items.map(x => x.ins?.spot).filter(Boolean))].sort().slice(0, 60).map(r => `<option value="${esc(r)}">`).join("");
  const rf = $("roomFilter"); if (rooms.length) { const v = rf.value; rf.innerHTML = `<option value="">All rooms</option>` + rooms.map(r => `<option${r === v ? " selected" : ""}>${esc(r)}</option>`).join(""); } rf.hidden = !rooms.length;
  const inRoom = x => !rf.value || x.ins?.room === rf.value;
  const rows = (filter === "sold" ? by("sold", "gone") : filter === "review" ? (ROLE === "owner" ? items : pool).filter(inReview) : by(filter)).filter(inRoom);
  $("invBar").innerHTML = (typeof bgCount === "function" && bgCount() ? `<div class="why">AI is writing ${bgCount()} more item${bgCount() === 1 ? "" : "s"}…</div>` : "") + (filter === "inv" && inv.length ? `<div><b>${inv.length} item${inv.length === 1 ? "" : "s"}</b> worth about <b>${money(invVal) || "$0"}</b>. Swipe right to sell, left to edit.</div><div class="chips"><button class="go small" id="sellAll">Sell all ${inv.length}</button><button class="small" id="keepAll">Keep all</button></div>` : filter === "sold" ? soldBar() : filter === "posted" ? staleBar() : "");
  $("bundleBar").innerHTML = filter !== "draft" || by("draft").length < 2 ? "" : bundling
    ? `<span>Tap items to bundle (${picked.size} picked)</span><button class="go small" id="bundleGo" ${picked.size < 2 ? "disabled" : ""}>Bundle ${picked.size}</button><button class="small" id="bundleOff">Cancel</button>`
    : `<button class="small" id="bundleOn">Bundle cheap items</button><button class="small" id="spreadWk">Spread over the week</button>${(() => { const g = bundleIdea(by("draft")); return g ? `<button class="small yel" id="bundleIdea" data-ids="${esc(g.ids.join(","))}">Suggested: bundle ${g.ids.length} ${esc(g.cat)} items, about ${money(g.sum)}</button>` : ""; })()}`;
  $("list").innerHTML = rows.length ? rows.map(x => {
    const where = x.status === "pending" && x.pick?.at ? `Pickup ${fmtWhen(x.pick.at)}${x.pick.name ? " · " + x.pick.name : ""}${x.pick.ok ? " ✓" : " (not confirmed)"}` : x.status === "review" ? (ROLE === "member" ? "Waiting for OK" : "Needs your OK") : x.status === "changes" ? "Sent back: " + (x.reviewNote || "needs changes") : x.status === "sold" ? `Sold ${money(x.soldFor)}` : x.status === "gone" ? "Given away" : x.status === "posted" || x.status === "pending" ? "On " + Object.keys(x.posted||{}).map(k => SITES[k]?.name || k).join(", ") : x.status === "free" ? "Free pile" : x.status === "keep" ? "Keeping" : x.status === "inv" ? `Worth about ${money(x.price) || "?"}${x.low && x.high ? ` (${money(x.low)} to ${money(x.high)})` : ""}${x.ins?.repl ? ` · new ${money(x.ins.repl)}` : ""}` : "Best on " + (SITES[x.site]?.name || "");
    const tags = [x.auction && x.status === "draft" ? "Auction pick" : "", x.ship === "local" ? "Pickup only" : "", (x.ins?.room && !$("roomFilter").value) || x.ins?.spot ? "📍 " + ($("roomFilter").value ? x.ins?.spot || "" : whereIs(x)) : "", (x.multi || []).length > 1 && !x.multiDone ? `${x.multi.length} items in photo` : "", x.box ? "Original box" : "", x.bundleOf ? "Bundle" : "", x.status === "draft" && x.low_value === "bundle" ? "Bundle it?" : "", x.status === "draft" && x.low_value === "free" ? "Free pile?" : "", dropInfo(x) ? "Drop price" : "", x.status === "posted" && Date.now() - (x.listedAt || x.created || Date.now()) > RELIST_DAYS * DAY ? "Relist?" : "", x.postAt && x.status === "draft" ? "⏰ " + fmtWhen(x.postAt).replace(/:00/, "") : "", ...offRecent(x).map(([k, o]) => `Off ${SITES[k]?.short || SITES[k]?.name || k}: ${OFFWHY[o.why] || o.why}`)].filter(Boolean);
    const img = typeof x.thumb === "string" && x.thumb.startsWith("data:image/") ? `<img alt="" src="${esc(x.thumb)}">` : `<div class="ph"></div>`;
    return `<button class="item${picked.has(x.id) ? " sel" : ""}" data-id="${esc(x.id)}">${img}<div><div class="t">${esc(x.title)}</div>${NAMES().length > 1 && (me === "*" || x.status === "review") ? `<span class="tg">${esc(ownerOf(x))}</span>` : ""}<div class="m">${tags.map(g => `<span class="tg">${esc(g)}</span>`).join("")}${esc(where)}</div></div><div class="p">${x.status === "free" || x.status === "gone" ? "Free" : money(x.status === "sold" ? x.soldFor : x.price)}</div>${x.status === "inv" && !bundling ? `<div class="dec"><span role="button" tabindex="0" class="small go" data-dec="sell" data-did="${esc(x.id)}">Sell</span><span role="button" tabindex="0" class="small" data-dec="keep" data-did="${esc(x.id)}">Keep</span><span role="button" tabindex="0" class="small" data-dec="free" data-did="${esc(x.id)}">Donate / free</span></div>` : ""}</button>`;
  }).join("") : `<div class="empty">${{inv: "Nothing in your inventory yet. Go to Shoot and walk the pile.", keep: "Nothing marked to keep.", draft: "Nothing to sell yet. Pick Sell on items in Undecided.", posted: "Nothing listed yet.", pending: "No buyers on the way yet.", sold: "Nothing sold yet. Soon.", review: "Nothing waiting.", free: "Nothing in the free pile. Use Give away free on anything not worth selling."}[filter]}</div>`;
}

/* ---------- views ---------- */
function showView(v){
  if (v === "vSetup" && typeof renderAI === "function") { renderAI(); renderSetup(); }
  for (const s of document.querySelectorAll(".view")) s.hidden = s.id !== v;
  $("stats").hidden = v !== "vShoot"; // Inventory has its own status tabs; one row of counts is enough
  for (const b of document.querySelectorAll(".nav button")) b.toggleAttribute("aria-current", b.dataset.v === v), b.dataset.v === v ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  window.scrollTo({top: 0});
}
document.querySelector(".nav").addEventListener("click", e => { const b = e.target.closest("button[data-v]"); if (!b) return;
  // leaving Shoot with photos of an item counts as Done with item
  if (b.dataset.v !== "vShoot" && trayCount(curN) && autoWrite() && !meta[curN]?.sorting) { const was = curN; curN = nextN(); queueWrite(was); renderShot(); }
  showView(b.dataset.v); });
$("back").onclick = () => { flush(); if (undrill()) return; closeEditor(); };

/* ---------- setup guide ---------- */
const APPIDS = {"com.ebay.mobile": "282614216", "com.reverb.app": "674604876", "com.facebook.katana": "284882215", "com.google.android.gm": "422689480"};
const PLAY = id => IOS ? `https://apps.apple.com/app/id${APPIDS[id]}` : `https://play.google.com/store/apps/details?id=${id}`;
// What a setup QR opens. App store links go through LiquiDate (?app=…) so the phone that scans picks the App Store or Google Play itself.
const APP_URL = location.origin + location.pathname;
function scanUrl(u){
  const pkg = (u.match(/play\.google\.com\/store\/apps\/details\?id=([\w.]+)/) || [])[1] || Object.keys(APPIDS).find(k => u.includes("/id" + APPIDS[k]));
  return pkg ? `${APP_URL}?app=${pkg}` : u;
}
const GMAILQ = "from:(ebay.com OR reverb.com OR craigslist.org OR facebookmail.com)";
const STEPS = [
  {k: "ebay", t: "eBay", d: "For shippable items, auctions and parts. Reaches the whole US. Fee about 13% of the sale; buyer pays shipping.", s: [
    "Install the eBay app and sign in (or create a free account).",
    "In the app: My eBay → Settings → Notifications. Turn on messages, offers and purchases.",
    "Security: Account settings → Sign in and security → turn on 2-step verification."],
    a: [["Get the eBay app", PLAY("com.ebay.mobile")], ["Open eBay selling", "https://www.ebay.com/sl/prelist/suggest"]]},
  {k: "reverb", t: "Reverb", d: "For music gear. Buyers pay the most for pedals, amps and guitars. Fee about 8% plus payment fees. Skip if you have no music gear.", s: [
    "Install the Reverb app and sign in.",
    "Set up your shop's payout method in Shop settings so sales can pay you.",
    "Turn on notifications for messages and offers, and two-factor authentication in account settings."],
    a: [["Get the Reverb app", PLAY("com.reverb.app")], ["Open Reverb selling", "https://reverb.com/my/selling/listings/new"]]},
  {k: "facebook", t: "Facebook Marketplace", d: "Fastest sales, free for local pickup. Best for furniture, big or cheap items. 10 minutes to set up.", s: [
    `Open Marketplace in the Facebook app and set your location to ${A.city || "your town"}.`,
    "Settings → Notifications → Marketplace: turn everything on.",
    "Security: Settings → Accounts Center → Password and security → Two-factor authentication."],
    a: [["Get Facebook", PLAY("com.facebook.katana")], ["Open Marketplace selling", "https://www.facebook.com/marketplace/create/item"]]},
  {k: "craigslist", t: "Craigslist", d: "Backup for local pickup, free. No app needed.", s: [
    `Open the Craigslist account page in ${BROWSER} and create a free account (email only).`,
    "Sign in and tick \"stay logged in\".",
    IOS ? "Open Craigslist posting in Safari, tap Share → Add to Home Screen for one-tap access." : "Open Craigslist posting, then Chrome ⋮ menu → Add to Home screen for one-tap access."],
    a: [["Open Craigslist account", "https://accounts.craigslist.org/login"], ["Open posting page", "https://post.craigslist.org/"]]},
  {k: "alerts", t: "Phone alerts that actually ring", d: "So buyers don't wait on you.", s: [
    ...(IOS ? ["iPhone Settings → Notifications → eBay: Allow Notifications, Lock Screen, Banners, Sounds. Turn on Time Sensitive if shown. Repeat for Reverb and Facebook.",
      "If you use a Focus mode, add these apps to its allowed list so buyer messages get through."] : ["Android Settings → Apps → eBay → Notifications: set to Alerting and allow on lock screen. Repeat for Reverb and Facebook.",
    "Same screen → Battery → Unrestricted, so Android doesn't delay the alerts."])]},
  {k: "gmail", t: "Gmail selling alerts", d: "Catches Craigslist replies and anything the apps miss.", s: [
    "On your PC, open Gmail, paste the search below into the search box and press Enter.",
    "Click the filter icon in the search box → Create filter → Apply the label → New label \"Selling\". Also tick Never send it to Spam.",
    IOS ? "In the Gmail app on your iPhone: Settings → Notifications → All new mail. (Gmail on iPhone can't alert for just one label, so this is the reliable choice.)" : "In the Gmail app on your phone: Settings → your account → Manage labels → Selling → Label notifications on → Notify for every message.",
    ...(LIVE ? ["I also check your selling mail every 2 hours and message you in Claude if a buyer is waiting."] : [])],
    copy: GMAILQ, a: [["Get Gmail", PLAY("com.google.android.gm")]]},
  {k: "install", t: "Put LiquiDate on your home screen", d: "Opens like an app, works offline.", s: [
    IOS ? "In Safari, tap the Share button (square with an arrow), then Add to Home Screen. Open LiquiDate from the new icon from now on." : "In Chrome, tap the ⋮ menu, then Install app or Add to Home screen. Or tap Install below if it shows.",
    IOS ? "Sign in once inside the home screen app. iPhone keeps it separate from Safari." : "Allow camera access the first time you tap Quick shot."]},
  {k: "safety", t: "Stay safe and scam-free", d: "Read once.", s: [
    "Turn on 2-step verification for your Google account too.",
    "Never share a verification code a buyer asks for. That's the most common Marketplace scam.",
    "Take payment through the platform, or cash in person. No checks, no overpayment refunds.",
    "Meet at a police station safe-exchange spot for pricier items, and only share your address once a pickup time is set.",
    "Meet in daylight, bring someone along for big pickups, and set the item in a garage or porch instead of inviting strangers inside.",
    "Let the buyer look it over or test it before paying, count cash before they leave, and keep sold-listing messages until the sale is settled.",
    "Treat buyers the way you'd want to be treated: describe it honestly, answer questions straight, and keep the promises in your listing."],
    a: [["Google 2-step verification", "https://myaccount.google.com/signinoptions/two-step-verification"]]}
];
try { extras = JSON.parse(localStorage.getItem("liq-extras") || "{}"); } catch {}
try { setup = JSON.parse(localStorage.getItem("liq-setup") || "{}"); } catch {}
let setupDoc = null;
async function saveSetup(){ try { localStorage.setItem("liq-setup", JSON.stringify(setup)); localStorage.setItem("liq-extras", JSON.stringify(extras)); localStorage.setItem("liq-area", JSON.stringify(A)); } catch {} if (setupDoc) { try { await setupDoc.set({...setup, _extras: extras, _area: A, _people: PEOPLE}); } catch {} } }
function renderWho(){
  const N = ROLE === "member" ? [] : NAMES(), bar = $("whoBar"); bar.hidden = !N.length;
  if (!N.length) return;
  if (me !== "*" && !N.includes(me)) me = N[0];
  $("who").innerHTML = N.map(n => `<option value="${esc(n)}">${n === "Me" ? "My items" : esc(n) + "'s items"}</option>`).join("") + (N.length > 1 ? `<option value="*">Everyone</option>` : "");
  $("who").value = me;
  const sold = items.filter(x => x.status === "sold").reduce((a, x) => a + (Number(x.soldFor) || 0), 0);
  $("hhTot").textContent = N.length > 1 ? `Household sold ${money(sold) || "$0"}` : "";
}
$("who").addEventListener("change", () => { me = $("who").value; try { localStorage.setItem("liq-me", me); } catch {} picked.clear(); bundling = false; render(); });
function renderPeople(){
  $("ppl").innerHTML = PEOPLE.length ? PEOPLE.map(n => { const c = items.filter(x => ownerOf(x) === n).length; return `<span class="tg" style="font-size:14px;padding:6px 10px">${esc(n)} · ${c} item${c === 1 ? "" : "s"}${PEOPLE.length > 1 && !c ? ` <button data-rmp="${esc(n)}" style="min-height:0;padding:0 2px;margin-left:4px;background:none;border:0;color:inherit;font-weight:800" aria-label="Remove ${esc(n)}">✕</button>` : ""}</span>`; }).join("") : `<span class="why">Just you for now. Add names to split items by person.</span>`;
}
async function savePeople(){ try { localStorage.setItem("liq-people", JSON.stringify(PEOPLE)); } catch {} await saveSetup(); renderPeople(); render(); }
$("meName").addEventListener("change", async () => {
  myName = $("meName").value.trim().replace(/[<>"]/g, "").slice(0, 20);
  try { localStorage.setItem("liq-myname", myName); } catch {}
  if (dbRef && myUid) { try { await dbRef.doc("members/" + myUid).set({name: myName || "Family member", joined: Date.now()}); toast("Name saved."); } catch {} }
});
function setRoleUI(){
  const m = ROLE === "member";
  $("meNameWrap").hidden = !m;
  $("famWhy").textContent = m ? "You're adding items to a shared household. The owner approves each item before it's posted." : PL.mode === "local" ? "Sign in with an account to share a household with family. They add items, you approve them before they're posted." : ROLE === "owner" && Object.keys(MEM).length ? `Family members: ${Object.values(MEM).filter(Boolean).join(", ")}. Their new items land in Needs your OK.` : "Family scans the QR or enters the code after making their own account. You approve them, then approve their items before they post.";
  renderAcct(); renderHH();
  for (const id of ["aVenmo","aCash","aPp","aCity","aZip","aMetro","aCl"]) $(id).disabled = m;
}
$("pAdd").onclick = async () => {
  const n = $("pName").value.trim().replace(/[<>"]/g, ""); if (!n) return;
  if (PEOPLE.some(p => p.toLowerCase() === n.toLowerCase())) { toast(`${n} is already on the list.`); return; }
  const first = !PEOPLE.length; PEOPLE.push(n); $("pName").value = "";
  if (first) { me = n; try { localStorage.setItem("liq-me", me); } catch {} }
  await savePeople();
  toast(first ? `Added ${n}. Items you already have are ${n}'s.` : `Added ${n}. Switch people at the top.`);
};
$("ppl").addEventListener("click", async e => { const b = e.target.closest("[data-rmp]"); if (!b) return; PEOPLE = PEOPLE.filter(n => n !== b.dataset.rmp); if (me === b.dataset.rmp) me = PEOPLE[0] || ""; await savePeople(); });
const AF = {aCity: "city", aZip: "zip", aMetro: "metro", aCl: "cl", aVenmo: "venmo", aCash: "cash", aPp: "pp"};
function fillArea(){ for (const [id, k] of Object.entries(AF)) $(id).value = A[k] || ""; renderJoin(); }
function renderJoin(){ renderHH(); }
Object.keys(AF).forEach(id => $(id).addEventListener("change", async () => {
  for (const [i, k] of Object.entries(AF)) A[k] = $(i).value.trim();
  A.cl = (A.cl || "").toLowerCase(); A.cash = (A.cash || "").replace(/^\$/, ""); A.venmo = (A.venmo || "").replace(/^@/, "");
  renderJoin();
  await saveSetup(); renderQuick(); toast(items.length ? "Area saved." : "Area saved. Tap Start shooting at the top when you're ready.");
}));
fillArea(); renderPeople();
// Which selling site to set up first, from where the items in Inventory sell best.
const SITEK = ["facebook", "ebay", "reverb", "craigslist"];
const WSITES = [["facebook", "Facebook Marketplace", "Local, fast, free"], ["ebay", "eBay", "Ship anywhere"], ["reverb", "Reverb", "Music gear"], ["craigslist", "Craigslist", "Local backup"]];
function siteCounts(){
  const c = {facebook: 0, ebay: 0, reverb: 0, craigslist: 0};
  for (const x of items) { if (["sold", "gone", "donated", "keep"].includes(x.status)) continue; const k = x.site in c ? x.site : (x.tiers?.fair?.sites || [])[0]; if (k in c) c[k]++; }
  return c;
}
function setupOrder(){ const c = siteCounts(); return [...SITEK].sort((a, b) => (c[b] - c[a]) || (SITEK.indexOf(a) - SITEK.indexOf(b))); }
function startHere(){
  const my = Array.isArray(A.sites) && A.sites.length ? A.sites : SITEK, c = siteCounts(), o = setupOrder().filter(k => !setup[k] && my.includes(k)), n = k => STEPS.find(s => s.k === k).t;
  if (!o.length) return "";
  const tot = Object.values(c).reduce((a, b) => a + b, 0), f = o[0];
  const why = tot && c[f] ? `${c[f]} of your ${tot} item${tot === 1 ? "" : "s"} sell best there.` : f === "facebook" ? "It's free, quickest to set up, and sells local items fastest." : "";
  const next = o.slice(1).filter(k => c[k] || (!tot && k === "ebay")).map(k => `${n(k)}${c[k] ? ` (${c[k]})` : ""}`);
  return `<b>Set up ${esc(n(f))} first.</b> ${esc(why)}${next.length ? ` Then ${esc(next.join(", then "))}.` : ""}`;
}
function allSteps(){ const o = setupOrder(), my = Array.isArray(A.sites) && A.sites.length ? A.sites : null, ST = STEPS.filter(s => !my || !SITEK.includes(s.k) || my.includes(s.k)).sort((a, b) => (o.includes(a.k) ? o.indexOf(a.k) : 9) - (o.includes(b.k) ? o.indexOf(b.k) : 9)); return [...ST, ...Object.keys(extras).filter(k => extras[k] && OTHER[k]).map(k => ({k: "x_" + k, t: OTHER[k].n, d: "Suggested for one of your items.", s: [
  ["officebuyers","ewaste","donate"].includes(k) ? "Open the map, call one or two places and ask what they take and pay." : `Sign up on the official ${OTHER[k].n} site or app. Use a strong, unique password.`,
  ...(["officebuyers","ewaste","donate"].includes(k) ? [] : ["Turn on notifications for messages and offers.", "Turn on 2-step verification in its security settings if offered."])],
  a: [["Open " + OTHER[k].n, OTHER[k].u]], extra: true}))]; }
function renderSiteSw(){
  const my = Array.isArray(A.sites) && A.sites.length ? A.sites : SITEK, el = $("siteSw"); if (!el) return;
  el.innerHTML = WSITES.map(([id, n, d]) => `<label class="sw"><span><b>${n}</b><small>${d}</small></span><input type="checkbox" role="switch" data-sw="${id}" ${my.includes(id) ? "checked" : ""}></label>`).join("");
}
function renderSetup(){
  renderSiteSw(); renderAf(); renderSign(); renderRv();
  const ST = allSteps(), done = ST.filter(s => setup[s.k]).length, left = ST.length - done;
  $("setupCount").textContent = left ? `${done} of ${ST.length} done` : "All set up";
  if ($("foldSteps")) $("foldSteps").textContent = left ? `${done} of ${ST.length} done` : "All set up";
  $("setupBar").style.width = `${Math.round(done / ST.length * 100)}%`;
  const sh = startHere(); if (sh) $("setupHint").innerHTML = sh; else $("setupHint").textContent = left ? `Next: ${ST.find(s => !setup[s.k]).t}` : "You're ready to sell. Head to Shoot.";
  const qrTop = left ? `<div class="card" style="margin-bottom:10px"><b>Set up faster with QR codes</b><p class="why" style="margin-top:2px">Open Setup on a computer or tablet, tap <b>All setup QR codes</b>, and point your phone camera at each one. It opens the right app store page or sign-up page on your phone.</p><div class="chips"><button class="small yel" id="qrSheet">All setup QR codes</button><button class="small" id="qrPhone">Open this on my phone</button></div></div>` : "";
  $("steps").innerHTML = qrTop + ST.map((s, i) => `<div class="step${setup[s.k] ? " ok" : ""}"><div class="sh"><button class="check" data-ck="${s.k}" aria-label="${setup[s.k] ? "Mark not done" : "Mark done"}: ${esc(s.t)}">${setup[s.k] ? "✓" : i + 1}</button><div><h3>${esc(s.t)}</h3><p class="why" style="margin-top:2px">${esc(s.d)}</p></div></div>
    ${setup[s.k] ? "" : `<ol>${s.s.map(x => `<li>${esc(x)}</li>`).join("")}</ol>${s.copy ? `<p style="margin:8px 0 0"><code>${esc(s.copy)}</code></p>` : ""}
    <div class="chips">${(s.a || []).map(([l, u]) => `<a class="btn small" href="${u}" target="_blank" rel="noopener">${esc(l)}</a>`).join("")}${(s.a || []).length ? `<button class="small" data-qrs="${s.k}" aria-label="QR codes for ${esc(s.t)}">QR</button>` : ""}${s.copy ? `<button class="small" data-cp="${s.k}">Copy search</button>` : ""}<button class="small yel" data-ck="${s.k}">Done</button>${s.extra ? `<button class="small" data-rmx="${s.k.slice(2)}">Remove</button>` : ""}</div>`}</div>`).join("");
  const b = $("bSetup"); b.hidden = !left; b.textContent = left;
  const bn = $("setupBanner"); bn.hidden = !left || !items.length || items.length > 3;
  bn.innerHTML = `<span>Finish setup: <b>${done} of ${ST.length}</b> done. Link your accounts so posting is one tap.</span>`;
}
// Setup QR codes: one step's links, all unfinished steps on one sheet, or LiquiDate itself so the phone opens straight to Setup.
const PHONE_URL = APP_URL + "?view=setup";
function showStepQr(k, i = 0){
  const s = allSteps().find(x => x.k === k); if (!s?.a?.length) return;
  const L = s.a; i = Math.min(i, L.length - 1);
  ask(`<h2 style="margin-top:0">${esc(s.t)}</h2><div class="qrtabs">${L.map(([n], j) => `<button class="small${j === i ? " yel" : ""}" data-sq="${j}">${esc(n)}</button>`).join("")}</div>${qrSvg(scanUrl(L[i][1]))}<p class="why" style="text-align:center">Point your phone camera at the code and tap the link that pops up.${/\?app=/.test(scanUrl(L[i][1])) ? " It opens the App Store on iPhone or Google Play on Android." : ""}</p><div class="chips"><button id="mNo">Done</button><button class="yel" id="mYes">Mark ${esc(s.t)} done</button></div>`, async () => { setup[k] = true; await saveSetup(); renderSetup(); toast(`${s.t} marked done.`); });
  $("modalBody").querySelectorAll("[data-sq]").forEach(b => b.onclick = () => showStepQr(k, +b.dataset.sq));
}
function showQrSheet(){
  const small = u => qrSvg(u).replace('class="qr"', 'class="qr" style="width:100%;max-width:150px;height:auto;margin:4px auto;padding:4px"');
  const ST = allSteps().filter(s => !setup[s.k] && s.a?.length);
  const cell = (label, u) => `<div style="text-align:center;break-inside:avoid">${small(u)}<div class="why" style="font-size:13px;line-height:1.25">${esc(label)}</div></div>`;
  ask(`<h2 style="margin-top:0">Scan to set up</h2><p class="why">Point your phone camera at each code, top to bottom. Each one opens on your phone. Tick a site off in Setup once you're signed in.</p>
    <h3 style="margin:12px 0 4px">LiquiDate</h3><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${cell("Open LiquiDate Setup on my phone", PHONE_URL)}</div>
    ${ST.map(s => `<h3 style="margin:14px 0 4px">${esc(s.t)}</h3><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${s.a.map(([l, u]) => cell(l, scanUrl(u))).join("")}</div>`).join("") || `<p class="why">Every site with a link is done.</p>`}
    <div class="chips" style="margin-top:12px"><button id="mNo">Done</button><button id="mYes" hidden></button></div>`, () => {});
}
$("steps").addEventListener("click", async e => {
  const q = e.target.closest("[data-qrs]"); if (q) { showStepQr(q.dataset.qrs); return; }
  if (e.target.closest("#qrSheet")) { showQrSheet(); return; }
  if (e.target.closest("#qrPhone")) { ask(`<h2 style="margin-top:0">Open on your phone</h2>${qrSvg(PHONE_URL)}<p class="why" style="text-align:center">Scan with your phone camera. LiquiDate opens on the Setup screen. Sign in with the same account and everything is there.</p><div class="chips"><button id="mNo">Done</button><button id="mYes" hidden></button></div>`, () => {}); return; }
  const c = e.target.closest("[data-ck]"), p = e.target.closest("[data-cp]"), x = e.target.closest("[data-rmx]");
  if (x) { delete extras[x.dataset.rmx]; delete setup["x_" + x.dataset.rmx]; await saveSetup(); renderSetup(); return; }
  if (c) { setup[c.dataset.ck] = !setup[c.dataset.ck]; await saveSetup(); renderSetup(); }
  if (p) toast(await copy(STEPS.find(s => s.k === p.dataset.cp).copy) ? "Search copied. Paste it into Gmail on your PC." : "Couldn't copy. Long-press the text instead.");
});
$("setupBanner").onclick = () => showView("vSetup");
renderSetup();
if (new URLSearchParams(location.search).get("view") === "setup") { showView("vSetup"); if ($("fSteps")) $("fSteps").open = true; history.replaceState(null, "", location.pathname + location.hash); }
$("goShoot").onclick = () => { showView("vShoot"); scrollTo(0, 0); };
(async () => {
  try {
    const db = await claude.use("db"); if (!db) return;
    setupDoc = db.doc("prefs/setup");
    const snap = await setupDoc.get();
    if (snap.exists) { const d = {...snap.data()}; extras = {...(d._extras || {}), ...extras}; if (d._area && !localStorage.getItem("liq-area")) { A = {...A, ...d._area}; fillArea(); } if (Array.isArray(d._people)) { PEOPLE = [...new Set([...d._people, ...PEOPLE])]; try { localStorage.setItem("liq-people", JSON.stringify(PEOPLE)); } catch {} renderPeople(); render(); } delete d._extras; delete d._area; delete d._people; setup = {...d, ...setup}; renderSetup(); }
    if (Object.keys(setup).length || Object.keys(extras).length) await setupDoc.set({...setup, _extras: extras, _area: A, _people: PEOPLE});
  } catch {}
})();

/* ---------- accounts and households (standalone app) ---------- */
// Invite a friend: a one-time link and QR. The friend scans or taps it, the invite code is filled in, and they create their own account.
function renderInvCard(){
  let c = $("invCard");
  const show = PL.mode === "account" && ROLE === "owner" && !!PL.appInviteLink;
  if (!show) { if (c) c.hidden = true; return; }
  if (!c) { c = document.createElement("div"); c.className = "card"; c.id = "invCard"; c.style.marginBottom = "10px"; $("acctBox")?.before(c); c.addEventListener("click", e => { if (e.target.closest("#invGo")) showInvite(); }); }
  c.hidden = false;
  c.innerHTML = `<h3>Invite a friend</h3><p class="why" style="margin-top:2px">They scan a QR or tap a link and make their own account. No codes to type.</p><button class="go small" id="invGo" style="width:auto">Invite a friend</button>`;
}
async function showInvite(){
  const b = $("invGo"); if (b) b.disabled = true;
  let link = "";
  try { link = await PL.appInviteLink(); } catch (err) { toast(err?.message || "Couldn't make an invite. Try again."); if (b) b.disabled = false; return; }
  if (b) b.disabled = false;
  const msg = `You're invited to LiquiDate, the app I use to sell my stuff. Tap to make your account: ${link}`;
  ask(`<h2 style="margin-top:0">Invite a friend</h2>${qrSvg(link)}<p class="why" style="text-align:center">In person: they point their phone camera at this. Not here: text them the link.</p>
    <div class="chips" style="justify-content:center">${navigator.share ? `<button class="small yel" id="invShare">Text or share the link</button>` : ""}<button class="small" id="invCopy">Copy link</button><a class="btn small" href="sms:?&body=${encodeURIComponent(msg)}">Text it</a></div>
    <input readonly id="acInvLink" value="${esc(link)}" aria-label="Invite link" style="width:100%;margin:8px 0 0">
    <p class="note">Works once, for 14 days. They get their own items, not your household. To share your household too, use Family in Setup.</p>
    <div class="chips"><button id="mNo">Done</button><button class="small" id="invMore">Another invite</button><button id="mYes" hidden></button></div>`, () => {});
  const m = $("modalBody"); m.querySelector("#acInvLink").addEventListener("focus", e => e.target.select());
  m.querySelector("#invCopy").onclick = async () => toast(await copy(msg) ? "Invite copied. Paste it in a text." : "Couldn't copy.");
  const sh = m.querySelector("#invShare"); if (sh) sh.onclick = async () => { try { await navigator.share({title: "LiquiDate invite", text: msg.replace(link, "").trim(), url: link}); } catch {} };
  m.querySelector("#invMore").onclick = () => showInvite();
}
function renderAcct(){
  renderInvCard();
  const c = PL.ctx || {}, box = $("acctBox"); if (!box) return;
  const inst = window.liqInstall ? `<button class="small yel" id="acInstall">Install app</button>` : "";
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const iosTip = IOS && !standalone ? `<p class="why">Tip: tap Share, then Add to Home Screen, so LiquiDate opens like an app.</p>` : "";
  if (PL.mode !== "account") { box.innerHTML = `<h3>Account</h3><p class="why" style="margin-top:2px">Phone-only mode. Nothing syncs, there's no photo backup, and AI writing is off.</p>${iosTip}<div class="chips">${inst}<button class="small yel" id="acSignIn">Sign in or create an account</button></div>`; return; }
  const others = (c.list || []).filter(m => m.status === "approved" && m.id !== c.hh);
  const sync = !syncState.online ? "Offline. Changes are saved on this phone and sync when you're back online." : syncState.pending ? `Syncing ${syncState.pending} change${syncState.pending === 1 ? "" : "s"}…` : "Everything is synced.";
  box.innerHTML = `<h3>Account</h3><p class="note" style="float:right;margin:2px 0 0">v ${esc(String(window.LIQ_CONFIG?.version || "dev").slice(0, 7))}</p><p class="why" style="margin-top:2px">${esc(c.email)}<br>${ROLE === "owner" ? "Owner" : "Member"} of <b>${esc(c.hhName || "household")}</b></p><p class="note" id="syncState" style="margin:4px 0">${esc(sync)}</p>${iosTip}
    <div class="chips">${inst}${ROLE === "owner" ? `<button class="small" id="acInvite">Invite someone</button>` : ""}<button class="small" id="acOut">Sign out</button></div>
    <details class="more" id="acMore" style="margin-top:8px"><summary>Household, terms, delete account</summary><div class="chips">${others.map(m => `<button class="small" data-sw="${esc(m.id)}">Switch to ${esc(m.name)}</button>`).join("")}<button class="small" id="acNew">Join or start another household</button>${ROLE === "member" ? `<button class="small" id="acLeave">Leave household</button>` : ""}<button class="small" id="acTerms">Terms and privacy</button><button class="small" id="acDel">Delete my account</button></div></details><p class="note" id="acInvNote" hidden></p>${(() => { let L = []; try { L = JSON.parse(localStorage.getItem("liq-errors") || "[]"); } catch {} return L.length ? `<details class="more" style="margin-top:8px"><summary>Recent problems (${L.length})</summary><ol style="margin:6px 0 0 18px;padding:0;font-size:13px">${L.map(x => `<li>${esc(new Date(x.t).toLocaleString())} · v${esc(String(x.v).slice(0, 7))}: ${esc(x.m)}</li>`).join("")}</ol><button class="small" id="acClrErr" style="margin-top:6px">Clear</button></details>` : ""; })()}`;
}
$("acctBox")?.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "acInstall" && window.liqInstall) { window.liqInstall.prompt(); try { await window.liqInstall.userChoice; } catch {} window.liqInstall = null; renderAcct(); }
  if (b.id === "acSignIn") PL.signIn?.();
  if (b.id === "acOut") PL.signOut?.();
  if (b.id === "acTerms") window.open("terms.html", "_blank", "noopener");
  if (b.id === "acInvite") { showInvite(); return; }
  if (b.id === "acDel") {
    ask(`<h2 style="margin-top:0">Delete your account?</h2><p class="why">This permanently deletes your login, your AI key, ${ROLE === "owner" ? "this household with everyone's items and photos in it" : "your items and photos in this household"}, and any other household you own. It can't be undone. Save a backup first if you want one.</p><label class="f" for="delTyped">Type DELETE to confirm</label><input id="delTyped" autocomplete="off" autocapitalize="characters"><div class="chips" style="margin-top:10px"><button class="small" id="delGo" style="background:var(--alert);color:#fff">Delete everything</button><button id="mNo">Cancel</button></div>`);
    $("delGo").onclick = async () => {
      if ($("delTyped").value.trim().toUpperCase() !== "DELETE") { toast("Type DELETE to confirm"); return; }
      $("delGo").disabled = true; $("delGo").textContent = "Deleting…";
      try { await PL.deleteAccount(); } catch (err) { $("delGo").disabled = false; $("delGo").textContent = "Delete everything"; toast(err?.message || "Couldn't delete. Try again."); }
    };
  }
  if (b.id === "acClrErr") { localStorage.removeItem("liq-errors"); renderAcct(); }
  if (b.id === "acLeave") PL.leave?.();
  if (b.id === "acNew") PL.newHousehold?.();
  if (b.dataset.sw) PL.switchTo?.(b.dataset.sw);
});
/* ---------- your own AI key ---------- */
const AIP = {gemini: {n: "Google Gemini", free: true, get: "https://aistudio.google.com/apikey", ph: "Starts with AIza…"}, claude: {n: "Anthropic Claude", get: "https://console.anthropic.com/settings/keys", ph: "Starts with sk-ant-…"}, openai: {n: "OpenAI", get: "https://platform.openai.com/api-keys", ph: "Starts with sk-…"}};
let aiState = null;
async function renderAI(){
  const box = $("aiBox"); if (!box || PL.mode !== "account" || !PL.aiKey) return;
  box.hidden = false;
  try { const [st, mine] = await Promise.all([PL.aiKey.status(), PL.aiKey.get()]); aiState = {...st, mine}; } catch (e) { aiState = aiState || {err: true}; }
  const st = aiState, m = st.mine;
  const head = m ? `Connected: <b>${esc(AIP[m.provider]?.n || m.provider)}</b>, key ending ${esc(m.hint)}${m.model ? ` (${esc(m.model)})` : ""}. AI features use your key.` : st.server ? (ROLE === "owner" ? "AI is on, using your server key." : "AI is on, using the server's key. You can connect your own key instead.") : st.err ? "Couldn't check your AI connection. Try again when you're online." : "<b>Connect your AI to unlock</b> identifying, valuing and writing listings. Photos, inventory and manual entry work without it.";
  const keep = {key: $("aiKey")?.value || "", prov: $("aiProv")?.value, model: $("aiModel")?.value, open: box.querySelector("details")?.open};
  if ((keep.key || box.contains(document.activeElement)) && box.querySelector("details")) { const w = box.querySelector("p.why"); if (w) w.innerHTML = head; return; }
  const sel = m?.provider || "gemini";
  box.innerHTML = `<h3>Your AI</h3><p class="why" style="margin-top:2px">${head}</p>
    <details class="more"${!m && !st.server ? " open" : ""}><summary>${m ? "Change or remove your key" : "Connect your own AI key"}</summary>
      <label class="f" for="aiProv">AI service</label><select id="aiProv">${Object.entries(AIP).map(([k, p]) => `<option value="${k}"${k === sel ? " selected" : ""}>${p.n}${p.free ? " (free tier)" : " (paid)"}</option>`).join("")}</select>
      <p class="note" id="aiGet" style="margin:6px 0"></p>
      <label class="f" for="aiKey">API key</label><input type="password" id="aiKey" autocomplete="off" autocapitalize="off" spellcheck="false">
      <label class="f" for="aiModel">Model (optional)</label><input type="text" id="aiModel" placeholder="Leave blank for the recommended one" value="${esc(m?.model || "")}">
      <div class="chips" style="margin-top:10px"><button class="go small" id="aiSave" style="width:auto">Save and test</button>${m ? `<button class="small" id="aiClear">Remove my key</button>` : ""}</div>
      <p class="note" style="margin-top:6px">Your key is stored encrypted on the server. Nobody in your household can see it, and this app never shows it again. Usage is billed by that service to you; Gemini's free tier covers normal use. On Gemini's free tier, Google may use what you send (photos and text) to improve its products. For more privacy, turn on billing for the key in Google AI Studio (usually pennies per item), or use a Claude or OpenAI key.</p>
    </details>`;
  if (keep.key) { $("aiKey").value = keep.key; if (keep.prov) $("aiProv").value = keep.prov; if (keep.model != null) $("aiModel").value = keep.model; box.querySelector("details").open = true; }
  aiGetTxt();
}
function aiGetTxt(){ const p = AIP[$("aiProv")?.value]; if (!p) return; $("aiGet").innerHTML = `<a href="${p.get}" target="_blank" rel="noopener">${p.free ? "Get a free Gemini key" : "Get a " + esc(p.n) + " key"}</a>, copy it, then paste it below.`; $("aiKey").placeholder = p.ph; }
$("aiBox")?.addEventListener("change", e => { if (e.target.id === "aiProv") aiGetTxt(); });
$("aiBox")?.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "aiClear") { b.disabled = true; b.blur(); try { await PL.aiKey.clear(); toast("Your key was removed."); } catch { toast("Couldn't remove it. Try again."); } renderAI(); aiBanner(); return; }
  if (b.id !== "aiSave") return;
  const k = $("aiKey").value.trim(); if (k.length < 20) { toast("Paste the whole key first."); return; }
  b.disabled = true; b.textContent = "Testing…";
  try {
    await PL.aiKey.set($("aiProv").value, k, $("aiModel").value.trim());
    $("aiKey").value = "";
    try { await sample.json('Reply with only JSON {"ok":true}', {cache: false}); toast("Connected. Your AI works."); }
    catch (err) { toast(err?.code === "bad_key" ? "Saved, but that service rejected the key: " + String(err.message || "").slice(0, 120) : "Saved. The test didn't finish: " + (errMsg(err) || "try again later.")); }
  } catch (err) { toast(/look like|Pick/i.test(err?.message || "") ? err.message + "." : "Couldn't save the key. Try again."); }
  document.activeElement?.blur?.(); renderAI(); aiBanner();
});
window.addEventListener("liq-installable", renderAcct);
window.addEventListener("liq-sync", e => { syncState = e.detail; const n = $("syncState"); if (n) renderAcct(); });
window.addEventListener("liq-sync-error", e => toast(e.detail?.quota ? "Storage is full. Delete some sold items." : "A change couldn't sync and was undone: " + String(e.detail?.message || "").slice(0, 80)));
const showUpd = () => { const b = $("updBanner"); if (b) b.hidden = false; };
window.addEventListener("liq-update", showUpd); if (window.liqUpdateReady) showUpd();
$("updBanner")?.addEventListener("click", () => location.reload());
async function loadMembers(){
  if (PL.mode !== "account" || ROLE !== "owner") return;
  try { hhMembers = await PL.listMembers(); } catch { return; }
  const pend = hhMembers.filter(m => m.status === "pending");
  if (seenPending && pend.some(m => !seenPending.has(m.uid))) toast(`${pend.find(m => !seenPending.has(m.uid)).name} asked to join. Approve them in Setup.`);
  seenPending = new Set(pend.map(m => m.uid));
  const jb = $("joinBanner"); if (jb) { jb.hidden = !pend.length; jb.innerHTML = `<span><b>${esc(pend.map(m => m.name).join(", "))}</b> ${pend.length === 1 ? "wants" : "want"} to join your household. Tap to review.</span>`; }
  renderHH();
}
function renderHH(){
  const box = $("hhBox"); if (!box) return;
  if (PL.mode !== "account") { box.innerHTML = ""; return; }
  if (ROLE !== "owner") { box.innerHTML = ""; return; }
  const link = PL.inviteLink(), c = PL.ctx;
  const row = (m, btns) => `<div class="mrow"><div><b>${esc(m.name)}</b><span class="why"> · ${esc({pending: "asked to join", approved: m.role === "owner" ? "owner" : "member", denied: "not approved"}[m.status])}</span></div><div class="chips" style="margin:0">${btns}</div></div>`;
  const pend = hhMembers.filter(m => m.status === "pending"), ok = hhMembers.filter(m => m.status === "approved"), no = hhMembers.filter(m => m.status === "denied");
  box.innerHTML = `<label class="f" for="hhName">Household name</label><input type="text" id="hhName" maxlength="40" value="${esc(c.hhName || "")}">
    <p style="margin:14px 0 4px">Household code: <b class="code">${esc(c.code || "")}</b></p>
    ${link ? qrSvg(link) + `<p class="why" style="text-align:center">Family scans this with their phone camera, makes an account, and asks to join. You approve them here.</p>` : ""}
    <div class="chips"><button class="small" id="hhCopy">Copy invite link</button>${navigator.share ? `<button class="small" id="hhShare">Share invite</button>` : ""}<button class="small" id="hhRotate">New code</button></div>
    ${pend.length ? `<h3 style="margin:16px 0 4px">Asking to join</h3>${pend.map(m => row(m, `<button class="go small" style="width:auto" data-ok="${esc(m.uid)}">Approve</button><button class="small" data-no="${esc(m.uid)}">Deny</button>`)).join("")}` : ""}
    <h3 style="margin:16px 0 4px">People</h3>${ok.map(m => row(m, m.role === "owner" ? "" : `<button class="small" data-rm="${esc(m.uid)}">Remove</button>`)).join("") || `<p class="why">Just you so far.</p>`}
    ${no.length ? no.map(m => row(m, `<button class="small" data-ok="${esc(m.uid)}">Approve</button><button class="small" data-rm="${esc(m.uid)}">Forget</button>`)).join("") : ""}`;
}
$("hhBox")?.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  try {
    if (b.id === "hhCopy") toast(await copy(PL.inviteLink()) ? "Invite link copied. Send it to family." : "Couldn't copy.");
    if (b.id === "hhShare") { try { await navigator.share({title: "Join my LiquiDate household", text: `Join ${PL.ctx.hhName || "my household"} on LiquiDate. Code: ${PL.ctx.code}`, url: PL.inviteLink()}); } catch {} }
    if (b.id === "hhRotate") ask(`<h2 style="margin-top:0">Make a new code?</h2><p>The old code and QR stop working. People already in the household stay in.</p><div class="chips"><button id="mNo">Cancel</button><button class="yel" id="mYes">New code</button></div>`, async () => { await PL.rotateCode(); renderHH(); toast("New code ready."); });
    if (b.dataset.ok) { b.disabled = true; await PL.setStatus(b.dataset.ok, "approved"); toast("Approved. Their items will show up in Needs your OK."); await loadMembers(); }
    if (b.dataset.no) { b.disabled = true; await PL.setStatus(b.dataset.no, "denied"); toast("Request denied."); await loadMembers(); }
    if (b.dataset.rm) { const m = hhMembers.find(x => x.uid === b.dataset.rm); ask(`<h2 style="margin-top:0">Remove ${esc(m?.name || "them")}?</h2><p>They lose access right away. Items they already added stay in your pile.</p><div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto">Remove</button></div>`, async () => { await PL.removeMember(b.dataset.rm); toast("Removed."); await loadMembers(); }); }
  } catch (err) { toast("Couldn't do that: " + String(err?.message || "try again").slice(0, 80)); b.disabled = false; }
});
$("hhBox")?.addEventListener("change", async e => { if (e.target.id === "hhName") { const n = e.target.value.trim().slice(0, 40); if (!n) return; try { await PL.renameHousehold(n); toast("Household renamed."); renderAcct(); } catch { toast("Couldn't rename."); } } });
$("joinBanner")?.addEventListener("click", () => { showView("vSetup"); setTimeout(() => $("famCard").scrollIntoView({behavior: "smooth"}), 50); });
renderAcct(); renderAI();
if (PL.mode === "account") { try { PL.onMembers?.(loadMembers); } catch (e) { reportErr(e); } setTimeout(loadMembers, 300); setInterval(() => { if (!document.hidden) loadMembers(); }, 45000); }

// One busy bar for every wait: spinning ring, moving stripe, a clock that ticks every second, and the AI buttons locked so nobody double-taps.
const BUSY_LOCK = ["write", "aiSort", "reviewBtn", "rewrite", "hintGo", "splitFind", "logiAI", "bundleGo"];
let busyT0 = 0, busyTk = null, busyCreep = null, busySteps = null;
const WRITE_STEPS = ["Looking at the photos…", "Reading labels and model numbers…", "Figuring out exactly what it is…", "Checking what it sells for…", "Picking the best site to sell it on…", "Writing the title and description…", "Almost done…"];
const SORT_STEPS = ["Looking at each photo…", "Matching photos of the same thing…", "Naming each item…", "Almost done…"];
function busyTick(){
  const sec = Math.floor((Date.now() - busyT0) / 1000), t = $("busyTime"), sub = $("busySub");
  if (t) t.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  if (sub) sub.textContent = sec >= 60 ? "Taking longer than usual. Keep the app open, it's still going…" : busySteps ? busySteps[Math.min(busySteps.length - 1, Math.floor(sec / 6))] : sec < 4 ? "Working…" : sec < 20 ? "Still working, this is normal…" : "Still working. AI can take up to a minute…";
  if (busyCreep) { const c = busyCreep, f = 1 - Math.exp(-(Date.now() - c.t) / 15000), w = c.from + (c.to - c.from) * f; const i = $("busyBar")?.firstChild; if (i) i.style.width = Math.max(3, Math.min(99, w)) + "%"; }
}
function busy(msg, o = {}){
  const el = $("busy"); if (!el) return;
  const wasHidden = el.hidden; el.hidden = !msg; document.body.classList.toggle("ai-busy", !!msg);
  const bar = $("busyBar"), stop = $("busyStop");
  if (!msg) {
    clearInterval(busyTk); busyTk = null; busyCreep = null; busySteps = null;
    if (bar) bar.hidden = true; if (stop) stop.hidden = true; busyStop = null;
    document.querySelectorAll("[data-busy-lock]").forEach(b => { b.disabled = false; b.classList.remove("aiwait"); delete b.dataset.busyLock; });
    return;
  }
  $("busyTxt").textContent = msg;
  busySteps = o.steps || null;
  if (wasHidden || !busyTk || o.restart) { busyT0 = Date.now(); clearInterval(busyTk); busyTk = setInterval(busyTick, 1000); }
  BUSY_LOCK.forEach(id => { const b = $(id); if (b && !b.disabled) { b.disabled = true; b.classList.add("aiwait"); b.dataset.busyLock = "1"; } });
  if (bar) {
    bar.hidden = false; bar.classList.add("ind"); bar.classList.toggle("none", o.pct == null);
    busyCreep = o.pct != null && o.to != null ? {from: o.pct, to: o.to, t: Date.now()} : null;
    if (o.pct != null) bar.firstChild.style.width = Math.max(3, Math.min(100, o.pct)) + "%";
  }
  if (stop) { if (o.stop) { busyStop = o.stop; stop.hidden = false; } }
  busyTick();
}
if ($("busyStop")) $("busyStop").onclick = () => { if (busyStop) { busyStop(); $("busyStop").hidden = true; $("busyTxt").textContent = "Stopping after this item…"; } };
let tt; function toast(m){ const el = $("toast"); el.textContent = m; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => el.hidden = true, Math.min(12000, Math.max(3500, String(m).length * 70))); }

/* ---------- first-run wizard: your sites, your AI, done ---------- */
let wizStep = 0;
function wizNeeded(){ try { return !localStorage.getItem("liq-wiz"); } catch { return false; } }
function openWiz(step = 0){ wizStep = step; $("wiz").hidden = false; renderWiz(); }
function closeWiz(){ $("wiz").hidden = true; try { localStorage.setItem("liq-wiz", "1"); } catch {} }
async function renderWiz(){
  const w = $("wizBody"), member = ROLE === "member", steps = member ? ["ai", "done"] : ["sites", "ai", "done"], k = steps[Math.min(wizStep, steps.length - 1)];
  $("wizDots").innerHTML = steps.map((_, i) => `<i class="${i <= wizStep ? "on" : ""}"></i>`).join("");
  if (k === "sites") {
    const my = Array.isArray(A.sites) && A.sites.length ? A.sites : ["facebook", "ebay"];
    w.innerHTML = `<h2>Where do you want to sell?</h2><p class="why">Pick the sites you'll use. You can change this any time in Setup.</p><div class="wsites">${WSITES.map(([id, n, d]) => `<label class="wsite"><input type="checkbox" value="${id}" ${my.includes(id) ? "checked" : ""}><span><b>${n}</b><small>${d}</small></span></label>`).join("")}</div><p class="note">Not sure? Facebook Marketplace and eBay cover almost everything.</p><button class="go" id="wizNext" style="width:100%">Next</button>`;
  } else if (k === "ai") {
    w.innerHTML = `<h2>Turn on the AI</h2><p class="why">Checking…</p>`;
    let st = null; try { st = PL.mode === "account" && PL.aiKey ? await PL.aiKey.status() : null; } catch {}
    if (PL.mode !== "account") { w.innerHTML = `<h2>Turn on the AI</h2><p class="why">AI writing needs an account. You can sign in from Setup later.</p><button class="go" id="wizNext" style="width:100%">Next</button>`; return; }
    if (st?.own || st?.server) { w.innerHTML = `<h2>AI is on ✓</h2><p class="why">${st.own ? "Using your own AI key." : "Using the server key on this account."} Snap a photo and it writes the listing and prices it.</p><button class="go" id="wizNext" style="width:100%">Next</button>`; return; }
    w.innerHTML = `<h2>Turn on the AI</h2><p class="why">The AI identifies each item, writes the listing and prices it. It uses your own free Google key, stored encrypted, and only your account uses it. Nobody else's AI is used.</p>
      <ol class="wsteps"><li><a class="btn small yel" href="${AIP.gemini.get}" target="_blank" rel="noopener">Get my free key</a> Sign in with Google and tap <b>Create API key</b>.</li><li>Tap <b>Copy</b> next to the key, come back here.</li><li><button class="small" id="wizPaste">Paste my key</button> or paste it below.</li></ol>
      <input type="password" id="wizKey" placeholder="${AIP.gemini.ph}" autocomplete="off"><p class="note" id="wizKeyNote"></p>
      <button class="go" id="wizSave" style="width:100%">Save and turn on AI</button><button class="small" id="wizNext" style="width:100%;margin-top:6px">Skip for now</button>
      <p class="note">Privacy: On Gemini's free tier, Google may use what you send (photos and text) to improve its products. For more privacy, turn on billing for the key in Google AI Studio (usually pennies per item), or use a Claude or OpenAI key.</p><p class="note">Have a Claude or OpenAI key instead? Add it in Setup, Your AI.</p>`;
  } else {
    w.innerHTML = `<h2>You're set</h2><p class="why">Shoot each item, follow the prompts on screen, and the app writes and prices the listings. They land in Inventory so you decide what to sell.</p>${!member && startHere() ? `<p class="note">${startHere()}</p>` : ""}<button class="go" id="wizDone" style="width:100%">Start shooting</button>`;
  }
}
$("wiz").addEventListener("click", async e => {
  const t = e.target;
  if (t.id === "wizNext") {
    const boxes = [...document.querySelectorAll("#wizBody .wsite input")];
    if (boxes.length) { const sel = boxes.filter(b => b.checked).map(b => b.value); if (!sel.length) { toast("Pick at least one site."); return; } A.sites = sel; await saveSetup(); renderSetup(); }
    wizStep++; renderWiz();
  }
  if (t.id === "wizPaste") { try { $("wizKey").value = (await navigator.clipboard.readText()).trim(); } catch { toast("Couldn't read the clipboard. Long-press the box and tap Paste."); } }
  if (t.id === "wizSave") {
    const k = $("wizKey").value.trim(); if (k.length < 20 || /\s/.test(k)) { $("wizKeyNote").textContent = "That doesn't look like a full key. Copy it again from Google and paste it."; return; }
    t.disabled = true; t.textContent = "Checking the key…";
    try {
      await PL.aiKey.set("gemini", k, ""); t.textContent = "Testing the key…";
      try { await sample.json('Reply with only JSON {"ok":true}', {cache: false}); }
      catch (er) { if (er?.code === "bad_key") { $("wizKeyNote").textContent = "Google rejected that key. Copy it again from AI Studio and paste it."; t.disabled = false; t.textContent = "Save and turn on AI"; aiBanner(); return; } }
      $("wizKey").value = ""; aiBanner(); toast("AI is on. Your key is stored encrypted and only your account uses it."); wizStep++; renderWiz(); renderAI?.(); }
    catch (er) { $("wizKeyNote").textContent = errMsg(er) || "Couldn't save the key. Try again."; t.disabled = false; t.textContent = "Save and turn on AI"; }
  }
  if (t.id === "wizDone" || t.id === "wizX") { closeWiz(); showView("vShoot"); }
});
$("wizOpen")?.addEventListener("click", () => openWiz(0));
setTimeout(() => { if (PL.mode !== "account") return; if (wizNeeded() && !items.length) openWiz(0); else if (wizNeeded()) try { localStorage.setItem("liq-wiz", "1"); } catch {} }, 600);
$("siteSw")?.addEventListener("change", async e => {
  const b = e.target.closest("[data-sw]"); if (!b) return;
  const sel = [...document.querySelectorAll("#siteSw [data-sw]")].filter(x => x.checked).map(x => x.dataset.sw);
  if (!sel.length) { b.checked = true; toast("Keep at least one site on."); return; }
  A.sites = sel; await saveSetup(); renderSetup(); toast(`${WSITES.find(w => w[0] === b.dataset.sw)[1]} ${b.checked ? "on" : "off"}. Only sites that are on show in Post to.`);
});
// "AI not connected" stays on the Shoot screen until this account has a working AI (its own key, or the owner's server key).
async function aiBanner(){
  const b = $("aiConn"); if (!b || PL.mode !== "account" || !PL.aiKey) return;
  let st = null; try { st = await PL.aiKey.status(); } catch { return; }
  b.hidden = !!(st?.own || st?.server);
}
$("aiConn").onclick = () => openWiz(ROLE === "member" ? 0 : 1);
setTimeout(aiBanner, 300);
/* ---------- duplicates: same item twice, or near-identical photos. Nothing is deleted without a tap, and every removal can be undone for 10 seconds. ---------- */
var undoT = null, undoFns = null;
function undoable(msg, undo, commit){
  if (undoFns) { clearTimeout(undoT); undoFns.commit(); }
  undoFns = {undo, commit}; $("undoTxt").textContent = msg; $("undoBar").hidden = false;
  undoT = setTimeout(() => { $("undoBar").hidden = true; const f = undoFns; undoFns = null; f?.commit(); }, 10000);
}
$("undoBtn").onclick = async () => { clearTimeout(undoT); $("undoBar").hidden = true; const f = undoFns; undoFns = null; if (f) { await f.undo(); toast("Undone."); } };
function normT(t){ return String(t || "").toLowerCase().replace(/brand new|factory sealed|w\/|with|used|new|the|and|for/g, " ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(w => w.length > 1); }
var dupCache = {sig: "", out: []};
function dupPairs(list){
  const act = list.filter(x => !["sold", "gone"].includes(x.status) && !x.bundleOf && !String(x.id).startsWith("tmp")), hid = new Set(hiddenDups());
  const sig = act.map(x => x.id + ":" + (x.title || "").length).join(",") + "|" + hid.size;
  if (dupCache && sig === dupCache.sig) return dupCache.out;
  // index items by title word and by code, so only items that share something are compared
  const T = new Map(act.map(x => [x.id, new Set(normT(x.title))])), idx = new Map(), cand = new Set();
  const add = (k, x) => { const l = idx.get(k); if (l) { for (const y of l) cand.add(y.id < x.id ? y.id + "|" + x.id : x.id + "|" + y.id); if (l.length < 30) l.push(x); } else idx.set(k, [x]); };
  for (const x of act) { const w = [...T.get(x.id)].sort((p, q) => q.length - p.length).slice(0, 2); for (const t of w) add("w:" + t, x); for (const c of x.codes || []) if (c.value) add("c:" + c.value, x); if (x.ins?.serial) add("s:" + x.ins.serial, x); }
  const by = new Map(act.map(x => [x.id, x])), out = [];
  for (const key of cand) {
    const [ia, ib] = key.split("|"), a = by.get(ia), b = by.get(ib); if (!a || !b || hid.has([a.id, b.id].sort().join("|")) || (a.notDup || []).includes(b.id) || (b.notDup || []).includes(a.id)) continue;
    const code = (a.codes || []).some(c => c.value && (b.codes || []).some(d => d.value === c.value)) || (a.ins?.serial && a.ins.serial === b.ins?.serial);
    if (a.splitFrom && a.splitFrom === b.splitFrom) continue;   // split apart on purpose
    const A2 = T.get(a.id), B2 = T.get(b.id); const inter = [...A2].filter(w => B2.has(w)).length, uni = new Set([...A2, ...B2]).size;
    if (code || (uni && inter / uni >= 0.75 && A2.size >= 2)) { out.push([a, b]); if (out.length >= 10) break; }
  }
  dupCache = {sig, out}; return out;
}
function hiddenDups(){ try { return JSON.parse(localStorage.getItem("liq-notdup") || "[]"); } catch { return []; } }
function renderDups(pool){
  const el = $("dupBar"); if (!el) return; const P = dupPairs(pool); el.hidden = !P.length; if (!P.length) return;
  const [a, b] = P[0];
  el.innerHTML = `<b>Possible duplicate${P.length > 1 ? `s (${P.length})` : ""}:</b> "${esc(a.title.slice(0, 50))}" looks like the same thing as "${esc(b.title.slice(0, 50))}".
    <div class="chips" style="margin-top:6px"><button class="small yel" data-dup="merge" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Merge into one</button><button class="small" data-dup="keep" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Keep both</button><button class="small" data-dup="del" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Delete the extra</button></div>`;
}
$("dupBar").addEventListener("click", async e => {
  const t = e.target.closest("[data-dup]"); if (!t) return;
  const a = items.find(x => x.id === t.dataset.a), b = items.find(x => x.id === t.dataset.b); if (!a || !b) return;
  if (t.dataset.dup === "keep") { localStorage.setItem("liq-notdup", JSON.stringify([...hiddenDups(), [a.id, b.id].sort().join("|")].slice(-200))); render(); toast("Kept both. I won't ask about these two again."); return; }
  // keep the one with more photos (or the older one); the extra is hidden now and removed after 10 seconds unless you tap Undo
  const keep = photosOf(b).length > photosOf(a).length ? b : a, extra = keep === a ? b : a;
  const snapshot = items.slice();
  let copied = [];
  if (t.dataset.dup === "merge") {
    const have = photosOf(keep).length;
    for (const p of photosOf(extra).slice(0, Math.max(0, 12 - have))) { const c = {...p, id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), itemId: keep.id, aid: null}; delete c.u; delete c.url; await putPhoto(c); (photoMem[keep.id] ||= []).push(withUrl(c)); copied.push(c.id); }
    const notes = [...new Set([...(keep.notes || []), ...(extra.notes || [])])], merged = {...keep, notes, codes: [...(keep.codes || []), ...(extra.codes || []).filter(c => !(keep.codes || []).some(d => d.value === c.value))]};
    await save(merged);
  }
  goneSoon.add(extra.id); render();
  undoable(t.dataset.dup === "merge" ? `Merged into "${keep.title.slice(0, 30)}".` : `Deleted the extra "${extra.title.slice(0, 30)}".`,
    async () => { goneSoon.delete(extra.id); if (!items.some(x => x.id === extra.id)) items.push(extra); if (copied.length) { photoMem[keep.id] = (photoMem[keep.id] || []).filter(p => !copied.includes(p.id)); for (const id of copied) await delPhoto(id); await save(snapshot.find(x => x.id === keep.id) || keep); } render(); },
    async () => { await remove(extra.id); goneSoon.delete(extra.id); });
});
// Near-identical photos inside one item: a tiny 9x8 brightness fingerprint per photo; matching ones are offered for removal, keeping the sharpest.
var phHash = {};
async function photoPrint(p){
  if (phHash[p.id]) return phHash[p.id];
  const ou = p.orig instanceof Blob ? URL.createObjectURL(p.orig) : "";   // compare photos as shot, before any cleanup
  const src = ou || p.u || p.url || p.thumb; if (!src) return null;
  const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }).finally(() => { if (ou) setTimeout(() => URL.revokeObjectURL(ou), 0); });
  const c = document.createElement("canvas"); c.width = 17; c.height = 16; const g = c.getContext("2d", {willReadFrequently: true}); g.drawImage(im, 0, 0, 17, 16);
  const d = g.getImageData(0, 0, 17, 16).data, bits = []; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = (y * 17 + x) * 4, j = i + 4; bits.push((d[i] + d[i + 1] + d[i + 2]) > (d[j] + d[j + 1] + d[j + 2]) ? 1 : 0); }
  const cc = document.createElement("canvas"); cc.width = 4; cc.height = 3; const cg = cc.getContext("2d", {willReadFrequently: true}); cg.drawImage(im, 0, 0, 4, 3); const col = [...cg.getImageData(0, 0, 4, 3).data].filter((_, k) => k % 4 !== 3);
  const s = document.createElement("canvas"), W = 160, H = Math.max(1, Math.round(160 * im.naturalHeight / im.naturalWidth)); s.width = W; s.height = H; const sg = s.getContext("2d", {willReadFrequently: true}); sg.drawImage(im, 0, 0, W, H);
  const a = sg.getImageData(0, 0, W, H).data, L = []; for (let i = 0; i < W * H; i++) L.push(a[i * 4] * .3 + a[i * 4 + 1] * .59 + a[i * 4 + 2] * .11);
  let m = 0, m2 = 0, n = 0; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - W] - L[i + W]; m += v; m2 += v * v; n++; }
  return (phHash[p.id] = {bits, col, sharp: n ? m2 / n - (m / n) ** 2 : 0});
}
async function dupPhotos(it){
  const ph = photosOf(it); if (ph.length < 2) return [];
  const pr = []; for (const p of ph) { try { pr.push([p, await photoPrint(p)]); } catch { } }
  const extra = new Set();
  for (let i = 0; i < pr.length; i++) for (let j = i + 1; j < pr.length; j++) {
    const [p, a] = pr[i], [q, b] = pr[j]; if (!a || !b || extra.has(p.id) || extra.has(q.id)) continue;
    const dist = a.bits.reduce((s, v, k) => s + (v !== b.bits[k]), 0), cdiff = a.col.reduce((s, v, k) => s + Math.abs(v - b.col[k]), 0) / a.col.length;
    if (dist <= 12 && cdiff < 18) extra.add(a.sharp >= b.sharp ? q.id : p.id);
  }
  return ph.filter(p => extra.has(p.id));
}
async function renderDupPh(){
  const el = $("dupPh"), it = cur; if (!el || !it) return; el.hidden = true;
  if (it.dupOk || ["sold", "gone"].includes(it.status)) return;
  const ex = await dupPhotos(it); if (cur !== it || !ex.length) return;
  el.hidden = false; el.innerHTML = `<b>${ex.length === 1 ? "One photo is" : ex.length + " photos are"} nearly the same as another.</b> Remove ${ex.length === 1 ? "it" : "them"} and keep the sharpest?<div class="chips" style="margin-top:6px"><button class="small yel" id="dupPhGo">Remove the extra${ex.length === 1 ? "" : "s"}</button><button class="small" id="dupPhKeep">Keep all</button></div>`;
  $("dupPhKeep").onclick = async () => { cur = {...cur, dupOk: true}; await save(cur); el.hidden = true; };
  $("dupPhGo").onclick = async () => {
    const id = cur.id, before = photoMem[id].slice(), drop = ex.map(p => p.id);
    photoMem[id] = before.filter(p => !drop.includes(p.id)); el.hidden = true; openEditor(cur);
    undoable(`Removed ${drop.length} duplicate photo${drop.length === 1 ? "" : "s"}.`, async () => { photoMem[id] = before; if (cur?.id === id) openEditor(cur); },
      async () => { const it2 = items.find(x => x.id === id); for (const p of before.filter(p => drop.includes(p.id))) { await delPhoto(p.id); if (p.aid && it2) { const pics = (it2.pics || []).filter(c => c.id !== p.aid); await save({...it2, pics}); assets?.delete(p.aid).catch(() => {}); } } });
  };
}
/* ---------- take-down checklist: once it sells, every other listing comes down so no buyer drives out for nothing ---------- */
var MANAGE = {ebay: "https://www.ebay.com/sh/lst/active", reverb: "https://reverb.com/my/selling/listings", facebook: "https://www.facebook.com/marketplace/you/selling", craigslist: "https://accounts.craigslist.org/login/home"};
function tdLeft(it){ return Object.entries(it.takedown || {}).filter(([, v]) => !v).map(([k]) => k); }
function takedownAsk(it){
  const left = Object.keys(it.takedown || {}).filter(k => k !== it.soldOn || !it.takedown[k]);
  ask(`<h2 style="margin-top:0">Sold${it.soldOn ? " on " + esc(SITES[it.soldOn]?.short || SITES[it.soldOn]?.name || "") : ""}! Now take down the other listings</h2><p class="why">So nobody drives out for something that's gone. Tick each one as you remove it or mark it sold.</p>
    <div id="tdRows">${left.map(k => `<label class="sw"><span><b>${esc(SITES[k]?.name || k)}</b><small><a href="${MANAGE[k] || SITES[k]?.url}" target="_blank" rel="noopener">Open my listings ›</a></small></span><input type="checkbox" role="switch" data-td="${k}" ${it.takedown[k] ? "checked" : ""}></label>`).join("")}</div>
    <div class="chips"><button class="small" id="tdReply">Copy: sorry, it's sold</button></div><div class="chips"><button class="go" id="mYes" style="width:auto">Done</button><button id="mNo">Remind me later</button></div>`, () => {});
  $("tdReply").onclick = async () => toast(await copy("Sorry, it's sold. Thanks for asking!") ? "Copied. Paste it to anyone still asking." : "Couldn't copy.");
  $("tdRows").addEventListener("change", async e => { const k = e.target.dataset.td; if (!k) return; const x = items.find(y => y.id === it.id) || it; const nx = {...x, takedown: {...(x.takedown || {}), [k]: e.target.checked}}; await save(nx); if (cur?.id === nx.id) cur = nx; it = nx; if (!tdLeft(nx).length) { $("modal").hidden = true; toast("All listings are down. Nice and tidy."); if (cur) closeEditor(); else render(); } });
}
// Reminder: sold items with listings still up. Shows on Inventory, and louder after 24 hours.
function renderTakedown(){
  const el = $("tdBar"); if (!el) return;
  const due = items.filter(x => x.status === "sold" && tdLeft(x).length);
  el.hidden = !due.length; if (!due.length) return;
  const late = due.filter(x => Date.now() - (x.soldAt || 0) > 864e5);
  el.innerHTML = `<b>${late.length ? "Still live a day after selling: " : "Take down: "}</b>${due.length} sold item${due.length === 1 ? " is" : "s are"} still listed somewhere. ${esc(due.slice(0, 2).map(x => `${x.title.slice(0, 28)} (${tdLeft(x).map(k => SITES[k]?.short || SITES[k]?.name).join(", ")})`).join("; "))}<div class="chips" style="margin-top:6px"><button class="small yel" id="tdGo" data-id="${esc(due[0].id)}">Take them down</button></div>`;
  el.classList.toggle("alert", !!late.length);
}
$("tdBar").addEventListener("click", e => { if (e.target.id !== "tdGo") return; const it = items.find(x => x.id === e.target.dataset.id); if (it) takedownAsk(it); });
/* ---------- safe meeting spots: favorites on this phone, a Meet at reply, and a prompt when a buyer is coming ---------- */
function mySpots(){ try { const v = JSON.parse(localStorage.getItem("liq-spots") || "[]"); return Array.isArray(v) ? v.slice(0, 3) : []; } catch { return []; } }
function bigItem(it){ return !!(it?.logi && (it.logi.people > 1 || it.logi.vehicle === "Truck or van" || it.logi.freight)) || /furniture|appliance|couch|sofa|dresser|table|fridge|washer|dryer/i.test((it?.cat || "") + " " + (it?.title || "")); }
function renderSpots(){
  const L = mySpots(), near = encodeURIComponent(A.city || "near me");
  $("spotFind").innerHTML = [["Police safe exchange zones", "police safe exchange zone"], ["Police stations", "police station"], ["Bank lobbies", "bank"], ["Busy store entrances", "grocery store"]].map(([l, q]) => `<a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(q)}+${near}">${l} ›</a>`).join("");
  $("spotList").innerHTML = L.length ? L.map((x, i) => `<div class="sw"><span><b>★ ${esc(x)}</b><small>${i === 0 ? "Default spot" : "Favorite"}</small></span><button class="small" data-rmspot="${i}" aria-label="Remove spot">✕</button></div>`).join("") : `<p class="note">No spots saved yet. Tap a search above, pick a busy, well-lit place, and paste its name and address below.</p>`;
  $("spotAdd").disabled = L.length >= 3; $("spotIn").disabled = L.length >= 3;
}
$("spotAdd").onclick = () => { const v = $("spotIn").value.trim().replace(/[<>]/g, ""); if (!v) { toast("Type the place name and address first."); return; } const L = mySpots(); if (L.length >= 3) return; localStorage.setItem("liq-spots", JSON.stringify([...L, v])); $("spotIn").value = ""; renderSpots(); toast("Spot saved. It shows when a buyer is coming."); };
$("spotList").addEventListener("click", e => { const b = e.target.closest("[data-rmspot]"); if (!b) return; const L = mySpots(); L.splice(+b.dataset.rmspot, 1); localStorage.setItem("liq-spots", JSON.stringify(L)); renderSpots(); });
renderSpots();
// When an item goes Pending: where are you meeting? Shown at the top of the pickup box until a spot is picked.
function renderMeet(it){
  const el = $("meetBox"); if (!el) return; const k = it.pick || {};
  if (k.chosen || it.status !== "pending") { el.innerHTML = ""; return; }
  const L = mySpots(), big = bigItem(it);
  el.innerHTML = `<b>Where are you meeting?</b><p class="why" style="margin:2px 0 6px">${big ? "Big items are easiest as porch or garage pickup. Have it out front, keep the door to the house closed, and have someone home with you." : "For small items, a busy public spot is safest. Your home address stays private."}</p>
    <div class="chips" id="meetRows">${L.map((x, i) => `<button class="small${i === 0 && !big ? " yel" : ""}" data-meet="${i}">★ ${esc(x.slice(0, 40))}</button>`).join("")}<button class="small${big ? " yel" : ""}" data-meet="home">${big ? "Porch or garage pickup" : "My pickup address"}</button><button class="small" data-meet="other">Somewhere else</button></div>
    ${L.length ? "" : `<p class="note">Tip: save up to 3 safe spots in Setup so they're one tap next time.</p>`}`;
}
$("meetBox").addEventListener("click", async e => { const b = e.target.closest("[data-meet]"); if (!b || !cur) return; const v = b.dataset.meet, L = mySpots();
  savePick({chosen: true, ...(v === "home" ? {spot: "home"} : v === "other" ? {spot: "public", place: ""} : {spot: "public", place: L[+v]})});
  toast(v === "other" ? "Type the meeting spot below." : v === "home" ? "Pickup at your address. It's only sent after the buyer confirms a time." : `Meeting at ${L[+v].slice(0, 40)}.`); });
/* ---------- no-shows: a friendly check-in before the pickup, a heads-up banner, and a clean way to move on ---------- */
function pickWhen(it){ const t = new Date(it.pick?.at || "").getTime(); return isFinite(t) ? t : 0; }
$("pkCheck").onclick = async () => { const k = cur.pick || {}, where = (k.spot || "home") === "public" ? (k.place ? ` at ${k.place}` : "") : "";
  const t = `Hi${k.name ? " " + k.name : ""}! Just checking we're still on for ${fmtWhen(k.at) || "the pickup"}${where} for the ${cur.title}. If plans change, no problem, just let me know.`;
  toast(await copy(t) ? "Check-in copied. Paste it to the buyer an hour or so before." : "Couldn't copy."); };
$("pkNoShow").onclick = async () => {
  const k = cur.pick || {}, t = `Hi${k.name ? " " + k.name : ""}, I waited but didn't see you. No worries if plans changed. I'm going to relist the ${cur.title}, so message me if you still want it.`;
  const ok = await copy(t); cur = {...cur, status: Object.keys(cur.posted || {}).length ? "posted" : "draft", pick: {}, noShows: (cur.noShows || 0) + 1}; await save(cur); openEditor(cur);
  toast(`${ok ? "Polite note copied for the buyer. " : ""}Back to listed. Mark it available again on the sites if you paused it.`); };
var pkNotified = {};
function renderPkSoon(){
  const b = $("pkSoon"); if (!b) return; const now = Date.now();
  const soon = items.filter(x => x.status === "pending" && x.pick?.ok && pickWhen(x) > now - 30 * 60e3 && pickWhen(x) < now + 3 * 3600e3).sort((a, c) => pickWhen(a) - pickWhen(c))[0];
  b.hidden = !soon; if (!soon) return; b.dataset.id = soon.id;
  const mins = Math.round((pickWhen(soon) - now) / 60e3);
  b.innerHTML = `<span><b>Pickup ${mins > 0 ? `in ${mins < 90 ? mins + " min" : Math.round(mins / 60) + " h"}` : "now"}:</b> ${esc(soon.title.slice(0, 40))}${soon.pick.name ? " with " + esc(soon.pick.name) : ""}. Tap to send a quick "still on?" so you're not left waiting.</span>`;
  if (mins <= 60 && mins > 0) notify("pickup", soon.id + "@" + soon.pick.at, "Pickup soon", `${soon.title.slice(0, 50)} at ${fmtWhen(soon.pick.at)}. Send a quick check-in.`);
}
$("pkSoon").onclick = () => { const it = items.find(x => x.id === $("pkSoon").dataset.id); if (it) openEditor(it); };
setInterval(renderPkSoon, 60e3); setTimeout(renderPkSoon, 500);
$("pkConfirm").addEventListener("click", () => alertHint("pickup"));
/* ---------- feedback: a note plus the version and screen, sent through the phone's share sheet (text, email, anything) ---------- */
$("fbBtn").onclick = () => {
  const screen = cur ? `Item: ${cur.title?.slice(0, 40)} (${cur.status})` : (document.querySelector(".view:not([hidden])")?.id || "").replace(/^v/, "");
  ask(`<h2 style="margin-top:0">Send feedback</h2><p class="why">What happened, or what would make it better? Add a screenshot if it helps.</p>
    <textarea id="fbTxt" rows="4" placeholder="e.g. The split button didn't find my second pedal"></textarea>
    <label class="btn small" style="position:relative;margin-top:6px">Add screenshot<input id="fbPic" type="file" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0"></label> <span class="note" id="fbPicN"></span>
    <p class="note">Sends with: version ${esc(window.LIQ_CONFIG?.version || "")} · ${esc(screen)} · ${esc(navigator.userAgent.match(/(iPhone|Android[^;]*|Windows|Mac OS X)/)?.[0] || "")}. No photos of your items or keys are included.</p>
    <div class="chips"><button id="mNo">Cancel</button>${/^https:\/\/github\.com\//.test((window.LIQ_CONFIG || {}).issuesUrl || "") ? `<button class="small" id="fbGh">Post on GitHub</button>` : ""}<button class="go" id="fbSend" style="width:auto">Send</button></div>`, null);
  if ($("fbGh")) $("fbGh").onclick = () => { const note = $("fbTxt").value.trim(); if (!note) { toast("Type a note first. Screenshots can be added on the GitHub page."); return; }
    open(`${(window.LIQ_CONFIG || {}).issuesUrl.replace(/\/+$/, "")}/new?title=${encodeURIComponent(note.split("\n")[0].slice(0, 70))}&body=${encodeURIComponent(`${note}\n\n---\nVersion: ${(window.LIQ_CONFIG || {}).version || ""}\nScreen: ${screen}\n\n(This is public. Leave out your address, phone number and account details.)`)}`, "_blank", "noopener"); $("modal").hidden = true; };
  let pic = null; $("fbPic").onchange = e => { pic = e.target.files[0] || null; $("fbPicN").textContent = pic ? "Screenshot added" : ""; };
  $("fbSend").onclick = async () => {
    const note = $("fbTxt").value.trim(); if (!note && !pic) { toast("Type a note or add a screenshot."); return; }
    const errsL = (() => { try { return JSON.parse(localStorage.getItem("liq-errors") || "[]").slice(-3).map(x => x.m || x).join(" | "); } catch { return ""; } })();
    const body = `LiquiDate feedback\n\n${note}\n\n---\nVersion: ${window.LIQ_CONFIG?.version || ""}\nScreen: ${screen}\nDevice: ${navigator.userAgent}\n${errsL ? "Recent problems: " + errsL : ""}`;
    try { localStorage.setItem("liq-feedback", JSON.stringify([...JSON.parse(localStorage.getItem("liq-feedback") || "[]"), {t: Date.now(), note, screen}].slice(-20))); } catch {}
    const files = pic ? [pic] : [];
    if (navigator.share && (!files.length || navigator.canShare?.({files}))) { try { await navigator.share({title: "LiquiDate feedback", text: body, ...(files.length ? {files} : {})}); $("modal").hidden = true; toast("Thanks! That really helps."); return; } catch (e) { if (e?.name === "AbortError") return; } }
    const ok = await copy(body); $("modal").hidden = true; toast(ok ? "Feedback copied. Paste it in a text or email to whoever runs your copy." : "Couldn't share. Take a screenshot and text it instead.");
  };
};
/* ---------- "Anyone looking?": prebuilt searches for wanted / ISO posts near you. Links only, no scraping. ---------- */
function wantKw(it){ const I = it.ins || {}; const bm = [I.brand || it.brand, I.model || it.model].filter(Boolean).join(" ").trim(); return (bm.split(" ").length >= 2 ? bm : (it.title || "").replace(/\(.*?\)|brand new|factory sealed|w\/.*$/gi, "").split(/\s+/).filter(Boolean).slice(0, 4).join(" ")).trim(); }
function wantedSources(it){
  const q = encodeURIComponent(wantKw(it)), cl = (A.cl || "").trim().toLowerCase(), g = s2 => `https://www.google.com/search?q=${encodeURIComponent(s2)}`;
  const txt = ((it.cat || "") + " " + (it.title || "")).toLowerCase();
  const music = /music|guitar|bass|amp|pedal|synth|keyboard|drum|audio|mic|speaker|instrument|dj/.test(txt), tech = /computer|laptop|gpu|graphics|cpu|monitor|pc|phone|tablet|console|electronic|printer/.test(txt), hobby = /collect|card|coin|lego|model|vintage|camera|lens/.test(txt);
  const L = [
    ["Craigslist wanted", cl ? `https://${cl}.craigslist.org/search/sss?query=${encodeURIComponent("wanted " + wantKw(it))}` : g(`site:craigslist.org wanted ${wantKw(it)} ${A.city || ""}`), "local"],
    ["Facebook ISO posts", `https://www.facebook.com/search/posts/?q=${encodeURIComponent("ISO " + wantKw(it))}`, "local"],
    ["Facebook \"looking for\"", `https://www.facebook.com/search/posts/?q=${encodeURIComponent("looking for " + wantKw(it))}`, "local"],
    ["Nextdoor", `https://nextdoor.com/search/posts/?query=${encodeURIComponent("looking for " + wantKw(it))}`, "local"],
    ["Buy Nothing groups", `https://www.facebook.com/search/groups/?q=${encodeURIComponent("buy nothing " + (A.city || ""))}`, "local"],
    ["Reddit [W] posts", `https://www.reddit.com/search/?q=${encodeURIComponent('"[W]" ' + wantKw(it))}&sort=new`, "all"],
    ...(music ? [["r/Gear4Sale", `https://www.reddit.com/r/Gear4Sale/search/?q=${q}&restrict_sr=1&sort=new`, "music"], ["TalkBass WTB", g(`site:talkbass.com WTB ${wantKw(it)}`), "music"], ["The Gear Page WTB", g(`site:thegearpage.net WTB ${wantKw(it)}`), "music"]] : []),
    ...(tech ? [["r/hardwareswap", `https://www.reddit.com/r/hardwareswap/search/?q=${q}&restrict_sr=1&sort=new`, "tech"]] : []),
    ...(hobby ? [["Hobby forums WTB", g(`WTB "${wantKw(it)}" forum`), "hobby"]] : []),
    ...(/canada|, (on|bc|ab|qc|mb|sk|ns|nb|nl|pe)\b/i.test(A.city || "") ? [["Kijiji wanted", `https://www.kijiji.ca/b-wanted/canada/${q}/k0`, "local"]] : [])
  ];
  return L.filter(x => !(it.ship === "local" && x[2] !== "local" && x[2] !== "all"));
}
function wantedAsk(it){
  const S2 = wantedSources(it), kw = wantKw(it);
  const reply = `Hi! I saw you're looking for ${/^[aeiou]/i.test(kw) ? "an" : "a"} ${kw}. I have one: ${it.title}, ${money(it.price) || "make an offer"}, ${condLabel(it.cond || "Good")}. ${it.ship === "local" ? `Pickup in ${town()}.` : `Pickup in ${town()}, or I can ship.`} Happy to send more photos.`;
  ask(`<h2 style="margin-top:0">Anyone looking for this?</h2><p class="why">These open searches for "wanted" and "ISO" posts for <b>${esc(kw)}</b>. If someone's looking, send them the reply below.</p>
    <div class="chips" id="wantRows">${S2.map(([n, u]) => `<a class="btn small" href="${u}" target="_blank" rel="noopener">${esc(n)} ›</a>`).join("")}</div>
    <p class="note" style="margin-top:8px">${esc(reply)}</p><div class="chips"><button class="small yel" id="wantCopy">Copy reply</button><button id="mNo">Done</button></div>`, null);
  $("wantCopy").onclick = async () => toast(await copy(reply) ? "Reply copied. Paste it to the person who's looking." : "Couldn't copy.");
  $("wantRows").onclick = async e => { if (!e.target.closest("a")) return; const x = items.find(y => y.id === it.id) || it; const nx = {...x, wantedAt: Date.now()}; await save(nx); if (cur?.id === nx.id) cur = nx; };
}
/* ---------- schedule a listing: pick when to post; at that time the app reminds you and opens it ready to copy ---------- */
function nextAt(dow, h){ const d = new Date(); d.setHours(h, 0, 0, 0); let add = (dow - d.getDay() + 7) % 7; if (add === 0 && d <= new Date()) add = 7; d.setDate(d.getDate() + add); return d; }
function presetAt(k){ const d = new Date(); if (k === "tonight") { d.setHours(19, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return d; } if (k === "fri") return nextAt(5, 18); if (k === "sat") return nextAt(6, 9); return null; }
const localDT = d => { const p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function renderSched(){
  const it = cur, box = $("schedBox"); if (!box || !it) return;
  box.hidden = it.status !== "draft"; $("fSched").hidden = box.hidden; $("schedSum").textContent = it.postAt ? fmtWhen(it.postAt) : ""; $("availFrom").value = it.availFrom || "";
  $("schedAt").value = it.postAt ? localDT(new Date(it.postAt)) : "";
  $("schedClear").hidden = !it.postAt;
  $("schedNow").textContent = it.postAt ? `Scheduled for ${fmtWhen(it.postAt)}. I'll remind you then and have it ready to copy.` : "Evenings and weekend mornings get the most buyers.";
  for (const b of $("schedChips").querySelectorAll("[data-sched]")) b.classList.toggle("yel", !!it.postAt && b.dataset.sched !== "clear" && Math.abs((presetAt(b.dataset.sched)?.getTime() || 0) - it.postAt) < 60e3);
}
async function setPostAt(t){ cur = {...cur, postAt: t || null}; await save(cur); renderSched(); toast(t ? `Scheduled for ${fmtWhen(t)}.` : "Not scheduled. Post it whenever you like."); if (t) alertHint("post"); }
$("schedChips").addEventListener("click", e => { const b = e.target.closest("[data-sched]"); if (!b || !cur) return; flush(); setPostAt(b.dataset.sched === "clear" ? null : presetAt(b.dataset.sched).getTime()); });
$("schedAt").addEventListener("change", () => { const t = new Date($("schedAt").value).getTime(); if (isFinite(t)) setPostAt(t); });
$("availFrom").addEventListener("change", async () => { cur = {...cur, availFrom: $("availFrom").value || ""}; await save(cur); toast(cur.availFrom ? "Added to the listing: available from that date." : "Available now."); });
// due items: banner on Shoot, a notification once, and opening one goes straight to the post buttons
var dueNotified = {};
function renderDue(){
  const b = $("pkSoon"); if (!b || !b.hidden) return;   // a pickup reminder takes the spot first
  const due = items.filter(x => x.status === "draft" && x.postAt && x.postAt <= Date.now()).sort((a, c) => a.postAt - c.postAt);
  const db = $("dueBar"); if (!db) return; db.hidden = !due.length; if (!due.length) return;
  db.dataset.id = due[0].id; db.innerHTML = `<span><b>Time to post${due.length > 1 ? ` (${due.length})` : ""}:</b> ${esc(due[0].title.slice(0, 40))}. Tap to open it ready to copy.</span>`;
  for (const x of due) notify("post", x.id + "@" + x.postAt, "Time to post", x.title.slice(0, 60));
}
$("dueBar").onclick = () => { const it = items.find(x => x.id === $("dueBar").dataset.id); if (!it) return; openEditor(it); setTimeout(() => $("posts")?.scrollIntoView({behavior: "smooth", block: "start"}), 100); toast("Tap a site: the listing is copied and the sell page opens."); };
setInterval(renderDue, 60e3);
// spread the To post items over the coming week: two a day, Thursday to Sunday evenings and weekend mornings first
async function spreadWeek(){
  const list = mine().filter(x => x.status === "draft" && !x.postAt); if (!list.length) { toast("Everything in To post is already scheduled."); return; }
  const slots = []; for (let d = 0; d < 7; d++) { const day = new Date(); day.setDate(day.getDate() + d); const w = day.getDay(); const hs = w === 6 || w === 0 ? [9, 18] : w >= 4 ? [18, 19] : [19]; for (const h of hs) { const t = new Date(day); t.setHours(h, 0, 0, 0); if (t > new Date()) slots.push(t.getTime()); } }
  for (const [i, x] of list.entries()) await save({...x, postAt: slots[i % slots.length]});
  render(); toast(`Scheduled ${list.length} item${list.length === 1 ? "" : "s"} over the week. You'll get a reminder for each.`);
}
/* ---------- files: save to Downloads, or the share sheet (Google Drive, Files, email) ---------- */
async function saveOrShare(name, blob){
  if (dl) { try { await dl.save({filename: name, data: blob}); return "saved"; } catch {} }
  const f = new File([blob], name, {type: blob.type});
  if (navigator.canShare?.({files: [f]})) { try { await navigator.share({files: [f], title: name}); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancel"; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return "downloaded";
}
/* ---------- earnings log ---------- */
function earnRows(){
  return items.filter(x => x.status === "sold" || x.status === "gone").sort((a, b) => (b.soldAt || b.goneAt || 0) - (a.soldAt || a.goneAt || 0)).map(x => {
    const P = Object.keys(x.posted || {}), k = x.soldOn || (P.length && P.every(s2 => !SITES[s2]?.local) ? P[0] : P.find(s2 => SITES[s2]?.local) || ""), got = x.status === "gone" ? 0 : Number(x.soldFor) || 0, fee = got ? Math.round(feeFor(k, got) * 100) / 100 : 0;
    const net = Math.round((got - fee - (x.payer === "seller" ? (x.logi?.cost || 0) : 0)) * 100) / 100, paid = Number(x.ins?.paid) || 0;
    return {x, when: x.soldAt || x.goneAt || 0, site: SITES[k]?.name || k || "Local / other", got, fee, net, paid, profit: paid ? Math.round((net - paid) * 100) / 100 : null};
  });
}
$("earnBtn").onclick = () => {
  const R = earnRows(), sum = f => R.reduce((a, r) => a + r[f], 0), month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const mR = R.filter(r => r.when >= month.getTime());
  ask(`<div id="earn"><h2 style="margin-top:0">Earnings and dashboard</h2><p><b class="money">${esc(money(sum("net")) || "$0")}</b> kept from ${R.filter(r => r.got).length} sales${R.some(r => !r.got) ? `, plus ${R.filter(r => !r.got).length} given away` : ""}. This month: <b class="money">${esc(money(mR.reduce((a, r) => a + r.net, 0)) || "$0")}</b>.</p>
    ${(() => { const P = R.filter(r => r.profit !== null && r.got); if (!P.length) return R.some(r => r.got) ? `<p class="why">Add what you paid (when you mark Sold, or in an item's Where it is, cost and insurance) to see profit.</p>` : ""; const pr = P.reduce((a, r) => a + r.profit, 0); return `<p>Profit over what you paid: <b class="money" style="${pr < 0 ? "color:var(--alert)" : ""}">${esc(pr < 0 ? "−" + money(-pr) : money(pr) || "$0")}</b> on ${P.length} sale${P.length === 1 ? "" : "s"} with a cost entered${P.length < R.filter(r => r.got).length ? ` (${R.filter(r => r.got).length - P.length} without)` : ""}.</p>`; })()}
    ${R.length ? `<table><tr><th>Date</th><th>Item</th><th>Site</th><th class="num">Kept</th>${R.some(r => r.profit !== null) ? `<th class="num">Profit</th>` : ""}</tr>${R.slice(0, 40).map(r => `<tr><td>${esc(day(r.when))}</td><td>${esc(r.x.title.slice(0, 34))}</td><td>${esc(r.site)}</td><td class="num">${r.got ? esc(money(r.net)) : "Free"}</td>${R.some(r => r.profit !== null) ? `<td class="num">${r.profit === null ? "" : esc(r.profit < 0 ? "−" + money(-r.profit) : money(r.profit) || "$0")}</td>` : ""}</tr>`).join("")}</table>` : `<p class="why">Nothing sold yet. Mark items Sold and they show up here.</p>`}
    ${(() => { const sold = items.filter(x => x.status === "sold" && x.soldAt && x.created), byC = {}; for (const x of sold) { const c = (x.cat || "Other").split(/[,/>]/)[0].trim(); (byC[c] ||= []).push((x.soldAt - x.created) / 864e5); }
      const stale = items.filter(x => x.status === "posted" && Date.now() - (x.listedAt || x.created || Date.now()) > 21 * 864e5), inStock = items.filter(x => ["inv", "draft", "posted", "pending"].includes(x.status));
      const rows = Object.entries(byC).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([c, d]) => `<tr><td>${esc(c)}</td><td class="num">${d.length}</td><td class="num">${Math.max(1, Math.round(d.reduce((a, v) => a + v, 0) / d.length))} days</td></tr>`).join("");
      return `<h3 style="margin-top:12px">Dashboard</h3><p>Still to sell: <b>${inStock.length}</b> items worth about <b class="money">${esc(money(inStock.reduce((a, x) => a + (Number(x.price) || 0), 0)) || "$0")}</b>.${stale.length ? ` <b style="color:var(--alert)">${stale.length} stale</b> (listed 3+ weeks): ${esc(stale.slice(0, 3).map(x => x.title.slice(0, 24)).join(", "))}. Try a price drop, Anyone looking?, or offer it free.` : ""}</p>${rows ? `<table><tr><th>Category</th><th class="num">Sold</th><th class="num">Avg time to sell</th></tr>${rows}</table>` : ""}`; })()}
    <p class="note">Fees are estimates (eBay about 13%, Reverb about 8%, local sales none). Keep this for your records; check with a tax pro about what you owe on sales above what you paid.</p>
    <div class="chips"><button class="small yel" id="earnCsv">Download CSV</button><button id="mNo">Done</button></div></div>`, null);
  $("earnCsv").onclick = async () => { const csv = toCsv([["Date", "Item", "Site", "Sold for", "Est. fees", "Kept", "Paid originally", "Profit"], ...R.map(r => [day(r.when), r.x.title, r.site, r.got, r.fee, r.net, r.paid || "", r.profit ?? ""])]); const res = await saveOrShare(`liquidate-earnings-${day(Date.now())}.csv`, new Blob(["﻿" + csv], {type: "text/csv"})); if (res !== "cancel") toast("Earnings spreadsheet saved."); };
};
/* ---------- backup and restore ---------- */
const b64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
const unb64 = async u => (await fetch(u)).blob();
$("bkSave").onclick = async () => {
  const b = $("bkSave"); b.disabled = true; $("bkNote").textContent = "Packing your backup…";
  try {
    const withPics = $("bkPics").checked, photos = [];
    if (withPics) for (const it of items) for (const p of photosOf(it)) { if (!p.small && !p.blob) continue; try { photos.push({id: p.id, itemId: it.id, t: p.t, thumb: typeof p.thumb === "string" ? p.thumb : "", small: await b64(p.small || p.blob)}); } catch {} }
    const ls = {}; for (const k of ["liq-setup", "liq-extras", "liq-area", "liq-spots", "liq-replies", "liq-cat", "liq-people", "liq-notdup"]) { const v = localStorage.getItem(k); if (v != null) ls[k] = v; }
    const data = {app: "LiquiDate", v: 1, at: Date.now(), items, photos, settings: ls};
    const res = await saveOrShare(`liquidate-backup-${day(Date.now())}.json`, new Blob([JSON.stringify(data)], {type: "application/json"}));
    $("bkNote").textContent = res === "cancel" ? "" : `Backup of ${items.length} items${withPics ? ` and ${photos.length} photos` : ""} ${res === "shared" ? "shared. Pick Google Drive to keep it safe." : "saved."}`;
    try { localStorage.setItem("liq-backup-at", String(Date.now())); } catch {}
  } catch (e) { $("bkNote").textContent = "Couldn't make the backup. Try without photos."; reportErr(e); }
  b.disabled = false;
};
$("bkLoad").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  let d; try { d = JSON.parse(await f.text()); } catch { toast("That file isn't a LiquiDate backup."); return; }
  if (d?.app !== "LiquiDate" || !Array.isArray(d.items)) { toast("That file isn't a LiquiDate backup."); return; }
  const have = new Set(items.map(x => x.id)), add = d.items.filter(x => x && x.id && !have.has(x.id));
  ask(`<h2 style="margin-top:0">Restore this backup?</h2><p>From ${esc(new Date(d.at).toLocaleString())}: ${d.items.length} items. <b>${add.length}</b> aren't on this phone and will be added. Items already here are left as they are.</p><div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto">Restore</button></div>`, async () => {
    busy("Restoring…", {pct: 5}); let n = 0;
    try {
      for (const [i, it] of add.entries()) { await save({...it}); n++; busy(`Restoring… ${i + 1} of ${add.length}`, {pct: (i + 1) / add.length * 90}); }
      const ids = new Set(add.map(x => x.id));
      for (const p of d.photos || []) { if (!ids.has(p.itemId)) continue; try { const blob = await unb64(p.small); const c = {id: p.id, itemId: p.itemId, n: null, t: p.t || Date.now(), blob, small: blob, thumb: p.thumb || ""}; await putPhoto(c); (photoMem[p.itemId] ||= []).push(withUrl(c)); } catch {} }
      for (const [k, v] of Object.entries(d.settings || {})) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
      render(); toast(`Restored ${n} item${n === 1 ? "" : "s"}.`);
    } catch (er) { reportErr(er); toast(`Restored ${n}, then something went wrong. Try again; nothing is duplicated.`); }
    busy();
  });
};
/* ---------- optional donation link (set donateUrl in config.js); never a paywall ---------- */
if (/^https:\/\//.test((window.LIQ_CONFIG || {}).donateUrl || "")) { $("donateLink").href = (window.LIQ_CONFIG || {}).donateUrl; $("donateWrap").hidden = false; }
if (/^https:\/\//.test((window.LIQ_CONFIG || {}).sourceUrl || "")) { $("sourceLink").href = window.LIQ_CONFIG.sourceUrl; $("sourceWrap").hidden = false; }
/* ---------- erase this phone's copy: the person owns their data ---------- */
$("eraseGo").onclick = () => { const n = window.claude?._caps?.db?._pending?.() || 0; ask(`<h2 style="margin-top:0">Erase this phone's copy?</h2><p>Items, photos and settings stored on this phone are cleared and the app reloads. Save a backup first if you want to keep anything. If you're signed in, your account's items stay in your cloud and come back when you sign in.</p>${n ? `<p><b style="color:var(--alert)">${n} change${n === 1 ? " hasn't" : "s haven't"} synced yet and will be lost.</b></p>` : ""}<div class="chips"><button id="mNo">Cancel</button><button class="go" id="mYes" style="width:auto">Erase</button></div>`, async () => {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("liq-")) localStorage.removeItem(k); } catch {}
  try { indexedDB.deleteDatabase("liquidate"); } catch {}
  try { for (const k of await caches.keys()) if (k.startsWith("liq-")) await caches.delete(k); } catch {}
  location.replace(location.pathname);
}); };
/* ---------- easy mode: big text and a Talk button on the camera screen ---------- */
function applyEasy(){ const on = localStorage.getItem("liq-easy") === "1"; document.documentElement.classList.toggle("easy", on); $("easyOn").checked = on; $("shotTalk").hidden = !on || !(window.SpeechRecognition || window.webkitSpeechRecognition); }
$("easyOn").onchange = () => { localStorage.setItem("liq-easy", $("easyOn").checked ? "1" : "0"); applyEasy(); toast($("easyOn").checked ? "Easy mode on: bigger text, and Talk on the camera screen." : "Easy mode off."); };
applyEasy();
$("shotTalk").onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  const r = new SR(); r.lang = navigator.language || "en-US"; r.interimResults = false; let said = "";
  r.onresult = e => { said = [...e.results].map(x => x[0].transcript).join(" ").trim(); };
  r.onend = () => { $("shotTalk").textContent = "🎤 Talk: say what this item is"; if (!said) return; const m = (meta[curN] ||= {}); m.note = [m.note, said].filter(Boolean).join(". "); saveMeta(); renderShot(); toast(`Noted for this item: "${said.slice(0, 60)}". The AI will use it.`); };
  try { r.start(); $("shotTalk").textContent = "Listening… tap Take photo when done"; } catch {}
};
/* ---------- room sweep toggle ---------- */
function sweep(){ return localStorage.getItem("liq-sweep") === "1"; }
function applySweep(){ $("sweepOn").checked = sweep(); renderShot(); }
$("sweepOn").onchange = () => { localStorage.setItem("liq-sweep", $("sweepOn").checked ? "1" : "0"); applySweep(); toast($("sweepOn").checked ? "Room sweep on. Just keep shooting." : "Room sweep off. Back to the guided shots."); };
setTimeout(applySweep, 0);
/* ---------- demo clip: record on the phone, save it to share with the listing ---------- */
$("clipIn").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !cur) return;
  const name = `demo-${(cur.title || "item").replace(/[^a-z0-9]+/gi, "-").slice(0, 30)}.${(f.name.split(".").pop() || "mp4").slice(0, 4)}`;
  const res = await saveOrShare(name, f);
  cur = {...cur, clip: true}; await save(cur); openEditor(cur);
  toast(res === "cancel" ? "Clip noted. The listing now says a demo video is available." : "Clip saved. Add it to your Facebook or Reverb listing as a video, and the listing now mentions it.");
};
/* ---------- seasonal timing: some things sell faster and higher at certain times of year ---------- */
var SEASON = [
  [/desk|office chair|backpack|calculator|laptop|dorm|mini fridge|bookshelf/, [7, 8], "back-to-school (July to August)"],
  [/guitar|amp|pedal|keyboard|synth|drum|console|game|lego|toy|camera|headphone|speaker|tablet|kids/, [10, 11], "the holidays (November to December)"],
  [/treadmill|exercise|bike trainer|dumbbell|weights|rowing|elliptical|fitness/, [0, 1], "New Year (January to February)"],
  [/patio|grill|lawn|mower|bike|bicycle|kayak|canoe|camping|tent|pool|garden|outdoor furniture/, [2, 3, 4], "spring (March to May)"],
  [/snow|ski|snowboard|heater|space heater|winter coat|snowblower/, [9, 10], "fall (October to November)"],
  [/air conditioner|ac unit|fan|cooler|paddle|swim/, [4, 5], "early summer (May to June)"]];
function seasonFor(it){
  const t = ((it.cat || "") + " " + (it.title || "")).toLowerCase(), m = new Date().getMonth();
  for (const [re, months, label] of SEASON) if (re.test(t)) {
    if (months.includes(m)) return {now: true, label};
    const ahead = Math.min(...months.map(x => (x - m + 12) % 12));
    return {now: false, label, months: ahead};
  }
  return null;
}
function renderSeason(){
  const el = $("seasonLine"); if (!el || !cur) return; const s2 = ["sold", "gone", "keep"].includes(cur.status) ? null : seasonFor(cur);
  el.hidden = !s2; if (!s2) return;
  el.innerHTML = s2.now ? `📈 <b>Good timing:</b> sells best around ${esc(s2.label)}.` : s2.months <= 3 ? `🗓 <b>Peak season ${s2.months === 1 ? "next month" : `in about ${s2.months} months`}</b> (${esc(s2.label)}).` : `🗓 Sells best around ${esc(s2.label)}.`;
}
/* ---------- one-tap repost: fresh title and description for a stale listing, then repost ---------- */
async function repost(level = "light"){
  // Runs in the background: the item stays usable, and the listing updates when the fresh version is ready.
  flush(); let it = cur; if (!it) return; const ph = photosOf(it);
  const reorder = ph.length > 1 ? [ph[ph.length - 1], ...ph.slice(0, -1)] : ph;
  const finish = async f => {
    const base = items.find(x => x.id === it.id) || it; photoMem[it.id] = reorder;
    const nx = {...base, ...(f ? {title: f.title || base.title, desc: f.desc || base.desc, ebayTitle: f.ebayTitle || base.ebayTitle, v: f.v || base.v} : {}), price: base.price, listedAt: Date.now(), reposts: (base.reposts || 0) + 1, thumb: reorder[0]?.thumb || base.thumb, relistFrom: Object.keys(base.posted || {}), posted: {}, status: "draft"};
    await save(nx); if (cur?.id === nx.id) openEditor(nx); else render();
    toast(`${f ? "Fresh title and description ready, newest photo first." : "Ready to relist, newest photo first."} Delete or renew the old listing, then tap a site to post it again.`);
  };
  if (!sample || level === "none") { await finish(null); return; }
  $("repostBtn")?.setAttribute("disabled", ""); toast("Writing a fresh title in the background. Keep going, it'll update here.");
  try {
    const pick = ph.length > imgMax ? [ph[ph.length - 1], ...ph.slice(0, imgMax - 1)] : ph.slice().reverse();
    const f = await draft(imgLimit && level === "heavy" ? pick.map(p => p.blob) : [], `RELIST: this listing has been up for a while without selling. Write a FRESH title (different wording and keyword order from: "${it.title}") and a fresh description, same facts and condition, honest as before. Lead with the newest photo. Keep the price at ${it.price} unless the notes say otherwise.`, `Old title: ${it.title}\nOld description: ${(it.desc || "").slice(0, 800)}`);
    await finish(f);
  } catch (e) { if (e?.code === "offline") await finish(null); else toast(errMsg(e) || "Couldn't write a fresh version. Try again."); $("repostBtn")?.removeAttribute("disabled"); }
}
/* ---------- garage sale mode: stickers for everything left, at quick-sale prices, with a pay QR ---------- */
function garageSale(){
  const left = mine().filter(x => ["inv", "draft", "posted", "free"].includes(x.status)); if (!left.length) { toast("Nothing left to sell."); return; }
  const gp = x => x.status === "free" ? 0 : Math.max(1, Math.round((Number(x.tiers?.quick?.price) || Number(x.price) * 0.7 || 1) / (x.price >= 20 ? 5 : 1)) * (x.price >= 20 ? 5 : 1));
  tagSheet(left.map(x => ({...x, price: gp(x)})));
  setTimeout(() => { const h = document.querySelector("#insReport h1"); if (h) h.textContent = "Garage sale stickers"; }, 0);
}
/* ---------- tax summary: a year of sales against what you paid ---------- */
function taxSummary(year){
  const R = earnRows().filter(r => r.got && new Date(r.when).getFullYear() === year);
  const paid = r => Number(r.x.ins?.paid) || 0, tot = f => R.reduce((a, r) => a + f(r), 0);
  const gain = R.filter(r => paid(r) && r.got > paid(r)), noPaid = R.filter(r => !paid(r)).length;
  return {R, year, sales: tot(r => r.got), fees: tot(r => r.fee), net: tot(r => r.net), paid: tot(paid), gain: gain.reduce((a, r) => a + (r.got - paid(r)), 0), gainN: gain.length, noPaid};
}
function showTax(year = new Date().getFullYear()){
  const t = taxSummary(year), years = [...new Set(earnRows().map(r => new Date(r.when).getFullYear()))].sort((a, b) => b - a);
  ask(`<div id="earn"><h2 style="margin-top:0">Tax summary ${year}</h2>${years.length > 1 ? `<div class="chips">${years.map(y => `<button class="small${y === year ? " yel" : ""}" data-ty="${y}">${y}</button>`).join("")}</div>` : ""}
    <table><tr><td>Sales</td><td class="num">${t.R.length}</td></tr><tr><td>Total sold for</td><td class="num">${esc(money(t.sales) || "$0")}</td></tr><tr><td>Estimated fees</td><td class="num">${esc(money(t.fees) || "$0")}</td></tr><tr><td>What you originally paid (where entered)</td><td class="num">${esc(money(t.paid) || "$0")}</td></tr><tr><td><b>Sold for more than you paid</b></td><td class="num"><b>${t.gainN} items, ${esc(money(t.gain) || "$0")}</b></td></tr></table>
    <p class="note">Most used personal items sell for less than you paid, which usually isn't taxable income. Items sold for more than you paid can be. ${t.noPaid ? `${t.noPaid} sale${t.noPaid === 1 ? " has" : "s have"} no "paid" amount; add it in each item's insurance details for a fuller picture. ` : ""}This is a summary for your records, not tax advice; check with a tax pro.</p>
    <div class="chips"><button class="small yel" id="taxCsv">Download CSV</button><button id="mNo">Done</button></div></div>`, null);
  $("modalBody").querySelectorAll("[data-ty]").forEach(b => b.onclick = () => showTax(+b.dataset.ty));
  $("taxCsv").onclick = async () => { const csv = toCsv([["Date", "Item", "Site", "Sold for", "Est. fees", "Kept", "Paid", "Bought", "Sold above paid"], ...t.R.map(r => [day(r.when), r.x.title, r.site, r.got, r.fee, r.net, r.x.ins?.paid || "", r.x.ins?.bought || "", (Number(r.x.ins?.paid) && r.got > Number(r.x.ins.paid)) ? (r.got - Number(r.x.ins.paid)).toFixed(2) : ""])]); const res = await saveOrShare(`liquidate-tax-${year}.csv`, new Blob(["﻿" + csv], {type: "text/csv"})); if (res !== "cancel") toast("Tax summary saved."); };
}
/* ---------- folded sections: closed by default, "Show all options" opens them all ---------- */
function foldOpen(){ return localStorage.getItem("liq-expand") === "1"; }
function applyFolds(){ const on = foldOpen(); if ($("expandOn")) $("expandOn").checked = on; for (const d of document.querySelectorAll("details.fold, details.more")) if (on) d.open = true; }
$("expandOn").onchange = () => { setTimeout(() => { if (cur) renderMenu(); }, 0); localStorage.setItem("liq-expand", $("expandOn").checked ? "1" : "0"); applyFolds(); if (!$("expandOn").checked) for (const d of document.querySelectorAll("details.fold")) if (d.id !== "fDisp") d.open = false; toast($("expandOn").checked ? "Every section opens by default." : "Back to the simple view."); };
applyFolds();
new MutationObserver(() => { if (foldOpen()) for (const d of document.querySelectorAll("details.fold:not([open]), details.more:not([open])")) d.open = true; }).observe(document.body, {childList: true, subtree: true});

/* ---------- spreadsheet view: every listing in one sortable table, plus Excel and Google Sheets export ---------- */
const TV_ST = {inv: "Undecided", keep: "Keeping", draft: "To post", review: "Needs OK", changes: "Sent back", posted: "Listed", pending: "Buyer coming", sold: "Sold", free: "Free pile", gone: "Given away", bundled: "In a bundle"};
const TV_COLS = [
  {k: "title", h: "Item", w: 40, v: x => x.title || ""},
  {k: "status", h: "Status", w: 13, v: x => TV_ST[x.status] || x.status || ""},
  {k: "price", h: "Asking", w: 10, n: 1, v: x => Number(x.price) || ""},
  {k: "low", h: "Low", w: 9, n: 1, v: x => Number(x.low) || ""},
  {k: "high", h: "High", w: 9, n: 1, v: x => Number(x.high) || ""},
  {k: "sold", h: "Sold for", w: 10, n: 1, v: x => x.status === "sold" ? Number(x.soldFor) || "" : ""},
  {k: "site", h: "Best site", w: 14, v: x => SITES[x.site]?.name || x.site || ""},
  {k: "on", h: "Listed on", w: 22, v: x => Object.keys(x.posted || {}).map(k => SITES[k]?.name || k).join(", ")},
  {k: "cond", h: "Condition", w: 14, v: x => x.cond || ""},
  {k: "cat", h: "Category", w: 18, v: x => x.cat || ""},
  {k: "ship", h: "Delivery", w: 12, v: x => x.ship === "local" ? "Pickup only" : "Will ship"},
  {k: "room", h: "Room", w: 12, v: x => x.ins?.room || ""},
  {k: "spot", h: "Shelf or bin", w: 12, v: x => x.ins?.spot || ""},
  {k: "owner", h: "Owner", w: 12, v: x => ownerOf(x) || ""},
  {k: "pics", h: "Photos", w: 8, n: 1, v: x => Math.max((x.pics || []).length, (photoMem[x.id] || []).length) || ""},
  {k: "added", h: "Added", w: 11, v: x => day(x.created)},
  {k: "updated", h: "Updated", w: 11, v: x => day(x.updated)},
  {k: "soldAt", h: "Sold date", w: 11, v: x => day(x.soldAt)},
  {k: "desc", h: "Description", w: 60, v: x => (x.desc || "").slice(0, 2000), file: 1}
];
const TV_GROUPS = {all: ["All items", () => true], active: ["Still for sale", x => !["sold", "gone", "keep"].includes(x.status)], ...Object.fromEntries(Object.entries(TV_ST).map(([k, l]) => [k, [l, x => x.status === k]]))};
let tvSort = {k: "updated", d: -1}, tvGroup = "all", tvQ = "";
function tvRows(){
  const q = tvQ.trim().toLowerCase(), col = TV_COLS.find(c => c.k === tvSort.k) || TV_COLS[0];
  const rows = mine().filter(TV_GROUPS[tvGroup]?.[1] || (() => true)).filter(x => !q || [x.title, x.cat, x.cond, x.ins?.room, x.ins?.spot, x.ins?.brand, x.ins?.model, TV_ST[x.status]].join(" ").toLowerCase().includes(q));
  return rows.sort((a, b) => { const A = col.v(a), B = col.v(b); if (A === "" && B !== "") return 1; if (B === "" && A !== "") return -1; return (col.n ? (A || 0) - (B || 0) : String(A).localeCompare(String(B), undefined, {numeric: true, sensitivity: "base"})) * tvSort.d; });
}
const tvMatrix = (rows, all) => { const cols = TV_COLS.filter(c => all || !c.file); return [cols.map(c => c.h), ...rows.map(x => cols.map(c => c.v(x)))]; };
function sheetView(){
  let el = $("tblView");
  if (!el) {
    el = document.createElement("section"); el.id = "tblView"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Spreadsheet view");
    el.innerHTML = `<div class="tvbar"><b class="tvh">Spreadsheet</b><button class="small" id="tvClose">Close</button></div>
      <div class="tvtools"><select id="tvGroup" aria-label="Which items">${Object.entries(TV_GROUPS).map(([k, [l]]) => `<option value="${k}">${esc(l)}</option>`).join("")}</select><input type="search" id="tvQ" placeholder="Search" aria-label="Search items"></div>
      <div class="tvexp"><button class="small yel" id="tvXlsx">Excel file</button><button class="small yel" id="tvGs">Google Sheets</button><button class="small" id="tvCsv">CSV</button></div>
      <p class="tvsum" id="tvSum"></p><div class="tvwrap"><table id="tvTable"></table></div>`;
    document.body.append(el);
    $("tvClose").onclick = () => { el.hidden = true; document.body.style.overflow = ""; };
    $("tvGroup").onchange = e => { tvGroup = e.target.value; tvDraw(); };
    $("tvQ").oninput = e => { tvQ = e.target.value; tvDraw(); };
    $("tvTable").onclick = e => {
      const th = e.target.closest("th[data-k]"); if (th) { const k = th.dataset.k; tvSort = {k, d: tvSort.k === k ? -tvSort.d : (TV_COLS.find(c => c.k === k)?.n || ["added", "updated", "soldAt"].includes(k) ? -1 : 1)}; tvDraw(); return; }
      const tr = e.target.closest("tr[data-id]"); if (!tr) return; const it = items.find(x => x.id === tr.dataset.id); if (!it) return;
      el.hidden = true; document.body.style.overflow = ""; flush(); openEditor(it);
    };
    $("tvXlsx").onclick = async () => { const rows = tvRows(); if (!rows.length) { toast("Nothing to export here."); return; } const res = await saveOrShare(`liquidate-listings-${day(Date.now())}.xlsx`, xlsxBlob(tvMatrix(rows, true), TV_COLS)); if (res !== "cancel") toast(`${rows.length} items saved as an Excel file. It also opens in Google Sheets.`); };
    $("tvCsv").onclick = async () => { const rows = tvRows(); if (!rows.length) { toast("Nothing to export here."); return; } const res = await saveOrShare(`liquidate-listings-${day(Date.now())}.csv`, new Blob(["﻿" + toCsv(tvMatrix(rows, true))], {type: "text/csv"})); if (res !== "cancel") toast(`${rows.length} items saved as CSV.`); };
    $("tvGs").onclick = async () => {
      const rows = tvRows(); if (!rows.length) { toast("Nothing to export here."); return; }
      const tsv = tvMatrix(rows, true).map(r => r.map(v => String(v ?? "").replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
      const ok = copy(tsv); window.open("https://sheets.new", "_blank", "noopener");
      toast((await ok) ? `Copied ${rows.length} items. In the new Google Sheet, tap cell A1 and Paste.` : "Couldn't copy here. Use Excel file instead, then open it in Google Sheets.");
    };
  }
  el.hidden = false; document.body.style.overflow = "hidden"; tvDraw();
}
function tvDraw(){
  const rows = tvRows(), cols = TV_COLS.filter(c => !c.file && (c.k !== "owner" || NAMES().length > 1));
  const sum = f => rows.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  $("tvSum").innerHTML = `<b>${rows.length}</b> item${rows.length === 1 ? "" : "s"} · asking <b>${esc(money(sum(x => x.status === "sold" || x.status === "gone" ? 0 : x.price)) || "$0")}</b> · sold <b>${esc(money(sum(x => x.status === "sold" ? x.soldFor : 0)) || "$0")}</b>. Tap a column to sort, a row to open it.`;
  const img = x => typeof x.thumb === "string" && x.thumb.startsWith("data:image/") ? `<img alt="" src="${esc(x.thumb)}">` : `<span class="tvph"></span>`;
  $("tvTable").innerHTML = `<thead><tr><th class="tvimg"></th>${cols.map(c => `<th data-k="${c.k}"${c.n ? ' class="num"' : ""} aria-sort="${tvSort.k === c.k ? (tvSort.d > 0 ? "ascending" : "descending") : "none"}">${esc(c.h)}${tvSort.k === c.k ? (tvSort.d > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
    <tbody>${rows.length ? rows.map(x => `<tr data-id="${esc(x.id)}"><td class="tvimg">${img(x)}</td>${cols.map(c => { const v = c.v(x); return `<td${c.n ? ' class="num"' : ""}${c.k === "title" ? ' class="tvt"' : ""}>${esc(c.n && v !== "" && c.k !== "pics" ? money(v) : v)}</td>`; }).join("")}</tr>`).join("") : `<tr><td colspan="${cols.length + 1}" class="tvnone">No items match.</td></tr>`}</tbody>`;
}
/* Minimal .xlsx writer (one sheet, bold frozen header, filters, money format). Zip entries are stored, not compressed. */
function xlsxBlob(matrix, cols){
  const enc = new TextEncoder(), x = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  const ref = (r, c) => { let s = ""; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s + (r + 1); };
  const money1 = new Set(cols.map((c, i) => c.n && c.k !== "pics" ? i : -1));
  const sheetRows = matrix.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => v === "" || v == null ? "" : typeof v === "number" && r ? `<c r="${ref(r, c)}"${money1.has(c) ? ' s="2"' : ""}><v>${v}</v></c>` : `<c r="${ref(r, c)}" t="inlineStr"${r ? "" : ' s="1"'}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join("")}</row>`).join("");
  const last = ref(Math.max(0, matrix.length - 1), matrix[0].length - 1);
  const files = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Listings" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Listings!$A$1:$${last.replace(/\d+$/, "")}$${matrix.length}</definedName></definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFD400"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" xSplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w || 12}" customWidth="1"/>`).join("")}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`
  };
  const crcT = xlsxBlob.t ||= Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const parts = [], central = []; let off = 0;
  const hdr = (sig, fields) => { const b = new DataView(new ArrayBuffer(4 + fields.reduce((a, [s]) => a + s, 0))); b.setUint32(0, sig, true); let p = 4; for (const [s, v] of fields) { s === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += s; } return new Uint8Array(b.buffer); };
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), data = enc.encode(text), c = crc(data);
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, data.length], [4, data.length], [2, nm.length], [2, 0]];
    const local = hdr(0x04034b50, common); parts.push(local, nm, data);
    central.push(hdr(0x02014b50, [[2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), nm);
    off += local.length + nm.length + data.length;
  }
  const cSize = central.reduce((a, b) => a + b.length, 0), n = Object.keys(files).length;
  return new Blob([...parts, ...central, hdr(0x06054b50, [[2, 0], [2, 0], [2, n], [2, n], [4, cSize], [4, off], [2, 0]])], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
$("tvBtn").onclick = sheetView;

/* ---------- phone Back button: closes the open dialog or item instead of leaving the app ----------
   While a dialog or item is open there is one extra history entry. Back pops it and closes the top one.
   Never calls history.back() itself, so quick open/close sequences can't walk out of the app. */
(() => {
  const OV = ["modal", "editor"].filter(id => $(id));
  const sync = () => { if (OV.some(id => !$(id).hidden) && !history.state?.liqOverlay) history.pushState({...(history.state || {}), liqOverlay: 1}, ""); };
  const mo = new MutationObserver(sync); OV.forEach(id => mo.observe($(id), {attributes: true, attributeFilter: ["hidden"]}));
  addEventListener("popstate", () => {
    if (!$("modal").hidden) { const no = $("mNo"); if (no) no.click(); else $("modal").hidden = true; }
    else if (!$("editor").hidden) closeEditor();
    sync();
  });
})();
/* ---------- pickup slots: offer up to 3 times, the buyer picks one, the address goes out only after that ---------- */
function slotLabel(t){ const d = new Date(t), now = new Date(), tm = new Date(now); tm.setDate(now.getDate() + 1);
  const day = d.toDateString() === now.toDateString() ? "Today" : d.toDateString() === tm.toDateString() ? "Tomorrow" : d.toLocaleDateString([], {weekday: "short"});
  return `${day} ${d.toLocaleTimeString([], {hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined})}`; }
function slotChoices(){ const out = []; for (let d = 0; d < 4 && out.length < 10; d++) for (const h of [10, 13, 18, 19]) { const t = new Date(); t.setDate(t.getDate() + d); t.setHours(h, 0, 0, 0); if (t.getTime() > Date.now() + 45 * 60e3) out.push(t.getTime()); } return out.slice(0, 10); }
function renderSlots(it, k){
  const row = $("pkSlots"); if (!row) return; const sel = (k.slots || []).filter(t => t > Date.now() - 3600e3);
  row.hidden = $("pkSlotsWhy").hidden = !!k.ok; if (k.ok) return;
  const all = [...new Set([...sel, ...slotChoices()])].sort((a, b) => a - b);
  row.innerHTML = all.map(t => { const i = sel.indexOf(t); return `<button class="small${i >= 0 ? " yel" : ""}" data-slot="${t}">${i >= 0 ? i + 1 + ") " : ""}${esc(slotLabel(t))}</button>`; }).join("");
}
$("pkSlots").addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (!b || !cur) return; const t = Number(b.dataset.slot), s = [...(cur.pick?.slots || [])];
  const i = s.indexOf(t); if (i >= 0) s.splice(i, 1); else { if (s.length >= 3) { toast("Three choices is plenty. Tap one to remove it first."); return; } s.push(t); }
  s.sort((a, c) => a - c); savePick({slots: s, ...(s.length === 1 ? {at: localDT(new Date(s[0]))} : {})}); });
{ const prop = $("pkPropose").onclick, conf = $("pkConfirm").onclick;
  $("pkPropose").onclick = async () => { const k = cur.pick || {}, s = k.slots || []; if (s.length < 2) return prop();
    const t = `Hi${k.name ? " " + k.name : ""}! Which time works to pick up the ${cur.title}? ${s.map((x, i) => `${i + 1}) ${slotLabel(x)}`).join("  ")}.${cur.status !== "free" && cur.price ? ` It's ${money(cur.price)}${payLinks(cur).length ? ", cash or " + payLinks(cur).map(x => x[0]).join(" or ") : ", cash"}.` : ""} Reply with the number and I'll send the ${(k.spot || "home") === "public" ? "meeting spot" : "address"}.`;
    toast(await copy(t) ? "Copied. When they answer, tap Buyer confirmed and pick their time." : "Couldn't copy."); };
  $("pkConfirm").onclick = () => { const s = cur.pick?.slots || []; if (s.length < 2) return conf();
    ask(`<h2 style="margin-top:0">Which time did they pick?</h2><div class="hrow" id="slotPick">${s.map((x, i) => `<button class="small yel" data-sp="${x}">${i + 1}) ${esc(slotLabel(x))}</button>`).join("")}</div><div class="chips"><button id="mNo">Close</button></div>`);
    $("slotPick").onclick = e => { const b = e.target.closest("[data-sp]"); if (!b) return; $("modal").hidden = true; savePick({at: localDT(new Date(Number(b.dataset.sp))), ok: Date.now()}); toast("Confirmed. Now copy the address for them."); }; };
}

/* ---------- buyer messages: check as soon as it's pasted ---------- */
{ let t; $("buyerMsg").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => $("chkMsg").click(), 500); }); }

/* ---------- eBay label: package size and weight in the form eBay asks for ---------- */
$("ebayLbl").onclick = async () => { const L = cur?.logi || {}, dims = String(L.box || "").split(/\s*[x×*]\s*/i).map(Number).filter(n => n > 0);
  if (dims.length !== 3 || !L.lb) { toast("No box size or weight yet. Tap Size it from a photo, or type them in."); return; }
  const lb = Math.floor(L.lb), oz = Math.round((L.lb - lb) * 16), w = oz === 16 ? `${lb + 1} lb 0 oz` : `${lb} lb ${oz} oz`;
  const t = `Package: ${dims.join(" x ")} in\nWeight: ${w}${L.fragile ? "\nFragile: pack with 2 in of padding" : ""}`;
  toast(await copy(t) ? `Copied: ${dims.join("x")} in, ${w}. Add 1 to 2 lb if you're unsure; eBay charges more if it's under-declared.` : "Couldn't copy."); };

/* ---------- alerts: each kind is off until you turn it on, and only alerts once per thing ---------- */
const ALERTS = {pickup: ["Pickup coming up", "An hour before a confirmed pickup"], takedown: ["Take down sold listings", "A sold item is still up on another site after 3 hours"], post: ["Time to post", "A listing you scheduled is due"], drop: ["Price drop due", "An item has sat a week without selling"], delisted: ["Listing came down", "Marked removed, expired or ended on another phone"]};
const alertPrefs = () => { try { return JSON.parse(localStorage.getItem("liq-alerts") || "{}") || {}; } catch { return {}; } };
const canNotify = () => "Notification" in window && Notification.permission === "granted";
async function notify(type, key, title, body){
  if (!alertPrefs()[type] || !canNotify()) return;
  let sent = {}; try { sent = JSON.parse(localStorage.getItem("liq-alerted") || "{}") || {}; } catch {}
  const id = type + ":" + key; if (sent[id]) return; sent[id] = Date.now();
  for (const [k, v] of Object.entries(sent)) if (Date.now() - v > 30 * 864e5) delete sent[k];
  try { localStorage.setItem("liq-alerted", JSON.stringify(sent)); } catch {}
  const o = {body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: id};
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) { await r.showNotification(title, o); return; } } catch {}
  try { new Notification(title, o); } catch {}
}
// a one-time quiet hint instead of a permission popup
function alertHint(type){ if (alertPrefs()[type] || localStorage.getItem("liq-alert-hint")) return; try { localStorage.setItem("liq-alert-hint", "1"); } catch {}
  setTimeout(() => toast(`Want a heads-up for this? Turn on "${ALERTS[type][0]}" in Setup → Alerts.`), 2500); }
function renderAlerts(){ const P = alertPrefs(), el = $("alertSw"); if (!el) return;
  el.innerHTML = Object.entries(ALERTS).map(([k, [n, d]]) => `<label class="sw"><span><b>${esc(n)}</b><small>${esc(d)}</small></span><input type="checkbox" role="switch" data-al="${k}"${P[k] ? " checked" : ""}></label>`).join("");
  const on = Object.values(P).some(Boolean); $("alertNote").textContent = !("Notification" in window) ? (IOS ? "On iPhone, alerts need LiquiDate added to your Home Screen (Share → Add to Home Screen), then open it from there." : "This browser can't show alerts.") : Notification.permission === "denied" && on ? "Alerts are blocked for LiquiDate in your phone's settings. Allow notifications there to get them." : "Alerts come while LiquiDate is open or was used recently. Nothing is sent from a server.";
  $("alertSum").textContent = Object.values(P).filter(Boolean).length ? `${Object.values(P).filter(Boolean).length} on` : "all off"; }
$("alertSw").addEventListener("change", async e => { const k = e.target.dataset.al; if (!k) return; const P = alertPrefs(); P[k] = e.target.checked;
  if (P[k] && "Notification" in window && Notification.permission === "default") { try { await Notification.requestPermission(); } catch {} }
  if (P[k] && !canNotify()) { P[k] = false; toast("Your phone didn't allow alerts for LiquiDate, so this stays off."); }
  try { localStorage.setItem("liq-alerts", JSON.stringify(P)); } catch {} renderAlerts(); if (P[k]) { toast(`${ALERTS[k][0]}: on.`); checkAlerts(); } });
function checkAlerts(){ if (!Object.values(alertPrefs()).some(Boolean)) return; const now = Date.now();
  for (const x of items) {
    if (x.status === "sold" && tdLeft(x).length && now - (x.soldAt || now) > 3 * 3600e3) notify("takedown", x.id, "Still listed after selling", `${x.title.slice(0, 50)} is still up on ${tdLeft(x).map(k => SITES[k]?.short || SITES[k]?.name).join(", ")}.`);
    for (const [k, o] of offRecent(x)) if (o.by !== DEV) notify("delisted", x.id + k + o.at, `Off ${SITES[k]?.name || k}: ${OFFWHY[o.why] || o.why}`, x.title.slice(0, 60));
    if (x.status === "posted") { const d = dropInfo(x); if (d) notify("drop", x.id + "@" + (x.lastDrop || 0), "Time for a price drop?", `${x.title.slice(0, 50)}: try ${money(d.to)}.`); }
  } }
renderAlerts(); setInterval(checkAlerts, 5 * 60e3); setTimeout(checkAlerts, 3000); document.addEventListener("visibilitychange", () => { if (!document.hidden) checkAlerts(); });

/* ---------- delisted: a listing came down on one site, and why ---------- */
var OFFWHY = {expired: "expired", removed: "removed by the site", ended: "I ended it", sold: "sold there", other: "other reason"};
var DEV = (() => { try { let d = localStorage.getItem("liq-dev"); if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem("liq-dev", d); } return d; } catch { return "x"; } })();
function offRecent(x){ return Object.entries(x.off || {}).filter(([k, o]) => !x.posted?.[k] && Date.now() - (o.at || 0) < 7 * 864e5 && !["sold", "gone"].includes(x.status)); }
async function markOff(k, why, note = ""){
  if (why === "sold") { $("modal").hidden = true; cur = {...cur, soldOn: k}; renderStatus(); $("statusBtns").querySelector('[data-s="sold"]')?.click(); return; }
  const posted = {...(cur.posted || {})}; delete posted[k];
  cur = {...cur, posted, off: {...(cur.off || {}), [k]: {at: Date.now(), why, note: String(note).slice(0, 140), by: DEV}}, ...(cur.status === "posted" && !Object.keys(posted).length ? {status: "draft"} : {})};
  await save(cur); openEditor(cur);
  toast(why === "removed" ? `Marked as removed from ${SITES[k]?.name}. Check the site's message for what to fix before relisting.` : why === "expired" ? `Marked expired on ${SITES[k]?.name}. Tap the site to relist it.` : `Marked off ${SITES[k]?.name}.`);
}
function offAsk(k){
  ask(`<h2 style="margin-top:0">Did the ${esc(SITES[k]?.name || k)} listing come down?</h2><p class="why" style="margin:0">Pick why. It shows on the item so you know to relist or fix it.</p>
    <div class="hrow" id="offWhy">${Object.entries(OFFWHY).map(([w, l]) => `<button class="small${w === "sold" ? " yel" : ""}" data-w="${w}">${esc(l[0].toUpperCase() + l.slice(1))}</button>`).join("")}</div>
    <div class="chips"><button id="mNo">Close</button></div>`);
  $("offWhy").onclick = e => { const b = e.target.closest("[data-w]"); if (!b) return; $("modal").hidden = true; markOff(k, b.dataset.w); };
}
// Site emails and app notices pasted into the message box: which site, and why it came down
const OFFRE = [
  ["removed", /\b(removed|taken down|took down|deleted|rejected|flagged|blocked)\b[^.]{0,80}\b(listing|post(ing)?|item|ad)\b|\b(listing|post(ing)?|item|ad)\b[^.]{0,80}\b(was|has been|been) (removed|flagged|rejected|taken down)|\b(violat\w*|commerce polic\w*|against our (rules|policies)|prohibited|community standards)\b/i],
  ["sold", /\b(you sold|item sold|has sold|your item sold|congrats[^.]{0,30}sold|order (confirmed|received)|ship (it|your item) by)\b/i],
  ["expired", /\b(expired|has expired|will expire|listing (has )?ended|didn'?t sell|did not sell|unsold|renew (your|it|this)|time to relist)\b/i],
];
function offFromText(t){
  const why = OFFRE.find(([, re]) => re.test(t))?.[0]; if (!why) return false;
  const named = Object.keys(SITES).filter(k => new RegExp(k === "facebook" ? "facebook|marketplace" : k, "i").test(t)), P = Object.keys(cur.posted || {});
  const k = named.find(x => P.includes(x)) || named[0] || (P.length === 1 ? P[0] : ""); if (!k || !SITES[k]) return false;
  $("chkOut").innerHTML = `<div class="scan warn"><b>Looks like ${esc(SITES[k].name)}: ${esc(OFFWHY[why])}.</b>${why === "removed" ? `<div>Sites usually say which rule it broke. Fix that wording or photo before you relist.</div>` : ""}<div class="chips" style="margin-top:8px"><button class="small yel" id="offYes">${why === "sold" ? "Mark sold" : "Mark it delisted"}</button></div></div>`;
  $("offYes").onclick = () => markOff(k, why, t);
  return true;
}
}

// iPhone in Safari: one gentle tip, once, that LiquiDate can live on the home screen.
setTimeout(() => { try {
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (!IOS || standalone || localStorage.getItem("liq-a2hs") || !document.body.classList.contains("ready") || !$("wiz").hidden) return;
  localStorage.setItem("liq-a2hs", "1"); toast("Tip: tap Share, then Add to Home Screen, so LiquiDate opens like an app.");
} catch {} }, 6000);
