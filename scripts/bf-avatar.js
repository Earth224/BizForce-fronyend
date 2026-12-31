/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-avatar.js — PIFX 2026-12-21: ONE AVATAR HELPER (Parts F and I; the owner's spec-07, spec-08, spec-10). BEFORE: none.

   Any member photo drawn with data-bf-av="<member id>" (an <img> or the initials <span>) is picked up here, on any page, as it
   appears. GET /api/avatars?ids= (batched, up to 60) answers each member's photo shape and whether they are live or posted
   in the last 24 hours, and the photo then wears:
     the shape      one of the twelve in /assets/bf/bf-shapes.json (a CSS mask), the member's choice (bf_profiles.photo_shape)
     Live           the Fire Opal ring with a fire wash, a heartbeat glow and a glass LIVE tag; a tap opens the Live. On the Live
                    screen BFAvatar.voice(el, analyser) makes the glow follow the host's voice (the heartbeat when there is none)
     (FT 2026-12-30: both stones turn at the approved speeds, see css() below)
     a new post     the Black Opal ring for 24 hours; once tapped (it opens the newest post) a thin grey "seen" ring, kept on
                    this device; it is gone after 24 hours
   Live wins over a new post. Every ring follows the photo's shape inside the photo's own size: nothing moves or grows.
   data-bf-av-ring="off" keeps the shape and leaves the ring out (the member's own preview, small lists).
   Reduce Motion: the rings hold still. Nothing is stored but the seen marks (localStorage bf_av_seen).
   BFAvatar.shapes() -> Promise of { key: [label, mask] }; BFAvatar.apply(el, info); BFAvatar.refresh(); BFAvatar.forget(id)
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFAvatar) return;
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var DAY = 24 * 3600 * 1000;
  var info = {}, asked = {}, queue = [], timer = null, SHAPES = null, shapesP = null;
  var reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function css() {
    if (document.getElementById("bfav-css")) return;
    var s = document.createElement("style");
    s.id = "bfav-css";
    s.textContent = [
      "[data-bf-av][data-bfav-shape]:not([data-bfav-shape=circle]){border-radius:0!important}",
      /* the ring: a span laid over the photo in the photo's own box, cut to the shape minus the shape set in by the ring width */
      ".bfav-host{position:relative}",
      ".bfav-ring{position:absolute;pointer-events:none;z-index:1;--w:3px}",
      ".bfav-ring.seen::before{content:\"\";position:absolute;inset:0;background:var(--tex) center/cover;-webkit-mask:var(--m) center/100% 100% no-repeat,var(--m) center/calc(100% - 2*var(--w)) calc(100% - 2*var(--w)) no-repeat;-webkit-mask-composite:xor;mask:var(--m) center/100% 100% no-repeat exclude,var(--m) center/calc(100% - 2*var(--w)) calc(100% - 2*var(--w)) no-repeat}",
      /* FT 2026-12-30: the stones turn as the owner's designs do (spec-07, spec-08): stone layer 1 once in 60 s, stone layer 2 once in 41 s the other
         way with its flash every 6 s; the new post's glow (outside the photo, cut to its shape) once in 60 s, breathing every 5 s, and a light round
         the rim every 8 s; the Live's glow once in 60 s with its heartbeat every 1.6 s, and still turning while it follows the voice. No dot goes round.
         BEFORE: stone layer 1 stood still, layer 2 was over it on a new post alone, once in 6 s and never flashing; no glow or light on a new post; the
         Live's glow never turned and beat every 1.2 s */
      ".bfav-ring i.bfav-l{position:absolute;display:block;margin:0;padding:0;border:0;inset:0}",
      ".bfav-ring i.bfav-b{overflow:hidden;-webkit-mask:var(--m) center/100% 100% no-repeat,var(--m) center/calc(100% - 2*var(--w)) calc(100% - 2*var(--w)) no-repeat;-webkit-mask-composite:xor;mask:var(--m) center/100% 100% no-repeat exclude,var(--m) center/calc(100% - 2*var(--w)) calc(100% - 2*var(--w)) no-repeat}",
      ".bfav-ring i.bfav-1,.bfav-ring i.bfav-2,.bfav-ring i.bfav-s{inset:-30%}",
      ".bfav-ring i.bfav-1{background:var(--ta) center/100%;animation:bfav-rot 60s linear infinite}",
      ".bfav-ring i.bfav-2{background:var(--tb) center/100%;mix-blend-mode:screen;opacity:.6;animation:bfav-rot 41s linear infinite reverse,bfav-flash 6s ease-in-out infinite}",
      ".bfav-ring i.bfav-s{background:conic-gradient(from 0deg,transparent 0 30deg,rgba(255,255,255,.28) 40deg,transparent 50deg 360deg);animation:bfav-rot 8s linear infinite}",
      /* the glow: the owner's stone with its blur already in the picture (a live blur cost Safari its smoothness), kept off the photo by its mask */
      ".bfav-ring i.bfav-g{inset:-12%;overflow:hidden;opacity:.6;animation:bfav-breathe 5s ease-in-out infinite;-webkit-mask:var(--m) center/90.3% 90.3% no-repeat,var(--m) center/80.65% 80.65% no-repeat;-webkit-mask-composite:xor;mask:var(--m) center/90.3% 90.3% no-repeat exclude,var(--m) center/80.65% 80.65% no-repeat}",
      ".bfav-ring.round i.bfav-g{-webkit-mask:radial-gradient(circle closest-side,transparent 80%,rgba(0,0,0,.56) 81%,transparent 96%);mask:radial-gradient(circle closest-side,transparent 80%,rgba(0,0,0,.56) 81%,transparent 96%)}",
      ".bfav-ring i.bfav-g3{inset:-22.5%;background:url(/assets/bf/bf-opal_glow.webp) center/100%;animation:bfav-rot 60s linear infinite}",
      ".bfav-ring.new{--ta:url(/assets/bf/bf-opal_a.webp);--tb:url(/assets/bf/bf-opal_b.webp)}",
      ".bfav-ring.seen{--tex:linear-gradient(#5a6178,#5a6178);--w:1.5px}",
      ".bfav-ring.live{--ta:url(/assets/bf/bf-fire_a.webp);--tb:url(/assets/bf/bf-fire_b.webp);--w:3.5px}",
      ".bfav-ring.live::after{content:\"\";position:absolute;inset:-6%;background:url(/assets/bf/bf-fire_b.webp) center/cover;mix-blend-mode:screen;opacity:.55;border-radius:50%;filter:blur(3px);animation:bfav-turn 60s linear infinite,bfav-beat 1.6s ease-in-out infinite;transform-origin:50% 50%}",
      ".bfav-ring.live.is-voice::after{animation:bfav-turn 60s linear infinite;transform:scale(var(--v,1));opacity:calc(.35 + var(--vo,0))}",
      ".bfav-tag{position:absolute;left:50%;bottom:-4px;transform:translateX(-50%);z-index:2;padding:1px 6px;border-radius:7px;font:800 9px/1.5 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.12em;color:#fff;background:rgba(20,8,10,.55);border:1px solid rgba(255,255,255,.28);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);pointer-events:none;white-space:nowrap}",
      ".bfav-tag i{display:inline-block;width:5px;height:5px;border-radius:50%;background:#FF3B4E;margin-right:4px;vertical-align:1px}",
      "@keyframes bfav-beat{0%,100%{transform:scale(1);opacity:.35}18%{transform:scale(1.08);opacity:.7}32%{transform:scale(1.02);opacity:.45}46%{transform:scale(1.06);opacity:.6}}",
      "@keyframes bfav-rot{to{transform:rotate(360deg)}}@keyframes bfav-turn{to{rotate:360deg}}",
      "@keyframes bfav-flash{0%,100%{opacity:.15}50%{opacity:.85}}@keyframes bfav-breathe{50%{opacity:.85}}",
      "@media (prefers-reduced-motion: reduce){.bfav-ring::after,.bfav-ring i.bfav-l{animation:none!important}}",
      "[data-bfav-tap]{cursor:pointer}"
    ].join("");
    document.head.appendChild(s);
  }

  function shapes() {
    if (SHAPES) return Promise.resolve(SHAPES);
    if (shapesP) return shapesP;
    shapesP = fetch("/assets/bf/bf-shapes.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
      SHAPES = {};
      Object.keys(j || {}).forEach(function (k) { if (Array.isArray(j[k]) && typeof j[k][1] === "string" && /^url\(/.test(j[k][1])) SHAPES[k] = [String(j[k][0]), j[k][1]]; });
      return SHAPES;
    }, function () { SHAPES = {}; return SHAPES; });
    return shapesP;
  }

  function seenMap() { try { return JSON.parse(localStorage.getItem("bf_av_seen") || "{}") || {}; } catch (e) { return {}; } }
  function markSeen(postId) {
    var m = seenMap(), now = Date.now();
    Object.keys(m).forEach(function (k) { if (now - m[k] > DAY) delete m[k]; });
    m[postId] = now;
    try { localStorage.setItem("bf_av_seen", JSON.stringify(m)); } catch (e) { /* this visit only */ }
  }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }

  function ask(id) {
    if (asked[id]) return;
    asked[id] = true; queue.push(id);
    if (!timer) timer = setTimeout(flush, 60);
  }
  function flush() {
    timer = null;
    var ids = queue.splice(0, 60);
    if (!ids.length) return;
    var h = {}, t = token();
    if (t) h.Authorization = "Bearer " + t;
    fetch(API + "/api/avatars?ids=" + ids.join(","), { headers: h }).then(function (r) { return r.ok ? r.json() : null; }).then(function (b) {
      var people = (b && b.people) || {};
      ids.forEach(function (id) { info[id] = people[id] || { shape: null }; });
      paintAll();
    }, function () { ids.forEach(function (id) { info[id] = { shape: null }; }); });
    if (queue.length) timer = setTimeout(flush, 60);
  }

  function ringOf(p) {
    if (!p) return null;
    if (p.live) return "live";
    if (p.post && p.post.id && p.post.at && Date.now() - Date.parse(p.post.at) < DAY) return seenMap()[p.post.id] ? "seen" : "new";
    return null;
  }
  function openFor(p, id) {
    if (p.live) { location.href = "/home.html?live=" + encodeURIComponent(p.live); return; }
    if (p.post && p.post.id) { markSeen(p.post.id); paintAll(); location.href = "/profile.html?id=" + encodeURIComponent(id) + "&post=" + encodeURIComponent(p.post.id); }
  }

  /* the ring span sits beside the photo in its parent, over the photo's box (the parent is made a positioning box if it is not) */
  function ringFor(el) {
    var r = el.__bfavRing;
    if (r && r.parentNode) return r;
    var par = el.parentNode;
    if (!par || par.nodeType !== 1) return null;
    if (window.getComputedStyle(par).position === "static") par.classList.add("bfav-host");
    r = document.createElement("span"); r.className = "bfav-ring"; r.setAttribute("aria-hidden", "true");
    par.insertBefore(r, el.nextSibling);
    el.__bfavRing = r;
    return r;
  }
  function place(el, r) {
    r.style.left = el.offsetLeft + "px"; r.style.top = el.offsetTop + "px";
    r.style.width = el.offsetWidth + "px"; r.style.height = el.offsetHeight + "px";
  }
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { var el = e.target; if (el.__bfavRing && el.__bfavRing.parentNode) place(el, el.__bfavRing); }); }) : null;

  /* FT 2026-12-30: the layers inside a ring (css() above). BEFORE: the pseudo elements alone */
  function layers(ring) {
    var l = function (c, inner) { return "<i class=\"bfav-l bfav-" + c + "\">" + (inner || "") + "</i>"; };
    if (ring === "new") return l("g", l("g3")) + l("b", l("1") + l("2") + l("s"));
    return ring === "live" ? l("b", l("1") + l("2")) : "";
  }

  function apply(el, p) {
    css();
    var id = el.getAttribute("data-bf-av");
    p = p || info[id];
    if (!p) return;
    var shape = p.shape && SHAPES && SHAPES[p.shape] ? p.shape : "circle";
    var mask = SHAPES && SHAPES[shape] ? SHAPES[shape][1] : null;
    el.setAttribute("data-bfav-shape", shape);
    if (mask && shape !== "circle") { el.style.webkitMask = mask + " center/100% 100% no-repeat"; el.style.mask = mask + " center/100% 100% no-repeat"; }
    else { el.style.webkitMask = ""; el.style.mask = ""; }
    // SNH 2026-12-25: a Story up on this photo (scripts/bf-stories.js sets data-bf-av-story): the Black Opal ring, grey once watched; Live still
    // wins. BEFORE: ringOf(p) alone
    var story = el.getAttribute("data-bf-av-story");
    var ring = el.getAttribute("data-bf-av-ring") === "off" ? null : p.live ? "live" : story === "new" || story === "seen" ? story : ringOf(p);
    var r = el.__bfavRing;
    if (!ring) {
      if (r) { r.remove(); el.__bfavRing = null; }
      el.removeAttribute("data-bfav-tap"); el.removeAttribute("data-bfav-ring");
      return;
    }
    r = ringFor(el);
    if (!r) return;
    // PIFX 2026-12-21: a repaint keeps the voice glow on a Live ring (the page changes all through a Live). BEFORE: a repaint dropped it
    r.className = "bfav-ring " + ring + (ring === "live" && r.classList.contains("is-voice") ? " is-voice" : "") + (shape === "circle" ? " round" : "");
    r.style.setProperty("--m", mask || "radial-gradient(circle closest-side,#000 99%,transparent 100%)");
    var w = el.offsetWidth || 40;
    if (ring !== "seen") r.style.setProperty("--w", Math.max(2, Math.round(w * (ring === "live" ? 0.07 : 0.06))) + "px");
    // FT 2026-12-30: made once, and again only when the ring changes, so a slow turn is never begun afresh. BEFORE: emptied and made again whenever the page changed
    var made = ring + (ring === "live" && w >= 30 ? "+" : "");
    if (r.__bfavMade !== made) {
      r.__bfavMade = made; r.innerHTML = layers(ring);
      if (ring === "live" && w >= 30) { var tg = document.createElement("span"); tg.className = "bfav-tag"; tg.innerHTML = "<i></i>LIVE"; r.appendChild(tg); }
    }
    place(el, r);
    if (ro && !el.__bfavObs) { el.__bfavObs = true; try { ro.observe(el); } catch (e) { /* none */ } }
    el.setAttribute("data-bfav-ring", ring);
    /* a tap opens the Live or the newest post, unless the photo sits inside a link or button of its own page */
    if (!el.closest("a,button") && !el.__bfavTap) {
      el.__bfavTap = true;
      el.setAttribute("data-bfav-tap", "1");
      el.addEventListener("click", function (e) { var q = info[id]; if (!(q && q.live) && el.getAttribute("data-bf-av-story")) { e.preventDefault(); e.stopPropagation(); document.dispatchEvent(new CustomEvent("bfav-story", { detail: { id: id } })); return; } /* SNH 2026-12-25: the Story first. BEFORE: the Live or the post */ if (q && ringOf(q)) { e.preventDefault(); e.stopPropagation(); openFor(q, id); } });
    }
  }
  function paintAll() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-bf-av]"), function (el) {
      var id = el.getAttribute("data-bf-av");
      if (!UUID.test(id || "")) return;
      if (info[id]) apply(el); else ask(id);
    });
  }
  /* the Live screen: the glow follows the host's voice; without an analyser it stays on the heartbeat */
  function voice(el, analyser) {
    var r = el && el.__bfavRing;
    if (!r || !analyser || reduced.matches) return function () {};
    var buf = new Uint8Array(analyser.fftSize || 256), stop = false;
    r.classList.add("is-voice");
    (function tick() {
      if (stop || !r.parentNode) return;
      try { analyser.getByteTimeDomainData(buf); } catch (e) { r.classList.remove("is-voice"); return; }
      var sum = 0; for (var i = 0; i < buf.length; i++) { var d = (buf[i] - 128) / 128; sum += d * d; }
      var lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
      r.style.setProperty("--v", (1 + lvl * 0.12).toFixed(3)); r.style.setProperty("--vo", (lvl * 0.5).toFixed(3));
      requestAnimationFrame(tick);
    })();
    return function () { stop = true; r.classList.remove("is-voice"); };
  }

  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === "attributes" || (m.addedNodes && m.addedNodes.length)) { schedule(); return; }
    }
  });
  var sched = null;
  function schedule() { if (sched) return; sched = setTimeout(function () { sched = null; shapes().then(paintAll); }, 30); }
  function start() {
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-bf-av", "data-bf-av-story"] });
    shapes().then(paintAll);
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  window.BFAvatar = {
    shapes: shapes, apply: apply, refresh: function () { info = {}; asked = {}; paintAll(); }, voice: voice,
    forget: function (id) { delete info[id]; delete asked[id]; paintAll(); },
    set: function (id, p) { info[id] = p; asked[id] = true; shapes().then(paintAll); },
    ringOf: ringOf, markSeen: markSeen,
    repaint: function () { shapes().then(paintAll); }   // SNH 2026-12-25: for bf-stories.js. BEFORE: not exported
  };
})();
