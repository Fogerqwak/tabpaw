// Injected before every command: element lookup plus a visible sign that an agent is at work
// (a frame around the tab, a "Take back" banner, a cursor that glides to the element and "clicks").
if (!window.__tpHelpers) {
  window.__tpHelpers = true;

  const CSS = `
    .b{position:fixed;inset:0;border:3px solid #fb923c;border-radius:6px;box-shadow:inset 0 0 26px rgba(234,88,12,.55);animation:p 2.4s ease-in-out infinite}
    @keyframes p{50%{box-shadow:inset 0 0 46px rgba(234,88,12,.85)}}
    .c{position:fixed;left:0;top:0;width:28px;height:28px;transition:transform .5s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
    .r{position:fixed;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:3px solid #ea580c;animation:r .55s ease-out forwards}
    @keyframes r{from{transform:scale(.3);opacity:1}to{transform:scale(1.7);opacity:0}}
    .t{position:fixed;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;
       background:#ea580c;color:#fff;font:600 13px/1 system-ui,sans-serif;padding:6px 6px 6px 14px;border-radius:20px;
       pointer-events:auto;box-shadow:0 4px 14px rgba(0,0,0,.28)}
    .t i{width:8px;height:8px;border-radius:50%;background:#fff;animation:d 1.2s infinite}
    @keyframes d{50%{opacity:.3}}
    .t button{all:unset;cursor:pointer;background:rgba(255,255,255,.22);padding:5px 12px;border-radius:14px}
    .t button:hover{background:rgba(255,255,255,.35)}`;

  window.__tpOv = function () {
    let h = document.getElementById("__tabpaw_ov");
    if (!h) {
      h = document.createElement("div");
      h.id = "__tabpaw_ov";
      h.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
      const s = h.attachShadow({ mode: "open" });
      s.innerHTML = `<style>${CSS}</style><div class="b"></div>
        <div class="t"><i></i>Agent is working in this tab<button>Take back</button></div>
        <svg class="c" viewBox="0 0 24 24"><path d="M2 1.5l6.5 19.5 2.8-8.3 8.4-2.9z" fill="#ea580c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      s.querySelector("button").onclick = () => browser.runtime.sendMessage({ release: true });
      document.documentElement.appendChild(h);
      const [x, y] = window.__tpPos || [innerWidth / 2, innerHeight / 2];
      s.querySelector(".c").style.transform = `translate(${x}px,${y}px)`;
    }
    return h.shadowRoot;
  };

  window.__tpOff = () => { const h = document.getElementById("__tabpaw_ov"); if (h) h.remove(); };
  window.__tpHide = hide => { const h = document.getElementById("__tabpaw_ov"); if (h) h.style.visibility = hide ? "hidden" : ""; };

  const wait = ms => new Promise(r => setTimeout(r, ms));

  // The cursor glides to (x, y) and "clicks" with a ripple.
  window.__tpTap = async function (x, y) {
    const s = window.__tpOv();
    window.__tpPos = [x, y];
    s.querySelector(".c").style.transform = `translate(${x}px,${y}px)`;
    await wait(520);
    const r = document.createElement("div");
    r.className = "r"; r.style.left = x + "px"; r.style.top = y + "px";
    s.appendChild(r); setTimeout(() => r.remove(), 600);
    await wait(130);
  };

  // In a hidden tab nobody is watching and timers are throttled: skip the animation.
  window.__tpPoint = async function (el) {
    el.scrollIntoView({ block: "center" });
    const b = el.getBoundingClientRect(), x = b.left + Math.min(b.width / 2, 60), y = b.top + b.height / 2;
    if (document.hidden) { window.__tpPos = [x, y]; return; }
    await window.__tpTap(x, y);
  };

  window.__tpEl = function (a) {
    if (a.ref) return document.querySelector('[data-tabpaw-ref="' + a.ref + '"]');
    if (a.selector) return document.querySelector(a.selector);
    if (a.x != null) return document.elementFromPoint(a.x, a.y);
    return document.activeElement;
  };

  window.__tpDesc = el => el ? el.tagName.toLowerCase() + ' "' + (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().slice(0, 60) + '"' : null;

  // Types text gradually so it is visible (about 1.2 s at most).
  // In a hidden tab (document.hidden) the whole text goes in at once: timers fire once a second there.
  const setVal = (el, v) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  window.__tpType = async function (el, text) {
    const per = document.hidden ? text.length || 1 : Math.ceil(text.length / Math.min(text.length, 40)) || 1;
    if (el.isContentEditable) {
      document.execCommand("selectAll");
      for (let i = 0; i < text.length; i += per) { document.execCommand("insertText", false, text.slice(i, i + per)); if (!document.hidden) await wait(28); }
    } else {
      for (let i = per; i < text.length + per; i += per) { setVal(el, text.slice(0, i)); if (!document.hidden) await wait(28); }
      if (!text) setVal(el, "");
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
}
