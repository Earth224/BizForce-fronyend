/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-sounds.js : MUSIC 2026-12-31: SOUNDS, AS THE OWNER APPROVED THEM (spec-27 and its eleven pictures). BEFORE: none.

   One file for every place a sound shows: the line on a post (bf-feed.js), Add sound in New video (bf-composer.js), a sound's own page
   (sound.html) and the music of a Live (bf-live.js). Each loads it only when there is a sound to show, so a member sees and downloads
   nothing of it while ENABLE_SOUNDS is off. The rules (who may use what, licenses, credit, removal) are the server's: lib/sounds.js.

   HEARING IT. A preview is one <audio> element. A post's clip and its music go through ONE Web Audio context: the clip at its saved
   volume, the music decoded, cut to the part the member chose (as long as the clip) and looped with it, each at its own volume (a
   phone's own volume setting for a <video> does nothing on an iPhone). The music follows the clip: where they are more than 50 ms
   apart it is put back in step. Nothing plays by itself: only the post's sound button, Play and Preview start it.

   The two sheets close with their X (the second one's Back leads to the first), a tap outside, Escape, and Back (bf-back.js names them).
   Nothing is kept on the device.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFSounds) return;
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var DRIFT = 0.05, DEFAULT_CLIP_MS = 15000, START_MS = 42000 /* where a new sound starts, as in the approved mock-up */, BARS = 56, LINK_MS = 8 * 60 * 1000;
  var still = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function call(path) {
    var t = token();
    return fetch(api() + path, { headers: t ? { Authorization: "Bearer " + t } : {} }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b || {} }; }); });
  }
  function $(q, r) { return (r || document).querySelector(q); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function many(n) { n = Number(n) || 0; return n < 1000 ? String(n) : n < 1e6 ? (Math.floor(n / 100) / 10) + "K" : (Math.floor(n / 1e5) / 10) + "M"; }
  function colour(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
  function two(s) { var c = s.cover || []; return [colour(c[0], "#22D3EE"), colour(c[1], "#8B5CF6")]; }
  function art(s) { var c = two(s); return "background:radial-gradient(circle at 30% 25%, rgba(255,255,255,.28), transparent 45%),linear-gradient(140deg," + c[0] + "," + c[1] + ")"; }
  function disc(s, px) { return '<span class="sn-disc" aria-hidden="true" style="width:' + px + 'px;height:' + px + 'px"><span class="sn-disc-l" style="' + art(s) + '"></span></span>'; }
  function noteSvg(px, w) { return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'; }
  function playSvg(px) { return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>'; }
  function pauseSvg(px) { return '<svg width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1"/></svg>'; }
  var X_SVG = '<path d="M6 6l12 12M18 6L6 18"/>';
  /* what a sound says of itself: an original names its member, never a license */
  function own(s) { return s.kind === "original"; }
  function words(s) { return own(s) ? '<span>Original sound</span> &middot; <bdi translate="no">' + esc(s.handle ? "@" + s.handle : s.artist) + "</bdi>" : '<span translate="no">' + esc(s.title) + " &middot; " + esc(s.artist) + " &middot; " + esc(s.license_label) + "</span>"; }
  function plain(s) { return own(s) ? "Original sound, " + (s.handle ? "@" + s.handle : s.artist) : s.title + " by " + s.artist; }
  function pageOf(s) { return "/sound.html?id=" + encodeURIComponent(s.id); }

  /* ══ the look: the approved mock-up's own rules. The sheets are the Live's (#0D1328, #2B3A6B, 22 px corners) ══ */
  function addStyle() {
    if (document.getElementById("bf-sounds-css")) return;
    var st = document.createElement("style"); st.id = "bf-sounds-css";
    st.textContent = [
      ".sn-disc{position:relative;flex:none;display:inline-block;border-radius:50%;background:repeating-radial-gradient(circle,#111 0 1.2px,#1d1d22 1.2px 2.4px);box-shadow:0 0 0 1px rgba(255,255,255,.18);animation:snspin 4s linear infinite}",
      ".sn-disc-l{position:absolute;left:30%;top:30%;width:40%;height:40%;border-radius:50%}",
      '.sn-disc-l::after{content:"";position:absolute;left:40%;top:40%;width:20%;height:20%;border-radius:50%;background:#070b18}',
      "@keyframes snspin{to{transform:rotate(360deg)}}",
      ".sn-dim{position:fixed;inset:0;background:rgba(3,5,12,.62);z-index:2147483210}",
      '.sn-sheet{position:fixed;left:0;right:0;bottom:0;z-index:2147483220;border-radius:22px 22px 0 0;background:#0D1328;border-top:1px solid #2B3A6B;padding:10px 16px calc(28px + env(safe-area-inset-bottom, 0px));box-sizing:border-box;color:#E6EAF5;max-height:calc(100% - 70px);overflow-y:auto;overscroll-behavior:contain;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;transition:transform .22s ease;text-align:start;outline:none}',
      ".sn-sheet.is-in{transform:translateY(100%)}",
      ".sn-grab{width:40px;height:5px;border-radius:3px;background:#2B3A6B;margin:0 auto 12px}",
      ".sn-hrow{display:flex;align-items:center;gap:8px;margin:0 0 10px}",
      ".sn-h{font:700 18px 'Space Grotesk',Inter,sans-serif;flex:1;min-width:0;margin:0;color:#E6EAF5;overflow:hidden;text-overflow:ellipsis}",
      ".sn-x{flex:none;width:44px;height:44px;margin:-8px -10px -8px 0;border:0;background:none;color:#E6EAF5;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}",
      ".sn-x.is-back{margin:-8px 0 -8px -10px}",
      ".sn-tsub{font-size:12.5px;color:#A9B3CC;margin:0 0 12px;line-height:1.45}.sn-tsub.is-foot{margin:12px 0 0}",
      ".sn-muted{color:#A9B3CC;font-size:12.5px}.sn-none{padding:18px 0;text-align:center;margin:0}",
      ".sn-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #1B2547}",
      ".sn-row b{display:block;font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".sn-row .sn-muted{display:block;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn-rt{flex:1;min-width:0}",
      ".sn-art{position:relative;flex:none;width:46px;height:46px;border-radius:10px;border:0;padding:0;cursor:pointer;color:#fff;display:flex;align-items:center;justify-content:center}",
      ".sn-art span{display:flex;width:28px;height:28px;border-radius:14px;background:rgba(5,7,15,.55);align-items:center;justify-content:center}",
      ".sn-art.is-on span{background:rgba(5,7,15,.75);box-shadow:0 0 0 2px rgba(34,211,238,.8)}",
      ".sn-pin{height:34px;padding:0 16px;border-radius:17px;border:1px solid #2B3A6B;background:transparent;color:#E6EAF5;font-family:inherit;font-size:14px;font-weight:600;flex:none;cursor:pointer}",
      ".sn-pin.is-on{border-color:var(--bf-accent-a,#22D3EE);color:var(--bf-accent-a,#22D3EE);background:#0F2A3A}",
      ".sn-tag{display:inline-block;margin-inline-start:6px;padding:0 6px;border-radius:6px;border:1px solid rgba(34,211,238,.5);color:#67E8F9;font:800 10px/1.6 system-ui,sans-serif;letter-spacing:.06em;vertical-align:1px}",
      ".sn-tag.is-own{border-color:rgba(242,196,107,.55);color:#F2C46B}",
      ".sn-pbtn{height:48px;border-radius:14px;border:0;background:linear-gradient(90deg,var(--bf-btn-a,#22D3EE),var(--bf-btn-b,#8B5CF6));color:#070B18;font:800 15px Inter,sans-serif;font-family:inherit;display:flex;align-items:center;justify-content:center;width:100%;cursor:pointer;gap:8px}",
      ".sn-gbtn{height:44px;border-radius:12px;border:1px solid #2B3A6B;background:transparent;color:#E6EAF5;font:600 14px Inter,sans-serif;font-family:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 14px;gap:8px}",
      ".sn-chips{display:flex;gap:8px;margin:0 0 6px}",
      '.sn-chip{height:36px;padding:0 14px;border-radius:18px;border:1px solid #2b3a6b;background:rgba(14,20,40,.8);color:#c9d1e6;font:500 13.5px system-ui,-apple-system,"Segoe UI",Arial,sans-serif;cursor:pointer}',
      ".sn-chip[aria-selected=true]{background:#0f2a3a;border-color:var(--bf-accent-a,#22d3ee);color:var(--bf-accent-a,#22d3ee)}",
      ".sn-fld{display:flex;align-items:center;gap:8px;box-sizing:border-box;width:100%;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid #2b3a6b;background:#0b1022;color:#8e98c2;margin:0 0 12px}",
      '.sn-fld input{flex:1;min-width:0;height:42px;border:0;background:none;color:#e6eaf5;font:16px system-ui,-apple-system,"Segoe UI",Arial,sans-serif;outline:none}',
      ".sn-fld input::placeholder{color:#757575}.sn-fld:focus-within{border-color:var(--bf-accent-a,#22d3ee)}",
      ".sn-wave{position:relative;height:72px;margin:8px 0 6px;border-radius:12px;background:#0b1022;border:1px solid #2b3a6b;overflow:hidden;touch-action:none;cursor:grab;direction:ltr}",
      ".sn-bars{position:absolute;inset:0 6px;display:flex;align-items:center;gap:2px}.sn-bars i{flex:1;border-radius:2px;background:#33406a}",
      ".sn-bars i.in{background:linear-gradient(180deg,var(--bf-btn-a,#22D3EE),var(--bf-btn-b,#8B5CF6))}",
      ".sn-win{position:absolute;top:3px;bottom:3px;box-sizing:border-box;border:2px solid var(--bf-accent-a,#22D3EE);border-radius:10px;box-shadow:0 0 0 999px rgba(3,5,12,.35);pointer-events:none}",
      ".sn-times{display:flex;justify-content:space-between;font-size:12.5px;color:#A9B3CC;margin:0 0 14px}.sn-times b{color:#E6EAF5}",
      ".sn-mix{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px 12px;margin:0 0 16px}.sn-mix label{font-size:14px;font-weight:600}",
      ".sn-mix output{font-size:12.5px;color:#A9B3CC;min-width:34px;text-align:end}",
      ".sn-range{-webkit-appearance:none;appearance:none;width:100%;height:28px;background:transparent;margin:0;direction:ltr}",
      ".sn-range::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,var(--bf-accent-a,#22D3EE) var(--p,50%),#2B3A6B var(--p,50%))}",
      ".sn-range::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:11px;background:#fff;margin-top:-9px;box-shadow:0 1px 4px rgba(0,0,0,.5)}",
      ".sn-range::-moz-range-track{height:4px;border-radius:2px;background:#2B3A6B}.sn-range::-moz-range-progress{height:4px;border-radius:2px;background:var(--bf-accent-a,#22D3EE)}.sn-range::-moz-range-thumb{width:22px;height:22px;border:0;border-radius:11px;background:#fff}",
      ".sn-two{display:grid;grid-template-columns:1fr 1.4fr;gap:10px}",
      ".sn-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);opacity:0;z-index:2147483600;max-width:320px;padding:10px 14px;border-radius:12px;background:rgba(5,7,15,.92);border:1px solid #2B3A6B;color:#E6EAF5;font:600 13px/1.4 system-ui,sans-serif;text-align:center;transition:opacity .2s,transform .2s;pointer-events:none}",
      ".sn-toast.on{opacity:1;transform:translate(-50%,0)}",
      /* the line on a post */
      '.sn-line{display:flex;align-items:center;gap:8px;max-width:100%;height:26px;padding:0;border:0;background:none;color:#e6eaf5;font:600 13.5px/1 system-ui,-apple-system,"Segoe UI",Arial,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.85);cursor:pointer;text-align:start;text-decoration:none;position:relative}',
      '.sn-line::after{content:"";position:absolute;inset:-9px 0}',
      ".sn-lic{flex:none;display:flex}.sn-mq{flex:1;min-width:0;overflow:hidden;direction:ltr;-webkit-mask-image:linear-gradient(90deg,#000 85%,transparent);mask-image:linear-gradient(90deg,#000 85%,transparent)}",
      ".sn-run{display:inline-flex;white-space:pre;animation:snmq 9s linear infinite}.sn-run i{display:inline-block;width:36px}@keyframes snmq{to{transform:translateX(-50%)}}",
      /* New video */
      ".sn-add{display:flex;align-items:center;gap:8px;min-height:44px;margin-top:-2px}",
      '.sn-addb{display:flex;align-items:center;gap:8px;height:38px;box-sizing:border-box;padding:0 14px;border-radius:19px;border:1px solid #2b3a6b;background:rgba(14,20,40,.8);color:#c9d1e6;font:500 13.5px system-ui,-apple-system,"Segoe UI",Arial,sans-serif;cursor:pointer;max-width:100%}',
      ".sn-addb.is-set{background:#0f2a3a;border-color:var(--bf-accent-a,#22d3ee);color:var(--bf-accent-a,#22d3ee);flex:1;min-width:0}",
      ".sn-addb .sn-tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}",
      ".sn-rm{flex:none;width:38px;height:38px;border-radius:19px;border:1px solid #2b3a6b;background:rgba(14,20,40,.8);color:#c9d1e6;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}",
      /* the Live's credit line */
      ".sn-now{display:flex;align-items:center;gap:6px;position:absolute;left:18px;top:calc(126px + env(safe-area-inset-top,0px));z-index:20;max-width:62%;height:28px;box-sizing:border-box;padding:0 10px 0 6px;border-radius:14px;background:rgba(5,7,15,.6);color:#fff;font:600 12.5px system-ui,sans-serif;pointer-events:none}",
      ".sn-now>span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn-eq{display:flex;align-items:flex-end;gap:2px;height:14px;flex:none}.sn-eq i{width:3px;background:var(--bf-accent-a,#22D3EE);border-radius:1px;height:30%}",
      /* a phone's touch rule: 44 px, as in the approved pictures */
      "@media (max-width:760px){.sn-pin,.sn-chip,.sn-addb{height:44px;border-radius:22px}.sn-rm{width:44px;height:44px;border-radius:22px}}",
      /* a desktop: the sheet is a card in the middle, as New post is there */
      "@media (min-width:761px){.sn-sheet{left:50%;right:auto;top:50%;bottom:auto;width:440px;max-width:calc(100vw - 32px);max-height:min(720px,calc(100vh - 48px));border:1px solid #2B3A6B;border-radius:22px;padding-bottom:20px;transform:translate(-50%,-50%);transition:opacity .18s ease}.sn-sheet.is-in{transform:translate(-50%,-50%);opacity:0}.sn-grab{display:none}}",
      ".sn-sheet :focus-visible,.sn-line:focus-visible,.sn-add :focus-visible{outline:2px solid var(--bf-accent-a,#22d3ee);outline-offset:2px}.sn-fld input:focus-visible{outline:none}",
      "@media (prefers-reduced-motion: reduce){.sn-disc,.sn-run{animation:none!important}.sn-sheet,.sn-toast{transition:none}}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  }
  function toast(msg) {
    addStyle();
    var el = $("#snToast");
    if (!el) { el = document.createElement("div"); el.id = "snToast"; el.className = "sn-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("on"); clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove("on"); }, 2600);
  }

  /* ══ the files ══ */
  var links = {};
  function link(s) {
    var had = links[s.id];
    if (had && Date.now() - had.at < LINK_MS) return had.p;
    var p = call("/api/sounds/" + encodeURIComponent(s.id) + "/play").then(function (r) { if (!r.ok || !r.body.url) throw new Error(r.body.error || "This sound could not be played."); return r.body.url; });
    links[s.id] = { at: Date.now(), p: p };
    p.catch(function () { delete links[s.id]; });
    return p;
  }

  /* ══ a preview: one <audio>, made the member's in their tap (an iPhone allows nothing else), then given the sound ══ */
  var SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  var ear = null, playing = null, listeners = [];
  function told() { listeners = listeners.filter(function (f) { return f() !== false; }); }
  /* the member's own player (bf-music.js) is paused, as its own button does, so two songs never play at once */
  function hush() { var m = window.BFMusic; try { if (m && m.playing && m.playing()) m.pause(); } catch (e) { /* no player here */ } }
  function preview(s) {
    stop(); hush();
    if (!ear) { ear = new Audio(); ear.loop = true; ear.setAttribute("playsinline", ""); ear.addEventListener("error", function () { if (playing && ear.src !== SILENT) { stop(); toast("This sound could not be played."); } }); }
    ear.src = SILENT; var t = ear.play(); if (t && t.catch) t.catch(function () { /* replaced below */ });
    playing = s.id; told();
    return link(s).then(function (u) { if (playing !== s.id) return; ear.src = u; return ear.play(); }).catch(function (e) { if (playing !== s.id || (e && e.name === "AbortError")) return; stop(); toast("This sound could not be played."); });
  }
  function stop() { if (!playing) return; playing = null; if (ear) { ear.pause(); } told(); }

  /* ══ the clip and its music together ══ */
  var ac = null;
  function ctx() {
    if (!ac) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* an older iPhone */ }   // heard with the ringer off, as any video is
      ac = new AC();
    }
    if (ac.state !== "running" && ac.resume) ac.resume().catch(function () { /* the next tap */ });
    return ac;
  }
  /* decoded at 32 kHz (24 for a long one) and cut at once, so a whole song is never held: { buffer, peaks, secs } */
  var cuts = {}, order = [], held = null;   // held: the last file as it came, so another part of it is not fetched again
  function decode(bytes, rate) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc;
    try { oc = new OC(2, 1, rate); } catch (e) { oc = ctx(); }
    return new Promise(function (ok, no) { var p = oc.decodeAudioData(bytes, ok, no); if (p && p.then) p.then(ok, no); });
  }
  function peaksOf(b) {
    var c = b.getChannelData(0), step = Math.max(1, Math.floor(c.length / BARS)), out = [], top = 0.01;
    for (var i = 0; i < BARS; i++) { var m = 0; for (var j = i * step, e = Math.min(c.length, j + step), q = Math.max(1, Math.floor(step / 400)); j < e; j += q) { var v = Math.abs(c[j]); if (v > m) m = v; } out.push(m); top = Math.max(top, m); }
    return out.map(function (v) { return 0.15 + 0.85 * v / top; });
  }
  function cut(s, startMs, lenMs) {
    var key = s.id + ":" + startMs + ":" + lenMs;
    if (cuts[key]) return cuts[key];
    if (!held || held.id !== s.id) { held = { id: s.id, p: link(s).then(function (u) { return fetch(u); }).then(function (r) { if (!r.ok) throw new Error("file"); return r.arrayBuffer(); }) }; held.p.catch(function () { held = null; }); }
    var p = held.p.then(function (bytes) { return decode(bytes.slice(0), s.duration_ms > 360000 ? 24000 : 32000); })
      .then(function (full) {
        var n = Math.max(1, Math.round(lenMs / 1000 * full.sampleRate)), at = Math.round(startMs / 1000 * full.sampleRate), part = ctx().createBuffer(full.numberOfChannels, n, full.sampleRate);
        for (var c = 0; c < full.numberOfChannels; c++) {
          var from = full.getChannelData(c), to = part.getChannelData(c), put = 0, pos = at % full.length;
          while (put < n) { var k = Math.min(n - put, full.length - pos); to.set(from.subarray(pos, pos + k), put); put += k; pos = 0; }   // past its end the sound begins again
        }
        return { buffer: part, peaks: peaksOf(full) };
      });
    cuts[key] = p; order.push(key);
    while (order.length > 4) delete cuts[order.shift()];
    p.catch(function () { delete cuts[key]; });
    return p;
  }
  /* vid: the clip's own <video>; o: { sound, start_ms, clip_volume, music_volume } (0 to 100) */
  function Mix(vid, o) {
    this.vid = vid; this.o = o; this.on = false; this.src = null; this.buf = null; this.ref = null; this.asked = "";
  }
  Mix.prototype.start = function () {
    var me = this, a = ctx(); if (!a) return;
    if (!this.vid._snGain) {
      var g = a.createGain(); a.createMediaElementSource(this.vid).connect(g); g.connect(a.destination); this.vid._snGain = g;
    }
    if (!this.gain) { this.gain = a.createGain(); this.gain.connect(a.destination); }
    this.volumes(this.o.clip_volume, this.o.music_volume); hush();
    this.on = true;
    function tick() { if (!me.on) return; me.step(); (document.hidden || !window.requestAnimationFrame ? setTimeout : requestAnimationFrame)(tick, 100); }
    if (!this.ticking) { this.ticking = true; tick(); }
  };
  Mix.prototype.volumes = function (clip, music) {
    this.o.clip_volume = clip; this.o.music_volume = music;
    if (this.vid._snGain) this.vid._snGain.gain.value = this.failed ? 1 : clip / 100;
    if (this.gain) this.gain.gain.value = music / 100;
  };
  Mix.prototype.step = function () {
    var v = this.vid, me = this, D = v.duration;
    if (!(D > 0) || !isFinite(D)) return;
    var key = this.o.start_ms + ":" + Math.round(D * 1000);
    if (this.asked !== key) {
      this.asked = key; this.buf = null; this.halt();
      cut(this.o.sound, this.o.start_ms, Math.round(D * 1000)).then(function (c) { if (me.asked === key) me.buf = c.buffer; }, function () { me.failed = true; me.volumes(me.o.clip_volume, me.o.music_volume); });   // no music: the clip is heard in full
      return;
    }
    if (!this.buf || ac.state !== "running") { this.halt(); return; }
    if (v.paused || v.seeking || v.ended || v.readyState < 3) { this.halt(); return; }
    var L = this.buf.duration, off = 0;
    if (this.src) { off = (this.ref.off + (ac.currentTime - this.ref.at) - v.currentTime) % L; if (off > L / 2) off -= L; if (off < -L / 2) off += L; }
    if (!this.src || Math.abs(off) > DRIFT) this.place();
  };
  Mix.prototype.place = function () {
    this.halt();
    var at = ac.currentTime + 0.01, off = (this.vid.currentTime + 0.01) % this.buf.duration, s = ac.createBufferSource();
    s.buffer = this.buf; s.loop = true; s.connect(this.gain); s.start(at, off);
    this.src = s; this.ref = { at: at, off: off }; this.placed = (this.placed || 0) + 1;
  };
  Mix.prototype.halt = function () { if (this.src) { try { this.src.stop(); } catch (e) { /* ended */ } this.src.disconnect(); this.src = null; } };
  Mix.prototype.stop = function () { this.on = false; this.ticking = false; this.halt(); };

  /* ══ on a post ══ */
  function line(s) {
    addStyle();
    var run = words(s) + "<i></i>";
    return '<a class="sn-line" href="' + esc(pageOf(s)) + '" aria-label="' + esc("Sound: " + plain(s) + ". Open the sound.") + '"><span class="sn-lic" aria-hidden="true">' + noteSvg(15, 2.2) + '</span><span class="sn-mq" aria-hidden="true"><span class="sn-run">' + run + run + "</span></span>" + disc(s, 22) + "</a>";
  }

  /* ══ the sheets ══ */
  var back = null;
  function sheetOpen(html, onclose) {
    addStyle();
    if (!$("#snSheet")) back = document.activeElement;
    drop(true);
    var d = document.createElement("div"), s = document.createElement("div");
    d.className = "sn-dim"; d.id = "snDim";
    s.className = "sn-sheet is-in"; s.id = "snSheet"; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true"); s.setAttribute("aria-labelledby", "snTitle"); s.tabIndex = -1;
    s.innerHTML = '<div class="sn-grab"></div>' + html;
    s._close = function () { if (s._gone) return; s._gone = true; if (onclose) onclose(); drop(); if (back && back.focus && back.isConnected) try { back.focus({ preventScroll: true }); } catch (e) { /* gone */ } };
    d.addEventListener("click", s._close);
    s.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); s._close(); } });
    document.body.appendChild(d); document.body.appendChild(s);
    void s.offsetWidth; s.classList.remove("is-in");
    try { s.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    return s;
  }
  function drop(now) {
    var s = $("#snSheet"), d = $("#snDim");
    if (d) d.remove();
    if (!s) return;
    s.id = "";
    if (now || still.matches) s.remove(); else { s.classList.add("is-in"); setTimeout(function () { s.remove(); }, 230); }
  }
  function xBtn(act, label) { return '<button type="button" class="sn-x' + (act === "back" ? " is-back" : "") + '" data-sn="' + act + '" aria-label="' + label + '"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (act === "back" ? "2.4" : "2.2") + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (act === "back" ? '<path d="M15 5l-7 7 7 7"/>' : X_SVG) + "</svg></button>"; }
  function rowHtml(s) {
    var on = playing === s.id;
    return '<div class="sn-row" data-id="' + esc(s.id) + '"><button type="button" class="sn-art' + (on ? " is-on" : "") + '" style="' + art(s) + '" data-sn="prev" aria-label="' + esc((on ? "Stop " : "Play ") + s.title) + '"><span>' + (on ? pauseSvg(16) : playSvg(16)) + "</span></button>" +
      '<span class="sn-rt"><b><span translate="no">' + esc(s.title) + "</span>" + (own(s) ? '<span class="sn-tag is-own">YOURS</span>' : "") + '</b><span class="sn-muted">' + meta(s) + '</span></span><button type="button" class="sn-pin" data-sn="use">Use</button></div>';
  }
  function meta(s) { return '<bdi translate="no">' + esc(s.artist || (s.handle ? "@" + s.handle : "")) + "</bdi> &middot; " + fmt(s.duration_ms / 1000) + ' &middot; <span>' + esc(s.license_label) + "</span>"; }
  /* one list, library or the member's own, read as it is typed; more when its end is reached */
  function List(box, tab, draw, after) { this.box = box; this.draw = draw; this.after = after || function () {}; this.items = []; this.next = null; this.tab = tab; this.q = ""; this.n = 0; }
  List.prototype.read = function (more) {
    var me = this, n = ++this.n, q = this.q;
    if (!more) { this.items = []; this.next = null; this.say("Loading..."); }
    return call("/api/sounds" + (this.tab === "own" ? "/mine" : "") + "?q=" + encodeURIComponent(q) + (more && this.next ? "&cursor=" + encodeURIComponent(this.next) : "")).then(function (r) {
      if (n !== me.n) return;
      if (!r.ok) { me.say(r.body.error || "The sounds could not be loaded. Try again."); return; }
      me.items = me.items.concat(r.body.sounds || []); me.next = r.body.next_cursor || null; me.show();
    }).catch(function () { if (n === me.n) me.say("The sounds could not be loaded. Try again."); });
  };
  List.prototype.say = function (t) { this.box.innerHTML = '<p class="sn-muted sn-none">' + esc(t) + "</p>"; };
  List.prototype.show = function () {
    if (!this.items.length) { if (this.q) { this.box.innerHTML = '<p class="sn-muted sn-none"><span>No sounds match</span> <span translate="no">"' + esc(this.q) + '"</span>.</p>'; } else this.say(this.tab === "own" ? "You have no sounds of your own yet." : "No sounds yet."); return; }
    this.box.innerHTML = this.items.map(this.draw).join(""); this.after();
  };
  List.prototype.by = function (id) { return this.items.filter(function (s) { return s.id === id; })[0] || null; };
  List.prototype.reach = function (scroller) { var me = this; scroller.addEventListener("scroll", function () { if (me.next && !me.more && scroller.scrollTop + scroller.clientHeight > scroller.scrollHeight - 240) { me.more = true; me.read(true).then(function () { me.more = false; }); } }, { passive: true }); };

  /* Add sound: o = { clip(): { url, ms } or null, done(chosen), tab } */
  function picker(o) {
    var tab = o.tab === "own" ? "own" : "lib";
    var s = sheetOpen("", stop), list;
    function draw() {
      var lib = tab === "lib";
      s.innerHTML = '<div class="sn-grab"></div><div class="sn-hrow"><h2 class="sn-h" id="snTitle">Add sound</h2>' + xBtn("close", "Close") + "</div>" +
        '<label class="sn-fld"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" id="snFind" placeholder="Search sounds" aria-label="Search sounds" autocomplete="off" maxlength="80"></label>' +
        '<div class="sn-chips" role="tablist"><button type="button" class="sn-chip" role="tab" data-sn="tab" data-t="lib" aria-selected="' + lib + '">BizForce Sounds</button><button type="button" class="sn-chip" role="tab" data-sn="tab" data-t="own" aria-selected="' + !lib + '">My sounds</button></div>' +
        '<div id="snList"></div><p class="sn-tsub is-foot">' + (lib ? "Every sound here is cleared for use on BizForce. When an artist asks for credit, your post credits them for you."
          : "Tracks you upload in your profile's Music section, once you confirm you own the rights. Only you can use them, as Original sound.") + "</p>";
      list = new List($("#snList", s), tab, rowHtml); list.read();
      var f = $("#snFind", s), t = 0;
      f.addEventListener("input", function () { clearTimeout(t); t = setTimeout(function () { list.q = f.value.trim(); list.read(); }, 250); });
    }
    draw();
    List.prototype.reach.call({ get next() { return list.next; }, get more() { return list.more; }, set more(v) { list.more = v; }, read: function (m) { return list.read(m); } }, s);
    listeners.push(function () {
      if (!s.isConnected) return false;
      Array.prototype.forEach.call(s.querySelectorAll(".sn-row"), function (r) { var x = list.by(r.getAttribute("data-id")), b = $("[data-sn=prev]", r), on = playing === r.getAttribute("data-id"); if (!x) return; b.classList.toggle("is-on", on); b.setAttribute("aria-label", (on ? "Stop " : "Play ") + x.title); b.firstChild.innerHTML = on ? pauseSvg(16) : playSvg(16); });
    });
    s.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sn]"); if (!b) return;
      var k = b.getAttribute("data-sn"), row = b.closest(".sn-row"), x = row && list.by(row.getAttribute("data-id"));
      if (k === "close") s._close();
      else if (k === "tab") { if (b.getAttribute("data-t") !== tab) { tab = b.getAttribute("data-t"); stop(); draw(); } }
      else if (k === "prev" && x) { if (playing === x.id) stop(); else preview(x); }
      else if (k === "use" && x) { stop(); var c = o.clip() || {}, len = c.ms || DEFAULT_CLIP_MS; trim(Object.assign({}, o, { tab: tab }), { sound: x, start_ms: START_MS, clip_volume: 60, music_volume: 80 }, len); }
    });
  }

  /* before the file is read: a picture of a wave, the same for the same sound */
  function pretend(s) { var t = s.id + s.title, seed = 0, out = []; for (var i = 0; i < t.length; i++) seed = (seed * 31 + t.charCodeAt(i)) % 9973; for (var j = 0; j < BARS; j++) { seed = (seed * 9301 + 49297) % 233280; var r = seed / 233280; out.push(0.25 + 0.75 * Math.abs(Math.sin(j / 3.1 + r)) * (0.55 + 0.45 * r)); } return out; }

  /* Trim and mix */
  function trim(o, was, lenMs) {
    var x = was.sound, now = { sound: x, start_ms: was.start_ms, clip_volume: was.clip_volume, music_volume: was.music_volume }, total = x.duration_ms, last = Math.max(0, total - lenMs), mix = null, film = null, busy = false;
    now.start_ms = Math.min(now.start_ms, last);
    var secs = Math.max(1, Math.round(Math.min(lenMs, total) / 1000));
    var s = sheetOpen('<div class="sn-hrow">' + xBtn("back", "Back to sounds") + '<h2 class="sn-h" id="snTitle" translate="no">' + esc(x.title) + "</h2>" + disc(x, 30) + "</div>" +
      '<p class="sn-tsub"><span translate="no">' + esc(x.artist) + "</span> &middot; <span>" + esc(x.license_label) + "</span>. <span>Drag to pick the " + secs + " seconds that play with your clip.</span></p>" +
      '<div class="sn-wave" id="snWave" role="slider" tabindex="0" aria-label="Where the sound starts" aria-valuemin="0" aria-valuemax="' + Math.round(last / 1000) + '"><div class="sn-bars">' + pretend(x).map(function (h) { return '<i style="height:' + Math.round(h * 100) + '%"></i>'; }).join("") + '</div><div class="sn-win" id="snWin"></div></div>' +
      '<div class="sn-times"><span><b id="snFrom"></b> <span>to</span> <b id="snTo"></b></span><span><span>of</span> ' + fmt(total / 1000) + "</span></div>" +
      '<div class="sn-mix"><label for="snClipV">Your clip</label><input class="sn-range" type="range" id="snClipV" min="0" max="100" value="' + now.clip_volume + '"><output id="snClipO"></output>' +
      '<label for="snMusV">Music</label><input class="sn-range" type="range" id="snMusV" min="0" max="100" value="' + now.music_volume + '"><output id="snMusO"></output></div>' +
      '<div class="sn-two"><button type="button" class="sn-gbtn" data-sn="tplay" id="snTPlay"></button><button type="button" class="sn-pbtn" data-sn="done">Done</button></div>', quiet);
    var wave = $("#snWave", s), win = $("#snWin", s), bars = Array.prototype.slice.call(s.querySelectorAll(".sn-bars i"));
    function draw() {
      var W = wave.clientWidth - 12, a = 6 + W * now.start_ms / total, w = Math.min(W, W * lenMs / total);
      win.style.left = a + "px"; win.style.width = w + "px";
      bars.forEach(function (b, i) { var c = 6 + W * (i + 0.5) / bars.length; b.className = c >= a && c <= a + w ? "in" : ""; });
      $("#snFrom", s).textContent = fmt(now.start_ms / 1000); $("#snTo", s).textContent = fmt(Math.min(total, now.start_ms + lenMs) / 1000);
      wave.setAttribute("aria-valuenow", String(Math.round(now.start_ms / 1000))); wave.setAttribute("aria-valuetext", fmt(now.start_ms / 1000));
    }
    function btn() { $("#snTPlay", s).innerHTML = (film ? pauseSvg(16) : playSvg(16)) + "<span>" + (film ? "Stop" : "Preview with clip") + "</span>"; }
    function quiet() { if (mix) mix.stop(); mix = null; if (film) { film.pause(); film.removeAttribute("src"); film.load(); film.remove(); film = null; } stop(); }
    /* the clip itself, heard and not seen (its picture is on the page under the sheet), with the music; before a clip is chosen, the music alone */
    function hear() {
      var c = o.clip();
      if (!c || !c.url) { preview(x); film = document.createElement("video"); btn(); setTimeout(function () { if (ear && playing === x.id) try { ear.currentTime = now.start_ms / 1000; } catch (e) { /* not ready */ } }, 500); return; }
      film = document.createElement("video"); film.playsInline = true; film.setAttribute("playsinline", ""); film.loop = true; film.src = c.url; film.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none"; film.setAttribute("aria-hidden", "true"); film.tabIndex = -1;
      s.appendChild(film); mix = new Mix(film, Object.assign({}, now)); mix.start(); btn();
      film.play().catch(function () { quiet(); btn(); toast("This clip could not be played here."); });
    }
    function range(id, out, key) { var r = $("#" + id, s), ou = $("#" + out, s); function u() { now[key] = Number(r.value); ou.textContent = r.value + "%"; r.style.setProperty("--p", r.value + "%"); if (mix) mix.volumes(now.clip_volume, now.music_volume); } r.addEventListener("input", u); u(); }
    range("snClipV", "snClipO", "clip_volume"); range("snMusV", "snMusO", "music_volume");
    var drag = null;
    wave.addEventListener("pointerdown", function (e) { try { wave.setPointerCapture(e.pointerId); } catch (x2) { /* fine */ } drag = { x: e.clientX, f: now.start_ms }; });
    wave.addEventListener("pointermove", function (e) { if (!drag) return; now.start_ms = Math.round(Math.max(0, Math.min(last, drag.f + (e.clientX - drag.x) / (wave.clientWidth - 12) * total))); draw(); });
    function up() { if (drag && film) again(); drag = null; }
    wave.addEventListener("pointerup", up); wave.addEventListener("pointercancel", up);
    wave.addEventListener("keydown", function (e) { var by = { ArrowLeft: -1000, ArrowDown: -1000, ArrowRight: 1000, ArrowUp: 1000, PageDown: -10000, PageUp: 10000 }[e.key]; if (!by) return; e.preventDefault(); now.start_ms = Math.max(0, Math.min(last, now.start_ms + by)); draw(); if (film) again(); });
    function again() { if (mix && film) { mix.o.start_ms = now.start_ms; try { film.currentTime = 0; } catch (e) { /* fine */ } } else { quiet(); hear(); } }   // a new part: both from the top
    s.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sn]"); if (!b || busy) return;
      var k = b.getAttribute("data-sn");
      if (k === "back") { quiet(); picker(o); }
      if (k === "tplay") { if (film) quiet(); else hear(); btn(); }
      if (k === "done") { busy = true; s._close(); o.done(now); }
    });
    draw(); btn(); window.addEventListener("resize", function f() { if (!s.isConnected) { window.removeEventListener("resize", f); return; } draw(); });
    cut(x, now.start_ms, Math.round(lenMs)).then(function (c) { if (s.isConnected) c.peaks.forEach(function (h, i) { if (bars[i]) bars[i].style.height = Math.round(h * 100) + "%"; }); }, function () { /* the picture stays */ });
  }

  /* ══ New video: the button under "Up to 60 seconds.", o = { clip() } ══ */
  function adder(el, o) {
    addStyle();
    var chosen = null;
    function lenMs() { var c = o.clip() || {}; return c.ms || DEFAULT_CLIP_MS; }
    var opts = { clip: o.clip, done: function (c) { chosen = c; draw(); toast("Added. It plays with your clip, and the post credits the artist."); } };
    function draw() {
      el.className = "sn-add";
      if (!chosen) {
        el.innerHTML = '<button type="button" class="sn-addb" id="snAddB">' + noteSvg(18, 2) + '<span class="sn-tx">Add sound</span></button>';
        $("#snAddB", el).addEventListener("click", function () { opts.tab = "lib"; picker(opts); });
        return;
      }
      var x = chosen.sound, a = fmt(chosen.start_ms / 1000);
      el.innerHTML = '<button type="button" class="sn-addb is-set" id="snAddB" aria-label="' + esc("Sound: " + x.title + ", from " + a + ". Change it.") + '">' + disc(x, 20) + '<span class="sn-tx" translate="no">' + esc(x.title) + " &middot; " + esc(x.artist) + " &middot; " + a + '</span></button><button type="button" class="sn-rm" id="snRm" aria-label="Remove the sound"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">' + X_SVG + "</svg></button>";
      $("#snAddB", el).addEventListener("click", function () { trim(opts, chosen, lenMs()); });
      $("#snRm", el).addEventListener("click", function () { chosen = null; draw(); $("#snAddB", el).focus(); toast("Sound removed. Your clip keeps its own sound."); });
    }
    draw();
    return {
      value: function () { return chosen ? { id: chosen.sound.id, start_ms: chosen.start_ms, clip_volume: chosen.clip_volume, music_volume: chosen.music_volume } : null; },
      clear: function () { chosen = null; draw(); },
      /* "Use this sound" on a sound's page */
      use: function (id) { return call("/api/sounds/" + encodeURIComponent(id)).then(function (r) { if (r.ok && r.body.can_use) { chosen = { sound: r.body.sound, start_ms: Math.max(0, Math.min(START_MS, r.body.sound.duration_ms - lenMs())), clip_volume: 60, music_volume: 80 }; draw(); } else toast(r.body.error || "That sound isn't available."); }).catch(function () { toast("The sound could not be loaded."); }); }
    };
  }

  /* ══ a Live's music (bf-live.js) ══ Tools, then Music. Only BizForce Sounds. The host's device plays the sound into the Live's own
     audio (h.proc, what the encoder hears) and its speaker, never into what goes back to the guests (each guest's mix-minus is made
     from the microphones alone, as before). The server tells everyone which sound it is, for the credit line. env = { host, id,
     sheet(html), close() } : bf-live.js's own. */
  var SOUND_VOLUME = 70;
  function tell(id, soundId) {
    return fetch(api() + "/api/live/" + encodeURIComponent(id) + "/music", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token() }, body: JSON.stringify({ sound_id: soundId }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, status: r.status, body: b || {} }; }); });
  }
  function LiveMusic(env) { this.env = env; this.now = null; this.vol = SOUND_VOLUME; this.list = null; this.box = null; this.n = 0; }
  LiveMusic.prototype.nodes = function () {
    if (this.el) return;
    var h = this.env.host, a = h.ac;
    this.el = new Audio(); this.el.loop = true; this.el.setAttribute("playsinline", "");
    this.gain = a.createGain(); this.an = a.createAnalyser(); this.an.fftSize = 64;
    a.createMediaElementSource(this.el).connect(this.gain);
    this.gain.connect(this.an); this.gain.connect(h.proc); this.gain.connect(a.destination);
    this.volume(this.vol);
  };
  LiveMusic.prototype.volume = function (v) { this.vol = v; if (this.gain) this.gain.gain.value = v / 100; };
  LiveMusic.prototype.play = function (s) {
    var me = this, n = ++this.n;
    this.nodes(); this.el.src = SILENT; var t = this.el.play(); if (t && t.catch) t.catch(function () { /* replaced below */ });   // in the tap: an iPhone asks for it
    this.busy = s.id; this.draw();
    return tell(this.env.id, s.id).then(function (r) {
      if (n !== me.n) return null;
      if (!r.ok) throw new Error(r.body.error || "The music could not be started. Try again.");
      return link(s).then(function (u) { return fetch(u); }).then(function (f) { if (!f.ok) throw new Error("This sound could not be played."); return f.blob(); }).then(function (b) {
        if (n !== me.n) return null;
        me.free(); me.url = URL.createObjectURL(b); me.el.src = me.url; me.now = s; me.busy = null; me.draw(); nowLine(s);
        return me.el.play();
      });
    }).catch(function (e) { if (n !== me.n || (e && e.name === "AbortError")) return; me.stop(); toast((e && e.message) || "The music could not be started. Try again."); });
  };
  LiveMusic.prototype.free = function () { if (this.url) { URL.revokeObjectURL(this.url); this.url = null; } };
  /* quiet: the Live is over or the server already said so, so it is not told */
  LiveMusic.prototype.stop = function (quiet) {
    var had = this.now || this.busy;
    this.n++; this.now = null; this.busy = null;
    if (this.el) { this.el.pause(); this.el.removeAttribute("src"); this.el.load(); }
    this.free(); nowLine(null); this.draw();
    if (had && !quiet) tell(this.env.id, null).catch(function () { /* the Live's end clears it */ });
  };
  /* what the server says is playing. Gone (a sound removed for a notice): it stops here too. A server that restarted is told again. */
  LiveMusic.prototype.server = function (m, hello) {
    if (!this.now) { if (!this.busy && m && hello) tell(this.env.id, null).catch(function () { /* fine */ }); return; }
    if (m) return;
    if (hello) tell(this.env.id, this.now.id).catch(function () { /* the next hello */ }); else this.stop(true);
  };
  LiveMusic.prototype.level = function () { if (!this.an || !this.now) return 0; var a = new Uint8Array(this.an.frequencyBinCount); this.an.getByteFrequencyData(a); var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length / 255; };
  function liveRow(s, now, busy) {
    var on = (now && now.id === s.id) || busy === s.id;
    return '<div class="bflv-lrow" data-id="' + esc(s.id) + '"><span class="sn-art" style="' + art(s) + ';cursor:default" aria-hidden="true"></span><span class="sn-rt"><b translate="no">' + esc(s.title) + '</b><span class="bflv-muted">' + meta(s) + '</span></span><button type="button" class="bflv-pin' + (on ? " sn-pin" : "") + (on ? " is-on" : "") + '" data-sn="play" aria-pressed="' + on + '">' + (on ? "Playing" : "Play") + "</button></div>";
  }
  LiveMusic.prototype.open = function () {
    var me = this;
    addStyle();
    var s = this.env.sheet('<h2 class="bflv-h" style="margin:0 0 4px">Music</h2><p class="bflv-tsub">Plays behind your Live for everyone watching. Only sounds cleared for BizForce, credited on screen.</p><div id="snLiveNow"></div>' +
      '<div class="sn-mix" style="margin:12px 0 4px"><label for="snLV">Music volume</label><input class="sn-range" type="range" id="snLV" min="0" max="100" value="' + this.vol + '"><output id="snLVO"></output></div>' +
      '<h2 class="bflv-h" style="margin:10px 0 0;font-size:16px">BizForce Sounds</h2><div id="snLiveList"></div>');
    s.id = "snLiveSheet"; this.box = s;
    var r = $("#snLV", s), o = $("#snLVO", s);
    function u() { me.volume(Number(r.value)); o.textContent = r.value + "%"; r.style.setProperty("--p", r.value + "%"); }
    r.addEventListener("input", u); u();
    this.list = new List($("#snLiveList", s), "lib", function (x) { return liveRow(x, me.now, me.busy); }); this.list.read(); this.list.reach(s);
    this.draw();
    s.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sn]"); if (!b) return;
      var k = b.getAttribute("data-sn"), row = b.closest("[data-id]"), x = row && me.list.by(row.getAttribute("data-id"));
      if (k === "stop") me.stop();
      if (k === "skip" && me.list.items.length) { var at = me.list.items.map(function (y) { return y.id; }).indexOf(me.now && me.now.id); me.play(me.list.items[(at + 1) % me.list.items.length]); }
      if (k === "play" && x) { if (me.now && me.now.id === x.id) me.stop(); else me.play(x); }
    });
  };
  LiveMusic.prototype.draw = function () {
    var s = this.box, x = this.now; if (!s || !s.isConnected) return;
    $("#snLiveNow", s).innerHTML = !x ? "" : '<div class="bflv-lrow"><span class="sn-art is-on" style="' + art(x) + ';cursor:default" aria-hidden="true"><span>' + disc(x, 22) + '</span></span><span class="sn-rt"><b translate="no">' + esc(x.title) + '</b><span class="bflv-muted"><span translate="no">' + esc(x.artist) + "</span> &middot; <span>" + esc(x.license_label) + "</span> &middot; <span>playing</span></span></span>" +
      '<button type="button" class="bflv-pin" data-sn="skip">Next</button><button type="button" class="bflv-pin is-red" data-sn="stop">Stop</button></div>';
    if (this.list && this.list.items.length) this.list.show();
  };
  /* the credit, for the host and everyone watching: under the BizCash count (the host), under the host's name (a viewer) */
  var line1 = null, beat = 0, levelOf = null;
  function nowLine(s, level) {
    if (level !== undefined) levelOf = level;
    var root = document.getElementById("bfdkPlayer") || document.getElementById("bflv");
    clearInterval(beat);
    if (line1) { line1.remove(); line1 = null; }
    if (!s || !root) return;
    addStyle();
    var el = line1 = document.createElement("div");
    el.className = "sn-now"; el.id = "snNow"; el.setAttribute("role", "status"); el.setAttribute("aria-label", "Music: " + s.title + " by " + s.artist);
    el.innerHTML = '<span class="sn-eq" aria-hidden="true"><i></i><i></i><i></i></span><span translate="no">' + esc(s.title) + " &middot; " + esc(s.artist) + "</span>";
    root.appendChild(el); nowPlace();
    if (still.matches) return;
    var bars = el.querySelectorAll(".sn-eq i");
    beat = setInterval(function () { if (!el.isConnected) { clearInterval(beat); return; } var l = levelOf ? levelOf() : 0.4; for (var i = 0; i < bars.length; i++) bars[i].style.height = Math.round(20 + 80 * Math.min(1, l * (1.6 + i * 0.5) * (0.6 + Math.random() * 0.6))) + "%"; }, 120);
  }
  function nowPlace() {
    var el = line1; if (!el || !el.parentNode) return;
    var root = el.parentNode, top = root.getBoundingClientRect().top, foot = 0;
    Array.prototype.forEach.call(root.querySelectorAll(".bflv-tbr2,.bflv-tbr1,.bflv-hpill,.bflv-desc,.bfdk-pill"), function (x) { var r = x.getBoundingClientRect(); if (r.height && r.top - top < 260) foot = Math.max(foot, r.bottom - top); });
    el.style.top = Math.round(foot + (levelOf ? 0 : 8)) + "px";   // the host's: right under the BizCash pill, as approved
  }
  window.addEventListener("resize", nowPlace);

  window.BFSounds = { LiveMusic: LiveMusic, nowLine: nowLine, nowPlace: nowPlace, call: call, art: art, disc: disc, line: line, fmt: fmt, many: many, esc: esc, words: words, meta: meta, playSvg: playSvg, pauseSvg: pauseSvg, noteSvg: noteSvg, toast: toast, addStyle: addStyle, two: two,
    link: link, preview: preview, stop: stop, playing: function () { return playing; }, on: function (f) { listeners.push(f); }, Mix: Mix, List: List, ctx: ctx, adder: adder, SILENT: SILENT, DRIFT: DRIFT };
  addStyle();
})();
