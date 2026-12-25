/* ══════════════════════════════════════════════════════════════════════
   scripts/bf-help.js — SNH 2026-12-25: NEVER HARM, WHAT THE MEMBER SEES (spec-21, the owner's approved design). BEFORE: none.

     BFHelp.after(el)    the help card ("YOU DO NOT HAVE TO CARRY THIS ALONE") put into el, when an answer carries safety_help
     BFHelp.paused()     every input marked data-bf-oracle-input (and the dashboard's #taskPrompt) is replaced by the amber "THE ORACLE IS PAUSED ON YOUR ACCOUNT"
                         card, here and on inputs that appear later. The page's other parts keep working
     BFHelp.read(answer) both of the above from one answer: true when it says paused
   Asked for by the Oracle, the Guide, business chat, the agent pages and HQ; and by scripts/bf-access.js when a page opens on an
   account that is already paused. Nothing is asked of the server here and nothing is stored.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFHelp) return;
  var on = false;
  function css() {
    if (document.getElementById("bfhelp-css")) return;
    var s = document.createElement("style"); s.id = "bfhelp-css";
    s.textContent = [
      ".bfhelp{box-sizing:border-box;margin:14px 0 0;border-radius:18px;border:1px solid rgba(232,196,106,.32);background:rgba(10,8,24,.6);padding:13px 14px;text-align:left;color:#E3E6F0;line-height:1.45}",
      ".bfhelp .hd{display:flex;justify-content:space-between;gap:10px}.bfhelp .hd b{font-weight:800;font-size:11px;letter-spacing:.16em;color:#E8C46A}.bfhelp .hd span{font-size:11px;color:#8A93AD;white-space:nowrap}",
      ".bfhelp ul{margin:8px 0 0;padding:0;list-style:none}.bfhelp li{display:flex;gap:9px;font-size:13.5px;padding:5px 0;border-top:1px solid rgba(255,255,255,.06)}.bfhelp li:first-child{border-top:0}",
      ".bfhelp li i{flex:none;width:7px;height:7px;border-radius:4px;margin-top:6px;background:#F5B54A}.bfhelp li b{color:#F1E6C8}.bfhelp a{color:inherit}",
      ".bfpaused{box-sizing:border-box;width:100%;margin:12px 0 0;padding:12px 14px;border-radius:16px;border:1px solid rgba(245,181,74,.45);background:rgba(245,181,74,.07);font-size:14px;line-height:1.5;color:#F1E6C8;text-align:left}",
      ".bfpaused b{display:block;font-weight:800;font-size:10.5px;letter-spacing:.16em;color:#F5B54A;margin-bottom:4px}",
      ".is-bfpaused{display:none!important}"
    ].join("");
    document.head.appendChild(s);
  }
  function card() {
    css();
    var d = document.createElement("div"); d.className = "bfhelp"; d.setAttribute("role", "note");
    d.innerHTML = '<div class="hd"><b>YOU DO NOT HAVE TO CARRY THIS ALONE</b><span>Any time</span></div><ul><li><i></i><span><b>988 Suicide and Crisis Lifeline</b>, call or text 988</span></li><li><i></i><span><b>Emergency</b>, call 911</span></li></ul>';
    return d;
  }
  function pauseCard() {
    css();
    var d = document.createElement("div"); d.className = "bfpaused"; d.setAttribute("role", "status");
    d.innerHTML = '<b>THE ORACLE IS PAUSED ON YOUR ACCOUNT</b>This conversation is being reviewed. If you or anyone else is in danger right now, call 911. You can still use the rest of BizForce.';
    return d;
  }
  function sweep() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-bf-oracle-input]:not(.is-bfpaused),#taskPrompt:not(.is-bfpaused)"), function (el) {
      if (!el.parentNode) return;
      el.classList.add("is-bfpaused");
      el.parentNode.insertBefore(pauseCard(), el.nextSibling);
    });
  }
  function paused() {
    if (!on) { on = true; css(); if (window.MutationObserver && document.body) new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true }); }
    sweep();
  }
  function after(el) { if (el && !el.querySelector(".bfhelp")) { var c = card(); el.appendChild(c); if (el.parentNode && el.parentNode.scrollHeight) el.parentNode.scrollTop = el.parentNode.scrollHeight; return c; } return null; }
  window.BFHelp = { card: card, pauseCard: pauseCard, after: after, paused: paused, isPaused: function () { return on; },
    read: function (answer, el) { if (!answer) return false; if (answer.safety_help === true && el) after(el); if (answer.paused === true) { paused(); return true; } return false; } };
})();
