/*
  NAMED (Dec 12 2026, LG): Live USD gifts, built with sending off. BEFORE: none (a new file).
  Loaded only when a Live screen opens (scripts/bf-live.js giftsJs, as bf-checkout.js is), never in the shell's precache, and the gift
  pictures, icons and sounds (/assets/gifts/) load only when the picker opens or a gift plays.
  - The picker (gift-picker.png): BFFeed.cosSheet, 440 px: "Gifts", "to @host", the chips All, $1 ... $25, 4 columns of 112 px tiles (the 256 icon
    at 64 px, the name, the gold price, a soft radial glow); All groups them under "$1 GIFTS" ... and scrolls inside the sheet with the bottom
    fading out. A chosen tile: cyan border and inner glow, the icon at 68 px, Send in place of the name, no price. Send sends when the server's
    config says so (enabled, or the tester); otherwise the black glass note "Gifts open soon" shows 2.5 s and is REMOVED from the page.
    No balance, no totals; the price shown is the catalog's and the server never takes one from the page.
  - Playback, for the host and every viewer, from the "gift" event: each gift forms IN PLACE from scattered pieces (an SVG filter: fractal
    noise, its red as the alpha, cut by a steep line that the progress p slides, p 0 to 1 over the first 1.2 s and back over the last 1.2 s,
    by requestAnimationFrame) and breaks apart in place. It acts in place (scale, rotate, shake, brightness; never more than 12 px of
    movement), with its signature effect (effect.style, effect.palette). The weather and sky gifts
    (full_screen) draw on a canvas with a soft radial mask in screen blend. The length is the gift's pin_seconds.
    NAMED (Dec 12 2026, LG-2): matched to the demo videos: each gift's visible size and spot from demo-1 ... demo-25 (SIZE, DIM); the colour wash
    over the whole screen in screen blend from $1 up (WASH); the $5 weather greys and darkens the screen instead (DIMS), Storm is a volumetric
    cloud swirl and Rain has its puddle; $1 has steam and sparkles; Mountain Lion, Panther, Tiger and Bull zoom to the close-up before breaking
    apart (ZOOM, scale only). BEFORE: "... and a hue-turning conic aura in screen blend" (the aura is gone; the demos have none).
  - Pins: compact pills under LIVE, one per gift, side by side, each with a cyan timer bar emptying over pin_seconds, REMOVED at the end.
    Several gifts: all pins at once; the big effects one after another.
  - Sound: once, as the gift starts forming; the host hears it, a viewer only with the live's sound on, never before the first tap.
  - prefers-reduced-motion: the forming and breaking apart stay; the shakes go.
*/
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFGifts) return;

  var BASE = "/assets/gifts/", PRICES = [1, 5, 10, 15, 20, 25], FORM_MS = 1200, NOTE_MS = 2500, QUEUE_MAX = 8, SHEET_H = 440;
  var TEXT = {
    gifts: "Gifts", all: "All", send: "Send", soon: "Gifts open soon", failed: "The gift did not send. Try again.",
    to: function (n) { return "to @" + n; }, group: function (p) { return "$" + p + " GIFTS"; }, price: function (p) { return "$" + p; },
    sendTo: function (g) { return "Send " + g; }
  };
  // the palettes, read off gift-effects.png (the catalog names them, it has no colours)
  var PAL = {
    ember: ["#FF7A1A", "#FFB020", "#FF3D2E"], gold: ["#F2C14E", "#FFD978", "#E89B2B"], violet: ["#B13CFF", "#FF4FD8", "#6B4BFF"],
    ice: ["#7FE3FF", "#BFD9FF", "#5AA8FF"], ocean: ["#22D3EE", "#3BE0A6", "#4E6BFF"], blood: ["#FF2D55", "#B3122E", "#FF6A3D"],
    rainbow: ["#FF4FD8", "#22D3EE", "#FFD34E", "#3BE07A"], jungle: ["#2EE59D", "#14B8A6", "#A3E635"]
  };
  // NAMED (Dec 12 2026, LG-2): the demo videos' sizes. Every size is the gift's VISIBLE part (DIM below), as parts of the screen, read off
  // demo-1 ... demo-25 at 2.5 s: visible width, centre x, centre y, the most visible height. SIZE gives each gift its own; SPOT is the price's default.
  // BEFORE: SPOT = { 1: [0.30, 0.74, 0.56, 0.24], 5: [0.60, 0.5, 0.42, 0.40], 10: [0.62, 0.5, 0.40, 0.40], 15: [0.80, 0.5, 0.40, 0.44], 20: [0.86, 0.5, 0.40, 0.46],
  // 25: [1.0, 0.5, 0.38, 0.50] } sized the picture's whole box (the moon came out about 35% of the width), and AURA = { 1: 0.22, 5: 0.18, 10: 0.32, 15: 0.38,
  // 20: 0.42, 25: 0.48 } gave the conic aura's strength (the rays behind the lion; the demos have none, so the aura is gone).
  var SPOT = { 1: [0.24, 0.80, 0.58, 0.12], 5: [0.60, 0.5, 0.42, 0.40], 10: [0.64, 0.5, 0.46, 0.42], 15: [0.86, 0.5, 0.46, 0.42], 20: [0.84, 0.5, 0.46, 0.42], 25: [0.92, 0.5, 0.46, 0.46] };
  var SIZE = {
    coffee: [0.23], tea: [0.12], smoothie: [0.15], protein_shake: [0.12], water: [0.10], soda: [0.13], beer: [0.22], cigar: [0.35], cigarette: [0.30], black_and_mild: [0.33],
    the_sun: [0.82, 0.5, 0.43], the_moon: [0.64, 0.5, 0.46], the_stars: [1.95, 0.5, 0.45, 9], venus: [0.58, 0.5, 0.48], shooting_star: [1.0, 0.5, 0.42],
    chameleon: [0.87, 0.5, 0.49], orangutan: [0.96, 0.5, 0.43], mountain_lion: [0.73, 0.5, 0.45], panther: [0.84, 0.5, 0.45], tiger: [0.95, 0.5, 0.47],
    dolphins: [0.85, 0.5, 0.46], hawk: [0.82, 0.5, 0.46], crow: [0.62, 0.5, 0.41], bull: [0.85, 0.5, 0.45], orca: [0.95, 0.5, 0.51],
    mystical_cat: [0.75, 0.5, 0.45], mushrooms: [0.82, 0.5, 0.45], lion: [0.98, 0.5, 0.45], falcon: [0.85, 0.5, 0.48], pyramid: [1.0, 0.5, 0.5], sphinx: [1.0, 0.5, 0.52]
  };
  // each picture's size and its visible box (alpha over 24), measured from /assets/gifts/images: natural width, height, then left, top, width, height as parts
  var DIM = {
    coffee: [520, 400, 0.206, 0.117, 0.727, 0.825], tea: [640, 460, 0.306, 0, 0.428, 0.972], smoothie: [456, 568, 0.116, 0, 0.651, 1], protein_shake: [296, 528, 0.264, 0.015, 0.736, 0.985],
    water: [296, 544, 0.267, 0.066, 0.649, 0.873], soda: [256, 444, 0.129, 0.047, 0.82, 0.923], beer: [460, 452, 0.167, 0.038, 0.757, 0.954], cigar: [548, 352, 0.035, 0.026, 0.907, 0.974],
    cigarette: [456, 352, 0.061, 0, 0.879, 1], black_and_mild: [560, 280, 0.061, 0.096, 0.904, 0.904], the_sun: [768, 504, 0.022, 0.004, 0.961, 0.994], the_moon: [616, 592, 0.058, 0.066, 0.87, 0.899],
    the_stars: [1000, 480, 0.006, 0.006, 0.989, 0.99], venus: [612, 576, 0.114, 0.063, 0.848, 0.899], shooting_star: [992, 480, 0, 0, 1, 1], chameleon: [832, 612, 0.031, 0.09, 0.941, 0.889],
    orangutan: [848, 612, 0.022, 0, 0.955, 0.969], mountain_lion: [768, 612, 0.091, 0.01, 0.772, 0.959], panther: [860, 620, 0.038, 0.037, 0.856, 0.931], tiger: [1004, 805, 0.006, 0.007, 0.989, 0.985],
    dolphins: [936, 616, 0.181, 0.17, 0.603, 0.732], hawk: [1000, 660, 0.018, 0.045, 0.947, 0.955], crow: [848, 640, 0.077, 0.037, 0.731, 0.931], bull: [1048, 680, 0.029, 0.046, 0.865, 0.924],
    orca: [992, 632, 0.041, 0.152, 0.849, 0.848], mystical_cat: [1240, 1020, 0.026, 0.031, 0.83, 0.937], mushrooms: [888, 508, 0.041, 0.051, 0.855, 0.911], lion: [928, 656, 0.023, 0.012, 0.934, 0.956],
    falcon: [872, 640, 0.104, 0.05, 0.843, 0.919], pyramid: [990, 545, 0.024, 0.031, 0.947, 0.938], sphinx: [1100, 755, 0.031, 0.029, 0.943, 0.946]
  };
  // NAMED (Dec 12 2026, LG-2): the end close-ups of demo-15 and demo-20: these zoom (scale only, in place, about the visible centre) to the full-screen
  // close-up over ZOOM_MS, ending as the gift starts to break apart, and hold it while it breaks. BEFORE: no close-up.
  // (LG-2: tiger 1.45 -> 1.8, the demo-15 tiger fills the screen 1 s before the end)
  var ZOOM = { mountain_lion: 1.7, panther: 1.55, tiger: 1.8, bull: 1.7 }, ZOOM_MS = 1600;
  // NAMED (Dec 12 2026, LG-2): the colour wash over the whole screen in screen blend, as strong as the demos, from $1 up (not the $5 weather, whose demo
  // greys and darkens the screen instead: DIMS, how dark). BEFORE: the conic aura (AURA) around the gift only.
  var WASH = { 1: 0.55, 10: 0.72, 15: 0.74, 20: 0.74, 25: 0.78 };
  var DIMS = { rain: ["14,16,24", 0.5], thunder: ["12,8,28", 0.74], storm: ["16,18,26", 0.58], lightning: ["12,10,26", 0.62] };
  // NAMED (Dec 12 2026, LG-2): demo-1's steam (the hot drinks; the smoke's wisps over the cigars), BEFORE: none
  var STEAM = { coffee: [0.42, 0.06], tea: [0.5, 0.02], cigar: [0.22, 0.2], cigarette: [0.2, 0.25], black_and_mild: [0.2, 0.3] };
  var ACTIONS = ["breathe", "pulse", "lean", "lunge", "leap", "flap", "caw", "roar", "slowzoom"];
  var STYLES = ["smoke", "liquid", "bokeh", "prism", "dust", "tunnel", "bloom", "kaleido", "mandala", "nebula", "aurora", "glitch"];
  var WEATHER = { lightning: 1, rain: 1, thunder: 1, sunshine: 1, storm: 1, the_stars: 1, shooting_star: 1 };

  var G = { cat: null, catP: null, cfg: null, q: [], playing: null, seen: {}, played: [], pins: [], sounds: [], refused: [],
    sheet: null, sel: null, chip: "all", seq: 0, buf: {}, notes: 0, sent: [] };

  // the API, as bf-live.js and bf-feed.js call it: the page's API base, the member's token
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  function apiBase() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function call(method, path, body) {
    var opts = { method: method, headers: { "Authorization": "Bearer " + token() } };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(apiBase() + path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); });
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rand(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function reduced() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function initials(n) { var w = String(n || "?").replace(/^@/, "").trim().split(/[\s._]+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase(); }

  var CSS = [
    // the picker (inside BFFeed's cosmic sheet)
    ".bfcs-gifts .bflg-hd{display:flex;align-items:baseline;gap:8px;margin:0 44px 12px 2px}",
    ".bfcs-gifts .bflg-hd b{font-weight:800;font-size:16px;color:#fff}",
    ".bfcs-gifts .bflg-hd span{font-size:12.5px;font-weight:600;color:#22D3EE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}",
    ".bfcs-gifts .bflg-chips{display:flex;gap:6px;margin-bottom:12px;overflow-x:auto;flex:none}",   // the app's one scrollbar rule (css/bizforce-ui.css) styles its scrollbar; no rule of its own
    // the chips and Send keep the board's 30 and 28 px (min-height:0 over the phone sheet's 44 px rule); an invisible edge makes each tap 44 px tall
    ".bfcs-gifts .bflg-chips{padding:7px 0;margin-top:-7px;margin-bottom:5px}",
    ".bfcs-gifts .bflg-chip{position:relative;height:30px;min-height:0;padding:0 11px;border-radius:15px;font-size:12.5px;font-weight:700;flex:none;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16)}",
    ".bfcs-gifts .bflg-chip::before{content:\"\";position:absolute;left:0;right:0;top:-7px;bottom:-7px}",
    ".bfcs-gifts .bflg-chip.is-on{border:1.5px solid #22D3EE}",
    ".bfcs-gifts .bflg-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:0 -4px;padding:0 4px 28px;" +
      "-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 44px),transparent);mask-image:linear-gradient(180deg,#000 calc(100% - 44px),transparent)}",
    ".bfcs-gifts .bflg-gh{margin:4px 0 8px 2px;font-size:11px;font-weight:800;letter-spacing:.08em;color:#A9B3CC}",
    ".bfcs-gifts .bflg-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:14px}",
    ".bflg-tile{position:relative;height:112px;border-radius:14px;box-sizing:border-box;border:1.5px solid transparent;overflow:hidden}",
    ".bflg-tile::before{content:\"\";position:absolute;left:50%;top:38px;width:88px;height:88px;margin:-44px 0 0 -44px;border-radius:50%;background:radial-gradient(circle,rgba(160,190,255,.13) 0,rgba(160,190,255,0) 70%);pointer-events:none}",
    ".bflg-pick{position:absolute;inset:0;width:100%;height:100%;padding:8px 2px 0;margin:0;border:0;background:transparent;color:#E6EAF5;font-family:inherit;cursor:pointer;" +
      "display:flex;flex-direction:column;align-items:center;-webkit-tap-highlight-color:transparent;text-align:center}",
    ".bflg-pick img{width:64px;height:64px;object-fit:contain;display:block;flex:none}",
    ".bflg-n{display:block;max-width:100%;margin-top:4px;font-weight:600;font-size:11.5px;line-height:1.25;color:#E6EAF5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflg-p{display:block;font-weight:800;font-size:11.5px;line-height:1.25;color:#F2DC9A}",
    ".bflg-tile.is-sel{border-color:#22D3EE;box-shadow:inset 0 0 16px rgba(34,211,238,.32),0 0 12px rgba(34,211,238,.2);background:rgba(34,211,238,.06)}",
    ".bflg-tile.is-sel .bflg-pick img{width:68px;height:68px}",
    ".bflg-tile.is-sel .bflg-n,.bflg-tile.is-sel .bflg-p{visibility:hidden}",
    ".bflg-send{position:absolute;left:50%;bottom:9px;width:70px;height:28px;min-height:0;min-width:0;margin-left:-35px;padding:0;border-radius:14px;box-sizing:border-box;background:rgba(0,0,0,.55);" +
      "border:1.5px solid #22D3EE;color:#fff;font-family:inherit;font-weight:800;font-size:12.5px;cursor:pointer;display:none;-webkit-tap-highlight-color:transparent}",
    ".bflg-tile.is-sel .bflg-send{display:block}",
    ".bflg-send:disabled{opacity:.6;cursor:default}",
    // the black glass note, over the sheet, removed after 2.5 s
    ".bflg-note{position:fixed;left:50%;bottom:calc(" + (SHEET_H + 18) + "px + env(safe-area-inset-bottom, 0px));transform:translateX(-50%);z-index:2147483280;max-width:calc(100% - 48px);" +
      "box-sizing:border-box;padding:10px 18px;border-radius:20px;background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);" +
      "border:1px solid rgba(255,255,255,.16);color:#fff;font-family:inherit;font-weight:700;font-size:13.5px;text-align:center;pointer-events:none}",
    // playback: under the comments and the bar, over the video
    ".bflg-stage{position:absolute;inset:0;overflow:hidden;pointer-events:none}",
    ".bflg-defs{position:absolute;width:0;height:0;overflow:hidden}",
    // NAMED (Dec 12 2026, LG-2): BEFORE ".bflg-aura{position:absolute;inset:0;overflow:hidden;mix-blend-mode:screen}" and ".bflg-aura i{... conic-gradient(#FF4FD8,#B13CFF,
    // #22D3EE,#3BE07A,#FFD34E,#FF7A1A,#FF4FD8);animation:bflg-turn 9s ...}" (the rays). NOW the demos' wash: soft colour fields over the whole screen, screen blend, turning slowly.
    ".bflg-wash{position:absolute;inset:0;overflow:hidden;mix-blend-mode:screen;opacity:0}",
    ".bflg-wash i{position:absolute;left:-30%;top:-30%;width:160%;height:160%;animation:bflg-turn 46s linear infinite;" +
      "background:radial-gradient(circle at 36% 40%,rgba(59,224,122,.95) 0,rgba(59,224,122,0) 24%),radial-gradient(circle at 64% 36%,rgba(255,79,216,.95) 0,rgba(255,79,216,0) 25%)," +
      "radial-gradient(circle at 40% 62%,rgba(255,122,26,.9) 0,rgba(255,122,26,0) 24%),radial-gradient(circle at 62% 62%,rgba(177,60,255,.92) 0,rgba(177,60,255,0) 24%)," +
      "radial-gradient(circle at 50% 30%,rgba(255,211,78,.85) 0,rgba(255,211,78,0) 20%),radial-gradient(circle at 33% 52%,rgba(34,211,238,.85) 0,rgba(34,211,238,0) 20%)," +
      "radial-gradient(circle at 56% 50%,rgba(255,79,216,.6) 0,rgba(255,79,216,0) 22%)}",
    // the $5 weather (demo-5): the screen greys (a grey layer in saturation blend) and darkens
    // (each layer fades on its own: an opacity on the box would cut the saturation blend off from the video under it)
    ".bflg-dim{position:absolute;inset:0}",
    ".bflg-dim b{position:absolute;inset:0;display:block;background:#808080;mix-blend-mode:saturation;opacity:0}",
    ".bflg-dim i{position:absolute;inset:0;display:block;opacity:0}",
    // $1 (demo-1): the steam rising over the drink (scale and fade from its foot, no movement) and the sparkles around it
    ".bflg-steam{position:absolute;width:30%;height:120%;margin-left:-15%;transform-origin:50% 100%;opacity:0;border-radius:50%;" +
      "background:radial-gradient(ellipse 40% 50% at 50% 62%,rgba(255,255,255,.62) 0,rgba(255,255,255,.2) 48%,rgba(255,255,255,0) 74%);animation:bflg-steam 2.8s ease-out infinite}",
    "@keyframes bflg-steam{0%{transform:scale(.45,.3) rotate(0);opacity:0}25%{opacity:.95}100%{transform:scale(1.2,1.3) rotate(10deg);opacity:0}}",
    ".bflg-spark{position:absolute;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;background:#fff;box-shadow:0 0 7px 2px rgba(255,236,190,.9);animation:bflg-twinkle 1.4s ease-in-out infinite}",
    ".bflg-zoom{position:absolute;inset:0}",
    // NAMED (Dec 12 2026, LG-3): the pyramid's beam of light from its tip (demo-25), in place: it grows by scaleY from the tip and fades; no translate. BEFORE: none
    ".bflg-beam{position:absolute;display:block;transform-origin:50% 100%;transform:scaleY(0);opacity:0;mix-blend-mode:screen;pointer-events:none}",
    ".bflg-beam b,.bflg-beam i{position:absolute;bottom:0;top:0;left:50%;display:block}",
    ".bflg-beam b{width:340%;margin-left:-170%;background:radial-gradient(ellipse 50% 100% at 50% 100%,rgba(190,255,200,.55),rgba(140,230,170,.18) 55%,transparent 75%);filter:blur(6px)}",
    ".bflg-beam i{width:100%;margin-left:-50%;background:linear-gradient(to top,rgba(255,255,240,1),rgba(250,255,235,.85) 35%,rgba(235,255,225,.35) 75%,rgba(235,255,225,0));filter:blur(1.5px)}",
    ".bflg-piece{position:absolute}",
    ".bflg-act{position:absolute;inset:0}",
    ".bflg-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}",
    ".bflg-sig{position:absolute;left:-30%;top:-30%;width:160%;height:160%;mix-blend-mode:screen}",
    ".bflg-sig i{position:absolute;display:block;border-radius:50%}",
    // NAMED (Dec 12 2026, LG-2): the mask reaches the bottom (Rain's puddle) and nearly every edge. BEFORE: radial-gradient(ellipse 80% 72% at 50% 46%,#000 50%,transparent 100%)
    ".bflg-cv{position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:screen;-webkit-mask-image:radial-gradient(ellipse 150% 125% at 50% 46%,#000 62%,transparent 100%);mask-image:radial-gradient(ellipse 150% 125% at 50% 46%,#000 62%,transparent 100%)}",
    // the actions, all in place: scale, rotate, shake, brightness, never more than 12 px of movement
    "@keyframes bflg-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}",
    "@keyframes bflg-pulse{0%,100%{transform:scale(1);filter:brightness(1)}45%{transform:scale(1.08);filter:brightness(1.18)}}",
    "@keyframes bflg-lean{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}",
    "@keyframes bflg-lunge{0%,60%,100%{transform:translateX(0) scale(1)}72%{transform:translateX(-6px) scale(.98)}82%{transform:translateX(12px) scale(1.07)}}",
    "@keyframes bflg-leap{0%,100%{transform:translateY(0) rotate(0)}40%{transform:translateY(-12px) rotate(-6deg)}70%{transform:translateY(-4px) rotate(3deg)}}",
    "@keyframes bflg-flap{0%,100%{transform:scale(1,1) rotate(0)}50%{transform:scale(1.05,.94) rotate(2deg)}}",
    "@keyframes bflg-caw{0%,55%,100%{transform:rotate(0) scale(1)}62%{transform:rotate(-7deg) scale(1.05)}70%{transform:rotate(3deg) scale(1.02)}78%{transform:rotate(-5deg) scale(1.05)}}",
    "@keyframes bflg-roar{0%,40%,100%{transform:scale(1);filter:brightness(1)}50%{transform:scale(1.1) translateX(-5px);filter:brightness(1.25)}55%{transform:scale(1.1) translateX(5px)}60%{transform:scale(1.1) translateX(-4px)}65%{transform:scale(1.08) translateX(3px)}75%{transform:scale(1.04);filter:brightness(1.08)}}",
    "@keyframes bflg-roarcalm{0%,40%,100%{transform:scale(1);filter:brightness(1)}55%{transform:scale(1.1);filter:brightness(1.25)}75%{transform:scale(1.04);filter:brightness(1.08)}}",
    "@keyframes bflg-slowzoom{from{transform:scale(1)}to{transform:scale(1.12)}}",
    "@keyframes bflg-shake{0%,100%{transform:translate(0,0)}20%{transform:translate(-6px,3px)}40%{transform:translate(5px,-4px)}60%{transform:translate(-4px,2px)}80%{transform:translate(3px,-2px)}}",
    "@keyframes bflg-turn{to{transform:rotate(360deg)}}",
    "@keyframes bflg-curl{0%{transform:rotate(0) scale(1)}100%{transform:rotate(38deg) scale(1.16)}}",
    "@keyframes bflg-blob{0%,100%{border-radius:42% 58% 63% 37%/45% 41% 59% 55%;transform:rotate(0) scale(1)}50%{border-radius:58% 42% 38% 62%/55% 61% 39% 45%;transform:rotate(25deg) scale(1.06)}}",
    "@keyframes bflg-twinkle{0%,100%{opacity:.25;transform:scale(.85)}50%{opacity:1;transform:scale(1.12)}}",
    "@keyframes bflg-ring{0%{transform:scale(.82);opacity:0}30%{opacity:.9}100%{transform:scale(1.1);opacity:0}}",
    "@keyframes bflg-sway{0%,100%{transform:rotate(-5deg) scaleX(1)}50%{transform:rotate(4deg) scaleX(1.08)}}",
    "@keyframes bflg-split{0%,100%{transform:translateX(-6px)}50%{transform:translateX(6px)}}",
    "@keyframes bflg-glitch{0%,100%{transform:translateX(0)}20%{transform:translateX(-8px)}40%{transform:translateX(6px)}60%{transform:translateX(-3px)}80%{transform:translateX(8px)}}",
    ".bflg-act.a-breathe{animation:bflg-breathe 3s ease-in-out infinite}",
    ".bflg-act.a-pulse{animation:bflg-pulse 1.3s ease-in-out infinite}",
    ".bflg-act.a-lean{animation:bflg-lean 3.2s ease-in-out infinite}",
    ".bflg-act.a-lunge{animation:bflg-lunge 2.4s ease-in-out infinite}",
    ".bflg-act.a-leap{animation:bflg-leap 1.9s ease-in-out infinite}",
    ".bflg-act.a-flap{animation:bflg-flap .62s ease-in-out infinite}",
    ".bflg-act.a-caw{animation:bflg-caw 1.8s ease-in-out infinite}",
    ".bflg-act.a-roar{animation:bflg-roar 3s ease-in-out infinite}",
    ".bflg-act.a-slowzoom{animation:bflg-slowzoom var(--bflg-t,8s) linear forwards}",
    ".bflg-stage.is-calm .bflg-act.a-roar{animation-name:bflg-roarcalm}",
    ".bflg-shake{animation:bflg-shake .42s linear 1}",
    // the pins, under LIVE, side by side
    ".bflg-pins{position:absolute;left:12px;right:12px;display:flex;gap:6px;overflow:hidden;pointer-events:none;z-index:3}",
    ".bflg-pin{position:relative;flex:none;height:42px;box-sizing:border-box;display:flex;align-items:center;gap:7px;padding:0 6px 0 5px;border-radius:21px;overflow:hidden;" +
      "background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border:1px solid rgba(255,255,255,.18);color:#fff;font-family:inherit}",
    ".bflg-pin.is-big{border:1.5px solid #22D3EE;box-shadow:0 0 12px rgba(34,211,238,.35)}",
    ".bflg-pav{width:30px;height:30px;border-radius:50%;flex:none;overflow:hidden;background:#c98b6b;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff}",
    ".bflg-pav img{width:100%;height:100%;object-fit:cover;display:block}",
    ".bflg-pw{display:block;min-width:0;max-width:110px;line-height:1.2}",
    ".bflg-pw b{display:block;font-weight:700;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflg-pw span{display:block;font-weight:600;font-size:11px;color:#E6EAF5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflg-pw em{font-style:normal;font-weight:800;color:#F2DC9A}",
    ".bflg-pin > img{width:28px;height:28px;object-fit:contain;flex:none;display:block}",
    ".bflg-bar{position:absolute;left:14px;right:14px;bottom:3px;height:2px;border-radius:1px;background:#22D3EE;transform-origin:left center;animation:bflg-empty var(--bflg-t,5s) linear forwards}",
    "@keyframes bflg-empty{from{transform:scaleX(1)}to{transform:scaleX(0)}}"
  ].join("\n");
  function addStyle() { if (document.getElementById("bflg-style")) return; var s = document.createElement("style"); s.id = "bflg-style"; s.textContent = CSS; document.head.appendChild(s); }

  /* ── the catalog: the 36 gifts, read from /assets/gifts/gifts.json (the server keeps its own copy of the ids and prices) ── */
  function catalog() {
    if (G.cat) return Promise.resolve(G.cat);
    if (!G.catP) G.catP = fetch(BASE + "gifts.json", { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("catalog " + r.status); return r.json(); })
      .then(function (j) { G.cat = { list: j.gifts || [], byId: {} }; G.cat.list.forEach(function (g) { G.cat.byId[g.id] = g; }); return G.cat; })
      .catch(function (e) { G.catP = null; throw e; });
    return G.catP;
  }
  function icon(g, n) { return BASE + g.icon[String(n)]; }

  /* ── the picker ── */
  function tile(g) {
    return '<div class="bflg-tile" data-bflg="' + esc(g.id) + '"><button type="button" class="bflg-pick" data-bflg-pick="' + esc(g.id) + '" aria-pressed="false" aria-label="' + esc(g.name + ", " + TEXT.price(g.price_usd)) + '">' +
      '<img src="' + esc(icon(g, 256)) + '" alt="" width="64" height="64" loading="lazy" decoding="async" draggable="false"><span class="bflg-n">' + esc(g.name) + '</span><span class="bflg-p">' + TEXT.price(g.price_usd) + '</span></button>' +
      '<button type="button" class="bflg-send" data-bflg-send="' + esc(g.id) + '" aria-label="' + esc(TEXT.sendTo(g.name)) + '">' + TEXT.send + '</button></div>';
  }
  function listHtml(chip) {
    var list = G.cat.list;
    if (chip !== "all") return '<div class="bflg-grid">' + list.filter(function (g) { return g.price_usd === chip; }).map(tile).join("") + '</div>';
    return PRICES.map(function (p) {
      var row = list.filter(function (g) { return g.price_usd === p; }); if (!row.length) return "";
      return '<p class="bflg-gh">' + TEXT.group(p) + '</p><div class="bflg-grid">' + row.map(tile).join("") + '</div>';
    }).join("");
  }
  function picker(o) {
    o = o || {};
    var F = window.BFFeed;
    if (!F || !F.cosSheet) return Promise.resolve(null);
    addStyle();
    return catalog().then(function () {
      G.sel = null; G.chip = "all";
      var host = String(o.host || "the host");
      var html = '<div class="bflg-hd"><b>' + TEXT.gifts + '</b><span>' + esc(TEXT.to(host)) + '</span></div>' +
        '<div class="bflg-chips" role="group" aria-label="Price">' + ["all"].concat(PRICES).map(function (c) {
          return '<button type="button" class="bfcs-chip bflg-chip' + (c === "all" ? " is-on" : "") + '" data-bflg-chip="' + c + '" aria-pressed="' + (c === "all") + '">' + (c === "all" ? TEXT.all : TEXT.price(c)) + '</button>';
        }).join("") + '</div><div class="bflg-list bfcs-list" id="bflgList">' + listHtml("all") + '</div>';
      var sheet = F.cosSheet({ id: "bfcs-gifts", cls: "bfcs-gifts", height: SHEET_H, label: TEXT.gifts, from: o.from, html: html,
        onClose: function () { if (G.sheet === sheet) { G.sheet = null; G.sel = null; } } });
      G.sheet = sheet; G.sheet.liveId = o.liveId;
      sheet.el.addEventListener("click", onSheetClick);
      // the server says whether a gift may be sent (enabled, or the tester); asked once per opening
      G.cfg = null;
      call("GET", "/api/live/gifts/config").then(function (r) { if (r && r.ok && r.body) G.cfg = { enabled: r.body.enabled === true, tester: r.body.tester === true }; }).catch(function () { /* not sendable */ });
      return sheet;
    });
  }
  function onSheetClick(e) {
    var t = e.target; if (!t || !t.closest || !G.sheet) return;
    var c = t.closest("[data-bflg-chip]");
    if (c) {
      var v = c.getAttribute("data-bflg-chip"); G.chip = v === "all" ? "all" : Number(v); G.sel = null;
      Array.prototype.forEach.call(G.sheet.el.querySelectorAll("[data-bflg-chip]"), function (x) { var on = x === c; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", String(on)); });
      var l = G.sheet.el.querySelector("#bflgList"); l.innerHTML = listHtml(G.chip); l.scrollTop = 0;
      return;
    }
    var s = t.closest("[data-bflg-send]");
    if (s) { send(s.getAttribute("data-bflg-send"), s); return; }
    var p = t.closest("[data-bflg-pick]");
    if (p) select(p.getAttribute("data-bflg-pick"));
  }
  function select(id) {
    if (!G.sheet) return;
    G.sel = G.sel === id ? null : id;
    Array.prototype.forEach.call(G.sheet.el.querySelectorAll(".bflg-tile"), function (x) {
      var on = x.getAttribute("data-bflg") === G.sel;
      x.classList.toggle("is-sel", on);
      var b = x.querySelector(".bflg-pick"); if (b) b.setAttribute("aria-pressed", String(on));
    });
  }
  function note(text) {
    addStyle();
    var n = document.createElement("div"); n.className = "bflg-note"; n.setAttribute("role", "status"); n.textContent = text;
    document.body.appendChild(n); G.notes++;
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, NOTE_MS);
    return n;
  }
  function send(id, btn) {
    var g = G.cat && G.cat.byId[id], sheet = G.sheet; if (!g || !sheet) return Promise.resolve("none");
    var cfg = G.cfg;
    if (!cfg || !(cfg.enabled || cfg.tester)) { note(TEXT.soon); G.sent.push({ id: id, result: "soon" }); return Promise.resolve("soon"); }
    if (!sheet.liveId) return Promise.resolve("none");
    if (btn) btn.disabled = true;
    // only the gift's id goes to the server; its price comes from the server's own catalog
    return call("POST", "/api/live/" + encodeURIComponent(sheet.liveId) + "/gifts", { gift_id: id }).then(function (r) {
      if (btn) btn.disabled = false;
      if (r && r.ok) { G.sent.push({ id: id, result: "sent" }); sheet.close(); return "sent"; }
      var code = r && r.body && r.body.code;
      note(code === "gifts_soon" ? TEXT.soon : (r && r.body && r.body.error) || TEXT.failed);
      G.sent.push({ id: id, result: code || "refused" });
      return code || "refused";
    }).catch(function () { if (btn) btn.disabled = false; note(TEXT.failed); return "error"; });
  }

  /* ── playback ── */
  // a gift from the event stream. ctx: { root, me, host, canSound() }. Dedupe by its id; a gift whose time is already over (a resumed
  // stream sends the last events back) never plays.
  function receive(d, evId, ctx) {
    if (!d || !ctx || !ctx.root) return false;
    var key = String(d.id || ("e:" + evId));
    if (G.seen[key]) return false;
    G.seen[key] = 1;
    return catalog().then(function (cat) {
      var g = cat.byId[d.gift_id]; if (!g) return false;
      var T = g.pin_seconds * 1000, at = Date.parse(d.at), now = Date.now();
      if (Number.isFinite(at) && now - at > T) return false;
      addStyle();
      var it = { key: key, gift: g, user: d.user || {}, root: ctx.root, ctx: ctx, T: T, got: now };
      pin(it);
      if (G.q.length >= QUEUE_MAX) return true;   // the pin shows; the big effect is skipped when too many wait
      G.q.push(it);
      if (!G.playing) next();
      return true;
    }).catch(function () { return false; });
  }
  function pinTop(root) {
    var r0 = root.getBoundingClientRect(), y = 0;
    [".bflv-hpill", ".bflv-bar", ".bflv-desc", ".bflv-slow"].forEach(function (s) {
      var e = root.querySelector(s); if (!e || e.hidden) return;
      var b = e.getBoundingClientRect(); if (b.height && b.bottom - r0.top < r0.height * 0.4) y = Math.max(y, b.bottom - r0.top);
    });
    return Math.round((y || 96) + 8);
  }
  function pin(it) {
    var root = it.root, wrap = root.querySelector(".bflg-pins");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "bflg-pins"; wrap.setAttribute("aria-live", "polite"); root.appendChild(wrap); }
    wrap.style.top = pinTop(root) + "px";
    var g = it.gift, u = it.user, name = u.username || u.name || "member";
    var el = document.createElement("div");
    el.className = "bflg-pin" + (g.price_usd >= 10 ? " is-big" : "");
    el.style.setProperty("--bflg-t", it.T + "ms");
    el.setAttribute("role", "status");
    el.innerHTML = '<span class="bflg-pav">' + (u.avatar_url && /^https:\/\//.test(u.avatar_url) ? '<img' + (/^[0-9a-f-]{36}$/i.test(String(u.id || "")) ? ' data-bf-av="' + String(u.id).toLowerCase() + '"' : "") /* SNH 2026-12-25: BFAvatar's shape and ring (bf-live.js loads it). BEFORE: a plain photo */ + ' src="' + esc(u.avatar_url) + '" alt="">' : esc(initials(u.name || name))) + '</span>' +
      '<span class="bflg-pw"><b>@' + esc(name) + '</b><span>' + esc(g.name) + ' <em>' + TEXT.price(g.price_usd) + '</em></span></span>' +
      '<img src="' + esc(icon(g, 128)) + '" alt="" width="28" height="28" decoding="async"><i class="bflg-bar" aria-hidden="true"></i>';
    wrap.appendChild(el);
    var rec = { key: it.key, el: el, at: Date.now(), T: it.T };
    G.pins.push(rec);
    rec.t = setTimeout(function () { unpin(rec); }, it.T);
    return el;
  }
  function unpin(rec) {
    clearTimeout(rec.t);
    if (rec.el.parentNode) { var w = rec.el.parentNode; w.removeChild(rec.el); if (!w.children.length && w.parentNode) w.parentNode.removeChild(w); }
    G.pins = G.pins.filter(function (x) { return x !== rec; });
  }
  function stageOf(root) {
    var st = root.querySelector(".bflg-stage");
    if (st) return st;
    st = document.createElement("div"); st.className = "bflg-stage"; st.setAttribute("aria-hidden", "true");
    var after = root.querySelector(".bflv-shade") || root.querySelector(".bflv-stage");
    if (after && after.parentNode === root) root.insertBefore(st, after.nextSibling); else root.insertBefore(st, root.firstChild);
    return st;
  }
  function next() {
    G.playing = null;
    var it = G.q.shift(); if (!it) return;
    if (!it.root.isConnected || it.root.hidden) { G.q = []; return; }
    G.playing = it;   // every queued gift plays in turn (at most QUEUE_MAX wait)
    play(it);
  }
  function filterSvg(fid, seed) {
    return '<svg class="bflg-defs" aria-hidden="true" focusable="false"><filter id="' + fid + '" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="' + seed + '" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="m"/>' +
      '<feComponentTransfer in="m" result="a"><feFuncA type="linear" slope="10" intercept="-7.8"/></feComponentTransfer>' +
      '<feComposite in="SourceGraphic" in2="a" operator="in"/></filter></svg>';
  }
  function sigHtml(g, R, fid, src) {
    // NAMED (Dec 12 2026, LG-3): the bull's ring is pink-white, as demo-20. BEFORE: every gift used PAL[g.effect.palette] (the bull's "blood", red)
    var pal = g.id === "bull" ? ["#FFE4F1", "#FFFFFF", "#F9A8D4"] : (PAL[g.effect.palette] || PAL.rainbow), st = g.effect.style, h = "", i, c;
    function dot(x, y, s, col, extra) { return '<i style="left:' + x + '%;top:' + y + '%;width:' + s + '%;height:' + s + '%;margin:-' + (s / 2) + '% 0 0 -' + (s / 2) + '%;' + extra + 'background:' + col + '"></i>'; }
    function glow(col, a) { return "radial-gradient(circle," + col + " 0," + hexA(col, a) + " 35%,transparent 68%)"; }
    if (st === "smoke") for (i = 0; i < 4; i++) { c = pal[i % pal.length]; h += dot(30 + R() * 40, 30 + R() * 40, 52 + R() * 20, glow(c, 0.5), "filter:blur(10px);opacity:.75;animation:bflg-curl " + (3 + i) + "s ease-in-out " + (-i * 0.7) + "s infinite alternate;"); }
    else if (st === "liquid") { h += dot(50, 50, 78, "radial-gradient(circle," + pal[0] + " 0," + pal[1 % pal.length] + " 45%,transparent 70%)", "filter:blur(12px);opacity:.75;animation:bflg-blob 4.2s ease-in-out infinite;"); h += dot(56, 44, 50, glow(pal[2 % pal.length], 0.4), "filter:blur(14px);opacity:.6;animation:bflg-blob 5.4s ease-in-out -2s infinite reverse;"); }
    else if (st === "bokeh") for (i = 0; i < 10; i++) { var a = R() * Math.PI * 2, rr = 30 + R() * 16; c = pal[i % pal.length]; h += dot(50 + Math.cos(a) * rr, 50 + Math.sin(a) * rr, 5 + R() * 9, c, "filter:blur(" + (1 + R() * 3).toFixed(1) + "px);opacity:.6;animation:bflg-twinkle " + (1.6 + R() * 1.6).toFixed(2) + "s ease-in-out " + (-R() * 2).toFixed(2) + "s infinite;"); }
    else if (st === "dust") for (i = 0; i < 28; i++) { var a2 = R() * Math.PI * 2, r2 = 18 + R() * 30; c = pal[i % pal.length]; h += dot(50 + Math.cos(a2) * r2, 50 + Math.sin(a2) * r2, 0.9 + R() * 1.4, c, "box-shadow:0 0 6px " + c + ";animation:bflg-twinkle " + (0.9 + R() * 1.4).toFixed(2) + "s ease-in-out " + (-R() * 2).toFixed(2) + "s infinite;"); }
    else if (st === "tunnel") for (i = 0; i < 3; i++) { c = pal[i % pal.length]; h += dot(50, 50, 70 + i * 8, "transparent", "border:2px solid " + c + ";box-sizing:border-box;box-shadow:0 0 14px " + c + ",inset 0 0 14px " + c + ";animation:bflg-ring 2.4s ease-out " + (-i * 0.8) + "s infinite;"); }
    // NAMED (Dec 12 2026, LG-2): no rays (the demos have none, e.g. behind the lion in demo-25); the soft glow stays.
    // BEFORE: a turning repeating-conic-gradient ray dot (92%, pal[0] 0 9deg, transparent 9deg 30deg, blur 5px, opacity .75, bflg-turn 14s) + this glow
    else if (st === "bloom") h += dot(50, 50, 60, glow(pal[1 % pal.length], 0.45), "filter:blur(10px);opacity:.7;");
    else if (st === "kaleido") h += dot(50, 50, 96, "repeating-conic-gradient(from 0deg," + pal.concat(pal[0]).map(function (x, k, arr) { return x + " " + Math.round(k * 60 / (arr.length - 1)) + "deg"; }).join(",") + ")", "-webkit-mask-image:radial-gradient(circle,#000 20%,transparent 68%);mask-image:radial-gradient(circle,#000 20%,transparent 68%);filter:blur(3px);opacity:.7;animation:bflg-turn 10s linear infinite;");
    else if (st === "mandala") { h += dot(50, 50, 84, "transparent", "border:1.5px dashed " + pal[0] + ";box-sizing:border-box;opacity:.85;animation:bflg-turn 18s linear infinite;"); h += dot(50, 50, 70, "transparent", "border:1.5px dashed " + pal[1 % pal.length] + ";box-sizing:border-box;opacity:.7;animation:bflg-turn 14s linear infinite reverse;"); }
    else if (st === "nebula") { h += dot(40, 46, 80, glow(pal[0], 0.45), "filter:blur(16px);opacity:.7;animation:bflg-curl 6s ease-in-out infinite alternate;"); h += dot(62, 56, 66, glow(pal[1 % pal.length], 0.4), "filter:blur(18px);opacity:.6;animation:bflg-curl 7s ease-in-out -3s infinite alternate;");
      for (i = 0; i < 18; i++) h += dot(10 + R() * 80, 10 + R() * 80, 0.8 + R(), "#fff", "animation:bflg-twinkle " + (1 + R() * 1.5).toFixed(2) + "s ease-in-out " + (-R() * 2).toFixed(2) + "s infinite;"); }
    else if (st === "aurora") for (i = 0; i < 2; i++) h += '<i style="left:-10%;top:' + (28 + i * 22) + '%;width:120%;height:26%;border-radius:50%;background:linear-gradient(90deg,transparent,' + pal.join(",") + ',transparent);filter:blur(16px);opacity:.7;animation:bflg-sway ' + (4 + i * 1.3) + 's ease-in-out ' + (-i) + 's infinite;"></i>';
    else if (st === "prism" || st === "glitch") {
      // two tinted copies of the gift, side by side with it, in place (both also form and break apart with it)
      var tints = st === "prism" ? ["hue-rotate(-40deg) saturate(1.6)", "hue-rotate(160deg) saturate(1.6)"] : ["hue-rotate(180deg) saturate(2)", "hue-rotate(300deg) saturate(2)"];
      h += dot(50, 50, 70, glow(pal[0], 0.4), "filter:blur(14px);opacity:.6;");
      tints.forEach(function (tf, k) {
        h += '<img src="' + esc(src) + '" alt="" style="position:absolute;left:18.75%;top:18.75%;width:62.5%;height:62.5%;object-fit:contain;opacity:.5;filter:url(#' + fid + ') ' + tf + ';' +
          (st === "glitch" ? "clip-path:inset(" + (k ? "52% 0 8% 0" : "10% 0 55% 0") + ");animation:bflg-glitch .9s steps(5) " + (-k * 0.4) + "s infinite;" : "animation:bflg-split 2.2s ease-in-out " + (-k * 1.1) + "s infinite;") + '">';
      });
    }
    return h;
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")"; }
  function play(it) {
    var g = it.gift, root = it.root, st = stageOf(root), W = root.clientWidth || 390, H = root.clientHeight || 844, calm = reduced();
    var seed = hash(it.key) % 997 + 1, R = rand(hash(it.key)), fid = "bflgf" + (++G.seq), T = it.T;
    st.classList.toggle("is-calm", calm);
    var box = document.createElement("div"); box.className = "bflg-one"; box.setAttribute("data-gift", g.id);
    var full = !!g.full_screen, img = full && g.price_usd === 5 ? null : BASE + g.image;
    // NAMED (Dec 12 2026, LG-2): the box is sized so the picture's VISIBLE part has the demo's width (and at most its height), its visible centre on the
    // demo's spot. BEFORE: w = W * SPOT[0], h = min(H * SPOT[3], w * 0.72), the box centred on SPOT's centre (the visible gift came out smaller).
    var sp = SPOT[g.price_usd] || SPOT[1], sz = SIZE[g.id] || [], dm = DIM[g.id] || [1, 1, 0, 0, 1, 1];
    var vw = (sz[0] || sp[0]) * W, vhMax = (sz[3] || sp[3]) * H, vcx = (sz[1] || sp[1]) * W, vcy = (sz[2] || sp[2]) * H;
    var va = (dm[5] * dm[1]) / (dm[4] * dm[0]), vh = vw * va;
    if (vh > vhMax) { vh = vhMax; vw = vh / va; }
    var w = Math.round(vw / dm[4]), h = Math.round(w * dm[1] / dm[0]);
    var left = Math.round(vcx - (dm[2] + dm[4] / 2) * w), top = Math.round(vcy - (dm[3] + dm[5] / 2) * h), cx = left + w / 2, cy = top + h / 2;
    var origin = ((dm[2] + dm[4] / 2) * 100).toFixed(1) + "% " + ((dm[3] + dm[5] / 2) * 100).toFixed(1) + "%";
    var dimc = DIMS[g.id], wa = g.price_usd === 5 ? 0 : (WASH[g.price_usd] || 0.7), zoom = calm ? 0 : (ZOOM[g.id] || 0);
    var extra = "";
    if (g.price_usd === 1) {
      if (STEAM[g.id]) for (var s = 0; s < 3; s++) extra += '<i class="bflg-steam" style="left:' + ((STEAM[g.id][0] + (s - 1) * 0.1) * 100).toFixed(1) + '%;bottom:' + ((1 - (dm[3] + STEAM[g.id][1])) * 100).toFixed(1) + '%;animation-delay:' + (-s * 0.9).toFixed(1) + 's"></i>';
      for (var k = 0; k < 14; k++) { var a3 = R() * Math.PI * 2, r3 = 0.42 + R() * 0.38; extra += '<i class="bflg-spark" style="left:' + (50 + Math.cos(a3) * r3 * 100).toFixed(1) + '%;top:' + (50 + Math.sin(a3) * r3 * 90).toFixed(1) + '%;animation-delay:' + (-R() * 1.4).toFixed(2) + 's;animation-duration:' + (1 + R() * 1.2).toFixed(2) + 's;transform:scale(' + (0.5 + R() * 0.7).toFixed(2) + ')"></i>'; }
    }
    var html = filterSvg(fid, seed) +
      (wa ? '<div class="bflg-wash"><i></i></div>' : "") +
      (dimc ? '<div class="bflg-dim"><b></b><i style="background:rgba(' + dimc[0] + ',' + dimc[1] + ')"></i></div>' : "") +
      (full ? '<canvas class="bflg-cv" style="opacity:0"></canvas>' : "") +
      (img ? '<div class="bflg-piece" style="left:' + left + 'px;top:' + top + 'px;width:' + w + 'px;height:' + h + 'px">' +
        '<div class="bflg-sig" style="opacity:0">' + (full ? "" : sigHtml(g, R, fid, img)) + extra + '</div>' +
        '<div class="bflg-act a-' + (ACTIONS.indexOf(g.action) >= 0 ? g.action : "breathe") + '" style="--bflg-t:' + T + 'ms">' +
        '<div class="bflg-zoom" style="transform-origin:' + origin + '">' +
        (g.id === "pyramid" ? '<i class="bflg-beam" style="left:' + ((dm[2] + dm[4] / 2) * 100 - 2).toFixed(2) + '%;width:4%;bottom:' + ((1 - dm[3]) * 100 - 0.6).toFixed(2) + '%;height:' + Math.round(top + dm[3] * h + 40) + 'px"><b></b><i></i></i>' : "") +
        '<div class="bflg-turn"' + (g.id === "the_stars" ? ' style="position:absolute;inset:0;animation:bflg-turn 60s linear infinite"' : ' style="position:absolute;inset:0"') + '>' +
        '<img class="bflg-img" src="' + esc(img) + '" alt="" decoding="async" draggable="false" style="filter:url(#' + fid + ')"></div></div></div></div>' : "");
    box.innerHTML = html;
    st.appendChild(box);
    var beam = box.querySelector(".bflg-beam"), BEAM_AT = T * 0.55, BEAM_MS = 1500;
    var fa = box.querySelector("feFuncA"), wash = box.querySelector(".bflg-wash"), dim = box.querySelector(".bflg-dim"), zm = box.querySelector(".bflg-zoom"), sig = box.querySelector(".bflg-sig"), cv = box.querySelector(".bflg-cv");
    var draw = cv ? weather(g, cv, W, H, hash(it.key), calm, root) : null;
    var t0 = performance.now(), last = -1, rec = { key: it.key, id: g.id, price: g.price_usd, T: T, at: Date.now(), reduced: calm, full: full, image: !!img, style: g.effect.style, action: g.action, sound: null, ps: [],
      box: [left, top, w, h], vis: [Math.round(vw), Math.round(vh), Math.round(vcx), Math.round(vcy)], wash: wa, dim: !!dimc, zoomTo: zoom, zoom: 1 };
    G.played.push(rec); if (G.played.length > 60) G.played.shift();
    rec.sound = sound(g, it.ctx);
    // roar: one short screen shake when it has formed (with the roar's own peak, 1.5 s in); none with reduced motion
    if (g.action === "roar" && !calm) setTimeout(function () { if (box.isConnected) shake(root); }, FORM_MS + 300);
    function frame(now) {
      if (!box.isConnected) { done(); return; }
      var t = now - t0, p = t < FORM_MS ? t / FORM_MS : t > T - FORM_MS ? (T - t) / FORM_MS : 1;
      p = Math.max(0, Math.min(1, p));
      if (p !== last) {
        last = p;
        if (fa) fa.setAttribute("intercept", (-7.8 + 6.5 * p).toFixed(4));
        if (wash) wash.style.opacity = String(wa * p);   // NAMED (Dec 12 2026, LG-2): BEFORE the aura, (AURA[price] || 0.3) * p
        if (dim) { dim.firstChild.style.opacity = String(p); dim.lastChild.style.opacity = String(p); }
        if (sig) sig.style.opacity = String(p);
        // NAMED (Dec 12 2026, LG-2): the $5 weather fades in and out as demo-5 (no pieces); the sky gifts still form through the filter.
        // BEFORE: every canvas: opacity 1 and the filter while p < 1
        if (cv) { if (g.price_usd === 5) { cv.style.opacity = String(p); cv.style.filter = "none"; } else { cv.style.opacity = "1"; cv.style.filter = p < 1 ? "url(#" + fid + ")" : "none"; } }
        if (rec.ps.length < 400) rec.ps.push(Math.round(p * 1000) / 1000);
      }
      if (draw) draw(t, p);
      if (zm && zoom) { var zk = Math.max(0, Math.min(1, (t - (T - FORM_MS - ZOOM_MS)) / ZOOM_MS)); zk = zk * zk * (3 - 2 * zk); zm.style.transform = zk ? "scale(" + (1 + (zoom - 1) * zk).toFixed(4) + ")" : ""; rec.zoom = 1 + (zoom - 1) * zk; }
      // NAMED (Dec 12 2026, LG-3): the beam rises from the tip in the last part and fades out with the pyramid as it breaks apart (p). BEFORE: none
      if (beam) { var bk = Math.max(0, Math.min(1, (t - BEAM_AT) / BEAM_MS)); bk = bk * bk * (3 - 2 * bk); beam.style.opacity = String(bk * p); beam.style.transform = "scaleY(" + (calm ? (bk ? 1 : 0) : bk).toFixed(4) + ")"; rec.beam = bk * p; }
      if (t >= T) { done(); return; }
      it.raf = requestAnimationFrame(frame);
    }
    function done() {
      if (it.over) return; it.over = true;
      cancelAnimationFrame(it.raf);
      if (box.parentNode) box.parentNode.removeChild(box);
      if (st.parentNode && !st.children.length) st.parentNode.removeChild(st);
      rec.end = Date.now();
      if (G.playing === it) next();
    }
    it.stop = done;
    it.raf = requestAnimationFrame(frame);
  }
  function shake(root) {
    if (reduced()) return;
    [root.querySelector(".bflv-stage"), root.querySelector(".bflg-stage")].forEach(function (e) {
      if (!e) return; e.classList.remove("bflg-shake"); void e.offsetWidth; e.classList.add("bflg-shake");
      setTimeout(function () { e.classList.remove("bflg-shake"); }, 460);
    });
  }

  /* the weather and sky gifts: a canvas over the whole screen (soft radial mask, screen blend), drawn each frame from the gift's own seed */
  function weather(g, cv, W, H, seed, calm, root) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), c = cv.getContext("2d"); if (!c) return null;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var R = rand(seed), i;
    function bolt(x0, y0, len, R2, fork) {
      var pts = [[x0, y0]], x = x0, y = y0, segs = 14;
      for (var k = 0; k < segs; k++) { x += (R2() - 0.5) * 34; y += len / segs; pts.push([x, y]); }
      var br = [];
      if (fork) for (var f = 0; f < 3; f++) { var at = pts[3 + Math.floor(R2() * 8)]; br.push(bolt(at[0], at[1], len * (0.25 + R2() * 0.2), R2, false).pts); }
      return { pts: pts, br: br };
    }
    function stroke(pts, w, col) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (var k = 1; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    function drawBolt(b, a) {
      c.lineCap = "round"; c.lineJoin = "round";
      [b.pts].concat(b.br).forEach(function (pts, k) { stroke(pts, k ? 4 : 7, "rgba(170,150,255," + 0.22 * a + ")"); stroke(pts, k ? 1 : 1.8, "rgba(245,240,255," + a + ")"); });
    }
    if (g.id === "rain") {
      // NAMED (Dec 12 2026, LG-2): heavier, as demo-5. BEFORE [[70, 12, 0.55, 0.22, 1], [50, 20, 0.85, 0.36, 1.2], [26, 32, 1.25, 0.55, 1.6]]
      var layers = [[110, 14, 0.55, 0.3, 1], [80, 22, 0.85, 0.46, 1.2], [40, 36, 1.25, 0.66, 1.6]].map(function (L) {
        var d = []; for (var k = 0; k < L[0]; k++) d.push([R() * (W + 40) - 20, R() * H, 0.8 + R() * 0.4]); return { d: d, len: L[1], v: L[2], a: L[3], w: L[4] };
      });
      // NAMED (Dec 12 2026, LG-2): demo-5's puddle: a lit band of water at the bottom with rings and crowns where the drops land. BEFORE: 16 small arcs over the lower third
      // NAMED (Dec 12 2026, LG-3): brighter and wider, as demo-5. BEFORE: 34 rings at H * (0.85 + R() * 0.14), size 0.6 + R() * 0.8
      var splash = []; for (i = 0; i < 56; i++) splash.push([R() * W, H * (0.78 + R() * 0.21), R() * 900, 0.8 + R() * 1.0]);
      var drops = []; for (i = 0; i < 20; i++) drops.push([R() * W, R() * H * 0.9, 1.6 + R() * 3.2, 0.004 + R() * 0.01]);
      return function (t) {
        c.clearRect(0, 0, W, H);
        layers.forEach(function (L) {
          c.strokeStyle = "rgba(200,220,255," + L.a + ")"; c.lineWidth = L.w; c.beginPath();
          L.d.forEach(function (q) { var y = (q[1] + t * L.v * q[2]) % (H + L.len) - L.len, x = q[0] + y * 0.08; c.moveTo(x, y); c.lineTo(x + L.len * 0.08, y + L.len); });
          c.stroke();
        });
        // NAMED (Dec 12 2026, LG-3): BEFORE the band from H * 0.8, stops 0 / .16 / .34
        var pg = c.createLinearGradient(0, H * 0.7, 0, H); pg.addColorStop(0, "rgba(160,180,220,0)"); pg.addColorStop(0.4, "rgba(170,190,228,.3)"); pg.addColorStop(1, "rgba(205,220,248,.58)");
        c.fillStyle = pg; c.fillRect(0, H * 0.7, W, H * 0.3);
        splash.forEach(function (s) {
          var a = ((t + s[2]) % 900) / 900, rx = (4 + a * 32) * s[3], ry = rx * 0.24;   // (LG-3: BEFORE (3 + a * 22), alpha .62, width 1.1)
          c.strokeStyle = "rgba(225,238,255," + (0.9 * (1 - a)) + ")"; c.lineWidth = 1.5; c.beginPath(); c.ellipse(s[0], s[1], rx, ry, 0, 0, 2 * Math.PI); c.stroke();
          if (a < 0.22) { var u = a / 0.22; c.strokeStyle = "rgba(240,246,255," + (0.95 * (1 - u)) + ")"; c.beginPath();
            for (var m = -2; m <= 2; m++) { c.moveTo(s[0] + m * 2.2, s[1]); c.lineTo(s[0] + m * (3 + 5 * u), s[1] - (4 + 9 * u) * (1 - Math.abs(m) * 0.25)); } c.stroke(); }
        });
        drops.forEach(function (q) { var y = q[1] + t * q[3]; c.fillStyle = "rgba(220,235,255,.28)"; c.beginPath(); c.arc(q[0], y, q[2], 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.arc(q[0] - q[2] * 0.35, y - q[2] * 0.35, q[2] * 0.3, 0, 7); c.fill(); });
      };
    }
    if (g.id === "thunder" || g.id === "lightning") {
      // NAMED (Dec 12 2026, LG-3): the cloud mass is the thunder photo's own clouds (its top band, above the bolts in the photo), drawn once into a sprite
      // with a soft lower edge, drifting slowly (at most 10 px). BEFORE (LG-2): 11 drawn radial clouds; (LG) 7 clouds, H * (0.05 + R() * 0.35)
      var cl = null, ph = g.id === "thunder" ? new Image() : null, sx0 = W * 0.5, sy0 = H * 0.18;
      if (ph) { ph.decoding = "async"; ph.onload = function () { var nw = ph.naturalWidth, nh = ph.naturalHeight, cw = Math.round(W * 2.6), ch = Math.round(H * 0.42);   // (a gentle stretch: about 1.6x taller than the photo's own shape)
        cl = document.createElement("canvas"); cl.width = cw; cl.height = ch; var x = cl.getContext("2d");
        x.drawImage(ph, nw * 0.05, nh * 0.05, nw * 0.9, nh * 0.31, 0, 0, cw, ch);
        x.globalCompositeOperation = "destination-in"; var fg = x.createLinearGradient(0, 0, 0, ch); fg.addColorStop(0, "#000"); fg.addColorStop(0.62, "#000"); fg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = fg; x.fillRect(0, 0, cw, ch); };
        ph.src = BASE + g.image; }
      // NAMED (Dec 12 2026, LG-2): Thunder strikes on demo-5's beat (1.1 s, 2.4 s, 3.7 s). BEFORE: every 1400 ms from 0
      // NAMED (Dec 12 2026, LG-3): Thunder strikes at 1.1 s, 2.3 s and 3.3 s: the last strike and its light are over before it breaks apart (5 s - 1.2 s).
      // BEFORE (LG-2): every 1300 ms from 1.1 s (a bolt still showed 1 s before the end)
      var HITS = g.id === "thunder" ? [1100, 2300, 3300] : null, every = 760, lastN = -1, cur = null, flash = 0;
      return function (t) {
        c.clearRect(0, 0, W, H);
        var n, ph2;
        if (HITS) { n = -1; for (var hk = 0; hk < HITS.length; hk++) if (t >= HITS[hk]) n = hk; ph2 = n >= 0 ? t - HITS[n] : 1e9; }
        else { n = Math.floor(t / every); ph2 = t - n * every; }
        if (n !== lastN) {
          lastN = n; var R2 = rand(seed + n * 7919);
          var x0 = g.id === "thunder" ? W * (0.3 + 0.4 * ((n * 0.37) % 1)) : W * (0.15 + R2() * 0.7); sx0 = x0;
          cur = g.id === "thunder" ? [bolt(x0, H * 0.18, H * 0.58, R2, true)] : [bolt(x0, 0, H * (0.45 + R2() * 0.25), R2, true), bolt(W * (0.15 + R2() * 0.7), 0, H * (0.3 + R2() * 0.2), R2, false)];
          if (g.id === "thunder" && !calm) shake(root);
        }
        var vis = ph2 < 260 ? (ph2 < 60 || (ph2 > 110 && ph2 < 180) ? 1 : 0.45) : 0;
        flash = vis ? 1 : Math.max(0, flash - 0.1);
        if (cl) {
          c.globalAlpha = 0.9; c.drawImage(cl, -W * 0.8 + (calm ? 0 : Math.sin(t / 2600) * 10), 0); c.globalAlpha = 1;
          // the cloud lights up where the bolt strikes (only on the cloud: source-atop)
          if (flash) { c.globalCompositeOperation = "source-atop"; var lg = c.createRadialGradient(sx0, sy0, 0, sx0, sy0, W * 0.62); lg.addColorStop(0, "rgba(235,215,255," + (0.85 * flash) + ")"); lg.addColorStop(0.4, "rgba(190,160,255," + (0.4 * flash) + ")"); lg.addColorStop(1, "rgba(150,120,255,0)"); c.fillStyle = lg; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "source-over"; }
        }
        if (vis && cur) cur.forEach(function (b) { drawBolt(b, vis); });
        if (flash) { c.fillStyle = "rgba(170,180,255," + (0.12 * flash) + ")"; c.fillRect(0, 0, W, H); }
      };
    }
    if (g.id === "storm") {
      // NAMED (Dec 12 2026, LG-3): the storm photo itself (as demo-5) in 4 concentric rings, each a radial-masked copy, turning in place, faster toward the
      // eye; the canvas's own radial mask softens the screen edge, screen blend. BEFORE (LG-2): 132 drawn cloud puffs on 3 spiral arms:
      /* var sp2 = document.createElement("canvas"), S2 = 96; sp2.width = sp2.height = S2; var sc = sp2.getContext("2d");
      for (var q2 = 0; q2 < 9; q2++) { var px = S2 / 2 + (R() - 0.5) * S2 * 0.36, py = S2 / 2 + (R() - 0.5) * S2 * 0.3, pr = S2 * (0.2 + R() * 0.18), gg = sc.createRadialGradient(px, py - pr * 0.3, 0, px, py, pr);
        gg.addColorStop(0, "rgba(248,250,255,.92)"); gg.addColorStop(0.45, "rgba(196,206,226,.46)"); gg.addColorStop(1, "rgba(130,142,170,0)"); sc.fillStyle = gg; sc.fillRect(0, 0, S2, S2); }
      var puffs = []; for (var arm = 0; arm < 3; arm++) for (i = 0; i < 44; i++) { var rr2 = 16 * Math.exp(0.082 * i) + R() * 8; puffs.push([rr2, i * 0.2 + arm * 2.094 + R() * 0.12, 14 + rr2 * 0.42 + R() * 12, 0.22 + R() * 0.2]); }
      return function (t) {
        c.clearRect(0, 0, W, H);
        var ex = W * 0.64, ey = H * 0.44, rot = t * 0.00022;
        puffs.forEach(function (a) { var th = a[1] + rot * (1 + 60 / (a[0] + 20)), x = ex + Math.cos(th) * a[0] * 1.05, y = ey + Math.sin(th) * a[0] * 0.62;
          c.globalAlpha = a[3]; c.drawImage(sp2, x - a[2], y - a[2] * 0.8, a[2] * 2, a[2] * 1.6); });
        c.globalAlpha = 1;
      }; */
      var RINGS = [[0, 0.3, 0.0003], [0.22, 0.52, 0.0002], [0.44, 0.76, 0.00012], [0.68, 1, 0.00006]], S3 = 768, spr = null, st0 = new Image();
      st0.decoding = "async";
      st0.onload = function () { var nw = st0.naturalWidth, nh = st0.naturalHeight, k = S3 * 1.04 / (0.94 * nh);
        spr = RINGS.map(function (r) { var cv3 = document.createElement("canvas"); cv3.width = cv3.height = S3; var x = cv3.getContext("2d");
          x.drawImage(st0, S3 / 2 - 0.53 * nw * k, S3 / 2 - 0.47 * nh * k, nw * k, nh * k);
          x.globalCompositeOperation = "destination-in"; var mg = x.createRadialGradient(S3 / 2, S3 / 2, 0, S3 / 2, S3 / 2, S3 / 2);
          if (r[0] > 0) mg.addColorStop(r[0], "rgba(0,0,0,0)"); mg.addColorStop(Math.min(1, r[0] + 0.08), "#000"); mg.addColorStop(Math.max(r[0] + 0.08, r[1] - 0.08), "#000"); mg.addColorStop(r[1], "rgba(0,0,0,0)");
          x.fillStyle = mg; x.fillRect(0, 0, S3, S3); return cv3; }); };
      st0.src = BASE + g.image;
      var ex = W * 0.6, ey = H * 0.44, RR = Math.ceil(Math.max(Math.hypot(ex, ey), Math.hypot(W - ex, H - ey), Math.hypot(ex, H - ey), Math.hypot(W - ex, ey)) * 1.04);
      return function (t) {
        c.clearRect(0, 0, W, H); if (!spr) return;
        spr.forEach(function (s, k) { c.save(); c.translate(ex, ey); c.rotate(calm ? 0 : -RINGS[k][2] * t); c.drawImage(s, -RR, -RR, RR * 2, RR * 2); c.restore(); });
      };
    }
    if (g.id === "sunshine") {
      return function (t) {
        c.clearRect(0, 0, W, H);
        var sx = W * 0.68, sy = H * 0.24, gr = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.7);
        gr.addColorStop(0, "rgba(255,236,170,.95)"); gr.addColorStop(0.18, "rgba(255,196,90,.55)"); gr.addColorStop(1, "rgba(255,150,40,0)");
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
        c.save(); c.translate(sx, sy); c.rotate(t * 0.00012);
        for (var k = 0; k < 14; k++) { c.rotate(Math.PI * 2 / 14); c.fillStyle = "rgba(255,220,140,.10)"; c.beginPath(); c.moveTo(0, 0); c.lineTo(H, -18); c.lineTo(H, 18); c.closePath(); c.fill(); }
        c.restore();
        for (var j = 1; j <= 4; j++) { var gx = sx + (W / 2 - sx) * j * 0.5, gy = sy + (H * 0.55 - sy) * j * 0.5; c.fillStyle = "rgba(255,210,150," + (0.12 - j * 0.02) + ")"; c.beginPath(); c.arc(gx, gy, 10 + j * 9, 0, 7); c.fill(); }
      };
    }
    if (g.id === "the_stars") {
      var stars = []; for (i = 0; i < 90; i++) stars.push([R() * W, R() * H, 0.4 + R() * 1.3, R() * 6.28, 0.6 + R() * 2]);
      return function (t) {
        c.clearRect(0, 0, W, H);
        stars.forEach(function (s) { var a = 0.35 + 0.65 * Math.abs(Math.sin(s[3] + t / 1000 * s[4])); c.fillStyle = "rgba(235,230,255," + a + ")"; c.beginPath(); c.arc(s[0], s[1], s[2], 0, 7); c.fill(); });
      };
    }
    if (g.id === "shooting_star") {
      var dust = []; for (i = 0; i < 60; i++) dust.push([R() * W, R() * H, 0.6 + R() * 1.6, PAL.rainbow[i % 4], R() * 6.28]);
      return function (t) {
        c.clearRect(0, 0, W, H);
        dust.forEach(function (s) { var a = 0.3 + 0.7 * Math.abs(Math.sin(s[4] + t / 700)); c.globalAlpha = a; c.fillStyle = s[3]; c.beginPath(); c.arc(s[0], s[1], s[2], 0, 7); c.fill(); });
        c.globalAlpha = 1;
        var per = 2200, k = (t % per) / per, x = W * (1.1 - k * 1.3), y = H * (0.12 + k * 0.42), len = W * 0.45;
        var gr = c.createLinearGradient(x, y, x + len, y - len * 0.32); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.15, "rgba(255,214,150,.6)"); gr.addColorStop(1, "rgba(255,180,120,0)");
        c.strokeStyle = gr; c.lineWidth = 3; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(x + len, y - len * 0.32); c.stroke();
        c.fillStyle = "rgba(255,255,255,.95)"; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill();
      };
    }
    return null;
  }

  /* the sound: once, as the gift starts forming, through the page's AudioContext (bf-live.js unlocks it on the first tap on a Live screen);
     the file loads only now. The host hears it; a viewer only with the live's sound on; never while the page is hidden. */
  function sound(g, ctx) {
    var name = g.sound, ac = ctx && ctx.audio ? ctx.audio() : null;
    var why = !ac ? "not unlocked" : ac.state !== "running" ? "not unlocked" : document.hidden ? "page hidden" : ctx.canSound && !ctx.canSound() ? "muted" : "";
    if (why) { G.refused.push({ sound: name, why: why, at: Date.now() }); return null; }
    var go = function (buf) { try { var s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.start(0); } catch (e) { /* the phone refused */ } };
    if (G.buf[name]) go(G.buf[name]);
    else fetch(BASE + name, { credentials: "same-origin" }).then(function (r) { return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, no) { var p = ac.decodeAudioData(b, ok, no); if (p && p.then) p.then(ok, no); }); })
      .then(function (buf) { G.buf[name] = buf; go(buf); }).catch(function () { /* no sound */ });
    G.sounds.push({ sound: name, gift: g.id, at: Date.now() });
    return name;
  }

  /* the Live screen closed: everything stops and leaves the page */
  function stop() {
    var it = G.playing; G.q = []; G.playing = null; if (it && it.stop) it.stop();
    G.pins.slice().forEach(unpin);
    Array.prototype.forEach.call(document.querySelectorAll(".bflg-stage,.bflg-pins"), function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
  }

  window.BFGifts = { picker: picker, receive: receive, stop: stop, catalog: catalog, select: select, send: send, note: note,
    state: function () { return G; }, TEXT: TEXT, PAL: PAL, SPOT: SPOT, SIZE: SIZE, DIM: DIM, ZOOM: ZOOM, WASH: WASH, ACTIONS: ACTIONS, STYLES: STYLES, WEATHER: WEATHER, FORM_MS: FORM_MS, NOTE_MS: NOTE_MS, SHEET_H: SHEET_H, QUEUE_MAX: QUEUE_MAX };
})();
