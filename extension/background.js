// Tabpaw: long-polls the local tabpaw service for commands and runs them in Firefox tabs.
const BASE = "http://127.0.0.1:__PORT__";
const TOKEN = "__TOKEN__";
const H = { "X-Tabpaw-Token": TOKEN, "Content-Type": "application/json" };

// Inject overlay.js first (element lookup, frame, cursor), then the command itself.
async function page(tabId, body, args) {
  await browser.tabs.executeScript(tabId, { file: "overlay.js" });
  const code = `(async () => { const a = ${JSON.stringify(args || {})}; ${body} })()`;
  return (await browser.tabs.executeScript(tabId, { code }))[0];
}

function waitLoad(tabId) {
  return new Promise(res => {
    const t = setTimeout(done, 20000);
    function done() { clearTimeout(t); browser.tabs.onUpdated.removeListener(l); res(); }
    function l(id, ch) { if (id === tabId && ch.status === "complete") done(); }
    browser.tabs.onUpdated.addListener(l);
  });
}

// Agent tabs: opened by the agent, or handed over by the user (the take command).
// They get a frame and an "Agent is working" banner; its "Take back" button returns the tab.
const given = new Set();
function mark(tabId, on) {
  on ? given.add(tabId) : given.delete(tabId);
  page(tabId, on ? "__tpOv();" : "__tpOff();").catch(() => {});
}
browser.runtime.onMessage.addListener((m, sender) => { if (m.release && sender.tab) mark(sender.tab.id, false); });
browser.tabs.onRemoved.addListener(id => given.delete(id));
browser.tabs.onUpdated.addListener((id, ch) => { if (ch.status === "complete" && given.has(id)) mark(id, true); });

let focusedId = null;
const tabInfo = t => ({ tabId: t.id, windowId: t.windowId, active: t.active, focused: t.id === focusedId, agent: given.has(t.id), title: t.title, url: t.url });

const CMDS = {
  async tabs() {
    const [f] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    focusedId = f ? f.id : null;
    return (await browser.tabs.query({})).map(tabInfo);
  },

  async take(a) { mark(a.tabId, !a.release); return a.release ? "tab returned to the user" : "tab handed to the agent"; },

  async open(a) {
    let tab;
    if (a.tabId) { const w = waitLoad(a.tabId); tab = await browser.tabs.update(a.tabId, { url: a.url }); await w; }
    else {
      tab = await browser.tabs.create({ url: a.url, active: !!a.active });
      mark(tab.id, true);
      if (tab.status !== "complete") await waitLoad(tab.id);
    }
    return tabInfo(await browser.tabs.get(tab.id));
  },

  async text(a) {
    return page(a.tabId, `return (document.title+'\\n'+location.href+'\\n\\n'+(document.body?document.body.innerText:'')).slice(0, a.max||50000);`, a);
  },

  async find(a) {
    return page(a.tabId, `
      const sel='a,button,input,textarea,select,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=option],[contenteditable=""],[contenteditable=true]';
      let n = window.__tpRef || 0; const out = []; const q = (a.query||'').toLowerCase();
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        const st = getComputedStyle(el); if (st.visibility==='hidden' || st.display==='none') continue;
        let ref = el.getAttribute('data-tabpaw-ref'); if (!ref) { ref = 'e'+(++n); el.setAttribute('data-tabpaw-ref', ref); }
        const name = (el.getAttribute('aria-label')||el.innerText||el.value||el.placeholder||el.title||el.name||el.alt||'').trim().replace(/\\s+/g,' ').slice(0,80);
        const line = ref+' '+el.tagName.toLowerCase()+(el.type?'['+el.type+']':'')+' "'+name+'"'+(el.href?' -> '+String(el.href).slice(0,100):'')+' @'+Math.round(r.x+r.width/2)+','+Math.round(r.y+r.height/2);
        if (!q || line.toLowerCase().includes(q)) out.push(line);
      }
      window.__tpRef = n; return out.slice(0, a.limit||300).join('\\n') || 'nothing found';`, a);
  },

  async click(a) {
    return page(a.tabId, `const el = __tpEl(a); if (!el) throw new Error('element not found');
      await __tpPoint(el); if (el.focus) el.focus(); el.click(); return 'clicked: '+__tpDesc(el);`, a);
  },

  async type(a) {
    return page(a.tabId, `const el = __tpEl(a); if (!el) throw new Error('element not found');
      await __tpPoint(el); el.focus(); await __tpType(el, a.text);
      if (a.submit) { if (el.form && el.form.requestSubmit) el.form.requestSubmit();
        else for (const t of ['keydown','keypress','keyup']) el.dispatchEvent(new KeyboardEvent(t,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true})); }
      return 'typed into '+__tpDesc(el);`, a);
  },

  async key(a) {
    return page(a.tabId, `const el = __tpEl(a) || document.body; __tpOv();
      for (const t of ['keydown','keypress','keyup']) el.dispatchEvent(new KeyboardEvent(t,{key:a.key,bubbles:true,cancelable:true}));
      if (a.key==='Enter' && el.form && el.form.requestSubmit) el.form.requestSubmit();
      return 'key '+a.key+' on '+__tpDesc(el);`, a);
  },

  async scroll(a) {
    return page(a.tabId, `const el = a.ref||a.selector ? __tpEl(a) : null;
      __tpOv(); if (el) await __tpPoint(el); else { window.scrollBy({top: a.dy ?? innerHeight*0.8, behavior:'smooth'}); await new Promise(r=>setTimeout(r,500)); }
      return 'scrolled to '+Math.round(scrollY)+' of '+document.documentElement.scrollHeight;`, a);
  },

  async js(a) {
    const r = await browser.tabs.executeScript(a.tabId, { code: a.code });
    return r[0];
  },

  async screenshot(a) {
    const tab = await browser.tabs.get(a.tabId);
    if (!tab.active) { await browser.tabs.update(tab.id, { active: true }); await new Promise(r => setTimeout(r, 400)); }
    await page(tab.id, "__tpHide(true);").catch(() => {});  // no frame in the screenshot
    try { return await browser.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 70 }); }
    finally { page(tab.id, "__tpHide(false);").catch(() => {}); }
  },

  async back(a) { await browser.tabs.goBack(a.tabId); return "went back"; },
  async close(a) { await browser.tabs.remove(a.tabId); return "closed"; },
};

// Each command runs apart from the poll loop and is capped at 25 s, so one slow command cannot hang the bridge.
const LIMIT = 25000;
async function run(job) {
  let out, t;
  try {
    if (!CMDS[job.cmd]) throw new Error("unknown command " + job.cmd);
    const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error("command " + job.cmd + " timed out after 25 s")), LIMIT); });
    out = { id: job.id, ok: true, result: await Promise.race([CMDS[job.cmd](job.args || {}), timeout]) };
  } catch (e) { out = { id: job.id, ok: false, error: String(e && e.message || e) }; }
  clearTimeout(t);
  fetch(BASE + "/result", { method: "POST", headers: H, body: JSON.stringify(out) }).catch(() => {});
}

async function loop() {
  for (;;) {
    try {
      const r = await fetch(BASE + "/next", { headers: H });
      if (r.status !== 200) { if (r.status !== 204) await sleep(3000); continue; }
      run(await r.json()); // do not wait: go straight back for the next command
    } catch (e) { await sleep(3000); } // service not running yet: retry
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
loop();
