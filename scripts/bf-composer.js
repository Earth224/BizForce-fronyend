/* ══════════════════════════════════════════════════════════════════════════
   bf-composer.js — making a post (P2-3, Nov 20 2026; the backend's
   lib/posts.js and lib/postMedia.js).

   BFComposer.mount(el, opts) puts the composer in el (compose.html, the
   full-screen page a phone opens from the Create sheet). BFComposer.openModal()
   shows it in a modal over the page (a desktop's Create sheet). It has:
     the text        up to 2200 characters, with a live count
     photos          up to 4, each previewed with Remove. Before upload each is
                     made smaller here, with a canvas only: the long edge at most
                     1080 px, WebP at quality 0.8 (JPEG at 0.82 where the browser
                     cannot make WebP), and a 360 px thumbnail. Both go to
                     POST /api/posts/photos (the Media Library's rules, at most
                     600 KB each; a photo already in the library is reused).
     who sees it     Public or Followers
     Post            POST /api/posts; the content screen's refusal is shown
                     under the box, in its own words
   Video is not here: video posts are coming (P2-8).
   NAMED (Nov 21 2026, P3-1B, the owner's rules):
     what it is      Share (the default) or Need (asking for help); offer posts come with selling (members)
     a free account  a share post needs at least one photo: the note under the photos says so, and Post
                     says why instead of sending (the server refuses it too); a Need may be text
     a member        Show in Google (on by default) with an optional search title (70 characters) and
                     description (160), filled from the post's first words until edited; sent as
                     search_visible, seo_title and seo_description (public posts only)
   After posting, opts.onDone(post) runs; by default the page goes to Home.
   Nothing is kept on the device.
   NAMED (Nov 23 2026, P3-3, the owner's board "New post: Share, Offer or Need"):
     what it is      three tiles: Share, Offer (members; a free account's tile opens the members panel) and Need
     the category    required, from the one list (GET /api/categories); a Need adds Where and When; an Offer names
                     one of the member's own active listings or services; Post moves to the header
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFComposer) return;

  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var BODY_MAX = 2200, PHOTOS_MAX = 4, LONG_EDGE = 1080, THUMB_EDGE = 360, WEBP_Q = 0.8, JPEG_Q = 0.82, PHOTO_MAX_BYTES = 600 * 1024;
  var BREAKPOINT = "(max-width: 760px)";
  // NAMED (Nov 21 2026, P3-1B)
  var SEO_TITLE_MAX = 70, SEO_DESCRIPTION_MAX = 160;
  var FREE_PHOTO_NOTE = "A free account's share post needs at least one photo. Text-only posts are for members; a Need can be text.";
  function firstWords(t, n) { var a = Array.from(String(t || "").replace(/\s+/g, " ").trim()); return a.length > n ? a.slice(0, n - 3).join("").trim() + "..." : a.join(""); }

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function chars(s) { return Array.from(String(s)).length; }
  function whenAccess(cb) {   // NAMED (Nov 21 2026, P3-1B): scripts/bf-access.js ready, now or once it loads
    if (window.bfAccess && window.bfAccess.ready) { window.bfAccess.ready.then(cb); return; }
    document.addEventListener("bf-access", function (e) { cb(e.detail); }, { once: true });
  }

  /* NAMED (Nov 23 2026, P3-3): the owner's board "New post: Share, Offer or Need", figure for figure (backend
     scripts/designSpec.js COMPOSER; checkDesignFidelity holds these rules to it). Every tap target is 44 px or more: the
     board's 40 px chips and Post pill and 38 px segment pills are drawn inside 44 px labels and buttons. */
  var CSS = [
    ".bfc-form{display:flex;flex-direction:column;gap:16px;color:#e6eaf5;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".bfc-form [hidden]{display:none!important}",
    ".bfc-sec{display:flex;flex-direction:column;gap:8px;min-width:0}",
    ".bfc-lab{display:block;margin:0;font-size:13px;line-height:16px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#a9b3cc}",
    ".bfc-sr{position:absolute;left:0;top:0;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}",
    /* NAMED (Nov 30 2026, CB4): BEFORE the three 64 px tiles (.bfc-tiles, .bfc-tile). AFTER the boards' chips (.bfc-ichips, below) */
    ".bfc-sr:focus-visible+.bfc-face{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfc-mtag{position:absolute;top:-8px;right:8px;padding:1px 6px;border-radius:999px;background:#070b18;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.4);",
    "color:var(--bf-accent-a, #22d3ee);font-size:10px;line-height:14px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}",
    /* the box */
    ".bfc-text{display:block;box-sizing:border-box;width:100%;height:108px;min-height:108px;padding:12px 13px;border-radius:12px;border:1px solid #2b3a6b;background:#0b1022;color:#e6eaf5;",
    "font:16px/20px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;resize:vertical}",
    ".bfc-text::placeholder,.bfc-in::placeholder{color:#757575}",
    ".bfc-text:focus,.bfc-in:focus{outline:2px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.6);outline-offset:1px}",
    ".bfc-count{align-self:flex-end;font-size:13px;line-height:16px;color:#a9b3cc}",
    ".bfc-count.is-over{color:#fca5a5;font-weight:700}",
    ".bfc-offer{display:flex;flex-direction:column;gap:8px}",
    ".bfc-in{display:block;box-sizing:border-box;width:100%;height:44px;padding:0 13px;border-radius:12px;border:1px solid #2b3a6b;background:#0b1022;color:#e6eaf5;",
    "font:16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    /* the category chips: one row that swipes */
    ".bfc-chips{display:flex;gap:8px;margin-top:-3px;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}",
    ".bfc-chip{position:relative;flex:none;display:flex;align-items:center;height:44px;cursor:pointer}",
    ".bfc-chip .bfc-face{display:flex;align-items:center;height:40px;box-sizing:border-box;padding:0 15px;border-radius:20px;border:1px solid #2b3a6b;background:#0e1428;",
    "color:#c9d1e6;font-size:14px;white-space:nowrap}",
    ".bfc-chip input:checked+.bfc-face{background:#0f2a3a;border-color:var(--bf-accent-a, #22d3ee);color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-sub{margin:0;font-size:13px;line-height:16px;color:#a9b3cc}",
    ".bfc-sub a{color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-again{min-height:44px;padding:0 14px;margin-left:4px;border-radius:12px;border:1px solid #2b3a6b;background:#0e1428;color:#e6eaf5;font:700 14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    /* Where and When (a Need) */
    ".bfc-need{flex-direction:row;align-items:flex-start;gap:11px}",
    ".bfc-where{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}",
    ".bfc-when{flex:none;display:flex;flex-direction:column;gap:8px}",
    /* the segments (When; Public or Followers): 44 px labels, the board's 38 px pills inside */
    ".bfc-seg{display:flex;box-sizing:border-box;height:44px;padding:0 3px;border-radius:12px;background:#0e1428;box-shadow:inset 0 0 0 1px #1e2848}",
    ".bfc-opt{position:relative;display:flex;align-items:stretch;min-width:44px;padding:3px 0;box-sizing:border-box;cursor:pointer}",
    ".bfc-opt .bfc-face{display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;padding:0 8px;border-radius:9px;color:#a9b3cc;font-size:15px;white-space:nowrap}",
    ".bfc-when .bfc-opt input:checked+.bfc-face{background:var(--bf-accent-a, #22d3ee);color:#070b18;font-weight:700}",
    ".bfc-aud .bfc-opt{flex:1}",
    ".bfc-aud .bfc-opt .bfc-face{font-size:16px}",
    ".bfc-aud .bfc-opt input:checked+.bfc-face{background:#1a2244;color:#e6eaf5;font-weight:800}",
    /* the photos: four slots, the next free one adds */
    ".bfc-photos{display:grid;grid-template-columns:repeat(4,minmax(0,78px));gap:8px;margin:0;padding:0;list-style:none}",
    ".bfc-slot,.bfc-ph{position:relative;aspect-ratio:1/1;box-sizing:border-box;border-radius:10px;overflow:hidden}",
    ".bfc-slot{border:1.5px dashed #2b3a6b;background:#0b1022}",
    ".bfc-ph{background:#0b1022}",
    ".bfc-ph img{display:block;width:100%;height:100%;object-fit:cover}",
    ".bfc-add{display:flex;width:100%;height:100%;align-items:center;justify-content:center;color:#a9b3cc;cursor:pointer}",
    ".bfc-add:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:-3px}",
    ".bfc-rm{position:absolute;top:4px;right:4px;min-width:44px;min-height:32px;padding:0 8px;border-radius:16px;border:0;background:rgba(0,0,0,.7);color:#fff;font:700 .75rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    /* the Need box */
    ".bfc-info{display:flex;align-items:center;gap:14px;box-sizing:border-box;min-height:62px;margin:0;padding:12px 16px 12px 15px;border-radius:14px;border:1px solid #1e2848;background:#0e1428;",
    "color:#c9d1e6;font-size:15px;line-height:18.5px}",
    ".bfc-info-i{flex:none;display:flex;color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-err{margin:0;padding:10px 12px;border-radius:12px;background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.35);color:#fca5a5;font-size:.9rem;line-height:1.45}",
    ".bfc-err:empty{display:none}",
    ".bfc-status{margin:0;font-size:.88rem;color:#a9b3cc}",
    ".bfc-status:empty{display:none}",
    /* Post: 44 px to tap, the board's 40 px pill */
    ".bfc-post{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0;border:0;background:none;cursor:pointer}",
    ".bfc-form>.bfc-post{align-self:flex-end}",
    ".bfc-pill{display:inline-flex;align-items:center;height:40px;padding:0 18px;border-radius:20px;background:linear-gradient(90deg,var(--bf-accent-a, #22d3ee),var(--bf-accent-b, #8b5cf6));",
    "color:#070b18;font:800 16px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".bfc-post[disabled]{cursor:default}",
    ".bfc-post[disabled] .bfc-pill{opacity:.55}",
    ".bfc-post:focus-visible{outline:none}",
    ".bfc-post:focus-visible .bfc-pill{outline:2px solid #fff;outline-offset:2px}",
    "#bfc-modal-backdrop{position:fixed;inset:0;z-index:2147483100;background:rgba(2,4,12,.65)}",
    "#bfc-modal{position:fixed;z-index:2147483101;left:50%;top:50%;transform:translate(-50%,-50%);width:min(600px,calc(100vw - 32px));max-height:calc(100vh - 48px);overflow-y:auto;",
    "box-sizing:border-box;padding:20px;border-radius:20px;background:#0b1022;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.22);box-shadow:0 24px 60px rgba(0,0,0,.55)}",
    "#bfc-modal[hidden],#bfc-modal-backdrop[hidden]{display:none}",
    ".bfc-head{display:flex;align-items:center;gap:12px;margin-bottom:12px}",
    ".bfc-head h2{flex:1;margin:0;font-size:1.2rem;font-weight:800;color:#f4f7ff}",
    /* NAMED (Nov 21 2026, P3-1B): the free photo note and the member's Show in Google box */
    ".bfc-note{margin:0;padding:10px 12px;border-radius:12px;background:rgba(var(--bf-accent-a-rgb, 34,211,238),.08);border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.3);color:#c4cbe0;font-size:.88rem;line-height:1.45}",
    ".bfc-seo{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:rgba(18,26,54,.5)}",
    ".bfc-seo .bfc-check{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-weight:700;cursor:pointer}",
    ".bfc-seo .bfc-check input{width:20px;height:20px;accent-color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-seo label.bfc-fl{font-size:.82rem;font-weight:700;color:#c4cbe0}",
    ".bfc-seo input[type=text],.bfc-seo textarea{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:#070b18;color:#e8e8ff;font:15px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".bfc-seo textarea{min-height:72px;resize:vertical}",
    ".bfc-seo .bfc-sub{font-size:.78rem;color:#8e98c2}",
    ".bfc-x{width:44px;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#e8e8ff;cursor:pointer;display:flex;align-items:center;justify-content:center}",
    /* NAMED (Nov 30 2026, CB4, the owner's boards CB4Offer, CB4OfferExisting, CB4OfferNoPayout, CB4Posted): the chips (36 px drawn
       inside 44 px labels), THE LISTING card, the price rows, the member's listing cards and the posted sheet. Text a member types
       is 16 px (the site's rule; the board draws 15). */
    ".bfc-ichips{display:flex;flex-wrap:wrap;gap:0 8px}",
    ".bfc-ichip{position:relative;flex:none;display:flex;align-items:center;min-height:44px;cursor:pointer}",
    ".bfc-ichip .bfc-face{display:flex;align-items:center;height:36px;box-sizing:border-box;padding:0 14px;border-radius:18px;border:1px solid #2b3a6b;background:rgba(14,20,40,.8);",
    "color:#c9d1e6;font-size:13.5px;font-weight:500;white-space:nowrap}",
    ".bfc-ichip input:checked+.bfc-face{background:#0f2a3a;border-color:var(--bf-accent-a, #22d3ee);color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-ichip .bfc-mtag{top:-4px;right:-4px}",
    ".bfc-form.is-offer{gap:11px}",
    ".bfc-form.is-offer .bfc-ichips{margin:-4px 0}",
    ".bfc-form.is-offer #bfcTextL,.bfc-form.is-offer .bfc-count{display:none}",
    ".bfc-form.is-offer .bfc-text{height:48px;min-height:48px;padding:13px 12px;resize:none}",
    ".bfc-form.is-mine .bfc-text{height:80px;min-height:80px}",
    ".bfc-form.is-mine #bfcTextSec{order:3}",
    ".bfc-form.is-mine #bfcMine{order:2}",
    ".bfc-form.is-mine #bfcIntent{order:0}",
    ".bfc-form.is-mine #bfcModes{order:1}",
    ".bfc-form.is-mine>*{order:4}",
    ".bfc-lcard{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:16px;border:1px solid #1b2547;background:#0b1022}",
    ".bfc-llab{display:block;font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#8e9bbf}",
    ".bfc-fld{display:flex;align-items:center;box-sizing:border-box;width:100%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid #2b3a6b;background:#0b1022;color:#e6eaf5;",
    "font:16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    "input.bfc-fld::placeholder,textarea.bfc-fld::placeholder,.bfc-fld input::placeholder{color:#757575}",
    ".bfc-ldesc{display:block;height:44px;min-height:44px;padding:11px 12px;resize:vertical}",   // the board: one line tall, the member can drag it taller
    ".bfc-fld input{flex:1;min-width:0;height:42px;padding:0;border:0;background:none;color:#e6eaf5;font:16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;outline:none}",
    ".bfc-fld:focus-within,input.bfc-fld:focus,textarea.bfc-fld:focus{outline:2px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.6);outline-offset:1px}",
    ".bfc-stock{width:130px;gap:8px;color:#a9b3cc}",
    ".bfc-stock input{text-align:left}",   // the board: "Stock 3"
    ".bfc-lphotos{display:flex;flex-wrap:wrap;align-items:center;gap:8px}",
    ".bfc-lph{position:relative;width:56px;height:56px;border-radius:10px;overflow:hidden;background:#141b36}",
    ".bfc-lph img{display:block;width:100%;height:100%;object-fit:cover}",
    ".bfc-lrm{position:absolute;top:0;right:0;width:44px;height:44px;padding:4px;border:0;background:none;color:#fff;display:flex;align-items:flex-start;justify-content:flex-end;cursor:pointer}",
    ".bfc-lrm svg{padding:2px;border-radius:9px;background:rgba(0,0,0,.7)}",
    ".bfc-ladd{display:flex;align-items:center;justify-content:center;width:56px;height:56px;box-sizing:border-box;border-radius:10px;border:1.5px dashed #2b3a6b;color:#a9b3cc;font-size:22px;cursor:pointer}",
    ".bfc-ladd:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfc-digital{display:flex;align-items:center;gap:10px;flex-wrap:wrap}",
    ".bfc-gbtn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #2b3a6b;color:#e6eaf5;font-size:14px;font-weight:600;cursor:pointer}",
    ".bfc-paylab{margin-top:2px}",
    ".bfc-pay{display:flex;flex-direction:column;gap:8px}",
    ".bfc-prow{display:flex;align-items:center;justify-content:space-between;gap:10px}",
    ".bfc-prow.is-off{opacity:.5}",
    ".bfc-pname{display:flex;align-items:center;gap:10px;min-height:44px;font-size:16px;font-weight:400;color:#e6eaf5}",
    ".bfc-dotwrap{position:relative;display:flex}",
    ".bfc-dot{display:flex;align-items:center;justify-content:center;flex:none;width:22px;height:22px;border-radius:5px;background:#1b2547;color:transparent}",
    ".bfc-dot.is-on,.bfc-dotwrap input:checked+.bfc-dot{background:var(--bf-accent-a, #22d3ee);color:#070b18}",
    ".bfc-dotwrap input:focus-visible+.bfc-dot{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfc-pbox{width:140px;min-height:38px;height:38px;gap:4px;padding:0 10px;font-size:16px}",
    ".bfc-pbox input{height:36px;text-align:left}",
    ".bfc-hbox{width:170px}",   // NAMED (Nov 30 2026, CB4): the board draws 140 px; at 140 its two parts are 31 px wide, under the 44 px tap rule
    ".bfc-unit{flex:none;color:#a9b3cc;font-size:14px}",
    ".bfc-fee{font-size:12px}",
    ".bfc-connect{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:12px;border:1px solid #3b3486;background:rgba(59,52,134,.15)}",
    ".bfc-connect p{margin:0;font-size:12.5px;line-height:1.4;color:#e6eaf5}",
    ".bfc-connect a{align-self:flex-start;color:var(--bf-accent-a, #22d3ee);font-size:14px;font-weight:700}",
    // NAMED (Nov 30 2026, CB4): BEFORE cyan like the board's link. AFTER plain words while there is no payout page to go to (connect_url null), so nothing looks tappable that is not
    ".bfc-connect-go{align-self:flex-start;color:#c9d1e6;font-size:14px;font-weight:700}",
    ".bfc-ship{gap:0 8px}",
    ".bfc-ship .bfc-face{height:30px;border-radius:15px;padding:0 12px;font-size:13px}",
    ".bfc-form.is-offer .bfc-chips{flex-wrap:wrap;overflow:visible;gap:0 8px}",
    ".bfc-form.is-offer .bfc-chip .bfc-face{height:36px;border-radius:18px;padding:0 14px;font-size:13.5px}",
    ".bfc-form.is-offer #bfcCatL{font-size:11px;font-weight:600;letter-spacing:1.6px;color:#8e9bbf}",
    ".bfc-step{font-size:12.5px;line-height:1.4}",
    ".bfc-mine{display:flex;flex-direction:column;gap:8px}",
    ".bfc-mcard{position:relative;display:flex;align-items:center;gap:12px;padding:10px;border-radius:14px;border:1px solid #1b2547;background:#0b1022;cursor:pointer}",
    ".bfc-mcard:has(input:checked){border-color:var(--bf-accent-a, #22d3ee)}",
    ".bfc-mcard:has(input:focus-visible){outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfc-mphoto{flex:none;display:block;width:52px;height:52px;border-radius:10px;object-fit:cover;background:#141b36}",
    ".bfc-mtext{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}",
    ".bfc-mtext b{font-size:15px;font-weight:700;color:#e6eaf5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".bfc-mtext span{font-size:12.5px;color:#a9b3cc}",
    ".bfc-mcheck{flex:none;display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:11px;background:var(--bf-accent-a, #22d3ee);color:#070b18;visibility:hidden}",
    ".bfc-mcard:has(input:checked) .bfc-mcheck{visibility:visible}",
    /* the posted sheet */
    ".bfc-posted-dim{position:fixed;inset:0;z-index:2147483200;background:rgba(2,4,12,.65)}",
    ".bfc-posted{position:fixed;z-index:2147483201;left:0;right:0;bottom:0;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;padding:10px 16px calc(16px + env(safe-area-inset-bottom, 0px));",
    "border-radius:22px 22px 0 0;border-top:1px solid #2b3a6b;background:#0d1328;color:#e6eaf5;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".bfc-posted.is-inline{position:static;padding:0;border:0;border-radius:0;background:none}",
    ".bfc-posted.is-inline .bfc-grab{display:none}",
    ".bfc-grab{align-self:center;width:40px;height:5px;border-radius:3px;background:#2b3a6b}",
    ".bfc-ph-h{margin:0;font-size:18px;font-weight:700;outline:none}",
    ".bfc-ph-item{display:flex;align-items:center;gap:12px}",
    ".bfc-ph-photo{flex:none;display:block;width:56px;height:56px;border-radius:10px;object-fit:cover;background:#141b36}",
    ".bfc-ph-text{min-width:0;display:flex;flex-direction:column;gap:3px}",
    ".bfc-ph-text b{font-size:15px}",
    ".bfc-ph-text span{font-size:12.5px;color:#a9b3cc}",
    ".bfc-ph-card{margin:0;padding:12px 14px;border-radius:14px;border:1px solid #1b2547;background:#0b1022;font-size:13.5px;line-height:1.45;color:#c9d1e6}",
    ".bfc-ph-btns{display:flex;gap:10px}",
    ".bfc-ph-g,.bfc-ph-p{flex:1;display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;font-size:14.5px;font-weight:700;text-decoration:none}",
    ".bfc-ph-g{border:1px solid #2b3a6b;color:#e6eaf5}",
    ".bfc-ph-p{border-radius:14px;background:linear-gradient(90deg,var(--bf-accent-a, #22d3ee),var(--bf-accent-b, #8b5cf6));color:#070b18}",
    // NAMED (Nov 30 2026, CB4B, the owner's decision on the CB4 board comparison): on a phone, the boards' own measures.
    // BEFORE the chips 36 px, the add-photo tile 56 px (radius 10), Ships / Local pickup 30 px (radius 15, 13 px, padded 12),
    // View post 14.5 px 700. AFTER every composer chip 38 px (Share / Offer / Need, the two modes, the kinds, and the category
    // chips in an Offer), the add tile 58 px radius 12, Ships / Local pickup 32 px radius 18 (13.5 px, padded 14 as drawn),
    // View post 15 px 800. The desktop keeps its measures (the rules sit in this phone block only).
    "@media (max-width: 760px){",
    ".bfc-ichip .bfc-face,.bfc-form.is-offer .bfc-chip .bfc-face{height:38px}",
    ".bfc-ladd{width:58px;height:58px;border-radius:12px}",
    ".bfc-ship .bfc-face{height:32px;border-radius:18px;padding:0 14px;font-size:13.5px}",
    ".bfc-ph-p{font-size:15px;font-weight:800}",
    "}"
  ].join("");
  function addStyle() {
    if (document.getElementById("bf-composer-style")) return;
    var st = document.createElement("style");
    st.id = "bf-composer-style";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ── the canvas resize ── */
  var webpOk = null;
  function canWebp() {
    if (webpOk === null) { try { var c = document.createElement("canvas"); c.width = c.height = 1; webpOk = c.toDataURL("image/webp").indexOf("data:image/webp") === 0; } catch (e) { webpOk = false; } }
    return webpOk;
  }
  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ img: img, url: url }); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file isn't a picture this browser can open.")); };
      img.src = url;
    });
  }
  function drawTo(img, edge, type, quality) {
    var w = img.naturalWidth, h = img.naturalHeight;
    var scale = Math.min(1, edge / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    var g = c.getContext("2d");
    g.drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { if (b) resolve(b); else reject(new Error("The photo couldn't be prepared.")); }, type, quality);
    });
  }
  function prepare(file) {
    var type = canWebp() ? "image/webp" : "image/jpeg", q = type === "image/webp" ? WEBP_Q : JPEG_Q;
    return loadImage(file).then(function (x) {
      return Promise.all([drawTo(x.img, LONG_EDGE, type, q), drawTo(x.img, THUMB_EDGE, type, q)]).then(function (b) {
        return { full: b[0], thumb: b[1], preview: x.url, type: type };
      });
    });
  }
  function upload(blob, type) {
    var fd = new FormData();
    fd.append("file", blob, "photo." + (type === "image/webp" ? "webp" : "jpg"));
    return window.fetch(api() + "/api/posts/photos", { method: "POST", headers: { "Authorization": "Bearer " + token() }, body: fd })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.item) throw new Error(d.error || "A photo couldn't be uploaded. Try again.");
        return d.item.id;
      }); });
  }

  /* ── the form ── */
  /* NAMED (Nov 23 2026, P3-3, the owner's board "New post: Share, Offer or Need"): BEFORE the box, Add photos and Video, then
     "What is it" (Share or Need) and Who sees it, with Post at the foot. AFTER, top to bottom, as the board draws it:
       WHAT IS THIS POST?   three tiles, Share "Show your work", Offer "Sell or book", Need "Ask for help"; the chosen one cyan.
                            A free account's Offer tile carries the Members tag and opens the members panel (bf-access.js
                            MEMBER_ACTIONS [data-members-only]); offers are members only.
       the box's label      follows the intent: Share keeps "What do you want to say?", Need "What do you need?" with the
                            board's example, Offer "What are you offering?" with a required picker of the member's own active
                            listings and services (GET /api/posts/composer). 2200 characters, the count under it.
       CATEGORY             the one list (GET /api/categories, the categories table), chips in a row that swipes sideways;
                            required. An Offer takes its listing's category until another chip is chosen.
       WHERE and WHEN       a Need only: the place (prefilled from the profile's place, 80 characters) and Today, Week or Any.
       PHOTOS (UP TO 4)     four slots, the next free one adds; the same canvas rules as before. Video is not offered (P2-8).
       the Need box         a public Need only: "Members who offer this nearby will be told about your post." (true:
                            lib/needAlerts.js tells them in the app; a followers-only Need tells no one, so it is not shown).
       Public / Followers   then a member's Show in Google box, as before.
     Post sits in the header (opts.postSlot: compose.html's header, the modal's head), 44 px to tap with the board's 40 px pill. */
  var NEED_PLACE_MAX = 80;
  var INTENTS = [["share", "Share", "Show your work"], ["offer", "Offer", "Sell or book"], ["need", "Need", "Ask for help"]];
  var TEXT_LABEL = { share: "What do you want to say?", offer: "What are you offering?", need: "What do you need?" };
  var TEXT_HINT = { share: "Write a post", offer: "Say what it is, the price and how to book.", need: "Example: Looking for a tattoo artist for a forearm piece, black and grey, this month." };
  var WHENS = [["today", "Today"], ["week", "Week"], ["any", "Any"]];
  var CAT_NOTE = "The same list as the Market. Swipe for more.";
  var NEED_BOX = "Members who offer this nearby will be told about your post.";
  var MSG = {
    category: "Choose a category.",
    categoriesDown: "The categories couldn't load. Check your connection and try again.",
    listing: "Choose the listing or service this post offers.",
    noListings: "You have no active listings or services yet. Add one in the Market, then offer it here.",
    place: "Where is at most " + NEED_PLACE_MAX + " characters."
  };
  var TARGET_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>';
  var forms = 0;
  function getJson(path) {
    return window.fetch(api() + path, { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || "error"); return d; }); });
  }
  function radios(name, items, cls, checked) {
    return items.map(function (it) {
      return '<label class="' + cls + '" data-v="' + esc(it[0]) + '"><input type="radio" class="bfc-sr" name="' + name + '" value="' + esc(it[0]) + '"' + (it[0] === checked ? " checked" : "") + '>' +
        '<span class="bfc-face">' + (it[2] !== undefined ? '<b>' + esc(it[1]) + '</b><small>' + esc(it[2]) + '</small>' : esc(it[1])) + '</span></label>';
    }).join("");
  }

  /* NAMED (Nov 30 2026, CB4, the owner's boards CB4Offer, CB4OfferExisting, CB4OfferNoPayout and CB4Posted). WHAT CHANGED:
       the intent         BEFORE three 64 px tiles under "What is this post?". AFTER the boards' three chips, Share / Offer / Need,
                          the same radios (bfcIntent), in every state; a free account's Offer chip carries the Members tag and
                          opens the members panel, as the tile did.
       an Offer           BEFORE a picker of the member's active listings and the 108 px box. AFTER two chips, "New listing" (the
                          default) and "One of my listings" (bfcMode):
         New listing      "Say something about it (optional)" (48 px), then THE LISTING card: Product / Service / Digital, the
                          title, the description, up to 12 photos (the Market's own upload path: /api/bfp/upload-url, the signed
                          PUT, /api/bfp/upload-check; for Digital also /api/marketplace/upload-digital), Stock (blank is no limit,
                          0 to 9999), HOW BUYERS CAN PAY (PICK ANY) and Ships / Local pickup (not for Service or Digital); then
                          the category chips and "Posting puts the listing in the Market and this Offer in the feed, in one
                          step." Post sends both to POST /api/marketplace/offer, and the posted sheet (CB4Posted) says "You are
                          live", or "Waiting for review" when the content filter holds both.
         One of my lists  the member's own active listings as cards (photo, title, its prices, stock left), the chosen one with a
                          check, then the line (80 px). Post makes the Offer for that listing (POST /api/posts, listing_id), in
                          the listing's own category.
       the price rows     BizCash only while the server's switch is off (GET /api/posts/composer market.dollars): one row, its
                          check drawn, not a control. Switched on (a later stage), Dollars and Hybrid ("$ X + Y BFC") show as
                          well: real checkboxes for a seller with a connected payout account, greyed with the connect card for
                          one without (CB4OfferNoPayout).
     An empty line is sent as the listing's title (a post needs words). Share and Need are as before below the chips. */
  var OFFER_LINE = "Say something about it (optional)";
  var OFFER_STEP = "Posting puts the listing in the Market and this Offer in the feed, in one step.";
  var KINDS = [["product", "Product"], ["service", "Service"], ["digital", "Digital"]];
  var MODES = [["new", "New listing"], ["mine", "One of my listings"]];
  var LISTING_PHOTOS_MAX = 12, STOCK_MAX = 9999;
  var PAY = { label: "How buyers can pay (pick any)", fee: "Dollars go straight to your connected payout account. BizForce takes no fee.",
    connect: "To take Dollars or Hybrid, connect a payout account once (about 5 minutes). BizCash works without it.", connectGo: "Connect payout account" };
  var POSTED = { live: "You are live", liveText: "Your listing is in the Market, and your Offer is in the feed.",
    review: "Waiting for review", reviewText: "Your listing and your Offer go live together once they are approved.", listing: "View listing", post: "View post" };
  var OMSG = {
    title: "Give the listing a title.",
    bfc: "Set a BizCash (BFC) price above 0.",
    pay: "Choose at least one way buyers can pay, with its price.",
    usd: "Write the dollar price, like 40.00.",
    hybrid: "Hybrid needs both a dollar part and a BizCash part above 0.",
    stock: "Stock is a whole number from 0 to 9999, or empty for no limit.",
    file: "Choose the digital file buyers get.",
    photosMany: "A listing has at most " + LISTING_PHOTOS_MAX + " photos. The first ones were added.",
    mine: "Choose the listing this Offer is for.",
    noMine: "You have no active listings yet. Choose New listing to make one here."
  };
  var CHECK_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function bfcText(n) { return Number(n) + " BFC"; }
  function usdText(cents) { var c = Math.round(Number(cents) || 0); return "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100)); }
  // "120 BFC", "120 BFC or $40", "120 BFC, $40 or $25 + 50 BFC"
  function pricesText(p) {
    var parts = [];
    if (Number(p.price_bfc) > 0) parts.push(bfcText(p.price_bfc));
    if (Number(p.price_usd) > 0) parts.push(usdText(p.price_usd));
    if (p.hybrid && Number(p.hybrid.usd_cents) > 0 && Number(p.hybrid.bfc) > 0) parts.push(usdText(p.hybrid.usd_cents) + " + " + bfcText(p.hybrid.bfc));
    return parts.length > 1 ? parts.slice(0, -1).join(", ") + " or " + parts[parts.length - 1] : (parts[0] || "");
  }
  function centsOf(raw) {
    var t = String(raw || "").replace(/[$,\s]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    var c = Math.round(Number(t) * 100);
    return c > 0 ? c : null;
  }

  function mount(el, opts) {
    if (!el) return null;
    opts = opts || {};
    addStyle();
    var photos = [];   // { file, prepared?, preview }
    var lphotos = [];  // NAMED (Nov 30 2026, CB4): the listing's photos, { url, type, name } once uploaded, or { uploading: true, preview }
    var formId = "bfcForm" + (forms++ ? forms : "");
    var startIntent = opts.intent === "offer" || opts.intent === "need" ? opts.intent : "share";
    el.innerHTML = '<form class="bfc-form" id="' + formId + '" novalidate>' +
      '<div class="bfc-ichips" id="bfcIntent" role="radiogroup" aria-label="What is this post?">' + radios("bfcIntent", INTENTS.map(function (i) { return [i[0], i[1]]; }), "bfc-ichip", startIntent) + '</div>' +
      '<div class="bfc-ichips bfc-modes" id="bfcModes" role="radiogroup" aria-label="Which listing" hidden>' + radios("bfcMode", MODES, "bfc-ichip", "new") + '</div>' +
      '<div class="bfc-mine" id="bfcMine" role="radiogroup" aria-label="One of my listings" hidden></div>' +
      '<div class="bfc-sec" id="bfcTextSec"><label class="bfc-lab" for="bfcText" id="bfcTextL">' + esc(TEXT_LABEL.share) + '</label>' +
      '<div class="bfc-offer" id="bfcOffer" hidden><input type="hidden" id="bfcListing" value="">' +
      '<p class="bfc-sub" id="bfcOfferNone" hidden>' + esc(OMSG.noMine) + '</p></div>' +
      '<textarea id="bfcText" class="bfc-text" maxlength="' + (BODY_MAX + 200) + '" placeholder="' + esc(TEXT_HINT.share) + '"></textarea>' +
      '<span class="bfc-count" id="bfcCount" aria-live="polite">0 / ' + BODY_MAX + '</span></div>' +
      // NAMED (Nov 30 2026, CB4): THE LISTING (an Offer with New listing)
      '<div class="bfc-lcard" id="bfcLCard" hidden><span class="bfc-llab">The listing</span>' +
      '<div class="bfc-ichips" id="bfcKinds" role="radiogroup" aria-label="What kind of listing">' + radios("bfcKind", KINDS, "bfc-ichip", "product") + '</div>' +
      '<input type="text" id="bfcLTitle" class="bfc-fld" maxlength="150" placeholder="Title" aria-label="Title">' +
      '<textarea id="bfcLDesc" class="bfc-fld bfc-ldesc" maxlength="2000" placeholder="Description" aria-label="Description"></textarea>' +
      '<div class="bfc-lphotos" id="bfcLPhotos"></div>' +
      '<input type="file" id="bfcLFile" accept="image/jpeg,image/png,image/webp" multiple hidden>' +
      '<div class="bfc-digital" id="bfcDigital" hidden><label class="bfc-gbtn" for="bfcDFile" tabindex="0" role="button">Choose the file buyers get</label>' +
      '<input type="file" id="bfcDFile" hidden><span class="bfc-sub" id="bfcDName">No file chosen</span></div>' +
      '<label class="bfc-fld bfc-stock"><span>Stock</span><input type="text" inputmode="numeric" id="bfcStock" maxlength="4" aria-label="Stock: blank is no limit, or 0 to 9999"></label>' +
      '<span class="bfc-llab bfc-paylab">' + esc(PAY.label) + '</span><div class="bfc-pay" id="bfcPay"></div>' +
      '<div class="bfc-ichips bfc-ship" id="bfcShip" role="radiogroup" aria-label="How it reaches the buyer">' + radios("bfcShip", [["ships", "Ships"], ["pickup", "Local pickup"]], "bfc-ichip", "ships") + '</div>' +
      '</div>' +
      '<div class="bfc-sec" id="bfcCatSec"><span class="bfc-lab" id="bfcCatL">Category</span>' +
      '<div class="bfc-chips" id="bfcCats" role="radiogroup" aria-labelledby="bfcCatL" aria-required="true"></div>' +
      '<p class="bfc-sub" id="bfcCatNote">' + esc(CAT_NOTE) + '</p></div>' +
      '<p class="bfc-sub bfc-step" id="bfcStep" hidden>' + esc(OFFER_STEP) + '</p>' +
      '<div class="bfc-sec bfc-need" id="bfcNeed" hidden><div class="bfc-where"><label class="bfc-lab" for="bfcPlace">Where</label>' +
      '<input type="text" id="bfcPlace" class="bfc-in" maxlength="' + NEED_PLACE_MAX + '" autocomplete="address-level2" placeholder="Your city"></div>' +
      '<div class="bfc-when"><span class="bfc-lab" id="bfcWhenL">When</span><div class="bfc-seg" id="bfcWhen" role="radiogroup" aria-labelledby="bfcWhenL">' + radios("bfcWhen", WHENS, "bfc-opt", "any") + '</div></div></div>' +
      '<div class="bfc-sec" id="bfcPhotosSec"><span class="bfc-lab" id="bfcPhotosL">Photos (up to ' + PHOTOS_MAX + ')</span>' +
      '<ul class="bfc-photos" id="bfcPhotos" aria-labelledby="bfcPhotosL"></ul>' +
      '<input type="file" id="bfcFile" accept="image/jpeg,image/png,image/webp" multiple hidden>' +
      '<p class="bfc-note" id="bfcFreeNote" hidden>' + esc(FREE_PHOTO_NOTE) + '</p></div>' +
      '<p class="bfc-info" id="bfcNeedBox" hidden><span class="bfc-info-i">' + TARGET_SVG + '</span><span>' + esc(NEED_BOX) + '</span></p>' +
      '<div class="bfc-aud bfc-seg" id="bfcAudience" role="radiogroup" aria-label="Who sees it">' + radios("bfcAud", [["public", "Public"], ["followers", "Followers"]], "bfc-opt", "public") + '</div>' +
      '<div class="bfc-seo" id="bfcSeo" hidden>' +
      '<label class="bfc-check"><input type="checkbox" id="bfcSearch" checked> Show in Google</label>' +
      '<span class="bfc-sub">Members only. Search engines may list this public post with the title and description below.</span>' +
      '<label class="bfc-fl" for="bfcSeoTitle">Search title (optional, ' + SEO_TITLE_MAX + ' characters)</label>' +
      '<input type="text" id="bfcSeoTitle" maxlength="' + SEO_TITLE_MAX + '">' +
      '<label class="bfc-fl" for="bfcSeoDesc">Search description (optional, ' + SEO_DESCRIPTION_MAX + ' characters)</label>' +
      '<textarea id="bfcSeoDesc" maxlength="' + SEO_DESCRIPTION_MAX + '"></textarea></div>' +
      '<p class="bfc-err" id="bfcErr" role="alert"></p>' +
      '<p class="bfc-status" id="bfcStatus" role="status"></p>' +
      '</form>';
    var form = el.querySelector("form"), text = el.querySelector("#bfcText"), count = el.querySelector("#bfcCount");
    var list = el.querySelector("#bfcPhotos"), file = el.querySelector("#bfcFile"), err = el.querySelector("#bfcErr"), status = el.querySelector("#bfcStatus");
    // Post: in the header slot when there is one (the board), else at the form's foot
    var post = document.createElement("button");
    post.type = "submit"; post.className = "bfc-post"; post.id = "bfcPost"; post.setAttribute("form", formId);
    post.innerHTML = '<span class="bfc-pill">Post</span>';
    if (opts.postSlot && opts.postSlot.appendChild) { var old = opts.postSlot.querySelector(".bfc-post"); if (old) old.parentNode.removeChild(old); opts.postSlot.appendChild(post); }
    else form.appendChild(post);
    var tier = null, seoBox = el.querySelector("#bfcSeo"), freeNote = el.querySelector("#bfcFreeNote");
    var seoTitle = el.querySelector("#bfcSeoTitle"), seoDesc = el.querySelector("#bfcSeoDesc"), searchOn = el.querySelector("#bfcSearch");
    var textL = el.querySelector("#bfcTextL"), offerBox = el.querySelector("#bfcOffer"), listing = el.querySelector("#bfcListing"), offerNone = el.querySelector("#bfcOfferNone");
    var cats = el.querySelector("#bfcCats"), catNote = el.querySelector("#bfcCatNote"), needSec = el.querySelector("#bfcNeed"), place = el.querySelector("#bfcPlace"), needBox = el.querySelector("#bfcNeedBox");
    // NAMED (Nov 30 2026, CB4)
    var modes = el.querySelector("#bfcModes"), mine = el.querySelector("#bfcMine"), lcard = el.querySelector("#bfcLCard"), catSec = el.querySelector("#bfcCatSec");
    var stepNote = el.querySelector("#bfcStep"), photosSec = el.querySelector("#bfcPhotosSec"), ltitle = el.querySelector("#bfcLTitle"), ldesc = el.querySelector("#bfcLDesc");
    var lphotoRow = el.querySelector("#bfcLPhotos"), lfile = el.querySelector("#bfcLFile"), digital = el.querySelector("#bfcDigital"), dfile = el.querySelector("#bfcDFile"), dname = el.querySelector("#bfcDName");
    var stock = el.querySelector("#bfcStock"), pay = el.querySelector("#bfcPay"), ship = el.querySelector("#bfcShip");
    var market = { dollars: false, payout_connected: false, connect_url: null };
    var seoEdited = { t: false, d: false }, placeEdited = false, catChosen = false, info = null, lastIntent = startIntent === "offer" ? "share" : startIntent;
    seoTitle.addEventListener("input", function () { seoEdited.t = true; });
    seoDesc.addEventListener("input", function () { seoEdited.d = true; });
    place.addEventListener("input", function () { placeEdited = true; err.textContent = ""; });
    function val(name, dflt) { return (el.querySelector('input[name="' + name + '"]:checked') || {}).value || dflt; }
    function intent() { return val("bfcIntent", "share"); }
    function audienceNow() { return val("bfcAud", "public"); }
    function category() { return val("bfcCat", ""); }
    function mode() { return val("bfcMode", "new"); }
    function kind() { return val("bfcKind", "product"); }
    function pick(name, v) { var r = el.querySelector('input[name="' + name + '"][value="' + v + '"]'); if (r) r.checked = true; return !!r; }
    function offerNew() { return intent() === "offer" && mode() === "new"; }
    function rules() {
      var it = intent();
      textL.textContent = TEXT_LABEL[it];
      text.placeholder = TEXT_HINT[it];
      offerBox.hidden = it !== "offer" || mode() !== "mine";
      needSec.hidden = it !== "need";
      needBox.hidden = !(it === "need" && audienceNow() === "public");
      freeNote.hidden = !(tier === "free" && it === "share" && !photos.length);
      seoBox.hidden = !(tier === "member" && audienceNow() === "public");
      // NAMED (Nov 30 2026, CB4): an Offer's two ways, the listing card, and what an Offer leaves out
      var isOffer = it === "offer", isNew = offerNew();
      form.classList.toggle("is-offer", isOffer);
      form.classList.toggle("is-mine", isOffer && !isNew);
      modes.hidden = !isOffer;
      mine.hidden = !isOffer || isNew;
      lcard.hidden = !isNew;
      stepNote.hidden = !isNew;
      catSec.hidden = isOffer && !isNew;
      photosSec.hidden = isOffer;
      if (isOffer) { text.placeholder = OFFER_LINE; text.setAttribute("aria-label", OFFER_LINE); } else text.removeAttribute("aria-label");
      catNote.hidden = isOffer && catNote.textContent === CAT_NOTE;
      var k = kind();
      digital.hidden = k !== "digital";
      ship.hidden = k !== "product";
      if (!seoEdited.t) seoTitle.value = firstWords(text.value || (isNew ? ltitle.value : ""), SEO_TITLE_MAX);
      if (!seoEdited.d) seoDesc.value = firstWords(text.value || (isNew ? ldesc.value : ""), SEO_DESCRIPTION_MAX);
    }
    // a free account's Offer: the members panel (bf-access.js stops the tap first); a key that reaches it anyway goes back
    function membersOffer() {
      if (tier !== "free" || intent() !== "offer") return false;
      pick("bfcIntent", lastIntent === "offer" ? "share" : lastIntent);
      if (window.bfAccess && window.bfAccess.showPanel) window.bfAccess.showPanel();
      return true;
    }
    function showChosen() {
      var r = el.querySelector('input[name="bfcCat"]:checked');
      var lab = r && r.closest("label");
      if (lab) cats.scrollLeft = Math.max(0, lab.offsetLeft - cats.offsetLeft - 16);
    }
    function chosenMine() { return info && info.offers ? info.offers.filter(function (x) { return x.id === listing.value; })[0] : null; }
    function linkedCategory() {
      var o = chosenMine();
      if (o && o.category && !catChosen && pick("bfcCat", o.category)) showChosen();
    }
    el.addEventListener("change", function (e) {
      var n = e.target && e.target.name;
      if (n === "bfcIntent") { if (membersOffer()) { rules(); return; } lastIntent = intent(); if (intent() === "offer") linkedCategory(); err.textContent = ""; }
      if (n === "bfcCat") { catChosen = true; err.textContent = ""; }
      if (n === "bfcMine") { listing.value = e.target.value; err.textContent = ""; linkedCategory(); }
      if (n === "bfcMode" || n === "bfcKind" || n === "bfcShip") err.textContent = "";
      if (n === "bfcIntent" || n === "bfcAud" || n === "bfcCat" || n === "bfcWhen" || n === "bfcMode" || n === "bfcKind") rules();
    });
    whenAccess(function (a) {
      tier = a && a.tier;
      if (tier === "free") {
        var t = el.querySelector('.bfc-ichip[data-v="offer"]');
        if (t && !t.hasAttribute("data-members-only")) {
          t.setAttribute("data-members-only", "");
          var tag = document.createElement("span"); tag.className = "bfc-mtag"; tag.textContent = "Members"; t.appendChild(tag);
          t.querySelector("input").setAttribute("aria-label", "Offer, sell or book, for members");
        }
        membersOffer();
      }
      rules();
    });
    // the one category list
    function loadCats() {
      cats.innerHTML = "";
      catNote.textContent = CAT_NOTE;
      getJson("/api/categories").then(function (d) {
        var rows = Array.isArray(d.categories) ? d.categories : [];
        if (!rows.length) throw new Error("empty");
        cats.innerHTML = radios("bfcCat", rows.map(function (c) { return [c.slug, c.name]; }), "bfc-chip", null);
        if (intent() === "offer") linkedCategory();
        rules();
      }).catch(function () {
        catNote.textContent = MSG.categoriesDown + " ";
        var again = document.createElement("button"); again.type = "button"; again.className = "bfc-again"; again.textContent = "Try again";
        again.addEventListener("click", loadCats); catNote.appendChild(again);
        rules();
      });
    }
    loadCats();
    /* NAMED (Nov 30 2026, CB4): THE PRICE ROWS. BizCash always; Dollars and Hybrid only while the server's switch is on. Off, the
       BizCash row's check is drawn, not a control (it is the only way to pay). On, each row has a real checkbox; without a
       connected payout account the two dollar rows are greyed, their fields shut, and the connect card says why. */
    function dot(name, on, enabled) {
      if (!enabled && name === "bizcash" && !market.dollars) return '<span class="bfc-dot is-on" aria-hidden="true">' + CHECK_SVG + '</span>';
      return '<span class="bfc-dotwrap"><input type="checkbox" class="bfc-sr" id="bfcPay_' + name + '"' + (on ? " checked" : "") + (enabled ? "" : " disabled") + '>' +
        '<span class="bfc-dot" aria-hidden="true">' + CHECK_SVG + '</span></span>';
    }
    function drawPay() {
      var on = market.dollars, can = on && market.payout_connected;
      var rows = '<div class="bfc-prow"><label class="bfc-pname"' + (on ? ' for="bfcPay_bizcash"' : "") + '>' + dot("bizcash", true, on) + 'BizCash</label>' +
        '<span class="bfc-fld bfc-pbox"><input type="text" inputmode="numeric" id="bfcBfc" maxlength="7" aria-label="Price in BizCash"><span class="bfc-unit">BFC</span></span></div>';
      if (on) {
        rows += '<div class="bfc-prow' + (can ? "" : " is-off") + '"><label class="bfc-pname" for="bfcPay_usd">' + dot("usd", can, can) + 'Dollars</label>' +
          '<span class="bfc-fld bfc-pbox"><span class="bfc-unit">$</span><input type="text" inputmode="decimal" id="bfcUsd" maxlength="9" placeholder="40.00" aria-label="Price in dollars"' + (can ? "" : " disabled") + '></span></div>' +
          '<div class="bfc-prow' + (can ? "" : " is-off") + '"><label class="bfc-pname" for="bfcPay_hybrid">' + dot("hybrid", can, can) + 'Hybrid</label>' +
          '<span class="bfc-fld bfc-pbox bfc-hbox"><span class="bfc-unit">$</span><input type="text" inputmode="decimal" id="bfcHUsd" maxlength="9" placeholder="25" aria-label="Hybrid: the dollar part"' + (can ? "" : " disabled") + '>' +
          '<span class="bfc-unit">+</span><input type="text" inputmode="numeric" id="bfcHBfc" maxlength="7" placeholder="50" aria-label="Hybrid: the BizCash part"' + (can ? "" : " disabled") + '><span class="bfc-unit">BFC</span></span></div>';
        rows += can ? '<p class="bfc-sub bfc-fee">' + esc(PAY.fee) + '</p>'
          : '<div class="bfc-connect"><p>' + esc(PAY.connect) + '</p>' + (market.connect_url ? '<a href="' + esc(market.connect_url) + '">' + esc(PAY.connectGo) + '</a>' : '<span class="bfc-connect-go">' + esc(PAY.connectGo) + '</span>') + '</div>';
      }
      var keep = { bfc: (pay.querySelector("#bfcBfc") || {}).value || "" };
      pay.innerHTML = rows;
      pay.querySelector("#bfcBfc").value = keep.bfc;
    }
    drawPay();
    // the member's place (a Need's Where), their active listings (One of my listings) and the price rows' switch
    function drawMine() {
      var offers = info && Array.isArray(info.offers) ? info.offers : [];
      offerNone.hidden = offers.length > 0;
      mine.innerHTML = offers.map(function (o) {
        var left = Number.isInteger(o.stock) ? " · " + o.stock + " left" : "";
        return '<label class="bfc-mcard" data-v="' + esc(o.id) + '"><input type="radio" class="bfc-sr" name="bfcMine" value="' + esc(o.id) + '"' + (o.id === listing.value ? " checked" : "") + '>' +
          (o.photo ? '<img class="bfc-mphoto" src="' + esc(o.photo) + '" alt="">' : '<span class="bfc-mphoto" aria-hidden="true"></span>') +
          '<span class="bfc-mtext"><b>' + esc(o.title) + '</b><span>' + esc(pricesText(o) + left) + '</span></span>' +
          '<span class="bfc-mcheck" aria-hidden="true">' + CHECK_SVG + '</span></label>';
      }).join("") || '<p class="bfc-sub">' + esc(OMSG.noMine) + '</p>';
    }
    getJson("/api/posts/composer").then(function (d) {
      info = d || {};
      if (info.place && !placeEdited && !place.value) place.value = String(info.place).slice(0, NEED_PLACE_MAX);
      var offers = Array.isArray(info.offers) ? info.offers : [];
      if (offers.length && !listing.value) listing.value = offers[0].id;
      if (info.market && typeof info.market === "object") { market = { dollars: info.market.dollars === true, payout_connected: info.market.payout_connected === true, connect_url: info.market.connect_url || null }; drawPay(); }
      drawMine();
      if (intent() === "offer") linkedCategory();
      rules();
    }).catch(function () { info = { offers: [] }; drawMine(); });
    function upd() {
      var k = chars(text.value);
      count.textContent = k + " / " + BODY_MAX;
      count.classList.toggle("is-over", k > BODY_MAX);
      rules();
    }
    function draw() {
      var html = photos.map(function (p, i) {
        return '<li class="bfc-ph"><img src="' + esc(p.preview) + '" alt="Photo ' + (i + 1) + '"><button type="button" class="bfc-rm" data-rm="' + i + '" aria-label="Remove photo ' + (i + 1) + '">Remove</button></li>';
      });
      for (var j = photos.length; j < PHOTOS_MAX; j++) {
        html.push(j === photos.length ? '<li class="bfc-slot"><label class="bfc-add" id="bfcAddLabel" for="bfcFile" role="button" tabindex="0" aria-label="Add photos">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M3 12h18"/></svg></label></li>' : '<li class="bfc-slot" aria-hidden="true"></li>');
      }
      list.innerHTML = html.join("");
      var add = list.querySelector("#bfcAddLabel");
      if (add) add.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
      upd();
    }
    /* NAMED (Nov 30 2026, CB4): the listing's photos, through the Market's own path (marketplace.html uploadListingMedia): an upload
       address, the file sent to it, then the server reads the stored file back and checks it; a refused file is not added. */
    function drawL() {
      var html = lphotos.map(function (p, i) {
        return '<span class="bfc-lph">' + (p.url || p.preview ? '<img src="' + esc(p.url || p.preview) + '" alt="Listing photo ' + (i + 1) + '">' : "") +
          (p.uploading ? "" : '<button type="button" class="bfc-lrm" data-lrm="' + i + '" aria-label="Remove listing photo ' + (i + 1) + '">' +
          '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>') + '</span>';
      });
      if (lphotos.length < LISTING_PHOTOS_MAX) html.push('<label class="bfc-ladd" for="bfcLFile" role="button" tabindex="0" aria-label="Add listing photos">+</label>');
      html.push('<span class="bfc-sub">Up to ' + LISTING_PHOTOS_MAX + ' photos</span>');
      lphotoRow.innerHTML = html.join("");
      var add = lphotoRow.querySelector(".bfc-ladd");
      if (add) add.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lfile.click(); } });
    }
    function uploadListingPhoto(f, entry) {
      var j = function (r) { return r.json().catch(function () { return {}; }); };
      return window.fetch(api() + "/api/bfp/upload-url", { method: "POST", headers: { "Authorization": "Bearer " + token(), "Content-Type": "application/json" },
        body: JSON.stringify({ folder: "marketplace-media", filename: f.name, contentType: f.type, size: f.size }) })
        .then(function (r) { return j(r).then(function (d) { if (!r.ok || !d.signedUrl) throw new Error(d.error || "Could not get upload URL"); return d; }); })
        .then(function (d) {
          return window.fetch(d.signedUrl, { method: "PUT", headers: { "Content-Type": f.type, "x-upsert": "true" }, body: f }).then(function (up) {
            if (!up.ok) throw new Error("Storage upload failed");
            return window.fetch(api() + "/api/bfp/upload-check", { method: "POST", headers: { "Authorization": "Bearer " + token(), "Content-Type": "application/json" }, body: JSON.stringify({ path: d.path }) });
          }).then(function (ck) {
            if (!ck.ok) return j(ck).then(function (ce) { throw new Error(ce.error || "That file could not be checked, so it was not added."); });
            entry.url = d.publicUrl; entry.type = f.type; entry.name = f.name; entry.uploading = false;
          });
        });
    }
    lfile.addEventListener("change", function () {
      var picked = Array.prototype.slice.call(lfile.files || []);
      lfile.value = "";
      err.textContent = "";
      if (lphotos.length + picked.length > LISTING_PHOTOS_MAX) err.textContent = OMSG.photosMany;
      picked.slice(0, LISTING_PHOTOS_MAX - lphotos.length).forEach(function (f) {
        var entry = { uploading: true, preview: "" };
        try { entry.preview = URL.createObjectURL(f); } catch (x) { /* no preview */ }
        lphotos.push(entry);
        entry.ready = uploadListingPhoto(f, entry).then(function () { drawL(); return true; })
          .catch(function (e) { lphotos.splice(lphotos.indexOf(entry), 1); err.textContent = e.message || "Media upload failed"; drawL(); return false; });
      });
      drawL();
    });
    lphotoRow.addEventListener("click", function (e) {
      var b = e.target.closest("[data-lrm]");
      if (!b) return;
      lphotos.splice(Number(b.getAttribute("data-lrm")), 1);
      drawL();
    });
    dfile.addEventListener("change", function () { var f = dfile.files && dfile.files[0]; dname.textContent = f ? f.name : "No file chosen"; err.textContent = ""; });
    digital.querySelector("label").addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dfile.click(); } });
    ltitle.addEventListener("input", function () { err.textContent = ""; rules(); });
    ldesc.addEventListener("input", function () { rules(); });
    drawL();
    text.addEventListener("input", function () { err.textContent = ""; upd(); });
    file.addEventListener("change", function () {
      var picked = Array.prototype.slice.call(file.files || []);
      file.value = "";
      err.textContent = "";
      if (photos.length + picked.length > PHOTOS_MAX) err.textContent = "A post has at most " + PHOTOS_MAX + " photos. The first ones were added.";
      picked.slice(0, PHOTOS_MAX - photos.length).forEach(function (f) {
        var entry = { file: f, preview: "" };
        photos.push(entry);
        entry.ready = prepare(f).then(function (x) { entry.prepared = x; entry.preview = x.preview; draw(); return x; })
          .catch(function (e) { photos.splice(photos.indexOf(entry), 1); err.textContent = e.message; draw(); return null; });
      });
      draw();
    });
    list.addEventListener("click", function (e) {
      var b = e.target.closest("[data-rm]");
      if (!b) return;
      var gone = photos.splice(Number(b.getAttribute("data-rm")), 1)[0];
      if (gone && gone.preview) { try { URL.revokeObjectURL(gone.preview); } catch (x) { /* fine */ } }
      draw();
    });
    function stop(msg, focusEl) { err.textContent = msg; if (focusEl && focusEl.focus) { try { focusEl.focus(); } catch (x) { /* fine */ } } }
    function postJson(path, payload) {
      return window.fetch(api() + path, { method: "POST", headers: { "Authorization": "Bearer " + token(), "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || "Your post wasn't saved. Try again."); return d; }); });
    }
    function done(d) {
      status.textContent = d.message || "Your post is up.";
      if (typeof opts.onDone === "function") opts.onDone(d.post, d);
      else window.location.href = "/home.html";
    }
    /* NAMED (Nov 30 2026, CB4): New listing: every field checked here first (the server checks them all again), the listing's
       photos already up, the digital file sent now, then the listing and the Offer in one request. */
    function postOfferNew(body, audience) {
      var title = ltitle.value.replace(/\s+/g, " ").trim(), k = kind();
      if (!title) return stop(OMSG.title, ltitle);
      if (!category()) return stop(MSG.category, cats.querySelector("input"));
      var bfcBox = pay.querySelector("#bfcBfc"), bfcOn = market.dollars ? pay.querySelector("#bfcPay_bizcash").checked : true;
      var bfc = bfcOn ? Number(String(bfcBox.value).trim()) : 0;
      if (bfcOn && !(Number.isInteger(bfc) && bfc > 0)) return stop(market.dollars ? OMSG.pay : OMSG.bfc, bfcBox);
      var listingBody = { title: title, description: ldesc.value.trim(), category: category(), price_bfc: bfcOn ? bfc : 0,
        listing_kind: k === "service" ? "service" : "product", media: [], tags: [] };
      if (market.dollars && market.payout_connected) {
        var usdOn = pay.querySelector("#bfcPay_usd").checked, hyOn = pay.querySelector("#bfcPay_hybrid").checked;
        if (usdOn) { var cents = centsOf(pay.querySelector("#bfcUsd").value); if (cents === null) return stop(OMSG.usd, pay.querySelector("#bfcUsd")); listingBody.price_usd = cents; }
        if (hyOn) {
          var hc = centsOf(pay.querySelector("#bfcHUsd").value), hb = Number(String(pay.querySelector("#bfcHBfc").value).trim());
          if (hc === null || !(Number.isInteger(hb) && hb > 0)) return stop(OMSG.hybrid, pay.querySelector("#bfcHUsd"));
          listingBody.hybrid_usd_cents = hc; listingBody.hybrid_bfc = hb;
        }
        if (!bfcOn && !usdOn && !hyOn) return stop(OMSG.pay, bfcBox);
      }
      var sraw = stock.value.trim(), sn = sraw === "" ? null : Number(sraw);
      if (sn !== null && !(Number.isInteger(sn) && sn >= 0 && sn <= STOCK_MAX)) return stop(OMSG.stock, stock);
      listingBody.stock = sn;
      listingBody.local_pickup = k === "product" && val("bfcShip", "ships") === "pickup";
      var dpick = dfile.files && dfile.files[0];
      if (k === "digital" && !dpick) return stop(OMSG.file, digital.querySelector("label"));
      var postBody = { body: body, audience: audience };
      if (tier === "member" && audience === "public") { postBody.search_visible = !!searchOn.checked; postBody.seo_title = seoTitle.value.trim() || null; postBody.seo_description = seoDesc.value.trim() || null; }
      post.disabled = true;
      Promise.all(lphotos.map(function (p) { return p.ready; })).then(function () {
        listingBody.media = lphotos.filter(function (p) { return p.url; }).map(function (p) { return { url: p.url, type: p.type, name: p.name }; });
        if (k !== "digital") { listingBody.is_digital = false; return null; }
        status.textContent = "Uploading the file...";
        var fd = new FormData(); fd.append("file", dpick);
        return window.fetch(api() + "/api/marketplace/upload-digital", { method: "POST", headers: { "Authorization": "Bearer " + token() }, body: fd })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok || !d.path) throw new Error(d.error || "Digital file upload failed");
            listingBody.is_digital = true; listingBody.digital_file_path = d.path; listingBody.digital_file_name = d.fileName || dpick.name;
          }); });
      }).then(function () {
        status.textContent = "Posting...";
        return postJson("/api/marketplace/offer", { listing: listingBody, post: postBody });
      }).then(function (d) {
        status.textContent = "";
        showPosted(d, listingBody, k);
      }).catch(function (e2) {
        post.disabled = false;
        status.textContent = "";
        err.textContent = e2.message || "Your post wasn't saved. Try again.";
      });
    }
    /* NAMED (Nov 30 2026, CB4, the board CB4Posted): "You are live" (or "Waiting for review" when the filter holds both), the item
       with its prices and Ships or Local pickup, the sentence, and View listing and View post. */
    function showPosted(d, lb, k) {
      var l = d.listing || {}, held = d.review === true;
      var prices = pricesText({ price_bfc: lb.price_bfc, price_usd: lb.price_usd, hybrid: lb.hybrid_usd_cents ? { usd_cents: lb.hybrid_usd_cents, bfc: lb.hybrid_bfc } : null });
      var how = k === "product" ? (lb.local_pickup ? "Local pickup" : "Ships") : "";
      var photo = lb.media && lb.media[0] ? lb.media[0].url : "";
      var html = '<span class="bfc-grab" aria-hidden="true"></span><h2 class="bfc-ph-h" id="bfcPostedH" tabindex="-1">' + esc(held ? POSTED.review : POSTED.live) + '</h2>' +
        '<div class="bfc-ph-item">' + (photo ? '<img class="bfc-ph-photo" src="' + esc(photo) + '" alt="">' : '<span class="bfc-ph-photo" aria-hidden="true"></span>') +
        '<span class="bfc-ph-text"><b>' + esc(l.title || lb.title) + '</b><span>' + esc(prices + (how ? " · " + how : "")) + '</span></span></div>' +
        '<p class="bfc-ph-card">' + esc(held ? POSTED.reviewText : POSTED.liveText) + '</p>' +
        '<div class="bfc-ph-btns"><a class="bfc-ph-g" href="' + esc(d.listing_link || ("/listing/" + (l.slug || l.id))) + '">' + esc(POSTED.listing) + '</a>' +
        '<a class="bfc-ph-p" href="' + esc(d.post_link || ("/p/" + (d.post && d.post.id))) + '">' + esc(POSTED.post) + '</a></div>';
      var inModal = !!(el.closest && el.closest("#bfc-modal"));
      var box;
      if (inModal) { box = document.createElement("div"); box.className = "bfc-posted is-inline"; box.innerHTML = html; el.innerHTML = ""; el.appendChild(box); if (post.parentNode) post.parentNode.removeChild(post); }
      else {
        var dim = document.createElement("div"); dim.className = "bfc-posted-dim";
        box = document.createElement("div"); box.className = "bfc-posted"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "bfcPostedH");
        box.innerHTML = html;
        document.body.appendChild(dim); document.body.appendChild(box);
      }
      try { box.querySelector("#bfcPostedH").focus({ preventScroll: true }); } catch (x) { /* fine */ }
      if (typeof opts.onPosted === "function") opts.onPosted(d);
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      err.textContent = "";
      var body = text.value.trim(), it = intent();
      // NAMED (Nov 30 2026, CB4): an Offer's line is optional; empty, it is sent as the listing's title (a post needs words)
      if (it === "offer" && !body) body = offerNew() ? ltitle.value.replace(/\s+/g, " ").trim() : ((chosenMine() || {}).title || "");
      if (!body && !photos.length && !(it === "offer" && offerNew())) { stop(it === "offer" ? OMSG.mine : "Write something or add a photo to post.", text); return; }
      if (chars(body) > BODY_MAX) { stop("A post is at most " + BODY_MAX + " characters.", text); return; }
      var audience = audienceNow();
      // NAMED (Nov 21 2026, P3-1B): a free account's share post without a photo is not sent; the note says why
      if (tier === "free" && intent() === "share" && !photos.length) { err.textContent = FREE_PHOTO_NOTE; freeNote.hidden = false; return; }
      if (membersOffer()) { rules(); return; }
      if (offerNew()) { postOfferNew(body, audience); return; }   // NAMED (Nov 30 2026, CB4)
      // NAMED (Nov 23 2026, P3-3): an Offer names its listing; every post names a category; a Need's Where and When
      if (it === "offer" && !listing.value) { stop(OMSG.mine, mine.querySelector("input") || mine); return; }
      if (it === "offer" && !catChosen && chosenMine() && chosenMine().category) pick("bfcCat", chosenMine().category);   // NAMED (Nov 30 2026, CB4): the listing's own category
      if (!category()) { stop(MSG.category, cats.querySelector("input")); return; }
      var extra = { intent: it, category: category() };
      if (it === "offer") extra.listing_id = listing.value;
      if (it === "need") {
        var where = place.value.replace(/\s+/g, " ").trim();
        if (chars(where) > NEED_PLACE_MAX) { stop(MSG.place, place); return; }
        extra.need_place = where || null;
        extra.need_when = val("bfcWhen", "any");
      }
      if (tier === "member" && audience === "public") { extra.search_visible = !!searchOn.checked; extra.seo_title = seoTitle.value.trim() || null; extra.seo_description = seoDesc.value.trim() || null; }
      post.disabled = true;
      var media = [];
      var sending = it === "offer" ? [] : photos;   // NAMED (Nov 30 2026, CB4): an Offer carries its listing's photos, not post photos
      var chain = Promise.all(sending.map(function (p) { return p.ready; })).then(function (ready) {
        if (ready.some(function (x) { return !x; })) throw new Error("A photo couldn't be prepared. Remove it and try again.");
        var big = ready.filter(function (x) { return x.full.size > PHOTO_MAX_BYTES; });
        if (big.length) throw new Error("A photo is still over 600 KB after making it smaller. Try another photo.");
        var i = 0;
        var next = function () {
          if (i >= ready.length) return Promise.resolve();
          status.textContent = "Uploading photo " + (i + 1) + " of " + ready.length + "...";
          var x = ready[i++];
          return upload(x.full, x.type).then(function (fullId) {
            return upload(x.thumb, x.type).then(function (thumbId) { media.push({ media_id: fullId, thumb_media_id: thumbId }); return next(); });
          });
        };
        return next();
      }).then(function () {
        status.textContent = "Posting...";
        return postJson("/api/posts", Object.assign({ kind: media.length ? "photo" : "text", body: body, audience: audience, media: media }, extra));
      });
      chain.then(done).catch(function (e2) {
        post.disabled = false;
        status.textContent = "";
        err.textContent = e2.message || "Your post wasn't saved. Try again.";
      });
    });
    draw();
    if (startIntent !== "offer") setTimeout(function () { try { text.focus({ preventScroll: true }); } catch (e) { /* fine */ } }, 0);
    return { form: form, post: post };
  }

  /* ── the desktop modal ── */
  var modal = null, back = null, from = null;
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true; back.hidden = true;
    if (from && from.focus) { try { from.focus(); } catch (e) { /* gone */ } }
  }
  function openModal(opts) {
    var into = opts && (opts.intent === "offer" || opts.intent === "need") ? opts.intent : "";   // NAMED (Nov 30 2026, CB4): the Create sheet's Offer and Need
    if (window.matchMedia && window.matchMedia(BREAKPOINT).matches) { window.location.href = "/compose.html" + (into ? "?intent=" + into : ""); return; }
    addStyle();
    from = document.activeElement;
    if (!modal) {
      back = document.createElement("div"); back.id = "bfc-modal-backdrop";
      modal = document.createElement("div"); modal.id = "bfc-modal";
      modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-labelledby", "bfc-modal-title");
      modal.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeModal(); } });
      document.body.appendChild(back); document.body.appendChild(modal);
    }
    // NAMED (Nov 23 2026, P3-3): Post sits in the head, beside Close, as on the board's header
    modal.innerHTML = '<div class="bfc-head"><h2 id="bfc-modal-title">New post</h2><span class="bfc-head-post" id="bfcModalPost"></span><button type="button" class="bfc-x" aria-label="Close">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div id="bfcModalBody"></div>';
    modal.querySelector(".bfc-x").addEventListener("click", closeModal);
    back.onclick = closeModal;
    mount(modal.querySelector("#bfcModalBody"), { intent: into, postSlot: modal.querySelector("#bfcModalPost"), onDone: function (post, d) {
      closeModal();
      if (opts && typeof opts.onDone === "function") { opts.onDone(post, d); return; }
      if (window.BFHome && typeof window.BFHome.added === "function") window.BFHome.added(post, d);
      else window.location.href = "/home.html";
    } });
    back.hidden = false; modal.hidden = false;
  }

  window.BFComposer = { mount: mount, openModal: openModal, closeModal: closeModal, BODY_MAX: BODY_MAX, PHOTOS_MAX: PHOTOS_MAX, LONG_EDGE: LONG_EDGE,
    THUMB_EDGE: THUMB_EDGE, WEBP_QUALITY: WEBP_Q, JPEG_QUALITY: JPEG_Q, PHOTO_MAX_BYTES: PHOTO_MAX_BYTES,
    SEO_TITLE_MAX: SEO_TITLE_MAX, SEO_DESCRIPTION_MAX: SEO_DESCRIPTION_MAX, FREE_PHOTO_NOTE: FREE_PHOTO_NOTE, firstWords: firstWords,   // NAMED (Nov 21 2026, P3-1B)
    NEED_PLACE_MAX: NEED_PLACE_MAX, INTENTS: INTENTS, TEXT_LABEL: TEXT_LABEL, TEXT_HINT: TEXT_HINT, WHENS: WHENS, CAT_NOTE: CAT_NOTE, NEED_BOX: NEED_BOX, MSG: MSG,   // NAMED (Nov 23 2026, P3-3)
    OFFER_LINE: OFFER_LINE, OFFER_STEP: OFFER_STEP, KINDS: KINDS, MODES: MODES, LISTING_PHOTOS_MAX: LISTING_PHOTOS_MAX, STOCK_MAX: STOCK_MAX, PAY: PAY, POSTED: POSTED, OMSG: OMSG, pricesText: pricesText };   // NAMED (Nov 30 2026, CB4)
})();
