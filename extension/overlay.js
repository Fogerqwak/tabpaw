// Injected before every command: element lookup plus a visible sign that an agent is at work
// (a frame around the tab, a "Take back" banner, a paw that glides to the element and "clicks").
if (!window.__tpHelpers) {
  window.__tpHelpers = true;

  // The paw: one main pad and four toes. Used as cursor, click print and banner mark.
  const PAW = (fill, stroke) => `<svg viewBox="0 0 24 24"><g fill="${fill}" stroke="${stroke}" stroke-width="1.3">
    <path d="M12 11.2c2.9 0 6.2 3.4 6.2 6.3 0 2-1.5 3.2-3.3 3.2-1.2 0-1.9-.6-2.9-.6s-1.7.6-2.9.6c-1.8 0-3.3-1.2-3.3-3.2 0-2.9 3.3-6.3 6.2-6.3z"/>
    <ellipse cx="4.6" cy="10.4" rx="2.1" ry="2.7" transform="rotate(-24 4.6 10.4)"/>
    <ellipse cx="9.1" cy="5.6" rx="2.2" ry="2.9" transform="rotate(-8 9.1 5.6)"/>
    <ellipse cx="14.9" cy="5.6" rx="2.2" ry="2.9" transform="rotate(8 14.9 5.6)"/>
    <ellipse cx="19.4" cy="10.4" rx="2.1" ry="2.7" transform="rotate(24 19.4 10.4)"/></g></svg>`;

  const CSS = `
    .b{position:fixed;inset:0;border:3px solid #fb923c;border-radius:6px;box-shadow:inset 0 0 26px rgba(234,88,12,.55);animation:p 2.4s ease-in-out infinite}
    @keyframes p{50%{box-shadow:inset 0 0 46px rgba(234,88,12,.85)}}
    .c{position:fixed;left:0;top:0;width:36px;height:36px;margin:-18px 0 0 -18px;transition:transform .5s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
    .c svg,.r svg,.t i svg{display:block;width:100%;height:100%}
    .c svg{transform:rotate(-18deg);transition:transform .12s}
    .c.down svg{transform:rotate(-18deg) scale(.78)}
    .r{position:fixed;width:36px;height:36px;margin:-18px 0 0 -18px;animation:r 1.1s ease-out forwards}
    @keyframes r{0%{transform:rotate(-18deg) scale(.6);opacity:.9}25%{transform:rotate(-18deg) scale(1.05)}100%{transform:rotate(-18deg) scale(1.1);opacity:0}}
    .t{position:fixed;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;
       background:#ea580c;color:#fff;font:600 13px/1 system-ui,sans-serif;padding:6px 6px 6px 14px;border-radius:20px;
       pointer-events:auto;box-shadow:0 4px 14px rgba(0,0,0,.28)}
    .t i{width:15px;height:15px;animation:d 1.2s infinite}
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
        <div class="t"><i>${PAW("#fff", "none")}</i>Agent is working in this tab<button>Take back</button></div>
        <div class="c">${PAW("#ea580c", "#fff")}</div>`;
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

  // The paw glides to (x, y), presses down and leaves a fading paw print.
  window.__tpTap = async function (x, y) {
    const s = window.__tpOv(), c = s.querySelector(".c");
    window.__tpPos = [x, y];
    c.style.transform = `translate(${x}px,${y}px)`;
    await wait(520);
    c.classList.add("down");
    const r = document.createElement("div");
    r.className = "r"; r.style.left = x + "px"; r.style.top = y + "px";
    r.innerHTML = PAW("rgba(234,88,12,.55)", "none");
    s.insertBefore(r, c); setTimeout(() => r.remove(), 1150);
    await wait(130);
    c.classList.remove("down");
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
