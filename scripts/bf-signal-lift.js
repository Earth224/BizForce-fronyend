/* ══════════════════════════════════════════════════════════════════════════
   bf-signal-lift.js — Settings, Signal Lift (SL 2026-12-26, the approved
   spec-23). BEFORE: none.

   The member's switches: Signal Lift itself (off until they turn it on), the
   four parts, and the accounts lifted posts may be cross-posted to. Read when
   the section opens (GET /api/signal-lift) and saved one tap at a time (PUT,
   paid plans; lib/signalLift.js holds the rules). A save that fails puts the
   switch back and says so. A free account sees the section with the switches
   disabled. An account that is not connected shows Connect, which opens its
   card on the Social Agent's page.

   settings.html#signal-lift opens the section. Nothing is kept on the device.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var panel = document.getElementById("panel-signal-lift"), item = document.querySelector('.sidebar-item[data-target="signal-lift"]');
  var token = null;
  try { token = localStorage.getItem("bf_token"); } catch (e) { token = null; }
  if (!panel || !item || !token || window.BFSignalLift) return;
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var PLATFORMS = [["instagram", "Instagram", "igConnect"], ["tiktok", "TikTok", "ttConnect"], ["youtube", "YouTube", "ytConnect"], ["facebook", "Facebook", "fbConnect"], ["bluesky", "Bluesky", "bskyConnect"], ["mastodon", "Mastodon", "mastoConnect"]];
  var subs = document.getElementById("slSubs"), chips = document.getElementById("slChips"), msg = document.getElementById("slMsg");
  var switches = Array.prototype.slice.call(panel.querySelectorAll("[data-sl]"));
  var state = null, busy = false, toastEl = null;

  var css = document.createElement("style");
  css.id = "bf-signal-lift-style";
  css.textContent = [
    ".sl-paid{font-weight:800;font-size:10.5px;letter-spacing:.1em;padding:2px 7px;border-radius:8px;border:1px solid rgba(232,196,106,.5);color:#F2DC9A;margin-left:6px;vertical-align:2px;white-space:nowrap;display:inline-block;-webkit-text-fill-color:#F2DC9A}",
    ".sl-card{margin:10px 0;padding:14px;border-radius:16px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09)}",
    ".sl-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-top:1px solid rgba(255,255,255,.09)}",
    ".sl-row:first-of-type{border-top:0}",
    ".sl-copy{min-width:0}",
    ".sl-title{font-size:14.5px;color:#F2F4FA}",
    ".sl-small{display:block;font-size:13px;line-height:1.5;color:#8A93AD}",
    ".sl-privacy{margin:6px 4px 10px}",
    ".sl-sw{flex:none;width:50px;height:30px;min-height:30px;margin:0;padding:0;border-radius:15px;border:0;background:rgba(255,255,255,.14);position:relative;transition:background .2s;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".sl-sw::before{content:\"\";position:absolute;inset:-7px 0}",
    ".sl-sw::after{content:\"\";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:12px;background:#fff;transition:transform .2s}",
    ".sl-sw[aria-checked=true]{background:linear-gradient(90deg,var(--bf-accent-a, #22d3ee),#7C5CFF)}",
    ".sl-sw[aria-checked=true]::after{transform:translateX(20px)}",
    ".sl-sw:disabled{opacity:.35;cursor:not-allowed}",
    ".sl-sw:focus-visible,.sl-chip:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".sl-card.is-dis{opacity:.45}",
    ".sl-chips{display:flex;flex-wrap:wrap;align-items:center;gap:16px 6px;margin-top:8px}",
    ".sl-chip{position:relative;height:30px;min-height:30px;margin:0;padding:0 11px;border-radius:15px;border:1px solid rgba(255,255,255,.18);background:none;font-family:inherit;font-weight:700;font-size:12px;color:#8A93AD;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".sl-chip::before,.sl-chips .btn::before{content:\"\";position:absolute;inset:-8px 0}",
    ".sl-chips .btn{position:relative}",
    ".sl-chip[aria-pressed=true]{border-color:var(--bf-accent-a, #22d3ee);color:#F2F4FA;background:rgba(var(--bf-accent-a-rgb, 34,211,238),.1)}",
    ".sl-chip:disabled{cursor:not-allowed}",
    ".sl-toast{position:fixed;left:12px;right:12px;top:calc(104px + env(safe-area-inset-top, 0px));z-index:2147483260;max-width:420px;margin:0 auto;box-sizing:border-box;padding:12px 14px;border-radius:14px;color:#F2F4FA;font-size:13.5px;line-height:1.5;border:1.5px solid transparent;background:linear-gradient(#0b0d1a,#0b0d1a) padding-box,linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF) border-box;transform:translateY(-16px);opacity:0;transition:.25s}",
    ".sl-toast.is-on{transform:none;opacity:1}",
    "@media (prefers-reduced-motion:reduce){.sl-sw,.sl-sw::after,.sl-toast{transition:none}}"
  ].join("");
  document.head.appendChild(css);

  var reads = 0;
  function say(text, kind) { msg.textContent = text; msg.className = "msg" + (kind ? " " + kind : ""); }
  function call(method, body) {
    var headers = { "Authorization": "Bearer " + token };
    if (body) headers["Content-Type"] = "application/json";
    return fetch(API + "/api/signal-lift", { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d || {} }; }); });
  }
  function toast(title, text) {
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    var t = toastEl = document.createElement("div"), b = document.createElement("b");
    t.className = "sl-toast"; t.setAttribute("role", "status");
    b.textContent = title; t.appendChild(b); t.appendChild(document.createElement("br")); t.appendChild(document.createTextNode(text));
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("is-on"); }, 20);
    setTimeout(function () { t.classList.remove("is-on"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, 4200);
  }

  function drawChips(open) {
    chips.innerHTML = "";
    PLATFORMS.forEach(function (p) {
      var on = state.connected && state.connected[p[0]] === true, x = document.createElement(on ? "button" : "a");
      if (on) {
        x.type = "button"; x.className = "sl-chip"; x.textContent = p[1]; x.setAttribute("data-sl-platform", p[0]);
        x.setAttribute("aria-pressed", String((state.cross_platforms || []).indexOf(p[0]) !== -1));
        x.disabled = !open || state.cross !== true || busy;
        x.addEventListener("click", function () {
          var had = (state.cross_platforms || []).slice(), at = had.indexOf(p[0]);
          if (at === -1) had.push(p[0]); else had.splice(at, 1);
          save({ cross_platforms: had });
        });
      } else { x.className = "btn ts-small"; x.href = "/agents/social.html#" + p[2]; x.textContent = "Connect " + p[1]; }
      chips.appendChild(x);
    });
  }
  function draw() {
    var can = !!state && state.paid === true && state.ready === true, open = can && state.master === true;
    switches.forEach(function (b) {
      var k = b.getAttribute("data-sl");
      if (state) b.setAttribute("aria-checked", String(state[k] === true));
      b.disabled = busy || (k === "master" ? !can : !open);
    });
    subs.classList.toggle("is-dis", !open);
    if (state) drawChips(open);
  }
  function standing() {
    if (state.paid !== true) return say("Signal Lift is part of the paid plans.", "");
    if (state.ready !== true) return say("Signal Lift is not ready yet, so it cannot be turned on.", "");
    if (state.available !== true) return say("Your choices are saved. Lifting starts when BizForce switches Signal Lift on.", "");
    say("", "");
  }
  function save(patch) {
    if (busy || !state) return;
    var was = Object.assign({}, state);
    Object.assign(state, patch); busy = true; reads++; draw(); say("", "");
    call("PUT", patch).then(function (r) {
      busy = false;
      if (!r.ok || r.d.saved !== true) { state = was; draw(); say((typeof r.d.error === "string" && r.d.error) || "That did not save. Try again.", "err"); return; }
      state = r.d; draw(); standing();
      if (r.d.lifted > 0) toast(r.d.lifted === 1 ? "Your post was lifted." : r.d.lifted + " of your posts were lifted.", r.d.web !== true ? "It goes to the accounts you chose." : (r.d.lifted === 1 ? "Its public page is live" : "Their public pages are live") + (r.d.told > 0 ? " and Bing has been told." : "."));
    }).catch(function () { busy = false; state = was; draw(); say("That did not save. Check your connection.", "err"); });
  }
  switches.forEach(function (b) {
    b.addEventListener("click", function () { var p = {}, k = b.getAttribute("data-sl"); p[k] = !(state && state[k] === true); save(p); });
  });

  function load() {
    if (busy) return;
    var mine = ++reads;   // an answer older than a save or a newer read is left alone
    call("GET").then(function (r) {
      if (mine !== reads) return;
      if (!r.ok) throw new Error();
      state = r.d; draw(); standing();
    }).catch(function () { if (mine !== reads) return; state = null; draw(); say("Signal Lift could not be read just now. Open this section again to retry.", "err"); });
  }
  item.addEventListener("click", load);
  function byHash() { if (window.location.hash === "#signal-lift") item.click(); }
  window.addEventListener("hashchange", byHash);
  window.BFSignalLift = { load: load };
  byHash();
})();
