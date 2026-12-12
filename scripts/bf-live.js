/* ═══════════════════════════════════════════════════════════════════════════
   bf-live.js — BizForce Live (FL1, Dec 4 2026; the owner's boards LVNow,
   LVEmpty, LVGoLive, LVOldPhone, LVHost, LVWatch, LVWaiting, LVEndHost,
   LVEndViewer and LVResting; the backend's lib/live.js and migration 216).

   THE SWITCH. Home's Live button calls BFLive.open(button). It asks GET
   /api/live; while Live is off the server answers 404 and the button opens
   today's Coming soon sheet exactly as before (BFFeed.soon("live")). Nothing
   else on the page changes.

   THE SCREENS are one layer over Home; the address never changes (an iPhone
   host must not leave the page). Live now lists who is live (the red LIVE
   tag); Go live opens the camera sheet; a phone that cannot encode AAC
   (before iOS 26) gets LVOldPhone and can still watch.

   THE HOST. The camera's frames are encoded with WebCodecs (H.264 720p
   portrait, 720 x 1280, at 1.2 Mbps, AAC at 96 kbps), cut into 1-second fragmented MP4 pieces with a
   key frame at each piece start, and each piece is PUT straight to R2 by a
   signed link; links come 10 at a time with the heartbeat. A screen Wake
   Lock is held while live. Back from the background: the camera is asked for
   again, the next frame is a key frame, and the stream carries on.

   THE VIEWER. Pieces are read straight from R2 by signed links (60 at a
   time) into ManagedMediaSource (disableRemotePlayback, appending only while
   it is streaming) or MediaSource, a little behind the newest piece. Two
   pieces missing in a row show "Waiting for <name>".

   SAVE TO MY PHONE. The host's phone writes every piece's samples to its own
   private storage (OPFS), never to memory and never to BizForce. At the end
   "Save to my phone" offers one MP4 through the share sheet (or a download).
   At most SAVE_MAX_MS (60 minutes) is kept; past that the end card says only
   the first 60 minutes were kept. BizForce keeps nothing.

   The MP4 box writer below is a COPY of scripts/bf-video-shrink.js lines
   603-644 (u8 .. esds), unedited; the clip engine is not changed.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined" || window.BFLive) return;

  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var PIECE_MS = 1000;
  /* NAMED (Dec 7 2026, MG-BB): the stream is portrait, 720 x 1280 (the approved boards are tall phone screens), at the same bitrates.
     BEFORE: width: 1280, height: 720 (landscape). */
  var VIDEO = { codec: "avc1.42001f", width: 720, height: 1280, bitrate: 1200000, framerate: 30, avc: { format: "avc" }, latencyMode: "realtime" };
  var AUDIO_BPS = 96000;
  var SAVE_MAX_MS = 60 * 60 * 1000;
  var RETRY_MS = 150, GIVEUP_MS = 1200, MARGIN_S = 0.35;
  /* NAMED (Dec 6 2026, MG-B): a slow uplink lowers the stream from 1.2 to 0.8 Mbps (MG-READ2) and shows the host "Slow connection". The uploads are
     behind when SLOW_BEHIND pieces or more are still uploading, or the middle of the last puts took longer than a piece lasts.
     A photo is kept at most PHOTO_MAX pixels on its long side; the host's last PHOTOS_KEPT photos stay in the Photo sheet. */
  var SLOW_BPS = 800000, SLOW_BEHIND = 3, SLOW_ON = 2, SLOW_OFF = 5, PHOTO_MAX = 1280, PHOTOS_KEPT = 8, SEL_MS = 2500;
  var TEXT = {
    now: "Live now", goLive: "Go live", back: "Back", live: "Live",
    empty: "No one is live right now.", emptySub: "When members go live, they show here.",
    titlePh: "Title, for example: Live from the studio", who: "Who can watch", everyone: "Everyone", followers: "Followers",
    switchCam: "Switch camera", preview: "Camera preview",
    oldPhone: "Going live needs iOS 26 or later. You can still watch.", close: "Close",
    keepOpen: "Keep BizForce open while you are live.", endLive: "End live",
    tapSound: "Tap for sound", waiting: function (n) { return "Waiting for " + n; },
    endedHost: "Your live has ended", save: "Save to my phone", saveNote: "Your replay is saved only on your phone. BizForce keeps nothing.", done: "Done",
    endedViewer: function (n) { return n + "'s live has ended"; }, follow: "Follow", following: "Following", backToNow: "Back to Live now",
    resting: function (d) { return "Live is resting until " + d + "."; }, restingSub: "It comes back by itself at the start of the month.",
    savedPart: "Only the first 60 minutes were kept on your phone.", saveFull: "Your phone ran out of room, so the replay stops where it filled up.",
    noCamera: "BizForce could not open the camera. Allow the camera and microphone for this site, then try again.",
    loadErr: "Live could not be loaded just now. Try again in a minute.", more: "More",
    // NAMED (Dec 6 2026, MG-A, boards TTViewer2, MAType, MARefused, MAViewerMenu, MAHostMenu, MATip)
    watchingN: " watching", close2: "Close", addComment: "Add a comment...", send: "Send", tipBfc: "Tip BFC", share: "Share",
    slow: "Slow down a little", adult: "That can't be posted on BizForce", cannot: "You can't comment on this live",
    hide: "Hide this person", report: "Report", del: "Delete comment", mute: "Mute this person",
    tipTitle: "Tip BizCash", tipSub: function (n) { return "Say thanks to " + (/[.!?]$/.test(n) ? n : n + ".") + " Everyone watching sees it."; },
    tipped: function (v) { return "Tipped " + Number(v).toLocaleString("en-US") + " BFC"; }, you: "You", other: "Other",
    bal: function (v) { return "Your BizCash: " + Number(v).toLocaleString("en-US") + " BFC"; }, balWait: "Your BizCash: reading...",
    sendBfc: function (v) { return v ? "Send " + Number(v).toLocaleString("en-US") + " BFC" : "Send BFC"; }, poor: "Not enough BizCash",
    tipAmount: "A tip is a whole number of BizCash from 1 to 1,000 BFC. Nothing was sent.", tipFailed: "The tip wasn't sent. Check your connection. Nothing was sent.",
    copied: "Link copied",
    // NAMED (Dec 12 2026, LG): the Gifts button's label and a gift's gold line in the comments ("<name> sent Lion")
    gifts: "Gifts", giftSent: function (g) { return "sent " + g; },
    // NAMED (Dec 9 2026, LC): the host's chat (boards LCHost, LCType, LCMenu, LCReply, LCSent, LCViewer)
    say: "Say something...", reply: "Reply", replyingTo: function (n) { return "Replying to " + n; }, cancelReply: "Cancel reply", hostTag: "Host",
    // NAMED (Dec 6 2026, MG-B), boards MG1Photo, MBPhotoSel, MG2Corner, MG3Split, MBPicker, MBPickerEmpty, LV5Pick, LV5HostPinned, TTViewer2, MBBuy, MBSlow
    photo: "Photo", layout: "Layout", product: "Product", yourCamera: "Your camera", yourPhotos: "Your photos",
    layouts: [["full", "Full"], ["left", "Corner left"], ["right", "Corner right"], ["split", "Split"]],
    remove: "Remove", pinchHint: "Pinch to resize, drag to move",
    // NAMED (Dec 7 2026, LT): the Tools button (LTClosed, LTOpen), Your camera's line (LTLayout), the camera zoom's hint and Reset (LZPinch, LZCorner)
    tools: "Tools", tapCloses: "Tap one and this closes.", camHint: "Pinch to zoom, drag to move", reset: "Reset",
    pinTitle: "Pin a product", pinSub: "Viewers see it on screen with a Buy button. One at a time.", pin: "Pin", unpin: "Unpin", pinnedWord: "pinned",
    noListings: "You have no active listings", noListingsSub: "Add one from Create, then Product.", buy: "Buy",
    bfc: function (v) { return Number(v).toLocaleString("en-US") + " BFC"; }, slowConn: "Slow connection",
    // the words of Home's Market buy (scripts/bf-home-tabs.js), after a purchase over the live
    bought: function (b) { return "Purchase complete." + (Number.isFinite(Number(b)) ? " New balance: " + Number(b).toLocaleString("en-US") + " BFC" : ""); }
  };

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function call(method, path, body) {
    var opts = { method: method, headers: { "Authorization": "Bearer " + token() } };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(api() + path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); });
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, Math.max(0, ms)); }); }
  function initials(name) { var w = String(name || "?").trim().split(/\s+/); return ((w[0] || "?")[0] + (w[1] ? w[1][0] : "")).toUpperCase(); }
  function avatar(p, size) {
    var s = size || 44;
    return p && /^https:\/\//.test(p.avatar_url || "") ? '<img class="bflv-av" style="width:' + s + 'px;height:' + s + 'px" src="' + esc(p.avatar_url) + '" alt="">'
      : '<span class="bflv-av" style="width:' + s + 'px;height:' + s + 'px" aria-hidden="true">' + esc(initials(p && p.name)) + '</span>';
  }
  function minutesAgo(ms) { var m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; }
  function clock(s) { s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  // NAMED (Dec 9 2026, LC): the host's LIVE pill's time (LBOptB): mm:ss, then h:mm:ss past an hour
  function pillClock(s) { s = Math.max(0, Math.floor(s)); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" : "") + (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  function lengthWords(s) { var m = Math.round(s / 60); return m < 1 ? Math.max(0, Math.round(s)) + " seconds" : m === 1 ? "1 minute" : m + " minutes"; }
  /* NAMED (Dec 10 2026, BZC): the owner's approved BizCash coin, an image shown exactly as approved (images/bizcash/coin-<px>.png at 1x, 2x and 3x): no shine,
     glow, shadow, filter, opacity, blend or overlay on it; object-fit contain (a tilted 3D coin in a square); decorative (the button keeps its label). */
  function coinImg(d) {
    var f = function (n) { return "/images/bizcash/coin-" + n + ".png"; };
    return '<img class="bf-coin" src="' + f(d) + '" srcset="' + f(d) + " 1x, " + f(2 * d) + " 2x, " + f(3 * d) + ' 3x" width="' + d + '" height="' + d + '" alt="" aria-hidden="true" decoding="async" draggable="false">';
  }
  var ICON = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    // NAMED (Dec 9 2026, LC): the LIVE pill's eye (LBOptB), in the pill's text colour
    eyeC: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    more: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    // NAMED (Dec 6 2026, MG-A): the board TTViewer2's X, Tip BFC and Share
    x: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    // NAMED (Dec 10 2026, BZC): BEFORE + coin, the Tip BFC coin drawn as a 22 px SVG (a circle with a $ inside); AFTER coinImg(22), below
    share: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/></svg>',
    // NAMED (Dec 12 2026, LG, gift-button.png): the Gifts button's white line gift box with a cyan bow. BEFORE: none
    gift: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><rect x="2.5" y="6.5" width="19" height="3.2" rx="1"/><path d="M12 6.5v14"/><path d="M12 6.5c-1.6-3.2-5.4-3.4-5.4-1.2 0 1.6 2.9 1.2 5.4 1.2zM12 6.5c1.6-3.2 5.4-3.4 5.4-1.2 0 1.6-2.9 1.2-5.4 1.2z" stroke="#22D3EE"/></svg>',
    // NAMED (Dec 6 2026, MG-B): the host's toolbar (Photo, Layout, Product)
    plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    layout: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 4v16"/></svg>',
    bag: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    // NAMED (Dec 7 2026, LT): the Tools button's grid and its Close X (LTClosed, LTOpen), and the pop-up's Photo picture (LTOpen)
    grid: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
    shut: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    image: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>'
  };

  /* ── what this phone can do ── */
  function canWatch() {
    var MS = window.ManagedMediaSource || window.MediaSource;
    return !!(MS && MS.isTypeSupported && MS.isTypeSupported('video/mp4; codecs="avc1.42001f,mp4a.40.2"'));
  }
  /* Going live needs H.264 and AAC encoding (WebCodecs); iPhones have AAC from iOS 26. */
  function canHost() {
    if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined" || typeof VideoFrame === "undefined" || typeof AudioData === "undefined" ||
      !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    return Promise.all([VideoEncoder.isConfigSupported(VIDEO), AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 1, bitrate: AUDIO_BPS })])
      .then(function (r) { return !!(r[0].supported && r[1].supported); }).catch(function () { return false; });
  }

  /* ── the MP4 container: COPY of scripts/bf-video-shrink.js lines 603-644, unedited ── */
  function u8(n) { return [n & 255]; }
  function u16(n) { return [(n >> 8) & 255, n & 255]; }
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function str(s) { return s.split("").map(function (c) { return c.charCodeAt(0); }); }
  function flat(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), at = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
    return out;
  }
  function box(type) {
    var body = flat(Array.prototype.slice.call(arguments, 1).map(function (p) { return p instanceof Uint8Array ? p : new Uint8Array(p); }));
    return flat([new Uint8Array(u32(body.length + 8).concat(str(type))), body]);
  }
  function full(type, version, flags) {
    var rest = Array.prototype.slice.call(arguments, 3);
    return box.apply(null, [type, [version].concat(u32(flags).slice(1))].concat(rest));
  }
  var MATRIX = [].concat(u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000));
  function runs(deltas) {   // stts entries: [count, delta] runs
    var out = [], i = 0;
    while (i < deltas.length) { var j = i; while (j < deltas.length && deltas[j] === deltas[i]) j++; out.push([j - i, deltas[i]]); i = j; }
    return out;
  }
  function stbl(t, stsd, offsets) {
    var n = t.sizes.length;
    var st = runs(t.deltas);
    var parts = [stsd,
      full("stts", 0, 0, u32(st.length), [].concat.apply([], st.map(function (e) { return u32(e[0]).concat(u32(e[1])); }))),
      full("stsc", 0, 0, u32(1), u32(1), u32(1), u32(1)),
      full("stsz", 0, 0, u32(0), u32(n), [].concat.apply([], t.sizes.map(u32))),
      full("stco", 0, 0, u32(n), [].concat.apply([], offsets.map(u32)))];
    if (t.sync) parts.splice(2, 0, full("stss", 0, 0, u32(t.sync.length), [].concat.apply([], t.sync.map(u32))));
    return box.apply(null, ["stbl"].concat(parts));
  }
  function dinf() { return box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))); }
  function esds(asc) {
    var dsi = [0x05, asc.length].concat(Array.prototype.slice.call(asc));
    var dcd = [0x04, 13 + dsi.length, 0x40, 0x15, 0, 0, 0].concat(u32(0), u32(0), dsi);
    var es = [0x03, 3 + dcd.length + 3].concat(u16(1), [0], dcd, [0x06, 1, 0x02]);
    return full("esds", 0, 0, es);
  }
  /* ── end of the copy ── */
  void u8; void stbl;   // in the copy, unused here (the replay's tables are built as typed arrays below)

  var VTS = 90000;
  function u64(n) { var hi = Math.floor(n / 4294967296), lo = n % 4294967296; return u32(hi).concat(u32(lo)); }
  function sampleEntry(k) {
    var t = k.t;
    return k.vid
      ? box("avc1", u32(0), u16(0), u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), u32(0), u16(1),
          new Array(32).fill(0), u16(0x18), u16(0xffff), box("avcC", t.avcC))
      : box("mp4a", u32(0), u16(0), u16(1), u32(0), u32(0), u16(t.channels), u16(16), u16(0), u16(0), u32(t.sampleRate << 16), esds(t.asc));
  }
  function trakHead(k, durTs) {
    var t = k.t, vid = k.vid;
    var tkhd = full("tkhd", 0, 3, u32(0), u32(0), u32(k.id), u32(0), u32(Math.round(durTs * 1000 / k.ts)), u32(0), u32(0), u16(0), u16(0),
      u16(vid ? 0 : 0x0100), u16(0), MATRIX, u32(vid ? t.width << 16 : 0), u32(vid ? t.height << 16 : 0));
    var mdhd = full("mdhd", 0, 0, u32(0), u32(0), u32(k.ts), u32(durTs), u16(0x55c4), u16(0));
    var hdlr = full("hdlr", 0, 0, u32(0), str(vid ? "vide" : "soun"), u32(0), u32(0), u32(0), str(vid ? "VideoHandler" : "SoundHandler"), [0]);
    var media = vid ? full("vmhd", 0, 1, u16(0), u16(0), u16(0), u16(0)) : full("smhd", 0, 0, u16(0), u16(0));
    return { tkhd: tkhd, mdhd: mdhd, hdlr: hdlr, media: media, stsd: full("stsd", 0, 0, u32(1), sampleEntry(k)) };
  }
  /* The init piece: v { width, height, avcC }, a { asc, sampleRate, channels }. */
  function liveInit(v, a) {
    var ftyp = box("ftyp", str("iso5"), u32(512), str("iso5"), str("iso6"), str("mp41"), str("avc1"));
    var tracks = [{ id: 1, vid: true, ts: VTS, t: v }, { id: 2, vid: false, ts: a.sampleRate, t: a }];
    var traks = tracks.map(function (k) {
      var h = trakHead(k, 0);
      var stb = box("stbl", h.stsd, full("stts", 0, 0, u32(0)), full("stsc", 0, 0, u32(0)), full("stsz", 0, 0, u32(0), u32(0)), full("stco", 0, 0, u32(0)));
      return box("trak", h.tkhd, box("mdia", h.mdhd, h.hdlr, box("minf", h.media, dinf(), stb)));
    });
    var mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(0), u32(0x10000), u16(0x0100), u16(0), u32(0), u32(0), MATRIX,
      u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(3));
    var mvex = box("mvex", full("trex", 0, 0, u32(1), u32(1), u32(0), u32(0), u32(0)), full("trex", 0, 0, u32(2), u32(1), u32(0), u32(0), u32(0)));
    return flat([ftyp, box("moov", mvhd, traks[0], traks[1], mvex)]);
  }
  /* One piece: parts [{ id, base, samples: [{ dur, size, key, data }] }] -> moof + mdat. */
  function livePiece(seq, parts) {
    function moofWith(offsets) {
      var trafs = parts.map(function (p, i) {
        var rows = [];
        p.samples.forEach(function (s) { rows.push(u32(s.dur), u32(s.size), u32(s.key ? 0x02000000 : 0x01010000)); });
        return box("traf", full("tfhd", 0, 0x020000, u32(p.id)), full("tfdt", 1, 0, u64(p.base)),
          full("trun", 0, 0x000701, u32(p.samples.length), u32(offsets[i]), flat(rows.map(function (r) { return new Uint8Array(r); }))));
      });
      return box.apply(null, ["moof", full("mfhd", 0, 0, u32(seq))].concat(trafs));
    }
    var len = moofWith(parts.map(function () { return 0; })).length;
    var at = len + 8, offsets = parts.map(function (p) { var o = at; p.samples.forEach(function (s) { at += s.size; }); return o; });
    var payload = [];
    parts.forEach(function (p) { p.samples.forEach(function (s) { payload.push(s.data); }); });
    var body = flat(payload);
    return flat([moofWith(offsets), new Uint8Array(u32(body.length + 8).concat(str("mdat"))), body]);
  }
  /* A table of 32-bit numbers as bytes (typed arrays: a long replay has hundreds of thousands of samples). */
  function u32s(list) { var b = new Uint8Array(list.length * 4), d = new DataView(b.buffer); for (var i = 0; i < list.length; i++) d.setUint32(i * 4, list[i] >>> 0); return b; }
  function tableBox(k, t, base) {
    var st = runs(t.deltas), sttsRows = [];
    st.forEach(function (e) { sttsRows.push(e[0], e[1]); });
    var parts = [full("stts", 0, 0, u32(st.length), u32s(sttsRows)), full("stsc", 0, 0, u32(1), u32(1), u32(1), u32(1))];
    if (k.vid) parts.push(full("stss", 0, 0, u32(t.sync.length), u32s(t.sync)));
    parts.push(full("stsz", 0, 0, u32(0), u32(t.sizes.length), u32s(t.sizes)), full("stco", 0, 0, u32(t.offsets.length), u32s(t.offsets.map(function (o) { return o + base; }))));
    return parts;
  }
  /* The replay: ftyp, mdat (the samples as written to OPFS, in order), moov at the end. raw is a Blob (the OPFS file). */
  function replayMp4(meta, raw) {
    var ftyp = box("ftyp", str("isom"), u32(512), str("isom"), str("iso2"), str("avc1"), str("mp41"));
    var base = ftyp.length + 8;
    var tracks = [{ id: 1, vid: true, ts: VTS, t: meta.v, tab: meta.video }, { id: 2, vid: false, ts: meta.a.sampleRate, t: meta.a, tab: meta.audio }];
    var traks = tracks.filter(function (k) { return k.tab.sizes.length; }).map(function (k) {
      var dur = k.tab.deltas.reduce(function (x, y) { return x + y; }, 0);
      var h = trakHead(k, dur);
      return box("trak", h.tkhd, box("mdia", h.mdhd, h.hdlr, box("minf", h.media, dinf(), box.apply(null, ["stbl", h.stsd].concat(tableBox(k, k.tab, base))))));
    });
    var ms = Math.round(meta.video.deltas.reduce(function (x, y) { return x + y; }, 0) * 1000 / VTS);
    var mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x0100), u16(0), u32(0), u32(0), MATRIX,
      u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(3));
    var moov = box.apply(null, ["moov", mvhd].concat(traks));
    return new Blob([ftyp, new Uint8Array(u32(raw.size + 8).concat(str("mdat"))), raw, moov], { type: "video/mp4" });
  }

  /* ── the replay's private storage (OPFS): written as the pieces are made, never kept in memory ── */
  function Keep(id) {
    this.name = "bf-live-" + id + ".raw";
    this.at = 0; this.ok = false; this.full = false; this.stopped = false; this.w = null; this.q = Promise.resolve();
  }
  Keep.prototype.open = function () {
    var self = this;
    if (!navigator.storage || !navigator.storage.getDirectory) return Promise.resolve(false);
    return navigator.storage.getDirectory().then(function (dir) {
      self.dir = dir;
      // a replay left from an earlier stream that was never saved is removed
      var gone = [];
      if (dir.keys) {
        return (async function () {
          for await (var k of dir.keys()) if (/^bf-live-.*\.raw$/.test(k)) gone.push(k);
          for (var g of gone) { try { await dir.removeEntry(g); } catch (e) { /* in use */ } }
        })().then(function () { return dir; });
      }
      return dir;
    }).then(function (dir) { return dir.getFileHandle(self.name, { create: true }); }).then(function (fh) {
      self.fh = fh;
      if (fh.createWritable) return fh.createWritable().then(function (w) { self.w = w; self.ok = true; return true; });
      return self.openWorker();
    }).catch(function () { self.ok = false; return false; });
  };
  /* Safari before createWritable: a small worker writes with a sync access handle. */
  Keep.prototype.openWorker = function () {
    var self = this;
    var src = "var h=null;onmessage=async function(e){var m=e.data;try{if(m.open){var d=await navigator.storage.getDirectory();var f=await d.getFileHandle(m.open);h=await f.createSyncAccessHandle();postMessage({id:m.id,ok:true});return;}" +
      "if(m.data){h.write(m.data,{at:m.at});postMessage({id:m.id,ok:true});return;}if(m.close){h.flush();h.close();postMessage({id:m.id,ok:true});}}catch(x){postMessage({id:m.id,ok:false,full:x&&x.name==='QuotaExceededError'});}};";
    try { this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" }))); } catch (e) { return Promise.resolve(false); }
    this.n = 0; this.wait = {};
    this.worker.onmessage = function (e) { var f = self.wait[e.data.id]; delete self.wait[e.data.id]; if (f) f(e.data); };
    return this.ask({ open: this.name }).then(function (r) { self.ok = !!r.ok; return self.ok; });
  };
  Keep.prototype.ask = function (m, transfer) {
    var self = this; m.id = ++this.n;
    return new Promise(function (ok) { self.wait[m.id] = ok; self.worker.postMessage(m, transfer || []); });
  };
  /* Appends these bytes; answers their offset, or -1 when nothing more can be kept. */
  Keep.prototype.write = function (bytes) {
    var self = this;
    if (!this.ok || this.stopped) return -1;
    var at = this.at; this.at += bytes.length;
    this.q = this.q.then(function () {
      if (self.stopped) return;
      var p = self.w ? self.w.write({ type: "write", position: at, data: bytes }) : self.ask({ data: bytes, at: at }).then(function (r) { if (!r.ok) throw { name: r.full ? "QuotaExceededError" : "Error" }; });
      return p.catch(function (e) { self.stopped = true; self.full = !!(e && e.name === "QuotaExceededError"); self.at = at; throw e; });
    }).catch(function () { /* stopped */ });
    return at;
  };
  Keep.prototype.close = function () {
    var self = this;
    return this.q.then(function () { return self.w ? self.w.close() : self.worker ? self.ask({ close: true }) : null; }).catch(function () { /* nothing kept */ })
      .then(function () { return self.fh ? self.fh.getFile() : null; });
  };
  Keep.prototype.remove = function () { var self = this; if (this.dir) this.dir.removeEntry(this.name).catch(function () { /* in use */ }); if (this.worker) self.worker.terminate(); };

  /* ══ THE HOST ══ */
  function Host(opts) {
    this.o = opts; this.stats = { pieces: 0, put_fail: 0, frames: 0, keys: 0, dropped: 0, errors: [], put_ms: [] };
    this.urls = {}; this.nextFrom = 0; this.vq = []; this.aq = []; this.cut = 0; this.pending = []; this.stopping = false; this.forceKey = false;
    this.meta = { video: { sizes: [], deltas: [], sync: [], offsets: [] }, audio: { sizes: [], deltas: [], offsets: [] } };
    this.saved = { cut: false, full: false };
    // NAMED (Dec 6 2026, MG-B): the camera layout, the photo on screen and the photos added during this live; the uploads in flight
    this.lay = { cam: "full", photo: null, photos: [], zoom: {} /* NAMED (Dec 7 2026, LT): zoom, each layout's own camera framing (LZ). BEFORE no zoom */ }; this.inflight = 0; this.bps = VIDEO.bitrate; this.slowS = { bad: 0, good: 0, on: false };
  }
  Host.prototype.camera = function (facing) {
    var self = this;
    if (this.stream) this.stream.getVideoTracks().forEach(function (t) { t.stop(); });
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: facing || "user", width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (s) {
      if (self.stream) self.stream.getAudioTracks().forEach(function (t) { t.stop(); });
      self.stream = s; self.facing = facing || "user";
      self.video.srcObject = s;
      return self.video.play().catch(function () { /* muted preview plays */ }).then(function () { if (self.live) { self.wireAudio(); self.forceKey = true; } return s; });
    });
  };
  Host.prototype.preview = function (video, facing) { this.video = video; video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); return this.camera(facing); };
  Host.prototype.wireAudio = function () {
    var self = this;
    try { if (this.src) this.src.disconnect(); } catch (e) { /* gone */ }
    if (!this.proc) {
      this.proc = this.ac.createScriptProcessor(4096, 1, 1);
      this.mute = this.ac.createGain(); this.mute.gain.value = 0;
      this.proc.connect(this.mute); this.mute.connect(this.ac.destination);
      this.proc.onaudioprocess = function (e) {
        if (!self.live || self.stopping || !self.aenc || self.aenc.state !== "configured") return;
        var d = new Float32Array(e.inputBuffer.getChannelData(0));
        // the audio clock follows the wall clock; a jump (the phone was away) starts again from now
        var ts = Math.round((performance.now() - self.p0) * 1000) - Math.round(d.length * 1e6 / self.ac.sampleRate);
        if (self.aNext && Math.abs(ts - self.aNext) < 200000) ts = self.aNext;
        self.aNext = ts + Math.round(d.length * 1e6 / self.ac.sampleRate);
        var ad = new AudioData({ format: "f32-planar", sampleRate: self.ac.sampleRate, numberOfFrames: d.length, numberOfChannels: 1, timestamp: Math.max(0, ts), data: d });
        try { self.aenc.encode(ad); } catch (x) { self.stats.errors.push("aenc " + x.message); }
        ad.close();
      };
    }
    this.src = this.ac.createMediaStreamSource(this.stream);
    this.src.connect(this.proc);
    if (this.ac.state === "suspended") this.ac.resume();
  };
  Host.prototype.start = function (title, audience) {
    var self = this;
    return call("POST", "/api/live/start", { title: title, audience: audience }).then(function (r) {
      if (!r.ok) return r;
      self.id = r.body.id; Object.assign(self.urls, r.body.urls); self.nextFrom = r.body.next_from;
      self.keep = new Keep(self.id);
      return self.keep.open().then(function () { return self.encoders(); }).then(function () { return r; });
    });
  };
  Host.prototype.encoders = function () {
    var self = this;
    this.venc = new VideoEncoder({
      output: function (chunk, meta) {
        if (meta && meta.decoderConfig && meta.decoderConfig.description && !self.avcC) self.avcC = new Uint8Array(meta.decoderConfig.description);
        var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
        self.vq.push({ ts: chunk.timestamp, key: chunk.type === "key", data: b }); if (chunk.type === "key") self.stats.keys++;
        self.tryCut();
      },
      error: function (e) { self.stats.errors.push("venc " + e.message); }
    });
    this.venc.configure(VIDEO);
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!this.ac) this.ac = new AC({ sampleRate: 48000 });
    this.rate = this.ac.sampleRate;
    this.aenc = new AudioEncoder({
      output: function (chunk, meta) {
        if (meta && meta.decoderConfig && meta.decoderConfig.description && !self.asc) self.asc = new Uint8Array(meta.decoderConfig.description);
        var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); self.aq.push({ ts: chunk.timestamp, data: b });
        self.tryCut();
      },
      error: function (e) { self.stats.errors.push("aenc " + e.message); }
    });
    this.aenc.configure({ codec: "mp4a.40.2", sampleRate: this.rate, numberOfChannels: 1, bitrate: AUDIO_BPS });
    this.p0 = performance.now(); this.t0 = Date.now(); this.live = true;
    this.wireAudio();
    this.fi = 0; this.lastPiece = -1;
    this.timer = setInterval(function () { self.tick(); }, 8);
    this.hb = setInterval(function () { self.heartbeat(); }, 5000);
    this.slowT = setInterval(function () { self.slowCheck(); }, 1000);   // NAMED (Dec 6 2026, MG-B)
    return Promise.resolve();
  };
  Host.prototype.tick = function () {
    if (this.stopping || !this.video || this.video.readyState < 2) return;
    var ts = (performance.now() - this.p0) * 1000;
    if (ts < this.fi * 1e6 / VIDEO.framerate) return;
    this.fi = Math.floor(ts * VIDEO.framerate / 1e6) + 1;
    var piece = Math.floor(ts / 1000 / PIECE_MS), key = piece !== this.lastPiece || this.forceKey;
    // NAMED (Dec 6 2026, MG-B): the frame is the host's composite (camera layout and photo), drawn for the host's screen even when a frame is dropped.
    // BEFORE the frame was the camera's video element.
    var drawn = this.compose();
    // NAMED (Dec 7 2026, MG-BB): only the composite is ever sent; the camera's own frame (any shape) would be stretched to the stream's size by the encoder.
    // BEFORE: a frame with no composite sent the camera's video element (new VideoFrame(drawn ? this.cv : this.video, ...)).
    if (!drawn) return;
    if (this.venc.encodeQueueSize > 4 && !key) { this.stats.dropped++; return; }
    this.lastPiece = piece; this.forceKey = false;
    var f;
    try { f = new VideoFrame(this.cv, { timestamp: Math.round(ts) }); } catch (e) { return; }
    this.venc.encode(f, { keyFrame: key }); f.close(); this.stats.frames++;
  };
  /* Cuts piece `cut` once the key frame that starts the next piece and the audio past its end have arrived. */
  Host.prototype.tryCut = function () {
    for (;;) {
      var end = (this.cut + 1) * PIECE_MS * 1000, nextKey = null, i;
      for (i = 0; i < this.vq.length; i++) if (this.vq[i].key && this.vq[i].ts >= end - 500) { nextKey = this.vq[i]; break; }
      var aDone = this.aq.some(function (x) { return x.ts >= end; });
      if (!nextKey || (!aDone && !this.stopping) || !this.avcC) return;
      var vs = this.vq.filter(function (x) { return x.ts < nextKey.ts; }), as = this.aq.filter(function (x) { return x.ts < end; });
      this.vq = this.vq.filter(function (x) { return x.ts >= nextKey.ts; }); this.aq = this.aq.filter(function (x) { return x.ts >= end; });
      if (vs.length && vs[0].key) this.emit(this.cut, vs, as, nextKey.ts);
      // a piece with no key frame at its start (the phone was away) is not sent: viewers skip it
      this.cut = Math.max(this.cut + 1, Math.floor(nextKey.ts / 1000 / PIECE_MS));
    }
  };
  Host.prototype.emit = function (k, vs, as, nextTs) {
    var self = this, r90 = function (us) { return Math.round(us * 0.09); };
    var vS = vs.map(function (x, j) { return { size: x.data.length, dur: Math.max(1, r90(j + 1 < vs.length ? vs[j + 1].ts : nextTs) - r90(x.ts)), key: x.key, data: x.data }; });
    var parts = [{ id: 1, base: r90(vs[0].ts), samples: vS }];
    if (as.length) parts.push({ id: 2, base: Math.round(as[0].ts * this.rate / 1e6), samples: as.map(function (x) { return { size: x.data.length, dur: 1024, key: true, data: x.data }; }) });
    this.save(parts);
    this.send(k, livePiece(k + 1, parts));
  };
  /* The replay: each sample's bytes go to OPFS as they are made; only their sizes and times are held here. */
  Host.prototype.save = function (parts) {
    if (!this.keep || !this.keep.ok || this.saved.cut || this.keep.stopped) { if (this.keep && this.keep.full) this.saved.full = true; return; }
    if ((performance.now() - this.p0) > SAVE_MAX_MS) { this.saved.cut = true; return; }
    var m = this.meta, self = this;
    parts.forEach(function (p) {
      var tab = p.id === 1 ? m.video : m.audio;
      p.samples.forEach(function (s) {
        var at = self.keep.write(s.data);
        if (at < 0) return;
        if (p.id === 1 && s.key) tab.sync.push(tab.sizes.length + 1);
        tab.sizes.push(s.size); tab.deltas.push(s.dur); tab.offsets.push(at);
      });
    });
  };
  Host.prototype.link = function (k) {
    var self = this;
    if (this.urls[k]) return Promise.resolve(this.urls[k]);
    return this.heartbeat().then(function () { return self.urls[k] || null; });
  };
  Host.prototype.heartbeat = function () {
    var self = this;
    if (this.hbBusy) return this.hbBusy;
    if (!this.id || this.ended) return Promise.resolve();
    // the next ten links only when fewer than six are left (the counter counts what is issued); otherwise only "still here"
    var body = this.nextFrom - this.cut < 6 ? { from: this.nextFrom } : {};
    this.hbBusy = call("POST", "/api/live/" + this.id + "/heartbeat", body).then(function (r) {
      self.hbBusy = null;
      if (r.ok && r.body.ended) { self.ended = r.body.by || "owner"; if (self.o.onEnded) self.o.onEnded(self.ended); return; }
      if (r.ok) { Object.assign(self.urls, r.body.urls || {}); self.nextFrom = Math.max(self.nextFrom, r.body.next_from || 0); if (self.o.onWatching) self.o.onWatching(r.body.watching || 0); }
    }).catch(function () { self.hbBusy = null; });
    return this.hbBusy;
  };
  Host.prototype.send = function (k, bytes) {
    var self = this;
    if (!this.initP) {
      this.initP = this.put(this.urls.init, liveInit({ width: VIDEO.width, height: VIDEO.height, avcC: this.avcC }, { asc: this.asc || new Uint8Array([0x11, 0x88]), sampleRate: this.rate, channels: 1 }))
        .then(function () { return call("POST", "/api/live/" + self.id + "/begin", { elapsed_ms: Math.round(performance.now() - self.p0) }); });
    }
    if (this.nextFrom - k < 5) this.heartbeat();
    this.inflight++;   // NAMED (Dec 6 2026, MG-B): counted until the put settles
    var job = this.initP.then(function () { return self.link(k); }).then(function (u) {
      if (!u) { self.stats.put_fail++; return; }
      var t1 = performance.now();
      return self.put(u, bytes).then(function (r) { self.stats.pieces++; self.stats.put_ms.push(Math.round(performance.now() - t1)); if (!r.ok) self.stats.put_fail++; });
    }).catch(function (e) { self.stats.put_fail++; self.stats.errors.push("put " + k + " " + (e && e.message)); });
    this.pending.push(job);
    job.then(function () { self.inflight--; });   // NAMED (Dec 6 2026, MG-B)
    if (this.pending.length > 40) this.pending = this.pending.slice(-40);
  };
  Host.prototype.put = function (u, bytes) { return fetch(u, { method: "PUT", body: bytes, headers: { "Content-Type": "video/mp4" } }); };
  /* Back from the background: the camera again, then a key frame. */
  Host.prototype.resume = function () { if (!this.live || this.stopping) return Promise.resolve(); return this.camera(this.facing).catch(function () { /* asked again on the next return */ }); };
  Host.prototype.end = function () {
    var self = this;
    this.stopping = true; clearInterval(this.timer); clearInterval(this.hb); clearInterval(this.slowT);   // NAMED (Dec 6 2026, MG-B): + slowT
    var flushed = Promise.all([this.venc ? this.venc.flush().catch(function () {}) : null, this.aenc ? this.aenc.flush().catch(function () {}) : null]);
    return flushed.then(function () { self.tryCut(); return Promise.all(self.pending); }).then(function () {
      self.live = false;
      if (self.stream) self.stream.getTracks().forEach(function (t) { t.stop(); });
      try { if (self.ac) self.ac.close(); } catch (e) { /* closed */ }
      try { self.venc.close(); self.aenc.close(); } catch (e) { /* closed */ }
      return self.ended && self.ended !== "host" ? null : call("POST", "/api/live/" + self.id + "/end", { last: self.cut - 1 });
    }).then(function (r) {
      return self.keep ? self.keep.close().then(function (file) { self.file = file; return r; }) : r;
    });
  };
  Host.prototype.stopPreview = function () { if (this.stream) this.stream.getTracks().forEach(function (t) { t.stop(); }); };

  /* ══ NAMED (Dec 6 2026, MG-B): the host's composite. One canvas the size of the stream (VIDEO) is the host's screen (object-fit: cover, as viewers
     see the video) and every frame sent. Full draws the camera over the whole frame (cover, MG-BB: never stretched); Corner
     left or right puts the camera in a small rounded box at the top of what the host's screen shows, Split in its left half, both
     over a dark background. The photo is drawn on top in its own rectangle; its outline, corner dots, hint and Remove are page
     elements over the canvas, so they are never in the video. A PNG's see-through parts stay see-through. ══ */
  Host.prototype.stageOn = function (stage, canvas) {
    this.stage = stage; this.cv = canvas; canvas.width = VIDEO.width; canvas.height = VIDEO.height;
    this.cg = canvas.getContext("2d", { alpha: false });
  };
  /* The canvas on the host's screen: its scale, offset and the part of the frame the screen shows (V, in frame pixels). */
  Host.prototype.map = function () { return viewOf(this.stage ? this.stage.clientWidth : 0, this.stage ? this.stage.clientHeight : 0); };
  Host.prototype.compose = function () {
    var c = this.cv, g = this.cg, v = this.video; if (!c || !g || !v) return false;
    var W = c.width, H = c.height, L = this.lay, V = this.map().V, vw = v.videoWidth || W, vh = v.videoHeight || H, r = camRect(L.cam, V, W, H);
    // NAMED (Dec 7 2026, MG-BB): Full draws the camera with cover too (scaled to fill, centred, edges trimmed), never stretched, whatever its shape.
    // BEFORE: if (L.cam === "full") g.drawImage(v, 0, 0, W, H);   (the camera stretched to the frame)
    if (L.cam === "full") cover(g, v, vw, vh, [0, 0, W, H]);
    // NAMED (Dec 7 2026, LT): Split and Corner draw the camera with the host's own framing (camDraw: exactly cover until the host touches it).
    // BEFORE: cover(g, v, vw, vh, r) in both
    else { g.fillStyle = "#0B0F1E"; g.fillRect(0, 0, W, H); if (L.cam === "split") camDraw(g, v, vw, vh, r, L.zoom.split); }
    var p = L.photo; if (p) g.drawImage(p.img, p.x, p.y, p.w, p.h);
    if (L.cam === "left" || L.cam === "right") { g.save(); rounded(g, r, Math.min(r[2], r[3]) * 0.1); g.clip(); camDraw(g, v, vw, vh, r, L.zoom[L.cam]); g.restore(); }
    return true;
  };
  /* One photo on screen at a time: a new one replaces it, large first. */
  Host.prototype.addPhoto = function (ph) {
    var L = this.lay;
    L.photos = [ph].concat(L.photos.filter(function (x) { return x !== ph; })).slice(0, PHOTOS_KEPT);
    var b = photoSlot(L.cam, this.map().V, ph.nw, ph.nh);
    L.photo = { src: ph, img: ph.img, x: b[0], y: b[1], w: b[2], h: b[3] };
  };
  Host.prototype.removePhoto = function () { this.lay.photo = null; };
  /* Switching is instant: the next frame has the new layout; the photo moves to that layout's place. */
  Host.prototype.setLayout = function (cam) {
    var L = this.lay; if (!camRect(cam, { x: 0, y: 0, w: 1, h: 1 }, 1, 1)) return;
    L.cam = cam;
    if (L.photo) { var b = photoSlot(cam, this.map().V, L.photo.src.nw, L.photo.src.nh); L.photo.x = b[0]; L.photo.y = b[1]; L.photo.w = b[2]; L.photo.h = b[3]; }
  };
  /* MBSlow: shown after SLOW_ON slow seconds, hidden after SLOW_OFF good ones; the first time, the stream steps down to SLOW_BPS. */
  Host.prototype.slowCheck = function () {
    var s = this.slowS;
    if (slowRule(this.inflight, this.stats.put_ms.slice(-5))) { s.bad++; s.good = 0; } else { s.good++; s.bad = 0; }
    if (!s.on && s.bad >= SLOW_ON) { s.on = true; this.stepDown(); if (this.o.onSlow) this.o.onSlow(true); }
    else if (s.on && s.good >= SLOW_OFF) { s.on = false; if (this.o.onSlow) this.o.onSlow(false); }
  };
  Host.prototype.stepDown = function () {
    if (this.bps === SLOW_BPS || !this.venc || this.venc.state !== "configured") return;
    try { this.venc.configure(Object.assign({}, VIDEO, { bitrate: SLOW_BPS })); this.bps = SLOW_BPS; this.forceKey = true; this.stats.stepped = Date.now(); }
    catch (e) { this.stats.errors.push("rate " + e.message); }
  };
  function slowRule(inflight, recent) {
    if (inflight >= SLOW_BEHIND) return true;
    if (!recent || recent.length < 3) return false;
    var s = recent.slice().sort(function (a, b) { return a - b; });
    return s[Math.floor(s.length / 2)] > PIECE_MS;
  }
  function viewOf(sw, sh) {
    var W = VIDEO.width, H = VIDEO.height; sw = sw || W; sh = sh || H;
    var s = Math.max(sw / W, sh / H), ox = (sw - W * s) / 2, oy = (sh - H * s) / 2;
    return { s: s, ox: ox, oy: oy, V: { x: -ox / s, y: -oy / s, w: sw / s, h: sh / s } };
  }
  /* The camera's rectangle in the frame. Corner: the boards' box (114 x 152 at 15 px from the side and 105 px from the top of a
     390 x 844 screen), scaled to what the host's screen shows. */
  function camRect(cam, V, W, H) {
    if (cam === "full") return [0, 0, W, H];
    if (cam === "split") return [V.x, V.y, V.w / 2, V.h];
    if (cam !== "left" && cam !== "right") return null;
    var w = V.w * 114 / 390, h = V.h * 152 / 844, y = V.y + V.h * 105 / 844;
    return [cam === "left" ? V.x + V.w * 15 / 390 : V.x + V.w - V.w * 15 / 390 - w, y, w, h];
  }
  /* Where a photo first goes: large in Full (the camera around it), the main picture in a Corner, the right half in Split. */
  function photoSlot(cam, V, nw, nh) {
    var b = cam === "split" ? [V.x + V.w * 0.52, V.y + V.h * 0.22, V.w * 0.44, V.h * 0.34]
      : cam === "left" || cam === "right" ? [V.x + V.w * 0.08, V.y + V.h * 0.22, V.w * 0.84, V.h * 0.52]
      : [V.x + V.w * 0.11, V.y + V.h * 0.12, V.w * 0.78, V.h * 0.6];
    return fitIn(b, nw, nh);
  }
  function fitIn(b, nw, nh) { var k = Math.min(b[2] / nw, b[3] / nh), w = nw * k, h = nh * k; return [b[0] + (b[2] - w) / 2, b[1] + (b[3] - h) / 2, w, h]; }
  function cover(g, src, sw, sh, r) {
    if (!sw || !sh) return;
    var s = Math.max(r[2] / sw, r[3] / sh), cw = r[2] / s, ch = r[3] / s;
    g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, r[0], r[1], r[2], r[3]);
  }
  /* ══ NAMED (Dec 7 2026, LT): the host's camera zoom in Split and Corner (LZTight, LZPinch, LZFit, LZCorner). A framing z = { k, fx, fy }: k times
     the cover scale, one scale for both sides (never stretched), from fit (the whole picture inside the box, #05070F around it) to
     ZOOM_MAX; the picture's centre fx box widths and fy box heights from the box's centre, never outside the box. No framing, or k 1 at
     the centre, is exactly cover, the starting framing. ══ */
  var ZOOM_MAX = 3, CAM_BG = "#05070F", CAM_HIDE_MS = 3000;
  function camDraw(g, src, sw, sh, r, z) {
    if (!z || (z.k === 1 && !z.fx && !z.fy)) { cover(g, src, sw, sh, r); return; }
    if (!sw || !sh) return;
    var q = camFrame(r, sw, sh, z);
    g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip();
    g.fillStyle = CAM_BG; g.fillRect(r[0], r[1], r[2], r[3]);
    g.drawImage(src, 0, 0, sw, sh, q[0], q[1], q[2], q[3]);
    g.restore();
  }
  /* The picture's rectangle in the frame. */
  function camFrame(r, sw, sh, z) {
    var s = Math.max(r[2] / sw, r[3] / sh) * z.k, w = sw * s, h = sh * s;
    var cx = r[0] + r[2] / 2 + z.fx * r[2], cy = r[1] + r[3] / 2 + z.fy * r[3];
    return [cx - w / 2, cy - h / 2, w, h];
  }
  /* The limits: fit to ZOOM_MAX, the picture's centre inside the box. */
  function camClamp(z, r, sw, sh) {
    var fit = sw && sh ? Math.min(r[2] / sw, r[3] / sh) / Math.max(r[2] / sw, r[3] / sh) : 1;
    z.k = Math.min(Math.max(z.k, fit), ZOOM_MAX);
    z.fx = Math.min(Math.max(z.fx, -0.5), 0.5);
    z.fy = Math.min(Math.max(z.fy, -0.5), 0.5);
    return z;
  }
  function rounded(g, r, k) {
    var x = r[0], y = r[1], w = r[2], h = r[3];
    g.beginPath(); g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k); g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath();
  }
  /* A photo from the phone's picker: drawn once into a canvas at most PHOTO_MAX on its long side (alpha kept). Nothing is uploaded. */
  function loadPhoto(file) {
    return new Promise(function (ok, no) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, PHOTO_MAX / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
        cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
        ok({ img: cv, nw: cv.width, nh: cv.height, url: url });
      };
      im.onerror = function () { URL.revokeObjectURL(url); no(new Error("not a photo")); };
      im.src = url;
    });
  }
  /* The replay as one MP4 (moov at the end), built from the OPFS file; nothing is read into memory but the tables. */
  Host.prototype.replay = function () {
    if (!this.file || !this.meta.video.sizes.length || !this.avcC) return null;
    var raw = this.file.slice(0, this.keep.at);
    var blob = replayMp4({ v: { width: VIDEO.width, height: VIDEO.height, avcC: this.avcC }, a: { asc: this.asc || new Uint8Array([0x11, 0x88]), sampleRate: this.rate, channels: 1 },
      video: this.meta.video, audio: this.meta.audio }, raw);
    var name = "BizForce-live-" + new Date().toISOString().slice(0, 10) + ".mp4";
    try { return new File([blob], name, { type: "video/mp4" }); } catch (e) { blob.name = name; return blob; }
  };

  /* ══ THE VIEWER ══ */
  function Viewer(opts) { this.o = opts; this.V = { gets: 0, misses: 0, skipped: [], appended: 0, stalls: 0, gap_jumps: 0, late_jumps: 0, seeks_ahead: 0, errors: [], waiting_shown: 0, samples: [] }; }
  Viewer.prototype.run = async function (video, st) {
    var self = this, V = this.V, id = st.id;
    var MS = window.ManagedMediaSource || window.MediaSource;
    V.mse = window.ManagedMediaSource ? "ManagedMediaSource" : "MediaSource";
    var type = 'video/mp4; codecs="avc1.42001f,mp4a.40.2"';
    var skew = st.server_now - Date.now();        // the server's clock less this phone's
    var t0 = st.t0, P = st.piece_ms || PIECE_MS, last = null;
    function now() { return Date.now() + skew; }
    var urls = {}, batches = {};
    function urlFor(k) {
      var b = Math.floor(k / 60) * 60;
      if (!batches[b]) batches[b] = call("GET", "/api/live/" + id + "/links?from=" + b).then(function (r) {
        if (r.ok && r.body.ended) { last = r.body.last != null ? r.body.last : k - 1; self.stop = true; return; }
        if (!r.ok) { delete batches[b]; return; }
        Object.assign(urls, r.body.urls);
      });
      return batches[b].then(function () { return urls[k] || null; });
    }
    video.disableRemotePlayback = true;
    var ms = new MS();
    var streaming = true;
    if (window.ManagedMediaSource && ms instanceof window.ManagedMediaSource) {
      streaming = false;
      ms.addEventListener("startstreaming", function () { streaming = true; });
      ms.addEventListener("endstreaming", function () { streaming = false; });
    }
    video.src = URL.createObjectURL(ms);
    await new Promise(function (r) { ms.addEventListener("sourceopen", r, { once: true }); });
    if (window.ManagedMediaSource && ms instanceof window.ManagedMediaSource && ms.streaming) streaming = true;
    var sb = ms.addSourceBuffer(type); sb.mode = "segments";
    function append(buf) { return new Promise(function (ok, bad) { sb.addEventListener("updateend", ok, { once: true }); sb.addEventListener("error", bad, { once: true }); sb.appendBuffer(buf); }); }
    async function untilStreaming() { var n = 0; while (!streaming && !self.stop && n++ < 100) await wait(50); }
    async function get(u) {
      V.gets++;
      var r; try { r = await fetch(u); } catch (e) { return null; }
      if (r.status === 404) { V.misses++; return null; }
      if (!r.ok) return null;
      return new Uint8Array(await r.arrayBuffer());
    }
    await urlFor(0);
    var init = null, n0 = 0;
    while (!self.stop && !(init = urls.init ? await get(urls.init) : null) && n0++ < 40) await wait(RETRY_MS * 2);
    if (!init) throw new Error("no init");
    await untilStreaming();
    await append(init);
    var slack = 700, fetchMs = 250, started = false, stallAt = 0;
    var latest = function () { return Math.floor((now() - t0 - slack) / P) - 1; };
    var k = Math.max(0, latest());
    video.addEventListener("waiting", function () { if (started && !stallAt) { stallAt = Date.now(); V.stalls++; } });
    video.addEventListener("playing", function () { stallAt = 0; });
    this.head = setInterval(function () {
      var b = sb.buffered; if (!b.length || !started || video.ended) return;
      var ct = video.currentTime, i;
      for (i = 0; i < b.length; i++) if (ct >= b.start(i) - 0.05 && ct <= b.end(i) + 0.05) break;
      if (i === b.length) { for (i = 0; i < b.length; i++) if (b.start(i) > ct) { video.currentTime = b.start(i) + 0.01; V.gap_jumps++; return; } return; }
      if (b.end(i) - ct < 0.1 && i + 1 < b.length) { video.currentTime = b.start(i + 1) + 0.01; V.gap_jumps++; return; }
      var end = b.end(b.length - 1), lag = end - ct, p = P / 1000;
      var delay = now() - (t0 + ct * 1000), target = P + slack + fetchMs + MARGIN_S * 1000;
      V.delay_ms = Math.round(delay);
      if (delay > target + 1500 && end - (p + MARGIN_S) > ct) { video.currentTime = end - (p + MARGIN_S); V.seeks_ahead++; video.playbackRate = 1; return; }
      video.playbackRate = lag < 0.12 ? 0.9 : delay > target + 120 ? 1.1 : delay < target - 120 ? 0.95 : 1;
      // keep at most 30 seconds behind the play head
      if (!sb.updating && ct - b.start(0) > 40) { try { sb.remove(b.start(0), ct - 30); } catch (e) { /* busy */ } }
    }, 100);
    var missedInRow = 0;
    for (;;) {
      if (self.stop && (last === null || k > last)) break;
      if (last !== null && k > last) break;
      var due = t0 + (k + 1) * P + slack;
      if (now() - due > 2 * P) { var j = Math.max(k + 1, latest()); if (j > k) { V.late_jumps++; k = j; continue; } }
      await wait(due - now());
      var u = await urlFor(k), buf = null, first = true;
      if (!u && self.stop) break;
      while (u) {
        buf = await get(u);
        if (buf) break;
        first = false;
        if (now() > due + GIVEUP_MS || self.stop) break;
        await wait(RETRY_MS);
      }
      if (buf) {
        missedInRow = 0; if (self.o.onWaiting) self.o.onWaiting(false);
        var t1 = Date.now();
        slack = !first ? Math.min(2500, slack + Math.max(50, (now() - due) - 150)) : Math.max(250, slack - 10);
        await untilStreaming();
        await append(buf); V.appended++; V.last_k = k;
        fetchMs = 0.8 * fetchMs + 0.2 * (Date.now() - t1);
        if (!started) { started = true; video.currentTime = sb.buffered.start(0) + 0.01; try { await video.play(); } catch (e) { V.errors.push("play " + e.message); } if (self.o.onPlaying) self.o.onPlaying(); }
      } else {
        V.skipped.push(k); missedInRow++;
        // two pieces missing in a row: "Waiting for <name>"
        if (missedInRow >= 2) { V.waiting_shown++; if (self.o.onWaiting) self.o.onWaiting(true); }
      }
      k++;
    }
    while (sb.updating) await wait(20);
    try { ms.endOfStream(); } catch (e) { /* closed */ }
    clearInterval(this.head);
    V.eos = true;
  };
  Viewer.prototype.close = function () { this.stop = true; clearInterval(this.head); };

  /* ══ THE SCREENS ══ */
  var CSS = [
    // NAMED (Dec 6 2026, MG-AB): the Live screens use the app's own font (no font is added or changed);
    // BEFORE (FL1): the #bflv rule's font family was Inter, then system-ui, then sans-serif
    "#bflv{position:fixed;inset:0;z-index:85;background:#070B18;color:#E6EAF5;font-family:inherit;display:flex;flex-direction:column;overflow:hidden}",
    "#bflv[hidden]{display:none}",
    "#bflv.bflv-list{bottom:calc(64px + env(safe-area-inset-bottom, 0px))}",
    "#bflv.bflv-cover{z-index:2147483200}",
    "html.bflv-open,html.bflv-open body{overflow:hidden}",
    ".bflv-top{display:flex;align-items:center;gap:8px;padding:calc(12px + env(safe-area-inset-top, 0px)) 12px 4px}",
    ".bflv-ib{width:44px;height:44px;border:0;background:transparent;color:#E6EAF5;display:flex;align-items:center;justify-content:center;flex:none;padding:0;cursor:pointer;font-family:inherit}",
    ".bflv-h{font:700 18px 'Space Grotesk',Inter,sans-serif;flex:1;margin:0}",
    ".bflv-go{height:36px;padding:0 16px;border-radius:18px;border:0;background:linear-gradient(90deg,var(--bf-btn-a, #22D3EE),var(--bf-btn-b, #8B5CF6));color:#070B18;font:800 14px Inter,sans-serif;font-family:inherit;cursor:pointer}",
    // NAMED (Dec 9 2026, LC): the red LIVE badge (the viewer's pill, Live now) in the app's own font; its size, colours and weight unchanged.
    // BEFORE: ...border-radius:6px;white-space:nowrap} (its font asked for Inter, which the app does not load)
    ".bflv-tag{display:inline-block;font:800 11px/1.2 Inter,sans-serif;letter-spacing:1px;background:#E11D48;color:#fff;padding:3px 7px;border-radius:6px;white-space:nowrap;font-family:inherit}",
    ".bflv-scroll{flex:1;overflow-y:auto;padding:4px 16px}",
    ".bflv-row{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #1B2547;width:100%;background:transparent;border-left:0;border-right:0;border-top:0;color:inherit;text-align:left;cursor:pointer;font-family:inherit}",
    ".bflv-av{border-radius:50%;background:linear-gradient(135deg,var(--bf-accent-a, #22D3EE),var(--bf-btn-b, #8B5CF6));display:inline-flex;align-items:center;justify-content:center;font:800 14px Inter,sans-serif;color:#070B18;flex:none;object-fit:cover}",
    ".bflv-name{font-size:14.5px;font-weight:700}",
    ".bflv-title{font-size:13.5px;margin-top:2px}",
    ".bflv-muted{color:#A9B3CC;font-size:12.5px}",
    ".bflv-empty{padding:60px 24px;text-align:center}",
    ".bflv-empty b{display:block;font:700 17px Inter,sans-serif;margin-bottom:6px}",
    ".bflv-dim{position:fixed;inset:0;background:rgba(3,5,12,.62);z-index:2147483210}",
    ".bflv-sheet{position:fixed;left:0;right:0;bottom:0;z-index:2147483220;border-radius:22px 22px 0 0;background:#0D1328;border-top:1px solid #2B3A6B;padding:10px 16px calc(28px + env(safe-area-inset-bottom, 0px));box-sizing:border-box;color:#E6EAF5;max-height:calc(100% - 90px);overflow-y:auto}",
    ".bflv-grab{width:40px;height:5px;border-radius:3px;background:#2B3A6B;margin:0 auto 12px}",
    ".bflv-prev{height:300px;border-radius:16px;background:linear-gradient(170deg,#3a2a1f 0%,#1b1410 50%,#0b0f1e 100%);position:relative;margin-bottom:12px;overflow:hidden}",
    ".bflv-prev video{width:100%;height:100%;object-fit:cover;display:block}",
    ".bflv-prev .bflv-muted{position:absolute;left:12px;top:12px}",
    ".bflv-gbtn{height:44px;border-radius:12px;border:1px solid #2B3A6B;background:transparent;color:#E6EAF5;font:600 14px Inter,sans-serif;font-family:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 12px}",
    ".bflv-prev .bflv-gbtn{position:absolute;right:12px;bottom:12px;height:36px;background:rgba(0,0,0,.5)}",
    ".bflv-fld{width:100%;height:44px;box-sizing:border-box;border:1px solid #2B3A6B;border-radius:12px;background:#0B1022;padding:0 12px;font:400 15px Inter,sans-serif;font-family:inherit;color:#E6EAF5;margin-bottom:12px}",
    ".bflv-fld::placeholder{color:#6B7699}",
    ".bflv-lbl{font:600 11px Inter,sans-serif;letter-spacing:1.6px;color:#8E9BBF;text-transform:uppercase;margin-bottom:8px}",
    ".bflv-chips{display:flex;gap:8px;margin-bottom:16px}",
    ".bflv-chip{flex:none;height:36px;padding:0 14px;border-radius:18px;border:1px solid #2B3A6B;background:rgba(14,20,40,.8);color:#C9D1E6;font:500 13.5px Inter,sans-serif;font-family:inherit;cursor:pointer}",
    ".bflv-chip[aria-pressed=true]{border-color:var(--bf-accent-a, #22D3EE);background:#0F2A3A;color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-pbtn{height:48px;border-radius:14px;border:0;background:linear-gradient(90deg,var(--bf-btn-a, #22D3EE),var(--bf-btn-b, #8B5CF6));color:#070B18;font:800 15px Inter,sans-serif;font-family:inherit;display:flex;align-items:center;justify-content:center;width:100%;cursor:pointer}",
    ".bflv-pbtn[disabled]{opacity:.6}",
    ".bflv-msg{font-size:13px;color:#FCA5A5;margin:-6px 0 12px;min-height:0}",
    ".bflv-stage{position:absolute;inset:0;background:linear-gradient(170deg,#3a2a1f 0%,#1b1410 50%,#0b0f1e 100%)}",
    ".bflv-stage video{width:100%;height:100%;object-fit:cover;display:block}",
    // NAMED (Dec 9 2026, LC): the host's top bar has its own layer above the camera video and the redrawing canvas (z-index:3, as LBOptB).
    // BEFORE: ...display:flex;align-items:center;gap:8px} (no layer of its own)
    ".bflv-bar{position:absolute;left:16px;right:16px;top:calc(52px + env(safe-area-inset-top, 0px));display:flex;align-items:center;gap:8px;z-index:3}",
    // NAMED (Dec 9 2026, LC): the host's LIVE pill (LBOptB): one 30 px pill, dark teal with a 1 px cyan border (the theme's accent token); a red dot
    // with a soft ring, LIVE, the running time in cyan, a thin divider, the eye and the viewer count. The app's own font. A page element, never in the stream.
    ".bflv-lpill{display:inline-flex;align-items:center;gap:8px;height:30px;box-sizing:border-box;padding:0 12px;border-radius:15px;background:#0F2A3A;border:1px solid var(--bf-accent-a, #22D3EE);font-family:inherit;font-size:12.5px;line-height:1;white-space:nowrap;flex:none}",
    ".bflv-ldot{width:8px;height:8px;border-radius:4px;background:#E11D48;box-shadow:0 0 0 3px rgba(225,29,72,.3);flex:none}",
    ".bflv-lword{font-weight:800;letter-spacing:1.2px;color:#fff}",
    ".bflv-ltime{font-weight:700;color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-ldiv{width:1px;height:14px;background:#2B3A6B;flex:none}",
    ".bflv-lview{display:inline-flex;align-items:center;gap:4px;font-weight:600;color:#E6EAF5}",
    ".bflv-eye{display:inline-flex;align-items:center;gap:4px;font:600 12px Inter,sans-serif;background:rgba(0,0,0,.5);padding:3px 8px;border-radius:8px}",
    ".bflv-end{height:36px;padding:0 14px;border-radius:18px;border:1px solid #7F1D1D;background:rgba(0,0,0,.55);color:#FCA5A5;font:800 13px Inter,sans-serif;font-family:inherit;cursor:pointer}",
    // NAMED (Dec 6 2026, MG-B): above the toolbar band (96 px, board MBSlow). BEFORE bottom:calc(40px + env(safe-area-inset-bottom, 0px))
    // NAMED (Dec 7 2026, LT): under the comments, beside the Tools button (the toolbar band it sat above is gone).
    // BEFORE: left:0;right:0;bottom:calc(102px + env(safe-area-inset-bottom, 0px));text-align:center
    ".bflv-keep{position:absolute;left:12px;right:78px;bottom:calc(8px + env(safe-area-inset-bottom, 0px));text-align:left;font-size:12.5px;color:#E6EAF5}",
    ".bflv-pill{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);background:rgba(0,0,0,.55);border-radius:20px;padding:10px 16px;font:700 14px Inter,sans-serif;font-family:inherit;color:#E6EAF5;border:0;cursor:pointer;white-space:nowrap}",
    ".bflv-who{position:absolute;left:16px;right:16px;bottom:calc(40px + env(safe-area-inset-bottom, 0px));display:flex;align-items:center;gap:10px}",
    ".bflv-who .bflv-sub{font-size:12.5px;color:#C9D1E6}",
    ".bflv-follow{height:36px;padding:0 16px;border-radius:18px;border:0;background:var(--bf-accent-a, #22D3EE);color:#070B18;font:800 14px Inter,sans-serif;font-family:inherit;cursor:pointer;flex:none}",
    ".bflv-follow[disabled]{opacity:.7}",
    ".bflv-endwrap{padding:24px 20px;display:flex;flex-direction:column;gap:14px}",
    ".bflv-card{border:1px solid #1B2547;border-radius:16px;background:#0B1022;text-align:center;padding:22px}",
    ".bflv-card .bflv-h{display:block;margin:0 0 8px}",
    ".bflv-note{text-align:center;color:#A9B3CC;font-size:12.5px}",
    // NAMED (Dec 6 2026, MG-A): the viewer screen TTViewer2 (without Join and the product card), MAType, MARefused, the comment menus and MATip
    ".bflv-shade{position:absolute;left:0;right:0;bottom:0;height:330px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.78));pointer-events:none}",
    ".bflv-hpill{position:absolute;left:12px;top:calc(48px + env(safe-area-inset-top, 0px));max-width:calc(100% - 76px);box-sizing:border-box;display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.45);border-radius:24px;padding:4px}",
    ".bflv-hwho{display:flex;align-items:center;gap:8px;min-width:0;border:0;background:transparent;color:inherit;padding:0;cursor:pointer;font-family:inherit;text-align:left}",
    ".bflv-hname{font:700 13.5px Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflv-hrow{display:flex;align-items:center;gap:6px}",
    ".bflv-wc{font:600 11px Inter,sans-serif;color:#C9D1E6;white-space:nowrap}",
    ".bflv-pfollow{height:30px;padding:0 12px;border-radius:15px;border:0;background:var(--bf-accent-a, #22D3EE);color:#070B18;font:800 12.5px Inter,sans-serif;font-family:inherit;margin-left:4px;flex:none;cursor:pointer}",
    ".bflv-pfollow[disabled]{opacity:.7}",
    ".bflv-x{position:absolute;right:8px;top:calc(48px + env(safe-area-inset-top, 0px))}",
    ".bflv-desc{position:absolute;left:14px;right:60px;top:calc(100px + env(safe-area-inset-top, 0px));font:400 13px/1.35 Inter,sans-serif;color:#E6EAF5;text-shadow:0 1px 4px rgba(0,0,0,.6);margin:0}",
    ".bflv-cmts{position:absolute;left:12px;width:170px;bottom:calc(80px + env(safe-area-inset-bottom, 0px));max-height:200px;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;-webkit-mask-image:linear-gradient(180deg,transparent,#000 30%);mask-image:linear-gradient(180deg,transparent,#000 30%)}",
    // NAMED (Dec 6 2026, MG-B): above the keep note and the toolbar band. BEFORE bottom:calc(72px + env(safe-area-inset-bottom, 0px))
    // NAMED (Dec 7 2026, LT): down where the toolbar was (LTClosed: bottom 30, 230 wide), the column clear of the Tools button.
    // BEFORE: bottom:calc(126px + env(safe-area-inset-bottom, 0px))
    // NAMED (Dec 9 2026, LC): above the host's "Say something..." box (LCHost: bottom 90, 250 wide), the column still clear of the Tools button.
    // BEFORE: bottom:calc(30px + env(safe-area-inset-bottom, 0px));width:min(230px,calc(100% - 90px))
    ".bflv-cmts.is-host{bottom:calc(90px + env(safe-area-inset-bottom, 0px));width:min(250px,calc(100% - 90px))}",
    ".bflv-cmts.is-refused{bottom:calc(110px + env(safe-area-inset-bottom, 0px))}",
    ".bflv-cmts.is-typing{width:230px;max-height:150px}",
    ".bflv-c{align-self:flex-start;flex:none;max-width:100%;box-sizing:border-box;background:rgba(0,0,0,.38);border-radius:14px;padding:6px 10px;font:400 13px/1.35 Inter,sans-serif;color:#E6EAF5;border:0;text-align:left;cursor:pointer;font-family:inherit;overflow-wrap:anywhere}",
    ".bflv-c b{color:#9FB0D6;font-weight:700}",
    ".bflv-c.is-gold{color:#F2DC9A}",
    ".bflv-cbar{position:absolute;left:12px;right:12px;bottom:calc(24px + env(safe-area-inset-bottom, 0px));display:flex;align-items:center;gap:8px}",
    ".bflv-cbox{flex:1;min-width:0;height:42px;box-sizing:border-box;border-radius:21px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.15);padding:0 14px;color:#fff;font:400 14px Inter,sans-serif;font-family:inherit;outline:none}",
    ".bflv-cbox::placeholder{color:#A9B3CC}",
    ".bflv-cbar.is-typing .bflv-cbox{background:rgba(0,0,0,.6);border-color:var(--bf-accent-a, #22D3EE);caret-color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-cbar.is-typing{bottom:var(--bflv-kb, calc(24px + env(safe-area-inset-bottom, 0px)))}",
    ".bflv-round{width:42px;height:42px;border-radius:21px;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;color:#fff;flex:none;border:0;padding:0;cursor:pointer}",
    ".bflv-round.is-tip{color:#F2DC9A}",
    // NAMED (Dec 10 2026, BZC): the coin image in the drawn coin's 22 px box, nothing on it
    ".bflv-round .bf-coin{flex:none;width:22px;height:22px;object-fit:contain}",
    ".bflv-send{height:42px;padding:0 16px;border-radius:21px;background:var(--bf-accent-a, #22D3EE);color:#070B18;font:800 14px Inter,sans-serif;font-family:inherit;border:0;flex:none;cursor:pointer}",
    ".bflv-send[disabled]{opacity:.7}",
    ".bflv-refused{position:absolute;left:24px;bottom:calc(72px + env(safe-area-inset-bottom, 0px));font:600 12.5px Inter,sans-serif;color:#FCA5A5;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:10px;margin:0}",
    ".bflv-quote{background:#0B1022;border:1px solid #1B2547;border-radius:12px;padding:10px 12px;margin-bottom:10px;font:400 14px Inter,sans-serif;overflow-wrap:anywhere}",
    ".bflv-quote b{color:#9FB0D6}",
    ".bflv-mi{display:block;width:100%;padding:14px 4px;border:0;border-bottom:1px solid #1B2547;background:transparent;font:600 15px Inter,sans-serif;font-family:inherit;color:#E6EAF5;text-align:left;cursor:pointer}",
    ".bflv-mi.is-red{color:#FCA5A5}",
    ".bflv-tsub{font-size:12.5px;color:#A9B3CC;margin:0 0 12px}",
    ".bflv-trow{display:flex;gap:8px;margin-bottom:12px}",
    ".bflv-tother{flex:1;min-width:0;height:36px;box-sizing:border-box;border:1px solid #2B3A6B;border-radius:18px;background:#0B1022;padding:0 12px;font:400 15px Inter,sans-serif;font-family:inherit;color:#E6EAF5}",
    ".bflv-tother::placeholder{color:#6B7699}",
    ".bflv-tother.is-on{border-color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-gold{display:inline-block;background:rgba(0,0,0,.38);border-radius:14px;padding:6px 10px;font:400 13px Inter,sans-serif;color:#F2DC9A;margin-bottom:10px}",
    ".bflv-tbal{font-size:12.5px;color:#A9B3CC;margin:0 0 14px}",
    ".bflv-cbox[hidden],.bflv-send[hidden],.bflv-round[hidden],.bflv-refused[hidden]{display:none}",
    // NAMED (Dec 9 2026, LC): the host's chat. LCHost: "Say something..." bottom left (left 12, right 76: clear of the Tools button; bottom 33 with
    // the safe area, beside Tools). LCType: while typing it rides above the keyboard (cmLayout), full width, a cyan edge and a cyan Send inside;
    // Tools hides. LCReply: "Replying to <name>" and x above the box. LCSent, LCViewer: the host's messages in a navy bubble with a cyan Host tag
    // and name, an @name at the start in cyan. LCMenu: Reply first, in cyan.
    "#bflv .bflv-cbar.is-host{left:12px;right:76px;bottom:calc(33px + env(safe-area-inset-bottom, 0px));height:44px;box-sizing:border-box;gap:6px;border-radius:22px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.18);padding:0 6px 0 14px;z-index:6}",
    "#bflv .bflv-cbar.is-host[hidden]{display:none}",
    "#bflv .bflv-cbar.is-host .bflv-cbox{height:100%;border:0;border-radius:0;background:transparent;padding:0}",
    "#bflv .bflv-cbar.is-host.is-typing{right:12px;border-color:var(--bf-accent-a, #22D3EE)}",
    // NAMED (Dec 10 2026, LCB FIX 1): Send is LCType's slim pill, 34 px inset in the bar. css/bf-phone.css's 44 px minimum is undone for it
    // alone (min-height:0), and an invisible 44 px area (::after) keeps the tap at 44. BEFORE: {height:34px;padding:0 14px;border-radius:17px;
    // font-size:13.5px}, and the phone's min-height:44px made it 44 tall, filling the bar.
    "#bflv .bflv-cbar.is-host .bflv-send{position:relative;height:34px;min-height:0;padding:0 14px;border-radius:17px;font-size:13.5px}",
    "#bflv .bflv-cbar.is-host .bflv-send::after{content:\"\";position:absolute;left:0;right:0;top:50%;height:44px;margin-top:-22px}",
    // NAMED (Dec 10 2026, LCB FIX 2): the host's box is a textarea: one line ("Say something...", LCHost) until typing, then two lines
    // (LCReply) and it scrolls; a mirror behind its transparent text shows a leading @name in cyan. The mirror copies the box's font
    // (cmGrow), so its letters sit exactly under the caret. The two-line bar grows upward from its place.
    "#bflv .bflv-cbar.is-host.is-two{height:auto;min-height:44px;padding-top:2px;padding-bottom:2px}",
    "#bflv .bflv-cwrap{position:relative;flex:1;min-width:0;align-self:stretch;display:flex;align-items:center}",
    // NAMED (Dec 10 2026, BZCB): the box scrolls (past two lines) with the app's one scrollbar (css/bizforce-ui.css BF-SCROLLBARS,
    // checkScrollbars S4); cmGrow gives the mirror the same right gutter, so its letters stay under the caret. BEFORE (LCB) the bar was
    // hidden: this rule also set scrollbar-width to none (after word-break:normal), and a second rule set the box's WebKit scrollbar
    // part to display none (the exact text is not kept here: checkScrollbars S4 reads comments too).
    "#bflv .bflv-cbar.is-host textarea.bflv-cbox{width:100%;resize:none;overflow-x:hidden;overflow-y:auto;line-height:20px;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;position:relative;z-index:1}",
    "#bflv .bflv-cbar.is-host:not(.is-typing) textarea.bflv-cbox{white-space:nowrap;overflow:hidden}",
    "#bflv .bflv-cbar.is-host.is-typing textarea.bflv-cbox{color:transparent;-webkit-text-fill-color:transparent}",
    "#bflv .bflv-cbar.is-host textarea.bflv-cbox::placeholder{color:#A9B3CC;-webkit-text-fill-color:#A9B3CC}",
    "#bflv .bflv-cmir{position:absolute;left:0;right:0;top:0;margin:0;box-sizing:border-box;overflow:hidden;pointer-events:none;color:#fff;line-height:20px;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;visibility:hidden}",
    "#bflv .bflv-cbar.is-host.is-typing .bflv-cmir{visibility:visible}",
    "#bflv .bflv-cmir .bflv-at{color:var(--bf-accent-a, #22D3EE);font-weight:inherit}",
    "#bflv.is-typing .bflv-tbtn{display:none}",
    ".bflv-reply{position:absolute;left:14px;bottom:calc(87px + env(safe-area-inset-bottom, 0px));z-index:6;margin:0;max-width:calc(100% - 28px);box-sizing:border-box;display:flex;align-items:center;gap:4px;font-size:12px;font-weight:600;color:#9FB0D6;background:rgba(0,0,0,.6);padding:0 2px 0 10px;height:24px;border-radius:12px;white-space:nowrap}",
    // NAMED (Dec 10 2026, LCB FIX 1): "Replying to <name> x" is LCReply's small chip, 24 px; the x's look is 22 x 24 with the phone's 44 px
    // minimum undone for it alone, and an invisible 44 x 44 area (::after, standing on the chip's foot so it never reaches the box below) keeps
    // the tap at 44. The name is cut with an ellipsis instead of the chip (the chip no longer clips, so the x's area is not cut).
    // BEFORE: padding:4px 10px;border-radius:10px;white-space:nowrap;overflow:hidden; and .bflv-rx{...padding:4px 6px;margin:-4px -6px -4px 0;...}
    ".bflv-reply > span{overflow:hidden;text-overflow:ellipsis;min-width:0}",
    ".bflv-reply[hidden]{display:none}",
    ".bflv-rx{position:relative;flex:none;display:flex;align-items:center;justify-content:center;width:22px;height:24px;min-height:0;min-width:0;border:0;background:transparent;color:#E6EAF5;font-family:inherit;font-size:12px;font-weight:600;line-height:1;padding:0;margin:0;cursor:pointer}",
    ".bflv-rx::after{content:\"\";position:absolute;left:50%;bottom:-4px;width:44px;height:44px;margin-left:-22px}",
    ".bflv-refused.is-host{bottom:calc(82px + env(safe-area-inset-bottom, 0px))}",
    ".bflv-c.is-host{background:rgba(15,42,58,.85)}",
    ".bflv-c.is-host b{color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-htag{display:inline-block;font-size:10px;font-weight:800;line-height:normal;color:#070B18;background:var(--bf-accent-a, #22D3EE);padding:1px 5px;border-radius:5px;margin-right:5px;vertical-align:1px}",
    ".bflv-at{color:var(--bf-accent-a, #22D3EE);font-weight:700}",
    ".bflv-mi.is-cyan{color:var(--bf-accent-a, #22D3EE)}",
    // NAMED (Dec 6 2026, MG-B): the host's toolbar, the photo's selection, Your camera, the slow note, the product card and picker, Your photos
    ".bflv-stage canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}",
    // NAMED (Dec 7 2026, LT): BEFORE here: .bflv-tools (the bottom toolbar band), .bflv-tool (its Photo, Layout and Product buttons), .bflv-lay (the Your camera
    // panel over it) and #bflv.lay-open .bflv-keep. The Tools button replaces the toolbar; Your camera is a sheet (LTLayout).
    ".bflv-ph{position:absolute;box-sizing:border-box;touch-action:none;cursor:grab}",
    ".bflv-ph.is-sel{outline:1.5px solid var(--bf-accent-a, #22D3EE)}",
    ".bflv-dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--bf-accent-a, #22D3EE);display:none;pointer-events:none}",
    ".bflv-rm{position:fixed;height:34px;padding:0 14px;border-radius:17px;border:1px solid #7F1D1D;background:rgba(0,0,0,.6);color:#FCA5A5;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;display:none}",
    ".bflv-hint{position:fixed;transform:translateX(-50%);white-space:nowrap;background:rgba(0,0,0,.6);border-radius:14px;padding:5px 12px;font-size:12.5px;font-weight:600;color:#E6EAF5;display:none;pointer-events:none}",
    ".bflv-ph.is-sel .bflv-dot,.bflv-ph.is-sel .bflv-rm,.bflv-ph.is-sel .bflv-hint{display:block}",
    ".bflv-slow{position:absolute;left:16px;top:calc(94px + env(safe-area-inset-top, 0px));margin:0;background:rgba(0,0,0,.55);border-radius:10px;padding:3px 10px;line-height:16px;font-size:12px;font-weight:600;color:#F2DC9A}",
    ".bflv-prod{position:absolute;right:12px;bottom:calc(78px + env(safe-area-inset-bottom, 0px));width:min(216px,calc(100% - 174px));box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:7px;border-radius:12px;border:1px solid #2B3A6B;background:rgba(11,16,34,.9)}",
    // LV5HostPinned's card on the host's screen: across the screen (16 px each side), 80 px, radius 14, the title on two lines, Buy 40 px
    // NAMED (Dec 7 2026, LT): just above the Tools button (its top, with the label, is 98 px up). BEFORE bottom:calc(126px + env(safe-area-inset-bottom, 0px))
    ".bflv-prod.is-host{left:16px;right:16px;width:auto;height:80px;bottom:calc(108px + env(safe-area-inset-bottom, 0px));padding:10px 12px;gap:12px;border-radius:14px;background:rgba(11,16,34,.92)}",
    ".bflv-prod.is-host .bflv-pimg{width:44px;height:58px;border-radius:6px}",
    ".bflv-prod.is-host .bflv-pt b{font-size:15px;line-height:1.3;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}",
    ".bflv-prod.is-host .bflv-pt span{font-size:13px;margin-top:2px}",
    ".bflv-prod.is-host .bflv-buy{height:40px;padding:0 16px;border-radius:20px;font-size:14px}",
    // NAMED (Dec 7 2026, LT): the comments above the card (its top is 188 px up). BEFORE bottom:calc(214px + env(safe-area-inset-bottom, 0px))
    "#bflv.has-prod .bflv-cmts.is-host{bottom:calc(200px + env(safe-area-inset-bottom, 0px))}",
    ".bflv-pimg{width:40px;height:40px;border-radius:8px;object-fit:cover;background:#1B2547;flex:none;display:block}",
    ".bflv-pt{flex:1;min-width:0}",
    ".bflv-pt b{display:block;font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflv-pt span{display:block;font-size:11.5px;color:#A9B3CC}",
    ".bflv-buy{height:30px;padding:0 12px;border-radius:15px;border:0;background:var(--bf-accent-a, #22D3EE);color:#070B18;display:inline-flex;align-items:center;font-family:inherit;font-size:12.5px;font-weight:800;flex:none;cursor:pointer}",
    // NAMED (Dec 12 2026, LG): the viewer's pinned card (product-card.png): left 12 px, directly under the comments, just above the comment bar
    // (bottom = the bar's 24 + 42 + 14, same safe area), as wide as its picture, name, price and Buy need, never closer than 12 px to the Gifts
    // button (46 px, right 12 px), a long name ending in "..." on one line; 60 px tall. The host's own card (.is-host, across the screen above
    // Tools) is not in the old corner and is unchanged. BEFORE (the .bflv-prod rule above, still the base): right:12px;
    // bottom:calc(78px + env(safe-area-inset-bottom, 0px));width:min(216px,calc(100% - 174px));padding:7px;gap:8px
    ".bflv-prod:not(.is-host){right:auto;left:12px;bottom:calc(80px + env(safe-area-inset-bottom, 0px));width:max-content;max-width:calc(100% - 82px);height:60px;padding:0 10px;gap:10px}",
    // NAMED (Dec 12 2026, LG): the viewer's Buy, solid BizForce cyan, bigger (40 px, 20 px each side, radius 12, 800 14px), no outline.
    // BEFORE (the .bflv-buy rule above): height:30px;padding:0 12px;border-radius:15px;background:var(--bf-accent-a, #22D3EE);font-size:12.5px
    // (min-height:0: the phone sheet's 44 px tap rule would make it 44; the card's 60 px around it is the tap area, as the host's Send does)
    ".bflv-prod:not(.is-host) .bflv-buy{height:40px;min-height:0;padding:0 20px;border-radius:12px;border:0;background:#22D3EE;color:#070B18;font-size:14px;font-weight:800}",
    // NAMED (Dec 12 2026, LG): while a card is pinned the viewer's comments sit 12 px above its top (80 + 60 + 12), full width; a refused or
    // "bought" line goes just above the card and the comments 30 px over it. Unpinned, nothing applies and they stay where they were.
    // BEFORE: #bflv.has-prod .bflv-cmts:not(.is-host){width:min(150px,calc(100% - 240px))} (the comments narrowed beside the corner card)
    "#bflv.has-prod .bflv-cmts:not(.is-host){bottom:calc(152px + env(safe-area-inset-bottom, 0px))}",
    "#bflv.has-prod .bflv-cmts.is-refused:not(.is-host){bottom:calc(182px + env(safe-area-inset-bottom, 0px))}",
    "#bflv.has-prod .bflv-refused:not(.is-host){bottom:calc(152px + env(safe-area-inset-bottom, 0px))}",
    // NAMED (Dec 12 2026, LG, gift-button.png): the viewer's Gifts button, just above Share (its right edge with Share's, bottom = the bar's
    // 24 + 42 + 14, same safe area), 46 px, black glass, the cyan ring and glow; it never moves (a pinned card sits left of it). BEFORE: none.
    ".bflv-gift{position:absolute;right:12px;bottom:calc(80px + env(safe-area-inset-bottom, 0px));width:46px;height:46px;border-radius:23px;box-sizing:border-box;padding:0;margin:0;" +
      "background:rgba(0,0,0,.55);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1.5px solid #22D3EE;box-shadow:0 0 14px rgba(34,211,238,.35);" +
      "display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    ".bflv-gift svg{display:block}",
    ".bflv-lrow{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #1B2547}",
    ".bflv-limg{width:44px;height:44px;border-radius:10px;object-fit:cover;background:#1B2547;flex:none;display:block}",
    ".bflv-lrow b{display:block;font-size:14.5px;font-weight:700}",
    ".bflv-lrow .bflv-muted{display:block;margin-top:2px}",
    ".bflv-pin{height:34px;padding:0 16px;border-radius:17px;border:1px solid #2B3A6B;background:transparent;color:#E6EAF5;font-family:inherit;font-size:14px;font-weight:600;flex:none;cursor:pointer}",
    ".bflv-pin.is-red{border-color:#7F1D1D;color:#FCA5A5}",
    ".bflv-pempty{text-align:center;padding:18px 0 8px}",
    ".bflv-pempty b{display:block;font-size:15px;font-weight:700;margin-bottom:4px}",
    ".bflv-prow{display:flex;gap:10px;overflow-x:auto;padding:2px}",
    ".bflv-pth{width:64px;height:80px;border-radius:12px;border:1px solid #2B3A6B;background:#0B1022;padding:0;overflow:hidden;flex:none;cursor:pointer;color:#E6EAF5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-family:inherit;font-size:12px;font-weight:600}",
    ".bflv-pth.is-add{border-style:dashed}",
    ".bflv-pth[aria-pressed=true]{border:2px solid var(--bf-accent-a, #22D3EE)}",
    ".bflv-pth img{width:100%;height:100%;object-fit:cover;display:block}",
    ".bflv-ph[hidden],.bflv-lay[hidden],.bflv-slow[hidden],.bflv-prod[hidden],.bflv-prod.is-off{display:none}",
    // NAMED (Dec 7 2026, LT): the Tools button (LTClosed), its light dim and pop-up (LTOpen); the camera zoom's outline, hint and Reset (LZPinch, LZCorner)
    ".bflv-tbtn{position:absolute;right:14px;bottom:calc(30px + env(safe-area-inset-bottom, 0px));display:flex;flex-direction:column;align-items:center;gap:3px;z-index:22}",
    ".bflv-tround{width:50px;height:50px;box-sizing:border-box;border-radius:25px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.25);color:#fff;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;font-family:inherit}",
    "#bflv.tools-open .bflv-tround{background:#0F2A3A;border-color:var(--bf-accent-a, #22D3EE);color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-tlbl{font-size:11.5px;font-weight:600;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.7)}",
    ".bflv-tdim{position:absolute;inset:0;background:rgba(0,0,0,.35);z-index:20}",
    ".bflv-tpop{position:absolute;right:14px;bottom:calc(108px + env(safe-area-inset-bottom, 0px));display:flex;flex-direction:column;align-items:flex-end;gap:12px;z-index:21}",
    ".bflv-titem{display:flex;align-items:center;gap:10px;border:0;background:transparent;padding:0;color:#E6EAF5;font-family:inherit;cursor:pointer}",
    ".bflv-tname{font-size:13.5px;font-weight:700;color:#fff;background:rgba(5,7,15,.85);padding:6px 12px;border-radius:14px}",
    ".bflv-tic{width:50px;height:50px;box-sizing:border-box;border-radius:25px;background:rgba(5,7,15,.9);border:1px solid #2B3A6B;display:flex;align-items:center;justify-content:center}",
    "#bflvStage{touch-action:none}",
    ".bflv-cz{position:absolute;box-sizing:border-box;pointer-events:none;z-index:4}",
    ".bflv-cz::after{content:'';position:absolute;inset:2px;border:1.5px solid var(--bf-accent-a, #22D3EE);border-radius:6px}",
    ".bflv-cz.is-corner::after{inset:0;border-radius:11px}",
    ".bflv-czt{position:absolute;display:flex;flex-direction:column;gap:12px;pointer-events:none;z-index:4}",
    ".bflv-czt.is-split{align-items:center}",
    ".bflv-czt.is-left{align-items:flex-start}",
    ".bflv-czt.is-right{align-items:flex-end}",
    ".bflv-czh{font-size:11.5px;font-weight:600;color:#fff;background:rgba(0,0,0,.6);padding:6px 12px;border-radius:14px;white-space:nowrap}",
    ".bflv-czt.is-left .bflv-czh,.bflv-czt.is-right .bflv-czh{font-size:12.5px}",
    ".bflv-czr{height:32px;padding:0 14px;border-radius:16px;background:rgba(5,7,15,.88);border:1px solid #2B3A6B;color:#E6EAF5;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer;pointer-events:auto}",
    ".bflv-cz[hidden],.bflv-czt[hidden],.bflv-tdim[hidden],.bflv-tpop[hidden]{display:none}",
    /* NAMED (Dec 10 2026, CT): the coin tip effect (coin-tip-effect.html, the approved reference: its stage, coin, sparks, rings and
       label, copied exactly; the label in the app's own font, as no font is added). A page-only layer over the whole Live screen, above
       the camera, the comments and the bars, below the Tools dim and the sheets; nothing in it can be tapped (pointer-events none), so
       every live control under it still gets its tap. It is never drawn into the stream: the host's composite canvas draws only the
       camera and the photo. BEFORE: none. */
    "#bflv .bflv-fx{position:absolute;inset:0;z-index:19;pointer-events:none;overflow:hidden}",
    "#bflv .bflv-fx *{pointer-events:none}",
    /* NAMED (Dec 11 2026, TP): the same layer over the feed, for a tip sent from a post (postTipFx); above the sheets, never tappable. BEFORE: none */
    ".bflv-fx-post{position:fixed;inset:0;z-index:2147483273;pointer-events:none;overflow:hidden}",
    ".bflv-fx-post *{pointer-events:none}",
    ".bflv-fxs{position:absolute;left:0;right:0;top:calc(50% - 192px);height:360px}",
    ".bflv-fxc{position:absolute;left:50%;top:50%;width:150px;height:150px;margin:-75px 0 0 -75px;opacity:0}",
    ".bflv-fxc img{width:100%;height:100%;display:block}",
    ".bflv-fxp{position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px;border-radius:50%;opacity:0}",
    ".bflv-fxr{position:absolute;left:50%;top:50%;width:150px;height:150px;margin:-75px;border-radius:50%;opacity:0}",
    ".bflv-fxl{position:absolute;left:0;right:0;top:300px;text-align:center;opacity:0}",
    ".bflv-fxl span{display:inline-flex;align-items:center;gap:8px;padding:7px 14px 7px 8px;border-radius:18px;background:rgba(5,7,15,.82);border:1px solid rgba(242,220,154,.45);font-weight:700;font-size:14px;color:#E6EAF5}",
    ".bflv-fxl i{width:24px;height:24px;border-radius:12px;background:linear-gradient(135deg,#f0caa8,#cfa07c);display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:10px;font-weight:800}",
    ".bflv-fxl b{color:#F2DC9A}"
  ].join("\n");
  function addStyle() { if (document.getElementById("bflv-style")) return; var s = document.createElement("style"); s.id = "bflv-style"; s.textContent = CSS; document.head.appendChild(s); }

  var S = { root: null, from: null, now: null, host: null, viewer: null, lock: null };
  function root() {
    if (S.root) return S.root;
    addStyle();
    var r = document.createElement("div"); r.id = "bflv"; r.setAttribute("role", "dialog"); r.setAttribute("aria-modal", "true"); r.setAttribute("aria-label", TEXT.live); r.hidden = true;
    document.body.appendChild(r); S.root = r;
    return r;
  }
  function show(html, mode) {
    var r = root(); closeSheet();
    r.className = mode === "cover" ? "bflv-cover" : "bflv-list";
    r.innerHTML = html; r.hidden = false;
    document.documentElement.classList.add("bflv-open");
    return r;
  }
  function closeAll() {
    cmStop();   // NAMED (Dec 6 2026, MG-A): the event stream closes with the screen
    if (S.viewer) { S.viewer.close(); S.viewer = null; }
    if (S.statusTimer) { clearInterval(S.statusTimer); S.statusTimer = null; }
    closeSheet();
    if (S.root) { S.root.hidden = true; S.root.innerHTML = ""; }
    document.documentElement.classList.remove("bflv-open");
    if (S.from && S.from.focus) S.from.focus();
  }
  function head(title, withGo) {
    return '<div class="bflv-top"><button type="button" class="bflv-ib" data-lv="back" aria-label="' + TEXT.back + '">' + ICON.back + '</button><h2 class="bflv-h">' + esc(title) + '</h2>' +
      (withGo ? '<button type="button" class="bflv-go" data-lv="golive">' + TEXT.goLive + '</button>' : "") + '</div>';
  }

  /* Live now (LVNow, LVEmpty, LVResting) */
  function renderNow(b) {
    S.now = b;
    var rest = b.why_not === "resting";
    var html = head(TEXT.now, !rest);
    var list = (b.streams || []).map(function (s) {
      var started = Date.now() - Date.parse(s.started_at);
      return '<button type="button" class="bflv-row" data-lvwatch="' + esc(s.id) + '">' + avatar(s.host, 44) + '<span style="flex:1;min-width:0;display:block">' +
        '<span style="display:flex;align-items:center;gap:8px"><span class="bflv-name">' + esc(s.host && s.host.name) + '</span><span class="bflv-tag">LIVE</span></span>' +
        (s.title ? '<span class="bflv-title" style="display:block">' + esc(s.title) + '</span>' : "") +
        '<span class="bflv-muted" style="display:block">' + esc(s.watching) + ' watching &middot; started ' + minutesAgo(started) + '</span></span></button>';
    }).join("");
    if (rest) {
      var d = new Date(b.resting_until + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
      html += '<div class="bflv-empty" style="padding:40px 24px"><b style="margin-bottom:8px">' + esc(TEXT.resting(d)) + '</b><div class="bflv-muted">' + TEXT.restingSub + '</div></div>' +
        (list ? '<div class="bflv-scroll">' + list + '</div>' : "");
    } else if (!list) html += '<div class="bflv-empty"><b>' + TEXT.empty + '</b><div class="bflv-muted">' + TEXT.emptySub + '</div></div>';
    else html += '<div class="bflv-scroll">' + list + '</div>';
    show(html, "list");
  }
  function open(btn) {
    S.from = btn || null;
    return call("GET", "/api/live").then(function (r) {
      if (r.status === 404 || (!r.ok && r.status !== 503)) { if (window.BFFeed && window.BFFeed.soon) window.BFFeed.soon("live", btn); return "soon"; }
      if (!r.ok) { show(head(TEXT.now, false) + '<div class="bflv-empty"><b>' + esc(r.body.error || TEXT.loadErr) + '</b></div>', "list"); return "error"; }
      renderNow(r.body);
      return "now";
    }).catch(function () { if (window.BFFeed && window.BFFeed.soon) window.BFFeed.soon("live", btn); return "soon"; });
  }

  /* sheets: Go live (LVGoLive), the old phone (LVOldPhone) */
  function sheet(html) {
    closeSheet();
    var d = document.createElement("div"); d.className = "bflv-dim"; d.setAttribute("data-lv", "sheetclose");
    var s = document.createElement("div"); s.className = "bflv-sheet"; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.innerHTML = '<div class="bflv-grab"></div>' + html;
    document.body.appendChild(d); document.body.appendChild(s); S.sheet = [d, s];
    sheetSwipe(s);   // NAMED (Dec 7 2026, LT): a swipe down closes a sheet with nothing chosen
    return s;
  }
  /* NAMED (Dec 7 2026, LT): a finger (or the mouse) pulled down 70 px or more from the top of a sheet closes it; nothing is chosen. */
  function sheetSwipe(s) {
    var y0 = null;
    function down(y) { y0 = s.scrollTop > 0 ? null : y; }
    function up(y) { var go = y0 !== null && y - y0 >= 70; y0 = null; if (go && S.sheet && S.sheet[1] === s) closeSheet(); }
    s.addEventListener("touchstart", function (e) { if (e.touches.length === 1) down(e.touches[0].clientY); else y0 = null; }, { passive: true });
    s.addEventListener("touchend", function (e) { if (e.changedTouches.length) up(e.changedTouches[0].clientY); });
    s.addEventListener("mousedown", function (e) { down(e.clientY); });
    s.addEventListener("mouseup", function (e) { up(e.clientY); });
  }
  function closeSheet() {
    if (S.host && !S.host.live) { S.host.stopPreview(); S.host = null; }
    if (S.sheet) { S.sheet.forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); }); S.sheet = null; }
  }
  function goLive() {
    var b = S.now || {};
    if (b.why_not && b.why_not !== "resting" && b.why_not !== null) {
      var words = { members_only: "Going live is for members.", banned: "This account can't go live.", test_account: "Test accounts can't go live." }[b.why_not] || TEXT.loadErr;
      var s0 = sheet('<h2 class="bflv-h" style="margin-bottom:8px">' + TEXT.goLive + '</h2><p class="bflv-muted" style="font-size:14px;line-height:1.45;margin:0 0 16px">' + esc(words) + '</p><button type="button" class="bflv-gbtn" style="width:100%" data-lv="sheetclose">' + TEXT.close + '</button>');
      s0.querySelector("button").focus(); return Promise.resolve("refused");
    }
    return canHost().then(function (ok) {
      if (!ok) {
        var s1 = sheet('<h2 class="bflv-h" style="margin-bottom:8px">' + TEXT.goLive + '</h2><p class="bflv-muted" style="font-size:14px;line-height:1.45;margin:0 0 16px">' + TEXT.oldPhone + '</p><button type="button" class="bflv-gbtn" style="width:100%" data-lv="sheetclose">' + TEXT.close + '</button>');
        s1.querySelector("button").focus(); return "old";
      }
      var s = sheet('<h2 class="bflv-h" style="margin-bottom:12px">' + TEXT.goLive + '</h2>' +
        '<div class="bflv-prev"><video id="bflvPrev" muted playsinline autoplay></video><span class="bflv-muted" id="bflvPrevLbl">' + TEXT.preview + '</span><button type="button" class="bflv-gbtn" data-lv="switch">' + TEXT.switchCam + '</button></div>' +
        '<input class="bflv-fld" id="bflvTitle" maxlength="80" placeholder="' + esc(TEXT.titlePh) + '" aria-label="Title">' +
        '<p class="bflv-msg" id="bflvMsg" role="status"></p>' +
        '<div class="bflv-lbl">' + TEXT.who + '</div><div class="bflv-chips" role="group" aria-label="' + TEXT.who + '"><button type="button" class="bflv-chip" data-lvaud="public" aria-pressed="true">' + TEXT.everyone + '</button>' +
        '<button type="button" class="bflv-chip" data-lvaud="followers" aria-pressed="false">' + TEXT.followers + '</button></div>' +
        '<button type="button" class="bflv-pbtn" data-lv="start">' + TEXT.goLive + '</button>');
      S.host = new Host({});
      var v = s.querySelector("#bflvPrev");
      S.host.preview(v, "user").then(function () { var l = document.getElementById("bflvPrevLbl"); if (l) l.hidden = true; })
        .catch(function () { var m = document.getElementById("bflvMsg"); if (m) m.textContent = TEXT.noCamera; });
      return "sheet";
    });
  }
  function startLive() {
    var s = S.sheet && S.sheet[1]; if (!s || !S.host) return;
    var btn = s.querySelector('[data-lv="start"]'), msg = s.querySelector("#bflvMsg");
    if (!S.host.stream) { msg.textContent = TEXT.noCamera; return; }
    var aud = s.querySelector('[data-lvaud][aria-pressed="true"]').getAttribute("data-lvaud");
    btn.disabled = true;
    var h = S.host, title = s.querySelector("#bflvTitle").value;
    h.o.onWatching = function (n) { var e = document.getElementById("bflvEye"); if (e) e.textContent = n; };
    h.o.onEnded = function () { endHost(); };
    h.start(title, aud).then(function (r) {
      if (!r.ok) { btn.disabled = false; msg.textContent = r.body.error || TEXT.loadErr; return; }
      var video = h.video;
      S.sheet[1].querySelector(".bflv-prev").removeChild(video);
      S.host = h; S.sheet.forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); }); S.sheet = null;
      // NAMED (Dec 9 2026, LC): the LIVE pill (LBOptB): LIVE, the running time and the viewer count in one pill, in its own layer above the camera.
      // BEFORE: '<span class="bflv-tag" id="bflvClock">LIVE 0:00</span><span class="bflv-eye">' + ICON.eye + '<span id="bflvEye">0</span></span>'
      var root2 = show('<div class="bflv-stage" id="bflvStage"></div><div class="bflv-bar"><span class="bflv-lpill" id="bflvLpill" role="status" aria-label="' + TEXT.live + '">' +
        '<span class="bflv-ldot" aria-hidden="true"></span><b class="bflv-lword">LIVE</b><span class="bflv-ltime" id="bflvClock">00:00</span><span class="bflv-ldiv" aria-hidden="true"></span>' +
        '<span class="bflv-lview">' + ICON.eyeC + '<span id="bflvEye">0</span></span></span>' +
        '<span style="flex:1"></span><button type="button" class="bflv-end" data-lv="endlive">' + TEXT.endLive + '</button></div>' + cmLayer(true) + '<div class="bflv-keep">' + TEXT.keepOpen + '</div>' + hostTools(), "cover");
      root2.querySelector("#bflvStage").appendChild(video); video.play().catch(function () {});
      // NAMED (Dec 6 2026, MG-B): the composite canvas over the camera; the photo's gestures; the slow note
      var comp = document.createElement("canvas"); comp.id = "bflvComp"; comp.setAttribute("aria-hidden", "true");
      root2.querySelector("#bflvStage").appendChild(comp); h.stageOn(root2.querySelector("#bflvStage"), comp);
      h.o.onSlow = function (on) { var e = document.getElementById("bflvSlow"); if (e) e.hidden = !on; };
      phWire(); camWire();   // NAMED (Dec 7 2026, LT): + the camera zoom's gestures
      cmStart(h.id, true);   // NAMED (Dec 6 2026, MG-A): the live comments over the camera; the host sees every one and can delete, mute and report
      // NAMED (Dec 9 2026, LC): the pill's time, mm:ss then h:mm:ss. BEFORE: c.textContent = "LIVE " + clock((performance.now() - h.p0) / 1000)
      S.clock = setInterval(function () { var c = document.getElementById("bflvClock"); if (c && h.p0) c.textContent = pillClock((performance.now() - h.p0) / 1000); }, 500);
      wake(true);
    }).catch(function () { btn.disabled = false; msg.textContent = TEXT.loadErr; });
  }
  function wake(on) {
    if (on && navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request("screen").then(function (l) { S.lock = l; }).catch(function () { /* not given */ });
    if (!on && S.lock) { S.lock.release().catch(function () {}); S.lock = null; }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible" || !S.host || !S.host.live) return;
    wake(true); S.host.resume();
  });
  /* The host's end card (LVEndHost) */
  function endHost() {
    var h = S.host; if (!h || h.ending) return; h.ending = true;
    clearInterval(S.clock); wake(false); cmStop();   // NAMED (Dec 6 2026, MG-A): the event stream closes
    h.end().then(function (r) {
      var b = r && r.ok ? r.body : { length_s: Math.round((performance.now() - h.p0) / 1000), peak_viewers: 0 };
      var peak = b.peak_viewers || 0;
      var file = h.replay();
      S.replay = file;
      var note = h.saved.cut ? TEXT.savedPart : h.saved.full || (h.keep && h.keep.full) ? TEXT.saveFull : "";
      show(head(TEXT.live, false) + '<div class="bflv-endwrap"><div class="bflv-card"><h2 class="bflv-h">' + TEXT.endedHost + '</h2><div class="bflv-muted" style="font-size:14px">' +
        lengthWords(b.length_s) + ' &middot; ' + peak + (peak === 1 ? " person" : " people") + ' at the most</div></div>' +
        (file ? '<button type="button" class="bflv-pbtn" data-lv="save">' + TEXT.save + '</button><div class="bflv-note">' + TEXT.saveNote + (note ? " " + note : "") + '</div>' : '<div class="bflv-note">' + TEXT.saveNote + '</div>') +
        '<button type="button" class="bflv-gbtn" data-lv="done">' + TEXT.done + '</button></div>', "list");
    });
  }
  /* Save to my phone: the share sheet with the file, or a download; never an upload. */
  function saveReplay() {
    var f = S.replay; if (!f) return "none";
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: f.name }).catch(function () { /* closed */ }); return "share"; }
    var a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name || "BizForce-live.mp4";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 60000);
    return "download";
  }
  function done() {
    if (S.host && S.host.keep) S.host.keep.remove();
    S.host = null; S.replay = null;
    return open(S.from);
  }

  /* ══ NAMED (Dec 6 2026, MG-A): live comments and tips (the backend's lib/liveRoom.js; migration 217) ══
     The event stream is read with fetch (an EventSource cannot send the sign-in header). When it closes (about every 14 minutes,
     or the connection drops) it opens again with ?last_event_id= so nothing is missed; past 500 streams on a live the server says
     "poll" and the page reads the comments every 3 seconds. Before migration 217 the server answers 503: no comment box, no Tip. */
  function Room(id, on) { this.id = id; this.on = on; this.last = 0; this.closed = false; this.tries = 0; this.stats = { opened: 0, resumed: 0, batches: 0, events: 0, polls: 0 }; }
  Room.prototype.open = function () {
    var self = this; if (this.closed) return;
    var ctl = window.AbortController ? new AbortController() : null; this.ctl = ctl;
    this.stats.opened++;
    fetch(api() + "/api/live/" + encodeURIComponent(this.id) + "/events" + (this.last ? "?last_event_id=" + this.last : ""),
      { headers: { "Authorization": "Bearer " + token(), "Accept": "text/event-stream" }, signal: ctl ? ctl.signal : undefined, cache: "no-store" }).then(function (r) {
      if (!r.ok) {
        return r.json().catch(function () { return {}; }).then(function (b) {
          if (r.status === 429 && b.reason === "poll") return self.poll(b.poll_ms || 3000);
          if (r.status === 503) return self.on("notready", b);
          if (r.status === 410) return self.on("ended", b);
          if (r.status === 404) return self.on("gone", b);
          self.again();
        });
      }
      self.tries = 0; self.buf = "";
      if (!r.body || !r.body.getReader) return r.text().then(function (t) { self.feed(t + "\n\n"); self.again(); });
      var rd = r.body.getReader(), dec = new TextDecoder();
      function pump() { return rd.read().then(function (x) { if (x.done) { self.again(); return; } self.feed(dec.decode(x.value, { stream: true })); return pump(); }); }
      return pump();
    }).catch(function () { self.again(); });
  };
  Room.prototype.feed = function (text) {
    this.buf = (this.buf || "") + text.replace(/\r\n/g, "\n");
    var i;
    while ((i = this.buf.indexOf("\n\n")) !== -1) {
      var block = this.buf.slice(0, i), ev = "message", data = "", id = null;
      this.buf = this.buf.slice(i + 2);
      block.split("\n").forEach(function (line) {
        if (!line || line.charAt(0) === ":") return;
        var c = line.indexOf(":"), k = c === -1 ? line : line.slice(0, c), v = c === -1 ? "" : line.slice(c + 1).replace(/^ /, "");
        if (k === "event") ev = v; else if (k === "data") data += (data ? "\n" : "") + v; else if (k === "id") id = v;
      });
      if (id !== null && Number(id) > 0) this.last = Number(id);
      var obj = null; try { obj = data ? JSON.parse(data) : null; } catch (e) { obj = null; }
      if (!obj) continue;
      if (ev === "hello") { if (obj.resumed) this.stats.resumed++; this.on("hello", obj); }
      else if (ev === "batch") { this.stats.batches++; for (var j = 0; j < obj.length; j++) { this.stats.events++; this.on(obj[j].type, obj[j].data, obj[j].id); } }
    }
  };
  Room.prototype.again = function () {
    var self = this; if (this.closed || this.polling) return;
    var ms = this.tries === 0 ? 200 : Math.min(10000, 500 * Math.pow(2, this.tries)); this.tries++;
    clearTimeout(this.t); this.t = setTimeout(function () { self.open(); }, ms);
  };
  Room.prototype.poll = function (every) {
    var self = this; this.polling = true;
    function go() {
      if (self.closed) return;
      self.stats.polls++;
      var backlog = !self.last;   // NAMED (Dec 10 2026, CT): with no ?after= the server sends the last comments back: never a tip effect
      call("GET", "/api/live/" + encodeURIComponent(self.id) + "/comments" + (self.last ? "?after=" + self.last : "")).then(function (r) {
        if (self.closed) return;
        if (r.ok) {
          if (!self.helloed && r.body.flags) { self.helloed = true; self.on("hello", Object.assign({ comments: [] }, r.body.flags)); }
          (r.body.events || []).forEach(function (e) { self.on(e.type, e.data, e.id, backlog); });   // NAMED (Dec 10 2026, CT): + backlog
          if (r.body.last_id) self.last = r.body.last_id;
          if (r.body.product !== undefined) self.on("product", { product: r.body.product });   // NAMED (Dec 6 2026, MG-B)
          if (r.body.ended) { self.on("ended", r.body); return; }
        }
        self.t = setTimeout(go, (r.ok && r.body.poll_ms) || every);
      }).catch(function () { self.t = setTimeout(go, every); });
    }
    go();
  };
  Room.prototype.cut = function () { if (this.ctl) { try { this.ctl.abort(); } catch (e) { /* closed */ } } };   // a dropped connection: it opens again
  Room.prototype.close = function () { this.closed = true; clearTimeout(this.t); this.cut(); };

  function cmLayer(host) {
    // NAMED (Dec 9 2026, LC): the host can chat (LCHost, LCReply): a refused line, "Replying to <name>" with x, and the "Say something..." box with
    // Send. BEFORE: (host ? "" : '<p class="bflv-refused" id="bflvRefused" role="status" hidden></p>')
    return '<div class="bflv-cmts' + (host ? " is-host" : "") + '" id="bflvCmts" aria-live="polite"></div>' + (host ? hostSay() : '<p class="bflv-refused" id="bflvRefused" role="status" hidden></p>');
  }
  function hostSay() {
    return '<p class="bflv-refused is-host" id="bflvRefused" role="status" hidden></p>' +
      '<p class="bflv-reply" id="bflvReply" hidden><span id="bflvReplyTo"></span><button type="button" class="bflv-rx" data-lv="replyx" aria-label="' + TEXT.cancelReply + '">x</button></p>' +
      '<div class="bflv-cbar is-host" id="bflvCbar" hidden><span class="bflv-cwrap"><span class="bflv-cmir" id="bflvCmir" aria-hidden="true"></span>' +
      // NAMED (Dec 10 2026, LCB FIX 2): a textarea (it wraps) with the mirror behind it. BEFORE: <input class="bflv-cbox" id="bflvCbox" type="text" ...>
      '<textarea class="bflv-cbox" id="bflvCbox" rows="1" maxlength="150" enterkeyhint="send" autocomplete="off" placeholder="' + esc(TEXT.say) + '" aria-label="' + esc(TEXT.say) + '" hidden></textarea></span>' +
      '<button type="button" class="bflv-send" data-lv="send" hidden>' + TEXT.send + '</button></div>';
  }
  function cmStart(id, host) {
    cmStop();
    S.prod = null; S.prodKey = null;   // NAMED (Dec 6 2026, MG-B)
    var C = S.cm = { id: id, host: host, me: null, ready: false, flags: null, hidden: {}, byId: {}, got: [], sent: [], typing: false, refused: "" };
    C.room = new Room(id, cmOn); C.room.open();
    giftsJs().catch(function () { /* NAMED (Dec 12 2026, LG): loads with the Live screen; a gift tries again */ });
    var box = document.getElementById("bflvCbox");
    if (box) {
      box.addEventListener("focus", function () { cmTyping(true); });
      box.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== box) cmTyping(false); }, 150); });
      box.addEventListener("input", function () { if (C.refused) cmRefused(""); });
      box.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); cmSend(); } });
      var send = S.root.querySelector('[data-lv="send"]');
      if (send) send.addEventListener("pointerdown", function (e) { e.preventDefault(); });   // the keyboard stays up
      // NAMED (Dec 9 2026, LC): x keeps the keyboard up too; for the host, a tap anywhere outside the box closes the keyboard (Tools comes back)
      var rx = S.root.querySelector('[data-lv="replyx"]');
      if (rx) rx.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      if (host) S.root.addEventListener("pointerdown", function (e) { if (C.typing && S.cm === C && !(e.target.closest && e.target.closest("#bflvCbar,#bflvReply"))) box.blur(); }, true);
      // NAMED (Dec 10 2026, LCB FIX 2): the host's textarea: it grows and its mirror follows each letter and scroll; pasted text comes in plain
      // (Enter still sends, by the keydown above)
      if (box.tagName === "TEXTAREA") { box.addEventListener("input", cmLayout); box.addEventListener("scroll", cmMirror); box.addEventListener("paste", cmPaste); }
    }
    return C;
  }
  // NAMED (Dec 12 2026, LG): + the gifts stop and leave the page with the screen. BEFORE: the same without the BFGifts line
  function cmStop() { if (S.cm) { S.cm.room.close(); S.cm = null; } fxStop(); if (window.BFGifts) window.BFGifts.stop(); }   // NAMED (Dec 10 2026, CT): + fxStop(), the coin effects end with the screen
  /* NAMED (Dec 12 2026, LG): Live USD gifts. scripts/bf-gifts.js loads when a Live screen opens (as bf-checkout.js does, never in the shell's
     precache). A gift that arrives while watching plays for the host and every viewer (BFGifts.receive: its pin, its effect, its sound)
     and adds a gold line "<name> sent <gift>" to the comments, once per gift; the comments a stream sends back when it opens never play,
     nor a gift from someone this viewer hid. The sound's AudioContext starts on the first tap on a Live screen; no file loads until a gift
     plays. BEFORE: none. */
  var GA = { ctx: null };
  function giftAudio() {
    if (!S.cm || (GA.ctx && GA.ctx.state === "running")) return;
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!GA.ctx) GA.ctx = new A(); if (GA.ctx.state === "suspended") GA.ctx.resume(); } catch (e) { /* no audio */ }
  }
  ["pointerdown", "touchend", "keydown"].forEach(function (t) { document.addEventListener(t, giftAudio, true); });
  function giftsJs() {
    if (window.BFGifts) return Promise.resolve(window.BFGifts);
    if (!S.giftsP) S.giftsP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-gifts.js"; s.onload = function () { ok(window.BFGifts); }; s.onerror = function () { S.giftsP = null; no(new Error("bf-gifts")); }; document.head.appendChild(s); });
    return S.giftsP;
  }
  function giftCtx() {
    return { root: S.root, audio: function () { return GA.ctx; },
      canSound: function () { var C = S.cm; return !!C && (C.host || !!(S.video && S.video.muted === false)); } };
  }
  function giftOn(d, id, backlog) {
    var C = S.cm; if (!C || !d || backlog) return false;
    if (!C.host && d.user && C.hidden[d.user.id] && d.user.id !== C.me) return false;
    var key = String(d.id || "e:" + id); C.gifts = C.gifts || {};
    if (C.gifts[key]) return false;
    C.gifts[key] = 1;
    cmAdd({ kind: "gift", user: d.user, text: TEXT.giftSent(d.name), at: d.at });
    giftsJs().then(function (B) { if (S.cm === C) B.receive(d, id, giftCtx()); }).catch(function () { /* the gold line stays */ });
    return true;
  }
  function cmGifts(btn) {
    var st = S.watching, C = S.cm; if (!st || !C || C.host || st.mine) return Promise.resolve(null);
    return giftsJs().then(function (B) { return B.picker({ liveId: st.id, host: (st.host && (st.host.username || st.host.name)) || "host", from: btn }); }).catch(function () { return null; });
  }
  function cmOn(type, d, id, backlog) {
    var C = S.cm; if (!C) return;
    // NAMED (Dec 10 2026, CT): a tip that arrives while watching plays the coin effect (fxTip); the comments the first poll sends back
    // (backlog) never do, nor a tip from someone this viewer hid. BEFORE: function cmOn(type, d, id), and a tip only went to cmAdd.
    if (type === "tip" && !backlog && d && !(!C.host && d.user && C.hidden[d.user.id] && d.user.id !== C.me)) fxTip(d, id);
    if (type === "hello") {
      C.flags = d; C.ready = true; C.me = d.you || C.me; C.muted = !!d.muted;
      // NAMED (Dec 6 2026, MG-B): the pinned product for late joiners; a host whose pin the server no longer holds (it restarted) pins it again
      if (d.product !== undefined) prodShow(d.product);
      if (C.host && !d.product && S.host && S.host.pinned) pinSet(S.host.pinned.id);
      if (!d.resumed) { var box = document.getElementById("bflvCmts"); if (box) box.innerHTML = ""; C.byId = {}; (d.comments || []).forEach(function (e) { cmAdd(e.data, e.id); }); }
      cmBar(); return;
    }
    if (type === "product") { prodShow(d && d.product); return; }   // NAMED (Dec 6 2026, MG-B): pin and unpin, to everyone at once
    if (type === "gift") { giftOn(d, id, backlog); return; }   // NAMED (Dec 12 2026, LG): a gift (giftOn). BEFORE: none
    if (type === "comment" || type === "tip") { cmAdd(d, id); return; }
    if (type === "deleted") { cmRemove(function (x) { return x.cid === d.cid; }); return; }
    if (type === "muted") { C.muted = true; return; }
    if (type === "watching") { var e = document.getElementById("bflvEye"); if (e) e.textContent = d.watching; return; }
    if (type === "notready") { C.ready = false; cmBar(); return; }
    if (type === "ended") { C.ended = true; if (!C.host && S.checkNow) S.checkNow(); }
  }
  /* NAMED (Dec 9 2026, LC): an @name at the start of the host's message, in cyan (LCSent, LCViewer). The longest name of someone in this live's
     comments that the text starts with; otherwise the first word. */
  function atText(t) {
    t = String(t == null ? "" : t);
    if (t.charAt(0) !== "@") return esc(t);
    var C = S.cm, names = [], n = 0;
    if (C) Object.keys(C.byId).forEach(function (k) { var x = C.byId[k]; if (x && x.user && x.user.name) names.push(String(x.user.name)); });
    names.sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < names.length; i++) { var a = "@" + names[i]; if (t.indexOf(a) === 0 && (t.length === a.length || /\s/.test(t.charAt(a.length)))) { n = a.length; break; } }
    if (!n) { var m = /^@\S+/.exec(t); n = m ? m[0].length : 0; }
    return n > 1 ? '<span class="bflv-at">' + esc(t.slice(0, n)) + '</span>' + esc(t.slice(n)) : esc(t);
  }
  function cmAdd(d, id) {
    var C = S.cm, box = document.getElementById("bflvCmts"); if (!C || !box || !d) return;
    if (!C.host && d.user && C.hidden[d.user.id] && d.user.id !== C.me) return;
    if (d.cid && C.byId[d.cid]) return;
    if (d.cid) C.byId[d.cid] = d;
    C.got.push({ id: id, cid: d.cid, kind: d.kind, from: d.user && d.user.id, at: Date.parse(d.at), got: Date.now() }); if (C.got.length > 1000) C.got.shift();
    // NAMED (Dec 12 2026, LG): a gift's line is gold too. BEFORE: (d.kind === "tip" ? " is-gold" : "")
    var b = document.createElement("button"); b.type = "button"; b.className = "bflv-c" + (d.kind === "tip" || d.kind === "gift" ? " is-gold" : ""); b.setAttribute("data-lvc", d.cid || "");
    b.innerHTML = "<b>" + esc(d.user && d.user.name) + "</b>&nbsp; " + esc(d.text); b._d = d;
    // NAMED (Dec 9 2026, LC): the host's messages (LCSent, LCViewer), for the host and every viewer: a navy bubble, a cyan Host tag before the name,
    // the name in cyan, an @name at the start in cyan. Only the server's mark counts (d.host, set when the commenter is the live's host).
    if (d.host === true && d.kind !== "tip") { b.classList.add("is-host"); b.innerHTML = '<span class="bflv-htag">' + TEXT.hostTag + '</span><b>' + esc(d.user && d.user.name) + '</b>&nbsp; ' + atText(d.text); }
    box.appendChild(b);
    while (box.children.length > 30) box.removeChild(box.firstChild);
  }
  function cmRemove(test) {
    var box = document.getElementById("bflvCmts"); if (!box) return;
    Array.prototype.slice.call(box.children).forEach(function (el) { if (el._d && test(el._d)) box.removeChild(el); });
  }

  /* ══ NAMED (Dec 10 2026, CT): THE COIN TIP EFFECT ══
     When a BFC tip arrives in a live (the "tip" event every stream gets), the host and every viewer see the approved effect over the
     video for 2.6 s with its label "<name> sent <amount> BFC": A "spin" (materialize, spin, dissolve) with sound A Sparkle, B "trip"
     (psychedelic vibration) with B Warp, C "drop" (drop, bounce, burst) with C Bloom. Which one, and every spark's place, comes from the
     tip's own id (its comment id, or its event id, the same for everyone), never from Math.random, so everyone sees the same effect.
     Only tips that arrive while watching: the comments a stream or the first poll sends back when it opens never play. Tips in a row
     play one after another; at most 5 wait (the one playing counts); any beyond add "+N more" to the last label. The sound plays only
     once the page may play audio (scripts/bf-coin-sound.js: after the person's first tap) and never while a viewer has the live muted
     (the video's own mute: "Tap for sound" not yet tapped); the host hears it. prefers-reduced-motion: the coin only fades in and out
     with the label (no spin, shake, rings or sparks). The timings, keyframes, sparks and colours are coin-tip-effect.html's. BEFORE: none. */
  var FX_T = 2600, FX_MAX = 5, FX_GAP = 150, FX_KINDS = ["spin", "trip", "drop"], FX_SOUND = { spin: "sparkle", trip: "warp", drop: "bloom" };
  var FX_GOLD = ["#F7DD8A", "#D4AF37", "#FFF3C4", "#B8860B"], FX_CY = ["#22D3EE", "#7DE8F8"];
  function fxHash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function fxRand(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function fxKey(d, id) { return d && d.cid ? "c:" + d.cid : "e:" + id; }
  function fxPick(key) { return FX_KINDS[fxHash(key) % 3]; }
  function fxCoin(n) {
    var b = "/images/bizcash/coin-";
    return '<img src="' + b + n + '.png" srcset="' + b + n + ".png 1x, " + b + (2 * n) + ".png 2x, " + b + (3 * n) + '.png 3x" width="' + n + '" height="' + n + '" alt="" draggable="false" decoding="async">';
  }
  function fxInitials(name) {
    var w = String(name || "?").replace(/^@/, "").trim().split(/\s+/).filter(Boolean);
    return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase();
  }
  function fxReduced() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function fxState() { return S.fx || (S.fx = { q: [], playing: null, played: [], seen: {}, sounds: [], t: null }); }
  function fxLabel(it) {
    return '<span><i>' + esc(fxInitials(it.name)) + '</i>' + esc(it.name) + ' sent <b>' + esc(Number(it.amount).toLocaleString("en-US")) + ' BFC</b>' +
      (it.more ? ' <b class="bflv-fxmore">+' + it.more + ' more</b>' : "") + '</span>';
  }
  /* a tip from the event stream: queued when it is new to this screen */
  function fxTip(d, id) {
    var F = fxState(), key = fxKey(d, id);
    if (!d || F.seen[key]) return false;
    F.seen[key] = 1;
    var it = { key: key, fx: fxPick(key), name: (d.user && d.user.name) || "A member", amount: Number(d.amount) || 0, more: 0, got: Date.now() };
    var waiting = F.q.length + (F.playing ? 1 : 0);
    if (waiting >= FX_MAX) {
      var last = F.q.length ? F.q[F.q.length - 1] : F.playing; last.more++;
      if (last === F.playing && F.labelEl) F.labelEl.innerHTML = fxLabel(last);
      return false;
    }
    F.q.push(it);
    if (!F.playing) fxNext();
    return true;
  }
  function fxNext() {
    var F = fxState(); F.playing = null; F.labelEl = null;
    var it = F.q.shift(); if (!it) return;
    var r = S.root; if (!r || r.hidden) { F.q = []; return; }
    F.playing = it;
    var layer = r.querySelector(".bflv-fx");
    if (!layer) { layer = document.createElement("div"); layer.className = "bflv-fx"; layer.setAttribute("aria-hidden", "true"); r.appendChild(layer); }
    layer.innerHTML = '<div class="bflv-fxs"></div>';
    var st = layer.firstChild, reduced = fxReduced();
    it.anims = fxBuild(st, it, reduced); it.reduced = reduced; it.at = Date.now();
    F.labelEl = st.querySelector(".bflv-fxl");
    it.sound = fxSound(it);
    F.played.push({ key: it.key, fx: it.fx, reduced: reduced, sound: it.sound, at: it.at, name: it.name, amount: it.amount });
    if (F.played.length > 50) F.played.shift();
    clearTimeout(F.t);
    F.t = setTimeout(function () { if (S.fx !== F) return; if (layer.parentNode) layer.innerHTML = ""; fxNext(); }, FX_T + FX_GAP);
  }
  /* the sound: the host hears it; a viewer only when the live is not muted; both only once the page may play audio */
  function fxSound(it) {
    var C = S.cm, snd = window.BFCoinSound;
    if (!snd || !C) return null;
    if (!C.host && !(S.video && S.video.muted === false)) return null;
    return snd.play(FX_SOUND[it.fx], "live-tip") ? FX_SOUND[it.fx] : null;
  }
  /* NAMED (Dec 11 2026, TP, board TPSent): a tip the member just sent from a post (bf-feed.js tipSheet) plays THIS effect and its sound:
     fxPick, fxBuild and FX_SOUND as on Live (never a second copy), in a page layer over the feed that is removed when it ends. The sound
     follows bf-coin-sound.js's own rules (never before the first tap). BEFORE: none. */
  function postTipFx(info) {
    if (!document.body) return null;
    addStyle();
    var key = String((info && info.key) || ("post:" + Date.now()));
    var it = { key: key, fx: fxPick(key), name: (info && info.name) || "You", amount: Number(info && info.amount) || 0, more: 0, got: Date.now() };
    var layer = document.createElement("div"); layer.className = "bflv-fx-post"; layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = '<div class="bflv-fxs"></div>'; document.body.appendChild(layer);
    var reduced = fxReduced();
    it.anims = fxBuild(layer.firstChild, it, reduced); it.reduced = reduced; it.at = Date.now();
    // NAMED (Dec 11 2026, TPB, Fix B): no label on a post tip (the Sent note already says it): fxBuild's label and its animation are taken
    // away here, so Live's own tips keep theirs exactly. BEFORE the label "You sent N BFC" showed under the Sent note
    var lab = layer.querySelector(".bflv-fxl");
    if (lab) { it.anims = (it.anims || []).filter(function (a) { var mine = !!(a && a.effect && a.effect.target === lab); if (mine) a.cancel(); return !mine; }); lab.parentNode.removeChild(lab); }
    var snd = window.BFCoinSound;
    it.sound = snd && snd.play(FX_SOUND[it.fx], "post-tip") ? FX_SOUND[it.fx] : null;
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, FX_T + FX_GAP);
    return it;
  }
  function fxStop() { var F = S.fx; if (F) { clearTimeout(F.t); F.q = []; F.playing = null; } S.fx = null; }
  /* coin-tip-effect.html's build(fx), with its Math.random replaced by the tip's own seeded numbers */
  function fxBuild(st, it, reduced) {
    var A = [], T = FX_T, fx = it.fx, rnd = fxRand(fxHash(it.key) ^ 0x9E3779B9), N = 26;
    function el(cls, html) { var d = document.createElement("div"); d.className = cls; if (html) d.innerHTML = html; st.appendChild(d); return d; }
    function anim(e, k, o) { if (typeof e.animate !== "function") return null; var a = e.animate(k, o); A.push(a); return a; }
    var lab = el("bflv-fxl", fxLabel(it));
    anim(lab, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none", offset: .15 }, { opacity: 1, offset: .85 }, { opacity: 0, transform: "translateY(-6px)" }], { duration: T, fill: "both" });
    if (reduced) {
      var rc = el("bflv-fxc", fxCoin(150));
      anim(rc, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: T, fill: "both" });
      return A;
    }
    if (fx === "spin" || fx === "trip") {
      for (var i = 0; i < N; i++) {
        var p = el("bflv-fxp"), a = i / N * 6.283, r = 150 + rnd() * 40, set = i % 3 ? FX_GOLD : FX_CY, col = set[i % 4 % set.length];
        p.style.background = col; p.style.boxShadow = "0 0 8px " + col;
        var x = Math.cos(a) * r, y = Math.sin(a) * r, x2 = Math.cos(a + .4) * (r + 60), y2 = Math.sin(a + .4) * (r + 60);
        anim(p, [{ opacity: 0, transform: "translate(" + x + "px," + y + "px) scale(.6)" }, { opacity: 1, offset: .08 }, { opacity: .9, transform: "translate(0,0) scale(.3)", offset: .2 },
          { opacity: 0, transform: "translate(0,0) scale(.1)", offset: .24 }, { opacity: 0, transform: "translate(0,0)", offset: .76 }, { opacity: 1, transform: "translate(0,0) scale(1)", offset: .8 },
          { opacity: 0, transform: "translate(" + x2 + "px," + y2 + "px) scale(.4)" }], { duration: T, fill: "both", easing: "ease-out" });
      }
    }
    if (fx === "spin") {
      var ring = el("bflv-fxr"); ring.style.boxShadow = "0 0 0 2px rgba(34,211,238,.8),0 0 30px rgba(34,211,238,.6)";
      anim(ring, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 0, offset: .2 }, { opacity: .9, transform: "scale(1)", offset: .26 }, { opacity: 0, transform: "scale(1.9)", offset: .5 }, { opacity: 0 }], { duration: T, fill: "both" });
      var c = el("bflv-fxc", fxCoin(150));
      anim(c, [{ opacity: 0, transform: "perspective(600px) scale(.2)", filter: "blur(14px)" }, { opacity: 0, offset: .12 }, { opacity: 1, transform: "perspective(600px) scale(1.15)", filter: "blur(0)", offset: .24 },
        { opacity: 1, transform: "perspective(600px) rotateY(0deg) scale(1.05)", offset: .28 }, { opacity: 1, transform: "perspective(600px) rotateY(1080deg) scale(1)", offset: .72 },
        { opacity: 1, transform: "perspective(600px) rotateY(1080deg) scale(1.08)", filter: "blur(0) brightness(1.15)", offset: .76 }, { opacity: 0, transform: "perspective(600px) rotateY(1080deg) scale(1.4)", filter: "blur(10px) brightness(1.6)" }],
        { duration: T, fill: "both", easing: "ease-in-out" });
    }
    if (fx === "trip") {
      var cols = ["rgba(34,211,238,.9)", "rgba(168,85,247,.85)", "rgba(242,220,154,.9)"];
      for (var k = 0; k < 5; k++) {
        var rg = el("bflv-fxr"); rg.style.boxShadow = "0 0 0 2px " + cols[k % 3] + ",0 0 22px " + cols[k % 3];
        anim(rg, [{ opacity: 0, transform: "scale(.7)" }, { opacity: .9, transform: "scale(1)", offset: .15 }, { opacity: 0, transform: "scale(2.3)" }], { duration: 900, delay: 450 + k * 260, fill: "both", easing: "ease-out" });
      }
      [["hue-rotate(150deg) saturate(2)", -1], ["hue-rotate(270deg) saturate(2.4)", 1]].forEach(function (gh) {
        var g = el("bflv-fxc", fxCoin(150)); g.style.mixBlendMode = "screen"; g.style.filter = gh[0];
        var s = gh[1], gk = [{ opacity: 0, transform: "scale(0)" }, { opacity: 0, offset: .16 }];
        for (var j = 0; j <= 12; j++) gk.push({ opacity: .55, transform: "translate(" + (s * (4 + 3 * Math.sin(j))) + "px," + (s * (2 * Math.cos(j * 1.7))) + "px) scale(" + (1 + .04 * Math.sin(j * 2)) + ")", offset: .2 + .5 * j / 12 });
        gk.push({ opacity: 0, transform: "scale(.2)", offset: .82 }); gk.push({ opacity: 0 });
        anim(g, gk, { duration: T, fill: "both" });
      });
      var tc = el("bflv-fxc", fxCoin(150)), ks = [{ opacity: 0, transform: "scale(0) rotate(-30deg)" }, { opacity: 1, transform: "scale(1.25) rotate(8deg)", offset: .14 }, { opacity: 1, transform: "scale(.95) rotate(-4deg)", offset: .2 }];
      for (var jj = 0; jj <= 24; jj++) ks.push({ opacity: 1, transform: "translate(" + ((rnd() - .5) * 7) + "px," + ((rnd() - .5) * 7) + "px) rotate(" + ((rnd() - .5) * 9) + "deg) scale(" + (1 + .05 * Math.sin(jj)) + ")",
        filter: "hue-rotate(" + (Math.sin(jj * .7) * 25) + "deg) saturate(" + (1.2 + .4 * Math.sin(jj)) + ")", offset: .2 + .5 * jj / 24 });
      ks.push({ opacity: 1, transform: "scale(1.1)", filter: "brightness(1.7) blur(2px)", offset: .76 }); ks.push({ opacity: 0, transform: "scale(.05)", filter: "brightness(3) blur(6px)" });
      anim(tc, ks, { duration: T, fill: "both" });
    }
    if (fx === "drop") {
      var dc = el("bflv-fxc", fxCoin(150));
      anim(dc, [{ opacity: 1, transform: "translateY(-420px) perspective(600px) rotateY(0)" }, { transform: "translateY(0) perspective(600px) rotateY(0)", offset: .22, easing: "ease-out" }, { transform: "translateY(-60px) perspective(600px) rotateY(180deg)", offset: .32, easing: "ease-in" },
        { transform: "translateY(0) perspective(600px) rotateY(360deg)", offset: .42, easing: "ease-out" }, { transform: "translateY(-14px) perspective(600px) rotateY(360deg)", offset: .48 }, { opacity: 1, transform: "translateY(0) perspective(600px) rotateY(360deg) scale(1)", offset: .72 },
        { opacity: 1, transform: "scale(1.15)", filter: "brightness(1.4)", offset: .76 }, { opacity: 0, transform: "scale(1.6)", filter: "brightness(2) blur(8px)" }], { duration: T, fill: "both" });
      for (var m = 0; m < 14; m++) {
        var mc = el("bflv-fxc", fxCoin(34)); mc.style.width = mc.style.height = "34px"; mc.style.margin = "-17px";
        var ang = -Math.PI / 2 + (rnd() - .5) * 2.4, dist = 130 + rnd() * 120;
        anim(mc, [{ opacity: 0, transform: "translate(0,0) scale(.3)" }, { opacity: 0, offset: .74 }, { opacity: 1, transform: "translate(0,0) scale(1)", offset: .77 },
          { opacity: 1, transform: "translate(" + (Math.cos(ang) * dist) + "px," + (Math.sin(ang) * dist) + "px) rotate(" + (rnd() * 540) + "deg)", offset: .9 },
          { opacity: 0, transform: "translate(" + (Math.cos(ang) * dist * 1.1) + "px," + (Math.sin(ang) * dist + 120) + "px) rotate(" + (rnd() * 720) + "deg) scale(.7)" }], { duration: T, fill: "both", easing: "ease-out" });
      }
    }
    return A;
  }
  /* The comment box and Tip: shown once the stream says hello (so never before migration 217); Tip only where CF1's rules allow it. */
  function cmBar() {
    var C = S.cm, r = S.root; if (!C || !r) return;
    var box = r.querySelector("#bflvCbox"), tip = r.querySelector('[data-lv="tip"]');
    // NAMED (Dec 9 2026, LC STEP 7): the box's hidden is set once, for the host and a viewer alike. BEFORE it was set twice for the host,
    // hidden and then shown again, and hiding the focused box takes the focus away (Chrome), so the host's tap on "Say something..." never
    // opened the keyboard. BEFORE: if (box) box.hidden = !(C.ready && !C.host); and, for the host, if (box) box.hidden = !C.ready; below.
    if (box) box.hidden = !C.ready;
    // NAMED (Dec 9 2026, LC): the host's "Say something..." box (LCHost), shown once the stream says hello, as a viewer's is
    if (C.host) { var hb = r.querySelector("#bflvCbar"); if (hb) hb.hidden = !C.ready; }
    if (tip) tip.hidden = !(C.ready && C.flags && C.flags.can_tip === true) || C.typing;
  }
  function cmTyping(on) {
    var C = S.cm, r = S.root; if (!C || !r) return;
    C.typing = on;
    var bar = r.querySelector("#bflvCbar"); if (!bar) return;
    bar.classList.toggle("is-typing", on);
    r.querySelector('[data-lv="send"]').hidden = !on;
    // NAMED (Dec 9 2026, LC): the host typing (LCType): Tools and its pop-up hide, the box widens with a cyan edge and Send, "Replying to"
    // shows above it while a reply is open, the pinned card steps aside; tapping outside closes the keyboard and Tools comes back
    if (C.host) {
      r.classList.toggle("is-typing", on); if (on) toolsClose();
      var rp = r.querySelector("#bflvReply"); if (rp) rp.hidden = !(on && C.reply);
      var hpc = r.querySelector("#bflvProd"); if (hpc) hpc.classList.toggle("is-off", on);
      cmBar(); cmLayout(); return;
    }
    r.querySelector('[data-lv="share"]').hidden = on;
    var pc = r.querySelector("#bflvProd"); if (pc) pc.classList.toggle("is-off", on);   // NAMED (Dec 6 2026, MG-B): the product card hides while typing
    cmBar(); cmLayout();
  }
  /* NAMED (Dec 10 2026, LCB FIX 2): the host's box. cmMirror writes the box's text into the mirror behind it, a leading @name (the reply's
     name, or any @word) in a cyan span. cmGrow measures the text in the mirror (the box's own font) and sets one line (42 px, the text in the
     middle) or, while typing, two lines (40 px; past two it scrolls); the closed box is always one line. cmPaste puts pasted text in plain, on
     one line, cut to the 150 limit, keeping the browser's own undo where it can. */
  function cmMirror() {
    var C = S.cm, r = S.root, box = r && r.querySelector("#bflvCbox"), mir = r && r.querySelector("#bflvCmir"); if (!C || !box || !mir) return;
    var v = box.value, at = "", m;
    if (C.reply && v.indexOf(C.reply.at.trim()) === 0) at = C.reply.at.trim();
    else if ((m = /^@[^\s@]+/.exec(v))) at = m[0];
    mir.textContent = "";
    if (at) { var sp = document.createElement("span"); sp.className = "bflv-at"; sp.textContent = at; mir.appendChild(sp); }
    mir.appendChild(document.createTextNode(v.slice(at.length)));
    mir.scrollTop = box.scrollTop;
  }
  function cmGrow() {
    var C = S.cm, r = S.root, box = r && r.querySelector("#bflvCbox"), mir = r && r.querySelector("#bflvCmir"), bar = r && r.querySelector("#bflvCbar");
    if (!C || !box || !mir || !bar || box.tagName !== "TEXTAREA") return;
    cmMirror();
    var cs = window.getComputedStyle(box);
    ["fontSize", "fontFamily", "fontWeight", "fontStyle", "letterSpacing", "wordSpacing"].forEach(function (k) { if (cs[k]) mir.style[k] = cs[k]; });
    mir.style.height = "auto"; mir.style.paddingTop = mir.style.paddingBottom = "0px";
    var two = !!C.typing && mir.offsetHeight > 30, h = two ? 40 : 42, pad = two ? 0 : 11;
    box.style.height = mir.style.height = h + "px";
    box.style.paddingTop = box.style.paddingBottom = mir.style.paddingTop = mir.style.paddingBottom = pad + "px";
    bar.classList.toggle("is-two", two);
    // NAMED (Dec 10 2026, BZCB): the box's scrollbar (the app's one rule, shown only once it scrolls) narrows its text; the mirror
    // narrows by the same width so both wrap alike. 0 at one or two lines. BEFORE nothing (the box's bar was hidden).
    var gutter = Math.max(0, box.offsetWidth - box.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0));
    mir.style.paddingRight = gutter ? ((parseFloat(cs.paddingRight) || 0) + gutter) + "px" : "";
    if (two && box.selectionEnd === box.value.length) box.scrollTop = box.scrollHeight;
    mir.scrollTop = box.scrollTop;
  }
  function cmPaste(e) {
    var box = e.target, cd = e.clipboardData; if (!box || !cd) return;
    e.preventDefault();
    var t = String(cd.getData("text/plain") || "").replace(/[\r\n\t\u2028\u2029]+/g, " ");
    var a = box.selectionStart, b = box.selectionEnd, max = Number(box.getAttribute("maxlength")) || 150;
    t = t.slice(0, Math.max(0, max - (box.value.length - (b - a)))); if (!t) return;
    var ok = false;
    try { ok = !!(document.execCommand && document.execCommand("insertText", false, t)); } catch (x) { ok = false; }
    if (!ok) { box.setRangeText(t, a, b, "end"); box.dispatchEvent(new Event("input", { bubbles: true })); }
  }
  /* MAType: the bar rises above the keyboard (the visual viewport), the comments shorten above it. */
  function cmLayout() {
    var C = S.cm, r = S.root; if (!C || !r) return;
    var bar = r.querySelector("#bflvCbar"), cm = r.querySelector("#bflvCmts"), rf = r.querySelector("#bflvRefused");
    if (!bar || !cm) return;
    var kb = 0, vv = window.visualViewport;
    if (C.typing && vv) kb = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
    // NAMED (Dec 9 2026, LC): the host's box rides 10 px above the keyboard (LCType: the visual viewport, so it works on iOS); "Replying to" 60 px
    // above it (LCReply); the comments above them (66, or 102 while replying); a refused line pushes them up 30 more. Not typing: LCHost's places.
    // NAMED (Dec 10 2026, LCB): the bar's growth past 44 px (bx, two lines) moves "Replying to", the refused line and the comments up with it;
    // the 24 px chip sits 6 px over the bar and 18 px under the comments (LCReply), so it never touches either. BEFORE the same without + bx.
    if (C.host) {
      cmGrow();
      var rp = r.querySelector("#bflvReply"), rep = !!(C.typing && C.reply), up = C.refused ? 30 : 0, base = r.classList.contains("has-prod") ? 200 : 90;
      var bx = Math.max(0, (bar.offsetHeight || 44) - 44), sa = function (n) { return "calc(" + n + "px + env(safe-area-inset-bottom, 0px))"; };
      cm.classList.remove("is-typing"); cm.classList.remove("is-refused");
      if (C.typing && kb > 0) {
        bar.style.bottom = (kb + 10) + "px"; if (rp) rp.style.bottom = (kb + 60 + bx) + "px";
        if (rf) rf.style.bottom = (kb + 60 + bx + (rep ? 30 : 0)) + "px";
        cm.style.bottom = (kb + (rep ? 102 : 66) + bx + up) + "px";
      } else {
        bar.style.bottom = ""; if (rp) rp.style.bottom = bx ? sa(87 + bx) : "";
        if (rf) rf.style.bottom = rep ? sa(117 + bx) : bx ? sa(82 + bx) : "";
        cm.style.bottom = rep || up || bx ? sa(base + bx + (rep ? 30 : 0) + up) : "";
      }
      return;
    }
    cm.classList.toggle("is-typing", C.typing);
    cm.classList.toggle("is-refused", !!C.refused && !C.typing);
    if (C.typing && kb > 0) {
      bar.style.bottom = (kb + 10) + "px"; cm.style.bottom = (kb + 64 + (C.refused ? 30 : 0)) + "px"; if (rf) rf.style.bottom = (kb + 58) + "px";
    // NAMED (Dec 12 2026, LG): with a card pinned the typing-and-refused comments clear the card (182). BEFORE: always 110px
    } else { bar.style.bottom = ""; cm.style.bottom = C.typing && C.refused ? "calc(" + (r.classList.contains("has-prod") ? 182 : 110) + "px + env(safe-area-inset-bottom, 0px))" : ""; if (rf) rf.style.bottom = ""; }
  }
  if (window.visualViewport) { window.visualViewport.addEventListener("resize", cmLayout); window.visualViewport.addEventListener("scroll", cmLayout); }
  /* MARefused: one short line above the box; the typed text stays. */
  function cmRefused(text, quiet) {
    var C = S.cm, rf = document.getElementById("bflvRefused"); if (!C || !rf) return;
    C.refused = text; rf.textContent = text; rf.hidden = !text; rf.style.color = quiet ? "#E6EAF5" : "";
    clearTimeout(C.rfT); if (quiet) C.rfT = setTimeout(function () { cmRefused(""); }, 3000);
    cmLayout();
  }
  function cmSend() {
    // NAMED (Dec 9 2026, LC): the host sends too (LCType, LCSent), by the same comment route as everyone; the server decides the Host tag.
    // BEFORE: if (!C || !box || C.host) return;
    var C = S.cm, box = document.getElementById("bflvCbox"); if (!C || !box) return;
    var text = box.value.trim(); if (!text || C.sending) return;
    C.sending = true;
    var t0 = Date.now();
    call("POST", "/api/live/" + encodeURIComponent(C.id) + "/comments", { text: text }).then(function (r) {
      C.sending = false;
      if (r.ok) {
        box.value = ""; cmRefused("");
        if (C.host) cmReplyOff();   // NAMED (Dec 9 2026, LC): the reply is done; the box stays ready
        var c = r.body.comment || {};
        C.sent.push({ ms: Date.now() - t0, cid: c.data && c.data.cid });
        if (c.data) cmAdd(c.data, c.id);
        return;
      }
      var why = r.body.reason;
      cmRefused(why === "slow" ? TEXT.slow : why === "adult" ? TEXT.adult : why === "muted" || why === "blocked" ? TEXT.cannot : (r.body.error || TEXT.loadErr));
    }).catch(function () { C.sending = false; cmRefused(TEXT.loadErr); });
  }
  /* MAViewerMenu and MAHostMenu: tapping a comment. */
  function cmMenu(el) {
    var C = S.cm, d = el && el._d; if (!C || !d || !d.cid || !d.user) return;
    var mine = d.user.id === C.me;
    if (!C.host && mine) return;
    // NAMED (Dec 9 2026, LC): the host's menu on a viewer's comment has Reply first, in cyan (LCMenu); on the host's own comment, Delete only.
    // BEFORE: (mine ? [["del", TEXT.del, true]] : [["del", TEXT.del, true], ["mute", TEXT.mute, false], ["report", TEXT.report, true]])
    var items = C.host ? (mine ? [["del", TEXT.del, true]] : [["reply", TEXT.reply, "cyan"], ["del", TEXT.del, true], ["mute", TEXT.mute, false], ["report", TEXT.report, true]])
      : [["hide", TEXT.hide, false], ["report", TEXT.report, true]];
    sheet('<div class="bflv-quote"><b>' + esc(d.user.name) + '</b>&nbsp; ' + esc(d.text) + '</div>' +
      items.map(function (x) { return '<button type="button" class="bflv-mi' + (x[2] === "cyan" ? " is-cyan" : x[2] ? " is-red" : "") + '" data-lvm="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join("") +   // NAMED (Dec 9 2026, LC): + is-cyan
      '<p class="bflv-msg" id="bflvMenuMsg" role="status" style="margin:10px 0 0"></p>');
    S.menuFor = d;
  }
  /* NAMED (Dec 9 2026, LC): LCReply. Reply opens the keyboard with "Replying to <name>" and x above the box, and fills in @<name> and a space;
     the host types the rest. x cancels the reply (the @<name> it filled in goes too). Sending ends it. */
  function cmReply(d) {
    var C = S.cm, r = S.root, box = r && r.querySelector("#bflvCbox"); if (!C || !C.host || !box || !d || !d.user) return;
    var name = String(d.user.name || "").trim(); if (!name) return;
    C.reply = { name: name, at: "@" + name + " " };
    var to = r.querySelector("#bflvReplyTo"); if (to) to.textContent = TEXT.replyingTo(name);
    box.value = C.reply.at; box.focus();
    try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) { /* not a text field */ }
    cmTyping(true);
  }
  function cmReplyOff(clear) {
    var C = S.cm, r = S.root; if (!C) return;
    var box = r && r.querySelector("#bflvCbox");
    if (clear && box && C.reply && box.value.indexOf(C.reply.at) === 0) box.value = box.value.slice(C.reply.at.length);
    C.reply = null;
    var rp = r && r.querySelector("#bflvReply"); if (rp) rp.hidden = true;
    cmLayout();
  }
  function cmMenuAct(k) {
    var C = S.cm, d = S.menuFor, msg = document.getElementById("bflvMenuMsg"); if (!C || !d) return;
    function done(r) { if (r.ok) { closeSheet(); return true; } if (msg) msg.textContent = r.body.error || TEXT.loadErr; return false; }
    if (k === "reply") { closeSheet(); cmReply(d); return; }   // NAMED (Dec 9 2026, LC)
    if (k === "report") {
      closeSheet();
      if (window.BFSafety && window.BFSafety.openReport) window.BFSafety.openReport({ type: "comment", id: d.cid, name: d.user.name,
        send: function (b) { return call("POST", "/api/live/" + encodeURIComponent(C.id) + "/comments/" + encodeURIComponent(d.cid) + "/report", b); } });
      return;
    }
    if (k === "hide") return call("POST", "/api/mutes", { user_id: d.user.id }).then(function (r) { if (done(r)) { C.hidden[d.user.id] = 1; cmRemove(function (x) { return x.user && x.user.id === d.user.id; }); } });
    if (k === "del") return call("DELETE", "/api/live/" + encodeURIComponent(C.id) + "/comments/" + encodeURIComponent(d.cid)).then(function (r) { if (done(r)) cmRemove(function (x) { return x.cid === d.cid; }); });
    if (k === "mute") return call("POST", "/api/live/" + encodeURIComponent(C.id) + "/mute", { user_id: d.user.id }).then(done);
  }
  /* MATip: CF1's sheet on Live; the gold line comes back to everyone on the event stream. */
  function cmTip() {
    var C = S.cm, st = S.watching; if (!C || !C.flags || C.flags.can_tip !== true || !st) return;
    var name = (st.host && st.host.name) || "the host", T = S.tip = { amount: 25, balance: null };
    var s = sheet('<h2 class="bflv-h" style="margin:0 0 4px">' + TEXT.tipTitle + '</h2><p class="bflv-tsub">' + esc(TEXT.tipSub(name)) + '</p>' +
      '<div class="bflv-trow" role="group" aria-label="Amount">' + [10, 25, 50, 100].map(function (v) { return '<button type="button" class="bflv-chip" data-lvtip="' + v + '" aria-pressed="' + (v === 25) + '">' + v + '</button>'; }).join("") +
      '<input type="text" class="bflv-tother" id="bflvTipOther" inputmode="numeric" maxlength="4" placeholder="' + TEXT.other + '" aria-label="Other amount, in BFC"></div>' +
      '<div><span class="bflv-gold" id="bflvTipGold"><b>' + TEXT.you + '</b>&nbsp; ' + TEXT.tipped(25) + '</span></div>' +
      '<p class="bflv-tbal" id="bflvTipBal">' + TEXT.balWait + '</p><p class="bflv-msg" id="bflvTipMsg" role="alert" style="margin:-6px 0 12px"></p>' +
      '<button type="button" class="bflv-pbtn" data-lv="tipsend" id="bflvTipSend">' + TEXT.sendBfc(25) + '</button>');
    var other = s.querySelector("#bflvTipOther");
    other.addEventListener("input", function () {
      var typed = other.value.trim() !== "";
      if (typed) Array.prototype.forEach.call(s.querySelectorAll("[data-lvtip]"), function (x) { x.setAttribute("aria-pressed", "false"); });
      other.classList.toggle("is-on", typed);
      T.amount = typed && /^\s*\d{1,4}\s*$/.test(other.value) ? Number(other.value) : null;
      tipShow();
    });
    call("GET", "/api/wallet").then(function (r) { var b = r.ok ? Number(r.body.balance) : NaN; T.balance = Number.isFinite(b) ? b : null; tipShow(); }).catch(function () { tipShow(); });
    return s;
  }
  function tipShow() {
    var T = S.tip, s = S.sheet && S.sheet[1]; if (!T || !s || !s.querySelector("#bflvTipSend")) return;
    var v = T.amount, ok = Number.isInteger(v) && v >= 1 && v <= 1000;
    s.querySelector("#bflvTipSend").textContent = TEXT.sendBfc(ok ? v : 0);
    s.querySelector("#bflvTipGold").innerHTML = "<b>" + TEXT.you + "</b>&nbsp; " + esc(TEXT.tipped(ok ? v : 0));
    if (T.balance !== null) s.querySelector("#bflvTipBal").textContent = TEXT.bal(T.balance);
    var poor = ok && T.balance !== null && v > T.balance;
    s.querySelector("#bflvTipMsg").textContent = poor ? TEXT.poor : "";
    s.querySelector("#bflvTipSend").disabled = poor;
  }
  function tipSend() {
    var C = S.cm, T = S.tip, s = S.sheet && S.sheet[1]; if (!C || !T || !s) return;
    var v = T.amount, msg = s.querySelector("#bflvTipMsg"), btn = s.querySelector("#bflvTipSend");
    if (!(Number.isInteger(v) && v >= 1 && v <= 1000)) { msg.textContent = TEXT.tipAmount; return; }
    if (T.balance !== null && v > T.balance) { msg.textContent = TEXT.poor; return; }
    btn.disabled = true; msg.textContent = "";
    call("POST", "/api/live/" + encodeURIComponent(C.id) + "/tip", { amount: v }).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { msg.textContent = r.body.reason === "insufficient_balance" ? TEXT.poor : (r.body.error || TEXT.tipFailed); return; }
      C.lastTip = r.body; closeSheet();
    }).catch(function () { btn.disabled = false; msg.textContent = TEXT.tipFailed; });
  }
  /* ══ NAMED (Dec 6 2026, MG-B): the host's toolbar (Photo, Layout, Product), the photo's gestures, the product picker, the card and Buy ══ */
  /* NAMED (Dec 7 2026, LT): one row of the pop-up (LTOpen): the name pill and the round icon. */
  function toolItem(k, icon, name) {
    return '<button type="button" class="bflv-titem" data-lv="' + k + '"' + (k === "product" ? ' aria-pressed="false"' : "") + '><span class="bflv-tname">' + name + '</span><span class="bflv-tic">' + icon + '</span></button>';
  }
  function hostTools() {
    var dot = function (l, t) { return '<span class="bflv-dot" style="left:' + l + ';top:' + t + '"></span>'; };
    return '<p class="bflv-slow" id="bflvSlow" role="status" hidden>' + TEXT.slowConn + '</p>' +
      '<div class="bflv-ph" id="bflvPh" hidden>' + dot("0", "0") + dot("100%", "0") + dot("0", "100%") + dot("100%", "100%") +
      '<button type="button" class="bflv-rm" data-lv="phremove">' + TEXT.remove + '</button><span class="bflv-hint">' + TEXT.pinchHint + '</span></div>' +
      '<div class="bflv-prod is-host" id="bflvProd" hidden></div>' +
      // NAMED (Dec 7 2026, LT): the bottom toolbar and the Your camera panel are gone. One Tools button (LTClosed) opens Photo, Layout and Product over a light
      // dim (LTOpen); before it, the camera zoom's outline, hint and Reset (LZPinch, LZCorner). All page elements, never in the video.
      // BEFORE: '<div class="bflv-lay" id="bflvLay" hidden>' (the four chips) + '<div class="bflv-tools">' (Photo, Layout and Product in a bottom band)
      '<div class="bflv-cz" id="bflvCz" hidden></div><div class="bflv-czt" id="bflvCzT" hidden><span class="bflv-czh">' + TEXT.camHint + '</span>' +
      '<button type="button" class="bflv-czr" data-lv="camreset">' + TEXT.reset + '</button></div>' +
      '<div class="bflv-tdim" id="bflvTdim" data-lv="toolsclose" hidden></div>' +
      '<div class="bflv-tpop" id="bflvTpop" hidden>' + toolItem("photo", ICON.image, TEXT.photo) + toolItem("layout", ICON.layout, TEXT.layout) + toolItem("product", ICON.bag, TEXT.product) +
      // NAMED (Dec 7 2026, LT): Guests' place, a fourth row under Product (LTOpen). It comes with MG-C, not now, and so does LTBadge's red number.
      '</div>' +
      '<div class="bflv-tbtn"><button type="button" class="bflv-tround" id="bflvTools" data-lv="tools" aria-expanded="false" aria-controls="bflvTpop" aria-label="' + TEXT.tools + '">' + ICON.grid + '</button>' +
      '<span class="bflv-tlbl" id="bflvToolsLbl" aria-hidden="true">' + TEXT.tools + '</span></div>' +
      '<input type="file" id="bflvPick" accept="image/*" hidden>';
  }
  function layClose() { var l = document.getElementById("bflvLay"), t = S.root && S.root.querySelector('[data-lv="layout"]'); if (l) l.hidden = true; if (t) t.setAttribute("aria-pressed", "false"); if (S.root) S.root.classList.remove("lay-open"); }
  /* NAMED (Dec 7 2026, LT): Tools opens and closes the pop-up (LTOpen: the button becomes a cyan X labelled Close). Close, the dim or an item closes it. */
  function toolsOpen(on) {
    var r = S.root; if (!r) return;
    var pop = r.querySelector("#bflvTpop"), dim = r.querySelector("#bflvTdim"), b = r.querySelector("#bflvTools"), l = r.querySelector("#bflvToolsLbl");
    if (!pop || !b) return;
    pop.hidden = !on; if (dim) dim.hidden = !on; r.classList.toggle("tools-open", on);
    b.setAttribute("aria-expanded", String(on)); b.setAttribute("aria-label", on ? TEXT.close : TEXT.tools); b.innerHTML = on ? ICON.shut : ICON.grid;
    if (l) l.textContent = on ? TEXT.close : TEXT.tools;
  }
  function toolsClose() { toolsOpen(false); }
  function toolsToggle() { var p = S.root && S.root.querySelector("#bflvTpop"); toolsOpen(!!p && p.hidden); }
  /* Photo: the phone's picker; once photos were added, the Photo sheet with them (Your photos) and + Photo. */
  function photoTool() {
    var h = S.host; if (!h || !h.live) return;
    layClose();
    if (!h.lay.photos.length) { photoPick(); return; }
    var cur = h.lay.photo && h.lay.photo.src;
    sheet('<div class="bflv-lbl">' + TEXT.yourPhotos + '</div><div class="bflv-prow"><button type="button" class="bflv-pth is-add" data-lv="photopick">' + ICON.plus + TEXT.photo + '</button>' +
      h.lay.photos.map(function (p, i) { return '<button type="button" class="bflv-pth" data-lvph="' + i + '" aria-pressed="' + (p === cur) + '" aria-label="' + TEXT.photo + " " + (i + 1) + '"><img src="' + esc(p.url) + '" alt=""></button>'; }).join("") + '</div>');
  }
  function photoPick() { var i = document.getElementById("bflvPick"); if (i) { i.value = ""; i.click(); } }
  function photoPicked() {
    var f = this.files && this.files[0], h = S.host; if (!f || !h) return;
    loadPhoto(f).then(function (ph) { if (S.host !== h) return; h.addPhoto(ph); closeSheet(); phPlace(); phSelect(SEL_MS + 500); }).catch(function () { /* not a photo: nothing changes */ });
  }
  function photoShow(i) { var h = S.host, p = h && h.lay.photos[i]; if (!p) return; h.addPhoto(p); closeSheet(); phPlace(); phSelect(SEL_MS + 500); }
  /* The photo's place on the host's screen, from its rectangle in the frame. */
  function phPlace() {
    var h = S.host, ph = document.getElementById("bflvPh"); if (!h || !ph) return;
    var p = h.lay.photo; if (!p) { ph.hidden = true; ph.classList.remove("is-sel"); return; }
    var m = h.map();
    var x = m.ox + p.x * m.s, y = m.oy + p.y * m.s, w = p.w * m.s, hh = p.h * m.s;
    ph.style.left = x + "px"; ph.style.top = y + "px"; ph.style.width = w + "px"; ph.style.height = hh + "px";
    /* Remove at the photo's top right corner and the hint under it, both kept on the screen (between the top bar and the toolbar)
       however large the photo is or wherever it goes */
    var rm = ph.querySelector(".bflv-rm"), hint = ph.querySelector(".bflv-hint");
    rm.style.left = "clamp(8px, " + Math.round(x + w - 84) + "px, calc(100% - 100px))"; rm.style.top = "clamp(64px, " + Math.round(y - 44) + "px, calc(100% - 190px))";
    hint.style.left = "clamp(118px, " + Math.round(x + w / 2) + "px, calc(100% - 118px))"; hint.style.top = "clamp(64px, " + Math.round(y + hh + 8) + "px, calc(100% - 150px))";
    ph.hidden = false;
  }
  /* MBPhotoSel: the outline, the corner dots, the hint and Remove, while a finger is on the photo and SEL_MS after. Host's screen only. */
  function phSelect(ms) {
    var ph = document.getElementById("bflvPh"); if (!ph) return;
    clearTimeout(S.selT); ph.classList.add("is-sel");
    if (ms) S.selT = setTimeout(function () { ph.classList.remove("is-sel"); }, ms);
  }
  function phWire() {
    var pk = document.getElementById("bflvPick"); if (pk) pk.addEventListener("change", photoPicked);   // the phone picker answers
    var ph = document.getElementById("bflvPh"); if (!ph) return;
    var pts = {}, prev = null;
    function snap() {
      var l = Object.keys(pts).map(function (k) { return pts[k]; }); if (!l.length) return null;
      var x = 0, y = 0; l.forEach(function (q) { x += q.x; y += q.y; });
      return { x: x / l.length, y: y / l.length, n: l.length, d: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 };
    }
    ph.addEventListener("pointerdown", function (e) {
      if (e.target.closest && e.target.closest(".bflv-rm")) return;
      e.preventDefault(); try { ph.setPointerCapture(e.pointerId); } catch (x) { /* not captured */ }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; prev = snap(); phSelect(0);
    });
    ph.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var now = snap(); if (prev && now && prev.n === now.n) phMove(prev, now); prev = now;
    });
    function up(e) { if (!pts[e.pointerId]) return; delete pts[e.pointerId]; prev = snap(); if (!prev) phSelect(SEL_MS); }
    ph.addEventListener("pointerup", up); ph.addEventListener("pointercancel", up);
  }
  /* A drag moves it; two fingers pinch it to any size around the point between them. It may go anywhere (its middle stays in the frame). */
  function phMove(a, b) {
    var h = S.host, p = h && h.lay.photo; if (!p) return;
    var m = h.map(), k = a.n > 1 && a.d > 0 ? b.d / a.d : 1;
    var w = Math.min(Math.max(p.w * k, m.V.w * 0.06), VIDEO.width * 3); k = w / p.w;
    var ax = (a.x - m.ox) / m.s, ay = (a.y - m.oy) / m.s, bx = (b.x - m.ox) / m.s, by = (b.y - m.oy) / m.s;
    p.x = bx - (ax - p.x) * k; p.y = by - (ay - p.y) * k; p.w = w; p.h = p.h * k;
    p.x = Math.min(Math.max(p.x, -p.w / 2), VIDEO.width - p.w / 2); p.y = Math.min(Math.max(p.y, -p.h / 2), VIDEO.height - p.h / 2);
    phPlace();
  }
  window.addEventListener("resize", phPlace);
  /* ══ NAMED (Dec 7 2026, LT): the camera zoom's gestures (LZPinch, LZCorner). In Split and Corner a finger on the camera's box pinches the picture around
     the point between the fingers and drags it; a finger on the photo is the photo's (it sits over the stage and keeps its own touches).
     Full ignores them. The outline, hint and Reset show while adjusting and hide CAM_HIDE_MS after the last touch. ══ */
  function camBox() {
    var h = S.host; if (!h || !h.live || !h.lay || h.lay.cam === "full") return null;
    var m = h.map(), r = camRect(h.lay.cam, m.V, VIDEO.width, VIDEO.height); if (!r) return null;
    return { m: m, r: r, x: m.ox + r[0] * m.s, y: m.oy + r[1] * m.s, w: r[2] * m.s, h: r[3] * m.s };
  }
  function camSize() { var v = S.host && S.host.video; return [v && v.videoWidth || VIDEO.width, v && v.videoHeight || VIDEO.height]; }
  function camWire() {
    var st = document.getElementById("bflvStage"); if (!st || st.getAttribute("data-cam")) return;
    st.setAttribute("data-cam", "1");
    var pts = {}, prev = null;
    function snap() {
      var l = Object.keys(pts).map(function (k) { return pts[k]; }); if (!l.length) return null;
      var x = 0, y = 0; l.forEach(function (q) { x += q.x; y += q.y; });
      return { x: x / l.length, y: y / l.length, n: l.length, d: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 };
    }
    st.addEventListener("pointerdown", function (e) {
      var b = camBox(); if (!b) return;
      var r = st.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (!Object.keys(pts).length && (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h)) return;   // the first finger must be on the camera
      e.preventDefault(); try { st.setPointerCapture(e.pointerId); } catch (z) { /* not captured */ }
      pts[e.pointerId] = { x: x, y: y }; prev = snap(); camShow(0);
    });
    st.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      var r = st.getBoundingClientRect(); pts[e.pointerId] = { x: e.clientX - r.left, y: e.clientY - r.top };
      var now = snap(); if (prev && now && prev.n === now.n) camMove(prev, now); prev = now;
    });
    function up(e) { if (!pts[e.pointerId]) return; delete pts[e.pointerId]; prev = snap(); if (!prev) camShow(CAM_HIDE_MS); }
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  }
  /* A pinch scales the picture around the point between the fingers (one scale, from fit to ZOOM_MAX); a drag moves it; its centre stays in the box. */
  function camMove(a, b) {
    var h = S.host, B = camBox(); if (!h || !B) return;
    var L = h.lay, r = B.r, m = B.m, sz = camSize(), z = L.zoom[L.cam] || (L.zoom[L.cam] = { k: 1, fx: 0, fy: 0 });
    var k0 = z.k; z.k = k0 * (a.n > 1 && a.d > 0 ? b.d / a.d : 1); camClamp(z, r, sz[0], sz[1]);
    var k = z.k / k0, cx = r[0] + r[2] / 2 + z.fx * r[2], cy = r[1] + r[3] / 2 + z.fy * r[3];
    var ax = (a.x - m.ox) / m.s, ay = (a.y - m.oy) / m.s, bx = (b.x - m.ox) / m.s, by = (b.y - m.oy) / m.s;
    cx = bx - (ax - cx) * k; cy = by - (ay - cy) * k;
    z.fx = (cx - r[0] - r[2] / 2) / r[2]; z.fy = (cy - r[1] - r[3] / 2) / r[3]; camClamp(z, r, sz[0], sz[1]);
    camShow(0);
  }
  /* The outline on the camera's box; the hint and Reset centred near the top of Split (LZPinch), under the Corner box on its side (LZCorner). */
  function camPlace() {
    var o = document.getElementById("bflvCz"), t = document.getElementById("bflvCzT"), B = camBox(); if (!o || !t) return;
    if (!B) { camHide(); return; }
    var cam = S.host.lay.cam, sw = S.host.stage ? S.host.stage.clientWidth : 0;
    o.className = "bflv-cz" + (cam === "split" ? "" : " is-corner");
    o.style.left = B.x + "px"; o.style.top = B.y + "px"; o.style.width = B.w + "px"; o.style.height = B.h + "px";
    t.className = "bflv-czt is-" + cam;
    if (cam === "split") { t.style.left = B.x + "px"; t.style.right = ""; t.style.width = B.w + "px"; t.style.top = (Math.max(B.y, 0) + 120) + "px"; }
    else { t.style.width = ""; t.style.top = (B.y + B.h + 12) + "px"; if (cam === "left") { t.style.left = B.x + "px"; t.style.right = ""; } else { t.style.left = ""; t.style.right = (sw - B.x - B.w) + "px"; } }
  }
  function camShow(ms) {
    var o = document.getElementById("bflvCz"), t = document.getElementById("bflvCzT"); if (!o || !t || !camBox()) return;
    clearTimeout(S.camT); o.hidden = false; t.hidden = false; camPlace();
    if (ms) S.camT = setTimeout(camHide, ms);
  }
  function camHide() {
    clearTimeout(S.camT);
    var o = document.getElementById("bflvCz"), t = document.getElementById("bflvCzT"); if (o) o.hidden = true; if (t) t.hidden = true;
  }
  /* Reset: this layout back to its starting framing (cover). */
  function camReset() { var h = S.host; if (!h || !h.lay) return; delete h.lay.zoom[h.lay.cam]; camShow(CAM_HIDE_MS); }
  window.addEventListener("resize", camPlace);
  /* Your camera: Full, Corner left, Corner right, Split. */
  // NAMED (Dec 7 2026, LT): a sheet (LTLayout) with the line "Tap one and this closes."; a chip applies the layout and closes it (LTDone).
  // BEFORE: layTool toggled the #bflvLay panel over the toolbar, and laySet only moved the chips' aria-pressed (the panel stayed open).
  function layTool() {
    var h = S.host; if (!h || !h.live) return;
    sheet('<h2 class="bflv-h" style="margin:0 0 12px">' + TEXT.yourCamera + '</h2><div class="bflv-chips" role="group" aria-label="' + TEXT.yourCamera + '" style="flex-wrap:wrap;margin:0">' +
      TEXT.layouts.map(function (x) { return '<button type="button" class="bflv-chip" data-lvlay="' + x[0] + '" aria-pressed="' + (x[0] === h.lay.cam) + '">' + x[1] + '</button>'; }).join("") +
      '</div><p class="bflv-muted" style="margin:12px 0 0">' + TEXT.tapCloses + '</p>');
  }
  function laySet(k) {
    var h = S.host; if (!h) return;
    h.setLayout(k);
    closeSheet();
    camHide(); phPlace();
  }
  /* Pin a product (MBPicker, MBPickerEmpty): the host's own active Market listings with a BizCash price. */
  function photoOf(media) {
    var m = Array.isArray(media) ? media : [];
    for (var i = 0; i < m.length; i++) if (m[i] && typeof m[i].url === "string" && m[i].url.indexOf("https://") === 0) return m[i].url;
    return null;
  }
  function pinSheet() {
    var h = S.host; if (!h || !h.live) return;
    layClose(); S.pins = null;
    sheet('<h2 class="bflv-h" style="margin:0 0 4px">' + TEXT.pinTitle + '</h2><p class="bflv-tsub">' + TEXT.pinSub + '</p><div id="bflvPins"></div>' +
      '<p class="bflv-msg" id="bflvPinMsg" role="status" style="margin:10px 0 0"></p>');
    call("GET", "/api/marketplace/my-listings").then(function (r) {
      var msg = document.getElementById("bflvPinMsg");
      if (!r.ok) { if (msg) msg.textContent = r.body.error || TEXT.loadErr; return; }
      S.pins = (r.body.listings || []).filter(function (l) { return l && l.status === "active" && Number(l.price_bfc) > 0; });
      pinRows();
    }).catch(function () { var msg = document.getElementById("bflvPinMsg"); if (msg) msg.textContent = TEXT.loadErr; });
  }
  function pinRows() {
    var box = document.getElementById("bflvPins"); if (!box || !S.pins) return;
    if (!S.pins.length) { box.innerHTML = '<div class="bflv-pempty"><b>' + TEXT.noListings + '</b><span class="bflv-muted">' + TEXT.noListingsSub + '</span></div>'; return; }
    var cur = S.prod && S.prod.id;
    box.innerHTML = S.pins.map(function (l) {
      var on = l.id === cur, ph = photoOf(l.media);
      return '<div class="bflv-lrow">' + (ph ? '<img class="bflv-limg" src="' + esc(ph) + '" alt="">' : '<span class="bflv-limg"></span>') +
        '<span style="flex:1;min-width:0"><b>' + esc(l.title) + '</b><span class="bflv-muted">' + esc(TEXT.bfc(l.price_bfc)) + (on ? " &middot; " + TEXT.pinnedWord : "") + '</span></span>' +
        '<button type="button" class="bflv-pin' + (on ? " is-red" : "") + '" data-lvpin="' + (on ? "" : esc(l.id)) + '">' + (on ? TEXT.unpin : TEXT.pin) + '</button></div>';
    }).join("");
  }
  /* One at a time: a pin replaces the last; "" unpins. Every viewer gets it on the event stream. */
  function pinSet(id) {
    var h = S.host; if (!h || !h.id) return Promise.resolve(null);
    return call("POST", "/api/live/" + encodeURIComponent(h.id) + "/product", { listing_id: id || null }).then(function (r) {
      var msg = document.getElementById("bflvPinMsg");
      if (!r.ok) { if (msg) msg.textContent = r.body.error || TEXT.loadErr; return r; }
      // NAMED (Dec 7 2026, LT): Pin or Unpin applies and closes (LTDone). BEFORE: pinRows() (the sheet stayed, its rows redrawn)
      h.pinned = r.body.product || null; prodShow(h.pinned); closeSheet();
      return r;
    }).catch(function () { var msg = document.getElementById("bflvPinMsg"); if (msg) msg.textContent = TEXT.loadErr; return null; });
  }
  /* The card (TTViewer2 bottom right, LV5HostPinned): the picture, title, price and Buy; a page element, never in the video. */
  function prodShow(p) {
    p = p || null;
    var key = p ? JSON.stringify(p) : null; if (key === S.prodKey && S.root && S.root.querySelector("#bflvProd")) return;
    S.prod = p; S.prodKey = key;
    var r = S.root, el = r && r.querySelector("#bflvProd"); if (!el) return;
    r.classList.toggle("has-prod", !!p);
    var tool = r.querySelector('[data-lv="product"]'); if (tool) tool.setAttribute("aria-pressed", String(!!p));
    if (!p) { el.hidden = true; el.innerHTML = ""; return; }
    var mine = el.classList.contains("is-host");
    el.innerHTML = (p.photo ? '<img class="bflv-pimg" src="' + esc(p.photo) + '" alt="">' : '<span class="bflv-pimg"></span>') +
      '<span class="bflv-pt"><b>' + esc(p.title) + '</b><span>' + esc(TEXT.bfc(p.price_bfc)) + '</span></span>' +
      (mine ? '<span class="bflv-buy" aria-hidden="true">' + TEXT.buy + '</span>'
        : '<button type="button" class="bflv-buy" data-lv="buy" data-seller-id="' + esc(p.seller && p.seller.id) + '" data-listing-id="' + esc(p.id) + '" aria-label="' + esc(TEXT.buy + " " + p.title) + '">' + TEXT.buy + '</button>');
    el.hidden = false;
  }
  /* Buy over the live (MBBuy): a member gets the Market's own Checkout sheet (scripts/bf-checkout.js: the same purchase, address
     rule and refusals); a free account gets CB1's members sheet, as on a post. The sheet sits over the live, which keeps playing. */
  function checkoutJs() {
    if (window.BFCheckout) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-checkout.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  }
  function raise(id) { var e = document.getElementById(id); if (e) e.style.zIndex = "2147483230"; }
  function buy(btn) {
    var p = S.prod, C = S.cm; if (!p || !btn || (C && C.host)) return Promise.resolve("none");
    var ready = window.bfAccess && window.bfAccess.ready ? window.bfAccess.ready : Promise.resolve({ tier: "member" });
    return Promise.resolve(ready).then(function (a) {
      if (a && a.tier === "free") { if (window.bfAccess && window.bfAccess.showBuySheet) { window.bfAccess.showBuySheet(btn); raise("bf-buy-sheet"); } return "members"; }
      return checkoutJs().then(function () {
        window.BFCheckout.open({ listing: { id: p.id, title: p.title, price_bfc: p.price_bfc, is_digital: p.is_digital, listing_kind: p.listing_kind,
          local_pickup: p.local_pickup, category: p.category, category_slug: p.category_slug }, sellerName: p.seller && p.seller.name, photo: p.photo, opener: btn,
          onBought: function (d) { cmRefused(TEXT.bought(d && d.balance), true); } });
        raise("bf-checkout");
        return "checkout";
      });
    }).catch(function () { cmRefused(TEXT.loadErr); return "error"; });
  }

  /* Share: the phone's share sheet with a link that opens this live (home.html?live=<id>, opened below). */
  function shareLink(id) { return location.origin + "/home.html?live=" + encodeURIComponent(id); }
  function cmShare() {
    var st = S.watching; if (!st) return "none";
    var url = shareLink(st.id), name = (st.host && st.host.name) || TEXT.live;
    if (navigator.share) { navigator.share({ title: name, text: st.title || name, url: url }).catch(function () { /* closed */ }); return "share"; }
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(function () { cmRefused(TEXT.copied, true); }).catch(function () { /* not allowed */ }); return "copy"; }
    return "none";
  }

  /* Watching (LVWatch, LVWaiting, LVEndViewer) */
  function watch(id) {
    return call("GET", "/api/live/" + encodeURIComponent(id)).then(function (r) {
      if (!r.ok) { show(head(TEXT.live, false) + '<div class="bflv-empty"><b>' + esc(r.body.error || TEXT.loadErr) + '</b></div>', "list"); return; }
      var st = r.body;
      if (st.state !== "live") { endViewer(st); return; }
      if (!canWatch()) { show(head(TEXT.live, false) + '<div class="bflv-empty"><b>' + esc(TEXT.loadErr) + '</b></div>', "list"); return; }
      var host = st.host || {};
      /* NAMED (Dec 6 2026, MG-A): the viewer screen is the board TTViewer2 without Join and the product card (MG-C, MG-B): the host's pill
         top left (picture, name, LIVE, "<n> watching", Follow; tapping the picture and name opens today's More menu, which reports the
         live), the title under it, X top right (as Back did), the live comments bottom left, and the bar: Add a comment..., Tip BFC
         (gold, only where CF1's rules allow) and Share. BEFORE: a top bar (Back, LIVE, the eye count, More) and the host's row at the
         bottom (picture, name, title, Follow). */
      var r2 = show('<div class="bflv-stage"><video id="bflvVideo" muted playsinline autoplay></video></div><div class="bflv-shade"></div>' +
        '<div class="bflv-hpill"><button type="button" class="bflv-hwho" data-lv="more" aria-label="' + esc(host.name) + ", " + TEXT.more + '">' + avatar(host, 36) +
        '<span style="display:block;min-width:0"><span class="bflv-hname" style="display:block">' + esc(host.name) + '</span><span class="bflv-hrow"><span class="bflv-tag">LIVE</span>' +
        '<span class="bflv-wc"><span id="bflvEye">' + esc(st.watching) + '</span>' + TEXT.watchingN + '</span></span></span></button>' +
        (!st.following && !st.mine ? '<button type="button" class="bflv-pfollow" data-lvfollow="' + esc(host.id) + '">' + TEXT.follow + '</button>' : "") + '</div>' +
        '<button type="button" class="bflv-ib bflv-x" data-lv="back" aria-label="' + TEXT.close2 + '">' + ICON.x + '</button>' +
        (st.title ? '<p class="bflv-desc">' + esc(st.title) + '</p>' : "") +
        '<button type="button" class="bflv-pill" id="bflvPill" data-lv="sound">' + TEXT.tapSound + '</button>' + cmLayer(false) +
        '<div class="bflv-prod" id="bflvProd" hidden></div>' +   // NAMED (Dec 6 2026, MG-B)
        // NAMED (Dec 12 2026, LG): the Gifts button, for viewers only (never on one's own live). BEFORE: none
        (st.mine ? "" : '<button type="button" class="bflv-gift" data-lv="gifts" aria-label="' + TEXT.gifts + '">' + ICON.gift + '</button>') +
        '<div class="bflv-cbar" id="bflvCbar"><input class="bflv-cbox" id="bflvCbox" type="text" maxlength="150" enterkeyhint="send" autocomplete="off" placeholder="' + esc(TEXT.addComment) + '" aria-label="' + esc(TEXT.addComment) + '" hidden>' +
        '<button type="button" class="bflv-send" data-lv="send" hidden>' + TEXT.send + '</button>' +
        '<button type="button" class="bflv-round is-tip" data-lv="tip" aria-label="' + TEXT.tipBfc + '" hidden>' + coinImg(22) + '</button>' +   // NAMED (Dec 10 2026, BZC): BEFORE ICON.coin
        '<button type="button" class="bflv-round" data-lv="share" aria-label="' + TEXT.share + '">' + ICON.share + '</button></div>', "cover");
      S.watching = st;
      cmStart(st.id, false);
      var video = r2.querySelector("#bflvVideo"), pill = r2.querySelector("#bflvPill"), muted = true;
      video.muted = true;   // NAMED (Dec 10 2026, CT): the live starts muted, as its attribute says, set here too: the coin effect's sound reads this mute. BEFORE: the attribute only
      var v = new Viewer({
        onWaiting: function (on) {
          if (on) { pill.textContent = TEXT.waiting(host.name || "the host"); pill.hidden = false; pill.setAttribute("data-waiting", "1"); }
          else if (pill.getAttribute("data-waiting")) { pill.removeAttribute("data-waiting"); pill.textContent = TEXT.tapSound; pill.hidden = !muted; }
        }
      });
      S.viewer = v; S.video = video;
      pill.addEventListener("click", function () { if (pill.getAttribute("data-waiting")) return; muted = false; video.muted = false; video.play().catch(function () {}); pill.hidden = true; });
      // NAMED (Dec 6 2026, MG-A): the check is also run at once when the event stream says the live ended (S.checkNow)
      S.checkNow = function () {
        call("GET", "/api/live/" + encodeURIComponent(st.id)).then(function (x) {
          if (!x.ok || S.viewer !== v) return;
          var e = document.getElementById("bflvEye"); if (e) e.textContent = x.body.watching;
          if (x.body.state !== "live") { v.stop = true; clearInterval(S.statusTimer); S.statusTimer = null; setTimeout(function () { if (S.viewer === v) endViewer(x.body); }, 1500); }
        });
      };
      S.statusTimer = setInterval(S.checkNow, 5000);
      v.run(video, st).catch(function (e) { v.V.errors.push("viewer " + (e && e.message)); });
    });
  }
  function endViewer(st) {
    cmStop();   // NAMED (Dec 6 2026, MG-A): the event stream closes with the screen
    if (S.viewer) { S.viewer.close(); S.viewer = null; }
    if (S.statusTimer) { clearInterval(S.statusTimer); S.statusTimer = null; }
    var host = st.host || {};
    show(head(TEXT.live, false) + '<div class="bflv-endwrap"><div class="bflv-card">' + avatar(host, 44) + '<h2 class="bflv-h" style="margin:10px 0 6px">' + esc(TEXT.endedViewer(host.name || "This member")) + '</h2></div>' +
      (!st.following && !st.mine ? '<button type="button" class="bflv-pbtn" data-lvfollow="' + esc(host.id) + '">' + TEXT.follow + '</button>' : "") +
      '<button type="button" class="bflv-gbtn" data-lv="tonow">' + TEXT.backToNow + '</button></div>', "list");
  }
  function follow(btn) {
    var uid = btn.getAttribute("data-lvfollow"); btn.disabled = true;
    call("POST", "/api/follows", { user_id: uid }).then(function (r) {
      if (r.ok || r.status === 409) { btn.textContent = TEXT.following; } else btn.disabled = false;
    }).catch(function () { btn.disabled = false; });
  }
  function more() {
    var st = S.watching; if (!st || !window.BFSafety || !window.BFSafety.openMenu) return;
    window.BFSafety.openMenu({ type: "live", id: st.id, userId: st.host && st.host.id, name: st.host && st.host.name, own: st.mine === true });
  }

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.closest) return;
    var a = t.closest("[data-lv]");
    if (a && (S.root && S.root.contains(a) || S.sheet && S.sheet.some(function (x) { return x.contains(a); }))) {
      var k = a.getAttribute("data-lv");
      if (k === "back") { if (S.viewer || S.watching && S.root.querySelector("#bflvVideo")) { S.watching = null; cmStop(); if (S.viewer) S.viewer.close(); S.viewer = null; clearInterval(S.statusTimer); S.statusTimer = null; open(S.from); } else closeAll(); }
      else if (k === "golive") goLive();
      else if (k === "sheetclose") closeSheet();
      else if (k === "switch" && S.host) S.host.camera(S.host.facing === "user" ? "environment" : "user").catch(function () {});
      else if (k === "start") startLive();
      else if (k === "endlive") endHost();
      else if (k === "save") saveReplay();
      else if (k === "done") done();
      else if (k === "tonow") open(S.from);
      else if (k === "more") more();
      // NAMED (Dec 6 2026, MG-A): the comment bar, Tip and Share
      else if (k === "send") cmSend();
      else if (k === "replyx") cmReplyOff(true);   // NAMED (Dec 9 2026, LC): x cancels the reply (LCReply)
      else if (k === "tip") cmTip();
      else if (k === "tipsend") tipSend();
      else if (k === "share") cmShare();
      else if (k === "gifts") cmGifts(a);   // NAMED (Dec 12 2026, LG): the Gifts picker. BEFORE: none
      // NAMED (Dec 6 2026, MG-B): the host's toolbar, the photo, the picker and Buy
      // NAMED (Dec 7 2026, LT): Tools, its Close and dim, and Reset; an item closes the pop-up, then opens its sheet. BEFORE: the toolbar's buttons opened them
      else if (k === "tools") toolsToggle();
      else if (k === "toolsclose") toolsClose();
      else if (k === "camreset") camReset();
      else if (k === "photo") { toolsClose(); photoTool(); }
      else if (k === "photopick") photoPick();
      else if (k === "phremove") { if (S.host) S.host.removePhoto(); phPlace(); }
      else if (k === "layout") { toolsClose(); layTool(); }
      else if (k === "product") { toolsClose(); pinSheet(); }
      else if (k === "buy") buy(a);
      return;
    }
    // NAMED (Dec 6 2026, MG-A): a comment (its menu), the menu's actions and the tip sheet's amounts
    var lc = t.closest("[data-lvc]");
    if (lc && S.root && S.root.contains(lc)) { cmMenu(lc); return; }
    var lm = t.closest("[data-lvm]");
    if (lm && S.sheet && S.sheet[1].contains(lm)) { cmMenuAct(lm.getAttribute("data-lvm")); return; }
    var lt = t.closest("[data-lvtip]");
    if (lt && S.sheet && S.tip && S.sheet[1].contains(lt)) {
      Array.prototype.forEach.call(S.sheet[1].querySelectorAll("[data-lvtip]"), function (x) { x.setAttribute("aria-pressed", x === lt ? "true" : "false"); });
      var oth = S.sheet[1].querySelector("#bflvTipOther"); if (oth) { oth.value = ""; oth.classList.remove("is-on"); }
      S.tip.amount = Number(lt.getAttribute("data-lvtip")); tipShow(); return;
    }
    // NAMED (Dec 6 2026, MG-B): Your camera's chips, a photo of Your photos, Pin and Unpin
    var ll = t.closest("[data-lvlay]");
    // NAMED (Dec 7 2026, LT): the chips are in the Your camera sheet now. BEFORE: if (ll && S.root && S.root.contains(ll))
    if (ll && S.sheet && S.sheet[1].contains(ll)) { laySet(ll.getAttribute("data-lvlay")); return; }
    var lp = t.closest("[data-lvph]");
    if (lp && S.sheet && S.sheet[1].contains(lp)) { photoShow(Number(lp.getAttribute("data-lvph"))); return; }
    var lpin = t.closest("[data-lvpin]");
    if (lpin && S.sheet && S.sheet[1].contains(lpin)) { lpin.disabled = true; pinSet(lpin.getAttribute("data-lvpin")); return; }
    var aud = t.closest("[data-lvaud]");
    if (aud && S.sheet) { Array.prototype.forEach.call(S.sheet[1].querySelectorAll("[data-lvaud]"), function (x) { x.setAttribute("aria-pressed", x === aud ? "true" : "false"); }); return; }
    var w = t.closest("[data-lvwatch]");
    if (w && S.root && S.root.contains(w)) { watch(w.getAttribute("data-lvwatch")); return; }
    var f = t.closest("[data-lvfollow]");
    if (f && S.root && S.root.contains(f)) follow(f);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (document.getElementById("bf-checkout") || document.getElementById("bf-buy-sheet")) return;   // NAMED (Dec 6 2026, MG-B): Escape closes that sheet, not the live
    if (S.sheet) { closeSheet(); return; }
    if (S.root && S.root.classList.contains("tools-open")) { toolsClose(); return; }   // NAMED (Dec 7 2026, LT): Escape closes the Tools pop-up
    if (S.root && !S.root.hidden && !(S.host && S.host.live)) closeAll();
  });

  /* NAMED (Dec 6 2026, MG-A): Share's link. Home (home.html?live=<id>) opens that live straight away; the X goes to Live now as it does
     from the list. No other page reads it. */
  (function liveLink() {
    var m = /[?&]live=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:&|$)/i.exec(location.search || "");
    if (!m) return;
    function go() { var b = document.getElementById("feedLive"); if (!b) return; S.from = b; watch(m[1]); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else setTimeout(go, 0);
  })();

  window.BFLive = { TEXT: TEXT, PIECE_MS: PIECE_MS, VIDEO: VIDEO, SAVE_MAX_MS: SAVE_MAX_MS, open: open, close: closeAll, goLive: goLive, watch: watch, canHost: canHost, canWatch: canWatch,
    Host: Host, Viewer: Viewer, Keep: Keep, liveInit: liveInit, livePiece: livePiece, replayMp4: replayMp4, saveReplay: saveReplay, endHost: endHost, state: function () { return S; },
    Room: Room, shareLink: shareLink, share: cmShare,
    postTipFx: postTipFx,   // NAMED (Dec 11 2026, TP)
    giftOn: giftOn, giftsJs: giftsJs, cmGifts: cmGifts, giftAudio: function () { return GA.ctx; },   // NAMED (Dec 12 2026, LG)
    // NAMED (Dec 6 2026, MG-B)
    camRect: camRect, photoSlot: photoSlot, fitIn: fitIn, viewOf: viewOf, slowRule: slowRule, loadPhoto: loadPhoto, prodShow: prodShow, buy: buy, pinSet: pinSet, hostTools: hostTools, phWire: phWire, phPlace: phPlace,
    SLOW_BPS: SLOW_BPS, SLOW_BEHIND: SLOW_BEHIND, PHOTO_MAX: PHOTO_MAX,
    // NAMED (Dec 7 2026, LT): the Tools button and the camera zoom
    pillClock: pillClock, cmLayout: cmLayout, atText: atText,   // NAMED (Dec 9 2026, LC): the LIVE pill's time, the host's chat
    toolsOpen: toolsOpen, camWire: camWire, camBox: camBox, camDraw: camDraw, camFrame: camFrame, camClamp: camClamp, camShow: camShow, camHide: camHide, ZOOM_MAX: ZOOM_MAX, CAM_HIDE_MS: CAM_HIDE_MS,
    // NAMED (Dec 10 2026, CT): the coin tip effect
    fxTip: fxTip, fxPick: fxPick, fxKey: fxKey, fxHash: fxHash, fxBuild: fxBuild, fxStop: fxStop, cmOn: cmOn, FX_T: FX_T, FX_MAX: FX_MAX, FX_KINDS: FX_KINDS, FX_SOUND: FX_SOUND };   // NAMED (Dec 6 2026, MG-A): + Room, shareLink, share
})();
