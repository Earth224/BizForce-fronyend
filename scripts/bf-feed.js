/* ══════════════════════════════════════════════════════════════════════════
   bf-feed.js — posts on the page (P2-3, Nov 20 2026; the backend's lib/posts.js,
   migrations 193 and 194). home.html and profile.html load it.

   BFFeed.mount(el, opts) fills el with posts from GET /api/feed/following,
   FEED_PAGE at a time, the next page when the end
   comes into view (next_cursor). opts.onFirst(body) gets the first answer
   (following_count, suggestions, any_posts). On a phone (max-width 760px) and
   with opts.full, each post fills the screen above the bottom bar and the
   feed snaps from one to the next; on a desktop each post is a card in the
   600 px column.

   A POST shows its photos (thumbnails, swiped between; a tap opens the full
   photo, the only time it is loaded) or, for a text post, the text card; the
   author's name and handle (opening their profile, with Follow beside them
   when the viewer does not follow them); the text; and the actions:
     Like    POST or DELETE /api/posts/:id/like, with the count
     Talk    the comment sheet (a bottom sheet on a phone, a side panel on a
             desktop), with the count
     Save    POST or DELETE /api/posts/:id/save (Saved, on the profile, is private)
     Share   the device's share sheet with bizforceai.net/p/<id>, else the link
             is copied; POST /api/posts/:id/share counts one a day per member
     ...     scripts/bf-safety.js: Report, Block, Mute; for the author, Edit
             and Delete
   Tip BFC is not here: it arrives in P2-5.

   TALK lists comments oldest first, one level of replies, each with Reply,
   and a menu: Delete (the commenter's own, leaving "[deleted]" so the replies
   stay), Hide (the post's author, on their own post) and Report. Up to 1000
   characters; the content screen's refusal is shown under the box.

   NAMED (Nov 23 2026, P3-3, the owner's board "A Need post in the feed"): every post carries its intent and category
   (lib/posts.js). A NEED shows the cyan NEED tag and "Category · Place · When" above the name (When: Today or This week;
   Any is left out), its text over the board's dark teal backdrop when it has no photo, and, for a signed-in member who
   offers in that category (the server's can_help: never a free account, never the poster, never a Found Need), the strip
   "You offer this nearby" / "Reply privately with your work" / "I can help". I can help opens a private message to the
   poster with the post's link (POST /api/messages), then the conversation (inbox.html?with=). The poster marks a Need Found
   and can reopen it (the post's menu; POST or DELETE /api/posts/:id/found): the tag reads FOUND and the strip goes. A SHARE
   post shows its category as a small line; an OFFER shows the product strip, as before.

   Nothing new is kept on the device.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFFeed) return;

  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var ORIGIN = "https://bizforceai.net";
  var BREAKPOINT = "(max-width: 760px)";
  var COMMENT_MAX = 1000;
  var BODY_MAX = 4000;   // NAMED (Dec 19 2026, LX): lib/posts.js BODY_MAX. BEFORE var BODY_MAX = 2200;

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function myId() { try { var t = token(); return t ? JSON.parse(atob(t.split(".")[1])).id || null : null; } catch (e) { return null; } }
  function phone() { return !!(window.matchMedia && window.matchMedia(BREAKPOINT).matches); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function safeUrl(u) { return typeof u === "string" && /^(https:\/\/|\/)/.test(u) && !/^\/\//.test(u) ? u : ""; }
  function n(v) { return (Number(v) || 0).toLocaleString("en-US"); }
  /* NAMED (Dec 10 2026, BZC): the owner's approved BizCash coin, an image shown exactly as approved (images/bizcash/coin-<px>.png at 1x, 2x and 3x): no shine,
     glow, shadow, filter, opacity, blend or overlay on it; object-fit contain (a tilted 3D coin in a square); decorative (the button keeps its label). */
  function coinImg(d) {
    var f = function (n) { return "/images/bizcash/coin-" + n + ".png"; };
    return '<img class="bf-coin" src="' + f(d) + '" srcset="' + f(d) + " 1x, " + f(2 * d) + " 2x, " + f(3 * d) + ' 3x" width="' + d + '" height="' + d + '" alt="" aria-hidden="true" decoding="async" draggable="false">';
  }
  function svg(paths, size, fill) {
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="' + (fill ? "currentColor" : "none") + '" stroke="currentColor"' +
      ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths + '</svg>';
  }
  function call(method, path, body) {
    var headers = { "Authorization": "Bearer " + token() };
    if (body) headers["Content-Type"] = "application/json";
    return window.fetch(api() + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); });
  }
  function ago(iso) {
    var t = Date.parse(iso);
    if (!t) return "";
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "now";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 604800) return Math.floor(s / 86400) + "d";
    return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  var ICON = {
    like: '<path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3 5 6.4 5c2 0 3.3 1.1 5.6 3.4C14.3 6.1 15.6 5 17.6 5 21 5 22.7 8.4 21.2 11.4 19 15.6 12 20 12 20z"/>',
    talk: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    // NAMED (Nov 20 2026, FX1): the approved design's filled Share arrow and the Tip BFC coin (phone rail)
    shareFill: '<path d="M13.5 4.5l8 7.2-8 7.2v-4.2c-5.2 0-8.6 1.4-11 4.8.9-5.3 4.2-9.6 11-10.6z"/>'
    // NAMED (Dec 10 2026, BZC): BEFORE + coin, the Tip BFC coin drawn as an SVG (a circle with a $ inside, gold, a drop shadow on the
    // phone rail). AFTER the approved coin image (coinImg, below).
  };

  var CSS = [
    /* the feed, as cards (desktop, and a phone when not full) */
    ".bfp-feed{display:flex;flex-direction:column;gap:18px;min-width:0}",
    ".bfp-post{position:relative;display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:18px;background:rgba(10,15,35,.82);border:1px solid rgba(255,255,255,.08);color:#e8e8ff;min-width:0}",
    ".bfp-meta{display:contents}",
    ".bfp-head{order:-1;display:flex;align-items:center;gap:10px;min-width:0}",
    ".bfp-av{width:40px;height:40px;flex:none;border-radius:20px;object-fit:cover;background:#1b2447;display:flex;align-items:center;justify-content:center;font-weight:800;color:#c9d1e6;text-decoration:none}",
    ".bfp-who{flex:1;min-width:0;display:flex;flex-direction:column;text-decoration:none;color:inherit}",
    ".bfp-name{font-weight:800;font-size:.95rem;color:#f4f7ff;overflow-wrap:anywhere}",
    ".bfp-handle{font-size:.8rem;color:#8892b8;overflow-wrap:anywhere}",
    ".bfp-follow{flex:none;min-height:36px;padding:0 14px;border-radius:18px;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.5);background:transparent;color:var(--bf-accent-a, #22d3ee);font:700 .82rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    ".bfp-follow.is-on{border-color:rgba(255,255,255,.2);color:#a9b3cc}",
    ".bfp-menu{flex:none}",
    ".bfp-photos{position:relative;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:0;border-radius:14px;background:#0b1230}",
    ".bfp-photo{flex:0 0 100%;scroll-snap-align:center;border:0;padding:0;margin:0;background:transparent;cursor:zoom-in;display:block}",
    ".bfp-photo img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover}",
    ".bfp-dots{display:flex;justify-content:center;gap:6px;margin-top:-2px}",
    ".bfp-dot{width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.25)}",
    ".bfp-dot.is-on{background:#fff}",
    ".bfp-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.95rem;line-height:1.5;color:#e8e8ff}",
    ".bfp-textcard{display:flex;align-items:center;justify-content:center;min-height:220px;padding:28px 22px;border-radius:14px;background:linear-gradient(135deg,#12204a,#2a1650);",
    "font-size:1.2rem;font-weight:700;line-height:1.45;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;color:#f4f7ff}",
    ".bfp-status{margin:0;font-size:.8rem;color:#fbbf24}",
    /* NAMED (Nov 30 2026, CB6, the owner's boards CB6Feed and CB6FeedLink): A VIDEO POST. On a card: the clip at its own shape
       (at most 70% of the screen tall) or the link's player box (16:9 for YouTube, 9:16 for TikTok), rounded like a photo, the
       mute button at its top left, the provider's tag beside it, a thin progress line at a clip's foot. */
    ".bfp-video{position:relative;width:100%;border-radius:14px;overflow:hidden;background:#000}",
    ".bfp-video video,.bfp-video iframe,.bfp-vthumb{display:block;width:100%;max-height:70vh;border:0;background:#000}",
    ".bfp-video video{object-fit:contain}",
    ".bfp-video.is-link{aspect-ratio:16/9}",
    ".bfp-video.is-tiktok{aspect-ratio:9/16;max-height:70vh;width:auto;margin:0 auto}",
    ".bfp-video.is-link iframe,.bfp-video.is-link .bfp-vthumb{position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:cover}",
    /* FIX1 2026-12-28: the YouTube player sized to its video box, nothing of YouTube's hidden. BEFORE: the player filled the screen and its title
       and logo ran under the app's controls. On a card the sound button and the tag have a strip of their own above the 16:9 player
       (BEFORE: over its title). It is never under 200 x 200, YouTube's smallest, and takes its own taps, so all its controls work. */
    ".bfp-video.is-link.is-yt{aspect-ratio:auto;padding-top:52px}",
    ".bfp-video.is-link.is-yt .bfp-vthumb{position:relative;inset:auto;height:auto;min-height:200px;aspect-ratio:16/9}",
    ".bfp-video.is-link.is-yt iframe{top:52px;bottom:0;height:calc(100% - 52px);min-height:200px}",
    ".bfp-video.is-yt .bfp-mute{top:4px}.bfp-video.is-yt .bfp-vtag{top:16px}",
    ".bfp-vthumb{background:linear-gradient(170deg,#3a2020 0%,#1a1014 45%,#05070f 100%)}",
    ".bfp-mute{position:absolute;left:8px;top:8px;z-index:3;display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;background:none;color:#fff;cursor:pointer}",
    ".bfp-mute span{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:20px;background:rgba(0,0,0,.5)}",
    ".bfp-mute:focus-visible{outline:none}",
    ".bfp-mute:focus-visible span{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    /* NAMED (Dec 1 2026, CB7, the owner's board CB7FeedLinkBadge): BEFORE YouTube red (#e11d48, white words, padded 3px 7px) and TikTok
       black with its two-colour edge. AFTER both in BizForce's colours: #0f2a3a, cyan words, a 1 px cyan border, radius 6. Padded
       2px 6px so the border keeps the box exactly as before (the board's 2px 7px would make it 2 px wider). */
    ".bfp-vtag{position:absolute;left:58px;top:19px;z-index:3;font:700 11px/14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;padding:2px 6px;border:1px solid var(--bf-accent-a, #22d3ee);border-radius:6px;background:#0f2a3a;color:var(--bf-accent-a, #22d3ee);pointer-events:none}",
    ".bfp-vprog{position:absolute;left:0;right:0;bottom:0;z-index:3;height:3px;background:rgba(255,255,255,.15);pointer-events:none}",
    ".bfp-vprog i{display:block;width:0;height:3px;background:#fff}",
    ".bfp-vgone{display:flex;align-items:center;justify-content:center;min-height:160px;padding:20px;border-radius:14px;background:#0b1230;color:#a9b3cc;font-size:.9rem}",
    ".bfp-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap}",
    ".bfp-act{display:inline-flex;align-items:center;gap:6px;min-height:44px;min-width:44px;padding:0 10px;border:0;border-radius:12px;background:transparent;color:#c9d1e6;",
    "font:700 .85rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfp-act:hover,.bfp-act:focus-visible{background:rgba(255,255,255,.06);outline:none}",
    /* NAMED (Dec 10 2026, PB, the owner's boards post-buttons.html, new-on.png, new-on-zoom.png, save-zoom.png): the post buttons are the
       reference's filled shapes (the heart, the bubble with three dots, the bookmark, the share arrow) at 42 px, white, with its tight
       shadow; a liked heart is the reference's maroon gradient (#3A0410, #5E0A1D, #76122A, #8E1C33) with a 0.7 dark edge (#1E0207), a
       saved bookmark its cosmic fill (the indigo and teal nebula with tiny stars, pattern bfpb-cosmic) with a 0.7 dark edge (#05040A);
       Share stays white. The counts and words 13 px, 700, with the reference's text shadow. The colours come from aria-pressed (the
       post's liked and saved, from the server), so they hold on every screen and after a reload.
       BEFORE ".bfp-act[aria-pressed=true][data-act=like]{color:#fb7185}", the same with " svg{fill:currentColor}",
       ".bfp-act[aria-pressed=true][data-act=save]{color:#f5c46b}" and its " svg{fill:currentColor}": 22 px outline icons (a phone's
       rail: 30 px filled), liked pink, saved gold, the words .85rem (a phone's rail: 12 px, 600). */
    ".bfp-act{position:relative;font-size:13px;text-shadow:0 1px 3px rgba(0,0,0,.7);font-variant-numeric:tabular-nums}",
    ".bfpb-ic{position:relative;flex:none;display:block;width:42px;height:42px;filter:drop-shadow(0 1px 1.2px rgba(0,0,0,.55))}",
    ".bfpb-ic svg{display:block;width:100%;height:100%;overflow:visible}",
    ".bfpb-ic path{fill:#fff;stroke:none}",
    /* NAMED (Dec 11 2026, SCM-2): the Market listing rail (bf-home-tabs.js .bfm-act, data-mact) shares these two rules: its liked heart maroon and its
       saved bookmark cosmic, with the same dark edges. BEFORE each rule named only the post rail (.bfp-act[...][data-act=...]). */
    /* NAMED (Dec 11 2026, GL, the owner's board glass.html, its NEW panel): the pressed heart and bookmark get the board's glass finish. The
       shape's own fill (.bfpb-base) stays the maroon gradient / the nebula; the glass layers (.bfpb-gl, a <use> of PB's one shared copy in
       pbDefs: the heart's shade, two gloss ellipses, inner rim and bright point; the bookmark's 30 stars, two glints, shade, top band and
       inner rim, each clipped to its shape) and the dark edge (.bfpb-edge, drawn last) show only when pressed. Unpressed stays white.
       BEFORE these two rules: "...[data-act=like] .bfpb-ic path{fill:url(#bfpb-maroon);stroke:#1E0207;stroke-width:.7px;stroke-linejoin:round;
       shape-rendering:geometricPrecision}" and "...[data-act=save] .bfpb-ic path{fill:url(#bfpb-cosmic);stroke:#05040A;...}" (the edge on the
       shape itself; the bookmark's fill the pattern bfpb-cosmic with 8 star dots) */
    ".bfpb-ic .bfpb-gl,.bfpb-ic .bfpb-edge{display:none}",
    ".bfpb-ic path.bfpb-edge{fill:none;stroke-width:.7px;stroke-linejoin:round}",
    ".bfpb-ic path.bfpb-edge-like{stroke:#1E0207}",
    ".bfpb-ic path.bfpb-edge-save{stroke:#05040A}",
    ".bfm-act[aria-pressed=true][data-mact=like] .bfpb-ic .bfpb-base,.bfp-act[aria-pressed=true][data-act=like] .bfpb-ic .bfpb-base{fill:url(#bfpb-maroon)}",
    ".bfm-act[aria-pressed=true][data-mact=save] .bfpb-ic .bfpb-base,.bfp-act[aria-pressed=true][data-act=save] .bfpb-ic .bfpb-base{fill:url(#bfpb-neb)}",
    ".bfm-act[aria-pressed=true][data-mact=like] .bfpb-ic .bfpb-gl,.bfp-act[aria-pressed=true][data-act=like] .bfpb-ic .bfpb-gl,.bfm-act[aria-pressed=true][data-mact=like] .bfpb-ic .bfpb-edge,.bfp-act[aria-pressed=true][data-act=like] .bfpb-ic .bfpb-edge,.bfm-act[aria-pressed=true][data-mact=save] .bfpb-ic .bfpb-gl,.bfp-act[aria-pressed=true][data-act=save] .bfpb-ic .bfpb-gl,.bfm-act[aria-pressed=true][data-mact=save] .bfpb-ic .bfpb-edge,.bfp-act[aria-pressed=true][data-act=save] .bfpb-ic .bfpb-edge{display:inline}",
    /* the coin in the same 42 px slot at 40 px, as approved: no shadow, filter or effect on it (the slot has none either) */
    ".bfpb-coin{flex:none;display:flex;align-items:center;justify-content:center;width:42px;height:42px}",
    ".bfpb-coin .bf-coin{flex:none;width:40px;height:40px;object-fit:contain}",
    /* the reference's sparks, ring and "+1" (its .spark, .ring and .plus1, exactly) */
    ".bfpb-spark{position:absolute;left:50%;top:50%;box-sizing:content-box;width:6px;height:12px;margin:-6px -3px;border-radius:3px 3px 6px 6px;background:linear-gradient(#D9852A,#9A140F);opacity:0;pointer-events:none}",
    ".bfpb-ring{position:absolute;left:50%;top:50%;box-sizing:content-box;width:42px;height:42px;margin:-21px;border-radius:50%;border:2.5px solid #A3200F;opacity:0;pointer-events:none}",
    ".bfpb-plus1{position:absolute;left:50%;top:-6px;transform:translateX(-50%);font-size:13px;font-weight:800;opacity:0;background:linear-gradient(90deg,#8E1C33,#B23A52);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:none;pointer-events:none}",
    /* FIX2 2026-12-29 (spec-26): the support bag in a desktop card's own row, after Share and before the time: 40 px, in a 44 px slot. An empty slot
       takes no room, and a phone's post keeps its bag above the photo. BEFORE: no bag on a desktop post */
    ".bfp-bagact{display:inline-grid;place-items:center;width:44px;height:44px;flex:none}.bfp-bagact:empty{display:none}.bfp-bagact .bfbg-bag::after{content:\"\";position:absolute;inset:-2px;z-index:3}",
    ".bfp-time{margin-left:auto;font-size:.78rem;color:#8892b8}",
    ".bfp-note{margin:0;min-height:0;font-size:.82rem;color:#6ee7b7}",
    ".bfp-note:empty{display:none}",
    ".bfp-end,.bfp-loading,.bfp-error{margin:0;padding:12px 0;text-align:center;color:#8892b8;font-size:.88rem}",
    ".bfp-error{color:#fca5a5}",
    /* NAMED (Nov 23 2026, P3-3, the owner's board "A Need post in the feed"; backend scripts/designSpec.js NEEDPOST): the intent line
       (the 56 x 24 NEED tag, 8 px, then "Category · Place · When" at 14/16), the Need backdrop, and the I can help strip (the
       product strip's box: a 40 px icon tile, 13 px title over 12 px line, the 34 px cyan pill; the whole strip is the tap target). */
    ".bfp-kind{display:flex;align-items:center;gap:8px;min-width:0}",
    ".bfp-tag{flex:none;display:inline-flex;align-items:center;justify-content:center;height:24px;box-sizing:border-box;padding:0 9px;border-radius:12px;background:var(--bf-accent-a, #22d3ee);color:#070b18;font:800 12px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.12em;text-shadow:none}",
    ".bfp-tag.is-found{background:#1a2244;color:#c9d1e6;box-shadow:inset 0 0 0 1px #2b3a6b}",
    ".bfp-kmeta{min-width:0;font:400 14px/16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#c9d1e6;overflow-wrap:anywhere}",
    ".bfp-kind.is-share .bfp-kmeta{font-size:13px;color:#a9b3cc}",
    ".bfp-needbg{display:none}",
    ".bfp-help{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;box-sizing:border-box;margin:0;padding:8px;border-radius:14px;border:1px solid #2b3a6b;background:rgba(13,19,38,.82);color:inherit;text-align:left;font:inherit;text-shadow:none;cursor:pointer}",
    ".bfp-help:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfp-help-i{flex:none;display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:10px;background:#0f2a3a;color:var(--bf-accent-a, #22d3ee)}",
    ".bfp-help-txt{flex:1;min-width:0;display:flex;flex-direction:column}",
    ".bfp-help-t{font:700 13px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#e6eaf5;overflow-wrap:anywhere}",
    ".bfp-help-s{font:400 12px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#a9b3cc;overflow-wrap:anywhere}",
    ".bfp-help-go{flex:none;display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 12px;border-radius:17px;background:var(--bf-accent-a, #22d3ee);color:#04121a;font:700 14px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;white-space:nowrap}",
    /* NAMED (Nov 20 2026, FX1): the phone rail's own parts; a desktop card shows none of them, as before */
    ".bfp-rail-av,.bfp-tip,.bfp-word,.bfp-act .ic-phone{display:none}",
    /* NAMED (Nov 21 2026, FX2): the product strip on a desktop card: one line under the post, as a plain link */
    ".bfp-buy{display:flex;align-items:center;gap:10px;min-height:44px;padding:6px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.1);color:inherit;text-decoration:none}",
    ".bfp-buy-tile{flex:none;width:32px;height:32px;border-radius:8px;background:#1b2350;object-fit:cover}",
    ".bfp-buy-txt{flex:1;min-width:0;display:flex;flex-direction:column;font-size:.85rem}",
    ".bfp-buy-price{font-size:.78rem;color:#a9b3cc}",
    ".bfp-buy-go{flex:none;font-weight:800;color:var(--bf-accent-a, #22d3ee)}",
    /* the Coming soon sheet: a bottom sheet on a phone, a small dialog on a desktop */
    "#bfp-soon-back{position:fixed;inset:0;z-index:2147483270;background:rgba(2,4,12,.6)}",
    "#bfp-soon{position:fixed;z-index:2147483271;left:50%;top:50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 32px));box-sizing:border-box;display:flex;flex-direction:column;gap:10px;",
    "padding:20px;border-radius:20px;background:#0b1022;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.22);color:#e8e8ff;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    "#bfp-soon[hidden],#bfp-soon-back[hidden]{display:none}",
    "#bfp-soon .bfp-soon-tag{align-self:flex-start;font-size:.7rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--bf-accent-a, #22d3ee)}",
    "#bfp-soon h2{margin:0;font-size:1.15rem;font-weight:800;color:#f4f7ff}",
    "#bfp-soon p{margin:0;font-size:.92rem;line-height:1.5;color:#c4cbe0}",
    "#bfp-soon .bfp-quiet{align-self:stretch}",
    /* the full-screen phone feed */
    "@media " + BREAKPOINT + "{",
    ".bfp-feed.is-full{position:fixed;left:0;right:0;top:0;bottom:calc(56px + env(safe-area-inset-bottom, 0px));z-index:40;gap:0;overflow-y:auto;scroll-snap-type:y mandatory;background:#03050c;overscroll-behavior:contain}",
    ".bfp-feed.is-full>.bfp-post,.bfp-feed.is-full>.bfp-slide{flex:0 0 100%;height:100%;scroll-snap-align:start;scroll-snap-stop:always;border-radius:0;border:0;padding:0;background:#03050c;overflow:hidden}",
    ".bfp-feed.is-full .bfp-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}",
    ".bfp-feed.is-full .bfp-photos{width:100%;height:100%;border-radius:0}",
    ".bfp-feed.is-full .bfp-photo img{height:100%;aspect-ratio:auto;object-fit:cover}",
    ".bfp-feed.is-full .bfp-textcard{width:100%;height:100%;border-radius:0;padding:80px 84px 140px 22px;font-size:1.35rem}",
    ".bfp-feed.is-full .bfp-dots{position:absolute;left:0;right:0;top:64px;margin:0}",
    /* NAMED (Nov 30 2026, CB6, the boards CB6Feed and CB6FeedLink): full-bleed; the mute button 14 px in and 124 px down (under the
       tabs), a 40 px circle inside its 44 px target; the provider tag 8 px after it; the 3 px progress line on the post's foot,
       just above the tab bar. A link's player takes no touches here, so a swipe over it still moves the feed (a tap is sound). */
    ".bfp-feed.is-full .bfp-video{position:absolute;inset:0;border-radius:0;aspect-ratio:auto;width:auto;max-height:none;margin:0}",
    ".bfp-feed.is-full .bfp-video video{width:100%;height:100%;max-height:none;object-fit:cover}",
    ".bfp-feed.is-full .bfp-video.is-link iframe{pointer-events:none}",
    /* FIX1 2026-12-28: full screen, YouTube's player sits in the clear: left of the right-hand buttons (their 80 px column), midway between
       the sound button and the name (--yt-foot, measured by ytFit), 16:9 and at least 200 px tall. BEFORE: the whole screen */
    ".bfp-feed.is-full .bfp-video.is-link.is-yt{padding-top:0;--yt-h:max(200px, calc((100vw - 80px) * .5625));--yt-t:calc(174px + env(safe-area-inset-top, 0px))}",
    ".bfp-feed.is-full .bfp-video.is-link.is-yt iframe,.bfp-feed.is-full .bfp-video.is-link.is-yt .bfp-vthumb{position:absolute;left:0;right:auto;bottom:auto;width:calc(100% - 80px);height:var(--yt-h);min-height:200px;aspect-ratio:auto;top:max(var(--yt-t), calc((100% + var(--yt-t) - var(--yt-foot, 200px) - var(--yt-h)) / 2));pointer-events:auto}",
    ".bfp-feed.is-full .bfp-mute{left:12px;top:calc(122px + env(safe-area-inset-top, 0px))}",
    ".bfp-feed.is-full .bfp-vtag{left:62px;top:calc(133px + env(safe-area-inset-top, 0px))}",
    ".bfp-feed.is-full .bfp-video.is-yt .bfp-mute{top:calc(122px + env(safe-area-inset-top, 0px))}.bfp-feed.is-full .bfp-video.is-yt .bfp-vtag{top:calc(133px + env(safe-area-inset-top, 0px))}",
    ".bfp-feed.is-full .bfp-vgone{position:absolute;inset:0;border-radius:0;padding:80px 84px 140px 22px}",
    /* NAMED (Nov 20 2026, FX1): the approved design (backend scripts/designSpec.js FEED.META and FEED.RAIL). The bottom-left
       block: 14 px from the left, its right edge 80 px from the screen's, its bottom 16 px above the bar, 8 px gaps: the
       author's name (17 px bold), the caption (15 px, line height 1.4). The author's picture, Follow and the time are in
       the rail or nowhere; the handle and the three-dot menu are not on the screen (Share opens the menu). */
    ".bfp-feed.is-full .bfp-meta{position:absolute;left:14px;right:80px;bottom:16px;z-index:2;display:flex;flex-direction:column;gap:8px;text-shadow:0 1px 3px rgba(0,0,0,.85)}",
    /* the name stays a 44 px tap target; its box overhangs 12 px each way so the caption is 8 px under the words */
    ".bfp-feed.is-full .bfp-head{order:0;min-height:0;height:20px}",
    ".bfp-feed.is-full .bfp-who{min-height:44px;justify-content:center;margin:-12px 0}",
    ".bfp-feed.is-full .bfp-head .bfp-av-link,.bfp-feed.is-full .bfp-handle,.bfp-feed.is-full .bfp-head .bfp-follow,.bfp-feed.is-full .bfp-menu,.bfp-feed.is-full .bfp-time{display:none}",
    ".bfp-feed.is-full .bfp-name{color:#e6eaf5;font:800 17px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".bfp-feed.is-full .bfp-info{display:flex;flex-direction:column;gap:8px}",
    ".bfp-feed.is-full .bfp-info:empty{display:none}",
    ".bfp-feed.is-full .bfp-note{position:absolute;left:14px;right:80px;top:70px;z-index:3;padding:8px 10px;border-radius:10px;background:rgba(0,0,0,.6)}",
    ".bfp-feed.is-full .bfp-info .bfp-text{font-size:15px;line-height:1.4;color:#e6eaf5;max-height:5.6em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}",
    /* NAMED (Dec 19 2026, LX, the owner's descriptions mock-up): a description shows two lines; "more" opens the rest (scrolling past 40% of
       the screen in the full-screen feed) and "less" closes it. The button shows only when the text is longer than two lines.
       BEFORE a card showed the whole text and the full-screen feed four lines (the rule above), with no more or less. */
    ".bfp-text.bfp-clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
    ".bfp-text.bfp-clamp.is-open{display:block;-webkit-line-clamp:unset;overflow:visible}",
    ".bfp-feed.is-full .bfp-info .bfp-text.bfp-clamp{-webkit-line-clamp:2;max-height:2.8em}",
    ".bfp-feed.is-full .bfp-info .bfp-text.bfp-clamp.is-open{display:block;-webkit-line-clamp:unset;max-height:40vh;overflow-y:auto}",
    ".bfp-more{align-self:flex-start;margin:-4px 0 0;padding:0;border:0;background:none;color:#fff;font-family:inherit;font-size:13px;font-weight:800;line-height:1.4;cursor:pointer}",
    ".bfp-more[hidden]{display:none}",
    /* the rail: 10 px from the right edge, 60 px wide, its bottom 16 px above the bar, items 18 px apart: the author's
       picture (52 px, the cyan-to-violet gradient with initials when there is no photo) with the 22 px follow "+" on its
       bottom edge; Like, Talk, Tip BFC (gold, seen by a paid member; a free viewer's slot is kept, unseen, so nothing
       moves), Save, Share: each a 30 px filled white icon over a 12 px label (the count, or the word while the count is 0).
       NAMED (Nov 21 2026, FX2): BEFORE bottom:126px (210 above the pictured phone's bottom); AFTER bottom:16px, so the
       rail's bottom lines up with the caption block's, 100 px above the pictured phone's bottom (backend scripts/designSpec.js). */
    ".bfp-feed.is-full .bfp-actions{position:absolute;right:10px;bottom:16px;width:60px;z-index:2;flex-direction:column;flex-wrap:nowrap;align-items:center;gap:15px}",   // NAMED (Dec 10 2026, PB): the reference's 15 px between items. BEFORE gap:18px
    ".bfp-feed.is-full .bfp-act{flex-direction:column;justify-content:flex-start;gap:3px;width:60px;min-width:60px;min-height:61px;height:61px;padding:0;border-radius:0;color:#fff;font:700 13px/16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.7)}",   // NAMED (Dec 10 2026, PB): the 42 px icon, 3 px, the 13 px 700 word (the reference's .it): 61 px. BEFORE gap:4px, 50 px high, 600 12px, shadow .85
    ".bfp-feed.is-full .bfp-act:hover,.bfp-feed.is-full .bfp-act:focus-visible{background:transparent}",
    ".bfp-feed.is-full .bfp-act:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    /* NAMED (Dec 10 2026, PB): the icons are the 42 px .bfpb-ic (above). BEFORE ".bfp-feed.is-full .bfp-act svg{flex:none;width:30px;height:30px;
       filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))}" and ".bfp-feed.is-full .bfp-act:not(.bfp-tip) svg{fill:currentColor;stroke:none}" */
    ".bfp-feed.is-full .bfp-act .ic-desk{display:none}",
    ".bfp-feed.is-full .bfp-act .ic-phone{display:block}",
    ".bfp-feed.is-full .bfp-act.is-zero [data-count]{display:none}",
    ".bfp-feed.is-full .bfp-act.is-zero .bfp-word{display:inline}",
    ".bfp-feed.is-full .bfp-bagact{display:none}",   // FIX2 2026-12-29: a phone's post is as it was
    ".bfp-feed.is-full .bfp-rail-av{display:block;position:relative;flex:none;width:52px;height:52px}",
    ".bfp-feed.is-full .bfp-rail-pic{display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,var(--bf-accent-a, #22d3ee),var(--bf-accent-b, #8b5cf6));",
    "color:#0b1022;font:800 16px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-decoration:none;text-shadow:none}",
    ".bfp-feed.is-full .bfp-rail-pic img{width:100%;height:100%;object-fit:cover}",
    ".bfp-feed.is-full .bfp-badge{position:absolute;left:4px;top:22px;width:44px;height:44px;padding:0;margin:0;border:0;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfp-feed.is-full .bfp-badge-dot{position:absolute;left:11px;top:19px;width:22px;height:22px;border-radius:50%;background:var(--bf-accent-a, #22d3ee);color:#0b1022;display:flex;align-items:center;justify-content:center}",
    ".bfp-feed.is-full .bfp-badge[hidden]{display:none}",
    ".bfp-feed.is-full .bfp-tip{display:flex;visibility:hidden;color:#f5c46b}",
    /* NAMED (Nov 21 2026, FX2): a paid member sees Tip BFC (sending BizCash is members only); a free viewer's slot stays unseen */
    ".bfp-feed.is-full .bfp-tip.is-member{visibility:visible}",
    /* NAMED (Dec 10 2026, BZC): the coin image in the drawn coin's 30 px box (the rail's svg rule gave the drawing 30 x 30 and a drop shadow;
       the image gets the box only). BEFORE ".bfp-feed.is-full .bfp-tip svg{fill:#f5c46b;stroke:#0b1022}" */
    ".bfp-feed.is-full .bfp-tip .bf-coin{flex:none;width:40px;height:40px;object-fit:contain}",   // NAMED (Dec 10 2026, PB): 40 px in its 42 px slot. BEFORE 30px
    /* NAMED (Dec 10 2026, CT): an own post's Tip BFC is seen (and taps to its note); its tip count in gold, absolutely placed in the
       18 px gap under the 50 px slot, so nothing in the rail moves. BEFORE: none (an own post's slot stayed unseen). */
    ".bfp-feed.is-full .bfp-tip.is-own{visibility:visible;position:relative}",
    /* NAMED (Dec 11 2026, TP, board TPOwn): the count IS the label (the number only, in place of the words "Tip BFC"), gold #F2DC9A as the
       board. BEFORE ".bfp-feed.is-full .bfp-tip .bfp-tip-n{position:absolute;left:-6px;right:-6px;top:61px;font-size:11px;line-height:14px;
       font-weight:700;color:#f5c46b;text-align:center;white-space:nowrap}" ("12 tips" under the words) */
    ".bfp-feed.is-full .bfp-tip .bfp-tip-n{color:#F2DC9A}",
    /* NAMED (Dec 10 2026, PB): the own-post count stays under the coin: top 61px, in the 15 px gap under the 61 px slot. BEFORE top:50px */
    /* NAMED (Dec 11 2026, TP): the own-post note is gone (Tip BFC on your own post opens the wallet sheet). BEFORE "#bfp-own-tip{...}",
       "#bfp-own-tip[hidden]{display:none}", "#bfp-own-tip .bfp-own-s{...}" and "#bfp-own-tip .bf-coin{...}" */
    /* the product strip (a post that carries a listing; listing posts arrive in a later block) */
    ".bfp-feed.is-full .bfp-buy{display:flex;align-items:center;gap:10px;padding:8px;border-radius:14px;border:1px solid #2b3a6b;background:rgba(13,19,38,.82);text-shadow:none}",
    /* NAMED (Nov 21 2026, FX2): the strip is a link to the listing (/listing/<id>); the whole strip is the tap target */
    ".bfp-feed.is-full a.bfp-buy{color:inherit;text-decoration:none}",
    ".bfp-feed.is-full a.bfp-buy:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfp-feed.is-full .bfp-buy-tile.is-empty{display:block}",
    ".bfp-feed.is-full .bfp-buy-tile{flex:none;width:40px;height:40px;border-radius:10px;background:#1b2350;object-fit:cover}",
    ".bfp-feed.is-full .bfp-buy-txt{flex:1;min-width:0;display:flex;flex-direction:column}",
    ".bfp-feed.is-full .bfp-buy-title{font:600 13px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#e6eaf5;overflow-wrap:anywhere}",
    ".bfp-feed.is-full .bfp-buy-price{font:400 12px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#a9b3cc}",
    ".bfp-feed.is-full .bfp-buy-go{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:52px;height:34px;min-height:34px;padding:0 14px;border:0;border-radius:17px;background:var(--bf-accent-a, #22d3ee);color:#04121a;font:700 14px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-decoration:none}",
    /* NAMED (Nov 23 2026, P3-3): a Need without a photo: the board's dark navy with a teal glow (its text is in the caption) */
    ".bfp-feed.is-full .bfp-needbg{display:block;position:absolute;inset:0;background:radial-gradient(circle at 77% 28%,#123a4a 0,rgba(18,58,74,0) 52%),linear-gradient(180deg,#0b1230 0%,#080d22 50%,#070b1b 100%)}",
    ".bfp-feed.is-full .bfp-shade{position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(transparent,rgba(0,0,0,.72));pointer-events:none;z-index:1}",
    ".bfp-feed.is-full>.bfp-slide{display:flex;flex-direction:column;justify-content:center;padding:72px 16px 16px;overflow-y:auto}",
    ".bfp-feed.is-full>.bfp-end{flex:0 0 auto;padding:18px 0}",
    "}",
    /* Talk */
    "#bfp-talk-backdrop{position:fixed;inset:0;z-index:2147483200;background:rgba(2,4,12,.55)}",
    "#bfp-talk{position:fixed;z-index:2147483201;top:0;right:0;bottom:0;width:min(420px,100vw);box-sizing:border-box;display:flex;flex-direction:column;background:#0b1022;",
    "border-left:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.22);color:#e8e8ff;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;box-shadow:-18px 0 48px rgba(0,0,0,.5)}",
    "#bfp-talk[hidden],#bfp-talk-backdrop[hidden],#bfp-dialog[hidden],#bfp-viewer[hidden]{display:none}",
    "#bfp-talk .bfp-talk-grip{display:none}",
    "#bfp-talk .bfp-talk-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.08)}",
    "#bfp-talk h2{flex:1;margin:0;font-size:1.1rem;font-weight:800;color:#f4f7ff}",
    ".bfp-x{width:44px;height:44px;min-width:44px;border-radius:22px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#e8e8ff;display:flex;align-items:center;justify-content:center;cursor:pointer}",
    "#bfp-talk .bfp-talk-list{flex:1;overflow-y:auto;margin:0;padding:12px 16px;list-style:none;display:flex;flex-direction:column;gap:12px}",
    ".bfp-c{display:flex;flex-direction:column;gap:4px}",
    ".bfp-c.is-reply{margin-left:28px}",
    ".bfp-c-top{display:flex;align-items:center;gap:8px}",
    ".bfp-c-name{display:inline-flex;align-items:center;min-height:44px;min-width:44px;font-weight:800;font-size:.85rem;color:#f4f7ff;text-decoration:none}",
    ".bfp-c-time{font-size:.75rem;color:#8892b8}",
    ".bfp-c-body{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.92rem;line-height:1.45;color:#dfe5f5}",
    ".bfp-c.is-deleted .bfp-c-body{color:#8892b8;font-style:italic}",
    ".bfp-c-acts{display:flex;gap:4px}",
    ".bfp-c-act{min-height:44px;min-width:44px;padding:0 10px;border:0;border-radius:10px;background:transparent;color:#a9b3cc;font:700 .78rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    ".bfp-c-act:hover,.bfp-c-act:focus-visible{background:rgba(255,255,255,.06);outline:none}",
    "#bfp-talk .bfp-talk-form{display:flex;flex-direction:column;gap:6px;padding:12px 16px calc(12px + env(safe-area-inset-bottom, 0px));border-top:1px solid rgba(255,255,255,.08)}",
    ".bfp-replying{display:flex;align-items:center;gap:8px;font-size:.8rem;color:#a9b3cc}",
    ".bfp-replying[hidden]{display:none}",
    ".bfp-row{display:flex;gap:8px;align-items:flex-end}",
    ".bfp-input{flex:1;box-sizing:border-box;min-height:44px;max-height:140px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:#070b18;color:#e8e8ff;",
    "font:15px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;resize:none}",
    ".bfp-send{min-height:44px;padding:0 16px;border-radius:12px;border:0;background:var(--bf-accent-a, #22d3ee);color:#04121a;font:800 .9rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    ".bfp-send[disabled]{opacity:.55;cursor:default}",
    ".bfp-count{font-size:.75rem;color:#8e98c2;align-self:flex-end}",
    ".bfp-count.is-warn{color:#F2B66B}.bfp-count.is-max{color:#ff6b81}",   // NAMED (Dec 19 2026, LX). BEFORE none
    ".bfp-err{margin:0;font-size:.85rem;color:#fca5a5}",
    ".bfp-err:empty{display:none}",
    ".bfp-empty{margin:0;color:#8892b8;font-size:.9rem;text-align:center;padding:20px 0}",
    // NAMED (Nov 21 2026, P3-1B): the Talk members box and Edit post's Show in Google
    ".bfp-talk-members{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border-top:1px solid rgba(255,255,255,.1)}",
    "#bfp-talk .bfp-talk-members[hidden],#bfp-talk .bfp-talk-form[hidden]{display:none}",
    ".bfp-tm-h{margin:0;font-weight:800;color:#f4f7ff}",
    ".bfp-tm-join{align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;text-decoration:none}",
    ".bfp-seo{display:flex;flex-direction:column;gap:6px;margin-top:10px}",
    ".bfp-seo label{font-size:.82rem;font-weight:700;color:#c4cbe0}",
    ".bfp-seo .bfp-check{display:inline-flex;align-items:center;gap:10px;min-height:44px;font-size:.92rem}",
    ".bfp-seo .bfp-check input{width:20px;height:20px;accent-color:var(--bf-accent-a, #22d3ee)}",
    ".bfp-seo[hidden]{display:none}",
    // NAMED (Nov 25 2026, LR-4): Edit post's audience, Public or Followers, the composer's segment (44 px, the board's pill inside)
    ".bfp-aud-l{margin:10px 0 0;font-size:.82rem;font-weight:700;color:#c4cbe0}",
    ".bfp-aud{display:flex;box-sizing:border-box;height:44px;padding:0 3px;border-radius:12px;background:#0e1428;box-shadow:inset 0 0 0 1px #1e2848}",
    ".bfp-aud-o{position:relative;flex:1;display:flex;align-items:stretch;min-width:44px;padding:3px 0;box-sizing:border-box;cursor:pointer}",
    ".bfp-aud-o input{position:absolute;opacity:0;width:1px;height:1px;margin:0}",
    ".bfp-aud-f{display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;border-radius:9px;color:#a9b3cc;font-size:16px}",
    ".bfp-aud-o input:checked+.bfp-aud-f{background:#1a2244;color:#e6eaf5;font-weight:800}",
    ".bfp-aud-o input:focus-visible+.bfp-aud-f{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    /* NAMED (Dec 3 2026, CF1, board CFEdit): Edit post's Category (one row you swipe, the chosen one in view) and a Need's Where and When.
       The chips are the board's (36 px pills). */
    // NAMED (Dec 3 2026, CF1 STEP 9): flex:none. #bfp-dialog is a column flex of fixed height, and a row with overflow set may shrink to
    // nothing there (its automatic minimum height is 0): the chips were drawn in a 4 px row, clipped out of sight
    ".bfp-edit-cats{position:relative;flex:none;display:flex;gap:8px;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;padding:2px 0}",
    ".bfp-edit-when{display:flex;gap:8px;flex-wrap:wrap}",
    ".bfp-edit-chip{position:relative;flex:none;display:flex;cursor:pointer}",
    ".bfp-edit-chip input{position:absolute;opacity:0;width:1px;height:1px;margin:0}",
    ".bfp-edit-chip span{display:inline-flex;align-items:center;box-sizing:border-box;height:36px;padding:0 14px;border-radius:18px;border:1px solid #2b3a6b;background:rgba(14,20,40,.8);color:#c9d1e6;font:500 13.5px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;white-space:nowrap}",
    ".bfp-edit-chip input:checked+span{border-color:var(--bf-accent-a, #22d3ee);background:#0f2a3a;color:var(--bf-accent-a, #22d3ee)}",
    ".bfp-edit-chip input:focus-visible+span{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    "@media " + BREAKPOINT + "{",
    "#bfp-talk{top:auto;left:0;right:0;width:auto;height:72dvh;border-left:0;border-top:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.22);border-radius:22px 22px 0 0;box-shadow:0 -12px 40px rgba(0,0,0,.55)}",
    "#bfp-talk .bfp-talk-grip{display:block;align-self:center;width:40px;height:5px;margin-top:8px;border-radius:3px;background:rgba(255,255,255,.18)}",
    "#bfp-soon{left:0;right:0;top:auto;bottom:0;transform:none;width:auto;border-radius:22px 22px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom, 0px))}",
    "}",
    /* NAMED (Dec 12 2026, MS, boards ms-1 right phone, cm-1 and cm-2): Talk in the cosmic sheet's black glass with its star layer
       (COS_STARS, the same string), "N comments", the round X, avatar rows with a heart and count, a photo (92x118) or GIF (112 wide)
       under the text, and the input bar (a 42 px box with the photo and GIF buttons inside, the round 42 px send with the cyan edge).
       Scoped to #bfp-talk, so Edit post and the other dialogs that share .bfp-input, .bfp-send and .bfp-row are unchanged. font-family inherit.
       BEFORE: #bfp-talk background #0b1022, its edge rgba(accent,.22), the grip 40x5 rgba(255,255,255,.18), h2 "Talk" 1.1rem on the left,
       the X 44 px, rows of name, time, text and actions without an avatar or heart, the label "Add a comment" and "0 / 1000" always shown,
       the input #070b18 radius 12 and a "Send" text button (the rules above, unchanged for everything else). */
    "#bfp-talk{isolation:isolate;overflow:hidden;background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border-left:1px solid rgba(34,211,238,.28);color:#E6EAF5;font-family:inherit}",
    "#bfp-talk .bfp-talk-head{position:relative;justify-content:center;padding:12px 56px 8px;border-bottom:0}",
    "#bfp-talk h2{flex:none;font-size:15px;font-weight:700;color:#F2F4FA;text-align:center}",
    "#bfp-talk .bfp-talk-head .bfp-x{position:absolute;right:14px;top:50%;margin-top:-17px;width:34px;height:34px;min-width:34px;min-height:34px;padding:0;border-radius:17px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16);color:#F2F4FA}",
    // NAMED (Dec 14 2026, FXB): the close's invisible hit area is 44 x 44 (34 px button, 1 px border: its padding box 32 + 6 + 6). Drawn the same. BEFORE inset:-5px (42 x 42)
    "#bfp-talk .bfp-talk-head .bfp-x::before{content:\"\";position:absolute;inset:-6px}",
    "#bfp-talk .bfp-talk-list{gap:16px;padding:8px 8px 12px 16px;overscroll-behavior:contain}",
    "#bfp-talk .bfp-c{display:grid;grid-template-columns:34px minmax(0,1fr) 34px;column-gap:10px;align-items:start}",
    "#bfp-talk .bfp-c.is-reply{margin-left:44px;grid-template-columns:28px minmax(0,1fr) 34px}",
    "#bfp-talk .bfp-c-av{grid-column:1;width:34px;height:34px;border-radius:17px}",
    "#bfp-talk .bfp-c.is-reply .bfp-c-av{width:28px;height:28px;border-radius:14px;font-size:11px}",
    "#bfp-talk .bfp-c-av.is-none{background:rgba(255,255,255,.08)}",
    "#bfp-talk .bfp-c-main{grid-column:2;min-width:0;display:flex;flex-direction:column;gap:3px}",
    "#bfp-talk .bfp-c-top{gap:6px;min-height:18px}",
    // NAMED (Dec 14 2026, FXB): the name link's hit area gets its 44 px min-width back as an invisible ::after from the name's left edge, so the text and the
    // time beside it stay where they are. BEFORE no position and no ::after: a short name ("Rose") was a 30 x 44 target
    "#bfp-talk .bfp-c-name{position:relative;min-height:0;min-width:0;margin:-13px 0;padding:13px 0;font-weight:700;font-size:13.5px;color:#F2F4FA}",
    "#bfp-talk .bfp-c-name::after{content:\"\";position:absolute;left:0;top:0;bottom:0;width:100%;min-width:44px}",
    "#bfp-talk .bfp-c-time{font-size:12px;color:#8A93AD}",
    "#bfp-talk .bfp-c-body{font-size:14.5px;line-height:1.4;color:#E6EAF5}",
    "#bfp-talk .bfp-c-body:empty{display:none}",
    "#bfp-talk .bfp-c.is-deleted .bfp-c-body{color:#8A93AD}",
    "#bfp-talk .bfp-c-acts{gap:2px;margin:-10px 0 -12px -10px}",
    "#bfp-talk .bfp-c-act{padding:0 10px;font-family:inherit;font-weight:700;font-size:12.5px;color:#A9B3CC}",
    "#bfp-talk .bfp-c-like{grid-column:3;position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;width:34px;min-width:34px;min-height:44px;margin:-4px 0 0;padding:4px 0 0;border:0;background:transparent;color:#C9D3F0;font-family:inherit;font-size:11px;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    "#bfp-talk .bfp-c-like::before{content:\"\";position:absolute;inset:0 -5px}",
    "#bfp-talk .bfp-c-like svg{width:14px;height:14px;fill:currentColor;stroke:none}",
    "#bfp-talk .bfp-c-like span{color:#8A93AD}",
    "#bfp-talk .bfp-c-like[aria-pressed=true]{color:#22D3EE}",
    "#bfp-talk .bfp-c-like:focus-visible{outline:2px solid #22D3EE;outline-offset:2px;border-radius:8px}",
    "#bfp-talk .bfp-c-media{position:relative;display:block;margin:4px 0 2px;padding:0;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    "#bfp-talk .bfp-c-media img{display:block;width:100%;height:100%;object-fit:cover}",
    "#bfp-talk .bfp-c-media.is-photo{width:92px;height:118px;border-radius:10px}",
    "#bfp-talk .bfp-c-media.is-gif{width:112px;border-radius:12px}",
    "#bfp-talk .bfp-c-media:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
    ".bfp-gif-tag{position:absolute;left:6px;bottom:6px;padding:2px 5px;border-radius:5px;background:rgba(0,0,0,.72);color:#fff;font-family:inherit;font-weight:800;font-size:9.5px;line-height:1.1;letter-spacing:.02em;pointer-events:none}",
    "#bfp-talk .bfp-talk-form{gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom, 0px));background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border-top:1px solid rgba(34,211,238,.28)}",
    ".bfp-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}",
    "#bfp-talk .bfp-row{align-items:flex-end;gap:8px}",
    "#bfp-talk .bfp-box{flex:1;min-width:0;display:flex;align-items:flex-end;box-sizing:border-box;min-height:42px;border-radius:21px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16)}",
    "#bfp-talk .bfp-box:focus-within{border-color:rgba(34,211,238,.55)}",
    // NAMED (Dec 14 2026, FXB): the comment box's text area is 44 px tall to the touch: 2 px more transparent padding above and below, taken back by an
    // equal negative margin, so the text, the caret and the drawn box stay put (the cap 120 -> 124 to match; see the input listener).
    // BEFORE height:40px;min-height:40px;max-height:120px;padding:10px 4px 10px 16px and no margin (a 40 px tall target)
    "#bfp-talk .bfp-input{box-sizing:border-box;height:44px;min-height:44px;max-height:124px;padding:12px 4px 12px 16px;margin:-2px 0;border:0;border-radius:21px;background:transparent;color:#F2F4FA;font-family:inherit;font-size:14.5px;line-height:1.4}",
    "#bfp-talk .bfp-input::placeholder{color:#8A93AD;opacity:1}",
    "#bfp-talk .bfp-input:focus{outline:none}",
    // NAMED (Dec 14 2026, FXB): position:relative, so each tool's invisible ::before below is measured from it. BEFORE no position
    "#bfp-talk .bfp-tool{flex:none;position:relative;display:inline-flex;align-items:center;justify-content:center;width:36px;height:40px;min-width:36px;min-height:40px;padding:0;border:0;background:transparent;color:#E6EAF5;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    "#bfp-talk .bfp-tool:last-child{margin-right:6px}",
    "#bfp-talk .bfp-tool[hidden]{display:none}",
    // NAMED (Dec 14 2026, FXB): each tool (photo, GIF) is 44 x 44 to the touch: 2 px above and below (the box's border and 1 px past it) and 8 px to the
    // right (the box's border and 7 px of the 8 px gap before Send, whose own area takes the last 1 px), never over the text
    // box. With the GIF button shown, the photo's area does not reach over it (right:0). BEFORE no ::before: 36 x 40
    "#bfp-talk .bfp-tool::before{content:\"\";position:absolute;top:-2px;bottom:-2px;left:0;right:-8px}",
    // NAMED (Dec 14 2026, MGC): with GIF shown, Photo's tap area takes the last 8 px of the text box's (left -8px), so it is 44 x 44;
    // nothing moves or changes colour. BEFORE: "#bfp-talk .bfp-tool:has(~ .bfp-tool:not([hidden]))::before{right:0}" (36 x 44)
    "#bfp-talk .bfp-tool:has(~ .bfp-tool:not([hidden]))::before{right:0;left:-8px}",
    "#bfp-talk .bfp-tool:focus-visible{outline:2px solid #22D3EE;outline-offset:-2px;border-radius:10px}",
    "#bfp-talk .bfp-tool .bfp-gif-word{box-sizing:border-box;padding:1px 4px;border:1.6px solid currentColor;border-radius:4px;font-family:inherit;font-weight:800;font-size:10px;line-height:1.2}",
    "#bfp-talk .bfp-send{flex:none;width:42px;height:42px;min-width:42px;min-height:42px;padding:0;border-radius:21px;background:rgba(0,0,0,.55);border:1.5px solid #22D3EE;box-shadow:0 0 12px rgba(34,211,238,.16);color:#F2F4FA;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}",
    // NAMED (Dec 14 2026, FXB): Send is 44 x 44 to the touch (42 px, 1.5 px border: its padding box 39 + 2.5 + 2.5), drawn the same; its own
    // rule, so the declaration above stays as MS wrote it. BEFORE no position and no ::before (42 x 42)
    "#bfp-talk .bfp-send{position:relative}",
    "#bfp-talk .bfp-send::before{content:\"\";position:absolute;inset:-2.5px}",
    "#bfp-talk .bfp-tm-join{width:auto;height:auto;min-height:44px;padding:0 22px;border-radius:22px}",
    "#bfp-talk .bfp-count[hidden]{display:none}",
    "#bfp-talk .bfp-attach{display:flex;align-items:center;gap:12px;padding:2px 0 2px 2px}",
    "#bfp-talk .bfp-attach[hidden]{display:none}",
    "#bfp-talk .bfp-attach-pic{position:relative;flex:none;width:64px;height:80px;border-radius:10px;border:1.5px solid #22D3EE;box-sizing:border-box;overflow:visible}",
    "#bfp-talk .bfp-attach-pic img{display:block;width:100%;height:100%;object-fit:cover;border-radius:8.5px}",
    "#bfp-talk .bfp-attach-x{position:absolute;right:-9px;top:-9px;width:22px;height:22px;min-width:22px;min-height:22px;padding:0;border-radius:11px;background:#000;border:1px solid rgba(255,255,255,.3);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}",
    "#bfp-talk .bfp-attach-x::before{content:\"\";position:absolute;inset:-11px}",
    "#bfp-talk .bfp-attach-t{font-size:12.5px;color:#A9B3CC}",
    /* the GIF sheet (board cm-2 right): over Talk's lower part, 430 px */
    "#bfp-gifs{position:absolute;left:0;right:0;bottom:0;z-index:2;height:min(430px,calc(100% - 40px));box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:8px 12px 0;border-radius:22px 22px 0 0;background:rgba(0,0,0,.86);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border-top:1px solid rgba(34,211,238,.28);box-shadow:0 -10px 34px rgba(0,0,0,.5)}",
    "#bfp-gifs[hidden]{display:none}",
    "#bfp-gifs .bfp-gifs-grab{flex:none;align-self:center;position:relative;width:36px;height:4px;min-width:36px;min-height:4px;border-radius:2px;background:rgba(255,255,255,.3);border:0;padding:0}",   // NAMED (Dec 12 2026, MS): the phones' 44 px minimum no longer makes it a square (BEFORE no min-width, min-height or position)
    "#bfp-gifs .bfp-gifs-grab::before{content:\"\";position:absolute;inset:-14px -4px}",   // NAMED (Dec 12 2026, MS): its touch area, 44 x 32
    "#bfp-gifs .bfp-gifs-q{flex:none;display:flex;align-items:center;gap:8px;height:42px;padding:0 14px;box-sizing:border-box;border-radius:21px;background:rgba(0,0,0,.45);border:1.5px solid #22D3EE;box-shadow:0 0 12px rgba(34,211,238,.16);color:#E6EAF5}",
    "#bfp-gifs .bfp-gifs-q input{flex:1;min-width:0;height:100%;min-height:0;border:0;outline:0;background:transparent;color:#F2F4FA;font-family:inherit;font-size:15px}",
    "#bfp-gifs .bfp-gifs-q input::placeholder{color:#8A93AD;opacity:1}",
    "#bfp-gifs .bfp-gifs-chips{flex:none;display:flex;gap:6px;overflow-x:auto;padding:1px 0}",   // the app's one scrollbar rule (checkScrollbars): none of its own
    "#bfp-gifs .bfp-gifs-chip{flex:none;height:32px;min-height:32px;padding:0 12px;border-radius:16px;font-size:12.5px;font-weight:500;white-space:nowrap}",   // NAMED (Dec 12 2026, MS): min-height 32 as the board (BEFORE none: 44 on phones)
    "#bfp-gifs .bfp-gifs-note{flex:none;margin:0;font-size:12.5px;color:#A9B3CC}",
    "#bfp-gifs .bfp-gifs-note:empty{display:none}",
    "#bfp-gifs .bfp-gifs-grid{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-bottom:40px}",   // NAMED (Dec 12 2026, MS): the scroller only (BEFORE also columns:3;column-gap:6px, which with a fixed height sent the 7th GIF on into columns off the screen)
    "#bfp-gifs .bfp-gifs-cols{columns:3;column-gap:6px}",   // NAMED (Dec 12 2026, MS): the three columns, inside the scroller, so they grow down
    "#bfp-gifs .bfp-gif{display:block;width:100%;margin:0 0 6px;padding:0;border:0;border-radius:10px;overflow:hidden;background:rgba(255,255,255,.06);break-inside:avoid;cursor:pointer}",
    "#bfp-gifs .bfp-gif img{display:block;width:100%;height:100%;object-fit:cover}",
    "#bfp-gifs .bfp-gif:focus-visible{outline:2px solid #22D3EE;outline-offset:-2px}",
    "#bfp-gifs .bfp-gifs-by{position:absolute;left:0;right:0;bottom:0;margin:0;padding:22px 0 calc(10px + env(safe-area-inset-bottom, 0px));text-align:center;font-size:12px;color:#C9D3F0;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.86) 55%);pointer-events:none}",
    "@media " + BREAKPOINT + "{",
    "#bfp-talk{border-left:0;border-top:1px solid rgba(34,211,238,.28)}",
    "#bfp-talk .bfp-talk-grip{width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.3)}",
    "}",
    /* a small dialog (edit, delete) and the photo viewer */
    "#bfp-dialog-backdrop{position:fixed;inset:0;z-index:2147483250;background:rgba(2,4,12,.6)}",
    "#bfp-dialog-backdrop[hidden]{display:none}",
    // NAMED (Dec 3 2026, CF1): + max-height and overflow-y (Edit post grew Category, Where and When); a dialog that fits is unchanged
    "#bfp-dialog{position:fixed;z-index:2147483251;left:50%;top:50%;transform:translate(-50%,-50%);width:min(480px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow-y:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;",
    "padding:20px;border-radius:20px;background:#0b1022;border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.22);color:#e8e8ff;font-family:system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    "#bfp-dialog h2{margin:0;font-size:1.15rem;font-weight:800;color:#f4f7ff}",
    "#bfp-dialog p{margin:0;font-size:.92rem;line-height:1.5;color:#c4cbe0}",
    "#bfp-dialog textarea{min-height:140px;resize:vertical}",
    ".bfp-dlg-acts{display:flex;gap:10px;flex-wrap:wrap}",
    ".bfp-quiet{min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:transparent;color:#e8e8ff;font:700 .9rem system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
    ".bfp-danger{background:#f87171;color:#1a0505}",
    "#bfp-viewer{position:fixed;inset:0;z-index:2147483260;background:rgba(0,0,0,.94);display:flex;align-items:center;justify-content:center}",
    "#bfp-viewer img{max-width:100vw;max-height:100dvh;object-fit:contain}",
    "#bfp-viewer .bfp-x{position:absolute;top:calc(12px + env(safe-area-inset-top, 0px));right:12px;background:rgba(0,0,0,.5);color:#fff}",
    /* NAMED (Dec 11 2026, TP, boards TPOwn, TPOwnAll, TPSend and TPSent): the cosmic sheet, ONE shared sheet style (.bfcs-*, BFFeed.cosSheet) for
       the wallet sheet, the Tip sheet and later sheets (AU). Black glass, no gradients; the boards' values exactly; font-family inherit (no font
       added). BEFORE CF1's "#bfp-tip-back", "#bfp-tip" (#0d1328, the gradient Send) and "#bfp-tip-sent" rules (Dec 3 2026). */
    "@keyframes bfcs-in{from{transform:translateY(100%)}}@keyframes bfcs-fade{from{opacity:0}}",
    ".bfcs-dim{position:fixed;inset:0;z-index:2147483270;background:rgba(0,0,0,.35);animation:bfcs-fade .24s ease-out;transition:opacity .24s ease-in}",
    ".bfcs-dim.is-out{opacity:0}",
    ".bfcs{position:fixed;z-index:2147483271;left:0;right:0;bottom:0;margin:0 auto;max-width:480px;max-height:calc(100% - 24px);box-sizing:border-box;isolation:isolate;overflow:hidden;" +
      "display:flex;flex-direction:column;padding:10px 16px calc(24px + env(safe-area-inset-bottom, 0px));border-radius:22px 22px 0 0;background:rgba(0,0,0,.74);" +
      "-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border-top:1px solid rgba(34,211,238,.28);box-shadow:0 -10px 34px rgba(0,0,0,.5);" +
      "color:#E6EAF5;font-family:inherit;text-align:left;animation:bfcs-in .24s ease-out;transition:transform .24s ease-in}",
    ".bfcs.is-out{transform:translateY(100%)}",
    ".bfcs.is-drag{transition:none}",
    ".bfcs:focus{outline:none}",
    "@media (prefers-reduced-motion: reduce){.bfcs,.bfcs-dim{animation:none;transition:none}}",
    ".bfcs-grab{flex:none;width:40px;height:5px;border-radius:3px;background:rgba(255,255,255,.3);margin:0 auto 12px}",
    ".bfcs-x{position:absolute;right:14px;top:14px;z-index:1;width:34px;height:34px;padding:0;border-radius:17px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16);" +
      "box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfcs-x::before{content:\"\";position:absolute;inset:-5px}",
    ".bfcs-body{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}",
    ".bfcs-muted{color:#A9B3CC;font-size:12.5px}",
    ".bfcs .cbtn{background:rgba(0,0,0,.55);border:1.5px solid #22D3EE;color:#fff;box-shadow:0 0 12px rgba(34,211,238,.2);font-family:inherit;box-sizing:border-box;" +
      "display:flex;align-items:center;justify-content:center;width:100%;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfcs .cbtn:disabled{opacity:.6;cursor:default}",
    ".bfcs .cbtn .bf-coin{flex:none;object-fit:contain}",
    ".bfcs-chip{background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.16);color:#E6EAF5;font-family:inherit;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfcs-chip.is-on{border:1.5px solid #22D3EE;color:#fff;box-shadow:0 0 10px rgba(34,211,238,.22)}",
    ".bfcs-av{flex:none;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;font-weight:800;font-size:13px;color:#E6EAF5}",
    ".bfcs-av img{width:100%;height:100%;object-fit:cover}",
    ".bfcs-coin{text-align:center;margin-top:8px}",
    ".bfcs-coin .bf-coin{width:72px;height:72px;object-fit:contain}",
    ".bfcs-cap{text-align:center;margin-top:6px}",
    ".bfcs-bal{text-align:center;font-weight:800;font-size:34px;color:#fff;margin:2px 0 12px}",
    ".bfcs-bal span{font-size:16px;font-weight:700;color:#A9B3CC}",
    ".bfcs-bal.is-down{font-size:12.5px;font-weight:400;color:#A9B3CC;margin:12px 0 18px}",
    ".bfcs-tabs{display:flex;gap:6px;justify-content:center;margin-bottom:10px}",
    ".bfcs-tab{height:32px;padding:0 12px;border-radius:18px;font-size:12.5px;font-weight:500}",
    ".bfcs-sum{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}",
    ".bfcs-sum b{font-weight:700;font-size:13px;color:#fff}",
    ".bfcs-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin-bottom:54px}",
    ".bfcs-row{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.07)}",
    ".bfcs-row .bfcs-av{width:36px;height:36px;border-radius:18px}",
    ".bfcs-who{flex:1;min-width:0}",
    ".bfcs-who b{font-size:14px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".bfcs-who .bfcs-muted{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".bfcs-plus{flex:none;font-weight:800;font-size:15px;color:#fff;display:inline-flex;align-items:center;gap:5px}",
    ".bfcs-plus .bf-coin{width:18px;height:18px;object-fit:contain}",
    ".bfcs-foot{position:absolute;left:0;right:0;bottom:-2px}",
    ".bfcs-own .cbtn{height:48px;border-radius:24px;font-weight:700;font-size:15px}",
    ".bfcs-head{display:flex;align-items:center;gap:12px;margin:6px 0 16px}",
    ".bfcs-head .bfcs-av{width:48px;height:48px;border-radius:24px}",
    ".bfcs-head b{font-size:17px}",
    ".bfcs-amts{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}",
    ".bfcs-amt{flex:1 0 28%;height:46px;margin:0;padding:0;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-weight:800;font-size:16px}",
    ".bfcs-amt.is-on{box-shadow:0 0 12px rgba(34,211,238,.22)}",
    ".bfcs-amt .bf-coin{width:20px;height:20px;object-fit:contain}",
    ".bfcs-other{width:52px;min-width:0;padding:0;margin:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-weight:800;font-size:16px}",
    ".bfcs-other::placeholder{color:#E6EAF5;opacity:1}",
    ".bfcs-amt.is-on .bfcs-other::placeholder{color:#fff}",
    ".bfcs-amt:focus-within{outline:2px solid #22D3EE;outline-offset:2px}",
    ".bfcs-tipbal{margin:0 0 14px}",
    ".bfcs-err{margin:0 0 8px;font-size:12.5px;color:#fca5a5}",
    ".bfcs-err:empty{display:none}",
    ".bfcs-send .bfcs-foot{bottom:0}",
    ".bfcs-send .cbtn{height:50px;border-radius:25px;font-weight:800;font-size:16px;gap:8px}",
    ".bfcs-send .cbtn .bf-coin{width:24px;height:24px}",
    ".bfcs-send .bfcs-fine{text-align:center;margin-top:8px}",
    ".bfcs-note{position:fixed;z-index:2147483272;left:24px;right:24px;top:calc(120px + env(safe-area-inset-top, 0px));margin:0 auto;max-width:432px;box-sizing:border-box;" +
      "display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:16px;background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);" +
      "border:1.5px solid #22D3EE;box-shadow:0 0 16px rgba(34,211,238,.2);color:#E6EAF5;font-family:inherit;pointer-events:none;transition:opacity .4s ease-in}",
    ".bfcs-note.is-out{opacity:0}",
    ".bfcs-note .bf-coin{flex:none;width:28px;height:28px;object-fit:contain}",
    ".bfcs-note b{display:block;font-size:14.5px}",
    /* NAMED (Dec 11 2026, AU, boards AUPost, AULikes, AUComments, AU2Person, AU2Draft and AU2Select): Who engaged with this post and
       the Your audience sheets (.bfau-*), inside the shared cosmic sheet: the boards' values exactly (black glass chips and buttons, the
       cyan "Follows you" tag, the round Sales Agent mark with its own gradient); font-family inherit (no font added). BEFORE none. */
    ".bfau-h{font-weight:700;font-size:18px;color:#E6EAF5;margin:0 44px 4px 0}",
    ".bfau-sub{margin-bottom:10px}",
    ".bfau-chips{flex:none;display:flex;gap:6px;margin-bottom:6px;overflow-x:auto}",   // NAMED (Dec 11 2026, AU): the app's one scroll-bar rule (checkScrollbars S4); BEFORE this row hid its own bar (2 rules)
    ".bfau-chip{flex:none;height:32px;padding:0 11px;border-radius:18px;font-size:12.5px;font-weight:500;display:inline-flex;align-items:center;white-space:nowrap}",
    ".bfau-chip b{margin-left:4px;font-weight:700}",
    ".bfau-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}",
    ".bfau-row{display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.07)}",
    ".bfau-row .bfcs-av{width:40px;height:40px;border-radius:20px}",
    ".bfau-who{flex:1;min-width:0}",
    ".bfau-who b{font-size:14px;font-weight:700}",
    ".bfau-fy{font-weight:700;font-size:10.5px;color:#22D3EE;border:1px solid rgba(34,211,238,.45);border-radius:8px;padding:1px 6px;margin-left:6px;white-space:nowrap}",
    ".bfau-said{font-size:12.5px;color:#C9D1E6;margin-top:2px}",
    ".bfau-acts{flex:none;display:flex;gap:6px}",
    ".bfau-b{height:32px;margin:0;padding:0 13px;border-radius:16px;font-family:inherit;font-weight:700;font-size:12.5px;display:inline-flex;align-items:center;justify-content:center;gap:7px;box-sizing:border-box;" +
      "border:1px solid rgba(255,255,255,.16);color:#E6EAF5;background:rgba(0,0,0,.45);text-decoration:none;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfau-b.bfau-c{background:rgba(0,0,0,.55);border:1.5px solid #22D3EE;color:#fff;box-shadow:0 0 10px rgba(34,211,238,.2)}",
    ".bfau-b:disabled{opacity:.6;cursor:default}",
    ".bfau-b.is-big{height:40px;padding:0 14px;border-radius:20px;font-size:13.5px}",
    ".bfau-b.is-big.bfau-c{box-shadow:0 0 12px rgba(34,211,238,.2)}",
    ".bfau-hint{position:fixed;z-index:2147483200;font-weight:600;font-size:11.5px;color:#E6EAF5;background:rgba(0,0,0,.74);border:1px solid rgba(34,211,238,.4);padding:5px 9px;border-radius:10px;" +
      "white-space:nowrap;pointer-events:none;font-family:inherit;transition:opacity .4s ease-in}",
    ".bfau-hint.is-out{opacity:0}",
    ".bfau-sales{flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;background:linear-gradient(135deg,rgba(0,229,255,.18),rgba(168,85,247,.22));" +
      "border:1.5px solid rgba(0,229,255,.5);width:34px;height:34px;box-shadow:0 0 11px rgba(0,229,255,.18),0 0 17px rgba(168,85,247,.12)}",
    ".bfau-sales svg{width:16px;height:16px;opacity:.85;display:block}",
    ".bfau-sales.is-24{width:24px;height:24px;box-shadow:0 0 8px rgba(0,229,255,.18),0 0 12px rgba(168,85,247,.12)}",
    ".bfau-sales.is-24 svg{width:11px;height:11px}",
    ".bfau-sales.is-36{width:36px;height:36px;box-shadow:0 0 12px rgba(0,229,255,.18),0 0 18px rgba(168,85,247,.12)}",
    ".bfau-sales.is-36 svg{width:17px;height:17px}",
    /* SL 2026-12-26: SIGNAL LIFT on your own published posts (the approved spec-23): the Reach pill with its ring, the Reach sheet (on the
       shared sheet, BFFeed.cosSheet) and the toasts. The lift gradient is the design's own three colours. No font added. BEFORE none.
       FIX1 2026-12-28: no gear on a post, on phone or desktop (the owner: the standard, basic layout); Signal Lift is reached from Reach's sheet and
       Settings, and nothing else moved. BEFORE: .bfsl-gear, a 40 px round link at the top right of your own post (SL). */
    ".bfsl-reach{align-self:flex-start;display:inline-flex;align-items:center;gap:9px;height:38px;min-height:38px;margin:0;padding:0 14px 0 6px;border-radius:19px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.18);color:#F2F4FA;font-family:inherit;font-weight:800;font-size:13px;line-height:1;position:relative;text-shadow:none;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bfp-info>.bfsl-reach:not(:first-child){margin-top:10px}",
    ".bfp-feed.is-full .bfp-info>.bfsl-reach{margin-top:0}",
    ".bfsl-reach::before{content:\"\";position:absolute;inset:-4px}",
    ".bfsl-reach svg{width:28px;height:28px}",
    ".bfsl-reach.is-lifted{background:linear-gradient(#0b0d1a,#0b0d1a) padding-box,linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF) border-box;border:1.5px solid transparent}",
    ".bfsl-tag{font-weight:800;font-size:10.5px;letter-spacing:.12em;padding:2px 7px;border-radius:8px;background:linear-gradient(90deg,#22D3EE,#7C5CFF);color:#05070F;margin-left:4px}",
    ".bfsl-reach:focus-visible,.bfsl-go:focus-visible{outline:2px solid var(--bf-accent-a, #22d3ee);outline-offset:2px}",
    ".bfsl-go{display:inline-flex;align-items:center;margin-top:10px;height:36px;min-height:36px;padding:0 14px;border-radius:18px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070F;font-family:inherit;font-weight:800;font-size:13px;text-decoration:none;position:relative}",
    ".bfsl-go::before{content:\"\";position:absolute;inset:-4px}",
    ".bfsl-toast{position:fixed;left:12px;right:12px;top:calc(104px + env(safe-area-inset-top, 0px));z-index:2147483260;max-width:420px;margin:0 auto;box-sizing:border-box;padding:12px 14px;border-radius:14px;background:rgba(10,12,24,.96);border:1px solid rgba(255,255,255,.14);color:#F2F4FA;font-family:inherit;font-size:13.5px;line-height:1.5;text-align:left;transform:translateY(-16px);opacity:0;transition:.25s}",
    ".bfsl-toast.is-on{transform:none;opacity:1}",
    ".bfsl-toast.is-g{background:linear-gradient(#0b0d1a,#0b0d1a) padding-box,linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF) border-box;border:1.5px solid transparent}",
    ".bfsl-toast .bfsl-go{margin-top:8px;height:32px;min-height:32px;padding:0 12px;border-radius:16px;font-size:12.5px}",
    ".bfsl-toast .bfsl-go::before{inset:-6px 0}",
    ".bfcs.bfsl-sheet{height:auto!important;max-height:86%;padding:16px 16px 0;background:#0a0c18;border-top:1px solid rgba(255,255,255,.14);color:#F2F4FA;font-size:16px;line-height:1.5}",
    ".bfsl-sheet>svg,.bfsl-sheet>.bfcs-grab{display:none}",
    ".bfsl-sheet .bfcs-x::before{content:\"\";position:absolute;inset:-5px}",
    ".bfsl-sheet .bfcs-x{width:36px;height:36px;min-width:36px;min-height:36px;border-radius:18px;border-color:rgba(255,255,255,.15);background:rgba(255,255,255,.04)}",
    ".bfsl-sheet .bfcs-body{flex:0 1 auto}",
    ".bfsl-h{margin:0;min-height:36px;display:flex;align-items:center;flex:none;font-weight:800;font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:var(--bf-accent-a, #22d3ee)}",
    ".bfsl-sheet .bfcs-list{flex:0 1 auto;margin:0;padding:10px 0 calc(24px + env(safe-area-inset-bottom, 0px))}",
    ".bfsl-small{font-size:13px;color:#8A93AD}",
    ".bfsl-score{display:flex;justify-content:space-between;align-items:baseline}",
    ".bfsl-score strong{font-size:30px;line-height:1}",
    ".bfsl-meter{height:10px;border-radius:5px;background:rgba(255,255,255,.08);position:relative;margin:10px 0 6px}",
    ".bfsl-meter i{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);transition:width .4s}",
    ".bfsl-meter b{position:absolute;top:-4px;bottom:-4px;left:calc(100% - 2px);width:2px;background:#fff;border-radius:1px}",
    ".bfsl-grid,.bfsl-stats{display:grid;gap:6px}",
    ".bfsl-grid{grid-template-columns:repeat(4,1fr);margin:10px 0 14px}",
    ".bfsl-stats{grid-template-columns:repeat(3,1fr);margin-bottom:6px}",
    ".bfsl-grid div,.bfsl-stats div{min-width:0;padding:8px 6px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);text-align:center;font-size:11px;color:#8A93AD}",
    ".bfsl-stats div{padding:10px 6px;border-radius:12px}",
    ".bfsl-grid b,.bfsl-stats b{display:block;font-size:16px;color:#F2F4FA}",
    ".bfsl-stats b{font-size:20px}",
    ".bfsl-lbl{font-weight:800;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8A93AD;margin:4px 0 8px}",
    ".bfsl-steps{list-style:none;margin:0 0 14px;padding:0}",
    ".bfsl-steps li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.09);font-size:13.5px;overflow-wrap:anywhere}",
    ".bfsl-steps .bfsl-small{display:block}",
    ".bfsl-dot{flex:none;width:18px;height:18px;border-radius:9px;border:1.5px solid rgba(255,255,255,.25);margin-top:2px;display:grid;place-items:center;box-sizing:border-box}",
    ".is-done .bfsl-dot{border:0;background:linear-gradient(135deg,#22D3EE,#7C5CFF)}",
    ".is-done .bfsl-dot::after{content:\"\";box-sizing:border-box;width:9px;height:6px;border:2px solid #05070F;border-top:0;border-right:0;transform:rotate(-45deg) translate(1px,-1px)}",
    ".bfsl-off{padding:14px;border-radius:14px;border:1px dashed rgba(255,255,255,.2);font-size:13.5px;color:#C9D1E6;margin-bottom:14px}",
    ".bfsl-serp{border-radius:12px;background:#fff;color:#202124;padding:12px 14px;font-family:inherit;overflow-wrap:anywhere}",
    ".bfsl-serp .u{font-size:12px;color:#4d5156}",
    ".bfsl-serp .t{font-size:17px;color:#1a0dab;margin:2px 0 4px;line-height:1.25}",
    ".bfsl-serp .d{font-size:13px;color:#4d5156;line-height:1.45}",
    ".bfsl-serp .row{display:flex;gap:10px;margin-top:6px}",
    ".bfsl-serp img{width:86px;height:110px;border-radius:8px;flex:none;object-fit:cover}",
    "@media (prefers-reduced-motion:reduce){.bfsl-toast,.bfsl-meter i{transition:none}}"
  ].join("");

  function addStyle() {
    if (document.getElementById("bf-feed-style")) return;
    var st = document.createElement("style");
    st.id = "bf-feed-style";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* NAMED (Nov 21 2026, P3-2): the Verified badge (scripts/bf-verified.js), inside the name after its text; "" when the API says null */
  function vb(reason) { return window.bfVerified ? window.bfVerified.html(reason) : ""; }

  /* ── one post ── */
  var posts = {};   // id -> the post as last answered
  /* PIFX 2026-12-21: a member photo carries its member's id, so scripts/bf-avatar.js (loaded here once) gives it the member's
     shape and ring (Live, a new post). BEFORE: none */
  function avAttr(id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) return "";
    if (!window.BFAvatar && !document.getElementById("bfAvJs")) { var s = document.createElement("script"); s.id = "bfAvJs"; s.src = "/scripts/bf-avatar.js"; document.head.appendChild(s); }
    return ' data-bf-av="' + String(id).toLowerCase() + '"';
  }
  function avatarHtml(a, cls) {
    var initial = esc(String((a && a.name) || "?").replace(/^@/, "").charAt(0).toUpperCase()), av = avAttr(a && a.id);
    return safeUrl(a && a.avatar_url) ? '<img class="' + cls + '"' + av + ' src="' + esc(a.avatar_url) + '" alt="">' : '<span class="' + cls + '"' + av + ' aria-hidden="true">' + initial + '</span>';
  }
  /* NAMED (Nov 20 2026, FX1): the rail (a phone's full-screen feed, the approved design) also carries the author's picture with
     the follow "+", the Tip BFC slot (kept, unseen: tipping arrives in P2-5, for paid members), a word under a count of 0, and
     the filled Share arrow. A desktop card shows none of these, as before (their CSS hides them there). */
  function initials(name) {
    var w = String(name || "?").replace(/^@/, "").trim().split(/\s+/).filter(Boolean);
    return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase();
  }
  /* FIX2 2026-12-29: the bag's place, one maker for the phone's (above the photo) and the desktop card's (in the row, after Share). BEFORE: written in railAvatar, the phone's only */
  function bagSlot(p, cls) {
    var a = p.author || {}, me = myId();
    if (!/^[0-9a-f-]{36}$/i.test(String(a.id || ""))) return "";
    setTimeout(bagSlots, 0);
    return '<span class="' + cls + '"' + (p.mine === true || (me && a.id === me) ? ' data-bag-own="1"' : "") + ' data-bag-for="' + esc(a.id) + '" data-bag-post="' + esc(p.id) + '" data-bag-name="' + esc(a.name || "this member") + '"></span>';
  }
  function railAvatar(p) {
    var a = p.author || {}, me = myId();
    var pic = safeUrl(a.avatar_url) ? '<img' + avAttr(a.id) + ' src="' + esc(a.avatar_url) + '" alt="">' : '<span' + avAttr(a.id) + ' aria-hidden="true">' + esc(initials(a.name)) + '</span>';
    var canFollow = !!me && !p.mine && !p.following && a.id !== me;
    // PIFX 2026-12-21 (spec-09): a slot above the photo for the member's donation bag (bagSlots fills it when their support is on;
    // it sits outside the rail's flow, so nothing in the rail moves). BEFORE: none
    // FIX1 2026-12-28: your own posts too, in the same spot (data-bag-own): your tap opens your Gifts page. BEFORE: && a.id !== me, so you never saw your own bag
    var slot = bagSlot(p, "bfp-bagslot");
    return '<span class="bfp-rail-av">' + slot + '<a class="bfp-rail-pic" href="' + esc(safeUrl(a.link) || "#") + '" aria-label="' + esc(a.name || "A member") + '\'s profile">' + pic + '</a>' +
      (canFollow ? '<button type="button" class="bfp-badge" data-follow="' + esc(a.id) + '" aria-label="Follow ' + esc(a.name || "this member") + '"><span class="bfp-badge-dot">' + svg(ICON.plus, 14) + '</span></button>' : "") +
      '</span>';
  }
  /* PIFX 2026-12-21 (spec-09): the post screen's bag. When the post's member has their support page on, their bag sits above their
     photo at the top of the right column; its sheet is USD only ("Support <name>", the USD tag, and the line that the coin is for
     BizCash). The coin is unchanged. BEFORE: none */
  var bagSupport = {};
  function bagSlots() {
    var slots = document.querySelectorAll(".bfp-bagslot:not([data-done]),.bfp-bagact:not([data-done])")   // FIX2 2026-12-29: + the desktop card's. BEFORE: the first only
     ;
    if (!slots.length) return;
    if (!document.getElementById("bfp-bag-css")) {
      var st = document.createElement("style"); st.id = "bfp-bag-css";
      st.textContent = ".bfp-rail-av{position:relative}.bfp-bagslot{position:absolute;left:50%;bottom:calc(100% + 12px);transform:translateX(-50%);z-index:2}.bfp-bagslot:empty{display:none}";
      document.head.appendChild(st);
    }
    Array.prototype.forEach.call(slots, function (slot) {
      slot.setAttribute("data-done", "1");
      var id = slot.getAttribute("data-bag-for");
      if (!bagSupport[id]) bagSupport[id] = fetch(api() + "/api/support/of/" + encodeURIComponent(id)).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
      bagSupport[id].then(function (d) {
        if (!d || !d.on || !(d.links || []).length || !slot.isConnected) return;
        bagJs().then(function (B) {
          var name = slot.getAttribute("data-bag-name"), own = slot.hasAttribute("data-bag-own"), row = slot.className === "bfp-bagact", b = B.bag({ size: row ? 40 : 46, label: own ? "Your support bag. Open your Gifts." : "Support " + name + " with real money" });
          b.addEventListener("click", function () {
            if (own) { location.href = "/gifts.html"; return; }   // FIX1 2026-12-28: BEFORE: none
            B.openSheet({ usdOnly: true, win: row, name: name, links: d.links, recipientId: id, context: "post", refId: slot.getAttribute("data-bag-post"), bagEl: b });
          });
          slot.appendChild(b);
        }).catch(function () { /* the rail stays as it was */ });
      });
    });
  }
  function bagJs() {
    if (window.BFBag) return Promise.resolve(window.BFBag);
    return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-bag.js"; s.onload = function () { ok(window.BFBag); }; s.onerror = no; document.head.appendChild(s); });
  }
  function act(kind, count, word, label, pressed, icon) {
    var zero = !(Number(count) > 0);
    return '<button type="button" class="bfp-act' + (zero ? " is-zero" : "") + '" data-act="' + kind + '"' + (pressed === undefined ? "" : ' aria-pressed="' + !!pressed + '"') +
      ' aria-label="' + label + '">' + icon + '<span data-count="' + kind + '">' + n(count) + '</span><span class="bfp-word" aria-hidden="true">' + word + '</span></button>';
  }
  /* NAMED (Nov 21 2026, FX2): Tip BFC. BEFORE always disabled, out of the tab order and hidden from readers (its slot kept).
     AFTER the same for a free viewer or while the tier is unknown; a paid member's (bfAccess tier "member") is seen, gold, and
     opens the Coming soon sheet (the tip itself arrives in a later block). Nothing moves either way: the slot is always there. */
  var MEMBER = null;
  /* NAMED (Dec 3 2026, CF1): the button works (seen, gold) only when the viewer is a paid member AND the post says can_tip (lib/postTips.js:
     the author a member, not a test account, not the viewer). Otherwise its slot stays, unseen, exactly as a free viewer's does, so
     the rail never moves. BEFORE tipHtml() took no post and every post showed it to a member. */
  /* NAMED (Dec 10 2026, CT): on the member's OWN post the same slot shows the coin and "Tip BFC" with the post's tip count under it in
     gold ("12 tips", "1 tip", "0 tips"; no number when the server could not read it), from own_tips (lib/postTips.js ownTipsFor: only
     ever in the owner's own copy of the post). The count sits in the 18 px gap under the slot (absolutely placed), so the rail does
     not move at all. NAMED (Dec 11 2026, TP): tapping it opens the wallet sheet (ownSheet); the count is the label. BEFORE the tap showed
     a 3 s note (removed in TP, words and all). BEFORE an own post's slot was kept, unseen and disabled, like a free viewer's. */
  function tipCount(c) { return Number(c) === 1 ? "1 tip" : n(c) + " tips"; }
  function tipHtml(p) {
    var own = p && p.mine === true && p.own_tips && typeof p.own_tips === "object" ? p.own_tips : null;
    if (own) {
      var has = typeof own.count === "number";
      return '<button type="button" class="bfp-act bfp-tip is-own" data-act="tip" data-own="1" aria-label="' + esc("Tip BFC" + (has ? ", " + tipCount(own.count) : "")) + '">' + pbCoin() +
        // NAMED (Dec 11 2026, TP, board TPOwn): the label is the count, the number only (the words when it could not be read).
        // BEFORE '<span>Tip BFC</span>' + (has ? '<span class="bfp-tip-n">' + esc(tipCount(own.count)) + '</span>' : "")
        (has ? '<span class="bfp-tip-n">' + esc(n(own.count)) + '</span>' : '<span>Tip BFC</span>') + '</button>';
    }
    var can = !!(p && p.can_tip === true);
    return MEMBER === true && can
      ? '<button type="button" class="bfp-act bfp-tip is-member" data-act="tip" data-tip="1" aria-label="Tip BFC">' + pbCoin() + '<span>Tip BFC</span></button>'
      : '<button type="button" class="bfp-act bfp-tip" data-act="tip"' + (can ? ' data-tip="1"' : "") + ' disabled tabindex="-1" aria-hidden="true">' + pbCoin() + '<span>Tip BFC</span></button>';
  }
  function setMember(on) {
    MEMBER = on === true;
    Array.prototype.forEach.call(document.querySelectorAll(".bfp-tip"), function (b) {
      if (b.classList.contains("is-own")) return;   // NAMED (Dec 10 2026, CT): an own post's slot is always seen and tappable
      var live = MEMBER && b.getAttribute("data-tip") === "1";   // NAMED (Dec 3 2026, CF1): + the post's can_tip
      b.classList.toggle("is-member", live);
      b.disabled = !live;
      if (live) { b.removeAttribute("tabindex"); b.removeAttribute("aria-hidden"); b.setAttribute("aria-label", "Tip BFC"); }
      else { b.setAttribute("tabindex", "-1"); b.setAttribute("aria-hidden", "true"); b.removeAttribute("aria-label"); }
    });
  }
  function watchAccess(tries) {
    if (window.bfAccess && window.bfAccess.ready) { window.bfAccess.ready.then(function (a) { setMember(!!a && a.tier === "member"); }); return; }
    if (tries > 0) setTimeout(function () { watchAccess(tries - 1); }, 250);
  }
  /* NAMED (Nov 21 2026, FX2): the product strip, whenever a post carries a linked listing (p.listing from lib/posts.js: id,
     title, price_bfc, an optional photo and link, /listing/<slug or id>, only while the listing is active). The whole strip is
     one link that opens the listing (listing.html); the Buy pill is its label, so the tap target is the strip. */
  function stripHtml(p) {
    var L = p && p.listing;
    if (!L || typeof L.id !== "string" || !L.id) return "";
    var tile = safeUrl(L.photo) ? '<img class="bfp-buy-tile" src="' + esc(L.photo) + '" alt="">' : '<span class="bfp-buy-tile is-empty" aria-hidden="true"></span>';
    var price = Number(L.price_bfc) > 0 ? n(L.price_bfc) + " BFC" : "";
    var href = typeof L.link === "string" && /^\/listing\/[^\/?#]+$/.test(L.link) ? L.link : "/listing/" + encodeURIComponent(L.id);
    return '<a class="bfp-buy" href="' + esc(href) + '" aria-label="Buy ' + esc(L.title || "this listing") + (price ? ", " + price : "") + '">' + tile +
      '<span class="bfp-buy-txt"><span class="bfp-buy-title">' + esc(L.title || "A listing") + '</span>' + (price ? '<span class="bfp-buy-price">' + price + '</span>' : "") + '</span>' +
      '<span class="bfp-buy-go" aria-hidden="true">Buy</span></a>';
  }
  /* NAMED (Nov 23 2026, P3-3): the intent line, the Need backdrop and the I can help strip */
  var WHEN_WORDS = { today: "Today", week: "This week" };
  var HELP = { title: "You offer this nearby", sub: "Reply privately with your work", go: "I can help" };
  var TARGET = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>';
  function isFound(p) { return !!(p && p.intent === "need" && p.need && p.need.found); }
  function kindHtml(p) {
    var cat = p.category && typeof p.category.name === "string" ? p.category.name : "";
    // NAMED (Nov 25 2026, H1, the owner's board "Home: Local"): a post from the Local feed carries local { area, distance_label }:
    // its line is "Category · Area · Distance" ("Hair and Beauty · North Park · 0.8 mi"), a Need's after its tag
    if (p.local && typeof p.local === "object") {
      var lp = [cat, typeof p.local.area === "string" ? p.local.area : "", typeof p.local.distance_label === "string" ? p.local.distance_label : ""].filter(Boolean);
      var lf = isFound(p);
      if (p.intent === "need") return '<div class="bfp-kind is-need is-local"><span class="bfp-tag' + (lf ? " is-found" : "") + '">' + (lf ? "FOUND" : "NEED") + '</span>' +
        (lp.length ? '<span class="bfp-kmeta">' + esc(lp.join(" · ")) + '</span>' : "") + '</div>';
      return lp.length ? '<div class="bfp-kind is-share is-local"><span class="bfp-kmeta">' + esc(lp.join(" · ")) + '</span></div>' : "";
    }
    if (p.intent === "need") {
      var N = p.need || {};
      var parts = [cat, typeof N.city === "string" ? N.city : "", WHEN_WORDS[N.when] || ""].filter(Boolean);
      return '<div class="bfp-kind is-need"><span class="bfp-tag' + (isFound(p) ? " is-found" : "") + '">' + (isFound(p) ? "FOUND" : "NEED") + '</span>' +
        (parts.length ? '<span class="bfp-kmeta">' + esc(parts.join(" \u00b7 ")) + '</span>' : "") + '</div>';
    }
    if (p.intent !== "offer" && cat) return '<div class="bfp-kind is-share"><span class="bfp-kmeta">' + esc(cat) + '</span></div>';
    return "";
  }
  function helpHtml(p) {
    if (!p || p.intent !== "need" || p.can_help !== true || p.mine || isFound(p)) return "";
    var who = (p.author && p.author.name) || "the poster";
    return '<button type="button" class="bfp-help" aria-label="' + esc(HELP.go + ": reply privately to " + who + " with your work") + '"><span class="bfp-help-i">' + TARGET + '</span>' +
      '<span class="bfp-help-txt"><span class="bfp-help-t">' + HELP.title + '</span><span class="bfp-help-s">' + HELP.sub + '</span></span><span class="bfp-help-go" aria-hidden="true">' + HELP.go + '</span></button>';
  }
  /* NAMED (Dec 10 2026, PB, the owner's board post-buttons.html): the reference's filled shapes (its H, C with three dots, S and R paths,
     viewBox 24), each in a 42 px .bfpb-ic; the Tip BFC coin at 40 px in the same 42 px slot (pbCoin); the maroon gradient and the cosmic
     pattern defined once in the page (pbDefs, the reference's defs with bfpb- ids). BEFORE svg(ICON.like|talk|save, 22) and, for Share,
     svg(ICON.share, 22) as .ic-desk with svg(ICON.shareFill, 22) as .ic-phone; the coin at 30 px; the Save word in a bare span. */
  var PB_PATH = {
    like: "M12 21.2C11.4 21.2 2.5 15.6 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4 .9 4.4 2.3 1-1.4 2.6-2.3 4.4-2.3 2.8 0 5.1 2.3 5.1 5.3 0 6.7-8.9 12.3-9.5 12.3z",
    talk: "M12 3C6.5 3 2.2 6.6 2.2 11.2c0 2.5 1.3 4.7 3.4 6.2-.2 1.3-.9 2.6-1.9 3.6 2-.1 3.8-.9 5-2 1 .3 2.1.4 3.3.4 5.5 0 9.8-3.7 9.8-8.2S17.5 3 12 3z",
    save: "M6 2.6h12c.9 0 1.6.7 1.6 1.6v17.2c0 .7-.8 1.1-1.4.7L12 17.6l-6.2 4.5c-.6.4-1.4 0-1.4-.7V4.2c0-.9.7-1.6 1.6-1.6z",
    share: "M13.6 3.4c-.5-.5-1.4-.1-1.4.6v3.6C6.6 8.3 3 12.3 2.4 18.8c-.1.7.8 1.1 1.3.5 2.1-2.6 4.8-3.9 8.5-4v3.8c0 .7.9 1.1 1.4.6l7.9-7.6c.3-.3.3-.9 0-1.2z"
  };
  var PB_DOTS = '<circle cx="7.6" cy="11.2" r="1.35" fill="#0b0b12"/><circle cx="12" cy="11.2" r="1.35" fill="#0b0b12"/><circle cx="16.4" cy="11.2" r="1.35" fill="#0b0b12"/>';
  /* NAMED (Dec 11 2026, GL): the heart and the bookmark carry the board's glass layers (one <use> of the shared copy in PB_DEFS) and their edge
     drawn last, both shown only when pressed (CSS above), with shape-rendering geometricPrecision; Talk and Share are unchanged.
     BEFORE every icon was '<svg viewBox="0 0 24 24" focusable="false"><path d="' + PB_PATH[kind] + '"/>' + (talk's dots) + '</svg>' */
  function pbIcon(kind) {
    var glass = kind === "like" || kind === "save";
    return '<span class="bfpb-ic" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"' + (glass ? ' shape-rendering="geometricPrecision"' : '') + '><path class="bfpb-base" d="' + PB_PATH[kind] + '"/>' + (kind === "talk" ? PB_DOTS : "") +
      (glass ? '<use class="bfpb-gl" href="#bfpb-gl-' + kind + '"/><path class="bfpb-edge bfpb-edge-' + kind + '" d="' + PB_PATH[kind] + '"/>' : '') + '</svg></span>';
  }
  function pbCoin() { return '<span class="bfpb-coin" aria-hidden="true">' + coinImg(40) + '</span>'; }
  var PB_DEFS = '<svg id="bfpb-defs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="bfpb-maroon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3A0410"/><stop offset=".45" stop-color="#5E0A1D"/><stop offset=".6" stop-color="#76122A"/><stop offset="1" stop-color="#8E1C33"/></linearGradient>' +
    '<radialGradient id="bfpb-neb" cx="38%" cy="35%" r="75%"><stop offset="0" stop-color="#2A1B4D"/><stop offset=".45" stop-color="#151028"/><stop offset="1" stop-color="#07060D"/></radialGradient>' +
    '<radialGradient id="bfpb-neb2" cx="70%" cy="72%" r="40%"><stop offset="0" stop-color="#0E3A4A" stop-opacity=".8"/><stop offset="1" stop-color="#0E3A4A" stop-opacity="0"/></radialGradient>' +
    /* NAMED (Dec 11 2026, GL, glass.html NEW): the glass layers, copied exactly from the board (its ids prefixed bfpb- so nothing collides):
       the gloss and shade gradients, the heart and bookmark clips, and the two layer groups pbIcon uses. BEFORE the pattern bfpb-cosmic
       (bfpb-neb, bfpb-neb2 and 8 star dots: 8.2/6.1 .38, 15.4/8.7 .26, 10.9/12.6 .22, 14.1/15.2 .34, 7.4/17.3 .2, 16.9/4.4 .18, 12.3/4.9 .16, 9.6/9.4 .14) */
    '<linearGradient id="bfpb-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".55" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="bfpb-shade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient><clipPath id="bfpb-ch"><path d="M12 21.2C11.4 21.2 2.5 15.6 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4 .9 4.4 2.3 1-1.4 2.6-2.3 4.4-2.3 2.8 0 5.1 2.3 5.1 5.3 0 6.7-8.9 12.3-9.5 12.3z"/></clipPath><clipPath id="bfpb-cs"><path d="M6 2.6h12c.9 0 1.6.7 1.6 1.6v17.2c0 .7-.8 1.1-1.4.7L12 17.6l-6.2 4.5c-.6.4-1.4 0-1.4-.7V4.2c0-.9.7-1.6 1.6-1.6z"/></clipPath><g id="bfpb-gl-like"><g clip-path="url(#bfpb-ch)"><rect width="24" height="24" fill="url(#bfpb-shade)"/><ellipse cx="8.2" cy="6.9" rx="4.6" ry="2.9" transform="rotate(-24 8.2 6.9)" fill="url(#bfpb-gloss)"/><ellipse cx="16.6" cy="6.6" rx="3.1" ry="1.7" transform="rotate(18 16.6 6.6)" fill="url(#bfpb-gloss)" opacity=".55"/><path d="M12 21.2C11.4 21.2 2.5 15.6 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4 .9 4.4 2.3 1-1.4 2.6-2.3 4.4-2.3 2.8 0 5.1 2.3 5.1 5.3 0 6.7-8.9 12.3-9.5 12.3z" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width=".9"/></g><circle cx="6.5" cy="6.3" r=".36" fill="#fff" opacity=".8"/></g><g id="bfpb-gl-save"><g clip-path="url(#bfpb-cs)"><rect width="24" height="24" fill="url(#bfpb-neb2)"/><circle cx="13.72" cy="15.34" r="0.17" fill="#DCEBFF" opacity="0.97"/><circle cx="14.13" cy="11.93" r="0.12" fill="#fff" opacity="0.88"/><circle cx="14.09" cy="17.90" r="0.07" fill="#FFF4E0" opacity="0.65"/><circle cx="8.45" cy="12.15" r="0.14" fill="#DCEBFF" opacity="0.59"/><circle cx="8.03" cy="7.90" r="0.12" fill="#FFF4E0" opacity="0.54"/><circle cx="6.01" cy="13.35" r="0.12" fill="#fff" opacity="0.52"/><circle cx="18.61" cy="3.49" r="0.09" fill="#fff" opacity="0.98"/><circle cx="17.21" cy="8.06" r="0.09" fill="#DCEBFF" opacity="0.75"/><circle cx="13.76" cy="6.32" r="0.17" fill="#fff" opacity="0.56"/><circle cx="9.18" cy="9.22" r="0.09" fill="#fff" opacity="0.96"/><circle cx="5.91" cy="8.25" r="0.14" fill="#fff" opacity="0.77"/><circle cx="14.49" cy="8.84" r="0.10" fill="#fff" opacity="0.65"/><circle cx="11.73" cy="8.48" r="0.12" fill="#fff" opacity="0.71"/><circle cx="5.80" cy="19.10" r="0.07" fill="#fff" opacity="0.97"/><circle cx="16.83" cy="3.69" r="0.12" fill="#fff" opacity="0.65"/><circle cx="16.78" cy="10.69" r="0.17" fill="#fff" opacity="0.55"/><circle cx="6.67" cy="7.36" r="0.12" fill="#fff" opacity="0.64"/><circle cx="17.50" cy="7.44" r="0.12" fill="#DCEBFF" opacity="0.51"/><circle cx="15.93" cy="9.31" r="0.10" fill="#fff" opacity="0.47"/><circle cx="7.92" cy="11.66" r="0.10" fill="#fff" opacity="0.95"/><circle cx="8.86" cy="14.71" r="0.07" fill="#fff" opacity="0.62"/><circle cx="9.29" cy="16.26" r="0.17" fill="#DCEBFF" opacity="0.53"/><circle cx="9.33" cy="11.19" r="0.17" fill="#fff" opacity="0.48"/><circle cx="12.47" cy="9.93" r="0.09" fill="#fff" opacity="0.86"/><circle cx="16.57" cy="10.74" r="0.12" fill="#DCEBFF" opacity="0.53"/><circle cx="5.46" cy="11.35" r="0.09" fill="#DCEBFF" opacity="0.52"/><circle cx="12.90" cy="5.54" r="0.12" fill="#fff" opacity="0.51"/><circle cx="10.22" cy="4.35" r="0.12" fill="#fff" opacity="0.61"/><circle cx="17.91" cy="13.39" r="0.09" fill="#fff" opacity="0.99"/><circle cx="18.44" cy="14.49" r="0.10" fill="#fff" opacity="0.71"/><g opacity="1"><circle cx="8.4" cy="6.4" r=".55" fill="#fff" opacity=".14"/><path d="M7.25 6.4h2.3 M8.4 5.25v2.3" stroke="#fff" stroke-width=".07" stroke-linecap="round" opacity=".8"/><circle cx="8.4" cy="6.4" r=".2" fill="#fff"/></g><g opacity="0.9"><circle cx="14.6" cy="13.9" r=".55" fill="#fff" opacity=".14"/><path d="M13.75 13.9h1.7 M14.6 13.05v1.7" stroke="#fff" stroke-width=".07" stroke-linecap="round" opacity=".8"/><circle cx="14.6" cy="13.9" r=".2" fill="#fff"/></g><rect width="24" height="24" fill="url(#bfpb-shade)" opacity=".7"/><path d="M4.4 2.6h15.2v5.4C15 6.6 9 6.9 4.4 8.8z" fill="url(#bfpb-gloss)" opacity=".5"/><path d="M6 2.6h12c.9 0 1.6.7 1.6 1.6v17.2c0 .7-.8 1.1-1.4.7L12 17.6l-6.2 4.5c-.6.4-1.4 0-1.4-.7V4.2c0-.9.7-1.6 1.6-1.6z" fill="none" stroke="#fff" stroke-opacity=".26" stroke-width=".9"/></g></g>' +
    '</defs></svg>';
  function pbDefs() {
    if (!document.body || document.getElementById("bfpb-defs")) return;
    var box = document.createElement("div"); box.innerHTML = PB_DEFS;
    document.body.appendChild(box.firstChild);
  }
  /* NAMED (Dec 10 2026, PB): the reference's animations, exactly its keyframes and timings (its burst, animLike, animSave, animShare):
     the Sunburst on liking (the squeeze, the pop with a twist, the white flash into maroon, the maroon rays and ring, "+1" floating
     up, the settle); Save's dip and spring with its starlight and violet sparks; Share's forward swoosh with its white and silver
     sparks. Only on the person's own tap (toggle on liking or saving, and Share); never on unliking or unsaving. With
     prefers-reduced-motion: none of them (the colour still changes). */
  var PB_BC = { like: ["#B23A52", "#5E0A1D"], save: ["#CFE0FF", "#5B4A9A"], share: ["#FFFFFF", "#B9C3D9"] };
  function pbStill() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function pbBurst(it, big, k) {
    var bc = PB_BC[k || "like"], ic = it.querySelector(".bfpb-ic");
    var ring = document.createElement("span"); ring.className = "bfpb-ring"; ic.appendChild(ring);
    ring.style.borderColor = bc[1];
    ring.animate([{ opacity: .9, transform: "scale(.6)" }, { opacity: 0, transform: "scale(1.9)" }], { duration: 520, easing: "ease-out" }).onfinish = function () { ring.remove(); };
    var count = big ? 8 : 6;
    for (var i = 0; i < count; i++) (function (i) {
      var sp = document.createElement("span"); sp.className = "bfpb-spark"; sp.style.background = "linear-gradient(" + bc[0] + "," + bc[1] + ")"; ic.appendChild(sp);
      var a = i / count * 360 + (big ? 0 : 30), d = big ? 34 : 26;
      sp.animate([{ opacity: 1, transform: "rotate(" + a + "deg) translateY(-10px) scale(.4)" }, { opacity: 1, transform: "rotate(" + a + "deg) translateY(-" + d + "px) scale(1)", offset: .6 },
        { opacity: 0, transform: "rotate(" + a + "deg) translateY(-" + (d + 10) + "px) scale(.3)" }], { duration: 560, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = function () { sp.remove(); };
    })(i);
  }
  function pbLike(it) {
    var ic = it.querySelector(".bfpb-ic");
    ic.animate([{ transform: "scale(1)" }, { transform: "scale(.72) rotate(-6deg)", offset: .18 }, { transform: "scale(1.38) rotate(8deg)", offset: .45 }, { transform: "scale(.94) rotate(-3deg)", offset: .68 }, { transform: "scale(1.06)", offset: .84 }, { transform: "scale(1)" }], { duration: 620, easing: "ease-out" });
    var path = ic.querySelector("path");
    path.animate([{ fill: "#fff", filter: "brightness(1.8)" }, { filter: "brightness(1)", offset: .5 }], { duration: 500 });
    pbBurst(it, true, "like");
    var p1 = document.createElement("span"); p1.className = "bfpb-plus1"; p1.textContent = "+1"; p1.setAttribute("aria-hidden", "true"); it.appendChild(p1);
    p1.animate([{ opacity: 0, transform: "translate(-50%,6px)" }, { opacity: 1, transform: "translate(-50%,-10px)", offset: .35 }, { opacity: 0, transform: "translate(-50%,-26px)" }], { duration: 800, easing: "ease-out" }).onfinish = function () { p1.remove(); };
  }
  function pbSave(it) {
    it.querySelector(".bfpb-ic").animate([{ transform: "translateY(0)" }, { transform: "translateY(5px) scaleY(.86)", offset: .3 }, { transform: "translateY(-4px) scaleY(1.08)", offset: .6 }, { transform: "none" }], { duration: 480, easing: "ease-out" });
    pbBurst(it, false, "save");
  }
  function pbShare(it) {
    it.querySelector(".bfpb-ic").animate([{ transform: "none" }, { transform: "translateX(7px) rotate(-10deg) scale(1.12)", offset: .4 }, { transform: "translateX(-2px)", offset: .7 }, { transform: "none" }], { duration: 480, easing: "ease-out" });
    pbBurst(it, false, "share");
  }
  function pbPlay(btn, kind) {
    if (pbStill() || !btn || typeof btn.animate !== "function" || !btn.querySelector(".bfpb-ic")) return;
    if (kind === "like") pbLike(btn); else if (kind === "save") pbSave(btn); else if (kind === "share") pbShare(btn);
  }
  function actionsHtml(p) {
    pbDefs();
    return '<div class="bfp-actions">' + railAvatar(p) +
      act("like", p.like_count, "Like", "Like, " + n(p.like_count), !!p.liked, pbIcon("like")) +
      act("talk", p.comment_count, "Talk", "Talk, " + n(p.comment_count) + " comments", undefined, pbIcon("talk")) +
      tipHtml(p) +
      // NAMED (Dec 11 2026, SCM-2): Save shows the post's number of saves (every member's, save_count, with Like's formatter n), never the words Save or
      // Saved; 0 shows as 0. BEFORE '<span class="bfp-save-w">' + (p.saved ? "Saved" : "Save") + '</span>' and aria-label "Save".
      '<button type="button" class="bfp-act" data-act="save" aria-pressed="' + !!p.saved + '" aria-label="Save, ' + n(p.save_count) + '">' + pbIcon("save") + '<span data-count="save">' + n(p.save_count) + '</span></button>' +
      act("share", p.share_count, "Share", "Share, " + n(p.share_count), undefined, pbIcon("share")) +
      bagSlot(p, "bfp-bagact") +   // FIX2 2026-12-29: BEFORE: none
      '<span class="bfp-time">' + esc(ago(p.published_at || p.created_at)) + '</span>' +
      '</div>';
  }
  function photosHtml(p) {
    var list = p.photos || [];
    if (!list.length) return "";
    return '<div class="bfp-photos" aria-label="Photos, ' + list.length + '">' + list.map(function (ph, i) {
      return '<button type="button" class="bfp-photo" data-full="' + esc(safeUrl(ph.url)) + '" aria-label="Open photo ' + (i + 1) + ' of ' + list.length + '">' +
        '<img src="' + esc(safeUrl(ph.thumb_url) || safeUrl(ph.url)) + '" alt="' + esc(ph.alt || "") + '" loading="' + (i ? "lazy" : "eager") + '"></button>';
    }).join("") + '</div>' + (list.length > 1 ? '<div class="bfp-dots" aria-hidden="true">' + list.map(function (_, i) { return '<span class="bfp-dot' + (i ? "" : " is-on") + '"></span>'; }).join("") + '</div>' : "");
  }
  /* NAMED (Nov 30 2026, CB6, the owner's rules for video posts). A VIDEO LOADS ONLY WHEN IT IS ON SCREEN: a clip's <video> has
     preload="none" and no src until at least 60% of it is in view; a link's player (youtube-nocookie.com, or TikTok's own
     embed player) is not made until then, and is removed when it leaves. It PLAYS MUTED (the mute button, or a tap on the
     video, turns sound on, and on stays on for the next video until turned off), STOPS WHEN SCROLLED AWAY, and ONE PLAYS AT A
     TIME: the one most in view. A clip's poster is its first frame; a link shows its thumbnail until its player is made. */
  var MUTED_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/></svg>';
  var SOUND_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>';
  var video = { sound: false, active: null, io: null, seen: new Map() };
  function videoHtml(p) {
    var v = p.video;
    if (!v || (v.kind !== "clip" && v.kind !== "link")) return '<div class="bfp-vgone">' + esc(p.body || "This video is no longer available.") + '</div>';
    var mute = '<button type="button" class="bfp-mute" aria-label="Turn sound on" aria-pressed="false"><span>' + MUTED_SVG + '</span></button>';
    if (v.kind === "clip") {
      var ratio = v.width > 0 && v.height > 0 ? ' style="aspect-ratio:' + Number(v.width) + "/" + Number(v.height) + '"' : "";
      return '<div class="bfp-video is-clip" data-video="clip" data-src="' + esc(safeUrl(v.url)) + '">' +
        '<video preload="none"' + (p.sound ? ' crossorigin="anonymous"' : "") /* MUSIC 2026-12-31: its sound goes through the mixer (bf-sounds.js). BEFORE: no such attribute */ + ' muted playsinline loop' + ratio + (safeUrl(v.poster_url) ? ' poster="' + esc(v.poster_url) + '"' : "") + ' aria-label="Video"></video>' +
        mute + '<span class="bfp-vprog" aria-hidden="true"><i></i></span></div>';
    }
    var yt = v.provider === "youtube", name = yt ? "YouTube" : "TikTok";
    return '<div class="bfp-video is-link' + (yt ? " is-yt" : " is-tiktok") + '" data-video="link" data-provider="' + (yt ? "youtube" : "tiktok") + '" data-embed="' + esc(safeUrl(v.embed_url)) + '">' +
      (safeUrl(v.thumb_url) ? '<img class="bfp-vthumb" src="' + esc(v.thumb_url) + '" alt="' + esc(v.title || name + " video") + '" loading="lazy" referrerpolicy="no-referrer">' : '<span class="bfp-vthumb" aria-hidden="true"></span>') +
      mute + '<span class="bfp-vtag' + (yt ? "" : " is-tiktok") + '">' + name + '</span></div>';
  }
  function setSoundButton(box) {
    var b = box && box.querySelector(".bfp-mute");
    if (!b) return;
    b.setAttribute("aria-pressed", video.sound ? "true" : "false");
    b.setAttribute("aria-label", video.sound ? "Turn sound off" : "Turn sound on");
    b.firstChild.innerHTML = video.sound ? SOUND_SVG : MUTED_SVG;
  }
  function tell(frame, provider, cmd) {   // the provider player's own messages: YouTube's IFrame API commands, TikTok's player messages
    if (!frame || !frame.contentWindow) return;
    var msg = provider === "youtube" ? JSON.stringify({ event: "command", func: cmd === "unmute" ? "unMute" : cmd === "mute" ? "mute" : cmd === "play" ? "playVideo" : "pauseVideo", args: [] })
      : { type: cmd === "unmute" ? "unMute" : cmd, "x-tiktok-player": true };
    try { frame.contentWindow.postMessage(msg, provider === "youtube" ? "https://www.youtube-nocookie.com" : "https://www.tiktok.com"); } catch (e) { /* gone */ }
  }
  function applySound(box) {
    if (!box) return;
    setSoundButton(box);
    var vid = box.querySelector("video");
    if (vid) vid.muted = !video.sound;
    if (video.sound) mixOn(box); else mixOff(box);   // MUSIC 2026-12-31: the post's music with its clip. BEFORE: none
    var fr = box.querySelector("iframe");
    if (fr) tell(fr, box.getAttribute("data-provider"), video.sound ? "unmute" : "mute");
  }
  /* FIX1 2026-12-28: how far up the name and the caption reach, so the player stands clear of them (also when the caption opens). BEFORE: none */
  function ytFit(box) {
    var post = box.closest && box.closest(".bfp-post"), b = box.getBoundingClientRect();
    if (!post || !b.height) return;
    var top = b.bottom;
    Array.prototype.forEach.call(post.querySelectorAll(".bfp-who,.bfp-info"), function (e) { var r = e.getBoundingClientRect(); if (r.height && r.bottom > b.top) top = Math.min(top, r.top); });
    box.style.setProperty("--yt-foot", Math.max(0, Math.round(b.bottom - top + 8)) + "px");
  }
  function ytWatch(box) {
    var post = box.closest(".bfp-post");
    if (!post || !window.ResizeObserver) return;
    var ro = new ResizeObserver(function () { ytFit(box); });
    [box].concat(Array.prototype.slice.call(post.querySelectorAll(".bfp-who,.bfp-info"))).forEach(function (e) { ro.observe(e); });
  }
  function startVideo(box) {
    if (video.active && video.active !== box) stopVideo(video.active);
    video.active = box;
    if (box.getAttribute("data-video") === "clip") {
      var vid = box.querySelector("video");
      if (!vid.getAttribute("src") && box.getAttribute("data-src")) { vid.setAttribute("preload", "auto"); vid.src = box.getAttribute("data-src"); }
      vid.muted = !video.sound;
      var pl = vid.play();
      if (pl && pl.catch) pl.catch(function () { if (!vid.muted) { vid.muted = true; video.sound = false; mixOff(box); setSoundButton(box); vid.play().catch(function () { /* the browser refuses */ }); } });
    } else if (!box.querySelector("iframe") && box.getAttribute("data-embed")) {
      var yt = box.getAttribute("data-provider") === "youtube";
      var fr = document.createElement("iframe");
      fr.src = box.getAttribute("data-embed") + (yt ? "&autoplay=1&mute=1&enablejsapi=1&loop=1&playlist=" + encodeURIComponent((box.getAttribute("data-embed").match(/embed\/([^?]+)/) || [])[1] || "") + "&origin=" + encodeURIComponent(location.origin)
        : "&autoplay=1&loop=1");
      fr.title = (yt ? "YouTube" : "TikTok") + " video";
      fr.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
      fr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      fr.setAttribute("allowfullscreen", "");
      fr.addEventListener("load", function () { if (video.sound && video.active === box) setTimeout(function () { tell(fr, yt ? "youtube" : "tiktok", "unmute"); }, 400); });
      box.insertBefore(fr, box.querySelector(".bfp-mute"));
    }
    mixOn(box);   // MUSIC 2026-12-31: sound left on from the post before. BEFORE: none
    setSoundButton(box);
  }
  function stopVideo(box) {
    if (!box) return;
    if (video.active === box) video.active = null;
    mixOff(box);   // MUSIC 2026-12-31: BEFORE: none
    var vid = box.querySelector("video");
    if (vid) { try { vid.pause(); } catch (e) { /* fine */ } }
    var fr = box.querySelector("iframe");
    if (fr) fr.parentNode.removeChild(fr);   // the player goes with the post off screen
  }
  /* MUSIC 2026-12-31: A POST'S SOUND (bf-sounds.js, loaded with the first post that has one): its line, the last in .bfp-info, which opens
     the sound's page, and its music, played with the clip by the same sound button. Nothing else on the post moves. BEFORE: none */
  var soundsP = null;
  function soundsJs() {
    if (window.BFSounds) return Promise.resolve(window.BFSounds);
    return soundsP = soundsP || new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-sounds.js"; s.onload = function () { ok(window.BFSounds); }; s.onerror = function () { soundsP = null; no(new Error("sounds")); }; document.head.appendChild(s); });
  }
  function soundLine(el, p) {
    var info = el.querySelector(".bfp-info"), box = el.querySelector(".bfp-video"); if (!info || !box) return;
    box._sound = p.sound;
    var slot = document.createElement("div"); slot.style.height = "26px";   // its room, so the caption does not jump when the file arrives
    info.appendChild(slot);
    soundsJs().then(function (B) { slot.insertAdjacentHTML("beforebegin", B.line(p.sound)); slot.remove(); mixOn(box); }).catch(function () { slot.remove(); });
  }
  function mixOn(box) {
    var B = window.BFSounds, vid = box && box.querySelector("video"), s = box && box._sound;
    if (!video.sound || !s || !B || !vid || video.active !== box) return;
    if (!box._mix) box._mix = new B.Mix(vid, { sound: s, start_ms: s.start_ms, clip_volume: s.clip_volume, music_volume: s.music_volume });
    box._mix.start();
  }
  function mixOff(box) { if (box && box._mix) box._mix.stop(); }
  function pickActive() {
    var best = null, share = 0.6;
    video.seen.forEach(function (r, box) { if (r >= share && box.isConnected) { best = box; share = r; } });
    if (best && best !== video.active) startVideo(best);
    if (!best && video.active) stopVideo(video.active);
  }
  function watchVideo(box) {
    if (!box || !box.getAttribute("data-video")) return;
    if (box.getAttribute("data-provider") === "youtube") ytWatch(box);   // FIX1 2026-12-28. BEFORE: none
    var vid = box.querySelector("video"), bar = box.querySelector(".bfp-vprog i");
    if (vid && bar) vid.addEventListener("timeupdate", function () { bar.style.width = (vid.duration ? Math.min(100, vid.currentTime / vid.duration * 100) : 0) + "%"; });
    function toggle(e) { e.preventDefault(); e.stopPropagation(); video.sound = !video.sound; applySound(box); if (video.active !== box) startVideo(box); }
    box.querySelector(".bfp-mute").addEventListener("click", toggle);
    if (vid) vid.addEventListener("click", toggle);
    box.addEventListener("click", function (e) { if (e.target === box || e.target.classList.contains("bfp-vthumb")) toggle(e); });
    if (!window.IntersectionObserver) return;   // no observer: nothing loads or plays on its own; the button starts it
    if (!video.io) {
      video.io = new IntersectionObserver(function (entries) {
        entries.forEach(function (x) {
          video.seen.set(x.target, x.isIntersecting ? x.intersectionRatio : 0);
          if (!x.isIntersecting && video.active === x.target) stopVideo(x.target);
          if (!x.target.isConnected) video.seen.delete(x.target);
        });
        pickActive();
      }, { threshold: [0, 0.25, 0.6, 0.8, 1] });
      document.addEventListener("visibilitychange", function () {
        if (document.hidden && video.active) stopVideo(video.active);
        else if (!document.hidden) pickActive();
      });
    }
    video.io.observe(box);
  }

  /* NAMED (Dec 19 2026, LX, the owner's descriptions mock-up): "more" and "less" under a description clamped to two lines. The button
     shows only when the text is longer (measured once the post is on the page, and again when the window changes size); a tap opens
     or closes it and goes no further (no like, pause or open). BEFORE none */
  var MORE_BTN = '<button type="button" class="bfp-more" aria-expanded="false" hidden>more</button>';
  function moreFit(t) {
    var b = t && t.nextElementSibling; if (!b || !b.classList.contains("bfp-more") || t.classList.contains("is-open")) return;
    b.hidden = !(t.scrollHeight > t.clientHeight + 2);
  }
  function moreWire(root) {
    var t = root.querySelector(".bfp-text.bfp-clamp"), b = t && t.nextElementSibling; if (!b || !b.classList.contains("bfp-more")) return;
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      var open = t.classList.toggle("is-open");
      b.textContent = open ? "less" : "more"; b.setAttribute("aria-expanded", String(open));
      if (!open) moreFit(t);
    });
    (window.requestAnimationFrame || setTimeout)(function () { moreFit(t); });
  }
  window.addEventListener("resize", function () { Array.prototype.forEach.call(document.querySelectorAll(".bfp-text.bfp-clamp"), moreFit); });
  function postEl(p) {
    posts[p.id] = p;
    var a = p.author || {};
    var me = myId();
    var showFollow = !!me && !p.mine && !p.following && a.id !== me;
    var el = document.createElement("article");
    el.className = "bfp-post";
    el.setAttribute("data-post", p.id);
    el.setAttribute("data-kind", p.kind);
    // NAMED (Nov 30 2026, CB6): BEFORE a post without photos was a text post. AFTER a video post is drawn by videoHtml
    var isVideo = p.kind === "video";
    var textPost = !(p.photos || []).length && !isVideo;
    var needText = textPost && p.intent === "need";   // NAMED (Nov 23 2026, P3-3): the backdrop on the stage, the text in the caption
    var head = '<div class="bfp-head">' +
      '<a class="bfp-av-link" href="' + esc(safeUrl(a.link) || "#") + '">' + avatarHtml(a, "bfp-av") + '</a>' +
      '<a class="bfp-who" href="' + esc(safeUrl(a.link) || "#") + '"><span class="bfp-name">' + esc(a.name || "A member") + vb(a.verified) + '</span>' +
      (a.username ? '<span class="bfp-handle">@' + esc(a.username) + '</span>' : "") + '</a>' +
      (showFollow ? '<button type="button" class="bfp-follow" data-follow="' + esc(a.id) + '" aria-label="Follow ' + esc(a.name || "this member") + '">Follow</button>' : "") +
      '<span class="bfp-menu"></span></div>';
    var stage = isVideo ? '<div class="bfp-stage">' + videoHtml(p) + '</div>'   // NAMED (Nov 30 2026, CB6)
      : needText ? '<div class="bfp-stage"><div class="bfp-needbg" aria-hidden="true"></div></div>'
      : textPost ? '<div class="bfp-stage"><div class="bfp-textcard">' + esc(p.body) + '</div></div>' : '<div class="bfp-stage">' + photosHtml(p) + '</div>';
    var status = p.status === "pending" ? '<p class="bfp-status">Waiting for review. Only you can see it.</p>'
      : p.status === "hidden" ? '<p class="bfp-status">Hidden by review. Only you can see it.</p>' : "";
    el.setAttribute("data-intent", p.intent === "offer" || p.intent === "need" ? p.intent : "share");   // NAMED (Nov 23 2026, P3-3)
    el.innerHTML = stage + '<span class="bfp-shade" aria-hidden="true"></span><div class="bfp-meta">' + kindHtml(p) + head +
      // NAMED (Dec 19 2026, LX): the description two lines, then "more" (moreWire). BEFORE '<p class="bfp-text">' + esc(p.body) + '</p>'
      '<div class="bfp-info">' + (textPost && !needText ? "" : (p.body ? '<p class="bfp-text bfp-clamp">' + esc(p.body) + '</p>' + MORE_BTN : "")) + status + stripHtml(p) + helpHtml(p) + '</div></div>' +
      actionsHtml(p) + '<p class="bfp-note" role="status"></p>';
    moreWire(el);   // NAMED (Dec 19 2026, LX). BEFORE none
    mountMenu(el, p);
    if (p.mine === true) auHintWatch(el);   // NAMED (Dec 11 2026, AU, board AUPost): "Tap a number to see who", once per member. BEFORE none
    if (liftOwn(p)) liftMount(el);   // SL 2026-12-26: Reach, on your own published posts. BEFORE none
    if (p.sound) soundLine(el, p);   // MUSIC 2026-12-31: the post's sound, its last line. BEFORE: none
    if (isVideo) watchVideo(el.querySelector(".bfp-video"));   // NAMED (Nov 30 2026, CB6)
    var strip = el.querySelector(".bfp-photos");
    if (strip && (p.photos || []).length > 1) {
      strip.addEventListener("scroll", function () {
        var i = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
        Array.prototype.forEach.call(el.querySelectorAll(".bfp-dot"), function (d, k) { d.classList.toggle("is-on", k === i); });
      }, { passive: true });
    }
    return el;
  }
  /* ── SL 2026-12-26: SIGNAL LIFT (lib/signalLift.js, spec-23) ──
     On your OWN published posts only: Reach, a pill whose ring is the post's score (100 lifts it).
     The score is read once, when the post is on screen (GET /api/posts/:id/reach, the owner's only); a tap opens the Reach sheet with it read again.
     A lift, or a post that qualifies while Signal Lift is off, is told once by a toast, from the member's own unread notice. Nothing is kept on the
     device. BEFORE none. */
  var LIFT_HREF = "/settings.html#signal-lift", LIFT_RING = 69.1, LIFT_MS = 4200;
  var LIFT = {
    open: "Open Reach", reading: "Reading...", down: "This could not be read just now.", go: "Open Signal Lift",
    offWhy: "Posts that cross the line can be lifted to Google, Bing and your other platforms.", offCrossed: "This post already qualifies.", offTurn: "Turn it on to take your posts beyond the app.",
    noFigures: "Search figures are not connected to BizForce yet, so none are shown.",
    names: { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", bluesky: "Bluesky", mastodon: "Mastodon" },
    why: { private_post: "This post is for your followers only, so it is never published.", private_account: "Your account is private, so your posts are never published.", hidden: "This post is hidden, so it is never published.",
      paused: "Your account is paused, so nothing is lifted.", not_public: "Your page is not public, so nothing is lifted.", not_paid: "Signal Lift is part of the paid plans." }
  };
  var liftNews = false, liftToastEl = null, liftToldOwn = {};
  function liftOwn(p) { return p.mine === true && (!p.status || p.status === "published"); }
  function liftPill() {
    return '<button type="button" class="bfsl-reach" aria-haspopup="dialog" aria-label="' + LIFT.open + '"><svg viewBox="0 0 28 28" aria-hidden="true" focusable="false"><circle cx="14" cy="14" r="11" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="3"/>' +
      '<circle class="bfsl-ring" cx="14" cy="14" r="11" fill="none" stroke="url(#bfsl-rg)" stroke-width="3" stroke-linecap="round" transform="rotate(-90 14 14)" stroke-dasharray="' + LIFT_RING + '" stroke-dashoffset="' + LIFT_RING + '" visibility="hidden"/></svg><span class="bfsl-word">Reach</span></button>';
  }
  function liftDefs() {
    if (document.getElementById("bfsl-defs") || !document.body) return;
    var d = document.createElement("div");
    d.id = "bfsl-defs"; d.setAttribute("aria-hidden", "true"); d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    d.innerHTML = '<svg width="0" height="0"><defs><linearGradient id="bfsl-rg"><stop offset="0" stop-color="#22D3EE"/><stop offset=".5" stop-color="#4F7BFF"/><stop offset="1" stop-color="#7C5CFF"/></linearGradient></defs></svg>';
    document.body.appendChild(d);
  }
  function liftPaint(el, r) {
    var pill = el.querySelector(".bfsl-reach"), ring = el.querySelector(".bfsl-ring"), part = Math.min(1, Math.max(0, r.score / (r.line || 100)));
    if (!pill || !ring) return;
    ring.setAttribute("stroke-dashoffset", (LIFT_RING * (1 - part)).toFixed(1));
    ring.setAttribute("visibility", part > 0 ? "visible" : "hidden");   // a round cap would draw a dot at zero
    pill.classList.toggle("is-lifted", r.lifted === true);
    pill.querySelector(".bfsl-word").innerHTML = "Reach" + (r.lifted === true ? ' <span class="bfsl-tag">LIFTED</span>' : "");
  }
  function liftRead(el) {
    return call("GET", "/api/posts/" + encodeURIComponent(el.getAttribute("data-post")) + "/reach").then(function (r) {
      if (!r.ok || typeof r.body.score !== "number") return null;
      liftPaint(el, r.body);
      return r.body;
    }).catch(function () { return null; });
  }
  function liftMount(el) {
    liftDefs();
    el.classList.add("has-lift");
    el.querySelector(".bfp-info").insertAdjacentHTML("beforeend", liftPill());
    el.querySelector(".bfsl-reach").addEventListener("click", function (e) { e.stopPropagation(); liftSheet(el, this); });
    if (!window.IntersectionObserver || !token()) return;
    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (x) { return x.isIntersecting; })) return;
      io.disconnect();
      liftRead(el);
      liftTell();
    }, { threshold: [0.5] });
    setTimeout(function () { var b = el.querySelector(".bfsl-reach"); if (b) io.observe(b); }, 0);
  }
  function liftToast(html, glow) {
    addStyle();
    if (liftToastEl && liftToastEl.parentNode) liftToastEl.parentNode.removeChild(liftToastEl);
    var t = liftToastEl = document.createElement("div");
    t.className = "bfsl-toast" + (glow ? " is-g" : ""); t.setAttribute("role", "status"); t.innerHTML = html;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("is-on"); }, 20);
    setTimeout(function () { t.classList.remove("is-on"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300); }, LIFT_MS);
  }
  /* The newest unread Signal Lift notice, shown once per page and then marked read. */
  function liftTell() {
    if (liftNews) return;
    liftNews = true;
    call("GET", "/api/notifications").then(function (r) {
      var x = r.ok && (r.body.notifications || []).filter(function (v) { return v.read !== true && (v.type === "signal_lift_lifted" || v.type === "signal_lift_qualifies"); })[0];
      if (!x) return;
      var q = x.type === "signal_lift_qualifies";
      liftToast("<b>" + esc(x.title) + "</b><br>" + esc(x.message) + (q ? '<br><a class="bfsl-go" href="' + LIFT_HREF + '">' + LIFT.go + "</a>" : ""), !q);
      call("PUT", "/api/notifications/" + encodeURIComponent(x.id) + "/read").catch(function () { /* told again next time */ });
    }).catch(function () { /* told next time */ });
  }
  /* Your own like, save, share or comment on your own post: said once each on a page. */
  function liftOwnTap(id, what) {
    if (liftToldOwn[what] || !posts[id] || !liftOwn(posts[id])) return;
    liftToldOwn[what] = true;
    liftToast("Your own " + what + "s never count toward Signal Lift. Only other real people do.");
  }
  function liftHtml(r, p) {
    var c = r.counts || {}, f = r.filtered || {}, s = r.steps || {}, line = r.line || 100;
    var step = function (ok, title, sub) { return '<li class="' + (ok ? "is-done" : "") + '"><span class="bfsl-dot" role="img" aria-label="' + (ok ? "Done" : "Not yet") + '"></span><div>' + title + '<span class="bfsl-small">' + sub + '</span></div></li>'; };
    var h = '<div class="bfsl-score"><div><div class="bfsl-lbl">Momentum</div><strong>' + n(r.score) + '</strong> <span class="bfsl-small">of ' + line + ' to lift</span></div><span class="bfsl-small">' + n(r.people) + ' real ' + (r.people === 1 ? "person" : "people") + '</span></div>' +
      '<div class="bfsl-meter"><i style="width:' + Math.min(100, r.score / line * 100) + '%"></i><b></b></div>' +
      '<div class="bfsl-grid"><div><b>' + n(c.likes) + '</b>Likes x1</div><div><b>' + n(c.saves) + '</b>Saves x4</div><div><b>' + n(c.shares) + '</b>Shares x5</div><div><b>' + n(c.comments) + '</b>Comments x3</div></div>';
    if (f.total) h += '<p class="bfsl-small" style="margin:-4px 0 12px">' + n(f.total) + " " + (f.total === f.likes ? "like" : "action") + (f.total === 1 ? "" : "s") + " from linked or brand-new accounts " + (f.total === 1 ? "was filtered out and does" : "were filtered out and do") + " not count.</p>";
    if (r.why && LIFT.why[r.why]) h += '<p class="bfsl-small" style="margin:-4px 0 12px">' + LIFT.why[r.why] + '</p>';
    if (!r.master) h += '<div class="bfsl-off"><b>Signal Lift is off.</b><br>' + (r.crossed || r.score >= line ? LIFT.offCrossed : LIFT.offWhy) + " " + LIFT.offTurn + '<br><a class="bfsl-go" href="' + LIFT_HREF + '">' + LIFT.go + '</a></div>';
    else {
      var x = s.cross || {}, where = (x.platforms || []).map(function (v) { return LIFT.names[v.platform] + (v.state === "posted" ? "" : v.state === "waiting" ? " (waiting for your approval)" : ": " + String(v.reason || "not posted").replace(/\.$/, "")); }).join(". ");
      var url = s.page && s.page.done ? '<a href="' + esc(safeUrl(s.page.link)) + '" style="color:inherit">' + esc(s.page.url) + '</a>' : esc((s.page && s.page.url) || "");
      h += '<div class="bfsl-lbl">Where it went</div><ul class="bfsl-steps">' + step(s.page && s.page.done, "Public page live", url) + step(s.bing && s.bing.done, "Sent to Bing and partners", "Instant notice, the moment it lifted") +
        step(s.google && s.google.done, "In Google's sitemap", "Google picks it up on its next visit") + step((x.platforms || []).some(function (v) { return v.state === "posted"; }), "Cross-posted", x.on ? esc(where || "The accounts you chose, when it lifts") : "Off in Settings") + '</ul>' +
        '<div class="bfsl-lbl">Results</div><div class="bfsl-stats"><div><b>-</b>Shown in search</div><div><b>-</b>Clicks from search</div><div><b>-</b>Visits from other platforms</div></div><p class="bfsl-small" style="margin:0 0 14px">' + LIFT.noFigures + '</p>';
    }
    var v = r.preview;
    if (v) {
      var pic = safeUrl((p.photos && p.photos[0] && (p.photos[0].thumb_url || p.photos[0].url)) || (p.video && (p.video.poster_url || p.video.thumb_url)));
      h += '<div class="bfsl-lbl">Search result preview</div><div class="bfsl-serp"><div class="u">' + esc(v.url.split("/").slice(0, 2).join(" \u203a ")) + '</div><div class="t">' + esc(v.title) + '</div><div class="row">' + (pic ? '<img src="' + esc(pic) + '" alt="">' : "") + '<div class="d">' + esc(v.description) + '</div></div></div>';
    }
    return h;
  }
  function liftSheet(el, from) {
    var p = posts[el.getAttribute("data-post")] || {}, sheet = cosSheet({ id: "bfsl-sheet", cls: "bfsl-sheet", height: 640, label: "Reach", from: from,
      html: '<h3 class="bfsl-h">Reach</h3><div class="bfcs-list" id="bfslBody" role="status"><p class="bfsl-small">' + LIFT.reading + '</p></div>' });
    liftRead(el).then(function (r) {
      if (sheet.closed()) return;
      var b = sheet.el.querySelector("#bfslBody");
      b.innerHTML = r ? liftHtml(r, p) : '<p class="bfsl-small">' + LIFT.down + '</p>';
      b.removeAttribute("role");
    });
  }

  function note(el, text) {
    var x = el && el.querySelector(".bfp-note");
    if (!x) return;
    x.textContent = text;
    clearTimeout(x._t);
    x._t = setTimeout(function () { x.textContent = ""; }, 4000);
  }
  function mountMenu(el, p) {
    var slot = el.querySelector(".bfp-menu");
    if (!slot || !window.BFSafety) return;
    var a = p.author || {};
    var extra = p.mine ? [
      { label: "Edit", run: function () { editPost(el, p); } },
      { label: "Delete", danger: true, run: function () { deletePost(el, p); } }
    ] : [];
    if (p.mine && p.intent === "need") extra.unshift(foundItem(el, p));   // NAMED (Nov 23 2026, P3-3)
    window.BFSafety.mount(slot, { type: "post", id: p.id, userId: a.id, name: a.name, where: ORIGIN + "/p/" + p.id, extra: extra, own: p.mine === true,   // NAMED (Dec 3 2026, CF1): + own
      onChange: function () { el.parentNode && el.parentNode.removeChild(el); } });
  }

  /* ── the actions ── */
  function needSignIn(el) {
    if (token()) return false;
    try { localStorage.setItem("bf_return_to", window.location.href); } catch (e) { /* back to the dashboard */ }
    window.location.href = "/app.html";
    return true;
  }
  function refreshCounts(el, b) {
    var p = posts[el.getAttribute("data-post")] || {};
    ["like_count", "comment_count", "save_count", "share_count"].forEach(function (k) { if (typeof b[k] === "number") p[k] = b[k]; });
    var put = function (sel, v) {
      var x = el.querySelector(sel);
      if (!x) return;
      x.textContent = n(v);
      if (x.parentNode && x.parentNode.classList) x.parentNode.classList.toggle("is-zero", !(Number(v) > 0));   // NAMED (Nov 20 2026, FX1)
    };
    put('[data-count="like"]', p.like_count); put('[data-count="talk"]', p.comment_count); put('[data-count="share"]', p.share_count);
    if (typeof b.save_count === "number") pbSaveCount(el, b.save_count);   // NAMED (Dec 11 2026, SCM-2): the server's number wins
  }
  /* NAMED (Dec 11 2026, SCM-2): Save's number (and its spoken label) on one post, kept in the post's data. */
  function pbSaveCount(el, v) {
    var p = posts[el.getAttribute("data-post")];
    if (p) p.save_count = v;
    var x = el.querySelector('[data-count="save"]');
    if (!x) return;
    x.textContent = n(v);
    if (x.parentNode && x.parentNode.setAttribute) x.parentNode.setAttribute("aria-label", "Save, " + n(v));
  }
  /* NAMED (Dec 17 2026, LT): Like and Save turn at once. The pressed state, the number and the effect (scripts/bf-pop.js: the pop, the Light
     Thread and its sound; or the dip when turned off) come on the tap, before the server is asked; the server's numbers win when it answers
     (refreshCounts); a refused or failed request quietly puts the state and the number back (no note). While one request is out the
     button ignores taps (a flag, so nothing about it looks different). BEFORE:
       if (needSignIn(el)) return;
       var id = ..., on = ...; btn.disabled = true;
       var was = Number((posts[id] || {}).save_count) || 0;
       if (kind === "save") pbSaveCount(el, Math.max(0, was + (on ? 1 : -1)));
       call(...).then(function (r) {
         btn.disabled = false;
         if (!r.ok) { if (kind === "save") pbSaveCount(el, was); note(el, r.body.error || "That did not work. Try again."); return; }
         btn.setAttribute("aria-pressed", String(on));
         if (on) pbPlay(btn, kind);   // NAMED (Dec 10 2026, PB): the Sunburst (like) or the dip and spring (save), on liking or saving only
         if (kind === "save") posts[id].saved = on; else posts[id].liked = on;
         refreshCounts(el, r.body);
       }).catch(function () { btn.disabled = false; if (kind === "save") pbSaveCount(el, was); note(el, "That did not work. Check your connection."); });
     (the Like number moved only when the server answered; the state and the Sunburst waited for it too) */
  /* NAMED (Dec 17 2026, LTB): a server refusal with a reason to show: a 4xx whose answer carries a message. BEFORE none */
  function refusal(r) { return !!r && r.status >= 400 && r.status < 500 && !!r.body && typeof r.body.error === "string" && r.body.error !== ""; }
  function toggle(el, kind, btn) {
    if (needSignIn(el)) return;
    if (btn._ltBusy) return;
    var id = el.getAttribute("data-post"), on = btn.getAttribute("aria-pressed") !== "true", p = posts[id] || {};
    var key = kind === "save" ? "saved" : "liked", was = Number(p[kind === "save" ? "save_count" : "like_count"]) || 0;
    var set = function (state, count) {
      btn.setAttribute("aria-pressed", String(state));
      if (posts[id]) posts[id][key] = state;
      if (kind === "save") pbSaveCount(el, count);
      else { if (posts[id]) posts[id].like_count = count; refreshCounts(el, {}); }
    };
    btn._ltBusy = true;
    set(on, Math.max(0, was + (on ? 1 : -1)));
    if (window.BFPop) window.BFPop.play(btn, on, kind);
    else if (on) pbPlay(btn, kind);
    call(on ? "POST" : "DELETE", "/api/posts/" + encodeURIComponent(id) + "/" + kind).then(function (r) {
      btn._ltBusy = false;
      // NAMED (Dec 17 2026, LTB): a refusal that gives its reason (a 4xx with a message, for example an unconfirmed email) puts the state and
      // the number back AND shows that reason in the post's note, as before LT; any other failure (a 5xx, no message, no answer) stays quiet.
      // BEFORE if (!r.ok) { set(!on, was); return; }
      if (!r.ok) { set(!on, was); if (refusal(r)) note(el, r.body.error); return; }
      refreshCounts(el, r.body);
      if (on) liftOwnTap(id, kind);   // SL 2026-12-26: your own like or save never counts toward Signal Lift. BEFORE none
    }).catch(function () { btn._ltBusy = false; set(!on, was); });
  }
  /* NAMED (Dec 17 2026, LT): a post's Like and Save turn on the pointer's release (scripts/bf-pop.js measures the tap); your own post's
     number still opens Who engaged (the click below). BEFORE only the click below turned them. */
  (window.BFPopTaps = window.BFPopTaps || []).push({ sel: '.bfp-act[data-act="like"],.bfp-act[data-act="save"]', fn: function (act, e) {
    var post = act.closest(".bfp-post");
    if (!post) return false;
    var kind = act.getAttribute("data-act");
    if (kind === "like" && whoTap(post, act, e)) return false;
    toggle(post, kind, act);
  } });
  function share(el) {
    var id = el.getAttribute("data-post"), p = posts[id] || {};
    var url = ORIGIN + "/p/" + id;
    var count = function () {   // SL 2026-12-26: + liftOwnTap once it is counted. BEFORE if (r.ok) refreshCounts(el, r.body);
      if (!token()) return;
      call("POST", "/api/posts/" + encodeURIComponent(id) + "/share").then(function (r) { if (r.ok) { refreshCounts(el, r.body); liftOwnTap(id, "share"); } }).catch(function () { /* not counted */ });
    };
    var title = ((p.author && p.author.name) || "A member") + " on BizForce";
    if (navigator.share) { navigator.share({ title: title, url: url }).then(count, function () { /* closed */ }); return; }
    var copied = function () { note(el, "Link copied: " + url); count(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(copied, function () { note(el, url); });
    else note(el, url);
  }
  function follow(btn) {
    if (needSignIn(btn)) return;
    var uid = btn.getAttribute("data-follow"), on = !btn.classList.contains("is-on");
    btn.disabled = true;
    (on ? call("POST", "/api/follows", { user_id: uid }) : call("DELETE", "/api/follows/" + encodeURIComponent(uid))).then(function (r) {
      btn.disabled = false;
      // NAMED (Nov 20 2026, FX1): the rail's follow "+" has no words: following, it goes (as every Follow of that member does)
      if (btn.classList.contains("bfp-badge")) {
        if (!r.ok) { note(btn.closest(".bfp-post"), r.body.error || "That did not work. Try again."); return; }
        Array.prototype.forEach.call(document.querySelectorAll('.bfp-badge[data-follow="' + uid + '"]'), function (b) { b.hidden = true; });
        Object.keys(posts).forEach(function (k) { if (posts[k].author && posts[k].author.id === uid) posts[k].following = true; });
        return;
      }
      if (!r.ok) { btn.textContent = "Try again"; return; }
      btn.classList.toggle("is-on", on);
      btn.textContent = on ? "Following" : "Follow";
      btn.setAttribute("aria-pressed", String(on));
      Object.keys(posts).forEach(function (k) { if (posts[k].author && posts[k].author.id === uid) posts[k].following = on; });
    }).catch(function () { btn.disabled = false; });
  }

  /* ── the small dialog ── */
  var dlg = null, dlgBack = null, dlgFocus = null;
  function dialog(title, html, focusSel) {
    addStyle();
    if (!dlg) {
      dlgBack = document.createElement("div"); dlgBack.id = "bfp-dialog-backdrop"; dlgBack.hidden = true;
      dlgBack.addEventListener("click", closeDialog);
      dlg = document.createElement("div"); dlg.id = "bfp-dialog"; dlg.hidden = true;
      dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "bfp-dialog-title");
      dlg.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeDialog(); } });
      document.body.appendChild(dlgBack); document.body.appendChild(dlg);
    }
    dlgFocus = document.activeElement;
    dlg.innerHTML = '<h2 id="bfp-dialog-title">' + esc(title) + '</h2>' + html;
    dlgBack.hidden = false; dlg.hidden = false;
    var f = dlg.querySelector(focusSel || "button");
    if (f) f.focus();
    return dlg;
  }
  function closeDialog() {
    if (!dlg || dlg.hidden) return;
    dlg.hidden = true; dlgBack.hidden = true;
    if (dlgFocus && dlgFocus.focus) { try { dlgFocus.focus(); } catch (e) { /* gone */ } }
  }
  /* NAMED (Nov 21 2026, P3-1B): Edit post's Show in Google, for a member (scripts/bf-access.js tier) on their own public post.
     Empty fields are filled from the post's first words; the server checks the lengths and that the author is a member. */
  var SEO_T = 70, SEO_D = 160;
  function firstWords(t, k) { var a = Array.from(String(t || "").replace(/\s+/g, " ").trim()); return a.length > k ? a.slice(0, k - 3).join("").trim() + "..." : a.join(""); }
  function editSeoHtml(p) {
    var tier = window.bfAccess && window.bfAccess.tier ? window.bfAccess.tier() : null;
    if (tier !== "member" || !p.search) return "";
    var sr = p.search;
    // NAMED (Nov 25 2026, LR-4): BEFORE a followers-only post had no Show in Google box; AFTER the box is there but hidden while
    // Followers is chosen (Edit post's audience), and shows when Public is chosen. Only a public post's search fields are sent.
    return '<div class="bfp-seo" id="bfpEditSeo"' + (p.audience === "followers" ? " hidden" : "") + '><label class="bfp-check"><input type="checkbox" id="bfpEditSearch"' + (sr.visible === false ? "" : " checked") + '> Show in Google</label>' +
      '<label for="bfpEditSeoT">Search title (optional, ' + SEO_T + ' characters)</label><input class="bfp-input" type="text" id="bfpEditSeoT" maxlength="' + SEO_T + '" value="' + esc(sr.title || firstWords(p.body, SEO_T)) + '">' +
      '<label for="bfpEditSeoD">Search description (optional, ' + SEO_D + ' characters)</label><textarea class="bfp-input" id="bfpEditSeoD" maxlength="' + SEO_D + '">' + esc(sr.description || firstWords(p.body, SEO_D)) + '</textarea></div>';
  }
  /* NAMED (Nov 25 2026, LR-4): Edit post's audience, Public or Followers, through the route P3-3B built (PATCH /api/posts/:id
     { audience }). Followers to Public needs a confirmed email (the server says so, and nothing is saved); the Need alerts
     of a Need made public this way are sent once, by the server (lib/needAlerts.js). */
  /* NAMED (Dec 3 2026, CF1, board CFEdit): Edit post's Category for every post (the one list, GET /api/categories; until it loads,
     the post's own category alone, chosen) and a Need's Where (at most 80 characters, as when posting) and When (Today / Week / Any).
     Only a changed value is sent; the server checks each as when posting (lib/posts.js editIntentFields). Photos cannot be changed. */
  var EDIT_PLACE_MAX = 80, EDIT_WHENS = [["today", "Today"], ["week", "Week"], ["any", "Any"]];
  var catsCache = null;
  function editChip(name, v, label, on) {
    return '<label class="bfp-edit-chip"><input type="radio" name="' + name + '" value="' + esc(v) + '"' + (on ? " checked" : "") + '><span>' + esc(label) + '</span></label>';
  }
  function editCatHtml(p) {
    var c = p.category;
    return '<p class="bfp-aud-l" id="bfpEditCatL">Category</p><div class="bfp-edit-cats" id="bfpEditCats" role="radiogroup" aria-labelledby="bfpEditCatL">' +
      (c && c.slug ? editChip("bfpEditCat", c.slug, c.name || c.slug, true) : "") + '</div>';
  }
  function editNeedHtml(p) {
    if (p.intent !== "need") return "";
    var nd = p.need || {}, when = nd.when || "any";
    return '<label class="bfp-aud-l" for="bfpEditPlace">Where</label><input class="bfp-input" type="text" id="bfpEditPlace" maxlength="' + EDIT_PLACE_MAX + '" value="' + esc(nd.place || "") + '">' +
      '<p class="bfp-aud-l" id="bfpEditWhenL">When</p><div class="bfp-edit-when" id="bfpEditWhen" role="radiogroup" aria-labelledby="bfpEditWhenL">' +
      EDIT_WHENS.map(function (w) { return editChip("bfpEditWhen", w[0], w[1], w[0] === when); }).join("") + '</div>';
  }
  function chosenInView(row) {
    var r = row && row.querySelector("input:checked");
    var lab = r && r.closest("label");
    if (lab) row.scrollLeft = Math.max(0, lab.offsetLeft - 16);
  }
  function fillEditCats(d, p) {
    var row = d.querySelector("#bfpEditCats");
    var draw = function (list) {
      if (!row || !row.isConnected) return;
      var was = d.querySelector('input[name="bfpEditCat"]:checked');
      var on = was ? was.value : (p.category && p.category.slug);
      row.innerHTML = list.map(function (c) { return editChip("bfpEditCat", c.slug, c.name, c.slug === on); }).join("");
      chosenInView(row);
    };
    if (catsCache) { draw(catsCache); return; }
    call("GET", "/api/categories").then(function (r) {
      var list = r.ok && r.body && Array.isArray(r.body.categories) ? r.body.categories.filter(function (c) { return c && c.slug; }) : [];
      if (!list.length) return;
      catsCache = list; draw(list);
    }).catch(function () { /* the post's own category stays, chosen */ });
  }
  function editAudienceHtml(p) {
    var on = p.audience === "followers" ? "followers" : "public";
    var opt = function (v, label) {
      return '<label class="bfp-aud-o"><input type="radio" name="bfpEditAud" value="' + v + '"' + (v === on ? " checked" : "") + '><span class="bfp-aud-f">' + label + '</span></label>';
    };
    return '<p class="bfp-aud-l" id="bfpEditAudL">Who sees it</p><div class="bfp-aud" id="bfpEditAud" role="radiogroup" aria-labelledby="bfpEditAudL">' + opt("public", "Public") + opt("followers", "Followers") + '</div>';
  }
  function editRefused(d, body) {
    var err = d.querySelector("#bfpEditErr");
    err.textContent = (body && body.error) || "That did not save. Try again.";
    if (!body || body.reason !== "email_unverified" || d.querySelector("#bfpEditResend")) return;
    var again = document.createElement("button");
    again.type = "button"; again.className = "bfp-quiet"; again.id = "bfpEditResend"; again.textContent = "Resend email";
    again.addEventListener("click", function () {
      again.disabled = true;
      call("POST", "/api/auth/resend-verification", {}).then(function (r) {
        err.textContent = r.ok ? "Sent. Open the link in the email, then save again." : ((r.body && r.body.error) || "That did not send. Try again in a minute.");
        again.disabled = false;
      }).catch(function () { again.disabled = false; });
    });
    d.querySelector(".bfp-dlg-acts").appendChild(again);
  }
  function editPost(el, p) {
    var d = dialog("Edit post",
      '<textarea class="bfp-input" id="bfpEditBody" maxlength="' + BODY_MAX + '">' + esc(p.body) + '</textarea>' +
      // NAMED (Dec 3 2026, CF1): + editCatHtml, editNeedHtml
      '<span class="bfp-count" id="bfpEditCount"></span>' + editCatHtml(p) + editNeedHtml(p) + editAudienceHtml(p) + editSeoHtml(p) + '<p class="bfp-err" id="bfpEditErr" role="alert"></p>' +
      '<div class="bfp-dlg-acts"><button type="button" class="bfp-send" id="bfpEditSave">Save</button><button type="button" class="bfp-quiet" id="bfpEditCancel">Cancel</button></div>', "#bfpEditBody");
    var box = d.querySelector("#bfpEditBody"), count = d.querySelector("#bfpEditCount");
    // NAMED (Dec 19 2026, LX): "1,234 / 4,000", amber from 90 percent, red at the limit. BEFORE count.textContent = Array.from(box.value).length + " / " + BODY_MAX;
    var upd = function () {
      var k = Array.from(box.value).length;
      count.textContent = k.toLocaleString("en-US") + " / " + BODY_MAX.toLocaleString("en-US");
      count.classList.toggle("is-warn", k >= BODY_MAX * 0.9 && k < BODY_MAX); count.classList.toggle("is-max", k >= BODY_MAX);
    };
    upd(); box.addEventListener("input", upd);
    fillEditCats(d, p); chosenInView(d.querySelector("#bfpEditCats"));   // NAMED (Dec 3 2026, CF1)
    // NAMED (Nov 25 2026, LR-4): the audience; Show in Google is offered only while Public is chosen
    var audNow = function () { var c = d.querySelector('input[name="bfpEditAud"]:checked'); return c ? c.value : (p.audience === "followers" ? "followers" : "public"); };
    Array.prototype.forEach.call(d.querySelectorAll('input[name="bfpEditAud"]'), function (r) {
      r.addEventListener("change", function () { var s = d.querySelector("#bfpEditSeo"); if (s) s.hidden = audNow() !== "public"; });
    });
    d.querySelector("#bfpEditCancel").addEventListener("click", closeDialog);
    d.querySelector("#bfpEditSave").addEventListener("click", function () {
      var btn = this;
      btn.disabled = true;
      var patch = { body: box.value };
      var aud = audNow();   // NAMED (Nov 25 2026, LR-4)
      if (aud !== (p.audience === "followers" ? "followers" : "public")) patch.audience = aud;
      var seoOn = d.querySelector("#bfpEditSearch");   // NAMED (Nov 21 2026, P3-1B)
      if (seoOn && aud === "public") { patch.search_visible = !!seoOn.checked; patch.seo_title = d.querySelector("#bfpEditSeoT").value.trim() || null; patch.seo_description = d.querySelector("#bfpEditSeoD").value.trim() || null; }
      // NAMED (Dec 3 2026, CF1): the category and a Need's Where and When, each only when changed
      var cat = d.querySelector('input[name="bfpEditCat"]:checked');
      if (cat && cat.value !== (p.category && p.category.slug)) patch.category = cat.value;
      var place = d.querySelector("#bfpEditPlace");
      if (place && place.value.replace(/\s+/g, " ").trim() !== ((p.need && p.need.place) || "")) patch.need_place = place.value;
      var when = d.querySelector('input[name="bfpEditWhen"]:checked');
      if (when && when.value !== ((p.need && p.need.when) || "any")) patch.need_when = when.value;
      call("PATCH", "/api/posts/" + encodeURIComponent(p.id), patch).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { editRefused(d, r.body); return; }
        closeDialog();
        var fresh = postEl(r.body.post);
        el.parentNode.replaceChild(fresh, el);
        if (r.body.message) note(fresh, r.body.message);
      }).catch(function () { btn.disabled = false; d.querySelector("#bfpEditErr").textContent = "That did not save. Check your connection."; });
    });
  }
  /* NAMED (Nov 23 2026, P3-3): the poster marks their Need Found (the tag reads FOUND; no strip, no more alerts) or reopens it. */
  var FOUND_TEXT = { mark: "Mark Found", reopen: "Reopen Need", marked: "Marked Found. Offers of help and alerts stop.", reopened: "Reopened. Your Need is open again." };
  function foundItem(el, p) {
    var on = isFound(p);
    return { label: on ? FOUND_TEXT.reopen : FOUND_TEXT.mark, run: function () { setFound(el, p, !on); } };
  }
  function setFound(el, p, on) {
    call(on ? "POST" : "DELETE", "/api/posts/" + encodeURIComponent(p.id) + "/found").then(function (r) {
      if (!r.ok || !r.body.post) { note(el, r.body.error || "That did not work. Try again."); return; }
      var fresh = postEl(r.body.post);
      if (el.parentNode) el.parentNode.replaceChild(fresh, el);
      note(fresh, on ? FOUND_TEXT.marked : FOUND_TEXT.reopened);
    }).catch(function () { note(el, "That did not work. Check your connection."); });
  }
  /* NAMED (Nov 23 2026, P3-3): I can help: a private message to the poster, the post's link in it, through the existing route
     (POST /api/messages, with its rules: blocks, the free account's reply-only rule, the email rule), then the conversation. */
  function canHelp(el, from) {
    var p = posts[el.getAttribute("data-post")] || {}, a = p.author || {};
    if (!a.id) return;
    var link = ORIGIN + "/p/" + p.id;
    var first = String(a.name || "").trim().split(/\s+/)[0] || "there";
    var d = dialog("I can help", "<p>A private message to " + esc(a.name || "the poster") + ", with a link to their post. Say what you do and show your work.</p>" +
      '<textarea class="bfp-input" id="bfpHelpBody" maxlength="2000">' + esc("Hi " + first + ", I can help with this: " + link + "\n\n") + '</textarea>' +
      '<p class="bfp-err" id="bfpHelpErr" role="alert"></p>' +
      '<div class="bfp-dlg-acts"><button type="button" class="bfp-send" id="bfpHelpSend">Send privately</button><button type="button" class="bfp-quiet" id="bfpHelpCancel">Cancel</button></div>', "#bfpHelpBody");
    var box = d.querySelector("#bfpHelpBody");
    try { box.setSelectionRange(box.value.length, box.value.length); } catch (x) { /* fine */ }
    d.querySelector("#bfpHelpCancel").addEventListener("click", closeDialog);
    d.querySelector("#bfpHelpSend").addEventListener("click", function () {
      var btn = this, text = box.value.trim();
      if (text.indexOf(link) === -1) text = (text ? text + "\n\n" : "") + link;   // the post stays linked
      btn.disabled = true;
      call("POST", "/api/messages", { receiver_id: a.id, content: text }).then(function (r) {
        if (!r.ok) { btn.disabled = false; d.querySelector("#bfpHelpErr").textContent = r.body.error || "Your message wasn't sent. Try again."; return; }
        closeDialog();
        window.location.href = "/inbox.html?with=" + encodeURIComponent(a.id);
      }).catch(function () { btn.disabled = false; d.querySelector("#bfpHelpErr").textContent = "Your message wasn't sent. Check your connection."; });
    });
  }
  function deletePost(el, p) {
    var d = dialog("Delete this post?", "<p>It is taken down for everyone now. Its photos stay in your Media Library.</p>" +
      '<p class="bfp-err" id="bfpDelErr" role="alert"></p>' +
      '<div class="bfp-dlg-acts"><button type="button" class="bfp-send bfp-danger" id="bfpDelYes">Delete</button><button type="button" class="bfp-quiet" id="bfpDelNo">Cancel</button></div>', "#bfpDelNo");
    d.querySelector("#bfpDelNo").addEventListener("click", closeDialog);
    d.querySelector("#bfpDelYes").addEventListener("click", function () {
      call("DELETE", "/api/posts/" + encodeURIComponent(p.id)).then(function (r) {
        if (!r.ok) { d.querySelector("#bfpDelErr").textContent = r.body.error || "That did not work. Try again."; return; }
        closeDialog();
        if (el.parentNode) el.parentNode.removeChild(el);
      }).catch(function () { d.querySelector("#bfpDelErr").textContent = "That did not work. Check your connection."; });
    });
  }

  /* ── the photo viewer: the full photo loads only here ── */
  var viewer = null;
  function openPhoto(url) {
    if (!safeUrl(url)) return;
    addStyle();
    if (!viewer) {
      viewer = document.createElement("div"); viewer.id = "bfp-viewer"; viewer.hidden = true;
      viewer.setAttribute("role", "dialog"); viewer.setAttribute("aria-modal", "true"); viewer.setAttribute("aria-label", "Photo");
      viewer.innerHTML = '<img alt=""><button type="button" class="bfp-x" aria-label="Close">' + svg(ICON.close, 18) + '</button>';
      viewer.addEventListener("click", function (e) { if (e.target === viewer || e.target.closest(".bfp-x")) closePhoto(); });
      viewer.addEventListener("keydown", function (e) { if (e.key === "Escape") closePhoto(); });
      document.body.appendChild(viewer);
    }
    viewer._from = document.activeElement;
    viewer.querySelector("img").src = url;
    viewer.hidden = false;
    viewer.querySelector(".bfp-x").focus();
  }
  function closePhoto() { if (viewer) { viewer.hidden = true; viewer.querySelector("img").removeAttribute("src"); if (viewer._from && viewer._from.focus) viewer._from.focus(); } }

  /* ── Talk ── */
  var talk = null, talkBack = null, talkState = null;
  function ensureTalk() {
    addStyle();
    if (talk) return;
    talkBack = document.createElement("div"); talkBack.id = "bfp-talk-backdrop"; talkBack.hidden = true;
    talkBack.addEventListener("click", closeTalk);
    talk = document.createElement("section"); talk.id = "bfp-talk"; talk.hidden = true;
    talk.setAttribute("role", "dialog"); talk.setAttribute("aria-modal", "true"); talk.setAttribute("aria-labelledby", "bfp-talk-title");
    /* NAMED (Dec 12 2026, MS, boards ms-1, cm-1, cm-2): the star layer first (COS_STARS, the cosmic sheet's), "N comments" (set by
       talkTitle), the attachment preview, the box with the photo and GIF buttons inside, the round send, and the GIF sheet (#bfp-gifs).
       BEFORE: h2 "Talk"; '<label class="bfp-count" ...>Add a comment</label>' shown; '<div class="bfp-row"><textarea ...></textarea>
       <button type="submit" class="bfp-send" id="bfpTalkSend">Send</button></div>'; "0 / 1000" always shown. The label stays for screen
       readers (.bfp-sr) and is the placeholder; the count shows from COUNT_FROM characters. */
    talk.innerHTML = COS_STARS + '<span class="bfp-talk-grip" aria-hidden="true"></span>' +
      '<div class="bfp-talk-head"><h2 id="bfp-talk-title">Comments</h2><button type="button" class="bfp-x" id="bfpTalkClose" aria-label="Close">' + svg(ICON.close, 16) + '</button></div>' +
      '<ul class="bfp-talk-list" id="bfpTalkList" aria-live="polite"></ul>' +
      '<form class="bfp-talk-form" id="bfpTalkForm">' +
        '<div class="bfp-replying" id="bfpReplying" hidden><span id="bfpReplyingTo"></span><button type="button" class="bfp-c-act" id="bfpReplyCancel">Cancel</button></div>' +
        '<div class="bfp-attach" id="bfpAttach" hidden><span class="bfp-attach-pic"><img id="bfpAttachImg" alt=""><span class="bfp-gif-tag" id="bfpAttachTag" hidden>GIF</span>' +
          '<button type="button" class="bfp-attach-x" id="bfpAttachX" aria-label="Remove the attachment">' + svg(ICON.close, 11) + '</button></span>' +
          '<span class="bfp-attach-t" id="bfpAttachT">Photo attached</span></div>' +
        '<label class="bfp-sr" for="bfpTalkInput">Add a comment</label>' +
        '<div class="bfp-row"><div class="bfp-box"><textarea class="bfp-input" id="bfpTalkInput" rows="1" maxlength="' + COMMENT_MAX + '" placeholder="Add a comment..."></textarea>' +
          '<button type="button" class="bfp-tool" id="bfpTalkPhoto" aria-label="Add a photo">' + svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>', 20) + '</button>' +
          '<button type="button" class="bfp-tool" id="bfpTalkGif" aria-label="Add a GIF" hidden><span class="bfp-gif-word" aria-hidden="true">GIF</span></button>' +
          '<input type="file" id="bfpTalkFile" accept="image/jpeg,image/png,image/webp" hidden></div>' +
        '<button type="submit" class="bfp-send" id="bfpTalkSend" aria-label="Send">' + svg('<path d="M21 3L10.2 13.8"/><path d="M21 3l-6.6 18-4.2-7.2L3 9.6z"/>', 18) + '</button></div>' +
        '<span class="bfp-count" id="bfpTalkCount" hidden>0 / ' + COMMENT_MAX + '</span>' +
        '<p class="bfp-err" id="bfpTalkErr" role="alert"></p>' +
      '</form>' +
      '<div id="bfp-gifs" role="dialog" aria-label="Choose a GIF" hidden><button type="button" class="bfp-gifs-grab" id="bfpGifsGrab" aria-label="Close the GIFs"></button>' +
        '<label class="bfp-gifs-q">' + svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 16) + '<span class="bfp-sr">Search GIFs</span>' +
          '<input type="search" id="bfpGifsQ" maxlength="50" placeholder="Search GIFs" autocomplete="off" enterkeyhint="search"></label>' +
        '<div class="bfp-gifs-chips" id="bfpGifsChips">' + GIF_CHIPS.map(function (c, i) {
          return '<button type="button" class="bfcs-chip bfp-gifs-chip' + (i ? "" : " is-on") + '" data-gif-chip="' + esc(c.q) + '">' + esc(c.label) + '</button>'; }).join("") + '</div>' +
        '<p class="bfp-gifs-note" id="bfpGifsNote" role="status"></p>' +
        '<div class="bfp-gifs-grid" id="bfpGifsGrid"></div>' +
        '<p class="bfp-gifs-by">Powered by GIPHY</p></div>' +
      // NAMED (Nov 21 2026, P3-1B): a free account on a member's post reads the comments; adding one is for members (comment_rule)
      // NAMED (Nov 22 2026, FX3): one sentence, the server's: before an attempt lib/membership.js TALK_MEMBERS_ONLY, after it the refusal
      '<div class="bfp-talk-members" id="bfpTalkMembers" hidden><p class="bfp-tm-h" id="bfpTalkRule"></p>' +
      '<a class="bfp-send bfp-tm-join" href="/billing.html">Join</a></div>';
    document.body.appendChild(talkBack); document.body.appendChild(talk);
    talk.querySelector("#bfpTalkClose").addEventListener("click", closeTalk);
    // NAMED (Dec 12 2026, MS): Escape closes the GIF sheet first, then Talk. BEFORE Escape closed Talk
    talk.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); if (!talk.querySelector("#bfp-gifs").hidden) closeGifs(); else closeTalk(); } });
    var input = talk.querySelector("#bfpTalkInput");
    // NAMED (Dec 12 2026, MS): the count shows from COUNT_FROM characters, and the box grows with the text (at most 120 px). BEFORE always shown
    input.addEventListener("input", function () {
      var len = Array.from(input.value).length, cnt = talk.querySelector("#bfpTalkCount");
      cnt.textContent = len + " / " + COMMENT_MAX; cnt.hidden = len < COUNT_FROM;
      // NAMED (Dec 14 2026, FXB): at most 124 px, the box's 120 plus the 4 px of hit-area padding its margins take back. BEFORE Math.min(120, ...)
      input.style.height = ""; input.style.height = Math.min(124, input.scrollHeight) + "px";
    });
    talk.querySelector("#bfpReplyCancel").addEventListener("click", function () { setReply(null); });
    talk.querySelector("#bfpTalkForm").addEventListener("submit", function (e) { e.preventDefault(); sendComment(); });
    talk.querySelector("#bfpTalkList").addEventListener("click", onCommentClick);
    // NAMED (Dec 12 2026, MS): a photo (the posts' photo path) or a GIF (GIPHY) on a comment. BEFORE none
    var file = talk.querySelector("#bfpTalkFile");
    talk.querySelector("#bfpTalkPhoto").addEventListener("click", function () { file.value = ""; file.click(); });
    file.addEventListener("change", function () { if (file.files && file.files[0]) pickPhoto(file.files[0]); });
    talk.querySelector("#bfpTalkGif").addEventListener("click", openGifs);
    talk.querySelector("#bfpAttachX").addEventListener("click", function () { setAttach(null); talk.querySelector("#bfpTalkInput").focus(); });
    talk.querySelector("#bfpGifsGrab").addEventListener("click", closeGifs);
    talk.querySelector("#bfpGifsChips").addEventListener("click", function (e) {
      var c = e.target.closest("[data-gif-chip]");
      if (!c) return;
      talk.querySelector("#bfpGifsQ").value = "";
      loadGifs(c.getAttribute("data-gif-chip"), c);
    });
    var q = talk.querySelector("#bfpGifsQ"), qTimer = null;
    q.addEventListener("input", function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { var w = q.value.trim(); loadGifs(w, w ? null : talk.querySelector("[data-gif-chip='']")); }, 450);
    });
    talk.querySelector("#bfpGifsGrid").addEventListener("click", function (e) {
      var g = e.target.closest("[data-gif]");
      if (!g || !gifState) return;
      var it = gifState.list[Number(g.getAttribute("data-gif"))];
      if (it) { setAttach({ kind: "gif", gif_id: it.id, url: it.url, w: it.w, h: it.h }); closeGifs(); talk.querySelector("#bfpTalkInput").focus(); }
    });
  }

  /* ── NAMED (Dec 12 2026, MS): a comment's photo or GIF. BEFORE none ──
     The photo: chosen on the phone (JPEG, PNG or WebP, the posts' photo path accepts nothing else), drawn at most PHOTO_EDGE (1600)
     px on its long side, then the WebP quality is stepped down (and finally the size) until it is under PHOTO_MAX_BYTES (600 KB, the
     posts' limit). It is uploaded on send, on the posts' own path (POST /api/posts/photos), so a photo that is never sent is never
     stored. The GIF: GIPHY's (GET /api/gifs/trending and /search, lib/gifs.js), its own URL, never re-hosted. Reduce motion: a GIF
     shows GIPHY's still frame until it is tapped. */
  var PHOTO_EDGE = 1600, PHOTO_MAX_BYTES = 600 * 1024, PHOTO_QS = [0.82, 0.74, 0.66, 0.58, 0.5, 0.42], COUNT_FROM = 900;
  var GIF_CHIPS = [{ label: "Trending", q: "" }, { label: "Yes", q: "yes" }, { label: "Thank you", q: "thank you" }, { label: "Wow", q: "wow" }, { label: "Love it", q: "love it" }];
  var gifState = null, gifsOn = false;
  function stillMotion() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  /* GIPHY's still frame of a GIF URL (".../200w.gif" -> ".../200w_s.gif"), or "" when the URL is not in that form. */
  function gifStill(u) {
    try { var x = new URL(u); if (!/\.giphy\.com$/.test(x.hostname) || !/\/[A-Za-z0-9_]+\.gif$/.test(x.pathname) || /_s\.gif$/.test(x.pathname)) return ""; x.pathname = x.pathname.replace(/\.gif$/, "_s.gif"); return x.toString(); }
    catch (e) { return ""; }
  }
  function gifSrc(u) { return stillMotion() ? gifStill(u) : u; }
  function setAttach(a) {
    if (talkState && talkState.attach && talkState.attach.blobUrl) { try { URL.revokeObjectURL(talkState.attach.blobUrl); } catch (e) { /* gone */ } }
    if (talkState) talkState.attach = a;
    var box = talk.querySelector("#bfpAttach"), img = talk.querySelector("#bfpAttachImg");
    box.hidden = !a;
    talk.querySelector("#bfpAttachTag").hidden = !(a && a.kind === "gif");
    talk.querySelector("#bfpAttachT").textContent = a && a.kind === "gif" ? "GIF attached" : "Photo attached";
    if (a) img.src = a.kind === "gif" ? (gifSrc(a.url) || a.url) : a.blobUrl; else img.removeAttribute("src");
  }
  function loadImage(f) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () { resolve({ img: im, url: url }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That photo could not be opened. Choose a JPEG, PNG or WebP photo.")); };
      im.src = url;
    });
  }
  function encode(img, edge, q) {
    var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, edge / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (!b) { reject(new Error("The photo couldn't be prepared.")); return; }
        if (b.type === "image/webp") { resolve({ blob: b, w: c.width, h: c.height }); return; }
        c.toBlob(function (j) { if (j) resolve({ blob: j, w: c.width, h: c.height }); else reject(new Error("The photo couldn't be prepared.")); }, "image/jpeg", q);   // a browser without WebP
      }, "image/webp", q);
    });
  }
  /* at most PHOTO_EDGE px; each quality in PHOTO_QS, then 85% of the size, until under PHOTO_MAX_BYTES */
  function shrink(img) {
    var edge = Math.min(PHOTO_EDGE, Math.max(img.naturalWidth, img.naturalHeight)), i = 0;
    function next() {
      return encode(img, edge, PHOTO_QS[i]).then(function (r) {
        if (r.blob.size < PHOTO_MAX_BYTES) return r;
        if (++i < PHOTO_QS.length) return next();
        i = 0; edge = Math.floor(edge * 0.85);
        if (edge < 200) throw new Error("That photo is too large. Choose another.");
        return next();
      });
    }
    return next();
  }
  function pickPhoto(f) {
    var err = talk.querySelector("#bfpTalkErr");
    err.textContent = "";
    if (!/^image\/(jpeg|png|webp)$/.test(f.type || "")) { err.textContent = "Choose a JPEG, PNG or WebP photo."; return; }
    loadImage(f).then(function (x) {
      return shrink(x.img).then(function (r) {
        URL.revokeObjectURL(x.url);
        setAttach({ kind: "photo", blob: r.blob, w: r.w, h: r.h, blobUrl: URL.createObjectURL(r.blob) });
        talk.querySelector("#bfpTalkInput").focus();
      });
    }).catch(function (e) { err.textContent = (e && e.message) || "That photo could not be used."; });
  }
  /* the posts' photo path; resolves the Media Library item ({ id, url }) */
  function uploadPhoto(a) {
    var fd = new FormData();
    fd.append("file", a.blob, a.blob.type === "image/webp" ? "photo.webp" : "photo.jpg");
    return window.fetch(api() + "/api/posts/photos", { method: "POST", headers: { "Authorization": "Bearer " + token() }, body: fd })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d || !d.item || !d.item.id) throw new Error((d && d.error) || "The photo did not upload. Try again.");
        return d.item;
      }); });
  }
  function setGifsOn(on) { gifsOn = !!on; if (talk) talk.querySelector("#bfpTalkGif").hidden = !gifsOn; }
  function openGifs() {
    if (!gifsOn) return;
    var sheet = talk.querySelector("#bfp-gifs");
    sheet.hidden = false;
    talk.querySelector("#bfpGifsQ").focus();
    if (!gifState) loadGifs("", talk.querySelector("[data-gif-chip='']"));
  }
  function closeGifs() { var s = talk && talk.querySelector("#bfp-gifs"); if (s && !s.hidden) { s.hidden = true; talk.querySelector("#bfpTalkGif").focus(); } }
  function drawGifs(list) {
    // NAMED (Dec 12 2026, MS): the GIFs go in .bfp-gifs-cols inside the scroller (BEFORE straight into #bfpGifsGrid)
    talk.querySelector("#bfpGifsGrid").innerHTML = "<div class=\"bfp-gifs-cols\">" + list.map(function (g, i) {
      var src = stillMotion() ? gifStill(g.preview) || gifStill(g.url) : g.preview;
      return '<button type="button" class="bfp-gif" data-gif="' + i + '" aria-label="Choose this GIF" style="aspect-ratio:' + g.w + " / " + g.h + '">' +
        (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : "") + '</button>';
    }).join("") + "</div>";
  }
  function loadGifs(q, chip) {
    var note = talk.querySelector("#bfpGifsNote"), ask = ++loadGifs.n;
    Array.prototype.forEach.call(talk.querySelectorAll("[data-gif-chip]"), function (c) { c.classList.toggle("is-on", c === chip); });
    note.textContent = "";
    call("GET", q ? "/api/gifs/search?q=" + encodeURIComponent(q) : "/api/gifs/trending").then(function (r) {
      if (ask !== loadGifs.n) return;
      var b = r.body || {};
      if (b.off) { setGifsOn(false); closeGifs(); return; }
      if (!r.ok) { note.textContent = b.error || "GIFs could not be loaded. Try again."; return; }
      if (b.limited) note.textContent = "Search is busy, try again shortly";
      gifState = { list: Array.isArray(b.gifs) ? b.gifs : [] };
      if (!gifState.list.length && !b.limited) note.textContent = "No GIFs found. Try another word.";
      drawGifs(gifState.list);
    }).catch(function () { if (ask === loadGifs.n) note.textContent = "GIFs could not be loaded. Check your connection."; });
  }
  loadGifs.n = 0;
  function mediaHtml(c) {
    var m = c.media;
    if (!m || !safeUrl(m.url) || !/^https:/.test(m.url)) return "";
    if (m.kind === "photo") return '<button type="button" class="bfp-c-media is-photo" data-c-media="' + esc(c.id) + '" aria-label="Open the photo"><img src="' + esc(m.url) + '" alt="" loading="lazy" decoding="async"></button>';
    if (m.kind !== "gif") return "";
    var w = Number(m.w) || 1, h = Number(m.h) || 1, hh = Math.max(40, Math.min(240, Math.round(112 * h / w))), src = gifSrc(m.url);
    return '<button type="button" class="bfp-c-media is-gif" data-c-media="' + esc(c.id) + '" aria-label="' + (src === m.url ? "GIF" : "Play the GIF") + '" style="height:' + hh + 'px">' +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : "") + '<span class="bfp-gif-tag">GIF</span></button>';
  }
  function talkTitle(count) {
    var t = talk.querySelector("#bfp-talk-title"), k = Math.max(0, Number(count) || 0);
    t.textContent = n(k) + (k === 1 ? " comment" : " comments");
  }
  function setReply(c) {
    talkState.replyTo = c;
    var box = talk.querySelector("#bfpReplying");
    box.hidden = !c;
    if (c) { talk.querySelector("#bfpReplyingTo").textContent = "Replying to " + ((c.author && c.author.name) || "a member"); talk.querySelector("#bfpTalkInput").focus(); }
  }
  function commentHtml(c, reply) {
    var a = c.author || {};
    var acts = c.deleted ? "" : '<div class="bfp-c-acts">' +
      (reply ? "" : '<button type="button" class="bfp-c-act" data-c-act="reply" data-c="' + esc(c.id) + '">Reply</button>') +
      (c.mine ? '<button type="button" class="bfp-c-act" data-c-act="delete" data-c="' + esc(c.id) + '">Delete</button>' : "") +
      (c.can_hide ? '<button type="button" class="bfp-c-act" data-c-act="hide" data-c="' + esc(c.id) + '">Hide</button>' : "") +
      (!c.mine ? '<button type="button" class="bfp-c-act" data-c-act="report" data-c="' + esc(c.id) + '">Report</button>' : "") + '</div>';
    /* NAMED (Dec 12 2026, MS, boards ms-1 right phone, cm-1, cm-2): + the author's round avatar (the cosmic sheet's, photo or initials),
       the photo or GIF under the text, and the heart with the count on the right (tap toggles your like; who liked is never shown).
       BEFORE '<li ...><div class="bfp-c-top">...</div><p class="bfp-c-body">...</p>' + acts + '</li>' with no avatar, media or heart. */
    var liked = !!c.liked_by_me, likes = Number(c.like_count) || 0;
    var heart = c.deleted ? "" : '<button type="button" class="bfp-c-like" data-c-like="' + esc(c.id) + '" aria-pressed="' + liked + '" aria-label="' + (liked ? "Unlike" : "Like") + ' this comment, ' + n(likes) + (likes === 1 ? " like" : " likes") + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + PB_PATH.like + '"/></svg><span>' + (likes ? n(likes) : "") + '</span></button>';
    var av = c.deleted ? '<span class="bfcs-av bfp-c-av is-none" aria-hidden="true"></span>' : cosAvatar(a).replace('class="bfcs-av"', 'class="bfcs-av bfp-c-av"');
    return '<li class="bfp-c' + (reply ? " is-reply" : "") + (c.deleted ? " is-deleted" : "") + '" data-comment="' + esc(c.id) + '">' + av + '<div class="bfp-c-main">' +
      '<div class="bfp-c-top">' + (c.deleted ? '<span class="bfp-c-name">[deleted]</span>' : '<a class="bfp-c-name" href="' + esc(safeUrl(a.link) || "#") + '">' + esc(a.name || "A member") + vb(a.verified) + '</a>') +
      '<span class="bfp-c-time">' + esc(ago(c.created_at)) + '</span></div>' +
      '<p class="bfp-c-body">' + esc(c.body) + '</p>' + (c.deleted ? "" : mediaHtml(c)) + acts + '</div>' + heart + '</li>';
  }
  function renderComments() {
    var list = talk.querySelector("#bfpTalkList");
    var all = talkState.comments;
    if (!all.length) { list.innerHTML = '<li class="bfp-empty">No comments yet. Start the talk.</li>'; return; }
    var tops = all.filter(function (c) { return !c.parent_id; });
    var html = tops.map(function (t) {
      return commentHtml(t, false) + all.filter(function (c) { return c.parent_id === t.id; }).map(function (r) { return commentHtml(r, true); }).join("");
    }).join("");
    // a reply whose top comment is not in the page is shown on its own
    html += all.filter(function (c) { return c.parent_id && !tops.some(function (t) { return t.id === c.parent_id; }); }).map(function (r) { return commentHtml(r, true); }).join("");
    list.innerHTML = html;
  }
  /* NAMED (Nov 21 2026, P3-1B): the server's comment_rule (GET /comments) decides; the box replaces the form */
  function talkRule(rule) {
    var form = talk.querySelector("#bfpTalkForm"), box = talk.querySelector("#bfpTalkMembers");
    form.hidden = !!rule; box.hidden = !rule;
    talk.querySelector("#bfpTalkRule").textContent = rule || "";
  }
  function openTalk(postId, from) {
    if (!token()) { needSignIn(); return; }
    ensureTalk();
    talkState = { postId: postId, comments: [], replyTo: null, from: from || document.activeElement, attach: null };
    setReply(null);
    talkRule(null);
    // NAMED (Dec 12 2026, MS): no attachment, the GIF sheet closed, "N comments" from the post's count (then the server's). BEFORE none
    setAttach(null);
    talk.querySelector("#bfp-gifs").hidden = true;
    talkTitle(posts[postId] ? posts[postId].comment_count : 0);
    talk.querySelector("#bfpTalkErr").textContent = "";
    talk.querySelector("#bfpTalkList").innerHTML = '<li class="bfp-empty">Loading...</li>';
    talkBack.hidden = false; talk.hidden = false;
    talk.querySelector("#bfpTalkInput").focus();
    call("GET", "/api/posts/" + encodeURIComponent(postId) + "/comments").then(function (r) {
      if (!talkState || talkState.postId !== postId) return;
      if (!r.ok) { talk.querySelector("#bfpTalkList").innerHTML = '<li class="bfp-empty">' + esc(r.body.error || "The comments could not be loaded.") + '</li>'; return; }
      talkState.comments = r.body.comments || [];
      if (r.body.can_comment === false) talkRule(r.body.comment_rule);   // NAMED (Nov 21 2026, P3-1B; FX3: the server's sentence only)
      // NAMED (Dec 12 2026, MS): the server's comment count, and the GIF button only when the server has GIFs on. BEFORE none
      if (typeof r.body.comment_count === "number") talkTitle(r.body.comment_count);
      setGifsOn(r.body.gifs_on === true);
      renderComments();
    }).catch(function () { talk.querySelector("#bfpTalkList").innerHTML = '<li class="bfp-empty">The comments could not be loaded. Check your connection.</li>'; });
  }
  function closeTalk() {
    if (!talk || talk.hidden) return;
    talk.hidden = true; talkBack.hidden = true;
    var from = talkState && talkState.from;
    if (from && from.focus) { try { from.focus(); } catch (e) { /* gone */ } }
  }
  function bumpTalk(postId, by) {
    var p = posts[postId];
    if (!p) return;
    p.comment_count = Math.max(0, (Number(p.comment_count) || 0) + by);
    Array.prototype.forEach.call(document.querySelectorAll('[data-post="' + postId + '"] [data-count="talk"]'), function (x) { x.textContent = n(p.comment_count); });
  }
  function sendComment() {
    var input = talk.querySelector("#bfpTalkInput"), btn = talk.querySelector("#bfpTalkSend"), err = talk.querySelector("#bfpTalkErr");
    var text = input.value.trim();
    // NAMED (Dec 12 2026, MS): text, a photo or GIF, or both. A photo is uploaded now, on the posts' photo path, then named by its id.
    // BEFORE "if (!text) { err.textContent = ...; return; }" and the body was { body, parent_id } only
    var att = talkState.attach;
    if (!text && !att) { err.textContent = "Write something to send."; return; }
    btn.disabled = true; err.textContent = "";
    var body = { body: text };
    if (talkState.replyTo) body.parent_id = talkState.replyTo.id;
    var postId = talkState.postId;
    var ready = !att ? Promise.resolve(null)
      : att.kind === "gif" ? Promise.resolve({ kind: "gif", gif_id: att.gif_id, url: att.url, w: att.w, h: att.h })
      : (att.item ? Promise.resolve(att.item) : uploadPhoto(att).then(function (item) { att.item = item; return item; }))
          .then(function (item) { return { kind: "photo", media_id: item.id, w: att.w, h: att.h }; });
    ready.then(function (media) {
      if (media) body.media = media;
      return call("POST", "/api/posts/" + encodeURIComponent(postId) + "/comments", body);
    }).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { if (r.body && r.body.reason === "members_only") { talkRule(r.body.error); return; } err.textContent = r.body.error || "That did not send. Try again."; return; }
      talkState.comments.push(r.body.comment);
      input.value = ""; input.style.height = ""; talk.querySelector("#bfpTalkCount").textContent = "0 / " + COMMENT_MAX; talk.querySelector("#bfpTalkCount").hidden = true;
      setReply(null);
      setAttach(null);
      renderComments();
      bumpTalk(postId, 1);
      liftOwnTap(postId, "comment");   // SL 2026-12-26. BEFORE none
      talkTitle(posts[postId] ? posts[postId].comment_count : talkState.comments.length);
      var list = talk.querySelector("#bfpTalkList");
      list.scrollTop = list.scrollHeight;
    // NAMED (Dec 12 2026, MS): a photo upload's own refusal is shown. BEFORE always "That did not send. Check your connection."
    }).catch(function (e) { btn.disabled = false; err.textContent = (e && e.message && !/fetch|network/i.test(e.message)) ? e.message : "That did not send. Check your connection."; });
  }
  function onCommentClick(e) {
    // NAMED (Dec 12 2026, MS): a comment's photo opens the app's photo viewer; a still GIF (reduce motion) plays on a tap; the heart
    // toggles your like. BEFORE only the actions (Reply, Delete, Hide, Report)
    var md = e.target.closest("[data-c-media]");
    if (md) {
      var mc = talkState.comments.filter(function (x) { return x.id === md.getAttribute("data-c-media"); })[0];
      if (!mc || !mc.media) return;
      if (mc.media.kind === "photo") { openPhoto(mc.media.url); return; }
      var gi = md.querySelector("img");
      if (!gi) { gi = document.createElement("img"); gi.alt = ""; md.insertBefore(gi, md.firstChild); }
      if (gi.getAttribute("src") !== mc.media.url) { gi.src = mc.media.url; md.setAttribute("aria-label", "GIF"); }
      return;
    }
    var lk = e.target.closest("[data-c-like]");
    if (lk) { likeComment(lk); return; }
    var b = e.target.closest("[data-c-act]");
    if (!b) return;
    var id = b.getAttribute("data-c"), act = b.getAttribute("data-c-act");
    var c = talkState.comments.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    if (act === "reply") { setReply(c); return; }
    if (act === "report") { if (window.BFSafety) window.BFSafety.openReport({ type: "comment", id: id, name: c.author && c.author.name }); return; }
    b.disabled = true;
    (act === "delete" ? call("DELETE", "/api/comments/" + encodeURIComponent(id)) : call("POST", "/api/comments/" + encodeURIComponent(id) + "/hide")).then(function (r) {
      if (!r.ok) { b.disabled = false; talk.querySelector("#bfpTalkErr").textContent = r.body.error || "That did not work. Try again."; return; }
      // NAMED (Dec 12 2026, MS): + the photo or GIF and the likes cleared, as the server does. BEFORE the media and likes were not there
      if (act === "delete") { c.deleted = true; c.body = "[deleted]"; c.mine = false; c.author = null; c.media = null; c.like_count = 0; c.liked_by_me = false; }
      else talkState.comments = talkState.comments.filter(function (x) { return x.id !== id; });
      renderComments();
    }).catch(function () { b.disabled = false; });
  }
  /* NAMED (Dec 12 2026, MS): like or unlike a comment (POST or DELETE /api/comments/:id/like): drawn at once, put back if refused. BEFORE none */
  function likeComment(btn) {
    var id = btn.getAttribute("data-c-like");
    var c = talkState.comments.filter(function (x) { return x.id === id; })[0];
    if (!c || btn.disabled) return;
    var on = !c.liked_by_me, was = { liked: c.liked_by_me, count: Number(c.like_count) || 0 };
    c.liked_by_me = on; c.like_count = Math.max(0, was.count + (on ? 1 : -1));
    var had = document.activeElement === btn;
    renderComments();
    if (had) { var nb = talk.querySelector('[data-c-like="' + id + '"]'); if (nb) nb.focus(); }
    call(on ? "POST" : "DELETE", "/api/comments/" + encodeURIComponent(id) + "/like").then(function (r) {
      if (r.ok && r.body) { c.liked_by_me = !!r.body.liked_by_me; c.like_count = Number(r.body.like_count) || 0; }
      else {
        c.liked_by_me = was.liked; c.like_count = was.count;
        if (r.body && r.body.reason === "members_only") talkRule(r.body.error);
        else talk.querySelector("#bfpTalkErr").textContent = (r.body && r.body.error) || "That did not work. Try again.";
      }
      renderComments();
    }).catch(function () { c.liked_by_me = was.liked; c.like_count = was.count; renderComments(); });
  }

  /* ── clicks on posts, for every feed on the page ── */
  document.addEventListener("click", function (e) {
    var post = e.target.closest && e.target.closest(".bfp-post");
    var f = e.target.closest && e.target.closest("[data-follow]");
    if (f && !f.closest(".bfp-menu")) { e.preventDefault(); follow(f); return; }
    if (!post) return;
    var photo = e.target.closest(".bfp-photo");
    if (photo) { openPhoto(photo.getAttribute("data-full")); return; }
    var help = e.target.closest(".bfp-help");   // NAMED (Nov 23 2026, P3-3)
    if (help) { canHelp(post, help); return; }
    var act = e.target.closest(".bfp-act");
    if (!act) return;
    var kind = act.getAttribute("data-act");
    // NAMED (Dec 11 2026, AU, board AUPost): on your OWN post a tap on the Like or Talk number (or below the icon) opens Who engaged with
    // this post (whoSheet); the heart icon itself still likes, as before. A keyboard press (no pointer position) keeps the old action.
    // BEFORE the whole button liked or opened Talk.
    if ((kind === "like" || kind === "talk") && whoTap(post, act, e)) { whoSheet(post, kind === "like" ? "likes" : "comments", act); return; }
    if (kind === "like" || kind === "save") toggle(post, kind, act);
    else if (kind === "talk") openTalk(post.getAttribute("data-post"), act);
    // NAMED (Dec 10 2026, CT): + an own post's slot (data-own) shows its note (ownTipNote)
    // NAMED (Dec 11 2026, TP): an own post's coin opens the wallet sheet (ownSheet). BEFORE ownTipNote(post, act), the note
    else if (kind === "tip") { if (act.getAttribute("data-own") === "1") ownSheet(post, act); else if (MEMBER === true && act.getAttribute("data-tip") === "1") tipSheet(post, act); }   // NAMED (Dec 3 2026, CF1): BEFORE soon("tip", act). NAMED (Dec 10 2026, CT): your own post's Tip BFC shows its note (ownTipNote); BEFORE `if (MEMBER === true && act.getAttribute("data-tip") === "1") tipSheet(post, act);` only
    else if (kind === "share") { pbPlay(act, "share"); if (phone() && post.closest(".bfp-feed.is-full")) options(post, act); else share(post); }   // NAMED (Dec 10 2026, PB): + the swoosh (pbPlay). BEFORE without it
  });
  /* NAMED (Nov 20 2026, FX1): the approved design has no three-dot menu on a full-screen post, so on a phone Share opens the
     post's options: Share link first, then (the author's) Edit and Delete, or Report, Block and Mute (scripts/bf-safety.js). */
  function options(el, from) {
    var p = posts[el.getAttribute("data-post")] || {}, a = p.author || {};
    if (!window.BFSafety || !window.BFSafety.openMenu) { share(el); return; }
    var extra = [{ label: "Share link", run: function () { share(el); } }];
    if (p.mine && p.intent === "need") extra.push(foundItem(el, p));   // NAMED (Nov 23 2026, P3-3)
    if (p.mine) extra.push({ label: "Edit", run: function () { editPost(el, p); } }, { label: "Delete", danger: true, run: function () { deletePost(el, p); } });
    window.BFSafety.openMenu({ type: "post", id: p.id, userId: a.id, name: a.name, where: ORIGIN + "/p/" + p.id, extra: extra, own: p.mine === true,   // NAMED (Dec 3 2026, CF1): + own
      onChange: function () { el.parentNode && el.parentNode.removeChild(el); } }, from);
  }

  /* ── NAMED (Dec 11 2026, TP, boards TPOwn, TPOwnAll, TPSend and TPSent): the cosmic sheet ──
     ONE shared sheet (cosSheet, BFFeed.cosSheet; CSS .bfcs-*) for the wallet sheet on an own post, the Tip sheet, and later sheets (AU):
     black glass, a dim behind it, the boards' static star layer (copied exactly, behind the content, never over text), the grab handle
     and the black glass X. It closes with the X, a swipe down on the sheet, a tap on the dim, or Escape: it slides down and BOTH elements
     are REMOVED from the page (never only hidden), so nothing stays over the feed and the feed scrolls and swipes at once.
     BEFORE: CT's own-post note (ownTipNote, #bfp-own-tip: a fixed note hidden by a 3 s timer, never removed; on iPhone it stayed on screen,
     see the TP report) and CF1's #bfp-tip sheet (hidden, never removed; closed by the dim and Escape only). */
  var COS_STARS = "<svg style=\"position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none\" viewBox=\"0 0 390 640\" preserveAspectRatio=\"xMidYMin slice\"><circle cx=\"126.3\" cy=\"96.5\" r=\"0.85\" fill=\"#ffffff\" opacity=\"0.38\"/><circle cx=\"142.6\" cy=\"37.1\" r=\"0.70\" fill=\"#ffffff\" opacity=\"0.48\"/><circle cx=\"169.1\" cy=\"44.7\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.68\"/><circle cx=\"322.5\" cy=\"79.2\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.73\"/><circle cx=\"225.1\" cy=\"253.9\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.38\"/><circle cx=\"112.9\" cy=\"92.3\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.69\"/><circle cx=\"40.2\" cy=\"365.6\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.57\"/><circle cx=\"220.1\" cy=\"396.2\" r=\"0.60\" fill=\"#DCEBFF\" opacity=\"0.76\"/><circle cx=\"303.1\" cy=\"298.0\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.57\"/><circle cx=\"309.8\" cy=\"447.4\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.40\"/><circle cx=\"204.8\" cy=\"560.1\" r=\"0.85\" fill=\"#ffffff\" opacity=\"0.62\"/><circle cx=\"46.0\" cy=\"267.6\" r=\"1.00\" fill=\"#FFF4E0\" opacity=\"0.56\"/><circle cx=\"164.5\" cy=\"615.7\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.81\"/><circle cx=\"132.6\" cy=\"224.1\" r=\"0.60\" fill=\"#FFF4E0\" opacity=\"0.70\"/><circle cx=\"26.8\" cy=\"59.9\" r=\"0.55\" fill=\"#ffffff\" opacity=\"0.63\"/><circle cx=\"23.7\" cy=\"449.0\" r=\"0.85\" fill=\"#FFF4E0\" opacity=\"0.70\"/><circle cx=\"111.0\" cy=\"246.9\" r=\"0.85\" fill=\"#FFF4E0\" opacity=\"0.56\"/><circle cx=\"138.6\" cy=\"391.0\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.39\"/><circle cx=\"50.4\" cy=\"158.5\" r=\"0.60\" fill=\"#FFF4E0\" opacity=\"0.90\"/><circle cx=\"31.4\" cy=\"287.5\" r=\"0.70\" fill=\"#ffffff\" opacity=\"0.52\"/><circle cx=\"319.5\" cy=\"553.0\" r=\"0.55\" fill=\"#ffffff\" opacity=\"0.77\"/><circle cx=\"266.3\" cy=\"243.5\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.44\"/><circle cx=\"59.0\" cy=\"421.5\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.64\"/><circle cx=\"102.5\" cy=\"2.6\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.67\"/><circle cx=\"371.7\" cy=\"441.9\" r=\"0.70\" fill=\"#ffffff\" opacity=\"0.92\"/><circle cx=\"178.1\" cy=\"557.4\" r=\"1.00\" fill=\"#DCEBFF\" opacity=\"0.76\"/><circle cx=\"155.2\" cy=\"252.2\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.73\"/><circle cx=\"74.3\" cy=\"630.2\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.45\"/><circle cx=\"234.3\" cy=\"65.5\" r=\"0.70\" fill=\"#ffffff\" opacity=\"0.44\"/><circle cx=\"370.1\" cy=\"392.8\" r=\"0.35\" fill=\"#DCEBFF\" opacity=\"0.87\"/><circle cx=\"57.9\" cy=\"161.4\" r=\"0.55\" fill=\"#FFF4E0\" opacity=\"0.71\"/><circle cx=\"47.9\" cy=\"543.3\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.64\"/><circle cx=\"33.5\" cy=\"65.4\" r=\"0.55\" fill=\"#FFF4E0\" opacity=\"0.79\"/><circle cx=\"323.3\" cy=\"103.3\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.47\"/><circle cx=\"57.2\" cy=\"347.6\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.80\"/><circle cx=\"381.6\" cy=\"552.5\" r=\"0.85\" fill=\"#ffffff\" opacity=\"0.86\"/><circle cx=\"354.2\" cy=\"227.6\" r=\"0.45\" fill=\"#ffffff\" opacity=\"0.67\"/><circle cx=\"248.2\" cy=\"392.5\" r=\"1.00\" fill=\"#ffffff\" opacity=\"0.94\"/><circle cx=\"314.4\" cy=\"523.7\" r=\"0.85\" fill=\"#ffffff\" opacity=\"0.83\"/><circle cx=\"201.9\" cy=\"227.6\" r=\"0.35\" fill=\"#ffffff\" opacity=\"0.94\"/><circle cx=\"184.2\" cy=\"123.9\" r=\"0.70\" fill=\"#FFF4E0\" opacity=\"0.92\"/><circle cx=\"315.3\" cy=\"462.8\" r=\"0.55\" fill=\"#ffffff\" opacity=\"0.92\"/><circle cx=\"31.4\" cy=\"65.4\" r=\"0.60\" fill=\"#ffffff\" opacity=\"0.47\"/><circle cx=\"188.2\" cy=\"630.6\" r=\"0.70\" fill=\"#FFF4E0\" opacity=\"0.85\"/><circle cx=\"354.6\" cy=\"220.2\" r=\"0.85\" fill=\"#ffffff\" opacity=\"0.40\"/><circle cx=\"354.8\" cy=\"500.7\" r=\"1.00\" fill=\"#ffffff\" opacity=\"0.47\"/><g><circle cx=\"330\" cy=\"46\" r=\"3\" fill=\"#fff\" opacity=\".10\"/><path d=\"M321 46h18\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><path d=\"M330 37v18\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><circle cx=\"330\" cy=\"46\" r=\"1.05\" fill=\"#fff\"/></g><g><circle cx=\"48\" cy=\"250\" r=\"3\" fill=\"#fff\" opacity=\".10\"/><path d=\"M41 250h14\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><path d=\"M48 243v14\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><circle cx=\"48\" cy=\"250\" r=\"1.05\" fill=\"#fff\"/></g><g><circle cx=\"300\" cy=\"520\" r=\"3\" fill=\"#fff\" opacity=\".10\"/><path d=\"M294 520h12\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><path d=\"M300 514v12\" stroke=\"#fff\" stroke-width=\".55\" opacity=\".55\"/><circle cx=\"300\" cy=\"520\" r=\"1.05\" fill=\"#fff\"/></g></svg>";
  var COS_MS = 240, cosOpen = null;
  function cosReduced() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function cosSheet(o) {
    addStyle();
    if (cosOpen) cosOpen.close(true);
    var dim = document.createElement("div"), el = document.createElement("div"), done = false, from = o.from || document.activeElement;
    dim.className = "bfcs-dim";
    el.className = "bfcs" + (o.cls ? " " + o.cls : "");
    if (o.id) el.id = o.id;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    if (o.label) el.setAttribute("aria-label", o.label);
    el.style.height = "calc(" + o.height + "px + env(safe-area-inset-bottom, 0px))";
    el.innerHTML = COS_STARS + '<div class="bfcs-grab" aria-hidden="true"></div>' +
      '<button type="button" class="bfcs-x" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="#E6EAF5" stroke-width="2.4" stroke-linecap="round"/></svg></button>' +
      '<div class="bfcs-body">' + o.html + '</div>';
    var api = { el: el, dim: dim, close: close, closed: function () { return done; } };
    function onKey(e) { if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); e.stopPropagation(); close(); } }
    function gone() { [el, dim].forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); }); if (o.onClose) o.onClose(); }
    function close(now) {
      if (done) return;
      done = true;
      if (cosOpen === api) cosOpen = null;
      document.removeEventListener("keydown", onKey, true);
      if (now === true || cosReduced()) gone();
      else { el.style.transform = ""; el.classList.remove("is-drag"); el.classList.add("is-out"); dim.classList.add("is-out"); setTimeout(gone, COS_MS); }
      if (now !== true && from && from.focus && document.body.contains(from)) { try { from.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    }
    dim.addEventListener("click", function () { close(); });
    el.querySelector(".bfcs-x").addEventListener("click", function () { close(); });
    document.addEventListener("keydown", onKey, true);
    // a swipe down on the sheet: it follows the finger; past 80 px (or a quick flick) it closes, otherwise it settles back
    var y0 = null, dy = 0, t0 = 0;
    el.addEventListener("touchstart", function (e) {
      if (done || e.touches.length !== 1) { y0 = null; return; }
      var sc = e.target && e.target.closest ? e.target.closest(".bfcs-list") : null;
      if (sc && sc.scrollTop > 0) { y0 = null; return; }
      y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); el.classList.add("is-drag");
    }, { passive: true });
    el.addEventListener("touchmove", function (e) {
      if (y0 === null || done) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      el.style.transform = dy ? "translateY(" + dy + "px)" : "";
      if (dy > 0 && e.cancelable) e.preventDefault();
    }, { passive: false });
    function swipeEnd() {
      if (y0 === null) return;
      y0 = null; el.classList.remove("is-drag");
      var quick = dy > 30 && dy / Math.max(1, Date.now() - t0) > 0.5;
      if (dy > 80 || quick) close(); else el.style.transform = "";
      dy = 0;
    }
    el.addEventListener("touchend", swipeEnd); el.addEventListener("touchcancel", swipeEnd);
    document.body.appendChild(dim); document.body.appendChild(el);
    el.tabIndex = -1; try { el.focus({ preventScroll: true }); } catch (e) { /* none */ }   // focus in the sheet (Escape, Tab), no ring on a choice
    cosOpen = api;
    if (o.onOpen) o.onOpen(api);
    return api;
  }
  /* NAMED (Dec 11 2026, TPB, Fix A): every sheet coin is coinImg(D), exactly coin-D 1x, 2D 2x and 3D 3x: the new files coin-18, 24, 36, 48,
     54, 72, 144 and 216 (Lanczos from coin-master.png, as the others) join 20 / 40 / 60 and 28 / 56 / 84. BEFORE coinAt(D): coinImg(D) when the
     three files existed, otherwise a srcset of the nearest larger existing files (width descriptors, sizes D px), with its COIN_FILES list. */
  var COS_AV = ["#c98b6b", "#7DA3C9", "#e0b48f", "#8a5a3a", "#6b4a33"];   // the boards' avatar colours, solid (no gradients)
  function cosAvatar(person) {
    var name = (person && person.name) || "A member", url = safeUrl(person && person.avatar_url);
    if (url) return '<span class="bfcs-av"><img' + avAttr(person && person.id) + ' data-bf-av-ring="off" src="' + esc(url) + '" alt="" loading="lazy" decoding="async"></span>';
    var parts = name.trim().split(/\s+/), ini = ((parts[0] || "")[0] || "") + (parts.length > 1 ? (parts[parts.length - 1][0] || "") : "");
    var h = 0, k = String((person && person.id) || name);
    for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    return '<span class="bfcs-av" style="background:' + COS_AV[h % COS_AV.length] + '" aria-hidden="true">' + esc(ini.toUpperCase()) + '</span>';
  }
  function tipAgo(iso) { var a = ago(iso); return a === "now" ? "just now" : /^\d+[mhd]$/.test(a) ? a + " ago" : a; }

  /* ── NAMED (Dec 11 2026, AU, boards AUPost, AULikes and AUComments): Who engaged with this post ──
     Only on your own post: the Like or Talk number opens it (the heart still likes). Tabs Likes, Comments and Tips with their counts;
     rows: the avatar, the name, "Follows you" in cyan when they follow you, the city (members who opted in to Local) and when; the
     Comments tab shows what they said, the Tips tab "Tipped N BFC". Message on every row (the Inbox); Follow only when you do not follow
     them yet. GET /api/audience/post/:id (lib/audience.js: owner-only, batched, blocked members left out). SAVES STAY PRIVATE: nobody
     can see who saved, anywhere. BEFORE none. */
  var WHO = {
    title: "Who engaged with this post", sub: "Everyone here is a potential customer.",
    tabs: [["likes", "Likes"], ["comments", "Comments"], ["tips", "Tips"]],
    reading: "Reading...", down: "This could not be read just now.",
    none: { likes: "No likes yet.", comments: "No comments yet.", tips: "No tips yet." },
    fy: "Follows you", msg: "Message", follow: "Follow",
    tipped: function (v) { return "Tipped " + n(v) + " BFC"; }
  };
  function whoTap(post, act, e) {
    var p = posts[post.getAttribute("data-post")] || {};
    if (p.mine !== true || !e || (!e.clientX && !e.clientY)) return false;
    if (e.target.closest && e.target.closest("[data-count]")) return true;
    var ic = act.querySelector(".bfpb-ic"), r = ic && ic.getBoundingClientRect();
    return !!(r && r.height && e.clientY > r.bottom);
  }
  function auRow(x, tab) {
    var who = x.person || {}, line = [x.city, tipAgo(x.at)].filter(Boolean).join(" \u00b7 ");
    var said = tab === "comments" && x.comment ? '<div class="bfau-said">\u201c' + esc(x.comment) + '\u201d</div>' : tab === "tips" ? '<div class="bfau-said">' + esc(WHO.tipped(x.tip_bfc)) + '</div>' : "";
    return '<div class="bfau-row">' + cosAvatar(who) + '<div class="bfau-who"><div><b>' + esc(who.name || "A member") + '</b>' + (x.follows_you ? '<span class="bfau-fy">' + esc(WHO.fy) + '</span>' : "") + '</div>' +
      '<div class="bfcs-muted">' + esc(line) + '</div>' + said + '</div><div class="bfau-acts">' +
      '<a class="bfau-b" href="/inbox.html?with=' + encodeURIComponent(who.id || "") + '">' + esc(WHO.msg) + '</a>' +
      (x.you_follow ? "" : '<button type="button" class="bfau-b bfau-c" data-follow="' + esc(who.id || "") + '" aria-label="' + esc(WHO.follow + " " + (who.name || "this member")) + '">' + esc(WHO.follow) + '</button>') +
      '</div></div>';
  }
  function whoSheet(post, tab, from) {
    var p = posts[post.getAttribute("data-post")] || {};
    if (!p.id || p.mine !== true) return;
    var cache = {}, cur = tab;
    var sheet = cosSheet({ id: "bfcs-who", cls: "bfcs-who", height: 610, label: WHO.title, from: from,
      html: '<div class="bfau-h">' + esc(WHO.title) + '</div><div class="bfcs-muted bfau-sub">' + esc(WHO.sub) + '</div>' +
        '<div class="bfau-chips" role="tablist">' + WHO.tabs.map(function (t) {
          return '<button type="button" role="tab" class="bfcs-chip bfau-chip' + (t[0] === cur ? " is-on" : "") + '" data-tab="' + t[0] + '" aria-selected="' + (t[0] === cur) + '">' + esc(t[1]) + ' <b data-n="' + t[0] + '"></b></button>';
        }).join("") + '</div>' +
        '<div class="bfau-list" id="bfauWho" role="tabpanel" aria-live="polite"><p class="bfcs-muted">' + esc(WHO.reading) + '</p></div>' });
    var root = sheet.el, listEl = root.querySelector("#bfauWho");
    function counts(c) { WHO.tabs.forEach(function (t) { var b = root.querySelector('[data-n="' + t[0] + '"]'); if (b && c && typeof c[t[0]] === "number") b.textContent = n(c[t[0]]); }); }
    function render(t, body) {
      if (sheet.closed() || t !== cur) return;
      if (!body) { listEl.innerHTML = '<p class="bfcs-muted">' + esc(WHO.down) + '</p>'; return; }
      counts(body.counts);
      var rows = Array.isArray(body.rows) ? body.rows : [];
      listEl.innerHTML = rows.length ? rows.map(function (x) { return auRow(x, t); }).join("") : '<p class="bfcs-muted">' + esc(WHO.none[t]) + '</p>';
    }
    function load(t) {
      if (cache[t]) { render(t, cache[t]); return; }
      listEl.innerHTML = '<p class="bfcs-muted">' + esc(WHO.reading) + '</p>';
      call("GET", "/api/audience/post/" + encodeURIComponent(p.id) + "?tab=" + t).then(function (r) {
        if (r.ok && r.body && r.body.counts) { cache[t] = r.body; render(t, r.body); } else render(t, null);
      }).catch(function () { render(t, null); });
    }
    Array.prototype.forEach.call(root.querySelectorAll(".bfau-chip"), function (b) {
      b.addEventListener("click", function () {
        cur = b.getAttribute("data-tab");
        Array.prototype.forEach.call(root.querySelectorAll(".bfau-chip"), function (x) { var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
        load(cur);
      });
    });
    load(cur);
  }
  /* "Tap a number to see who": beside your own post's Like, the first time one is on screen, once per member (the server's
     user_preferences.au_hint_seen_at, GET and POST /api/audience/hint; this browser also remembers). It fades by itself after 5 s,
     or at the first tap or scroll. */
  var HINT_KEY = "bf_au_hint_seen", HINT_MS = 5000, hintState = null;
  function hintSeenHere() { try { return localStorage.getItem(HINT_KEY) === "1"; } catch (e) { return false; } }
  function auHintWatch(el) {
    if (hintState === "done" || hintSeenHere() || !window.IntersectionObserver || !token()) return;
    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (x) { return x.isIntersecting && x.intersectionRatio > 0.6; })) return;
      io.disconnect();
      auHint(el);
    }, { threshold: [0.6] });
    setTimeout(function () { var b = el.querySelector('.bfp-act[data-act="like"]'); if (b) io.observe(b); }, 0);
  }
  function auHint(el) {
    if (hintState) return;
    hintState = "asking";
    call("GET", "/api/audience/hint").then(function (r) {
      if (!r.ok || !r.body || r.body.seen !== false) { hintState = "done"; if (r.ok) { try { localStorage.setItem(HINT_KEY, "1"); } catch (e) { /* private */ } } return; }
      var b = el.querySelector('.bfp-act[data-act="like"]'), ic = b && (b.querySelector(".bfpb-ic") || b), r2 = ic && ic.getBoundingClientRect();
      if (!r2 || !r2.height) { hintState = null; return; }
      hintState = "done";
      try { localStorage.setItem(HINT_KEY, "1"); } catch (e) { /* private */ }
      call("POST", "/api/audience/hint").catch(function () { /* shown; the server is told next time */ });
      addStyle();
      var h = document.createElement("div");
      h.className = "bfau-hint"; h.id = "bfau-hint"; h.setAttribute("role", "status");
      h.textContent = "Tap a number to see who";
      h.style.top = Math.round(r2.top + 12) + "px";
      h.style.right = Math.round(window.innerWidth - b.getBoundingClientRect().left + 6) + "px";
      document.body.appendChild(h);
      function gone() {
        document.removeEventListener("pointerdown", gone, true); window.removeEventListener("scroll", gone, true);
        h.classList.add("is-out"); setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 450);
      }
      setTimeout(gone, HINT_MS);
      document.addEventListener("pointerdown", gone, true); window.addEventListener("scroll", gone, true);
    }).catch(function () { hintState = null; });
  }

  /* ── NAMED (Dec 11 2026, TP, boards TPOwn and TPOwnAll): Tip BFC on your OWN post: the wallet sheet ──
     The coin, YOUR BIZCASH BALANCE (GET /api/wallet), the tabs This post and All tips, the count and total, then the tips: who, when
     (All tips: " · on <post title>") and +amount with the small coin; Open my wallet (wallet.html). GET /api/tips/received (lib/postTips.js
     tipsReceived: read only, owner-only, batched). Read fresh every time the sheet opens, so new tips show. BEFORE: ownTipNote. */
  var OWN = {
    label: "Your BizCash",
    cap: "YOUR BIZCASH BALANCE",
    balDown: "Your balance could not be read just now.",
    tabs: [["post", "This post"], ["all", "All tips"]],
    sum: function (tab, c) { return (Number(c) === 1 ? "1 tip" : n(c) + " tips") + (tab === "all" ? " this month" : " on this post"); },
    reading: "Reading tips...",
    down: "Tips could not be read just now.",
    none: { post: "No tips on this post yet.", all: "No tips this month yet." },
    wallet: "Open my wallet"
  };
  function ownSheet(el, from) {
    var p = posts[el.getAttribute("data-post")] || {};
    if (!p.id) return;
    var cache = {}, tab = "post";
    var sheet = cosSheet({ id: "bfcs-own", cls: "bfcs-own", height: 600, label: OWN.label, from: from,
      html: '<div class="bfcs-coin">' + coinImg(72) + '</div>' +
        '<div class="bfcs-cap bfcs-muted">' + esc(OWN.cap) + '</div>' +
        '<div class="bfcs-bal" id="bfcsBal" aria-live="polite">&nbsp;</div>' +
        '<div class="bfcs-tabs" role="tablist">' + OWN.tabs.map(function (t) {
          return '<button type="button" role="tab" class="bfcs-chip bfcs-tab' + (t[0] === tab ? " is-on" : "") + '" data-tab="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + esc(t[1]) + '</button>';
        }).join("") + '</div>' +
        '<div class="bfcs-sum" id="bfcsSum"><span class="bfcs-muted"></span><b></b></div>' +
        '<div class="bfcs-list" id="bfcsList" role="tabpanel" aria-live="polite"><p class="bfcs-muted">' + esc(OWN.reading) + '</p></div>' +
        '<div class="bfcs-foot"><a class="cbtn" href="/wallet.html">' + esc(OWN.wallet) + '</a></div>' });
    var root = sheet.el, balEl = root.querySelector("#bfcsBal"), sumEl = root.querySelector("#bfcsSum"), listEl = root.querySelector("#bfcsList");
    call("GET", "/api/wallet").then(function (r) {
      var b = r.ok && r.body ? Number(r.body.balance) : NaN;
      if (sheet.closed()) return;
      if (Number.isFinite(b)) { balEl.classList.remove("is-down"); balEl.innerHTML = esc(n(b)) + ' <span>BFC</span>'; }
      else { balEl.classList.add("is-down"); balEl.textContent = OWN.balDown; }
    }).catch(function () { if (!sheet.closed()) { balEl.classList.add("is-down"); balEl.textContent = OWN.balDown; } });
    function render(t, body) {
      if (sheet.closed() || t !== tab) return;
      if (!body) { sumEl.firstChild.textContent = ""; sumEl.lastChild.textContent = ""; listEl.innerHTML = '<p class="bfcs-muted">' + esc(OWN.down) + '</p>'; return; }
      sumEl.firstChild.textContent = OWN.sum(t, body.count);
      sumEl.lastChild.textContent = n(body.total) + " BFC";
      var tips = Array.isArray(body.tips) ? body.tips : [];
      listEl.innerHTML = tips.length ? tips.map(function (x) {
        var who = x.sender || {}, title = t === "all" && x.post && x.post.title ? " · on " + x.post.title : "";
        return '<div class="bfcs-row">' + cosAvatar(who) + '<div class="bfcs-who"><b>' + esc(who.name || "A member") + '</b><div class="bfcs-muted">' + esc(tipAgo(x.at) + title) + '</div></div>' +
          '<span class="bfcs-plus">+' + esc(n(x.amount)) + ' ' + coinImg(18) + '</span></div>';
      }).join("") : '<p class="bfcs-muted">' + esc(OWN.none[t]) + '</p>';
      if (t === "post" && typeof body.count === "number") ownCount(el, p, body.count, body.total);
    }
    function load(t) {
      if (cache[t]) { render(t, cache[t]); return; }
      listEl.innerHTML = '<p class="bfcs-muted">' + esc(OWN.reading) + '</p>';
      sumEl.firstChild.textContent = ""; sumEl.lastChild.textContent = "";
      var q = t === "all" ? "scope=all" : "scope=post&post=" + encodeURIComponent(p.id);
      call("GET", "/api/tips/received?" + q).then(function (r) {
        if (r.ok && r.body && typeof r.body.count === "number") { cache[t] = r.body; render(t, r.body); } else render(t, null);
      }).catch(function () { render(t, null); });
    }
    Array.prototype.forEach.call(root.querySelectorAll(".bfcs-tab"), function (b) {
      b.addEventListener("click", function () {
        tab = b.getAttribute("data-tab");
        Array.prototype.forEach.call(root.querySelectorAll(".bfcs-tab"), function (x) { var on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-selected", String(on)); });
        load(tab);
      });
    });
    load(tab);
  }
  /* the rail's count follows the sheet's fresh read */
  function ownCount(el, p, count, total) {
    p.own_tips = { count: count, total: total };
    var b = el.querySelector(".bfp-tip.is-own"); if (!b) return;
    var lab = b.querySelector(".bfp-tip-n");
    if (lab) lab.textContent = n(count);
    b.setAttribute("aria-label", "Tip BFC, " + tipCount(count));
  }

  /* ── NAMED (Dec 11 2026, TP, boards TPSend and TPSent): Tip <name> ──
     5, 10, 25 (chosen, as the board), 50, 100 or Other (a number field, whole BFC only), "Your balance: N BFC" (GET /api/wallet) and
     "Send N BFC". One tap sends through the existing route, POST /api/posts/:id/tip (lib/postTips.js holds every rule, limit and the
     ledger; nothing new moves money). The button is disabled from the first tap until the answer, so a double tap sends once. Sent: the
     sheet folds away, Live's coin tip effect and its sound play (BFLive.postTipFx: the same code, never a copy), and "Sent N BFC to <name>"
     with the new balance shows and fades by itself after about 3 s. Refused (too little BFC or any refusal): one line in the sheet,
     nothing sent, the balance unchanged. BEFORE: CF1's Tip BizCash sheet (10 / 25 / 50 / 100, the gradient button, a 4 s note above the tab bar). */
  var TIP = {
    chips: [5, 10, 25, 50, 100], start: 25, min: 1, max: 1000,
    tip: "Tip", other: "Other",
    send: function (v) { return v ? "Send " + n(v) + " BFC" : "Send BFC"; },
    bal: function (v) { return "Your balance: " + n(v) + " BFC"; },
    balWait: "Your balance: reading...",
    balDown: "Your balance could not be read just now.",
    fine: "Sent instantly from your wallet.",
    sent: function (v, name) { return "Sent " + n(v) + " BFC to " + name; },
    newBal: function (v) { return "New balance: " + n(v) + " BFC"; },
    amount: "A tip is a whole number of BizCash from 1 to 1,000 BFC. Nothing was sent.",
    balance: "You do not have that much BizCash. Nothing was sent.",
    failed: "The tip wasn't sent. Check your connection. Nothing was sent."
  };
  var SENT_MS = 3000, sentEl = null;
  function tipSent(amount, name, balance) {
    addStyle();
    if (sentEl && sentEl.parentNode) sentEl.parentNode.removeChild(sentEl);
    var note = sentEl = document.createElement("div");
    note.className = "bfcs-note"; note.id = "bfcs-sent"; note.setAttribute("role", "status");
    note.innerHTML = coinImg(28) + '<div><b>' + esc(TIP.sent(amount, name)) + '</b>' +
      (typeof balance === "number" ? '<div class="bfcs-muted">' + esc(TIP.newBal(balance)) + '</div>' : "") + '</div>';
    document.body.appendChild(note);
    setTimeout(function () { note.classList.add("is-out"); }, SENT_MS);
    setTimeout(function () { if (note.parentNode) note.parentNode.removeChild(note); if (sentEl === note) sentEl = null; }, SENT_MS + 450);
  }
  function tipAmount(raw) { return /^\s*\d{1,4}\s*$/.test(String(raw)) ? Number(raw) : null; }
  function tipSheet(el, from) {
    var p = posts[el.getAttribute("data-post")] || {};
    if (p.can_tip !== true || MEMBER !== true) return;
    var who = p.author || {}, name = who.name || "the author";
    var sheet = cosSheet({ id: "bfcs-tip", cls: "bfcs-send", height: 380, label: TIP.tip + " " + name, from: from,
      html: '<div class="bfcs-head">' + cosAvatar(who) + '<div><div class="bfcs-muted">' + esc(TIP.tip) + '</div><b>' + esc(name) + '</b></div></div>' +
        '<div class="bfcs-amts" role="group" aria-label="Amount">' + TIP.chips.map(function (v) {
          return '<button type="button" class="bfcs-chip bfcs-amt' + (v === TIP.start ? " is-on" : "") + '" data-v="' + v + '" aria-pressed="' + (v === TIP.start) + '">' + coinImg(20) + esc(n(v)) + '</button>';
        }).join("") +
        '<label class="bfcs-chip bfcs-amt bfcs-amt-other">' + coinImg(20) + '<input type="text" class="bfcs-other" id="bfcsOther" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="' + esc(TIP.other) + '" aria-label="Other amount, in whole BFC"></label></div>' +
        '<div class="bfcs-muted bfcs-tipbal" id="bfcsTipBal">' + esc(TIP.balWait) + '</div>' +
        '<p class="bfcs-err" id="bfcsErr" role="alert"></p>' +
        '<div class="bfcs-foot"><button type="button" class="cbtn" id="bfcsSend">' + coinImg(24) + '<span>' + esc(TIP.send(TIP.start)) + '</span></button>' +
        '<div class="bfcs-muted bfcs-fine">' + esc(TIP.fine) + '</div></div>' });
    var root = sheet.el, state = { amount: TIP.start, balance: null, sending: false };
    var other = root.querySelector("#bfcsOther"), otherTile = root.querySelector(".bfcs-amt-other"), btn = root.querySelector("#bfcsSend"), errEl = root.querySelector("#bfcsErr");
    function show() { btn.lastChild.textContent = TIP.send(state.amount); }
    function pick(tile) {
      Array.prototype.forEach.call(root.querySelectorAll(".bfcs-amt"), function (x) {
        var on = x === tile; x.classList.toggle("is-on", on); if (x.tagName === "BUTTON") x.setAttribute("aria-pressed", String(on));
      });
    }
    Array.prototype.forEach.call(root.querySelectorAll("button.bfcs-amt"), function (c) {
      c.addEventListener("click", function () { state.amount = Number(c.getAttribute("data-v")); other.value = ""; pick(c); errEl.textContent = ""; show(); });
    });
    function fromOther() {
      var digits = other.value.replace(/\D+/g, "").slice(0, 4);
      if (digits !== other.value) other.value = digits;   // whole BFC only: anything but digits never stays in the field
      pick(otherTile);
      state.amount = digits ? tipAmount(digits) : null;
      errEl.textContent = ""; show();
    }
    other.addEventListener("focus", fromOther);
    other.addEventListener("input", fromOther);
    other.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); btn.click(); } });
    call("GET", "/api/wallet").then(function (r) {
      var b = r.ok && r.body ? Number(r.body.balance) : NaN;
      state.balance = Number.isFinite(b) ? b : null;
      if (!sheet.closed()) root.querySelector("#bfcsTipBal").textContent = state.balance === null ? TIP.balDown : TIP.bal(state.balance);
    }).catch(function () { if (!sheet.closed()) root.querySelector("#bfcsTipBal").textContent = TIP.balDown; });
    btn.addEventListener("click", function () {
      if (state.sending || sheet.closed()) return;   // one tap sends once: a second tap while sending does nothing
      var v = state.amount;
      if (!(Number.isInteger(v) && v >= TIP.min && v <= TIP.max)) { errEl.textContent = TIP.amount; return; }
      if (state.balance !== null && v > state.balance) { errEl.textContent = TIP.balance; return; }
      state.sending = true; btn.disabled = true; errEl.textContent = "";
      call("POST", "/api/posts/" + encodeURIComponent(p.id) + "/tip", { amount: v }).then(function (r) {
        if (!r.ok) { state.sending = false; btn.disabled = false; errEl.textContent = (r.body && r.body.error) || TIP.failed; return; }
        var sent = Number(r.body.sent) || v, bal = typeof r.body.balance === "number" ? r.body.balance : null;
        sheet.close();
        if (window.BFLive && typeof window.BFLive.postTipFx === "function") { try { window.BFLive.postTipFx({ key: "post:" + p.id + ":" + Date.now(), name: "You", amount: sent }); } catch (e) { /* the tip stands */ } }
        tipSent(sent, r.body.to || name, bal);
      }).catch(function () { state.sending = false; btn.disabled = false; errEl.textContent = TIP.failed; });
    });
  }

  /* ── NAMED (Nov 20 2026, FX1): the Coming soon sheet, for what the design draws before its block is built ── */
  var SOON = {
    live: ["Live", "Live video from members."],
    search: ["Search", "Search posts, people and listings."],
    local: ["Local", "Posts from members near you who share their area."],
    market: ["Market", "Products and services from members, as posts you can buy from."],
    foryou: ["For You", "Posts from across BizForce, picked for you."],
    reviews: ["Reviews", "Reviews from buyers, after a completed purchase."]
    // NAMED (Dec 3 2026, CF1): BEFORE + tip: ["Tip BFC", "Send the author BizCash to say thanks. Sending BizCash is for members."]; Tip BizCash is built (tipSheet)
  };
  var soonEl = null, soonBack = null, soonFrom = null;
  function closeSoon() {
    if (!soonEl || soonEl.hidden) return;
    soonEl.hidden = true; soonBack.hidden = true;
    if (soonFrom && soonFrom.focus) { try { soonFrom.focus(); } catch (e) { /* gone */ } }
  }
  function soon(key, from) {
    var s = SOON[key];
    if (!s) return;
    addStyle();
    if (!soonEl) {
      soonBack = document.createElement("div"); soonBack.id = "bfp-soon-back"; soonBack.hidden = true;
      soonBack.addEventListener("click", closeSoon);
      soonEl = document.createElement("div"); soonEl.id = "bfp-soon"; soonEl.hidden = true;
      soonEl.setAttribute("role", "dialog"); soonEl.setAttribute("aria-modal", "true"); soonEl.setAttribute("aria-labelledby", "bfp-soon-title");
      soonEl.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeSoon(); } });
      document.body.appendChild(soonBack); document.body.appendChild(soonEl);
    }
    soonFrom = from || document.activeElement;
    soonEl.setAttribute("data-soon", key);
    soonEl.innerHTML = '<span class="bfp-soon-tag">Coming soon</span><h2 id="bfp-soon-title">' + esc(s[0]) + '</h2><p>' + esc(s[1]) + ' It is not built yet.</p>' +
      '<button type="button" class="bfp-quiet" id="bfpSoonClose">Close</button>';
    soonEl.querySelector("#bfpSoonClose").addEventListener("click", closeSoon);
    soonBack.hidden = false; soonEl.hidden = false;
    soonEl.querySelector("#bfpSoonClose").focus();
  }

  /* ── a feed ── */
  function mount(el, opts) {
    if (!el) return null;
    opts = opts || {};
    addStyle();
    watchAccess(40);   // NAMED (Nov 21 2026, FX2): Tip BFC for a paid member
    var state = { cursor: null, loading: false, done: false, first: true, count: 0 };
    var sentinel = document.createElement("p");
    sentinel.className = "bfp-loading";
    sentinel.textContent = "Loading posts...";
    el.classList.add("bfp-feed");
    el.innerHTML = "";
    el.appendChild(sentinel);
    function more() {
      if (state.loading || state.done) return;
      state.loading = true;
      // NAMED (Nov 25 2026, H1): opts.local, the Local feed in the same shape (scripts/bf-home-tabs.js); BEFORE always Following
      var page = state.cursor ? "?cursor=" + encodeURIComponent(state.cursor) : "";
      // NAMED (Dec 4 2026, FL1): opts.foryou, the For You feed in the same shape (scripts/bf-home-tabs.js, the backend's lib/forYou.js)
      (opts.foryou === true ? call("GET", "/api/feed/foryou" + page) : opts.local === true ? call("GET", "/api/feed/local" + page) : call("GET", "/api/feed/following" + page)).then(function (r) {
        state.loading = false;
        if (!r.ok) throw new Error(r.body.error || "HTTP " + r.status);
        var list = r.body.posts || [];
        list.forEach(function (p) {
          if (el.querySelector('[data-post="' + p.id + '"]')) return;
          el.insertBefore(postEl(p), sentinel);
          state.count++;
        });
        state.cursor = r.body.next_cursor || null;
        state.done = !state.cursor;
        if (state.first) {
          state.first = false;
          if (opts.full && state.count) el.classList.add("is-full");
          if (typeof opts.onFirst === "function") opts.onFirst(r.body, el);
        }
        // NAMED (Dec 4 2026, FL1): opts.onEnd(el), For You's end board (FYEnd) in place of the line; BEFORE always the line
        if (state.done && state.count && typeof opts.onEnd === "function") { sentinel.className = "bfp-end"; sentinel.textContent = ""; sentinel.hidden = true; opts.onEnd(el); }
        else if (state.done) {
          sentinel.className = "bfp-end";
          sentinel.textContent = state.count ? (opts.endText || "You are all caught up.") : "";
          if (!state.count) sentinel.hidden = true;
        } else if (!window.IntersectionObserver) more();
      }).catch(function () {
        state.loading = false;
        sentinel.className = "bfp-error";
        sentinel.textContent = "Posts could not be loaded just now. This is not a statement that there are none.";
        if (state.first && typeof opts.onFirst === "function") { state.first = false; opts.onFirst(null, el); }
      });
    }
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (entries) { if (entries.some(function (x) { return x.isIntersecting; })) more(); }, { root: null, rootMargin: "600px 0px" });
      io.observe(sentinel);
    }
    more();
    return {
      el: el,
      prepend: function (p) {
        var old = el.querySelector('[data-post="' + p.id + '"]');
        if (old) old.parentNode.removeChild(old);
        var x = postEl(p);
        el.insertBefore(x, el.firstChild);
        state.count++;
        sentinel.hidden = false;
        if (state.done) { sentinel.className = "bfp-end"; sentinel.textContent = opts.endText || "You are all caught up."; }
        if (opts.full) el.classList.add("is-full");
        return x;
      },
      append: function (node) { el.insertBefore(node, sentinel); }
    };
  }

  window.BFFeed = { WHEN_WORDS: WHEN_WORDS, HELP: HELP, FOUND_TEXT: FOUND_TEXT, kindHtml: kindHtml, helpHtml: helpHtml,   // NAMED (Nov 23 2026, P3-3)
    cosStars: COS_STARS,   // NAMED (Dec 12 2026, MS, the owner's option (a)): the star layer; inbox.html and messages.html hold the identical string. BEFORE not exported
    mount: mount, postEl: postEl, openTalk: openTalk, closeTalk: closeTalk, openPhoto: openPhoto, share: share, call: call, soon: soon, closeSoon: closeSoon, initials: initials,
    videoHtml: videoHtml, video: video,   // NAMED (Nov 30 2026, CB6)
    // NAMED (Dec 11 2026, SCM-2): PB's rail pieces, shared with the Market listing rail (bf-home-tabs.js): the shapes, the gradient and pattern, the
    // animations and Like's number format. One copy only.
    pb: { icon: pbIcon, defs: pbDefs, play: pbPlay, count: n },
    photo: { load: loadImage, shrink: shrink, upload: uploadPhoto },   // NAMED (Dec 13 2026, RV): MS's photo steps for review photos (1600 px, under 600 KB, the posts' path). BEFORE not exported
    cosSheet: cosSheet, coinImg: coinImg, tipSent: tipSent,   // NAMED (Dec 11 2026, TP): the shared cosmic sheet (AU reuses it). TPB: coinImg, BEFORE coinAt: coinAt
    cosAvatar: cosAvatar, ago: ago, tipAgo: tipAgo, whoSheet: whoSheet, n: n,   // NAMED (Dec 11 2026, AU): for Your audience (bf-audience.js). BEFORE none
    addStyle: addStyle, follow: follow, setMember: setMember, stripHtml: stripHtml, ICON: ICON, svg: svg, esc: esc, safeUrl: safeUrl, COMMENT_MAX: COMMENT_MAX, BODY_MAX: BODY_MAX };
})();
