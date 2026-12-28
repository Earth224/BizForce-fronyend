/* ══════════════════════════════════════════════════════════════════════
   scripts/bf-opening.js — POL 2026-12-25: THE LOADING SCREEN (spec-22, the owner's choice: Orbit Core on the Black abyss).
   BEFORE: none; the page appeared as it loaded.

   scripts/bf-theme.js decides whether it plays (opening(): once per app open, for a member, the installed app or the sign-in
   page) and writes this file into the head, so it is there from the page's first paint. It hands over:
     window.BFOpening = { a, b, c }  the member's three theme colours (the default theme's when none is known), at  when the
                                     app open began (a second page of the same open, / then HQ, carries on from there), still
                                     (reduced motion: one still picture, no fades), passing  the page only hands over to HQ (/ for a signed-in member): the
     screen stays until the browser has left it, and HQ carries on from there
   WHEN IT GOES: 0.3 s after the page has loaded, or 1.5 s after it appeared, whichever is first. The word fades in at 0.35 s and
   OPENING shows at 0.65 s, or both in the last 0.3 s when the page is quicker. So it is never longer than the load plus 0.3 s. A tap ends it at once. If a script on the page stops everything, the
   stylesheet alone hides it after 4 s, so nobody is ever held on it.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var o = window.BFOpening, doc = document;
  if (!o || o.started) return;
  o.started = true;
  var CAP = 1500, TAIL = 300, WORD_AT = 350, READY_AT = 650, W = Math.max(1, window.innerWidth || 390), H = Math.max(1, window.innerHeight || 844);
  var shownAt = Date.now(), t0 = o.at || shownAt, raf = 0, timers = [], closing = false, gone = false;

  /* The words fade in by stylesheet, so a page that is busy loading cannot hold them back as it does a timer. */
  function wait(at) { return Math.max(0, at - (shownAt - t0)); }

  // LANG 2026-12-26: the loading screen's words use the app's own font stack, as every page does. BEFORE: Inter was named first in it.
  var style = doc.createElement("style"); style.id = "bfopening-css";
  style.textContent = [
    "#bfOpening{position:fixed;inset:0;z-index:2147483647;overflow:hidden;background:#000;--opa:" + o.a + ";--opb:" + o.b + ";--opc:" + o.c + ";font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;animation:bfopGone 0s linear 4s forwards}",
    "@keyframes bfopGone{to{visibility:hidden;pointer-events:none}}",
    "#bfOpening svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}",
    "#bfOpening .op-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px}",
    "#bfOpening canvas{width:180px;height:180px}",
    "#bfOpening .op-word{font-weight:800;font-size:22px;line-height:1.5;letter-spacing:.32em;opacity:0;will-change:opacity;animation:bfopIn .35s linear " + wait(WORD_AT) + "ms forwards;transition:opacity .12s;background:linear-gradient(90deg,var(--opa),var(--opb),var(--opc));-webkit-background-clip:text;background-clip:text;color:transparent}",
    "#bfOpening .op-ready{position:absolute;left:0;right:0;bottom:calc(70px + env(safe-area-inset-bottom, 0px));text-align:center;font-weight:700;font-size:12px;line-height:1.5;letter-spacing:.2em;color:#8A93AD;opacity:0;will-change:opacity;animation:bfopIn .25s linear " + wait(READY_AT) + "ms forwards;transition:opacity .12s}",
    "@keyframes bfopIn{to{opacity:1}}",
    "#bfOpening .on{opacity:1;animation:none}",
    "#bfOpening .tw{animation:bfopTw 4s ease-in-out infinite}@keyframes bfopTw{0%,100%{opacity:.95}50%{opacity:.45}}",
    "#bfOpening.is-still .tw{animation:none}#bfOpening.is-still .op-word,#bfOpening.is-still .op-ready{transition:none;animation:none}",
    // Termaximus's mist is on the same top layer and later in the page: it waits until this screen is gone
    "#tmx-presence-root{visibility:hidden!important}",
    "@media print{#bfOpening{display:none}}"
  ].join("");

  /* spec-22's star field, for this screen's size: 390 by 844 draws exactly the spec's; a larger one draws more, never bigger, stars. */
  function stars() {
    var q = 7, rr = function () { return (q = (q * 9301 + 49297) % 233280) / 233280; }, k = Math.max(1, Math.min(3.5, W * H / (390 * 844)));
    var tint = function () { return ["#ffffff", "#dfe9ff", "#cfe0ff", "#fff4e0", "#ffe9d6"][Math.floor(rr() * 5)]; }, i, cx, cy, l;
    var h = '<defs><radialGradient id="bfopGlow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>';
    for (i = 0; i < Math.round(260 * k); i++) {
      var r = Math.pow(rr(), 3) * 1.1 + 0.25;
      h += '<circle cx="' + (rr() * W).toFixed(1) + '" cy="' + (rr() * H).toFixed(1) + '" r="' + r.toFixed(2) + '" fill="' + tint() + '" opacity="' + (0.25 + rr() * 0.6).toFixed(2) + '"/>';
    }
    for (i = 0; i < Math.round(14 * k); i++) {
      cx = (rr() * W).toFixed(1); cy = (rr() * H).toFixed(1);
      h += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (3 + rr() * 4).toFixed(1) + '" fill="url(#bfopGlow)" opacity=".35"/><circle class="tw" style="animation-delay:-' + (rr() * 4).toFixed(2) + 's" cx="' + cx + '" cy="' + cy + '" r="' + (0.9 + rr() * 0.6).toFixed(2) + '" fill="' + tint() + '"/>';
    }
    for (i = 0; i < Math.round(5 * k); i++) {
      cx = rr() * W; cy = rr() * H; l = 5 + rr() * 7;
      h += '<g class="tw" style="animation-delay:-' + (rr() * 4).toFixed(2) + 's" opacity=".9"><path d="M' + cx + " " + (cy - l) + "L" + (cx + 0.7) + " " + (cy - 0.7) + "L" + (cx + l) + " " + cy + "L" + (cx + 0.7) + " " + (cy + 0.7) + "L" + cx + " " + (cy + l) + "L" + (cx - 0.7) + " " + (cy + 0.7) + "L" + (cx - l) + " " + cy + "L" + (cx - 0.7) + " " + (cy - 0.7) + 'Z" fill="#fff"/><circle cx="' + cx + '" cy="' + cy + '" r="' + l * 0.9 + '" fill="url(#bfopGlow)" opacity=".35"/></g>';
    }
    return '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">' + h + "</svg>";
  }

  var el = doc.createElement("div"); el.id = "bfOpening"; el.setAttribute("role", "status"); el.setAttribute("aria-label", "BizForce AI is opening");
  if (o.still) el.className = "is-still";
  el.innerHTML = stars() + '<div class="op-mid"><canvas width="360" height="360" aria-hidden="true"></canvas><div class="op-word">BIZFORCE AI</div></div><div class="op-ready">OPENING</div>';
  var word = el.querySelector(".op-word"), ready = el.querySelector(".op-ready"), cv = el.querySelector("canvas"), x = cv && cv.getContext ? cv.getContext("2d") : null;

  /* spec-22's Orbit Core: three turning orbits, an electron on each, and the breathing core. */
  function draw(t) {
    var S = 360, C = S / 2, cols = [o.a, o.b, o.c], i, a, g = x.createLinearGradient(0, 0, S, S), p, rg;
    g.addColorStop(0, o.a); g.addColorStop(0.5, o.b); g.addColorStop(1, o.c);
    x.clearRect(0, 0, S, S); x.globalCompositeOperation = "lighter"; x.lineWidth = 3; x.strokeStyle = g;
    for (i = 0; i < 3; i++) {
      x.save(); x.translate(C, C); x.rotate(t * (0.8 + i * 0.35) + i * 1.05);
      x.beginPath(); x.ellipse(0, 0, 120, 44, 0, 0, Math.PI * 2); x.globalAlpha = 0.75; x.stroke();
      a = t * 2.4 + i * 2; x.beginPath(); x.arc(Math.cos(a) * 120, Math.sin(a) * 44, 5, 0, 7); x.fillStyle = cols[i]; x.globalAlpha = 1; x.fill();
      x.restore();
    }
    p = 1 + Math.sin(t * 3) * 0.08; rg = x.createRadialGradient(C, C, 0, C, C, 46 * p);
    rg.addColorStop(0, "#fff"); rg.addColorStop(0.35, o.b); rg.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = rg; x.beginPath(); x.arc(C, C, 46 * p, 0, 7); x.fill();
  }
  function frame() { if (gone) return; draw((Date.now() - t0) / 1000); raf = window.requestAnimationFrame(frame); }

  function end() {
    if (gone) return;
    gone = true; timers.forEach(clearTimeout); if (raf) window.cancelAnimationFrame(raf);
    try { window.sessionStorage.setItem("bf_open", "done"); } catch (e) { /* bf-theme.js plays it only where this can be kept */ }
    if (el.parentNode) el.parentNode.removeChild(el);
    if (style.parentNode) style.parentNode.removeChild(style);
    window.removeEventListener("load", loaded);
    o.endedAt = Date.now();
  }
  /* The last 0.3 s: the word if it is not there yet, and OPENING. */
  function close() { if (closing || gone) return; closing = true; word.classList.add("on"); ready.classList.add("on"); timers.push(setTimeout(end, TAIL)); }
  function loaded() { o.loadedAt = Date.now(); close(); }

  doc.documentElement.appendChild(style); doc.documentElement.appendChild(el);
  o.shownAt = shownAt;
  if (x) { if (o.still) draw(0.6); else frame(); }
  el.addEventListener("click", end);
  if (o.still) word.classList.add("on");
  if (o.passing) { timers.push(setTimeout(end, 2 * CAP)); return; }
  timers.push(setTimeout(close, CAP - TAIL));
  if (doc.readyState === "complete") loaded(); else window.addEventListener("load", loaded);
})();
