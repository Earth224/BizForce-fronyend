/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-ghost.js — PIDB 2026-12-20: THE GHOST PHOTO ON THE BIZFORCE ID, THE PERSON ONLY. BEFORE: the ID photo itself,
   a grey square at 22% in the card's bottom right corner.

   BFGhost.make(source)    source: a Blob, an <img>/<canvas>, or an https address. Finds the person with Google MediaPipe
                           Tasks Vision's image segmenter (the selfie segmenter model), in the browser, and answers
                           Promise<{ blob (PNG), kind: "person" | "oval", w, h }>: the person cut out on a transparent
                           background, at most 600 px tall, trimmed, with a clear 2 px edge all round. When segmentation
                           fails or finds no person, the photo with a soft oval fade ("oval"). Never a square.
   BFGhost.upload(blob)    the PNG stored beside the ID photo (the member's avatars folder, the ID photo's own three steps).
   BFGhost.ensure(photo)   make and upload for one photo address: Promise<{ url, kind }>.

   Everything is served by BizForce: scripts/vendor/mediapipe-tasks-vision-1.5.0/ holds vision_bundle.js, the WASM files and
   selfie_segmenter.tflite (MediaPipe, Apache License 2.0; LICENSE and NOTICE beside them). Nothing is fetched from any other
   host. The 13.8 MB WASM loads only here, only when a cut-out is needed, and is never precached by the service worker.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var BASE = "/scripts/vendor/mediapipe-tasks-vision-1.5.0/";
  var MAX_H = 600, PAD = 2, MIN_PERSON = 0.03;
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var segP = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); }; s.onerror = function () { reject(new Error("The person finder could not load.")); };
      document.head.appendChild(s);
    });
  }
  function segmenter() {
    if (window.BFGhost && window.BFGhost._failLoad) return Promise.reject(new Error("load refused (check)"));
    if (!segP) {
      segP = (window.Vision ? Promise.resolve() : loadScript(BASE + "vision_bundle.js")).then(function () {
        var V = window.Vision;
        if (!V || !V.ImageSegmenter) throw new Error("The person finder could not start.");
        return V.ImageSegmenter.createFromOptions(
          { wasmLoaderPath: BASE + "wasm/vision_wasm_internal.js", wasmBinaryPath: BASE + "wasm/vision_wasm_internal.wasm" },
          { baseOptions: { modelAssetPath: BASE + "selfie_segmenter.tflite", delegate: "CPU" }, runningMode: "IMAGE", outputCategoryMask: false, outputConfidenceMasks: true });
      });
      segP.catch(function () { segP = null; });
    }
    return segP;
  }
  function toImage(source) {
    if (source && (source.tagName === "CANVAS" || (source.tagName === "IMG" && source.complete))) return Promise.resolve(source);
    return new Promise(function (resolve, reject) {
      var im = new Image(), url = null;
      im.crossOrigin = "anonymous";
      im.onload = function () { resolve(im); };
      im.onerror = function () { if (url) URL.revokeObjectURL(url); reject(new Error("The photo could not be opened.")); };
      if (typeof Blob !== "undefined" && source instanceof Blob) { url = URL.createObjectURL(source); im.src = url; }
      else im.src = String(source);
    });
  }
  /* The photo drawn at most 600 px tall. */
  function scaled(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, MAX_H / h);
    var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  /* The pure part: rgba (the scaled photo) and conf (the person's confidence, one per pixel) -> { rgba, w, h } trimmed to the
     person with a clear PAD-pixel edge, or null when there is (almost) no person. */
  function cutout(rgba, conf, w, h) {
    var n = w * h, person = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, alpha = new Uint8ClampedArray(n);
    for (var i = 0; i < n; i++) {
      if (conf[i] > 0.5) person++;
      var a = Math.round(smooth(0.35, 0.65, conf[i]) * 255);
      alpha[i] = a;
      if (a > 8) { var x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (person < n * MIN_PERSON || x1 < 0) return null;
    var ow = x1 - x0 + 1 + PAD * 2, oh = y1 - y0 + 1 + PAD * 2, out = new Uint8ClampedArray(ow * oh * 4);
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
      var s = yy * w + xx, d = ((yy - y0 + PAD) * ow + (xx - x0 + PAD)) * 4;
      out[d] = rgba[s * 4]; out[d + 1] = rgba[s * 4 + 1]; out[d + 2] = rgba[s * 4 + 2]; out[d + 3] = alpha[s];
    }
    return { rgba: out, w: ow, h: oh };
  }
  /* The fallback: the photo with a soft oval fade, transparent at every edge. */
  function oval(rgba, w, h) {
    var out = new Uint8ClampedArray(rgba.length), cx = (w - 1) / 2, cy = (h - 1) / 2, rx = w / 2, ry = h / 2;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, dx = (x - cx) / rx, dy = (y - cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
      out[i] = rgba[i]; out[i + 1] = rgba[i + 1]; out[i + 2] = rgba[i + 2];
      out[i + 3] = x < PAD || y < PAD || x >= w - PAD || y >= h - PAD ? 0 : Math.round((1 - smooth(0.55, 0.97, d)) * 255);
    }
    return { rgba: out, w: w, h: h };
  }
  function toPng(pic) {
    var c = document.createElement("canvas"); c.width = pic.w; c.height = pic.h;
    var ctx = c.getContext("2d"), id = ctx.createImageData(pic.w, pic.h);
    id.data.set(pic.rgba); ctx.putImageData(id, 0, 0);
    return new Promise(function (resolve, reject) { c.toBlob(function (b) { if (b) resolve(b); else reject(new Error("The picture could not be made.")); }, "image/png"); });
  }
  function make(source) {
    return toImage(source).then(function (img) {
      var c = scaled(img), w = c.width, h = c.height, rgba = c.getContext("2d").getImageData(0, 0, w, h).data;
      return segmenter().then(function (seg) {
        var res = seg.segment(c), masks = res && res.confidenceMasks, m = masks && masks[masks.length - 1];
        if (!m) throw new Error("no mask");
        var conf = m.getAsFloat32Array(), pic = conf.length === w * h ? cutout(rgba, conf, w, h) : null;
        try { (masks || []).forEach(function (x) { x.close(); }); } catch (e) { /* closed */ }
        if (!pic) throw new Error("no person");
        return { pic: pic, kind: "person" };
      }).catch(function () { return { pic: oval(rgba, w, h), kind: "oval" }; });
    }).then(function (r) { return toPng(r.pic).then(function (blob) { return { blob: blob, kind: r.kind, w: r.pic.w, h: r.pic.h }; }); });
  }
  function upload(blob) {
    var tok = ""; try { tok = localStorage.getItem("bf_token") || ""; } catch (e) { /* none */ }
    function call(path, body) {
      return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw new Error(b.error || "The picture could not be uploaded."); return b; }); });
    }
    return call("/api/bfp/upload-url", { folder: "avatars", filename: "id-ghost.png", contentType: "image/png", size: blob.size }).then(function (d) {
      return fetch(d.signedUrl, { method: "PUT", headers: { "Content-Type": "image/png", "x-upsert": "true" }, body: blob }).then(function (up) {
        if (!up.ok) throw new Error("The picture could not be uploaded.");
        return call("/api/bfp/upload-check", { path: d.path }).then(function () { return d.publicUrl; });
      });
    });
  }
  var busy = {};
  function ensure(photo) {
    if (!busy[photo]) busy[photo] = make(photo).then(function (r) { return upload(r.blob).then(function (url) { return { url: url, kind: r.kind }; }); });
    return busy[photo];
  }
  window.BFGhost = { make: make, upload: upload, ensure: ensure, _cutout: cutout, _oval: oval, _segmenter: segmenter, MAX_H: MAX_H, PAD: PAD };
})();
