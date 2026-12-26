/* ══════════════════════════════════════════════════════════════════════
   scripts/bf-header-photo.js — POL 2026-12-25: THE ACCOUNT BUTTON'S PHOTO (spec-22). BEFORE: none; the button always showed the
   member's initials, and its menu held Settings and Sign Out only.

   dashboard.html's avatarMenu makes the menu (#bfAvatarMenu, with Settings and Sign Out) and opens and closes it. This file turns
   that same menu into spec-22's sheet: Use my profile photo, Choose a photo, Keep my initial, then Settings and Sign Out under a
   line. It closes by its X, a tap outside, Escape or a choice.

     BFHeaderPhoto.attach({ avatar, menu, close })   once, from avatarMenu
     BFHeaderPhoto.shown(open)                        avatarMenu says when the menu opens and closes (the dark screen behind it)

   The choice is the member's (GET and PUT /api/bfp/profile/me: header_photo_mode, header_photo_path, header_photo_url), with a
   copy in localStorage bf_header_photo so the photo is there at once; sign-out clears it (scripts/bf-session.js). With nothing
   chosen, or a photo that cannot be shown, the button is exactly as it was. The photo is drawn as the button's background, so
   whatever writes the initials keeps working.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFHeaderPhoto) return;
  var KEY = "bf_header_photo", doc = document, av = null, menu = null, closeMenu = null, scrim = null, me = null, busy = false, drawn = null;
  var A = "var(--bf-accent-a, #22d3ee)", B = "var(--bf-accent-b, #a855f7)";

  function css() {
    if (doc.getElementById("bfhp-css")) return;
    var s = doc.createElement("style"); s.id = "bfhp-css";
    s.textContent = [
      "#bfAvatarMenu.bfhp{position:fixed;left:0;right:0;top:auto;bottom:0;z-index:2147483647;min-width:0;max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;margin:0;padding:18px 16px calc(30px + env(safe-area-inset-bottom, 0px));box-sizing:border-box;border:0;border-top:1px solid rgba(255,255,255,.14);border-radius:22px 22px 0 0;background:#0a0c18;box-shadow:none;color:#e6eaf5}",
      "#bfAvatarMenu.bfhp.is-open{display:block;animation:bfhpIn .28s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes bfhpIn{from{transform:translateY(102%)}}",
      "#bfAvatarMenu.bfhp .bfhp-head{display:flex;align-items:center;justify-content:space-between;margin:-10px 0 4px}",
      "#bfAvatarMenu.bfhp h3{margin:0;font-weight:800;font-size:13px;line-height:1.5;letter-spacing:.16em;text-transform:uppercase;color:" + A + "}",
      "#bfAvatarMenu.bfhp button.bfhp-x{width:44px;height:44px;min-height:44px;margin-right:-12px;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:22px;background:transparent;color:#e6eaf5;cursor:pointer}",
      "#bfAvatarMenu.bfhp .bfhp-opt,#bfAvatarMenu.bfhp > a,#bfAvatarMenu.bfhp > button{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;margin:0 0 8px;padding:0 14px;box-sizing:border-box;border:1px solid rgba(255,255,255,.1);border-radius:14px;background:rgba(255,255,255,.03);color:#e6eaf5;font:inherit;font-size:15px;font-weight:700;text-align:left;text-decoration:none;cursor:pointer}",
      "#bfAvatarMenu.bfhp > a,#bfAvatarMenu.bfhp > button{margin-bottom:8px}",
      "#bfAvatarMenu.bfhp .bfhp-opt:hover,#bfAvatarMenu.bfhp a:hover,#bfAvatarMenu.bfhp > button:hover{background:rgba(255,255,255,.07)}",
      "#bfAvatarMenu.bfhp button:focus-visible,#bfAvatarMenu.bfhp a:focus-visible{outline:2px solid " + A + ";outline-offset:-2px}",
      "#bfAvatarMenu.bfhp .bfhp-opt[aria-checked=true]{border-color:" + A + "}",
      "#bfAvatarMenu.bfhp[aria-busy=true] .bfhp-opt{opacity:.55;pointer-events:none}",
      "#bfAvatarMenu.bfhp .bfhp-mini{flex:0 0 32px;width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:#1a2147 center/cover no-repeat;font-size:13px;font-weight:800;color:#fff}",
      "#bfAvatarMenu.bfhp .bfhp-plus{background-color:rgba(255,255,255,.08);font-size:18px}",
      "#bfAvatarMenu.bfhp .bfhp-sep{height:1px;margin:14px 0;background:rgba(255,255,255,.1)}",
      "#bfAvatarMenu.bfhp .bfhp-msg{margin:4px 2px 0;font-size:13px;line-height:1.45;color:#c5cbe0}",
      "#bfAvatarMenu.bfhp .bfhp-msg:empty{display:none}",
      ".bfhp-scrim{position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.5);animation:bfhpDim .22s}",
      "@keyframes bfhpDim{from{opacity:0}}",
      ".topbar-avatar.bfhp-on{cursor:pointer}",
      ".topbar-avatar.has-photo{border:2px solid transparent;color:transparent;background:var(--bfhp-photo) center/cover no-repeat padding-box,linear-gradient(135deg," + A + "," + B + ") border-box}",
      "@media (min-width:761px){#bfAvatarMenu.bfhp{left:auto;right:24px;top:72px;bottom:auto;width:360px;max-height:calc(100vh - 96px);padding-bottom:12px;border:1px solid rgba(255,255,255,.14);border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.55)}#bfAvatarMenu.bfhp.is-open{animation:bfhpDim .18s}}",
      "@media (prefers-reduced-motion:reduce){#bfAvatarMenu.bfhp.is-open,.bfhp-scrim{animation:none}}"
    ].join("");
    doc.head.appendChild(s);
  }

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app"; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function uid() { try { return JSON.parse(atob(token().split(".")[1])).id || null; } catch (e) { return null; } }
  function call(method, body) {
    return fetch(api() + "/api/bfp/profile/me", { method: method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok || !b.profile) throw new Error(b.error || "That could not be saved. Try again."); return b.profile; }); });
  }
  function web(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null; }
  function take(p) {
    me = { uid: uid(), mode: p.header_photo_mode === "profile" || p.header_photo_mode === "custom" ? p.header_photo_mode : "initial", photo: web(p.header_photo_url), profile: web(p.avatar_url) };
    try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* the photo is fetched again next time */ }
    paint();
  }
  function wanted() { return !me ? null : me.mode === "profile" ? me.profile : me.mode === "custom" ? me.photo : null; }
  function cssUrl(u) { return 'url("' + String(u).replace(/["\\\n\r]/g, encodeURIComponent) + '")'; }

  /* The button: the photo once it has really loaded, else the initials as they were. */
  function paint() {
    if (!av) return;
    var u = wanted();
    if (!u) { drawn = null; av.classList.remove("has-photo"); av.style.removeProperty("--bfhp-photo"); options(); return; }
    if (u !== drawn) {
      var im = new Image();
      im.onload = function () { if (wanted() !== u) return; drawn = u; av.style.setProperty("--bfhp-photo", cssUrl(u)); av.classList.add("has-photo"); };
      im.onerror = function () { if (wanted() !== u) return; drawn = null; av.classList.remove("has-photo"); av.style.removeProperty("--bfhp-photo"); };
      im.src = u;
    }
    options();
  }
  function options() {
    if (!menu) return;
    var mode = me ? me.mode : "initial";
    Array.prototype.forEach.call(menu.querySelectorAll(".bfhp-opt"), function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-photo") === mode)); });
    var mini = menu.querySelectorAll(".bfhp-mini"), initial = (av.textContent || "").trim();
    mini[0].style.backgroundImage = me && me.profile ? cssUrl(me.profile) : ""; mini[0].textContent = me && me.profile ? "" : initial;
    mini[1].style.backgroundImage = me && me.photo ? cssUrl(me.photo) : ""; mini[1].textContent = me && me.photo ? "" : "+";
    mini[2].textContent = initial;
  }
  function say(t) { var m = menu.querySelector(".bfhp-msg"); if (m) m.textContent = t || ""; }
  function wait(on) { busy = on; if (on) menu.setAttribute("aria-busy", "true"); else menu.removeAttribute("aria-busy"); }

  function save(body) {
    wait(true);
    return call("PUT", body).then(function (p) { wait(false); say(""); take(p); closeMenu(true); }, function (e) { wait(false); say(e.message || "That could not be saved. Try again."); throw e; });
  }
  function choose(what) {
    if (busy) return;
    say("");
    if (what === "custom") { menu.querySelector("input[type=file]").click(); return; }
    if (what === "profile" && me && !me.profile) { say("You have no profile photo yet. Add one on your profile, or choose a photo here."); return; }
    save({ header_photo_mode: what }).catch(function () { /* the sheet says why */ });
  }
  function cropper() {
    if (window.BFCrop) return Promise.resolve();
    return new Promise(function (ok, no) {
      var s = doc.createElement("script"); s.src = "/scripts/bf-crop.js"; s.onload = ok;
      s.onerror = function () { s.remove(); no(new Error("The photo tool could not be loaded. Try again.")); };
      doc.head.appendChild(s);
    });
  }
  /* The profile photo's own path: the square crop, the avatars folder, its size limits and its check of the stored file. */
  function picked(file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) { say("Choose a picture."); return; }
    wait(true);
    cropper().then(function () {
      wait(false); closeMenu(false);
      var src = URL.createObjectURL(file), free = function () { URL.revokeObjectURL(src); };
      window.BFCrop.open({ src: src, shape: "circle", aspect: 1, title: "Header photo", onCancel: free, onUse: function (out) {
        free(); openMenu(); wait(true); say("Uploading your photo...");
        window.BFCrop.upload(out.blob, "avatars", "header").then(function (url) {
          var path = /\/(avatars\/[^?#]+)/.exec(url || "");
          if (!path) throw new Error("The picture could not be uploaded. Try again.");
          return save({ header_photo_mode: "custom", header_photo_path: decodeURIComponent(path[1]) });
        }).catch(function (e) { wait(false); say(e.message || "The picture could not be uploaded. Try again."); });
      } });
    }).catch(function (e) { wait(false); say(e.message); });
  }
  function openMenu() { if (!menu.classList.contains("is-open")) av.click(); }

  function shown(open) {
    if (!menu) return;
    if (open && !scrim) { scrim = doc.createElement("div"); scrim.className = "bfhp-scrim"; doc.body.appendChild(scrim); doc.body.appendChild(menu); options(); }   // both last in the page: in front of Termaximus's mist, which has the same top layer
    else if (!open && scrim) { scrim.remove(); scrim = null; if (!busy) say(""); }
  }
  function option(what, text, plus) {
    return '<button type="button" class="bfhp-opt" role="menuitemradio" aria-checked="false" data-photo="' + what + '"><span class="bfhp-mini' + (plus ? " bfhp-plus" : "") + '" aria-hidden="true"></span>' + text + "</button>";
  }
  function attach(o) {
    if (av || !o || !o.avatar || !o.menu) return;
    av = o.avatar; menu = o.menu; closeMenu = o.close;
    css();
    var top = doc.createElement("div");
    top.innerHTML = '<div class="bfhp-head"><h3>Header photo</h3><button type="button" class="bfhp-x" aria-label="Close" data-offline-ok><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15"/></svg></button></div>' +
      option("profile", "Use my profile photo") + option("custom", "Choose a photo", true) + option("initial", "Keep my initial") +
      '<input type="file" accept="image/*" hidden><p class="bfhp-msg" role="status"></p><div class="bfhp-sep" role="separator"></div>';
    while (top.lastChild) menu.insertBefore(top.lastChild, menu.firstChild);
    menu.classList.add("bfhp"); av.classList.add("bfhp-on");
    doc.body.appendChild(menu);   // out of the top bar, whose own layer would hold a fixed sheet inside it
    menu.querySelector(".bfhp-x").addEventListener("click", function () { closeMenu(true); });
    Array.prototype.forEach.call(menu.querySelectorAll(".bfhp-opt"), function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-photo")); }); });
    menu.querySelector("input[type=file]").addEventListener("change", function () { var f = this.files && this.files[0]; this.value = ""; picked(f); });
    if (!token()) return;
    try { var c = JSON.parse(localStorage.getItem(KEY) || "null"); if (c && c.uid && c.uid === uid()) me = c; } catch (e) { me = null; }
    paint();
    call("GET").then(take, function () { /* offline or down: the copy stands */ });
  }
  window.BFHeaderPhoto = { attach: attach, shown: shown, paint: paint };
})();
