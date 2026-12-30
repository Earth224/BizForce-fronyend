/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-bag.js — PIFX 2026-12-21: THE DONATION BAG (Parts C, G and H; the owner's spec-02 and spec-04). BEFORE: none.

   BFBag.bag(o)            the member's real bag (assets/bf/bf-bag_<front|left|right>_<192|512>.webp) in its live mist
                             (bf-mist_a / bf-mist_b, turning and breathing; transform-only). o: { size (px), angle, label,
                             own (the owner's own bag: it celebrates when a gift arrives), onTap }. -> the button
   BFBag.openSheet(o)      the give sheet: "Support <name>", BizCash and USD tabs (or USD only with its tag), amounts or any
                             amount, the wallet rows (Zelle opens a panel with Copy, the name on Zelle and the bank-app steps),
                             "Did you send it?" with an amount (POST /api/gifts/report: an unconfirmed report), a thank-you.
                             X, a tap outside, Escape, Back and Done all close it; nothing traps a member.
   BFBag.celebrate(btn, k) the gift effect on a bag: a bounce, a chroma split, the mist surging with a hue shift, an aura ring
                             and rising motes, and the gift's sound (k "bc" or "usd").
   BFBag.playBC() / playUSD()  the two gift sounds, made in code with Web Audio (no sound files): BizCash an airy rise into a
                             glassy chord with a crystal shimmer; USD a bill riffle, a register strike and a warm ring.
   BFBag.soundsOn() / setSounds(on)  the member's "Gift sounds" switch (kept on this device too).
   BFBag.received(since)   the owner's "Gift received" toast (GET /api/gifts/recent), called by scripts/bf-coin-sound.js's
                             existing 20-second poll when a new gift arrives.
   BFBag.still()           true with Reduce Motion, Save Data, a low battery or a slow device: the mist holds still and glows.
   Money: BizCash moves only through the routes that already exist, which the caller passes in (o.sendBizcash); USD goes
   straight from the visitor to the member's own wallet app. BizForce never handles it.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFBag) return;
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var ANGLES = ["front", "left", "right"];
  var PROVIDER_LOOK = { cashapp: ["$", "#00D632", "#05070F", "Cash App"], paypal: ["P", "#1c4fd8", "#fff", "PayPal"], stripe: ["S", "#635BFF", "#fff", "Card or Apple Pay"],
    zelle: ["Z", "#6D1ED4", "#fff", "Zelle"], venmo: ["V", "#3D95CE", "#fff", "Venmo"], kofi: ["K", "#FF5E5B", "#fff", "Ko-fi"], buymeacoffee: ["B", "#FFDD00", "#05070F", "Buy Me a Coffee"],
    patreon: ["P", "#F96854", "#fff", "Patreon"] };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function api(path, method, body) {
    var h = { "Content-Type": "application/json" }, t = token();
    if (t) h.Authorization = "Bearer " + t;
    return fetch(API + path, { method: method || "GET", headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; }); });
  }
  var reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var lowBattery = false;
  try { if (navigator.getBattery) navigator.getBattery().then(function (b) { function upd() { lowBattery = !b.charging && b.level < 0.2; paintStill(); } upd(); b.addEventListener("levelchange", upd); b.addEventListener("chargingchange", upd); }, function () {}); } catch (e) { /* none */ }
  function still() {
    var c = navigator.connection || {};
    return !!(reduced.matches || c.saveData === true || lowBattery || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 3) || (navigator.deviceMemory && navigator.deviceMemory < 2) || document.documentElement.classList.contains("bf-low-power"));
  }
  function paintStill() { var s = still(); Array.prototype.forEach.call(document.querySelectorAll(".bfbg-bag"), function (b) { b.classList.toggle("is-still", s); }); }
  if (reduced.addEventListener) reduced.addEventListener("change", paintStill);
  function paintPaused() { var p = document.visibilityState === "hidden" || !!sheet; Array.prototype.forEach.call(document.querySelectorAll(".bfbg-bag"), function (b) { b.classList.toggle("is-paused", p); }); }
  document.addEventListener("visibilitychange", paintPaused);

  function css() {
    if (document.getElementById("bfbg-css")) return;
    var s = document.createElement("style");
    s.id = "bfbg-css";
    s.textContent = [
      ".bfbg-bag{--s:62px;position:relative;display:grid;place-items:center;width:var(--s);height:var(--s);padding:0;border:0;background:none;cursor:pointer;isolation:isolate;-webkit-tap-highlight-color:transparent;touch-action:manipulation}",
      ".bfbg-bag:focus-visible{outline:2px solid var(--bf-accent-a, #22D3EE);outline-offset:4px;border-radius:50%}",   // the theme's accent (checkThemeSpectrums N1)
      ".bfbg-img{position:relative;z-index:2;width:86%;height:86%;object-fit:contain;pointer-events:none;filter:drop-shadow(0 3px 8px rgba(0,0,0,.55)) drop-shadow(0 0 6px rgba(34,211,238,.22))}",
      ".bfbg-mw{position:absolute;left:50%;top:52%;width:175%;height:175%;margin:-87.5% 0 0 -87.5%;pointer-events:none;z-index:1;animation:bfbg-breath 6s ease-in-out infinite}",
      ".bfbg-mw.b{animation-duration:7.5s;animation-direction:reverse}",
      ".bfbg-mist{position:absolute;inset:0;background:center/100% 100% no-repeat;mix-blend-mode:screen;will-change:transform}",
      ".bfbg-mist.m1{background-image:url(/assets/bf/bf-mist_a.webp);opacity:.9;animation:bfbg-rot 14s linear infinite}",
      ".bfbg-mist.m2{background-image:url(/assets/bf/bf-mist_b.webp);opacity:.75;animation:bfbg-rot 19s linear infinite reverse}",
      "@keyframes bfbg-rot{to{transform:rotate(360deg)}}@keyframes bfbg-breath{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}",
      /* Reduce Motion, Low Power or a slow device: the mist holds still and glows. Hidden page or open sheet: paused */
      ".bfbg-bag.is-still .bfbg-mw,.bfbg-bag.is-still .bfbg-mist{animation:none}",
      ".bfbg-bag.is-still::before{content:\"\";position:absolute;inset:6%;border-radius:50%;background:radial-gradient(circle,rgba(34,211,238,.32),rgba(124,92,255,.18) 55%,transparent 72%);z-index:0;pointer-events:none}",
      ".bfbg-bag.is-paused .bfbg-mw,.bfbg-bag.is-paused .bfbg-mist{animation-play-state:paused}",
      /* a gift: bounce, chroma split, mist surge with a hue shift, aura ring, rising motes */
      ".bfbg-bag.is-recv .bfbg-img{animation:bfbg-bounce 1s cubic-bezier(.3,1.5,.5,1),bfbg-chroma 1.4s ease-out}",
      "@keyframes bfbg-bounce{0%{transform:none}14%{transform:translateY(3px) scale(1.07,.92)}38%{transform:translateY(-22%) scale(.96,1.06) rotate(-6deg)}58%{transform:translateY(-22%) rotate(5deg)}78%{transform:translateY(0) scale(1.04,.96)}100%{transform:none}}",
      "@keyframes bfbg-chroma{0%{filter:drop-shadow(0 3px 8px rgba(0,0,0,.55))}20%{filter:drop-shadow(-3px 0 0 rgba(34,211,238,.75)) drop-shadow(3px 0 0 rgba(124,92,255,.75)) drop-shadow(0 0 14px var(--glow,#22D3EE))}55%{filter:drop-shadow(2px 0 0 rgba(34,211,238,.5)) drop-shadow(-2px 0 0 rgba(124,92,255,.5)) drop-shadow(0 0 18px var(--glow,#22D3EE))}100%{filter:drop-shadow(0 3px 8px rgba(0,0,0,.55)) drop-shadow(0 0 6px rgba(34,211,238,.22))}}",
      ".bfbg-bag.is-recv .bfbg-mw{animation:bfbg-surge 1.8s ease-out}",
      "@keyframes bfbg-surge{0%{transform:scale(1);filter:hue-rotate(0)}25%{transform:scale(1.4);filter:hue-rotate(70deg) saturate(1.6) brightness(1.5)}60%{transform:scale(1.25);filter:hue-rotate(-40deg) saturate(1.3) brightness(1.2)}100%{transform:scale(1);filter:hue-rotate(0)}}",
      ".bfbg-aura{position:absolute;left:50%;top:50%;width:100%;height:100%;margin:-50% 0 0 -50%;border-radius:50%;pointer-events:none;z-index:0;opacity:0;background:conic-gradient(from 0deg,#22D3EE,#4F7BFF,#7C5CFF,#C87CFF,#22D3EE);-webkit-mask:radial-gradient(circle,transparent 58%,#000 62%,transparent 72%);mask:radial-gradient(circle,transparent 58%,#000 62%,transparent 72%);animation:bfbg-aura 1.3s ease-out forwards}",
      ".bfbg-aura.usd{background:conic-gradient(from 0deg,#F7D88A,#E08A4C,#7C5CFF,#22D3EE,#F7D88A)}",
      "@keyframes bfbg-aura{0%{opacity:.9;transform:scale(.7) rotate(0)}100%{opacity:0;transform:scale(2.3) rotate(120deg)}}",
      ".bfbg-mote{position:fixed;width:6px;height:6px;margin:-3px;border-radius:50%;pointer-events:none;z-index:2147482300;animation:bfbg-mote 1.6s ease-out forwards}",
      "@keyframes bfbg-mote{0%{opacity:0;transform:translate(0,0) scale(.5)}15%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(1.2)}}",
      "@media (prefers-reduced-motion: reduce){.bfbg-bag.is-recv .bfbg-img{animation:bfbg-chroma 1.4s ease-out}.bfbg-bag.is-recv .bfbg-mw{animation:none}.bfbg-mote{display:none}}",
      /* the give sheet */
      ".bfbg-scrim{position:fixed;inset:0;z-index:2147482150;background:rgba(2,3,10,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}",
      ".bfbg-sheet{position:fixed;left:50%;bottom:0;z-index:2147482160;width:min(520px,100%);max-height:86vh;overflow-y:auto;transform:translateX(-50%);border-radius:24px 24px 0 0;border-top:1px solid rgba(34,211,238,.35);background:#0B0F22;padding:10px 16px calc(22px + env(safe-area-inset-bottom,0px));color:#F2F4FA;font:500 15px/1.45 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;box-shadow:0 -18px 50px rgba(0,0,0,.5)}",
      /* FIX2 2026-12-29: from a desktop post card (o.win): a centred window, as the feed's other desktop windows are. BEFORE: none; a sheet from the bottom */
      "@media (min-width:761px){.bfbg-sheet.is-win{box-sizing:border-box;bottom:auto;top:50%;transform:translate(-50%,-50%);width:min(480px,calc(100vw - 32px));max-height:calc(100dvh - 32px);border-radius:22px;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.35);padding:16px 18px 20px}.bfbg-sheet.is-win .bfbg-grab{display:none}}",
      ".bfbg-grab{width:40px;height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin:0 auto 10px}",
      ".bfbg-shh{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.bfbg-shh b{font:900 18px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfbg-tag{display:inline-block;margin-left:8px;padding:1px 7px;border-radius:6px;border:1px solid rgba(242,196,107,.55);color:#F2C46B;font:800 10px/1.6 system-ui,sans-serif;letter-spacing:.1em;vertical-align:3px}",
      ".bfbg-x{flex:none;width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#fff;display:grid;place-items:center;cursor:pointer}",
      ".bfbg-x svg{width:16px;height:16px;stroke:currentColor;stroke-width:2;fill:none}",
      ".bfbg-wt{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);margin-bottom:12px}",
      ".bfbg-wt button{min-height:40px;border-radius:11px;border:0;background:transparent;color:#8A93AD;font:800 14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
      ".bfbg-wt button[aria-selected=true]{background:linear-gradient(90deg,#22D3EE,#7C5CFF);color:#05070F}",
      ".bfbg-amts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px}",
      ".bfbg-amts button{min-height:46px;border-radius:13px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#F2F4FA;font:800 15px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
      ".bfbg-amts button[aria-pressed=true]{border-color:#F2C46B;color:#F2C46B;background:rgba(242,196,107,.08)}",
      ".bfbg-fld{width:100%;height:46px;border-radius:13px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:0 14px;color:#F2F4FA;font:500 16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;outline:none}",
      ".bfbg-fld:focus{border-color:rgba(34,211,238,.6)}",
      ".bfbg-gold{display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;border-radius:15px;border:0;background:linear-gradient(90deg,#F2C46B,#E08A4C);color:#1a1204;font:900 15px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;margin-top:10px;cursor:pointer;text-decoration:none}",
      ".bfbg-gold:disabled{opacity:.55;cursor:default}",
      ".bfbg-pay{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:50px;border-radius:15px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:0 14px;margin-bottom:8px;color:#F2F4FA;font:800 14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-decoration:none;cursor:pointer;text-align:left}",
      ".bfbg-pay .bfbg-ic{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:8px;margin-right:10px;font:900 12px system-ui,sans-serif;flex:none}",
      ".bfbg-pay>span{display:flex;align-items:center}.bfbg-pay small{margin-left:6px;font:600 11px system-ui,sans-serif;color:#8A93AD}",
      ".bfbg-pay svg{width:16px;height:16px;stroke:#22D3EE;fill:none;stroke-width:2;flex:none}",
      ".bfbg-zbox{margin:-2px 0 8px;padding:12px;border-radius:14px;border:1px solid rgba(109,30,212,.5);background:rgba(109,30,212,.08);font-size:13px;color:#C9D1E6}",
      ".bfbg-pill{display:flex;align-items:center;gap:8px;min-height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.2);padding:0 6px 0 14px;font:600 13px system-ui,sans-serif;color:#cfe9ff;margin:6px 0}",
      ".bfbg-pill span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".bfbg-ib{flex:none;width:36px;height:36px;border-radius:11px;border:1px solid rgba(255,255,255,.1);background:#121733;display:grid;place-items:center;cursor:pointer;color:#cfe9ff}",
      ".bfbg-ib svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8}",
      ".bfbg-ask{margin-top:8px;padding:12px;border-radius:14px;border:1px solid rgba(242,196,107,.4);background:rgba(242,196,107,.06)}",
      ".bfbg-ask b{font:800 14px system-ui,sans-serif}.bfbg-row{display:flex;gap:8px;align-items:center}",
      ".bfbg-note{font-size:12px;color:#8A93AD;margin:8px 0 0}",
      ".bfbg-msg{margin:8px 0 0;font-size:13.5px;min-height:18px}.bfbg-msg.bad{color:#FF8FA3}",
      ".bfbg-done{text-align:center;padding:14px 0 4px}.bfbg-done b{display:block;font:900 18px system-ui,sans-serif;margin-top:6px}",
      ".bfbg-save{display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;border-radius:14px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070F;font:800 15px system-ui,sans-serif;margin-top:10px;cursor:pointer;text-decoration:none}",
      /* the toast */
      ".bfbg-toast{position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top,0px));z-index:2147482400;display:flex;align-items:center;gap:12px;width:min(420px,calc(100% - 24px));padding:12px 14px;border-radius:18px;background:rgba(14,19,42,.96);border:1px solid rgba(34,211,238,.4);box-shadow:0 12px 30px rgba(0,0,0,.5);color:#F2F4FA;font:500 13px/1.35 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;transform:translate(-50%,-160%);transition:transform .35s cubic-bezier(.2,.9,.2,1.2);cursor:pointer}",
      ".bfbg-toast.is-on{transform:translate(-50%,0)}.bfbg-toast.usd{border-color:rgba(242,196,107,.5)}",
      ".bfbg-ti{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font:900 15px system-ui,sans-serif;color:#05070F;background:linear-gradient(135deg,#22D3EE,#7C5CFF)}",
      ".bfbg-toast.usd .bfbg-ti{background:linear-gradient(135deg,#F7D88A,#E08A4C)}",
      ".bfbg-toast b{display:block;font:800 14px/1.3 system-ui,sans-serif}.bfbg-toast span{color:#8A93AD}",
      "@media (prefers-reduced-motion: reduce){.bfbg-toast{transition:none}}"
    ].join("");
    document.head.appendChild(s);
  }

  /* ── the bag ── */
  function randomAngle() { return ANGLES[Math.floor(Math.random() * 3)]; }
  function bag(o) {
    css();
    o = o || {};
    var size = Number(o.size) || 62, angle = ANGLES.indexOf(o.angle) !== -1 ? o.angle : randomAngle();
    var b = document.createElement("button");
    b.type = "button"; b.className = "bfbg-bag" + (still() ? " is-still" : "");
    b.style.setProperty("--s", size + "px");
    b.setAttribute("aria-label", o.label || "Donation bag");
    b.setAttribute("data-angle", angle);
    if (o.own) b.setAttribute("data-bfbg-own", "1");
    b.innerHTML = '<span class="bfbg-mw"><span class="bfbg-mist m1"></span></span><span class="bfbg-mw b"><span class="bfbg-mist m2"></span></span>' +
      '<img class="bfbg-img" alt="" draggable="false" src="/assets/bf/bf-bag_' + angle + "_" + (size > 96 ? 512 : 192) + '.webp">';
    if (o.onTap) b.addEventListener("click", function (e) { o.onTap(e, b); });
    if (document.visibilityState === "hidden") b.classList.add("is-paused");
    return b;
  }

  /* ── the sounds (Web Audio, made in code; spec-04's final pair) ── */
  var AC = null, RV = null;
  function ac() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { AC = AC || new C(); if (AC.state === "suspended" && AC.resume) AC.resume(); } catch (e) { return null; }
    return AC;
  }
  function soundsOn() { try { return localStorage.getItem("bf_gift_sounds") !== "0"; } catch (e) { return true; } }
  function setSounds(on) { try { localStorage.setItem("bf_gift_sounds", on ? "1" : "0"); } catch (e) { /* this page only */ } }
  function verb(c) {
    if (RV) return RV;
    var L = c.sampleRate * 2.6, b = c.createBuffer(2, L, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch); for (var i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2); }
    RV = c.createConvolver(); RV.buffer = b; var g = c.createGain(); g.gain.value = 0.55; RV.connect(g); g.connect(c.destination);
    return RV;
  }
  function bus(c) { var dry = c.createGain(); dry.gain.value = 0.8; dry.connect(c.destination); var w = c.createGain(); w.gain.value = 0.5; w.connect(verb(c)); var m = c.createGain(); m.connect(dry); m.connect(w); return m; }
  function fm(c, out, f, t, d, g, ratio, idx, pan) {
    var car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), v = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    car.frequency.value = f; mod.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * idx, t); mg.gain.exponentialRampToValueAtTime(f * 0.01, t + d * 0.6);
    mod.connect(mg); mg.connect(car.frequency);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    car.connect(v);
    if (p) { p.pan.value = pan || 0; v.connect(p); p.connect(out); } else v.connect(out);
    car.start(t); mod.start(t); car.stop(t + d + 0.1); mod.stop(t + d + 0.1);
  }
  function noise(c, out, t, d, f0, f1, q, g) {
    var L = Math.max(1, Math.floor(c.sampleRate * d)), b = c.createBuffer(1, L, c.sampleRate), x = b.getChannelData(0);
    for (var i = 0; i < L; i++) x[i] = Math.random() * 2 - 1;
    var s = c.createBufferSource(), bp = c.createBiquadFilter(), v = c.createGain();
    s.buffer = b; bp.type = "bandpass"; bp.Q.value = q; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + d);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + d * 0.3); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(bp); bp.connect(v); v.connect(out); s.start(t);
  }
  function sub(c, out, t, f, d, g) {
    var o = c.createOscillator(), v = c.createGain();
    o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(v); v.connect(out); o.start(t); o.stop(t + d + 0.05);
  }
  var played = { bc: 0, usd: 0 };
  function playBC() {
    if (!soundsOn()) return false;
    var c = ac(); if (!c) return false;
    var t = c.currentTime + 0.02, o = bus(c);
    noise(c, o, t, 0.45, 900, 7000, 1.2, 0.18); sub(c, o, t + 0.38, 55, 1.1, 0.35);
    [659.3, 987.8, 1244.5, 1661.2].forEach(function (f, i) { fm(c, o, f, t + 0.4 + i * 0.012, 2.4, 0.09, 3.5, 1.2, [-0.4, 0.4, -0.2, 0.2][i]); });
    [2637, 3136, 3520, 3951, 4699].forEach(function (f, i) { fm(c, o, f, t + 0.46 + i * 0.05, 0.5, 0.035, 2, 0.6, i % 2 ? 0.6 : -0.6); });
    played.bc++;
    return true;
  }
  function playUSD() {
    if (!soundsOn()) return false;
    var c = ac(); if (!c) return false;
    var t = c.currentTime + 0.02, o = bus(c);
    for (var i = 0; i < 7; i++) noise(c, o, t + i * 0.028, 0.035, 3200 + i * 120, 2600, 2.5, 0.32);
    sub(c, o, t + 0.24, 70, 0.5, 0.5); noise(c, o, t + 0.24, 0.06, 1800, 900, 3, 0.35);
    fm(c, o, 880, t + 0.27, 1.6, 0.14, 1.41, 2.4, -0.15); fm(c, o, 1318.5, t + 0.36, 1.9, 0.12, 1.41, 2.2, 0.15); fm(c, o, 2637, t + 0.36, 0.6, 0.03, 2, 0.8, 0.3);
    played.usd++;
    return true;
  }

  /* ── the gift effect ── */
  function celebrate(btn, kind, opts) {
    css();
    kind = kind === "usd" ? "usd" : "bc";
    if (btn && btn.classList) {
      btn.classList.remove("is-recv"); void btn.offsetWidth;
      btn.style.setProperty("--glow", kind === "bc" ? "rgba(34,211,238,.6)" : "rgba(242,196,107,.6)");
      btn.classList.add("is-recv");
      setTimeout(function () { btn.classList.remove("is-recv"); }, 1900);
      var au = document.createElement("span"); au.className = "bfbg-aura" + (kind === "usd" ? " usd" : ""); btn.appendChild(au); setTimeout(function () { au.remove(); }, 1400);
      if (!reduced.matches && btn.getBoundingClientRect) {
        var r = btn.getBoundingClientRect(), k = r.width / 62, cols = kind === "bc" ? ["#22D3EE", "#4F7BFF", "#7C5CFF", "#C87CFF"] : ["#F7D88A", "#F2C46B", "#E08A4C", "#22D3EE"];
        for (var i = 0; i < 12; i++) {
          var e = document.createElement("i"), col = cols[i % 4];
          e.className = "bfbg-mote"; e.style.background = col; e.style.boxShadow = "0 0 8px " + col;
          e.style.left = (r.left + r.width / 2 + (Math.random() - 0.5) * r.width * 0.5) + "px"; e.style.top = (r.top + r.height / 2 + (Math.random() - 0.5) * r.height * 0.3) + "px";
          e.style.setProperty("--x", ((Math.random() - 0.5) * 40 * k) + "px"); e.style.setProperty("--y", (-(30 + Math.random() * 50) * k) + "px");
          e.style.animationDelay = (0.2 + Math.random() * 0.4) + "s";
          document.body.appendChild(e);
          (function (n) { setTimeout(function () { n.remove(); }, 2300); })(e);
        }
      }
    }
    if (!(opts && opts.silent)) { if (kind === "bc") playBC(); else playUSD(); }
  }

  /* ── the give sheet ── */
  var sheet = null, scrim = null, sheetFrom = null, sheetOpts = null;
  function closeSheet(fromPop) {
    if (!sheet) return;
    sheet.remove(); scrim.remove(); sheet = null; scrim = null;
    document.removeEventListener("keydown", onKey, true);
    paintPaused();
    if (sheetOpts && sheetOpts.onClose) { try { sheetOpts.onClose(); } catch (e) { /* the caller's */ } }
    sheetOpts = null;
    if (fromPop !== true && history.state && history.state.bfbgSheet) { try { history.back(); } catch (e) { /* none */ } }
    if (sheetFrom && sheetFrom.focus) { try { sheetFrom.focus(); } catch (e) { /* gone */ } }
  }
  function onKey(e) { if (e.key === "Escape" && sheet) { e.preventDefault(); e.stopPropagation(); closeSheet(); } }
  window.addEventListener("popstate", function () { if (sheet) closeSheet(true); });
  function payIcon(p) { var l = PROVIDER_LOOK[p] || ["$", "#22D3EE", "#05070F", p]; return '<span class="bfbg-ic" style="background:' + l[1] + ";color:" + l[2] + '">' + esc(l[0]) + "</span>"; }
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>', CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
  /* o: { name, links, acceptBizcash, usdOnly, amounts, anyNote, sendBizcash(amount) -> Promise<{ok, body}>, recipientId, context,
          refId, doneLabel, onGift(kind, amount), bagEl, liveBag }
     BAG 2026-12-28: liveBag: the support bag on a Live: real USD only (no BizCash, no switch), Card or Apple Pay greyed until Stripe is
     connected, a line instead of rows when the host has no wallet, and the sheet in front of the Live. BEFORE: no such option. */
  function openSheet(o) {
    css();
    closeSheet(true);
    o = o || {};
    sheetOpts = o;
    var name = o.name || "this member", links = (o.links || []).filter(function (l) { return l && (l.url ? /^https:\/\//.test(l.url) : l.provider === "zelle"); });
    var canBC = !o.usdOnly && !o.liveBag /* BAG 2026-12-28: BEFORE: without liveBag */ && o.acceptBizcash !== false && typeof o.sendBizcash === "function", canUSD = links.length > 0;
    if (!canBC && !canUSD && !o.liveBag) return null;   // BAG 2026-12-28: BEFORE: without liveBag
    var amounts = o.amounts || [5, 10, 25, 50], amt = amounts[1] || amounts[0], tab = canBC ? "bc" : "usd", lastProvider = null, signedIn = !!token();
    sheetFrom = document.activeElement;
    scrim = document.createElement("div"); scrim.className = "bfbg-scrim"; scrim.id = "bfbgScrim";
    sheet = document.createElement("div"); sheet.className = "bfbg-sheet" + (o.win ? " is-win" : ""); sheet.id = "bfbgSheet";
    if (o.liveBag) { scrim.style.zIndex = "2147483230"; sheet.style.zIndex = "2147483240"; }   // BAG 2026-12-28: in front of the Live screen (2147483200). BEFORE: the sheet's own layer, behind it
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Support " + name);
    var head = '<div class="bfbg-grab" aria-hidden="true"></div><div class="bfbg-shh"><b>Support ' + esc(name) + (o.usdOnly ? '<span class="bfbg-tag">USD</span>' : "") + '</b><button type="button" class="bfbg-x" id="bfbgX" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
    var usdLine = o.usdOnly ? '<p class="bfbg-note" style="margin:0 0 12px">Send real money straight to ' + esc(name) + ". To tip BizCash on this post, use the coin.</p>" : "";
    var tabs = canBC && canUSD ? '<div class="bfbg-wt" role="tablist" aria-label="How to give"><button type="button" role="tab" id="bfbgTabBC" data-w="bc">BizCash</button><button type="button" role="tab" id="bfbgTabUSD" data-w="usd">USD</button></div>' : "";
    var bc = canBC ? '<div id="bfbgBC" role="tabpanel"><div class="bfbg-amts" role="group" aria-label="Amount">' + amounts.map(function (a) { return '<button type="button" data-amt="' + a + '">' + a.toLocaleString("en-US") + "</button>"; }).join("") + "</div>" +
      '<input class="bfbg-fld" id="bfbgOther" inputmode="numeric" autocomplete="off" placeholder="Any amount" aria-label="Any amount of BizCash">' +
      (signedIn ? '<button type="button" class="bfbg-gold" id="bfbgSendBC"></button>' : '<a class="bfbg-gold" id="bfbgSignIn" href="/app.html">Sign in to give BizCash</a>') +
      '<p class="bfbg-msg" id="bfbgBCMsg" role="status"></p><p class="bfbg-note" style="text-align:center">' + esc(o.anyNote || "Members only. BizCash is an in-app credit for BizForce only.") + "</p></div>" : "";
    var usd = canUSD ? '<div id="bfbgUSD" role="tabpanel"' + (tab === "usd" ? "" : " hidden") + ">" + links.map(function (l, i) {
      var look = PROVIDER_LOOK[l.provider] || [null, null, null, l.label];
      if (l.provider === "zelle") {
        return '<button type="button" class="bfbg-pay" id="bfbgZelle" data-prov="zelle" aria-expanded="false" aria-controls="bfbgZBox"><span>' + payIcon("zelle") + "Zelle</span>" + CHEV + "</button>" +
          '<div class="bfbg-zbox" id="bfbgZBox" hidden><div>Send with Zelle to</div><div class="bfbg-pill"><span id="bfbgZHandle">' + esc(l.handle) + '</span><button type="button" class="bfbg-ib" id="bfbgZCopy" aria-label="Copy">' + COPY + "</button></div>" +
          '<div>Name on Zelle: <b id="bfbgZName">' + esc(l.name || "") + "</b>. Open your bank's app, choose Zelle, and paste this. Zelle payments can't be cancelled, so check the name before you send.</div><p class=\"bfbg-msg\" id=\"bfbgZMsg\" role=\"status\"></p></div>";
      }
      return '<a class="bfbg-pay" data-prov="' + esc(l.provider) + '" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer"><span>' + payIcon(l.provider) + esc(look[3] || l.label) + (l.provider === "stripe" ? "<small>Stripe</small>" : "") + "</span>" + ARROW + "</a>";
    }).join("") +
      ((o.liveBag || o.win /* FIX2 2026-12-29: BEFORE: liveBag only */) && !links.some(function (l) { return l.provider === "stripe"; }) ? '<button type="button" class="bfbg-pay" id="bfbgCard" disabled style="opacity:.45;cursor:default"><span>' + payIcon("stripe") + '<span>Card or Apple Pay</span><small>once Stripe is connected</small></span>' + ARROW + "</button>" : "") +   // BAG 2026-12-28: BEFORE: no such row
      (signedIn ? '<div class="bfbg-ask" id="bfbgAsk" hidden><b>Did you send it?</b><p class="bfbg-note" style="margin:2px 0 8px">Tell ' + esc(name) + ' so they know it is coming.</p><div class="bfbg-row"><input class="bfbg-fld" id="bfbgUsdAmt" inputmode="decimal" autocomplete="off" placeholder="$ amount" aria-label="Amount in US dollars" style="flex:1"><button type="button" class="bfbg-gold" id="bfbgISent" style="width:118px;margin:0">I sent it</button></div><p class="bfbg-msg" id="bfbgAskMsg" role="status"></p></div>' : "") +
      '<p class="bfbg-note">Opens the provider. The payment goes straight to ' + esc(name) + "; BizForce never holds it.</p></div>" :
      o.liveBag ? '<div id="bfbgUSD" role="tabpanel"><p class="bfbg-note" id="bfbgNone">' + esc(name) + " hasn't set up USD support yet</p></div>" : "";   // BAG 2026-12-28: BEFORE: nothing
    sheet.innerHTML = head + '<div id="bfbgGive">' + usdLine + tabs + bc + usd + "</div>" +
      '<div id="bfbgThx" class="bfbg-done" hidden><svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="#22D3EE" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12l3.5 3.5L17 9"/></svg><b id="bfbgThxT">Sent. Thank you.</b><p class="bfbg-note" id="bfbgThxS"></p><button type="button" class="bfbg-save" id="bfbgThxDone">' + esc(o.doneLabel || "Done") + "</button></div>";
    document.body.appendChild(scrim); document.body.appendChild(sheet);
    paintPaused();
    try { history.pushState({ bfbgSheet: true }, ""); } catch (e) { /* none */ }
    document.addEventListener("keydown", onKey, true);
    var $ = function (id) { return sheet.querySelector("#" + id); };
    scrim.addEventListener("click", function () { closeSheet(); });
    $("bfbgX").addEventListener("click", function () { closeSheet(); });
    $("bfbgThxDone").addEventListener("click", function () { closeSheet(); });
    function setTab(t) {
      tab = t;
      if ($("bfbgTabBC")) { $("bfbgTabBC").setAttribute("aria-selected", String(t === "bc")); $("bfbgTabUSD").setAttribute("aria-selected", String(t === "usd")); }
      if ($("bfbgBC")) $("bfbgBC").hidden = t !== "bc";
      if ($("bfbgUSD")) $("bfbgUSD").hidden = t !== "usd";
    }
    if ($("bfbgTabBC")) {
      [$("bfbgTabBC"), $("bfbgTabUSD")].forEach(function (b) {
        b.addEventListener("click", function () { setTab(b.getAttribute("data-w")); });
        b.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); var n = tab === "bc" ? "usd" : "bc"; setTab(n); $(n === "bc" ? "bfbgTabBC" : "bfbgTabUSD").focus(); } });
      });
    }
    setTab(tab);
    function label() { var s = $("bfbgSendBC"); if (s) { s.textContent = amt ? "Send " + amt.toLocaleString("en-US") + " BizCash" : "Choose an amount"; s.disabled = !amt; } }
    function pressAmt() { Array.prototype.forEach.call(sheet.querySelectorAll("[data-amt]"), function (b) { b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-amt")) === amt && !$("bfbgOther").value)); }); }
    if (canBC) {
      Array.prototype.forEach.call(sheet.querySelectorAll("[data-amt]"), function (b) { b.addEventListener("click", function () { amt = Number(b.getAttribute("data-amt")); $("bfbgOther").value = ""; pressAmt(); label(); }); });
      $("bfbgOther").addEventListener("input", function () { var v = parseInt(this.value.replace(/\D/g, ""), 10) || 0; this.value = v ? String(v) : ""; amt = v || amounts[1] || amounts[0]; if (!v) this.value = ""; pressAmt(); label(); });
      pressAmt(); label();
      if ($("bfbgSignIn")) $("bfbgSignIn").addEventListener("click", function () { try { localStorage.setItem("bf_return_to", location.href); } catch (e) { /* none */ } });
      if ($("bfbgSendBC")) $("bfbgSendBC").addEventListener("click", function () {
        var send = amt, btn = this, msg = $("bfbgBCMsg");
        if (!Number.isInteger(send) || send < 1) { msg.className = "bfbg-msg bad"; msg.textContent = "Choose an amount of 1 BizCash or more."; return; }
        btn.disabled = true; msg.className = "bfbg-msg"; msg.textContent = "Sending...";
        Promise.resolve(o.sendBizcash(send)).then(function (r) {
          if (!sheet) return;
          if (!r || !r.ok) { btn.disabled = false; msg.className = "bfbg-msg bad"; msg.textContent = (r && r.body && r.body.error) || "Your gift could not be sent. Nothing was sent."; return; }
          thanks("Sent. Thank you.", name + " will see your gift in their wallet.");
          celebrate(o.bagEl, "bc");
          if (o.onGift) o.onGift("bc", send);
        }, function () { if (!sheet) return; btn.disabled = false; msg.className = "bfbg-msg bad"; msg.textContent = "BizForce could not be reached just now. Nothing was sent."; });
      });
    }
    function showAsk(p) { lastProvider = p; var a = $("bfbgAsk"); if (a) { a.hidden = false; } }
    Array.prototype.forEach.call(sheet.querySelectorAll("a[data-prov]"), function (a) { a.addEventListener("click", function () { showAsk(a.getAttribute("data-prov")); }); });
    var z = $("bfbgZelle");
    if (z) {
      z.addEventListener("click", function () { var bx = $("bfbgZBox"); bx.hidden = !bx.hidden; z.setAttribute("aria-expanded", String(!bx.hidden)); if (!bx.hidden) showAsk("zelle"); });
      $("bfbgZCopy").addEventListener("click", function () {
        var t = $("bfbgZHandle").textContent, m = $("bfbgZMsg");
        var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject(new Error("none"));
        p.then(function () { m.textContent = "Copied"; }, function () { m.textContent = "Copy this: " + t; });
      });
    }
    if ($("bfbgISent")) $("bfbgISent").addEventListener("click", function () {
      var raw = $("bfbgUsdAmt").value.replace(/[^\d.]/g, ""), msg = $("bfbgAskMsg"), btn = this;
      if (!/^\d{1,5}(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) { msg.className = "bfbg-msg bad"; msg.textContent = "Type the amount you sent, like 20 or 12.50."; return; }
      if (!o.recipientId) { msg.className = "bfbg-msg bad"; msg.textContent = "This is not available just now."; return; }
      btn.disabled = true; msg.className = "bfbg-msg"; msg.textContent = "Telling " + name + "...";
      // SNH 2026-12-25: on a Live whose host confirms USD gifts, "I sent it" waits for the host (POST /api/live/:id/usd-claims). BEFORE: always the report below
      (o.usdClaim ? api("/api/live/" + encodeURIComponent(o.usdClaim) + "/usd-claims", "POST", { provider: lastProvider, amount: raw }) :
      api("/api/gifts/report", "POST", { to: o.recipientId, provider: lastProvider, amount: raw, context: o.context || "profile", ref_id: o.refId || null })).then(function (r) {
        if (!sheet) return;
        btn.disabled = false;
        if (!r.ok) { msg.className = "bfbg-msg bad"; msg.textContent = (r.body && r.body.error) || "This is not available just now. Try again in a little while."; return; }
        if (o.usdClaim) { thanks("Thank you.", name + " will check and confirm it. It shows in the chat once they do."); return; }   // SNH 2026-12-25: BEFORE: the line below only
        thanks("Thank you.", name + " will see that you sent " + (r.body.amount || "$" + raw) + " through " + (r.body.provider || "their wallet") + ".");
        if (!o.liveBag) celebrate(o.bagEl, "usd");   // BAGF 2026-12-28: on a Live nothing is confirmed yet, so the bag does nothing. BEFORE: always
        if (o.onGift) o.onGift("usd", raw, r.body);
      }, function () { if (!sheet) return; btn.disabled = false; msg.className = "bfbg-msg bad"; msg.textContent = "BizForce could not be reached just now."; });
    });
    function thanks(t, s) { $("bfbgGive").hidden = true; $("bfbgThx").hidden = false; $("bfbgThxT").textContent = t; $("bfbgThxS").textContent = s; $("bfbgThxDone").focus(); }
    var first = $("bfbgTabBC") || $("bfbgSendBC") || sheet.querySelector(".bfbg-pay") || $("bfbgX");
    if (first) first.focus();
    return sheet;
  }

  /* ── the toast ── */
  var toastEl = null, toastQ = [], toastBusy = false, toastGo = null;
  /* a host who is live is never taken off their own Live by a tap on a notice */
  function hosting() { try { var s = window.BFLive && window.BFLive.state(); return !!(s && s.host && s.host.live); } catch (e) { return false; } }
  /* GIFT 2026-12-28: + go: the page a tap on the notice opens (the Gifts page, while the server has it on). BEFORE: toast(kind, title, sub); a tap only put the notice away. */
  function toast(kind, title, sub, go) {
    css();
    toastQ.push([kind, title, sub, go]);
    if (!toastBusy) nextToast();
  }
  function nextToast() {
    var t = toastQ.shift();
    if (!t) { toastBusy = false; return; }
    toastBusy = true;
    if (!toastEl) {
      toastEl = document.createElement("div"); toastEl.id = "bfbgToast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
      toastEl.addEventListener("click", function () { toastEl.classList.remove("is-on"); if (toastGo && !hosting()) window.location.href = toastGo; });
    }
    toastEl.className = "bfbg-toast" + (t[0] === "usd" ? " usd" : "");
    toastGo = t[3] || null; toastEl.style.cursor = toastGo ? "pointer" : "";
    toastEl.innerHTML = '<span class="bfbg-ti" aria-hidden="true">' + (t[0] === "usd" ? "$" : "B") + "</span><div><b></b><span></span></div>";
    toastEl.querySelector("b").textContent = t[1]; toastEl.querySelector("div span").textContent = t[2] || "";
    requestAnimationFrame(function () { toastEl.classList.add("is-on"); });
    setTimeout(function () { toastEl.classList.remove("is-on"); setTimeout(nextToast, 400); }, 4200);
  }
  /* New gifts since a time: one toast each (newest three), the owner's own bags on screen celebrate. A BizCash gift already plays
     the app's coin sparkle (scripts/bf-coin-sound.js), so its toast is silent; a USD report plays the USD sound. */
  function received(since) {
    if (!token()) return Promise.resolve([]);
    return api("/api/gifts/recent" + (since ? "?since=" + encodeURIComponent(since) : "")).then(function (r) {
      if (!r.ok || !r.body) return [];
      if (typeof r.body.sounds === "boolean") setSounds(r.body.sounds);
      var gifts = (r.body.gifts || []).slice(0, 3).reverse();
      gifts.forEach(function (g) { try { document.dispatchEvent(new CustomEvent("bf-gift", { detail: g })); } catch (e) { /* old browsers */ } });   // the Live's stats count USD reports
      gifts.forEach(function (g) {
        if (g.kind === "usd") toast("usd", g.text || "Someone says they sent you money.", "Gift received", r.body.page === true ? "/gifts.html" : null);
        else toast("bc", (g.name || "Someone") + " sent you " + (g.amount ? g.amount.toLocaleString("en-US") + " BizCash" : "BizCash"), "Added to your wallet");
      });
      if (gifts.length) {
        var kind = gifts[gifts.length - 1].kind === "usd" ? "usd" : "bc";
        Array.prototype.forEach.call(document.querySelectorAll("[data-bfbg-own]"), function (b) { celebrate(b, kind, { silent: true }); });
        if (kind === "usd") playUSD();
      }
      return gifts;
    }, function () { return []; });
  }

  window.BFBag = { css: css, payIcon: payIcon, /* GIFT 2026-12-28: the gift sheet's rows are these. BEFORE: not given out */ bag: bag, openSheet: openSheet, closeSheet: closeSheet, celebrate: celebrate, playBC: playBC, playUSD: playUSD, soundsOn: soundsOn, setSounds: setSounds,
    received: received, toast: toast, still: still, randomAngle: randomAngle, ANGLES: ANGLES, PROVIDER_LOOK: PROVIDER_LOOK, isOpen: function () { return !!sheet; },
    _state: function () { return { played: played, open: !!sheet, toasts: toastQ.length + (toastBusy ? 1 : 0) }; } };
})();
