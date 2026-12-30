(function () {
  "use strict";

  /* THE PAGES WITHOUT THE MIST: the one place that decides. The mist shows on
     every signed-in page that loads this script EXCEPT these: the sign-in
     pages (the home page, app.html, reset-password.html, verify-email.html)
     and the Oracle pages (oracle.html, mychart.html, synastry.html,
     the-third.html), which have their own sky. A page is named by its file,
     with or without ".html" (the host serves both). The Oracle pages still
     load this tag on purpose: scripts/bf-music.js gives the music player to
     the pages that carry it. backend scripts/checkFinishingTouches.js holds
     this list, word for word.
     NAMED BEFORE → AFTER (Nov 8 2026): BEFORE, only "/" and app.html were
     skipped, so when frontend ce8c338 (Oct 31 2026) put this tag on the
     Oracle pages for the boombox, the mist came back to them. Logged out, it
     never shows.
     NAMED (Nov 25 2026, H1B, owner rule): BEFORE the mist showed on Home and
     on the composer. AFTER it never shows on Home (home.html: For You, Local,
     Following, Market and the Search screen) or on the Create (+) composer
     (compose.html), at any width; it rested over the full-screen feed's Share.
     HQ and every page opened from it, Profile and Inbox keep it exactly as it
     was. The left Guide tab (termaximus-guide.js) is not this script's and
     stays on every page that has it. */
  var TMX_NO_MIST_PAGES = ["index", "app", "reset-password", "verify-email", "oracle", "mychart", "synastry", "the-third", "home", "compose"];
  try {
    var _tmxPath  = (window.location.pathname || "").toLowerCase();
    var _tmxFile  = _tmxPath.replace(/\/+$/, "").split("/").pop().replace(/\.html$/, "");
    var _tmxSkip  = _tmxFile === "" || TMX_NO_MIST_PAGES.indexOf(_tmxFile) !== -1;
    if (_tmxSkip || !localStorage.getItem("bf_token")) return;
  } catch (e) {}

  if (document.getElementById("tmx-presence-root")) return;

  /* FIX1 2026-12-29: Back closes the chat on the few pages without scripts/bf-theme.js too (card-view.html, threads-deletion.html). BEFORE: it left the page there */
  if (!window.BFBack && !document.querySelector('script[src*="bf-back.js"]')) { var _bfBack = document.createElement("script"); _bfBack.src = "/scripts/bf-back.js"; _bfBack.async = true; (document.head || document.documentElement).appendChild(_bfBack); }

  /* controlled from elsewhere (e.g. a settings toggle); default to active/shown */
  try {
    if (localStorage.getItem("tmx_presence_active") === "0") return;
  } catch (e) {}

  /* default corner — controlled from Settings (Preferences > Mist Default
     Position); only used when no dragged position is stored, see
     _tmxRestorePosition() below. */
  var MIST_CORNERS = {
    "top-right":    { root: "top: 200px; right: 180px;",    chat: "top: 320px; right: 180px;" },
    "bottom-right": { root: "bottom: 120px; right: 180px;", chat: "bottom: 200px; right: 180px;" },
    "top-left":     { root: "top: 200px; left: 40px;",      chat: "top: 320px; left: 40px;" },
    "bottom-left":  { root: "bottom: 120px; left: 40px;",   chat: "bottom: 200px; left: 40px;" }
  };
  var _tmxCornerKey = "top-right";
  try {
    var _tmxStoredCorner = localStorage.getItem("tmx_mist_corner");
    if (_tmxStoredCorner && MIST_CORNERS[_tmxStoredCorner]) _tmxCornerKey = _tmxStoredCorner;
  } catch (e) {}
  var _tmxCorner = MIST_CORNERS[_tmxCornerKey];

  /* Under prefers-reduced-motion the mist and its chat glow hold still: no
     pulse, drift, morph, twinkle, colour cycle, streak, shooting star or
     breathing. Each part stays at its resting look. */
  var MIST_STILL = "\n@media (prefers-reduced-motion: reduce) {\n" +
    "  #tmx-core, #tmx-soul, .tmx-blob, .tmx-star, #tmx-gold-a, #tmx-gold-b, #tmx-gold-c, #tmx-chat-glow { animation: none !important; }\n" +
    "  #tmx-shoot { animation: none !important; opacity: 0 !important; }\n" +
    "  .tmx-star { opacity: var(--sp-hi, 1); transition: none; }\n" +
    /* NAMED (Nov 22 2026, FX3, found by TMX-READ): BEFORE the chat box's void kept drifting, its gold rim kept shimmering,
       its shooting star kept flying and the thinking title kept glowing under reduced motion. AFTER all four hold still
       (the shooting star's timer draws nothing either), and the box opens and closes with a plain 0.2 s fade instead of
       its ten transitions (openChat, closeChat). */
    "  #tmx-chat, #tmx-chat::before, #tmx-chat-title-name.tmx-thinking { animation: none !important; }\n" +
    "  #tmx-chat-shoot { animation: none !important; opacity: 0 !important; }\n" +
    "}\n";

  /* NAMED (Nov 22 2026, FX3): TERMAXIMUS ON THE PHONE (760 px and below; above it nothing here applies).
     BEFORE css/bf-phone.css sent the mist under the page, faded, taking no tap, and a book button opened the Guide's
     tips in a bottom sheet. AFTER, as the owner's approved boards draw it:
     THE MIST is a fixed 56 x 56 button, the same mist scaled down (all its parts, animations and theme tokens), 16 px
       from the right and 16 px above the bottom bar (and the safe area). It takes taps ("Ask Termaximus"); the corner
       setting, a saved drag position, dragging and the keep-clear shifting do not apply here. Z-index 46: over the page
       (Home's full-screen feed is 40 to 45), under every sheet, the members panel and the dialogs (50 and up). Its
       whisper keeps its size and ends at the mist's right edge, so it stays on the screen.
     THE CHAT is 8 px from each side, its bottom 10 px above the mist, its height the smaller of 420 px and the visible
       viewport less the top safe area and 16 px; with the keyboard up (visualViewport) it sits just above it, so the
       input stays in view (tmxPhoneFit below). Everything else is the chat as it is. */
  var TMX_PHONE_QUERY = "(max-width: 760px)";
  var TMX_PHONE_MIST = 56, TMX_DESK_MIST = 110;
  var TMX_PHONE = "\n@media " + TMX_PHONE_QUERY + " {\n" +
    "  #tmx-presence-root { top: auto !important; left: auto !important; right: 16px !important; bottom: calc(16px + env(safe-area-inset-bottom, 0px)) !important;\n" +
    "    translate: none !important; transform: scale(" + (TMX_PHONE_MIST / TMX_DESK_MIST).toFixed(7) + "); transform-origin: 100% 100%;\n" +
    "    z-index: 46; pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent; }\n" +
    "  html.bf-tabbar-on #tmx-presence-root { bottom: calc(56px + 16px + env(safe-area-inset-bottom, 0px)) !important; }\n" +
    "  #tmx-presence-root:focus-visible { outline: 4px solid var(--bf-accent-a, #22d3ee); outline-offset: 4px; border-radius: 50%; }\n" +
    "  #tmx-whisper { left: auto; right: 0; transform: scale(" + (TMX_DESK_MIST / TMX_PHONE_MIST).toFixed(7) + "); transform-origin: 100% 50%; }\n" +
    "  #tmx-chat, #tmx-chat-glow-wrap { top: auto !important; left: 8px !important; right: 8px !important; width: auto !important;\n" +
    "    bottom: var(--tmx-chat-bottom, calc(16px + 56px + 10px + env(safe-area-inset-bottom, 0px))) !important;\n" +
    "    height: var(--tmx-chat-h, min(420px, calc(100vh - env(safe-area-inset-top, 0px) - 16px))) !important; }\n" +
    "  html.bf-tabbar-on #tmx-chat, html.bf-tabbar-on #tmx-chat-glow-wrap { bottom: var(--tmx-chat-bottom, calc(56px + 16px + 56px + 10px + env(safe-area-inset-bottom, 0px))) !important; }\n" +
    "  #tmx-chat-reset { display: none !important; }\n" +
    /* NAMED (Nov 22 2026, FX3): the closed chat is not drawn on the phone. BEFORE (desktop, unchanged) the closed box stays
       at opacity 0 with its blur and two animations; AFTER, on the phone, where it spans the screen over the turning orbit,
       it is hidden once its closing fade has ended (tmx-chat-live, set by openChat, cleared by _clearFX), so the browser
       does not re-blur and repaint an unseen 420 px box every frame. */
    "  #tmx-chat:not(.tmx-chat-live), #tmx-chat:not(.tmx-chat-live)::before { visibility: hidden; animation-play-state: paused; }\n" +
    "}\n";

  /* ── Styles ── */
  var style = document.createElement("style");
  style.textContent = [

    /* ── star-heart pulse ── */
    "@keyframes tmx-core-glow {",
    "  0%,100% { opacity: 0.72; transform: scale(1);    filter: blur(4px); }",
    "  50%      { opacity: 1.00; transform: scale(1.22); filter: blur(3px); }",
    "}",

    /* ── pulse: opacity + scale ── */
    "@keyframes tmx-pulse-a {",
    "  0%,100% { opacity: 0.55; transform: scale(1); }",
    "  50%      { opacity: 0.72; transform: scale(1.15); }",
    "}",
    "@keyframes tmx-pulse-b {",
    "  0%,100% { opacity: 0.48; transform: scale(1); }",
    "  50%      { opacity: 0.68; transform: scale(1.20); }",
    "}",
    "@keyframes tmx-pulse-c {",
    "  0%,100% { opacity: 0.50; transform: scale(1); }",
    "  50%      { opacity: 0.66; transform: scale(1.12); }",
    "}",

    /* ── drift: translate wander, each blob traces a different lazy path ── */
    "@keyframes tmx-drift-a {",
    "  0%   { translate: 0px   0px;  }",
    "  20%  { translate: -5px  3px;  }",
    "  40%  { translate: 4px   6px;  }",
    "  60%  { translate: 7px  -2px;  }",
    "  80%  { translate: -2px -6px;  }",
    "  100% { translate: 0px   0px;  }",
    "}",
    "@keyframes tmx-drift-b {",
    "  0%   { translate: 0px   0px;  }",
    "  25%  { translate: 6px  -5px;  }",
    "  50%  { translate: -4px -7px;  }",
    "  75%  { translate: -7px  4px;  }",
    "  100% { translate: 0px   0px;  }",
    "}",
    "@keyframes tmx-drift-c {",
    "  0%   { translate: 0px  0px;   }",
    "  15%  { translate: 5px  7px;   }",
    "  45%  { translate: -6px 4px;   }",
    "  70%  { translate: 3px -6px;   }",
    "  90%  { translate: -4px -3px;  }",
    "  100% { translate: 0px  0px;   }",
    "}",

    /* ── morph: border-radius shape-shifting ── */
    "@keyframes tmx-morph-a {",
    "  0%   { border-radius: 62% 38% 54% 46% / 44% 56% 44% 56%; }",
    "  25%  { border-radius: 38% 62% 42% 58% / 58% 42% 62% 38%; }",
    "  50%  { border-radius: 50% 50% 66% 34% / 36% 64% 48% 52%; }",
    "  75%  { border-radius: 44% 56% 36% 64% / 62% 38% 56% 44%; }",
    "  100% { border-radius: 62% 38% 54% 46% / 44% 56% 44% 56%; }",
    "}",
    "@keyframes tmx-morph-b {",
    "  0%   { border-radius: 46% 54% 68% 32% / 56% 44% 36% 64%; }",
    "  30%  { border-radius: 64% 36% 44% 56% / 40% 60% 58% 42%; }",
    "  60%  { border-radius: 34% 66% 52% 48% / 62% 38% 44% 56%; }",
    "  100% { border-radius: 46% 54% 68% 32% / 56% 44% 36% 64%; }",
    "}",
    "@keyframes tmx-morph-c {",
    "  0%   { border-radius: 56% 44% 38% 62% / 48% 52% 66% 34%; }",
    "  20%  { border-radius: 40% 60% 58% 42% / 64% 36% 42% 58%; }",
    "  55%  { border-radius: 66% 34% 48% 52% / 38% 62% 54% 46%; }",
    "  80%  { border-radius: 48% 52% 62% 38% / 56% 44% 36% 64%; }",
    "  100% { border-radius: 56% 44% 38% 62% / 48% 52% 66% 34%; }",
    "}",

    /* ── container ── */
    "#tmx-presence-root {",
    "  position: fixed;",
    "  " + _tmxCorner.root,
    "  z-index: 2147483647;",
    "  pointer-events: none;",
    "  width: 110px;",
    "  height: 110px;",
    "  overflow: visible;",
    "  transition: -webkit-mask-size 5s ease-in-out, mask-size 5s ease-in-out;",
    "}",

    /* star-heart: burning white-blue sun with gold outer bloom */
    "#tmx-core {",
    "  position: absolute;",
    "  width: 67px;",
    "  height: 67px;",
    "  top: 22px;",
    "  left: 22px;",
    "  pointer-events: none;",
    "  border-radius: 50%;",
    "  background: radial-gradient(ellipse at 50% 50%,",
    "    rgba(var(--tmx-core-1, 255,255,255),0.98)  0%,",
    "    rgba(var(--tmx-core-2, 200,230,255),0.92)  6%,",
    "    rgba(var(--tmx-core-3, 100,180,255),0.80)  14%,",
    "    rgba(var(--tmx-core-4, 60,120,255),0.60)   24%,",
    "    rgba(var(--tmx-core-5, 180,100,255),0.38)  38%,",
    "    rgba(var(--tmx-dust-1, 220,168,60),0.22)   54%,",
    "    rgba(var(--tmx-dust-2, 200,140,40),0.08)   70%,",
    "    transparent             100%",
    "  );",
    "  filter: blur(4px);",
    "  animation: tmx-core-glow 5.5s ease-in-out infinite;",
    "}",

    /* outer bloom — second layer, larger and softer */
    "#tmx-core::after {",
    "  content: '';",
    "  position: absolute;",
    "  inset: -22px;",
    "  border-radius: 50%;",
    "  background: radial-gradient(ellipse at 50% 50%,",
    "    rgba(var(--tmx-core-6, 140,180,255),0.28)  0%,",
    "    rgba(var(--tmx-core-7, 100,120,255),0.14)  40%,",
    "    rgba(var(--tmx-dust-1, 220,168,60),0.08)   65%,",
    "    transparent             100%",
    "  );",
    "  filter: blur(14px);",
    "}",

    /* soul-color cycle: radial-gradient reaches transparent before element
       edges — corners are fully empty, blur has nothing to spread outward  */
    "@keyframes tmx-soul-cycle {",
    "  0%   { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-1, 80,15,110),0.62) 0%, rgba(var(--tmx-pulse-1, 80,15,110),0)  55%); }",
    "  20%  { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-2, 90,6,22),0.58)   0%, rgba(var(--tmx-pulse-2, 90,6,22),0)    55%); }",
    "  40%  { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-3, 12,6,85),0.65)   0%, rgba(var(--tmx-pulse-3, 12,6,85),0)    55%); }",
    "  60%  { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-4, 0,32,48),0.55)   0%, rgba(var(--tmx-pulse-4, 0,32,48),0)    55%); }",
    "  80%  { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-5, 70,16,4),0.60)   0%, rgba(var(--tmx-pulse-5, 70,16,4),0)    55%); }",
    "  100% { background: radial-gradient(circle at 50% 50%, rgba(var(--tmx-pulse-1, 80,15,110),0.62) 0%, rgba(var(--tmx-pulse-1, 80,15,110),0)  55%); }",
    "}",
    "#tmx-soul {",
    "  position: absolute;",
    "  width: 90px;",
    "  height: 90px;",
    "  top: 10px;",
    "  left: 10px;",
    "  pointer-events: none;",
    "  filter: blur(22px);",
    "  animation: tmx-soul-cycle 80s ease-in-out infinite;",
    "}",

    ".tmx-blob {",
    "  position: absolute;",
    "  pointer-events: auto;",
    "  cursor: pointer;",
    "}",

    /* blob A — near-black indigo / dark void */
    ".tmx-blob-a {",
    "  width: 86px;",
    "  height: 86px;",
    "  top: 12px;",
    "  left: 12px;",
    "  background: radial-gradient(ellipse at 42% 40%,",
    "    rgba(var(--tmx-haze-1, 48,12,150),0.88)   0%,",
    "    rgba(var(--tmx-haze-2, 16,4,68),0.74)     45%,",
    "    rgba(var(--tmx-haze-3, 4,0,24),0)         100%",
    "  );",
    "  filter: blur(19px);",
    "  animation:",
    "    tmx-pulse-a  4.2s ease-in-out infinite,",
    "    tmx-drift-a  9s   ease-in-out infinite,",
    "    tmx-morph-a  8s   ease-in-out infinite;",
    "}",

    /* blob B — dark abyss violet / near-black magenta */
    ".tmx-blob-b {",
    "  width: 72px;",
    "  height: 72px;",
    "  top: 0px;",
    "  left: 31px;",
    "  background: radial-gradient(ellipse at 48% 44%,",
    "    rgba(var(--tmx-haze-4, 88,8,95),0.84)     0%,",
    "    rgba(var(--tmx-haze-5, 45,4,60),0.66)     48%,",
    "    rgba(var(--tmx-haze-6, 16,1,28),0)        100%",
    "  );",
    "  filter: blur(24px);",
    "  animation:",
    "    tmx-pulse-b  5s    ease-in-out infinite 1.1s,",
    "    tmx-drift-b  11s   ease-in-out infinite 0.7s,",
    "    tmx-morph-b  10s   ease-in-out infinite 1.2s;",
    "}",

    /* blob C — deep space navy / dark blue-black */
    ".tmx-blob-c {",
    "  width: 77px;",
    "  height: 77px;",
    "  top: 31px;",
    "  left: 0px;",
    "  background: radial-gradient(ellipse at 44% 46%,",
    "    rgba(var(--tmx-haze-7, 12,6,100),0.90)    0%,",
    "    rgba(var(--tmx-haze-8, 6,2,55),0.70)      50%,",
    "    rgba(var(--tmx-haze-9, 2,0,22),0)         100%",
    "  );",
    "  filter: blur(22px);",
    "  animation:",
    "    tmx-pulse-c  3.7s  ease-in-out infinite 2.2s,",
    "    tmx-drift-c  13s   ease-in-out infinite 1.8s,",
    "    tmx-morph-c  7s    ease-in-out infinite 2.5s;",
    "}",

    /* ── sparkle stars ── */
    "@keyframes tmx-spark {",
    "  0%,100% { opacity: var(--sp-lo, 0.15); }",
    "  50%      { opacity: var(--sp-hi, 1.00); }",
    "}",

    /* star drift — 6 path variants, 15-25s, subtle translate */
    "@keyframes tmx-sdrift-1 {",
    "  0%   { translate: 0px 0px;   }",
    "  25%  { translate: 3px -2px;  }",
    "  50%  { translate: 5px  2px;  }",
    "  75%  { translate: 2px  4px;  }",
    "  100% { translate: 0px  0px;  }",
    "}",
    "@keyframes tmx-sdrift-2 {",
    "  0%   { translate:  0px  0px; }",
    "  30%  { translate: -4px  3px; }",
    "  60%  { translate: -2px -3px; }",
    "  100% { translate:  0px  0px; }",
    "}",
    "@keyframes tmx-sdrift-3 {",
    "  0%   { translate: 0px  0px;  }",
    "  20%  { translate: 4px  3px;  }",
    "  55%  { translate: 2px -4px;  }",
    "  80%  { translate: -3px 2px;  }",
    "  100% { translate: 0px  0px;  }",
    "}",
    "@keyframes tmx-sdrift-4 {",
    "  0%   { translate:  0px 0px;  }",
    "  35%  { translate: -3px -4px; }",
    "  70%  { translate:  4px -2px; }",
    "  100% { translate:  0px  0px; }",
    "}",
    "@keyframes tmx-sdrift-5 {",
    "  0%   { translate: 0px  0px;  }",
    "  40%  { translate: -5px 2px;  }",
    "  65%  { translate: -2px -3px; }",
    "  100% { translate: 0px  0px;  }",
    "}",
    "@keyframes tmx-sdrift-6 {",
    "  0%   { translate: 0px 0px;   }",
    "  25%  { translate: 3px  4px;  }",
    "  50%  { translate: -3px 3px;  }",
    "  80%  { translate: 2px -4px;  }",
    "  100% { translate: 0px  0px;  }",
    "}",

    /* swirl — graceful arc sweeps, wider range than drift */
    "@keyframes tmx-sswirl-1 {",
    "  0%   { translate:  0px   0px; }",
    "  18%  { translate:  6px  -5px; }",
    "  40%  { translate:  9px   2px; }",
    "  62%  { translate:  4px   7px; }",
    "  82%  { translate: -3px   4px; }",
    "  100% { translate:  0px   0px; }",
    "}",
    "@keyframes tmx-sswirl-2 {",
    "  0%   { translate:  0px   0px; }",
    "  22%  { translate: -5px  -6px; }",
    "  45%  { translate: -8px   2px; }",
    "  68%  { translate: -2px   7px; }",
    "  85%  { translate:  4px   3px; }",
    "  100% { translate:  0px   0px; }",
    "}",

    /* orbit — four-waypoint circular path around base position */
    "@keyframes tmx-sorbit-1 {",
    "  0%   { translate:  0px   5px; }",
    "  25%  { translate:  5px   0px; }",
    "  50%  { translate:  0px  -5px; }",
    "  75%  { translate: -5px   0px; }",
    "  100% { translate:  0px   5px; }",
    "}",
    "@keyframes tmx-sorbit-2 {",
    "  0%   { translate:  0px   4px; }",
    "  25%  { translate: -5px   1px; }",
    "  50%  { translate: -1px  -4px; }",
    "  75%  { translate:  5px  -1px; }",
    "  100% { translate:  0px   4px; }",
    "}",

    /* still — blink only, no spatial motion */
    "@keyframes tmx-snone {",
    "  0%, 100% { translate: 0px 0px; }",
    "}",

    /* each star: bright radial core + cross rays via ::before / ::after */
    ".tmx-star {",
    "  position: absolute;",
    "  border-radius: 50%;",
    "  pointer-events: none;",
    "  overflow: visible;",
    "  transition: top 18s ease-in-out, left 18s ease-in-out;",
    "  animation:",
    "    tmx-spark var(--sp-dur,5s) ease-in-out infinite var(--sp-del,0s),",
    "    var(--sd-name,tmx-sdrift-1) var(--sd-dur,20s) ease-in-out infinite var(--sd-del,0s);",
    "}",
    ".tmx-star::before, .tmx-star::after {",
    "  content: '';",
    "  position: absolute;",
    "  top: 50%; left: 50%;",
    "  border-radius: 1px;",
    "  opacity: 0.55;",
    "}",
    /* horizontal ray */
    ".tmx-star::before {",
    "  width: 520%; height: 1px;",
    "  transform: translate(-50%,-50%);",
    "  background: linear-gradient(90deg,",
    "    transparent 0%, currentColor 50%, transparent 100%);",
    "}",
    /* vertical ray */
    ".tmx-star::after {",
    "  width: 1px; height: 520%;",
    "  transform: translate(-50%,-50%);",
    "  background: linear-gradient(180deg,",
    "    transparent 0%, currentColor 50%, transparent 100%);",
    "}",

    /* ── gold dust & streaks ── */
    "@keyframes tmx-gold-drift-a {",
    "  0%,100% { opacity: 0.22; transform: rotate(-32deg) translate(0,0); }",
    "  40%      { opacity: 0.34; transform: rotate(-28deg) translate(-4px,3px); }",
    "  70%      { opacity: 0.16; transform: rotate(-35deg) translate(3px,-2px); }",
    "}",
    "@keyframes tmx-gold-drift-b {",
    "  0%,100% { opacity: 0.18; transform: rotate(55deg) translate(0,0); }",
    "  35%      { opacity: 0.30; transform: rotate(58deg) translate(3px,4px); }",
    "  65%      { opacity: 0.10; transform: rotate(52deg) translate(-3px,2px); }",
    "}",
    "@keyframes tmx-gold-drift-c {",
    "  0%,100% { opacity: 0.26; transform: scale(1)    translate(0,0); }",
    "  50%      { opacity: 0.14; transform: scale(1.18) translate(2px,-3px); }",
    "}",

    /* streak A — thin diagonal slash, upper-left region */
    "#tmx-gold-a {",
    "  position: absolute;",
    "  width: 8px;",
    "  height: 53px;",
    "  top: 10px;",
    "  left: 22px;",
    "  pointer-events: none;",
    "  border-radius: 50%;",
    "  background: radial-gradient(ellipse at 50% 50%,",
    "    rgba(var(--tmx-dust-3, 240,200,80),0.55) 0%,",
    "    rgba(var(--tmx-dust-4, 220,170,50),0.28) 40%,",
    "    transparent           100%",
    "  );",
    "  filter: blur(10px);",
    "  animation: tmx-gold-drift-a 11s ease-in-out infinite 0.6s;",
    "}",

    /* streak B — wider slash, lower-right region */
    "#tmx-gold-b {",
    "  position: absolute;",
    "  width: 10px;",
    "  height: 43px;",
    "  top: 53px;",
    "  left: 62px;",
    "  pointer-events: none;",
    "  border-radius: 50%;",
    "  background: radial-gradient(ellipse at 50% 50%,",
    "    rgba(var(--tmx-dust-5, 255,210,90),0.48) 0%,",
    "    rgba(var(--tmx-dust-6, 220,165,45),0.22) 45%,",
    "    transparent           100%",
    "  );",
    "  filter: blur(12px);",
    "  animation: tmx-gold-drift-b 9s ease-in-out infinite 2.3s;",
    "}",

    /* dust C — soft shapeless gold bloom, center-left */
    "#tmx-gold-c {",
    "  position: absolute;",
    "  width: 41px;",
    "  height: 26px;",
    "  top: 41px;",
    "  left: 12px;",
    "  pointer-events: none;",
    "  border-radius: 50%;",
    "  background: radial-gradient(ellipse at 50% 50%,",
    "    rgba(var(--tmx-dust-7, 235,195,75),0.32) 0%,",
    "    rgba(var(--tmx-dust-8, 210,160,40),0.12) 55%,",
    "    transparent           100%",
    "  );",
    "  filter: blur(16px);",
    "  animation: tmx-gold-drift-c 13s ease-in-out infinite 4.8s;",
    "}",

    /* ── shooting star ── */
    "@keyframes tmx-shoot-fly {",
    "  0%   { opacity: 0;    transform: translateX(0);                       }",
    "  8%   { opacity: 0.60;                                                 }",
    "  75%  { opacity: 0.50;                                                 }",
    "  100% { opacity: 0;    transform: translateX(var(--shoot-dist,168px)); }",
    "}",
    "#tmx-shoot {",
    "  position: absolute;",
    "  width: 36px;",
    "  height: 1px;",
    "  border-radius: 1px;",
    "  pointer-events: none;",
    "  opacity: 0;",
    "  transform-origin: right center;",
    "  background: linear-gradient(90deg,",
    "    transparent              0%,",
    "    rgba(var(--tmx-trail-1, 190,210,255),0.08)   18%,",
    "    rgba(var(--tmx-trail-2, 205,218,255),0.38)   52%,",
    "    rgba(var(--tmx-trail-3, 210,220,255),0.14)   82%,",
    "    transparent             100%",
    "  );",
    "}",

    /* ghost whisper text */
    "#tmx-whisper {",
    "  position: absolute;",
    "  top: 50px;",
    "  left: 50%;",
    "  transform: translateX(-50%);",
    "  pointer-events: none;",
    "  white-space: nowrap;",
    "  font-size: 11px;",
    "  font-weight: 600;",
    "  font-family: Georgia, 'Palatino Linotype', serif;",
    "  letter-spacing: 0.18em;",
    "  text-transform: uppercase;",
    "  color: rgba(var(--tmx-whisper-1, 215,205,245),1);",
    "  opacity: 0;",
    "  transition: opacity 3s ease-in-out;",
    "  -webkit-user-select: none;",
    "  user-select: none;",
    "}",

    /* ── chat panel back-glow: compact brand-gradient aura + breathing pulse ── */
    "#tmx-chat-glow-wrap {",
    "  position: fixed;",
    "  " + _tmxCorner.chat,
    "  width: min(288px, calc(100vw - 16px));",
    "  height: 340px;",
    "  z-index: 2147483646;",
    "  pointer-events: none;",
    "  opacity: 0;",
    "  transition: opacity 1.3s ease;",
    "}",
    "#tmx-chat-glow-wrap.tmx-glow-active { opacity: 1; }",
    "#tmx-chat-glow {",
    "  position: absolute;",
    "  inset: -32px;",
    "  border-radius: 30px;",
    "  filter: blur(15px);",
    "  transform-origin: 50% 50%;",
    "  background: radial-gradient(ellipse at 50% 50%, rgba(var(--tmx-chat-glow-a, 0,229,255),0.80) 0%var(--tmx-chat-glow-mid, ), rgba(var(--tmx-chat-glow-b, 123,47,247),0.48) 45%, rgba(var(--tmx-chat-glow-c, 168,85,247),0.24) 75%, transparent 100%);",
    "  box-shadow: 0 0 30px 7px rgba(var(--tmx-chat-glow-a, 0,229,255),0.45), 0 0 60px 13px rgba(var(--tmx-chat-glow-b, 123,47,247),0.32), 0 0 100px 18px rgba(var(--tmx-chat-glow-c, 168,85,247),0.18);",
    "  animation: tmx-chat-glow-breathe 5s ease-in-out infinite;",
    "}",
    "@keyframes tmx-chat-glow-breathe {",
    "  0%,100% { transform: scale(1);     opacity: 0.78; }",
    "  50%      { transform: scale(1.06); opacity: 0.96; }",
    "}",
    "@keyframes tmx-chat-void {",
    "  0%   { background-position: 15% 20%, 85% 80%, 50% 50%, 40% 60%; }",
    "  25%  { background-position: 75% 35%, 20% 65%, 65% 25%, 80% 20%; }",
    "  50%  { background-position: 85% 80%, 15% 20%, 35% 75%, 10% 85%; }",
    "  75%  { background-position: 30% 70%, 70% 30%, 55% 45%, 60% 40%; }",
    "  100% { background-position: 15% 20%, 85% 80%, 50% 50%, 40% 60%; }",
    "}",
    "#tmx-chat {",
    "  position: fixed;",
    "  " + _tmxCorner.chat,
    "  width: min(288px, calc(100vw - 16px));",
    "  height: 340px;",
    "  z-index: 2147483647;",
    "  display: flex;",
    "  flex-direction: column;",
    "  border-radius: 16px;",
    "  background:",
    "    radial-gradient(ellipse at 50% 50%, rgba(22,5,65,0.14)  0%, transparent 58%),",
    "    radial-gradient(ellipse at 50% 50%, rgba(35,3,40,0.10)  0%, transparent 54%),",
    "    radial-gradient(ellipse at 50% 50%, rgba(4,2,48,0.16)   0%, transparent 64%),",
    "    radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.30)    0%, transparent 70%),",
    "    rgba(2,1,10,0.98);",
    "  background-size: 200% 200%, 200% 200%, 200% 200%, 240% 240%;",
    "  border: none;",
    "  box-shadow: 0 8px 40px rgba(0,0,0,0.65);",
    "  animation: tmx-chat-void 22s ease-in-out infinite;",
    "  backdrop-filter: blur(24px);",
    "  -webkit-backdrop-filter: blur(24px);",
    "  overflow: hidden;",
    "  opacity: 0;",
    "  pointer-events: none;",
    "  transform-origin: bottom right;",
    "}",
    /* thick living gold rim — gradient ring masked to a frame, shimmer wanders slowly */
    "#tmx-chat::before {",
    "  content: '';",
    "  position: absolute;",
    "  inset: 0;",
    "  border-radius: 16px;",
    "  padding: 4px;",
    "  z-index: 2;",
    "  pointer-events: none;",
    "  background: linear-gradient(135deg,",
    "    #6b4e00 0%, #b8860b 14%, #fff6d5 24%, #d4af37 34%,",
    "    #f7dd8a 46%, #8b6508 58%, #fff3c4 70%, #b8860b 82%, #6b4e00 100%);",
    "  background-size: 260% 260%;",
    "  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);",
    "  -webkit-mask-composite: xor;",
    "  mask-composite: exclude;",
    "  animation: tmx-gold-shimmer 7s ease-in-out infinite;",
    "}",
    "@keyframes tmx-gold-shimmer {",
    "  0%,100% { background-position: 15% 20%; }",
    "  25%      { background-position: 70% 35%; }",
    "  50%      { background-position: 85% 75%; }",
    "  75%      { background-position: 30% 65%; }",
    "}",
    /* live canvas deep-space starfield — replaces the old tiled-gradient
       #tmx-chat::after background; see createTmxStarfield() below */
    "#tmx-chat-canvas {",
    "  position: absolute;",
    "  inset: 0;",
    "  width: 100%;",
    "  height: 100%;",
    "  z-index: 0;",
    "  pointer-events: none;",
    "  border-radius: 16px;",
    "  display: block;",
    "}",
    "#tmx-chat-header, #tmx-chat-msgs, #tmx-chat-foot { position: relative; z-index: 1; }",
    /* Guide and Oracle tabs. Guide is the default; in Guide mode the Oracle's
       own three parts are hidden, never changed, and come back as they were. */
    "#tmx-chat-tabs, #tmx-guide { position: relative; z-index: 1; }",
    "#tmx-chat-tabs { display: flex; gap: 6px; padding: 6px 14px 0; flex-shrink: 0; }",
    ".tmx-tab {",
    "  flex: 1; background: rgba(80,40,180,0.12); border: 1px solid rgba(120,80,220,0.28);",
    "  border-radius: 8px 8px 0 0; color: rgba(190,175,240,0.7); cursor: pointer;",
    "  font-family: Georgia, 'Palatino Linotype', serif; font-size: 11px; letter-spacing: 0.12em;",
    "  text-transform: uppercase; padding: 5px 0;",
    "}",
    ".tmx-tab[aria-selected='true'] { background: rgba(80,40,180,0.38); color: rgba(235,225,255,0.95); }",
    ".tmx-tab:focus-visible, .tmx-guide-show:focus-visible, #tmx-guide-send:focus-visible, #tmx-guide-answer a:focus-visible { outline: 2px solid #f7dd8a; outline-offset: 2px; }",
    "#tmx-chat.tmx-mode-guide #tmx-chat-msgs, #tmx-chat.tmx-mode-guide #tmx-chat-attach-info, #tmx-chat.tmx-mode-guide #tmx-chat-foot { display: none !important; }",
    "#tmx-chat:not(.tmx-mode-guide) #tmx-guide { display: none; }",
    "#tmx-guide { flex: 1; display: flex; flex-direction: column; min-height: 0; }",
    "#tmx-guide-answer {",
    "  flex: 1; overflow-y: auto; padding: 10px 14px 6px; font-family: Georgia, 'Palatino Linotype', serif;",
    "  font-size: 12px; line-height: 1.55; color: rgba(205,192,248,0.9);",
    "}",
    "#tmx-guide-answer ol { margin: 6px 0; padding-left: 20px; }",
    "#tmx-guide-answer li { margin: 0 0 8px; }",
    "#tmx-guide-answer a { color: #f7dd8a; }",
    ".tmx-guide-note { margin: 0 0 6px; font-style: italic; }",
    ".tmx-guide-error { margin: 0; color: #ffb4b4; }",
    ".tmx-guide-show {",
    "  margin-left: 6px; background: rgba(80,40,180,0.32); border: 1px solid rgba(150,110,255,0.5);",
    "  border-radius: 6px; color: rgba(235,225,255,0.95); cursor: pointer; font-size: 11px; padding: 1px 7px;",
    "}",
    "#tmx-guide-foot { display: flex; gap: 8px; padding: 8px 14px 12px; border-top: 1px solid rgba(100,70,200,0.18); flex-shrink: 0; }",
    "#tmx-guide-input {",
    "  flex: 1; min-width: 0; background: rgba(255,255,255,0.05); border: 1px solid rgba(100,70,200,0.28);",
    "  border-radius: 8px; padding: 7px 11px; color: rgba(220,210,255,0.9);",
    "  font-family: Georgia, 'Palatino Linotype', serif; font-size: 12px;",
    "}",
    "#tmx-guide-input:focus { border-color: rgba(140,100,240,0.55); outline: none; }",
    "#tmx-guide-send {",
    "  width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(120,80,220,0.4);",
    "  background: rgba(80,40,180,0.32); color: rgba(200,180,255,0.8); font-size: 14px; cursor: pointer; flex-shrink: 0;",
    "}",
    "@media (max-width: 480px) { .tmx-guide-show { padding: 4px 9px; } #tmx-guide-answer { font-size: 13px; } }",
    /* Show me: the control the step names, outlined until a click or 6 seconds. */
    ".tmx-show-me { outline: 3px solid #f7dd8a !important; outline-offset: 3px !important; box-shadow: 0 0 0 6px rgba(247,221,138,0.28) !important; }",
    "#tmx-chat-header {",
    "  display: flex;",
    "  align-items: center;",
    "  justify-content: space-between;",
    "  padding: 12px 16px 10px;",
    "  border-bottom: 1px solid rgba(100,70,200,0.18);",
    "  flex-shrink: 0;",
    "}",
    "#tmx-chat-title {",
    "  font-family: Georgia, 'Palatino Linotype', serif;",
    "  font-size: 11px;",
    "  letter-spacing: 0.22em;",
    "  text-transform: uppercase;",
    "  color: rgba(200,185,255,0.82);",
    "}",
    "#tmx-chat-title-name {",
    "  transition: color 0.6s ease, text-shadow 0.6s ease;",
    "}",
    "@keyframes tmx-title-glow {",
    "  0%,100% { text-shadow: 0 0 6px rgba(180,130,255,0.75), 0 0 14px rgba(150,90,255,0.55), 0 0 24px rgba(130,70,255,0.35); }",
    "  50%      { text-shadow: 0 0 10px rgba(205,160,255,1), 0 0 22px rgba(175,115,255,0.85), 0 0 38px rgba(150,90,255,0.6); }",
    "}",
    "#tmx-chat-title-name.tmx-thinking {",
    "  color: rgba(228,210,255,0.98);",
    "  animation: tmx-title-glow 1.6s ease-in-out infinite;",
    "}",
    "#tmx-chat-close {",
    "  background: none;",
    "  border: none;",
    "  color: rgba(160,140,220,0.55);",
    "  font-size: 12px;",
    "  cursor: pointer;",
    "  padding: 2px 6px;",
    "  line-height: 1;",
    "  font-family: inherit;",
    "  transition: color 0.15s;",
    "}",
    /* FIX2 2026-12-29: under any open window, sheet or menu (scripts/bf-back.js sets the class and the layer). BEFORE: over them all on a tablet and a desktop, and over their X */
    "html.bf-window-open #tmx-presence-root { z-index: var(--bf-window-z, 46) !important; }",
    /* FIX1 2026-12-28: the X answers a 44 px tap on every screen; it is drawn as it was. BEFORE: 22 x 16 on an iPad and a desktop */
    "#tmx-chat-close { position: relative; }",
    "#tmx-chat-close::before { content: ''; position: absolute; inset: -14px -16px -14px -6px; }",
    "#tmx-chat-close:hover { color: rgba(200,180,255,0.9); }",
    /* the chat box moves by its header above 860px; at 860px and below it keeps its corner */
    "#tmx-chat-reset {",
    "  margin-left: auto; margin-right: 4px; background: none; border: none; color: rgba(160,140,220,0.55);",
    "  font-size: 13px; cursor: pointer; padding: 2px 6px; line-height: 1; font-family: inherit;",
    "}",
    "#tmx-chat-reset:hover { color: rgba(200,180,255,0.9); }",
    "#tmx-chat-header:focus-visible, #tmx-chat-reset:focus-visible { outline: 2px solid #f7dd8a; outline-offset: 2px; }",
    "@media (min-width: 861px) { #tmx-chat-header { cursor: move; touch-action: none; -webkit-user-select: none; user-select: none; } }",
    "@media (max-width: 860px) { #tmx-chat-reset { display: none; } }",
    "#tmx-chat-msgs {",
    "  flex: 1;",
    "  overflow-y: auto;",
    "  padding: 14px 14px 8px;",
    "  display: flex;",
    "  flex-direction: column;",
    "  gap: 10px;",
    "}",
    ".tmx-msg {",
    "  max-width: 88%;",
    "  font-family: Georgia, 'Palatino Linotype', serif;",
    "  font-size: 12px;",
    "  line-height: 1.6;",
    "  padding: 8px 12px;",
    "  border-radius: 10px;",
    "  word-break: break-word;",
    "}",
    ".tmx-msg-user {",
    "  align-self: flex-end;",
    "  background: rgba(80,40,180,0.38);",
    "  border: 1px solid rgba(120,80,220,0.3);",
    "  color: rgba(220,210,255,0.92);",
    "}",
    ".tmx-msg-oracle {",
    "  align-self: flex-start;",
    "  background: rgba(20,10,50,0.6);",
    "  border: 1px solid rgba(80,60,160,0.22);",
    "  color: rgba(190,175,240,0.82);",
    "  font-style: italic;",
    "}",
    "#tmx-chat-foot {",
    "  display: flex;",
    "  align-items: center;",
    "  gap: 8px;",
    "  padding: 10px 14px 12px;",
    "  border-top: 1px solid rgba(100,70,200,0.18);",
    "  flex-shrink: 0;",
    "}",
    "#tmx-chat-input {",
    "  flex: 1;",
    "  background: rgba(255,255,255,0.05);",
    "  border: 1px solid rgba(100,70,200,0.28);",
    "  border-radius: 8px;",
    "  padding: 7px 11px;",
    "  color: rgba(220,210,255,0.9);",
    "  font-family: Georgia, 'Palatino Linotype', serif;",
    "  font-size: 12px;",
    "  outline: none;",
    "  transition: border-color 0.2s;",
    "}",
    "#tmx-chat-input::placeholder { color: rgba(140,120,200,0.45); font-style: italic; }",
    "#tmx-chat-input:focus { border-color: rgba(140,100,240,0.55); }",
    "#tmx-chat-send {",
    "  width: 30px;",
    "  height: 30px;",
    "  border-radius: 8px;",
    "  border: 1px solid rgba(120,80,220,0.4);",
    "  background: rgba(80,40,180,0.32);",
    "  color: rgba(200,180,255,0.8);",
    "  font-size: 14px;",
    "  cursor: pointer;",
    "  display: flex;",
    "  align-items: center;",
    "  justify-content: center;",
    "  flex-shrink: 0;",
    "  transition: background 0.15s, border-color 0.15s;",
    "  font-family: inherit;",
    "  line-height: 1;",
    "}",
    "#tmx-chat-send:hover {",
    "  background: rgba(100,55,220,0.5);",
    "  border-color: rgba(150,110,255,0.55);",
    "}",
    "#tmx-chat-attach {",
    "  width: 30px;",
    "  height: 30px;",
    "  border-radius: 8px;",
    "  border: 1px solid rgba(120,80,220,0.4);",
    "  background: rgba(80,40,180,0.18);",
    "  color: rgba(200,180,255,0.8);",
    "  font-size: 13px;",
    "  cursor: pointer;",
    "  display: flex;",
    "  align-items: center;",
    "  justify-content: center;",
    "  flex-shrink: 0;",
    "  transition: background 0.15s, border-color 0.15s;",
    "  font-family: inherit;",
    "  line-height: 1;",
    "}",
    "#tmx-chat-attach:hover {",
    "  background: rgba(100,55,220,0.32);",
    "  border-color: rgba(150,110,255,0.55);",
    "}",
    "#tmx-chat-attach-info {",
    "  padding: 4px 14px 0;",
    "  font-size: 10px;",
    "  color: rgba(180,160,230,0.65);",
    "  font-style: italic;",
    "  display: none;",
    "}",
    "#tmx-chat-shoot {",
    "  position: absolute;",
    "  height: 1px;",
    "  border-radius: 1px;",
    "  pointer-events: none;",
    "  opacity: 0;",
    "  z-index: 0;",
    "  transform-origin: right center;",
    "  background: linear-gradient(90deg,",
    "    transparent              0%,",
    "    rgba(190,210,255,0.05)   18%,",
    "    rgba(205,218,255,0.22)   52%,",
    "    rgba(210,220,255,0.08)   82%,",
    "    transparent             100%",
    "  );",
    "}"

  ].join("\n") + MIST_STILL + TMX_PHONE;
  document.head.appendChild(style);

  /* ── DOM ── */
  var root = document.createElement("div");
  root.id = "tmx-presence-root";
  /* NAMED (Nov 22 2026, FX3): the mist is a button by name at every width (a tap or a click opened it before too);
     Enter and Space open it as a click does. */
  root.setAttribute("role", "button");
  root.setAttribute("aria-label", "Ask Termaximus");
  root.setAttribute("tabindex", "0");
  /* On the phone (760 px and below) the mist keeps its place: no drag, no saved spot, no keep-clear shift. */
  function tmxPhone() {
    try { return !!(window.matchMedia && window.matchMedia(TMX_PHONE_QUERY).matches); } catch (e) { return false; }
  }
  function tmxStill() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  }

  var core = document.createElement("div");
  core.id = "tmx-core";
  root.appendChild(core);

  var soul = document.createElement("div");
  soul.id = "tmx-soul";
  root.appendChild(soul);

  var starEls = [];

  var STARS = [
    /* top, left, sz, part,    glow alpha,          lo,   hi,   dur,    del,    motion,          mdur,   mdel   */
    /* ── swirl ── */
    [  7,   17,   4, "star",  0.70,   0.12, 1.00, "6.0s", "0.0s", "tmx-sswirl-1", "28s",  "0.0s" ],
    [ 42,    6,   6, "spark", 0.70,   0.08, 0.92, "5.5s", "2.1s", "tmx-sswirl-2", "24s",  "1.3s" ],
    [ 76,   24,   5, "star",  0.68,   0.10, 0.95, "4.2s", "1.8s", "tmx-sswirl-1", "26s",  "8.2s" ],
    [ 95,   82,   5, "star",  0.70,   0.10, 0.96, "3.5s", "2.6s", "tmx-sswirl-2", "32s",  "7.1s" ],
    /* ── orbit ── */
    [  5,   65,   5, "spark", 0.65,   0.10, 0.95, "4.5s", "0.7s", "tmx-sorbit-1", "22s",  "2.1s" ],
    [ 30,   50,   7, "star",  0.80,   0.10, 1.00, "3.8s", "0.4s", "tmx-sorbit-2", "30s",  "6.0s" ],
    [ 68,  102,   5, "spark", 0.65,   0.08, 0.88, "7.5s", "3.5s", "tmx-sorbit-1", "18s",  "0.8s" ],
    [100,   11,   6, "spark", 0.72,   0.08, 0.92, "8.0s", "4.2s", "tmx-sorbit-2", "25s",  "2.9s" ],
    /* ── blink only ── */
    [ 20,   96,   4, "star",  0.65,   0.14, 1.00, "7.0s", "1.4s", "tmx-snone",    "60s",  "4.5s" ],
    [ 62,   89,   4, "spark", 0.60,   0.12, 0.90, "6.5s", "2.9s", "tmx-snone",    "60s",  "3.7s" ],
    [ 90,   55,   4, "star",  0.62,   0.14, 1.00, "5.0s", "1.1s", "tmx-snone",    "60s",  "5.5s" ],
    [ 49,   38,   4, "spark", 0.60,   0.12, 0.90, "6.0s", "3.2s", "tmx-snone",    "60s",  "4.0s" ]
  ];

  /* A star's colours are the mist's --tmx-star-* (white) or --tmx-spark-*
     (gold) tokens, today's channels as the fallback: 1 is the star, 2 its glow.
     Written as one style attribute, so the var()s reach the browser as they
     are and the motion settings ride in the same place. */
  var STAR_TONES = {
    star:  ["--tmx-star-1", "255, 255, 255", "--tmx-star-2", "200, 220, 255"],
    spark: ["--tmx-spark-1", "255, 232, 150", "--tmx-spark-2", "255, 220, 100"]
  };
  STARS.forEach(function (s) {
    var el = document.createElement("div");
    el.className = "tmx-star";
    var sz = s[2];
    var tone = STAR_TONES[s[3]];
    var colour = "rgb(var(" + tone[0] + ", " + tone[1] + "))";
    var glow = "rgba(var(" + tone[2] + ", " + tone[3] + "), " + s[4].toFixed(2) + ")";
    el.setAttribute("style", [
      "top:"    + s[0] + "px",
      "left:"   + s[1] + "px",
      "width:"  + sz   + "px",
      "height:" + sz   + "px",
      "color:"  + colour,
      "background:radial-gradient(ellipse at 50% 50%," +
        colour + " 0%," + glow + " 45%,transparent 100%)",
      "box-shadow:0 0 " + (sz*1.2) + "px " + (sz*0.4) + "px " + glow,
      "--sp-lo:"   + String(s[5]),
      "--sp-hi:"   + String(s[6]),
      "--sp-dur:"  + s[7],
      "--sp-del:"  + s[8],
      "--sd-name:" + s[9],
      "--sd-dur:"  + s[10],
      "--sd-del:"  + s[11]
    ].join(";"));
    root.appendChild(el);
    starEls.push(el);
  });

  ["a", "b", "c"].forEach(function (id) {
    var g = document.createElement("div");
    g.id = "tmx-gold-" + id;
    root.appendChild(g);
  });

  ["a", "b", "c"].forEach(function (id) {
    var blob = document.createElement("div");
    blob.className = "tmx-blob tmx-blob-" + id;
    root.appendChild(blob);
  });

  document.body.appendChild(root);
  /* Assigned before the restore below reads it; declared further down, it was
     still undefined here, so the saved spot was never read back. */
  var TMX_POS_KEY = "tmx_presence_pos";
  _tmxRestorePosition();

  /* ── chat panel back-glow DOM ── */
  var chatGlowWrap = document.createElement("div");
  chatGlowWrap.id = "tmx-chat-glow-wrap";
  var chatGlow = document.createElement("div");
  chatGlow.id = "tmx-chat-glow";
  chatGlowWrap.appendChild(chatGlow);
  document.body.appendChild(chatGlowWrap);

  /* ── Chat-box starfield: THE ABYSS, scripts/bf-abyss.js (FX3, Nov 22 2026) ──
     NAMED (Nov 22 2026, FX3): BEFORE the engine was written here (createTmxStarfield). AFTER it lives in ONE shared file,
     scripts/bf-abyss.js, moved unchanged (the same nebula, three layers of 70, 35 and 16 stars, the same drawing, drift,
     twinkle, DPR cap and pause on document.hidden); the HQ orbit's centre draws it too. A page that has not loaded it
     (every page but the dashboard) gets it from here, once. Until it arrives, start/stop/resize are remembered and
     applied on arrival. Gated on the chat's own open/close state via start()/stop(), in addition to the document.hidden
     pause. */
  function createTmxStarfield(canvas) {
    var engine = null, want = false;
    function make() {
      if (engine || !window.BFAbyss) return;
      engine = window.BFAbyss.create(canvas);
      if (want) { engine.resize(); engine.start(); }
    }
    if (window.BFAbyss) make();
    else {
      var tag = document.querySelector('script[src="/scripts/bf-abyss.js"]');
      if (!tag) {
        tag = document.createElement("script");
        tag.src = "/scripts/bf-abyss.js";
        tag.async = true;
        (document.head || document.documentElement).appendChild(tag);
      }
      tag.addEventListener("load", make);
    }
    return {
      start:  function () { want = true;  if (engine) engine.start(); },
      stop:   function () { want = false; if (engine) engine.stop(); },
      resize: function () { if (engine) engine.resize(); },
      info:   function () { return engine && engine.info ? engine.info() : null; }
    };
  }

  /* ── chat panel DOM ── */
  var chat = document.createElement("div");
  chat.id = "tmx-chat";
  chat.innerHTML =
    '<div id="tmx-chat-header">' +
      '<span id="tmx-chat-title">Ask <span id="tmx-chat-title-name">Termaximus</span></span>' +
      '<button id="tmx-chat-close" aria-label="Close">&#x2715;</button>' +
    '</div>' +
    '<div id="tmx-chat-msgs"></div>' +
    '<div id="tmx-chat-attach-info"></div>' +
    '<div id="tmx-chat-foot">' +
      '<input id="tmx-chat-file" type="file" multiple accept=".pdf,.doc,.docx,.txt,.md,.csv,image/*" style="display:none;" />' +
      '<button id="tmx-chat-attach" type="button" aria-label="Attach files"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.5 11.5l-8.3 8.3a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/></svg></button>' +
      '<input id="tmx-chat-input" type="text" placeholder="Ask the Oracle…" autocomplete="off" />' +
      '<button id="tmx-chat-send" aria-label="Send">&#x2191;</button>' +
    '</div>';
  document.body.appendChild(chat);

  var chatShoot = document.createElement("div");
  chatShoot.id = "tmx-chat-shoot";
  chat.insertBefore(chatShoot, chat.firstChild);

  var chatCanvasEl = document.createElement("canvas");
  chatCanvasEl.id = "tmx-chat-canvas";
  chat.insertBefore(chatCanvasEl, chat.firstChild);

  var tmxStarfield = createTmxStarfield(chatCanvasEl);

  var chatMsgs  = document.getElementById("tmx-chat-msgs");
  var chatInput = document.getElementById("tmx-chat-input");
  var chatSend  = document.getElementById("tmx-chat-send");
  var chatClose = document.getElementById("tmx-chat-close");
  var chatTitleName = document.getElementById("tmx-chat-title-name");
  var chatFile       = document.getElementById("tmx-chat-file");
  var chatAttach     = document.getElementById("tmx-chat-attach");
  var chatAttachInfo = document.getElementById("tmx-chat-attach-info");

  var _chatOpen      = false;
  var _firstOpen     = true;
  var _historyLoaded = false;
  var _sending       = false;
  var _currentStyle  = 0;
  var _closeToken    = 0;
  var _stagedFiles   = [];

  /* ── Guide mode ─────────────────────────────────────────────────────────────
     Two tabs in the mist: Guide (the default) asks POST /api/guide/ask for
     verified steps; Oracle is the Oracle, untouched. What Guide sends is the
     question, the page key, a WHITELIST of what is visible (open panel ids, the
     selected tab, empty-state ids, whether an error banner shows) and the last
     five pages visited in this tab. Never an input's value, a name, an email,
     an amount or a message: only element ids, and only ids that look like ids.
     The trail lives in sessionStorage (bf_tmx_trail), so it ends with the tab,
     and bf-session.js clears it at sign-out. */
  var TMX_TRAIL_KEY = "bf_tmx_trail";
  var TMX_GUIDE_ID_RE = /^[A-Za-z][\w-]{0,59}$/;
  var TMX_SHOW_MS = 6000;

  function tmxPageKey() {
    // The support page, served at /support/<username>, names its page key itself.
    var named = document.documentElement.getAttribute("data-bf-page");
    if (named) return named.toLowerCase();
    var file = (window.location.pathname || "").split("/").pop();
    return (file || "index.html").toLowerCase();
  }

  function tmxReadTrail() {
    try {
      var t = JSON.parse(sessionStorage.getItem(TMX_TRAIL_KEY) || "[]");
      return Array.isArray(t) ? t.filter(function (e) { return e && typeof e.page === "string" && typeof e.t === "number"; }) : [];
    } catch (e) { return []; }
  }

  /* This visit goes on the trail; at most six are kept (this page and the five before it). */
  (function tmxRecordVisit() {
    var trail = tmxReadTrail();
    var here = tmxPageKey();
    if (!trail.length || trail[trail.length - 1].page !== here) trail.push({ page: here, t: Date.now() });
    try { sessionStorage.setItem(TMX_TRAIL_KEY, JSON.stringify(trail.slice(-6))); } catch (e) { /* storage unavailable */ }
  })();

  /* The five pages before this one, newest last, with whole seconds since each visit. */
  function tmxTrailForRequest() {
    var now = Date.now();
    var trail = tmxReadTrail();
    if (trail.length && trail[trail.length - 1].page === tmxPageKey()) trail = trail.slice(0, -1);
    return trail.slice(-5).filter(function (e) { return /^[a-z0-9][a-z0-9-]{0,60}\.html$/.test(e.page); }).map(function (e) {
      return { page: e.page, ago_s: Math.max(0, Math.min(86400, Math.round((now - e.t) / 1000))) };
    });
  }

  function tmxShown(el) {
    if (!el || chat.contains(el)) return false;
    var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return !!(r && (r.width || r.height));
  }
  function tmxIds(nodes, max) {
    var out = [];
    Array.prototype.forEach.call(nodes, function (el) {
      if (out.length < max && el.id && TMX_GUIDE_ID_RE.test(el.id) && out.indexOf(el.id) === -1 && tmxShown(el)) out.push(el.id);
    });
    return out;
  }

  /* The whitelisted page state: ids and one true/false, nothing else. */
  function tmxVisibleState() {
    var open = tmxIds(document.querySelectorAll("dialog[open], [aria-modal='true'], details[open], .modal.open, .panel.open"), 10);
    Array.prototype.forEach.call(document.querySelectorAll("[aria-expanded='true'][aria-controls]"), function (b) {
      var id = b.getAttribute("aria-controls");
      if (open.length < 10 && TMX_GUIDE_ID_RE.test(id) && open.indexOf(id) === -1 && !chat.contains(b)) open.push(id);
    });
    var tab = tmxIds(document.querySelectorAll("[role='tab'][aria-selected='true']"), 1)[0] || null;
    var empty = tmxIds(document.querySelectorAll("[id*='empty' i], [id*='Empty']"), 10);
    var banner = Array.prototype.some.call(document.querySelectorAll("[role='alert'], .error-banner, .alert-error"), function (el) {
      return tmxShown(el) && !!(el.textContent || "").trim();
    });
    return { open_panels: open, selected_tab: tab, empty: empty, error_banner: banner };
  }

  /* SHOW ME, ONLY FOR A CONTROL THAT IS HERE. The step must name this page, and
     the control must exist on it outside the mist; otherwise there is no
     button, because highlighting nothing would be a promise the page can't keep. */
  function tmxShowMeTarget(step, pageKey, doc) {
    if (!step || !step.control_id || step.page !== pageKey) return null;
    var el = null;
    try { el = doc.querySelector(step.control_id); } catch (e) { return null; }
    if (!el || chat.contains(el)) return null;
    return el;
  }
  var _tmxShowEl = null, _tmxShowTimer = 0;
  function tmxClearShowMe() {
    if (_tmxShowEl) _tmxShowEl.classList.remove("tmx-show-me");
    _tmxShowEl = null;
    clearTimeout(_tmxShowTimer);
    document.removeEventListener("click", tmxClearShowMe, true);
  }
  function tmxShowMe(el) {
    tmxClearShowMe();
    _tmxShowEl = el;
    el.classList.add("tmx-show-me");
    try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { el.scrollIntoView(); }
    _tmxShowTimer = setTimeout(tmxClearShowMe, TMX_SHOW_MS);
    setTimeout(function () { document.addEventListener("click", tmxClearShowMe, true); }, 0);
  }

  /* The tabs and the Guide pane, added beside the Oracle's parts. */
  var tabs = document.createElement("div");
  tabs.id = "tmx-chat-tabs";
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Termaximus");
  tabs.innerHTML =
    '<button type="button" class="tmx-tab" role="tab" id="tmx-tab-guide" aria-controls="tmx-guide" aria-selected="true">Guide</button>' +
    '<button type="button" class="tmx-tab" role="tab" id="tmx-tab-oracle" aria-controls="tmx-chat-msgs" aria-selected="false" tabindex="-1">Oracle</button>';
  chat.insertBefore(tabs, chatMsgs);

  var guide = document.createElement("div");
  guide.id = "tmx-guide";
  guide.setAttribute("role", "tabpanel");
  guide.setAttribute("aria-labelledby", "tmx-tab-guide");
  guide.innerHTML =
    '<div id="tmx-guide-answer" aria-live="polite" tabindex="-1">' +
      '<p class="tmx-guide-note">Ask how to do something in BizForce, and I will show you the way, step by step.</p>' +
    '</div>' +
    '<form id="tmx-guide-foot">' +
      '<label for="tmx-guide-input" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);">Ask the Guide</label>' +
      '<input id="tmx-guide-input" type="text" maxlength="500" placeholder="How do I…?" autocomplete="off" />' +
      '<button id="tmx-guide-send" type="submit" aria-label="Ask the Guide">&#x2191;</button>' +
    '</form>';
  chat.insertBefore(guide, chatMsgs);
  chat.classList.add("tmx-mode-guide");

  var tabGuide = document.getElementById("tmx-tab-guide");
  var tabOracle = document.getElementById("tmx-tab-oracle");
  var guideAnswer = document.getElementById("tmx-guide-answer");
  var guideForm = document.getElementById("tmx-guide-foot");
  var guideInput = document.getElementById("tmx-guide-input");
  var guideSend = document.getElementById("tmx-guide-send");
  var _guideAsking = false;

  function tmxSelectTab(which, focusTab) {
    var isGuide = which === "guide";
    chat.classList.toggle("tmx-mode-guide", isGuide);
    tabGuide.setAttribute("aria-selected", String(isGuide));
    tabOracle.setAttribute("aria-selected", String(!isGuide));
    tabGuide.tabIndex = isGuide ? 0 : -1;
    tabOracle.tabIndex = isGuide ? -1 : 0;
    if (focusTab) (isGuide ? tabGuide : tabOracle).focus();
    else (isGuide ? guideInput : chatInput).focus();
  }
  tabGuide.addEventListener("click", function (e) { e.stopPropagation(); tmxSelectTab("guide"); });
  tabOracle.addEventListener("click", function (e) { e.stopPropagation(); tmxSelectTab("oracle"); });
  tabs.addEventListener("keydown", function (e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    var toGuide = e.key === "Home" || (e.key !== "End" && document.activeElement === tabOracle);
    tmxSelectTab(toGuide ? "guide" : "oracle", true);
  });

  /* After the mist opens, the cursor goes where the selected tab is. */
  function tmxFocusModeSoon() {
    setTimeout(function () {
      if (_chatOpen && chat.classList.contains("tmx-mode-guide")) guideInput.focus();
    }, 450);
  }

  function tmxGuideMessage(cls, text) {
    var p = document.createElement("p");
    p.className = cls;
    p.textContent = text;
    return p;
  }

  /* An answer, drawn from the server's verified reply: numbered steps, each a
     real link to its page, and Show me where the control is on this page. */
  function tmxRenderGuide(data) {
    guideAnswer.textContent = "";
    var here = tmxPageKey();
    if (data.note) guideAnswer.appendChild(tmxGuideMessage("tmx-guide-note", data.note));
    if (data.steps && data.steps.length) {
      var ol = document.createElement("ol");
      data.steps.forEach(function (step) {
        var li = document.createElement("li");
        li.appendChild(document.createTextNode(step.text + " "));
        var a = document.createElement("a");
        a.href = step.href;
        a.textContent = step.page === here ? "This page" : "Go there";
        li.appendChild(a);
        var target = tmxShowMeTarget(step, here, document);
        if (target) {
          var show = document.createElement("button");
          show.type = "button";
          show.className = "tmx-guide-show";
          show.textContent = "Show me";
          show.setAttribute("aria-label", "Show me " + (step.label || "this control"));
          show.addEventListener("click", function (e) { e.stopPropagation(); tmxShowMe(target); });
          li.appendChild(show);
        }
        ol.appendChild(li);
      });
      guideAnswer.appendChild(ol);
    }
    if (data.link && data.link.href) {
      var p = document.createElement("p");
      var a2 = document.createElement("a");
      a2.href = data.link.href;
      a2.textContent = data.known === false ? "Open the closest page" : "Open the page";
      p.appendChild(a2);
      guideAnswer.appendChild(p);
    }
  }

  /* SE 2026-12-24: TALK TO NAVIGATE AND THE MIC IN THE GUIDE. scripts/bf-navigate.js and scripts/bf-voice.js load the first
     time the mist opens (nothing on page load). The mic sits left of the Guide's send button where the browser can listen;
     an answer with navigate shows "Going to ... in 3" with Cancel. A new question, closing the mist or leaving the page
     stops the countdown. BEFORE: the Guide could only link to a page. */
  var _seLoaded = false, _seGuideMic = null;
  function tmxSeLoad() {
    if (_seLoaded) return;
    _seLoaded = true;
    var waiting = 0;
    function done() {
      if (--waiting > 0) return;
      if (window.bfVoice && !_seGuideMic) {
        _seGuideMic = window.bfVoice.attachMic({ bar: guideForm, input: guideInput, before: guideSend,
          onFinal: function () { tmxAskGuide(); },
          onError: function (said) {
            var old = document.getElementById("tmx-voice-note");
            if (old && old.parentNode) old.parentNode.removeChild(old);
            var line = tmxGuideMessage("tmx-guide-note", said);
            line.id = "tmx-voice-note";
            guideAnswer.insertBefore(line, guideAnswer.firstChild);
          } });
      }
    }
    ["/scripts/bf-navigate.js", "/scripts/bf-voice.js"].forEach(function (src) {
      if ((src.indexOf("navigate") !== -1 ? window.bfNavigate : window.bfVoice)) return;
      waiting++;
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = s.onerror = done;
      document.head.appendChild(s);
    });
    if (!waiting) { waiting = 1; done(); }
  }
  function tmxSeNavigate(host, nav) {
    if (!nav || typeof nav.href !== "string" || nav.href.charAt(0) !== "/" || nav.href.charAt(1) === "/") return;
    if (window.bfNavigate && window.bfNavigate.countdown(host, nav)) { host.scrollTop = host.scrollHeight; return; }
    var p = document.createElement("p");
    var a = document.createElement("a");
    a.href = nav.href;
    a.textContent = "Open the page";
    p.appendChild(a);
    host.appendChild(p);
  }
  function tmxSeStop() {
    if (window.bfNavigate) window.bfNavigate.cancel();
    if (_seGuideMic) _seGuideMic.stop();
  }

  function tmxAskGuide() {
    var q = guideInput.value.replace(/\s+/g, " ").trim();
    if (!q || _guideAsking) return;
    tmxSeStop();   // SE 2026-12-24: a new question stops a countdown and the mic. BEFORE: nothing to stop
    _guideAsking = true;
    guideSend.disabled = true;
    guideAnswer.setAttribute("aria-busy", "true");
    guideAnswer.textContent = "";
    guideAnswer.appendChild(tmxGuideMessage("tmx-guide-note", "Termaximus is tracing the way…"));
    chatTitleName.classList.add("tmx-thinking");
    var body = { question: q, context: { page: tmxPageKey(), visible: tmxVisibleState(), trail: tmxTrailForRequest() } };
    fetch("https://dynamic-prosperity-production-5382.up.railway.app/api/guide/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (localStorage.getItem("bf_token") || "") },
      body: JSON.stringify(body)
    })
    .then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    })
    .then(function (res) {
      if (!res.ok) {
        guideAnswer.textContent = "";
        tmxHelp(res.data, guideAnswer);   // SNH 2026-12-25: 423. BEFORE: the error line only
        if (res.data && res.data.link) tmxRenderGuide({ link: res.data.link, known: true });
        guideAnswer.insertBefore(tmxGuideMessage("tmx-guide-error", (res.data && res.data.error) || ("Guide mode could not answer (error " + res.status + "). Try again in a moment.")), guideAnswer.firstChild);
        return;
      }
      guideInput.value = "";
      tmxRenderGuide(res.data || {});
      tmxHelp(res.data, guideAnswer);   // SNH 2026-12-25: BEFORE: not read
      if (res.data && res.data.navigate) tmxSeNavigate(guideAnswer, res.data.navigate);   // SE 2026-12-24. BEFORE: not shown
    })
    .catch(function () {
      guideAnswer.textContent = "";
      guideAnswer.appendChild(tmxGuideMessage("tmx-guide-error", "Guide mode could not reach BizForce just now. Check your connection and ask again."));
    })
    .then(function () {
      _guideAsking = false;
      guideSend.disabled = false;
      guideAnswer.removeAttribute("aria-busy");
      chatTitleName.classList.remove("tmx-thinking");
      guideInput.focus();
    });
  }
  // SNH 2026-12-25: the help card and the pause card (scripts/bf-help.js, loaded when an answer needs it). BEFORE: none
  guideForm.setAttribute("data-bf-oracle-input", "");
  function tmxHelp(data, el) {
    if (!data || (data.safety_help !== true && data.paused !== true)) return;
    if (window.BFHelp) { window.BFHelp.read(data, el); return; }
    var s = document.createElement("script"); s.src = "/scripts/bf-help.js"; s.onload = function () { if (window.BFHelp) window.BFHelp.read(data, el); }; document.head.appendChild(s);
  }
  guideForm.addEventListener("submit", function (e) { e.preventDefault(); e.stopPropagation(); tmxAskGuide(); });
  guideForm.addEventListener("click", function (e) { e.stopPropagation(); });
  guideAnswer.addEventListener("click", function (e) { e.stopPropagation(); });

  /* ── Ask about your records (intelligence layer B10) ───────────────────────
     Termaximus answers three questions FROM THE RECORDS ONLY: why something
     ran or did not (the recorded gate decision), when a trigger fires next
     (the trigger's own row and whether triggers are on), and how work flows
     along a link of the agent network (the runs counted from the member's own
     rows). Every sentence shown is the server's fixed template; nothing is
     written here but the layout.

       A button elsewhere ("Ask Termaximus" by a decision, a trigger or a map
       link) calls window.TermaximusRecords.ask(intent, subject): GET
       /api/guide/records/answer, no model call.
       The box below the Guide input sends a typed question to POST
       /api/guide/records, which costs one of Guide mode's daily answers and
       shows only what a record says, or "There is no record of that."
       "Suggestions" lists ready-made triggers offered by rule from the
       member's own numbers (GET /api/guide/suggestions). Nothing is saved
       until "Add it" (POST /api/triggers). "Not now" hides one for 30 days on
       this device (bf_tmx_not_now, a display choice kept at sign-out). */
  var TMX_API = "https://dynamic-prosperity-production-5382.up.railway.app";
  var TMX_NOT_NOW_KEY = "bf_tmx_not_now";
  var TMX_NOT_NOW_MS = 30 * 24 * 60 * 60 * 1000;

  var recordsStyle = document.createElement("style");
  recordsStyle.id = "tmx-records-style";
  recordsStyle.textContent =
    "#tmx-records-foot { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 12px; flex-shrink: 0; }" +
    "#tmx-records-hint { flex-basis: 100%; margin: 0; font-size: 11px; font-style: italic; }" +
    "#tmx-records-input { flex: 1; min-width: 0; background: transparent; border: 1px solid var(--bf-line, rgba(100,70,200,0.28)); border-radius: 8px; padding: 6px 10px; color: inherit; font: inherit; font-size: 12px; }" +
    "#tmx-records-foot button:focus-visible, #tmx-guide-answer button:focus-visible, .tmx-suggest button:focus-visible { outline: 2px solid var(--bf-accent-a, #f7dd8a); outline-offset: 2px; }" +
    ".tmx-suggest { list-style: none; margin: 0; padding: 0; }" +
    ".tmx-suggest li { margin: 0 0 10px; }" +
    ".tmx-suggest p { margin: 2px 0; }";
  document.head.appendChild(recordsStyle);

  var recordsFoot = document.createElement("form");
  recordsFoot.id = "tmx-records-foot";
  recordsFoot.innerHTML =
    '<p id="tmx-records-hint" class="tmx-guide-note">Ask about your records: why something ran or did not, when a trigger fires next, how work flows between agents.</p>' +
    '<label for="tmx-records-input" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);">Ask about your records</label>' +
    '<input id="tmx-records-input" type="text" maxlength="500" placeholder="Why did my SEO run not run?" autocomplete="off" />' +
    '<button id="tmx-records-send" type="submit" class="tmx-guide-show">Ask</button>' +
    '<button id="tmx-suggest-btn" type="button" class="tmx-guide-show">Suggestions</button>';
  guide.appendChild(recordsFoot);
  var recordsInput = document.getElementById("tmx-records-input");
  var recordsSend = document.getElementById("tmx-records-send");
  var _recordsAsking = false;

  function tmxToken() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function tmxApi(method, path, body) {
    var init = { method: method, headers: { "Authorization": "Bearer " + tmxToken() } };
    if (body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(body); }
    return fetch(TMX_API + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data || {} }; });
    });
  }

  /* One answer from the records: its title, its lines (a numbered line is a
     gate, shown in order), and its links. Text only, never markup. */
  function tmxRenderRecord(data, into) {
    var box = into || guideAnswer;
    box.textContent = "";
    if (data.title) {
      var h = document.createElement("p");
      var strong = document.createElement("strong");
      strong.textContent = data.title;
      h.appendChild(strong);
      box.appendChild(h);
    }
    var ol = null;
    (Array.isArray(data.lines) ? data.lines : []).forEach(function (line) {
      var m = /^(\d+)\. ([\s\S]*)$/.exec(String(line));
      if (m) {
        if (!ol) { ol = document.createElement("ol"); box.appendChild(ol); }
        var li = document.createElement("li");
        li.textContent = m[2];
        ol.appendChild(li);
        return;
      }
      ol = null;
      box.appendChild(tmxGuideMessage(data.known === false ? "tmx-guide-note" : "tmx-records-line", String(line)));
    });
    (Array.isArray(data.links) ? data.links : []).forEach(function (l) {
      var p = document.createElement("p");
      if (l.why_decision && window.BFWhy && typeof window.BFWhy.openById === "function") {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tmx-guide-show";
        b.textContent = l.label;
        b.addEventListener("click", function (e) { e.stopPropagation(); window.BFWhy.openById(l.why_decision); });
        p.appendChild(b);
      } else if (l.href) {
        var a = document.createElement("a");
        a.href = l.href;
        a.textContent = l.label;
        p.appendChild(a);
      } else if (l.why_decision) {
        var a2 = document.createElement("a");
        a2.href = "/executive-agent.html#approvals";
        a2.textContent = l.label;
        p.appendChild(a2);
      } else return;
      box.appendChild(p);
    });
  }
  function tmxRecordError(res) {
    guideAnswer.textContent = "";
    guideAnswer.appendChild(tmxGuideMessage("tmx-guide-error", (res && res.data && res.data.error) ||
      (res && res.status ? "Termaximus could not read that record (error " + res.status + "). Try again in a moment." : "Termaximus could not reach BizForce just now. Check your connection and ask again.")));
  }
  function tmxBusy(on, text) {
    if (on) {
      guideAnswer.setAttribute("aria-busy", "true");
      guideAnswer.textContent = "";
      guideAnswer.appendChild(tmxGuideMessage("tmx-guide-note", text));
      chatTitleName.classList.add("tmx-thinking");
    } else {
      guideAnswer.removeAttribute("aria-busy");
      chatTitleName.classList.remove("tmx-thinking");
    }
  }
  function tmxOpenGuide() {
    if (!_chatOpen) openChat();
    tmxSelectTab("guide");
  }

  /* A button's question: the intent and the subject it names. No model call. */
  function tmxAskRecord(intent, subject, windowLabel) {
    tmxOpenGuide();
    tmxBusy(true, "Termaximus is reading the record...");
    var q = "intent=" + encodeURIComponent(intent) + "&subject=" + encodeURIComponent(subject) + (windowLabel ? "&window=" + encodeURIComponent(windowLabel) : "");
    return tmxApi("GET", "/api/guide/records/answer?" + q).then(function (res) {
      if (!res.ok) { tmxRecordError(res); return; }
      tmxRenderRecord(res.data);
    }, function () { tmxRecordError(null); }).then(function () { tmxBusy(false); });
  }

  /* A typed question: the server picks a record or none; the words are the template's. */
  function tmxAskRecordsText() {
    var q = recordsInput.value.replace(/\s+/g, " ").trim();
    if (!q || _recordsAsking) return;
    _recordsAsking = true;
    recordsSend.disabled = true;
    tmxBusy(true, "Termaximus is searching your records...");
    tmxApi("POST", "/api/guide/records", { question: q }).then(function (res) {
      if (!res.ok) {
        tmxRecordError(res);
        if (res.data && res.data.link && res.data.link.href) tmxRenderGuide({ link: res.data.link, known: true });
        return;
      }
      recordsInput.value = "";
      tmxRenderRecord(res.data);
    }, function () { tmxRecordError(null); }).then(function () {
      _recordsAsking = false;
      recordsSend.disabled = false;
      tmxBusy(false);
      recordsInput.focus();
    });
  }

  /* ── suggestions by rule ── */
  function tmxNotNowRead() {
    try {
      var v = JSON.parse(localStorage.getItem(TMX_NOT_NOW_KEY) || "{}");
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch (e) { return {}; }
  }
  function tmxNotNowSave(key, nowMs) {
    var v = tmxNotNowRead();
    v[key] = nowMs + TMX_NOT_NOW_MS;
    try { localStorage.setItem(TMX_NOT_NOW_KEY, JSON.stringify(v)); } catch (e) { /* storage unavailable: it shows again next time */ }
  }
  function tmxHidden(key, nowMs) {
    var until = tmxNotNowRead()[key];
    return typeof until === "number" && until > nowMs;
  }
  function tmxSuggestionsInto(box) {
    box.textContent = "";
    box.appendChild(tmxGuideMessage("tmx-guide-note", "Termaximus is reading your numbers..."));
    return tmxApi("GET", "/api/guide/suggestions").then(function (res) {
      box.textContent = "";
      if (!res.ok) {
        box.appendChild(tmxGuideMessage("tmx-guide-error", (res.data && res.data.error) || ("Your suggestions could not be read (error " + res.status + ").")));
        return;
      }
      var now = Date.now();
      var list = (Array.isArray(res.data.suggestions) ? res.data.suggestions : []).filter(function (s) { return s && s.key && !tmxHidden(s.key, now); });
      box.appendChild(tmxGuideMessage("tmx-guide-note", "Suggestions come from your own numbers, by fixed rules. Nothing is saved unless you press Add it."));
      if (!list.length) box.appendChild(tmxGuideMessage("tmx-guide-note", "No suggestions right now."));
      var ul = document.createElement("ul");
      ul.className = "tmx-suggest";
      list.forEach(function (s) {
        var li = document.createElement("li");
        li.setAttribute("data-tmx-suggest", s.key);
        var t = document.createElement("p");
        var st = document.createElement("strong");
        st.textContent = s.title;
        t.appendChild(st);
        li.appendChild(t);
        li.appendChild(tmxGuideMessage("tmx-records-why", "Why: " + s.why));
        li.appendChild(tmxGuideMessage("tmx-records-line", s.summary));
        var add = document.createElement("button");
        add.type = "button";
        add.className = "tmx-guide-show";
        add.textContent = "Add it";
        add.setAttribute("aria-label", "Add it: " + s.title);
        var later = document.createElement("button");
        later.type = "button";
        later.className = "tmx-guide-show";
        later.textContent = "Not now";
        later.setAttribute("aria-label", "Not now: " + s.title);
        var said = tmxGuideMessage("tmx-records-line", "");
        said.setAttribute("role", "status");
        add.addEventListener("click", function (e) {
          e.stopPropagation();
          add.disabled = true;
          tmxApi("POST", "/api/triggers", s.body).then(function (r) {
            if (r.ok) { said.textContent = "Added to your triggers."; later.disabled = true; return; }
            add.disabled = false;
            said.textContent = (r.data && r.data.error) || ("Not added (error " + r.status + ").");
          }, function () { add.disabled = false; said.textContent = "Not added. Check the connection and try again."; });
        });
        later.addEventListener("click", function (e) {
          e.stopPropagation();
          tmxNotNowSave(s.key, Date.now());
          li.parentNode.removeChild(li);
        });
        li.appendChild(add);
        li.appendChild(document.createTextNode(" "));
        li.appendChild(later);
        li.appendChild(said);
        ul.appendChild(li);
      });
      box.appendChild(ul);
      (Array.isArray(res.data.unreadable) ? res.data.unreadable : []).forEach(function (u) {
        if (u && u.reason) box.appendChild(tmxGuideMessage("tmx-guide-error", u.reason));
      });
    }, function () {
      box.textContent = "";
      box.appendChild(tmxGuideMessage("tmx-guide-error", "Your suggestions could not be read. Check the connection and try again."));
    });
  }

  recordsFoot.addEventListener("submit", function (e) { e.preventDefault(); e.stopPropagation(); tmxAskRecordsText(); });
  recordsFoot.addEventListener("click", function (e) { e.stopPropagation(); });
  document.getElementById("tmx-suggest-btn").addEventListener("click", function (e) { e.stopPropagation(); tmxSuggestionsInto(guideAnswer); });

  window.TermaximusRecords = { ask: tmxAskRecord, suggestionsInto: tmxSuggestionsInto, render: tmxRenderRecord };
  /* HQ shows the suggestions in its own region, when signed in. */
  (function tmxMountHqSuggestions() {
    var hq = document.getElementById("deckSuggestions");
    if (!hq || !tmxToken()) return;
    var head = document.createElement("h3");
    head.className = "hq-h";
    head.textContent = "Suggestions from Termaximus";
    hq.appendChild(head);
    var list = document.createElement("div");
    list.id = "deckSuggestionsList";
    list.setAttribute("aria-live", "polite");
    hq.appendChild(list);
    tmxSuggestionsInto(list);
  })();

  /* 10 open/close transition styles — one picked at random each open */
  var TMX_STYLES = [
    /* 0 — scale bloom */
    { os: { opacity:"0", transform:"scale(0.88) translateY(6px)" },
      oe: { opacity:"1", transform:"scale(1) translateY(0)" },
      ce: { opacity:"0", transform:"scale(0.92) translateY(8px)" },
      tr: "opacity 0.38s ease, transform 0.38s cubic-bezier(0.34,1.56,0.64,1)", dur: 420 },
    /* 1 — rise from below */
    { os: { opacity:"0", transform:"translateY(28px)" },
      oe: { opacity:"1", transform:"translateY(0)" },
      ce: { opacity:"0", transform:"translateY(24px)" },
      tr: "opacity 0.42s ease, transform 0.42s cubic-bezier(0.22,1.2,0.36,1)", dur: 460 },
    /* 2 — iris portal */
    { os: { clipPath:"circle(0% at 100% 100%)", opacity:"1" },
      oe: { clipPath:"circle(150% at 100% 100%)", opacity:"1" },
      ce: { clipPath:"circle(0% at 100% 100%)", opacity:"1" },
      tr: "clip-path 0.52s cubic-bezier(0.22,1,0.36,1)", dur: 560 },
    /* 3 — slide from right */
    { os: { opacity:"0", transform:"translateX(38px)" },
      oe: { opacity:"1", transform:"translateX(0)" },
      ce: { opacity:"0", transform:"translateX(30px)" },
      tr: "opacity 0.36s ease, transform 0.36s cubic-bezier(0.22,1,0.36,1)", dur: 400 },
    /* 4 — mist dissolve */
    { os: { opacity:"0", transform:"scale(1.05)", filter:"blur(14px)" },
      oe: { opacity:"1", transform:"scale(1)",    filter:"blur(0px)" },
      ce: { opacity:"0", transform:"scale(1.04)", filter:"blur(12px)" },
      tr: "opacity 0.5s ease, transform 0.5s ease, filter 0.5s ease", dur: 540 },
    /* 5 — unfold from corner */
    { os: { opacity:"0", transform:"scale(0.04)" },
      oe: { opacity:"1", transform:"scale(1)" },
      ce: { opacity:"0", transform:"scale(0.05)" },
      tr: "opacity 0.4s ease, transform 0.4s cubic-bezier(0.34,1.4,0.64,1)", dur: 440 },
    /* 6 — shimmer reveal */
    { os: { opacity:"0", transform:"scale(0.96)", filter:"brightness(4) saturate(0.2)" },
      oe: { opacity:"1", transform:"scale(1)",    filter:"brightness(1) saturate(1)" },
      ce: { opacity:"0", transform:"scale(1.04)", filter:"brightness(2.5)" },
      tr: "opacity 0.45s ease, transform 0.45s ease, filter 0.45s ease", dur: 480 },
    /* 7 — cosmic float down */
    { os: { opacity:"0", transform:"translateY(-24px) rotate(-1.5deg)" },
      oe: { opacity:"1", transform:"translateY(0) rotate(0deg)" },
      ce: { opacity:"0", transform:"translateY(-18px) rotate(1deg)" },
      tr: "opacity 0.4s ease, transform 0.4s cubic-bezier(0.22,1,0.36,1)", dur: 440 },
    /* 8 — void collapse in */
    { os: { opacity:"0", transform:"scale(1.14)", filter:"blur(10px)" },
      oe: { opacity:"1", transform:"scale(1)",    filter:"blur(0px)" },
      ce: { opacity:"0", transform:"scale(1.12)", filter:"blur(8px)" },
      tr: "opacity 0.48s ease, transform 0.48s cubic-bezier(0.22,1,0.36,1), filter 0.48s ease", dur: 520 },
    /* 9 — glitch assemble (JS-driven, see _openGlitch/_closeGlitch) */
    { os:{}, oe:{}, ce:{}, tr:"", dur: 310 }
  ];

  function _applyS(obj) {
    /* apply clipPath/filter before opacity to prevent single-frame flash */
    if (obj.clipPath  !== undefined) chat.style.clipPath  = obj.clipPath;
    if (obj.filter    !== undefined) chat.style.filter    = obj.filter;
    if (obj.transform !== undefined) chat.style.transform = obj.transform;
    if (obj.opacity   !== undefined) chat.style.opacity   = obj.opacity;
  }

  function _clearFX() {
    chat.classList.remove("tmx-chat-live");   // FX3: the close has ended; the phone stops drawing the box
    chat.style.transition = "none";
    chat.style.opacity    = "0";
    chat.style.transform  = "";
    chat.style.clipPath   = "";
    chat.style.filter     = "";
  }

  function addMsg(role, text) {
    var div = document.createElement("div");
    div.className = "tmx-msg tmx-msg-" + role;
    div.textContent = text;
    chatMsgs.appendChild(div);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
  }

  /* A FAILED HISTORY IS NOT AN EMPTY ONE. The chat used to show exactly what
     it shows someone who has never spoken to Termaximus. Said at the top of
     the chat, with a retry that is never left disabled: with no session it
     says so and stays usable; otherwise it is re-enabled if the load settles
     while it is still showing. */
  function removeHistoryFailure() {
    var old = document.getElementById("tmx-history-fail");
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }
  function showHistoryFailure(detail) {
    removeHistoryFailure();
    var note = document.createElement("div");
    note.id = "tmx-history-fail";
    note.className = "tmx-msg tmx-msg-oracle";
    var text = document.createElement("div");
    text.textContent = "Your earlier conversation could not be loaded (" + detail + ") — this is not a sign there was none.";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Try again";
    btn.style.cssText = "margin-top:8px;padding:5px 12px;border-radius:8px;border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.35);" +
      "background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.08);color:var(--bf-accent-a, #22d3ee);font:inherit;font-size:.75rem;cursor:pointer";
    btn.addEventListener("click", function () {
      if (!localStorage.getItem("bf_token")) {
        text.textContent = "Your session has ended — sign in again to see your earlier conversation.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Retrying…";
      var settle = function () {
        if (btn.isConnected && btn.disabled) { btn.disabled = false; btn.textContent = "Try again"; }
      };
      try { Promise.resolve(loadChatHistory()).then(settle, settle); } catch (e) { settle(); }
    });
    note.appendChild(text);
    note.appendChild(btn);
    chatMsgs.insertBefore(note, chatMsgs.firstChild);
  }

  function loadChatHistory() {
    var token = localStorage.getItem("bf_token") || "";
    if (!token) return;

    return fetch("https://dynamic-prosperity-production-5382.up.railway.app/api/oracle", {
      method: "GET",
      headers: { "Authorization": "Bearer " + token }
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        removeHistoryFailure();
        if (!data) return;
        var list = Array.isArray(data) ? data : (Array.isArray(data.messages) ? data.messages : null);
        if (!list || !list.length) return;

        chatMsgs.textContent = "";
        list.forEach(function (m) {
          if (!m) return;
          var r = (m.role === "assistant" || m.role === "oracle") ? "oracle" : "user";
          addMsg(r, m.content || "");
        });
        chatMsgs.scrollTop = chatMsgs.scrollHeight;
      })
      .catch(function (err) {
        showHistoryFailure((err && err.message) || "the request failed");
      });
  }

  /* NAMED (Nov 22 2026, FX3): A FREE ACCOUNT never gets the chat (the Oracle and the Guide's answers are members only on
     the server): the mist, and anything else that would open the chat, opens the members panel (scripts/bf-access.js)
     instead. Until bf-access has answered, the choice waits for it; with no bf-access on the page, the chat opens as before. */
  var _tmxAccessKnown = false;
  function tmxAccessWatch() {
    if (window.bfAccess && window.bfAccess.ready) window.bfAccess.ready.then(function () { _tmxAccessKnown = true; });
  }
  tmxAccessWatch();
  document.addEventListener("bf-access", function () { _tmxAccessKnown = true; });
  function tmxFree() {
    return !!(window.bfAccess && typeof window.bfAccess.tier === "function" && window.bfAccess.tier() === "free");
  }
  function tmxMembersPanel() {
    if (window.bfAccess && typeof window.bfAccess.showPanel === "function") window.bfAccess.showPanel();
  }

  /* The plain fade the box uses under reduced motion, in place of its ten transitions. */
  var TMX_STILL_FADE = { os: { opacity: "0" }, oe: { opacity: "1" }, ce: { opacity: "0" }, tr: "opacity 0.2s ease", dur: 200 };
  function tmxFx() { return _currentStyle === -1 ? TMX_STILL_FADE : TMX_STYLES[_currentStyle]; }

  function openChat() {
    if (tmxFree()) { tmxMembersPanel(); return; }
    if (window.bfAccess && window.bfAccess.ready && !_tmxAccessKnown) {
      window.bfAccess.ready.then(function () {
        _tmxAccessKnown = true;
        if (tmxFree()) { tmxMembersPanel(); return; }
        if (!_chatOpen) { openChat(); tmxFocusModeSoon(); }
      });
      return;
    }
    _chatOpen = true;
    chat.classList.add("tmx-chat-live");   // FX3: drawn again on the phone before its opening starts
    tmxPhoneFit();
    tmxSeLoad();   // SE 2026-12-24: the chip and the mic, loaded on the first open. BEFORE: not loaded
    tmxStarfield.resize();
    tmxStarfield.start();

    if (!_historyLoaded) {
      _historyLoaded = true;
      loadChatHistory();
    }

    _closeToken++;
    _currentStyle = tmxStill() ? -1 : Math.floor(Math.random() * 10);
    chat.style.pointerEvents = "auto";
    chatGlowWrap.classList.add("tmx-glow-active");

    if (_currentStyle === 9) { _openGlitch(); return; }

    var s = tmxFx();
    chat.style.transition = "none";
    _applyS(s.os);
    chat.offsetHeight;
    chat.style.transition = s.tr;
    _applyS(s.oe);

    if (_firstOpen) {
      _firstOpen = false;
      addMsg("oracle", "The Oracle stirs… speak your question into the void.");
    }
    setTimeout(function () { chatInput.focus(); }, Math.max(260, s.dur));
  }

  function closeChat() {
    _chatOpen = false;
    tmxSeStop();   // SE 2026-12-24: closing stops a countdown and the mic. BEFORE: nothing to stop
    tmxStarfield.stop();
    chat.style.pointerEvents = "none";
    chatGlowWrap.classList.remove("tmx-glow-active");
    var token = ++_closeToken;

    if (_currentStyle === 9) { _closeGlitch(token); return; }

    var s = tmxFx();
    chat.style.transition = s.tr;
    _applyS(s.ce);

    setTimeout(function () {
      if (token !== _closeToken) return;
      _clearFX();
    }, s.dur + 60);
  }

  function _openGlitch() {
    var tok = _closeToken;
    chat.style.transition = "none";
    chat.style.opacity    = "0";
    chat.style.transform  = "translateX(-10px) skewX(6deg)";
    chat.style.filter     = "brightness(2.5)";
    chat.offsetHeight;
    setTimeout(function () {
      if (tok !== _closeToken) return;
      chat.style.opacity   = "0.65";
      chat.style.transform = "translateX(7px) skewX(-4deg)";
      chat.style.filter    = "brightness(1.8)";
      setTimeout(function () {
        if (tok !== _closeToken) return;
        chat.style.opacity   = "0.88";
        chat.style.transform = "translateX(-3px) skewX(2deg)";
        chat.style.filter    = "brightness(1.3)";
        setTimeout(function () {
          if (tok !== _closeToken) return;
          chat.style.transition = "opacity 0.12s ease, transform 0.12s ease, filter 0.12s ease";
          chat.style.opacity   = "1";
          chat.style.transform = "translateX(0) skewX(0)";
          chat.style.filter    = "brightness(1)";
          if (_firstOpen) {
            _firstOpen = false;
            addMsg("oracle", "The Oracle stirs… speak your question into the void.");
          }
          setTimeout(function () { chatInput.focus(); }, 160);
        }, 60);
      }, 70);
    }, 80);
  }

  function _closeGlitch(token) {
    chat.style.transition = "none";
    chat.style.transform  = "translateX(5px) skewX(-3deg)";
    chat.style.filter     = "brightness(1.8)";
    setTimeout(function () {
      if (token !== _closeToken) return;
      chat.style.opacity   = "0.55";
      chat.style.transform = "translateX(-8px) skewX(4deg)";
      chat.style.filter    = "brightness(2.2)";
      setTimeout(function () {
        if (token !== _closeToken) return;
        chat.style.opacity   = "0";
        chat.style.transform = "translateX(12px)";
        chat.style.filter    = "brightness(1)";
        setTimeout(function () {
          if (token !== _closeToken) return;
          _clearFX();
        }, 80);
      }, 80);
    }, 80);
  }

  chatClose.addEventListener("click", function (e) {
    e.stopPropagation();
    closeChat();
  });

  function _renderAttachInfo() {
    if (_stagedFiles.length) {
      chatAttachInfo.textContent = _stagedFiles.length + " file" + (_stagedFiles.length === 1 ? "" : "s") + " attached";
      chatAttachInfo.style.display = "block";
    } else {
      chatAttachInfo.textContent = "";
      chatAttachInfo.style.display = "none";
    }
  }

  chatAttach.addEventListener("click", function (e) {
    e.stopPropagation();
    chatFile.click();
  });

  chatFile.addEventListener("click", function (e) {
    e.stopPropagation();
  });

  chatFile.addEventListener("change", function () {
    _stagedFiles = Array.prototype.slice.call(chatFile.files || []);
    _renderAttachInfo();
  });

  var TMX_THINKING_PHRASES = [
    "Termaximus consults the deeper current…",
    "Tracing the pattern beneath the pattern…",
    "Descending into the well of knowing…",
    "Reading the threads of your question…",
    "The channel gathers its light…",
    "Weighing this in the alchemical fire…",
    "Peeping the angles on this one…",
    "Turning the matter over, facet by facet…",
    "Listening to what the silence says…",
    "Cross-referencing the hidden ledger…",
    "Letting the signal rise through the noise…",
    "Consulting the record etched in the deep…",
    "Running it through the crucible…",
    "Feeling out the shape of the truth here…",
    "The Oracle leans in…",
    "Drawing the map before I speak…"
  ];

  function sendMsg() {
    var txt = chatInput.value.trim();
    var filesForRequest = _stagedFiles.slice();
    if ((!txt && !filesForRequest.length) || _sending) return;
    _sending = true;

    addMsg("user", txt || ("[" + filesForRequest.length + " file" + (filesForRequest.length === 1 ? "" : "s") + " attached]"));
    chatInput.value        = "";
    chatInput.style.opacity = "0.5";
    chatSend.style.opacity  = "0.5";

    _stagedFiles   = [];
    chatFile.value = "";
    _renderAttachInfo();

    var thinking = document.createElement("div");
    thinking.className   = "tmx-msg tmx-msg-oracle";
    thinking.textContent = TMX_THINKING_PHRASES[Math.floor(Math.random() * TMX_THINKING_PHRASES.length)];
    chatMsgs.appendChild(thinking);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;

    chatTitleName.classList.add("tmx-thinking");

    var token = localStorage.getItem("bf_token") || "";

    var formData = new FormData();
    formData.append("message", txt);
    formData.append("agent_type", "oracle");
    /* TF 2026-12-20: the device's IANA time zone, sent exactly as oracle.html sends it (MCB), so the floating Termaximus names
       the next 30 days by the member's own calendar day. BEFORE only the message, the agent type and the files were sent (UTC). */
    try { var tfZone = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tfZone) formData.append("tz", String(tfZone).slice(0, 64)); } catch (e) { /* the server uses UTC */ }
    /* TM 2026-12-20: the same page context the Guide tab sends (page, what is open, the last pages), so Termaximus
       knows the screen; the server checks it with the Guide's validator and drops anything else. BEFORE: not sent. */
    try { formData.append("page_context", JSON.stringify({ page: tmxPageKey(), visible: tmxVisibleState(), trail: tmxTrailForRequest() })); } catch (e) { /* sent without it */ }
    filesForRequest.forEach(function (file) {
      formData.append("files", file);
    });

    fetch("https://dynamic-prosperity-production-5382.up.railway.app/api/oracle", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token
      },
      body: formData
    })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
    .then(function (data) {
      thinking.remove();
      addMsg("oracle", (data && data.reply) ? data.reply : "The channel fell silent… speak once more.");
      // SE 2026-12-24: an answer that opens a page shows the chip here too, so "Opening ..." is never said without it. BEFORE: none
      if (data && data.reply && data.navigate) tmxSeNavigate(chatMsgs, data.navigate);
    })
    .catch(function () {
      thinking.remove();
      addMsg("oracle", "The abyss does not answer in this moment… cast your question again.");
    })
    .then(function () {
      _sending = false;
      chatTitleName.classList.remove("tmx-thinking");
      chatInput.style.opacity = "";
      chatSend.style.opacity  = "";
      chatInput.focus();
    });
  }

  chatSend.addEventListener("click", function (e) {
    e.stopPropagation();
    sendMsg();
  });

  chatInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMsg();
    }
  });

  /* ── drag the whole presence anywhere on screen; a quick tap still opens the chat ── */
  var TMX_DRAG_THRESHOLD = 6;
  var _tmxPressX = 0, _tmxPressY = 0;
  var _tmxDragging   = false;
  var _tmxDragMoved  = false;
  var _tmxStartLeft  = 0;
  var _tmxStartTop   = 0;

  /* el defaults to the mist; the chat box below is clamped by the same rule */
  function _tmxClampPosition(left, top, el) {
    el = el || root;
    var maxLeft = Math.max(window.innerWidth  - el.offsetWidth,  0);
    var maxTop  = Math.max(window.innerHeight - el.offsetHeight, 0);
    return {
      left: Math.min(Math.max(left, 0), maxLeft),
      top:  Math.min(Math.max(top,  0), maxTop)
    };
  }

  function _tmxRestorePosition() {
    if (tmxPhone()) return;   // NAMED (Nov 22 2026, FX3): the phone's mist keeps its place
    var raw;
    try { raw = localStorage.getItem(TMX_POS_KEY); } catch (e) { return; }
    if (!raw) return;
    var pos;
    try { pos = JSON.parse(raw); } catch (e) { return; }
    if (typeof pos.left !== "number" || typeof pos.top !== "number") return;
    var c = _tmxClampPosition(pos.left, pos.top);
    root.style.left   = c.left + "px";
    root.style.top    = c.top  + "px";
    root.style.right  = "auto";
    root.style.bottom = "auto";
  }

  root.addEventListener("pointerdown", function (e) {
    if (tmxPhone()) { _tmxDragMoved = false; return; }   // NAMED (Nov 22 2026, FX3): no dragging on the phone
    _tmxPressX    = e.clientX;
    _tmxPressY    = e.clientY;
    _tmxDragMoved = false;
    _tmxDragging  = true;
    var rect = root.getBoundingClientRect();
    _tmxStartLeft = rect.left;
    _tmxStartTop  = rect.top;
    if (e.target.setPointerCapture) {
      try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });

  root.addEventListener("pointermove", function (e) {
    if (!_tmxDragging) return;
    var dx = e.clientX - _tmxPressX;
    var dy = e.clientY - _tmxPressY;
    if (!_tmxDragMoved && Math.sqrt(dx * dx + dy * dy) < TMX_DRAG_THRESHOLD) return;
    _tmxDragMoved = true;
    root.style.translate = "";   // the keep-clear shift below; the drag places the mist itself, from where it was seen
    var c = _tmxClampPosition(_tmxStartLeft + dx, _tmxStartTop + dy);
    root.style.left   = c.left + "px";
    root.style.top    = c.top  + "px";
    root.style.right  = "auto";
    root.style.bottom = "auto";
  });

  function _tmxEndDrag() {
    if (!_tmxDragging) return;
    _tmxDragging = false;
    if (_tmxDragMoved) {
      var rect = root.getBoundingClientRect();
      try {
        localStorage.setItem(TMX_POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
      } catch (err) {}
    }
  }

  root.addEventListener("pointerup", _tmxEndDrag);
  root.addEventListener("pointercancel", _tmxEndDrag);

  /* ── NAMED (Nov 11 2026, polish): KEEP CLEAR of what a page marks ──
     A page marks a region with data-tmx-clear (the dashboard's orbit panel) and the parts inside it the mist must never
     cover with data-tmx-avoid (the orbit's stage, holding the portals, their labels and the core, and the search). When
     the mist's usual spot (its corner, or where it was dragged) would cover any of them, it is shifted, by the CSS
     translate property alone, to the nearest spot outside the region: fully on the screen if one is; else one with its
     centre on the screen; else the nearest spot on the screen that covers none of the marked parts; else the nearest
     outside spot. Its usual spot and the saved position are not changed, so it returns there once the way is clear.
     Checked on scroll, resize and a change in a region's size; never during a drag. A page with no marks is untouched. */
  var TMX_CLEAR_GAP = 8;
  function _tmxRectOf(el) {
    var r = el.getBoundingClientRect(), u = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    var all = el.querySelectorAll("*");
    for (var i = 0; i < all.length; i++) {
      var q = all[i].getBoundingClientRect();
      if (!q.width && !q.height) continue;
      if (q.left < u.l) u.l = q.left; if (q.top < u.t) u.t = q.top; if (q.right > u.r) u.r = q.right; if (q.bottom > u.b) u.b = q.bottom;
    }
    return u;
  }
  function _tmxMeets(a, b) { return a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t; }
  function _tmxShown(el) { var r = el.getBoundingClientRect(); return (r.width > 0 || r.height > 0) && getComputedStyle(el).display !== "none"; }
  function _tmxKeepClear() {
    if (_tmxDragging) return;
    if (tmxPhone()) { if (root.style.translate) root.style.translate = ""; return; }   // NAMED (Nov 22 2026, FX3): not on the phone
    var regions = Array.prototype.filter.call(document.querySelectorAll("[data-tmx-clear]"), _tmxShown);
    if (!regions.length) { if (root.style.translate) root.style.translate = ""; return; }
    root.style.translate = "";
    var home = root.getBoundingClientRect(), w = home.width, h = home.height, vw = window.innerWidth, vh = window.innerHeight;
    var box = function (x, y) { return { l: x, t: y, r: x + w, b: y + h }; };
    var avoid = [];
    regions.forEach(function (rg) {
      Array.prototype.forEach.call(rg.querySelectorAll("[data-tmx-avoid]"), function (el) { if (_tmxShown(el)) avoid.push(_tmxRectOf(el)); });
    });
    var clear = function (b) { return avoid.every(function (a) { return !_tmxMeets(a, b); }); };
    if (clear(box(home.left, home.top))) return;
    var outside = [];
    regions.forEach(function (rg) {
      var p = rg.getBoundingClientRect();
      outside.push([p.left - w - TMX_CLEAR_GAP, home.top], [p.right + TMX_CLEAR_GAP, home.top], [home.left, p.top - h - TMX_CLEAR_GAP], [home.left, p.bottom + TMX_CLEAR_GAP]);
    });
    var outOfAll = function (b) { return regions.every(function (rg) { var p = rg.getBoundingClientRect(); return !_tmxMeets({ l: p.left, t: p.top, r: p.right, b: p.bottom }, b); }); };
    var dist = function (s) { return Math.hypot(s[0] - home.left, s[1] - home.top); };
    var onScreen = function (s) { return s[0] >= 0 && s[1] >= 0 && s[0] + w <= vw && s[1] + h <= vh; };
    var centreOn = function (s) { var cx = s[0] + w / 2, cy = s[1] + h / 2; return cx >= 0 && cy >= 0 && cx <= vw && cy <= vh; };
    var pick = function (list) { return list.slice().sort(function (a, b) { return dist(a) - dist(b); })[0] || null; };
    var spot = pick(outside.filter(function (s) { return onScreen(s) && outOfAll(box(s[0], s[1])) && clear(box(s[0], s[1])); })) ||
      pick(outside.filter(function (s) { return centreOn(s) && outOfAll(box(s[0], s[1])) && clear(box(s[0], s[1])); }));
    if (!spot) {
      var scan = [];
      for (var y = 0; y + h <= vh; y += 8) scan.push([home.left, y]);
      for (var x = 0; x + w <= vw; x += 8) scan.push([x, home.top]);
      spot = pick(scan.filter(function (s) { return clear(box(s[0], s[1])); })) || pick(outside);
    }
    if (spot) root.style.translate = Math.round(spot[0] - home.left) + "px " + Math.round(spot[1] - home.top) + "px";
  }
  var _tmxClearFrame = 0;
  function _tmxKeepClearSoon() {
    if (_tmxClearFrame) return;
    var run = function () { _tmxClearFrame = 0; _tmxKeepClear(); };
    _tmxClearFrame = typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame(run) : setTimeout(run, 16);
  }
  window.addEventListener("scroll", _tmxKeepClearSoon, { passive: true });
  window.addEventListener("resize", _tmxKeepClearSoon);
  root.addEventListener("pointerup", _tmxKeepClearSoon);
  if (typeof ResizeObserver === "function") {
    var _tmxClearSeen = new ResizeObserver(_tmxKeepClearSoon);
    var _tmxWatchRegions = function () { Array.prototype.forEach.call(document.querySelectorAll("[data-tmx-clear]"), function (rg) { _tmxClearSeen.observe(rg); }); };
    _tmxWatchRegions();
    document.addEventListener("DOMContentLoaded", function () { _tmxWatchRegions(); _tmxKeepClearSoon(); });
    window.addEventListener("load", _tmxKeepClearSoon);
  }
  window.TmxKeepClear = _tmxKeepClear;
  _tmxKeepClearSoon();

  root.addEventListener("click", function (e) {
    if (_tmxDragMoved) return;
    if (_chatOpen) { closeChat(); } else { openChat(); tmxFocusModeSoon(); }
  });
  root.addEventListener("keydown", function (e) {
    if (e.target !== root || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    _tmxDragMoved = false;
    root.click();
  });

  /* ── drag the chat box by its header bar, the way the mist moves above ──
     Same pattern: press, a 6px threshold, clamped fully on screen, saved on
     release (tmx_chat_pos, this device only). Only the header bar grabs; its
     buttons, and every input in the box, stay clickable. Wider than 860px
     only: at 860px and below the box keeps its corner, as the phone layout
     (termaximus-guide.js's bottom sheet) has it. A resize re-clamps it. The
     reset button or a double-click on the header returns it to the corner;
     the header takes focus, the arrow keys nudge it, Home resets it. */
  var TMX_CHAT_POS_KEY    = "tmx_chat_pos";
  var TMX_CHAT_DRAG_MIN_W = 860;
  var TMX_CHAT_NUDGE      = 10;
  var chatHeader = document.getElementById("tmx-chat-header");
  var _tmxChatPressX = 0, _tmxChatPressY = 0;
  var _tmxChatDragging  = false;
  var _tmxChatDragMoved = false;
  var _tmxChatStartLeft = 0;
  var _tmxChatStartTop  = 0;

  var chatReset = document.createElement("button");
  chatReset.id = "tmx-chat-reset";
  chatReset.type = "button";
  chatReset.setAttribute("aria-label", "Reset the chat box position");
  chatReset.title = "Reset position";
  chatReset.innerHTML = "&#x27F2;";
  chatHeader.insertBefore(chatReset, chatClose);
  chatHeader.setAttribute("aria-label", "Ask Termaximus. Drag, or use the arrow keys, to move the chat box; Home or a double-click resets it.");

  function _tmxChatDraggable() {
    return window.innerWidth > TMX_CHAT_DRAG_MIN_W;
  }

  function _tmxChatGrabbable(target) {
    if (!target || !target.closest) return false;
    if (target.closest("button, input, textarea, select, a, label")) return false;
    return !!target.closest("#tmx-chat-header");
  }

  function _tmxChatPlace(left, top) {
    var c = _tmxClampPosition(left, top, chat);
    [chat, chatGlowWrap].forEach(function (el) {
      el.style.left   = c.left + "px";
      el.style.top    = c.top  + "px";
      el.style.right  = "auto";
      el.style.bottom = "auto";
    });
    return c;
  }

  function _tmxChatDefault() {
    [chat, chatGlowWrap].forEach(function (el) {
      el.style.left = ""; el.style.top = ""; el.style.right = ""; el.style.bottom = "";
    });
  }

  function _tmxChatSave(c) {
    try { localStorage.setItem(TMX_CHAT_POS_KEY, JSON.stringify({ left: c.left, top: c.top })); } catch (err) {}
  }

  function _tmxChatStored() {
    var raw, pos;
    try { raw = localStorage.getItem(TMX_CHAT_POS_KEY); } catch (e) { return null; }
    if (!raw) return null;
    try { pos = JSON.parse(raw); } catch (e) { return null; }
    if (!pos || typeof pos.left !== "number" || typeof pos.top !== "number") return null;
    return pos;
  }

  /* on load and on every resize: the saved spot, or the corner, clamped on screen */
  function _tmxChatRestore() {
    if (!_tmxChatDraggable()) {
      chatHeader.removeAttribute("tabindex");
      _tmxChatDefault();
      return;
    }
    chatHeader.setAttribute("tabindex", "0");
    var pos = _tmxChatStored();
    if (pos) { _tmxChatPlace(pos.left, pos.top); return; }
    _tmxChatDefault();
    var rect = chat.getBoundingClientRect();
    var c = _tmxClampPosition(rect.left, rect.top, chat);
    if (c.left !== rect.left || c.top !== rect.top) _tmxChatPlace(c.left, c.top);
  }

  function _tmxChatReset() {
    try { localStorage.removeItem(TMX_CHAT_POS_KEY); } catch (err) {}
    _tmxChatRestore();
  }

  chat.addEventListener("pointerdown", function (e) {
    if (!_tmxChatDraggable() || !_tmxChatGrabbable(e.target)) return;
    _tmxChatPressX    = e.clientX;
    _tmxChatPressY    = e.clientY;
    _tmxChatDragMoved = false;
    _tmxChatDragging  = true;
    var rect = chat.getBoundingClientRect();
    _tmxChatStartLeft = rect.left;
    _tmxChatStartTop  = rect.top;
    if (chatHeader.setPointerCapture) {
      try { chatHeader.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });

  chat.addEventListener("pointermove", function (e) {
    if (!_tmxChatDragging) return;
    var dx = e.clientX - _tmxChatPressX;
    var dy = e.clientY - _tmxChatPressY;
    if (!_tmxChatDragMoved && Math.sqrt(dx * dx + dy * dy) < TMX_DRAG_THRESHOLD) return;
    _tmxChatDragMoved = true;
    _tmxChatPlace(_tmxChatStartLeft + dx, _tmxChatStartTop + dy);
  });

  function _tmxChatEndDrag() {
    if (!_tmxChatDragging) return;
    _tmxChatDragging = false;
    if (_tmxChatDragMoved) {
      var rect = chat.getBoundingClientRect();
      _tmxChatSave(_tmxClampPosition(rect.left, rect.top, chat));
    }
  }

  chat.addEventListener("pointerup", _tmxChatEndDrag);
  chat.addEventListener("pointercancel", _tmxChatEndDrag);

  chatHeader.addEventListener("dblclick", function (e) {
    if (!_tmxChatDraggable() || !_tmxChatGrabbable(e.target)) return;
    _tmxChatReset();
  });

  chatReset.addEventListener("click", function (e) {
    e.stopPropagation();
    _tmxChatReset();
    chatHeader.focus();
  });

  chatHeader.addEventListener("keydown", function (e) {
    if (e.target !== chatHeader || !_tmxChatDraggable()) return;
    if (e.key === "Home") { e.preventDefault(); _tmxChatReset(); return; }
    var step = e.shiftKey ? TMX_CHAT_NUDGE * 4 : TMX_CHAT_NUDGE;
    var dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    var dy = e.key === "ArrowUp"   ? -step : e.key === "ArrowDown"  ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    var rect = chat.getBoundingClientRect();
    _tmxChatSave(_tmxChatPlace(rect.left + dx, rect.top + dy));
  });

  window.addEventListener("resize", _tmxChatRestore);
  _tmxChatRestore();

  /* NAMED (Nov 22 2026, FX3): THE CHAT ON THE PHONE fits the VISIBLE viewport (window.visualViewport): its bottom 10 px
     above the mist's top, or, with the keyboard up and over the mist, 8 px above the keyboard; its height the smaller of
     420 px and the visible height less the top safe area and 16 px, and never so tall that its top leaves the visible
     area. Off the phone the two properties are removed and the box is the desktop's. */
  var _tmxSafeProbe = null;
  function tmxSafeTop() {
    if (!_tmxSafeProbe) {
      _tmxSafeProbe = document.createElement("div");
      _tmxSafeProbe.setAttribute("aria-hidden", "true");
      _tmxSafeProbe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top, 0px)";
      document.body.appendChild(_tmxSafeProbe);
    }
    return parseFloat(getComputedStyle(_tmxSafeProbe).paddingTop) || 0;
  }
  function tmxPhoneFit() {
    var els = [chat, chatGlowWrap];
    if (!tmxPhone()) {
      els.forEach(function (el) { el.style.removeProperty("--tmx-chat-h"); el.style.removeProperty("--tmx-chat-bottom"); });
      return;
    }
    var vv = window.visualViewport;
    var layoutH = window.innerHeight;
    var visH = vv ? vv.height : layoutH;
    var visTop = vv ? vv.offsetTop : 0;
    var safeTop = tmxSafeTop();
    var mistTop = root.getBoundingClientRect().top;
    var bottom = Math.max(0, layoutH - mistTop) + 10;
    var keyboard = layoutH - (visTop + visH);
    if (keyboard > 0 && keyboard + 8 > bottom) bottom = keyboard + 8;
    var height = Math.min(420, visH - safeTop - 16, layoutH - bottom - visTop - safeTop - 8);
    height = Math.max(0, Math.round(height));
    els.forEach(function (el) {
      el.style.setProperty("--tmx-chat-bottom", Math.round(bottom) + "px");
      el.style.setProperty("--tmx-chat-h", height + "px");
    });
    if (_chatOpen) tmxStarfield.resize();
  }
  window.addEventListener("resize", tmxPhoneFit);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", tmxPhoneFit);
    window.visualViewport.addEventListener("scroll", tmxPhoneFit);
  }
  tmxPhoneFit();

  /* ── shooting star ── */
  var shoot = document.createElement("div");
  shoot.id = "tmx-shoot";
  root.appendChild(shoot);

  function fireShoot() {
    var W    = 110; /* container size px */
    var edge = Math.floor(Math.random() * 4);
    var top, left, angle;

    if (edge === 0) {        /* top edge — travel downward, 55-125° */
      top   = -4;
      left  = -10 + Math.random() * (W + 20);
      angle = 55 + Math.random() * 70;
    } else if (edge === 1) { /* right edge — travel leftward, 145-215° */
      top   = -10 + Math.random() * (W + 20);
      left  = W + 4;
      angle = 145 + Math.random() * 70;
    } else if (edge === 2) { /* bottom edge — travel upward, 235-305° */
      top   = W + 4;
      left  = -10 + Math.random() * (W + 20);
      angle = 235 + Math.random() * 70;
    } else {                 /* left edge — travel rightward, -35 to 35° */
      top   = -10 + Math.random() * (W + 20);
      left  = -4;
      angle = -35 + Math.random() * 70;
    }

    /* t=0 → fast+short, t=1 → slow+long */
    var t    = Math.random();
    var dur  = (0.6 + t * 0.8).toFixed(2);
    var len  = Math.round(22 + t * 32);
    var dist = Math.round(110 + t * 100);

    shoot.style.animation = "none";
    shoot.offsetHeight;   /* force reflow to restart */
    shoot.style.top    = top   + "px";
    shoot.style.left   = left  + "px";
    shoot.style.rotate = angle + "deg";
    shoot.style.width  = len   + "px";
    shoot.style.setProperty("--shoot-dist", dist + "px");
    shoot.style.animation = "tmx-shoot-fly " + dur + "s ease-out forwards";

    /* next shot: 8-14s from now */
    setTimeout(fireShoot, 8000 + Math.random() * 6000);
  }

  /* first shot after a short random delay */
  setTimeout(fireShoot, 2500 + Math.random() * 3500);

  /* ── chat shooting stars ── */
  function fireChatShoot() {
    /* NAMED (Nov 22 2026, FX3): BEFORE it flew under reduced motion too; AFTER it waits, drawing nothing. */
    if (!_chatOpen || tmxStill()) {
      setTimeout(fireChatShoot, 6000 + Math.random() * 8000);
      return;
    }
    /* NAMED (Nov 22 2026, FX3): BEFORE always 288 x 340; AFTER the box's real size (the phone's box is wider and taller),
       288 x 340 only if it has none. */
    var CW = chat.clientWidth || 288, CH = chat.clientHeight || 340;
    var edge = Math.floor(Math.random() * 4);
    var top, left, angle;
    if (edge === 0) {
      top   = -2;
      left  = Math.random() * CW;
      angle = 55 + Math.random() * 70;
    } else if (edge === 1) {
      top   = Math.random() * CH;
      left  = CW + 2;
      angle = 145 + Math.random() * 70;
    } else if (edge === 2) {
      top   = CH + 2;
      left  = Math.random() * CW;
      angle = 235 + Math.random() * 70;
    } else {
      top   = Math.random() * CH;
      left  = -2;
      angle = -35 + Math.random() * 70;
    }
    var t    = Math.random();
    var dur  = (0.5 + t * 0.7).toFixed(2);
    var len  = Math.round(20 + t * 40);
    var dist = Math.round(100 + t * 160);
    chatShoot.style.animation = "none";
    chatShoot.offsetHeight;
    chatShoot.style.top    = top   + "px";
    chatShoot.style.left   = left  + "px";
    chatShoot.style.rotate = angle + "deg";
    chatShoot.style.width  = len   + "px";
    chatShoot.style.setProperty("--shoot-dist", dist + "px");
    chatShoot.style.animation = "tmx-shoot-fly " + dur + "s ease-out forwards";
    setTimeout(fireChatShoot, 7000 + Math.random() * 9000);
  }
  setTimeout(fireChatShoot, 5000 + Math.random() * 5000);

  /* ── starfield cluster cycling ── */
  /* 4 patterns — each entry maps to the same star index in STARS */
  var PATTERNS = [
    /* A — scattered wide (starting positions) */
    [[ 7,17],[42, 6],[76,24],[95,82],
     [ 5,65],[30,50],[68,102],[100,11],
     [20,96],[62,89],[90,55],[49,38]],
    /* B — loose ring around the center */
    [[ 8,50],[18,88],[42,108],[65,108],
     [88,96],[102,68],[105,42],[90,12],
     [68, 0],[40,  2],[ 18,18],[45,58]],
    /* C — dense core cluster */
    [[30,42],[25,60],[42,35],[48,72],
     [56,46],[60,62],[38,56],[66,40],
     [72,68],[38,72],[52,28],[68,52]],
    /* D — twin clusters: upper-left + lower-right */
    [[ 5, 8],[ 8,30],[20,10],[28,28],
     [15,42],[35, 5],[68,72],[78,96],
     [90,70],[98,88],[82,80],[102,75]]
  ];
  var patternIdx = 0;

  setInterval(function () {
    /* Under reduced motion the stars stay where they are. */
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    patternIdx = (patternIdx + 1) % PATTERNS.length;
    var pts = PATTERNS[patternIdx];
    starEls.forEach(function (el, i) {
      el.style.top  = pts[i][0] + "px";
      el.style.left = pts[i][1] + "px";
    });
  }, 35000);

  /* ── ghost whisper ── */
  var whisper = document.createElement("div");
  whisper.id = "tmx-whisper";
  whisper.textContent = "Ask Termaximus";
  root.appendChild(whisper);

  function surfaceWhisper() {
    /* drift slightly each time so it never feels like a fixed label */
    whisper.style.top = (44 + Math.round(Math.random() * 14)) + "px";
    whisper.style.opacity = "0.58";
    /* hold briefly then sink back */
    setTimeout(function () { whisper.style.opacity = "0"; }, 5000);
    /* next surfacing: 55-120s from now */
    setTimeout(surfaceWhisper, 55000 + Math.random() * 65000);
  }

  /* first whisper after 40-70s */
  setTimeout(surfaceWhisper, 40000 + Math.random() * 30000);

}());
