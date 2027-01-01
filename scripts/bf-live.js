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
  // NAMED (Dec 14 2026, MGC): Live guests' words (guests-1.png, guests-2.png). BEFORE: none
  Object.assign(TEXT, {
    gGuests: "Guests", gWaiting: function (n) { return n + " waiting"; }, gRequest: "Request to join", gRequested: "Requested", gCancel: "Requested. Tap to take it back",
    gSpots: function (n) { return n + " of 3 spots open"; }, gRequests: function (n) { return "Requests (" + n + ")"; }, gInvite: "Invite", gOnScreen: function (n) { return "On screen (" + n + ")"; },
    gDecline: "Decline", gAccept: "Accept", gFollowsYou: "Follows you", gNewViewer: "New viewer", gWatching: "Watching now", gInvited: "Invited",
    gNote: "Guests join with camera and mic. You can mute or remove anyone at any time.", gNote2: "You join with your camera and mic. Everyone watching sees and hears you.",
    gLayout: "Layout", gBoxes: "Boxes", gGrid: "Grid", gLayNote: "Switch any time. Everyone watching sees the same layout.",
    gNoRequests: "No requests yet", gNoRequestsSub: "Viewers can ask to join from your live.", gNoFollowers: "None of your followers is watching right now.", gNobody: "No guests on screen",
    gOnSub: "On screen", gMutedSub: "Mic muted", gMute: "Mute", gUnmute: "Unmute", gRemoveShort: "Remove",
    gMuteMic: "Mute mic", gUnmuteMic: "Unmute mic", gProfile: "View profile", gRemove: "Remove from Live",
    gWith: function (n) { return "You are live with " + n; }, gLeave: "Leave", gMicOff: "Mute your mic", gMicOn: "Unmute your mic", gCamOff: "Turn off your camera", gCamOn: "Turn on your camera", gFlip: "Flip camera",
    gInvitedYou: function (n) { return n + " invited you to join their live"; }, gJoin: "Join", gNotNow: "Not now",
    gNoConnect: "Can't connect right now", gDeclined: "The host can't take you right now.", gRemoved: "The host removed you from the live.", gHostMuted: "The host muted your mic.",
    gReconnecting: "Reconnecting", gConnecting: "Connecting", gYou: "You"
  });
  /* NAMED (Dec 19 2026, LX): the words of the owner's three mock-ups (Share your Live; Live camera zoom; Descriptions, Live titles and
     covers). BEFORE: none */
  Object.assign(TEXT, {
    lxShareTitle: "Share your Live", lxShareWord: "Share", lxIsLive: function (n) { return n + " is live"; }, lxTapWatch: "Tap to watch.", lxSendIn: "Send in BizForce",
    lxSearch: "Search people", lxSend: "Send", lxSendTo: function (k) { return "Send to " + k + " " + (k > 1 ? "people" : "person"); },
    lxSent: function (k) { return "Sent to " + k + " " + (k > 1 ? "people" : "person") + ". It arrives in their Inbox as a Live card."; },
    lxSentSome: function (k, n) { return "Sent to " + k + " of " + n + ". The others can't get messages from you right now."; },
    lxSentNone: "It wasn't sent. They can't get messages from you right now.", lxNoPeople: "No one to show yet. Search for someone.",
    lxOutside: "Share outside BizForce", lxCopy: "Copy link", lxText: "Text", lxEmail: "Email", lxMore: "More", lxCopied: "Link copied",
    lxCover: "Cover photo", lxPick: "Choose from photos", lxTake: "Take a photo", lxUseProfile: "Use profile photo", lxProfilePhoto: "Profile photo",
    lxYourCover: "Your cover", lxCoverFail: "That photo couldn't be used as your cover. Try another one.", lxTitle: "Live title",
    lxTitlePh: "What is this Live about?", lxTitleHint: "Short and clear works best. It shows on your cover in the LIVE grid.",
    lxWatching: function (n) { return n + " watching"; }, lxZoom: function (k) { return k.toFixed(1) + "x"; }
  });
  var LX_TITLE_MAX = 32;   // NAMED (Dec 19 2026, LX): lib/live.js TITLE_MAX. BEFORE the title box took 80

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
  /* PIFX 2026-12-21: a member photo carries its member's id, so scripts/bf-avatar.js (loaded here once) gives it the member's
     shape and ring (Live, a new post). BEFORE: none */
  function avAttr(id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) return "";
    if (!window.BFAvatar && !document.getElementById("bfAvJs")) { var s = document.createElement("script"); s.id = "bfAvJs"; s.src = "/scripts/bf-avatar.js"; document.head.appendChild(s); }
    return ' data-bf-av="' + String(id).toLowerCase() + '"';
  }
  function avatar(p, size) {
    var s = size || 44, av = avAttr(p && (p.id || p.user_id)) + (s < 30 ? ' data-bf-av-ring="off"' : "");
    return p && /^https:\/\//.test(p.avatar_url || "") ? '<img class="bflv-av"' + av + ' style="width:' + s + 'px;height:' + s + 'px" src="' + esc(p.avatar_url) + '" alt="">'
      : '<span class="bflv-av"' + av + ' style="width:' + s + 'px;height:' + s + 'px" aria-hidden="true">' + esc(initials(p && p.name)) + '</span>';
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
  // NAMED (Dec 14 2026, MGC): Live guests' icons (guests-1.png, guests-2.png): the Guests and Request to join pills, the guest's mic, camera and flip. BEFORE: none
  ICON.guests = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.6 6.5-5.6s5.9 2 6.5 5.6"/><path d="M19 8v6M16 11h6"/></svg>';
  ICON.mic = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  ICON.micOff = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 4l16 16"/></svg>';
  ICON.cam = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="12.5" height="10" rx="2"/><path d="M15.5 10.5l5-3v9l-5-3z"/></svg>';
  // NAMED (Dec 19 2026, LX, the Share your Live mock-up): Copy link, Text and Email. BEFORE: none
  ICON.link = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
  ICON.sms = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
  ICON.mail = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6h17v12h-17zM3.5 6l8.5 7 8.5-7"/></svg>';
  ICON.flip = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><path d="M9.5 13.5a2.5 2.5 0 0 1 4.6-1.4M14.5 12.5a2.5 2.5 0 0 1-4.6 1.4"/><path d="M14.3 10.6v1.6h-1.6M9.7 15.4v-1.6h1.6"/></svg>';

  /* ── what this phone can do ── */
  function canWatch() {
    var MS = window.ManagedMediaSource || window.MediaSource;
    return !!(MS && MS.isTypeSupported && MS.isTypeSupported('video/mp4; codecs="avc1.42001f,mp4a.40.2"'));
  }
  /* Going live needs H.264 and AAC encoding (WebCodecs); iPhones have AAC from iOS 26. */
  function canHost() {
    if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined" || typeof VideoFrame === "undefined" || typeof AudioData === "undefined" ||
      !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    // NAMED (Dec 16 2026, LDV): a desktop checks the wide size it would send (WIDE). BEFORE VideoEncoder.isConfigSupported(VIDEO)
    return Promise.all([VideoEncoder.isConfigSupported(dkNow() ? WIDE : VIDEO), AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 1, bitrate: AUDIO_BPS })])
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
      // NAMED (Dec 19 2026, LX): a new camera (Switch camera) keeps the host's zoom, real or cropped, at the same level. BEFORE none
      self.fzNoHw = false; if (self.live && self.fz && self.fz.k > 1 && S.host === self) fzSet(self.fz.k, false);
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
    gMix();   // NAMED (Dec 14 2026, MGC): the guests' voices and each guest's mix-minus follow a new mic. BEFORE: none
    if (this.ac.state === "suspended") this.ac.resume();
  };
  // NAMED (Dec 19 2026, LX): + cover, the chosen cover's media id (none: the profile photo), and self.info, the title and cover the
  // server kept (the Share card). BEFORE Host.prototype.start = function (title, audience) and the body { title, audience }
  Host.prototype.start = function (title, audience, cover) {
    var self = this, body = { title: title, audience: audience };
    if (cover) body.cover_media_id = cover;
    return call("POST", "/api/live/start", body).then(function (r) {
      if (!r.ok) return r;
      self.id = r.body.id; Object.assign(self.urls, r.body.urls); self.nextFrom = r.body.next_from;
      self.info = { title: r.body.title || null, cover_url: r.body.cover_url || null };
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
    this.venc.configure(vidOf(this));   // NAMED (Dec 16 2026, LDV): a desktop host's 1280 x 720 (WIDE). BEFORE this.venc.configure(VIDEO)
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
    // NAMED (Dec 16 2026, LDV): the stream's own size (WIDE for a desktop host). BEFORE liveInit({ width: VIDEO.width, height: VIDEO.height, ...
    if (!this.initP) {
      this.initP = this.put(this.urls.init, liveInit({ width: vidOf(this).width, height: vidOf(this).height, avcC: this.avcC }, { asc: this.asc || new Uint8Array([0x11, 0x88]), sampleRate: this.rate, channels: 1 }))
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
    this.stage = stage; this.cv = canvas; canvas.width = vidOf(this).width; canvas.height = vidOf(this).height;   // NAMED (Dec 16 2026, LDV): BEFORE canvas.width = VIDEO.width; canvas.height = VIDEO.height
    this.cg = canvas.getContext("2d", { alpha: false });
  };
  /* The canvas on the host's screen: its scale, offset and the part of the frame the screen shows (V, in frame pixels). */
  // NAMED (Dec 16 2026, LDV): + the canvas's own size (a desktop host's is 1280 x 720). BEFORE viewOf(this.stage ? this.stage.clientWidth : 0, this.stage ? this.stage.clientHeight : 0)
  Host.prototype.map = function () { return viewOf(this.stage ? this.stage.clientWidth : 0, this.stage ? this.stage.clientHeight : 0, this.cv ? this.cv.width : 0, this.cv ? this.cv.height : 0); };
  Host.prototype.compose = function () {
    if (this.wide) return dkCompose(this);   // NAMED (Dec 16 2026, LDV): a desktop host's composite (the 8 layouts, frame pixels). BEFORE none
    var c = this.cv, g = this.cg, v = this.video; if (!c || !g || !v) return false;
    var W = c.width, H = c.height, L = this.lay, V = this.map().V, vw = v.videoWidth || W, vh = v.videoHeight || H, r = camRect(L.cam, V, W, H);
    // NAMED (Dec 14 2026, MGC): Grid with guests on is the whole frame (it replaces the camera layouts and the photo). BEFORE: none
    if (gGrid(this)) { gDrawGrid(this, g, W, H, V, v, vw, vh); gAfter(this); return true; }
    // NAMED (Dec 7 2026, MG-BB): Full draws the camera with cover too (scaled to fill, centred, edges trimmed), never stretched, whatever its shape.
    // BEFORE: if (L.cam === "full") g.drawImage(v, 0, 0, W, H);   (the camera stretched to the frame)
    // NAMED (Dec 19 2026, LX): + the host's zoom in Full: the part the camera's own zoom does not cover is a centred crop (coverZoom), so
    // every viewer sees what the host sees. At 1x exactly cover, as before. BEFORE if (L.cam === "full") cover(g, v, vw, vh, [0, 0, W, H]);
    if (L.cam === "full") { if (this.fz && this.fz.crop > 1) coverZoom(g, v, vw, vh, [0, 0, W, H], this.fz.crop); else cover(g, v, vw, vh, [0, 0, W, H]); }
    // NAMED (Dec 7 2026, LT): Split and Corner draw the camera with the host's own framing (camDraw: exactly cover until the host touches it).
    // BEFORE: cover(g, v, vw, vh, r) in both
    else { g.fillStyle = "#0B0F1E"; g.fillRect(0, 0, W, H); if (L.cam === "split") camDraw(g, v, vw, vh, r, L.zoom.split); }
    gDrawBoxes(this, g, V);   // NAMED (Dec 14 2026, MGC): the guests' boxes over the camera layout, under the photo. BEFORE: none
    var p = L.photo; if (p) g.drawImage(p.img, p.x, p.y, p.w, p.h);
    if (L.cam === "left" || L.cam === "right") { g.save(); rounded(g, r, Math.min(r[2], r[3]) * 0.1); g.clip(); camDraw(g, v, vw, vh, r, L.zoom[L.cam]); g.restore(); }
    gAfter(this);   // NAMED (Dec 14 2026, MGC): the guests' return feed. BEFORE: none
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
    // NAMED (Dec 16 2026, LDV): the stream's own size. BEFORE Object.assign({}, VIDEO, { bitrate: SLOW_BPS })
    try { this.venc.configure(Object.assign({}, vidOf(this), { bitrate: SLOW_BPS })); this.bps = SLOW_BPS; this.forceKey = true; this.stats.stepped = Date.now(); }
    catch (e) { this.stats.errors.push("rate " + e.message); }
  };
  function slowRule(inflight, recent) {
    if (inflight >= SLOW_BEHIND) return true;
    if (!recent || recent.length < 3) return false;
    var s = recent.slice().sort(function (a, b) { return a - b; });
    return s[Math.floor(s.length / 2)] > PIECE_MS;
  }
  // NAMED (Dec 16 2026, LDV): + fw, fh, the frame's own size (a desktop host's 1280 x 720); none given, VIDEO's as before.
  // BEFORE function viewOf(sw, sh) { var W = VIDEO.width, H = VIDEO.height; ...
  function viewOf(sw, sh, fw, fh) {
    var W = fw || VIDEO.width, H = fh || VIDEO.height; sw = sw || W; sh = sh || H;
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
  /* NAMED (Dec 19 2026, LX): cover, k times closer around the picture's centre (k 1 is exactly cover). BEFORE: none */
  function coverZoom(g, src, sw, sh, r, k) {
    if (!sw || !sh) return;
    var s = Math.max(r[2] / sw, r[3] / sh) * Math.max(1, k), cw = r[2] / s, ch = r[3] / s;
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
    // NAMED (Dec 16 2026, LDV): the stream's own size. BEFORE { width: VIDEO.width, height: VIDEO.height, ...
    var blob = replayMp4({ v: { width: vidOf(this).width, height: vidOf(this).height, avcC: this.avcC }, a: { asc: this.asc || new Uint8Array([0x11, 0x88]), sampleRate: this.rate, channels: 1 },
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
    /* PIFX 2026-12-21 (spec-06): the top bar, the End sheet's stats, the On screen switch. BEFORE: none */
    ".bflv-tbar{flex-direction:column;align-items:stretch!important;gap:6px!important}",
    ".bflv-tbr1{display:flex;align-items:center;gap:6px;min-width:0}.bflv-tbr2{display:flex;padding-left:2px}",
    ".bflv-tbh,.bflv-tbv,.bflv-tbi,.bflv-tbx{background:rgba(10,12,24,.42);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,255,255,.14);color:#fff}",
    ".bflv-tbh{display:flex;align-items:center;gap:8px;min-width:0;max-width:58%;height:44px;box-sizing:border-box;padding:0 12px 0 4px;border-radius:22px}",
    ".bflv-tbav{flex:none;width:36px;height:36px;border-radius:50%;padding:2px;box-sizing:border-box;background:linear-gradient(135deg,var(--bf-accent-a, #22D3EE),var(--bf-btn-b, #7C5CFF))}",   // theme tokens (checkThemeSpectrums N1)
    ".bflv-tbav .bflv-av{width:32px!important;height:32px!important;border-radius:50%;display:block;object-fit:cover}",
    ".bflv-tbn{display:flex;flex-direction:column;min-width:0;line-height:1.15}.bflv-tbn b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflv-tbl{display:flex;align-items:center;gap:5px;font:800 11px/1.2 system-ui,sans-serif;letter-spacing:.04em}",
    ".bflv-tbl .bflv-ldot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#FF3B5C;animation:bflv-tbpulse 1.6s infinite}",
    "@keyframes bflv-tbpulse{0%{box-shadow:0 0 0 0 rgba(255,59,92,.6)}70%{box-shadow:0 0 0 7px rgba(255,59,92,0)}100%{box-shadow:0 0 0 0 rgba(255,59,92,0)}}",
    ".bflv-tbv{display:flex;align-items:center;gap:5px;height:40px;padding:0 10px 0 6px;border-radius:20px;font:700 12px system-ui,sans-serif;cursor:pointer}",
    ".bflv-tbv svg{width:15px;height:15px}.bflv-tbf{display:flex}.bflv-tbf .bflv-av{width:22px!important;height:22px!important;border-radius:50%;margin-left:-6px;border:1.5px solid #0b0f22;font-size:9px}",
    ".bflv-tbf .bflv-av:first-child{margin-left:0}",
    ".bflv-tbi{position:relative;width:40px;height:40px;padding:0;border-radius:20px;display:grid;place-items:center;cursor:pointer}",
    ".bflv-tbi .bflv-gnum{position:absolute;top:-4px;right:-4px}",
    // PIFX 2026-12-21: the 40 px buttons of the top bar keep a 44 px tap (an invisible ::before, 2 px past each side; the 6 px gaps keep
    // neighbours apart), the app's rule. BEFORE: 40 px taps
    ".bflv-tbv,.bflv-tbx{position:relative}",
    ".bflv-tbv::before,.bflv-tbi::before,.bflv-tbx::before{content:\"\";position:absolute;left:50%;top:50%;width:calc(100% + 4px);min-width:44px;height:44px;transform:translate(-50%,-50%)}",
    // PIFX 2026-12-21: the Guests button keeps the Guests pill's class (gCount, the sheet and the checks find it by it), so the pill's
    // own look, which comes later, is undone here for the top bar: the 40 px frosted circle of spec-06 and the one 44 px tap. BEFORE: none
    "#bflv .bflv-tbr1 .bflv-gpill.bflv-tbi{flex:none;display:grid;place-items:center;gap:0;width:40px;height:40px;padding:0;border-radius:20px;background:rgba(10,12,24,.42);border:1px solid rgba(255,255,255,.14)}",
    "#bflv .bflv-tbr1 .bflv-gpill.bflv-tbi::before{left:50%;right:auto;top:50%;bottom:auto;width:44px;height:44px;transform:translate(-50%,-50%)}",
    ".bflv-tbx{width:40px;height:40px;padding:0;border-radius:20px;display:grid;place-items:center;cursor:pointer;background:rgba(255,59,92,.22)!important;border-color:rgba(255,59,92,.45)!important}",
    ".bflv-tbx svg{width:16px;height:16px}",
    ".bflv-bc{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:12px;background:rgba(20,14,2,.5);border:1px solid rgba(242,196,107,.55);color:#F2C46B;font:800 11px system-ui,sans-serif;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}",
    ".bflv-bc i{width:10px;height:10px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#FFE7A3,#E0A23C)}",
    ".bflv-bc.is-pop{animation:bflv-bcpop .5s cubic-bezier(.3,1.6,.5,1)}@keyframes bflv-bcpop{40%{transform:scale(1.22)}100%{transform:none}}",
    ".bflv-shh{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}",
    ".bflv-est{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 14px}.bflv-est div{padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}",
    ".bflv-est b{display:block;font:900 18px system-ui,sans-serif}.bflv-est span{font-size:12px;color:#8A93AD}",
    ".bflv-ebtn{display:flex;gap:8px}.bflv-ebtn button{flex:1;height:48px;border-radius:14px;font:800 15px system-ui,sans-serif;cursor:pointer;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#fff}",
    ".bflv-ebtn .bflv-end2{border:0;background:linear-gradient(90deg,#FF5C7A,#E0457B)}",
    ".bflv-paid{display:inline-block;margin-left:6px;padding:0 6px;border-radius:6px;border:1px solid rgba(242,196,107,.55);color:#F2C46B;font:800 10px/1.6 system-ui,sans-serif;letter-spacing:.1em;vertical-align:1px}",
    ".bflv-sw{flex:none;width:46px;height:26px;border-radius:13px;border:0;position:relative;background:rgba(255,255,255,.14);cursor:pointer;padding:0}",
    ".bflv-sw::after{content:\"\";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:10px;background:#fff;transition:transform .2s}",
    ".bflv-sw[aria-checked=true]{background:linear-gradient(90deg,var(--bf-accent-a, #22D3EE),var(--bf-btn-b, #7C5CFF))}.bflv-sw[aria-checked=true]::after{transform:translateX(20px)}",   // theme tokens (checkThemeSpectrums N1)
    "@media (prefers-reduced-motion: reduce){.bflv-tbl .bflv-ldot,.bflv-bc.is-pop{animation:none}.bflv-sw::after{transition:none}}",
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
    // SNH 2026-12-25: spec-13: a confirmed USD gift's line, and the host's private prompt. BEFORE: none
    ".bflv-c.is-usd{padding:5px 10px;border-radius:12px;background:linear-gradient(90deg,rgba(242,196,107,.32),rgba(224,138,76,.26));border:1px solid rgba(242,196,107,.6);color:#fff}.bflv-c.is-usd b{color:#9fdcff}",
    ".bflv-conf{position:absolute;left:12px;right:12px;top:150px;z-index:60;box-sizing:border-box;border-radius:18px;padding:12px 12px 12px 14px;background:rgba(10,12,24,.82);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid rgba(242,196,107,.5);box-shadow:0 12px 30px rgba(0,0,0,.5);color:#F2F4FA;text-align:left;animation:bflv-conf .28s cubic-bezier(.2,.9,.3,1.2)}",
    "@keyframes bflv-conf{from{transform:translateY(-12px);opacity:0}}@media (prefers-reduced-motion:reduce){.bflv-conf{animation:none}}",
    ".bflv-conf .only{font-weight:800;font-size:10px;letter-spacing:.14em;color:#F7D88A;display:flex;align-items:center;gap:6px;margin-bottom:6px}.bflv-conf .only i{width:6px;height:6px;border-radius:50%;background:#F2C46B}",
    ".bflv-conf>b{display:block;font-weight:800;font-size:15px;line-height:1.35;overflow-wrap:anywhere}.bflv-conf .s{font-size:12px;color:#C9D1E6}.bflv-conf .q{position:absolute;right:12px;top:10px;font-weight:800;font-size:11px;color:#F7D88A}",
    ".bflv-conf .row{display:flex;gap:8px;margin-top:10px}.bflv-conf .row button{position:relative;flex:1;height:40px;border-radius:12px;font-family:inherit;font-weight:800;font-size:13px;color:#F2F4FA;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);cursor:pointer}.bflv-conf .row button::after{content:\"\";position:absolute;inset:-3px 0}.bflv-conf .row .yes{border:0;background:linear-gradient(90deg,#F7D88A,#E08A4C);color:#1a1204}.bflv-conf button:disabled{opacity:.6}",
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
    ".bflv-fxl b{color:#F2DC9A}",
    // NAMED (Dec 14 2026, MGC): Live guests (guests-1.png, guests-2.png): the host's Guests pill (in the top bar's free space; its word only where
    // it fits, nothing of the bar moves), the viewer's Request to join (under the X, or under the title), "You are live with" and the guest's controls
    // (top left, under the host's pill or the title: clear of the guests' boxes on the right, the comments, Tip, Share, Gifts and the card), the return feed, "You", the tap menu, and the starry Guests sheet with its spots bar, chips, Accept and the LAYOUT picker.
    // Every tap area is at least 44 px (an invisible ::before where a look is smaller). The Guests pill takes any shortfall of the bar
    // (flex-shrink 1000, min-width 0), so End live keeps its own width; gFit then shows it as icon and count. BEFORE: none
    ".bflv-gpill{position:relative;flex:0 1000 auto;min-width:0;display:inline-flex;align-items:center;gap:6px;height:36px;min-height:0;box-sizing:border-box;padding:0 12px;border-radius:18px;border:1px solid var(--bf-accent-a, #22D3EE);background:rgba(7,11,24,.72);color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;white-space:nowrap;margin:0}",
    ".bflv-gpill::before,.bflv-jpill::before,.bflv-gleave::before,.bflv-gdec::before,.bflv-gacc::before{content:\"\";position:absolute;left:0;right:0;top:-4px;bottom:-4px}",
    ".bflv-gpill svg,.bflv-jpill svg{color:var(--bf-accent-a, #22D3EE);flex:none}",
    ".bflv-gpill.is-tight{padding:0 10px}",
    ".bflv-gpill.is-tight .bflv-gword{display:none}",
    ".bflv-gnum{min-width:18px;height:18px;box-sizing:border-box;padding:0 5px;border-radius:9px;background:var(--bf-accent-a, #22D3EE);color:#070B18;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}",
    ".bflv-jpill{position:absolute;right:8px;top:calc(100px + env(safe-area-inset-top, 0px));z-index:3;display:inline-flex;align-items:center;gap:6px;height:36px;min-height:0;box-sizing:border-box;padding:0 14px;margin:0;border-radius:18px;border:1px solid var(--bf-accent-a, #22D3EE);background:rgba(7,11,24,.72);color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer;white-space:nowrap}",
    ".bflv-jpill[aria-pressed=true]{background:#0F2A3A;color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-jpill[disabled]{opacity:.7}",
    ".bflv-gwith{left:12px;right:auto;top:calc(108px + env(safe-area-inset-top, 0px));cursor:default;font-size:12.5px;font-weight:600;max-width:calc(100% - 24px);overflow:hidden;text-overflow:ellipsis}",
    ".bflv-gctl{position:absolute;left:12px;top:calc(152px + env(safe-area-inset-top, 0px));z-index:3;display:flex;align-items:center;gap:8px}",
    ".bflv-gc{position:relative;width:44px;height:44px;min-height:0;box-sizing:border-box;border-radius:22px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.5);color:#FFFFFF;display:flex;align-items:center;justify-content:center;padding:0;margin:0;cursor:pointer;font-family:inherit}",
    ".bflv-gc[aria-pressed=true]{border-color:#E11D48;color:#FCA5A5}",
    ".bflv-gleave{position:relative;height:36px;min-height:0;box-sizing:border-box;padding:0 16px;margin:0;border-radius:18px;border:1.5px solid #E11D48;background:rgba(0,0,0,.55);color:#FCA5A5;font-family:inherit;font-size:13.5px;font-weight:800;cursor:pointer}",
    ".bflv-ret{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;pointer-events:none}",
    ".bflv-ret.is-video{opacity:1}",
    ".bflv-gyou{position:absolute;z-index:2;box-sizing:border-box;height:20px;line-height:20px;padding:0 7px;border-radius:10px;background:#05070F;color:#FFFFFF;font-size:11.5px;font-weight:700;pointer-events:none}",
    ".bflv-ghid{position:absolute;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none}",
    ".bflv-ghid video,.bflv-ghid audio{width:1px;height:1px}",
    ".bflv-gsel{position:absolute;z-index:7;box-sizing:border-box;border:1.5px solid var(--bf-accent-a, #22D3EE);border-radius:10px;pointer-events:none}",
    ".bflv-gmenu{position:absolute;z-index:8;width:188px;box-sizing:border-box;padding:6px 0;border-radius:12px;background:rgba(11,16,34,.96);border:1px solid #2B3A6B;display:flex;flex-direction:column}",
    ".bflv-gmi{display:block;width:100%;min-height:44px;padding:0 18px;margin:0;border:0;background:transparent;color:#FFFFFF;font-family:inherit;font-size:14px;font-weight:700;text-align:left;cursor:pointer}",
    ".bflv-gmi.is-red{color:#FCA5A5}",
    /* NAMED (Dec 14 2026, MGCB): the Guests sheet is BFFeed.cosSheet's black glass exactly (rgba(0,0,0,.74), blur 22px, border-top 1px
       rgba(34,211,238,.28)) with the same star layer (BFFeed.cosStars, added by gStars). BEFORE background-color #070B18 with eleven
       radial-gradient stars (the .bflv-sheet border-top #2B3A6B). */
    ".bflv-gsheet{isolation:isolate;background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);border-top:1px solid rgba(34,211,238,.28)}",
    ".bflv-ghead{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 10px}",
    ".bflv-ghead .bflv-h{flex:none;font-size:17px}",
    ".bflv-gbar{display:flex;gap:6px;margin-bottom:16px}",
    ".bflv-gseg{flex:1;height:4px;border-radius:2px;background:#2B3A6B}",
    ".bflv-gseg.is-on{background:var(--bf-accent-a, #22D3EE)}",
    ".bflv-gchips{margin-bottom:6px}",
    /* NAMED (Dec 14 2026, MGCB): the chosen chip in the app's chip style, rgba(0,0,0,.45), a 1.5px #22D3EE border and white text; 0.5 px less
       padding each side so its box is the same as an unchosen chip's. BEFORE .bflv-chip[aria-pressed=true] (#0F2A3A filled, cyan text). */
    ".bflv-gchip[aria-pressed=true]{background:rgba(0,0,0,.45);border:1.5px solid #22D3EE;color:#FFFFFF;padding:0 13.5px}",
    ".bflv-grow{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #1B2547}",
    ".bflv-gwho{flex:1;min-width:0;display:flex;flex-direction:column}",
    ".bflv-gwho b{font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".bflv-gdec{position:relative;height:36px;min-height:0;box-sizing:border-box;padding:0 14px;margin:0;border-radius:18px;border:1px solid #2B3A6B;background:transparent;color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:700;flex:none;cursor:pointer}",
    ".bflv-gdec.is-red{border-color:#7F1D1D;color:#FCA5A5}",
    ".bflv-gdec[disabled]{opacity:.6}",
    ".bflv-gacc{position:relative;height:36px;min-height:0;box-sizing:border-box;padding:0 16px;margin:0;border-radius:18px;border:0;background:#22D3EE;color:#070B18;font-family:inherit;font-size:13.5px;font-weight:800;flex:none;cursor:pointer}",
    ".bflv-gacc[disabled]{opacity:.5}",
    ".bflv-gnote{font-size:12.5px;line-height:1.45;color:#A9B3CC;margin:12px 0 16px}",
    ".bflv-glays{display:flex;gap:10px}",
    ".bflv-glay{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 10px 12px;margin:0;border-radius:14px;border:1px solid #2B3A6B;background:rgba(11,16,34,.8);color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer}",
    ".bflv-glay[aria-pressed=true]{border-color:var(--bf-accent-a, #22D3EE);box-shadow:inset 0 0 0 1px var(--bf-accent-a, #22D3EE)}",
    ".bflv-gpic{position:relative;display:block;width:100%;height:78px}",
    ".bflv-gpic i{position:absolute;border-radius:4px;background:#1B2547}",
    ".bflv-gpic.is-boxes i:nth-child(1){left:0;top:0;width:74%;height:100%}",
    ".bflv-gpic.is-boxes i:nth-child(n+2){left:80%;width:20%;height:29%;background:rgba(34,211,238,.35)}",
    ".bflv-gpic.is-boxes i:nth-child(2){top:0}",
    ".bflv-gpic.is-boxes i:nth-child(3){top:35.5%}",
    ".bflv-gpic.is-boxes i:nth-child(4){top:71%}",
    ".bflv-gpic.is-grid i{width:48.5%;height:48%}",
    ".bflv-gpic.is-grid i:nth-child(1){left:0;top:0}",
    ".bflv-gpic.is-grid i:nth-child(2){left:51.5%;top:0}",
    ".bflv-gpic.is-grid i:nth-child(3){left:0;top:52%}",
    ".bflv-gpic.is-grid i:nth-child(4){left:51.5%;top:52%}",
    ".bflv-gnum[hidden],.bflv-jpill[hidden],.bflv-gctl[hidden],.bflv-gyou[hidden]{display:none}",
    /* NAMED (Dec 19 2026, LX, the owner's three mock-ups). BEFORE: none of these rules.
       Share your Live: the host bar's Share (a round button outlined in the cyan-to-violet gradient), the sheet (a centred card on desktop)
       and the desktop host bar's Share. */
    ".bflv-xsw{position:absolute;right:76px;bottom:calc(30px + env(safe-area-inset-bottom, 0px));display:flex;flex-direction:column;align-items:center;gap:3px;z-index:22}",
    "#bflv.tools-open .bflv-xsw{display:none}",
    /* PID 2026-12-20: on a phone, Share your Live sits directly above Tools on the right (centred on it, 8 px above its label),
       in its own style, clear of the comments on the left. A desktop is unchanged. BEFORE: on a phone it sat left of Tools
       (right 76 px, level with it). */
    "@media (max-width: 760px){#bflv:not(.bflv-dk) .bflv-xsw{right:14px;width:50px;bottom:calc(106px + env(safe-area-inset-bottom, 0px))}}",
    ".bflv-xsbtn{position:relative;flex:none;width:42px;height:42px;box-sizing:border-box;padding:0;border-radius:21px;border:1.5px solid transparent;background:linear-gradient(rgba(7,11,24,.92),rgba(7,11,24,.92)) padding-box,linear-gradient(90deg,var(--bf-accent-a, #22D3EE),#4F7BFF,#7C5CFF) border-box;color:#FFFFFF;display:flex;align-items:center;justify-content:center;cursor:pointer;font-family:inherit}",
    ".bflv-xsbtn::before{content:\"\";position:absolute;left:-4px;right:-4px;top:-4px;bottom:-4px}",
    ".bflv-xsbtn svg{width:18px;height:18px}",
    "#bflv.bflv-dk .bfdk-hb.bflv-xsdk{display:inline-flex;align-items:center;gap:8px;border-color:transparent;background:linear-gradient(#070B18,#070B18) padding-box,linear-gradient(90deg,var(--bf-accent-a, #22D3EE),#4F7BFF,#7C5CFF) border-box}",
    "#bflv.bflv-dk .bfdk-hb.bflv-xsdk svg{width:16px;height:16px}",
    ".bflv-xshead{display:flex;align-items:center;justify-content:space-between;margin:2px 0 10px}",
    ".bflv-xsh{margin:0;font:800 13px Inter,sans-serif;font-family:inherit;letter-spacing:.16em;text-transform:uppercase;color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-xsx{width:36px;height:36px;border-radius:18px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}",
    ".bflv-xsx svg{width:16px;height:16px}",
    ".bflv-xscard{display:flex;gap:10px;align-items:center;padding:10px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);margin-bottom:6px}",
    ".bflv-xsth{position:relative;width:56px;height:74px;flex:none;border-radius:8px;overflow:hidden;background:linear-gradient(135deg,#7C5CFF,var(--bf-accent-a, #22D3EE));display:flex;align-items:center;justify-content:center;font-weight:800;color:#FFFFFF}",
    ".bflv-xsth img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".bflv-xsth .bflv-tag{position:absolute;left:4px;top:4px;font-size:9px;padding:1px 4px;border-radius:3px}",
    ".bflv-xscard b{display:block;font-size:13.5px;color:#F2F4FA}",
    ".bflv-xscard span.bflv-xsct{display:block;font-size:13px;color:#8A93AD;line-height:1.4;overflow-wrap:anywhere}",
    ".bflv-xsl{font:800 11px Inter,sans-serif;font-family:inherit;letter-spacing:.12em;text-transform:uppercase;color:#8A93AD;margin:10px 0 8px}",
    ".bflv-xsq{width:100%;height:40px;box-sizing:border-box;border-radius:20px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#F2F4FA;padding:0 14px;font-family:inherit;font-size:14px;outline:none}",
    ".bflv-xsq:focus{border-color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-xsp{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0;min-height:78px}",
    ".bflv-xsp .bflv-muted{grid-column:1/-1;align-self:center;text-align:center}",
    ".bflv-xspp{min-width:0;background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:4px;font:600 11.5px Inter,sans-serif;font-family:inherit;color:#C9D1E6;cursor:pointer}",
    ".bflv-xspp > span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".bflv-xsring{position:relative;display:flex;border-radius:29px;border:2px solid transparent;font-style:normal}",
    ".bflv-xspp[aria-pressed=true] .bflv-xsring{border-color:var(--bf-accent-a, #22D3EE)}",
    ".bflv-xspp[aria-pressed=true] .bflv-xsring::after{content:\"\";position:absolute;right:-2px;bottom:-2px;width:18px;height:18px;box-sizing:border-box;border-radius:9px;background:linear-gradient(135deg,var(--bf-accent-a, #22D3EE),#7C5CFF);border:2px solid #0D1328}",
    ".bflv-xssend{width:100%;height:46px;border:0;border-radius:23px;background:linear-gradient(90deg,var(--bf-accent-a, #22D3EE),#4F7BFF,#7C5CFF);color:#05070F;font:800 15px Inter,sans-serif;font-family:inherit;cursor:pointer}",
    ".bflv-xssend:disabled{opacity:.35;cursor:not-allowed}",
    ".bflv-xsm{margin:8px 0 0;font-size:13px;color:#C9D1E6;min-height:0}",
    ".bflv-xsm:empty{display:none}",
    ".bflv-xso{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}",
    ".bflv-xsoo{min-width:0;background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:6px;font:600 11.5px Inter,sans-serif;font-family:inherit;color:#C9D1E6;text-decoration:none;cursor:pointer}",
    ".bflv-xsoo i{width:52px;height:52px;box-sizing:border-box;border-radius:16px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;color:#FFFFFF}",
    /* Live camera zoom: the readout while pinching and the chip while zoomed (page elements over the stage, never in the video) */
    ".bflv-zx{position:absolute;left:50%;top:46%;z-index:4;transform:translate(-50%,-50%) scale(.9);padding:8px 16px;border-radius:20px;border:1.5px solid transparent;background:linear-gradient(rgba(8,10,20,.75),rgba(8,10,20,.75)) padding-box,linear-gradient(90deg,var(--bf-accent-a, #22D3EE),#4F7BFF,#7C5CFF) border-box;color:#FFFFFF;font:800 22px Inter,sans-serif;font-family:inherit;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none}",
    ".bflv-zx.is-on{opacity:1;transform:translate(-50%,-50%) scale(1)}",
    ".bflv-zc{position:absolute;right:16px;top:calc(96px + env(safe-area-inset-top, 0px));z-index:3;height:26px;padding:0 10px;border-radius:13px;background:rgba(0,0,0,.5);color:#FFFFFF;font:800 12px/26px Inter,sans-serif;font-family:inherit;pointer-events:none}",
    ".bflv-zc[hidden],.bflv-zx[hidden]{display:none}",
    "@media (prefers-reduced-motion: reduce){.bflv-zx{transition:none}}",
    /* Go live: the cover (the profile photo unless one is chosen or taken) and the title's counter */
    ".bflv-cov{display:flex;gap:12px;align-items:flex-start;margin-bottom:12px}",
    ".bflv-covbox{position:relative;width:96px;height:128px;flex:none;box-sizing:border-box;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,.15);background:linear-gradient(135deg,#7C5CFF,var(--bf-accent-a, #22D3EE));display:flex;align-items:center;justify-content:center;font:800 26px Inter,sans-serif;font-family:inherit;color:#FFFFFF}",
    ".bflv-covbox img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".bflv-covbox span{position:absolute;left:0;right:0;bottom:0;padding:4px;font-size:10px;font-weight:700;text-align:center;background:rgba(0,0,0,.55)}",
    ".bflv-copts{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0}",
    ".bflv-copt{height:38px;box-sizing:border-box;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#E6EAF5;font:700 13px Inter,sans-serif;font-family:inherit;text-align:left;padding:0 12px;cursor:pointer}",
    ".bflv-lbl.bflv-lblc{display:flex;justify-content:space-between;align-items:baseline}",
    ".bflv-ct{letter-spacing:0}.bflv-ct.is-warn{color:#F2B66B}.bflv-ct.is-max{color:#ff6b81}",
    ".bflv-thint{margin:-4px 2px 12px;font-size:12.5px;color:#8A93AD}",
    /* The LIVE grid: each Live's cover, title (two lines), host and viewer count; your own outlined in cyan */
    ".bflv-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:4px 16px 16px;overflow-y:auto;flex:1;align-content:start}",
    ".bflv-tile{position:relative;aspect-ratio:3/4;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,.09);background:linear-gradient(135deg,#7C5CFF,var(--bf-accent-a, #22D3EE));padding:0;color:#FFFFFF;font-family:inherit;text-align:left;cursor:pointer;display:block;width:100%}",
    ".bflv-tile.is-you{outline:2px solid var(--bf-accent-a, #22D3EE);outline-offset:-2px}",
    ".bflv-tile > img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}",
    ".bflv-tile .bflv-tini{position:absolute;left:0;right:0;top:38%;text-align:center;font:800 26px Inter,sans-serif;font-family:inherit}",
    ".bflv-tile .bflv-tag{position:absolute;left:8px;top:8px;font-size:10px;padding:2px 6px;border-radius:4px}",
    ".bflv-tvw{position:absolute;right:8px;top:8px;font-size:10.5px;font-weight:700;background:rgba(0,0,0,.55);border-radius:4px;padding:2px 6px}",
    ".bflv-tmeta{position:absolute;left:0;right:0;bottom:0;padding:24px 8px 8px;background:linear-gradient(transparent,rgba(0,0,0,.85))}",
    ".bflv-tmeta b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.25;overflow-wrap:anywhere}",
    ".bflv-tmeta span{display:block;font-size:11.5px;color:#C9D1E6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    "#bflv.bflv-dk .bflv-grid{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}",
    "#bflv.bflv-dk .bfdk-nw > .bflv-av.bfdk-nwc{width:30px;height:40px;border-radius:6px;object-fit:cover;flex:none}",
    "#bflv.bflv-dk .bfdk-nw > span.bfdk-nwt.bfdk-nwt{white-space:normal;display:flex;flex-direction:column}",
    ".bfdk-nwt b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.25;overflow-wrap:anywhere}",
    ".bfdk-nwt span{font-size:11.5px;color:#A9B3CC;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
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
    // NAMED (Dec 16 2026, LDV): a desktop screen: the desktop CSS, its class and the site's shell around it (dkShell). BEFORE none
    if (S.dk) { dkStyle(); if (mode !== "cover") dkStop(); r.className += " bflv-dk"; html = dkShell(html); }
    r.innerHTML = html; r.hidden = false;
    document.documentElement.classList.add("bflv-open");
    return r;
  }
  function closeAll() {
    dkStop();   // NAMED (Dec 16 2026, LDV): out of full screen, the desktop tick stops. BEFORE none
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

  /* NAMED (Dec 19 2026, LX): a Live's cover picture: its own cover, else the host's profile photo (https only), else null. BEFORE: none */
  function lxCoverOf(s) {
    var c = s && s.cover_url, a = s && s.host && s.host.avatar_url;
    return /^https:\/\//.test(c || "") ? c : /^https:\/\//.test(a || "") ? a : null;
  }
  function lxTitleOf(s) { return (s && s.title) || TEXT.lxIsLive((s && s.host && s.host.name) || TEXT.live); }
  function lxTile(s) {
    var pic = lxCoverOf(s), host = s.host || {};
    return '<button type="button" class="bflv-tile' + (s.mine ? " is-you" : "") + '" data-lvwatch="' + esc(s.id) + '" aria-label="' + esc(lxTitleOf(s) + ", " + (host.name || "")) + '">' +
      (pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy">' : '<span class="bflv-tini" aria-hidden="true">' + esc(initials(host.name)) + '</span>') +
      '<span class="bflv-tag">LIVE</span><span class="bflv-tvw">' + esc(TEXT.lxWatching(dkCount(s.watching))) + '</span>' +
      '<span class="bflv-tmeta"><b>' + esc(lxTitleOf(s)) + '</b><span>' + esc(host.username ? "@" + host.username : (host.name || "")) + '</span></span></button>';
  }
  /* Live now (LVNow, LVEmpty, LVResting) */
  function renderNow(b) {
    S.now = b;
    var rest = b.why_not === "resting";
    var html = head(TEXT.now, !rest);
    /* NAMED (Dec 19 2026, LX, the owner's descriptions, titles and covers mock-up): the LIVE grid: each Live's cover (else the host's
       profile photo), its title in two lines at most ("<name> is live" without one), the host and the viewer count; your own outlined.
       BEFORE: a row per Live (avatar, name, LIVE, the title, "N watching · started X ago") in '<div class="bflv-scroll">' */
    var list = (b.streams || []).map(lxTile).join("");
    if (rest) {
      var d = new Date(b.resting_until + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
      html += '<div class="bflv-empty" style="padding:40px 24px"><b style="margin-bottom:8px">' + esc(TEXT.resting(d)) + '</b><div class="bflv-muted">' + TEXT.restingSub + '</div></div>' +
        (list ? '<div class="bflv-grid">' + list + '</div>' : "");
    } else if (!list) html += '<div class="bflv-empty"><b>' + TEXT.empty + '</b><div class="bflv-muted">' + TEXT.emptySub + '</div></div>';
    else html += '<div class="bflv-grid">' + list + '</div>';
    show(html, "list");
  }
  function open(btn) {
    S.dk = dkNow();   // NAMED (Dec 16 2026, LDV): from DK_MIN wide, the desktop screens. BEFORE none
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
    if (S.dk) { dkStyle(); s.classList.add("bflv-dksheet"); }   // NAMED (Dec 16 2026, LDV): on desktop a centred card (its style, as Go live opens before any screen). BEFORE none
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
  /* ══ NAMED (Dec 19 2026, LX, the owner's descriptions, titles and covers mock-up): Go live's cover and title. The cover is the profile
     photo (GET /api/live's me) unless one is chosen from photos or taken: it is made at most 1080 px on its long side (WebP, else JPEG) and
     uploaded at once through the app's photo upload (POST /api/posts/photos); Go live waits for it and sends its id. A photo that can't
     be used says so and the cover goes back to the profile photo. BEFORE: none ══ */
  function lxCount(k) { return k + " / " + LX_TITLE_MAX; }
  function lxMe() { var m = S.now && S.now.me; return { id: m && m.id || null, name: (m && m.name) || dkMe().name || TEXT.gYou, avatar_url: m && /^https:\/\//.test(m.avatar_url || "") ? m.avatar_url : null }; }
  function lxCovBox() {
    var me = lxMe(), c = S.cov;
    var pic = c && c.url ? c.url : me.avatar_url;
    return (pic ? '<img src="' + esc(pic) + '" alt="">' : esc(initials(me.name))) + '<span>' + (c ? TEXT.lxYourCover : TEXT.lxProfilePhoto) + '</span>';
  }
  function lxCovDraw() { var b = document.getElementById("bflvCovBox"); if (b) b.innerHTML = lxCovBox(); }
  function lxCovPrep(file) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1080 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        var c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { if (b && b.type === "image/webp") return ok(b); c.toBlob(function (j) { if (j) ok(j); else no(new Error("encode")); }, "image/jpeg", 0.82); }, "image/webp", 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(u); no(new Error("read")); };
      img.src = u;
    });
  }
  function lxCovUpload(blob) {
    var fd = new FormData(); fd.append("file", blob, blob.type === "image/webp" ? "cover.webp" : "cover.jpg");
    return fetch(api() + "/api/posts/photos", { method: "POST", headers: { "Authorization": "Bearer " + token() }, body: fd })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); });
  }
  function lxCovChosen(file) {
    if (!file) return null;
    var c = { url: URL.createObjectURL(file), id: null };
    S.cov = c; lxCovDraw();
    c.p = lxCovPrep(file).then(lxCovUpload).then(function (r) {
      if (!r.ok || !r.body.item || !r.body.item.id) throw new Error(r.body.error || "upload");
      c.id = r.body.item.id; return c.id;
    }).catch(function () {
      if (S.cov === c) { S.cov = null; lxCovDraw(); var m = document.getElementById("bflvMsg"); if (m) m.textContent = TEXT.lxCoverFail; }
      return null;
    });
    return c;
  }
  function lxGoWire(s) {
    S.cov = null;
    var t = s.querySelector("#bflvTitle"), ct = s.querySelector("#bflvTitleCt");
    if (t && ct) t.addEventListener("input", function () {
      var k = Array.from(t.value).length; ct.textContent = lxCount(k);
      ct.classList.toggle("is-warn", k >= LX_TITLE_MAX * 0.9 && k < LX_TITLE_MAX); ct.classList.toggle("is-max", k >= LX_TITLE_MAX);
    });
    ["bflvCovPick", "bflvCovTake"].forEach(function (id) {
      var f = s.querySelector("#" + id); if (f) f.addEventListener("change", function () { lxCovChosen(f.files && f.files[0]); f.value = ""; });
    });
  }
  /* The cover's media id once its upload is done (null: the profile photo). */
  function lxCovReady() { var c = S.cov; return c && c.p ? c.p.then(function () { return S.cov === c ? c.id : null; }) : Promise.resolve(null); }
  function goLive() {
    S.dk = dkNow();   // NAMED (Dec 16 2026, LDV): BEFORE none
    S.cov = null;   // NAMED (Dec 19 2026, LX): each Go live starts from the profile photo. BEFORE none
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
        /* NAMED (Dec 19 2026, LX, the owner's descriptions, titles and covers mock-up): + the cover (the profile photo unless one is chosen
           from photos or taken) and the title at most 32 characters with its counter and hint.
           BEFORE '<input class="bflv-fld" id="bflvTitle" maxlength="80" placeholder="' + esc(TEXT.titlePh) + '" aria-label="Title">' */
        '<div class="bflv-lbl">' + TEXT.lxCover + '</div><div class="bflv-cov"><div class="bflv-covbox" id="bflvCovBox">' + lxCovBox() + '</div>' +
        '<div class="bflv-copts"><button type="button" class="bflv-copt" data-lv="cov-pick">' + TEXT.lxPick + '</button><button type="button" class="bflv-copt" data-lv="cov-take">' + TEXT.lxTake + '</button>' +
        '<button type="button" class="bflv-copt" data-lv="cov-prof">' + TEXT.lxUseProfile + '</button></div></div>' +
        '<input type="file" id="bflvCovPick" accept="image/*" hidden><input type="file" id="bflvCovTake" accept="image/*" capture="environment" hidden>' +
        '<div class="bflv-lbl bflv-lblc"><span>' + TEXT.lxTitle + '</span><span class="bflv-ct" id="bflvTitleCt" aria-live="polite">' + lxCount(0) + '</span></div>' +
        '<input class="bflv-fld" id="bflvTitle" maxlength="' + LX_TITLE_MAX + '" placeholder="' + esc(TEXT.lxTitlePh) + '" aria-label="' + esc(TEXT.lxTitle) + '">' +
        '<p class="bflv-thint">' + TEXT.lxTitleHint + '</p>' +
        '<p class="bflv-msg" id="bflvMsg" role="status"></p>' +
        '<div class="bflv-lbl">' + TEXT.who + '</div><div class="bflv-chips" role="group" aria-label="' + TEXT.who + '"><button type="button" class="bflv-chip" data-lvaud="public" aria-pressed="true">' + TEXT.everyone + '</button>' +
        '<button type="button" class="bflv-chip" data-lvaud="followers" aria-pressed="false">' + TEXT.followers + '</button></div>' +
        '<button type="button" class="bflv-pbtn" data-lv="start">' + TEXT.goLive + '</button>');
      S.host = new Host({});
      S.host.wide = S.dk;   // NAMED (Dec 16 2026, LDV): a desktop host sends 1280 x 720 (the owner's answer 1). BEFORE none
      lxGoWire(s);   // NAMED (Dec 19 2026, LX): the cover's choices and the title's counter. BEFORE none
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
    // NAMED (Dec 19 2026, LX): after the chosen cover's upload, its id goes with the start (none: the profile photo). BEFORE h.start(title, aud).then(...)
    lxCovReady().then(function (cov) { return h.start(title, aud, cov); }).then(function (r) {
      if (!r.ok) { btn.disabled = false; msg.textContent = r.body.error || TEXT.loadErr; return; }
      var video = h.video;
      S.sheet[1].querySelector(".bflv-prev").removeChild(video);
      S.host = h; S.sheet.forEach(function (x) { if (x.parentNode) x.parentNode.removeChild(x); }); S.sheet = null;
      // NAMED (Dec 9 2026, LC): the LIVE pill (LBOptB): LIVE, the running time and the viewer count in one pill, in its own layer above the camera.
      // BEFORE: '<span class="bflv-tag" id="bflvClock">LIVE 0:00</span><span class="bflv-eye">' + ICON.eye + '<span id="bflvEye">0</span></span>'
      // NAMED (Dec 14 2026, MGC): + gPill(), the Guests pill, after the bar's spacer and before End live (nothing of the bar moves).
      // BEFORE: '<span style="flex:1"></span><button type="button" class="bflv-end" data-lv="endlive">'
      // NAMED (Dec 16 2026, LDV): on desktop the board 3 screen (dkHostHtml); the phone's below, unchanged. BEFORE show('<div class="bflv-stage" ...
      var root2 = show(S.dk ? dkHostHtml() : '<div class="bflv-stage" id="bflvStage"></div>' + tbHtml() +   // PIFX 2026-12-21 (spec-06): the new top bar. BEFORE: the bar opened with the LIVE pill (dot, LIVE, time, viewers)
        // NAMED (Dec 19 2026, LX, the Share your Live mock-up): + Share (lxShareBtn) in the bottom row left of Tools (the mock-up's bottom bar; in the top bar it squeezed
        // the Guests pill and End live at 390 px), and the zoom's readout and chip. BEFORE neither
        // (the Live camera zoom mock-up) after the bar. BEFORE gPill() + '<button type="button" class="bflv-end" ...></div>' + cmLayer(true)
        // PIFX 2026-12-21: the Guests pill and End live are in the new top bar (tbHtml). BEFORE: a spacer, gPill() and the End live button closed the bar
        lxZoomHtml() + cmLayer(true) + '<div class="bflv-keep">' + TEXT.keepOpen + '</div>' + hostTools() + lxShareBtn(), "cover");
      root2.querySelector("#bflvStage").appendChild(video); video.play().catch(function () {});
      // NAMED (Dec 6 2026, MG-B): the composite canvas over the camera; the photo's gestures; the slow note
      var comp = document.createElement("canvas"); comp.id = "bflvComp"; comp.setAttribute("aria-hidden", "true");
      root2.querySelector("#bflvStage").appendChild(comp); h.stageOn(root2.querySelector("#bflvStage"), comp);
      h.o.onSlow = function (on) { var e = document.getElementById("bflvSlow"); if (e) e.hidden = !on; };
      if (!S.dk) fzWire();   // NAMED (Dec 19 2026, LX): the Full camera's pinch zoom, a phone host only. BEFORE none
      phWire(); if (!S.dk) camWire();   // NAMED (Dec 7 2026, LT): + the camera zoom's gestures. NAMED (Dec 16 2026, LDV): not on desktop (Adjust camera frames there). BEFORE phWire(); camWire();
      if (S.dk) { dkWire(); dkStart(true); } else gWire(); gFit();   // NAMED (Dec 14 2026, MGC): a guest's tile: tap for the menu, drag a box. BEFORE: none. NAMED (Dec 16 2026, LDV): desktop dkWire and dkStart. BEFORE gWire(); gFit();
      cmStart(h.id, true);   // NAMED (Dec 6 2026, MG-A): the live comments over the camera; the host sees every one and can delete, mute and report
      // NAMED (Dec 9 2026, LC): the pill's time, mm:ss then h:mm:ss. BEFORE: c.textContent = "LIVE " + clock((performance.now() - h.p0) / 1000)
      S.clock = setInterval(function () { var c = document.getElementById("bflvClock"); if (c && h.p0) c.textContent = pillClock((performance.now() - h.p0) / 1000); gFit(); }, 500);   // NAMED (Dec 14 2026, MGC): + gFit(), the Guests pill's word as the time grows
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
  // NAMED (Dec 14 2026, MGC): + gStop(): a guest leaves, the host's guest connections close. BEFORE: function cmStop() { if (S.cm) {
  /* PIFX 2026-12-21 (spec-08): on a viewer's Live screen the host photo's Fire Opal glow follows the host's voice. The sound is read
     from a copy of the video's stream (captureStream), never re-routed, so the Live's own sound is untouched; when it cannot be read
     (an older browser, the sound not started yet) the glow keeps its heartbeat. BEFORE: none */
  function lvVoice(video, hostId) {
    setTimeout(function () {
      var el = S.root && hostId && S.root.querySelector('[data-bf-av="' + String(hostId).toLowerCase() + '"]');
      if (!el || !window.BFAvatar || !el.__bfavRing || !video || S.voiceStop) return;
      try {
        var cs = video.captureStream ? video.captureStream() : video.mozCaptureStream ? video.mozCaptureStream() : null;
        var A = window.AudioContext || window.webkitAudioContext;
        if (!cs || !A || !cs.getAudioTracks().length) return;
        var ac = new A(); if (ac.state !== "running") { ac.close(); return; }
        var an = ac.createAnalyser(); an.fftSize = 256; ac.createMediaStreamSource(cs).connect(an);
        S.voiceAc = ac; S.voiceStop = window.BFAvatar.voice(el, an);
      } catch (e) { /* the heartbeat stays */ }
    }, 2500);
  }
  function voiceStop() { if (S.voiceStop) { S.voiceStop(); S.voiceStop = null; } if (S.voiceAc) { try { S.voiceAc.close(); } catch (e) { /* closed */ } S.voiceAc = null; } }
  // PIFX 2026-12-21: cmStop also stops the voice glow and takes the bag away. BEFORE: it began with gStop()
  function cmStop() { musicOff(); /* MUSIC 2026-12-31: the Live's music ends with it. BEFORE: none */ voiceStop(); if (window.BFLiveBag) window.BFLiveBag.unmount(); gStop(); if (S.cm) { S.cm.room.close(); S.cm = null; } fxStop(); if (window.BFGifts) window.BFGifts.stop(); if (window.BFLiveGifts) window.BFLiveGifts.stop(); /* GIFT 2026-12-28: + the USD gifts' sheet, effects and sound. BEFORE: none */ }   // NAMED (Dec 10 2026, CT): + fxStop(), the coin effects end with the screen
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
    // NAMED (Dec 16 2026, LDV): on desktop the player is the gifts' root (they play on the stream, the pins under its pill). BEFORE root: S.root
    return { root: S.dk && document.getElementById("bfdkPlayer") || S.root, audio: function () { return GA.ctx; },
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
  /* GIFT 2026-12-28: LIVE GIFTS, REAL USD ONLY (spec-25). While the server says usd_gifts (ENABLE_LIVE_GIFTS) the Gifts button opens the
     new sheet (scripts/bf-live-gifts.js) and a gift the host confirms plays on every screen. The script, its stylesheet and pictures load
     when a Live screen has opened, never on another page. BEFORE: none; with the switch off nothing here runs. */
  function liveGiftsJs() {
    if (window.BFLiveGifts) return Promise.resolve(window.BFLiveGifts);
    if (!S.liveGiftsP) S.liveGiftsP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-live-gifts.js"; s.onload = function () { ok(window.BFLiveGifts); }; s.onerror = function () { S.liveGiftsP = null; no(new Error("bf-live-gifts")); }; document.head.appendChild(s); });
    return S.liveGiftsP;
  }
  function bagFile() {
    if (window.BFBag) return Promise.resolve(window.BFBag);
    // FT2 2026-12-31: one loading, shared with scripts/bf-live-bag.js. BEFORE: a script tag for every call before the first had loaded
    if (!window.__bfBagP) window.__bfBagP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-bag.js"; s.onload = function () { ok(window.BFBag); }; s.onerror = function () { window.__bfBagP = null; no(new Error("bf-bag")); }; document.head.appendChild(s); });
    return window.__bfBagP;
  }
  function liveGiftCtx() { var c = giftCtx(); c.mic = function () { return !!(S.cm && S.cm.host || S.g && S.g.gp); }; return c; }
  function liveGiftReady(C) { liveGiftsJs().then(function (G) { if (S.cm === C) G.ready(liveGiftCtx()); }).catch(function () { /* a gift tries again */ }); }
  function liveGiftOpen(st, btn) {
    var host = st.host || {};
    return Promise.all([liveGiftsJs(), bagFile()]).then(function (a) {
      return S.watching === st ? a[0].open({ host: { id: host.id, name: host.name }, from: btn,
        sheet: function () { return call("GET", "/api/live/" + encodeURIComponent(st.id) + "/gift-sheet"); }, send: function (b) { return call("POST", "/api/live/" + encodeURIComponent(st.id) + "/gift-claims", b); }, onBag: function () { giftBag(st); } }) : null;
    }).catch(function () { return null; });
  }
  /* "Any amount (support bag)": the shipped bag's own sheet, opened as the bag on the Live opens it (scripts/bf-live-bag.js) */
  function giftBag(st) {
    var host = st.host || {}, C = S.cm;
    var go = function (sup) {
      if (S.cm !== C || S.watching !== st) return;
      window.BFBag.openSheet({ name: host.name || "the host", links: (sup && sup.on && sup.links) || [], liveBag: true, recipientId: host.id, context: "live", refId: st.id,   // BAG 2026-12-28: real USD only, in front of the Live (scripts/bf-bag.js). BEFORE: acceptBizcash: true with sendBizcash, the layer set here, and the USD tab pressed
        usdClaim: C && C.flags && C.flags.usd_confirm === true ? st.id : null, bagEl: document.getElementById("bflvBagBtn") });
    };
    call("GET", "/api/support/of/" + encodeURIComponent(host.id)).then(function (r) { go(r.ok ? r.body : null); }, function () { go(null); });
  }
  function usdGiftOn(d, id, backlog) {
    var C = S.cm; if (!C || !d) return;
    var key = "gift:" + id; C.usdSeen = C.usdSeen || {}; if (C.usdSeen[key]) return; C.usdSeen[key] = 1;
    cmAdd({ kind: "gift", usd: true, app: true, user: { name: d.name }, text: d.text, at: new Date().toISOString() });
    if (backlog) return;
    if (C.host) S.usdIn = Math.round(((S.usdIn || 0) + (Number(String(d.amount || "").replace(/[^\d.]/g, "")) || 0)) * 100) / 100;
    if (window.BFLiveBag) window.BFLiveBag.gift("usd");   // BAGF 2026-12-28: the bag celebrates with its USD sound, as for a confirmed donation. BEFORE: silently
    liveGiftsJs().then(function (G) { if (S.cm === C) G.play(d, liveGiftCtx()); }).catch(function () { /* the line in the chat stays */ });
  }
  function cmGifts(btn) {
    var st = S.watching, C = S.cm; if (!st || !C || C.host || st.mine) return Promise.resolve(null);
    if (C.flags && C.flags.usd_gifts === true) return liveGiftOpen(st, btn);   // GIFT 2026-12-28: BEFORE: always the older picker below
    // NAMED (Dec 16 2026, LDV): + .then(dkPanelSheet), on desktop the picker inside the chat panel. BEFORE B.picker({ ... }) alone
    return giftsJs().then(function (B) { return B.picker({ liveId: st.id, host: (st.host && (st.host.username || st.host.name)) || "host", from: btn }).then(dkPanelSheet); }).catch(function () { return null; });
  }
  function cmOn(type, d, id, backlog) {
    var C = S.cm; if (!C) return;
    if (gEvent(type, d)) return;   // NAMED (Dec 14 2026, MGC): guests, the waiting count, one's own guest state, WebRTC set-up. BEFORE: none
    // NAMED (Dec 10 2026, CT): a tip that arrives while watching plays the coin effect (fxTip); the comments the first poll sends back
    // (backlog) never do, nor a tip from someone this viewer hid. BEFORE: function cmOn(type, d, id), and a tip only went to cmAdd.
    if (type === "tip" && !backlog && d && !(!C.host && d.user && C.hidden[d.user.id] && d.user.id !== C.me)) fxTip(d, id);
    // PIFX 2026-12-21: a tip counts on the host's BizCash chip; the chat's people fill the viewer faces;
    // the donation bag shows and hides for everyone. BEFORE: none
    if (type === "tip" && !backlog && d) { if (C.host) tbBc(Number(d.amount) || 0); }   // BAGF 2026-12-28: a tip does nothing to the bag. BEFORE: + BFLiveBag.gift("bc")
    if ((type === "comment" || type === "tip") && d && d.user && C.host) tbFace(d.user);
    if (type === "bag") { bagSet(d && d.bag); return; }
    if (type === "hello" && d && d.bag !== undefined) bagSet(d.bag);
    if (type === "hello" && d && !d.bag && C.host) bagDefault(C, d.you || C.me);   // FIX1 2026-12-28: BEFORE: none, the bag waited for the switch
    if (type === "hello" && d && d.sounds === true) musicHello(C, d);   // MUSIC 2026-12-31: only while ENABLE_SOUNDS is on. BEFORE: none
    if (type === "music") { musicOn(C, d && d.music); return; }   // MUSIC 2026-12-31: to everyone at once. BEFORE: none
    if (type === "hello") {
      C.flags = d; C.ready = true; C.me = d.you || C.me; C.muted = !!d.muted;
      // NAMED (Dec 6 2026, MG-B): the pinned product for late joiners; a host whose pin the server no longer holds (it restarted) pins it again
      if (d.product !== undefined) prodShow(d.product);
      if (C.host && !d.product && S.host && S.host.pinned) pinSet(S.host.pinned.id);
      if (d.guests) gHello(d.guests, C.host);   // NAMED (Dec 14 2026, MGC): who is on screen, the layout, one's own guest state. BEFORE: none
      if (!d.resumed) { var box = document.getElementById("bflvCmts"); if (box) box.innerHTML = ""; C.byId = {}; (d.comments || []).forEach(function (e) { cmAdd(e.data, e.id); }); }
      // SNH 2026-12-25: a host who opens or comes back to the Live sees what is still waiting. BEFORE: none
      // GIFT 2026-12-28: + usd_gifts: the gifts waiting too, and the effects ready on every screen. BEFORE: if (C.host && d.usd_confirm === true) usdWaiting(C, 0);
      if (C.host && (d.usd_confirm === true || d.usd_gifts === true)) usdWaiting(C, 0);
      if (d.usd_gifts === true) liveGiftReady(C);
      cmBar(); return;
    }
    if (type === "product") { prodShow(d && d.product); return; }   // NAMED (Dec 6 2026, MG-B): pin and unpin, to everyone at once
    if (type === "usd_claim") { if (C.host) usdAsk(d && d.pending); return; }   // SNH 2026-12-25: the host's private prompt. BEFORE: none
    if (type === "usd") { usdOn(d, id, backlog); return; }                       // SNH 2026-12-25: a confirmed USD gift, for everyone. BEFORE: none
    if (type === "usd_gift") { usdGiftOn(d, id, backlog); return; }             // GIFT 2026-12-28: a USD gift the host confirmed, for everyone. BEFORE: none
    if (type === "gift") { giftOn(d, id, backlog); return; }   // NAMED (Dec 12 2026, LG): a gift (giftOn). BEFORE: none
    if (type === "comment" || type === "tip") { cmAdd(d, id); return; }
    if (type === "deleted") { cmRemove(function (x) { return x.cid === d.cid; }); return; }
    if (type === "muted") { C.muted = true; return; }
    if (type === "watching") { var e = document.getElementById("bflvEye"); if (e) e.textContent = d.watching; return; }
    if (type === "notready") { C.ready = false; cmBar(); return; }
    if (type === "ended") { C.ended = true; if (!C.host && S.checkNow) S.checkNow(); }
  }
  /* SNH 2026-12-25: USD GIFTS THE HOST CONFIRMS (spec-13). BEFORE: a report to the host only, never in the chat.
     usdAsk: the host's own prompt, one gift at a time ("1 of N"), over the stream. No tap outside is needed: it covers nothing the
     host must reach, and Escape or "Not received" both clear it (Escape only sets it aside until the next claim).
     usdOn: the line everyone sees, with the bag's gold bloom and ka-ching. */
  function usdOn(d, id, backlog) {
    var C = S.cm; if (!C || !d) return;
    var key = "usd:" + id; C.usdSeen = C.usdSeen || {}; if (C.usdSeen[key]) return; C.usdSeen[key] = 1;
    cmAdd({ kind: "gift", usd: true, user: { name: d.name }, text: d.text, at: new Date().toISOString() });
    if (backlog) return;
    if (C.host) S.usdIn = Math.round(((S.usdIn || 0) + (Number(String(d.amount || "").replace(/[^\d.]/g, "")) || 0)) * 100) / 100;
    if (window.BFLiveBag) window.BFLiveBag.gift("usd");
  }
  /* what is still waiting; a read that fails is tried three more times, 2 s apart, so no gift is lost to one bad moment */
  function usdWaiting(C, n) {
    function again() { if (n < 3 && S.cm === C) setTimeout(function () { usdWaiting(C, n + 1); }, 2000); }
    /* GIFT 2026-12-28: with gifts on, the one queue holds both. BEFORE: always /usd-claims */ call("GET", "/api/live/" + encodeURIComponent(C.id) + (C.flags && C.flags.usd_gifts === true ? "/gift-claims" : "/usd-claims")).then(function (r) { if (S.cm !== C) return; if (r.ok) usdAsk(r.body.pending); else if (r.status !== 404) again(); }, again);
  }
  /* GIFT 2026-12-28: a gift in the same queue and the same prompt, with its picture, name and how many. BEFORE: only the bag's USD, usdAsk(list). */
  function usdAsk(list, tried) {
    var W = S.cm, retry = function () { if (S.cm === W) usdAsk(list, true); };
    if (!tried && W && W.host && Array.isArray(list) && list.length && list[0].kind === "gift" && !window.BFLiveGifts) { liveGiftsJs().then(retry, retry); return; }
    var C = S.cm, old = document.getElementById("bflvConf"); if (old) old.remove();
    document.removeEventListener("keydown", usdKey);
    if (!C || !C.host || !S.root || !Array.isArray(list) || !list.length) return;
    var g = list[0], gift = g.kind === "gift", box = document.createElement("div");
    box.id = "bflvConf"; box.className = "bflv-conf"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "A USD gift to confirm. Only you can see this.");
    box.innerHTML = '<div class="only"><i></i>ONLY YOU CAN SEE THIS</div>' + (list.length > 1 ? '<span class="q">1 of ' + list.length + '</span>' : "") +
      (gift ? '<div class="bfgx-q">' + (window.BFLiveGifts ? window.BFLiveGifts.pic(g.gift) : "") + '<span>' : "") +
      '<b>' + esc(g.name) + ' says they sent ' + (gift ? esc(g.gift_name) + (g.qty > 1 ? " x" + Number(g.qty) : "") + ", " : "") + esc(g.amount) + '</b><span class="s">By ' + esc(g.provider) + '. Check your ' + esc(g.provider) + ' app, then confirm.</span>' +
      (gift ? '</span></div>' : "") +
      '<div class="row"><button type="button" data-usd="0">Not received</button><button type="button" class="yes" data-usd="1">Received</button></div><span class="s" role="status"></span>';
    Array.prototype.forEach.call(box.querySelectorAll("[data-usd]"), function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        Array.prototype.forEach.call(box.querySelectorAll("button"), function (x) { x.disabled = true; });
        call("POST", "/api/live/" + encodeURIComponent(C.id) + (gift ? "/gift-claims/" : "/usd-claims/") + encodeURIComponent(g.id) + "/decide", { received: b.getAttribute("data-usd") === "1" }).then(function (r) {
          if (S.cm !== C) return;
          if (r.ok || r.status === 409) { usdAsk(r.ok ? r.body.pending : list.slice(1)); return; }
          throw new Error((r.body && r.body.error) || TEXT.loadErr);
        }).catch(function (err) { Array.prototype.forEach.call(box.querySelectorAll("button"), function (x) { x.disabled = false; }); box.lastChild.textContent = (err && err.message) || TEXT.loadErr; });
      });
    });
    (S.dk && document.getElementById("bfdkPlayer") || S.root).appendChild(box);
    document.addEventListener("keydown", usdKey);
  }
  function usdKey(e) { if (e.key !== "Escape") return; var b = document.getElementById("bflvConf"); document.removeEventListener("keydown", usdKey); if (b) { e.stopPropagation(); b.remove(); } }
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
    var b = document.createElement("button"); b.type = "button"; b.className = "bflv-c" + (d.kind === "tip" || d.kind === "gift" ? " is-gold" : "") + (d.usd ? " is-usd" : "") /* SNH 2026-12-25: a USD line. BEFORE: none */; b.setAttribute("data-lvc", d.cid || "");
    b.innerHTML = "<b>" + esc(d.user && d.user.name) + "</b>&nbsp; " + (d.app ? '<span data-i18n-yes>' + esc(d.text) + '</span>' : esc(d.text)); b._d = d;   // GIFT 2026-12-28: a USD gift's line is the app's own words, so it is translated. BEFORE: esc(d.text) always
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
  /* ══ MUSIC 2026-12-31: MUSIC BEHIND A LIVE (bf-sounds.js LiveMusic, loaded only when the Live says sounds are on). The host: a Music row
     in Tools under Product (on a desktop, after Pin product), the sheet, and the sound mixed into what the encoder hears. Everyone: the
     credit line. The guests' voices and each guest's mix-minus (gMix) are not touched. BEFORE: none ══ */
  var soundsP = null;
  function soundsJs() {
    if (window.BFSounds) return Promise.resolve(window.BFSounds);
    return soundsP = soundsP || new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-sounds.js"; s.onload = function () { ok(window.BFSounds); }; s.onerror = function () { soundsP = null; no(new Error("sounds")); }; document.head.appendChild(s); });
  }
  function musicHello(C, d) {
    soundsJs().then(function (B) {
      if (S.cm !== C) return;
      if (!C.host) { B.nowLine(d.music || null, null); return; }
      var h = S.host; if (!h) return;
      if (!h.music) h.music = new B.LiveMusic({ host: h, id: C.id, sheet: sheet, close: closeSheet });
      musicRow(B); h.music.server(d.music, true); B.nowLine(h.music.now, function () { return h.music.level(); });
    }).catch(function () { /* the Live goes on without it */ });
  }
  function musicRow(B) {
    if (!S.root || S.root.querySelector('[data-lv="music"]')) return;
    var p = S.root.querySelector('#bflvTpop [data-lv="product"]'), w = S.root.querySelector('.bfdk-hbar [data-lv="product"]');
    if (p) p.insertAdjacentHTML("afterend", toolItem("music", B.noteSvg(22, 2), "Music"));
    if (w) w.insertAdjacentHTML("afterend", '<button type="button" class="bfdk-hb" data-lv="music">Music</button>');
  }
  function musicOn(C, m) {
    soundsJs().then(function (B) {
      if (S.cm !== C) return;
      if (C.host) { if (S.host && S.host.music) S.host.music.server(m, false); } else B.nowLine(m || null, null);
    }).catch(function () { /* no line */ });
  }
  function musicOff() { if (S.host && S.host.music) { S.host.music.stop(true); S.host.music = null; } if (window.BFSounds) window.BFSounds.nowLine(null); }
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
    // NAMED (Dec 14 2026, MGC): no photo in Grid with guests on. BEFORE: var p = h.lay.photo;
    var p = gGrid(h) ? null : h.lay.photo; if (!p) { ph.hidden = true; ph.classList.remove("is-sel"); return; }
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
    var fw = h.cv ? h.cv.width : VIDEO.width, fh = h.cv ? h.cv.height : VIDEO.height;   // NAMED (Dec 16 2026, LDV): the frame's own size. BEFORE VIDEO.width and VIDEO.height in the two lines below
    var w = Math.min(Math.max(p.w * k, m.V.w * 0.06), fw * 3); k = w / p.w;
    var ax = (a.x - m.ox) / m.s, ay = (a.y - m.oy) / m.s, bx = (b.x - m.ox) / m.s, by = (b.y - m.oy) / m.s;
    p.x = bx - (ax - p.x) * k; p.y = by - (ay - p.y) * k; p.w = w; p.h = p.h * k;
    p.x = Math.min(Math.max(p.x, -p.w / 2), fw - p.w / 2); p.y = Math.min(Math.max(p.y, -p.h / 2), fh - p.h / 2);
    phPlace();
  }
  window.addEventListener("resize", phPlace);
  /* ══ NAMED (Dec 7 2026, LT): the camera zoom's gestures (LZPinch, LZCorner). In Split and Corner a finger on the camera's box pinches the picture around
     the point between the fingers and drags it; a finger on the photo is the photo's (it sits over the stage and keeps its own touches).
     Full ignores them. The outline, hint and Reset show while adjusting and hide CAM_HIDE_MS after the last touch. ══ */
  function camBox() {
    // NAMED (Dec 14 2026, MGC): + gGrid(h): Grid replaces the camera layouts. BEFORE: ... || h.lay.cam === "full") return null;
    var h = S.host; if (!h || !h.live || !h.lay || h.lay.cam === "full" || gGrid(h)) return null;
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
    if (k !== "full" && h.fz && h.fz.k > 1) fzSet(1, false);   // NAMED (Dec 19 2026, LX): leaving Full puts its zoom back to 1x. BEFORE none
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
    /* PIFX 2026-12-21: the sheet opens with "On screen": Show my donation bag (a paid member's; the server says so to anyone else).
       BEFORE: the sheet opened with the pin title */
    sheet('<h2 class="bflv-h" style="margin:0 0 8px">On screen</h2><div class="bflv-lrow bflv-onrow"><span style="flex:1;min-width:0"><b>Show my donation bag <span class="bflv-paid">PAID</span></b>' +
      /* FIX2 2026-12-29: the bag takes real money only. BEFORE: "Viewers tap it to send you BizCash or money." */ '<span class="bflv-muted">Viewers tap it to send you real money (USD).</span></span><button type="button" class="bflv-sw" role="switch" data-lv="bagtoggle" aria-checked="' + String(!!S.bagOn) + '" aria-label="Show my donation bag"></button></div>' +
      '<h2 class="bflv-h" style="margin:14px 0 4px">' + TEXT.pinTitle + '</h2><p class="bflv-tsub">' + TEXT.pinSub + '</p><div id="bflvPins"></div>' +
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

  /* ══ NAMED (Dec 19 2026, LX, the owner's "Share your Live mock-up"): SHARE YOUR LIVE, the host's own. The host bar's Share (phone; the
     desktop host bar's too) opens a sheet (a centred card on desktop) with the Live's card (the cover, "<name> is live", the title).
     Send in BizForce: the host's recent chats, then followers (or a search for anyone); several may be chosen; Send posts one ordinary
     message each (POST /api/messages with live_id; every rule of a message applies, blocks either way included), which the Inbox
     draws as a Live card. Outside BizForce: Copy link, Text (sms:), Email (mailto: with the title and link) and More (the phone's own
     share menu, only where navigator.share exists). The link is the one viewers share (shareLink). BEFORE: none ══ */
  function lxShareBtn() { return '<div class="bflv-xsw"><button type="button" class="bflv-xsbtn" id="bflvXsBtn" data-lv="lxshare" aria-label="' + esc(TEXT.lxShareTitle) + '">' + ICON.share + '</button><span class="bflv-tlbl" aria-hidden="true">' + TEXT.lxShareWord + '</span></div>'; }
  function lxLine(h) { var t = h.info && h.info.title; return TEXT.lxIsLive(lxMe().name) + (t ? ": " + t : ""); }
  function lxShare() {
    var h = S.host; if (!h || !h.live || !h.id) return null;
    var me = lxMe(), info = h.info || {}, url = shareLink(h.id), line = lxLine(h), pic = /^https:\/\//.test(info.cover_url || "") ? info.cover_url : me.avatar_url;
    S.lx = { sel: {}, order: [], base: null, q: "", seq: 0 };
    var s = sheet('<div class="bflv-xshead"><h2 class="bflv-xsh">' + TEXT.lxShareTitle + '</h2><button type="button" class="bflv-xsx" data-lv="sheetclose" aria-label="' + TEXT.close + '">' + ICON.x + '</button></div>' +
      '<div class="bflv-xscard"><span class="bflv-xsth">' + (pic ? '<img src="' + esc(pic) + '" alt="">' : esc(initials(me.name))) + '<span class="bflv-tag">LIVE</span></span>' +
      '<span><b>' + esc(TEXT.lxIsLive(me.name)) + '</b><span class="bflv-xsct">' + esc((info.title ? info.title + ". " : "") + TEXT.lxTapWatch) + '</span></span></div>' +
      '<div class="bflv-xsl">' + TEXT.lxSendIn + '</div>' +
      '<input class="bflv-xsq" id="bflvXsQ" type="search" placeholder="' + TEXT.lxSearch + '" aria-label="' + TEXT.lxSearch + '" autocomplete="off" maxlength="80">' +
      '<div class="bflv-xsp" id="bflvXsP" role="group" aria-label="' + TEXT.lxSendIn + '"></div>' +
      '<button type="button" class="bflv-xssend" id="bflvXsSend" data-lv="lx-send" disabled>' + TEXT.lxSend + '</button>' +
      '<p class="bflv-xsm" id="bflvXsMsg" role="status"></p>' +
      '<div class="bflv-xsl" style="margin-top:18px">' + TEXT.lxOutside + '</div><div class="bflv-xso">' +
      '<button type="button" class="bflv-xsoo" data-lv="lx-copy"><i>' + ICON.link + '</i>' + TEXT.lxCopy + '</button>' +
      '<a class="bflv-xsoo" id="bflvXsSms" href="' + esc("sms:?&body=" + encodeURIComponent(line + " " + url)) + '"><i>' + ICON.sms + '</i>' + TEXT.lxText + '</a>' +
      '<a class="bflv-xsoo" id="bflvXsMail" href="' + esc("mailto:?subject=" + encodeURIComponent(line) + "&body=" + encodeURIComponent(line + "\n" + url)) + '"><i>' + ICON.mail + '</i>' + TEXT.lxEmail + '</a>' +
      (typeof navigator.share === "function" ? '<button type="button" class="bflv-xsoo" id="bflvXsMore" data-lv="lx-more"><i>' + ICON.more + '</i>' + TEXT.lxMore + '</button>' : "") +
      '</div>');
    s.classList.add("bflv-xs"); s.setAttribute("aria-label", TEXT.lxShareTitle);
    var q = s.querySelector("#bflvXsQ");
    q.addEventListener("input", function () { clearTimeout(S.lx.qt); S.lx.qt = setTimeout(function () { lxFind(q.value); }, 250); });
    lxDraw();
    return lxBase().then(function () { return s; });
  }
  /* The first people shown: recent chats first, then followers (blocked people never come back from either). */
  function lxBase() {
    var L = S.lx, meId = lxMe().id, seq = L.seq;
    var chats = call("GET", "/api/inbox/conversations").then(function (r) { return r.ok ? (r.body.conversations || []).map(function (c) { var p = c.person || {}; return { id: c.other_id, name: p.name, avatar_url: p.avatar_url }; }) : []; }).catch(function () { return []; });
    var fols = meId ? call("GET", "/api/follows/" + encodeURIComponent(meId) + "/followers").then(function (r) { return r.ok ? (r.body.people || []).map(function (p) { return { id: p.user_id, name: p.name, avatar_url: p.avatar_url }; }) : []; }).catch(function () { return []; }) : Promise.resolve([]);
    return Promise.all([chats, fols]).then(function (x) {
      if (S.lx !== L) return;
      var seen = {}, out = [];
      x[0].concat(x[1]).forEach(function (p) { if (p && p.id && p.id !== meId && !seen[p.id]) { seen[p.id] = true; out.push(p); } });
      L.base = out; if (L.seq === seq && !L.q) { L.shown = out; lxDraw(); }
    });
  }
  /* A search for anyone (GET /api/search, people; two characters or more), else the first people again. */
  function lxFind(text) {
    var L = S.lx; if (!L) return null;
    var t = String(text || "").trim(); L.q = t; var seq = ++L.seq;
    if (t.length < 2) { L.shown = L.base || []; lxDraw(); return Promise.resolve(L.shown); }
    return call("GET", "/api/search?scope=people&q=" + encodeURIComponent(t)).then(function (r) {
      if (S.lx !== L || L.seq !== seq) return null;
      var meId = lxMe().id;
      L.shown = r.ok ? (r.body.items || []).filter(function (p) { return p.user_id !== meId && !p.mine; }).map(function (p) { return { id: p.user_id, name: p.name, avatar_url: p.avatar_url }; }) : [];
      lxDraw(); return L.shown;
    }).catch(function () { return null; });
  }
  function lxDraw() {
    var L = S.lx, box = document.getElementById("bflvXsP"), send = document.getElementById("bflvXsSend"); if (!L || !box) return;
    var shown = (L.shown || []).slice(0, 8), ids = shown.map(function (p) { return p.id; });
    var chosen = L.order.filter(function (id) { return ids.indexOf(id) === -1; }).map(function (id) { return L.sel[id]; });
    var all = chosen.concat(shown);
    box.innerHTML = all.length ? all.map(function (p) {
      var first = String(p.name || "").trim().split(/\s+/)[0] || "";
      return '<button type="button" class="bflv-xspp" data-lxp="' + esc(p.id) + '" aria-pressed="' + (!!L.sel[p.id]) + '" aria-label="' + esc(p.name || "") + '"><i class="bflv-xsring">' + avatar(p, 50) + '</i><span>' + esc(first) + '</span></button>';
    }).join("") : (L.base || L.q ? '<span class="bflv-muted">' + TEXT.lxNoPeople + '</span>' : "");
    var k = L.order.length;
    if (send) { send.disabled = !k || !!L.sending; send.textContent = k ? TEXT.lxSendTo(k) : TEXT.lxSend; }
  }
  function lxPick(b) {
    var L = S.lx; if (!L || L.sending) return null;
    var id = b.getAttribute("data-lxp"), p = (L.shown || []).concat(L.order.map(function (x) { return L.sel[x]; })).filter(function (x) { return x && x.id === id; })[0];
    if (!p) return null;
    if (L.sel[id]) { delete L.sel[id]; L.order = L.order.filter(function (x) { return x !== id; }); } else { L.sel[id] = p; L.order.push(id); }
    lxDraw(); return !!L.sel[id];
  }
  /* One message per person chosen, one after the other; the sheet closes when any was sent. */
  function lxSend() {
    var L = S.lx, h = S.host; if (!L || !h || !h.id || !L.order.length || L.sending) return Promise.resolve(null);
    L.sending = true; lxDraw();
    var ids = L.order.slice(), content = lxLine(h) + "\n" + shareLink(h.id), ok = 0, firstErr = null;
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        return call("POST", "/api/messages", { receiver_id: id, content: content, live_id: h.id }).then(function (r) { if (r.ok) ok++; else if (!firstErr) firstErr = r.body.error || null; })
          .catch(function () { /* counted as not sent */ });
      });
    });
    return chain.then(function () {
      L.sending = false;
      if (!ok) { var m = document.getElementById("bflvXsMsg"); if (m) m.textContent = ids.length === 1 && firstErr ? firstErr : TEXT.lxSentNone; lxDraw(); return { sent: 0, of: ids.length }; }
      closeSheet(); S.lx = null;
      cmRefused(ok === ids.length ? TEXT.lxSent(ok) : TEXT.lxSentSome(ok, ids.length), true);
      return { sent: ok, of: ids.length };
    });
  }
  function lxCopy() {
    var h = S.host, m = document.getElementById("bflvXsMsg"); if (!h || !h.id) return "none";
    var url = shareLink(h.id);
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(function () { if (m) m.textContent = TEXT.lxCopied; }, function () { if (m) m.textContent = url; }); return "copy"; }
    if (m) m.textContent = url; return "shown";
  }
  function lxMore() {
    var h = S.host; if (!h || !h.id || typeof navigator.share !== "function") return "none";
    var line = lxLine(h);
    navigator.share({ title: line, text: line, url: shareLink(h.id) }).catch(function () { /* closed */ });
    return "share";
  }

  /* ══ NAMED (Dec 19 2026, LX, the owner's "Live camera zoom mock-up"): THE FULL CAMERA'S ZOOM, a phone host live in Full. Two fingers on
     the picture pinch from 1x to FZ_MAX (5x); the readout (2.4x) shows while pinching and FZ_SHOW_MS after; the chip shows the level while
     zoomed; a double-tap goes back to 1x. Where the camera's track offers zoom (getCapabilities().zoom), applyConstraints zooms the camera
     itself up to its own limit and the rest is a centred crop in the composite (coverZoom); without it the whole zoom is the crop. Either
     way it is in the stream, so viewers see what the host sees. Only touches on the picture itself count, and while two fingers are down
     (and FZ_GUARD_MS after) no tap reaches anything else: no comment, like, menu or swipe. Leaving Full puts it back to 1x. Split and
     Corner keep their own framing (camWire) and desktop its Adjust camera, unchanged. BEFORE: Full had no zoom. ══ */
  var FZ_MAX = 5, FZ_SHOW_MS = 700, FZ_TAP_MS = 300, FZ_GUARD_MS = 400;
  function lxZoomHtml() { return '<div class="bflv-zx" id="bflvZx" aria-hidden="true" hidden>1.0x</div><span class="bflv-zc" id="bflvZc" role="status" hidden>1.0x</span>'; }
  function fzOn() { var h = S.host; return !!(h && h.live && !h.wide && h.lay && h.lay.cam === "full" && !gGrid(h)); }
  function fzCaps(h) {
    var t = h && h.stream && h.stream.getVideoTracks ? h.stream.getVideoTracks()[0] : null;
    var c = t && typeof t.getCapabilities === "function" ? t.getCapabilities() : null;
    if (!c || !c.zoom || typeof c.zoom.max !== "number") return null;
    var min = typeof c.zoom.min === "number" && c.zoom.min > 0 ? c.zoom.min : 1;
    return c.zoom.max > min ? { t: t, min: min, max: c.zoom.max } : null;
  }
  function fzApply(h, c, v) {
    h.fzWant = v; if (h.fzBusy) return;
    h.fzBusy = true;
    var want = v;
    Promise.resolve().then(function () { return c.t.applyConstraints({ advanced: [{ zoom: want }] }); }).then(function () {
      h.fzBusy = false; if (h.fzWant !== want) fzApply(h, c, h.fzWant);
    }, function () {
      h.fzBusy = false; h.fzNoHw = true;
      if (h.fz) { h.fz.hw = 1; h.fz.crop = h.fz.k; h.fz.real = false; }
    });
  }
  /* The zoom to k (1 to FZ_MAX): the camera's own part and the crop. Returns the level. */
  function fzSet(k, show) {
    var h = S.host; if (!h) return 1;
    k = Math.min(Math.max(Number(k) || 1, 1), FZ_MAX); if (k < 1.02) k = 1;
    var c = h.fzNoHw ? null : fzCaps(h), hw = 1;
    if (c) { hw = Math.min(k, c.max / c.min); fzApply(h, c, c.min * hw); }
    h.fz = { k: k, hw: hw, crop: k / hw, real: !!c };
    fzShow(show);
    return k;
  }
  function fzShow(show) {
    var h = S.host, k = (h && h.fz && h.fz.k) || 1, x = document.getElementById("bflvZx"), c = document.getElementById("bflvZc");
    // the readout is display:none (hidden) while unused: an invisible layer over the stage changed the dimmed screens by a rounding step
    if (x) { x.textContent = TEXT.lxZoom(k); if (show) { x.hidden = false; void x.offsetWidth; x.classList.add("is-on"); clearTimeout(S.fzT); clearTimeout(S.fzT2);
      S.fzT = setTimeout(function () { x.classList.remove("is-on"); S.fzT2 = setTimeout(function () { if (!x.classList.contains("is-on")) x.hidden = true; }, 220); }, FZ_SHOW_MS); } }
    if (c) { c.textContent = TEXT.lxZoom(k); c.hidden = k < 1.05; }
  }
  function fzWire() {
    var st = document.getElementById("bflvStage"); if (!st || st.getAttribute("data-fz")) return;
    st.setAttribute("data-fz", "1");
    var pts = {}, d0 = 0, k0 = 1, tap = null, lastTap = 0;
    function mine(e) { var t = e.target; return t === st || (t && (t.id === "bflvComp" || t.tagName === "VIDEO") && t.parentNode === st); }
    function n() { return Object.keys(pts).length; }
    function dist() { var l = Object.keys(pts).map(function (k) { return pts[k]; }); return l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0; }
    st.addEventListener("pointerdown", function (e) {
      if (!fzOn() || !mine(e)) return;
      e.preventDefault(); try { st.setPointerCapture(e.pointerId); } catch (z) { /* not captured */ }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (n() === 2) { d0 = dist(); k0 = (S.host.fz && S.host.fz.k) || 1; S.fzPinch = true; tap = null; lastTap = 0; }
      else if (n() === 1) tap = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    st.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (n() > 1 && d0 > 0) { e.preventDefault(); fzSet(k0 * dist() / d0, true); }
      else if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) tap = null;
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (n() < 2) d0 = 0;
      if (n()) return;
      if (S.fzPinch) { S.fzPinch = false; S.fzEnd = performance.now(); tap = null; return; }
      var now = performance.now();
      if (tap && e.type === "pointerup" && now - tap.t < 250) {
        if (now - lastTap < FZ_TAP_MS) { lastTap = 0; if (S.host && S.host.fz && S.host.fz.k > 1) fzSet(1, true); S.fzEnd = now; }
        else lastTap = now;
      }
      tap = null;
    }
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  }
  // While two fingers are down, and just after, a tap reaches nothing else (no comment, like, menu or swipe).
  document.addEventListener("click", function (e) {
    if (!S.host || !S.host.live || S.host.wide) return;
    if (S.fzPinch || (S.fzEnd && performance.now() - S.fzEnd < FZ_GUARD_MS)) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  /* ══ NAMED (Dec 14 2026, MGC): LIVE GUESTS (boards guests-1.png, guests-2.png; the Dec 6 MG-READ2 design and prototype; the backend's
     lib/liveGuests.js, migrations 223 and 224). Up to GMAX guests. The host's phone is the hub: each guest sends camera and mic to the
     host by WebRTC (signalling over the live's own event stream, POST /api/live/:id/signal), the host draws everyone into the one
     composite every viewer already gets (Host.prototype.compose), and sends each guest a return feed: the composite at G_RET and a
     mix-minus sound (the host and every other guest, never the guest's own voice). When the host's phone cannot start another video
     encoder (a send that never encodes, or adding it fails), that guest gets sound only and watches the ordinary stream.
     Layouts: Boxes (the default; the Dec 6 Corner stack: the host's screen as it is, guests in small boxes down the right side,
     which the host may drag, kept clear of the comments, Tip, Share, Gifts and the product card) and Grid (1 guest side by side,
     2 or 3 a 2 x 2 grid; it replaces the camera layouts and the photo while guests are on). Name tags, the cyan HOST tag (Grid) and a
     red mic when muted are drawn into the stream, so every viewer sees them. No relay at launch: a guest whose network blocks a direct
     connection sees "Can't connect right now" after G_CONNECT_MS and stays a viewer (the server counts it). ══ */
  var GMAX = 3, G_CONNECT_MS = 20000, G_STALL_MS = 6000, G_RET = { w: 360, h: 640, bps: 500000 }, G_SEND_BPS = 600000;
  var GREF = { w: 390, h: 844 };
  var GBOX = { w: 104, h: 150, right: 12, top: 111, gap: 8 };
  var GCLEAR = { top: 104, bottom: 648, side: 12, leftX: 270, leftBottom: 484 };
  var GGRID1 = [[8, 100, 185, 427], [197, 100, 185, 427]];
  /* NAMED (Dec 14 2026, MGCB, the owner's choice B): the 2 x 2 tiles end above the comment list at its tallest, so no name tag or muted mic
     is ever under the comments. The list is at most 200 px tall, 80 px up for viewers (12 to 182 px across) and 90 px up for the host (12 to
     262 px, over the right column too), plus a 34 px home bar on iPhones. In these 844-high units its highest top is, for the host: 530 at
     360 x 780, 554 at 390 x 844 (520 with the home bar), 581 at 430 x 932 (550). Rows at 100 and 314, 208 tall, ending at 522; each tag
     ends 6 above its tile's bottom, at 516. BEFORE [[8, 100, 185, 296], [197, 100, 185, 296], [8, 402, 185, 296], [197, 402, 185, 296]]
     (ending at 698). */
  var GGRID4 = [[8, 100, 185, 208], [197, 100, 185, 208], [8, 314, 185, 208], [197, 314, 185, 208]];
  /* NAMED (Dec 14 2026, FX2, the owner's 6 px rule): the 2 x 2 tiles are sized from the host's real screen, so the bottom row ends at least
     6 px above the top of the comment list at its tallest (the host's: 90 px up plus the home bar, 200 px tall; a viewer's is 10 px lower)
     on every screen, the smallest iPhones too. A screen maps the boards' 844 units onto its height (sh * y / 844), so the row may end at
     844 * (sh - 90 - bar - 200 - 6) / sh; rows stay at 100 and 6 apart, the tiles never taller than GGRID4's 208 (360 x 780, 390 x 844 and
     430 x 932 with no home bar get GGRID4 itself, unchanged). At 390 x 844 with a 34 px home bar they are 204; 375 x 812 197 (215 is
     capped to 208 with none); 375 x 667 181 (160 with a bar). Never under 140: there (screens under about 545 px tall, 608 with a home bar)
     they stay 140 and the bottom row's name tags and muted mics go to the top of their tiles. BEFORE always GGRID4 (208), tags at the bottom. */
  var GGRID_MIN = 140, GGRID_LIST = { bottom: 90, maxH: 200, gap: 6 };
  /* NAMED (Dec 15 2026, FX3): with a product pinned (#bflv.has-prod) the host's comment list sits 200 px up, not 90 (a viewer's 152, not 80,
     so the host's is still the higher), above the 80 px card; the tiles end 6 px above that list's tallest top. Grid with 1 guest: that
     raised list reaches its tiles (at 390 x 844 its top is at 444 in these units, the tags at 521), so with a product pinned they are sized
     by the same rule (never taller than 427; under 140 they stay 140 and every tag goes on top). With no product pinned nothing changes:
     GGRID4 and GGRID1 themselves at the sizes where they fit. BEFORE gGrid4For(sw, sh, bar) used 90 always; GGRID1 was never sized. */
  var GGRID_PROD_BOTTOM = 200;
  function gGridEnd(sh, bar, prod) { return GREF.h * (sh - (prod ? GGRID_PROD_BOTTOM : GGRID_LIST.bottom) - (bar > 0 ? bar : 0) - GGRID_LIST.maxH - GGRID_LIST.gap) / sh; }
  function gGrid4For(sw, sh, bar, prod) {
    if (!(sw > 0) || !(sh > 0)) return { cells: GGRID4, tagTop: false };
    var end = gGridEnd(sh, bar, prod);
    var h = Math.min(GGRID4[0][3], Math.floor((end - GGRID4[0][1] - 6) / 2)), tagTop = h < GGRID_MIN;
    if (tagTop) h = GGRID_MIN;
    if (h === GGRID4[0][3]) return { cells: GGRID4, tagTop: false };
    var y2 = GGRID4[0][1] + h + 6;
    return { cells: [[8, GGRID4[0][1], 185, h], [197, GGRID4[0][1], 185, h], [8, y2, 185, h], [197, y2, 185, h]], tagTop: tagTop };
  }
  /* NAMED (Dec 15 2026, FX4): Grid with 1 guest is sized from the real screen with no product pinned too, by the same 6 px rule (the
     tiles end 6 px above the host's comment list at its tallest, 90 px up plus the home bar), so no tag is under a full list on the SE,
     the mini with the home bar or 390 x 844 with the home bar; GGRID1 itself where it already clears. BEFORE
     if (!prod || !(sw > 0) || !(sh > 0)) return { cells: GGRID1, tagTop: false }; (GGRID1 always with no product) */
  function gGrid1For(sw, sh, bar, prod) {
    if (!(sw > 0) || !(sh > 0)) return { cells: GGRID1, tagTop: false };
    var h = Math.min(GGRID1[0][3], Math.floor(gGridEnd(sh, bar, prod) - GGRID1[0][1])), tagTop = h < GGRID_MIN;
    h = tagTop ? GGRID_MIN : h;
    if (h === GGRID1[0][3]) return { cells: GGRID1, tagTop: false };
    return { cells: [[8, GGRID1[0][1], 185, h], [197, GGRID1[0][1], 185, h]], tagTop: tagTop };
  }
  /* NAMED (Dec 15 2026, FX4): the guest boxes' limits from the real layout. A screen maps the boards' 844 units onto its height
     (sh * y / 844, as viewOf does), so a box may end at 844 * (edge - 6) / sh, where edge is the top of the pinned product card (read from
     the card itself when it is shown, else its CSS: 108 px up plus the home bar, 80 tall) and of Tools, whichever is higher; on the left,
     6 px above the host's comment list at its tallest (90 px up, 200 with a product pinned, plus the home bar, 200 tall). Never lower than
     GCLEAR's 648 and 484, so where those already clear (and with no product pinned, where Tools is below 648) nothing changes.
     BEFORE the fixed GCLEAR.bottom 648 and GCLEAR.leftBottom 484 on every screen. */
  var GPROD_CARD = { bottom: 108, h: 80 };
  /* NAMED (Dec 16 2026, FX5, the owner's decision 2): the limits also carry leftX, the left-side drag line: 6 px right of the host's full
     comment list, in the boards' 390 units (a screen maps them onto its width, sw * x / 390, as viewOf does). The host's list is 12 px in
     and min(250 px, the screen less 90) wide, so it ends at 262 px on every phone here. A box whose left edge is left of leftX is on the
     list's side: a dragged box there stays above the list (gClamp), and a stack there narrows to clear it (gStack). Never under GCLEAR's
     270, so at 390 and 430 wide (where 270 already clears the list by 6 px or more) nothing changes; it is 291 at 360 wide and 279 at
     375. The comments never move. BEFORE function gBoxLimFor(sw, sh, bar, prod, cardTop, toolsTop) returned { bottom, leftBottom } only,
     and gClamp used GCLEAR.leftX (270) on every screen: 253 px at 360 wide (9 px over the list), 263.5 px at 375 (1.5 px clear). Its
     body below is unchanged, renamed gBoxLimY. */
  var GLIST_X = { left: 12, w: 250, room: 90 };
  function gBoxLimFor(sw, sh, bar, prod, cardTop, toolsTop) {
    var lim = gBoxLimY(sw, sh, bar, prod, cardTop, toolsTop);
    lim.leftX = sw > 0 && sh > 0 ? Math.max(GCLEAR.leftX, Math.ceil(GREF.w * (GLIST_X.left + Math.min(GLIST_X.w, sw - GLIST_X.room) + GGRID_LIST.gap) / sw)) : GCLEAR.leftX;
    return lim;
  }
  function gBoxLimY(sw, sh, bar, prod, cardTop, toolsTop) {
    if (!(sw > 0) || !(sh > 0)) return { bottom: GCLEAR.bottom, leftBottom: GCLEAR.leftBottom };
    var b = bar > 0 ? bar : 0, edge = prod ? (cardTop >= 0 ? cardTop : sh - GPROD_CARD.bottom - GPROD_CARD.h - b) : Infinity;
    if (toolsTop >= 0) edge = Math.min(edge, toolsTop);
    var listTop = sh - (prod ? GGRID_PROD_BOTTOM : GGRID_LIST.bottom) - b - GGRID_LIST.maxH;
    return { bottom: Math.min(GCLEAR.bottom, Math.floor(GREF.h * (edge - GGRID_LIST.gap) / sh)), leftBottom: Math.min(GCLEAR.leftBottom, Math.floor(GREF.h * (listTop - GGRID_LIST.gap) / sh)) };
  }
  /* The live limits: the card's and Tools' real tops on the host's stage (the card only while shown; hidden while typing, its CSS), at
     most twice a second, or at once on a resize or a pin or unpin. */
  function gBoxLim(h) {
    var st = h && h.stage, sw = st ? st.clientWidth : 0, sh = st ? st.clientHeight : 0, now = Date.now(), c = h && h.gLimC;
    var root = S.root, prod = !!(root && root.classList.contains("has-prod"));
    if (!c || c.sw !== sw || c.sh !== sh || c.prod !== prod || now - c.at > 500) {
      var top0 = st ? st.getBoundingClientRect().top : 0, cardTop = -1, toolsTop = -1;
      var pc = root && root.querySelector("#bflvProd"), tb = root && root.querySelector(".bflv-tbtn");
      if (prod && pc && !pc.hidden) { var pr = pc.getBoundingClientRect(); if (pr.height > 0) cardTop = pr.top - top0; }
      if (tb) { var tr = tb.getBoundingClientRect(); if (tr.height > 0) toolsTop = tr.top - top0; }
      /* PID 2026-12-20: on a phone Share your Live is above Tools, so the guests' corner keeps above it too. BEFORE: Tools only */
      var xs = root && root.querySelector(".bflv-xsw");
      if (xs && toolsTop !== -1) { var xr = xs.getBoundingClientRect(); if (xr.height > 0 && xr.top - top0 < toolsTop) toolsTop = xr.top - top0; }
      c = { sw: sw, sh: sh, prod: prod, at: now, lim: gBoxLimFor(sw, sh, gBar(), prod, cardTop, toolsTop) };
      if (h) h.gLimC = c;
    }
    return c.lim;
  }
  /* The home bar (env(safe-area-inset-bottom)), read from a hidden probe, at most twice a second. */
  function gBar() {
    var p = document.getElementById("bflvGsafe");
    if (!p) { p = document.createElement("i"); p.id = "bflvGsafe"; p.style.cssText = "position:absolute;left:0;top:0;width:1px;height:env(safe-area-inset-bottom, 0px)"; gHidden().appendChild(p); }
    return p.offsetHeight || 0;
  }
  /* NAMED (Dec 15 2026, FX3): one = Grid with 1 guest; a pinned product (read every frame, so a pin or unpin resizes at once) is part of
     the fit. BEFORE function gFitGrid(h), the 2 x 2 only, no product */
  function gFitGrid(h, one) {
    var st = h && h.stage, sw = st ? st.clientWidth : 0, sh = st ? st.clientHeight : 0, now = Date.now(), c = h && (one ? h.gFitC1 : h.gFitC);
    var root = S.root, prod = !!(root && root.classList.contains("has-prod"));
    if (!c || c.sw !== sw || c.sh !== sh || c.prod !== prod || now - c.at > 500) {
      var bar = gBar();
      if (!c || c.sw !== sw || c.sh !== sh || c.bar !== bar || c.prod !== prod) c = { sw: sw, sh: sh, bar: bar, prod: prod, fit: one ? gGrid1For(sw, sh, bar, prod) : gGrid4For(sw, sh, bar, prod) };
      c.at = now; if (h) { if (one) h.gFitC1 = c; else h.gFitC = c; }
    }
    return c.fit;
  }
  function gOk() { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  function gState() { return S.g || (S.g = { snap: null, waiting: 0, me: { state: null }, peers: {}, boxes: {}, menu: null, tab: "requests", sheet: null }); }
  function gOn() { var G = S.g; return G && G.snap && Array.isArray(G.snap.on) ? G.snap.on.slice(0, GMAX) : []; }
  function gSeated(uid) { return gOn().some(function (x) { return x.id === uid; }); }
  function gIce() {
    if (!S.gIce) S.gIce = call("GET", "/api/live/ice").then(function (r) { return r.ok && Array.isArray(r.body.iceServers) ? r.body.iceServers : []; })
      .catch(function () { S.gIce = null; return []; });
    return S.gIce;
  }
  function gSig(to, d) { var C = S.cm; if (!C) return Promise.resolve(); return call("POST", "/api/live/" + encodeURIComponent(C.id) + "/signal", { to: to, data: d }).catch(function () { /* the next try */ }); }
  function gFont() { try { return getComputedStyle(S.root || document.body).fontFamily || "sans-serif"; } catch (e) { return "sans-serif"; } }
  function gProfile(p) { return p && p.username ? "/seller.html?u=" + encodeURIComponent(p.username) : "/profile.html?id=" + encodeURIComponent(p && p.id || ""); }

  /* ── where the tiles go (in the 390 x 844 screen of the boards, mapped onto what the host's screen shows of the frame, as camRect does) ── */
  function gFrame(V, r) { return [V.x + V.w * r[0] / GREF.w, V.y + V.h * r[1] / GREF.h, V.w * r[2] / GREF.w, V.h * r[3] / GREF.h]; }
  /* The Corner stack: down the right side from under the top bar; with the host's camera in Corner right it starts under that box,
     smaller, so nothing overlaps. */
  /* NAMED (Dec 15 2026, FX4): lim (gBoxLim) is where the boxes must end; where n boxes at their size would pass it they shrink to fit,
     never under 72 x 104 (GBOX_MIN). With no lim, GCLEAR's 648 as before. BEFORE function gStack(n, cam), always 104 x 150 (Corner right:
     the GMAX-box size fitted to 648) */
  var GBOX_MIN = { w: 72, h: 104 };
  // NAMED (Dec 16 2026, FX5, the owner's decision 1): the floor and gap of the one Corner right stack that cannot clear the card at 72 x 104. BEFORE (none)
  var GBOX_SE = { w: 64, h: 92, gap: 7 };
  function gStack(n, cam, lim) {
    var out = [], top = GBOX.top, w = GBOX.w, h = GBOX.h, bottom = lim ? lim.bottom : GCLEAR.bottom;
    if (cam === "right") { top = 265; h = Math.floor((GCLEAR.bottom - top - GBOX.gap * (GMAX - 1)) / GMAX); w = Math.round(h * GBOX.w / GBOX.h); }
    if (n > 0 && top + n * h + (n - 1) * GBOX.gap > bottom) { h = Math.max(GBOX_MIN.h, Math.floor((bottom - top - (n - 1) * GBOX.gap) / n)); w = Math.max(GBOX_MIN.w, Math.round(h * GBOX.w / GBOX.h)); }
    /* NAMED (Dec 16 2026, FX5, the owner's decision 1): the one stack that cannot clear the card at 72 x 104 (the camera in Corner right,
       GMAX guests, under the camera from 265; the SE with the home bar and a product pinned, where the boxes may end at 555) may shrink
       to GBOX_SE, 64 x 92, and only where 92 does not fit with the 8 gaps, its gaps close to 7 (the owner's choice, Dec 16 2026): three
       64 x 92 boxes end at 555, 6.4 px above the card. Everywhere else the 72 x 104 floor and the 8 gaps stay. BEFORE (none: the
       72 x 104 floor won, and the third box reached 593, 23.6 px over the card) */
    var gap = GBOX.gap;
    if (lim && cam === "right" && n === GMAX && top + n * h + (n - 1) * gap > bottom) {
      h = Math.floor((bottom - top - (n - 1) * gap) / n);
      if (h < GBOX_SE.h) { gap = GBOX_SE.gap; h = Math.floor((bottom - top - (n - 1) * gap) / n); }
      h = Math.max(GBOX_SE.h, h); w = Math.max(GBOX_SE.w, Math.round(h * GBOX.w / GBOX.h));
    }
    /* NAMED (Dec 16 2026, FX5, the owner's decision 2): where the stack reaches the host's comment list's side (its last box ends below
       lim.leftBottom) and its left edge is left of lim.leftX, its boxes narrow, keeping their shape, so every left edge is at least 6 px
       right of the full list, never under 72 x 104: 87 x 126 at 360 wide, 99 x 143 at 375. Where the stack already clears (390 and 430
       wide), the same stack as before. BEFORE (none: at 360 wide the boxes overlapped a full list's right 9 px) */
    var lx = lim && lim.leftX > GCLEAR.leftX ? lim.leftX : GCLEAR.leftX, wMax = GREF.w - GBOX.right - lx;
    if (n > 0 && w > wMax && top + n * h + (n - 1) * gap > (lim ? lim.leftBottom : GCLEAR.leftBottom)) {
      var hn = Math.floor((wMax + 0.5) * GBOX.h / GBOX.w);
      while (hn > 0 && Math.round(hn * GBOX.w / GBOX.h) > wMax) hn--;
      if (hn < h) { h = Math.max(Math.min(h, GBOX_MIN.h), hn); w = Math.max(Math.min(w, GBOX_MIN.w), Math.round(h * GBOX.w / GBOX.h)); }
    }
    // NAMED (Dec 16 2026, FX5): the gap (7 in decision 1's case). BEFORE top + i * (h + GBOX.gap)
    for (var i = 0; i < n; i++) out.push([GREF.w - GBOX.right - w, top + i * (h + gap), w, h]);
    return out;
  }
  /* A dragged box stays on the screen, under the top bar, above the product card and Tools, and clear of the comments on the left. */
  /* NAMED (Dec 15 2026, FX4): lim (gBoxLim) gives the real bottom and the bottom over the comments on the left. BEFORE
     function gClamp(x, y, w, h) with GCLEAR.bottom (648) and GCLEAR.leftBottom (484) */
  function gClamp(x, y, w, h, lim) {
    var bottom = lim ? lim.bottom : GCLEAR.bottom, leftBottom = lim ? lim.leftBottom : GCLEAR.leftBottom;
    // NAMED (Dec 16 2026, FX5, the owner's decision 2): the left-side drag line is lim.leftX (6 px right of the full list; 270 where that already clears). BEFORE GCLEAR.leftX always
    var leftX = lim && lim.leftX > GCLEAR.leftX ? lim.leftX : GCLEAR.leftX;
    x = Math.min(Math.max(x, GCLEAR.side), GREF.w - GCLEAR.side - w);
    y = Math.min(Math.max(y, GCLEAR.top), bottom - h);
    if (x < leftX && y + h > leftBottom) y = Math.max(GCLEAR.top, leftBottom - h);
    return [x, y];
  }
  /* Every tile in screen-of-the-boards units: { id, r, host, guest } */
  function gTiles(h) {
    var on = gOn(), G = S.g; if (!on.length || !G || !G.snap) return [];
    if (G.snap.layout === "grid") {
      // NAMED (Dec 14 2026, FX2): 2 or 3 guests take the cells fitted to the host's screen (gFitGrid), the bottom row's tags on top when they
      // are 140. BEFORE var cells = on.length === 1 ? GGRID1 : GGRID4 (and no tagTop)
      // NAMED (Dec 15 2026, FX3): 1 guest is fitted too (GGRID1 itself unless a product is pinned), its one row's tags (the host's too) on top
      // at 140. BEFORE var fit = on.length === 1 ? null : gFitGrid(h), cells = fit ? fit.cells : GGRID1, the host tile with no tagTop
      var one = on.length === 1, fit = gFitGrid(h, one), cells = fit.cells, out = [{ id: "host", r: cells[0], host: true, tagTop: !!(one && fit.tagTop) }];
      on.forEach(function (x, i) { out.push({ id: x.id, r: cells[i + 1], guest: x, tagTop: !!(fit.tagTop && (one || i + 1 >= 2)) }); });
      if (on.length === 2) out.push({ id: "empty", r: cells[3] });
      return out;
    }
    // NAMED (Dec 15 2026, FX4): the stack and a dragged box keep to the real limits (gBoxLim). BEFORE gStack(on.length, cam) and
    // gClamp(b.x, b.y, r[2], r[3]) with the fixed 648 and 484
    var lim = gBoxLim(h), st = gStack(on.length, h && h.lay ? h.lay.cam : "full", lim);
    return on.map(function (x, i) {
      var r = st[i].slice(), b = G.boxes[x.id];
      if (b) { var c = gClamp(b.x, b.y, r[2], r[3], lim); r[0] = c[0]; r[1] = c[1]; }
      return { id: x.id, r: r, guest: x };
    });
  }
  function gGrid(h) { var G = S.g; return !!(G && G.snap && G.snap.layout === "grid" && gOn().length && h && h === S.host); }

  /* ── drawing (the host's composite) ── */
  function gRound(g, r, k) { rounded(g, r, k); }
  /* NAMED (Dec 14 2026, FX2): top puts the tag 6 px down from the tile's top instead of 6 px up from its bottom (the 140 px Grid's bottom
     row). BEFORE function gTag(g, r, k, name, host, muted), y = r[1] + r[3] - 6 * k - th always */
  function gTag(g, r, k, name, host, muted, top) {
    var font = gFont(), fs = 11.5 * k, th = 20 * k, pad = 7 * k, x = r[0] + 6 * k, y = top ? r[1] + 6 * k : r[1] + r[3] - 6 * k - th;
    g.save();
    g.font = "700 " + fs + "px " + font; g.textBaseline = "middle";
    var hw = 0;
    if (host) { g.font = "800 " + (9 * k) + "px " + font; hw = g.measureText("HOST").width + 8 * k; g.font = "700 " + fs + "px " + font; }
    var mw = muted ? 20 * k : 0, room = Math.max(10 * k, r[2] - 12 * k - pad * 2 - hw - mw);
    if (g.measureText(name).width > room) { var cut = String(name); while (cut.length > 1 && g.measureText(cut + "...").width > room) cut = cut.slice(0, -1); name = cut.replace(/\s+$/, "") + "..."; }
    var nw = g.measureText(name).width;
    var w = pad + hw + nw + pad + mw;
    g.fillStyle = "rgba(5,7,15,.78)"; rounded(g, [x, y, w, th], th / 2); g.fill();
    var cx = x + pad;
    if (host) {
      g.fillStyle = "#22D3EE"; rounded(g, [cx, y + 4 * k, hw - 4 * k, th - 8 * k], 3 * k); g.fill();
      g.fillStyle = "#070B18"; g.font = "800 " + (9 * k) + "px " + font; g.fillText("HOST", cx + 2 * k, y + th / 2 + 0.5 * k);
      g.font = "700 " + fs + "px " + font; cx += hw;
    }
    g.fillStyle = "#FFFFFF"; g.fillText(name, cx, y + th / 2 + 0.5 * k);
    if (muted) {
      var mx = cx + nw + pad + 7 * k, my = y + th / 2, mr = 8 * k;
      g.fillStyle = "#E11D48"; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#FFFFFF"; g.lineWidth = 1.4 * k; g.lineCap = "round";
      g.beginPath(); rounded(g, [mx - 2 * k, my - 5 * k, 4 * k, 7 * k], 2 * k); g.stroke();
      g.beginPath(); g.moveTo(mx - 4 * k, my + 4.5 * k); g.lineTo(mx + 4 * k, my - 5.5 * k); g.stroke();
    }
    g.restore();
    return [x, y, w, th];
  }
  function gTile(g, r, k, src, sw, sh, z) {
    g.save(); rounded(g, r, 10 * k); g.clip();
    g.fillStyle = "#0B1022"; g.fillRect(r[0], r[1], r[2], r[3]);
    if (src && sw && sh) { if (z) camDraw(g, src, sw, sh, r, z); else cover(g, src, sw, sh, r); }
    g.restore();
    g.save(); g.strokeStyle = "rgba(34,211,238,.35)"; g.lineWidth = 1.5 * k; rounded(g, r, 10 * k); g.stroke(); g.restore();
  }
  function gGuestTile(g, t, V, k) {
    var r = gFrame(V, t.r), x = t.guest, p = S.g.peers[x.id], v = p && p.video;
    var live = v && v.readyState >= 2 && v.videoWidth;
    gTile(g, r, k, live ? v : null, live ? v.videoWidth : 0, live ? v.videoHeight : 0);
    if (!live || x.dropped) {
      g.save(); g.fillStyle = "rgba(0,0,0,.55)"; rounded(g, r, 10 * k); g.fill();
      g.fillStyle = "#E6EAF5"; g.font = "600 " + (12 * k) + "px " + gFont(); g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(x.dropped ? TEXT.gReconnecting : TEXT.gConnecting, r[0] + r[2] / 2, r[1] + r[3] / 2); g.restore();
    }
    r.tag = gTag(g, r, k, x.name || "A member", false, x.muted, t.tagTop); // NAMED (Dec 14 2026, FX2): t.tagTop. BEFORE no 7th argument
    return r;
  }
  /* Boxes: drawn over the host's camera layout, under the photo (the photo is grabbed first, the Dec 6 rule). */
  function gDrawBoxes(h, g, V) {
    if (gGrid(h) || h !== S.host) return;
    var k = V.w / GREF.w, rects = {};
    gTiles(h).forEach(function (t) { if (t.guest) rects[t.id] = gGuestTile(g, t, V, k); });
    h.gRects = rects;
  }
  /* Grid: the whole frame. The host's camera in the first cell (its own Split framing is not used), the guests after it. */
  function gDrawGrid(h, g, W, H, V, v, vw, vh) {
    var k = V.w / GREF.w, rects = {}, me = (S.g.snap && S.g.snap.host) || {};
    g.fillStyle = "#070B18"; g.fillRect(0, 0, W, H);
    gTiles(h).forEach(function (t) {
      var r = gFrame(V, t.r);
      // NAMED (Dec 15 2026, FX3): t.tagTop (Grid with 1 guest at 140). BEFORE gTag(g, r, k, me.name || TEXT.gYou, true, false)
      if (t.host) { gTile(g, r, k, v, vw, vh); r.tag = gTag(g, r, k, me.name || TEXT.gYou, true, false, t.tagTop); rects.host = r; }
      else if (t.guest) rects[t.id] = gGuestTile(g, t, V, k);
      else gTile(g, r, k, null, 0, 0);
    });
    h.gRects = rects;
  }
  /* After each frame: the return feed (the composite, small) and, when the tiles moved, each guest's own tile (for their "You"). */
  function gAfter(h) {
    var G = S.g; if (!G || h !== S.host) return;
    var ps = Object.keys(G.peers); if (!ps.length) return;
    if (h.gret) h.gretG.drawImage(h.cv, 0, 0, h.gret.width, h.gret.height);   // NAMED (Dec 16 2026, LDV): the feed's own size. BEFORE G_RET.w, G_RET.h
    var now = Date.now(); if (now - (G.tilesAt || 0) < 300) return; G.tilesAt = now;
    ps.forEach(function (uid) {
      var p = G.peers[uid], r = h.gRects && h.gRects[uid], t = r && r.tag, key = r ? r.map(Math.round).join(",") + "|" + (t ? t.map(Math.round).join(",") : "") : "";
      if (p.ready && p.tileKey !== key) { p.tileKey = key; gSig(uid, { tile: r ? r.map(Math.round) : null, tag: t ? t.map(Math.round) : null }); }
    });
  }
  /* The shared return video: the composite drawn small, sent to every guest. */
  function gRetTrack(h) {
    if (!h.gret) {
      var R = h.wide ? G_RET_W : G_RET;   // NAMED (Dec 16 2026, LDV): a desktop host's return feed is wide. BEFORE c.width = G_RET.w; c.height = G_RET.h
      var c = document.createElement("canvas"); c.width = R.w; c.height = R.h;
      h.gret = c; h.gretG = c.getContext("2d", { alpha: false });
      h.gretG.fillStyle = "#070B18"; h.gretG.fillRect(0, 0, c.width, c.height);
      try { h.gretT = c.captureStream(30).getVideoTracks()[0] || null; } catch (e) { h.gretT = null; }
    }
    return h.gretT;
  }

  /* ── the host's side of each guest's connection ── */
  function GPeer(uid) { this.uid = uid; this.inq = []; this.outq = []; this.ready = false; this.mode = "video"; this.t0 = Date.now(); this.frames = -1; this.still = 0; }
  GPeer.prototype.start = function (offer) {
    var self = this, h = S.host; if (!h || !h.live) return Promise.resolve();
    return gIce().then(function (ice) {
      if (self.closed) return;
      var pc = self.pc = new RTCPeerConnection({ iceServers: ice });
      pc.onicecandidate = function (e) { if (!e.candidate) return; if (self.ready) gSig(self.uid, { cand: e.candidate }); else self.outq.push(e.candidate); };
      pc.ontrack = function (e) { gTrack(self, e); };
      pc.onconnectionstatechange = function () { self.state = pc.connectionState; };
      return pc.setRemoteDescription(offer).then(function () {
        self.inq.forEach(function (c) { pc.addIceCandidate(c).catch(function () {}); }); self.inq = [];
        var ret = gRetTrack(h);
        if (ret) { try { self.vs = pc.addTrack(ret, new MediaStream([ret])); } catch (e) { self.mode = "sound"; } } else self.mode = "sound";
        var dest = self.dest = h.ac.createMediaStreamDestination();
        pc.addTrack(dest.stream.getAudioTracks()[0], dest.stream);
        gMix();
        return pc.createAnswer();
      }).then(function (a) { return pc.setLocalDescription(a); }).then(function () {
        gSig(self.uid, { sdp: pc.localDescription, mode: self.mode }); self.ready = true;
        self.outq.forEach(function (c) { gSig(self.uid, { cand: c }); }); self.outq = [];
        if (self.vs && self.vs.getParameters) { var pr = self.vs.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}]; pr.encodings[0].maxBitrate = G_RET.bps; self.vs.setParameters(pr).catch(function () {}); }
        self.watch = setInterval(function () { self.check(); }, 2000);
      });
    }).catch(function (e) { (h.stats.errors || []).push("guest " + (e && e.message)); });
  };
  GPeer.prototype.cand = function (c) { if (!this.pc || !this.pc.remoteDescription) this.inq.push(c); else this.pc.addIceCandidate(c).catch(function () {}); };
  /* The sound-only fallback: a video send that encodes nothing for G_STALL_MS once connected (the phone could not start another encoder). */
  GPeer.prototype.check = function () {
    var self = this; if (!this.pc || this.mode !== "video" || this.state !== "connected" || !this.vs) return;
    this.pc.getStats(this.vs.track).then(function (st) {
      var n = null; st.forEach(function (x) { if (x.type === "outbound-rtp" && (x.kind === "video" || x.mediaType === "video")) n = (n || 0) + (x.framesEncoded || 0); });
      if (n === null) return;
      if (n > self.frames) { self.frames = n; self.still = 0; return; }
      self.still += 2000;
      if (self.still >= G_STALL_MS) gSoundOnly(self);
    }).catch(function () {});
  };
  GPeer.prototype.close = function () {
    this.closed = true; clearInterval(this.watch);
    try { if (this.pc) this.pc.close(); } catch (e) { /* closed */ }
    [this.video, this.audio].forEach(function (el) { if (el) { try { el.srcObject = null; } catch (e) { /* gone */ } if (el.parentNode) el.parentNode.removeChild(el); } });
    try { if (this.src) this.src.disconnect(); if (this.gain) this.gain.disconnect(); if (this.dest) this.dest.disconnect(); } catch (e) { /* gone */ }
  };
  function gSoundOnly(p) {
    if (p.mode === "sound") return;
    p.mode = "sound";
    try { if (p.vs) p.vs.replaceTrack(null); } catch (e) { /* stopped */ }
    gSig(p.uid, { mode: "sound" });
  }
  /* A guest's camera goes to a hidden video element (the composite draws it); their voice is played to the host (an audio element, the
     path the phone's echo canceller knows) and mixed into the viewers' sound and every other guest's return. */
  function gTrack(p, e) {
    var box = gHidden(), stream = e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]);
    if (e.track.kind === "video") {
      if (!p.video) { p.video = document.createElement("video"); p.video.muted = true; p.video.playsInline = true; p.video.setAttribute("playsinline", ""); box.appendChild(p.video); }
      p.video.srcObject = new MediaStream([e.track]); p.video.play().catch(function () {});
    } else {
      if (!p.audio) { p.audio = document.createElement("audio"); p.audio.autoplay = true; box.appendChild(p.audio); }
      p.audio.srcObject = stream; p.audio.play().catch(function () {});
      var h = S.host; if (!h || !h.ac) return;
      try { p.src = h.ac.createMediaStreamSource(new MediaStream([e.track])); p.gain = h.ac.createGain(); p.src.connect(p.gain); gMix(); } catch (x) { /* no mix */ }
    }
  }
  function gHidden() {
    var b = document.getElementById("bflvGhid");
    if (!b) { b = document.createElement("div"); b.id = "bflvGhid"; b.className = "bflv-ghid"; b.setAttribute("aria-hidden", "true"); (S.root || document.body).appendChild(b); }
    return b;
  }
  /* The viewers' sound: the host's mic and every guest (muted ones at 0) into the encoder; each guest's return: the host and the others. */
  function gMix() {
    var h = S.host, G = S.g; if (!h || !h.ac || !G) return;
    var ps = Object.keys(G.peers).map(function (k) { return G.peers[k]; }), muted = {};
    gOn().forEach(function (x) { muted[x.id] = x.muted; });
    ps.forEach(function (p) { if (!p.gain) return; try { p.gain.disconnect(); } catch (e) { /* none */ } p.gain.gain.value = muted[p.uid] ? 0 : 1; if (h.proc) p.gain.connect(h.proc); });
    ps.forEach(function (p) {
      if (!p.dest) return;
      if (h.src) { try { h.src.connect(p.dest); } catch (e) { /* none */ } }
      ps.forEach(function (q) { if (q !== p && q.gain) q.gain.connect(p.dest); });
    });
  }
  function gHostSignal(from, d) {
    var G = S.g, h = S.host; if (!G || !h || !h.live || !gSeated(from) || !d) return;
    var p = G.peers[from];
    if (d.sdp && d.sdp.type === "offer") { if (p) p.close(); p = G.peers[from] = new GPeer(from); p.start(d.sdp); }
    else if (d.cand && p) p.cand(d.cand);
    else if (d.frame) dkFrameIn(from, d.frame);   // NAMED (Dec 16 2026, LDV): a desktop guest's own framing. BEFORE none
  }
  /* The guests on screen changed: connections of those gone are closed; mutes reach the mix. */
  function gSync() {
    var G = S.g; if (!G) return;
    Object.keys(G.peers).forEach(function (uid) { if (!gSeated(uid)) { G.peers[uid].close(); delete G.peers[uid]; delete G.boxes[uid]; } });
    if (S.host) gMix();
  }

  /* ── PIFX 2026-12-21 (spec-06, Option A): the host's top bar, in dark frosted glass. Left: the host's photo in a cyan-to-violet
     ring, their name, a pulsing red dot with LIVE and the running time, and under it a gold chip with the BizCash received this
     Live, which pops when a gift lands. Right: the latest viewers' faces with the count (a tap shows who is here), Guests (the
     guest requests, with the waiting count) and End (a soft red X) which asks first, with the Live's stats. Red only for the dot
     and End. BEFORE: the LIVE pill, the Guests pill and an End live button that ended at once ── */
  function tbHtml() {
    var me = lxMe();
    S.faces = []; S.bcIn = 0; S.usdIn = 0; S.bagOn = false; S.bagAngle = null;
    return '<div class="bflv-bar bflv-tbar"><div class="bflv-tbr1">' +
      '<div class="bflv-tbh" id="bflvLpill" role="status" aria-label="' + TEXT.live + '"><span class="bflv-tbav">' + avatar(me, 34).replace(" data-bf-av=", ' data-bf-av-ring="off" data-bf-av=') + '</span>' +
      '<span class="bflv-tbn"><b>' + esc(me.name) + '</b><span class="bflv-tbl"><i class="bflv-ldot" aria-hidden="true"></i>LIVE <span class="bflv-ltime" id="bflvClock">00:00</span></span></span></div>' +
      '<span style="flex:1"></span>' +
      '<button type="button" class="bflv-tbv" data-lv="viewers" aria-label="Viewers"><span class="bflv-tbf" id="bflvFaces" aria-hidden="true"></span>' + ICON.eyeC + '<span id="bflvEye">0</span></button>' +
      '<button type="button" class="bflv-gpill bflv-tbi" id="bflvGpill" data-lv="g-sheet" aria-label="' + TEXT.gGuests + '">' + ICON.guests + '<span class="bflv-gnum" id="bflvGnum" hidden>0</span></button>' +
      '<button type="button" class="bflv-tbx" data-lv="endask" aria-label="' + TEXT.endLive + '">' + ICON.x + '</button></div>' +
      '<div class="bflv-tbr2"><span class="bflv-bc" id="bflvBc" role="status" aria-label="BizCash received this Live: 0"><i aria-hidden="true"></i><span id="bflvBcN">0</span> BizCash</span></div></div>';
  }
  function tbFace(u) {
    if (!u || !u.id || u.id === (S.cm && S.cm.me)) return;
    S.faces = [u].concat((S.faces || []).filter(function (x) { return x.id !== u.id; })).slice(0, 30);
    var f = document.getElementById("bflvFaces");
    if (f) f.innerHTML = S.faces.slice(0, 3).map(function (p) { return avatar(p, 22); }).join("");
  }
  function tbBc(n) {
    S.bcIn = (S.bcIn || 0) + n;
    var c = document.getElementById("bflvBc"), v = document.getElementById("bflvBcN"); if (!c || !v) return;
    v.textContent = S.bcIn.toLocaleString("en-US"); c.setAttribute("aria-label", "BizCash received this Live: " + S.bcIn);
    c.classList.remove("is-pop"); void c.offsetWidth; c.classList.add("is-pop");
  }
  function endAsk() {
    var h = S.host; if (!h || !h.live) return;
    var t = (document.getElementById("bflvClock") || {}).textContent || "00:00", v = (document.getElementById("bflvEye") || {}).textContent || "0";
    sheet('<div class="bflv-shh"><h2 class="bflv-h" style="margin:0">End your Live?</h2><button type="button" class="bflv-ib" data-lv="sheetclose" aria-label="' + TEXT.close2 + '">' + ICON.x + '</button></div>' +
      '<div class="bflv-est"><div><b>' + esc(t) + '</b><span>Live time</span></div><div><b>' + esc(v) + '</b><span>Watching now</span></div>' +
      '<div><b>' + esc((S.bcIn || 0).toLocaleString("en-US")) + '</b><span>BizCash received</span></div><div><b>$' + esc(String(S.usdIn || 0)) + '</b><span>USD reported</span></div></div>' +
      '<div class="bflv-ebtn"><button type="button" class="bflv-keep2" data-lv="sheetclose">Keep going</button><button type="button" class="bflv-end2" data-lv="endlive">End Live</button></div>');
  }
  function viewersSheet() {
    var n = (document.getElementById("bflvEye") || {}).textContent || "0", list = S.faces || [];
    sheet('<div class="bflv-shh"><h2 class="bflv-h" style="margin:0">Watching now: ' + esc(n) + '</h2><button type="button" class="bflv-ib" data-lv="sheetclose" aria-label="' + TEXT.close2 + '">' + ICON.x + '</button></div>' +
      '<p class="bflv-tsub">People who have joined the chat in this Live, newest first.</p>' +
      (list.length ? list.map(function (p) { return '<div class="bflv-lrow">' + avatar(p, 36) + '<span style="flex:1;min-width:0"><b>' + esc(p.name || "A member") + '</b></span></div>'; }).join("") : '<p class="bflv-muted">No one has chatted yet.</p>'));
  }
  /* ── PIFX 2026-12-21: the donation bag on the Live (scripts/bf-live-bag.js) ── */
  function bagJs() {
    if (window.BFLiveBag) return Promise.resolve(window.BFLiveBag);
    // FT2 2026-12-31: the bag's script loads once, however often it is asked for. BEFORE: a script tag for every call before the first had loaded
    if (!S.liveBagP) S.liveBagP = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/scripts/bf-live-bag.js"; s.onload = function () { ok(window.BFLiveBag); }; s.onerror = function () { S.liveBagP = null; no(new Error("bf-live-bag")); }; document.head.appendChild(s); });
    return S.liveBagP;
  }
  function bagSet(b) {
    S.bagOn = !!(b && b.on); S.bagAngle = (b && b.angle) || S.bagAngle;
    var sw = document.querySelector('[data-lv="bagtoggle"]'); if (sw) sw.setAttribute("aria-checked", String(S.bagOn));
    var C = S.cm;
    if (!S.bagOn || !S.root || !C) { if (window.BFLiveBag) window.BFLiveBag.unmount(); return; }
    var st = S.watching, host = C.host ? lxMe() : (st && st.host) || {};
    bagJs().then(function (L) {
      if (!S.bagOn || S.cm !== C) return;   // FT2 2026-12-31: this Live's own bag only. BEFORE: if (!S.bagOn || !S.cm) return;
      L.mount({ root: S.root, role: C.host ? "host" : "viewer", streamId: C.id, angle: S.bagAngle, host: { id: host.id, name: host.name },
        /* BAG 2026-12-28: the bag takes real USD only. BEFORE: + tip(amount), the Live's tip route */
        usdConfirm: function () { return !!(S.cm && S.cm.flags && S.cm.flags.usd_confirm === true); },   // SNH 2026-12-25: BEFORE: not passed
        onHostTap: giftsSheet });   // FIX1 2026-12-28: the host's own Gifts, over the Live. BEFORE: pinSheet (On screen), still in Tools
    }).catch(function () { /* the Live goes on without it */ });
  }
  /* FIX1 2026-12-28: the host's bag shows by itself, for the host and everyone watching, when the host's Support page is on: once per Live,
     and only while nobody has turned it on or off (the server then says neither). BEFORE: off until turned on in On screen */
  function bagDefault(C, me) {
    var id = C.id, asks = 0, mine = function () { return !!(S.cm && S.cm.host && S.cm.id === id) && !S.bagOn && S.bagTold !== id; };
    if (!me || S.bagAuto === id) return;
    S.bagAuto = id;                                                              // one asking at a time
    var again = function () { if (++asks < 4) setTimeout(ask, 3000 * asks); else S.bagAuto = null; };   // no answer: asked again, then at the next hello
    var ask = function () {
      if (!mine()) return;
      call("GET", "/api/support/of/" + encodeURIComponent(me)).then(function (r) {
        if (!r.ok) return again();
        if (!r.body.on || !(r.body.links || []).length || !mine()) return;
        return call("POST", "/api/live/" + encodeURIComponent(id) + "/bag", { on: true }).then(function (b) {
          if (b.ok) { if (mine()) bagSet(b.body.bag); } else if (b.status >= 500 || !b.status) again();   // a refusal (a free member) stands
        });
      }).catch(again);
    };
    ask();
  }
  /* FIX1 2026-12-28: THE HOST'S GIFTS, OVER THE LIVE. The bag's tap opens the Gifts page (gifts.html) in the Live's own sheet: the camera, the
     sound and the room are not touched, and its X, a tap outside, a swipe down, Escape and Back all lead back to the Live. The page is
     read and drawn in the sheet's frame (srcdoc), because the site lets no page of its own be framed (_headers), and that stays. Its
     links open beside the Live, never over it. BEFORE: none */
  function giftsSheet() {
    var h = S.host; if (!h || !h.live) return;
    layClose();
    var s = sheet('<div class="bflv-shh"><h2 class="bflv-h" style="margin:0">Gifts</h2><button type="button" class="bflv-ib" data-lv="sheetclose" aria-label="' + TEXT.close2 + '">' + ICON.x + '</button></div>' +
      '<p class="bflv-muted" id="bflvGvMsg" role="status" style="margin:14px 0">Loading...</p><iframe id="bflvGv" title="Gifts" hidden style="display:none;width:100%;height:min(66vh,620px);border:0;border-radius:14px;background:#070b18"></iframe>');
    var f = s.querySelector("#bflvGv"), msg = s.querySelector("#bflvGvMsg");
    fetch("/gifts.html").then(function (r) { if (!r.ok) throw new Error("gifts"); return r.text(); }).then(function (t) {
      if (!s.isConnected) return;
      t = t.replace(/<script>\s*\/\* only with a sign-in to renew[\s\S]*?<\/script>/, "").replace(/<script src="\/scripts\/bf-offline\.js"><\/script>/, "")
        .replace("<head>", '<head><base href="' + location.origin + '/gifts.html" target="_blank">').replace("</head>", "<style>.gp-top,.bf-legal-footer{display:none!important}.page{padding-top:4px!important}</style></head>");
      f.addEventListener("load", function () {
        msg.hidden = true; f.hidden = false; f.style.display = "block";
        try { f.contentDocument.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); }); } catch (e) { /* the sheet's own X */ }
      });
      f.srcdoc = t;
    }).catch(function () { msg.textContent = TEXT.loadErr; });
  }
  function bagToggle(sw) {
    var h = S.host; if (!h || !h.id || sw.disabled) return;
    var msg = document.getElementById("bflvPinMsg"); sw.disabled = true;
    call("POST", "/api/live/" + encodeURIComponent(h.id) + "/bag", { on: !S.bagOn }).then(function (r) {
      sw.disabled = false;
      if (!r.ok) { if (msg) msg.textContent = (r.body && r.body.error) || TEXT.loadErr; return; }
      S.bagTold = h.id;   // FIX1 2026-12-28: the host has said on or off: bagDefault leaves it be
      bagSet(r.body.bag);
    }).catch(function () { sw.disabled = false; if (msg) msg.textContent = TEXT.loadErr; });
  }
  document.addEventListener("bf-gift", function (e) {
    var g = e.detail || {}; if (!S.host || !S.host.live) return;
    if (g.kind === "usd") { S.usdIn = Math.round(((S.usdIn || 0) + (Number(String(g.amount || "").replace(/[^\d.]/g, "")) || 0)) * 100) / 100; }   // BAGF 2026-12-28: a report is not confirmed, so the bag does nothing. BEFORE: + BFLiveBag.gift("usd")
  });

  /* ── the host's Guests pill, sheet, tap menu and box dragging ── */
  function gPill() {
    return '<button type="button" class="bflv-gpill" id="bflvGpill" data-lv="g-sheet" aria-label="' + TEXT.gGuests + '">' + ICON.guests +
      '<span class="bflv-gword">' + TEXT.gGuests + '</span><span class="bflv-gnum" id="bflvGnum" hidden>0</span></button>';
  }
  /* The pill shows its word only where it fits between the LIVE pill and End live (nothing of the bar moves); otherwise its icon and count. */
  function gFit() {
    var p = document.getElementById("bflvGpill"), lp = document.getElementById("bflvLpill"); if (!p || !lp) return;
    var room = p.parentNode, end = room && room.querySelector(".bflv-end"); if (!end) return;
    p.classList.remove("is-tight");
    if (p.scrollWidth > p.clientWidth + 1 || p.getBoundingClientRect().left < lp.getBoundingClientRect().right + 8 || end.getBoundingClientRect().right > room.getBoundingClientRect().right + 0.5) p.classList.add("is-tight");
  }
  function gCount() {
    var n = document.getElementById("bflvGnum"), p = document.getElementById("bflvGpill"), w = (S.g && S.g.waiting) || 0; if (!n) return;
    n.textContent = w; n.hidden = !w; if (p) p.setAttribute("aria-label", TEXT.gGuests + (w ? ", " + TEXT.gWaiting(w) : ""));
    gFit();
  }
  /* FT2 2026-12-31: THE LIT LAYOUT IS THE LAYOUT EVERYONE SEES. The host's picture is drawn from G.snap.layout, and gLit lights that one, always.
     Only the host sets the layout, so their newest tap (G.layMine) stands over anything the server said before it; and an answer to
     GET /guests that is older than one already drawn is left out (gList). BEFORE: the last answer to arrive won, however old */
  function gLit() {
    var k = S.g && S.g.snap && S.g.snap.layout; if (!k) return;
    if (S.dk) k = dkLay(); else k = k === "grid" ? "grid" : "boxes";
    Array.prototype.forEach.call(document.querySelectorAll("[data-lv^='g-lay-']"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lv") === "g-lay-" + k)); });
  }
  function gTold(G, k) { G.layTold = k; return G.layMine || k; }
  function gList(C) {
    var G = gState(), n = G.ask = (G.ask || 0) + 1;
    return call("GET", "/api/live/" + encodeURIComponent(C.id) + "/guests").then(function (r) {
      if (S.g !== G || n < (G.askDone || 0)) return null;
      G.askDone = n;
      if (r.ok) r.body.layout = gTold(G, r.body.layout);
      return r;
    });
  }
  function gSheet(tab) {
    if (S.dk) return dkGuests(tab);   // NAMED (Dec 16 2026, LDV): on desktop the panel's Guests tab. BEFORE none
    var C = S.cm, G = gState(); if (!C || !C.host) return Promise.resolve(null);
    // NAMED (Dec 14 2026, MGC): an unknown tab falls back (never a sheet with no chip chosen). BEFORE G.tab = tab || G.tab || "requests";
    G.tab = ["requests", "invite", "on"].indexOf(tab) !== -1 ? tab : (G.tab || "requests");
    return gList(C).then(function (r) {   // FT2 2026-12-31: BEFORE: call("GET", ".../guests"), its answer drawn whenever it came
      if (!r) return null;
      if (!r.ok) { var s0 = sheet('<h2 class="bflv-h" style="margin-bottom:8px">' + TEXT.gGuests + '</h2><p class="bflv-muted" style="font-size:14px;margin:0 0 16px">' + esc(r.body.error || TEXT.loadErr) + '</p>'); return s0; }
      G.list = r.body; G.snap = Object.assign({}, G.snap || {}, { layout: r.body.layout, on: r.body.on, host: r.body.host }); G.waiting = r.body.waiting || 0; gCount();
      var open = S.sheet && S.sheet[1].classList.contains("bflv-gsheet");
      var html = gSheetHtml(r.body, G.tab);
      if (open) { S.sheet[1].querySelector(".bflv-gbody").innerHTML = html; return S.sheet[1]; }
      // NAMED (Dec 14 2026, MGCB): the cosmic star layer first. BEFORE sheet('<div class="bflv-gbody">' + html + '</div>')
      var s = sheet(gStars() + '<div class="bflv-gbody">' + html + '</div>'); s.classList.add("bflv-gsheet"); s.setAttribute("aria-label", TEXT.gGuests);
      return s;
    });
  }
  function gSheetHtml(b, tab) {
    var on = b.on || [], req = b.requests || [], fol = b.followers_watching || [], inv = {}, spots = Math.max(0, GMAX - on.length);
    (b.invited || []).forEach(function (x) { inv[x.id] = 1; });
    var bar = ""; for (var i = 0; i < GMAX; i++) bar += '<span class="bflv-gseg' + (i < on.length ? " is-on" : "") + '"></span>';
    var chip = function (k, word) { return '<button type="button" class="bflv-chip bflv-gchip" data-lv="g-tab-' + k + '" aria-pressed="' + (tab === k) + '">' + esc(word) + '</button>'; };
    var html = '<div class="bflv-ghead"><h2 class="bflv-h">' + TEXT.gGuests + '</h2><span class="bflv-muted">' + TEXT.gSpots(spots) + '</span></div><div class="bflv-gbar">' + bar + '</div>' +
      '<div class="bflv-chips bflv-gchips" role="group" aria-label="' + TEXT.gGuests + '">' + chip("requests", TEXT.gRequests(req.length)) + chip("invite", TEXT.gInvite) + chip("on", TEXT.gOnScreen(on.length)) + '</div>';
    var row = function (p, sub, btns) {
      return '<div class="bflv-grow">' + avatar(p, 40) + '<span class="bflv-gwho"><b>' + esc(p.name) + '</b><span class="bflv-muted">' + esc(sub) + '</span></span>' + btns + '</div>';
    };
    if (tab === "invite") {
      html += fol.length ? fol.map(function (p) { return row(p, TEXT.gWatching, inv[p.id] ? '<button type="button" class="bflv-gdec" disabled>' + TEXT.gInvited + '</button>'
        : '<button type="button" class="bflv-gacc" data-lv="g-invite" data-uid="' + esc(p.id) + '">' + TEXT.gInvite + '</button>'); }).join("")
        : '<div class="bflv-pempty"><b>' + TEXT.gNoFollowers + '</b></div>';
    } else if (tab === "on") {
      html += on.length ? on.map(function (p) { return row(p, p.dropped ? TEXT.gReconnecting : p.muted ? TEXT.gMutedSub : TEXT.gOnSub,
        '<button type="button" class="bflv-gdec" data-lv="g-mute" data-uid="' + esc(p.id) + '" data-muted="' + (p.muted ? 1 : 0) + '">' + (p.muted ? TEXT.gUnmute : TEXT.gMute) + '</button>' +
        '<button type="button" class="bflv-gdec is-red" data-lv="g-remove" data-uid="' + esc(p.id) + '">' + TEXT.gRemoveShort + '</button>'); }).join("")
        : '<div class="bflv-pempty"><b>' + TEXT.gNobody + '</b></div>';
    } else {
      html += req.length ? req.map(function (p) { return row(p, p.follows_you ? TEXT.gFollowsYou : TEXT.gNewViewer,
        '<button type="button" class="bflv-gdec" data-lv="g-decline" data-uid="' + esc(p.id) + '">' + TEXT.gDecline + '</button>' +
        '<button type="button" class="bflv-gacc" data-lv="g-accept" data-uid="' + esc(p.id) + '"' + (spots ? "" : " disabled") + '>' + TEXT.gAccept + '</button>'); }).join("")
        : '<div class="bflv-pempty"><b>' + TEXT.gNoRequests + '</b><span class="bflv-muted">' + TEXT.gNoRequestsSub + '</span></div>';
    }
    html += '<p class="bflv-gnote">' + TEXT.gNote + '</p>';
    // NAMED (Dec 16 2026, LDV): on desktop the 8 pictured layouts (board 6). BEFORE none (Boxes and Grid only)
    if (S.dk) return html + dkLayHtml(b.layout) + '<p class="bflv-msg" id="bflvGmsg" role="status"></p>';
    var lay = b.layout === "grid" ? "grid" : "boxes";
    html += '<div class="bflv-lbl">' + TEXT.gLayout + '</div><div class="bflv-glays" role="group" aria-label="' + TEXT.gLayout + '">' +
      '<button type="button" class="bflv-glay" data-lv="g-lay-boxes" aria-pressed="' + (lay === "boxes") + '"><span class="bflv-gpic is-boxes"><i></i><i></i><i></i><i></i></span>' + TEXT.gBoxes + '</button>' +
      '<button type="button" class="bflv-glay" data-lv="g-lay-grid" aria-pressed="' + (lay === "grid") + '"><span class="bflv-gpic is-grid"><i></i><i></i><i></i><i></i></span>' + TEXT.gGrid + '</button></div>' +
      '<p class="bflv-gnote">' + TEXT.gLayNote + '</p><p class="bflv-msg" id="bflvGmsg" role="status"></p>';
    return html;
  }
  // NAMED (Dec 16 2026, LDV): + the desktop Guests tab when it is open. BEFORE only the sheet
  function gRefresh() { if (S.sheet && S.sheet[1].classList.contains("bflv-gsheet")) gSheet(); else if (S.dk && S.dkTab === "guests") dkGuests(); }
  function gPost(path, body) {
    var C = S.cm; if (!C) return Promise.resolve({ ok: false, body: {} });
    return call("POST", "/api/live/" + encodeURIComponent(C.id) + "/guests/" + path, body || {}).then(function (r) {
      if (!r.ok) { var m = document.getElementById("bflvGmsg"); if (m) m.textContent = r.body.error || TEXT.loadErr; }
      return r;
    }).catch(function () { return { ok: false, body: {} }; });
  }
  function gLayout(k) {
    var G = gState(); if (!G.snap) G.snap = { on: [] };
    // FT2 2026-12-31: one request at a time, and the newest tap last, so the server ends on it too; a refused one goes back to what the
    // server holds. BEFORE: a request for every tap at once, and the buttons lit here
    var show = function (l) { G.snap.layout = l; gLit(); phPlace(); camPlace(); };
    G.layMine = k; show(k);
    if (G.layBusy) return G.layBusy;
    var send = function () {
      var want = G.layMine;
      return gPost("layout", { layout: want }).then(function (r) {
        if (S.g !== G) return r;
        if (G.layMine !== want) return send();
        G.layBusy = null;
        if (r.ok) G.layTold = want; else { G.layMine = null; if (G.layTold) show(G.layTold); }
        return r;
      });
    };
    return (G.layBusy = send());
  }
  /* The host's tap on a guest's tile (Grid and Boxes): Mute mic, View profile, Remove from Live, beside the tile, its edge in cyan. */
  function gMenu(uid, sr) {
    gMenuClose();
    var x = gOn().find(function (q) { return q.id === uid; }); if (!x || !S.root) return;
    var sel = document.createElement("div"); sel.className = "bflv-gsel"; sel.id = "bflvGsel";
    sel.style.left = sr[0] + "px"; sel.style.top = sr[1] + "px"; sel.style.width = sr[2] + "px"; sel.style.height = sr[3] + "px";
    var m = document.createElement("div"); m.className = "bflv-gmenu"; m.id = "bflvGmenu"; m.setAttribute("role", "menu");
    m.innerHTML = '<button type="button" role="menuitem" class="bflv-gmi" data-lv="g-mute" data-uid="' + esc(uid) + '" data-muted="' + (x.muted ? 1 : 0) + '">' + (x.muted ? TEXT.gUnmuteMic : TEXT.gMuteMic) + '</button>' +
      '<button type="button" role="menuitem" class="bflv-gmi" data-lv="g-profile" data-uid="' + esc(uid) + '">' + TEXT.gProfile + '</button>' +
      // NAMED (Dec 16 2026, LDV): desktop: Adjust camera (board 7). BEFORE none
      (S.dk ? '<button type="button" role="menuitem" class="bflv-gmi" data-lv="g-frame" data-uid="' + esc(uid) + '">' + DKT.adjust + '</button>' : "") +
      '<button type="button" role="menuitem" class="bflv-gmi is-red" data-lv="g-remove" data-uid="' + esc(uid) + '">' + TEXT.gRemove + '</button>';
    S.root.appendChild(sel); S.root.appendChild(m);
    var W = S.root.clientWidth, mw = 188, left = Math.min(Math.max(8, sr[0] - 16), W - mw - 8);
    m.style.left = left + "px"; m.style.top = Math.max(60, sr[1] + 28) + "px";
    S.g.menu = uid;
  }
  function gMenuClose() { ["bflvGsel", "bflvGmenu"].forEach(function (id) { var e = document.getElementById(id); if (e) e.parentNode.removeChild(e); }); if (S.g) S.g.menu = null; }
  /* One finger on a guest's tile: a tap opens the menu; in Boxes a drag moves the box (kept clear, gClamp). Grabbed before the camera zoom. */
  function gWire() {
    var st = document.getElementById("bflvStage"); if (!st || st.getAttribute("data-g")) return;
    st.setAttribute("data-g", "1");
    var grab = null;
    function hit(cx, cy) {
      var h = S.host; if (!h || !h.live || !gOn().length) return null;
      var m = h.map(), r = st.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, tiles = gTiles(h);
      for (var i = tiles.length - 1; i >= 0; i--) {
        var t = tiles[i]; if (!t.guest) continue;
        var f = gFrame(m.V, t.r), sx = m.ox + f[0] * m.s, sy = m.oy + f[1] * m.s, sw = f[2] * m.s, sh = f[3] * m.s;
        if (x >= sx && x <= sx + sw && y >= sy && y <= sy + sh) return { t: t, x: x, y: y, sr: [sx + r.left - (S.root ? S.root.getBoundingClientRect().left : 0), sy + r.top - (S.root ? S.root.getBoundingClientRect().top : 0), sw, sh], k: GREF.w / (m.V.w * m.s) };
      }
      return null;
    }
    st.addEventListener("pointerdown", function (e) {
      if (grab) return;
      var g = hit(e.clientX, e.clientY); if (!g) return;
      e.preventDefault(); e.stopImmediatePropagation();
      try { st.setPointerCapture(e.pointerId); } catch (z) { /* not captured */ }
      grab = { id: e.pointerId, g: g, x0: e.clientX, y0: e.clientY, r0: g.t.r.slice(), moved: false };
    }, true);
    st.addEventListener("pointermove", function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      e.stopImmediatePropagation();
      var dx = e.clientX - grab.x0, dy = e.clientY - grab.y0;
      if (!grab.moved && Math.hypot(dx, dy) < 8) return;
      if (S.g.snap.layout === "grid") return;
      grab.moved = true; gMenuClose();
      // NAMED (Dec 15 2026, FX4): the real limits. BEFORE gClamp(grab.r0[0] + dx * grab.g.k, grab.r0[1] + dy * grab.g.k, grab.r0[2], grab.r0[3])
      var c = gClamp(grab.r0[0] + dx * grab.g.k, grab.r0[1] + dy * grab.g.k, grab.r0[2], grab.r0[3], gBoxLim(S.host));
      S.g.boxes[grab.g.t.id] = { x: c[0], y: c[1] };
    }, true);
    function up(e) {
      if (!grab || e.pointerId !== grab.id) return;
      e.stopImmediatePropagation();
      var g = grab; grab = null;
      if (!g.moved) gMenu(g.g.t.id, g.g.sr);
    }
    st.addEventListener("pointerup", up, true); st.addEventListener("pointercancel", function (e) { if (grab && e.pointerId === grab.id) grab = null; }, true);
    document.addEventListener("pointerdown", function (e) {
      if (!S.g || !S.g.menu) return;
      if (e.target.closest && (e.target.closest("#bflvGmenu"))) return;
      gMenuClose();
    }, true);
  }

  /* ── the viewer's side: Request to join, an invite, and being a guest ── */
  function gViewerHtml() {
    return '<button type="button" class="bflv-jpill" id="bflvJoin" data-lv="g-request" hidden>' + ICON.guests + '<span id="bflvJoinT">' + TEXT.gRequest + '</span></button>' +
      '<p class="bflv-jpill bflv-gwith" id="bflvGwith" role="status" hidden></p>' +
      '<span class="bflv-gyou" id="bflvGyou" aria-hidden="true" hidden>' + TEXT.gYou + '</span>' +
      '<div class="bflv-gctl" id="bflvGctl" hidden>' +
      '<button type="button" class="bflv-gc" data-lv="g-mic" aria-pressed="false" aria-label="' + TEXT.gMicOff + '">' + ICON.mic + '</button>' +
      '<button type="button" class="bflv-gc" data-lv="g-cam" aria-pressed="false" aria-label="' + TEXT.gCamOff + '">' + ICON.cam + '</button>' +
      '<button type="button" class="bflv-gc" data-lv="g-flip" aria-label="' + TEXT.gFlip + '">' + ICON.flip + '</button>' +
      '<button type="button" class="bflv-gleave" data-lv="g-leave">' + TEXT.gLeave + '</button></div>';
  }
  /* Request to join sits under the X; "You are live with" and the guest's controls top left, under the host's pill; all of them under the
     title when there is one (nothing of the viewer's screen moves). */
  function gPlace() {
    var r = S.root; if (!r) return;
    var d = r.querySelector(".bflv-desc"), top = d && !d.hidden ? Math.round(d.getBoundingClientRect().bottom - r.getBoundingClientRect().top + 8) : null;
    var j = document.getElementById("bflvJoin"), w = document.getElementById("bflvGwith"), c = document.getElementById("bflvGctl");
    if (j) j.style.top = top === null ? "" : top + "px";
    if (w) w.style.top = top === null ? "" : top + "px";
    if (c) c.style.top = top === null ? "" : (top + 44) + "px";
  }
  function gViewer() {
    var G = S.g, C = S.cm, st = S.watching, b = document.getElementById("bflvJoin"), t = document.getElementById("bflvJoinT"); if (!b || !G || !C || C.host || !st) return;
    var me = G.me || { state: null }, guest = me.state === "on" || me.state === "dropped";
    b.hidden = !(G.snap && gOk() && !st.mine && !guest && me.state !== "invited");
    b.setAttribute("aria-pressed", String(me.state === "requested"));
    t.textContent = me.state === "requested" ? TEXT.gRequested : TEXT.gRequest;
    b.setAttribute("aria-label", me.state === "requested" ? TEXT.gCancel : TEXT.gRequest);
    gPlace();
  }
  function gMe(d, fromEvent) {
    var G = gState(), was = G.me && G.me.state; G.me = d || { state: null };
    var st = G.me.state;
    if (fromEvent && st === "invited" && was !== "invited") gInvited(d.host);
    if ((st === "on" || st === "dropped") && !G.gp) gGuestStart();
    if (st !== "on" && st !== "dropped" && G.gp) {
      gGuestStop();
      var msg = d && d.message ? d.message : st === "removed" ? TEXT.gRemoved : null;
      if (msg) cmRefused(msg);
    }
    if (fromEvent && st === "declined") cmRefused(TEXT.gDeclined);
    if (G.gp && st === "on") gHostMutedShow();
    gViewer();
  }
  /* NAMED (Dec 14 2026, MGCB): BFFeed.cosSheet's own star layer (bf-feed.js exports it as cosStars); none if bf-feed.js is not on the page. BEFORE none */
  function gStars() { return window.BFFeed && typeof window.BFFeed.cosStars === "string" ? window.BFFeed.cosStars : ""; }
  function gInvited(host) {
    var name = (host && host.name) || (S.watching && S.watching.host && S.watching.host.name) || "The host";
    // NAMED (Dec 14 2026, MGCB): the cosmic star layer first. BEFORE sheet('<h2 ...
    var s = sheet(gStars() + '<h2 class="bflv-h" style="margin-bottom:8px">' + esc(TEXT.gInvitedYou(name)) + '</h2><p class="bflv-muted" style="font-size:14px;line-height:1.45;margin:0 0 16px">' + TEXT.gNote2 + '</p>' +
      '<button type="button" class="bflv-pbtn" data-lv="g-join">' + TEXT.gJoin + '</button><button type="button" class="bflv-gbtn" style="width:100%;margin-top:10px" data-lv="g-notnow">' + TEXT.gNotNow + '</button>');
    s.classList.add("bflv-gsheet");
    var j = s.querySelector('[data-lv="g-join"]'); if (j) j.focus();
  }
  function gRequest() {
    var G = gState(); if (!G.snap) return Promise.resolve(null);
    if (G.me && G.me.state === "requested") return gPost("leave").then(function (r) { if (r.ok) gMe({ state: null }); return r; });
    if (!gOk()) { cmRefused(TEXT.gNoConnect); return Promise.resolve(null); }
    var b = document.getElementById("bflvJoin"); if (b) b.disabled = true;
    return gPost("request").then(function (r) {
      if (b) b.disabled = false;
      if (r.ok) gMe({ state: r.body.state || "requested" });
      else cmRefused(r.body.error || TEXT.loadErr);
      return r;
    });
  }
  /* Being a guest: the camera and mic to the host (WebRTC), the host's return feed full screen; the ordinary stream stays under it, muted
     (sound only: it shows again). Not connected in G_CONNECT_MS: "Can't connect right now", a viewer again (the server counts it). */
  function gGuestStart() {
    var G = S.g, st = S.watching, C = S.cm; if (!G || !st || !C || G.gp || !gOk()) return;
    var hostId = (C.flags && C.flags.host_id) || (st.host && st.host.id);
    var gp = G.gp = { host: hostId, inq: [], outq: [], ready: false, facing: "user", mic: true, cam: true, mode: "video" };
    if (S.video) S.video.muted = true;
    var pill = document.getElementById("bflvPill"); if (pill) pill.hidden = true;
    var w = document.getElementById("bflvGwith"); if (w) { w.textContent = TEXT.gWith((st.host && st.host.name) || "the host"); w.hidden = false; }
    var ctl = document.getElementById("bflvGctl"); if (ctl) ctl.hidden = false;
    gp.fail = setTimeout(function () { if (G.gp === gp && gp.state !== "connected") gFailed(); }, G_CONNECT_MS);
    if (window.BFLiveGifts) window.BFLiveGifts.mic(true);   // GIFT 2026-12-28: an iPhone's gift sound gives the microphone its place back first. BEFORE: none
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } },
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then(function (cam) {
      if (G.gp !== gp) { cam.getTracks().forEach(function (t) { t.stop(); }); return; }
      gp.camS = cam;
      return gIce().then(function (ice) {
        if (G.gp !== gp) return;
        var pc = gp.pc = new RTCPeerConnection({ iceServers: ice });
        cam.getTracks().forEach(function (t) { var s = pc.addTrack(t, cam); if (t.kind === "video") gp.vs = s; else gp.as = s; });
        pc.onicecandidate = function (e) { if (!e.candidate) return; if (gp.ready) gSig(gp.host, { cand: e.candidate }); else gp.outq.push(e.candidate); };
        pc.ontrack = function (e) { gRet(gp, e); };
        pc.onconnectionstatechange = function () {
          gp.state = pc.connectionState;
          if (gp.state === "connected") clearTimeout(gp.fail);
          if (gp.state === "failed" && G.gp === gp) gFailed();
        };
        return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () {
          return gSig(gp.host, { sdp: pc.localDescription });
        }).then(function () {
          gp.ready = true; gp.outq.forEach(function (c) { gSig(gp.host, { cand: c }); }); gp.outq = [];
        });
      });
    }).catch(function () {
      if (G.gp !== gp) return;
      gGuestStop(); gPost("leave"); cmRefused(TEXT.noCamera);
    });
  }
  function gGuestSignal(from, d) {
    var G = S.g, gp = G && G.gp; if (!gp || !d || from !== gp.host) return;
    if (d.sdp && d.sdp.type === "answer" && gp.pc) {
      gp.pc.setRemoteDescription(d.sdp).then(function () {
        gp.inq.forEach(function (c) { gp.pc.addIceCandidate(c).catch(function () {}); }); gp.inq = [];
        if (gp.vs && gp.vs.getParameters) { var pr = gp.vs.getParameters(); if (!pr.encodings || !pr.encodings.length) pr.encodings = [{}]; pr.encodings[0].maxBitrate = G_SEND_BPS; gp.vs.setParameters(pr).catch(function () {}); }
      }).catch(function () {});
      if (d.mode === "sound") gGuestSound();
    } else if (d.cand && gp.pc) { if (!gp.pc.remoteDescription) gp.inq.push(d.cand); else gp.pc.addIceCandidate(d.cand).catch(function () {}); }
    else if (d.mode === "sound") gGuestSound();
    else if (d.tile !== undefined) { gp.tile = d.tile; gp.tag = d.tag || null; gYou(); }
  }
  /* The return feed: the host's composite (video) and everyone's voices but one's own (sound), played in real time. */
  function gRet(gp, e) {
    var stg = S.root && S.root.querySelector(".bflv-stage"); if (!stg) return;
    var v = document.getElementById("bflvRet");
    if (!v) { v = document.createElement("video"); v.id = "bflvRet"; v.className = "bflv-ret"; v.playsInline = true; v.setAttribute("playsinline", ""); v.autoplay = true; stg.appendChild(v); }
    var s = v.srcObject || new MediaStream(); s.addTrack(e.track); v.srcObject = s; v.muted = false; v.play().catch(function () {});
    if (e.track.kind === "video" && gp.mode === "video") v.classList.add("is-video");
    gYou();
  }
  function gGuestSound() {
    var gp = S.g && S.g.gp; if (!gp) return;
    gp.mode = "sound"; var v = document.getElementById("bflvRet"); if (v) v.classList.remove("is-video");
    gYou();
  }
  /* "You" over one's own name tag in the return feed (the host sends where the tile is). */
  function gYou() {
    var y = document.getElementById("bflvGyou"), gp = S.g && S.g.gp, stg = S.root && S.root.querySelector(".bflv-stage"); if (!y) return;
    if (!gp || gp.mode !== "video" || !gp.tile || !stg) { y.hidden = true; return; }
    // "You" lies exactly over one's own name tag (its rectangle comes with the tile), so the name under it never shows
    // NAMED (Dec 16 2026, LDV): the stream's own size (a desktop host's is wide) and the stage's place where "You" is not inside it.
    // BEFORE var m = viewOf(stg.clientWidth, stg.clientHeight), and left and top without the stage's offset
    var fd = dkFrameDims(), m = viewOf(stg.clientWidth, stg.clientHeight, fd[0], fd[1]), t = gp.tag || [gp.tile[0] + 11, gp.tile[1] + gp.tile[3] - 48, 80, 37];
    var sx = y.parentNode === stg ? 0 : stg.offsetLeft, sy = y.parentNode === stg ? 0 : stg.offsetTop;
    y.style.left = Math.round(sx + m.ox + t[0] * m.s) + "px"; y.style.top = Math.round(sy + m.oy + t[1] * m.s) + "px";
    y.style.width = Math.round(t[2] * m.s) + "px"; y.style.height = y.style.lineHeight = Math.round(t[3] * m.s) + "px"; y.style.borderRadius = Math.round(t[3] * m.s / 2) + "px";
    y.hidden = false;
  }
  function gHostMutedShow() {
    var G = S.g, gp = G && G.gp, me = G && G.me; if (!gp || !me) return;
    var off = me.host_muted === true || gp.mic === false;
    if (gp.camS) gp.camS.getAudioTracks().forEach(function (t) { t.enabled = !off; });
    var b = S.root && S.root.querySelector('[data-lv="g-mic"]');
    if (b) { b.setAttribute("aria-pressed", String(off)); b.setAttribute("aria-label", off ? TEXT.gMicOn : TEXT.gMicOff); b.innerHTML = off ? ICON.micOff : ICON.mic; }
  }
  function gMic() {
    var G = S.g, gp = G && G.gp; if (!gp) return null;
    if (G.me && G.me.host_muted) { cmRefused(TEXT.gHostMuted); return "host_muted"; }
    gp.mic = !gp.mic; gHostMutedShow();
    gPost("mic", { muted: !gp.mic });
    return gp.mic ? "on" : "off";
  }
  function gCam() {
    var gp = S.g && S.g.gp; if (!gp || !gp.camS) return null;
    gp.cam = !gp.cam; gp.camS.getVideoTracks().forEach(function (t) { t.enabled = gp.cam; });
    var b = S.root && S.root.querySelector('[data-lv="g-cam"]'); if (b) { b.setAttribute("aria-pressed", String(!gp.cam)); b.setAttribute("aria-label", gp.cam ? TEXT.gCamOff : TEXT.gCamOn); }
    return gp.cam ? "on" : "off";
  }
  function gFlip() {
    var gp = S.g && S.g.gp; if (!gp || !gp.camS) return Promise.resolve(null);
    var want = gp.facing === "user" ? "environment" : "user";
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: want, width: { ideal: 640 }, height: { ideal: 360 } } }).then(function (s) {
      var t = s.getVideoTracks()[0]; if (!t) return null;
      t.enabled = gp.cam;
      return (gp.vs ? gp.vs.replaceTrack(t) : Promise.resolve()).then(function () {
        gp.camS.getVideoTracks().forEach(function (o) { o.stop(); gp.camS.removeTrack(o); });
        gp.camS.addTrack(t); gp.facing = want; return want;
      });
    }).catch(function () { return null; });
  }
  function gFailed() { gGuestStop(); cmRefused(TEXT.gNoConnect); gPost("failed"); gMe({ state: "left" }); }
  function gGuestStop() {
    var G = S.g, gp = G && G.gp; if (!gp) return;
    G.gp = null; clearTimeout(gp.fail); if (window.BFLiveGifts) window.BFLiveGifts.mic(false);   // GIFT 2026-12-28: BEFORE: without mic(false)
    try { if (gp.pc) gp.pc.close(); } catch (e) { /* closed */ }
    if (gp.camS) gp.camS.getTracks().forEach(function (t) { t.stop(); });
    var v = document.getElementById("bflvRet"); if (v) { v.srcObject = null; v.parentNode.removeChild(v); }
    ["bflvGwith", "bflvGctl", "bflvGyou"].forEach(function (id) { var e = document.getElementById(id); if (e) e.hidden = true; });
    var pill = document.getElementById("bflvPill"); if (pill && S.video && S.video.muted) pill.hidden = false;
  }
  function gLeave() { gGuestStop(); return gPost("leave").then(function (r) { gMe({ state: r.ok ? "left" : null }); return r; }); }

  /* ── the event stream's guest events (cmOn) ── */
  function gHello(d, host) {
    if (!d) return;
    var G = gState(); if (!G.layBusy) G.layMine = null;   // FT2 2026-12-31: joined again: the server's layout, unless a tap is on its way. BEFORE: always the server's
    G.snap = { layout: gTold(G, d.layout), host: d.host, on: d.on || [], spots_open: d.spots_open }; gLit();
    if (host) { G.waiting = d.waiting || 0; gCount(); gSync(); } else gMe(d.me || { state: null }, false);
  }
  function gEvent(type, d) {
    var C = S.cm; if (!C) return false;
    if (type === "guests") { var G = gState(); G.snap = Object.assign({}, d, { layout: gTold(G, d.layout) }); gLit(); gSync();   /* FT2 2026-12-31: a word about an earlier tap does not undo the newest. BEFORE: G.snap = d; */
      if (C.host) gRefresh(); else gViewer(); return true; }
    if (type === "guest_requests") { gState().waiting = (d && d.waiting) || 0; gCount(); gRefresh(); return true; }
    if (type === "guest_me") { gMe(d, true); return true; }
    if (type === "signal") { if (d) { if (C.host) gHostSignal(d.from, d.d); else gGuestSignal(d.from, d.d); } return true; }
    return false;
  }
  function gStop() {
    var G = S.g;
    if (G && G.gp) gPost("leave");   // a guest who closes the live leaves it
    gGuestStop(); gMenuClose(); if (G) Object.keys(G.peers).forEach(function (k) { G.peers[k].close(); });
    var hid = document.getElementById("bflvGhid"); if (hid && hid.parentNode) hid.parentNode.removeChild(hid);
    S.g = null; S.gIce = null;
  }
  function gAct(k, a) {
    var uid = a.getAttribute("data-uid");
    if (k === "g-sheet") return gSheet("requests");
    if (k.indexOf("g-tab-") === 0) return gSheet(k.slice(6));
    if (k === "g-accept") { a.disabled = true; return gPost("accept", { user_id: uid }).then(gRefresh); }
    if (k === "g-decline") { a.disabled = true; return gPost("decline", { user_id: uid }).then(gRefresh); }
    if (k === "g-invite") { a.disabled = true; return gPost("invite", { user_id: uid }).then(gRefresh); }
    if (k === "g-mute") { gMenuClose(); return gPost("mute", { user_id: uid, muted: a.getAttribute("data-muted") !== "1" }).then(gRefresh); }
    if (k === "g-remove") { gMenuClose(); return gPost("remove", { user_id: uid }).then(gRefresh); }
    if (k === "g-profile") { var p = gOn().find(function (x) { return x.id === uid; }); gMenuClose(); if (p) window.open(gProfile(p), "_blank", "noopener"); return null; }
    if (k === "g-lay-boxes" || k === "g-lay-grid") return gLayout(k.slice(6));
    // NAMED (Dec 16 2026, LDV): the desktop host's 8 layouts and Adjust camera on a tile. BEFORE none
    if (S.dk && k.indexOf("g-lay-") === 0 && DK_LAYS.indexOf(k.slice(6)) !== -1) return gLayout(k.slice(6));
    if (k === "g-frame") { gMenuClose(); return dkFrameStart(uid); }
    if (k === "g-request") return gRequest();
    if (k === "g-join") { closeSheet(); return gPost("join").then(function (r) { if (!r.ok) cmRefused(r.body.error || TEXT.loadErr); else gMe({ state: "on" }); return r; }); }
    if (k === "g-notnow") { closeSheet(); return gPost("leave").then(function () { gMe({ state: null }); }); }
    if (k === "g-leave") return gLeave();
    if (k === "g-mic") return gMic();
    if (k === "g-cam") return gCam();
    if (k === "g-flip") return gFlip();
    return null;
  }

  /* Watching (LVWatch, LVWaiting, LVEndViewer) */
  function watch(id) {
    // NAMED (Dec 16 2026, LDV): from DK_MIN wide the desktop screen; another live from LIVE NOW closes the open one first. BEFORE none
    S.dk = dkNow(); if (S.dk && !dkLeave()) return Promise.resolve(null);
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
      // NAMED (Dec 16 2026, LDV): on desktop the board 1 screen (dkWatchHtml); the phone's below, unchanged. BEFORE show('<div class="bflv-stage">...
      var r2 = show(S.dk ? dkWatchHtml(st) : '<div class="bflv-stage"><video id="bflvVideo" muted playsinline autoplay></video></div><div class="bflv-shade"></div>' +
        '<div class="bflv-hpill"><button type="button" class="bflv-hwho" data-lv="more" aria-label="' + esc(host.name) + ", " + TEXT.more + '">' + avatar(host, 36) +
        '<span style="display:block;min-width:0"><span class="bflv-hname" style="display:block">' + esc(host.name) + '</span><span class="bflv-hrow"><span class="bflv-tag">LIVE</span>' +
        '<span class="bflv-wc"><span id="bflvEye">' + esc(st.watching) + '</span>' + TEXT.watchingN + '</span></span></span></button>' +
        (!st.following && !st.mine ? '<button type="button" class="bflv-pfollow" data-lvfollow="' + esc(host.id) + '">' + TEXT.follow + '</button>' : "") + '</div>' +
        '<button type="button" class="bflv-ib bflv-x" data-lv="back" aria-label="' + TEXT.close2 + '">' + ICON.x + '</button>' +
        gViewerHtml() +   // NAMED (Dec 14 2026, MGC): Request to join, "You are live with", the guest's controls (hidden until they apply). BEFORE: none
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
      lvVoice(video, host.id);   // PIFX 2026-12-21: the host's Live ring glows with their voice. BEFORE: none
      video.muted = true;   // NAMED (Dec 10 2026, CT): the live starts muted, as its attribute says, set here too: the coin effect's sound reads this mute. BEFORE: the attribute only
      var v = new Viewer({
        onWaiting: function (on) {
          if (on) { pill.textContent = TEXT.waiting(host.name || "the host"); pill.hidden = false; pill.setAttribute("data-waiting", "1"); }
          else if (pill.getAttribute("data-waiting")) { pill.removeAttribute("data-waiting"); pill.textContent = TEXT.tapSound; pill.hidden = !muted; }
        }
      });
      S.viewer = v; S.video = video;
      if (S.dk) dkStart(false); else video.addEventListener("resize", wideFit);   // NAMED (Dec 16 2026, LDV): the desktop tick; a phone fits a wide stream (wideFit). BEFORE none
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
      else if (k === "endlive") { closeSheet(); endHost(); }   // PIFX 2026-12-21: from the End your Live? sheet. BEFORE: endHost() alone
      else if (k === "endask") endAsk();   // PIFX 2026-12-21: End asks first. BEFORE: none
      else if (k === "viewers") viewersSheet();   // PIFX 2026-12-21. BEFORE: none
      else if (k === "bagtoggle") bagToggle(a);   // PIFX 2026-12-21. BEFORE: none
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
      else if (k === "music") { toolsClose(); if (S.host && S.host.music) S.host.music.open(); }   // MUSIC 2026-12-31: BEFORE: none
      else if (k === "buy") buy(a);
      // NAMED (Dec 19 2026, LX): Share your Live (the sheet's Send, Copy link and More) and Go live's cover choices. BEFORE none
      else if (k === "lxshare") lxShare();
      else if (k === "lx-send") lxSend();
      else if (k === "lx-copy") lxCopy();
      else if (k === "lx-more") lxMore();
      else if (k === "cov-pick" || k === "cov-take") { var cf = document.getElementById(k === "cov-pick" ? "bflvCovPick" : "bflvCovTake"); if (cf) cf.click(); }
      else if (k === "cov-prof") { S.cov = null; lxCovDraw(); }
      else if (k.indexOf("g-") === 0) gAct(k, a);   // NAMED (Dec 14 2026, MGC): every guest control. BEFORE: none
      else if (k.indexOf("dk-") === 0) dkAct(k, a);   // NAMED (Dec 16 2026, LDV): the desktop controls. BEFORE none
      return;
    }
    // NAMED (Dec 6 2026, MG-A): a comment (its menu), the menu's actions and the tip sheet's amounts
    var lc = t.closest("[data-lvc]");
    if (lc && S.root && S.root.contains(lc)) { cmMenu(lc); return; }
    var lxp = t.closest("[data-lxp]");   // NAMED (Dec 19 2026, LX): a person in Share your Live's Send in BizForce. BEFORE none
    if (lxp && S.sheet && S.sheet[1].contains(lxp)) { lxPick(lxp); return; }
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
    // NAMED (Dec 19 2026, LX): Share your Live, the Full camera's zoom, Go live's cover and the LIVE grid's tile. BEFORE none
    lxShare: lxShare, lxSend: lxSend, lxCopy: lxCopy, lxMore: lxMore, lxFind: lxFind, lxPick: lxPick, fzSet: fzSet, fzCaps: fzCaps, coverZoom: coverZoom,
    lxTile: lxTile, lxCovChosen: lxCovChosen, lxCovReady: lxCovReady, FZ_MAX: FZ_MAX, LX_TITLE_MAX: LX_TITLE_MAX,
    lxGoWire: lxGoWire, lxCovDraw: lxCovDraw, lxZoomHtml: lxZoomHtml, lxShareBtn: lxShareBtn, fzWire: fzWire, renderNow: renderNow, dkNowList: dkNowList,
    postTipFx: postTipFx,   // NAMED (Dec 11 2026, TP)
    giftOn: giftOn, giftsJs: giftsJs, cmGifts: cmGifts, giftAudio: function () { return GA.ctx; },   // NAMED (Dec 12 2026, LG)
    // NAMED (Dec 6 2026, MG-B)
    camRect: camRect, photoSlot: photoSlot, fitIn: fitIn, viewOf: viewOf, slowRule: slowRule, loadPhoto: loadPhoto, prodShow: prodShow, buy: buy, pinSet: pinSet, hostTools: hostTools, phWire: phWire, phPlace: phPlace,
    SLOW_BPS: SLOW_BPS, SLOW_BEHIND: SLOW_BEHIND, PHOTO_MAX: PHOTO_MAX,
    // NAMED (Dec 7 2026, LT): the Tools button and the camera zoom
    pillClock: pillClock, cmLayout: cmLayout, atText: atText,   // NAMED (Dec 9 2026, LC): the LIVE pill's time, the host's chat
    toolsOpen: toolsOpen, camWire: camWire, camBox: camBox, camDraw: camDraw, camFrame: camFrame, camClamp: camClamp, camShow: camShow, camHide: camHide, ZOOM_MAX: ZOOM_MAX, CAM_HIDE_MS: CAM_HIDE_MS,
    // NAMED (Dec 10 2026, CT): the coin tip effect
    // NAMED (Dec 14 2026, MGC): Live guests
    gTiles: gTiles, gStack: gStack, gClamp: gClamp, gFrame: gFrame, gGrid: gGrid, gEvent: gEvent, gSheet: gSheet, gAct: gAct, gFit: gFit, gMix: gMix, gState: gState, gMenu: gMenu, gViewer: gViewer,
    GPeer: GPeer, GMAX: GMAX, GBOX: GBOX, GCLEAR: GCLEAR, GGRID1: GGRID1, GGRID4: GGRID4, gGrid4For: gGrid4For, gGrid1For: gGrid1For, gBoxLimFor: gBoxLimFor, gBoxLim: gBoxLim, GBOX_MIN: GBOX_MIN, G_CONNECT_MS: G_CONNECT_MS, G_STALL_MS: G_STALL_MS, G_RET: G_RET,
    fxTip: fxTip, fxPick: fxPick, fxKey: fxKey, fxHash: fxHash, fxBuild: fxBuild, fxStop: fxStop, cmOn: cmOn, FX_T: FX_T, FX_MAX: FX_MAX, FX_KINDS: FX_KINDS, FX_SOUND: FX_SOUND };   // NAMED (Dec 6 2026, MG-A): + Room, shareLink, share
  /* ══ NAMED (Dec 16 2026, LDV): desktop Live (the owner's boards live-desktop.png 1-3, live-desktop-2.png 4-6 and live-framing.png 7).
     A screen opened from DK_MIN (1024 px) wide and up (open, watch, Go live) is the desktop one: the site's left column (Home, Live,
     Market, Following, Inbox, Profile and LIVE NOW), the stream in the middle, the title row (Follow, Message, Share) or the host's bar
     (LIVE, watching, Pin product, Camera layout, End live), and the chat panel on the right (the pinned product, the comments, the box,
     Gifts, Tip, Share, Send; the host's Guests tab). Below DK_MIN every screen is the phone's, unchanged: nothing here runs unless S.dk.
     Every function is the phone's own (the same routes, rules and limits); only where things sit changes.
     The owner's answers (Dec 16 2026): a desktop host sends 1280 x 720 (WIDE: the same codec, bitrate and frame rate as VIDEO); a phone
     host keeps 720 x 1280; players read the size from the stream. An upright stream on the desktop player is Fit (upright in the middle,
     the soft blurred sides) or Fill (cropped to the full width), the viewer's choice; a wide stream fills the player. Message only opens
     Inbox with the host. Framing (board 7) is kept in memory for this live only; a reload returns to the automatic fit.
     The 8 guest layouts are drawn into the host's composite in frame pixels (1280 x 720), so every viewer sees the same picture. No
     tile reaches the top band (DK.top: the host's pill, Request to join, Guests, Exit full screen) or the bottom right corner (DK.ctlX,
     DK.ctlY: the view switch and Fit / Fill); the comments, the pinned product and the box are in the panel, beside the stream, and in
     full screen the stream is placed left of the see-through chat. BEFORE (none: desktop showed the phone's overlay at every width). ══ */
  var DK_MIN = 1024;
  var WIDE = Object.assign({}, VIDEO, { width: 1280, height: 720 });
  var DK = { W: 1280, H: 720, top: 96, side: 24, bottom: 24, gap: 16, ctlX: 680, ctlY: 624, bw: 200, bh: 150, k: 1.8, sh: 120, tr: 0.7 };   // NAMED (Dec 17 2026, LDVF): + sh (Spotlight's row), tr (Grid's upright tile, board 3's 152 x 218). BEFORE k: 1.8 };
  var DK_LAYS = ["boxes", "boxes_left", "boxes_bottom", "boxes_top", "spotlight", "side", "grid", "grid_row"];
  var DK_IDLE = 3000;   // NAMED (Dec 17 2026, LDVF): board 1's view controls and the frame buttons hide 3 s after the last mouse move over the player. BEFORE none
  var DK_ZMIN = 1, DK_ZSTEP = 0.1, DK_ROOM = { viewer: 92, host: 110 }, G_RET_W = { w: 640, h: 360 };
  var DKT = { search: "Search lives, people, products", nav: "BizForce", home: "Home", market: "Market", following: "Following", inbox: "Inbox", profile: "Profile",
    liveNow: "LIVE NOW", chat: "Chat", guests: "Guests", message: "Message", gifts: "Gifts", view: "View", standard: "Standard", theater: "Theater", full: "Full screen",
    exitFull: "Exit full screen", hideChat: "Hide chat", showChat: "Show chat", fitFill: "Picture", fit: "Fit", fill: "Fill", pin: "Pin product", camLayout: "Camera layout",
    adjust: "Adjust camera", drag: "Drag to move", zoom: "Zoom", zoomIn: "Zoom in", zoomOut: "Zoom out", reset: "Reset", done: "Done", guestLayout: "Guest layout",
    layNote: "Drag any box to move it. Everyone watching sees the same layout, in every view.", started: function (ago) { return "started " + ago; },
    lays: { boxes: "Boxes right", boxes_left: "Boxes left", boxes_bottom: "Boxes bottom", boxes_top: "Boxes top", spotlight: "Spotlight", side: "Side by side", grid: "Grid 2 x 2", grid_row: "Grid row" } };
  // the screen's CSS width, as a media query reads it (the same as innerWidth in a browser; a page with no matchMedia is a phone's)
  function dkNow() { return !!(window.matchMedia && window.matchMedia("(min-width: " + DK_MIN + "px)").matches); }
  function vidOf(h) { return h && h.wide ? WIDE : VIDEO; }
  function dkLay() { var G = S.g, l = G && G.snap && G.snap.layout; return DK_LAYS.indexOf(l) !== -1 ? l : "boxes"; }
  function dkCount(n) { n = Number(n) || 0; return n >= 1000 ? (Math.round(n / 100) / 10).toFixed(1).replace(/\.0$/, "") + "K" : String(n); }
  function dkMe() { try { var u = JSON.parse(window.localStorage.getItem("bf_user") || "null"); return u && typeof u === "object" ? u : { name: "You" }; } catch (e) { return { name: "You" }; } }

  /* ── the 8 layouts, in frame pixels ── */
  function dkBoxes(lay, n) {
    var out = [], w = DK.bw, h = DK.bh, g = DK.gap, i, x0 = (DK.W - (n * w + (n - 1) * g)) / 2;
    for (i = 0; i < n; i++) {
      if (lay === "boxes_left") out.push([DK.side, DK.top + i * (h + g), w, h]);
      else if (lay === "boxes_bottom") out.push([DK.side + i * (w + g), DK.H - DK.bottom - h, w, h]);
      else if (lay === "boxes_top") out.push([x0 + i * (w + g), DK.top, w, h]);
      else out.push([DK.W - DK.side - w, DK.top + i * (h + g), w, h]);
    }
    return out;
  }
  function dkCells(lay, n) {
    var L = DK.side, T = DK.top, g = DK.gap, aw = DK.W - 2 * DK.side, ah = DK.ctlY - T, half = (aw - g) / 2, i, out;
    // NAMED (Dec 17 2026, LDVF) (fix 2, board 6): Spotlight's guests in one row under the host, its 3 places across the full width (fewer guests centred), above the
    // view switch. BEFORE out = [[L, T, aw, DK.H - DK.bottom - DK.bh - g - T]] and DK.bw x DK.bh boxes from the left at DK.H - DK.bottom - DK.bh
    if (lay === "spotlight") {
      var sw3 = (aw - 2 * g) / 3, sx = L + (aw - (n * sw3 + (n - 1) * g)) / 2;
      out = [[L, T, aw, ah - DK.sh - g]];
      for (i = 0; i < n; i++) out.push([sx + i * (sw3 + g), T + ah - DK.sh, sw3, DK.sh]);
      return out;
    }
    if (lay === "side") {
      var x = L + half + g, hh = (ah - g) / 2, q = (half - g) / 2;
      // NAMED (Dec 17 2026, LDVF) (fix 2, board 6): the host's half as tall as the guests' (two equal boxes with 1 guest). BEFORE [L, T, half, DK.H - DK.bottom - T]
      out = [[L, T, half, ah]];
      if (n === 1) out.push([x, T, half, ah]);
      else if (n === 2) out.push([x, T, half, hh], [x, T + hh + g, half, hh]);
      else if (n >= 3) out.push([x, T, q, hh], [x + q + g, T, q, hh], [x, T + hh + g, half, hh]);
      return out;
    }
    if (lay === "grid_row") {
      // NAMED (Dec 17 2026, LDVF) (fix 2, board 6): near-square tiles (35 x 32 in its picture). BEFORE h = Math.min(ah, Math.round(w * 3 / 4))
      var m = n + 1, w = (aw - g * (m - 1)) / m, h = Math.min(ah, Math.round(w * 32 / 35)), y = T + (ah - h) / 2;
      out = []; for (i = 0; i < m; i++) out.push([L + i * (w + g), y, w, h]);
      return out;
    }
    // NAMED (Dec 17 2026, LDVF) (fix 2, board 3): Grid is upright tiles (DK.tr wide to 1 high) centred in the stream: 2 side by side with 1 guest, 2 x 2 with 2 or 3.
    // BEFORE two halves (half x ah) with 1 guest, else four wide cells (half x (ah - g) / 2) across the whole width
    var rows = n <= 1 ? 1 : 2, th = rows === 1 ? ah : (ah - g) / 2, tw = Math.round(th * DK.tr), gx = L + (aw - (2 * tw + g)) / 2, cl = [];
    for (i = 0; i < rows * 2; i++) cl.push([gx + (i % 2) * (tw + g), T + Math.floor(i / 2) * (th + g), tw, th]);
    return n <= 1 ? cl.slice(0, n + 1) : cl;
  }
  /* A dragged box (the Boxes layouts) stays in the safe area and out of the bottom right corner (the shorter way out). */
  function dkClamp(x, y, w, h) {
    x = Math.min(Math.max(x, DK.side), DK.W - DK.side - w);
    y = Math.min(Math.max(y, DK.top), DK.H - DK.bottom - h);
    if (x + w > DK.ctlX && y + h > DK.ctlY) { if (y + h - DK.ctlY <= x + w - DK.ctlX) y = DK.ctlY - h; else x = DK.ctlX - w; }
    return [x, y];
  }
  /* Every tile: { id, r, host, guest, full, drag }. No guests: the host's camera fills the frame. */
  function dkTiles(h) {
    var on = gOn(), lay = dkLay(), n = on.length, out = [];
    if (!n) return [{ id: "host", r: [0, 0, DK.W, DK.H], host: true, full: true }];
    if (lay.indexOf("boxes") === 0) {
      out.push({ id: "host", r: [0, 0, DK.W, DK.H], host: true, full: true });
      var st = dkBoxes(lay, n), bx = S.dkBoxes || {};
      on.forEach(function (x, i) {
        var r = st[i].slice(), b = bx[x.id];
        if (b && b.lay === lay) { var c = dkClamp(b.x, b.y, r[2], r[3]); r[0] = c[0]; r[1] = c[1]; }
        out.push({ id: x.id, r: r, guest: x, drag: true });
      });
      return out;
    }
    var cells = dkCells(lay, n);
    out.push({ id: "host", r: cells[0], host: true });
    on.forEach(function (x, i) { out.push({ id: x.id, r: cells[i + 1], guest: x }); });
    for (var j = n + 1; j < cells.length; j++) out.push({ id: "empty", r: cells[j] });
    return out;
  }

  /* ── the composite of a desktop host (Host.prototype.compose sends a wide host here) ── */
  function dkZ(lay, who) { var m = S.dkZ && S.dkZ[lay]; return m && m[who] || null; }
  function dkZSet(lay, who, z) { S.dkZ = S.dkZ || {}; (S.dkZ[lay] || (S.dkZ[lay] = {}))[who] = z; }
  /* Board 7's limits: zoom DK_ZMIN to ZOOM_MAX (1.0 to 3.0) times the automatic fit (cover); the picture always covers its tile. */
  function dkZClamp(z, r, sw, sh) {
    z.k = Math.min(Math.max(Number(z.k) || 1, DK_ZMIN), ZOOM_MAX);
    var s = sw && sh ? Math.max(r[2] / sw, r[3] / sh) * z.k : 0;
    var mx = s ? Math.max(0, (sw * s - r[2]) / (2 * r[2])) : 0, my = s ? Math.max(0, (sh * s - r[3]) / (2 * r[3])) : 0;
    z.fx = Math.min(Math.max(Number(z.fx) || 0, -mx), mx); z.fy = Math.min(Math.max(Number(z.fy) || 0, -my), my);
    return z;
  }
  function dkCompose(h) {
    var c = h.cv, g = h.cg, v = h.video; if (!c || !g || !v) return false;
    var W = c.width, H = c.height, vw = v.videoWidth || W, vh = v.videoHeight || H, lay = dkLay(), k = DK.k, rects = {}, me = (S.g && S.g.snap && S.g.snap.host) || {};
    g.fillStyle = "#070B18"; g.fillRect(0, 0, W, H);
    dkTiles(h).forEach(function (t) {
      if (t.full) { camDraw(g, v, vw, vh, [0, 0, W, H], dkZ(lay, "host")); return; }
      if (t.host) { var r = t.r.slice(); gTile(g, r, k, v, vw, vh, dkZ(lay, "host")); r.tag = gTag(g, r, k, me.name || TEXT.gYou, true, false); rects.host = r; return; }
      if (t.guest) { rects[t.id] = dkGuestTile(g, t, k, lay); return; }
      gTile(g, t.r, k, null, 0, 0);
    });
    var p = h.lay.photo; if (p) g.drawImage(p.img, p.x, p.y, p.w, p.h);
    h.gRects = rects; gAfter(h);
    return true;
  }
  function dkGuestTile(g, t, k, lay) {
    var r = t.r.slice(), x = t.guest, p = S.g && S.g.peers[x.id], v = p && p.video, live = v && v.readyState >= 2 && v.videoWidth;
    gTile(g, r, k, live ? v : null, live ? v.videoWidth : 0, live ? v.videoHeight : 0, dkZ(lay, x.id));
    if (!live || x.dropped) {
      g.save(); g.fillStyle = "rgba(0,0,0,.55)"; rounded(g, r, 10 * k); g.fill();
      g.fillStyle = "#E6EAF5"; g.font = "600 " + (12 * k) + "px " + gFont(); g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(x.dropped ? TEXT.gReconnecting : TEXT.gConnecting, r[0] + r[2] / 2, r[1] + r[3] / 2); g.restore();
    }
    r.tag = gTag(g, r, k, x.name || "A member", false, x.muted);
    return r;
  }
  /* A desktop guest's own framing, sent by signal: kept per layout, clamped to their tile here. */
  function dkFrameIn(from, f) {
    var h = S.host; if (!h || !h.wide || !f || typeof f !== "object" || DK_LAYS.indexOf(f.lay) === -1 || !gSeated(from)) return false;
    if (f.reset) { if (S.dkZ && S.dkZ[f.lay]) delete S.dkZ[f.lay][from]; return true; }
    var t = f.lay === dkLay() ? dkTiles(h).filter(function (x) { return x.id === from; })[0] : null, p = S.g && S.g.peers[from], v = p && p.video;
    var r = t ? t.r : f.lay.indexOf("boxes") === 0 ? dkBoxes(f.lay, 1)[0] : dkCells(f.lay, 1)[1];
    dkZSet(f.lay, from, dkZClamp({ k: f.k, fx: f.fx, fy: f.fy }, r, v && v.videoWidth || 0, v && v.videoHeight || 0));
    return true;
  }

  /* ── the screens ── */
  function dkStyle() {
    if (document.getElementById("bflv-dk-style")) return;
    var s = document.createElement("style"); s.id = "bflv-dk-style"; s.textContent = DK_CSS; document.head.appendChild(s);
  }
  function dkShell(html) {
    var hosting = !!(S.host && S.host.live), tg = hosting ? ' target="_blank" rel="noopener"' : "", main = html.indexOf('<div class="bfdk-main') === 0;
    return '<div class="bfdk-top"><a class="bfdk-logo" href="/home.html"' + tg + '>BizForce<b>AI</b></a>' +
      '<button type="button" class="bfdk-search" data-lv="dk-search">' + DKT.search + '</button>' +
      '<a class="bfdk-me" href="/profile.html"' + tg + ' aria-label="' + DKT.profile + '">' + avatar(dkMe(), 32) + '</a></div>' +
      '<div class="bfdk-body' + (main ? "" : " is-plain") + '"><nav class="bfdk-nav" aria-label="' + DKT.nav + '">' + dkNav() + '</nav>' +
      (main ? html : '<div class="bfdk-main bfdk-plain">' + html + '</div>') + '</div>';
  }
  function dkNav() {
    var hosting = !!(S.host && S.host.live), tg = hosting ? ' target="_blank" rel="noopener"' : "";
    var a = function (w, href) { return '<a class="bfdk-nl" href="' + href + '"' + tg + '>' + w + '</a>'; };
    return a(DKT.home, "/home.html") +
      (hosting ? '<span class="bfdk-nl is-on" aria-current="page">' + TEXT.live + '</span>' : '<button type="button" class="bfdk-nl is-on" data-lv="dk-now" aria-current="page">' + TEXT.live + '</button>') +
      a(DKT.market, "/marketplace.html") + a(DKT.following, "/home.html?tab=following") +   // NAMED (Dec 17 2026, LDVF) (fix 7): the Following feed (home's Following tab). BEFORE "/home.html"
       a(DKT.inbox, "/inbox.html") + a(DKT.profile, "/profile.html") +
      '<div class="bfdk-nh">' + DKT.liveNow + '</div><div id="bfdkNow">' + dkNowList() + '</div>';
  }
  function dkNowList() {
    var b = S.now; if (!b) { dkNowFetch(); return ""; }
    var hosting = !!(S.host && S.host.live), cur = S.watching && S.watching.id;
    return (b.streams || []).slice(0, 10).map(function (s) {
      // NAMED (Dec 19 2026, LX): the Live's cover (else the profile photo), its title in two lines and the host. BEFORE
      // avatar(s.host, 28) + '<span>' + esc(s.host && s.host.name) + '</span><em>' + ...
      var pic = lxCoverOf(s);
      var inner = (pic ? '<img class="bflv-av bfdk-nwc" src="' + esc(pic) + '" alt="">' : '<span class="bflv-av bfdk-nwc" aria-hidden="true">' + esc(initials(s.host && s.host.name)) + '</span>') +
        '<span class="bfdk-nwt"><b>' + esc(lxTitleOf(s)) + '</b><span>' + esc(s.host && s.host.name) + '</span></span><em>' + esc(dkCount(s.watching)) + '</em>';
      return hosting || s.id === cur ? '<span class="bfdk-nw' + (s.id === cur ? " is-on" : "") + '">' + inner + '</span>'
        : '<button type="button" class="bfdk-nw" data-lvwatch="' + esc(s.id) + '">' + inner + '</button>';
    }).join("");
  }
  function dkNowFetch() {
    if (S.dkNowP) return;
    S.dkNowP = call("GET", "/api/live").then(function (r) {
      if (r.ok && !S.now) { S.now = r.body; var e = document.getElementById("bfdkNow"); if (e) e.innerHTML = dkNowList(); }
    }).catch(function () { /* the list stays empty */ }).then(function () { S.dkNowP = null; });
  }
  function dkPill(p, n, mine) {
    return '<div class="bflv-hpill bfdk-hpill"><button type="button" class="bflv-hwho"' + (mine ? ' tabindex="-1"' : ' data-lv="more"') + ' aria-label="' + esc(p.name) + (mine ? "" : ", " + TEXT.more) + '">' +
      avatar(p, 26) + '<span class="bflv-hname">' + esc(p.name) + '</span></button><span class="bfdk-ltag">LIVE</span>' +
      '<span class="bflv-wc"><span data-dkeye="k">' + esc(dkCount(n)) + '</span>' + TEXT.watchingN + '</span></div>';
  }
  function dkBr(viewer) {
    var v = function (k, w) { return '<button type="button" class="bfdk-vb" data-lv="dk-view-' + k + '" aria-pressed="' + (k === "standard") + '">' + w + '</button>'; };
    return '<div class="bfdk-br">' + (viewer ? '<span class="bfdk-fit" role="group" aria-label="' + DKT.fitFill + '"><button type="button" class="bfdk-vb" data-lv="dk-fit" aria-pressed="true">' + DKT.fit + '</button>' +
      '<button type="button" class="bfdk-vb" data-lv="dk-fill" aria-pressed="false">' + DKT.fill + '</button></span>' : "") +
      '<span class="bfdk-views" role="group" aria-label="' + DKT.view + '">' + v("standard", DKT.standard) + v("theater", DKT.theater) + v("full", DKT.full) + '</span></div>';
  }
  function dkFullBtns() {
    return '<button type="button" class="bfdk-pb bfdk-onfull" data-lv="dk-showchat">' + DKT.showChat + '</button><button type="button" class="bfdk-pb bfdk-onfull" data-lv="dk-exitfull">' + DKT.exitFull + '</button>';
  }
  function dkChat(host, st) {
    // NAMED (Dec 17 2026, LDVF) (fix 3, boards 3 and 6): the host's "Say something..." box and Send sit under both tabs, the Guests tab above them. BEFORE the box
    // inside #bfdkChatPane (cmLayer(host) whole), hidden with the chat
    var hs = host ? hostSay() : "", cl = cmLayer(host); if (host) cl = cl.slice(0, cl.length - hs.length);
    var bar = host ? "" : '<div class="bflv-cbar" id="bflvCbar"><input class="bflv-cbox" id="bflvCbox" type="text" maxlength="150" enterkeyhint="send" autocomplete="off" placeholder="' + esc(TEXT.say) + '" aria-label="' + esc(TEXT.say) + '" hidden>' +
      (st.mine ? "" : '<button type="button" class="bfdk-gb" data-lv="gifts">' + ICON.gift + '<span>' + DKT.gifts + '</span></button>') +
      '<button type="button" class="bflv-round is-tip" data-lv="tip" aria-label="' + TEXT.tipBfc + '" hidden>' + coinImg(22) + '</button>' +
      '<button type="button" class="bflv-round" data-lv="share" aria-label="' + TEXT.share + '">' + ICON.share + '</button><span class="bfdk-sp"></span>' +
      '<button type="button" class="bflv-send" data-lv="send" hidden>' + TEXT.send + '</button></div>';
    return '<aside class="bfdk-chat" id="bfdkChat" aria-label="' + DKT.chat + '">' + gStars() +
      '<div class="bfdk-tabs" role="tablist"><button type="button" class="bfdk-tab" role="tab" data-lv="dk-tab-chat" aria-selected="true">' + DKT.chat + '</button>' +
      (host ? '<button type="button" class="bfdk-tab" role="tab" data-lv="dk-tab-guests" aria-selected="false">' + DKT.guests + '</button>' : "") +
      '<span class="bfdk-wn"><span data-dkeye="k">' + esc(dkCount(st.watching)) + '</span>' + TEXT.watchingN + '</span>' +
      '<button type="button" class="bfdk-pb bfdk-hide" data-lv="dk-hidechat">' + DKT.hideChat + '</button></div>' +
      '<div class="bfdk-pane" id="bfdkChatPane"><div class="bflv-prod' + (host ? " is-host" : "") + '" id="bflvProd" hidden></div>' + cl + bar + '</div>' +
      (host ? '<div class="bfdk-pane bfdk-gpane" id="bfdkGpane" hidden><div class="bflv-gbody" id="bfdkGbody"></div></div><div class="bfdk-pane bfdk-hsay">' + hs + '</div>' : "") +
      '<span id="bflvEye" hidden>' + esc(st.watching || 0) + '</span></aside>';
  }
  /* Board 1: the viewer. Every id the phone's watch uses is here, so the same code runs it. */
  function dkWatchHtml(st) {
    var host = st.host || {}, t0 = st.t0 || Date.parse(st.started_at || ""), ago = t0 ? " &middot; " + esc(DKT.started(minutesAgo(Date.now() - t0))) : "";
    return '<div class="bfdk-main"><div class="bfdk-player" id="bfdkPlayer"><canvas class="bfdk-blur" id="bfdkBlur" width="64" height="36" aria-hidden="true"></canvas>' +
      '<div class="bflv-stage" id="bflvStage"><video id="bflvVideo" muted playsinline autoplay></video></div>' +
      dkPill(host, st.watching, false) + '<button type="button" class="bflv-pill" id="bflvPill" data-lv="sound">' + TEXT.tapSound + '</button>' +
      // NAMED (Dec 17 2026, LDVF) (fix 5, board 7): + the Adjust camera bar inside the player, on the tile being framed. BEFORE it came after the title row
      '<div class="bfdk-tr">' + gViewerHtml() + dkFullBtns() + '</div>' + dkBr(true) + '<div class="bfdk-frame" id="bfdkFrame" role="group" aria-label="' + DKT.adjust + '" hidden></div></div>' +
      '<div class="bfdk-info">' + avatar(host, 44) + '<span class="bfdk-ttl"><b>' + esc(st.title || host.name) + '</b><span>' + esc(host.name) + ago + '</span></span>' +
      (!st.following && !st.mine ? '<button type="button" class="bflv-follow" data-lvfollow="' + esc(host.id) + '">' + TEXT.follow + '</button>' : "") +
      // Message is a link to Inbox with the host: it only opens Inbox and never sends anything (the owner's decision 3); Live itself never changes the address
      (!st.mine && host.id ? '<a class="bfdk-ob bfdk-msg" href="/inbox.html?with=' + esc(encodeURIComponent(host.id)) + '">' + DKT.message + '</a>' : "") +
      '<button type="button" class="bfdk-rb" data-lv="dk-share" aria-label="' + TEXT.share + '">' + ICON.share + '</button></div></div>' + dkChat(false, st);
  }
  /* Boards 3 and 6: the host. The photo's selection sits in the stage (a transformed box, so its fixed Remove and hint place as on the phone). */
  function dkHostHtml() {
    var me = dkMe(), dot = function (l, t) { return '<span class="bflv-dot" style="left:' + l + ';top:' + t + '"></span>'; };
    return '<div class="bfdk-main"><div class="bfdk-player is-host" id="bfdkPlayer"><canvas class="bfdk-blur" id="bfdkBlur" width="64" height="36" aria-hidden="true"></canvas>' +
      '<div class="bflv-stage" id="bflvStage"><div class="bflv-ph" id="bflvPh" hidden>' + dot("0", "0") + dot("100%", "0") + dot("0", "100%") + dot("100%", "100%") +
      '<button type="button" class="bflv-rm" data-lv="phremove">' + TEXT.remove + '</button><span class="bflv-hint">' + DKT.drag + '</span></div></div>' +
      dkPill(me, 0, true) + '<p class="bflv-slow" id="bflvSlow" role="status" hidden>' + TEXT.slowConn + '</p>' +
      // NAMED (Dec 17 2026, LDVF) (fix 5, board 7): + the Adjust camera bar inside the player. BEFORE it came after the host's bar
      '<div class="bfdk-tr">' + gPill() + dkFullBtns() + '</div>' + dkBr(false) + '<div class="bfdk-frame" id="bfdkFrame" role="group" aria-label="' + DKT.adjust + '" hidden></div></div>' +
      '<div class="bfdk-hbar"><span class="bfdk-hlive" role="status" aria-label="' + TEXT.live + '"><b>LIVE</b><span id="bflvClock">00:00</span></span>' +
      '<span class="bfdk-hw"><span data-dkeye="n">0</span>' + TEXT.watchingN + '</span><span class="bfdk-sp"></span>' +
      // NAMED (Dec 19 2026, LX, the Share your Live mock-up): + Share, outlined in the gradient, before Pin product. BEFORE none
      '<button type="button" class="bfdk-hb bflv-xsdk" data-lv="lxshare">' + ICON.share + '<span>' + TEXT.share + '</span></button>' +
      '<button type="button" class="bfdk-hb" data-lv="product" aria-pressed="false">' + DKT.pin + '</button>' +
      '<span class="bfdk-cw"><button type="button" class="bfdk-hb" id="bfdkCamBtn" data-lv="dk-cam" aria-expanded="false" aria-controls="bfdkCamPop">' + DKT.camLayout + '</button>' +
      '<span class="bfdk-pop" id="bfdkCamPop" hidden><button type="button" class="bflv-mi" data-lv="dk-adjust">' + DKT.adjust + '</button><button type="button" class="bflv-mi" data-lv="photo">' + TEXT.photo + '</button></span></span>' +
      '<button type="button" class="bfdk-hb is-red" data-lv="endask">' + TEXT.endLive + '</button></div>' +   // PIFX 2026-12-21: End asks first on desktop too. BEFORE: data-lv endlive
      '<div class="bflv-keep">' + TEXT.keepOpen + '</div>' +
      '<input type="file" id="bflvPick" accept="image/*" hidden></div>' + dkChat(true, { watching: 0 });
  }
  /* After a desktop watch or Go live screen is shown: "You" into the stage, the view, the tick. */
  function dkStart(host) {
    var stg = document.getElementById("bflvStage"), y = document.getElementById("bflvGyou");
    if (y && stg) stg.appendChild(y);
    S.dkView = S.dkView || "standard"; S.dkTab = "chat"; if (!host) S.dkFit = "fit";
    clearInterval(S.dkT); S.dkT = setInterval(dkTick, 100);
    dkCtlWire();   // NAMED (Dec 17 2026, LDVF) (fix 1). BEFORE none
    dkMark();
  }
  /* NAMED (Dec 17 2026, LDVF) (fix 1, board 1): the view controls (Fit and Fill, Standard, Theater, Full screen) and the frame buttons rest hidden, as a video
     player's do. A mouse move (or press) over the player shows them; DK_IDLE (3 s) without one hides them again. A keyboard focus in them shows them
     and keeps them shown while it stays (they never leave the tab order). BEFORE they were always shown. */
  function dkCtlWire() {
    var p = document.getElementById("bfdkPlayer"); if (!p || p.getAttribute("data-dkctl")) return;
    p.setAttribute("data-dkctl", "1");
    ["pointermove", "pointerdown", "focusin"].forEach(function (t) { p.addEventListener(t, dkCtl); });
  }
  function dkCtl() {
    var p = document.getElementById("bfdkPlayer"); if (!p) return false;
    p.classList.add("is-ctl"); clearTimeout(S.dkCtlT);
    S.dkCtlT = setTimeout(function () { p.classList.remove("is-ctl"); }, DK_IDLE);
    return true;
  }
  function dkStop() {
    clearInterval(S.dkT); S.dkT = null; clearTimeout(S.dkCtlT); dkFrameEnd(true);   // NAMED (Dec 17 2026, LDVF): + clearTimeout(S.dkCtlT). BEFORE without
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () { /* already out */ });
    S.dkView = "standard"; S.dkChatOff = false; S.dkTab = "chat";
  }
  /* Watching another live from LIVE NOW: the open one closes first, as Back does. A guest stays where they are. */
  function dkLeave() {
    if (S.g && S.g.gp) return false;
    dkFrameEnd(true); S.watching = null; cmStop();
    if (S.viewer) { S.viewer.close(); S.viewer = null; }
    if (S.statusTimer) { clearInterval(S.statusTimer); S.statusTimer = null; }
    return true;
  }
  function dkTick() {
    if (!S.dk || !S.root || S.root.hidden) return;
    var pl = dkPlace(); if (!pl) return;
    var b = document.getElementById("bfdkBlur"), src = S.host && S.host.live ? S.host.cv : S.video;
    if (b && src && (src.videoWidth || src.width)) { try { b.getContext("2d").drawImage(src, 0, 0, b.width, b.height); } catch (e) { /* not ready */ } }
    var e1 = document.getElementById("bflvEye"), n = e1 ? Number(e1.textContent) || 0 : 0;
    Array.prototype.forEach.call(S.root.querySelectorAll("[data-dkeye]"), function (x) { var t = x.getAttribute("data-dkeye") === "n" ? n.toLocaleString("en-US") : dkCount(n); if (x.textContent !== t) x.textContent = t; });
    if (S.dkF) { if (S.dkF.lay !== dkLay() || !dkFrameRect()) dkFrameEnd(true); else dkFramePlace(); }
    if (S.g && S.g.gp) { gYou(); dkGuestBtn(); }
    dkFbs();   // NAMED (Dec 17 2026, LDVF) (fix 5). BEFORE none
  }
  function dkFrameDims() {
    var h = S.host; if (h && h.live && h.cv) return [h.cv.width, h.cv.height];
    var v = S.video; return v && v.videoWidth ? [v.videoWidth, v.videoHeight] : [VIDEO.width, VIDEO.height];
  }
  /* The player's height and the stage's box in it: a wide stream fills a 16:9 player; an upright one is Fit (whole, the blurred sides
     around it) or Fill (the full width, cropped top and bottom). In full screen with the chat shown, the stage stays left of the chat. */
  function dkPlace() {
    var r = S.root, p = document.getElementById("bfdkPlayer"), stg = document.getElementById("bflvStage"); if (!S.dk || !r || !p || !stg) return null;
    var d = dkFrameDims(), fw = d[0], fh = d[1], up = fh > fw, hosting = !!(S.host && S.host.live), full = r.classList.contains("is-full");
    r.classList.toggle("is-upright", up && !hosting);
    if (!full) {
      var w = p.clientWidth, room = Math.max(240, window.innerHeight - p.getBoundingClientRect().top - (hosting ? DK_ROOM.host : DK_ROOM.viewer));
      var ph = Math.round(up ? Math.min(w * 0.84, room) : Math.min(w * fh / fw, room)) + "px";
      if (p.style.height !== ph) p.style.height = ph;
    } else if (p.style.height) p.style.height = "";
    var PW = p.clientWidth, PH = p.clientHeight, aw = PW;
    // NAMED (Dec 17 2026, LDVF) (fix 4, board 5): in full screen the stream fills the monitor under the see-through chat; only an upright stream (Fit's blurred
    // sides) centres in the room left of the chat. BEFORE if (full && !r.classList.contains("chat-off")), every stream left of the chat
    if (full && up && !r.classList.contains("chat-off")) { var ch = document.getElementById("bfdkChat"); if (ch) aw = Math.max(200, Math.round(ch.getBoundingClientRect().left - p.getBoundingClientRect().left - 16)); }
    var sw, sh;
    // NAMED (Dec 17 2026, LDVF) (fix 6): while guests are on screen an upright stream shows whole (Fill would crop their tiles off the top or bottom); the
    // viewer's Fill comes back when they leave. BEFORE Fill cropped with guests on too
    var guests = gOn().length > 0;
    if (up && !hosting && S.dkFit === "fill" && !guests) { sw = aw; sh = aw * fh / fw; } else { var s = Math.min(aw / fw, PH / fh); sw = fw * s; sh = fh * s; }
    var box = [Math.round((aw - sw) / 2), Math.round((PH - sh) / 2), Math.round(sw), Math.round(sh)];
    stg.style.left = box[0] + "px"; stg.style.top = box[1] + "px"; stg.style.width = box[2] + "px"; stg.style.height = box[3] + "px";
    return { player: [PW, PH], stage: box, area: aw, fit: S.dkFit || "fit", upright: up, guests: guests };   // NAMED (Dec 17 2026, LDVF): + guests
  }
  function dkMark() {
    var r = S.root; if (!r || !S.dk) return;
    var v = S.dkView || "standard", fill = S.dkFit === "fill";
    r.classList.toggle("is-full", v === "full"); r.classList.toggle("is-theater", v === "theater"); r.classList.toggle("chat-off", v === "full" && !!S.dkChatOff);
    Array.prototype.forEach.call(r.querySelectorAll("[data-lv^='dk-view-']"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lv") === "dk-view-" + v)); });
    Array.prototype.forEach.call(r.querySelectorAll("[data-lv='dk-fit'],[data-lv='dk-fill']"), function (b) { b.setAttribute("aria-pressed", String((b.getAttribute("data-lv") === "dk-fill") === fill)); });
    dkPlace();
  }
  /* Standard, Theater, Full screen (the browser's full screen, of the whole page, so every sheet still shows over it). */
  function dkView(v) {
    if (!S.root || !S.dk) return null;
    S.dkView = v === "theater" || v === "full" ? v : "standard";
    var de = document.documentElement;
    if (S.dkView === "full") { if (!document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(function () { S.dkView = "standard"; dkMark(); }); }
    else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () { /* already out */ });
    dkMark();
    return S.dkView;
  }
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && S.dkView === "full") { S.dkView = "standard"; dkMark(); } });
  function dkTab(t) {
    S.dkTab = t === "guests" ? "guests" : "chat"; var r = S.root; if (!r) return S.dkTab;
    Array.prototype.forEach.call(r.querySelectorAll(".bfdk-tab"), function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-lv") === "dk-tab-" + S.dkTab)); });
    var c = document.getElementById("bfdkChatPane"), g = document.getElementById("bfdkGpane"); if (c) c.hidden = S.dkTab !== "chat"; if (g) g.hidden = S.dkTab !== "guests";
    return S.dkTab;
  }
  /* The host's Guests tab: the sheet's own content (Requests, Invite, On screen; Accept, Decline, Invite, Mute, Remove), the 8 layouts last. */
  function dkGuests(tab) {
    var C = S.cm, G = gState(); if (!C || !C.host) return Promise.resolve(null);
    G.tab = ["requests", "invite", "on"].indexOf(tab) !== -1 ? tab : (G.tab || "requests");
    dkTab("guests");
    return gList(C).then(function (r) {   // FT2 2026-12-31: BEFORE: call("GET", ".../guests"), its answer drawn whenever it came
      var box = document.getElementById("bfdkGbody"); if (!box || !r) return null;
      if (!r.ok) { box.innerHTML = '<p class="bflv-muted">' + esc(r.body.error || TEXT.loadErr) + '</p>'; return box; }
      G.list = r.body; G.snap = Object.assign({}, G.snap || {}, { layout: r.body.layout, on: r.body.on, host: r.body.host }); G.waiting = r.body.waiting || 0; gCount();
      box.innerHTML = gSheetHtml(r.body, G.tab);
      return box;
    });
  }
  function dkLayHtml(cur) {
    cur = DK_LAYS.indexOf(cur) !== -1 ? cur : "boxes";
    return '<div class="bflv-lbl">' + DKT.guestLayout + '</div><div class="bfdk-lays" role="group" aria-label="' + DKT.guestLayout + '">' + DK_LAYS.map(function (k) {
      return '<button type="button" class="bfdk-lay" data-lv="g-lay-' + k + '" aria-pressed="' + (k === cur) + '"><span class="bfdk-lpic" aria-hidden="true">' + dkPic(k) + '</span><span class="bfdk-lname">' + DKT.lays[k] + '</span></button>';
    }).join("") + '</div><p class="bflv-gnote">' + DKT.layNote + '</p>';
  }
  /* Each tile's picture is drawn from the layout itself (3 guests). */
  function dkPic(k) {
    var t = k.indexOf("boxes") === 0 ? [[0, 0, DK.W, DK.H, 1]].concat(dkBoxes(k, 3)) : dkCells(k, 3).map(function (r, i) { return i ? r : r.concat(1); });
    return t.map(function (r) {
      return '<i' + (r[4] ? ' class="is-host"' : "") + ' style="left:' + (100 * r[0] / DK.W).toFixed(1) + '%;top:' + (100 * r[1] / DK.H).toFixed(1) + '%;width:' + (100 * r[2] / DK.W).toFixed(1) + '%;height:' + (100 * r[3] / DK.H).toFixed(1) + '%"></i>';
    }).join("");
  }
  /* The host's stage: a tap on a guest's tile opens its menu (with Adjust camera); in the Boxes layouts a drag moves the box. */
  function dkWire() {
    var st = document.getElementById("bflvStage"); if (!st || st.getAttribute("data-dk")) return;
    st.setAttribute("data-dk", "1");
    var grab = null;
    function hit(cx, cy) {
      var h = S.host; if (!h || !h.live || !gOn().length) return null;
      var b = st.getBoundingClientRect(), s = b.width / DK.W, x = (cx - b.left) / s, y = (cy - b.top) / s, ts = dkTiles(h);
      for (var i = ts.length - 1; i >= 0; i--) { var t = ts[i]; if (t.guest && x >= t.r[0] && x <= t.r[0] + t.r[2] && y >= t.r[1] && y <= t.r[1] + t.r[3]) return { t: t, s: s, b: b }; }
      return null;
    }
    st.addEventListener("pointerdown", function (e) {
      if (grab || S.dkF || e.button > 0) return;
      if (e.target && e.target.closest && e.target.closest(".bfdk-fb")) return;   // NAMED (Dec 17 2026, LDVF) (fix 5): a frame button is not its tile. BEFORE none
      var g = hit(e.clientX, e.clientY); if (!g) return;
      e.preventDefault(); try { st.setPointerCapture(e.pointerId); } catch (z) { /* not captured */ }
      grab = { id: e.pointerId, g: g, x0: e.clientX, y0: e.clientY, r0: g.t.r.slice(), moved: false };
    });
    st.addEventListener("pointermove", function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      var dx = e.clientX - grab.x0, dy = e.clientY - grab.y0;
      if (!grab.moved && Math.hypot(dx, dy) < 8) return;
      grab.moved = true;   // a slide is never a tap, so it opens no menu in a tiled layout either
      if (!grab.g.t.drag) return;
      gMenuClose();
      var c = dkClamp(grab.r0[0] + dx / grab.g.s, grab.r0[1] + dy / grab.g.s, grab.r0[2], grab.r0[3]);
      (S.dkBoxes || (S.dkBoxes = {}))[grab.g.t.id] = { lay: dkLay(), x: c[0], y: c[1] };
    });
    function up(e) {
      if (!grab || e.pointerId !== grab.id) return;
      var g = grab; grab = null; if (g.moved || !S.root) return;
      var rr = S.root.getBoundingClientRect(), r = g.g.t.r, s = g.g.s;
      gMenu(g.g.t.id, [g.g.b.left - rr.left + r[0] * s, g.g.b.top - rr.top + r[1] * s, r[2] * s, r[3] * s]);
    }
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", function (e) { if (grab && e.pointerId === grab.id) grab = null; });
    document.addEventListener("pointerdown", function (e) {
      if (!S.g || !S.g.menu) return;
      if (e.target.closest && e.target.closest("#bflvGmenu")) return;
      gMenuClose();
    }, true);
  }

  /* ── board 7: framing. The host frames their own camera (Camera layout, Adjust camera) or any guest's tile (its menu); a desktop
     guest frames their own (Adjust camera in their controls; sent to the host by signal). Zoom by the slider, plus and minus or the
     wheel; drag to move; Reset; Done. Kept per person per layout, in memory. ── */
  function dkFrameRect() {
    var F = S.dkF; if (!F) return null;
    if (F.guest) {
      var gp = S.g && S.g.gp, tr = gp && gp.camS && gp.camS.getVideoTracks()[0], cs = tr && tr.getSettings ? tr.getSettings() : {};
      return gp && gp.tile ? { r: gp.tile, sw: cs.width || 640, sh: cs.height || 360 } : null;
    }
    var h = S.host; if (!h || !h.live) return null;
    var t = dkTiles(h).filter(function (x) { return x.id === F.who; })[0]; if (!t) return null;
    var v = F.who === "host" ? h.video : S.g && S.g.peers[F.who] && S.g.peers[F.who].video;
    return { r: t.r, sw: v && v.videoWidth || 0, sh: v && v.videoHeight || 0 };
  }
  function dkFrameStart(who) {
    var stg = document.getElementById("bflvStage"), bar = document.getElementById("bfdkFrame"); if (!S.dk || !stg || !bar) return null;
    if (S.dkView === "full") dkView("standard");
    dkFrameEnd(true);
    var guest = who === "me", lay = dkLay(), z = guest ? S.dkMyZ && S.dkMyZ[lay] : dkZ(lay, who);
    S.dkF = { who: who, lay: lay, guest: guest, z: z ? { k: z.k, fx: z.fx, fy: z.fy } : { k: 1, fx: 0, fy: 0 } };
    if (!dkFrameRect()) { S.dkF = null; return null; }
    var o = document.createElement("div"); o.className = "bfdk-fsel"; o.id = "bfdkFsel"; o.innerHTML = '<span>' + DKT.drag + '</span>'; stg.appendChild(o);
    bar.innerHTML = '<b>' + DKT.adjust + '</b><button type="button" class="bfdk-zb" data-lv="dk-zout" aria-label="' + DKT.zoomOut + '">&minus;</button>' +
      '<input type="range" id="bfdkZoom" min="' + (DK_ZMIN * 100) + '" max="' + (ZOOM_MAX * 100) + '" step="1" value="100" aria-label="' + DKT.zoom + '">' +
      '<button type="button" class="bfdk-zb" data-lv="dk-zin" aria-label="' + DKT.zoomIn + '">+</button>' +
      '<button type="button" class="bfdk-hb" data-lv="dk-zreset">' + DKT.reset + '</button><button type="button" class="bfdk-hb is-on" data-lv="dk-zdone">' + DKT.done + '</button>';
    bar.hidden = false;
    var pl = document.getElementById("bfdkPlayer"); if (pl) pl.classList.add("is-framing");   // NAMED (Dec 17 2026, LDVF) (fix 5). BEFORE none
    bar.querySelector("#bfdkZoom").addEventListener("input", function () { if (S.dkF) { S.dkF.z.k = Number(this.value) / 100; dkFrameApply(false); } });
    dkFrameWire(o); dkFrameApply(false);
    return S.dkF;
  }
  function dkFrameWire(o) {
    var drag = null;
    o.addEventListener("pointerdown", function (e) {
      if (e.button > 0) return;
      e.preventDefault(); e.stopPropagation(); try { o.setPointerCapture(e.pointerId); } catch (x) { /* not captured */ }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; o.classList.add("is-grab");
    });
    o.addEventListener("pointermove", function (e) {
      var F = S.dkF, R = dkFrameRect(), stg = document.getElementById("bflvStage"); if (!drag || e.pointerId !== drag.id || !F || !R || !stg) return;
      var s = stg.clientWidth / DK.W;
      F.z.fx += (e.clientX - drag.x) / s / R.r[2]; F.z.fy += (e.clientY - drag.y) / s / R.r[3]; drag.x = e.clientX; drag.y = e.clientY;
      dkFrameApply(false);
    });
    function up(e) { if (drag && e.pointerId === drag.id) { drag = null; o.classList.remove("is-grab"); dkFrameApply(true); } }
    o.addEventListener("pointerup", up); o.addEventListener("pointercancel", up);
    o.addEventListener("wheel", function (e) { if (!S.dkF) return; e.preventDefault(); dkFrameZoom(e.deltaY < 0 ? DK_ZSTEP : -DK_ZSTEP); }, { passive: false });
  }
  function dkFrameZoom(d) { var F = S.dkF; if (!F) return null; F.z.k = Math.round((F.z.k + d) * 100) / 100; dkFrameApply(false); return F.z.k; }
  /* The clamp, then the host's map (or, for a guest, their own copy and a signal at most every 200 ms, the last one always sent). */
  function dkFrameApply(send) {
    var F = S.dkF, R = dkFrameRect(); if (!F || !R) return;
    dkZClamp(F.z, R.r, R.sw, R.sh);
    if (F.guest) {
      (S.dkMyZ || (S.dkMyZ = {}))[F.lay] = { k: F.z.k, fx: F.z.fx, fy: F.z.fy };
      var now = Date.now(); clearTimeout(F.sendT);
      if (send || now - (F.sent || 0) >= 200) { F.sent = now; gSig(S.g.gp.host, { frame: { lay: F.lay, k: F.z.k, fx: F.z.fx, fy: F.z.fy } }); }
      else F.sendT = setTimeout(function () { if (S.dkF === F) dkFrameApply(true); }, 220);
    } else dkZSet(F.lay, F.who, { k: F.z.k, fx: F.z.fx, fy: F.z.fy });
    dkFramePlace();
  }
  function dkFramePlace() {
    var F = S.dkF, o = document.getElementById("bfdkFsel"), stg = document.getElementById("bflvStage"), R = dkFrameRect(); if (!F || !o || !stg || !R) return;
    var s = stg.clientWidth / DK.W, r = R.r;
    o.style.left = Math.round(r[0] * s) + "px"; o.style.top = Math.round(r[1] * s) + "px"; o.style.width = Math.round(r[2] * s) + "px"; o.style.height = Math.round(r[3] * s) + "px";
    var zi = document.getElementById("bfdkZoom"); if (zi && document.activeElement !== zi) zi.value = String(Math.round(F.z.k * 100));
    // NAMED (Dec 17 2026, LDVF) (fix 5, board 7): the bar sits on the framed tile, at its foot, centred on it and kept inside the player. BEFORE under the player
    var bar = document.getElementById("bfdkFrame"), p = document.getElementById("bfdkPlayer");
    if (bar && p && !bar.hidden) {
      var bw = bar.offsetWidth, bh = bar.offsetHeight, cx = stg.offsetLeft + (r[0] + r[2] / 2) * s, by = stg.offsetTop + (r[1] + r[3]) * s - bh - 10;
      bar.style.left = Math.round(Math.min(Math.max(cx - bw / 2, 8), p.clientWidth - bw - 8)) + "px";
      bar.style.top = Math.round(Math.min(Math.max(by, 8), p.clientHeight - bh - 8)) + "px";
    }
  }
  function dkFrameReset() {
    var F = S.dkF; if (!F) return null;
    F.z = { k: 1, fx: 0, fy: 0 }; clearTimeout(F.sendT);
    if (F.guest) { if (S.dkMyZ) delete S.dkMyZ[F.lay]; if (S.g && S.g.gp) gSig(S.g.gp.host, { frame: { lay: F.lay, reset: true } }); }
    else if (S.dkZ && S.dkZ[F.lay]) delete S.dkZ[F.lay][F.who];
    dkFramePlace();
    return F.z;
  }
  function dkFrameEnd(quiet) {
    var F = S.dkF; S.dkF = null;
    var o = document.getElementById("bfdkFsel"); if (o && o.parentNode) o.parentNode.removeChild(o);
    var b = document.getElementById("bfdkFrame"); if (b) { b.hidden = true; b.innerHTML = ""; }
    var pl = document.getElementById("bfdkPlayer"); if (pl) pl.classList.remove("is-framing");   // NAMED (Dec 17 2026, LDVF) (fix 5). BEFORE none
    if (F) clearTimeout(F.sendT);
    if (F && F.guest && !quiet && S.g && S.g.gp) gSig(S.g.gp.host, { frame: { lay: F.lay, k: F.z.k, fx: F.z.fx, fy: F.z.fy } });
  }
  /* A desktop guest of a wide (desktop host's) live: Adjust camera beside their mic, camera and flip. */
  function dkGuestBtn() {
    var c = document.getElementById("bflvGctl"); if (!c || !S.dk) return;
    var b = document.getElementById("bfdkGadj");
    if (!b) {
      b = document.createElement("button"); b.type = "button"; b.id = "bfdkGadj"; b.className = "bflv-gc"; b.setAttribute("data-lv", "dk-adjust-me"); b.setAttribute("aria-label", DKT.adjust);
      b.innerHTML = ICON.layout; c.insertBefore(b, c.querySelector(".bflv-gleave"));
    }
    var gp = S.g && S.g.gp, v = S.video; b.hidden = !(gp && gp.mode === "video" && v && v.videoWidth > v.videoHeight);
  }
  /* NAMED (Dec 17 2026, LDVF) (fix 5, board 7): a small frame button on each tile this screen may frame: the host's on every tile (their own and each guest's),
     a desktop guest's on their own. It opens Adjust camera on that tile; the tile menu's Adjust camera stays. The host's own tile, when it is
     the whole stream, has it under the top band, left (right in Boxes left, where the boxes are). BEFORE none */
  function dkFbs() {
    var stg = document.getElementById("bflvStage"); if (!S.dk || !stg) return [];
    var h = S.host, s = stg.clientWidth / DK.W, list = [], gp = S.g && S.g.gp, me = (S.g && S.g.snap && S.g.snap.host) || {};
    var at = function (who, name, r) { list.push({ who: who, name: name, x: (r[0] + r[2]) * s - 36, y: r[1] * s + 6 }); };
    if (h && h.live) dkTiles(h).forEach(function (t) {
      if (t.id === "empty") return;
      if (t.full) { var fx = dkLay() === "boxes_left" && gOn().length ? (DK.W - DK.side) * s - 30 : DK.side * s; list.push({ who: "host", name: me.name || "", x: fx, y: DK.top * s }); return; }
      at(t.host ? "host" : t.id, t.host ? me.name || "" : t.guest.name || "", t.r);
    });
    else if (gp && gp.tile) { var gb = document.getElementById("bfdkGadj"); if (gb && !gb.hidden) at("me", "", gp.tile); }
    var box = document.getElementById("bfdkFbs");
    if (!box) { box = document.createElement("div"); box.id = "bfdkFbs"; box.className = "bfdk-fbs"; stg.appendChild(box); }
    var key = list.map(function (f) { return f.who + "|" + f.name; }).join(",");
    if (box.getAttribute("data-k") !== key) {
      box.setAttribute("data-k", key);
      box.innerHTML = list.map(function (f) { return '<button type="button" class="bfdk-fb" data-lv="dk-fb" data-dkwho="' + esc(f.who) + '" aria-label="' + esc(DKT.adjust + (f.name ? ": " + f.name : "")) + '">' + ICON.layout + '</button>'; }).join("");
    }
    Array.prototype.forEach.call(box.children, function (b, i) { var f = list[i]; if (!f) return; b.style.left = Math.round(f.x) + "px"; b.style.top = Math.round(f.y) + "px"; });
    return list;
  }
  /* The gift picker (bf-gifts.js, unchanged) opens inside the chat panel: its sheet moves into the panel, without the page dim. */
  function dkPanelSheet(sh) {
    var ch = document.getElementById("bfdkChat"); if (!S.dk || !sh || !sh.el || !ch) return sh;
    if (sh.dim && sh.dim.parentNode) sh.dim.parentNode.removeChild(sh.dim);
    sh.el.classList.add("bfdk-inpanel"); ch.appendChild(sh.el);
    if (S.dkChatOff) { S.dkChatOff = false; dkMark(); }
    return sh;
  }
  /* A phone watching a wide (desktop host's) stream: the stage takes the stream's shape across the screen, so the whole picture shows. */
  function wideFit() {
    if (S.dk) return false;
    var v = S.video, st = v && v.parentNode; if (!v || !st || !S.root || !(v.videoWidth > v.videoHeight)) return false;
    var r = S.root.getBoundingClientRect(), h = Math.round(r.width * v.videoHeight / v.videoWidth);
    st.style.top = Math.round((r.height - h) / 2) + "px"; st.style.height = h + "px";
    return true;
  }
  function dkAct(k, a) {
    if (k.indexOf("dk-view-") === 0) return dkView(k.slice(8));
    if (k === "dk-exitfull") return dkView("standard");
    if (k === "dk-hidechat" || k === "dk-showchat") { S.dkChatOff = k === "dk-hidechat"; dkMark(); return S.dkChatOff; }
    if (k === "dk-fit" || k === "dk-fill") { S.dkFit = k.slice(3); dkMark(); return S.dkFit; }
    // Message only opens Inbox with the host; it never sends anything (the owner's decision 3)
    if (k === "dk-share") return cmShare();
    if (k === "dk-search") { if (S.host && S.host.live) return null; closeAll(); if (window.BFHomeTabs && window.BFHomeTabs.openSearch) window.BFHomeTabs.openSearch(); return "search"; }
    if (k === "dk-now") { if (!dkLeave()) return null; return open(S.from); }
    if (k === "dk-tab-chat") return dkTab("chat");
    if (k === "dk-tab-guests") return dkGuests();
    if (k === "dk-cam") { var pop = document.getElementById("bfdkCamPop"); if (pop) { pop.hidden = !pop.hidden; a.setAttribute("aria-expanded", String(!pop.hidden)); } return pop ? !pop.hidden : null; }
    if (k === "dk-adjust") return dkFrameStart("host");
    if (k === "dk-adjust-me") return dkFrameStart("me");
    if (k === "dk-fb") return dkFrameStart(a.getAttribute("data-dkwho"));   // NAMED (Dec 17 2026, LDVF) (fix 5). BEFORE none
    if (k === "dk-zin") return dkFrameZoom(DK_ZSTEP);
    if (k === "dk-zout") return dkFrameZoom(-DK_ZSTEP);
    if (k === "dk-zreset") return dkFrameReset();
    if (k === "dk-zdone") return dkFrameEnd(false);
    return null;
  }
  // the Camera layout pop-up closes on any click outside its button
  document.addEventListener("click", function (e) {
    var pop = document.getElementById("bfdkCamPop"); if (!pop || pop.hidden) return;
    if (e.target && e.target.closest && e.target.closest("#bfdkCamBtn")) return;
    pop.hidden = true; var b = document.getElementById("bfdkCamBtn"); if (b) b.setAttribute("aria-expanded", "false");
  }, true);

  /* The desktop CSS: its own style element, added only when a desktop screen opens; every rule is under #bflv.bflv-dk (or a desktop sheet).
     Its colours are the Live screens' own (checkThemeSpectrums: "LDV desktop Live: owner approved Dec 16 2026"). */
  // the last two rules: the gift picker's price chips (All to $25) all in the panel's width, as on board 2 (bf-gifts.js's own gap 6px and padding 0 11px are a phone's)
  // NAMED (Dec 17 2026, LDVF): fix 1 the .bfdk-br/.bfdk-fb opacity rules (BEFORE always shown); fix 5 .bfdk-frame absolute in the player (BEFORE align-self:center under it), .bfdk-fbs/.bfdk-fb and is-framing (BEFORE none); fix 3 .bfdk-hsay (BEFORE none)
  var DK_CSS = [
    "#bflv.bflv-dk{bottom:0;z-index:2147483200}",
    "#bflv.bflv-dk .bfdk-top{flex:none;height:64px;box-sizing:border-box;display:flex;align-items:center;gap:20px;padding:0 24px;border-bottom:1px solid #1B2547}",
    "#bflv.bflv-dk .bfdk-logo{flex:none;width:156px;font-size:19px;font-weight:800;color:#E6EAF5;text-decoration:none}",
    "#bflv.bflv-dk .bfdk-logo b{color:var(--bf-accent-a, #22D3EE);font-weight:800}",
    "#bflv.bflv-dk .bfdk-search{width:min(420px,40vw);height:38px;box-sizing:border-box;border-radius:19px;border:1px solid #2B3A6B;background:#0B1022;color:#6B7699;text-align:left;padding:0 16px;font-family:inherit;font-size:14px;cursor:text}",
    "#bflv.bflv-dk .bfdk-me{margin-left:auto;display:flex;text-decoration:none;color:inherit}",
    "#bflv.bflv-dk .bfdk-body{flex:1;min-height:0;display:grid;grid-template-columns:200px minmax(0,1fr) 340px;gap:20px;padding:0 20px 0 0}",
    "#bflv.bflv-dk .bfdk-body.is-plain{grid-template-columns:200px minmax(0,1fr)}",
    "#bflv.bflv-dk .bfdk-nav{min-height:0;overflow-y:auto;border-right:1px solid #1B2547;padding:20px 12px;display:flex;flex-direction:column;gap:4px}",
    "#bflv.bflv-dk .bfdk-nl{display:flex;align-items:center;flex:none;width:100%;height:42px;box-sizing:border-box;padding:0 14px;border-radius:10px;border:1px solid transparent;background:transparent;color:#C9D1E6;text-decoration:none;font-family:inherit;font-size:14.5px;font-weight:600;cursor:pointer;text-align:left}",
    "#bflv.bflv-dk .bfdk-nl:hover{background:#0D1328}",
    "#bflv.bflv-dk .bfdk-nl.is-on{background:#0F2A3A;border-color:#2B3A6B;color:#FFFFFF}",
    "#bflv.bflv-dk .bfdk-nh{margin:20px 14px 6px;font-size:11px;font-weight:700;letter-spacing:1.6px;color:#8E9BBF}",
    "#bflv.bflv-dk .bfdk-nw{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:7px 14px;border-radius:10px;border:0;background:transparent;color:#E6EAF5;font-family:inherit;font-size:14px;cursor:pointer;text-align:left}",
    "#bflv.bflv-dk span.bfdk-nw{cursor:default}",
    "#bflv.bflv-dk .bfdk-nw.is-on{background:#0D1328}",
    "#bflv.bflv-dk .bfdk-nw > span:not(.bflv-av){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    "#bflv.bflv-dk .bfdk-nw > .bflv-av{flex:none}",
    "#bflv.bflv-dk .bfdk-nw em{font-style:normal;font-size:11.5px;color:#A9B3CC}",
    "#bflv.bflv-dk .bfdk-main{min-width:0;min-height:0;overflow-y:auto;padding:20px 0;display:flex;flex-direction:column;gap:14px}",
    "#bflv.bflv-dk .bfdk-main.bfdk-plain{max-width:760px;padding-left:4px}",
    "#bflv.bflv-dk .bfdk-player{position:relative;flex:none;height:380px;border-radius:16px;overflow:hidden;background:#0B1022;border:1px solid #1B2547}",
    "#bflv.bflv-dk .bfdk-blur{position:absolute;left:-40px;top:-40px;width:calc(100% + 80px);height:calc(100% + 80px);filter:blur(28px) brightness(.55);pointer-events:none}",
    "#bflv.bflv-dk .bfdk-player .bflv-stage{transform:translateZ(0);overflow:hidden}",
    "#bflv.bflv-dk .bflv-stage .bflv-ph{z-index:3}",
    "#bflv.bflv-dk .bfdk-hpill{left:12px;top:12px;z-index:4;max-width:calc(50% - 24px);height:34px;padding:0 12px 0 4px;border-radius:17px;background:rgba(5,7,15,.72)}",
    "#bflv.bflv-dk .bfdk-hpill .bflv-hwho{min-width:0}",
    "#bflv.bflv-dk .bfdk-hpill .bflv-hname{font-size:13px}",
    "#bflv.bflv-dk .bfdk-hpill .bflv-wc{flex:none}",
    "#bflv.bflv-dk .bfdk-ltag{flex:none;font-size:10.5px;font-weight:800;letter-spacing:1px;line-height:16px;color:#FFFFFF;border:1.5px solid var(--bf-accent-a, #22D3EE);border-radius:5px;padding:0 5px}",
    "#bflv.bflv-dk .bflv-pill{top:12px;transform:translateX(-50%);z-index:4;padding:8px 14px;font-size:13px}",
    "#bflv.bflv-dk .bfdk-tr{position:absolute;right:12px;top:12px;z-index:4;display:flex;align-items:center;justify-content:flex-end;gap:8px;max-width:calc(50% - 24px)}",
    "#bflv.bflv-dk .bfdk-tr .bflv-jpill,#bflv.bflv-dk .bfdk-tr .bflv-gctl{position:relative;left:auto;right:auto;top:auto}",
    "#bflv.bflv-dk .bfdk-tr .bflv-gwith{max-width:200px;white-space:nowrap}",
    "#bflv.bflv-dk .bfdk-tr .bflv-gc{width:36px;height:36px;border-radius:18px}",
    "#bflv.bflv-dk .bfdk-tr [hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-pb{display:inline-flex;align-items:center;height:34px;box-sizing:border-box;padding:0 14px;border-radius:17px;border:1px solid #2B3A6B;background:rgba(5,7,15,.72);color:#FFFFFF;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}",
    "#bflv.bflv-dk .bfdk-tr .bfdk-onfull{display:none}",
    "#bflv.bflv-dk.is-full .bfdk-tr .bfdk-onfull[data-lv=dk-exitfull],#bflv.bflv-dk.is-full.chat-off .bfdk-tr .bfdk-onfull[data-lv=dk-showchat]{display:inline-flex}",
    "#bflv.bflv-dk .bfdk-br{position:absolute;right:12px;bottom:12px;z-index:4;display:flex;align-items:center;gap:6px}",
    "#bflv.bflv-dk .bfdk-br > span{display:flex;gap:4px}",
    "#bflv.bflv-dk .bfdk-br,#bflv.bflv-dk .bfdk-fb{opacity:0;transition:opacity .25s}",
    "#bflv.bflv-dk .bfdk-player.is-ctl .bfdk-br,#bflv.bflv-dk .bfdk-br:focus-within,#bflv.bflv-dk .bfdk-player.is-ctl .bfdk-fb,#bflv.bflv-dk .bfdk-fb:focus{opacity:1}",
    "#bflv.bflv-dk .bfdk-player.is-framing .bfdk-br,#bflv.bflv-dk .bfdk-player.is-framing .bfdk-fbs{display:none}",
    "#bflv.bflv-dk .bfdk-fbs{position:absolute;left:0;top:0;right:0;bottom:0;z-index:6;pointer-events:none}",
    "#bflv.bflv-dk .bfdk-fb{position:absolute;width:30px;height:30px;box-sizing:border-box;border-radius:15px;border:1px solid #2B3A6B;background:rgba(5,7,15,.72);color:#FFFFFF;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;pointer-events:auto}",
    "#bflv.bflv-dk .bfdk-fb svg{width:16px;height:16px}",
    "#bflv.bflv-dk .bfdk-vb{height:30px;box-sizing:border-box;padding:0 11px;border-radius:15px;border:1px solid #2B3A6B;background:rgba(5,7,15,.72);color:#FFFFFF;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}",
    "#bflv.bflv-dk .bfdk-vb[aria-pressed=true]{border-color:var(--bf-accent-a, #22D3EE);background:#0F2A3A}",
    "#bflv.bflv-dk .bfdk-br .bfdk-fit{display:none}",
    "#bflv.bflv-dk.is-upright .bfdk-br .bfdk-fit{display:flex}",
    "#bflv.bflv-dk .bfdk-info{display:flex;align-items:center;gap:12px;flex:none}",
    "#bflv.bflv-dk .bfdk-ttl{flex:1;min-width:0}",
    "#bflv.bflv-dk .bfdk-ttl b{display:block;font-size:17px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    "#bflv.bflv-dk .bfdk-ttl span{display:block;margin-top:2px;font-size:12.5px;color:#A9B3CC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    "#bflv.bflv-dk .bfdk-ob{flex:none;display:inline-flex;align-items:center;text-decoration:none;height:36px;box-sizing:border-box;padding:0 16px;border-radius:18px;border:1.5px solid #C9D1E6;background:transparent;color:#FFFFFF;font-family:inherit;font-size:14px;font-weight:800;cursor:pointer}",
    "#bflv.bflv-dk .bfdk-rb{flex:none;width:36px;height:36px;box-sizing:border-box;border-radius:18px;border:1px solid #2B3A6B;background:transparent;color:#FFFFFF;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer}",
    "#bflv.bflv-dk .bfdk-rb svg{width:18px;height:18px}",
    "#bflv.bflv-dk .bfdk-hbar{display:flex;align-items:center;gap:10px;flex:none}",
    "#bflv.bflv-dk .bfdk-hlive{display:inline-flex;align-items:center;gap:6px;height:30px;box-sizing:border-box;padding:0 10px;border-radius:6px;border:1.5px solid var(--bf-accent-a, #22D3EE);background:#0F2A3A;color:#FFFFFF;font-size:13px;font-weight:800}",
    "#bflv.bflv-dk .bfdk-hw{display:inline-flex;align-items:center;height:30px;padding:0 12px;border-radius:15px;background:#0D1328;font-size:13px;font-weight:700;white-space:pre}",
    "#bflv.bflv-dk .bfdk-sp{flex:1}",
    "#bflv.bflv-dk .bfdk-hb{height:36px;box-sizing:border-box;padding:0 16px;border-radius:18px;border:1.5px solid var(--bf-accent-a, #22D3EE);background:transparent;color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:800;cursor:pointer;white-space:nowrap}",
    "#bflv.bflv-dk .bfdk-hb[aria-pressed=true]{background:#0F2A3A}",
    "#bflv.bflv-dk .bfdk-hb.is-red{border-color:#FCA5A5;color:#FCA5A5}",
    "#bflv.bflv-dk .bfdk-hb.is-on{background:var(--bf-accent-a, #22D3EE);color:#070B18}",
    "#bflv.bflv-dk .bfdk-cw{position:relative}",
    "#bflv.bflv-dk .bfdk-pop{position:absolute;left:0;bottom:44px;z-index:8;width:190px;padding:2px 12px;border-radius:12px;background:#0D1328;border:1px solid #2B3A6B}",
    "#bflv.bflv-dk .bfdk-pop[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-pop .bflv-mi:last-child{border-bottom:0}",
    "#bflv.bflv-dk .bflv-keep{position:static;font-size:12.5px;color:#A9B3CC}",
    "#bflv.bflv-dk .bfdk-frame{position:absolute;left:0;top:0;z-index:7;display:flex;align-items:center;gap:10px;height:48px;box-sizing:border-box;padding:0 8px 0 18px;border-radius:24px;border:1px solid #2B3A6B;background:#0D1328}",
    "#bflv.bflv-dk .bfdk-frame[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-frame b{font-size:13.5px;font-weight:800;margin-right:4px}",
    "#bflv.bflv-dk .bfdk-zb{width:30px;height:30px;border-radius:15px;border:1px solid #2B3A6B;background:transparent;color:#FFFFFF;font-family:inherit;font-size:18px;font-weight:700;line-height:1;padding:0;cursor:pointer}",
    "#bflv.bflv-dk .bfdk-frame input[type=range]{width:160px;accent-color:var(--bf-accent-a, #22D3EE)}",
    "#bflv.bflv-dk .bfdk-frame .bfdk-hb{height:32px;padding:0 14px}",
    "#bflv.bflv-dk .bfdk-fsel{position:absolute;z-index:5;box-sizing:border-box;border:2px solid var(--bf-accent-a, #22D3EE);border-radius:10px;cursor:grab;touch-action:none}",
    "#bflv.bflv-dk .bfdk-fsel.is-grab{cursor:grabbing}",
    "#bflv.bflv-dk .bfdk-fsel span{position:absolute;left:50%;top:8px;transform:translateX(-50%);white-space:nowrap;padding:4px 10px;border-radius:12px;background:rgba(5,7,15,.78);font-size:12px;font-weight:700;color:#FFFFFF;pointer-events:none}",
    "#bflv.bflv-dk .bfdk-chat{position:relative;margin:20px 0;min-height:0;box-sizing:border-box;border:1px solid #1B2547;border-radius:16px;background:#0B1022;display:flex;flex-direction:column;overflow:hidden}",
    "#bflv.bflv-dk .bfdk-tabs{position:relative;z-index:1;flex:none;display:flex;align-items:flex-end;gap:18px;height:48px;box-sizing:border-box;padding:0 16px;border-bottom:1px solid #1B2547}",
    "#bflv.bflv-dk .bfdk-tab{height:40px;padding:0;border:0;border-bottom:2px solid transparent;background:transparent;color:#A9B3CC;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer}",
    "#bflv.bflv-dk .bfdk-tab[aria-selected=true]{color:#FFFFFF;border-bottom-color:var(--bf-accent-a, #22D3EE)}",
    "#bflv.bflv-dk .bfdk-wn{margin-left:auto;align-self:center;font-size:12px;color:#A9B3CC}",
    "#bflv.bflv-dk .bfdk-tabs .bfdk-hide{display:none;align-self:center;height:28px;padding:0 10px;font-size:12px}",
    "#bflv.bflv-dk.is-full .bfdk-tabs .bfdk-hide{display:inline-flex}",
    "#bflv.bflv-dk.is-full .bfdk-wn{display:none}",
    "#bflv.bflv-dk .bfdk-pane{position:relative;z-index:1;flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding:12px 14px 14px;overflow:hidden}",
    "#bflv.bflv-dk .bfdk-pane[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-gpane{overflow-y:auto}",
    "#bflv.bflv-dk .bfdk-pane.bfdk-hsay{flex:none;padding-top:0}",
    "#bflv.bflv-dk .bfdk-pane .bflv-prod,#bflv.bflv-dk .bfdk-pane .bflv-prod.is-off{position:static;display:flex;width:auto;max-width:none;height:60px;flex:none;box-sizing:border-box;padding:0 10px;gap:10px;border-radius:12px;background:#070B18}",
    "#bflv.bflv-dk .bfdk-pane .bflv-prod[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-pane .bflv-prod.is-host .bflv-pimg{width:40px;height:40px;border-radius:8px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-prod.is-host .bflv-pt b{font-size:13px;white-space:nowrap;display:block}",
    "#bflv.bflv-dk .bfdk-pane .bflv-buy{height:36px;padding:0 16px;border-radius:10px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cmts{position:static;width:auto;max-height:none;flex:1;min-height:0}",
    "#bflv.bflv-dk .bfdk-pane .bflv-c{background:transparent;padding:3px 0;border-radius:0}",
    "#bflv.bflv-dk .bfdk-pane .bflv-c.is-host{background:rgba(15,42,58,.85);padding:4px 8px;border-radius:10px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-refused,#bflv.bflv-dk .bfdk-pane .bflv-reply{position:static;align-self:flex-start;margin:0}",
    "#bflv.bflv-dk .bfdk-pane .bflv-refused[hidden],#bflv.bflv-dk .bfdk-pane .bflv-reply[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar{position:static;flex:none;flex-wrap:wrap;gap:8px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar .bflv-cbox{flex:1 1 100%;height:40px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar .bflv-round{width:36px;height:36px;box-sizing:border-box;border:1px solid #2B3A6B;background:transparent}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar .bflv-round.is-tip{border-color:#F2DC9A}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar .bflv-round[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar:not(.is-host) .bflv-send,#bflv.bflv-dk .bfdk-pane .bflv-cbar:not(.is-host) .bflv-send[hidden]{display:inline-flex;align-items:center;height:36px;border-radius:18px}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar.is-host{flex-wrap:nowrap;width:auto}",
    "#bflv.bflv-dk .bfdk-pane .bflv-cbar.is-host[hidden]{display:none}",
    "#bflv.bflv-dk .bfdk-gb{display:inline-flex;align-items:center;gap:6px;height:36px;box-sizing:border-box;padding:0 14px;border-radius:18px;border:1.5px solid var(--bf-accent-a, #22D3EE);background:transparent;color:#FFFFFF;font-family:inherit;font-size:13.5px;font-weight:800;cursor:pointer}",
    "#bflv.bflv-dk .bfdk-gb svg{width:18px;height:18px}",
    "#bflv.bflv-dk .bfdk-lays{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}",
    "#bflv.bflv-dk .bfdk-lay{position:relative;height:88px;box-sizing:border-box;border-radius:10px;border:1px solid #2B3A6B;background:#070B18;color:#E6EAF5;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;padding:0}",
    "#bflv.bflv-dk .bfdk-lay[aria-pressed=true]{border-color:var(--bf-accent-a, #22D3EE);background:#0F2A3A}",
    "#bflv.bflv-dk .bfdk-lpic{position:absolute;left:50%;top:8px;width:96px;height:54px;margin-left:-48px}",
    "#bflv.bflv-dk .bfdk-lpic i{position:absolute;box-sizing:border-box;border-radius:2px;background:rgba(34,211,238,.55)}",
    "#bflv.bflv-dk .bfdk-lpic i.is-host{background:#1B2547}",
    "#bflv.bflv-dk .bfdk-lname{position:absolute;left:0;right:0;bottom:7px;text-align:center}",
    "#bflv.bflv-dk.is-theater .bfdk-nav{display:none}",
    "#bflv.bflv-dk.is-theater .bfdk-body{grid-template-columns:minmax(0,1fr) 340px;padding-left:20px}",
    "#bflv.bflv-dk.is-full .bfdk-top,#bflv.bflv-dk.is-full .bfdk-nav,#bflv.bflv-dk.is-full .bfdk-info,#bflv.bflv-dk.is-full .bfdk-hbar,#bflv.bflv-dk.is-full .bflv-keep,#bflv.bflv-dk.is-full .bfdk-frame{display:none}",
    "#bflv.bflv-dk.is-full .bfdk-body{display:block;position:relative;padding:0}",
    "#bflv.bflv-dk.is-full .bfdk-main{height:100%;padding:0;overflow:hidden}",
    "#bflv.bflv-dk.is-full .bfdk-player{position:absolute;inset:0;height:auto;border:0;border-radius:0}",
    "#bflv.bflv-dk.is-full .bfdk-chat{position:absolute;right:16px;top:16px;bottom:16px;width:340px;margin:0;z-index:6;background:rgba(11,16,34,.55);border-color:rgba(43,58,107,.6)}",
    "#bflv.bflv-dk.is-full.chat-off .bfdk-chat{display:none}",
    "#bflv.bflv-dk.is-full .bfdk-tr,#bflv.bflv-dk.is-full .bfdk-br{right:372px}",
    "#bflv.bflv-dk.is-full.chat-off .bfdk-tr,#bflv.bflv-dk.is-full.chat-off .bfdk-br{right:12px}",
    ".bflv-sheet.bflv-dksheet{left:50%;right:auto;top:50%;bottom:auto;width:440px;max-height:calc(100vh - 80px);overflow-y:auto;box-sizing:border-box;transform:translate(-50%,-50%);border-radius:22px;border:1px solid #2B3A6B;padding-bottom:24px}",
    ".bflv-sheet.bflv-dksheet .bflv-grab{display:none}",
    "#bflv.bflv-dk .bfcs.bfdk-inpanel{position:absolute;left:0;right:0;bottom:0;top:auto;width:auto;max-width:none;height:62%!important;margin:0;transform:none!important;border-radius:16px 16px 0 0;z-index:7}",
    "#bflv.bflv-dk .bfcs.bfdk-inpanel .bfcs-grab{display:none}",
    "#bflv.bflv-dk .bfcs.bfdk-inpanel .bflg-chips{gap:4px}",
    "#bflv.bflv-dk .bfcs.bfdk-inpanel .bflg-chip{padding:0 8px}"
  ].join("\n");

  window.BFLive.dk = { MIN: DK_MIN, WIDE: WIDE, DK: DK, LAYS: DK_LAYS, ZMIN: DK_ZMIN, ZSTEP: DK_ZSTEP, CSS: DK_CSS, TEXT: DKT, now: dkNow, vidOf: vidOf, boxes: dkBoxes, cells: dkCells,
    clamp: dkClamp, tiles: dkTiles, zclamp: dkZClamp, z: function () { return S.dkZ || {}; }, compose: dkCompose, frameIn: dkFrameIn, frameStart: dkFrameStart,
    frameZoom: dkFrameZoom, frameReset: dkFrameReset, frameEnd: dkFrameEnd, frameApply: dkFrameApply, place: dkPlace, view: dkView, mark: dkMark, act: dkAct, tab: dkTab,
    guests: dkGuests, layHtml: dkLayHtml, panelSheet: dkPanelSheet, ctl: dkCtl, fbs: dkFbs, IDLE: DK_IDLE, wideFit: wideFit, watchHtml: dkWatchHtml, hostHtml: dkHostHtml, shell: dkShell, tick: dkTick };
})();
