/* ══════════════════════════════════════════════════════════════════════════
   bf-video-shrink.js — a video post's clip made smaller ON THE PHONE before it
   uploads (CB6, Nov 30 2026; the backend's lib/postVideos.js). Loaded by
   scripts/bf-composer.js the first time the composer is in video mode.

   WHY: BizForce's storage plan is small (1 GB of files, 5 GB of egress a
   month), so a clip is made small here, with the browser's own APIs: no paid
   service, no server-side transcoding.

   BFVideoShrink.probe(file)      the clip's length, width, height, type and
                                  whether it has sound (has_audio, where the
                                  browser says: true, false or null), read by a
                                  <video> element (a WebM a recorder wrote without
                                  a length is sought to its end first).
   BFVideoShrink.codecOf(file)    NAMED (Dec 1 2026, CB7): { brand, codec } read
                                  from the file's own boxes (ftyp's brand, the
                                  video track's sample entry: avc1, hvc1, ...),
                                  only the box headers and moov read; nulls when
                                  unknown.
   BFVideoShrink.plan(info, L)    what to do with it (L = GET /api/posts/composer
                                  video: max_ms, max_bytes, short_edge, bitrate):
                                    too_long   over max_ms: refused here, a link
                                               is suggested (the owner's rule 4);
                                    as_is      NAMED (Dec 1 2026, CB7, the owner's
                                               decision 2): at most max_ms and
                                               max_bytes, and MP4 or WebM, or a
                                               QuickTime .mov (brand "qt  ") whose
                                               video track is H.264 (avc1); it is
                                               sent as video/mp4 (uploadType).
                                               NEVER HEVC (hvc1, hev1): Android and
                                               Chrome on Windows cannot play it.
                                               BEFORE: MP4 or WebM, at most 720p,
                                               about the bitrate, under max_bytes;
                                    shrink     everything else.
   BFVideoShrink.shrink(file, info, L, onProgress, opts)
                                  re-encodes to at most short_edge (720) on the
                                  short edge and about bitrate (1.2 Mbps), keeping
                                  the sound. NAMED (Dec 1 2026, CB7, the owner's
                                  board CB7 and CB6-IOS-READ2): the iPhone stall.
                                  THE WAYS, in order:
                                    WEBCODECS where VideoEncoder (H.264) and
                                    AudioEncoder (AAC, mp4a.40.2) are both there:
                                    the sound read first (the whole file and
                                    decodeAudioData, only for this way, at most
                                    SOUND_MS; a file over BIG_READ_BYTES skips it
                                    and this way), then the frames drawn to a
                                    canvas at the new size as the clip plays,
                                    encoded, and written into an MP4 by mp4()
                                    below (moov before mdat; mvhd carries the
                                    length the server reads);
                                    CANVAS PLUS MEDIARECORDER, started from the
                                    member's Start tap (opts.tap): inside the tap
                                    the AudioContext is made and resumed and
                                    play() called before any await (iOS lets an
                                    unmuted video and its sound start only from a
                                    tap); MP4 where the browser can, else WebM.
                                  THE WORK VIDEO (workVideo) is attached to the
                                  page (2 x 2 px, fixed, opacity 0.01, no pointer
                                  events, never display none), muted and inline;
                                  load() is called, play() straight after
                                  loadedmetadata, and the first frame is waited
                                  for (requestVideoFrameCallback, or timeupdate
                                  past 0). BEFORE it was a detached element that
                                  waited for loadeddata before play(): on an
                                  iPhone that wait never ended. It is removed when
                                  done or cancelled.
                                  THE WATCHDOG: a way that shows no first frame
                                  within FIRST_FRAME_MS of starting (of the Start
                                  tap for the recorder), or no change in progress
                                  for STALL_MS after that, is cancelled;
                                  opts.onStall() says so ("Still at 0%. Trying
                                  another way.") and the next way starts after
                                  STALL_NOTE_MS. One overall cap of 3 x the clip's
                                  length plus 30 s (the wait for the tap not
                                  counted). When no way is left it rejects; the
                                  composer shows its existing refusal.
                                  opts.signal (an AbortSignal) cancels: the work
                                  video paused and removed, the encoders closed,
                                  the recorder stopped, the AudioContext closed.
                                  opts.log(stage, result) gets every step (the
                                  composer's &vlog=1). onProgress(share 0..1).
                                  Resolves { blob, type, width, height,
                                  duration_ms, path }.
   BFVideoShrink.secondPass(info, L, firstBytes)
                                  NAMED (Dec 1 2026, CB6B, the owner's decision 1):
                                  THE SECOND SHRINK PASS. The phone's encoder can
                                  write well over the bitrate it is asked for on
                                  busy footage, so a first pass may come out over
                                  max_bytes. Then the clip is made smaller once
                                  more, from the original file, before the member
                                  is told it is too big. Returns null when the
                                  first pass fits (no second pass), else
                                  { bitrate, short_edge, fps, target_bytes, L }:
                                    bitrate     chosen from the first result so
                                                the clip lands under about
                                                SECOND_TARGET_BYTES (14 MB): what
                                                the picture may use, divided by
                                                how far over its asked rate the
                                                encoder went, less a margin;
                                    short_edge  at most 720; down to 540 when the
                                                encoder overshot by more than
                                                SECOND_DROP_OVER (it cannot hold
                                                the rate at this size, and
                                                fewer pixels can) or when the
                                                new bitrate is under
                                                SECOND_DROP_BELOW of the first;
                                    fps         NAMED (Dec 1 2026, CB7, the owner's
                                                decision 3): SECOND_FPS (24),
                                                frames dropped evenly and the
                                                encoder told 24;
                                    L           the limits for shrink() with all
                                                three.
                                  The composer shows "Preparing your video, almost
                                  there"; only a second pass still over max_bytes
                                  is refused as too big.
   BFVideoShrink.poster(file, opts)
                                  the first frame, at most POSTER_EDGE on its long
                                  edge, WebP (JPEG where the browser cannot), under
                                  POSTER_MAX_BYTES. NAMED (Dec 1 2026, CB7): an
                                  attached work video, sought after
                                  loadedmetadata and drawn on seeked; a phone that
                                  does not seek within POSTER_SEEK_MS plays it
                                  muted and takes its first frame; all of it
                                  within POSTER_MS.
   Nothing is kept on the device; every object URL is revoked.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || window.BFVideoShrink) return;

  var POSTER_EDGE = 480, POSTER_MAX_BYTES = 300 * 1024, KEY_EVERY_S = 2, FPS_CAP = 30;
  // NAMED (Dec 1 2026, CB6B): the second pass's aim, its lowest bitrate and size, and when it drops to the lower size
  var SECOND_TARGET_BYTES = 14 * 1048576, SECOND_MARGIN = 0.92, SECOND_MIN_BPS = 250000, SECOND_LOW_EDGE = 540, SECOND_DROP_OVER = 1.25, SECOND_DROP_BELOW = 0.8;
  // NAMED (Dec 1 2026, CB7, the owner's decision 3): the second pass's frame rate
  var SECOND_FPS = 24;
  // NAMED (Dec 1 2026, CB7): the watchdog and every other wait's limit
  var FIRST_FRAME_MS = 12000, STALL_MS = 15000, STALL_NOTE_MS = 2500, SOUND_MS = 20000, POSTER_MS = 20000, POSTER_SEEK_MS = 5000, CODEC_MS = 5000;
  var BIG_READ_BYTES = 200 * 1048576, MOOV_READ_MAX = 8 * 1048576;

  function noop() {}
  function once(el, ev) { return new Promise(function (ok) { el.addEventListener(ev, function f() { el.removeEventListener(ev, f); ok(); }); }); }
  function abortError() { var e = new Error("cancelled"); e.name = "AbortError"; return e; }
  /* NAMED (Dec 1 2026, CB7): a promise with a time limit; the timer is cleared either way */
  function within(p, ms, what) {
    return new Promise(function (ok, bad) {
      var t = setTimeout(function () { bad(new Error(what + ": no answer in " + Math.round(ms / 1000) + " s")); }, ms);
      p.then(function (x) { clearTimeout(t); ok(x); }, function (e) { clearTimeout(t); bad(e); });
    });
  }
  function videoOf(file) {
    var v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("playsinline", "");
    v.src = URL.createObjectURL(file);
    return v;
  }
  function drop(v) { try { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load(); } catch (e) { /* gone */ } }
  /* NAMED (Dec 1 2026, CB7): THE WORK VIDEO, attached to the page so an iPhone loads and plays it (see the header) */
  function workVideo(file) {
    var v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = "auto";
    v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.setAttribute("aria-hidden", "true");
    v.className = "bfvs-work";
    v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
    v.src = URL.createObjectURL(file);
    (document.body || document.documentElement).appendChild(v);
    try { v.load(); } catch (e) { /* the src starts it anyway */ }
    return v;
  }
  function dropWork(v) {
    if (!v) return;
    drop(v);
    if (v.parentNode) v.parentNode.removeChild(v);
  }
  function whenMeta(v) { return v.readyState >= 1 ? Promise.resolve() : once(v, "loadedmetadata"); }
  /* Each new frame's media time (seconds) to cb, until stopped: requestVideoFrameCallback, or (without it) timeupdate past 0
     and then a timer at the frame rate. Returns stop(). */
  function onFrames(v, fps, cb) {
    var stopped = false, h = null, t = null;
    if (typeof v.requestVideoFrameCallback === "function") {
      var f = function (now, meta) {
        if (stopped) return;
        cb(meta && typeof meta.mediaTime === "number" ? meta.mediaTime : v.currentTime);
        if (!stopped && !v.ended) h = v.requestVideoFrameCallback(f);
      };
      h = v.requestVideoFrameCallback(f);
      return function () { stopped = true; try { if (h !== null && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(h); } catch (e) { /* gone */ } };
    }
    var tick = function () { if (stopped) return; cb(v.currentTime); if (!stopped && !v.ended) t = setTimeout(tick, 1000 / fps); };
    var tu = function () { if (!stopped && v.currentTime > 0 && t === null) { v.removeEventListener("timeupdate", tu); tick(); } };
    v.addEventListener("timeupdate", tu);
    return function () { stopped = true; clearTimeout(t); v.removeEventListener("timeupdate", tu); };
  }
  /* NAMED (Dec 1 2026, CB7): which frames to keep at fps: one per 1/fps slot, so a 30 fps clip at 24 keeps 4 frames of 5,
     evenly. ts in microseconds. */
  function keeper(fps) {
    var last = -1;
    return function (ts) { var slot = Math.floor(ts * fps / 1e6 + 0.5); if (slot <= last) return false; last = slot; return true; };
  }
  function typeOf(file) {
    var t = String(file && file.type || "").toLowerCase();
    if (t === "video/mp4" || t === "video/webm" || t === "video/quicktime") return t;
    var n = String(file && file.name || "").toLowerCase();
    return /\.mp4$|\.m4v$/.test(n) ? "video/mp4" : /\.webm$/.test(n) ? "video/webm" : /\.mov$/.test(n) ? "video/quicktime" : t || "video/unknown";
  }

  /* ── reading the clip ── */
  function probe(file) {
    var v = videoOf(file);
    return new Promise(function (ok, bad) {
      var t = setTimeout(function () { drop(v); bad(new Error("This video couldn't be read on this phone.")); }, 20000);
      v.addEventListener("error", function () { clearTimeout(t); drop(v); bad(new Error("This file isn't a video this phone can open.")); });
      v.addEventListener("loadedmetadata", function () {
        function done() {
          clearTimeout(t);
          // NAMED (Dec 1 2026, CB7): whether it has sound, where the browser says (Safari's audioTracks; Firefox's mozHasAudio)
          var a = v.audioTracks && typeof v.audioTracks.length === "number" ? v.audioTracks.length > 0 : (typeof v.mozHasAudio === "boolean" ? v.mozHasAudio : null);
          var out = { duration_ms: Math.round(v.duration * 1000), width: v.videoWidth, height: v.videoHeight, type: typeOf(file), bytes: file.size, has_audio: a };
          drop(v); ok(out);
        }
        if (isFinite(v.duration) && v.duration > 0) return done();
        // a recorder's WebM often has no length in its header: seek far past the end, and the browser finds it
        v.addEventListener("durationchange", function f() { if (isFinite(v.duration) && v.duration > 0) { v.removeEventListener("durationchange", f); done(); } });
        v.currentTime = 1e101;
      });
    });
  }
  /* NAMED (Dec 1 2026, CB7, the owner's decision 2): the file's own boxes: ftyp's brand and the video track's codec */
  function readBytes(blob, from, to) {
    var part = blob.slice(from, to);
    var got = typeof part.arrayBuffer === "function" ? part.arrayBuffer() : new Promise(function (ok, bad) {
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { bad(r.error); }; r.readAsArrayBuffer(part);
    });
    return got.then(function (b) { return new Uint8Array(b); });
  }
  function u32at(b, i) { return ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]; }
  function str4(b, i) { return String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]); }
  function kids(b, s, e, cb) {
    var p = s;
    while (p + 8 <= e) {
      var len = u32at(b, p), t = str4(b, p + 4), hd = 8;
      if (len === 1) { if (p + 16 > e) return; len = u32at(b, p + 8) * 4294967296 + u32at(b, p + 12); hd = 16; }
      else if (len === 0) len = e - p;
      if (len < hd || p + len > e) return;
      if (cb(t, p + hd, p + len) === false) return;
      p += len;
    }
  }
  /* moov's body: the first track whose handler is "vide", its stsd's first sample entry type */
  function stsdCodec(b) {
    var found = null;
    kids(b, 0, b.length, function (t, s, e) {
      if (t !== "trak") return;
      var vide = false, codec = null;
      kids(b, s, e, function (t2, s2, e2) {
        if (t2 !== "mdia") return;
        kids(b, s2, e2, function (t3, s3, e3) {
          if (t3 === "hdlr" && e3 - s3 >= 12) vide = str4(b, s3 + 8) === "vide";
          if (t3 === "minf") kids(b, s3, e3, function (t4, s4, e4) {
            if (t4 === "stbl") kids(b, s4, e4, function (t5, s5, e5) { if (t5 === "stsd" && e5 - s5 >= 16) codec = str4(b, s5 + 12); });
          });
        });
      });
      if (vide && codec) { found = codec; return false; }
    });
    return found;
  }
  function codecOf(file) {
    var size = file && file.size || 0, info = { brand: null, codec: null };
    function walk(pos, count) {
      if (pos + 8 > size || count > 64) return Promise.resolve(info);
      return readBytes(file, pos, Math.min(size, pos + 16)).then(function (h) {
        if (h.length < 8) return info;
        var len = u32at(h, 0), type = str4(h, 4), head = 8;
        if (len === 1) { if (h.length < 16) return info; len = u32at(h, 8) * 4294967296 + u32at(h, 12); head = 16; }
        else if (len === 0) len = size - pos;
        if (len < head) return info;
        if (type === "ftyp" && h.length >= 12) info.brand = str4(h, 8);
        if (type === "moov") {
          if (len - head > MOOV_READ_MAX) return info;
          return readBytes(file, pos + head, Math.min(size, pos + len)).then(function (b) { info.codec = stsdCodec(b); return info; });
        }
        return walk(pos + len, count + 1);
      });
    }
    return within(walk(0, 0), CODEC_MS, "codec").catch(function () { return info; });
  }

  function isHevc(codec) { return codec === "hvc1" || codec === "hev1"; }
  /* NAMED (Dec 1 2026, CB7, the owner's decision 2): AS IS (see the header) */
  function asIsOk(info, L) {
    if (!(info.bytes <= L.max_bytes) || isHevc(info.codec)) return false;
    if (L.types.indexOf(info.type) !== -1) return true;
    return info.type === "video/quicktime" && info.brand === "qt  " && info.codec === "avc1";
  }
  function uploadType(info) { return info && info.type === "video/quicktime" ? "video/mp4" : info && info.type; }
  function plan(info, L) {
    if (!info || !(info.duration_ms > 0)) return { action: "unknown" };
    if (info.duration_ms > L.max_ms) return { action: "too_long" };
    if (asIsOk(info, L)) return { action: "as_is" };
    return { action: "shrink" };
  }
  function sizeFor(info, L) {
    var short = Math.min(info.width, info.height), k = short > L.short_edge ? L.short_edge / short : 1;
    // even numbers: the H.264 encoder and most players want them
    return { w: Math.max(2, Math.round(info.width * k / 2) * 2), h: Math.max(2, Math.round(info.height * k / 2) * 2) };
  }
  /* NAMED (Dec 1 2026, CB6B): the second pass (see the header). firstBytes is what the first pass wrote with L; the sound is
     counted at its own rate in both (a clip without sound only lands a little smaller). */
  function secondPass(info, L, firstBytes) {
    if (!(firstBytes > L.max_bytes) || !info || !(info.duration_ms > 0)) return null;
    var s = info.duration_ms / 1000, audio = L.audio_bitrate || 96000;
    var wrote = Math.max(1, firstBytes * 8 / s - audio);           // what the encoder spent on the picture each second
    var over = Math.max(1, wrote / L.bitrate);                      // how far over its asked rate it went
    var room = Math.max(1, SECOND_TARGET_BYTES * 8 / s - audio);   // what the picture may spend to land near 14 MB
    var bitrate = Math.max(SECOND_MIN_BPS, Math.floor(room / over * SECOND_MARGIN));
    var low = over > SECOND_DROP_OVER || bitrate < L.bitrate * SECOND_DROP_BELOW;
    var edge = Math.min(L.short_edge, low ? SECOND_LOW_EDGE : L.short_edge);
    var fps = SECOND_FPS;   // NAMED (Dec 1 2026, CB7, the owner's decision 3)
    return { bitrate: bitrate, short_edge: edge, fps: fps, target_bytes: SECOND_TARGET_BYTES, L: Object.assign({}, L, { bitrate: bitrate, short_edge: edge, fps: fps }) };
  }
  /* What this browser can do: H.264 in VideoEncoder and, with sound, AAC in AudioEncoder. */
  function canWebCodecs(size, L, withAudio) {
    if (typeof window.VideoEncoder !== "function" || typeof window.VideoFrame !== "function") return Promise.resolve(false);
    var vc = { codec: "avc1.42001f", width: size.w, height: size.h, bitrate: L.bitrate, framerate: L.fps || FPS_CAP, avc: { format: "avc" } };
    if (size.w * size.h > 921600) vc.codec = "avc1.640028";
    return VideoEncoder.isConfigSupported(vc).then(function (r) {
      if (!r || !r.supported) return false;
      if (!withAudio) return true;
      if (typeof window.AudioEncoder !== "function" || typeof window.AudioData !== "function") return false;
      return AudioEncoder.isConfigSupported({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: L.audio_bitrate || 96000 })
        .then(function (a) { return !!(a && a.supported); }, function () { return false; });
    }, function () { return false; });
  }
  function recorderType() {
    if (typeof window.MediaRecorder !== "function") return null;
    var list = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    for (var i = 0; i < list.length; i++) { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; }
    return null;
  }
  /* NAMED (Dec 1 2026, CB7, the owner's step D): which ways this browser has: WebCodecs with AAC (2), the tap-started recorder (3) */
  function caps(size, L) {
    var rec = !!recorderType() && typeof HTMLCanvasElement !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function" &&
      !!(window.AudioContext || window.webkitAudioContext);
    return within(canWebCodecs(size, L, true), CODEC_MS, "caps").catch(function () { return false; }).then(function (wc) { return { webcodecs: !!wc, recorder: rec }; });
  }
  /* The sound, for the WebCodecs way only: the whole file read and decoded, at most SOUND_MS (NAMED, Dec 1 2026, CB7). null: no
     sound track (decodeAudioData refused it). */
  function decodeSound(file) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve(null);
    var ctx = null;
    function close() { if (ctx) { try { ctx.close(); } catch (e) { /* closed */ } ctx = null; } }
    var work = file.arrayBuffer().then(function (buf) {
      ctx = new AC({ sampleRate: 48000 });
      var c = ctx;
      return new Promise(function (ok) { c.decodeAudioData(buf, function (ab) { ok(ab); }, function () { ok(null); }); });
    });
    return within(work, SOUND_MS, "sound").then(function (ab) { close(); return ab; }, function (e) { close(); throw e; });
  }

  /* ── the MP4 container (ISO BMFF), written by hand: no library ── */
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
  /* tracks: [{ kind: "video"|"audio", timescale, deltas[], sizes[], sync[]? (1-based), data[] (Uint8Array per sample),
     width, height, avcC | asc, sampleRate, channels }]. durationMs: the clip's length (mvhd). Returns a Uint8Array MP4. */
  function mp4(tracks, durationMs) {
    var ftyp = box("ftyp", str("isom"), u32(512), str("isom"), str("iso2"), str("avc1"), str("mp41"));
    function moovWith(offsets) {
      var traks = tracks.map(function (t, i) {
        var dur = t.deltas.reduce(function (a, b) { return a + b; }, 0);
        var vid = t.kind === "video";
        var tkhd = full("tkhd", 0, 3, u32(0), u32(0), u32(i + 1), u32(0), u32(Math.round(dur * 1000 / t.timescale)), u32(0), u32(0), u16(0), u16(0),
          u16(vid ? 0 : 0x0100), u16(0), MATRIX, u32(vid ? t.width << 16 : 0), u32(vid ? t.height << 16 : 0));
        var mdhd = full("mdhd", 0, 0, u32(0), u32(0), u32(t.timescale), u32(dur), u16(0x55c4), u16(0));
        var hdlr = full("hdlr", 0, 0, u32(0), str(vid ? "vide" : "soun"), u32(0), u32(0), u32(0), str(vid ? "VideoHandler" : "SoundHandler"), [0]);
        var entry = vid
          ? box("avc1", u32(0), u16(0), u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), u32(0), u16(1),
              new Array(32).fill(0), u16(0x18), u16(0xffff), box("avcC", t.avcC))
          : box("mp4a", u32(0), u16(0), u16(1), u32(0), u32(0), u16(t.channels), u16(16), u16(0), u16(0), u32(t.sampleRate << 16), esds(t.asc));
        var stsd = full("stsd", 0, 0, u32(1), entry);
        var media = vid ? full("vmhd", 0, 1, u16(0), u16(0), u16(0), u16(0)) : full("smhd", 0, 0, u16(0), u16(0));
        return box("trak", tkhd, box("mdia", mdhd, hdlr, box("minf", media, dinf(), stbl(t, stsd, offsets[i]))));
      });
      var mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(Math.round(durationMs)), u32(0x10000), u16(0x0100), u16(0), u32(0), u32(0), MATRIX,
        u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(tracks.length + 1));
      return box.apply(null, ["moov", mvhd].concat(traks));
    }
    // the sample offsets depend on moov's size, which does not depend on their values: lay out once with zeros, then for real
    var zero = tracks.map(function (t) { return t.sizes.map(function () { return 0; }); });
    var moovLen = moovWith(zero).length;
    var at = ftyp.length + moovLen + 8, offsets = tracks.map(function (t) { return t.sizes.map(function (s) { var o = at; at += s; return o; }); });
    var payload = [];
    tracks.forEach(function (t) { t.data.forEach(function (d) { payload.push(d); }); });
    var body = flat(payload);
    return flat([ftyp, moovWith(offsets), new Uint8Array(u32(body.length + 8).concat(str("mdat"))), body]);
  }

  /* ── WEBCODECS: H.264 (+ AAC) into mp4() ── */
  function viaWebCodecs(file, info, L, size, sound, ctx) {
    return new Promise(function (ok, bad) {
      var fps = L.fps || FPS_CAP, keep = keeper(fps);
      var v = workVideo(file), canvas = document.createElement("canvas"), g, stop = noop;
      canvas.width = size.w; canvas.height = size.h; g = canvas.getContext("2d");
      var vt = { kind: "video", timescale: 1000000, deltas: [], sizes: [], sync: [], data: [], width: size.w, height: size.h, avcC: null }, stamps = [];
      var failed = null, lastKey = -1e9;
      var venc = new VideoEncoder({
        output: function (chunk, meta) {
          if (meta && meta.decoderConfig && meta.decoderConfig.description && !vt.avcC) vt.avcC = new Uint8Array(meta.decoderConfig.description);
          var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
          vt.data.push(b); vt.sizes.push(b.length); stamps.push(chunk.timestamp);
          if (chunk.type === "key") vt.sync.push(vt.sizes.length);
        },
        error: function (e) { failed = e; }
      });
      ctx.onCancel(function () { stop(); dropWork(v); try { if (venc.state !== "closed") venc.close(); } catch (e) { /* closed */ } });
      var vc = { codec: size.w * size.h > 921600 ? "avc1.640028" : "avc1.42001f", width: size.w, height: size.h, bitrate: L.bitrate, framerate: fps, avc: { format: "avc" }, latencyMode: "quality" };
      venc.configure(vc);
      ctx.log("encoder", vc.codec + " " + size.w + "x" + size.h + " " + fps + " fps");
      function grab(sec) {
        if (failed) return;
        var ts = Math.round(sec * 1e6);
        if (!keep(ts)) return;
        g.drawImage(v, 0, 0, size.w, size.h);
        var f = new VideoFrame(canvas, { timestamp: ts });
        var key = ts - lastKey >= KEY_EVERY_S * 1e6;
        if (key) lastKey = ts;
        venc.encode(f, { keyFrame: key });
        f.close();
        ctx.progress(Math.min(0.99, ts / 1000 / info.duration_ms));
      }
      v.addEventListener("error", function () { bad(new Error("The video couldn't be played to make it smaller.")); });
      v.addEventListener("ended", function () {
        stop();
        if (failed) { bad(failed); return; }
        ctx.log("ended", vt.sizes.length + " frames encoded so far");
        venc.flush().then(function () {
          venc.close();
          if (!vt.sizes.length || !vt.avcC) throw new Error("The encoder gave no frames.");
          // each frame lasts until the next; the last one, one frame's time
          for (var i = 0; i < stamps.length; i++) vt.deltas.push(Math.max(1, (i + 1 < stamps.length ? stamps[i + 1] : stamps[i] + Math.round(1e6 / fps)) - stamps[i]));
          return encodeSound(sound, L);
        }).then(function (at2) {
          var tracks = [vt].concat(at2 ? [at2] : []);
          var dur = Math.min(info.duration_ms, Math.round(vt.deltas.reduce(function (a, b) { return a + b; }, 0) / 1000));
          var bytes = mp4(tracks, dur);
          dropWork(v);
          ok({ blob: new Blob([bytes], { type: "video/mp4" }), type: "video/mp4", width: size.w, height: size.h, duration_ms: dur, path: "webcodecs", frames: vt.sizes.length, fps: fps });
        }).catch(bad);
      });
      // NAMED (Dec 1 2026, CB7): play() straight after loadedmetadata, then frames as they come. BEFORE: wait for loadeddata, then play()
      whenMeta(v).then(function () {
        ctx.log("metadata", v.videoWidth + "x" + v.videoHeight);
        var p = v.play();
        stop = onFrames(v, fps, grab);
        return p;
      }).then(function () { ctx.log("play", "playing"); }, function (e) { bad(e); });
    });
  }
  function encodeSound(ab, L) {
    if (!ab) return Promise.resolve(null);
    return new Promise(function (ok, bad) {
      var ch = Math.min(2, ab.numberOfChannels), rate = ab.sampleRate;
      var t = { kind: "audio", timescale: rate, deltas: [], sizes: [], data: [], sampleRate: rate, channels: ch, asc: null }, err = null;
      var aenc = new AudioEncoder({
        output: function (chunk, meta) {
          if (meta && meta.decoderConfig && meta.decoderConfig.description && !t.asc) t.asc = new Uint8Array(meta.decoderConfig.description);
          var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
          t.data.push(b); t.sizes.push(b.length); t.deltas.push(1024);
        },
        error: function (e) { err = e; }
      });
      aenc.configure({ codec: "mp4a.40.2", sampleRate: rate, numberOfChannels: ch, bitrate: L.audio_bitrate || 96000 });
      var step = 1024 * 8;
      for (var i = 0; i < ab.length; i += step) {
        var n = Math.min(step, ab.length - i), plane = new Float32Array(n * ch);
        for (var c = 0; c < ch; c++) plane.set(ab.getChannelData(c).subarray(i, i + n), c * n);
        var d = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(i * 1e6 / rate), data: plane });
        aenc.encode(d); d.close();
      }
      aenc.flush().then(function () {
        aenc.close();
        if (err) throw err;
        if (!t.sizes.length) return ok(null);
        if (!t.asc) t.asc = new Uint8Array(rate === 48000 ? (ch === 1 ? [0x11, 0x88] : [0x11, 0x90]) : (ch === 1 ? [0x12, 0x08] : [0x12, 0x10]));
        ok(t);
      }).catch(bad);
    });
  }

  /* ── CANVAS PLUS MEDIARECORDER, started from the Start tap (NAMED, Dec 1 2026, CB7) ── */
  function viaRecorder(file, info, L, size, ctx) {
    var type = recorderType();
    if (!type) return Promise.reject(new Error("no_recorder"));
    return new Promise(function (ok, bad) {
      var fps = L.fps || FPS_CAP;
      var v = workVideo(file), canvas = document.createElement("canvas"), g, chunks = [], rec = null, actx = null, stopFrames = noop;
      canvas.width = size.w; canvas.height = size.h; g = canvas.getContext("2d");
      ctx.onCancel(function () {
        stopFrames();
        try { if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); } } catch (e) { /* stopped */ }
        dropWork(v);
        if (actx) { try { actx.close(); } catch (e) { /* closed */ } }
      });
      v.addEventListener("error", function () { bad(new Error("The video couldn't be played to make it smaller.")); });
      v.addEventListener("ended", function () { stopFrames(); setTimeout(function () { if (rec && rec.state !== "inactive") rec.stop(); }, 120); });
      ctx.tap(function inTap() {   // runs inside the member's tap: nothing here waits before play()
        var AC = window.AudioContext || window.webkitAudioContext;
        actx = new AC();
        try { var r = actx.resume(); if (r && r.catch) r.catch(noop); } catch (e) { /* running */ }
        var stream = canvas.captureStream(fps), routed = false;
        try {
          var src = actx.createMediaElementSource(v), dest = actx.createMediaStreamDestination();
          src.connect(dest);   // to the recorder only, never to the speaker
          dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
          routed = true;
        } catch (e) { routed = false; }
        v.muted = false; v.volume = 1;
        var p = v.play();
        if (!routed && info.has_audio !== false) { if (p && p.catch) p.catch(noop); bad(new Error("no_sound_route")); return; }   // keeping the sound is the rule
        rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: L.bitrate, audioBitsPerSecond: L.audio_bitrate || 96000 });
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          dropWork(v); if (actx) { try { actx.close(); } catch (e) { /* closed */ } }
          var mime = type.split(";")[0];
          ok({ blob: new Blob(chunks, { type: mime }), type: mime, width: size.w, height: size.h, duration_ms: info.duration_ms, path: "mediarecorder", fps: fps });
        };
        var started = false;
        stopFrames = onFrames(v, fps, function (sec) {
          g.drawImage(v, 0, 0, size.w, size.h);
          if (!started) { started = true; rec.start(1000); ctx.log("recorder", type); }
          ctx.progress(Math.min(0.99, sec * 1000 / info.duration_ms));
        });
        if (p && p.catch) p.catch(function (e) { bad(e); });
      });
    });
  }

  /* NAMED (Dec 1 2026, CB7): THE WAYS, THE WATCHDOG AND CANCEL (see the header) */
  function shrink(file, info, L, onProgress, opts) {
    opts = opts || {};
    var log = typeof opts.log === "function" ? opts.log : noop, signal = opts.signal || null;
    var size = sizeFor(info, L), CAP_MS = 3 * info.duration_ms + 30000;
    return new Promise(function (ok, bad) {
      var over = false, capT = null, capLeft = CAP_MS, capAt = 0, current = null, noteT = null, steps = [];
      function end(err, out) {
        if (over) return;
        over = true;
        clearTimeout(capT); clearTimeout(noteT);
        if (current) { current.stop(); current = null; }
        if (signal) signal.removeEventListener("abort", onAbort);
        if (err) bad(err); else ok(out);
      }
      function capRun() { capAt = Date.now(); clearTimeout(capT); capT = setTimeout(function () { log("overall", "over " + Math.round(CAP_MS / 1000) + " s"); end(new Error("too_slow")); }, Math.max(0, capLeft)); }
      function capPause() { clearTimeout(capT); capLeft -= Date.now() - capAt; }
      function onAbort() { log("cancel", "cancelled"); end(abortError()); }
      if (signal) { if (signal.aborted) { onAbort(); return; } signal.addEventListener("abort", onAbort); }
      capRun();
      function run(name, start, i) {
        var cleanups = [], t = null, seen = false, last = -1, settled = false, waitingTap = false;
        var m = { stop: function () { clearTimeout(t); cleanups.splice(0).forEach(function (f) { try { f(); } catch (e) { /* gone */ } }); } };
        current = m;
        function arm(ms, why) { clearTimeout(t); t = setTimeout(function () { stall(why); }, ms); }
        function stall(why) {
          if (over || settled) return;
          settled = true; log(name, why); m.stop(); current = null;
          if (typeof opts.onStall === "function") opts.onStall();
          noteT = setTimeout(function () { next(i + 1); }, STALL_NOTE_MS);
        }
        var firstWhy = "stalled: no first frame in " + FIRST_FRAME_MS / 1000 + " s", stallWhy = "stalled: no progress in " + STALL_MS / 1000 + " s";
        var ctx = {
          log: function (s, r) { log(name + " " + s, r); },
          onCancel: function (f) { cleanups.push(f); },
          progress: function (share) {
            if (over || settled) return;
            if (!seen) { seen = true; log(name, "first frame"); }
            if (share !== last) { last = share; arm(STALL_MS, stallWhy); if (onProgress) onProgress(share); }
          },
          tap: function (inTap) {
            clearTimeout(t); capPause(); waitingTap = true;
            log(name, "waiting for the Start tap");
            opts.tap(function () {
              if (over || settled || !waitingTap) return;
              waitingTap = false; log(name, "Start tapped");
              capRun(); arm(FIRST_FRAME_MS, firstWhy);
              inTap();
            });
          }
        };
        log(name, "start");
        arm(FIRST_FRAME_MS, firstWhy);
        var p;
        try { p = start(ctx); } catch (e) { p = Promise.reject(e); }
        p.then(function (out) {
          if (over || settled) return;
          settled = true; m.stop(); current = null;
          log(name, "done, " + out.blob.size + " bytes, " + out.width + "x" + out.height);
          end(null, out);
        }, function (e) {
          if (over || settled) return;
          settled = true; m.stop(); current = null;
          log(name, "failed: " + ((e && e.message) || e));
          next(i + 1);
        });
      }
      function webStep(i) {
        if (file.size > BIG_READ_BYTES) { log("sound", "not read: the file is over 200 MB"); next(i + 1); return; }
        log("sound", "reading");
        api.decodeSound(file).then(function (sound) {
          if (over) return;
          if (!sound && info.has_audio === true) { log("sound", "not decoded"); next(i + 1); return; }   // keeping the sound is the rule
          log("sound", sound ? "decoded, " + sound.numberOfChannels + " channels" : "none");
          run("webcodecs", function (ctx) { return api.methods.webcodecs(file, info, L, size, sound, ctx); }, i);
        }, function (e) { if (over) return; log("sound", (e && e.message) || "failed"); next(i + 1); });
      }
      function next(i) {
        if (over) return;
        var s = steps[i];
        if (!s) { log("ways", "none left"); end(new Error("no_way")); return; }
        if (s === "webcodecs") webStep(i);
        else run("recorder", function (ctx) { return api.methods.recorder(file, info, L, size, ctx); }, i);
      }
      api.caps(size, L).then(function (c) {
        if (over) return;
        if (c.webcodecs) steps.push("webcodecs");
        if (c.recorder && typeof opts.tap === "function") steps.push("recorder");
        log("ways", steps.join(", ") || "none");
        next(0);
      }, function () { end(new Error("no_way")); });
    });
  }

  /* ── the poster: the first frame (NAMED, Dec 1 2026, CB7: attached, sought after loadedmetadata, a time limit) ── */
  function poster(file, opts) {
    opts = opts || {};
    var log = typeof opts.log === "function" ? opts.log : noop, signal = opts.signal || null;
    return new Promise(function (ok, bad) {
      var v = workVideo(file), done = false, shot = false, t = null, seekT = null, stopFrames = noop;
      function end(err, out) {
        if (done) return;
        done = true; clearTimeout(t); clearTimeout(seekT); stopFrames(); dropWork(v);
        if (signal) signal.removeEventListener("abort", onAbort);
        if (err) bad(err); else ok(out);
      }
      function onAbort() { end(abortError()); }
      if (signal) { if (signal.aborted) { onAbort(); return; } signal.addEventListener("abort", onAbort); }
      t = setTimeout(function () { log("poster", "no picture in " + POSTER_MS / 1000 + " s"); end(new Error("The preview picture couldn't be made.")); }, POSTER_MS);
      v.addEventListener("error", function () { end(new Error("The preview picture couldn't be made.")); });
      function shoot() {
        if (done || shot) return;
        shot = true;
        var k = Math.min(1, POSTER_EDGE / Math.max(v.videoWidth, v.videoHeight));
        var c = document.createElement("canvas");
        c.width = Math.max(2, Math.round(v.videoWidth * k)); c.height = Math.max(2, Math.round(v.videoHeight * k));
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        function enc(type, q) { return new Promise(function (ok2) { c.toBlob(function (b) { ok2(b); }, type, q); }); }
        enc("image/webp", 0.72).then(function (b) {
          if (b && b.type === "image/webp" && b.size <= POSTER_MAX_BYTES) return { blob: b, type: "image/webp" };
          return enc("image/jpeg", 0.72).then(function (j) {
            if (!j || j.size > POSTER_MAX_BYTES) throw new Error("The preview picture couldn't be made.");
            return { blob: j, type: "image/jpeg" };
          });
        }).then(function (pic) { log("poster", pic.type + ", " + pic.blob.size + " bytes"); end(null, pic); }, function (e) { end(e); });
      }
      whenMeta(v).then(function () {
        if (done) return;
        log("poster", "metadata");
        v.addEventListener("seeked", function f() { v.removeEventListener("seeked", f); if (!done) { log("poster", "seeked"); shoot(); } });
        v.currentTime = Math.min(0.1, (v.duration || 1) / 10);
        // a phone that does not seek a video it has not played: play it, muted, and take its first frame
        seekT = setTimeout(function () {
          if (done || shot) return;
          log("poster", "no seek in " + POSTER_SEEK_MS / 1000 + " s, playing");
          var p = v.play(); if (p && p.catch) p.catch(noop);
          stopFrames = onFrames(v, FPS_CAP, function () { stopFrames(); try { v.pause(); } catch (e) { /* paused */ } shoot(); });
        }, POSTER_SEEK_MS);
      });
    });
  }

  var api = { probe: probe, codecOf: codecOf, plan: plan, uploadType: uploadType, isHevc: isHevc, sizeFor: sizeFor, shrink: shrink, secondPass: secondPass, poster: poster, mp4: mp4,
    recorderType: recorderType, canWebCodecs: canWebCodecs, caps: caps, decodeSound: decodeSound, methods: { webcodecs: viaWebCodecs, recorder: viaRecorder },
    workVideo: workVideo, keeper: keeper, stsdCodec: stsdCodec,
    POSTER_EDGE: POSTER_EDGE, POSTER_MAX_BYTES: POSTER_MAX_BYTES, SECOND_TARGET_BYTES: SECOND_TARGET_BYTES, SECOND_FPS: SECOND_FPS,
    FIRST_FRAME_MS: FIRST_FRAME_MS, STALL_MS: STALL_MS, STALL_NOTE_MS: STALL_NOTE_MS, SOUND_MS: SOUND_MS, POSTER_MS: POSTER_MS, POSTER_SEEK_MS: POSTER_SEEK_MS, BIG_READ_BYTES: BIG_READ_BYTES };
  window.BFVideoShrink = api;
})();
