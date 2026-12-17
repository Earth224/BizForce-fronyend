/* ═════════════════════════════════════════════════════════════════════════
   bf-pop.js — Like and Save: the instant tap, the Light Thread and its sound.

   NAMED (Dec 17 2026, LT). BEFORE: none (a new file). Loaded by home.html,
   profile.html and audience.html (the pages that load scripts/bf-feed.js),
   just before bf-feed.js. Precached by sw.js.

   THE BUTTONS. A post's Like and Save (.bfp-act data-act like|save, every feed
   scripts/bf-feed.js draws: For You, Following, Local, the profile) and a
   Market listing's (.bfm-act data-mact like|save, scripts/bf-home-tabs.js).
   Nothing else: Talk, Share, the coin, a comment's heart and every other
   button keep their own handlers.

   THE TAP. pointerdown only presses the icon (scale .94, no state change).
   pointerup, if the finger moved less than 10 px and was down under 600 ms,
   hands the button to its feed's handler (window.BFPopTaps, filled by
   bf-feed.js and bf-home-tabs.js, so the load order does not matter), which
   turns the state and the number at once and only then asks the server.
   A move of 10 px or more, a long press or a cancelled pointer does nothing
   (the swipe scrolls the feed as before). The click that follows a pointer
   gesture this file handled or cancelled is swallowed, so one tap is one
   like; a click with no pointer before it (Enter or Space) goes on to the
   feed's own click handler as before. A handler may decline a tap (your own
   post's number opens Who engaged): then nothing is swallowed.

   THE EFFECT (window.BFPop.play(button, on, kind)).
     On: the icon pops (.9, 1.12 at .4, 1; 280 ms; the easing on every
     keyframe), and the Light Thread: a 240 px canvas centred on the icon,
     fixed, pointer-events none, blend screen, appended to body (nothing
     moves). 0 to 55 percent of 900 ms a 1.2 px ring (radius 32 px for a 52 px
     button, scaled to the icon) is drawn clockwise from the top in 40
     segments, ease-out cubic, coloured #22D3EE to #4F7BFF to #7C5CFF at .9;
     55 to 100 percent it breaks into 28 dust dots (1.1 px) that move out up
     to 28 px and fade to 0. Then the canvas is removed.
     Off: the icon dips (1, .86, 1; 160 ms). No ring.
     Reduced motion: no pop, no dip, no ring; the state still turns at once.
   THE SOUND (Web Audio; the context is made on the first tap and resumed if
   suspended). Compressor (threshold -14, ratio 4), master .9, a generated
   2.4 s reverb returned at .55. On: air (band-passed noise, Q 3, 220 to
   1300 Hz in .32 s, peak .07), then at +.30 s a triangle tone 164.8 Hz x m
   (low-passed at 4 x f, attack .004, decay .9 s, peak .16) and a sine sub
   58 to 50 Hz x m (decay .5 s, peak .22); m 1 for Like, .84 for Save. Off: a
   quiet 330 Hz sine, .12 s, peak .03. The app has no sound or mute setting
   (scripts/bf-coin-sound.js has none either); as the coin's sounds, nothing
   plays before the person's first tap or while the page is hidden.
   ═════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFPop) return;

  var SEL = '.bfp-act[data-act="like"],.bfp-act[data-act="save"],.bfm-act[data-mact="like"],.bfm-act[data-mact="save"]';
  var MOVE = 10, LONG = 600, EAT = 700, TOTAL = 900, SPLIT = .55, SEGS = 40, DOTS = 28, BOX = 240;
  var EASE = "cubic-bezier(.3,.7,.4,1)";
  var C1 = [0x22, 0xD3, 0xEE], C2 = [0x4F, 0x7B, 0xFF], C3 = [0x7C, 0x5C, 0xFF];
  var taps = window.BFPopTaps = window.BFPopTaps || [];

  /* ── the buttons' touch rules and the press (nothing else changes: no size, no colour) ── */
  var CSS = SEL.split(",").map(function (s) { return s + "{touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}"; }).join("") +
    SEL.split(",").map(function (s) { return s + ".bfpop-press .bfpb-ic"; }).join(",") + "{transform:scale(.94)}";
  function style() {
    if (document.getElementById("bfpop-css") || !document.head) return;
    var st = document.createElement("style"); st.id = "bfpop-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  style();
  if (!document.getElementById("bfpop-css")) document.addEventListener("DOMContentLoaded", style);

  function still() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function kindOf(btn) { return btn.getAttribute("data-act") || btn.getAttribute("data-mact"); }

  /* ── the gesture ── */
  var G = null;
  function press(btn, on) { if (btn && btn.classList) btn.classList.toggle("bfpop-press", on); }
  function eat(btn) { btn._bfpopEat = now(); }
  document.addEventListener("pointerdown", function (e) {
    var btn = e.target && e.target.closest && e.target.closest(SEL);
    if (!btn || e.isPrimary === false || (e.pointerType === "mouse" && e.button !== 0)) return;
    G = { btn: btn, id: e.pointerId, x: e.clientX, y: e.clientY, t: now(), off: false };
    press(btn, true);
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (!G || G.off || e.pointerId !== G.id) return;
    if (Math.hypot(e.clientX - G.x, e.clientY - G.y) >= MOVE) { G.off = true; press(G.btn, false); }
  }, true);
  document.addEventListener("pointercancel", function (e) {
    if (!G || e.pointerId !== G.id) return;
    press(G.btn, false); eat(G.btn); G = null;
  }, true);
  document.addEventListener("pointerup", function (e) {
    if (!G || e.pointerId !== G.id) return;
    var g = G; G = null;
    press(g.btn, false);
    var on = e.target && e.target.closest && e.target.closest(SEL);
    var ok = !g.off && on === g.btn && Math.hypot(e.clientX - g.x, e.clientY - g.y) < MOVE && now() - g.t < LONG;
    if (!ok) { eat(g.btn); return; }
    unlock();
    for (var i = 0; i < taps.length; i++) {
      var h = taps[i];
      if (h && h.sel && g.btn.matches(h.sel)) { if (h.fn(g.btn, e) !== false) eat(g.btn); return; }
    }
  }, true);
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest && e.target.closest(SEL);
    if (!btn || !btn._bfpopEat) return;
    var fresh = now() - btn._bfpopEat < EAT;
    btn._bfpopEat = 0;
    if (fresh) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  /* ── the icon ── */
  function icon(btn) { return btn.querySelector(".bfpb-ic") || btn; }
  function pop(btn) {
    var ic = icon(btn);
    if (typeof ic.animate !== "function") return;
    ic.animate([{ transform: "scale(.9)", easing: EASE }, { transform: "scale(1.12)", offset: .4, easing: EASE }, { transform: "scale(1)" }], { duration: 280 });
  }
  function dip(btn) {
    var ic = icon(btn);
    if (typeof ic.animate !== "function") return;
    ic.animate([{ transform: "scale(1)" }, { transform: "scale(.86)" }, { transform: "scale(1)" }], { duration: 160 });
  }

  /* ── the Light Thread ── */
  function mix(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function hue(t) { return t < .5 ? mix(C1, C2, t / .5) : mix(C2, C3, (t - .5) / .5); }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function out3(t) { return 1 - Math.pow(1 - t, 3); }
  function thread(btn) {
    var ic = icon(btn), r = ic.getBoundingClientRect();
    if (!r.width || !document.body) return null;
    var dpr = Math.min(2, window.devicePixelRatio || 1), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var cv = document.createElement("canvas");
    cv.className = "bfpop-thread"; cv.setAttribute("aria-hidden", "true");
    cv.width = Math.round(BOX * dpr); cv.height = Math.round(BOX * dpr);
    cv.style.cssText = "position:fixed;left:" + (cx - BOX / 2) + "px;top:" + (cy - BOX / 2) + "px;width:" + BOX + "px;height:" + BOX + "px;" +
      "pointer-events:none;mix-blend-mode:screen;z-index:2147483000;margin:0;padding:0;border:0";
    document.body.appendChild(cv);
    var g = cv.getContext("2d"), R = 32 * (Math.max(r.width, r.height) / 52), t0 = now(), done = false;
    if (!g) { cv.remove(); return null; }
    g.scale(dpr, dpr);
    var end = function () { if (done) return; done = true; if (cv.parentNode) cv.parentNode.removeChild(cv); };
    var frame = function () {
      if (done) return;
      var p = Math.max(0, Math.min(1, (now() - t0) / TOTAL));
      g.clearRect(0, 0, BOX, BOX);
      if (p < SPLIT) {
        var drawn = out3(Math.max(0, p / SPLIT)) * SEGS;
        g.lineWidth = 1.2; g.lineCap = "round";
        for (var i = 0; i < SEGS && i < drawn; i++) {
          var a0 = -Math.PI / 2 + i / SEGS * 2 * Math.PI, a1 = -Math.PI / 2 + Math.min(i + 1, drawn) / SEGS * 2 * Math.PI;
          g.strokeStyle = rgba(hue(i / (SEGS - 1)), .9);
          g.beginPath(); g.arc(BOX / 2, BOX / 2, R, a0, a1, false); g.stroke();
        }
      } else {
        var q = Math.max(0, (p - SPLIT) / (1 - SPLIT)), d = out3(q) * 28, al = .9 * (1 - q);
        for (var j = 0; j < DOTS; j++) {
          var a = -Math.PI / 2 + j / DOTS * 2 * Math.PI;
          g.fillStyle = rgba(hue(j / (DOTS - 1)), al);
          g.beginPath(); g.arc(BOX / 2 + Math.cos(a) * (R + d), BOX / 2 + Math.sin(a) * (R + d), 1.1, 0, 2 * Math.PI); g.fill();
        }
      }
      if (p >= 1) end(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    setTimeout(end, TOTAL + 150);   // a hidden page draws no frames: the canvas still goes
    return cv;
  }

  /* ── the sound ── */
  var A = null;
  function unlock() {
    try {
      if (!A) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        var ctx = new AC(), comp = ctx.createDynamicsCompressor(), master = ctx.createGain(), verb = ctx.createConvolver(), ret = ctx.createGain();
        comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
        master.gain.value = .9; master.connect(comp);
        var len = Math.round(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (var c = 0; c < 2; c++) { var ch = ir.getChannelData(c); for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
        verb.buffer = ir; ret.gain.value = .55; verb.connect(ret); ret.connect(master);
        A = { ctx: ctx, master: master, verb: verb };
      }
      if (A.ctx.state === "suspended" && A.ctx.resume) A.ctx.resume();
    } catch (e) { A = null; }
    return A;
  }
  function send(node, dry, wet) {
    var d = A.ctx.createGain(), w = A.ctx.createGain();
    d.gain.value = dry; w.gain.value = wet;
    node.connect(d); node.connect(w); d.connect(A.master); w.connect(A.verb);
  }
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function soundOn(m) {
    var ctx = A.ctx, t = ctx.currentTime + .01;
    // air: band-passed noise, 220 to 1300 Hz over .32 s
    var nb = ctx.createBuffer(1, Math.round(ctx.sampleRate * .5), ctx.sampleRate), nd = nb.getChannelData(0);
    for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    var ns = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ag = ctx.createGain();
    ns.buffer = nb; bp.type = "bandpass"; bp.Q.value = 3;
    bp.frequency.setValueAtTime(220, t); bp.frequency.exponentialRampToValueAtTime(1300, t + .32);
    env(ag, t, .07, .16, .26);
    ns.connect(bp); bp.connect(ag); send(ag, .9, .6);
    ns.start(t); ns.stop(t + .5);
    // tone at +.30 s
    var t2 = t + .30, f = 164.8 * m, o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), tg = ctx.createGain();
    o.type = "triangle"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 4 * f;
    env(tg, t2, .16, .004, .9);
    o.connect(lp); lp.connect(tg); send(tg, .7, .85);
    o.start(t2); o.stop(t2 + 1);
    // sub at +.30 s
    var s = ctx.createOscillator(), sg = ctx.createGain();
    s.type = "sine"; s.frequency.setValueAtTime(58 * m, t2); s.frequency.exponentialRampToValueAtTime(50 * m, t2 + .5);
    env(sg, t2, .22, .004, .5);
    s.connect(sg); send(sg, 1, .15);
    s.start(t2); s.stop(t2 + .6);
  }
  function soundOff() {
    var ctx = A.ctx, t = ctx.currentTime + .01, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = 330;
    env(g, t, .03, .005, .115);
    o.connect(g); g.connect(A.master);
    o.start(t); o.stop(t + .14);
  }
  function sound(on, kind) {
    if (document.hidden || !unlock()) return false;   // made on the first tap (pointerup above, or the click a key makes)
    try { if (on) soundOn(kind === "save" ? .84 : 1); else soundOff(); return true; } catch (e) { return false; }
  }

  /* BFPop.play(button, on, kind): the effect and the sound for a state the feed has just set. */
  function play(btn, on, kind) {
    if (!btn) return;
    kind = kind || kindOf(btn);
    if (!still()) { if (on) { pop(btn); thread(btn); } else dip(btn); }
    sound(on, kind);
  }

  window.BFPop = { play: play, unlock: unlock, SEL: SEL, _audio: function () { return A; }, _gesture: function () { return G; } };
})();
