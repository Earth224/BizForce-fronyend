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

   PIFX 2026-12-21 (the owner's spec-01): the layout is spec-01's grid (photo column 27%, body from 21% to 4% from the bottom);
   no default photo (the owner sees a dashed ADD PHOTO tile, a visitor an empty framed slot, and the ghost only with an ID
   photo); the signature sits on the line under the photo, fitted to its zone (at most 1.12 x its width and 62% of its height),
   then Size (80 to 115%) and Angle (-8 to 6 degrees) in place: it is never dragged and never leaves the line; the ink filter's
   region is wide enough for every swash; the code on the back is 37% of the card with SCAN ME above it and opens what the
   member chose; the full-size viewer is sideways by default with Upright and Show my code. BEFORE: PID's 30% column, the
   profile photo as a fallback, a draggable signature kept inside the card, a 124 px code at the right.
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
      /* PIFX 2026-12-21: the signature on its line (spec-01): typed text padded .4em so no swash is cut, a mark from the line's
         left end. BEFORE: centred on a dragged point, grabbable on the owner's card */
      ".bfid-sig{position:absolute;white-space:nowrap;mix-blend-mode:screen;pointer-events:none;line-height:1.15;user-select:none}",
      ".bfid-sig[data-sig=type]{left:calc(25.2px - .4em);bottom:calc(40.8px - .62em);transform-origin:.4em 80%}",
      ".bfid-sig.is-art{left:25.2px;bottom:37.4px;transform-origin:left bottom}",
      ".bfid-addph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;width:100%;border:0;padding:0;background:transparent;cursor:pointer;" +
        "font:800 10px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.18em;color:rgba(255,255,255,.62)}",
      ".bfid-addph svg{width:30%;height:auto;fill:none;stroke-width:1.6}",
      ".bfid-dv.is-add{color:rgba(230,234,245,.45);font-style:italic}",
      /* PIFX 2026-12-21: the full-size viewer (spec-01): the card sideways by default, the Upright and Show my code bar. BEFORE: upright only */
      ".bfid-ov.is-view{justify-content:flex-start;gap:0;padding:calc(10px + env(safe-area-inset-top,0px)) 0 0;overflow:hidden}",
      ".bfid-vstage{position:relative;flex:1;width:100%;min-height:0}",
      ".bfid-vcard{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);transition:transform .4s cubic-bezier(.2,.8,.2,1),width .4s}",
      ".bfid-vcard.is-side{transform:translate(-50%,-50%) rotate(90deg)}",
      "@media (prefers-reduced-motion: reduce){.bfid-vcard{transition:none}}",
      ".bfid-ov.is-view .bfid-hint{margin:10px 0 0;font:700 12px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase}",
      ".bfid-vbar{flex:none;width:100%;display:flex;gap:8px;padding:10px 14px calc(18px + env(safe-area-inset-bottom,0px));justify-content:center}",
      ".bfid-vbar button{min-height:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);color:#e6eaf5;font:800 13px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;display:flex;align-items:center;gap:7px;cursor:pointer}",
      ".bfid-vbar button svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}",
      ".bfid-vbar button.is-pri{border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f}",
      ".bfid-vacts{flex:none;width:100%;display:flex;justify-content:center;padding:0 14px}",
      /* PIDB 2026-12-20: the signature's parts, the ghost, and no saving, dragging or selecting on any card. BEFORE: none */
      ".bfid-box,.bfid-box *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-user-drag:none}",
      ".bfid-box img{pointer-events:none}",
      ".bfid-sigt{display:block;-webkit-background-clip:text;background-clip:text;color:transparent;padding:.4em}",   // PIFX 2026-12-21: padding .4em. BEFORE: 0 .08em, which cut swashes
      ".bfid-sigart{display:block;overflow:visible}",
      ".bfid-sigimg{display:block;background:center/100% 100% no-repeat}",
      ".bfid-flourish{position:absolute;left:-6%;width:112%;overflow:visible;pointer-events:none}",
      ".bfid-sig[data-sig=type] .bfid-flourish{left:.2em;width:calc(100% - .4em)}",   // PIFX 2026-12-21: under the text, not the padding. BEFORE: none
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
    // PIFX 2026-12-21: the ID photo only. BEFORE: the profile photo when the card had none
    var photo = safeUrl(card.photo_url);
    var show = card.show || {};
    var details = [];
    /* PIFX 2026-12-21: each of the five details has its own switch; an empty one is "Add your title" and so on on the owner's
       editable card only, and visitors never see the row. BEFORE: empty rows were left out for everyone */
    function detail(key, label, value, add) {
      if (show[key] === false) return;
      if (value) details.push([label, value, key]);
      else if (o.editable) details.push([label, add, key, true]);
    }
    detail("business", "Business", card.business, "Add your business");
    detail("title", "Title", card.title, "Add your title");
    detail("city", "City", card.city, "Add your city");
    detail("since", "Member since", h.member_since ? monthYear(h.member_since) : "", "Member since");
    detail("sun", "Astrology", d.sun, "Add your birth date in the Oracle");   // PIDB 2026-12-20: the label. BEFORE: "Sun sign"
    var grid = details.map(function (x, i) {
      return '<div class="bfid-abs" style="left:' + (197 + (i % 2) * 160) + 'px;top:' + (180 + Math.floor(i / 2) * 34) + 'px;width:150px"><div class="bfid-label">' + esc(x[0]) + '</div><div class="bfid-dv' + (x[3] ? ' is-add" data-bfid="add-' + x[2] : "") + '">' + esc(x[1]) + "</div></div>";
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
      /* PIFX 2026-12-21: spec-01's body (left 4.2%, top 21%, bottom 4%): the photo column 27% (148.4 px, 3:4), the signature zone
         under it with the line 30% up and SIGNATURE at the foot, the details column after a 4.2% gap (x 196.7).
         BEFORE: a 132 x 176 photo at 26,84 (the initials without one), the line at 318, the details at x 210 */
      '<div class="bfid-abs" data-bfid="photo" data-empty="' + (photo ? "0" : "1") + '" style="left:25.2px;top:79.4px;width:148.4px;height:197.9px;border-radius:7px;border:1.5px ' + (photo || !o.addPhoto ? "solid " : "dashed ") + rgba(c[0], 0.6) + ';overflow:hidden;background:' + (photo ? "#121a36" : "rgba(255,255,255,.04)") + '">' +
        (photo ? '<img src="' + esc(photo) + '" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block">' :
          o.addPhoto ? '<button type="button" class="bfid-addph" data-bfid="addphoto" aria-label="Add your ID photo"><svg viewBox="0 0 24 24" style="stroke:' + c[0] + '" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>ADD PHOTO</button>' : "") + "</div>" +
      '<div class="bfid-abs" data-bfid="sigline" style="left:25.2px;top:337.2px;width:160.3px;height:1px;background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,.15))"></div>' +
      '<div class="bfid-abs bfid-label" style="left:25.2px;bottom:18.5px;font-size:6.5px;letter-spacing:.22em">Signature</div>' +
      // the right column
      '<div class="bfid-abs" style="left:197px;top:84px"><div class="bfid-label" style="color:rgba(242,196,107,.75);font-family:ui-monospace,Consolas,monospace">ID NO</div><div class="bfid-idno" style="margin-top:4px">' + esc(d.id_number || "") + "</div></div>" +
      '<div class="bfid-abs" style="left:197px;top:122px;display:flex;align-items:center"><span class="bfid-name">' + esc(h.name || "") + "</span>" + badge(c, id) + "</div>" +
      (h.handle ? '<div class="bfid-abs bfid-handle" style="left:197px;top:152px;color:' + c[0] + '">@' + esc(h.handle) + "</div>" : "") +
      grid +
      ghost(card, photo) +
      bc +
      signature(card, sigText, f, stops, id, o) +
      // PIFX 2026-12-21: the filter's region is wide enough for every swash. BEFORE: the default region, which cut them
      '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="bfidink' + id + '" x="-30%" y="-60%" width="160%" height="220%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter></svg>' +
      (card.finish === "matte" ? "" : '<div class="bfid-holo"></div>') +
      "</div>";
  }
  /* PIDB 2026-12-20: the ghost: the person cut out (card.ghost_url, a transparent PNG), or the photo in a soft oval. Never a
     square. Grayscale, contrast raised, 30%, screen blend, at the bottom right. BEFORE: the photo as a grey square. */
  function ghost(card, photo) {
    var cut = safeUrl(card.ghost_url);
    if (!photo) return "";   // PIFX 2026-12-21: no ID photo, no ghost. BEFORE: a cut-out could show without one
    if (cut) return '<div class="bfid-ghost" data-bfid="ghost" data-ghost="cutout" style="right:10px;bottom:0;width:120px;height:160px;background-image:url(\'' + esc(cut) + '\');background-position:right bottom;background-size:contain"></div>';
    if (!photo) return "";
    var m = "radial-gradient(ellipse 50% 50% at 50% 50%,#000 42%,transparent 72%)";
    return '<div class="bfid-ghost" data-bfid="ghost" data-ghost="oval" style="right:16px;bottom:10px;width:96px;height:128px;background-image:url(\'' + esc(photo) + '\');background-position:center;background-size:cover;' +
      '-webkit-mask-image:' + m + ';mask-image:' + m + '"></div>';
  }
  /* The signature: typed (the text in its font, filled with the ink gradient), drawn or uploaded (the owner's own vector,
     o.art.kind "svg", or their traced-upload fallback picture, "png", filled with the ink through a mask), or for a visitor
     the server's protected picture ("image"). Size: typed 30 px x Size; drawn or uploaded 1.25 x that tall. */
  /* PIFX 2026-12-21: placed by CSS on the line under the photo and sized by fitSig (after it is in the page); Size and Angle
     clamped to 80-115% and -8 to 6 degrees. BEFORE: at card.x / card.y, 30 px x Size (0.6 to 1.8), any angle */
  function sizeOf(card) { var s = Number(card.size); return isFinite(s) && s > 0 ? Math.max(0.8, Math.min(1.15, s)) : 1; }
  function angleOf(card) { var a = Number(card.angle); return card.angle == null || !isFinite(a) ? -6 : Math.max(-8, Math.min(6, a)); }
  function signature(card, text, f, stops, id, o) {
    var mode = card.sig_mode || "type", art = o.art || null, fs = Math.round(30 * sizeOf(card));
    var g = "bfidsg" + id, grad = "linear-gradient(100deg," + stops[0] + " 0%," + stops[1] + " 45%," + stops[2] + " 100%)", inner = "", kind = "type";
    if ((mode === "draw" || mode === "upload" || mode === "image") && art && art.w > 0 && art.h > 0) {
      var hh = Math.round(fs * 1.25), ww = Math.round(hh * art.w / art.h);
      kind = art.kind;
      if (art.kind === "svg") {
        inner = '<svg class="bfid-sigart" width="100%" height="100%" preserveAspectRatio="xMinYMax meet" viewBox="0 0 ' + art.w + " " + art.h + '" aria-hidden="true" focusable="false"><defs><linearGradient id="' + g + '" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + art.w + '" y2="' + (art.h * 0.4).toFixed(1) + '">' +
          '<stop offset="0" stop-color="' + stops[0] + '"/><stop offset=".45" stop-color="' + stops[1] + '"/><stop offset="1" stop-color="' + stops[2] + '"/></linearGradient></defs>' +
          art.ds.map(function (d) { return '<path d="' + esc(d) + '" fill="url(#' + g + ')"/>'; }).join("") + "</svg>";
      } else if (art.kind === "png") {
        var mk = "url('" + esc(art.url) + "') center/100% 100% no-repeat";
        inner = '<div class="bfid-sigimg" style="width:100%;height:100%;background:' + grad + ";-webkit-mask:" + mk + ";mask:" + mk + '"></div>';
      } else {
        inner = '<div class="bfid-sigimg" style="width:100%;height:100%;background-image:url(\'' + esc(art.url) + "')\"></div>";
      }
    } else {
      if (!text) return "";
      inner = '<span class="bfid-sigt" style="font-family:' + esc(f[3]) + ";font-weight:" + f[4] + ";font-style:" + f[5] + ";background-image:" + grad + '">' + esc(text) + "</span>";
    }
    var fl = "";
    if (card.flourish === true) {
      /* PIFX 2026-12-21: the flourish keeps to an 8 px band just under the signature line (2 to 10 px below it), between the line and
         the Signature label 18.5 px above the card's foot, at any Size; it turns with the signature. Found by checkSignatureUi I1.
         BEFORE: 82% down the text's box and .36em tall (art: 3 px above its foot, 30% of the size), which grew with Size and crossed
         the label, and at 115% and 6 degrees ran off the card's foot */
      var top = kind === "type" ? "top:auto;bottom:calc(.62em - 10px);height:8px" : "top:calc(100% + 2px);height:8px";
      fl = '<svg class="bfid-flourish" data-bfid="flourish" style="' + top + '" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        '<path d="M2 12 C22 3 46 4 60 10 S86 19 98 5" fill="none" stroke="' + stops[1] + '" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
        '<path d="M10 16 C32 10 62 19 92 11" fill="none" stroke="' + stops[1] + '" stroke-opacity=".55" stroke-width="1" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
    }
    var artBox = kind === "type" ? "" : ' data-ar="' + (art.w / art.h).toFixed(3) + '"';
    return '<div class="bfid-sig' + (kind === "type" ? "" : " is-art") + '" data-bfid="sig" data-sig="' + kind + '"' + artBox + ' draggable="false" style="' + (kind === "type" ? "" : "width:" + ww + "px;height:" + hh + "px;") +
      "font-size:" + fs + "px;transform:rotate(" + angleOf(card) + "deg);filter:url(#bfidink" + id + ')">' + inner + fl + "</div>";
  }
  /* PIFX 2026-12-21: spec-01's fitSig, in the card's own 600 x 378 units: the zone under the photo is 148.4 x 85.6; the signature
     fills at most 1.12 x its width and 62% of its height, then Size. BEFORE: none (keepInside moved and shrank it) */
  var ZONE_W = 148.4 * 1.12, ZONE_H = 85.6 * 0.62;
  function fitSig(root, card) {
    var s = root && root.querySelector("[data-bfid=sig]"), k = sizeOf(card || {});
    if (!s) return null;
    if (s.getAttribute("data-sig") === "type") {
      var t = s.querySelector(".bfid-sigt");
      s.style.fontSize = "100px";
      var w = Math.max(1, (t ? t.offsetWidth : 0) - 80);   // the text's own width at 100 px, without its .4em padding
      s.style.fontSize = (Math.min(100 * ZONE_W / w, ZONE_H / 0.9) * k).toFixed(2) + "px";
    } else {
      var ar = Number(s.getAttribute("data-ar")) || 3, hh = Math.min(ZONE_H, ZONE_W / ar) * k;
      s.style.height = hh.toFixed(2) + "px"; s.style.width = (hh * ar).toFixed(2) + "px"; s.style.fontSize = (hh / 1.1).toFixed(2) + "px";
    }
    return s;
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
  /* PIFX 2026-12-21 (spec-01's back): the strip 9% down and 15% high; the code at left 5%, bottom 8%, 37% of the card's width,
     with SCAN ME above it; the barcode and the ID number at the right, 32% down; then VERIFIED MEMBER, "Scan with any phone
     camera to open <where it opens>.", the number and @handle, Issued, and the not-a-government-ID line, from the foot up.
     BEFORE: a 124 px code at the top right, "Scan to verify <number> and open @handle on BizForce." */
  var BACK_LABEL = { profile: "BizForce profile", card: "digital business card", creds: "credentials and resume", site: "website", item: "featured listing" };
  function scanLabel(d) {
    var what = BACK_LABEL[d.scan_dest] || BACK_LABEL.profile, h = d.holder || {};
    if (d.self === true || d.own === true) return "your " + what;
    var first = String(h.name || "").trim().split(/\s+/)[0];
    return first ? first + "'s " + what : "this member's " + what;
  }
  function back(d, id) {
    var card = d.card || {}, c = (COLOURS[card.colour] || COLOURS.bizforce).c, h = d.holder || {};
    var url = SITE + "/id/" + (d.id_number || "");
    return '<div class="bfid-draw" style="background:linear-gradient(135deg,#0a0e22 0%,#0d1230 52%,' + mix(c[1], "#0a0c1c", 0.3) + ' 100%)">' + security(c) +
      '<div class="bfid-abs" style="left:0;right:0;top:34px;height:56.7px;background:linear-gradient(90deg,#0b0d16,#1a1d2a,#0b0d16)"></div>' +
      '<div class="bfid-abs" data-bfid="scanme" style="left:30px;width:222px;bottom:257.7px;text-align:center;font:900 13px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.3em;color:#fff">SCAN ME</div>' +
      '<div class="bfid-abs" data-bfid="qr" style="left:30px;bottom:30.2px;width:222px;height:222px;padding:3.6px;border-radius:8px;background:#fff">' + qrSvg(url, 214.8) + "</div>" +
      '<div class="bfid-abs" style="left:282px;right:30px;top:121px;height:45px;overflow:hidden">' + barcode(d.id_number) + "</div>" +
      '<div class="bfid-abs bfid-idno" style="left:282px;top:174px;font-size:14px">' + esc(d.id_number || "") + "</div>" +
      '<div class="bfid-abs" style="left:282px;right:30px;bottom:30.2px;font:600 11px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:rgba(255,255,255,.8)">' +
        '<div style="display:flex;align-items:center;margin-bottom:9px;font:900 14px/1 system-ui,sans-serif;letter-spacing:.14em;color:' + c[0] + '">VERIFIED MEMBER' + badge(c, id + "b") + "</div>" +
        '<span data-bfid="scanline">Scan with any phone camera to open ' + esc(scanLabel(d)) + ".</span><br>" + esc(d.id_number || "") + (h.handle ? " &middot; @" + esc(h.handle) : "") +
        '<br><span style="font-family:ui-monospace,Consolas,monospace;color:#F2C46B">Issued ' + esc(monthYear(d.issued_at)) + " &middot; Renews monthly</span>" +
        '<br><span style="opacity:.6;font-size:9.5px">This card shows BizForce membership only. It is not a government ID.</span></div>' +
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
  /* PIFX 2026-12-21: kept for anything that still calls it, unused by the card: the signature is anchored to its line and fitted
     to its zone (fitSig), so it cannot leave the card. BEFORE: the card moved and shrank a dragged signature back inside. */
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
  /* card(host, data, opts): opts.editable (empty details show "Add your ..."), opts.addPhoto(), the ADD PHOTO tile on an
     empty photo slot (the owner's own card), opts.businessCard, opts.onBusiness(url). PIFX 2026-12-21: + addPhoto; the
     signature is never dragged. BEFORE: opts.editable made the signature drag and opts.onPlace(x, y) reported it. */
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
      fr.innerHTML = front(d, id, { editable: !!opts.editable, addPhoto: typeof opts.addPhoto === "function", businessCard: opts.businessCard !== false && cd.business_button !== false, art: mode === "type" ? null : art });
      bk.innerHTML = back(Object.assign({ own: own() }, d), id);
      fit();
      refit();
      // PIFX 2026-12-21: fitted again once its font is ready. BEFORE: moved back inside the card
      if (mode === "type") loadFont(cd.font || DEFAULT_FONT).then(refit);
      else wantArt(mode);
      wantGhost();
    }
    function refit() { fitSig(fr, d.card || {}); }
    function inside() { refit(); return null; }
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
      var cd = d.card || {}, photo = safeUrl(cd.photo_url);   // PIFX 2026-12-21: the ID photo only. BEFORE: or the profile photo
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
    /* PIFX 2026-12-21: no dragging (the signature stays on its line). The ADD PHOTO tile chooses a photo instead of flipping.
       BEFORE: the owner's signature dragged, and a drag never flipped the card */
    function flip(to) { flipped = typeof to === "boolean" ? to : !flipped; box.classList.toggle("is-flipped", flipped); if (opts.onFlip) opts.onFlip(flipped); }
    inner.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-bfid=business]") : null;
      if (b) { e.stopPropagation(); if (opts.onBusiness) opts.onBusiness(d.business_card); else openBusiness(d.business_card); return; }
      var ap = e.target.closest ? e.target.closest("[data-bfid=addphoto]") : null;
      if (ap && opts.addPhoto && !flipped) { e.stopPropagation(); opts.addPhoto(); return; }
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
    // PIFX 2026-12-21: refitted on resize and whenever fonts finish loading. BEFORE: moved back inside on resize only
    var ro = window.ResizeObserver ? new ResizeObserver(function () { fit(); refit(); }) : null;
    function onWinResize() { fit(); refit(); }
    if (ro) ro.observe(box); else window.addEventListener("resize", onWinResize);
    var fontsDone = function () { refit(); };
    if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(fontsDone, function () {}); if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", fontsDone); }
    paint();
    return { el: box, flip: flip, flipped: function () { return flipped; }, update: function (nd) { d = nd; paint(); if (flipped) box.classList.add("is-flipped"); }, fit: fit,
      setArt: function (a) { art = a; artKey = a ? "own:" + ((d.card || {}).sig_mode || "") : ""; paint(); }, inside: inside, refit: function () { fit(); refit(); },
      destroy: function () { if (ro) ro.disconnect(); else window.removeEventListener("resize", onWinResize); if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener("loadingdone", fontsDone); } };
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

  /* PIFX 2026-12-21 (spec-01's viewer, also the profile's BIZFORCE ID button): the card sideways by default, as large as the
     stage allows (sideways: width = min(stage height, stage width x 1.586)); Upright turns it; "Show my code" / "Show the front"
     flips it, as a tap on the card does; X, Escape, Back and a tap outside close it. The size is set again when the window
     changes and after the turn, and the signature is refitted. BEFORE: the card upright at min(560px, 92vw), tap to flip. */
  var viewSide = true;
  function openViewer(data, vo) {
    vo = vo || {};
    var o = overlay("BizForce ID card");
    o.classList.add("is-view");
    var stageWrap = document.createElement("div"); stageWrap.className = "bfid-vstage"; stageWrap.id = "bfidVStage"; o.appendChild(stageWrap);
    var stage = document.createElement("div"); stage.className = "bfid-vcard"; stage.id = "bfidVCard"; stageWrap.appendChild(stage);
    stageWrap.addEventListener("click", function (e) { if (e.target === stageWrap) closeOverlay(); });
    var ctl = card(stage, data, { businessCard: true, holderId: vo.userId, onFlip: function (b) { qrT.textContent = b ? "Show the front" : "Show my code"; } });
    var hint = document.createElement("p"); hint.className = "bfid-hint"; hint.textContent = "Tap the card to flip it"; o.appendChild(hint);
    var bar = document.createElement("div"); bar.className = "bfid-vbar";
    bar.innerHTML = '<button type="button" id="bfidVTurn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4"/></svg><span>Upright</span></button>' +
      '<button type="button" class="is-pri" id="bfidVQR"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v7h-7"/></svg><span>Show my code</span></button>';
    o.appendChild(bar);
    var turnT = bar.querySelector("#bfidVTurn span"), qrT = bar.querySelector("#bfidVQR span");
    function vSize() {
      var W2 = stageWrap.clientWidth - 20, H2 = stageWrap.clientHeight - 12;
      if (W2 < 10 || H2 < 10) return;
      var w = viewSide ? Math.min(H2, W2 * 1.586) : Math.min(W2, H2 * 1.586);
      stage.style.width = Math.floor(w) + "px";
      stage.classList.toggle("is-side", viewSide);
      turnT.textContent = viewSide ? "Upright" : "Sideways";
      ctl.refit();
    }
    bar.querySelector("#bfidVTurn").addEventListener("click", function () { viewSide = !viewSide; vSize(); });
    bar.querySelector("#bfidVQR").addEventListener("click", function () { ctl.flip(); });
    stage.addEventListener("transitionend", function () { ctl.refit(); });
    window.addEventListener("resize", vSize);
    requestAnimationFrame(vSize);
    var h = data.holder || {}, first = firstName(h.name, h.handle);
    var acts = document.createElement("div"); acts.className = "bfid-vacts"; o.insertBefore(acts, bar);
    if (!data.self && vo.viewerIsMember !== false && data.holder_member) {
      if (data.compat_open) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "bfid-grad"; b.id = "bfidCompat";
        b.innerHTML = "Check our compatibility<small>See how you and " + esc(first) + " mesh before you do business</small>";
        b.addEventListener("click", function () { openCompat(vo.userId, data); });
        acts.appendChild(b);
      } else {
        var m = document.createElement("p"); m.className = "bfid-muted"; m.textContent = first + " has not opened compatibility readings"; acts.appendChild(m);
      }
    }
    ovClose = function () { window.removeEventListener("resize", vSize); ctl.destroy(); if (ov) ov.classList.remove("is-view"); };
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
    return '<div class="bfc-person">' + pic + "<b>" + esc(label) + "</b><span>" + esc(p && p.sun ? p.sun + " Sun" : "Astrology unknown")   /* PIFX 2026-12-21: the words. BEFORE: the words named the Sun sign */ + "</span></div>";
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
    _html: { front: front, back: back, compat: compatHtml, qr: qrSvg, signature: signature, ghost: ghost }, mix: mix,
    fitSig: fitSig, scanLabel: scanLabel };   // PIFX 2026-12-21. BEFORE: none
})();
