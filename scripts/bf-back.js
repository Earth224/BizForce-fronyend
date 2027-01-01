/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-back.js — FIX1 2026-12-28: ONE BACK FOR EVERY SHEET, MENU AND PANEL. BEFORE: none; the phone's Back (and the
   browser's) left the page with the sheet still open, except on the few sheets that kept a step of their own.

   While a sheet, menu, panel or full-screen view is open, Back closes the top one and stays on the page; with nothing open, Back
   leaves as always. Nothing is drawn here and no sheet is changed: each is closed by its own X, or by Escape where Escape is its
   own way out, so whatever a sheet does when it closes (ask first, save, give the focus back) it still does.

   HOW. LAYERS names every such view and how it closes. After a tap, a click or a key this looks at which of them are showing,
   and holds one step of history for each ({ bfBack: 1 }, 2, ...). Closed by hand, its step is taken back, so opening and closing
   five times leaves nothing behind. A view that opens by itself (a remembered music box, a link into a Live) holds none until it is touched.
   NOT LISTED, because each already answers Back itself: the bag's and the Live gifts' sheets, the business ID's viewer and scan,
   the profile's editor, its cards' editor and its Edit items view, the reviews page, the language question. Tabs keep their own steps.

   Also here, for iPhone and iPad: Safari sends no click for a tap on a plain area unless it looks clickable, so the sheets and
   menus that close on "a tap outside" (one listener on the page) never heard it. While a layer is open, on a touch screen only,
   the page says cursor: pointer (nothing looks different), and a tap outside that still brings no click within 0.45 s is given one.

   Loaded by scripts/bf-theme.js on the app's pages and by a tag on seller.html and listing.html.
   window.BFBack.look() looks again now; window.BFBack.open() is how many layers hold a step.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFBack || window.top !== window || !window.history || !history.pushState) return;

  /* [ the view while it is open, its X (looked for inside it, then on the page); no X: Escape, "own" when that Escape must not travel past it ] */
  var LAYERS = [
    /* the shell */
    ["#bf-create", ".bf-create-close"], ["#tmx-chat", "#tmx-chat-close"], ["#tmx-guide-root.tmx-guide-open #tmx-guide-panel"],
    [".bfm.bfm-float .bbx", null, "own"], ["#bf-members-panel", ".bfa-home"], ["#bf-buy-sheet"], ["#bf-checkout"], ["#bf-safety", ".bf-safety-close"], [".bf-vb-sheet"], [".bf-why-panel"],
    ["#bfcrop"], ["#bfMediaPicker", "#bfMpClose"], [".bfst"], [".bfst-sheet", ".bfst-xb"],
    /* the pages' own dialogs */
    [".modal-overlay.open", ".modal-close"], [".pf-overlay.open", ".pf-modal-x"], ["#aiMailboxPanel.ai-mailbox-open", "#closeAiMailbox"], ["#bfAvatarMenu", ".bfhp-x"],
    ["#orbitGoalDialog", "#orbitGoalCancel"], ["#deckDrawer", "#deckDrawerClose"], ["#bpModalOverlay.open", ".bp-modal-close"], ["#quizOverlay", "#quizClose"], ["#calDayPanel", "#calDayPanelClose"],
    [".card-switch-back"], [".cel-dd-list"], [".lr-menu"], ["#lrSheet", "#lrSheetClose"], ["#gs", "#gsX"], ["#refundSheet", "#refundCancel"], [".cf"], [".sf-dialog-back"], ["#sfDlg"], ["#auBar", "#auSel"],
    [".pf-lightbox.open"], ["#pfs-menu", "#pfsMenuClose"], ["#pfs-people", ".pfs-x"],
    [".mc-info-panel.is-open", ".mc-info-close, .num-info-close"],
    ["#oracleProfilePanel", "#oracleProfileClose"], ["#oracleForgetConfirm", "#oracleForgetKeep"], ["#sbSources", "#sbSourcesX"], [".cel-info-panel", "#celestialClose"],
    /* Home, the posts and the Live */
    ["#homeSearch", "#homeSearchBack"], ["#homeSheet", "#homeSheetClose"], ["#bfc-modal", ".bfc-x"], [".bfc-posted[role=dialog]", ".bfc-posted-x"], ["#bfp-dialog"], ["#bfp-viewer", ".bfp-x"],
    ["#snSheet", "[data-sn=close],[data-sn=back]"],   // MUSIC 2026-12-31: Add sound, and Trim and mix (bf-sounds.js). BEFORE: no such sheets
    ["#bfp-talk", "#bfpTalkClose"], ["#bfp-gifs"], [".bfcs", ".bfcs-x"], ["#bfp-soon", "#bfpSoonClose"],
    ["#bflv", "[data-lv=endask], .bflv-tbx, [data-lv=back]"], ["#bflv.tools-open .bflv-tpop"], [".bflv-sheet", "[data-lv=sheetclose]"], ["#bflvGmenu"], [".bflv-gv"]
  ];
  var ALL = LAYERS.map(function (l) { return l[0]; }).join(",");
  var open = [];               // the layers that hold a step, the oldest first: { el, layer }
  var auto = [];               // showing, but nobody opened it here: no step
  var have = 0;                // steps held in history now
  var asked = 0;               // counts the steps taken back: each wait has its own number (a clock can be set back or stand still)
  var going = 0;               // a step is being taken back: the answering popstate is ours
  var keep = false;            // the page may be leaving (a link in the sheet): leave history alone until the next touch
  var shut = null;             // the layer Back just closed, while its closing fades
  var own = "auto"; try { own = history.scrollRestoration || own; } catch (e) { /* an old browser */ }   // the page's own way with scrolling
  var gesture = 0, pressed = null, poll = 0, kept = 0;

  function depth() { var s = history.state; return s && typeof s === "object" && s.bfBack > 0 ? s.bfBack : 0; }
  function showing(el, fresh) {
    if (!el.isConnected || el.hidden || (el.getAttribute("aria-hidden") === "true" && !el.classList.contains("is-open"))) return false;   // the Oracle star's panel keeps the label on a wide screen while it is open
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom <= 1 || r.right <= 1 || r.top >= window.innerHeight - 1 || r.left >= window.innerWidth - 1) return false;
    var c = getComputedStyle(el);
    if (Number(c.opacity) > 0.04) return c.visibility !== "hidden";
    return fresh === true && c.visibility !== "hidden" && c.pointerEvents !== "none" && !!el.getAnimations && el.getAnimations().length > 0;   // right after the tap: it is starting to fade in
  }
  /* FIX2 2026-12-29: while any window, sheet or menu is open, the floating Termaximus is under it (html.bf-window-open, read by
     scripts/termaximus-presence.js), so its X and its words are never covered; back on top when it closes. Termaximus's own chat and Guide are not
     windows here. BEFORE: on a tablet and a desktop it was over everything. */
  var COVERS = ALL + ",[aria-modal=true],.bfbg-sheet";
  function under(now) {
    var w = Array.prototype.filter.call(document.querySelectorAll(COVERS), function (el) { return !el.closest("#tmx-chat,#tmx-guide-root,#tmx-presence-root") && (now.indexOf(el) !== -1 || showing(el)); });
    var html = document.documentElement, low = 47;
    w.forEach(function (el) {
      var z = 0;
      for (var e = el; e && e !== document.body && e !== html; e = e.parentElement) { var c = getComputedStyle(e); if (c.zIndex !== "auto" && c.position !== "static") z = Number(c.zIndex) || 0; }
      low = Math.min(low, z);
    });
    if (w.length) html.style.setProperty("--bf-window-z", String(low - 1)); else html.style.removeProperty("--bf-window-z");
    html.classList.toggle("bf-window-open", w.length > 0);
    return w.length > 0;
  }
  function layerOf(el) { for (var i = 0; i < LAYERS.length; i++) if (el.matches(LAYERS[i][0])) return LAYERS[i]; return null; }

  /* what is showing now, against what holds a step */
  function look(fresh) {
    var now = Array.prototype.filter.call(document.querySelectorAll(ALL), function (el) { return showing(el, fresh); });
    if (shut && now.indexOf(shut) !== -1) now.splice(now.indexOf(shut), 1);
    auto = auto.filter(function (el) { return now.indexOf(el) !== -1; });
    var gone = open.filter(function (o) { return now.indexOf(o.el) === -1; });
    open = open.filter(function (o) { return now.indexOf(o.el) !== -1; });
    /* chosen from inside (a link, an action): the page may be on its way out, so its step waits for the next touch */
    if (gone.length && pressed && gone.some(function (o) { return o.el !== pressed && o.el.contains(pressed) && !closer(o, pressed); })) { keep = true; clearTimeout(kept); kept = setTimeout(function () { keep = false; sync(); }, 4000); }
    if (gone.length) pressed = null;
    now.forEach(function (el) {
      if (auto.indexOf(el) !== -1 || open.some(function (o) { return o.el === el; })) return;
      if (Date.now() - gesture < 8000) open.push({ el: el, layer: layerOf(el) }); else auto.push(el);
    });
    document.documentElement.classList.toggle("bf-layer-open", now.length > 0);
    var covered = under(now);   // FIX2 2026-12-29: BEFORE: none
    sync();
    clearTimeout(poll);
    if (open.length || have || covered) poll = setTimeout(look, 500);
  }
  function closer(o, el) { return o.layer[1] ? el.closest(o.layer[1]) : null; }
  function sync() {
    if (going) return;
    if (open.length > have) { keep = false; while (have < open.length) { have++; if (!push()) return; } }
    else if (open.length < have && !keep && depth() === have) back(have - open.length);   // a step of another's on top: it goes first
  }
  /* one step. Coming back to the page under it must not move the page: the browser would put back the scroll place it had when the sheet opened */
  function push() {
    try { history.scrollRestoration = "manual"; } catch (e) { /* an old browser */ }
    try { history.pushState({ bfBack: have }, ""); } catch (e) { return false; }
    return true;
  }
  /* the page's own way again, once no step is held (Safari reads it only as it goes back) or the page is left */
  function scrolls() { try { history.scrollRestoration = own; } catch (e) { /* an old browser */ } }
  /* a step taken back: the browser answers with a popstate, late when the phone is busy. It is waited for (ten seconds), so a late
     answer is never taken for the member's own Back */
  function back(n) {
    var id = going = ++asked;
    history.go(-n);
    setTimeout(function () { if (going === id) { going = 0; have = Math.min(have, depth()); look(); } }, 10000);
  }


  /* Back, or Forward: before any other listener on the page */
  window.addEventListener("popstate", function (e) {
    var d = depth();
    setTimeout(function () { if (!have && !going) scrolls(); }, 300);
    if (going) { going = 0; have = d; e.stopImmediatePropagation(); look(); return; }
    if (d === have) return;                                                    // someone else's step
    e.stopImmediatePropagation();
    if (d > have) { back(d - have); return; }                                  // Forward onto a sheet that is closed: stay where we were
    have = d;
    var top = open.length > d ? open.pop() : null;
    if (top) return close(top);
    /* the step of a sheet that had closed already: this Back was meant for the page */
    back(d - open.length + 1);
  }, true);

  function close(o) {
    var under = open.length;
    shut = o.el; pressed = null;
    var x = o.layer[1] && (o.el.querySelector(o.layer[1]) || (/^#/.test(o.layer[1]) ? document.querySelector(o.layer[1]) : null));
    if (x) x.click();
    else {
      var stop = o.layer[2] === "own" ? function (e) { e.stopPropagation(); } : null, up = o.el.closest(".bfm") || o.el;
      if (stop) up.addEventListener("keydown", stop);
      o.el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      if (stop) up.removeEventListener("keydown", stop);
    }
    gesture = Date.now();
    setTimeout(look, 60);
    setTimeout(function () {                                                   // still there: it asked first, or stepped back inside itself. Its step returns UNDER what it opened
      if (shut === o.el) shut = null;
      if (showing(o.el) && !open.some(function (p) { return p.el === o.el; })) open.splice(Math.min(under, open.length), 0, o);
      gesture = Date.now(); look();
    }, 700);
  }

  /* when to look: after what a member does, and again as slow sheets arrive */
  function soon() { [0, 120, 450, 1200, 3000].forEach(function (ms) { setTimeout(look, ms); }); }
  function typing(e) { return e.type === "keydown" && (e.key || "").length === 1 && e.key !== " "; }   // a letter opens nothing
  function acted(e) {
    if (typing(e)) return;
    if (e.isTrusted === false && !open.length && e.type !== "click") return;
    gesture = Date.now();
    if (e.type === "pointerdown") { if (keep) { keep = false; sync(); } return; }
    pressed = e.type === "click" && e.target && e.target.nodeType === 1 ? e.target : null;
    if (pressed) auto = auto.filter(function (el) { return !el.contains(pressed); });   // used now: Back answers to it from here (a Live joined by a link)
    soon();
  }
  ["pointerdown", "click", "keydown"].forEach(function (t) { window.addEventListener(t, acted, true); });
  ["click", "keydown"].forEach(function (t) { window.addEventListener(t, function (e) { if (!typing(e)) look(true); }); });   // at once, after the page's own listeners: a busy phone's timers can be late
  function leaving() { keep = true; clearTimeout(kept); scrolls(); }
  window.addEventListener("beforeunload", leaving);
  window.addEventListener("pagehide", leaving);
  window.addEventListener("pageshow", function (e) { keep = false; if (e.persisted) look(); });

  /* Safari: a tap on a plain area is a click only where the cursor says so (see the top) */
  var st = document.createElement("style"); st.id = "bf-back-css";
  st.textContent = "@media (hover:none){html.bf-layer-open body{cursor:pointer;-webkit-tap-highlight-color:transparent}}";
  (document.head || document.documentElement).appendChild(st);

  /* the click Safari kept back: a still, one-finger tap outside every open layer */
  var tap = null, touched = 0, clicked = 0, made = 0;
  window.addEventListener("touchstart", function (e) { var t = e.touches[0]; touched = Date.now(); tap = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, at: Date.now() } : null; }, { capture: true, passive: true });
  window.addEventListener("click", function (e) {
    if (!e.isTrusted) return;
    clicked = Date.now();
    if (clicked - made < 600 && touched < made) { e.preventDefault(); e.stopImmediatePropagation(); }   // it came after all, and no new touch before it: once is enough
  }, true);
  window.addEventListener("touchend", function (e) {
    var t = tap, c = e.changedTouches[0]; tap = null;
    if (!t || !c || e.defaultPrevented || Date.now() - t.at > 600 || Math.abs(c.clientX - t.x) + Math.abs(c.clientY - t.y) > 12) return;
    if (!document.documentElement.classList.contains("bf-layer-open")) return;
    var el = document.elementFromPoint(c.clientX, c.clientY), at = Date.now();
    if (!el || el.tagName === "IFRAME" || inside(el)) return;
    setTimeout(function () {
      if (clicked >= at || !el.isConnected || !document.documentElement.classList.contains("bf-layer-open")) return;
      made = Date.now();
      ["mousedown", "mouseup", "click"].forEach(function (n) { el.dispatchEvent(new MouseEvent(n, { bubbles: true, cancelable: true, view: window, clientX: c.clientX, clientY: c.clientY })); });
    }, 450);
  }, { capture: true, passive: true });
  function inside(el) { return Array.prototype.some.call(document.querySelectorAll(ALL), function (l) { return l !== el && l.contains(el) && showing(l); }); }

  /* a page opened on a sheet's old step (a reload, or Back from a page the sheet led to): the step goes, the sheet is not there */
  if (depth()) { have = depth(); keep = false; }
  function first() { look(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", first); else first();
  setTimeout(first, 1500);

  window.BFBack = { look: look, open: function () { return open.length; }, steps: function () { return have; } };
})();
