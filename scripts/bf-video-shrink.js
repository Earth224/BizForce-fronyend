/* ══════════════════════════════════════════════════════════════════════════
   bf-video-shrink.js — a video post's clip made smaller ON THE PHONE before it
   uploads (CB6, Nov 30 2026; the backend's lib/postVideos.js). Loaded by
   scripts/bf-composer.js the first time the composer is in video mode.

   WHY: BizForce's storage plan is small (1 GB of files, 5 GB of egress a
   month), so a clip is made small here, with the browser's own APIs: no paid
   service, no server-side transcoding.

   BFVideoShrink.probe(file)      the clip's length, width, height and type, read
                                  by a <video> element (a WebM a recorder wrote
                                  without a length is sought to its end first).
   BFVideoShrink.plan(info, L)    what to do with it (L = GET /api/posts/composer
                                  video: max_ms, max_bytes, short_edge, bitrate):
                                    too_long   over max_ms: refused here, a link
                                               is suggested (the owner's rule 4);
                                    as_is      MP4 or WebM, its short edge at most
                                               short_edge, about the bitrate or
                                               less, and under max_bytes;
                                    shrink     everything else.
   BFVideoShrink.shrink(file, info, L, onProgress)
                                  re-encodes to at most short_edge (720) on the
                                  short edge and about bitrate (1.2 Mbps), keeping
                                  the sound:
                                    WEBCODECS where VideoEncoder (H.264) and, for
                                    a clip with sound, AudioEncoder (AAC) are both
                                    there: the frames are drawn to a canvas at the
                                    new size as the clip plays, encoded, and
                                    written into an MP4 by mp4() below (moov
                                    before mdat, so it starts playing at once;
                                    mvhd carries the length the server reads);
                                    otherwise CANVAS PLUS MEDIARECORDER: the
                                    canvas's stream and the clip's sound recorded
                                    as MP4 where the browser can, else WebM.
                                  onProgress(share 0..1). Resolves { blob, type,
                                  width, height, duration_ms, path }.
   BFVideoShrink.secondPass(info, L, firstBytes)
                                  NAMED (Dec 1 2026, CB6B, the owner's decision 1):
                                  THE SECOND SHRINK PASS. The phone's encoder can
                                  write well over the bitrate it is asked for on
                                  busy footage, so a first pass may come out over
                                  max_bytes. Then the clip is made smaller once
                                  more, from the original file, before the member
                                  is told it is too big. Returns null when the
                                  first pass fits (no second pass), else
                                  { bitrate, short_edge, target_bytes, L }:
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
                                    L           the limits for shrink() with both.
                                  The composer shows "Making it smaller (second
                                  pass)"; only a second pass still over max_bytes
                                  is refused as too big.
   BFVideoShrink.poster(file)     the first frame, at most POSTER_EDGE on its long
                                  edge, WebP (JPEG where the browser cannot), under
                                  POSTER_MAX_BYTES.
   Nothing is kept on the device; every object URL is revoked.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined" || window.BFVideoShrink) return;

  var POSTER_EDGE = 480, POSTER_MAX_BYTES = 300 * 1024, KEY_EVERY_S = 2, FPS_CAP = 30;
  // NAMED (Dec 1 2026, CB6B): the second pass's aim, its lowest bitrate and size, and when it drops to the lower size
  var SECOND_TARGET_BYTES = 14 * 1048576, SECOND_MARGIN = 0.92, SECOND_MIN_BPS = 250000, SECOND_LOW_EDGE = 540, SECOND_DROP_OVER = 1.25, SECOND_DROP_BELOW = 0.8;

  function once(el, ev) { return new Promise(function (ok) { el.addEventListener(ev, function f() { el.removeEventListener(ev, f); ok(); }); }); }
  function videoOf(file) {
    var v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("playsinline", "");
    v.src = URL.createObjectURL(file);
    return v;
  }
  function drop(v) { try { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load(); } catch (e) { /* gone */ } }
  function typeOf(file) {
    var t = String(file && file.type || "").toLowerCase();
    if (t === "video/mp4" || t === "video/webm") return t;
    var n = String(file && file.name || "").toLowerCase();
    return /\.mp4$|\.m4v$/.test(n) ? "video/mp4" : /\.webm$/.test(n) ? "video/webm" : t || "video/unknown";
  }

  /* ── reading the clip ── */
  function probe(file) {
    var v = videoOf(file);
    return new Promise(function (ok, bad) {
      var t = setTimeout(function () { drop(v); bad(new Error("This video couldn't be read on this phone.")); }, 20000);
      v.addEventListener("error", function () { clearTimeout(t); drop(v); bad(new Error("This file isn't a video this phone can open.")); });
      v.addEventListener("loadedmetadata", function () {
        function done() { clearTimeout(t); var out = { duration_ms: Math.round(v.duration * 1000), width: v.videoWidth, height: v.videoHeight, type: typeOf(file), bytes: file.size }; drop(v); ok(out); }
        if (isFinite(v.duration) && v.duration > 0) return done();
        // a recorder's WebM often has no length in its header: seek far past the end, and the browser finds it
        v.addEventListener("durationchange", function f() { if (isFinite(v.duration) && v.duration > 0) { v.removeEventListener("durationchange", f); done(); } });
        v.currentTime = 1e101;
      });
    });
  }

  function plan(info, L) {
    if (!info || !(info.duration_ms > 0)) return { action: "unknown" };
    if (info.duration_ms > L.max_ms) return { action: "too_long" };
    var short = Math.min(info.width, info.height);
    var bps = info.bytes * 8 / (info.duration_ms / 1000);
    var okType = L.types.indexOf(info.type) !== -1;
    if (okType && short <= L.short_edge && bps <= L.bitrate * 1.35 && info.bytes <= L.max_bytes) return { action: "as_is" };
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
    return { bitrate: bitrate, short_edge: edge, target_bytes: SECOND_TARGET_BYTES, L: Object.assign({}, L, { bitrate: bitrate, short_edge: edge }) };
  }
  /* What this browser can do: "webcodecs", "mediarecorder", or null (nothing: the clip can only go as it is). */
  function canWebCodecs(size, L, withAudio) {
    if (typeof window.VideoEncoder !== "function" || typeof window.VideoFrame !== "function") return Promise.resolve(false);
    var vc = { codec: "avc1.42001f", width: size.w, height: size.h, bitrate: L.bitrate, framerate: FPS_CAP, avc: { format: "avc" } };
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
  function decodeSound(file) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve(null);
    return file.arrayBuffer().then(function (buf) {
      var ctx = new AC({ sampleRate: 48000 });
      return new Promise(function (ok) {
        ctx.decodeAudioData(buf, function (ab) { ctx.close(); ok(ab); }, function () { ctx.close(); ok(null); });
      });
    }).catch(function () { return null; });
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
  function shrinkWebCodecs(file, info, L, size, sound, onProgress) {
    return new Promise(function (ok, bad) {
      var v = videoOf(file), canvas = document.createElement("canvas"), g;
      canvas.width = size.w; canvas.height = size.h; g = canvas.getContext("2d");
      var vt = { kind: "video", timescale: 1000000, deltas: [], sizes: [], sync: [], data: [], width: size.w, height: size.h, avcC: null }, stamps = [];
      var failed = null, frames = 0, lastKey = -1e9, lastTs = -1;
      var venc = new VideoEncoder({
        output: function (chunk, meta) {
          if (meta && meta.decoderConfig && meta.decoderConfig.description && !vt.avcC) vt.avcC = new Uint8Array(meta.decoderConfig.description);
          var b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
          vt.data.push(b); vt.sizes.push(b.length); stamps.push(chunk.timestamp);
          if (chunk.type === "key") vt.sync.push(vt.sizes.length);
        },
        error: function (e) { failed = e; }
      });
      var vc = { codec: size.w * size.h > 921600 ? "avc1.640028" : "avc1.42001f", width: size.w, height: size.h, bitrate: L.bitrate, framerate: FPS_CAP, avc: { format: "avc" }, latencyMode: "quality" };
      venc.configure(vc);
      var at = null;
      function grab(now, meta) {
        if (failed) return;
        var ts = Math.round((meta ? meta.mediaTime : v.currentTime) * 1e6);
        if (ts > lastTs + 1000000 / FPS_CAP - 2000) {
          g.drawImage(v, 0, 0, size.w, size.h);
          var f = new VideoFrame(canvas, { timestamp: ts });
          var key = ts - lastKey >= KEY_EVERY_S * 1e6;
          if (key) lastKey = ts;
          venc.encode(f, { keyFrame: key });
          f.close(); frames++; lastTs = ts;
          if (onProgress) onProgress(Math.min(0.99, ts / 1000 / info.duration_ms));
        }
        if (!v.ended) at = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(grab) : setTimeout(grab, 1000 / FPS_CAP);
      }
      v.addEventListener("error", function () { failed = new Error("The video couldn't be played to make it smaller."); });
      v.addEventListener("ended", function () {
        if (failed) { drop(v); bad(failed); return; }
        venc.flush().then(function () {
          venc.close(); drop(v);
          if (!vt.sizes.length || !vt.avcC) throw new Error("The encoder gave no frames.");
          // each frame lasts until the next; the last one, one frame's time
          for (var i = 0; i < stamps.length; i++) vt.deltas.push(Math.max(1, (i + 1 < stamps.length ? stamps[i + 1] : stamps[i] + Math.round(1e6 / FPS_CAP)) - stamps[i]));
          return encodeSound(sound, L);
        }).then(function (at2) {
          var tracks = [vt].concat(at2 ? [at2] : []);
          var dur = Math.min(info.duration_ms, Math.round(vt.deltas.reduce(function (a, b) { return a + b; }, 0) / 1000));
          var bytes = mp4(tracks, dur);
          ok({ blob: new Blob([bytes], { type: "video/mp4" }), type: "video/mp4", width: size.w, height: size.h, duration_ms: dur, path: "webcodecs" });
        }).catch(function (e) { drop(v); bad(e); });
      });
      once(v, "loadeddata").then(function () {
        v.playbackRate = 1;
        return v.play();
      }).then(function () { at = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(grab) : setTimeout(grab, 0); })
        .catch(function (e) { drop(v); bad(e); });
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

  /* ── CANVAS PLUS MEDIARECORDER ── */
  function shrinkRecorder(file, info, L, size, onProgress) {
    var type = recorderType();
    if (!type) return Promise.reject(new Error("no_recorder"));
    return new Promise(function (ok, bad) {
      var v = videoOf(file), canvas = document.createElement("canvas"), g, chunks = [], stopAt = null;
      canvas.width = size.w; canvas.height = size.h; g = canvas.getContext("2d");
      v.muted = false; v.volume = 0;   // the sound is captured from the element; the speaker gets none of it
      var stream = canvas.captureStream(FPS_CAP);
      var AC = window.AudioContext || window.webkitAudioContext, actx = null;
      try {
        if (AC) {
          actx = new AC();
          var src = actx.createMediaElementSource(v), dest = actx.createMediaStreamDestination();
          v.volume = 1; src.connect(dest);   // to the recorder only, never to the speaker
          dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
        }
      } catch (e) { /* no sound captured: the clip goes without it */ }
      var rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: L.bitrate, audioBitsPerSecond: L.audio_bitrate || 96000 });
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        drop(v); if (actx) actx.close();
        var mime = type.split(";")[0];
        ok({ blob: new Blob(chunks, { type: mime }), type: mime, width: size.w, height: size.h, duration_ms: info.duration_ms, path: "mediarecorder" });
      };
      function draw() {
        g.drawImage(v, 0, 0, size.w, size.h);
        if (onProgress && info.duration_ms) onProgress(Math.min(0.99, v.currentTime * 1000 / info.duration_ms));
        if (!v.ended) stopAt = requestAnimationFrame(draw);
      }
      v.addEventListener("ended", function () { cancelAnimationFrame(stopAt); setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 120); });
      v.addEventListener("error", function () { drop(v); bad(new Error("The video couldn't be played to make it smaller.")); });
      once(v, "loadeddata").then(function () { rec.start(1000); return v.play(); }).then(draw).catch(function (e) { drop(v); bad(e); });
    });
  }

  function shrink(file, info, L, onProgress) {
    var size = sizeFor(info, L);
    return decodeSound(file).then(function (sound) {
      return canWebCodecs(size, L, !!sound).then(function (wc) {
        if (wc) return shrinkWebCodecs(file, info, L, size, sound, onProgress).catch(function () { return shrinkRecorder(file, info, L, size, onProgress); });
        return shrinkRecorder(file, info, L, size, onProgress);
      });
    });
  }

  /* ── the poster: the first frame ── */
  function poster(file) {
    var v = videoOf(file);
    return once(v, "loadeddata").then(function () {
      v.currentTime = Math.min(0.1, (v.duration || 1) / 10);
      return once(v, "seeked");
    }).then(function () {
      var k = Math.min(1, POSTER_EDGE / Math.max(v.videoWidth, v.videoHeight));
      var c = document.createElement("canvas");
      c.width = Math.max(2, Math.round(v.videoWidth * k)); c.height = Math.max(2, Math.round(v.videoHeight * k));
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      drop(v);
      function enc(type, q) { return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, type, q); }); }
      return enc("image/webp", 0.72).then(function (b) {
        if (b && b.type === "image/webp" && b.size <= POSTER_MAX_BYTES) return { blob: b, type: "image/webp" };
        return enc("image/jpeg", 0.72).then(function (j) {
          if (!j || j.size > POSTER_MAX_BYTES) throw new Error("The preview picture couldn't be made.");
          return { blob: j, type: "image/jpeg" };
        });
      });
    }, function (e) { drop(v); throw e; });
  }

  window.BFVideoShrink = { probe: probe, plan: plan, sizeFor: sizeFor, shrink: shrink, secondPass: secondPass, poster: poster, mp4: mp4, recorderType: recorderType,
    canWebCodecs: canWebCodecs, POSTER_EDGE: POSTER_EDGE, POSTER_MAX_BYTES: POSTER_MAX_BYTES, SECOND_TARGET_BYTES: SECOND_TARGET_BYTES };
})();
