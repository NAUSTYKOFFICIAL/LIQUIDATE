// Practice-form helper: acts like React's controlled inputs. React wraps each box's value setter and only sees
// a change when the box's real value differs from what it last recorded, so a fill that skips the input event,
// or one that goes through React's own setter, is lost. window.state holds what the "app" actually received.
window.state = {};
function track(el, key){
  const proto = Object.getPrototypeOf(el), d = Object.getOwnPropertyDescriptor(proto, "value");
  let last = el.value;
  Object.defineProperty(el, "value", {configurable: true, get(){ return d.get.call(this); }, set(v){ last = String(v); d.set.call(this, v); }});
  el.addEventListener("input", () => { const now = d.get.call(el); if (now !== last) { last = now; state[key] = now; } });
}
function combo(btn, key, opts){
  btn.addEventListener("click", () => {
    let list = document.getElementById(key + "-list"); if (list) { list.remove(); return; }
    list = document.createElement("div"); list.id = key + "-list"; list.setAttribute("role", "listbox");
    for (const o of opts) { const d = document.createElement("div"); d.setAttribute("role", "option"); d.textContent = o; d.addEventListener("click", () => { state[key] = o; btn.textContent = o; list.remove(); }); list.appendChild(d); }
    setTimeout(() => document.body.appendChild(list), 100);   // menus open a moment after the click
  });
}
function files(input, key){ input.addEventListener("change", () => { state[key] = input.files.length; }); }
