/* ══════════════════════════════════════════════════════════════════════════
   bf-reviews.js: reviews from buyers (NAMED Dec 13 2026, RV, migration 222, board reviews-1.png). BEFORE: none.

   One file for every place reviews show, so each looks the same:
     line(el, listingId)            the listing's rating line under its name: gold stars, the average and (count)
     listingSection(el, listingId)  the listing's Reviews section: the summary (big average, the 5 to 1 bars), the chips
                                    All, With photos, 5 stars, 4 stars, 3 and below, the top three reviews and See all
     openAll(where)                 the full list (board phone 2) over the page: the header "Reviews" with the count, the
                                    summary, the chips and the rows, paged; Back closes it
     pill(el, sellerId)             the seller's rating pill (gold edge, stars, average, "N reviews")
     tab(el, sellerId)              the profile's Reviews tab: the summary, the chips and the list
     sellerSection(el, sellerId)    seller.html's Reviews section, in the storefront's section style
     orders(root)                   "Write a review" / "Edit your review" on each reviewable order ([data-rv-order] slots)
     write(orderId)                 the Write a review sheet (board phone 3): the cosmic sheet's black glass and star layer
   Nothing shows at zero reviews: no line, no pill, no section (the profile's existing Reviews tab says "No reviews yet.").
   The colours here are the owner's approved RV colours (checkThemeSpectrums "RV reviews: owner approved Dec 13 2026"):
   the gold #F2DC9A stars and bars, the #22D3EE Verified tag, reply line, selected chip and Post review button with #070B18
   text. Every rule sets font-family:inherit (no font changes).
   The cosmic sheet, the photo viewer and the photo shrink and upload are bf-feed.js's own (BFFeed), loaded only when needed.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFReviews) return;
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var BREAKPOINT = "(max-width: 760px)";
  var BODY_MAX = 1000, REPLY_MAX = 1000, PHOTOS_MAX = 3, TOP = 3;
  var WORDS = ["", "Poor", "Fair", "Good", "Really good", "Excellent"];
  var CHIPS = [["all", "All"], ["photos", "With photos"], ["5", "5 stars"], ["4", "4 stars"], ["low", "3 and below"]];
  var AV = ["#c98b6b", "#7DA3C9", "#e0b48f", "#8a5a3a", "#6b4a33"];
  var STAR = "M12 2.6l2.85 5.95 6.55.85-4.8 4.55 1.2 6.5L12 17.3l-5.8 3.15 1.2-6.5-4.8-4.55 6.55-.85z";
  var cache = {};

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function phone() { return !!(window.matchMedia && window.matchMedia(BREAKPOINT).matches); }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function safeUrl(u) { return typeof u === "string" && /^https:\/\//.test(u) ? u : ""; }
  function isId(v) { return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v); }
  function call(method, path, body) {
    var h = {}, t = token();
    if (t) h.Authorization = "Bearer " + t;
    if (body !== undefined) h["Content-Type"] = "application/json";
    return window.fetch(api() + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); })
      .catch(function () { return { ok: false, status: 0, body: { error: "That did not reach BizForce. Check your connection and try again." } }; });
  }
  function needFeed() {
    if (window.BFFeed) return Promise.resolve(window.BFFeed);
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "/scripts/bf-feed.js";
      s.onload = function () { if (window.BFFeed) resolve(window.BFFeed); else reject(new Error("not loaded")); };
      s.onerror = function () { reject(new Error("not loaded")); };
      document.head.appendChild(s);
    });
  }
  function ago(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return "";
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "now";
    if (s < 3600) return Math.floor(s / 60) + "m";
    if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 604800) return Math.floor(s / 86400) + "d";
    if (s < 2419200) return Math.floor(s / 604800) + "w";
    return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  function initials(name) {
    var p = String(name || "").replace(/^@/, "").trim().split(/\s+/);
    return (((p[0] || "")[0] || "") + (p.length > 1 ? (p[p.length - 1][0] || "") : "")).toUpperCase() || "M";
  }
  /* PIFX 2026-12-21: a member photo carries its member's id, so scripts/bf-avatar.js (loaded here once) gives it the member's
     shape and ring (Live, a new post). BEFORE: none */
  function avAttr(id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) return "";
    if (!window.BFAvatar && !document.getElementById("bfAvJs")) { var s = document.createElement("script"); s.id = "bfAvJs"; s.src = "/scripts/bf-avatar.js"; document.head.appendChild(s); }
    return ' data-bf-av="' + String(id).toLowerCase() + '"';
  }
  function avatar(person) {
    var name = (person && person.name) || "A member", url = safeUrl(person && person.avatar_url);
    if (url) return '<span class="bfrv-av"><img' + avAttr(person && person.id) + ' data-bf-av-ring="off" src="' + esc(url) + '" alt="" loading="lazy" decoding="async"></span>';
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return '<span class="bfrv-av" style="background:' + AV[h % AV.length] + '" aria-hidden="true">' + esc(initials(name)) + "</span>";
  }

  /* ── the look: the owner's approved RV values (board reviews-1.png) ── */
  var RV_CSS = [
    ".bfrv-stars{display:inline-flex;gap:2px;vertical-align:middle;line-height:0}",
    ".bfrv-stars svg{display:block;fill:#F2DC9A}",
    ".bfrv-stars svg.is-off{fill:rgba(255,255,255,.18)}",
    ".bfrv-line{display:inline-flex;align-items:center;gap:6px;margin:6px 0 0;font-family:inherit;font-size:13px;color:#8A93AD;text-decoration:none}",
    ".bfrv-line b{font-weight:700;color:#F2F4FA}",
    ".bfrv-sec{margin:28px 0 8px;font-family:inherit;color:#E6EAF5}",
    ".bfrv-h{margin:0 0 12px;font-family:inherit;font-size:17px;font-weight:700;color:#F2F4FA}",
    ".bfrv-sum{display:flex;align-items:center;gap:18px;max-width:560px;margin:0 0 14px}",
    ".bfrv-big{flex:none;width:92px;text-align:center}",
    ".bfrv-avg{display:block;font-size:44px;font-weight:700;line-height:1.05;color:#F2F4FA;letter-spacing:-.5px}",
    ".bfrv-big .bfrv-stars{margin:4px 0 4px}",
    ".bfrv-n{display:block;font-size:12px;color:#8A93AD}",
    ".bfrv-bars{flex:1;min-width:0;margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}",
    ".bfrv-bars li{display:flex;align-items:center;gap:10px;font-size:12px;color:#A9B3CC;line-height:14px}",
    ".bfrv-bars .bfrv-k{flex:none;width:8px;text-align:right}",
    ".bfrv-bar{flex:1;min-width:0;height:4px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden}",
    ".bfrv-bar i{display:block;height:100%;border-radius:2px;background:#F2DC9A}",
    ".bfrv-bars .bfrv-c{flex:none;min-width:26px;text-align:right}",
    ".bfrv-chips{display:flex;gap:8px;overflow-x:auto;margin:0 0 6px;padding:2px 0}",
    ".bfrv-chip{flex:none;height:32px;min-height:32px;padding:0 13px;border-radius:16px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#E6EAF5;font-family:inherit;font-size:12.5px;font-weight:600;white-space:nowrap;cursor:pointer}",
    ".bfrv-chip[aria-pressed=true]{border:1.5px solid #22D3EE;color:#F2F4FA;background:rgba(0,0,0,.35)}",
    ".bfrv-chip:focus-visible,.bfrv-all:focus-visible,.bfrv-act:focus-visible,.bfrv-ph:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
    ".bfrv-list{margin:0;padding:0;list-style:none}",
    ".bfrv-row{display:grid;grid-template-columns:34px minmax(0,1fr);column-gap:10px;padding:14px 0;border-bottom:1px solid rgba(255,255,255,.08)}",
    ".bfrv-av{grid-row:1 / span 2;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:17px;overflow:hidden;background:rgba(255,255,255,.08);color:#fff;font-size:12px;font-weight:700}",
    ".bfrv-av img{display:block;width:100%;height:100%;object-fit:cover}",
    ".bfrv-top{display:flex;align-items:baseline;gap:6px;min-width:0}",
    ".bfrv-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px;font-weight:700;color:#F2F4FA}",
    ".bfrv-time{flex:none;font-size:12px;color:#8A93AD}",
    ".bfrv-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:3px 0 0}",
    ".bfrv-tag{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-weight:600;color:#22D3EE}",
    ".bfrv-tag svg{width:11px;height:11px;stroke:#22D3EE;fill:none;stroke-width:2.6}",
    ".bfrv-main{grid-column:2;min-width:0}",
    ".bfrv-body{margin:8px 0 0;font-size:14.5px;line-height:1.4;color:#E6EAF5;overflow-wrap:anywhere;white-space:pre-wrap}",
    ".bfrv-body:empty{display:none}",
    ".bfrv-phs{display:flex;gap:8px;margin:10px 0 0}",
    ".bfrv-ph{flex:none;width:64px;height:64px;padding:0;border:0;border-radius:10px;overflow:hidden;background:rgba(255,255,255,.06);font-family:inherit;cursor:zoom-in}",
    ".bfrv-ph img{display:block;width:100%;height:100%;object-fit:cover}",
    ".bfrv-reply{margin:10px 0 0;padding:9px 12px;border-left:2px solid #22D3EE;border-radius:0 10px 10px 0;background:rgba(34,211,238,.06)}",
    ".bfrv-reply-h{font-size:13px;font-weight:700;color:#F2F4FA}",
    ".bfrv-reply-h span{margin-left:5px;font-weight:400;font-size:12px;color:#8A93AD}",
    ".bfrv-reply p{margin:3px 0 0;font-size:14px;line-height:1.4;color:#E6EAF5;overflow-wrap:anywhere;white-space:pre-wrap}",
    ".bfrv-acts{display:flex;gap:2px;margin:6px 0 -10px -10px}",
    ".bfrv-act{min-height:40px;padding:0 10px;border:0;background:transparent;color:#A9B3CC;font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer}",
    ".bfrv-all{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin:14px 0 0;border:1px solid rgba(255,255,255,.16);border-radius:22px;background:transparent;color:#F2F4FA;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}",
    ".bfrv-empty{margin:14px 0;font-size:14px;color:#8A93AD}",
    ".bfrv-pillrow{margin:0}",
    ".bfrv-pill{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px;border:1px solid #F2DC9A;border-radius:15px;font-family:inherit;font-size:13px;color:#A9B3CC;text-decoration:none;white-space:nowrap}",
    ".bfrv-pill b{font-weight:700;color:#F2F4FA}",
    ".sf-meta-row .bfrv-pill{height:28px}",
    /* the full list (board phone 2) */
    "#bfrv-page{position:fixed;inset:0;z-index:2147483150;display:flex;flex-direction:column;background:#070B18;color:#E6EAF5;font-family:inherit}",
    "#bfrv-page[hidden]{display:none}",
    "#bfrv-page .bfrv-head{flex:none;display:flex;align-items:center;gap:8px;height:56px;padding:env(safe-area-inset-top, 0px) 16px 0 6px;border-bottom:1px solid rgba(255,255,255,.08)}",
    "#bfrv-page .bfrv-back{display:flex;align-items:center;justify-content:center;width:44px;height:44px;min-width:44px;padding:0;border:0;background:transparent;color:#22D3EE;font-family:inherit;cursor:pointer}",
    "#bfrv-page .bfrv-title{margin:0;font-size:17px;font-weight:700;color:#F2F4FA}",
    "#bfrv-page .bfrv-count{font-size:12.5px;color:#8A93AD}",
    "#bfrv-page .bfrv-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:16px 16px calc(24px + env(safe-area-inset-bottom, 0px))}",
    "#bfrv-page .bfrv-in{max-width:640px;margin:0 auto}",
    /* the Write a review sheet and the reply box (inside the cosmic sheet, bf-feed.js .bfcs) */
    ".bfrv-w{display:flex;flex-direction:column;gap:14px;font-family:inherit;color:#E6EAF5}",
    ".bfrv-w-item{display:flex;align-items:center;gap:12px;min-width:0;padding-right:44px}",
    ".bfrv-w-img{flex:none;width:52px;height:52px;border-radius:10px;overflow:hidden;background:rgba(255,255,255,.08)}",
    ".bfrv-w-img img{display:block;width:100%;height:100%;object-fit:cover}",
    ".bfrv-w-t{min-width:0}",
    ".bfrv-w-t h2{margin:0;font-size:16px;font-weight:700;color:#F2F4FA;overflow-wrap:anywhere}",
    ".bfrv-w-t p{margin:3px 0 0;font-size:12.5px;color:#A9B3CC}",
    ".bfrv-pick{display:flex;justify-content:center;gap:10px;margin:4px 0 0}",
    ".bfrv-pick button{display:flex;align-items:center;justify-content:center;width:44px;height:44px;min-width:44px;padding:0;border:0;background:transparent;font-family:inherit;cursor:pointer}",
    ".bfrv-pick svg{width:40px;height:40px;fill:rgba(255,255,255,.16)}",
    ".bfrv-pick button.is-on svg{fill:#F2DC9A}",
    ".bfrv-pick button:focus-visible{outline:2px solid #22D3EE;outline-offset:-2px;border-radius:10px}",
    ".bfrv-word{min-height:18px;margin:-6px 0 0;text-align:center;font-size:13px;font-weight:700;color:#F2DC9A}",
    ".bfrv-box{position:relative;border:1.5px solid #22D3EE;border-radius:14px;background:rgba(0,0,0,.45)}",
    ".bfrv-box textarea{display:block;box-sizing:border-box;width:100%;height:108px;min-height:108px;resize:none;padding:12px 14px 26px;border:0;border-radius:14px;background:transparent;color:#F2F4FA;font-family:inherit;font-size:14.5px;line-height:1.4}",
    ".bfrv-box textarea:focus{outline:none}",
    ".bfrv-box textarea::placeholder{color:#8A93AD;opacity:1}",
    ".bfrv-box .bfrv-left{position:absolute;right:12px;bottom:8px;font-size:12px;color:#8A93AD;pointer-events:none}",
    ".bfrv-box.is-reply textarea{height:96px;min-height:96px}",
    ".bfrv-add{display:flex;align-items:center;gap:10px}",
    ".bfrv-thumb{position:relative;flex:none;width:64px;height:64px;border-radius:10px;overflow:visible}",
    ".bfrv-thumb img{display:block;width:64px;height:64px;border-radius:10px;object-fit:cover}",
    ".bfrv-thumb button{position:absolute;right:-8px;top:-8px;width:24px;height:24px;min-width:24px;min-height:24px;padding:0;border-radius:12px;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.8);color:#fff;font-family:inherit;font-size:14px;line-height:1;cursor:pointer}",
    ".bfrv-thumb button::before{content:\"\";position:absolute;inset:-10px}",
    ".bfrv-plus{flex:none;display:flex;align-items:center;justify-content:center;width:64px;height:64px;min-width:64px;padding:0;border:1.5px dashed rgba(255,255,255,.3);border-radius:10px;background:transparent;color:#F2F4FA;font-family:inherit;font-size:22px;cursor:pointer}",
    ".bfrv-plus[hidden]{display:none}",
    ".bfrv-add-t{font-size:12.5px;color:#A9B3CC}",
    ".bfrv-post{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;border:0;border-radius:22px;background:#22D3EE;color:#070B18;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer}",
    ".bfrv-post:disabled{opacity:.6;cursor:default}",
    ".bfrv-quiet{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;border:1px solid rgba(255,255,255,.16);border-radius:22px;background:transparent;color:#E6EAF5;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}",
    ".bfrv-note{margin:-4px 0 0;text-align:center;font-size:12px;color:#A9B3CC}",
    ".bfrv-err{margin:0;min-height:0;font-size:13px;color:#ffb4b4}",
    ".bfrv-err:empty{display:none}",
    ".bfrv-w h2.bfrv-rh{margin:0;padding-right:44px;font-size:16px;font-weight:700;color:#F2F4FA}",
    "#pfsReviews{padding:16px 16px 8px}",
    "#pfsReviews.bfrv-sec{margin:0}",
    /* Write a review / Edit your review on an order */
    ".bfrv-write{display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin:10px 0 0;padding:0 18px;border:1.5px solid #22D3EE;border-radius:20px;background:transparent;color:#22D3EE;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}",
    ".bfrv-write:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
    ".bfrv-slot-msg{display:block;margin:6px 0 0;font-size:13px;color:#A9B3CC}",
    "@media " + BREAKPOINT + "{",
    ".pfs-top .bfrv-pillrow{margin:8px 0 0;text-align:center}",
    "}"
  ].join("");
  var styled = false;
  function addStyle() {
    if (styled) return;
    styled = true;
    var s = document.createElement("style");
    s.id = "bfrv-style";
    s.textContent = RV_CSS;
    document.head.appendChild(s);
  }

  /* ── pieces (pure: text in, HTML out) ── */
  function starsHtml(value, size) {
    var n = Math.round(Number(value) || 0), out = "";
    for (var i = 1; i < 6; i++) out += '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"' + (i > n ? ' class="is-off"' : "") + '><path d="' + STAR + '"/></svg>';
    return '<span class="bfrv-stars" role="img" aria-label="' + n + " out of 5 stars" + '">' + out + "</span>";
  }
  function fmtAvg(a) { var v = Number(a); return isFinite(v) ? v.toFixed(1) : ""; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function summaryHtml(s) {
    var max = 0;
    [5, 4, 3, 2, 1].forEach(function (k) { max = Math.max(max, Number(s.stars[k]) || 0); });
    return '<div class="bfrv-sum"><div class="bfrv-big"><span class="bfrv-avg">' + esc(fmtAvg(s.average)) + "</span>" + starsHtml(s.average, 12) +
      '<span class="bfrv-n">' + esc(plural(s.count, "review", "reviews")) + '</span></div><ul class="bfrv-bars" aria-label="Reviews by stars">' +
      [5, 4, 3, 2, 1].map(function (k) {
        var c = Number(s.stars[k]) || 0, w = c ? Math.max(2, Math.round(c / Math.max(1, s.count) * 100)) : 0;
        return '<li><span class="bfrv-k">' + k + '</span><span class="bfrv-bar" aria-hidden="true"><i style="width:' + w + '%"></i></span><span class="bfrv-c" aria-label="' + esc(plural(c, k + "-star review", k + "-star reviews")) + '">' + c + "</span></li>";
      }).join("") + "</ul></div>";
  }
  function chipsHtml(on) {
    return '<div class="bfrv-chips" role="group" aria-label="Show reviews">' + CHIPS.map(function (c) {
      return '<button type="button" class="bfrv-chip" data-rv-filter="' + c[0] + '" aria-pressed="' + (c[0] === on) + '">' + esc(c[1]) + "</button>";
    }).join("") + "</div>";
  }
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 12.5l5 5L20 6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function rowHtml(r, sellerName) {
    var who = (r.author && r.author.name) || "A member";
    var photos = (r.photos || []).filter(function (p) { return safeUrl(p.url); }).map(function (p, i) {
      return '<button type="button" class="bfrv-ph" data-rv-photo="' + esc(p.url) + '" aria-label="Photo ' + (i + 1) + " from " + esc(who) + '"><img src="' + esc(p.url) + '" alt="" loading="lazy" decoding="async"></button>';
    }).join("");
    var acts = [];
    if (r.can_reply) acts.push('<button type="button" class="bfrv-act" data-rv-reply="' + esc(r.id) + '">' + (r.reply ? "Edit reply" : "Reply") + "</button>");
    if (!r.mine && !r.can_reply) acts.push('<button type="button" class="bfrv-act" data-rv-report="' + esc(r.id) + '">Report</button>');
    return '<li class="bfrv-row" data-rv-id="' + esc(r.id) + '">' + avatar(r.author) +
      '<div class="bfrv-main"><div class="bfrv-top"><span class="bfrv-name">' + esc(who) + '</span><span class="bfrv-time">' + esc(ago(r.created_at)) + "</span></div>" +
      '<div class="bfrv-meta">' + starsHtml(r.stars, 12) + (r.verified ? '<span class="bfrv-tag">' + CHECK + "Verified purchase</span>" : "") + "</div>" +
      '<p class="bfrv-body">' + esc(r.body || "") + "</p>" +
      (photos ? '<div class="bfrv-phs">' + photos + "</div>" : "") +
      (r.reply ? '<div class="bfrv-reply"><div class="bfrv-reply-h">Reply from ' + esc(sellerName || "the seller") + "<span>" + esc(ago(r.reply.at)) + '</span></div><p>' + esc(r.reply.body) + "</p></div>" : "") +
      (acts.length ? '<div class="bfrv-acts">' + acts.join("") + "</div>" : "") +
      "</div></li>";
  }

  /* ── reads ── */
  function summaryOf(kind, id) {
    var key = kind + ":" + id;
    if (!cache[key]) cache[key] = call("GET", "/api/" + kind + "/" + encodeURIComponent(id) + "/reviews/summary").then(function (r) {
      if (!r.ok || !r.body || typeof r.body.count !== "number") { delete cache[key]; return null; }
      return r.body;
    });
    return cache[key];
  }
  function page(kind, id, filter, before) {
    return call("GET", "/api/" + kind + "/" + encodeURIComponent(id) + "/reviews?filter=" + encodeURIComponent(filter || "all") + (before ? "&before=" + encodeURIComponent(before) : ""));
  }

  /* ── a list block: summary, chips, rows, then See all (limit) or Show more (paged) ── */
  function block(el, o) {
    addStyle();
    var state = { filter: "all", before: null, rows: [] };
    function draw(more) {
      var list = el.querySelector(".bfrv-list");
      var shown = o.limit ? state.rows.slice(0, o.limit) : state.rows;
      list.innerHTML = shown.length ? shown.map(function (r) { return rowHtml(r, o.sellerName); }).join("") :
        '<li class="bfrv-empty">' + (state.filter === "all" ? "No reviews yet." : "No reviews match this.") + "</li>";
      var tail = el.querySelector(".bfrv-tail");
      if (o.limit) tail.innerHTML = '<button type="button" class="bfrv-all" data-rv-all>See all ' + esc(plural(o.summary.count, "review", "reviews")) + "</button>";
      else tail.innerHTML = more ? '<button type="button" class="bfrv-all" data-rv-more>Show more</button>' : "";
    }
    function load(reset) {
      if (reset) { state.before = null; state.rows = []; }
      return page(o.kind, o.id, state.filter, state.before).then(function (r) {
        if (!r.ok) { el.querySelector(".bfrv-list").innerHTML = '<li class="bfrv-empty">Reviews could not be loaded just now.</li>'; return; }
        state.rows = state.rows.concat(r.body.reviews || []);
        state.before = r.body.next_before || null;
        draw(!!state.before);
      });
    }
    el.innerHTML = (o.heading || "") + summaryHtml(o.summary) + chipsHtml("all") + '<ul class="bfrv-list" aria-live="polite"></ul><div class="bfrv-tail"></div>';
    el.addEventListener("click", function (e) {
      var c = e.target.closest("[data-rv-filter]");
      if (c) {
        state.filter = c.getAttribute("data-rv-filter");
        el.querySelectorAll("[data-rv-filter]").forEach(function (b) { b.setAttribute("aria-pressed", String(b === c)); });
        load(true); return;
      }
      if (e.target.closest("[data-rv-more]")) { load(false); return; }
      if (e.target.closest("[data-rv-all]")) { openAll({ kind: o.kind, id: o.id, summary: o.summary, sellerName: o.sellerName, from: e.target.closest("[data-rv-all]") }); return; }
      rowClick(e, state, o, function () { draw(!!state.before); });
    });
    return load(true);
  }
  function rowClick(e, state, o, redraw) {
    var ph = e.target.closest("[data-rv-photo]");
    if (ph) { var u = ph.getAttribute("data-rv-photo"); needFeed().then(function (F) { F.openPhoto(u); }).catch(function () { window.open(u, "_blank", "noopener"); }); return; }
    var rp = e.target.closest("[data-rv-report]");
    if (rp) {
      if (!token()) { window.location.href = "/app.html"; return; }
      if (window.BFSafety && window.BFSafety.openReport) window.BFSafety.openReport({ type: "review", id: rp.getAttribute("data-rv-report") });
      return;
    }
    var re = e.target.closest("[data-rv-reply]");
    if (re) {
      var id = re.getAttribute("data-rv-reply"), row = state.rows.filter(function (x) { return x.id === id; })[0];
      if (row) replyBox(row, re, function (updated) {
        state.rows = state.rows.map(function (x) { return x.id === id ? (updated || Object.assign({}, x, { reply: null })) : x; });
        redraw();
      });
    }
  }

  /* ── the listing ── */
  function line(el, listingId) {
    if (!el || !isId(listingId)) return Promise.resolve(null);
    return summaryOf("listings", listingId).then(function (s) {
      if (!s || !s.count) return s;
      addStyle();
      el.innerHTML = '<a class="bfrv-line" href="#reviews" aria-label="' + esc(fmtAvg(s.average) + " out of 5, " + plural(s.count, "review", "reviews")) + '">' + starsHtml(s.average, 13) +
        "<b>" + esc(fmtAvg(s.average)) + "</b><span>(" + s.count + ")</span></a>";
      el.hidden = false;
      return s;
    });
  }
  function listingSection(el, listingId, sellerName) {
    if (!el || !isId(listingId)) return Promise.resolve(null);
    return summaryOf("listings", listingId).then(function (s) {
      if (!s || !s.count) return s;
      el.className = "bfrv-sec"; el.id = "reviews"; el.setAttribute("aria-labelledby", "bfrvListingH"); el.hidden = false;
      return block(el, { kind: "listings", id: listingId, summary: s, sellerName: sellerName, limit: TOP, heading: '<h2 class="bfrv-h" id="bfrvListingH">Reviews</h2>' }).then(function () {
        if (window.location.hash === "#reviews" && el.scrollIntoView) el.scrollIntoView({ block: "start" });
        return s;
      });
    });
  }

  /* ── the full list (board phone 2) ── */
  var pageEl = null, pageFrom = null, pushed = false;
  function openAll(o) {
    addStyle();
    if (pageEl) closeAll(true);
    pageFrom = o.from || document.activeElement;
    pageEl = document.createElement("div");
    pageEl.id = "bfrv-page";
    pageEl.setAttribute("role", "dialog"); pageEl.setAttribute("aria-modal", "true"); pageEl.setAttribute("aria-labelledby", "bfrvPageH");
    pageEl.innerHTML = '<div class="bfrv-head"><button type="button" class="bfrv-back" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<h2 class="bfrv-title" id="bfrvPageH">Reviews</h2><span class="bfrv-count">' + o.summary.count + '</span></div><div class="bfrv-scroll"><div class="bfrv-in"></div></div>';
    document.body.appendChild(pageEl);
    document.documentElement.style.overflow = "hidden";
    pageEl.querySelector(".bfrv-back").addEventListener("click", function () { closeAll(); });
    pageEl.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeAll(); } });
    try { history.pushState({ bfrv: 1 }, ""); pushed = true; } catch (e) { pushed = false; }
    block(pageEl.querySelector(".bfrv-in"), { kind: o.kind, id: o.id, summary: o.summary, sellerName: o.sellerName, limit: 0 });
    pageEl.querySelector(".bfrv-back").focus();
  }
  function closeAll(silent) {
    if (!pageEl) return;
    var el = pageEl;
    pageEl = null;
    if (el.parentNode) el.parentNode.removeChild(el);
    document.documentElement.style.overflow = "";
    if (pushed && !silent) { pushed = false; try { history.back(); } catch (e) { /* none */ } }
    if (pageFrom && pageFrom.focus && document.body.contains(pageFrom)) { try { pageFrom.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  }
  window.addEventListener("popstate", function () { if (pageEl) { pushed = false; closeAll(true); } });

  /* ── the seller ── */
  function pill(el, sellerId) {
    if (!el || !isId(sellerId)) return Promise.resolve(null);
    return summaryOf("sellers", sellerId).then(function (s) {
      if (!s || !s.count || !document.body.contains(el)) return s;
      addStyle();
      var html = '<span class="bfrv-pill" role="img" aria-label="' + esc(fmtAvg(s.average) + " out of 5 from " + plural(s.count, "review", "reviews")) + '">' + starsHtml(s.average, 11) +
        "<b>" + esc(fmtAvg(s.average)) + "</b>" + esc(plural(s.count, "review", "reviews")) + "</span>";
      if (el.classList.contains("sf-meta-row")) el.insertAdjacentHTML("afterbegin", html);
      else { el.className = "bfrv-pillrow"; el.innerHTML = html; el.hidden = false; }
      return s;
    });
  }
  function tab(el, sellerId, sellerName) {
    if (!el || !isId(sellerId)) return Promise.resolve(null);
    addStyle();
    return summaryOf("sellers", sellerId).then(function (s) {
      if (!document.body.contains(el)) return s;
      if (!s || !s.count) { el.innerHTML = '<p class="bfrv-empty">No reviews yet.</p>'; return s; }
      el.classList.add("bfrv-sec");
      return block(el, { kind: "sellers", id: sellerId, summary: s, sellerName: sellerName, limit: 0 }).then(function () { return s; });
    });
  }
  function sellerSection(el, sellerId, sellerName) {
    if (!el || !isId(sellerId)) return Promise.resolve(null);
    return summaryOf("sellers", sellerId).then(function (s) {
      if (!s || !s.count) return s;
      addStyle();
      var body = el.querySelector(".bfrv-sbody");
      el.hidden = false; el.style.display = "block";
      return block(body, { kind: "sellers", id: sellerId, summary: s, sellerName: sellerName, limit: TOP }).then(function () { return s; });
    });
  }

  /* ── orders: Write a review / Edit your review ── */
  var mineCache = null;
  function reviewable(force) {
    if (!token()) return Promise.resolve(null);
    if (!mineCache || force) mineCache = call("GET", "/api/me/reviewable").then(function (r) { return r.ok && r.body && r.body.orders ? r.body.orders : null; });
    return mineCache;
  }
  function orders(root) {
    var slots = (root || document).querySelectorAll("[data-rv-order]");
    if (!slots.length) return Promise.resolve(null);
    return reviewable(false).then(function (all) {
      if (!all) return null;
      addStyle();
      slots.forEach(function (slot) { fillSlot(slot, all[slot.getAttribute("data-rv-order")]); });
      return all;
    });
  }
  function fillSlot(slot, info, msg) {
    if (!info || info.locked || (!info.reviewable && !info.review)) { slot.innerHTML = ""; slot.hidden = true; return; }
    slot.hidden = false;
    slot.innerHTML = '<button type="button" class="bfrv-write">' + (info.review ? "Edit your review" : "Write a review") + "</button>" + (msg ? '<span class="bfrv-slot-msg" role="status">' + esc(msg) + "</span>" : "");
    slot.querySelector(".bfrv-write").addEventListener("click", function (e) { write(slot.getAttribute("data-rv-order"), info, e.currentTarget, function (fresh, words) { fillSlot(slot, fresh, words); }); });
  }

  /* ── the Write a review sheet (board phone 3) ── */
  function write(orderId, info, from, done) {
    if (!info) return;
    needFeed().then(function (F) {
      addStyle();
      var rev = info.review, stars = rev ? rev.stars : 0, kept = rev ? (rev.photos || []).slice() : [], added = [];
      var bought = info.bought_at ? new Date(info.bought_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
      var sub = "You bought this" + (bought ? " on " + bought : "") + (info.seller_name ? " from " + info.seller_name : "");
      var img = safeUrl(info.photo);
      var html = '<div class="bfrv-w">' +
        '<div class="bfrv-w-item"><span class="bfrv-w-img">' + (img ? '<img src="' + esc(img) + '" alt="">' : "") + '</span><div class="bfrv-w-t"><h2 id="bfrvWriteH">Rate your ' + esc(info.title || "item") + "</h2><p>" + esc(sub) + "</p></div></div>" +
        '<div class="bfrv-pick" role="radiogroup" aria-labelledby="bfrvWriteH">' + [1, 2, 3, 4, 5].map(function (k) {
          return '<button type="button" role="radio" data-rv-star="' + k + '" aria-label="' + k + (k === 1 ? " star, " : " stars, ") + WORDS[k] + '" aria-checked="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + STAR + '"/></svg></button>';
        }).join("") + "</div>" +
        '<p class="bfrv-word" aria-live="polite"></p>' +
        '<label class="bfrv-box"><span class="bfrv-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Your review</span><textarea maxlength="' + BODY_MAX + '" placeholder="What did you think?"></textarea><span class="bfrv-left">0 / ' + BODY_MAX + "</span></label>" +
        '<div class="bfrv-add"><span class="bfrv-thumbs" style="display:contents"></span><button type="button" class="bfrv-plus" aria-label="Add a photo">+</button><span class="bfrv-add-t">Add up to 3 photos</span>' +
        '<input type="file" accept="image/jpeg,image/png,image/webp" hidden></div>' +
        '<p class="bfrv-err" role="alert"></p>' +
        '<button type="button" class="bfrv-post">' + (rev ? "Save review" : "Post review") + "</button>" +
        (rev ? '<button type="button" class="bfrv-quiet" data-rv-delete>Delete review</button>' : "") +
        '<p class="bfrv-note">Shown with your name. Only buyers can review.</p></div>';
      F.cosSheet({ cls: "bfrv-sheet", label: "Write a review", height: phone() ? Math.min(window.innerHeight - 40, rev ? 620 : 570) : (rev ? 620 : 570), html: html, from: from, onOpen: function (sh) {
        var el = sh.el, ta = el.querySelector("textarea"), left = el.querySelector(".bfrv-left"), err = el.querySelector(".bfrv-err"), post = el.querySelector(".bfrv-post");
        var thumbs = el.querySelector(".bfrv-thumbs"), plus = el.querySelector(".bfrv-plus"), file = el.querySelector("input[type=file]");
        ta.value = rev ? rev.body || "" : "";
        function setStars(k) {
          stars = k;
          el.querySelectorAll("[data-rv-star]").forEach(function (b) {
            var n = Number(b.getAttribute("data-rv-star"));
            b.classList.toggle("is-on", n <= k); b.setAttribute("aria-checked", String(n === k)); b.tabIndex = (k ? n === k : n === 1) ? 0 : -1;
          });
          el.querySelector(".bfrv-word").textContent = WORDS[k] || "";
        }
        function count() { left.textContent = Array.from(ta.value).length + " / " + BODY_MAX; }
        function drawThumbs() {
          thumbs.innerHTML = kept.map(function (p, i) { return '<span class="bfrv-thumb"><img src="' + esc(p.url) + '" alt=""><button type="button" data-rv-unkeep="' + i + '" aria-label="Remove photo">x</button></span>'; }).join("") +
            added.map(function (p, i) { return '<span class="bfrv-thumb"><img src="' + esc(p.blobUrl) + '" alt=""><button type="button" data-rv-unadd="' + i + '" aria-label="Remove photo">x</button></span>'; }).join("");
          plus.hidden = kept.length + added.length >= PHOTOS_MAX;
        }
        setStars(stars); count(); drawThumbs();
        el.addEventListener("click", function (e) {
          var s = e.target.closest("[data-rv-star]");
          if (s) { setStars(Number(s.getAttribute("data-rv-star"))); return; }
          var uk = e.target.closest("[data-rv-unkeep]");
          if (uk) { kept.splice(Number(uk.getAttribute("data-rv-unkeep")), 1); drawThumbs(); return; }
          var ua = e.target.closest("[data-rv-unadd]");
          if (ua) { var gone = added.splice(Number(ua.getAttribute("data-rv-unadd")), 1)[0]; if (gone) URL.revokeObjectURL(gone.blobUrl); drawThumbs(); return; }
          if (e.target.closest("[data-rv-delete]")) { remove(); }
        });
        el.querySelector(".bfrv-pick").addEventListener("keydown", function (e) {
          if (["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].indexOf(e.key) === -1) return;
          e.preventDefault();
          var k = Math.min(5, Math.max(1, (stars || 0) + (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1)));
          setStars(k); el.querySelector('[data-rv-star="' + k + '"]').focus();
        });
        ta.addEventListener("input", count);
        plus.addEventListener("click", function () { file.value = ""; file.click(); });
        file.addEventListener("change", function () {
          var f = file.files && file.files[0];
          err.textContent = "";
          if (!f) return;
          if (!/^image\/(jpeg|png|webp)$/.test(f.type || "")) { err.textContent = "Choose a JPEG, PNG or WebP photo."; return; }
          F.photo.load(f).then(function (x) {
            return F.photo.shrink(x.img).then(function (r) {
              URL.revokeObjectURL(x.url);
              if (kept.length + added.length >= PHOTOS_MAX) return;
              added.push({ blob: r.blob, w: r.w, h: r.h, blobUrl: URL.createObjectURL(r.blob) });
              drawThumbs();
            });
          }).catch(function (e) { err.textContent = (e && e.message) || "That photo could not be used."; });
        });
        post.addEventListener("click", function () {
          err.textContent = "";
          if (!stars) { err.textContent = "Choose 1 to 5 stars."; return; }
          post.disabled = true;
          post.textContent = added.length ? "Uploading photos..." : (rev ? "Saving..." : "Posting...");
          var ups = added.map(function (a) { return F.photo.upload(a).then(function (item) { return { media_id: item.id, w: a.w, h: a.h }; }); });
          Promise.all(ups).then(function (fresh) {
            var photos = kept.map(function (p) { return { media_id: p.media_id, w: p.w, h: p.h }; }).concat(fresh);
            var body = { stars: stars, body: ta.value.trim(), photos: photos };
            return rev ? call("PUT", "/api/reviews/" + encodeURIComponent(rev.id), body) : call("POST", "/api/orders/" + encodeURIComponent(orderId) + "/review", body);
          }).then(function (r) {
            if (!r.ok) { post.disabled = false; post.textContent = rev ? "Save review" : "Post review"; err.textContent = (r.body && r.body.error) || "That did not post. Try again."; return; }
            added.forEach(function (a) { URL.revokeObjectURL(a.blobUrl); });
            sh.close();
            reviewable(true).then(function (all) { if (done) done(all ? all[orderId] : null, rev ? "Your review is saved." : "Thanks. Your review is up."); });
          }).catch(function (e) { post.disabled = false; post.textContent = rev ? "Save review" : "Post review"; err.textContent = (e && e.message) || "That did not post. Try again."; });
        });
        function remove() {
          if (!rev) return;
          var b = el.querySelector("[data-rv-delete]");
          if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Tap again to delete"; return; }
          b.disabled = true;
          call("DELETE", "/api/reviews/" + encodeURIComponent(rev.id)).then(function (r) {
            if (!r.ok) { b.disabled = false; err.textContent = (r.body && r.body.error) || "That did not delete. Try again."; return; }
            sh.close();
            reviewable(true).then(function (all) { if (done) done(all ? all[orderId] : null, "Your review is deleted."); });
          });
        }
      } });
    }).catch(function () { /* bf-feed.js could not load: the sheet does not open, and the page stays as it was */ });
  }

  /* ── the seller's reply: a small black-glass box ── */
  function replyBox(row, from, done) {
    needFeed().then(function (F) {
      addStyle();
      var who = (row.author && row.author.name) || "the buyer";
      var html = '<div class="bfrv-w"><h2 class="bfrv-rh" id="bfrvReplyH">Reply to ' + esc(who) + "</h2>" +
        '<label class="bfrv-box is-reply"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Your reply</span><textarea maxlength="' + REPLY_MAX + '" placeholder="Thank them, or answer what they said"></textarea><span class="bfrv-left">0 / ' + REPLY_MAX + "</span></label>" +
        '<p class="bfrv-err" role="alert"></p><button type="button" class="bfrv-post">' + (row.reply ? "Save reply" : "Post reply") + "</button>" +
        (row.reply ? '<button type="button" class="bfrv-quiet" data-rv-unreply>Delete reply</button>' : "") +
        '<p class="bfrv-note">One reply, shown under the review with your name.</p></div>';
      F.cosSheet({ cls: "bfrv-sheet", label: "Reply to a review", height: row.reply ? 380 : 330, html: html, from: from, onOpen: function (sh) {
        var el = sh.el, ta = el.querySelector("textarea"), left = el.querySelector(".bfrv-left"), err = el.querySelector(".bfrv-err"), post = el.querySelector(".bfrv-post");
        ta.value = row.reply ? row.reply.body : "";
        function count() { left.textContent = Array.from(ta.value).length + " / " + REPLY_MAX; }
        count(); ta.addEventListener("input", count);
        post.addEventListener("click", function () {
          err.textContent = "";
          if (!ta.value.trim()) { err.textContent = "Write a reply first."; return; }
          post.disabled = true;
          call("POST", "/api/reviews/" + encodeURIComponent(row.id) + "/reply", { body: ta.value.trim() }).then(function (r) {
            if (!r.ok) { post.disabled = false; err.textContent = (r.body && r.body.error) || "That did not post. Try again."; return; }
            sh.close(); done(r.body.review);
          });
        });
        var un = el.querySelector("[data-rv-unreply]");
        if (un) un.addEventListener("click", function () {
          if (un.getAttribute("data-sure") !== "1") { un.setAttribute("data-sure", "1"); un.textContent = "Tap again to delete"; return; }
          un.disabled = true;
          call("DELETE", "/api/reviews/" + encodeURIComponent(row.id) + "/reply").then(function (r) {
            if (!r.ok) { un.disabled = false; err.textContent = (r.body && r.body.error) || "That did not delete. Try again."; return; }
            sh.close(); done(null);
          });
        });
      } });
    });
  }

  window.BFReviews = { line: line, listingSection: listingSection, openAll: openAll, closeAll: closeAll, pill: pill, tab: tab, sellerSection: sellerSection,
    orders: orders, write: write, summaryOf: summaryOf,
    pure: { starsHtml: starsHtml, summaryHtml: summaryHtml, chipsHtml: chipsHtml, rowHtml: rowHtml, ago: ago, fmtAvg: fmtAvg }, CSS: RV_CSS, WORDS: WORDS, CHIPS: CHIPS };
})();
