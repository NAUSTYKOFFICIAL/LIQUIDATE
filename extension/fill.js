// LiquiDate Autofill: fills a selling site's listing form with the item you picked in LiquiDate.
// It finds each box by what it is labelled (Title, Price, Description...), using the rules LiquiDate sends,
// so a site moving its boxes around, or LiquiDate changing, doesn't need a new add-on.
// It never presses Post: you check the form and post it yourself.
(() => {
  if (window.top !== window || window.__liqFill) return;
  window.__liqFill = true;
  const FRESH = 30 * 60 * 1000, KEEP = 24 * 60 * 60 * 1000, WATCH = 15 * 60 * 1000;
  const norm = s => String(s || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.[\]]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const txt = n => (n?.textContent || "").replace(/\s+/g, " ").trim();
  const re = s => { try { return new RegExp(s, "i"); } catch { return null; } };
  const strs = a => Array.isArray(a) ? a.filter(x => typeof x === "string" && x.length < 200) : [];
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Which rules: the newest of the ones LiquiDate last sent and the ones bundled with the add-on.
  function pickRules(stored){
    const b = self.LIQ_RULES || {version: 0, sites: {}};
    return stored && stored.sites && Number(stored.version) >= Number(b.version || 0) ? stored : b;
  }
  function siteFor(rules, loc = location){
    const host = loc.hostname.toLowerCase(), where = host + loc.pathname.toLowerCase();
    for (const [k, s] of Object.entries(rules.sites || {})) {
      if (!strs(s.hosts).some(h => host === h || host.endsWith("." + h))) continue;
      const paths = strs(s.paths);
      if (!paths.length || paths.some(p => where.includes(p.toLowerCase()))) return k;
    }
    return null;
  }

  // ---- are you signed in here? ----
  // Each site's account block in the rules lists what the page shows when you're signed out and signed in.
  // Signed-out wins. The answer goes back to LiquiDate's Setup so the site shows green. No passwords, ever.
  function hostSite(rules, loc = location){
    const host = loc.hostname.toLowerCase();
    for (const [k, s] of Object.entries(rules.sites || {})) if (strs(s.hosts).some(h => host === h || host.endsWith("." + h))) return k;
    return null;
  }
  function accountState(a, doc = document){
    const any = list => strs(list).some(sel => { try { return !!doc.querySelector(sel); } catch { return false; } });
    if (any(a?.out)) return false;
    if (any(a?.in)) return true;
    return null;
  }
  async function checkAccount(st){
    const r = pickRules(st.rules), k = hostSite(r), a = k && r.sites[k].account; if (!a) return;
    for (const ms of [1200, 3500, 8000]) {   // pages draw their header late
      await wait(ms); const now = accountState(a); if (now === null) continue;
      const all = (await chrome.storage.local.get("accounts")).accounts || {}, was = all[k];
      if (!was || was.in !== now || Date.now() - (was.at || 0) > 10 * 60 * 1000) await chrome.storage.local.set({accounts: {...all, [k]: {in: now, at: Date.now()}}});
      return;
    }
  }

  // ---- what a box is called ----
  function before(c, el){ let s = ""; for (const ch of c.childNodes) { if (ch === el || ch.contains?.(el)) break; s += " " + (ch.textContent || ""); } s = s.replace(/\s+/g, " ").trim(); return s.length <= 60 ? s : ""; }
  function labelsOf(el, frame){
    const out = [], doc = el.ownerDocument, add = (s, w) => { s = norm(s); if (s && s.length <= 140) out.push([s, w]); };
    for (const n of frame ? [frame, el] : [el]) {
      add(n.getAttribute?.("aria-label"), 3);
      for (const id of (n.getAttribute?.("aria-labelledby") || "").split(/\s+/)) { const l = id && n.ownerDocument.getElementById(id); if (l) add(txt(l), 3); }
      if (n.labels) for (const l of n.labels) add(txt(l), 3);
      if (n.tagName === "FIELDSET") { const lg = n.querySelector(":scope > legend"); if (lg) add(txt(lg), 3); }   // e.g. eBay's "Select the condition of your item"
      const cl = n.closest?.("label"); if (cl) add(txt(cl).slice(0, 140), 2);
      add(n.getAttribute?.("placeholder"), 2); add(n.getAttribute?.("data-placeholder"), 2); add(n.getAttribute?.("title"), 2);
      add(n.getAttribute?.("name"), 1); add(n.id, 1);
      let p = n; for (let i = 0; i < 4 && p.parentElement; i++) { p = p.parentElement; const t = before(p, n); if (t) { add(t, 1); break; } }
    }
    void doc; return out;
  }
  const visible = el => { if (el.type === "file") return true; const r = el.getClientRects(); if (!r.length) return false; const st = el.ownerDocument.defaultView.getComputedStyle(el); return st.visibility !== "hidden" && st.display !== "none"; };

  // ---- candidate boxes for each kind of field ----
  function docs(){
    const out = [{d: document}];
    for (const f of document.querySelectorAll("iframe")) { try { const d = f.contentDocument; if (d && d.body) out.push({d, f}); } catch {} }
    return out;
  }
  const SEL = {
    text: "input:not([type]),input[type=text],input[type=search],input[type=number],input[type=tel],textarea,[contenteditable=''],[contenteditable=true]",
    long: "textarea,[contenteditable=''],[contenteditable=true]",
    choose: "select,[role=combobox],[aria-haspopup=listbox],[aria-haspopup=menu],[aria-haspopup=true],[role=radiogroup],fieldset",
    files: "input[type=file]"
  };
  function candidates(kind){
    const out = [];
    for (const {d, f} of docs()) {
      for (const el of d.querySelectorAll(SEL[kind] || SEL.text)) {
        if (el.disabled || el.readOnly || !visible(el)) continue;
        if (kind === "files" && el.accept && !/image|\.jpe?g|\.png/i.test(el.accept)) continue;   // e.g. Facebook's separate video picker
        out.push({el, f});
      }
      if (f && kind === "long" && (d.designMode === "on" || d.body.isContentEditable) && visible(f)) out.push({el: d.body, f, frameBody: true});
    }
    return out;
  }
  function score(field, c){
    const labs = c.frameBody ? labelsOf(c.f) : labelsOf(c.el, null);
    const ex = strs(field.exclude).map(re).filter(Boolean);
    if (labs.some(([s, w]) => w >= 1 && ex.some(r => r.test(s)))) return 0;
    const pats = strs(field.labels).map(re); let best = 0;
    pats.forEach((r, j) => { if (!r) return; for (const [s, w] of labs) if (r.test(s)) best = Math.max(best, w * 10 + (pats.length - j) * 2); });
    return best;
  }
  function find(field, done, force){
    const kind = field.kind === "long" ? "long" : field.kind === "choose" ? "choose" : field.kind === "files" ? "files" : "text";
    for (const s of strs(field.selectors)) {
      for (const {d} of docs()) { let el = null; try { el = d.querySelector(s); } catch {} if (el && !el.disabled && visible(el) && (force || !done.has(el))) return {el}; }
    }
    let top = null, ts = 0;
    for (const c of candidates(kind)) {
      if (!force && done.has(c.el)) continue;
      if (kind === "text" && c.el.isContentEditable && c.el.getAttribute("role") !== "textbox") continue;
      const s = score(field, c); if (s > ts) { ts = s; top = c; }
    }
    if (!top && kind === "long") return find({...field, kind: "text"}, done, force);
    if (!top && kind === "files") { const all = candidates("files"); if (all.length === 1 && (force || !done.has(all[0].el))) return all[0]; }
    return top;
  }

  // ---- putting values in ----
  function fire(el, type, init){ el.dispatchEvent(type === "input" ? new InputEvent("input", {bubbles: true, inputType: "insertText", data: init}) : new Event(type, {bubbles: true})); }
  function setText(el, v){
    const w = el.ownerDocument.defaultView;
    el.focus({preventScroll: true});
    if (el.isContentEditable) {
      const sel = w.getSelection(), r = el.ownerDocument.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r);
      if (!el.ownerDocument.execCommand("insertText", false, v) || norm(el.textContent) !== norm(v)) { el.textContent = ""; v.split("\n").forEach((line, i) => { if (i) el.appendChild(el.ownerDocument.createElement("br")); el.appendChild(el.ownerDocument.createTextNode(line)); }); fire(el, "input", v); }
    } else {
      const proto = el.tagName === "TEXTAREA" ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
      fire(el, "input", v); fire(el, "change");
    }
    el.dispatchEvent(new FocusEvent("blur")); el.dispatchEvent(new FocusEvent("focusout", {bubbles: true}));
    return true;
  }
  function bestText(nodes, want){
    const W = norm(want).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); if (!W) return null;
    const wt = W.split(" "); let top = null, ts = 0;
    for (const n of nodes) {
      const t = norm(n.label ?? txt(n)).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); if (!t || t.length > 80) continue;
      let s = t === W ? 100 : t.startsWith(W) || W.startsWith(t) ? 80 : t.includes(W) ? 65 : 0;
      if (!s) { const tt = t.split(" "), hit = wt.filter(x => tt.includes(x)).length; s = hit ? Math.round(50 * hit / Math.max(wt.length, tt.length)) : 0; }
      if (s > ts) { ts = s; top = n; }
    }
    return ts >= 40 ? top : null;
  }
  function click(el){ for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, {bubbles: true, cancelable: true, view: el.ownerDocument.defaultView})); }
  async function choose(el, v){
    if (el.tagName === "SELECT") {
      const o = bestText([...el.options].filter(o => o.value !== "" || o.index > 0), v); if (!o) return false;
      el.value = o.value; o.selected = true; fire(el, "input"); fire(el, "change"); return true;
    }
    if (el.matches("[role=radiogroup],fieldset")) {
      const opts = [...el.querySelectorAll("input[type=radio],[role=radio],button,label")].map(n => ({n, label: n.tagName === "INPUT" ? txt(n.labels?.[0]) || n.value : txt(n)}));
      const o = bestText(opts, v); if (!o) return false; click(o.n); return true;
    }
    click(el);
    // menus can take a moment to appear the first time (Facebook loads them on demand), so keep looking for up to 2.5s
    let o = null;
    for (let t = 0; t < 10 && !o; t++) {
      await wait(250);
      o = bestText([...document.querySelectorAll("[role=option],[role=menuitemradio],[role=menuitem],[role=listbox] li")].filter(visible), v);
    }
    if (!o) { el.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true})); return false; }
    click(o); return true;
  }
  async function files(el, photos){
    const list = [];
    for (const [i, u] of photos.slice(0, el.multiple ? 10 : 1).entries()) {
      try { const b = await (await fetch(u)).blob(); list.push(new File([b], `photo-${i + 1}.jpg`, {type: b.type || "image/jpeg"})); } catch {}
    }
    if (!list.length) return false;
    const dt = new DataTransfer(); list.forEach(f => dt.items.add(f));
    el.files = dt.files; fire(el, "input"); fire(el, "change");
    return list.length;
  }

  // ---- one pass over the form ----
  const done = new WeakSet(), touched = new WeakSet(), status = {};
  let filling = false;
  document.addEventListener("input", e => { if (e.isTrusted && !filling) touched.add(e.target); }, true);
  let L = null, site = null, rules = null, busy = false, again = 0, until = 0;
  const valueOf = (f, x) => { const v = x?.[f.value]; if (v === undefined || v === null || v === "") return ""; if (f.value === "price") return String(Math.round(Number(v) || 0)); let s = String(v); if (f.maxLength && s.length > f.maxLength) s = s.slice(0, f.maxLength); return s; };
  async function pass(force){
    if (busy) { again = Math.max(again, force ? 2 : 1); return; } busy = true;
    try {
      const S = rules.sites[site], x = L.sites?.[site] || L.sites?.[Object.keys(L.sites || {})[0]]; if (!S || !x) return;
      for (const f of Array.isArray(S.fields) ? S.fields : []) {
        if (!f || typeof f.key !== "string") continue;
        if (f.path && !location.pathname.includes(f.path)) continue;
        const v = f.kind === "files" ? null : valueOf(f, x);
        if (f.kind === "files" ? !L.photos?.length : !v) continue;
        if (!force && status[f.key]?.ok && f.kind === "files") continue;
        const c = find(f, done, force); if (!c) { status[f.key] ||= {miss: true, want: v}; continue; }
        if (!force && touched.has(c.el)) { done.add(c.el); status[f.key] = {kept: true, want: v}; continue; }   // you typed there yourself
        if (!force && c.el.type === "file" && c.el.files?.length) { done.add(c.el); continue; }
        let ok;
        filling = true;
        try { ok = f.kind === "files" ? await files(c.el, L.photos) : f.kind === "choose" ? await choose(c.el, v) : setText(c.el, v); } catch { ok = false; } finally { filling = false; }
        done.add(c.el); status[f.key] = ok ? {ok: true, n: typeof ok === "number" ? ok : 0, want: v} : {pick: true, want: v};
      }
    } finally { busy = false; draw(); if (again) { const f = again === 2; again = 0; setTimeout(() => pass(f), 300); } }
  }

  // ---- the little LiquiDate panel ----
  let host, root;
  const NAMES = {title: "Title", price: "Price", description: "Description", condition: "Condition", photos: "Photos", make: "Brand", model: "Model", zip: "ZIP code"};
  function esc(s){ return String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]); }
  function draw(){
    if (!L) return;
    if (!host) {
      host = document.createElement("liq-autofill"); host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647";
      root = host.attachShadow({mode: "open"}); document.documentElement.appendChild(host);
      root.addEventListener("click", onClick);
    }
    const rows = Object.entries(status).map(([k, s]) => {
      const n = NAMES[k] || k;
      if (s.ok) return `<li class="ok">✓ ${n}${k === "photos" && s.n ? `: ${s.n}` : k === "price" ? `: $${esc(s.want)}` : ""}</li>`;
      if (s.pick) return `<li class="warn">Pick ${n.toLowerCase()} yourself: <b>${esc(s.want)}</b></li>`;
      if (s.kept) return `<li class="warn">${n}: kept what you typed. Fill again to replace it.</li>`;
      return "";
    }).join("");
    const waiting = !Object.values(status).some(s => s.ok || s.pick || s.kept);
    root.innerHTML = `<style>
      .p{font:14px/1.4 system-ui,sans-serif;color:#f1f4f8;background:#1f242b;border:1px solid #3d9bff;border-radius:14px;box-shadow:0 10px 30px #0008;padding:12px 14px;width:300px;max-width:calc(100vw - 32px)}
      .h{display:flex;justify-content:space-between;gap:8px;align-items:center;font-weight:800}.h small{font-weight:600;color:#8d97a4}
      .t{margin:4px 0 6px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      ul{margin:0;padding:0;list-style:none}li{margin:2px 0}.ok{color:#2fe08a}.warn{color:#ffcf5c}
      p{margin:8px 0 0;color:#8d97a4;font-size:12px}
      .b{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}button{font:inherit;font-weight:700;font-size:13px;border-radius:10px;border:1px solid #3a414b;background:#2f353e;color:#f1f4f8;padding:6px 10px;cursor:pointer}
      button.go{background:#1f6fe0;border-color:#1557b8}.min{padding:4px 8px}
    </style>${host.dataset.min ? `<div class="p"><button class="go" data-a="open">LiquiDate: fill ${esc((L.title || "item").slice(0, 28))}</button></div>` : `<div class="p" role="status">
      <div class="h"><span>LiquiDate Autofill</span><button class="min" data-a="min" aria-label="Hide">–</button></div>
      <div class="t">${esc(L.title || "")}</div>
      ${waiting ? `<p style="margin:0">Waiting for the listing form…</p>` : `<ul>${rows}</ul>`}
      <p>Check it over, then press the site's own Post button. LiquiDate never posts for you.</p>
      <div class="b"><button class="go" data-a="fill">Fill again</button><button data-a="copy">Copy description</button><button data-a="clear">Done with item</button></div></div>`}`;
  }
  async function onClick(e){
    const a = e.composedPath().find(n => n.dataset?.a)?.dataset.a; if (!a) return;
    if (a === "min") { host.dataset.min = "1"; draw(); }
    if (a === "open") { delete host.dataset.min; until = Date.now() + WATCH; await pass(true); }
    if (a === "fill") { until = Date.now() + WATCH; await pass(true); }
    if (a === "copy") { const x = L.sites?.[site]; try { await navigator.clipboard.writeText(x?.body || ""); e.target.textContent = "Copied ✓"; } catch { e.target.textContent = "Couldn't copy"; } }
    if (a === "clear") { await chrome.storage.local.remove("pending"); host.remove(); host = null; L = null; }
  }

  // ---- start ----
  let timer = 0;
  const watch = new MutationObserver(() => { if (!L || Date.now() > until) return; clearTimeout(timer); timer = setTimeout(() => pass(false), 450); });
  async function start(st){
    rules = pickRules(st.rules); site = siteFor(rules); const p = st.pending;
    if (!site || !p || typeof p !== "object" || !p.sites || Date.now() - (p.at || 0) > KEEP) return;
    const fresh = Date.now() - p.at < FRESH, same = L && L.id === p.id && L.at === p.at;
    if (same) return;
    L = p; for (const k in status) delete status[k];
    if (fresh) { until = Date.now() + WATCH; draw(); await pass(false); watch.observe(document.documentElement, {childList: true, subtree: true}); }
    else { draw(); host.dataset.min = "1"; draw(); watch.observe(document.documentElement, {childList: true, subtree: true}); }
  }
  // exposed for tests that run the engine without the add-on around it
  if (typeof chrome === "undefined" || !chrome.storage) { window.__liq = {start: st => start(st), pickRules, siteFor, hostSite, accountState, status}; return; }
  chrome.storage.local.get(["pending", "rules"]).then(st => { checkAccount(st).catch(() => {}); return start(st); });
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && (c.pending || c.rules)) chrome.storage.local.get(["pending", "rules"]).then(start); });
})();
