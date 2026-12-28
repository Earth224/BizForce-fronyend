/* ══════════════════════════════════════════════════════════════════════
   scripts/i18n.js: LANG 2026-12-26: THE APP IN ENGLISH, SPANISH, ARABIC OR CHINESE (spec-24). BEFORE: English only.

   Loaded first on every page but lessons, privacy and terms: <script src="/scripts/i18n.js" data-page="home"></script>.
   ENGLISH, OR THE SWITCH OFF: it loads nothing and touches nothing on the page. The server's switch is ENABLE_APP_LANGUAGES. It is
   learned once per tab session: a member's own GET /api/user/preferences (app_languages_enabled, app_language), or, for a visitor
   whose device or earlier choice names another language, GET /api/app-languages.

   ANOTHER LANGUAGE: <html lang>, dir="rtl" and css/bf-rtl.css for Arabic, the page's dictionaries (/i18n/<lang>/shared.json and
   /i18n/<lang>/<page>.json, made by the backend's scripts/i18n), then every text and every placeholder, title, aria-label and
   alt is looked up by its exact English, or by a sentence with numbered slots, now and as the page changes (a MutationObserver;
   lookups only, no layout is read). What has no translation stays English.
   NEVER TRANSLATED: anything inside translate="no" or data-i18n-skip: what members write, what a model writes, names.
   DATES AND NUMBERS: toLocaleString and its family, and Intl's formats, go through one helper (localeFor): called with "en-US" or
   nothing they follow the app's language with Western digits. In English the helper is not installed, so they are what they were.

   window.BFI18n: { lang, en(el): an element's own English words, t(text), set(lang): change it now, enabled }
   ══════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";
  var LANGS = { es: "es", ar: "ar", zh: "zh-Hans" }, KEY = "bf_app_lang", ATTRS = ["placeholder", "title", "aria-label", "alt"];
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function norm(s) { return s.replace(/\s+/g, " ").trim(); }

  /* ── the dictionary: exact texts in a map; a sentence with slots is found by its rarest word, then read by its fixed parts ── */
  function engine() {
    var exact = new Map(), byWord = new Map(), seen = new Map(), made = 0;
    function words(s) { return s.match(/[A-Za-z][A-Za-z'’-]*/g) || []; }
    function add(dict) {
      var pats = [], count = new Map();
      Object.keys(dict).forEach(function (en) {
        if (!/\{\d+\}/.test(en)) { exact.set(en, dict[en]); return; }
        var w = words(en.replace(/\{\d+\}/g, " ")); pats.push([en, w]); w.forEach(function (x) { count.set(x, (count.get(x) || 0) + 1); });
      });
      pats.forEach(function (p) {
        var en = p[0], w = p[1].slice().sort(function (a, b) { return count.get(a) - count.get(b) || b.length - a.length; })[0]; if (!w) return;
        var parts = en.split(/\{\d+\}/), order = (en.match(/\{\d+\}/g) || []).map(function (x) { return Number(x.slice(1, -1)); }), fixed = parts.join("").replace(/\s+/g, " ").length, lone = p[1].length < 2;
        // with one fixed word only, a slot must look like a value (a number, a name), or half of any sentence would match
        var slot = lone ? "((?:[^a-z\\s]\\S*)(?: \\S+){0,4})" : "(.+?)";
        var re = null, item = { n: fixed, order: order, tr: dict[en], src: function () { return re || (re = new RegExp("^" + parts.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }).join(slot) + "$")); } };
        made++; if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push(item);
      });
      byWord.forEach(function (l) { l.sort(function (a, b) { return b.n - a.n; }); }); seen.clear();
    }
    function pattern(s) {
      var best = null, values = null, tried = new Set();
      words(s).forEach(function (w) {
        if (tried.has(w)) return; tried.add(w); var l = byWord.get(w); if (!l) return;
        for (var i = 0; i < l.length; i++) { if (best && l[i].n <= best.n) return; var m = l[i].src().exec(s); if (m) { best = l[i]; values = m; return; } }
      });
      if (!best) return null;
      var by = {}; best.order.forEach(function (n, i) { by[n] = values[i + 1]; });
      return best.tr.replace(/\{(\d+)\}/g, function (m, n) { return has(by, n) ? by[n] : m; });
    }
    /* "Sun Nov 1", "Thursday, November 19, 2026": a date written by the page itself, word by word */
    var DAY = /^(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Wed|Thu|Fri|Sat|AM|PM|at)$/;
    function dated(s) { var w = words(s); if (w.length < 2 && !/\d/.test(s) || w.length > 6 || !w.every(function (x) { return DAY.test(x); }) || !w.some(function (x) { return exact.has(x); })) return null; return s.replace(/[A-Za-z]+/g, function (x) { return exact.has(x) ? exact.get(x) : x; }); }
    /* sentences the page set side by side: only when every one of them is known */
    function sentences(s) { var l = s.replace(/([.!?…]) (?=[A-Z0-9"“])/g, "$1\n").split("\n"); if (l.length < 2) return null; var out = []; for (var i = 0; i < l.length; i++) { var y = exact.has(l[i]) ? exact.get(l[i]) : pattern(l[i]); if (y === null) return null; out.push(y); } return out.join(" "); }
    /* the translation of a normalised text, or null */
    function find(s) {
      if (exact.has(s)) return exact.get(s);
      if (seen.has(s)) return seen.get(s);
      var r = null;
      if (s.length < 1500 && /[A-Za-z]{2}/.test(s)) {
        r = dated(s); if (r === null) r = pattern(s); if (r === null) r = sentences(s);
        if (r === null && s.indexOf(" · ") !== -1) { var some = false, l = s.split(" · ").map(function (x) { var y = exact.has(x) ? exact.get(x) : pattern(x); if (y !== null) some = true; return y === null ? x : y; }); if (some) r = l.join(" · "); }
      }
      if (seen.size > 6000) seen.clear();
      seen.set(s, r); return r;
    }
    return { add: add, find: find, fixed: function (s) { return exact.has(s); }, size: function () { return exact.size + made; } };
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = { engine: engine, norm: norm }; return; }

  var doc = root.document, html = doc.documentElement, me = doc.currentScript, page = (me && me.getAttribute("data-page")) || "", fetchFirst = root.fetch ? root.fetch.bind(root) : null;
  var API = "https://dynamic-prosperity-production-5382.up.railway.app", lang = "en", dict = null, watcher = null, texts = new WeakMap(), attrs = new WeakMap(), startLang = null, startDir = null;
  function read(store, k) { try { return root[store].getItem(k); } catch (e) { return null; } }
  function write(store, k, v) { try { if (v === null) root[store].removeItem(k); else root[store].setItem(k, v); } catch (e) { /* private mode */ } }
  function valid(l) { return l === "en" || (typeof l === "string" && has(LANGS, l)); }
  function saved() { var l = read("localStorage", KEY); return valid(l) ? l : null; }
  function token() { return read("localStorage", "bf_token"); }
  function api(path, body, signal) { var h = {}, t = token(); if (t) h.Authorization = "Bearer " + t; if (body) h["Content-Type"] = "application/json";
    return fetchFirst(API + path, { method: body ? "PUT" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined, signal: signal, priority: body ? "auto" : "low" }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }); }

  /* ── what members write and what a model writes: every element that shows it, by the name its own page or script gives it. Each is
        marked translate="no" as it is met (so a browser's own translator leaves it alone too), and nothing in it is looked up.
        A new place that shows a member's words needs its line here, or translate="no" in its markup. ── */
  var MEMBER = {
    all: ".bfp-name,.bfp-handle,.bfp-textcard,.bfp-text,.bfp-buy-title,.bfp-c-name,.bfp-c-body,.bfau-said,.bfau-who b,.bfcs-who b,.bfcs-said,.au-who b,.au-phead b,.au-rhead b,.au-draft,.au-ta," +   // posts, comments, people
      ".bfh-name,.bfh-l-t,.bfh-tile span,.bfm-title a,.pfs-cell-name,.pfs-cell span,.pfs-person strong,.pfs-person small,.pfs-name,.pfs-handle,.pfs-bio,.pv-name,.pv-handle,.pv-bio," +
      ".bflv-tmeta span,.bflv-c,.bflv-quote,.bflv-limg b,.bflv-pt b,.bflv-tbn b,.bflv-lrow b,.bflv-gwho b,.bflv-hname,.bflv-desc,.bfdk-ttl b,.bfdk-ttl span," +   // Live
      ".bfrv-body,.bfrv-reply-h p,.bfst-vtop b,.bfst-el,.bfst-qb,.bfst-opt b,.bfid-name,.bfid-abs,.bfs-ini b,.bfco-photo b,.bfco-card b," +   // reviews, stories, the card, checkout
      ".bbx-ticker-text,.bfm-item-title,#bfbgZHandle,#bfbgZName,.ts-saved-name,.bf-trg-item strong,.es-name,.es-subject,.cc-answer,.cc-plan-head strong," +
      ".tmx-msg,#tmx-guide-answer,#tmx-guide-insight-text,.msg-bubble,.chat-msg-user,.chat-msg-assistant,.third-termaximus-reply," +   // Termaximus, the Oracle, chat
      ".ap-result-body,.ap-hist-full,.ap-hist-preview,.ap-queue-preview,.ap-asg-task,.ap-learn-item-text,.ap-tool-result,.context-item span,.exec-block,.topbar-user-name",   // the agents' work
    home: ".tile-title,.tile-body,.person-name,.person-handle",
    inbox: ".about-listing a,.person-card h3,.person-card p,.label h3,.label p",
    messages: ".conv-name,.conv-preview,.thread-name",
    calendar: ".cal-day-event-title,.cal-day-event-notes",
    "card-view": "#pCompany,#pName,#pTitle,#pTagline,#pEmail,#pPhone,#pWebsite,#pvName,#pvJob,#pvCompany",
    "digital-cards": "#pCompany,#pName,#pTitle,#pTagline,#pEmail,#pPhone,#pWebsite,#pvName,#pvJob,#pvCompany,#stillImgName,#bgImgName,#pitchVidName",
    profile: ".pf-display-name,#bioView,#titleBadge,#taglineEl,#industryBadge,.pf-product-name,.pf-product-desc,.pf-portfolio-overlay-title,.pf-video-title,.pf-video-desc,.pf-track-title,.pf-track-artist,#lbTitle,#lbDesc,#vidPlayerTitle,#scName,.pf-meta-item a",
    seller: "#sfName,#sfTagline,#sfBio,.sf-card-price a,.sf-card-name,.sf-card-desc,.sf-track-title,.sf-track-artist,.sf-video-title,.sf-meta-item a",
    services: ".svc-seller-link,.svc-name,.svc-desc", listing: ".listing-title,.listing-seller a,.listing-description", marketplace: ".listing-title,.listing-title a,.listing-seller a,.listing-description",
    "garage-sale": ".listing-title,.listing-title a,.listing-seller a,.listing-description", routines: ".listing-title", "saved-prompts": ".listing-title,.result-head,.result-prompt,.result-body",
    run: ".rv-pre", artists: ".art-name,.art-tagline", blogindex: ".card-title,.card-excerpt", blogpost: ".post-title,.post-body", crm: ".crm-name,.crm-sub,.crm-contact,.crm-act-note",
    bizdoc: ".doc-thumb-title,.doc-title,#detailModalTitle,.ebook-tile-title,#editorCanvas,.editor-body,.cover-text-layer,.wrap-thumb-text", dashboard: "#bizName,#businessProfileSummaryName,#businessProfileSummaryIndustry,.orbit-portal-name",
    inventory: ".iv-name,.iv-sku,.iv-unit", prospecting: ".ps-name,.ps-sub,.ps-contact", proposals: ".proposal-title,.proposal-reasoning,.pf-value", id: ".idp-ini,.idp-who b,.idp-who span", mailbox: ".mb-text,.mb-reply", order: ".o-text,.o-photo b",
    receipts: ".txn-title", moderation: ".text-block,.md-text,.vs-who,.md-card b,.lv-sub", "safety-log": ".u b,.ex em,.sl-draft", synastry: ".record-title,.syn-subject,.candidate-btn span", "agents-content": ".cl-item-meta,.cl-item-body,.cl-drawer-body",
    "agents-lead-radar": ".lr-text,.lr-is,.lr-quote,.lr-draft,.lr-gft,.lr-gfd", "agents-sales": ".sales-lead-handle,.sales-lead-text,.sales-pipeline-item-handle,.sales-pipeline-item-preview", "agents-sms": ".sms-msg-item-text,.sms-msg-camp-name", "agents-seo": ".seo-opt-report-body",
    mychart: ".mc-oracle-reply:not(.mc-oracle-reply-error):not(.mc-oracle-reply-loading)", "executive-agent": ".report-item-body,.deck-drawer-body", support: "#supportName,#supportBio,.sup-name,.sup-bio" };
  // the app's own words that stand inside one of those: the Oracle's loading lines and greeting, the Host tag, what a reply's heading says
  var APPS = ".oracle-thinking,#greetingMsg,.bflv-htag,.tmx-guide-note,#tmx-guide-answer a,.tmx-guide-show,.orbit-portal-title,.pf-none,[data-i18n-yes]";
  // what such an element says while there is nothing in it yet: only these words, only there
  // LANGF 2026-12-27: an item's unit is the member's own word (box, kg), and "unit" is the app's when none was given. BEFORE: "unit" stayed English, and a member's unit could be looked up.
  var EMPTY = { "No track loaded": ".bbx-ticker-text,.bfm-title a", "Add a bio in edit mode.": "#bioView", "No file chosen": "#bgImgName,#stillImgName,#pitchVidName", "No SKU": ".iv-sku", "unit": ".iv-unit", "(none)": ".pf-value", "YOUR COMPANY": "#pCompany", "Your Name": "#pName,.pf-display-name", "(open)": ".orbit-portal-name", "your connected TikTok account": ".tt-account", "Job Title": "#pTitle" };
  var OFF = '[translate="no"],[data-i18n-skip],script,style,noscript,textarea,[contenteditable=""],[contenteditable="true"],' + MEMBER.all + (has(MEMBER, page) ? "," + MEMBER[page] : "");
  function off(el) {
    var s = el && el.closest(OFF); if (!s) return !el; var y = el.closest(APPS); if (y && s.contains(y)) return false;
    if (!s.hasAttribute("translate") && !/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(s.tagName) && !s.classList.contains("mc-oracle-reply")) s.setAttribute("translate", "no");
    return true;
  }
  // a title cut in two by its gold word, whose pieces change places in another language: written by hand, for that title only
  var PIECES = { settings: { at: "h1", es: { Account: "Ajustes", Settings: "de la cuenta" }, ar: { Account: "إعدادات", Settings: "الحساب" } } };
  function piece(p, w) { var o = has(PIECES, page) && PIECES[page], d = o && o[lang]; return d && has(d, w) && p.closest(o.at) ? d[w] : null; }
  function keepEnds(raw, out) { return /^\s*/.exec(raw)[0] + out + /\s*$/.exec(raw)[0]; }
  function textNode(n) {
    var v = n.nodeValue, k = texts.get(n); if (k && k.out === v) return;
    if (!v || !/[A-Za-z]{2}/.test(v)) return;
    var p = n.parentElement, w = norm(v); if (off(p) && !(p && (has(EMPTY, w) && p.matches(EMPTY[w]) || p.id === "tmx-guide-insight-text" && dict.fixed(w)))) return;   // the Guide opening line is the page tip until the model has spoken: only those exact words
    var r = piece(p, w); if (r === null) r = dict.find(w); if (r === null) { if (k) texts.delete(n); return; }
    if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", norm(p.textContent));   // its words were its value
    var out = keepEnds(v, r); texts.set(n, { en: v, out: out }); if (out !== v) n.nodeValue = out;
  }
  function attr(el, a) {
    var v = el.getAttribute(a), m = attrs.get(el); if (!v || (m && m[a] && m[a].out === v) || !/[A-Za-z]{2}/.test(v)) return;
    if (a === "value" && !(el.tagName === "INPUT" && /^(button|submit|reset)$/i.test(el.type))) return;
    // a box a member types in has a placeholder and a name of the app's own
    if (/^(TEXTAREA|INPUT|SELECT)$/.test(el.tagName) || el.isContentEditable ? el.hasAttribute("data-i18n-skip") || off(el.parentElement) : off(el)) return;
    var r = dict.find(norm(v)); if (r === null) return;
    if (!m) attrs.set(el, m = {}); m[a] = { en: v, out: r }; if (r !== v) el.setAttribute(a, r);
  }
  function sweep(node) {
    if (node.nodeType === 3) { textNode(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    var w = doc.createTreeWalker(node, 5), n = node;   // elements and texts
    while (n) { if (n.nodeType === 3) textNode(n); else if (n.nodeType === 1) { for (var i = 0; i < ATTRS.length; i++) if (n.hasAttribute(ATTRS[i])) attr(n, ATTRS[i]); if (n.tagName === "INPUT" && n.hasAttribute("value")) attr(n, "value"); } n = w.nextNode(); }
  }
  function changed(list) {
    if (!dict) return;
    list.forEach(function (m) {
      if (m.type === "childList") Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.isConnected) sweep(n); });
      else if (m.type === "characterData") textNode(m.target); else attr(m.target, m.attributeName);
    });
  }
  function restore() {
    var w = doc.createTreeWalker(html, 5), n = html;
    while (n) { var k; if (n.nodeType === 3) { k = texts.get(n); if (k && k.out === n.nodeValue) n.nodeValue = k.en; texts.delete(n); } else { k = attrs.get(n); if (k) { for (var a in k) if (n.getAttribute(a) === k[a].out) n.setAttribute(a, k[a].en); attrs.delete(n); } } n = w.nextNode(); }
  }

  /* ── dates and numbers ── */
  var native = null;
  function localeFor(l) { return l === undefined || l === null || l === "en-US" || (Array.isArray(l) && (!l.length || l[0] === "en-US")) ? LANGS[lang] + "-u-nu-latn" : l; }
  function formats(on) {
    if (on === !!native) return;
    var D = Date.prototype, N = Number.prototype, I = root.Intl;
    if (!on) { native.p.forEach(function (x) { x[0][x[1]] = x[2]; }); native = null; return; }
    native = { p: [] };
    function put(o, k, f) { native.p.push([o, k, o[k]]); o[k] = f(o[k]); }
    ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"].forEach(function (k) { put(D, k, function (was) { return function (l, o) { return was.call(this, localeFor(l), o); }; }); });
    // the browser's own three dialogs show words too
    ["alert", "confirm", "prompt"].forEach(function (k) { if (typeof root[k] === "function") put(root, k, function (was) { return function (m, d) { var r = dict && typeof m === "string" ? dict.find(norm(m)) : null; return was.call(root, r === null ? m : r, d); }; }); });
    put(N, "toLocaleString", function (was) { return function (l, o) { return was.call(this, localeFor(l), o); }; });
    // Intl itself is left alone: a page that reads a format's PARTS or the device's time zone needs them as they are. Only .format follows.
    if (I && I.DateTimeFormat) { var fmt = Object.getOwnPropertyDescriptor(I.DateTimeFormat.prototype, "format"); if (fmt && fmt.get) {
      Object.defineProperty(I.DateTimeFormat.prototype, "format", { configurable: true, get: function () { var o = this.resolvedOptions(); if (o.locale !== "en-US" || this.bfOwn) return fmt.get.call(this); var opt = {}; for (var k in o) if (k !== "locale" && k !== "numberingSystem" && k !== "calendar") opt[k] = o[k]; if (opt.hour12 !== undefined) delete opt.hourCycle; var f = new I.DateTimeFormat(localeFor(), opt); f.bfOwn = true; return fmt.get.call(f); } });
      var undo = { set: fmt }; native.p.push([{ set x(v) { Object.defineProperty(I.DateTimeFormat.prototype, "format", undo.set); } }, "x", 0]); } }
  }

  /* ── starting and stopping ── */
  function get(l, n) {
    function once() { return fetchFirst("/i18n/" + l + "/" + n + ".json").then(function (r) { return r.ok ? r.json() : {}; }); }
    return once().catch(function () { return new Promise(function (ok) { setTimeout(ok, 800); }).then(once); }).catch(function () { return {}; });   // a download that fails is tried once more, or the page would stay in English
  }
  function load(l) { return Promise.all([get(l, "shared"), page ? get(l, page) : {}]); }
  function hide(on) { var s = doc.getElementById("bfi18n-wait"); if (!on) { if (s) s.remove(); return; } if (s) return; s = doc.createElement("style"); s.id = "bfi18n-wait"; s.textContent = "body{visibility:hidden!important}"; html.appendChild(s); setTimeout(function () { hide(false); }, 1500); }
  /* the page turns round in one step: nothing slides across it on the way */
  function still() { if (!doc.body || doc.getElementById("bfi18n-still")) return; var s = doc.createElement("style"); s.id = "bfi18n-still"; s.textContent = "*,*::before,*::after{transition:none!important}"; html.appendChild(s); setTimeout(function () { s.remove(); }, 500); }
  /* LANG 2026-12-26: longer words get room on a phone; the sheet is there only while the language is not English. BEFORE: none. */
  var FIT = "@media (max-width:760px){.sms-section-header,.iv-pager-btns{flex-wrap:wrap}.sms-ghost-btn{white-space:normal;max-width:100%;text-align:center;justify-content:center}#aiTaskSection #submitAiTask{white-space:normal!important;height:auto!important;line-height:1.3}" +
    ".cal-nav-row > .cal-agent-runs-btn{font-size:.56rem;letter-spacing:0;overflow-wrap:anywhere}#chatInput{min-width:0}#chatSendBtn{padding-left:12px!important;padding-right:12px!important;flex:none}}html[lang=es] .feed-live svg text{font-size:6.6px;letter-spacing:0}";
  function fit(on) { var s = doc.getElementById("bfi18n-fit"); if (!on) { if (s) s.remove(); return; } if (s) return; s = doc.createElement("style"); s.id = "bfi18n-fit"; s.textContent = FIT; html.appendChild(s); }
  /* the stylesheets this page links, by name: a shared stylesheet's mirrored rules are held to the pages that have it */
  function sheets() { if (lang !== "ar") { html.removeAttribute("data-i18n-sheets"); return; } html.setAttribute("data-i18n-sheets", Array.prototype.map.call(doc.querySelectorAll('link[rel="stylesheet"][href]'), function (x) { return x.getAttribute("href").split("?")[0].split("/").pop().replace(/\.css$/, ""); }).join(" ")); }
  function dress(l) {
    if ((l === "ar") !== (html.getAttribute("dir") === "rtl")) still(); fit(l !== "en");
    if (startLang === null) { startLang = html.getAttribute("lang"); startDir = html.getAttribute("dir"); }
    var css = doc.getElementById("bfrtl-css"); if (l === "ar") html.setAttribute("data-i18n-page", page); else html.removeAttribute("data-i18n-page");   // a page's own mirrored rules are held to it
    if (l === "en") { if (startLang === null) html.removeAttribute("lang"); else html.setAttribute("lang", startLang); if (startDir === null) html.removeAttribute("dir"); else html.setAttribute("dir", startDir); }
    else { html.setAttribute("lang", LANGS[l]); if (l === "ar") html.setAttribute("dir", "rtl"); else html.removeAttribute("dir"); }
    if (l === "ar" && !css) { css = doc.createElement("link"); css.id = "bfrtl-css"; css.rel = "stylesheet"; css.href = "/css/bf-rtl.css"; html.appendChild(css); } else if (l !== "ar" && css) css.remove();
    if (l === "ar" || html.hasAttribute("data-i18n-sheets")) sheets(); if (l === "ar" && doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", sheets, { once: true });
  }
  var turn = 0;
  function go(l) {
    if (l === lang) return Promise.resolve();
    var mine = ++turn, first = lang === "en" && doc.readyState === "loading";
    if (watcher) { watcher.disconnect(); watcher = null; } if (dict) restore(); dict = null; lang = l; BF.lang = l; formats(false); dress(l);
    if (l === "en") { hide(false); return Promise.resolve(); }
    formats(true); if (first) hide(true);
    return load(l).then(function (two) {
      if (mine !== turn) return; dict = engine(); dict.add(two[0]); dict.add(two[1]);
      watcher = new MutationObserver(changed); watcher.observe(html, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat("value") });
      sweep(html); if (l === "ar") sheets(); hide(false);
      // the server's own messages: few are ever shown, so they are read once the page is up
      setTimeout(function () { if (mine === turn) get(l, "server").then(function (d) { if (mine === turn && dict) { dict.add(d); sweep(html); } }); }, 1200);
    });
  }
  /* ── asked once, on a first open: spec-24, in the look of the USD confirm sheet (scripts/bf-live.js .bflv-conf) ── */
  var ASK = { es: ["¿Usar BizForce en Español?", "Sí"], ar: ["هل تريد استخدام BizForce بالعربية؟", "نعم"], zh: ["使用中文版 BizForce？", "是"] };
  function deviceLang() { var l = String((root.navigator && root.navigator.language) || "").toLowerCase().split("-")[0]; return has(LANGS, l) ? l : null; }
  function ask(l) {
    if (root.top !== root || doc.getElementById("bfLangAsk")) return;
    var s = doc.createElement("style"), back = doc.createElement("div"), open = true, pushed = false; s.id = "bfLangAsk-css";
    s.textContent = "#bfLangAsk{position:fixed;inset:0;z-index:2147483000}#bfLangAsk .bx{position:absolute;left:12px;right:12px;top:calc(150px + env(safe-area-inset-top,0px));max-width:420px;margin:0 auto;box-sizing:border-box;border-radius:18px;padding:12px 14px;background:rgba(10,12,24,.92);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid rgba(242,196,107,.5);box-shadow:0 12px 30px rgba(0,0,0,.5);color:#F2F4FA;text-align:start;animation:bfLangAsk .28s cubic-bezier(.2,.9,.3,1.2)}" +
      "@keyframes bfLangAsk{from{transform:translateY(-12px);opacity:0}}@media (prefers-reduced-motion:reduce){#bfLangAsk .bx{animation:none}}#bfLangAsk b{display:block;font-weight:800;font-size:15px;line-height:1.5;overflow-wrap:anywhere}" +
      "#bfLangAsk .row{display:flex;gap:8px;margin-top:10px}#bfLangAsk button{flex:1;min-height:44px;border-radius:12px;font-family:inherit;font-weight:800;font-size:13px;color:#F2F4FA;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);cursor:pointer}#bfLangAsk .yes{border:0;background:linear-gradient(90deg,#F7D88A,#E08A4C);color:#1a1204}";
    back.id = "bfLangAsk"; back.setAttribute("translate", "no"); back.setAttribute("dir", l === "ar" ? "rtl" : "ltr");
    back.innerHTML = '<div class="bx" role="dialog" aria-modal="true" aria-labelledby="bfLangAskT" lang="' + LANGS[l] + '"><b id="bfLangAskT">' + ASK[l][0] + '</b><div class="row"><button type="button" class="keep" lang="en">Keep English</button><button type="button" class="yes">' + ASK[l][1] + "</button></div></div>";
    function close(answer, fromBack) { if (!open) return; open = false; back.remove(); s.remove(); doc.removeEventListener("keydown", key, true); root.removeEventListener("popstate", pop);
      if (pushed && !fromBack && root.history.state && root.history.state.bfLangAsk) root.history.back(); BF.set(answer); }
    function key(e) { if (e.key === "Escape") { e.stopPropagation(); close("en"); } } function pop() { close("en", true); }
    back.addEventListener("click", function (e) { if (e.target === back) close("en"); else if (e.target.closest(".yes")) close(l); else if (e.target.closest(".keep")) close("en"); });
    doc.body.appendChild(s); doc.body.appendChild(back); doc.addEventListener("keydown", key, true);
    try { root.history.pushState({ bfLangAsk: 1 }, ""); pushed = true; root.addEventListener("popstate", pop); } catch (e) { /* Back leaves the page, and it is asked again */ }
    back.querySelector(".yes").focus({ preventScroll: true });
  }
  function askWhenReady(l) {
    function show() { if (doc.getElementById("bfOpening")) { setTimeout(show, 200); return; } if (saved() === null) ask(l); }
    if (doc.readyState === "complete") show(); else root.addEventListener("load", show);
  }

  /* ── which language ── */
  var BF = root.BFI18n = { lang: "en", enabled: null, set: function (l, stored) {
      // stored: the page has saved it to the account itself (Settings)
      if (!valid(l)) return Promise.resolve(); write("localStorage", KEY, l); remember({ on: true, lang: l });
      if (!stored && token()) api("/api/user/preferences", { app_language: l }).catch(function () { /* this tab keeps the choice; the account is not read a second time */ });
      return go(l); },
    t: function (s) { var r = dict && typeof s === "string" ? dict.find(norm(s)) : null; return r === null ? s : r; },
    en: function (el) { if (!el) return ""; if (!dict) return el.textContent; var w = doc.createTreeWalker(el, 4), n, s = ""; while ((n = w.nextNode())) { var k = texts.get(n); s += k && k.out === n.nodeValue ? k.en : n.nodeValue; } return s; } };
  var SEEN = "bf_app_lang_seen";
  function who() { var u = null; try { u = JSON.parse(read("localStorage", "bf_user") || "null"); } catch (e) { /* none */ } return token() ? "m" + ((u && u.id) || "") : "guest"; }
  function remember(a) { BF.enabled = a.on; write("sessionStorage", SEEN, JSON.stringify({ who: who(), on: a.on, lang: a.lang })); }
  function answer(a) {
    BF.enabled = a.on; if (!a.on) { if (saved() !== null) write("localStorage", KEY, null); go("en"); return; }
    if (valid(a.lang)) { write("localStorage", KEY, a.lang); go(a.lang); return; }
    if (saved() !== null) { if (token() && a.fresh) api("/api/user/preferences", { app_language: saved() }).catch(function () { /* asked again next session */ }); go(saved()); return; }
    var d = deviceLang(); if (d) askWhenReady(d);
  }
  var had = null; try { had = JSON.parse(read("sessionStorage", SEEN) || "null"); } catch (e) { /* none */ }
  if (saved() !== null && saved() !== "en" && !(had && had.who === who() && had.on === false)) go(saved());   // at once, from the last choice; the account's answer follows
  /* LANG 2026-12-26: the switch is asked for once per tab session, after the page has loaded, and no answer means OFF.
     BEFORE: asked while the page was loading, and asked again on the next page when it had failed.
     The note that it was asked is written BEFORE the request goes, so a failure, a slow answer or leaving the page never sends a second
     one. Where the note cannot be kept (storage blocked) nothing is asked: off. A request with no answer after 8 seconds is given up.
     Off by failure shows English for the session and keeps the member's saved choice for the next one. */
  function mark(o) { o.who = who(); write("sessionStorage", SEEN, JSON.stringify(o)); return read("sessionStorage", SEEN) !== null; }
  function waiting() { try { return JSON.parse(read("sessionStorage", SEEN) || "{}").asked === 1; } catch (e) { return false; } }
  function learn(path, take) {
    function send() {
      if (root.navigator && root.navigator.onLine === false) return;   // no connection: nothing is sent, so nothing failed; this device's last choice stands
      if (!mark({ asked: 1 })) { go("en"); return; }
      var stop = root.AbortController ? new root.AbortController() : null, leaving = false, over = false;
      function failed() { if (over || leaving || !waiting()) return; over = true; BF.enabled = false; mark({ on: false, failed: 1 }); go("en"); }
      var timer = setTimeout(function () { failed(); if (stop) stop.abort(); }, 8000);
      root.addEventListener("pagehide", function () { leaving = true; });
      api(path, null, stop ? stop.signal : undefined).then(function (p) { clearTimeout(timer); if (over || !waiting()) return; over = true; var a = take(p); remember(a); answer(a); }).catch(function () { clearTimeout(timer); failed(); });
    }
    if (doc.readyState === "complete") setTimeout(send, 0); else root.addEventListener("load", function () { setTimeout(send, 0); }, { once: true });
  }
  if (had && had.who === who()) { if (had.failed) BF.enabled = false; else if (had.asked !== 1) answer({ on: had.on === true, lang: had.lang }); }
  else if (fetchFirst && token()) learn("/api/user/preferences", function (p) { return { on: p.app_languages_enabled === true, lang: p.app_language, fresh: true }; });
  else if (fetchFirst && ((saved() !== null && saved() !== "en") || (saved() === null && deviceLang()))) learn("/api/app-languages", function (p) { return { on: p.app_languages_enabled === true, lang: null }; });
})(typeof window !== "undefined" ? window : this);
