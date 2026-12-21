/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-bizforce-id.js — PID 2026-12-20: THE BIZFORCE ID CARD (members only). BEFORE: business-id.html, a plain form.

   BFId.card(host, data, opts)   draws the card into host and answers a controller { el, flip(), flipped(), update(data),
                                 setEditable(onPlace) }. data is GET /api/id/me or GET /api/id/of/:userId's answer.
   BFId.openViewer(data, opts)   the card full screen: blurred backdrop, close, "Tap the card to flip it", and for another
                                 member's card the compatibility button.
   BFId.openLocked()             what a free account sees instead of a card.
   BFId.mountChip(host, userId)  the profile's BIZFORCE ID chip; shows only when the holder is an active member.
   BFId.openCompat(userId, data) the compatibility screen.
   BFId.parse(text)              the ID number's own check, as the server reads it (lib/memberIds.js), for live typing.

   THE DESIGN. Ratio 1.586, radius 14, a thin border and a soft shadow; base gradient #0a0e22 to #0d1230 to the colour's second
   shade mixed 30% into #0a0c1c; 3 rosettes and 14 wavy lines at about 50%; the imagery on the right (the Oracle's 8-pointed
   star by default); a top band 17% high; a left column 30% wide with the 3:4 photo and the signature line; the right column
   with ID NO in gold monospace, the name, the @handle and the details; a ghost photo at about 22%; the Business card button;
   the signature floating over it all; the holographic or matte finish; the back with the strip, the barcode and a REAL QR
   (scripts/vendor/qrcode-1.4.4.min.js, node-qrcode, MIT) of https://bizforceai.net/id/<ID>.
   NEVER on the card: Life Path or any numerology, an address, a full birth date (the server sends none of them).

   PIDB 2026-12-20: the ghost is the person only (scripts/bf-ghost.js makes the cut-out; a soft oval fade when there is none);
   the signature is typed in one of 24 self-hosted fonts (css/bf-signature-fonts.css, no Google Fonts call), or the member's
   own drawn or uploaded signature as a vector, which only its owner's card draws (GET /api/id/signature/me); a visitor sees
   the font version, or with the member's switch on the server's protected picture (GET /api/id/sigimg/:userId). Ink
   gradients (Silver, Gold, Card colour), an optional flourish underline, and the signature kept inside the card. Saving,
   dragging and selecting are off on every card. "Sun sign" is "Astrology". BEFORE: a grey square ghost, 31 Google fonts.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var SITE = "https://bizforceai.net";
  var W = 600, H = 378;   // the card is drawn at 600 x 378 (1.587) and scaled to its box
  var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", WEIGHTS = [1, 3, 5, 7, 9, 11, 13];
  var COLOURS = {
    bizforce: { name: "BizForce", c: ["#22D3EE", "#4F7BFF", "#7C5CFF"] },
    emerald: { name: "Emerald", c: ["#34E5A1", "#1FB5A8", "#3E7BFA"] },
    gold: { name: "Royal Gold", c: ["#F2C46B", "#E08A4C", "#B04CE0"] },
    crimson: { name: "Crimson", c: ["#FF5C7A", "#E0457B", "#8A4CFF"] },
    ice: { name: "Ice", c: ["#9BE7FF", "#7AA8FF", "#B9A6FF"] }
  };
  var IMAGERY = { star: "Profile Star", constellation: "Constellation", triangle: "Divine Triangle", banner: "My banner photo" };
  var INKS = { silver: "#E8ECF4", gold: "#F2C46B" };
  /* PIDB 2026-12-20: each ink is a gradient (light, the ink, deep); "card" follows the card's colour. BEFORE: one flat colour. */
  var INK_STOPS = { silver: ["#ffffff", "#E8ECF4", "#9aa3b8"], gold: ["#fff0c2", "#F2C46B", "#b9852c"] };
  /* PIDB 2026-12-20: the 24 signature fonts, in their two groups, self-hosted (css/bf-signature-fonts.css, from the @fontsource
     packages: 23 under the SIL Open Font License 1.1, Yellowtail under the Apache License 2.0). [id, name, group, CSS family,
     weight, style]. The server's list (lib/memberIds.js FONT_GROUPS) is the same, in the same order. BEFORE: the digital card
     editor's 31, loaded from Google Fonts. */
  var FONTS = [
    ["allison", "Allison", "SIGNATURE"], ["hurricane", "Hurricane", "SIGNATURE"], ["qwitchergrypen", "Qwitcher Grypen", "SIGNATURE"],
    ["herrvonmuellerhoff", "Herr Von Muellerhoff", "SIGNATURE"], ["babylonica", "Babylonica", "SIGNATURE"], ["monsieurladoulaise", "Monsieur La Doulaise", "SIGNATURE"],
    ["mrssaintdelafield", "Mrs Saint Delafield", "SIGNATURE"], ["sassyfrass", "Sassy Frass", "SIGNATURE"], ["inspiration", "Inspiration", "SIGNATURE"],
    ["mrdafoe", "Mr Dafoe", "SIGNATURE"],
    ["parisienne", "Parisienne", "SCRIPT"], ["greatvibes", "Great Vibes", "SCRIPT"], ["allura", "Allura", "SCRIPT"], ["italianno", "Italianno", "SCRIPT"],
    ["tangerine", "Tangerine", "SCRIPT"], ["sacramento", "Sacramento", "SCRIPT"], ["lobster", "Lobster", "SCRIPT"], ["lobstertwo", "Lobster Two", "SCRIPT", 700, "italic"],
    ["pacifico", "Pacifico", "SCRIPT"], ["yellowtail", "Yellowtail", "SCRIPT"], ["kaushanscript", "Kaushan Script", "SCRIPT"], ["courgette", "Courgette", "SCRIPT"],
    ["dancingscript", "Dancing Script", "SCRIPT"], ["fondamento", "Fondamento", "SCRIPT"]
  ].map(function (f) { return [f[0], f[1], f[2], "'BFSig " + f[1] + "', cursive", f[3] || 400, f[4] || "normal"]; });
  var FONT_GROUPS = ["SIGNATURE", "SCRIPT"];
  /* A card saved with one of PID's fonts keeps it, drawn with the font if this device has it and a script face if not (nothing
     is fetched); the four PID shares with the 24 are the self-hosted ones. */
  var LEGACY = { "default": "Default", orbitron: "Orbitron", exo2: "Exo 2", rajdhani: "Rajdhani", audiowide: "Audiowide", syncopate: "Syncopate",
    cormorant: "Cormorant Garamond", playfair: "Playfair Display", cinzel: "Cinzel", imfell: "IM Fell English", baskerville: "Libre Baskerville",
    bebas: "Bebas Neue", oswald: "Oswald", anton: "Anton", blackhan: "Black Han Sans", righteous: "Righteous", dancing: "Dancing Script", satisfy: "Satisfy",
    montserrat: "Montserrat", raleway: "Raleway", poppins: "Poppins", nunito: "Nunito", lato: "Lato", vt323: "VT323", pressstart: "Press Start 2P",
    permanentmarker: "Permanent Marker", russoone: "Russo One", bungee: "Bungee" };
  var DEFAULT_FONT = "allison";
  var STAR = "M50,2 L54.21,39.84 L69.09,30.91 L60.16,45.79 L98,50 L60.16,54.21 L69.09,69.09 L54.21,60.16 L50,98 L45.79,60.16 L30.91,69.09 L39.84,54.21 L2,50 L39.84,45.79 L30.91,30.91 L45.79,39.84 Z";
  var uid = 0, fontCss = null, fontLoads = {};

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
  function hex(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) { var x = hex(a), y = hex(b); return "#" + [0, 1, 2].map(function (i) { return ("0" + Math.round(x[i] * t + y[i] * (1 - t)).toString(16)).slice(-2); }).join(""); }
  function rgba(h, a) { var x = hex(h); return "rgba(" + x[0] + "," + x[1] + "," + x[2] + "," + a + ")"; }
  /* fontOf(id): [id, name, group, family, weight, style]; a legacy id keeps its name, drawn with a local face or a script one. */
  function fontOf(v) {
    for (var i = 0; i < FONTS.length; i++) if (FONTS[i][0] === v) return FONTS[i];
    if (v === "dancing") return [v, "Dancing Script", "LEGACY", "'BFSig Dancing Script', cursive", 400, "normal"];
    if (Object.prototype.hasOwnProperty.call(LEGACY, v)) return [v, LEGACY[v], "LEGACY", v === "default" ? "inherit" : "'" + LEGACY[v] + "', 'BFSig Allison', cursive", 400, "normal"];
    return fontOf(DEFAULT_FONT);
  }
  /* The one CSS file of @font-face rules (a browser downloads a face only when text uses it), and loadFont(id) -> Promise once
     that face is ready, so a card loads only its own font. */
  function fontStyles() {
    if (fontCss || typeof document === "undefined") return;
    fontCss = document.createElement("link");
    fontCss.rel = "stylesheet"; fontCss.href = "/css/bf-signature-fonts.css"; fontCss.id = "bf-sig-fonts";
    document.head.appendChild(fontCss);
  }
  function loadFont(v) {
    fontStyles();
    var f = fontOf(v);
    if (fontLoads[f[0]]) return fontLoads[f[0]];
    var ready = fontCss && !fontCss.sheet ? new Promise(function (res) { fontCss.addEventListener("load", res); fontCss.addEventListener("error", res); setTimeout(res, 3000); }) : Promise.resolve();
    fontLoads[f[0]] = ready.then(function () {
      return document.fonts && document.fonts.load && f[2] !== "LEGACY" ? document.fonts.load(f[5] + " " + f[4] + " 30px " + f[3].split(",")[0]).catch(function () { return []; }) : [];
    });
    return fontLoads[f[0]];
  }
  function inkStops(ink, c) { return ink === "gold" ? INK_STOPS.gold : ink === "card" ? [mix(c[0], "#ffffff", 0.45), c[0], c[1]] : INK_STOPS.silver; }
  function parse(input) {
    var s = String(input == null ? "" : input).trim().toUpperCase().replace(/\s+/g, "");
    if (!/^BF-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/.test(s)) return { reason: "format" };
    var e = s.slice(3, 7) + s.slice(8, 12), sum = 0;
    for (var i = 0; i < 7; i++) sum += WEIGHTS[i] * ALPHABET.indexOf(e.charAt(i));
    return ALPHABET.charAt(sum % 32) === e.charAt(7) ? { number: s } : { reason: "check" };
  }
  function monthYear(iso) { var d = iso ? new Date(iso) : null; return d && !isNaN(d) ? ("0" + (d.getUTCMonth() + 1)).slice(-2) + " / " + d.getUTCFullYear() : ""; }
  function firstName(name, handle) { var n = String(name || "").trim().split(/\s+/)[0]; return n || (handle ? "@" + handle : "this member"); }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function api(path, method, body) {
    var h = { "Content-Type": "application/json" }, t = token();
    if (t) h.Authorization = "Bearer " + t;
    return fetch(API + path, { method: method || "GET", headers: h, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; }); });
  }
  var reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function css() {
    if (document.getElementById("bfid-css")) return;
    var s = document.createElement("style");
    s.id = "bfid-css";
    s.textContent = [
      ".bfid-box{position:relative;width:100%;aspect-ratio:1.586/1;perspective:1600px;-webkit-tap-highlight-color:transparent}",
      ".bfid-inner{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.2,.7,.2,1);cursor:pointer}",
      ".bfid-box.is-flipped .bfid-inner{transform:rotateY(180deg)}",
      "@media (prefers-reduced-motion: reduce){.bfid-inner{transition:none}}",
      ".bfid-face{position:absolute;inset:0;-webkit-backface-visibility:hidden;backface-visibility:hidden;border-radius:calc(14px * var(--k,1));overflow:hidden;",
      "border:1px solid rgba(255,255,255,.14);box-shadow:0 18px 50px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.4)}",
      ".bfid-back{transform:rotateY(180deg)}",
      ".bfid-draw{position:absolute;left:0;top:0;width:600px;height:378px;transform-origin:0 0;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#e6eaf5;overflow:hidden}",
      ".bfid-draw *{box-sizing:border-box}",
      ".bfid-abs{position:absolute}",
      ".bfid-brand{font:900 15px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.16em;-webkit-background-clip:text;background-clip:text;color:transparent}",
      ".bfid-kicker{font:700 8.5px/1.25 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.22em;color:rgba(230,234,245,.72);text-align:right}",
      ".bfid-label{font:700 7.5px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.18em;color:rgba(230,234,245,.5);text-transform:uppercase}",
      ".bfid-idno{font:700 17px/1 ui-monospace,\"SFMono-Regular\",Consolas,\"Liberation Mono\",monospace;color:#F2C46B;letter-spacing:.08em}",
      ".bfid-name{font:900 25px/1.05 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:290px}",
      ".bfid-handle{font:600 13px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfid-dv{font:600 11.5px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#e6eaf5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px}",
      ".bfid-sig{position:absolute;white-space:nowrap;mix-blend-mode:screen;pointer-events:none;line-height:1;transform-origin:50% 50%;user-select:none}",
      ".bfid-sig.is-editable{pointer-events:auto;cursor:grab;touch-action:none}",
      /* PIDB 2026-12-20: the signature's parts, the ghost, and no saving, dragging or selecting on any card. BEFORE: none */
      ".bfid-box,.bfid-box *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-user-drag:none}",
      ".bfid-box img{pointer-events:none}",
      ".bfid-sigt{display:block;-webkit-background-clip:text;background-clip:text;color:transparent;padding:0 .08em}",
      ".bfid-sigart{display:block;overflow:visible}",
      ".bfid-sigimg{display:block;background:center/100% 100% no-repeat}",
      ".bfid-flourish{position:absolute;left:-6%;width:112%;overflow:visible;pointer-events:none}",
      ".bfid-ghost{position:absolute;pointer-events:none;filter:grayscale(1) contrast(1.15);opacity:.3;mix-blend-mode:screen;background-repeat:no-repeat}",
      ".bfid-holo{position:absolute;inset:0;pointer-events:none;mix-blend-mode:color-dodge;opacity:.34;",
      "background:radial-gradient(circle at var(--mx,30%) var(--my,30%),rgba(255,255,255,.55),rgba(255,255,255,0) 38%),",
      "linear-gradient(115deg,rgba(255,92,122,.0) 20%,rgba(255,92,122,.35) 32%,rgba(242,196,107,.35) 42%,rgba(52,229,161,.35) 52%,rgba(34,211,238,.35) 62%,rgba(124,92,255,.35) 72%,rgba(124,92,255,0) 84%);",
      "background-size:100% 100%,220% 220%;background-position:0 0,var(--gx,40%) var(--gy,40%)}",
      ".bfid-bc{position:absolute;display:flex;align-items:center;gap:8px;padding:0;border:0;background:transparent;cursor:pointer;color:rgba(255,255,255,.6);font:800 8.5px/1.15 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.16em;text-align:left}",
      ".bfid-orb{position:relative;flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;",
      "background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.28),rgba(255,255,255,.06) 60%);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}",
      ".bfid-orb::before{content:\"\";position:absolute;inset:-2px;border-radius:50%;padding:2px;background:conic-gradient(var(--a),var(--b),var(--c),var(--a));",
      "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);animation:bfid-spin 3.2s linear infinite}",
      ".bfid-orb::after{content:\"\";position:absolute;inset:-6px;border-radius:50%;box-shadow:0 0 18px var(--a);opacity:.55;pointer-events:none}",
      "@keyframes bfid-spin{to{transform:rotate(360deg)}}",
      "@media (prefers-reduced-motion: reduce){.bfid-orb::before{animation:none}}",
      /* the viewer, the locked panel and the compatibility screen */
      ".bfid-ov{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:calc(56px + env(safe-area-inset-top,0px)) 16px calc(20px + env(safe-area-inset-bottom,0px));",
      "background:rgba(5,7,15,.62);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);overflow-y:auto;color:#e6eaf5;font:500 15px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfid-ov[hidden]{display:none}",
      ".bfid-x{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));right:12px;width:44px;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.16);background:rgba(18,26,54,.8);color:#e6eaf5;display:flex;align-items:center;justify-content:center;cursor:pointer}",
      ".bfid-stage{width:min(560px,92vw);flex:none}",
      ".bfid-hint{margin:0;font-size:13px;color:#a9b3cc;text-align:center}",
      ".bfid-grad{display:block;width:min(560px,92vw);min-height:52px;padding:10px 18px;border:0;border-radius:16px;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font:800 16px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer;text-align:center}",
      ".bfid-grad small{display:block;margin-top:3px;font:600 12.5px/1.25 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:rgba(5,7,15,.78)}",
      ".bfid-muted{width:min(560px,92vw);margin:0;padding:12px 14px;border-radius:14px;background:rgba(18,26,54,.7);color:#a9b3cc;font-size:14px;text-align:center}",
      ".bfid-panel{width:min(460px,92vw);padding:22px 20px;border-radius:18px;background:rgba(10,15,35,.94);border:1px solid rgba(255,255,255,.1);text-align:center}",
      ".bfid-panel p{margin:0 0 16px;font-size:15px;line-height:1.45}",
      ".bfid-panel a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;border-radius:14px;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font-weight:800;text-decoration:none}",
      ".bfid-chip{display:inline-flex;align-items:center;gap:7px;height:30px;margin-top:8px;padding:0 12px 0 9px;border-radius:15px;border:1px solid rgba(34,211,238,.45);background:rgba(34,211,238,.08);",
      "color:#cfefff;font:800 11px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.14em;cursor:pointer}",
      ".bfid-chip svg{flex:none}",
      ".bfid-chip-row{display:flex;justify-content:center}",
      ".bfid-chip-row.is-left{justify-content:flex-start}",
      /* compatibility */
      ".bfc-wrap{width:min(560px,94vw);display:flex;flex-direction:column;gap:14px;align-self:center;margin:auto 0}",
      ".bfc-top{display:flex;align-items:center;justify-content:center;gap:16px}",
      ".bfc-person{display:flex;flex-direction:column;align-items:center;gap:6px;width:110px;text-align:center}",
      ".bfc-person img,.bfc-person .bfc-ini{width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid rgba(34,211,238,.6);background:#121a36;display:flex;align-items:center;justify-content:center;font-weight:800}",
      ".bfc-person b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px}",
      ".bfc-person span{font-size:12px;color:#a9b3cc}",
      ".bfc-ring{position:relative;width:118px;height:118px;flex:none}",
      ".bfc-ring svg{display:block}",
      ".bfc-ring .bfc-num{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:900 30px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfc-ring .bfc-num small{margin-top:4px;font:800 9px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.24em;color:#a9b3cc}",
      ".bfc-verdict{margin:0;text-align:center;font:800 19px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfc-sub{margin:-8px 0 0;text-align:center;color:#a9b3cc;font-size:14px}",
      ".bfc-bars{display:flex;flex-direction:column;gap:9px;padding:14px;border-radius:16px;background:rgba(18,26,54,.7)}",
      ".bfc-bar{display:grid;grid-template-columns:104px 1fr 32px;align-items:center;gap:10px;font-size:13px}",
      ".bfc-track{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}",
      ".bfc-fill{height:100%;border-radius:4px;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF)}",
      ".bfc-sec{border-radius:14px;background:rgba(18,26,54,.7);overflow:hidden}",
      ".bfc-sec summary{list-style:none;display:flex;align-items:center;justify-content:space-between;min-height:48px;padding:0 14px;font-weight:700;cursor:pointer}",
      ".bfc-sec summary::-webkit-details-marker{display:none}",
      ".bfc-sec[open] summary .bfc-chev{transform:rotate(180deg)}",
      ".bfc-sec .bfc-body{padding:0 14px 14px;font-size:14px;line-height:1.5;color:#cfd6e8}",
      ".bfc-sec ul{margin:0;padding-left:18px}",
      ".bfc-sec dl{margin:0}.bfc-sec dt{margin-top:8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#7f8bb0}.bfc-sec dd{margin:2px 0 0}",
      ".bfc-ask{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:14px;border:1px solid rgba(242,196,107,.5);color:#F2C46B;font-weight:700;text-decoration:none;text-align:center;padding:0 14px}",
      ".bfc-foot{margin:0;font-size:12px;color:#7f8bb0;text-align:center}",
      ".bfc-load{text-align:center;color:#a9b3cc}"
    ].join("");
    document.head.appendChild(s);
  }

  /* ── the drawing ── */
  function seeded(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  function security(c) {
    var out = '<svg class="bfid-abs" style="left:0;top:0;opacity:.5" width="600" height="378" viewBox="0 0 600 378" aria-hidden="true">';
    [[118, 300, 70], [470, 92, 86], [560, 330, 56]].forEach(function (r) {
      for (var i = 0; i < 18; i++) out += '<ellipse cx="' + r[0] + '" cy="' + r[1] + '" rx="' + r[2] + '" ry="' + (r[2] * 0.36).toFixed(1) + '" transform="rotate(' + (i * 10) + ' ' + r[0] + ' ' + r[1] + ')" fill="none" stroke="' + rgba(c[1], 0.22) + '" stroke-width=".6"/>';
    });
    for (var j = 0; j < 14; j++) {
      var y0 = 20 + j * 25, pts = [];
      for (var x = 0; x <= 600; x += 12) pts.push(x + "," + (y0 + Math.sin((x / 600) * Math.PI * 4 + j * 0.7) * 7).toFixed(1));
      out += '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + rgba(j % 2 ? c[0] : c[2], 0.16) + '" stroke-width=".7"/>';
    }
    return out + "</svg>";
  }
  function imagery(kind, c, id, banner) {
    var g = "bfidg" + id;
    var grad = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".5" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient></defs>';
    var box = 'class="bfid-abs" style="left:' + (600 - 348 - 6) + 'px;top:' + ((378 - 348) / 2) + 'px;opacity:.15" width="348" height="348" viewBox="0 0 100 100" aria-hidden="true"';
    if (kind === "banner" && safeUrl(banner)) {
      return '<div class="bfid-abs" style="right:0;top:0;width:348px;height:378px;opacity:.18;background:url(\'' + esc(banner) + '\') center/cover;' +
        '-webkit-mask-image:linear-gradient(90deg,transparent,#000 45%);mask-image:linear-gradient(90deg,transparent,#000 45%)"></div>';
    }
    if (kind === "constellation") {
      var rnd = seeded(String(id)), pts = [], s = '<svg ' + box + '>' + grad;
      for (var i = 0; i < 11; i++) pts.push([12 + rnd() * 76, 12 + rnd() * 76]);
      for (var k = 1; k < pts.length; k++) s += '<line x1="' + pts[k - 1][0].toFixed(1) + '" y1="' + pts[k - 1][1].toFixed(1) + '" x2="' + pts[k][0].toFixed(1) + '" y2="' + pts[k][1].toFixed(1) + '" stroke="url(#' + g + ')" stroke-width=".6"/>';
      pts.forEach(function (p, n) { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (n % 3 ? 1.3 : 2.2) + '" fill="url(#' + g + ')"/>'; });
      return s + '<circle cx="50" cy="50" r="48" fill="none" stroke="url(#' + g + ')" stroke-width=".5"/></svg>';
    }
    if (kind === "triangle") {
      return '<svg ' + box + '>' + grad + '<path d="M50,6 L94,84 L6,84 Z" fill="none" stroke="url(#' + g + ')" stroke-width="1.6"/>' +
        '<path d="M50,30 L73,72 L27,72 Z" fill="url(#' + g + ')" opacity=".5"/><circle cx="50" cy="60" r="8" fill="none" stroke="url(#' + g + ')" stroke-width="1.2"/>' +
        '<circle cx="50" cy="56" r="47" fill="none" stroke="url(#' + g + ')" stroke-width=".5" stroke-dasharray="1 2"/></svg>';
    }
    return '<svg ' + box + '>' + grad + '<circle cx="50" cy="50" r="48.5" fill="none" stroke="url(#' + g + ')" stroke-width=".7"/>' +
      '<circle cx="50" cy="50" r="44.5" fill="none" stroke="url(#' + g + ')" stroke-width=".7" stroke-dasharray=".8 1.6"/>' +
      '<path d="' + STAR + '" fill="url(#' + g + ')"/></svg>';
  }
  function badge(c, id) {
    var g = "bfidb" + id;
    return '<svg width="18" height="18" viewBox="0 0 24 24" aria-label="Verified" style="flex:none;margin-left:7px;vertical-align:-2px"><defs><linearGradient id="' + g + '" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient></defs>' +
      '<path d="M12 1.5l2.6 2 3.2-.3 1 3.1 2.8 1.6-.9 3.1.9 3.1-2.8 1.6-1 3.1-3.2-.3-2.6 2-2.6-2-3.2.3-1-3.1-2.8-1.6.9-3.1-.9-3.1 2.8-1.6 1-3.1 3.2.3z" fill="url(#' + g + ')"/>' +
      '<path d="M7.5 12.2l3 3 6-6.2" fill="none" stroke="#05070f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function smallStar(c) { return '<svg width="18" height="18" viewBox="0 0 100 100" aria-hidden="true"><path d="' + STAR + '" fill="' + c[0] + '"/></svg>'; }
  function initials(n) { var w = String(n || "?").trim().split(/\s+/); return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : "")).toUpperCase(); }

  function front(d, id, o) {
    var card = d.card || {}, c = (COLOURS[card.colour] || COLOURS.bizforce).c, h = d.holder || {};
    var base = "linear-gradient(135deg,#0a0e22 0%,#0d1230 52%," + mix(c[1], "#0a0c1c", 0.3) + " 100%)";
    var photo = safeUrl(card.photo_url) || safeUrl(h.photo);
    var show = card.show || {};
    var details = [];
    if (show.business !== false && card.business) details.push(["Business", card.business]);
    if (show.title !== false && card.title) details.push(["Title", card.title]);
    if (show.city !== false && card.city) details.push(["City", card.city]);
    if (show.since !== false && h.member_since) details.push(["Member since", monthYear(h.member_since)]);
    if (show.sun !== false && d.sun) details.push(["Astrology", d.sun]);   // PIDB 2026-12-20: the label. BEFORE: "Sun sign"
    var grid = details.map(function (x, i) {
      return '<div class="bfid-abs" style="left:' + (210 + (i % 2) * 150) + 'px;top:' + (180 + Math.floor(i / 2) * 36) + 'px;width:140px"><div class="bfid-label">' + esc(x[0]) + '</div><div class="bfid-dv">' + esc(x[1]) + "</div></div>";
    }).join("");
    var stops = inkStops(card.ink, c);
    var f = fontOf(card.font || DEFAULT_FONT);
    var sigText = card.signature || h.name || "";
    var bc = o.businessCard && d.business_card ? '<button type="button" class="bfid-bc" data-bfid="business" style="right:94px;bottom:28px;--a:' + c[0] + ';--b:' + c[1] + ';--c:' + c[2] + '" aria-label="Open my business card">' +
      '<span class="bfid-orb"><svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><rect x=".8" y=".8" width="18.4" height="12.4" rx="2" fill="none" stroke="#fff" stroke-width="1.4"/>' +
      '<path d="M8 4.3v5.4l4.6-2.7z" fill="#fff"/></svg></span><span>BUSINESS<br>CARD</span></button>' : "";
    return '<div class="bfid-draw" style="background:' + base + '">' + security(c) + imagery(card.imagery, c, id, h.banner) +
      // the top band: 17% of the height (64 of 378)
      '<div class="bfid-abs" style="left:22px;top:20px;display:flex;align-items:center;gap:8px">' + smallStar(c) +
        '<span class="bfid-brand" style="background-image:linear-gradient(90deg,' + c[0] + ',' + c[1] + ',' + c[2] + ')">BIZFORCE AI</span></div>' +
      '<div class="bfid-abs bfid-kicker" style="right:22px;top:17px">MEMBER<br>IDENTIFICATION</div>' +
      '<div class="bfid-abs" style="left:22px;right:22px;top:63px;height:1px;background:linear-gradient(90deg,' + rgba(c[0], 0.7) + ',' + rgba(c[2], 0.15) + ')"></div>' +
      // the left column: 30% of the width
      '<div class="bfid-abs" style="left:26px;top:84px;width:132px;height:176px;border-radius:7px;border:1.5px solid ' + c[0] + ';overflow:hidden;background:#121a36;display:flex;align-items:center;justify-content:center;font:800 36px/1 system-ui,sans-serif;color:' + c[0] + '">' +
        (photo ? '<img src="' + esc(photo) + '" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block">' : esc(initials(h.name))) + "</div>" +
      '<div class="bfid-abs" style="left:26px;top:318px;width:150px;height:1px;background:rgba(230,234,245,.45)"></div>' +
      '<div class="bfid-abs bfid-label" style="left:26px;top:325px">Signature</div>' +
      // the right column
      '<div class="bfid-abs" style="left:210px;top:84px"><div class="bfid-label" style="color:rgba(242,196,107,.75);font-family:ui-monospace,Consolas,monospace">ID NO</div><div class="bfid-idno" style="margin-top:4px">' + esc(d.id_number || "") + "</div></div>" +
      '<div class="bfid-abs" style="left:210px;top:122px;display:flex;align-items:center"><span class="bfid-name">' + esc(h.name || "") + "</span>" + badge(c, id) + "</div>" +
      (h.handle ? '<div class="bfid-abs bfid-handle" style="left:210px;top:152px;color:' + c[0] + '">@' + esc(h.handle) + "</div>" : "") +
      grid +
      ghost(card, photo) +
      bc +
      signature(card, sigText, f, stops, id, o) +
      '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="bfidink' + id + '"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter></svg>' +
      (card.finish === "matte" ? "" : '<div class="bfid-holo"></div>') +
      "</div>";
  }
  /* PIDB 2026-12-20: the ghost: the person cut out (card.ghost_url, a transparent PNG), or the photo in a soft oval. Never a
     square. Grayscale, contrast raised, 30%, screen blend, at the bottom right. BEFORE: the photo as a grey square. */
  function ghost(card, photo) {
    var cut = safeUrl(card.ghost_url);
    if (cut) return '<div class="bfid-ghost" data-bfid="ghost" data-ghost="cutout" style="right:10px;bottom:0;width:120px;height:160px;background-image:url(\'' + esc(cut) + '\');background-position:right bottom;background-size:contain"></div>';
    if (!photo) return "";
    var m = "radial-gradient(ellipse 50% 50% at 50% 50%,#000 42%,transparent 72%)";
    return '<div class="bfid-ghost" data-bfid="ghost" data-ghost="oval" style="right:16px;bottom:10px;width:96px;height:128px;background-image:url(\'' + esc(photo) + '\');background-position:center;background-size:cover;' +
      '-webkit-mask-image:' + m + ';mask-image:' + m + '"></div>';
  }
  /* The signature: typed (the text in its font, filled with the ink gradient), drawn or uploaded (the owner's own vector,
     o.art.kind "svg", or their traced-upload fallback picture, "png", filled with the ink through a mask), or for a visitor
     the server's protected picture ("image"). Size: typed 30 px x Size; drawn or uploaded 1.25 x that tall. */
  function signature(card, text, f, stops, id, o) {
    var mode = card.sig_mode || "type", art = o.art || null, size = card.size || 1, fs = Math.round(30 * size);
    var g = "bfidsg" + id, grad = "linear-gradient(100deg," + stops[0] + " 0%," + stops[1] + " 45%," + stops[2] + " 100%)", inner = "", kind = "type";
    if ((mode === "draw" || mode === "upload" || mode === "image") && art && art.w > 0 && art.h > 0) {
      var hh = Math.round(fs * 1.25), ww = Math.round(hh * art.w / art.h);
      if (ww > 540) { hh = Math.round(hh * 540 / ww); ww = 540; }
      kind = art.kind;
      if (art.kind === "svg") {
        inner = '<svg class="bfid-sigart" width="' + ww + '" height="' + hh + '" viewBox="0 0 ' + art.w + " " + art.h + '" aria-hidden="true" focusable="false"><defs><linearGradient id="' + g + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + art.w + '" y2="' + (art.h * 0.4).toFixed(1) + '">' +
          '<stop offset="0" stop-color="' + stops[0] + '"/><stop offset=".45" stop-color="' + stops[1] + '"/><stop offset="1" stop-color="' + stops[2] + '"/></linearGradient></defs>' +
          art.ds.map(function (d) { return '<path d="' + esc(d) + '" fill="url(#' + g + ')"/>'; }).join("") + "</svg>";
      } else if (art.kind === "png") {
        var mk = "url('" + esc(art.url) + "') center/100% 100% no-repeat";
        inner = '<div class="bfid-sigimg" style="width:' + ww + "px;height:" + hh + "px;background:" + grad + ";-webkit-mask:" + mk + ";mask:" + mk + '"></div>';
      } else {
        inner = '<div class="bfid-sigimg" style="width:' + ww + "px;height:" + hh + "px;background-image:url('" + esc(art.url) + "')\"></div>";
      }
    } else {
      if (!text) return "";
      inner = '<span class="bfid-sigt" style="font-family:' + esc(f[3]) + ";font-weight:" + f[4] + ";font-style:" + f[5] + ";background-image:" + grad + '">' + esc(text) + "</span>";
    }
    var fl = "";
    if (card.flourish === true) {
      var top = kind === "type" ? "top:82%;height:.36em" : "top:calc(100% - 3px);height:" + Math.max(8, Math.round(fs * 0.3)) + "px";
      fl = '<svg class="bfid-flourish" data-bfid="flourish" style="' + top + '" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        '<path d="M2 12 C22 3 46 4 60 10 S86 19 98 5" fill="none" stroke="' + stops[1] + '" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
        '<path d="M10 16 C32 10 62 19 92 11" fill="none" stroke="' + stops[1] + '" stroke-opacity=".55" stroke-width="1" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
    }
    return '<div class="bfid-sig' + (o.editable ? " is-editable" : "") + '" data-bfid="sig" data-sig="' + kind + '" draggable="false" style="left:' + (card.x == null ? 50 : card.x) + "%;top:" + (card.y == null ? 86 : card.y) + "%;" +
      "font-size:" + fs + "px;transform:translate(-50%,-50%) rotate(" + (card.angle == null ? -6 : card.angle) + "deg);filter:url(#bfidink" + id + ')">' + inner + fl + "</div>";
  }
  function qrSvg(text, size) {
    if (!window.QRCode || !window.QRCode.create) return '<div style="width:' + size + 'px;height:' + size + 'px;background:#fff"></div>';
    var q = window.QRCode.create(text, { errorCorrectionLevel: "M" }), n = q.modules.size, data = q.modules.data, quiet = 2, total = n + quiet * 2, d = "";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (data[y * n + x]) d += "M" + (x + quiet) + "," + (y + quiet) + "h1v1h-1z";
    return '<svg class="bfid-qr" width="' + size + '" height="' + size + '" viewBox="0 0 ' + total + " " + total + '" shape-rendering="crispEdges" role="img" aria-label="QR code: ' + esc(text) + '"><rect width="' + total + '" height="' + total + '" fill="#fff"/><path d="' + d + '" fill="#05070f"/></svg>';
  }
  function barcode(num) {
    var s = "", x = 0, bits = String(num || "").split("").map(function (ch) { var v = ALPHABET.indexOf(ch); return v < 0 ? 7 : v; });
    bits.forEach(function (v) { for (var k = 0; k < 5; k++) { var w = (v >> k) & 1 ? 3 : 1.4; s += '<rect x="' + x.toFixed(1) + '" y="0" width="' + w + '" height="34" fill="#e6eaf5"/>'; x += w + 1.8; } });
    return '<svg width="' + Math.ceil(x) + '" height="34" viewBox="0 0 ' + Math.ceil(x) + ' 34" aria-hidden="true">' + s + "</svg>";
  }
  function back(d, id) {
    var card = d.card || {}, c = (COLOURS[card.colour] || COLOURS.bizforce).c, h = d.holder || {};
    var url = SITE + "/id/" + (d.id_number || "");
    return '<div class="bfid-draw" style="background:linear-gradient(135deg,#0a0e22 0%,#0d1230 52%,' + mix(c[1], "#0a0c1c", 0.3) + ' 100%)">' + security(c) +
      '<div class="bfid-abs" style="left:0;right:0;top:26px;height:46px;background:linear-gradient(90deg,#05070f,#141a30,#05070f)"></div>' +
      '<div class="bfid-abs" style="left:26px;top:96px">' + barcode(d.id_number) + '<div class="bfid-idno" style="margin-top:8px;font-size:14px">' + esc(d.id_number || "") + "</div></div>" +
      '<div class="bfid-abs" style="right:26px;top:92px;padding:6px;border-radius:8px;background:#fff">' + qrSvg(url, 124) + "</div>" +
      '<div class="bfid-abs" style="left:26px;top:170px;width:380px">' +
        '<div style="display:flex;align-items:center;font:900 15px/1 system-ui,sans-serif;letter-spacing:.18em;color:' + c[0] + '">VERIFIED MEMBER' + badge(c, id + "b") + "</div>" +
        '<p style="margin:10px 0 0;font:500 12.5px/1.45 system-ui,sans-serif;color:#cfd6e8">Scan to verify ' + esc(d.id_number || "") + (h.handle ? " and open @" + esc(h.handle) + " on BizForce." : " on BizForce.") + "</p>" +
        '<p style="margin:12px 0 0;font:700 11px/1.5 ui-monospace,Consolas,monospace;color:#F2C46B">Issued ' + esc(monthYear(d.issued_at)) + '&nbsp;&nbsp;&middot;&nbsp;&nbsp;Renews monthly</p></div>' +
      '<p class="bfid-abs" style="left:26px;right:26px;bottom:20px;margin:0;font:500 10px/1.4 system-ui,sans-serif;color:rgba(230,234,245,.55)">This card shows BizForce membership only. It is not a government ID.</p>' +
      "</div>";
  }

  /* card(host, data, opts): opts.editable (the signature drags; dragging never flips), opts.onPlace(x, y) (percent),
     opts.businessCard (draw the button; default true), opts.onBusiness(url) */
  /* PIDB 2026-12-20: the owner's own handwritten signature (vector, or the traced-upload fallback) and visitors' protected
     pictures, each fetched once a page. BEFORE: none. */
  var ownArtP = null, imgArt = {};
  function readSvg(svg) {
    var vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(String(svg || "")), ds = [], re = /<path d="([MLQCZ0-9. -]+)"\/>/g, m;
    while ((m = re.exec(String(svg || "")))) ds.push(m[1]);
    return vb && ds.length ? { kind: "svg", ds: ds, w: Number(vb[1]), h: Number(vb[2]) } : null;
  }
  function ownArt(fresh) {
    if (fresh || !ownArtP) {
      ownArtP = api("/api/id/signature/me").then(function (r) {
        if (!r.ok || !r.body) return null;
        if (r.body.svg) return readSvg(r.body.svg);
        if (typeof r.body.png === "string" && r.body.png.indexOf("data:image/png;base64,") === 0) return { kind: "png", url: r.body.png, w: Number(r.body.w), h: Number(r.body.h) };
        return null;
      }, function () { return null; });
    }
    return ownArtP;
  }
  function visitorArt(holderId) {
    var k = String(holderId || "").toLowerCase();
    if (!/^[0-9a-f-]{36}$/.test(k)) return Promise.resolve(null);
    if (!imgArt[k]) {
      var t = token();
      imgArt[k] = !t ? Promise.resolve(null) : fetch(API + "/api/id/sigimg/" + encodeURIComponent(k), { headers: { Authorization: "Bearer " + t }, cache: "no-store" })
        .then(function (r) { return r.ok ? r.blob() : null; })
        .then(function (b) {
          if (!b || b.type !== "image/png") return null;
          var url = URL.createObjectURL(b);
          return new Promise(function (res) { var im = new Image(); im.onload = function () { res({ kind: "image", url: url, w: im.naturalWidth, h: im.naturalHeight }); }; im.onerror = function () { res(null); }; im.src = url; });
        }, function () { return null; });
    }
    return imgArt[k];
  }
  /* The whole signature (its flourish too) inside the card, 6 px in from every edge: moved in, and drawn smaller when it is
     wider or taller than the card itself (the saved size stays). */
  function keepInside(fr, sig, k) {
    if (!sig || !fr || !sig.getBoundingClientRect) return null;
    var R = fr.getBoundingClientRect();
    if (!R.width) return null;
    var m = 6 * k;
    function bounds() {
      var rs = [sig.getBoundingClientRect()], fl = sig.querySelector("[data-bfid=flourish]");
      if (fl) rs.push(fl.getBoundingClientRect());
      return { L: Math.min.apply(null, rs.map(function (x) { return x.left; })), T: Math.min.apply(null, rs.map(function (x) { return x.top; })),
        R: Math.max.apply(null, rs.map(function (x) { return x.right; })), B: Math.max.apply(null, rs.map(function (x) { return x.bottom; })) };
    }
    var b = bounds(), base = sig.style.transform.replace(/\s*scale\([^)]*\)/, ""), fit = Math.min(1, (R.width - 2 * m) / (b.R - b.L), (R.height - 2 * m) / (b.B - b.T));
    if (fit < 1) { sig.style.transform = base + " scale(" + (fit * 0.98).toFixed(3) + ")"; b = bounds(); }
    var dx = 0, dy = 0;
    if (b.L < R.left + m) dx = R.left + m - b.L; else if (b.R > R.right - m) dx = R.right - m - b.R;
    if (b.T < R.top + m) dy = R.top + m - b.T; else if (b.B > R.bottom - m) dy = R.bottom - m - b.B;
    if (!dx && !dy) return null;
    var x = parseFloat(sig.style.left) + dx / R.width * 100, y = parseFloat(sig.style.top) + dy / R.height * 100;
    sig.style.left = x + "%"; sig.style.top = y + "%";
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  }
  function saveGhost(fields) {
    return api("/api/id/me").then(function (r) {
      if (!r.ok || !r.body || !r.body.card || !r.body.card.show) return;
      var c = r.body.card; c.ghost_url = fields.ghost_url; c.ghost_from = fields.ghost_from;
      return api("/api/id/me/card", "PUT", { card: c });
    });
  }
  function card(host, data, opts) {
    css();
    opts = opts || {};
    var id = ++uid, flipped = false, d = data, art = null, artKey = "";
    var box = document.createElement("div");
    box.className = "bfid-box";
    box.innerHTML = '<div class="bfid-inner" role="button" tabindex="0" aria-label="BizForce ID card. Tap to flip."><div class="bfid-face bfid-front"></div><div class="bfid-face bfid-back"></div></div>';
    host.innerHTML = ""; host.appendChild(box);
    var inner = box.querySelector(".bfid-inner"), fr = box.querySelector(".bfid-front"), bk = box.querySelector(".bfid-back");
    function fit() {
      var w = box.clientWidth || W, k = w / W;
      box.style.setProperty("--k", k);
      Array.prototype.forEach.call(box.querySelectorAll(".bfid-draw"), function (el) { el.style.transform = "scale(" + k + ")"; });
    }
    var own = function () { return opts.own === true || d.self === true; };
    function paint() {
      var cd = d.card || {}, mode = cd.sig_mode || "type";
      fr.innerHTML = front(d, id, { editable: !!opts.editable, businessCard: opts.businessCard !== false && cd.business_button !== false, art: mode === "type" ? null : art });
      bk.innerHTML = back(d, id);
      fit();
      var sig = fr.querySelector("[data-bfid=sig]");
      if (sig && opts.editable) dragSig(sig);
      inside(false);
      if (mode === "type") loadFont(cd.font || DEFAULT_FONT).then(function () { inside(false); });
      else wantArt(mode);
      wantGhost();
    }
    function inside(report) {
      var sig = fr.querySelector("[data-bfid=sig]"), k = (box.clientWidth || W) / W, at = keepInside(fr, sig, k);
      if (at && report && opts.onPlace) opts.onPlace(at[0], at[1], true);
      return at;
    }
    /* the handwritten signature: the owner's vector, or a visitor's protected picture; the font version until it comes */
    function wantArt(mode) {
      var key = own() ? "own:" + mode : mode === "image" ? "img:" + (opts.holderId || "") : "";
      if (!key || key === artKey) return;
      artKey = key;
      var p = own() ? (opts.art ? Promise.resolve(opts.art()) : ownArt()) : mode === "image" ? visitorArt(opts.holderId) : Promise.resolve(null);
      p.then(function (a) { if (artKey !== key) return; art = a; if (a) paint(); });
    }
    /* the owner's ghost cut-out, made once for each ID photo (existing members get theirs the first time their card shows) */
    var ghostTried = {};
    function wantGhost() {
      var cd = d.card || {}, photo = safeUrl(cd.photo_url) || safeUrl((d.holder || {}).photo);
      if (!own() || !photo || cd.ghost_from === photo || ghostTried[photo] || opts.ghost === false) return;
      ghostTried[photo] = true;
      var go = function () {
        return window.BFGhost.ensure(photo).then(function (g) {
          var fields = { ghost_url: g.url, ghost_from: photo };
          if (d.card) { d.card.ghost_url = g.url; d.card.ghost_from = photo; }
          paint();
          return opts.onGhost ? opts.onGhost(fields) : saveGhost(fields);
        });
      };
      (window.BFGhost ? Promise.resolve() : new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/scripts/bf-ghost.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); }))
        .then(go).catch(function () { /* the oval stands */ });
    }
    var dragging = false;
    function dragSig(sig) {
      sig.addEventListener("pointerdown", function (e) {
        e.stopPropagation(); e.preventDefault();
        dragging = true; sig.setPointerCapture(e.pointerId); sig.style.cursor = "grabbing";
        function move(ev) {
          var r = fr.getBoundingClientRect();
          var x = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)), y = Math.max(0, Math.min(100, ((ev.clientY - r.top) / r.height) * 100));
          sig.style.left = x + "%"; sig.style.top = y + "%";
          if (opts.onPlace) opts.onPlace(Math.round(x * 10) / 10, Math.round(y * 10) / 10, false);
        }
        function up(ev) {
          sig.removeEventListener("pointermove", move); sig.removeEventListener("pointerup", up); sig.removeEventListener("pointercancel", up);
          sig.style.cursor = "";
          var r = fr.getBoundingClientRect();
          if (opts.onPlace) opts.onPlace(Math.round(Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100)) * 10) / 10,
            Math.round(Math.max(0, Math.min(100, ((ev.clientY - r.top) / r.height) * 100)) * 10) / 10, true);
          inside(true);   // PIDB 2026-12-20: never left hanging off the card. BEFORE: the pointer's place as it was
          setTimeout(function () { dragging = false; }, 0);
        }
        sig.addEventListener("pointermove", move); sig.addEventListener("pointerup", up); sig.addEventListener("pointercancel", up);
      });
      sig.addEventListener("click", function (e) { e.stopPropagation(); });
    }
    function flip() { flipped = !flipped; box.classList.toggle("is-flipped", flipped); }
    inner.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-bfid=business]") : null;
      if (b) { e.stopPropagation(); if (opts.onBusiness) opts.onBusiness(d.business_card); else openBusiness(d.business_card); return; }
      if (dragging) return;
      flip();
    });
    inner.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
    box.addEventListener("pointermove", function (e) {
      if ((d.card || {}).finish === "matte" || reduced.matches) return;
      var r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      box.style.setProperty("--mx", Math.round(x * 100) + "%"); box.style.setProperty("--my", Math.round(y * 100) + "%");
      box.style.setProperty("--gx", Math.round(x * 100) + "%"); box.style.setProperty("--gy", Math.round(y * 100) + "%");
      Array.prototype.forEach.call(box.querySelectorAll(".bfid-holo"), function (el) {
        el.style.setProperty("--mx", Math.round(x * 100) + "%"); el.style.setProperty("--my", Math.round(y * 100) + "%");
        el.style.setProperty("--gx", Math.round(x * 100) + "%"); el.style.setProperty("--gy", Math.round(y * 100) + "%");
      });
    });
    /* PIDB 2026-12-20: no right-click or long-press save, no dragging pictures out, no selecting, on every card. BEFORE: none */
    ["contextmenu", "dragstart", "selectstart"].forEach(function (t) { box.addEventListener(t, function (e) { e.preventDefault(); }); });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { fit(); inside(false); }) : null;
    if (ro) ro.observe(box); else window.addEventListener("resize", fit);
    paint();
    return { el: box, flip: flip, flipped: function () { return flipped; }, update: function (nd) { d = nd; paint(); if (flipped) box.classList.add("is-flipped"); }, fit: fit,
      setArt: function (a) { art = a; artKey = a ? "own:" + ((d.card || {}).sig_mode || "") : ""; paint(); }, inside: inside,
      destroy: function () { if (ro) ro.disconnect(); } };
  }

  /* The member's own business card, opened with a way back to the ID (card-view.html shows "Back to ID" for from=id). */
  function openBusiness(path) {
    if (typeof path !== "string" || !/^\/(c|card)\/[^\s"'<>?#]+$/.test(path)) return;
    var back = location.pathname + location.search;
    location.href = path + "?from=id&back=" + encodeURIComponent(back);
  }

  /* ── the overlays ── */
  var ov = null, ovFrom = null, ovClose = null;
  function overlay(label) {
    css();
    if (!ov) {
      ov = document.createElement("div");
      ov.className = "bfid-ov"; ov.id = "bfid-ov"; ov.hidden = true;
      ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true");
      document.body.appendChild(ov);
      ov.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeOverlay(); } });
      ov.addEventListener("click", function (e) { if (e.target === ov) closeOverlay(); });
    }
    ovFrom = document.activeElement;
    ov.setAttribute("aria-label", label);
    ov.innerHTML = '<button type="button" class="bfid-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    ov.querySelector(".bfid-x").addEventListener("click", closeOverlay);
    ov.hidden = false;
    document.documentElement.style.overflow = "hidden";
    if (!history.state || !history.state.bfidOverlay) { try { history.pushState({ bfidOverlay: true }, ""); } catch (e) { /* no history */ } }
    return ov;
  }
  function closeOverlay(fromPop) {
    if (!ov || ov.hidden) return;
    ov.hidden = true; ov.innerHTML = "";
    document.documentElement.style.overflow = "";
    if (ovClose) { var c = ovClose; ovClose = null; c(); }
    if (fromPop !== true && history.state && history.state.bfidOverlay) { try { history.back(); } catch (e) { /* none */ } }
    if (ovFrom && ovFrom.focus) { try { ovFrom.focus(); } catch (e) { /* gone */ } }
  }
  window.addEventListener("popstate", function () { if (ov && !ov.hidden) closeOverlay(true); });

  function openLocked(signedIn) {
    var o = overlay("BizForce ID");
    var p = document.createElement("div");
    p.className = "bfid-panel";
    p.innerHTML = "<p>Member ID cards are part of the BizForce membership. Join to see member IDs and get your own.</p>" +
      '<a href="/billing.html">See membership</a>';
    o.appendChild(p);
    o.querySelector(".bfid-x").focus();
  }

  function openViewer(data, vo) {
    vo = vo || {};
    var o = overlay("BizForce ID card");
    var stage = document.createElement("div"); stage.className = "bfid-stage"; o.appendChild(stage);
    var ctl = card(stage, data, { businessCard: true, holderId: vo.userId });
    var hint = document.createElement("p"); hint.className = "bfid-hint"; hint.textContent = "Tap the card to flip it"; o.appendChild(hint);
    var h = data.holder || {}, first = firstName(h.name, h.handle);
    if (!data.self && vo.viewerIsMember !== false && data.holder_member) {
      if (data.compat_open) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "bfid-grad"; b.id = "bfidCompat";
        b.innerHTML = "Check our compatibility<small>See how you and " + esc(first) + " mesh before you do business</small>";
        b.addEventListener("click", function () { openCompat(vo.userId, data); });
        o.appendChild(b);
      } else {
        var m = document.createElement("p"); m.className = "bfid-muted"; m.textContent = first + " has not opened compatibility readings"; o.appendChild(m);
      }
    }
    ovClose = function () { ctl.destroy(); };
    var inner = stage.querySelector(".bfid-inner"); if (inner) inner.focus();
    return ctl;
  }

  /* The chip under the name and handle, for an active member's profile only. */
  var chipCache = {};
  function mountChip(host, userId, mo) {
    mo = mo || {};
    if (!host || !/^[0-9a-f-]{36}$/i.test(String(userId || ""))) return Promise.resolve(null);
    /* One answer per member per page: the phone header re-draws on every tab change and mounts the chip again. */
    var key = String(userId).toLowerCase();
    if (!chipCache[key]) chipCache[key] = api("/api/id/of/" + encodeURIComponent(userId)).then(function (r) { if (!r.ok) delete chipCache[key]; return r; }, function (e) { delete chipCache[key]; throw e; });
    return chipCache[key].then(function (r) {
      if (!r.ok || !r.body || r.body.holder_member !== true) { host.innerHTML = ""; host.hidden = true; return null; }
      css();
      var data = r.body;
      host.hidden = false;
      host.innerHTML = '<button type="button" class="bfid-chip" aria-haspopup="dialog">' +
        '<svg width="18" height="13" viewBox="0 0 18 13" aria-hidden="true"><rect x=".7" y=".7" width="16.6" height="11.6" rx="2" fill="none" stroke="#22D3EE" stroke-width="1.3"/><rect x="3" y="3.4" width="4" height="5.4" rx=".8" fill="#22D3EE"/>' +
        '<path d="M9 4.4h6M9 6.6h4.5M9 8.8h5" stroke="#7C5CFF" stroke-width="1.2" stroke-linecap="round"/></svg>BIZFORCE ID</button>';
      host.querySelector(".bfid-chip").addEventListener("click", function () {
        if (data.locked) return openLocked(data.signed_in);
        openViewer(data, { userId: userId, viewerIsMember: true });
      });
      return data;
    }, function () { host.innerHTML = ""; host.hidden = true; return null; });
  }

  /* ── compatibility ── */
  function ring(score) {
    var r = 50, cx = 59, circ = 2 * Math.PI * r, off = circ * (1 - Math.max(0, Math.min(100, score)) / 100);
    return '<svg width="118" height="118" viewBox="0 0 118 118" aria-hidden="true"><defs><linearGradient id="bfcrg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset=".5" stop-color="#4F7BFF"/><stop offset="1" stop-color="#7C5CFF"/></linearGradient></defs>' +
      '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>' +
      '<circle cx="' + cx + '" cy="' + cx + '" r="' + r + '" fill="none" stroke="url(#bfcrg)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 ' + cx + " " + cx + ')"/></svg>';
  }
  function person(p, label) {
    var pic = safeUrl(p && p.photo) ? '<img src="' + esc(p.photo) + '" alt="">' : '<span class="bfc-ini">' + esc(initials(p && p.name)) + "</span>";
    return '<div class="bfc-person">' + pic + "<b>" + esc(label) + "</b><span>" + esc(p && p.sun ? p.sun + " Sun" : "Sun sign unknown") + "</span></div>";
  }
  function list(a) { return "<ul>" + (a || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }
  function who(p) {
    p = p || {};
    return "<dl><dt>Sign</dt><dd>" + esc(p.sign_line) + "</dd><dt>Disposition</dt><dd>" + esc(p.disposition) + "</dd><dt>Psychology</dt><dd>" + esc(p.psychology) +
      "</dd><dt>Under pressure</dt><dd>" + esc(p.under_pressure) + "</dd></dl>";
  }
  function compatHtml(b, first) {
    var r = b.reading, ppl = b.people || {}, names = b.subscore_names || {};
    var bars = ["communication", "trust", "money", "drive", "decisions"].map(function (k) {
      var v = (b.subscores || {})[k] || 0;
      return '<div class="bfc-bar"><span>' + esc(names[k] || k) + '</span><div class="bfc-track"><div class="bfc-fill" style="width:' + v + '%"></div></div><b>' + v + "</b></div>";
    }).join("");
    var secs = r ? [
      ["Who " + first + " is", who(r.who_they_are)], ["Who you are", who(r.who_you_are)], ["How you communicate", list(r.how_you_communicate)],
      ["Where you clash", list(r.where_you_clash)], ["How to resolve it", list(r.how_to_resolve)],
      ["How to work together", "<ul>" + (r.how_to_work_together || []).map(function (x) { return "<li><b>" + esc(x.you ? "You" : first) + ": " + esc(x.role) + ".</b> " + esc(x.why) + "</li>"; }).join("") + "</ul>"]
    ].map(function (s, i) {
      return '<details class="bfc-sec"' + (i === 0 ? " open" : "") + '><summary><span>' + esc(s[0]) + '</span><svg class="bfc-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></summary><div class="bfc-body">' + s[1] + "</div></details>";
    }).join("") : "";
    var pts = (b.read_points || []).join(", ").replace(/, ([^,]*)$/, " and $1");
    return '<div class="bfc-wrap" id="bfcWrap">' +
      '<div class="bfc-top">' + person(ppl.you, "You") + '<div class="bfc-ring">' + ring(b.score) + '<div class="bfc-num">' + esc(b.score) + "<small>MATCH</small></div></div>" + person(ppl.them, first) + "</div>" +
      (r ? '<p class="bfc-verdict">' + esc(r.verdict && r.verdict.line) + '</p><p class="bfc-sub">' + esc(r.verdict && r.verdict.sub) + "</p>" : "") +
      '<div class="bfc-bars">' + bars + "</div>" +
      (b.rising_note ? '<p class="bfc-foot">' + esc(b.rising_note) + "</p>" : "") +
      (r ? secs : '<p class="bfc-load" id="bfcLoad">Termaximus is reading both charts...</p>') +
      '<a class="bfc-ask" href="/oracle.html?ask=' + encodeURIComponent("What should I know about working with " + first + "?") + '">Ask Termaximus about working with ' + esc(first) + "</a>" +
      '<p class="bfc-foot">Read from both charts: ' + esc(pts) + ".</p></div>";
  }
  function openCompat(userId, data) {
    var h = (data && data.holder) || {}, first = firstName(h.name, h.handle);
    var o = overlay("Compatibility with " + first);
    var body = document.createElement("div"); body.className = "bfc-wrap"; body.innerHTML = '<p class="bfc-load">Reading both charts...</p>'; o.appendChild(body);
    function show(b) {
      if (b.available === false) {
        body.innerHTML = '<p class="bfid-muted">' + esc(b.message || "Compatibility is not available just now.") + "</p>" +
          (b.reason === "no_birth_data" && b.missing === "you" ? '<a class="bfc-ask" href="/oracle.html?profile=open">Add your birth details in your Oracle profile</a>' : "");
        return;
      }
      body.outerHTML = compatHtml(b, first);
      body = o.querySelector("#bfcWrap");
    }
    function fail(r) { body.innerHTML = '<p class="bfid-muted">' + esc((r && r.body && r.body.error) || "Compatibility is not available just now. Try again in a moment.") + "</p>"; }
    api("/api/compat/" + encodeURIComponent(userId)).then(function (r) {
      if (!r.ok) return fail(r);
      show(r.body);
      if (r.body.available === false || r.body.reading) return;
      return api("/api/compat/" + encodeURIComponent(userId), "POST").then(function (p) {
        if (!p.ok) { var l = o.querySelector("#bfcLoad"); if (l) l.textContent = (p.body && p.body.error) || "Termaximus could not finish this reading. Try again in a moment."; return; }
        show(p.body);
      });
    }, fail);
  }

  window.BFId = { card: card, openViewer: openViewer, openLocked: openLocked, mountChip: mountChip, openCompat: openCompat, closeOverlay: closeOverlay,
    parse: parse, api: api, loadFont: loadFont, fontOf: fontOf, openBusiness: openBusiness, COLOURS: COLOURS, IMAGERY: IMAGERY, FONTS: FONTS, FONT_GROUPS: FONT_GROUPS,
    LEGACY: LEGACY, DEFAULT_FONT: DEFAULT_FONT, INKS: INKS, INK_STOPS: INK_STOPS, inkStops: inkStops, STAR: STAR, ownArt: ownArt, readSvg: readSvg,
    _html: { front: front, back: back, compat: compatHtml, qr: qrSvg, signature: signature, ghost: ghost }, mix: mix };
})();
