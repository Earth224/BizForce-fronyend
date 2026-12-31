/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-live-bag.js — PIFX 2026-12-21: THE DONATION BAG ON A LIVE (Part G; the owner's spec-04 and spec-05). BEFORE: none.

   FIX1 2026-12-28: it shows by itself when the host's Support page is on (scripts/bf-live.js bagDefault). BEFORE: only when turned on by hand.
   A paid host turns it on and off in the Pin product sheet's "On screen" part ("Show my donation bag"); the server picks the bag's angle
   once for that Live, so everyone sees the same bag. scripts/bf-live.js calls:
     BFLiveBag.mount({ root, role: "host" | "viewer", streamId, angle, host: { id, name }, usdConfirm(),
                       onHostTap })      shows the bag (BFBag.bag) in its own layer over the Live
                                         BAG 2026-12-28: the bag takes real USD only. BEFORE: + tip(amount), BizCash from the bag
     BFLiveBag.unmount()                 takes it away (the host turned it off, the Live ended, the screen closed)
     BFLiveBag.gift(kind)                BAGF 2026-12-28: "usd", a USD donation or gift the host confirmed (BEFORE: any gift): the bag celebrates (bounce, chroma, mist surge, aura, motes, sound)
   Where it sits: the host's starts just above Share; a viewer's at the top of the right-hand column, above the profile photo.
   The real elements are measured and the bag never covers one: it moves up, then left, to the nearest clear spot. Drag it
   anywhere (it snaps to clear space when let go), and that spot is kept on this device; a double tap puts it back; a short
   tap opens the give sheet (a viewer) or the host's own Gifts (FIX1 2026-12-28: BEFORE: the On screen panel). Arrow keys move it too (Shift for bigger steps).
   Reduce Motion, Low Power, Save Data or a slow device: the mist holds still and glows (BFBag.still). It pauses while the
   sheet is open or the page is hidden. Only transforms and opacity animate.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFLiveBag) return;
  var M = null;   // { o, wrap, bag, x, y, ro, onResize }
  var turn = 0;   // FT2 2026-12-31: the newest mount or unmount; an older mount still waiting for its script adds nothing. BEFORE: none, so two quick mounts each added a bag
  var KEY = "bf_lvbag_";
  var GAP = 10, STEP = 8;

  function css() {
    if (document.getElementById("bflb-css")) return;
    var s = document.createElement("style");
    s.id = "bflb-css";
    s.textContent = ".bflb{position:absolute;left:0;top:0;z-index:6;display:flex;flex-direction:column;align-items:center;gap:2px;touch-action:none;will-change:transform}" +
      ".bflb small{font:700 10px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.8);pointer-events:none}" +
      ".bflb.is-drag .bfbg-bag{transform:scale(1.08)}";
    document.head.appendChild(s);
  }
  function loadGifts() {
    if (window.BFBag) return Promise.resolve(window.BFBag);
    // FT2 2026-12-31: one loading, shared with scripts/bf-live.js. BEFORE: a script tag for every call before the first had loaded
    if (!window.__bfBagP) window.__bfBagP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-bag.js"; s.onload = function () { ok(window.BFBag); }; s.onerror = function () { window.__bfBagP = null; no(new Error("bf-bag")); }; document.head.appendChild(s); });
    return window.__bfBagP;
  }
  function rectIn(el, base) { var r = el.getBoundingClientRect(); return { l: r.left - base.left, t: r.top - base.top, r: r.right - base.left, b: r.bottom - base.top, w: r.width, h: r.height }; }
  function hit(a, b) { return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t; }
  /* everything on the Live screen the bag must never cover */
  function blockers() {
    var root = M.o.root, base = root.getBoundingClientRect(), out = [];
    Array.prototype.forEach.call(root.querySelectorAll("button,a[href],input,.bflv-prod,.bflv-cmts,#bflvCmts,.bflv-c,.bflv-hostp,.bflv-pinfo,.bflv-desc,.bflv-lpill,.bflv-tb"), function (e) {
      if (M.wrap.contains(e) || e.closest("[hidden]")) return;
      var r = rectIn(e, base);
      if (r.w > 0 && r.h > 0) out.push({ l: r.l - 4, t: r.t - 4, r: r.r + 4, b: r.b + 4 });
    });
    return out;
  }
  function box(x, y) { var w = M.wrap.offsetWidth || 60, h = M.wrap.offsetHeight || 74; return { l: x, t: y, r: x + w, b: y + h }; }
  function clear(x, y, bl) { var b = box(x, y); return !bl.some(function (k) { return hit(b, k); }); }
  function within(x, y) {
    var root = M.o.root, w = M.wrap.offsetWidth || 60, h = M.wrap.offsetHeight || 74, safeTop = 64;
    return [Math.max(4, Math.min(root.clientWidth - w - 4, x)), Math.max(safeTop, Math.min(root.clientHeight - h - 4, y))];
  }
  /* the nearest clear spot to (x, y): first straight up, then rings around it */
  function snap(x, y) {
    var bl = blockers(), p = within(x, y);
    if (clear(p[0], p[1], bl)) return p;
    for (var d = STEP; d < 400; d += STEP) {
      var tries = [[0, -d], [-d, 0], [0, d], [d, 0], [-d, -d], [d, -d], [-d, d], [d, d]];
      for (var i = 0; i < tries.length; i++) { var q = within(p[0] + tries[i][0], p[1] + tries[i][1]); if (clear(q[0], q[1], bl)) return q; }
    }
    return p;
  }
  /* the default: the host's just above Share; a viewer's at the top of the right-hand column, above the profile photo */
  function home() {
    var root = M.o.root, base = root.getBoundingClientRect(), w = M.wrap.offsetWidth || 60, h = M.wrap.offsetHeight || 74;
    var sel = M.o.role === "host" ? ["#bflvXsBtn", ".bflv-xsw", "[data-lv=lxshare]"] : [".bflv-rail .bflv-av", ".bflv-rav", ".bflv-gift", ".bflv-cbar [data-lv=share]"];
    for (var i = 0; i < sel.length; i++) {
      var a = root.querySelector(sel[i]);
      if (a && !a.closest("[hidden]")) { var r = rectIn(a, base); if (r.w) return snap(r.l + r.w / 2 - w / 2, r.t - GAP - h); }
    }
    return snap(root.clientWidth - w - 12, root.clientHeight * 0.38);
  }
  function put(x, y) { M.x = x; M.y = y; M.wrap.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)"; }
  function saved() {
    try { var v = JSON.parse(localStorage.getItem(KEY + M.o.role) || "null"); if (v && typeof v.fx === "number" && typeof v.fy === "number") return v; } catch (e) { /* none */ }
    return null;
  }
  function keep() {
    var root = M.o.root;
    try { localStorage.setItem(KEY + M.o.role, JSON.stringify({ fx: M.x / (root.clientWidth || 1), fy: M.y / (root.clientHeight || 1) })); } catch (e) { /* this visit only */ }
  }
  function placeNow() {
    if (!M) return;
    var v = saved(), root = M.o.root, p = v ? snap(v.fx * root.clientWidth, v.fy * root.clientHeight) : home();
    put(p[0], p[1]);
  }
  function reset() { try { localStorage.removeItem(KEY + M.o.role); } catch (e) { /* none */ } var p = home(); put(p[0], p[1]); }

  function open() {
    var o = M.o;
    if (o.role === "host") { if (o.onHostTap) o.onHostTap(); return; }
    var G = window.BFBag; if (!G) return;
    var hid = o.host && o.host.id;
    var go = function (sup) {
      G.openSheet({ name: (o.host && o.host.name) || "the host", links: (sup && sup.on && sup.links) || [], liveBag: true, recipientId: hid, context: "live", refId: o.streamId,   // BAG 2026-12-28: real USD only, in front of the Live. BEFORE: acceptBizcash: true, anyNote, and sendBizcash through the Live's tip route
        usdClaim: o.usdConfirm && o.usdConfirm() ? o.streamId : null,   // SNH 2026-12-25: BEFORE: not passed
        bagEl: M && M.bag });
    };
    if (!/^[0-9a-f-]{36}$/i.test(String(hid || ""))) { go(null); return; }
    fetch(((typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app") + "/api/support/of/" + encodeURIComponent(hid))
      .then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(go);
  }

  function wire() {
    var w = M.wrap, b = M.bag, down = null, lastTap = 0;
    b.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      down = { x: e.clientX, y: e.clientY, sx: M.x, sy: M.y, t: Date.now(), moved: false };
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* none */ }
    });
    b.addEventListener("pointermove", function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      down.moved = true; w.classList.add("is-drag");
      var p = within(down.sx + dx, down.sy + dy); put(p[0], p[1]);
    });
    /* PIFX 2026-12-21: the click a finger's lift brings is eaten, but only for a moment: a drag on a touch screen brings no click,
       and a press from the keyboard or a screen reader afterwards must still open the sheet. BEFORE: the flag stayed set until
       the next click, which it then ate */
    function eat() { b.__noClick = true; clearTimeout(b.__eatT); b.__eatT = setTimeout(function () { b.__noClick = false; }, 450); }
    function up() {
      if (!down) return;
      var d = down; down = null; w.classList.remove("is-drag");
      if (d.moved) { var p = snap(M.x, M.y); put(p[0], p[1]); keep(); eat(); return; }
      var now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; clearTimeout(b.__tapT); reset(); eat(); return; }
      lastTap = now; eat();
      b.__tapT = setTimeout(function () { if (lastTap === now) open(); }, 330);
    }
    b.addEventListener("pointerup", up); b.addEventListener("pointercancel", function () { if (down) { down = null; w.classList.remove("is-drag"); var p = snap(M.x, M.y); put(p[0], p[1]); } });
    /* a click without a pointer (the keyboard, a screen reader) opens the sheet */
    b.addEventListener("click", function (e) { if (b.__noClick) { b.__noClick = false; e.preventDefault(); return; } open(); });
    b.addEventListener("keydown", function (e) {
      var k = e.key, s = e.shiftKey ? STEP * 3 : STEP, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[k];
      if (k === "Home") { e.preventDefault(); reset(); return; }
      if (!d) return;
      e.preventDefault();
      var p = within(M.x + d[0], M.y + d[1]); put(p[0], p[1]); keep();
    });
  }

  function mount(o) {
    unmount();
    if (!o || !o.root) return Promise.resolve(null);
    css();
    var mine = ++turn;   // FT2 2026-12-31: BEFORE: none
    return loadGifts().then(function (G) {
      if (mine !== turn || !o.root.isConnected) return null;   // FT2 2026-12-31: only the newest mount adds the bag, and none after an unmount. BEFORE: if (!o.root.isConnected) return null;
      var wrap = document.createElement("div"); wrap.className = "bflb"; wrap.id = "bflvBag";
      var size = window.innerWidth > 900 ? 64 : 56;
      var bag = G.bag({ size: size, angle: o.angle, label: o.role === "host" ? "Your support bag. Tap to open your Gifts; drag to move; double tap to put it back." : "Support " + ((o.host && o.host.name) || "the host") });
      bag.id = "bflvBagBtn";
      /* BAGF 2026-12-28: not marked as the host's own bag, so the "Gift received" notice (BizCash, or USD not confirmed yet) does nothing to it. BEFORE: data-bfbg-own for the host */
      wrap.appendChild(bag);
      var lab = document.createElement("small"); lab.textContent = "Support"; lab.setAttribute("aria-hidden", "true"); wrap.appendChild(lab);
      o.root.appendChild(wrap);
      M = { o: o, wrap: wrap, bag: bag, x: 0, y: 0 };
      wire();
      placeNow();
      M.onResize = function () { if (M) { var p = snap(M.x, M.y); put(p[0], p[1]); } };
      window.addEventListener("resize", M.onResize);
      if (window.visualViewport) window.visualViewport.addEventListener("resize", M.onResize);
      /* the pinned product or the comments arriving can take the space: move out of their way */
      if (window.ResizeObserver) { M.ro = new ResizeObserver(function () { if (M) M.onResize(); }); Array.prototype.forEach.call(o.root.querySelectorAll("#bflvProd,#bflvCmts,#bflvCbar"), function (e) { M.ro.observe(e); }); }
      return wrap;
    });
  }
  function unmount() {
    turn++;   // FT2 2026-12-31: a mount still waiting is off too. BEFORE: it added its bag after the switch was off
    if (!M) return;
    if (M.ro) M.ro.disconnect();
    window.removeEventListener("resize", M.onResize);
    if (window.visualViewport) window.visualViewport.removeEventListener("resize", M.onResize);
    if (window.BFBag && window.BFBag.isOpen()) window.BFBag.closeSheet(true);
    if (M.wrap.parentNode) M.wrap.parentNode.removeChild(M.wrap);
    M = null;
  }
  /* BAGF 2026-12-28: only USD the host has confirmed; any other kind does nothing. BEFORE: BizCash too ("bc") */
  function gift(kind) { if (kind === "usd" && M && window.BFBag) window.BFBag.celebrate(M.bag, "usd"); }

  window.BFLiveBag = { mount: mount, unmount: unmount, gift: gift, place: placeNow, reset: function () { if (M) reset(); },
    isOn: function () { return !!M; }, _state: function () { return M ? { x: M.x, y: M.y, role: M.o.role } : null; } };
})();
