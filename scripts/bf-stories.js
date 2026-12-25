/* ══════════════════════════════════════════════════════════════════════
   scripts/bf-stories.js — SNH 2026-12-25: STORIES (spec-11, the owner's approved design). BEFORE: none.

   Only while GET /api/auth/me says access.stories (ENABLE_STORIES on the server); otherwise this file draws nothing and asks
   nothing. On the profile page (bf-profile-shell.js calls mount after each render; the desktop header is mounted too):
     the +            on your own photo, hidden while a story is up. It opens the composer
     the ring         BFAvatar's Black Opal ring while a story is up (data-bf-av-story="new"), grey ("seen") once the viewer has
                      watched all of it. A tap on the photo opens the viewer
     the quote        a bubble above the photo, clear of the ring
   The composer: a photo or a video up to 60 seconds (the post composer's own preparation and uploads), or a text story; text,
   the pen (six colours, undo), the quote bubble, stickers, who can see it, "Your story". The viewer: bars, tap right and left,
   hold to pause, swipe down, X or Escape to close, reply (the owner's Inbox), a heart, a BizCash tip; for the owner Seen by,
   Add, Archive and Delete. Everything is laid out in the design's 390 x 844 frame, scaled to the screen.
   /profile.html?story=new opens the composer; ?story=archive opens the owner's private archive. No music. No location services.
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFStories) return;
  var W = 390, H = 844, STORY_MS = 5000, HOLD_MS = 220, SWIPE = 90, QUOTE_MAX = 60;
  var PENS = ["#ffffff", "#22D3EE", "#7C5CFF", "#F2C46B", "#FF3B5C", "#34E5A1"];
  var AUD = [["everyone", "Everyone", "Anyone on BizForce"], ["followers", "Followers", "People who follow you"], ["inner", "Inner circle", "A list you choose"]];
  var TIPS = [10, 25, 50, 100];
  var IC = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
    quote: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>', stk: '<path d="M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h8l7-7V6a3 3 0 0 0-3-3z"/><path d="M14 21v-4a3 3 0 0 1 3-3h4"/>',
    bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', who: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', box: '<path d="M4 7h16v13H4zM3 4h18v3H3zM10 11h4"/>',
    product: '<path d="M5 8h14l-1.5 12h-11z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    tip: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4"/>', poll: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.5M12 17h.01"/>', countdown: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 3h6"/>',
    mention: '<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"/>', location: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    time: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'
  };
  var STK = [["product", "Product"], ["link", "Link"], ["tip", "BizCash tip"], ["poll", "Poll"], ["question", "Question"], ["countdown", "Countdown"], ["mention", "Mention"], ["location", "Location"], ["time", "Date"]];
  var T = {
    choose: "Choose a photo or video", pick: "Pick a photo or start a text story first", posted: "Added to your story. It disappears in 24 hours.", held: "Your story is being reviewed, so nobody can see it yet.",
    quoteOn: "Quote added. It shows above your photo.", failed: "That didn't work just now. Try again.", empty: "Nothing here yet."
  };

  function css() {
    if (document.getElementById("bfst-css")) return;
    var G = "linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF)", s = document.createElement("style");
    s.id = "bfst-css";
    /* lengths inside .bfst-st are the design's pixels times --u (the stage's width over 390) */
    s.textContent = [
      ".bfst-host{position:relative}",
      ".bfst-plus{position:absolute;right:-6px;bottom:-4px;z-index:6;width:44px;height:44px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent}",
      ".bfst-plus i{width:30px;height:30px;border-radius:50%;border:3px solid #070913;box-sizing:border-box;background:linear-gradient(135deg,#22D3EE,#7C5CFF);display:grid;place-items:center;color:#05070F;font-style:normal;font-weight:900;font-size:18px;line-height:1}",
      ".bfst-qb{position:absolute;left:50%;bottom:calc(100% + 14px);transform:translateX(-50%);z-index:7;max-width:240px;width:max-content;box-sizing:border-box;padding:9px 14px;border-radius:16px;background:rgba(10,12,26,.78);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 24px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);font-weight:700;font-size:13px;line-height:1.35;color:#F2F4FA;text-align:center;overflow-wrap:anywhere;pointer-events:none;animation:bfst-qf 5s ease-in-out infinite}",
      ".bfst-qb::before{content:\"\";position:absolute;inset:-1px;border-radius:16px;padding:1px;background:linear-gradient(90deg,rgba(34,211,238,.7),rgba(124,92,255,.7));-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}",
      ".bfst-qb::after{content:\"\";position:absolute;left:50%;bottom:-7px;width:12px;height:12px;transform:translateX(-50%) rotate(45deg);background:rgba(10,12,26,.9);border-right:1px solid rgba(124,92,255,.6);border-bottom:1px solid rgba(124,92,255,.6)}",
      ".bfst-qb[hidden]{display:none}",
      /* room for the bubble under the page's own name row, only while there is one */
      ".pfs-pic.bfst-room{margin-top:74px}",
      "@keyframes bfst-qf{50%{transform:translateX(-50%) translateY(-3px)}}",
      "html.bfst-lock,html.bfst-lock body{overflow:hidden}",
      ".bfst{position:fixed;inset:0;z-index:2147482000;background:#000;color:#F2F4FA;display:grid;place-items:center;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}",
      ".bfst *{box-sizing:border-box;min-width:0}.bfst button,.bfst input,.bfst textarea{font:inherit;color:inherit}.bfst button{cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0}",
      ".bfst button:focus-visible,.bfst a:focus-visible,.bfst input:focus-visible,.bfst textarea:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
      ".bfst-st{--w:min(100vw,calc(100vh * 390 / 844));--w:min(100vw,calc(100dvh * 390 / 844));--u:calc(var(--w) / 390);position:relative;width:var(--w);height:calc(var(--w) * 844 / 390);overflow:hidden;background:#000;font-size:14px;line-height:1.4}",
      ".bfst svg{fill:none;stroke:#fff;stroke-width:1.8;width:20px;height:20px;display:block}",
      ".bfst-media{position:absolute;inset:0;background:#000 center/cover no-repeat}.bfst-media video,.bfst-media img{width:100%;height:100%;object-fit:cover;display:block}",
      ".bfst-media.is-text{background:linear-gradient(160deg,#0b1a3a,#3b1f6e 55%,#0a0d20)}",
      ".bfst-pick{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:radial-gradient(80% 60% at 50% 40%,#151a3a,#05070F);z-index:2}.bfst-pick[hidden]{display:none}",
      ".bfst-pick b{font-weight:900;font-size:20px}.bfst .bfst-pick button{width:230px;height:48px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.06);font-weight:800;font-size:14px}",
      ".bfst .bfst-pick .pri{border:0;background:" + G + ";color:#05070F}",
      ".bfst-work{max-width:270px;text-align:center;font-weight:700;font-size:13px;color:#C9D1E6;min-height:20px}",
      ".bfst-top{position:absolute;top:max(14px,env(safe-area-inset-top));left:12px;right:12px;display:flex;justify-content:space-between;z-index:8;pointer-events:none}.bfst-top>*{pointer-events:auto}",
      ".bfst .bfst-ib{width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(8,10,22,.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);display:grid;place-items:center}.bfst-ib svg{width:18px;height:18px;stroke-width:2}.bfst [hidden]{display:none!important}",
      ".bfst-rail{position:absolute;right:12px;top:104px;display:flex;flex-direction:column;gap:12px;z-index:7}",
      ".bfst .bfst-rail button{width:44px;height:44px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(8,10,22,.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);display:grid;place-items:center;font-weight:900;font-size:15px}",
      ".bfst .bfst-rail button[aria-pressed=true]{border-color:#22D3EE;box-shadow:0 0 0 1px #22D3EE inset}",
      ".bfst-pens{position:absolute;left:12px;right:68px;top:104px;display:none;flex-wrap:wrap;gap:2px;z-index:7}.is-drawing .bfst-pens{display:flex}",
      ".bfst .bfst-pens button{width:44px;height:44px;border:0;background:none;display:grid;place-items:center}.bfst-pens i{width:30px;height:30px;border-radius:50%;border:2px solid #fff}.bfst-pens [aria-pressed=true] i{box-shadow:0 0 0 3px rgba(34,211,238,.8)}",
      ".bfst-cbot{position:absolute;left:12px;right:12px;bottom:max(30px,env(safe-area-inset-bottom));display:flex;gap:8px;align-items:center;z-index:7}",
      ".bfst .bfst-aud{height:44px;padding:0 14px;border-radius:22px;border:1px solid rgba(255,255,255,.16);background:rgba(8,10,22,.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px}.bfst-aud svg{width:16px;height:16px}",
      ".bfst .bfst-share{margin-left:auto;height:46px;padding:0 18px;border-radius:23px;border:0;background:" + G + ";color:#05070F;font-weight:900;font-size:14px;display:flex;align-items:center;gap:8px}.bfst .bfst-share:disabled{opacity:.6}",
      ".bfst-share .mini{width:24px;height:24px;border-radius:50%;background:#0B0F22 center/cover;border:2px solid #05070F}",
      ".bfst-el{position:absolute;z-index:4;transform:translate(-50%,-50%)}.bfst-ed .bfst-el{touch-action:none;cursor:grab}.bfst-el.sel{outline:1.5px dashed rgba(34,211,238,.8);outline-offset:6px;border-radius:10px}",
      ".bfst-txt{font-weight:900;font-size:calc(26 * var(--u));line-height:1.25;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.6);padding:calc(6 * var(--u)) calc(10 * var(--u));border-radius:calc(10 * var(--u));max-width:calc(350 * var(--u));width:max-content;text-align:center;overflow-wrap:anywhere}.bfst-txt.bg{background:rgba(8,10,22,.7);text-shadow:none}",
      ".bfst-stk{display:block;text-align:left;background:rgba(10,12,26,.86);border:1px solid rgba(34,211,238,.45);border-radius:calc(16 * var(--u));padding:calc(10 * var(--u)) calc(12 * var(--u));min-width:calc(170 * var(--u));max-width:calc(260 * var(--u));width:max-content;font-weight:800;font-size:calc(13 * var(--u));line-height:1.5;color:#F2F4FA;text-decoration:none;overflow-wrap:anywhere}",
      ".bfst-stk small{display:block;font-weight:800;font-size:calc(10 * var(--u));letter-spacing:.14em;color:#22D3EE;margin-bottom:calc(4 * var(--u))}.bfst-stk.gold{border-color:rgba(242,196,107,.55)}.bfst-stk.gold small{color:#F2C46B}",
      ".bfst-pl{display:flex;gap:calc(6 * var(--u));margin-top:calc(6 * var(--u))}.bfst-pl>*,.bfst .bfst-pl button{flex:1;text-align:center;padding:calc(6 * var(--u));border-radius:calc(10 * var(--u));border:0;background:rgba(255,255,255,.08)}.bfst .bfst-pl button{min-height:44px}.bfst .bfst-pl button[aria-pressed=true]{background:rgba(34,211,238,.3)}",
      ".bfst-draw{position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}.is-drawing .bfst-draw{pointer-events:auto;touch-action:none;z-index:5}",
      ".bfst-trash{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);width:54px;height:54px;border-radius:50%;background:rgba(255,59,92,.18);border:1.5px solid rgba(255,59,92,.6);display:none;place-items:center;z-index:6;pointer-events:none}.bfst-trash.on{display:grid}.bfst-trash.near{transform:translateX(-50%) scale(1.2)}.bfst-trash svg{width:22px;height:22px;stroke:#FF6B83;stroke-width:2}",
      ".bfst-scrim{position:absolute;inset:0;background:rgba(2,3,10,.5);z-index:29}",
      ".bfst-sheet{position:absolute;left:0;right:0;bottom:0;z-index:30;border-radius:24px 24px 0 0;border-top:1px solid rgba(34,211,238,.35);background:#0B0F22;padding:10px 16px max(28px,env(safe-area-inset-bottom));max-height:78%;overflow:auto;animation:bfst-up .28s cubic-bezier(.2,.8,.2,1)}",
      "@keyframes bfst-up{from{transform:translateY(105%)}}",
      ".bfst-grab{width:40px;height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin:0 auto 10px}.bfst-shh{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.bfst-shh b{font-weight:900;font-size:18px}",
      ".bfst .bfst-xb{width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);display:grid;place-items:center}.bfst-xb svg{width:16px;height:16px;stroke-width:2}",
      ".bfst-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.bfst .bfst-grid button{height:84px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:12px}.bfst-grid svg{width:22px;height:22px;stroke:#22D3EE}.bfst-grid .g svg{stroke:#F2C46B}",
      ".bfst-grid.is-tips{grid-template-columns:repeat(4,1fr)}.bfst .bfst-grid.is-tips button{height:50px;font-size:14px}",
      ".bfst .bfst-opt{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;text-align:left;padding:11px 12px;border-radius:14px;border:1.5px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);margin-bottom:8px}.bfst .bfst-opt[aria-pressed=true]{border-color:rgba(34,211,238,.7);background:rgba(34,211,238,.07)}",
      ".bfst-opt b{display:block;font-weight:800;font-size:14px}.bfst-opt small{font-size:12px;color:#8A93AD}.bfst-opt .rd{margin-left:auto;width:20px;height:20px;border-radius:50%;border:2px solid rgba(255,255,255,.25);flex:none}.bfst-opt[aria-pressed=true] .rd{border:6px solid #22D3EE}",
      ".bfst-av{width:34px;height:34px;border-radius:50%;object-fit:cover;flex:none;background:#121a36;display:grid;place-items:center;font-weight:800;font-size:13px}",
      ".bfst .bfst-fld{width:100%;height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:0 12px;margin-bottom:8px;font-size:16px;color-scheme:dark}",
      ".bfst .bfst-go{width:100%;height:48px;border-radius:14px;border:0;background:" + G + ";color:#05070F;font-weight:900;font-size:15px}.bfst .bfst-go:disabled{opacity:.6}",
      ".bfst-small{font-size:13px;color:#8A93AD;margin:0 2px 10px}.bfst-err{font-size:13px;color:#fca5a5;margin:0 2px 10px}.bfst-err:empty{display:none}",
      ".bfst .bfst-qin{width:100%;min-height:80px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);padding:12px;resize:none;font-weight:700;font-size:16px;color:#fff}.bfst-qn{text-align:right;font-size:12px;color:#8A93AD;margin:4px 2px 10px}",
      ".bfst-qprev{display:flex;justify-content:center;padding:58px 0 8px}.bfst-qprev .dot{width:64px;height:64px;border-radius:50%;background:#121a36 center/cover;position:relative;box-shadow:0 0 0 4px #0B0F22,0 0 0 6px rgba(34,211,238,.6)}.bfst-qprev .bfst-qb{bottom:calc(100% + 12px);font-size:12px}",
      ".bfst-two{display:flex;gap:8px}.bfst .bfst-two .bfst-opt{flex:0 0 110px;justify-content:center;margin:0;font-weight:800}",
      ".bfst-bars{position:absolute;top:max(12px,env(safe-area-inset-top));left:10px;right:10px;display:flex;gap:4px;z-index:8}.bfst-bars i{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.28);overflow:hidden}.bfst-bars b{display:block;height:100%;width:0;background:#fff}",
      ".bfst-vtop{position:absolute;top:calc(max(12px,env(safe-area-inset-top)) + 8px);left:12px;right:12px;display:flex;align-items:center;gap:8px;z-index:8}.bfst-vtop b{font-weight:800;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bfst-vtop span.age{font-size:12px;color:#d8deee;flex:none}.bfst-vtop .bfst-ib{margin-left:auto;flex:none}",
      ".bfst-tap{position:absolute;top:72px;bottom:90px;z-index:4;touch-action:none}.bfst-tapL{left:0;width:35%}.bfst-tapR{right:0;width:65%}",
      ".bfst-view .bfst-el{pointer-events:none}.bfst-view .bfst-el.can{z-index:5;pointer-events:auto;cursor:pointer}",
      ".bfst-pz{position:absolute;inset:0;display:none;place-items:center;z-index:5;pointer-events:none;font-weight:800;font-size:13px}.is-paused .bfst-pz{display:grid}",
      ".bfst-vbot,.bfst-own{position:absolute;left:12px;right:12px;bottom:max(28px,env(safe-area-inset-bottom));display:flex;gap:8px;align-items:center;z-index:8}",
      ".bfst .bfst-vbot input{flex:1;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.3);padding:0 16px;font-size:16px}.bfst-vbot input::placeholder{color:#d8deee}.bfst .bfst-rb{width:44px;height:44px;flex:none;border-radius:50%;border:0;background:rgba(0,0,0,.35);display:grid;place-items:center}.bfst-rb svg{width:22px;height:22px}.bfst-rb.on svg{fill:#FF3B5C;stroke:#FF3B5C}",
      ".bfst .bfst-tipb{background:radial-gradient(circle at 35% 35%,#fff4c8,#F2C46B 45%,#B87A2E);color:#3a2604;font-weight:900;font-size:13px}",
      ".bfst .bfst-own button{height:44px;padding:0 12px;border-radius:22px;border:1px solid rgba(255,255,255,.2);background:rgba(8,10,22,.55);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px;white-space:nowrap}.bfst-own svg{width:16px;height:16px;flex:none}.bfst .bfst-own .del{margin-left:auto;border-color:rgba(255,59,92,.5)}.bfst-own .del svg{stroke:#FF6B83}",
      ".bfst-react{position:absolute;right:16px;bottom:90px;z-index:8;pointer-events:none;animation:bfst-fl 1.2s ease-out forwards}@keyframes bfst-fl{to{transform:translateY(-160px);opacity:0}}",
      ".bfst-toast{position:fixed;left:50%;top:120px;transform:translateX(-50%);z-index:2147482100;max-width:calc(100vw - 32px);background:#111734;border:1px solid rgba(34,211,238,.4);padding:9px 14px;border-radius:12px;font-weight:700;font-size:13px;line-height:1.4;color:#F2F4FA;pointer-events:none;text-align:center}",
      "@media (max-width:374px){.bfst .bfst-own button{padding:0 9px;font-size:12px}}",
      "@media (prefers-reduced-motion:reduce){.bfst-qb,.bfst-sheet,.bfst-react{animation:none}}"
    ].join("");
    document.head.appendChild(s);
  }

  /* ── small tools ── */
  function api() { return (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app"; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function safe(u) { return /^https:\/\//.test(String(u || "")) ? String(u) : ""; }
  function svg(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }
  function call(method, path, body) {
    var h = { Authorization: "Bearer " + token() }; if (body !== undefined) h["Content-Type"] = "application/json";
    return window.fetch(api() + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); }, function () { return { ok: false, status: 0, body: { error: T.failed } }; });
  }
  function toast(t) {
    var e = document.querySelector(".bfst-toast"); if (e) e.remove();
    css(); e = document.createElement("div"); e.className = "bfst-toast"; e.setAttribute("role", "status"); e.textContent = t; document.body.appendChild(e);
    setTimeout(function () { e.remove(); }, 2600);
  }
  function av(p) { var id = /^[0-9a-f-]{36}$/i.test(String(p.id || "")) ? ' data-bf-av="' + String(p.id).toLowerCase() + '" data-bf-av-ring="off"' : ""; return safe(p.avatar_url) ? '<img class="bfst-av"' + id + ' src="' + esc(p.avatar_url) + '" alt="">' : '<span class="bfst-av"' + id + ' aria-hidden="true">' + esc(String(p.name || "?").replace(/^@/, "").charAt(0).toUpperCase()) + '</span>'; }
  function age(at) { var m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000)); return m < 2 ? "just now" : m < 60 ? m + "m" : Math.floor(m / 60) + "h"; }
  function script(src, has) { return new Promise(function (ok, bad) { if (has()) return ok(has()); var s = document.createElement("script"); s.src = src; s.onload = function () { if (has()) ok(has()); else bad(new Error(T.failed)); }; s.onerror = function () { bad(new Error(T.failed)); }; document.head.appendChild(s); }); }

  /* ── one full screen at a time, with its sheets: X, a tap outside, Escape; focus stays in and goes back ── */
  var screen = null;
  function openScreen(cls, label, onClose) {
    if (screen) screen.close();
    css();
    var root = document.createElement("div"), from = document.activeElement, me = { root: root, sheet: null };
    root.className = "bfst " + cls; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", label); root.tabIndex = -1;
    root.innerHTML = '<div class="bfst-st"></div>';
    me.stage = root.firstChild;
    me.closeSheet = function () { if (!me.sheet) return; var s = me.sheet; me.sheet = null; s.scrim.remove(); s.el.remove(); if (s.done) s.done(); root.focus(); };
    me.openSheet = function (title, html, done) {
      me.closeSheet();
      var scrim = document.createElement("div"), el = document.createElement("div");
      scrim.className = "bfst-scrim"; el.className = "bfst-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", title);
      el.innerHTML = '<div class="bfst-grab"></div><div class="bfst-shh"><b>' + esc(title) + '</b><button type="button" class="bfst-xb" aria-label="Close">' + svg("x") + '</button></div>' + html;
      me.stage.appendChild(scrim); me.stage.appendChild(el); me.sheet = { el: el, scrim: scrim, done: done };
      scrim.addEventListener("click", me.closeSheet); el.querySelector(".bfst-xb").addEventListener("click", me.closeSheet);
      ["pointerdown", "pointerup"].forEach(function (k) { el.addEventListener(k, function (e) { e.stopPropagation(); }); scrim.addEventListener(k, function (e) { e.stopPropagation(); }); });
      (el.querySelector("input,textarea") || el.querySelector(".bfst-xb")).focus();
      return el;
    };
    function key(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (me.sheet) me.closeSheet(); else me.close(); return; }
      if (e.key !== "Tab") { if (me.onKey && !me.sheet && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName || "")) me.onKey(e); return; }
      var f = [].filter.call((me.sheet ? me.sheet.el : root).querySelectorAll("a[href],button,input,textarea"), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === root)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
    me.close = function () {
      if (screen !== me) return;
      screen = null; if (me.sheet) { me.sheet.done = null; me.closeSheet(); }
      document.removeEventListener("keydown", key, true); document.documentElement.classList.remove("bfst-lock"); root.remove();
      if (onClose) onClose();
      if (from && from.focus && document.contains(from)) { try { from.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    };
    document.addEventListener("keydown", key, true); document.documentElement.classList.add("bfst-lock"); document.body.appendChild(root); root.focus();
    screen = me;
    return me;
  }

  /* ── drawing one story's layers (the composer and the viewer share it) ── */
  function put(el, x, y) { el.style.left = (x / W * 100) + "%"; el.style.top = (y / H * 100) + "%"; }
  function left(at) { var m = Math.max(0, Math.floor((Date.parse(at) - Date.now()) / 60000)); return [Math.floor(m / 1440), Math.floor(m / 60) % 24, m % 60].map(function (n) { return n < 10 ? "0" + n : String(n); }); }
  function pills(list) { return '<div class="bfst-pl">' + list.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join("") + '</div>'; }
  function face(l, name) {
    var d = l.data || {}, k = l.sticker, t = '<small>' + esc((STK.filter(function (s) { return s[0] === k; })[0] || ["", ""])[1].toUpperCase()) + '</small>';
    if (k === "product") return t + esc(d.title) + pills(["View and buy"]);
    if (k === "link") return t + esc(d.label || String(d.url || "").replace(/^https:\/\/(www\.)?/, "").split("/")[0]);
    if (k === "tip") return t + "Tip " + esc(name) + pills(TIPS.slice(0, 3));
    if (k === "poll") return t + esc(d.question) + pills([d.a, d.b]);
    if (k === "question") return t + esc(d.prompt);
    if (k === "countdown") return t + esc(d.label) + pills(left(d.at));
    if (k === "mention") return t + "@" + esc(d.username);
    if (k === "location") return t + esc(d.name);
    return t + esc(d.date);
  }
  function node(l, name) {
    var el = document.createElement("div");
    if (l.type === "text") { el.className = "bfst-el bfst-txt" + (l.bg ? " bg" : ""); el.textContent = l.text; }
    else { el.className = "bfst-el bfst-stk" + (l.sticker === "tip" ? " gold" : ""); el.innerHTML = face(l, name); }
    put(el, l.x, l.y);
    return el;
  }
  function ink(canvas, strokes) {
    var g = canvas.getContext && canvas.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, 780, 1688); g.lineCap = "round"; g.lineJoin = "round";
    strokes.forEach(function (s) { g.strokeStyle = s.color; g.lineWidth = 10; g.shadowColor = s.color; g.shadowBlur = s.color === "#ffffff" ? 0 : 16; g.beginPath(); s.points.forEach(function (p, i) { if (i) g.lineTo(p[0] * 2, p[1] * 2); else { g.moveTo(p[0] * 2, p[1] * 2); g.lineTo(p[0] * 2, p[1] * 2 + 0.1); } }); g.stroke(); });
  }
  function drawing() { var c = document.createElement("canvas"); c.width = 780; c.height = 1688; c.className = "bfst-draw"; c.setAttribute("aria-hidden", "true"); return c; }

  /* ── the profile page ── */
  var P = null;   // { id, owner, name, handle, pic }
  var S = { on: false, stories: [], quote: null, seen: false, can_tip: false };
  // the phone layout's photo, and the desktop header's photo WRAPPER: the photo itself clips what is put in it
  function hosts() { return [].slice.call(document.querySelectorAll(".pfs-av,.pf-avatar-wrap")); }
  function paint() {
    if (!P) return;
    hosts().forEach(function (h) {
      if (!S.on && !h.hasAttribute("data-bfst")) return;   // off: nothing is touched
      css(); if (window.getComputedStyle(h).position === "static") h.classList.add("bfst-host");
      h.setAttribute("data-bfst", "");
      [].forEach.call(h.querySelectorAll(".bfst-plus,.bfst-qb"), function (x) { x.remove(); });
      var up = S.on && S.stories.length > 0, room = h.closest(".pfs-pic");
      [].forEach.call(h.querySelectorAll("[data-bf-av]"), function (a) { if (up) a.setAttribute("data-bf-av-story", S.seen ? "seen" : "new"); else a.removeAttribute("data-bf-av-story"); });
      if (room) room.classList.toggle("bfst-room", !!(up && S.quote));
      if (up && S.quote) { var q = document.createElement("div"); q.className = "bfst-qb"; q.textContent = S.quote; h.appendChild(q); }
      if (S.on && P.owner && !up) {
        var b = document.createElement("button"); b.type = "button"; b.className = "bfst-plus"; b.setAttribute("aria-label", "Add to story"); b.innerHTML = "<i>+</i>";
        b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); compose(); }); h.appendChild(b);
      }
    });
    if (window.BFAvatar && window.BFAvatar.repaint) window.BFAvatar.repaint();
  }
  function load() {
    return call("GET", "/api/stories/of/" + encodeURIComponent(P.id)).then(function (r) {
      S = r.ok && r.body.on ? { on: true, stories: r.body.stories || [], quote: r.body.quote || null, seen: r.body.seen === true, can_tip: r.body.can_tip === true } : { on: false, stories: [], quote: null, seen: false, can_tip: false };
      paint();
      return S;
    });
  }
  var asked = null, first = true;
  function access() { return window.bfAccess && window.bfAccess.ready ? window.bfAccess.ready : new Promise(function (ok) { document.addEventListener("bf-access", function (e) { ok(e.detail); }, { once: true }); }); }
  function mount(p) {
    if (!p || !p.id || !token() || window.bfPreview) return;
    P = p;
    if (asked === p.id) { paint(); return; }
    asked = p.id;
    access().then(function (a) {
      if (!a || a.stories !== true || !P || P.id !== p.id) return;
      load().then(function () {
        if (!first || !S.on) return;
        first = false;
        var want = null; try { want = new URLSearchParams(location.search).get("story"); } catch (e) { /* none */ }
        if (P.owner && want === "new") compose(); else if (P.owner && want === "archive") archive(); else if (want === "1" && S.stories.length) view();
      });
    });
  }
  document.addEventListener("bfav-story", function (e) { if (P && S.stories.length && e.detail && String(e.detail.id).toLowerCase() === String(P.id).toLowerCase()) view(); });

  /* ── the composer ── */
  function compose() {
    if (screen && screen.kind === "compose") return;
    var st = { kind: null, media: null, els: [], strokes: [], pen: PENS[0], drawing: false, quote: "", audience: "everyone", busy: false, job: 0, urls: [], ctl: null, xhr: null };
    var me = openScreen("bfst-ed", "Add to your story", function () { st.job++; if (st.ctl) st.ctl.abort(); if (st.xhr) { try { st.xhr.abort(); } catch (e) { /* done */ } } st.urls.forEach(function (u) { URL.revokeObjectURL(u); }); });
    me.kind = "compose";
    var X = me.stage;
    X.innerHTML = '<div class="bfst-media"></div>' +
      '<div class="bfst-pick"><b>Add to your story</b><button type="button" class="pri" data-k="file">' + T.choose + '</button><button type="button" data-k="text">Text story</button><div class="bfst-work" role="status"></div><button type="button" class="pri" data-k="start" hidden>Start</button><input type="file" accept="image/*,video/*" hidden></div>' +
      '<div class="bfst-top"><button type="button" class="bfst-ib" data-k="close" aria-label="Close">' + svg("x") + '</button><button type="button" class="bfst-ib" data-k="undo" aria-label="Undo drawing" hidden>' + svg("undo") + '</button></div>' +
      '<div class="bfst-pens">' + PENS.map(function (c, i) { return '<button type="button" data-pen="' + c + '" aria-pressed="' + (i === 0) + '" aria-label="Pen ' + ["white", "cyan", "violet", "gold", "red", "green"][i] + '"><i style="background:' + c + '"></i></button>'; }).join("") + '</div>' +
      '<div class="bfst-rail"><button type="button" data-k="aa" aria-label="Text">Aa</button><button type="button" data-k="draw" aria-label="Draw" aria-pressed="false">' + svg("pen") + '</button><button type="button" data-k="quote" aria-label="Quote bubble" aria-pressed="false">' + svg("quote") + '</button><button type="button" data-k="stk" aria-label="Stickers">' + svg("stk") + '</button></div>' +
      '<div class="bfst-trash" aria-hidden="true">' + svg("bin") + '</div>' +
      '<div class="bfst-cbot"><button type="button" class="bfst-aud" data-k="aud">' + svg("who") + '<span>Everyone</span></button><button type="button" class="bfst-share" data-k="post"><span class="mini"' + (safe(P.pic) ? ' style="background-image:url(&quot;' + esc(P.pic) + '&quot;)"' : "") + '></span>Your story</button></div>';
    var pad = drawing(); X.insertBefore(pad, X.querySelector(".bfst-pick"));
    function q(s) { return X.querySelector(s); }
    var media = q(".bfst-media"), pick = q(".bfst-pick"), work = q(".bfst-work"), file = q("input[type=file]"), trash = q(".bfst-trash"), post = q('[data-k="post"]');
    function on(k, fn) { q('[data-k="' + k + '"]').addEventListener("click", fn); }
    function asText() { if (!st.kind) { st.kind = "text"; media.className = "bfst-media is-text"; pick.hidden = true; } }
    function setDraw(v) { st.drawing = v; X.classList.toggle("is-drawing", v); q('[data-k="draw"]').setAttribute("aria-pressed", String(v)); q('[data-k="undo"]').hidden = !v; }
    function url(blob) { var u = URL.createObjectURL(blob); st.urls.push(u); return u; }

    /* a photo: the post composer's own preparation and upload, sent when the story is posted */
    function choosePhoto(f, job) {
      work.textContent = "Preparing your photo";
      return script("/scripts/bf-composer.js", function () { return window.BFComposer; }).then(function (C) { return C.preparePhoto(f); }).then(function (x) {
        if (job !== st.job) return;
        st.urls.push(x.preview); st.kind = "photo"; st.media = x; media.className = "bfst-media"; media.innerHTML = '<img alt="" src="' + esc(x.preview) + '">'; pick.hidden = true; work.textContent = "";
      });
    }
    /* a clip: the posts' own plan, shrinker, poster and two upload addresses (60 seconds, 15 MB) */
    function chooseVideo(f, job) {
      var V = null, L = null, info = null; st.ctl = typeof AbortController === "function" ? new AbortController() : null;
      var signal = st.ctl ? st.ctl.signal : null;
      function say(t, share) { if (job === st.job) work.textContent = t + (share == null ? "" : " " + Math.round(share * 100) + "%"); }
      var opts = { signal: signal, onStall: function () { say("Still working. Keep this screen open."); }, tap: function (start) { if (job !== st.job) return; var b = q('[data-k="start"]'); b.hidden = false; say("Tap Start to prepare your video."); b.onclick = function () { b.hidden = true; start(); }; } };
      function put2(u, blob, type, base, total) { return new Promise(function (ok, bad) { var x = new XMLHttpRequest(); st.xhr = x; x.open("PUT", u); x.setRequestHeader("Content-Type", type); x.upload.onprogress = function (e) { if (e.lengthComputable) say("Uploading", (base + e.loaded) / total); }; x.onload = function () { if (x.status >= 200 && x.status < 300) ok(); else bad(new Error("The video couldn't be uploaded. Try again.")); }; x.onerror = x.onabort = function () { bad(new Error("The video couldn't be uploaded. Try again.")); }; x.send(blob); }); }
      say("Reading your video");
      return Promise.all([script("/scripts/bf-video-shrink.js", function () { return window.BFVideoShrink; }), call("GET", "/api/posts/composer")]).then(function (r) {
        V = r[0]; L = r[1].ok && r[1].body.video; if (!L || !L.max_bytes) throw new Error(T.failed);
        return V.probe(f);
      }).then(function (i) { info = i; return V.codecOf(f); }).then(function (c) {
        info.brand = c.brand; info.codec = c.codec; info.sound = c.sound === true || c.sound === false ? c.sound : null; info.sound_codec = c.sound_codec || null; info.sound_bps = c.sound_bps || null;
        var plan = V.plan(info, L);
        if (plan.action === "too_long") throw new Error("A story video is at most 60 seconds.");
        if (plan.action === "as_is") return { blob: f, type: V.uploadType(info), width: info.width, height: info.height, duration_ms: info.duration_ms };
        if (plan.action !== "shrink") throw new Error("That video can't be read here. Try another.");
        say("Preparing your video", 0);
        return V.shrink(f, info, L, function (s) { say("Preparing your video", s); }, opts).then(function (one) {
          var two = one && one.path !== "as_is" && V.secondPass(info, L, one.blob.size, one.sound_bps);
          return two ? V.shrink(f, info, two.L, function (s) { say("Making it smaller", s); }, opts) : one;
        });
      }).then(function (out) {
        if (out.blob.size > L.max_bytes) throw new Error("That video is too large, even made smaller. Try a shorter one.");
        return V.poster(f, { signal: signal }).then(function (pic) { return call("POST", "/api/posts/video/upload-url", { mime: out.type, bytes: out.blob.size, duration_ms: out.duration_ms, width: out.width, height: out.height, poster_mime: pic.type, poster_bytes: pic.blob.size }).then(function (r) {
          if (job !== st.job) return;
          if (!r.ok) throw new Error(r.body.error || T.failed);
          var total = out.blob.size + pic.blob.size;
          return put2(r.body.clip.upload_url, out.blob, out.type, 0, total).then(function () { return put2(r.body.poster.upload_url, pic.blob, pic.type, out.blob.size, total); }).then(function () {
            if (job !== st.job) return;
            st.kind = "video"; st.media = { path: r.body.clip.path, poster_path: r.body.poster.path, duration_ms: out.duration_ms, width: out.width, height: out.height };
            media.className = "bfst-media"; media.innerHTML = '<video muted loop autoplay playsinline poster="' + esc(url(pic.blob)) + '" src="' + esc(url(out.blob)) + '"></video>'; pick.hidden = true; work.textContent = "";
          });
        }); });
      });
    }
    file.addEventListener("change", function () {
      var f = file.files && file.files[0], job = ++st.job; file.value = "";
      if (!f) return;
      if (st.ctl) st.ctl.abort();
      (/^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name || "") ? chooseVideo(f, job) : choosePhoto(f, job)).catch(function (e) { if (job === st.job) { work.textContent = (e && e.message) || T.failed; q('[data-k="start"]').hidden = true; } });
    });
    on("file", function () { file.click(); });
    on("text", function () { asText(); addText(); });
    on("close", me.close);

    /* drag anywhere; to the bin removes; a double tap on text turns its background on or off */
    function drag(it) {
      var d = null, el = it.el, last = 0;
      el.addEventListener("pointerdown", function (e) {
        if (st.drawing) return;
        e.stopPropagation(); st.els.forEach(function (x) { x.el.classList.remove("sel"); }); el.classList.add("sel");
        d = { k: X.getBoundingClientRect().width / W, x: it.l.x, y: it.l.y, sx: e.clientX, sy: e.clientY, moved: false };
        try { el.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ }
        trash.classList.add("on");
      });
      function near() { var a = trash.getBoundingClientRect(), b = el.getBoundingClientRect(); return b.bottom > a.top - 10 && Math.abs((b.left + b.right) / 2 - (a.left + a.right) / 2) < 90; }
      el.addEventListener("pointermove", function (e) {
        if (!d) return;
        var dx = (e.clientX - d.sx) / d.k, dy = (e.clientY - d.sy) / d.k; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        it.l.x = Math.min(W, Math.max(0, d.x + dx)); it.l.y = Math.min(H, Math.max(0, d.y + dy)); put(el, it.l.x, it.l.y); trash.classList.toggle("near", d.moved && near());
      });
      function up() {
        if (!d) return;
        var gone = d.moved && near(), tapped = !d.moved; d = null; trash.classList.remove("on", "near");
        if (gone) { st.els = st.els.filter(function (x) { return x !== it; }); el.remove(); return; }
        if (tapped && it.l.type === "text") { var now = Date.now(); if (now - last < 350) { it.l.bg = !it.l.bg; el.classList.toggle("bg", it.l.bg); last = 0; } else last = now; }
      }
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", function () { d = null; trash.classList.remove("on", "near"); });
      /* the keyboard: the arrows move it, Delete removes it */
      el.tabIndex = 0; el.setAttribute("role", "group"); el.setAttribute("aria-label", (it.l.type === "text" ? "Text: " + it.l.text : "Sticker") + ". Arrow keys move it, Delete removes it.");
      el.addEventListener("keydown", function (e) {
        var m = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
        if (m) { e.preventDefault(); it.l.x = Math.min(W, Math.max(0, it.l.x + m[0])); it.l.y = Math.min(H, Math.max(0, it.l.y + m[1])); put(el, it.l.x, it.l.y); }
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); st.els = st.els.filter(function (x) { return x !== it; }); el.remove(); me.root.focus(); }
      });
    }
    function add(l) { asText(); var it = { l: l, el: node(l, P.name) }; st.els.push(it); X.insertBefore(it.el, pick); drag(it); }
    function addText() {
      var s = me.openSheet("Text", '<textarea class="bfst-qin" maxlength="200" aria-label="Your text" placeholder="Your text"></textarea><button type="button" class="bfst-go">Done</button>');
      s.querySelector(".bfst-go").addEventListener("click", function () { var t = s.querySelector("textarea").value.replace(/\s+/g, " ").trim(); me.closeSheet(); if (t) add({ type: "text", x: 195, y: 330, text: t, bg: false }); });
    }
    on("aa", function () { setDraw(false); asText(); addText(); });

    /* the pen */
    on("draw", function () { asText(); setDraw(!st.drawing); });
    on("undo", function () { st.strokes.pop(); ink(pad, st.strokes); });
    [].forEach.call(X.querySelectorAll("[data-pen]"), function (b) { b.addEventListener("click", function () { st.pen = b.getAttribute("data-pen"); [].forEach.call(X.querySelectorAll("[data-pen]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); }); }); });
    var cur = null;
    function at(e) { var r = pad.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * W / r.width * 10) / 10, Math.round((e.clientY - r.top) * H / r.height * 10) / 10]; }
    pad.addEventListener("pointerdown", function (e) { if (!st.drawing) return; cur = { color: st.pen, points: [at(e)] }; st.strokes.push(cur); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } ink(pad, st.strokes); });
    pad.addEventListener("pointermove", function (e) { if (!cur || cur.points.length >= 4000) return; cur.points.push(at(e)); ink(pad, st.strokes); });
    ["pointerup", "pointercancel"].forEach(function (k) { pad.addEventListener(k, function () { cur = null; }); });

    /* the quote bubble */
    on("quote", function () {
      asText();
      var s = me.openSheet("Quote bubble", '<p class="bfst-small">Shows in a bubble just above your photo while your story is up. It never covers your ring.</p><div class="bfst-qprev"><div class="dot"' + (safe(P.pic) ? ' style="background-image:url(&quot;' + esc(P.pic) + '&quot;)"' : "") + '><div class="bfst-qb"></div></div></div>' +
        '<textarea class="bfst-qin" maxlength="' + QUOTE_MAX + '" aria-label="Your quote" placeholder="Say something short..."></textarea><div class="bfst-qn"><span></span> / ' + QUOTE_MAX + '</div><div class="bfst-two"><button type="button" class="bfst-opt">Remove</button><button type="button" class="bfst-go">Done</button></div>');
      var ta = s.querySelector("textarea"); ta.value = st.quote;
      function show() { s.querySelector(".bfst-qn span").textContent = String(ta.value.length); s.querySelector(".bfst-qb").textContent = ta.value || "Your quote"; }
      function set(v) { st.quote = v; q('[data-k="quote"]').setAttribute("aria-pressed", String(!!v)); me.closeSheet(); if (v) toast(T.quoteOn); }
      ta.addEventListener("input", show); show();
      s.querySelector(".bfst-go").addEventListener("click", function () { set(ta.value.trim()); }); s.querySelector(".bfst-opt").addEventListener("click", function () { set(""); });
    });

    /* stickers: each asks for what it needs, then goes on the canvas */
    var spots = 0;
    function sticker(kind, data) { add({ type: "sticker", sticker: kind, data: data || {}, x: 195, y: 430 + (spots++ % 4) * 95 }); }
    function ask(kind, title, fields, make, note) {
      var s = me.openSheet(title, (note ? '<p class="bfst-small">' + esc(note) + '</p>' : "") + fields.map(function (f) { return '<input class="bfst-fld" aria-label="' + esc(f[1]) + '" placeholder="' + esc(f[1]) + '" type="' + (f[2] || "text") + '" maxlength="' + (f[3] || 80) + '">'; }).join("") + '<p class="bfst-err" role="alert"></p><button type="button" class="bfst-go">Add</button>');
      s.querySelector(".bfst-go").addEventListener("click", function () {
        var v = {}; [].forEach.call(s.querySelectorAll("input"), function (n, i) { v[fields[i][0]] = n.value.trim(); });
        var d = make(v); if (typeof d === "string") { s.querySelector(".bfst-err").textContent = d; return; }
        me.closeSheet(); sticker(kind, d);
      });
    }
    var ASK = {
      product: function () {
        var s = me.openSheet("Product", '<div class="bfst-list"><p class="bfst-small">Reading your listings</p></div>');
        call("GET", "/api/marketplace/my-listings").then(function (r) {
          var list = ((r.body.listings || r.body.items || (Array.isArray(r.body) ? r.body : [])) || []).filter(function (l) { return l && l.id && (!l.status || l.status === "active"); }), box = s.querySelector(".bfst-list");
          box.innerHTML = list.length ? list.map(function (l, i) { return '<button type="button" class="bfst-opt" data-i="' + i + '"><span><b>' + esc(l.title) + '</b></span></button>'; }).join("") : '<p class="bfst-small">' + (r.ok ? "You have no active listings yet." : esc(r.body.error || T.failed)) + '</p>';
          [].forEach.call(box.querySelectorAll("[data-i]"), function (b) { b.addEventListener("click", function () { var l = list[Number(b.getAttribute("data-i"))]; me.closeSheet(); sticker("product", { listing_id: l.id, title: l.title }); }); });
        });
      },
      link: function () { ask("link", "Link", [["url", "https://", "url", 500]], function (v) { var u = /^[a-z]+:/i.test(v.url) ? v.url : "https://" + v.url; try { var p = new URL(u); if (p.protocol !== "https:" || p.hostname.indexOf(".") === -1) throw 0; return { url: p.href }; } catch (e) { return "Type a web address that starts with https."; } }); },
      tip: function () { access().then(function (a) { if (a && a.tier === "member") sticker("tip"); else { me.closeSheet(); if (window.bfAccess && window.bfAccess.showPanel) { me.close(); window.bfAccess.showPanel(); } else toast("BizCash tips are for members."); } }); },
      poll: function () { ask("poll", "Poll", [["question", "Your question"], ["a", "First answer", "text", 24], ["b", "Second answer", "text", 24]], function (v) { return v.question && v.a && v.b ? v : "A poll needs a question and two answers."; }); },
      question: function () { ask("question", "Question", [["prompt", "Ask me anything about..."]], function (v) { return v.prompt ? v : "Type your question."; }, "Answers come to you, not to other viewers."); },
      countdown: function () { ask("countdown", "Countdown", [["label", "What is coming", "text", 40], ["at", "When", "datetime-local"]], function (v) { var t = Date.parse(v.at); return !v.label ? "Say what is coming." : !(t > Date.now()) ? "Pick a time in the future." : { label: v.label, at: new Date(t).toISOString() }; }); },
      mention: function () { ask("mention", "Mention", [["username", "@handle", "text", 41]], function (v) { var h = v.username.replace(/^@/, "").toLowerCase(); return /^[a-z0-9_.-]{1,40}$/.test(h) ? { username: h } : "Type a member's handle."; }, "They are told you mentioned them."); },
      location: function () { ask("location", "Location", [["name", "A place's name", "text", 60]], function (v) { return v.name ? v : "Type the place's name."; }, "Only the name you type. BizForce never reads where you are."); },
      time: function () { sticker("time", { date: new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) }); }
    };
    on("stk", function () {
      setDraw(false); asText();
      var s = me.openSheet("Stickers", '<div class="bfst-grid">' + STK.map(function (k) { return '<button type="button" data-s="' + k[0] + '"' + (k[0] === "tip" ? ' class="g"' : "") + '>' + svg(k[0]) + k[1] + '</button>'; }).join("") + '</div>');
      [].forEach.call(s.querySelectorAll("[data-s]"), function (b) { b.addEventListener("click", function () { me.closeSheet(); ASK[b.getAttribute("data-s")](); }); });
    });

    /* who can see it; the inner circle is the member's own list */
    function setAud(k) { st.audience = k; q('[data-k="aud"] span').textContent = AUD.filter(function (a) { return a[0] === k; })[0][1]; }
    on("aud", function () {
      var s = me.openSheet("Who can see it", AUD.map(function (a) { return '<button type="button" class="bfst-opt" data-a="' + a[0] + '" aria-pressed="' + (st.audience === a[0]) + '"><span><b>' + a[1] + '</b><small>' + a[2] + '</small></span><span class="rd"></span></button>'; }).join("") + '<button type="button" class="bfst-go">Done</button>');
      [].forEach.call(s.querySelectorAll("[data-a]"), function (b) { b.addEventListener("click", function () { setAud(b.getAttribute("data-a")); [].forEach.call(s.querySelectorAll("[data-a]"), function (x) { x.setAttribute("aria-pressed", String(x === b)); }); if (st.audience === "inner") circle(); }); });
      s.querySelector(".bfst-go").addEventListener("click", me.closeSheet);
    });
    function circle() {
      var s = me.openSheet("Your inner circle", '<p class="bfst-small">Only the people you choose here can see an Inner circle story. They are not told.</p><div class="bfst-list"><p class="bfst-small">Reading your list</p></div><p class="bfst-err" role="alert"></p><button type="button" class="bfst-go" disabled>Done</button>');
      Promise.all([call("GET", "/api/stories/inner"), call("GET", "/api/follows/" + encodeURIComponent(P.id) + "/followers")]).then(function (r) {
        var box = s.querySelector(".bfst-list"), go = s.querySelector(".bfst-go");
        if (!r[0].ok) { box.innerHTML = ""; s.querySelector(".bfst-err").textContent = r[0].body.error || T.failed; return; }
        var chosen = {}, all = (r[0].body.inner || []).slice(); all.forEach(function (p) { chosen[p.id] = true; });
        ((r[1].ok && r[1].body.people) || []).forEach(function (p) { var id = p.user_id || p.id; if (id && !all.some(function (x) { return x.id === id; })) all.push({ id: id, name: p.name, avatar_url: p.avatar_url }); });
        box.innerHTML = all.length ? all.map(function (p, i) { return '<button type="button" class="bfst-opt" data-i="' + i + '" aria-pressed="' + !!chosen[p.id] + '">' + av(p) + '<span><b>' + esc(p.name || "A member") + '</b></span><span class="rd"></span></button>'; }).join("") : '<p class="bfst-small">People who follow you show here.</p>';
        [].forEach.call(box.querySelectorAll("[data-i]"), function (b) { b.addEventListener("click", function () { var p = all[Number(b.getAttribute("data-i"))]; chosen[p.id] = !chosen[p.id]; b.setAttribute("aria-pressed", String(!!chosen[p.id])); }); });
        go.disabled = false;
        go.addEventListener("click", function () { go.disabled = true; call("PUT", "/api/stories/inner", { ids: Object.keys(chosen).filter(function (k) { return chosen[k]; }) }).then(function (x) { if (x.ok) me.closeSheet(); else { go.disabled = false; s.querySelector(".bfst-err").textContent = x.body.error || T.failed; } }); });
      });
    }

    on("post", function () {
      if (st.busy) return;
      if (!st.kind) { toast(T.pick); return; }
      setDraw(false); st.els.forEach(function (x) { x.el.classList.remove("sel"); });
      st.busy = true; post.disabled = true;
      var body = { kind: st.kind, audience: st.audience, quote: st.quote || null, layers: st.strokes.map(function (s) { return { type: "draw", color: s.color, points: s.points }; }).concat(st.els.map(function (x) { return x.l; })) };
      var ready = st.kind === "photo" ? window.BFComposer.uploadPhoto(st.media.full, st.media.type).then(function (id) { body.media_id = id; }) : Promise.resolve(st.kind === "video" ? (body.video = st.media) : null);
      ready.then(function () { return call("POST", "/api/stories", body); }).then(function (r) {
        if (!r.ok) throw new Error(r.body.error || T.failed);
        me.close(); toast(r.body.held ? T.held : T.posted); load();
      }).catch(function (e) { st.busy = false; post.disabled = false; toast((e && e.message) || T.failed); });
    });
  }

  /* ── the viewer ── */
  function view(list) {
    var past = !!list, all = list || S.stories.slice();
    if (!all.length) return;
    var own = P.owner, idx = 0, raf = 0, t0 = 0, spent = 0, holds = {}, video = null, done = false;
    var me = openScreen("bfst-view", (own ? "Your story" : P.name + "'s story"), function () { window.cancelAnimationFrame(raf); if (video) { video.pause(); video.removeAttribute("src"); } if (!past) load(); });
    me.kind = "view";
    var X = me.stage;
    X.innerHTML = '<div class="bfst-canvas"></div><div class="bfst-bars" aria-hidden="true">' + all.map(function () { return "<i><b></b></i>"; }).join("") + '</div>' +
      '<div class="bfst-vtop">' + av({ id: P.id, avatar_url: P.pic, name: P.name }) + '<b>' + esc(P.name) + '</b><span class="age"></span><button type="button" class="bfst-ib" data-k="close" aria-label="Close">' + svg("x") + '</button></div>' +
      '<div class="bfst-tap bfst-tapL"></div><div class="bfst-tap bfst-tapR"></div><div class="bfst-pz">Paused</div>' +
      (past ? "" : own ? '<div class="bfst-own"><button type="button" data-k="seen">' + svg("eye") + '<span>Seen by</span></button><button type="button" data-k="add">' + svg("plus") + 'Add</button><button type="button" data-k="arch">' + svg("box") + 'Archive</button><button type="button" class="del" data-k="del" aria-label="Delete story">' + svg("bin") + '</button></div>'
        : '<div class="bfst-vbot"><input maxlength="500" aria-label="Reply to ' + esc(P.name) + '" placeholder="Reply to ' + esc(P.name) + '..."><button type="button" class="bfst-rb" data-k="heart" aria-label="React" aria-pressed="false">' + svg("heart") + '</button>' + (S.can_tip && P.handle ? '<button type="button" class="bfst-rb bfst-tipb" data-k="tip" aria-label="Tip BizCash">B</button>' : "") + '</div>');
    function q(s) { return X.querySelector(s); }
    function on(k, fn) { var b = q('[data-k="' + k + '"]'); if (b) b.addEventListener("click", fn); }
    function hold(k, v) { if (v) holds[k] = true; else delete holds[k]; var p = Object.keys(holds).length > 0; X.classList.toggle("is-paused", !!holds.finger); if (video) { if (p) video.pause(); else if (video.paused) { var r = video.play(); if (r && r.catch) r.catch(function () { /* the poster stays */ }); } } }
    function sheet(title, html) { hold("sheet", true); return me.openSheet(title, html, function () { hold("sheet", false); }); }
    function s0() { return all[idx]; }
    function show() {
      var s = s0(), c = q(".bfst-canvas"); spent = 0; t0 = 0; video = null;
      c.innerHTML = '<div class="bfst-media' + (s.kind === "text" ? " is-text" : "") + '"></div>';
      var m = c.firstChild;
      if (s.kind === "photo" && safe(s.media_url)) m.innerHTML = '<img alt="" src="' + esc(s.media_url) + '">';
      if (s.kind === "video" && safe(s.media_url)) {
        m.innerHTML = '<video playsinline preload="auto"' + (safe(s.poster_url) ? ' poster="' + esc(s.poster_url) + '"' : "") + ' src="' + esc(s.media_url) + '"></video>'; video = m.firstChild;
        var go = video.play(); if (go && go.catch) go.catch(function () { if (video) { video.muted = true; var g2 = video.play(); if (g2 && g2.catch) g2.catch(function () { video = null; }); } });
      }
      var pad = drawing(); c.appendChild(pad); ink(pad, (s.layers || []).filter(function (l) { return l.type === "draw"; }));
      (s.layers || []).forEach(function (l) { if (l.type !== "draw") c.appendChild(live(s, l)); });
      [].forEach.call(q(".bfst-bars").children, function (i, n) { i.firstChild.style.width = n < idx ? "100%" : "0"; });
      q(".age").textContent = age(s.created_at);
      var h = q('[data-k="heart"]'); if (h) { h.classList.toggle("on", !!s.hearted); h.setAttribute("aria-pressed", String(!!s.hearted)); }
      if (!past) { if (own) count(s); else call("POST", "/api/stories/" + s.id + "/view", { completed: false }); }
      window.cancelAnimationFrame(raf); raf = window.requestAnimationFrame(tick);
    }
    function tick(t) {
      if (screen !== me) return;
      if (t0 && !Object.keys(holds).length) spent += t - t0;
      t0 = t;
      var share = video && video.duration > 0 ? video.currentTime / video.duration : spent / STORY_MS, b = q(".bfst-bars").children[idx];
      if (b) b.firstChild.style.width = Math.min(100, share * 100) + "%";
      if (share >= 1 || (video && video.ended)) { next(); return; }
      raf = window.requestAnimationFrame(tick);
    }
    function finish(s) { if (!own && !past && !s.seen) { s.seen = true; call("POST", "/api/stories/" + s.id + "/view", { completed: true }).then(function () { if (done) load(); }); } }
    function next() { finish(s0()); if (idx < all.length - 1) { idx++; show(); } else { done = true; me.close(); } }
    function prev() { if (idx > 0) idx--; show(); }
    /* a sticker a viewer can use */
    function live(s, l) {
      var el = node(l, P.name), k = l.sticker, d = l.data || {};
      if (l.type !== "sticker" || past) return el;
      function can(label, fn) { el.classList.add("can"); el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", label); el.addEventListener("click", fn); el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } }); }
      if (k === "product" && /^\/listing\//.test(d.link || "")) can("View " + d.title, function () { location.href = d.link; });
      else if (k === "link" && safe(d.url)) can("Open " + d.label, function () { hold("away", true); window.open(d.url, "_blank", "noopener,noreferrer"); setTimeout(function () { hold("away", false); }, 400); });
      else if (k === "mention") can("Open @" + d.username, function () { location.href = "/profile.html?u=" + encodeURIComponent(d.username); });
      else if (k === "tip" && !own && S.can_tip && P.handle) can("Tip " + P.name, tip);
      else if (k === "question" && !own) can("Answer: " + d.prompt, function () {
        if ((s.answers || {})[l.id]) { toast("You already answered."); return; }
        var b = sheet(d.prompt, '<input class="bfst-fld" maxlength="200" aria-label="Your answer" placeholder="Your answer"><p class="bfst-err" role="alert"></p><button type="button" class="bfst-go">Send</button>');
        b.querySelector(".bfst-go").addEventListener("click", function () { var v = b.querySelector("input").value.trim(); if (!v) return; send(s, l, v).then(function (r) { if (r.ok) { s.answers = s.answers || {}; s.answers[l.id] = { text: v }; me.closeSheet(); toast("Sent to " + P.name); } else b.querySelector(".bfst-err").textContent = r.body.error || T.failed; }); });
      });
      else if (k === "poll" && !own) {
        el.classList.add("can");
        var row = el.querySelector(".bfst-pl"); row.innerHTML = ["a", "b"].map(function (c) { return '<button type="button" data-c="' + c + '" aria-pressed="' + (((s.answers || {})[l.id] || {}).choice === c) + '">' + esc(d[c]) + '</button>'; }).join("");
        [].forEach.call(row.children, function (b) { b.addEventListener("click", function () { if ((s.answers || {})[l.id]) { toast("You already answered."); return; } send(s, l, b.getAttribute("data-c")).then(function (r) { if (r.ok) { s.answers = s.answers || {}; s.answers[l.id] = { choice: b.getAttribute("data-c") }; b.setAttribute("aria-pressed", "true"); } else toast(r.body.error || T.failed); }); }); });
      }
      return el;
    }
    function send(s, l, v) { return call("POST", "/api/stories/" + s.id + "/answer", { sticker_id: l.id, answer: v }); }
    function tip() {
      var b = sheet("Tip " + P.name, '<div class="bfst-grid is-tips">' + TIPS.map(function (n) { return '<button type="button" data-tip="' + n + '">' + n + '</button>'; }).join("") + '</div><p class="bfst-small" style="margin-top:10px">BizCash, members only.</p><p class="bfst-err" role="alert"></p>'), busy = false;
      [].forEach.call(b.querySelectorAll("[data-tip]"), function (x) { x.addEventListener("click", function () {
        if (busy) return; busy = true; var n = Number(x.getAttribute("data-tip"));
        call("POST", "/api/wallet/support", { username: P.handle, amount: n, note: "Story tip" }).then(function (r) { busy = false; if (r.ok) { me.closeSheet(); toast("Tipped " + n + " BizCash"); } else b.querySelector(".bfst-err").textContent = r.body.error || T.failed; });
      }); });
    }

    /* tap right and left, hold to pause, swipe down to close */
    var timer = null, start = null;
    X.addEventListener("pointerdown", function (e) { if (me.sheet || (e.target.closest && e.target.closest("button,input,a,.can"))) return; start = { x: e.clientX, y: e.clientY, side: e.target.classList.contains("bfst-tapL") ? "l" : e.target.classList.contains("bfst-tapR") ? "r" : null, held: false }; var me2 = start; timer = setTimeout(function () { me2.held = true; hold("finger", true); }, HOLD_MS); });
    function release(e) {
      clearTimeout(timer); if (!start) return;
      var s = start, dy = e.clientY - s.y, dx = Math.abs(e.clientX - s.x); start = null; if (s.held) hold("finger", false);
      if (dy > SWIPE && dy > dx) { me.close(); return; }
      if (!s.held && dx < 12 && Math.abs(dy) < 12) { if (s.side === "l") prev(); else if (s.side === "r") next(); }
    }
    X.addEventListener("pointerup", release); me.root.addEventListener("pointercancel", function () { clearTimeout(timer); if (start && start.held) hold("finger", false); start = null; });
    me.root.addEventListener("click", function (e) { if (e.target === me.root) me.close(); });
    me.onKey = function (e) { if (e.key === "ArrowRight") { e.preventDefault(); next(); } else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); } };
    on("close", me.close);

    var input = q(".bfst-vbot input");
    if (input) {
      input.addEventListener("focus", function () { hold("reply", true); }); input.addEventListener("blur", function () { hold("reply", false); });
      input.addEventListener("keydown", function (e) {
        var t = input.value.trim(); if (e.key !== "Enter" || !t) return;
        e.preventDefault(); input.disabled = true;
        call("POST", "/api/messages", { receiver_id: P.id, content: "Replied to your story: " + t }).then(function (r) { input.disabled = false; if (r.ok) { input.value = ""; input.blur(); toast("Sent to " + P.name + "'s Inbox"); } else toast(r.body.error || T.failed); hold("reply", false); });
      });
    }
    on("heart", function () {
      var s = s0(), b = q('[data-k="heart"]'), v = !s.hearted; s.hearted = v; b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v));
      if (v) { var r = document.createElement("div"); r.className = "bfst-react"; r.innerHTML = '<svg viewBox="0 0 24 24" style="width:30px;height:30px;fill:#FF3B5C;stroke:none">' + IC.heart + '</svg>'; X.appendChild(r); setTimeout(function () { r.remove(); }, 1300); }
      call(v ? "POST" : "DELETE", "/api/stories/" + s.id + "/heart").then(function (x) { if (!x.ok) { s.hearted = !v; if (s0() === s) { b.classList.toggle("on", !v); b.setAttribute("aria-pressed", String(!v)); } } });
    });
    on("tip", tip);
    var seenOf = {};
    function count(s) { q('[data-k="seen"] span').textContent = "Seen by" + (seenOf[s.id] ? " " + seenOf[s.id].count : ""); call("GET", "/api/stories/" + s.id + "/seen").then(function (r) { if (!r.ok) return; seenOf[s.id] = r.body; if (screen === me && s0() === s) q('[data-k="seen"] span').textContent = "Seen by " + r.body.count; }); }
    on("seen", function () {
      var s = s0(), d = seenOf[s.id] || { count: 0, viewers: [], answers: [], polls: {} };
      var votes = (s.layers || []).filter(function (l) { return l.sticker === "poll"; }).map(function (l) { var p = (d.polls || {})[l.id] || { a: 0, b: 0 }; return '<div class="bfst-opt"><span><b>' + esc(l.data.question) + '</b><small>' + esc(l.data.a) + " " + p.a + ", " + esc(l.data.b) + " " + p.b + '</small></span></div>'; }).join("");
      function row(p, line) { return '<div class="bfst-opt">' + av(p) + '<span><b>' + esc(p.name) + '</b><small>' + esc(line) + '</small></span></div>'; }
      sheet("Seen by " + d.count, votes + (d.answers || []).map(function (a) { return row(a, a.text); }).join("") + (d.viewers || []).map(function (v) { return row(v, v.hearted ? "Viewed, sent a heart" : "Viewed"); }).join("") + (d.count ? "" : '<p class="bfst-small">' + T.empty + '</p>'));
    });
    on("add", function () { me.close(); compose(); });
    on("arch", function () { var s = s0(); call("POST", "/api/stories/" + s.id + "/archive").then(function (r) { toast(r.ok ? "Saved to your private archive" : r.body.error || T.failed); }); });
    on("del", function () {
      var s = s0(); hold("del", true);
      call("DELETE", "/api/stories/" + s.id).then(function (r) {
        hold("del", false); if (!r.ok) { toast(r.body.error || T.failed); return; }
        toast("Story deleted"); all = all.filter(function (x) { return x !== s; }); S.stories = all;
        if (!all.length) { me.close(); return; }
        q(".bfst-bars").lastChild.remove(); idx = Math.min(idx, all.length - 1); show();
      });
    });
    show();
  }
  /* the owner's private archive, from the profile menu */
  function archive() { call("GET", "/api/stories/archive").then(function (r) { var l = (r.ok && r.body.stories) || []; if (l.length) view(l.slice().reverse()); else toast(r.ok ? "Your story archive is empty." : r.body.error || T.failed); }); }

  window.BFStories = { canCompose: function () { return !!(P && P.owner && S.on); }, mount: mount, compose: compose, view: function () { view(); }, archive: archive, reload: load, on: function () { return S.on; }, STORY_MS: STORY_MS, PENS: PENS.slice() };
})();
