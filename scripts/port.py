# One-time port of the artifact app script to the standalone platform. Each edit asserts it applied.
import sys
p = sys.argv[1]; s = open(p).read()
def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f"expected {count} got {n}: {old[:80]!r}"
    s = s.replace(old, new)

rep('const LIVE = true;', 'const LIVE = false;')
rep('let A = {city: "Springfield, TX", metro: "Dallas-Fort Worth", cl: "dal"};', 'let A = {city: "", metro: "", cl: ""};')
rep('"Listings and photos save to your Claude account and show on any device."', '"Listings and photos sync to your account and show on any device you sign in on."')
rep('/* ---------- backups: photos to the Claude account, inventory to Google Sheets ---------- */', '/* ---------- backups: photos to your account, inventory as a spreadsheet file ---------- */')
# photo backup: members back up their own items too, owner restores family photos for approval and posting
rep('''  if (!assets) { n.textContent = ROLE === "member" ? "Your photos stay on this phone. The owner's copy keeps the listing." : "Photo backup isn't available in this view. Open Liquidate in Chrome or the Claude app."; $("cloudGo").hidden = true; return; }
  const mine = items.filter(x => !x._fam && ACTIVE(x.status));''',
'''  if (!assets) { n.textContent = "Photos stay on this phone. Sign in with an account to back them up."; $("cloudGo").hidden = true; return; }
  const mine = items.filter(x => !x._fam && ACTIVE(x.status));''')
rep('''    const r = await fetch("/_blob/" + c.id); if (!r.ok) return null;
    const blob = await r.blob(), {im, u} = await loadImg(blob); URL.revokeObjectURL(u);''',
'''    const blob = await assets.fetch(c.id); if (!blob) return null;
    const {im, u} = await loadImg(blob); URL.revokeObjectURL(u);''')
rep('''  if (!assets || cloudBusy || ROLE === "member" || document.hidden && !force) return;''',
'''  if (!assets || cloudBusy || document.hidden && !force) return;''')
rep('''    for (const it0 of items.filter(x => !x._fam && ACTIVE(x.status))) {
      const ph = photoMem[it0.id] || [], pics = [...(it0.pics || [])];
      for (const p of ph) {''',
'''    for (const it0 of items.filter(x => ACTIVE(x.status))) {
      const ph = photoMem[it0.id] || [], pics = [...(it0.pics || [])];
      for (const p of it0._fam ? [] : ph) {''')
rep('''      if (pics.length !== (it0.pics || []).length) {''', '''      if (!it0._fam && pics.length !== (it0.pics || []).length) {''')
rep('''    cloudErr = /quota|storage|too_large|limit/i.test((e?.code || "") + (e?.message || "")) ? "Backup storage is full. Delete sold or given-away items to free space." : "Photo backup paused. It will try again in a minute.";''',
'''    cloudErr = /quota|storage|too_large|limit/i.test((e?.code || "") + (e?.message || "")) ? "Backup storage is full. Delete sold or given-away items to free space." : e?.code === "offline" || !navigator.onLine ? "You're offline. Photo backup resumes when you're back online." : "Photo backup paused. It will try again in a minute.";''')
rep('''  for (const c of it?.pics || []) if (!keep.has(c.id)) assets.delete(c.id).catch(() => {});''',
'''  for (const c of it?.pics || []) if (!keep.has(c.id) && (ROLE === "owner" || String(c.id).includes("/" + myUid + "/"))) assets.delete(c.id).catch(() => {});''')
# Google Sheets via Claude connector -> spreadsheet file download
start = s.index('let mcpNs = null;'); end = s.index('/* Pirate Ship: one-label upload file')
s = s[:start] + '''$("sheetGo").onclick = async () => {
  const out = $("sheetNote");
  if (!items.length) { out.textContent = "Nothing to back up yet."; return; }
  const name = `liquidate-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  try {
    await (dl || {save: async () => { throw 0; }}).save({filename: name, data: new Blob(["\\ufeff" + inventoryCsv()], {type: "text/csv"})});
    out.textContent = `Saved ${items.length} items as ${name}. Open it in Google Sheets (File, Import, Upload) or Excel.`;
    try { localStorage.setItem("liq-sheet-at", String(Date.now())); } catch {}
  } catch { out.textContent = (await copy(inventoryCsv())) ? "Couldn't save a file here, so the spreadsheet text was copied. Paste it into a new Google Sheet." : "Couldn't save the spreadsheet on this phone."; }
};

''' + s[end:]
rep('''function aiOff(msg){ const n = $("aiNote"); n.hidden = false; n.textContent = msg || `AI writing isn't available in this view. Open the page in ${BROWSER} or the Claude app to get listings written for you.`; }''',
'''function aiOff(msg){ const n = $("aiNote"); n.hidden = false; n.textContent = msg || (window.LiqPlatform?.mode === "local" ? "AI writing needs an account. You're using this phone-only mode, so add notes and write listings yourself, or sign in from Setup." : "AI writing isn't available right now."); }''')
rep('''const ERR = {not_granted:"You declined AI access for this page, so listings can't be written here.", sampling_disabled:"Claude isn't available on this account.",''',
'''const ERR = {not_granted:"This account can't use AI writing. Ask the household owner.", offline:"You're offline. Your photos are saved. Write the listings when you're back online.", ai_not_configured:"AI writing isn't set up on the server yet. The owner needs to add the AI key (see the setup guide).", upstream_error:"The AI service didn't answer. Try again in a minute.", bad_request:"That request was too big. Try fewer photos.", sampling_disabled:"AI writing isn't available on this account.",''')
rep('refused:"Claude wouldn\'t write this one.', 'refused:"The AI wouldn\'t write this one.')
rep('session_expired:"Sign in to Claude again, then retry."', 'session_expired:"You\'ve been signed out. Sign in again from Setup, then retry."')
rep('const STOP = ["not_granted", "sampling_disabled", "rate_limited", "session_expired"];', 'const STOP = ["not_granted", "sampling_disabled", "rate_limited", "session_expired", "offline", "ai_not_configured"];')
# write loop: if nothing succeeded, say why
rep('''    } catch (e) { if (STOP.includes(e?.code)) { toast(errMsg(e)); break; } }
  }
  await saveMeta();''', '''    } catch (e) { lastErr = e; if (STOP.includes(e?.code)) { toast(errMsg(e)); break; } }
  }
  if (!done && lastErr && !STOP.includes(lastErr?.code)) toast(errMsg(lastErr) || "Couldn't write the listings. Tap Write to try again.");
  await saveMeta();''')
rep('''  let done = 0, last = null;
  $("write").disabled = true;''', '''  let done = 0, last = null, lastErr = null;
  $("write").disabled = true;''')
# setup step: install the app instead of "let Claude write"
start = s.index('  {k: "claude", t: "Let Claude write your listings"'); end = s.index('  {k: "safety"')
s = s[:start] + '''  {k: "install", t: "Put Liquidate on your home screen", d: "Opens like an app, works offline.", s: [
    IOS ? "In Safari, tap the Share button (square with an arrow), then Add to Home Screen. Open Liquidate from the new icon from now on." : "In Chrome, tap the ⋮ menu, then Install app or Add to Home screen. Or tap Install below if it shows.",
    IOS ? "Sign in once inside the home screen app. iPhone keeps it separate from Safari." : "Allow camera access the first time you tap Quick shot."]},
''' + s[start:end].replace('', '')[0:0] + s[end:]
open(p, 'w').write(s)
print("ok")
