/* ════════════════════════════════════════════════════════════════════════
   bf-coin-sound.js — the BFC sounds (CT, Dec 10 2026; the owner's approved
   sounds A Sparkle, B Warp and C Bloom, coin-tip-effect.html).

   NAMED (Dec 10 2026, CT). BEFORE: none (a new file). scripts/bf-session.js
   loads it on every signed-in page it protects, the way it loads the bottom
   bar; a page that loads it itself is left alone.

   THE SOUNDS. /audio/bfc/bfc-sparkle.mp3, bfc-warp.mp3 and bfc-bloom.mp3,
   the approved mp3s unchanged (stereo, as the masters), each loaded once.
   Nothing plays before the person's first tap on the page (iOS allows audio
   only from a tap: the first pointerdown, touchend, click or key unlocks the
   three files there and then), and nothing plays while the page is hidden.
   window.BFCoinSound.play(name, why) answers whether it played.

   THE LIVE EFFECT (scripts/bf-live.js) plays A, B or C with its coin effect.

   "YOU RECEIVED BFC" (Part 2). Whenever the signed-in person receives BFC
   (a post tip, a live tip as the host, a support transfer, a donation to
   their campaign, a sale: every BFC credit that already makes a
   notification), sound A Sparkle plays once per new event while BizForce
   is open and visible. It rides the app's existing polling path: GET
   /api/inbox/counts (the Inbox badge's answer) also gives bfc_in, the
   newest of the person's own BFC-received notices ({ id, at, age_s }, or
   null); no new server push. Asked when the page opens, every 20 seconds
   while it is visible, and when it becomes visible again. The newest one
   heard is kept per person in localStorage (bf_bfc_heard:<id>), so one
   event plays once across tabs and pages; the first answer ever only sets
   that mark; an event older than 2 minutes when first seen is marked,
   unheard. Never for BFC the person sends: only notices addressed to them,
   of the received kinds, count. While a coin effect is playing on Live
   the sparkle waits for it to end.

   iPhone web apps cannot use a custom sound for a push notification that
   arrives while the app is closed: that sound is the phone's own.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFCoinSound) return;

  var SRC = { sparkle: "/audio/bfc/bfc-sparkle.mp3", warp: "/audio/bfc/bfc-warp.mp3", bloom: "/audio/bfc/bfc-bloom.mp3" };
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var POLL_MS = 20000, FRESH_S = 120;
  var S = { unlocked: false, els: {}, played: [], refused: [], polls: 0, timer: null, last: null };

  function audio(name) {
    if (!SRC[name]) return null;
    if (!S.els[name]) {
      var a = new window.Audio();
      a.preload = "auto"; a.src = SRC[name];
      try { a.load(); } catch (e) { /* loads on play */ }
      S.els[name] = a;
    }
    return S.els[name];
  }
  function preload() { Object.keys(SRC).forEach(audio); }

  /* the first tap: each file is started muted and stopped at once, inside the tap, which is what lets iOS play it later */
  function unlock() {
    if (S.unlocked) return;
    S.unlocked = true;
    ["pointerdown", "touchend", "click", "keydown"].forEach(function (t) { document.removeEventListener(t, unlock, true); });
    Object.keys(SRC).forEach(function (k) {
      var a = audio(k); if (!a) return;
      try {
        a.muted = true;
        var p = a.play();
        var done = function () { try { a.pause(); a.currentTime = 0; } catch (e) { /* not ready */ } a.muted = false; };
        if (p && typeof p.then === "function") p.then(done, function () { a.muted = false; }); else done();
      } catch (e) { a.muted = false; }
    });
  }
  ["pointerdown", "touchend", "click", "keydown"].forEach(function (t) { document.addEventListener(t, unlock, true); });

  function play(name, why) {
    var a = audio(name);
    if (!a) return false;
    if (!S.unlocked) { S.refused.push({ name: name, why: why, reason: "no tap yet", at: Date.now() }); return false; }
    if (document.visibilityState === "hidden") { S.refused.push({ name: name, why: why, reason: "hidden", at: Date.now() }); return false; }
    try {
      a.muted = false; a.currentTime = 0;
      var p = a.play(); if (p && typeof p.catch === "function") p.catch(function () { /* the phone refused */ });
    } catch (e) { return false; }
    S.played.push({ name: name, why: why, src: SRC[name], at: Date.now() });
    if (S.played.length > 100) S.played.shift();
    return true;
  }

  /* ── Part 2: the BFC-received sparkle ── */
  function token() { try { return window.localStorage.getItem("bf_token"); } catch (e) { return null; } }
  function me() { try { var u = JSON.parse(window.localStorage.getItem("bf_user") || "null"); return u && u.id ? String(u.id) : null; } catch (e) { return null; } }
  function markKey() { var id = me(); return id ? "bf_bfc_heard:" + id : null; }
  function readMark(k) { try { return JSON.parse(window.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function writeMark(k, v) { try { window.localStorage.setItem(k, JSON.stringify({ id: v.id, at: v.at })); } catch (e) { /* private mode: once per page */ } }
  function effectBusy() {
    var L = window.BFLive, s = L && typeof L.state === "function" ? L.state() : null;
    return !!(s && s.fx && (s.fx.playing || (s.fx.q && s.fx.q.length)));
  }
  function sparkleSoon(tries) {
    if (effectBusy() && tries > 0) { setTimeout(function () { sparkleSoon(tries - 1); }, 500); return; }
    play("sparkle", "bfc-received");
  }
  /* one answer of GET /api/inbox/counts: whether it is a new BFC-received event, and whether it played */
  function heard(bfcIn) {
    var k = markKey();
    if (!k || !bfcIn || typeof bfcIn.id !== "string") return "none";
    var mark = readMark(k);
    if (!mark) { writeMark(k, bfcIn); return "first"; }
    if (mark.id === bfcIn.id) return "same";
    if (Date.parse(bfcIn.at) <= Date.parse(mark.at)) return "older";
    writeMark(k, bfcIn);
    if (!(Number(bfcIn.age_s) <= FRESH_S)) return "stale";
    if (document.visibilityState === "hidden") return "hidden";
    sparkleSoon(12);
    return "new";
  }
  function poll() {
    if (document.visibilityState === "hidden" || !token() || typeof window.fetch !== "function") return;
    S.polls++;
    var api = (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK;
    window.fetch(api + "/api/inbox/counts", { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && "bfc_in" in d) S.last = heard(d.bfc_in);
        giftIn(d && d.gift_in);   // PIFX 2026-12-21: the "Gift received" toast rides this poll. BEFORE: bfc_in only
      })
      .catch(function () { /* the next poll asks again */ });
  }
  /* PIFX 2026-12-21: a new, fresh gift (gift_in, GET /api/inbox/counts) loads scripts/bf-bag.js once and lets it show the
     "Gift received" toast. The first answer ever only sets the mark, as bfc_in does. BEFORE: none */
  var giftMark = null;
  function giftIn(g) {
    if (!g || typeof g.id !== "string") return;
    var k = me() ? "bf_gift_seen:" + me() : null, mark = null;
    try { mark = k ? JSON.parse(window.localStorage.getItem(k) || "null") : giftMark; } catch (e) { mark = giftMark; }
    if (mark && mark.id === g.id) return;
    var since = mark && mark.at ? mark.at : null;
    giftMark = { id: g.id, at: g.at };
    try { if (k) window.localStorage.setItem(k, JSON.stringify(giftMark)); } catch (e) { /* once per page */ }
    if (!mark || !(Number(g.age_s) <= 300) || document.visibilityState === "hidden") return;
    function show() { if (window.BFBag && window.BFBag.received) window.BFBag.received(since); }
    if (window.BFBag) { show(); return; }
    var s = document.createElement("script"); s.src = "/scripts/bf-bag.js"; s.onload = show; document.head.appendChild(s);
  }
  function start() {
    // after the page's load event: a media element that is still fetching holds its page's load event, so three sounds preloaded any
    // earlier would keep every signed-in page "loading" for as long as they take (or for ever, if one stalls)
    if (document.readyState === "complete") preload(); else window.addEventListener("load", preload);
    poll();
    S.timer = setInterval(poll, POLL_MS);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") poll(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.BFCoinSound = { play: play, unlock: unlock, heard: heard, poll: poll, giftIn: giftIn, state: function () { return S; }, SRC: SRC, POLL_MS: POLL_MS, FRESH_S: FRESH_S };
})();
