/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-profile-sheet.js — PID 2026-12-20: THE PROFILE EDITOR. BEFORE: Edit profile turned the whole page into an inline
   edit mode whose only way out was Done (a failed save kept the member in it), with a separate "Customise profile" button
   that showed only in that mode.

   BFProfileSheet.open(ctx): a full-screen sheet on a phone, a centred panel about 480 px wide on a desktop.
     A fixed top bar: Cancel (ghost), "Edit profile", Save (the gradient, dark text, disabled until something changes).
     Cancel with changes asks "Discard your changes?" (Keep editing / Discard). Escape and Back act as Cancel.
     A live preview card, then: LAYOUT (Centered and Side, and "More layouts" with the five designer layouts), BANNER,
     PROFILE PHOTO, ABOUT YOU, ACCENT COLOUR (the theme presets), SECTIONS (the show and hide switches), BIZFORCE ID
     (members only), "More design options" (the designer panel: banner height, rings, grid and videos order) and
     "Edit products, portfolio, videos and music" (the page's own inline editing, for those items only).
   ctx: { profile, design, sections, isMember, userId, onSaved({ profile, design }), onInline() }
   BFProfileSheet.confirmDiscard(onDiscard): the same "Discard your changes?" sheet, for other screens.

   Centered is the "standard" layout, today's look, so no profile changes until its member chooses. Side is the new "side".
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var HANDLE_RE = /^[a-z0-9_][a-z0-9_-]{2,29}$/;   // lib/handles.js HANDLE_PATTERN (migration 189 holds the same rule)
  var BIO_MAX = 160;
  var LAYOUT_CARDS = [["standard", "Centered", "Photo in the middle"], ["side", "Side", "Larger photo on the right"]];
  var MORE_LAYOUTS = [["standard", "Standard", "Today's page"], ["classic", "Classic centred", "Everything centred"], ["split", "Split", "A split hero"],
    ["magazine", "Magazine", "A big banner"], ["minimal", "Minimal", "Text first"]];
  var SECTIONS = [["products", "Products"], ["portfolio", "Portfolio"], ["videos", "Videos"], ["music", "Music"], ["card", "Card"]];
  var doc = document, root = null, ctx = null, start = null, draft = null, busy = false, moreOpen = false, uploads = 0;

  function clone(x) { return x == null ? x : JSON.parse(JSON.stringify(x)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function send(path, method, body) {
    return fetch(API + path, { method: method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; }); });
  }
  function presets() { return (window.BFTheme && window.BFTheme.PRESETS) || []; }
  function same(a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); }
  var DEFAULT_DESIGN = { v: 1, theme: null, layout: "standard", banner: { height: "m", custom_px: 300, focus_x: 50, focus_y: 50, zoom: 100, overlay: 0.35, feather: 0 },
    photo: { size: "m", shape: "circle", ring: "solid", ring_width: 3, ring_glow: 0.5, ring_color: "#22d3ee" } };

  function css() {
    if (doc.getElementById("pfsh-css")) return;
    var s = doc.createElement("style");
    s.id = "pfsh-css";
    s.textContent = [
      "#pfsh{position:fixed;inset:0;z-index:2147481000;display:flex;align-items:stretch;justify-content:center;background:rgba(3,5,12,.7);color:#e6eaf5;font:500 15px/1.35 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      "#pfsh[hidden]{display:none}",
      "#pfsh .pfsh-panel{position:relative;display:flex;flex-direction:column;width:100%;max-width:100%;height:100%;background:#0a0e1d}",
      "@media (min-width:761px){#pfsh{align-items:center;padding:24px}#pfsh .pfsh-panel{width:480px;height:auto;max-height:calc(100vh - 48px);border-radius:20px;border:1px solid rgba(255,255,255,.09);box-shadow:0 30px 80px rgba(0,0,0,.6);overflow:hidden}}",
      "#pfsh button{font-family:inherit;cursor:pointer}",
      ".pfsh-bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;height:56px;padding:env(safe-area-inset-top,0px) 12px 0;box-sizing:content-box;border-bottom:1px solid rgba(255,255,255,.07);background:#0a0e1d}",
      "@media (min-width:761px){.pfsh-bar{padding-top:0}}",
      ".pfsh-bar h2{margin:0;font:800 17px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".pfsh-ghost{min-width:76px;height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#e6eaf5;font-weight:600;font-size:15px}",
      ".pfsh-save{min-width:76px;height:40px;padding:0 18px;border-radius:20px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font-weight:800;font-size:15px}",
      ".pfsh-save:disabled{opacity:.4;cursor:default}",
      ".pfsh-scroll{flex:1;min-height:0;overflow-y:auto;padding:14px 16px calc(28px + env(safe-area-inset-bottom,0px));-webkit-overflow-scrolling:touch}",
      ".pfsh-h{margin:24px 0 10px;font:800 12px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#22D3EE}",
      ".pfsh-box{padding:12px;border-radius:16px;background:rgba(18,26,54,.7);border:1px solid rgba(255,255,255,.06)}",
      ".pfsh-msg{margin:10px 0 0;font-size:14px;min-height:0;color:#a9b3cc}.pfsh-msg.err{color:#FF8FA3}",
      /* the preview */
      ".pfsh-prev{position:relative;border-radius:16px;overflow:hidden;background:#0d1230;border:1px solid rgba(255,255,255,.07);padding-bottom:14px}",
      ".pfsh-prev .pv-banner{height:96px;background:linear-gradient(135deg,#050c1e,#0c2840 55%,#050c1e) center/cover}",
      ".pfsh-prev .pv-row{display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:-38px;padding:0 14px}",
      ".pfsh-prev .pv-av{width:76px;height:76px;border-radius:50%;padding:3px;background:linear-gradient(135deg,var(--pv-a,#22d3ee),var(--pv-b,#8b5cf6));flex:none;box-sizing:border-box}",
      ".pfsh-prev .pv-av i{display:flex;align-items:center;justify-content:center;width:100%;height:100%;border-radius:inherit;background:#121a36 center/cover;font:800 22px/1 system-ui,sans-serif;font-style:normal}",
      ".pfsh-prev .pv-text{text-align:center;min-width:0}",
      ".pfsh-prev .pv-name{font:800 17px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;overflow-wrap:anywhere}",
      ".pfsh-prev .pv-handle{font-size:13px;color:#a9b3cc}",
      ".pfsh-prev .pv-bio{margin:6px 0 0;font-size:13px;color:#cfd6e8;overflow-wrap:anywhere}",
      ".pfsh-prev.is-side .pv-row{flex-direction:row-reverse;align-items:flex-end;justify-content:space-between;margin-top:-50px}",
      ".pfsh-prev.is-side .pv-av{width:100px;height:100px}",
      ".pfsh-prev.is-side .pv-text{text-align:left;padding-bottom:4px}",
      ".pfsh-prev.is-large .pv-av{width:92px;height:92px}.pfsh-prev.is-side.is-large .pv-av{width:118px;height:118px}",
      ".pfsh-prev.is-rounded .pv-av{border-radius:22%}",
      // POL 2026-12-25: the choice is called Top (Banner, Blank) and Blank shows its dark top here too. BEFORE: "Banner" (Show banner, Blank), and an empty strip
      ".pfsh-prev.is-blank .pv-banner{background-image:linear-gradient(180deg,#0d1124,#070913) !important}",
      /* the picture cards */
      ".pfsh-cards{display:grid;grid-template-columns:1fr 1fr;gap:10px}",
      ".pfsh-lc{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:14px;border:1.5px solid rgba(255,255,255,.1);background:#0d1230;color:#e6eaf5;text-align:left}",
      ".pfsh-lc[aria-pressed=\"true\"]{border-color:transparent;background:linear-gradient(#0d1230,#0d1230) padding-box,linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF) border-box}",
      ".pfsh-lc svg{display:block;width:100%;height:auto;border-radius:9px}",
      ".pfsh-lc b{font-size:14px}.pfsh-lc span{font-size:12px;color:#a9b3cc}",
      ".pfsh-rowbtn{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;margin-top:10px;padding:0 14px;border-radius:14px;border:1px solid rgba(255,255,255,.08);background:rgba(18,26,54,.7);color:#e6eaf5;font-size:15px;font-weight:600;text-align:left;text-decoration:none;box-sizing:border-box}",
      ".pfsh-rowbtn svg{flex:none;transition:transform .2s}",
      ".pfsh-rowbtn[aria-expanded=\"true\"] svg{transform:rotate(180deg)}",
      ".pfsh-more{margin-top:10px}",
      ".pfsh-media{display:flex;align-items:center;gap:10px}",
      ".pfsh-thumb{flex:none;width:96px;height:48px;border-radius:10px;background:#0d1230 center/cover;border:1px solid rgba(255,255,255,.1)}",
      ".pfsh-thumb.is-photo{width:56px;height:56px;border-radius:50%}",
      ".pfsh-btn{height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1a2244;color:#e6eaf5;font-weight:600;font-size:14px}",
      ".pfsh-btn:disabled{opacity:.45;cursor:default}",
      ".pfsh-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}",
      ".pfsh-pill{height:38px;padding:0 14px;border-radius:19px;border:1.5px solid rgba(255,255,255,.12);background:transparent;color:#cfd6e8;font-weight:600;font-size:14px}",
      ".pfsh-pill[aria-pressed=\"true\"]{border-color:#22D3EE;background:rgba(34,211,238,.1);color:#e6eaf5}",
      /* PIFX 2026-12-21: the shape chips, one row that scrolls sideways. BEFORE: none */
      ".pfsh-shapes{display:flex;gap:8px;overflow-x:auto;padding:10px 2px 2px}",   // its scrollbar is the app's one rule (checkScrollbars S4)
      ".pfsh-shape{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);display:grid;place-items:center;cursor:pointer;padding:0}",
      ".pfsh-shape i{display:block;width:26px;height:26px;background:linear-gradient(135deg,#22D3EE,#7C5CFF)}",
      ".pfsh-shape[aria-checked=\"true\"]{border-color:#22D3EE;background:rgba(34,211,238,.1)}",
      ".pfsh-shape:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
      ".pfsh-field{display:block;margin-bottom:12px}",
      ".pfsh-field>span{display:flex;justify-content:space-between;margin-bottom:6px;font-size:13px;color:#a9b3cc}",
      ".pfsh-field input,.pfsh-field textarea{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#0d1230;color:#e6eaf5;font:500 16px/1.35 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".pfsh-field textarea{min-height:86px;resize:vertical}",
      ".pfsh-field .bad{color:#FF8FA3}",
      ".pfsh-hint{display:block;margin-top:5px;font-size:12.5px;color:#8f9abb}.pfsh-hint.bad{color:#FF8FA3}",
      ".pfsh-skills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}",
      ".pfsh-skill{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 4px 0 10px;border-radius:15px;background:rgba(34,211,238,.1);border:1px solid rgba(34,211,238,.3);font-size:13px}",
      ".pfsh-skill button{width:24px;height:24px;border:0;border-radius:12px;background:transparent;color:#cfd6e8}",
      ".pfsh-sw{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px}",
      ".pfsh-swb{display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px 2px;border-radius:12px;border:1.5px solid transparent;background:transparent;color:#cfd6e8;font-size:11px;line-height:1.15;text-align:center}",
      ".pfsh-swb i{display:block;width:32px;height:32px;border-radius:50%}",
      ".pfsh-swb[aria-pressed=\"true\"]{border-color:#22D3EE;background:rgba(34,211,238,.08)}",
      ".pfsh-swrow{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:48px;border-bottom:1px solid rgba(255,255,255,.06)}",
      ".pfsh-swrow:last-child{border-bottom:0}",
      ".pfsh-switch{position:relative;flex:none;width:50px;height:30px;border-radius:15px;border:0;background:#2a3358;padding:0}",
      ".pfsh-switch::after{content:\"\";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#e6eaf5;transition:left .18s}",
      ".pfsh-switch[aria-checked=\"true\"]{background:linear-gradient(90deg,#22D3EE,#4F7BFF)}",
      ".pfsh-switch[aria-checked=\"true\"]::after{left:23px}",
      /* the discard sheet */
      "#pfsh-discard{position:fixed;inset:0;z-index:2147483100;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,5,12,.6)}",
      "#pfsh-discard[hidden]{display:none}",
      "#pfsh-discard .pfd{width:100%;max-width:480px;padding:20px 16px calc(18px + env(safe-area-inset-bottom,0px));border-radius:20px 20px 0 0;background:#0f1428;border:1px solid rgba(255,255,255,.08);color:#e6eaf5;font:500 15px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      "@media (min-width:761px){#pfsh-discard{align-items:center}#pfsh-discard .pfd{border-radius:20px}}",
      "#pfsh-discard h3{margin:0 0 6px;font:800 18px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      "#pfsh-discard p{margin:0 0 16px;color:#a9b3cc;font-size:14px}",
      "#pfsh-discard button{display:block;width:100%;height:48px;margin-top:8px;border-radius:14px;font:700 15px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
      "#pfsh-discard .pfd-keep{border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f}",
      "#pfsh-discard .pfd-drop{border:1.5px solid rgba(255,92,122,.6);background:transparent;color:#FF8FA3}"
    ].join("");
    doc.head.appendChild(s);
  }

  /* The picture cards' small drawings: a banner, a photo and two text lines in the layout's arrangement. */
  function art(layout) {
    var c = "#22D3EE", b = "#7C5CFF", bg = "#121a36", line = "rgba(230,234,245,.55)";
    var banner = '<rect width="120" height="34" fill="url(#pfa)"/>';
    var defs = '<defs><linearGradient id="pfa" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14315a"/><stop offset="1" stop-color="#2a1d5a"/></linearGradient></defs>';
    var body = "";
    if (layout === "side") body = banner + '<circle cx="92" cy="36" r="17" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/><rect x="12" y="44" width="46" height="6" rx="3" fill="' + line + '"/><rect x="12" y="55" width="30" height="4" rx="2" fill="' + c + '"/>';
    else if (layout === "classic") body = banner + '<circle cx="60" cy="34" r="12" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/><rect x="38" y="51" width="44" height="6" rx="3" fill="' + line + '"/><rect x="46" y="61" width="28" height="4" rx="2" fill="' + c + '"/>';
    else if (layout === "split") body = '<rect width="120" height="22" fill="url(#pfa)"/><circle cx="28" cy="46" r="14" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/><rect x="50" y="34" width="62" height="26" rx="6" fill="rgba(255,255,255,.06)"/><rect x="56" y="41" width="40" height="5" rx="2.5" fill="' + line + '"/><rect x="56" y="50" width="26" height="4" rx="2" fill="' + c + '"/>';
    else if (layout === "magazine") body = '<rect width="120" height="50" fill="url(#pfa)"/><circle cx="24" cy="44" r="12" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/><rect x="42" y="38" width="56" height="7" rx="3.5" fill="#fff"/><rect x="42" y="49" width="30" height="4" rx="2" fill="' + c + '"/>';
    else if (layout === "minimal") body = '<rect width="120" height="3" fill="' + b + '"/><rect x="12" y="24" width="58" height="8" rx="4" fill="' + line + '"/><rect x="12" y="37" width="32" height="4" rx="2" fill="' + c + '"/><circle cx="96" cy="34" r="12" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/>';
    else body = banner + '<circle cx="30" cy="36" r="14" fill="' + bg + '" stroke="' + c + '" stroke-width="2"/><rect x="50" y="40" width="50" height="6" rx="3" fill="' + line + '"/><rect x="50" y="51" width="30" height="4" rx="2" fill="' + c + '"/>';
    return '<svg viewBox="0 0 120 70" aria-hidden="true">' + defs + '<rect width="120" height="70" fill="#0a0e22"/>' + body + "</svg>";
  }
  var CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>';
  var NEXT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>';

  /* ── the state: what the sheet edits, from the page's profile and design ── */
  function stateFrom(c) {
    var p = c.profile || {}, d = c.design ? clone(c.design) : null;
    var dd = d || clone(DEFAULT_DESIGN);
    return {
      display_name: p.display_name || "", username: p.username || "", bio: p.bio || "", website: p.website || "", industry: p.industry || "",
      skills: Array.isArray(p.skills) ? p.skills.slice() : [],
      avatar_url: p.avatar_url || null, avatar_original_url: p.avatar_original_url || null,
      banner_url: p.banner_url || null, banner_original_url: p.banner_original_url || null,
      sections: clone(c.sections || { products: true, portfolio: true, videos: true, music: true, card: true }),
      layout: dd.layout || "standard", blank: !!(dd.banner && dd.banner.blank), size: dd.photo && (dd.photo.size === "l" || dd.photo.size === "xl") ? dd.photo.size : (dd.photo && dd.photo.size) || "m",
      shape: (dd.photo && dd.photo.shape) || "circle", theme: dd.theme || null,
      /* PIFX 2026-12-21: the member's photo shape, one of the twelve (scripts/bf-avatar.js draws it everywhere); offered only
         when the profile answer carries it (migration 232 has run). BEFORE: none */
      pshape: typeof p.photo_shape === "string" ? p.photo_shape : null
    };
  }
  function profileChanges() {
    var out = {};
    ["display_name", "username", "bio", "website", "industry"].forEach(function (k) { if (draft[k].trim() !== start[k].trim()) out[k] = draft[k].trim(); });
    if (!same(draft.skills, start.skills)) out.skills = draft.skills.slice();
    ["avatar_url", "avatar_original_url", "banner_url", "banner_original_url"].forEach(function (k) { if (draft[k] !== start[k]) out[k] = draft[k]; });
    SECTIONS.forEach(function (s) { if (draft.sections[s[0]] !== start.sections[s[0]]) out["show_" + s[0]] = draft.sections[s[0]]; });
    return out;
  }
  function designChanged() { return draft.layout !== start.layout || draft.blank !== start.blank || draft.size !== start.size || draft.shape !== start.shape || !same(draft.theme, start.theme); }
  var SHAPE_LIST = null;
  /* PIFX 2026-12-21: draws the shape chips once (when the profile carries a shape) and marks the chosen one; the photo thumb
     wears it. Arrow keys move between the chips. BEFORE: none */
  function paintShapes() {
    var box = $("#pfshShapes");
    if (!box) return;
    if (draft.pshape === null) { box.hidden = true; return; }
    if (!SHAPE_LIST) {
      SHAPE_LIST = [];
      fetch("/assets/bf/bf-shapes.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) {
        SHAPE_LIST = Object.keys(j || {}).filter(function (k) { return Array.isArray(j[k]) && /^url\(/.test(String(j[k][1])); }).map(function (k) { return [k, String(j[k][0]), j[k][1]]; });
        box.textContent = "";
        SHAPE_LIST.forEach(function (s) {
          var b = document.createElement("button");
          b.type = "button"; b.className = "pfsh-shape"; b.setAttribute("role", "radio"); b.setAttribute("data-pshape", s[0]); b.setAttribute("aria-label", s[1]); b.title = s[1];
          var i = document.createElement("i"); i.style.webkitMask = s[2] + " center/100% 100% no-repeat"; i.style.mask = s[2] + " center/100% 100% no-repeat";
          b.appendChild(i); box.appendChild(b);
        });
        box.addEventListener("keydown", function (e) {
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(e.key) === -1) return;
          e.preventDefault();
          var all = Array.prototype.slice.call(box.querySelectorAll("[data-pshape]")), i = all.indexOf(document.activeElement), n = all.length;
          var j = (Math.max(0, i) + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? n - 1 : 1)) % n;
          all[j].focus(); all[j].click();
        });
        paintShapes();
      }, function () { SHAPE_LIST = null; });
      return;
    }
    box.hidden = SHAPE_LIST.length === 0;
    var cur = null;
    Array.prototype.forEach.call(box.querySelectorAll("[data-pshape]"), function (b) {
      var on = b.getAttribute("data-pshape") === draft.pshape;
      b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1;
      if (on) cur = SHAPE_LIST.filter(function (s) { return s[0] === draft.pshape; })[0];
    });
    var at = $("#pfshPhotoThumb");
    if (at) { var m = cur && cur[0] !== "circle" ? cur[2] + " center/100% 100% no-repeat" : ""; at.style.webkitMask = m; at.style.mask = m; }
  }
  function shapeChanged() { return draft.pshape !== start.pshape; }   // PIFX 2026-12-21. BEFORE: none
  function dirty() { return Object.keys(profileChanges()).length > 0 || designChanged() || shapeChanged(); }   // PIFX 2026-12-21: + the photo shape. BEFORE: profile and design only
  function problems() {
    var out = [];
    if (draft.username.trim() && draft.username.trim() !== start.username && !HANDLE_RE.test(draft.username.trim())) out.push("handle");
    if (draft.bio.trim() !== start.bio.trim() && draft.bio.trim().length > BIO_MAX) out.push("bio");
    if (draft.website.trim() && draft.website.trim() !== start.website.trim() && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(draft.website.trim()) && !/^[^\s/]+\.[^\s]+$/.test(draft.website.trim())) out.push("link");
    return out;
  }
  function $(sel) { return root.querySelector(sel); }
  function msg(text, err) { var m = $("#pfshMsg"); if (!m) return; m.textContent = text || ""; m.className = "pfsh-msg" + (err ? " err" : ""); }

  /* ── drawing ── */
  function preview() {
    var pv = $("#pfshPrev");
    if (!pv) return;
    var theme = draft.theme || {};
    pv.className = "pfsh-prev" + (draft.layout === "side" ? " is-side" : "") + (draft.size === "l" || draft.size === "xl" ? " is-large" : "") + (draft.shape === "rounded" ? " is-rounded" : "") + (draft.blank ? " is-blank" : "");
    pv.style.setProperty("--pv-a", theme.glow_a || "#22d3ee"); pv.style.setProperty("--pv-b", theme.glow_b || "#8b5cf6");
    var b = safeUrl(draft.banner_url), a = safeUrl(draft.avatar_url);
    pv.querySelector(".pv-banner").style.backgroundImage = b && !draft.blank ? "url('" + b.replace(/'/g, "%27") + "')" : "";
    var i = pv.querySelector(".pv-av i");
    i.style.backgroundImage = a ? "url('" + a.replace(/'/g, "%27") + "')" : "";
    i.textContent = a ? "" : (draft.display_name.trim().charAt(0) || "?").toUpperCase();
    pv.querySelector(".pv-name").innerHTML = esc(draft.display_name.trim() || "Your name") + (ctx.verifiedBadge || "");
    pv.querySelector(".pv-handle").textContent = draft.username.trim() ? "@" + draft.username.trim() : "";
    var bio = draft.bio.trim();
    pv.querySelector(".pv-bio").textContent = bio.length > 120 ? bio.slice(0, 117) + "..." : bio;
  }
  function paint() {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll("[data-layout]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-layout") === draft.layout)); });
    Array.prototype.forEach.call(root.querySelectorAll("[data-pill]"), function (b) {
      var k = b.getAttribute("data-pill"), v = b.getAttribute("data-v");
      var on = k === "banner" ? String(draft.blank) === v : k === "size" ? (v === "l" ? (draft.size === "l" || draft.size === "xl") : !(draft.size === "l" || draft.size === "xl")) : draft[k] === v;
      b.setAttribute("aria-pressed", String(on));
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-theme-i]"), function (b) {
      var i = Number(b.getAttribute("data-theme-i")), p = presets()[i];
      b.setAttribute("aria-pressed", String(i === -1 ? !draft.theme : !!p && same(p.theme, draft.theme)));
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-sec]"), function (b) { b.setAttribute("aria-checked", String(draft.sections[b.getAttribute("data-sec")] !== false)); });
    paintShapes();   // PIFX 2026-12-21. BEFORE: none
    var bt = $("#pfshBannerThumb"), at = $("#pfshPhotoThumb");
    if (bt) bt.style.backgroundImage = safeUrl(draft.banner_url) ? "url('" + draft.banner_url.replace(/'/g, "%27") + "')" : "";
    if (at) at.style.backgroundImage = safeUrl(draft.avatar_url) ? "url('" + draft.avatar_url.replace(/'/g, "%27") + "')" : "";
    if (at) at.style.borderRadius = draft.shape === "rounded" ? "22%" : "50%";
    var bc = $("#pfshBioCount"), n = draft.bio.trim().length;
    if (bc) { bc.textContent = n + " / " + BIO_MAX; bc.className = n > BIO_MAX ? "bad" : ""; }
    var bad = problems();
    var hh = $("#pfshHandleHint");
    if (hh) { hh.className = "pfsh-hint" + (bad.indexOf("handle") !== -1 ? " bad" : ""); }
    var lh = $("#pfshLinkHint"); if (lh) lh.hidden = bad.indexOf("link") === -1;
    var sk = $("#pfshSkills");
    if (sk) sk.innerHTML = draft.skills.map(function (s, i) { return '<span class="pfsh-skill">' + esc(s) + '<button type="button" data-skill-x="' + i + '" aria-label="Remove ' + esc(s) + '">&times;</button></span>'; }).join("");
    $("#pfshSave").disabled = busy || uploads > 0 || !dirty() || bad.length > 0;
    preview();
  }

  function build() {
    css();
    root = doc.createElement("div");
    root.id = "pfsh"; root.hidden = true;
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "pfshTitle");
    var themeBtns = '<button type="button" class="pfsh-swb" data-theme-i="-1"><i style="background:linear-gradient(135deg,#00e5ff,#a855f7)"></i>Original</button>' +
      presets().map(function (p, i) {
        if (p.id === "original") return "";
        var t = p.theme || {};
        return '<button type="button" class="pfsh-swb" data-theme-i="' + i + '"><i style="background:linear-gradient(135deg,' + esc(t.glow_a) + "," + esc(t.glow_mid || t.glow_a) + "," + esc(t.glow_b) + ')"></i>' + esc(p.name) + "</button>";
      }).join("");
    root.innerHTML = '<div class="pfsh-panel">' +
      '<header class="pfsh-bar"><button type="button" class="pfsh-ghost" id="pfshCancel">Cancel</button><h2 id="pfshTitle">Edit profile</h2><button type="button" class="pfsh-save" id="pfshSave" disabled>Save</button></header>' +
      '<div class="pfsh-scroll" id="pfshScroll">' +
        '<div class="pfsh-prev" id="pfshPrev" aria-label="Live preview"><div class="pv-banner"></div><div class="pv-row"><span class="pv-av"><i></i></span>' +
          '<div class="pv-text"><div class="pv-name"></div><div class="pv-handle"></div></div></div><p class="pv-bio" style="padding:0 14px"></p></div>' +
        '<p class="pfsh-msg" id="pfshMsg" role="status"></p>' +
        '<h3 class="pfsh-h">Layout</h3><div class="pfsh-cards">' + LAYOUT_CARDS.map(function (l) {
          return '<button type="button" class="pfsh-lc" data-layout="' + l[0] + '">' + art(l[0]) + "<b>" + l[1] + "</b><span>" + l[2] + "</span></button>";
        }).join("") + "</div>" +
        '<button type="button" class="pfsh-rowbtn" id="pfshMoreBtn" aria-expanded="false" aria-controls="pfshMore"><span>More layouts</span>' + CHEV + "</button>" +
        '<div class="pfsh-cards pfsh-more" id="pfshMore" hidden>' + MORE_LAYOUTS.map(function (l) {
          return '<button type="button" class="pfsh-lc" data-layout="' + l[0] + '" data-more="1">' + art(l[0]) + "<b>" + l[1] + "</b><span>" + l[2] + "</span></button>";
        }).join("") + "</div>" +
        '<h3 class="pfsh-h">Top</h3><div class="pfsh-box"><div class="pfsh-media"><span class="pfsh-thumb" id="pfshBannerThumb"></span>' +
          '<button type="button" class="pfsh-btn" data-adjust="banner">Adjust</button><button type="button" class="pfsh-btn" data-change="banner">Change</button></div>' +
          '<div class="pfsh-pills"><button type="button" class="pfsh-pill" data-pill="banner" data-v="false">Banner</button><button type="button" class="pfsh-pill" data-pill="banner" data-v="true">Blank</button></div></div>' +
        '<h3 class="pfsh-h">Profile photo</h3><div class="pfsh-box"><div class="pfsh-media"><span class="pfsh-thumb is-photo" id="pfshPhotoThumb"></span>' +
          '<button type="button" class="pfsh-btn" data-adjust="avatar">Adjust</button><button type="button" class="pfsh-btn" data-change="avatar">Change</button></div>' +
          '<div class="pfsh-pills"><button type="button" class="pfsh-pill" data-pill="size" data-v="m">Standard size</button><button type="button" class="pfsh-pill" data-pill="size" data-v="l">Large</button></div>' +
          '<div class="pfsh-pills"><button type="button" class="pfsh-pill" data-pill="shape" data-v="circle">Circle</button><button type="button" class="pfsh-pill" data-pill="shape" data-v="rounded">Rounded square</button></div>' +
          /* PIFX 2026-12-21: the twelve photo shapes beside the photo (filled from assets/bf/bf-shapes.json). BEFORE: none */
          '<div class="pfsh-shapes" id="pfshShapes" role="radiogroup" aria-label="Photo shape" hidden></div></div>' +
        '<h3 class="pfsh-h">About you</h3><div class="pfsh-box">' +
          '<label class="pfsh-field"><span>Name</span><input id="pfshName" data-k="display_name" maxlength="80" autocomplete="name"></label>' +
          '<label class="pfsh-field"><span>Handle</span><input id="pfshHandle" data-k="username" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false">' +
            '<small class="pfsh-hint" id="pfshHandleHint">Lowercase letters, numbers, dash and underscore; 3 to 30 characters.</small></label>' +
          '<label class="pfsh-field"><span>Bio <b id="pfshBioCount"></b></span><textarea id="pfshBio" data-k="bio" maxlength="' + BIO_MAX + '"></textarea></label>' +
          '<label class="pfsh-field"><span>Link</span><input id="pfshLink" data-k="website" maxlength="300" inputmode="url" autocomplete="url" placeholder="https://"><small class="pfsh-hint bad" id="pfshLinkHint" hidden>That does not look like a web address.</small></label>' +
          '<label class="pfsh-field"><span>Industry</span><input id="pfshIndustry" data-k="industry" maxlength="80"></label>' +
          '<div class="pfsh-field" style="margin-bottom:0"><span>Skills</span><div class="pfsh-skills" id="pfshSkills"></div><input id="pfshSkill" maxlength="40" placeholder="Add a skill, then press Enter" aria-label="Add a skill"></div>' +
        "</div>" +
        '<h3 class="pfsh-h">Accent colour</h3><div class="pfsh-box pfsh-sw">' + themeBtns + "</div>" +
        '<h3 class="pfsh-h">Sections</h3><div class="pfsh-box">' + SECTIONS.map(function (s) {
          return '<div class="pfsh-swrow"><span id="pfshs-' + s[0] + '">' + s[1] + '</span><button type="button" class="pfsh-switch" role="switch" aria-labelledby="pfshs-' + s[0] + '" data-sec="' + s[0] + '"></button></div>';
        }).join("") + "</div>" +
        (ctx && ctx.isMember ? '<h3 class="pfsh-h">BizForce ID</h3><a class="pfsh-rowbtn" id="pfshIdRow" href="/bizforce-id.html?back=' + encodeURIComponent("/profile.html") + '"><span>My BizForce ID</span>' + NEXT + "</a>" : "") +
        '<button type="button" class="pfsh-rowbtn" id="pfshDesign"><span>More design options</span>' + NEXT + "</button>" +
        '<button type="button" class="pfsh-rowbtn" id="pfshInline"><span>Edit products, portfolio, videos and music</span>' + NEXT + "</button>" +
        '<input type="file" id="pfshFile" accept="image/*" hidden>' +
      "</div></div>";
    doc.body.appendChild(root);
    wire();
  }

  var pickFor = null;
  function wire() {
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); cancel(); } });
    $("#pfshCancel").addEventListener("click", cancel);
    $("#pfshSave").addEventListener("click", save);
    $("#pfshMoreBtn").addEventListener("click", function () {
      moreOpen = !moreOpen; $("#pfshMore").hidden = !moreOpen; this.setAttribute("aria-expanded", String(moreOpen));
    });
    root.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target : null; if (!t) return;
      var l = t.closest("[data-layout]"); if (l) { draft.layout = l.getAttribute("data-layout"); paint(); return; }
      var ps = t.closest("[data-pshape]"); if (ps) { draft.pshape = ps.getAttribute("data-pshape"); paint(); return; }   // PIFX 2026-12-21. BEFORE: none
      var p = t.closest("[data-pill]");
      if (p) {
        var k = p.getAttribute("data-pill"), v = p.getAttribute("data-v");
        if (k === "banner") draft.blank = v === "true"; else draft[k] = v;
        paint(); return;
      }
      var th = t.closest("[data-theme-i]");
      if (th) { var i = Number(th.getAttribute("data-theme-i")); draft.theme = i === -1 ? null : clone((presets()[i] || {}).theme || null); paint(); return; }
      var sec = t.closest("[data-sec]"); if (sec) { var key = sec.getAttribute("data-sec"); draft.sections[key] = draft.sections[key] === false; paint(); return; }
      var sx = t.closest("[data-skill-x]"); if (sx) { draft.skills.splice(Number(sx.getAttribute("data-skill-x")), 1); paint(); return; }
      var ch = t.closest("[data-change]"); if (ch) { pickFor = ch.getAttribute("data-change"); $("#pfshFile").click(); return; }
      var ad = t.closest("[data-adjust]");
      if (ad) {
        var what = ad.getAttribute("data-adjust"), src = draft[what + "_original_url"] || draft[what + "_url"];
        if (!src) { pickFor = what; $("#pfshFile").click(); return; }
        crop(what, src, null);
      }
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-k]"), function (inp) {
      inp.addEventListener("input", function () {
        var k = inp.getAttribute("data-k");
        if (k === "username") { var low = inp.value.toLowerCase().replace(/\s+/g, ""); if (low !== inp.value) inp.value = low; }
        draft[k] = inp.value; paint();
      });
    });
    $("#pfshSkill").addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      var v = this.value.trim();
      if (v && draft.skills.indexOf(v) === -1) draft.skills.push(v);
      this.value = ""; paint();
    });
    $("#pfshFile").addEventListener("change", function () {
      var f = this.files && this.files[0]; this.value = "";
      if (!f || !pickFor) return;
      crop(pickFor, URL.createObjectURL(f), f);
    });
    $("#pfshDesign").addEventListener("click", function () {
      if (dirty()) { confirmDiscard(function () { close(); openDesigner(); }); return; }
      close(); openDesigner();
    });
    $("#pfshInline").addEventListener("click", function () {
      var c = ctx;
      function go() { close(); if (c && typeof c.onInline === "function") c.onInline(); }
      if (dirty()) { confirmDiscard(go); return; }
      go();
    });
  }
  function openDesigner() { if (window.BFProfileEditor && window.BFProfileEditor.open) window.BFProfileEditor.open(); }

  /* The banner's real on-screen shape: the page's banner box (or 3:1 when it is not drawn). */
  function bannerAspect() {
    var el = doc.getElementById("bannerEl");
    var r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (r && r.width > 40 && r.height > 20) return r.width / r.height;
    var w = Math.min(window.innerWidth || 390, 1440);
    return w / (w > 760 ? 300 : 158);
  }
  function crop(what, src, file) {
    if (!window.BFCrop) return;
    window.BFCrop.open({ src: src, shape: what === "avatar" ? (draft.shape === "rounded" ? "rounded" : "circle") : "rect", aspect: what === "avatar" ? 1 : bannerAspect(),
      title: what === "avatar" ? "Profile photo" : "Banner", onCancel: function () {},
      onUse: function (out) {
        uploads++; msg(what === "avatar" ? "Uploading your photo..." : "Uploading your banner..."); paint();
        var folder = what === "avatar" ? "avatars" : "banners";
        var keep = file ? window.BFCrop.compress(file).then(function (b) { return window.BFCrop.upload(b, folder, what + "-original"); }) : Promise.resolve(draft[what + "_original_url"]);
        keep.then(function (orig) {
          return window.BFCrop.upload(out.blob, folder, what).then(function (url) {
            draft[what + "_url"] = url; draft[what + "_original_url"] = orig || null;
            if (what === "banner") draft.blank = false;
            uploads--; msg(""); paint();
          });
        }).catch(function (e) { uploads--; msg(e.message || "The picture could not be uploaded. Try again.", true); paint(); });
      } });
  }

  function save() {
    if (busy || !dirty() || problems().length) return;
    busy = true; paint(); msg("Saving...");
    var changes = profileChanges();
    var p1 = Object.keys(changes).length ? send("/api/bfp/profile/me", "PUT", changes) : Promise.resolve({ ok: true, body: { profile: null } });
    p1.then(function (r) {
      if (!r.ok) throw new Error((r.body && r.body.error) || "Your profile could not be saved. Try again.");
      var profile = r.body && r.body.profile;
      if (!designChanged()) return { profile: profile, design: ctx.design };
      var base = ctx.design ? clone(ctx.design) : clone(DEFAULT_DESIGN);
      base.layout = draft.layout;
      base.banner = base.banner || {};
      if (draft.blank) base.banner.blank = true; else delete base.banner.blank;
      base.photo = base.photo || {};
      base.photo.size = draft.size; base.photo.shape = draft.shape;
      base.theme = draft.theme ? clone(draft.theme) : null;
      return send("/api/bfp/profile/design", "PUT", { design: base }).then(function (d) {
        if (!d.ok) throw new Error((d.body && d.body.error) || "Your layout could not be saved. Try again.");
        return { profile: profile, design: d.body.profile_design, photo_url: d.body.design_photo_url };
      });
    }).then(function (res) {
      /* PIFX 2026-12-21: the photo shape is stored on its own; if that is not possible just now, the rest is still saved and the
         sheet says so. BEFORE: none */
      if (!shapeChanged()) return res;
      return send("/api/bfp/profile/shape", "PUT", { shape: draft.pshape }).then(function (r) {
        if (!r.ok) throw new Error("Your profile was saved, but the photo shape could not be saved just now. Try again.");
        if (window.BFAvatar && ctx && ctx.profile) window.BFAvatar.forget(String(ctx.profile.user_id || ctx.profile.id || ""));
        res.shape = draft.pshape; return res;
      });
    }).then(function (res) {
      busy = false; msg("");
      var c = ctx; start = clone(draft);
      if (c && c.profile && res && res.shape) c.profile.photo_shape = res.shape;
      close(true);
      if (c && typeof c.onSaved === "function") c.onSaved(res, clone(draft));
    }, function (e) { busy = false; msg(e.message || "Your profile could not be saved. Try again.", true); paint(); });
  }

  /* ── the discard sheet ── */
  var dsh = null, dshFrom = null;
  function confirmDiscard(onDiscard, onKeep) {
    css();
    if (!dsh) {
      dsh = doc.createElement("div"); dsh.id = "pfsh-discard"; dsh.hidden = true;
      dsh.setAttribute("role", "alertdialog"); dsh.setAttribute("aria-modal", "true"); dsh.setAttribute("aria-labelledby", "pfdTitle");
      dsh.innerHTML = '<div class="pfd"><h3 id="pfdTitle">Discard your changes?</h3><p>What you changed has not been saved.</p>' +
        '<button type="button" class="pfd-keep">Keep editing</button><button type="button" class="pfd-drop">Discard</button></div>';
      doc.body.appendChild(dsh);
    }
    dshFrom = doc.activeElement;
    dsh.hidden = false;
    var keep = dsh.querySelector(".pfd-keep"), drop = dsh.querySelector(".pfd-drop");
    function done() { dsh.hidden = true; keep.onclick = null; drop.onclick = null; dsh.onkeydown = null; }
    keep.onclick = function () { done(); if (dshFrom && dshFrom.focus) dshFrom.focus(); if (onKeep) onKeep(); };
    drop.onclick = function () { done(); if (onDiscard) onDiscard(); };
    dsh.onkeydown = function (e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); keep.onclick(); } };
    dsh.onclick = function (e) { if (e.target === dsh) keep.onclick(); };
    keep.focus();
  }

  /* ── open and close; Back acts as Cancel ── */
  var openFrom = null, pushed = false;
  function cancel() {
    if (busy) return;
    if (dirty()) { confirmDiscard(function () { close(); }); return; }
    close();
  }
  function close(saved) {
    if (!root || root.hidden) return;
    root.hidden = true;
    doc.documentElement.style.overflow = "";
    if (pushed) { pushed = false; if (history.state && history.state.pfsh) { try { history.back(); } catch (e) { /* none */ } } }
    ctx = null;
    if (openFrom && openFrom.focus) { try { openFrom.focus(); } catch (e) { /* gone */ } }
  }
  window.addEventListener("popstate", function () {
    if (!root || root.hidden) return;
    pushed = false;
    if (dirty()) {
      try { history.pushState({ pfsh: true }, ""); pushed = true; } catch (e) { /* none */ }
      confirmDiscard(function () { close(); });
    } else close();
  });
  function open(c) {
    ctx = c || {};
    if (root) { root.remove(); root = null; }
    build();
    start = stateFrom(ctx); draft = clone(start); busy = false; uploads = 0;
    moreOpen = LAYOUT_CARDS.every(function (l) { return l[0] !== draft.layout; });
    $("#pfshMore").hidden = !moreOpen; $("#pfshMoreBtn").setAttribute("aria-expanded", String(moreOpen));
    $("#pfshName").value = draft.display_name; $("#pfshHandle").value = draft.username; $("#pfshBio").value = draft.bio;
    $("#pfshLink").value = draft.website; $("#pfshIndustry").value = draft.industry;
    openFrom = doc.activeElement;
    root.hidden = false;
    doc.documentElement.style.overflow = "hidden";
    try { history.pushState({ pfsh: true }, ""); pushed = true; } catch (e) { pushed = false; }
    paint();
    $("#pfshCancel").focus();
  }
  window.BFProfileSheet = { open: open, close: close, cancel: cancel, confirmDiscard: confirmDiscard, isOpen: function () { return !!root && !root.hidden; },
    dirty: function () { return !!draft && dirty(); }, draft: function () { return clone(draft); }, LAYOUT_CARDS: LAYOUT_CARDS, MORE_LAYOUTS: MORE_LAYOUTS, SECTIONS: SECTIONS, BIO_MAX: BIO_MAX, HANDLE_RE: HANDLE_RE };
})();
