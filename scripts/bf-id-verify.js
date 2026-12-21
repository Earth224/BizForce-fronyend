/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-id-verify.js — PID 2026-12-20: "Verify a BizForce ID", checking the number as it is typed. BEFORE: none.
   BFIdVerify.mount(input, messageEl): while typing, the shape and the check character are read here (the same rule as the
   server, lib/memberIds.js); a whole valid number is then looked up (GET /api/id/verify/:number, public and rate-limited)
   and the answer shown: an active or inactive member with their public name and handle, "No member holds this number", or
   "That is not a BizForce ID number". BFIdVerify.lookup(number) answers the server's reply.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", WEIGHTS = [1, 3, 5, 7, 9, 11, 13];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  /* What has been typed so far, shaped as BF-XXXX-XXXX: upper case, the dashes put in, letters outside the alphabet kept so
     they can be named. */
  function shape(raw) {
    var s = String(raw || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (s.indexOf("BF") === 0) s = s.slice(2);
    s = s.slice(0, 8);
    return "BF-" + s.slice(0, 4) + (s.length > 4 ? "-" + s.slice(4) : "");
  }
  function read(raw) {
    var s = shape(raw), body = s.replace(/^BF-/, "").replace("-", "");
    var bad = body.split("").filter(function (ch) { return ALPHABET.indexOf(ch) === -1; });
    if (bad.length) return { state: "bad", text: "BizForce IDs never use the letter " + bad[0] + ". Check that character." };
    if (body.length < 8) return { state: "typing", text: body.length ? "Keep typing: " + (8 - body.length) + " more." : "" };
    var sum = 0;
    for (var i = 0; i < 7; i++) sum += WEIGHTS[i] * ALPHABET.indexOf(body.charAt(i));
    if (ALPHABET.charAt(sum % 32) !== body.charAt(7)) return { state: "bad", text: "That is not a BizForce ID number. One character is probably mistyped." };
    return { state: "whole", number: s };
  }
  function lookup(number) {
    return fetch(API + "/api/id/verify/" + encodeURIComponent(number)).then(function (r) { return r.json(); });
  }
  function since(iso) { var d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleDateString(undefined, { month: "long", year: "numeric" }) : ""; }
  function answerHtml(a) {
    if (!a || a.status === "unavailable") return { cls: "bad", html: "Checking is not available just now. Try again in a little while." };
    if (a.status === "invalid") return { cls: "bad", html: "That is not a BizForce ID number." };
    if (a.status === "none") return { cls: "bad", html: "No member holds " + esc(a.number) + "." };
    var h = a.holder || {}, who = esc(h.name || (h.handle ? "@" + h.handle : "A member"));
    var link = h.handle ? ' <a href="/@' + encodeURIComponent(h.handle) + '">Open profile</a>' : "";
    return a.status === "active"
      ? { cls: "ok", html: who + (h.handle ? " (@" + esc(h.handle) + ")" : "") + " is an active BizForce member" + (h.member_since ? ", a member since " + esc(since(h.member_since)) : "") + "." + link }
      : { cls: "bad", html: who + (h.handle ? " (@" + esc(h.handle) + ")" : "") + " holds this number, but their membership is not active." + link };
  }
  function mount(input, msg) {
    if (!input || !msg) return;
    var last = "", timer = null;
    input.addEventListener("input", function () {
      var body = input.value.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^BF/, "");
      var s = body ? shape(input.value) : "";
      if (input.value !== s) { input.value = s; try { input.setSelectionRange(s.length, s.length); } catch (e) { /* none */ } }
      var r = read(input.value);
      clearTimeout(timer);
      msg.className = "idc-vmsg" + (r.state === "bad" ? " bad" : "");
      if (r.state !== "whole") { last = ""; msg.textContent = r.text; return; }
      if (r.number === last) return;
      last = r.number; msg.textContent = "Checking " + r.number + "...";
      timer = setTimeout(function () {
        lookup(r.number).then(function (a) { if (last !== r.number) return; var x = answerHtml(a); msg.className = "idc-vmsg " + x.cls; msg.innerHTML = x.html; },
          function () { if (last !== r.number) return; msg.className = "idc-vmsg bad"; msg.textContent = "Checking is not available just now. Try again in a little while."; });
      }, 250);
    });
  }
  window.BFIdVerify = { mount: mount, read: read, shape: shape, lookup: lookup, answerHtml: answerHtml };
})();
