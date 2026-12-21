/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-crop.js — PID 2026-12-20: ONE SHARED CROPPER for the profile photo (circle or rounded square), the banner (its
   real on-screen shape) and the BizForce ID photo (3:4). BEFORE: a chosen picture was uploaded as it was, uncropped.

   BFCrop.open({ src, shape: "circle" | "rounded" | "rect", aspect: width / height, title, onUse(result), onCancel() })
     src     an object URL or https URL of the ORIGINAL picture (Adjust re-opens the cropper on the original, never on a
             cropped copy)
     result  { blob (JPEG), width, height, state: { zoom, x, y, rot } }
   A dark stage with the cut-out in the middle and everything outside it dimmed; drag to move, the slider (or the wheel, or
   two fingers) zooms 1x to 3x, Rotate 90, Reset, Cancel and Use. The picture always covers the cut-out: it can never be
   moved or zoomed to show empty space. Escape is Cancel.

   BFCrop.compress(fileOrBlob) -> Promise<Blob>: the same JPEG rule for the kept original (quality 0.85, longest side at
   most 1600 px), so an original is never stored larger than it needs to be.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var QUALITY = 0.85, MAX_SIDE = 1600, ZOOM_MIN = 1, ZOOM_MAX = 3;
  var doc = document, root = null, st = null;

  function css() {
    if (doc.getElementById("bfcrop-css")) return;
    var s = doc.createElement("style");
    s.id = "bfcrop-css";
    s.textContent = [
      "#bfcrop{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#05070f;color:#e6eaf5;font:500 15px/1.3 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;touch-action:none}",
      "#bfcrop[hidden]{display:none}",
      "#bfcrop .bfc-bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;height:56px;padding:calc(env(safe-area-inset-top,0px)) 12px 0;box-sizing:content-box}",
      "#bfcrop .bfc-bar h2{margin:0;font:700 16px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      "#bfcrop button{font-family:inherit;cursor:pointer}",
      "#bfcrop .bfc-ghost{min-width:72px;height:40px;padding:0 14px;border-radius:20px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#e6eaf5;font-weight:600}",
      "#bfcrop .bfc-use{min-width:72px;height:40px;padding:0 18px;border-radius:20px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font-weight:800}",
      "#bfcrop .bfc-stage{position:relative;flex:1;min-height:0;overflow:hidden;background:#0b0e1a}",
      "#bfcrop .bfc-img{position:absolute;left:0;top:0;transform-origin:0 0;user-select:none;-webkit-user-drag:none;pointer-events:none;max-width:none}",
      "#bfcrop .bfc-frame{position:absolute;box-shadow:0 0 0 200vmax rgba(5,7,15,.68);outline:2px solid rgba(255,255,255,.9);pointer-events:none}",
      "#bfcrop .bfc-frame.is-circle{border-radius:50%}",
      "#bfcrop .bfc-frame.is-rounded{border-radius:22%}",
      "#bfcrop .bfc-frame.is-rect{border-radius:6px}",
      "#bfcrop .bfc-tools{flex:none;display:flex;align-items:center;gap:12px;padding:14px 16px calc(14px + env(safe-area-inset-bottom,0px))}",
      "#bfcrop .bfc-tools input[type=range]{flex:1;min-width:0;accent-color:#22D3EE;height:32px}",
      "#bfcrop .bfc-tool{flex:none;height:40px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#121a36;color:#e6eaf5;font-weight:600}",
      "#bfcrop .bfc-zl{font-size:13px;color:#a9b3cc;min-width:34px;text-align:right}"
    ].join("");
    doc.head.appendChild(s);
  }

  /* The picture's size after rotation, and the smallest scale that still covers the frame. */
  function rotatedSize() { return st.rot % 180 === 0 ? { w: st.img.naturalWidth, h: st.img.naturalHeight } : { w: st.img.naturalHeight, h: st.img.naturalWidth }; }
  function baseScale() { var r = rotatedSize(); return Math.max(st.fw / r.w, st.fh / r.h); }
  function scale() { return baseScale() * st.zoom; }
  /* Keep the picture over the whole frame: x, y are the offset of the rotated picture's top-left from the frame's. */
  function clampPos() {
    var r = rotatedSize(), s = scale(), w = r.w * s, h = r.h * s;
    st.x = Math.min(0, Math.max(st.fw - w, st.x));
    st.y = Math.min(0, Math.max(st.fh - h, st.y));
  }
  function layout() {
    var stage = root.querySelector(".bfc-stage");
    var sw = stage.clientWidth, sh = stage.clientHeight, pad = 24;
    var maxW = sw - pad * 2, maxH = sh - pad * 2;
    var fw = maxW, fh = fw / st.aspect;
    if (fh > maxH) { fh = maxH; fw = fh * st.aspect; }
    var keep = st.fw ? { cx: (st.fw / 2 - st.x) / scale(), cy: (st.fh / 2 - st.y) / scale() } : null;
    st.fw = Math.max(40, Math.round(fw)); st.fh = Math.max(40, Math.round(fh));
    st.fx = Math.round((sw - st.fw) / 2); st.fy = Math.round((sh - st.fh) / 2);
    var fr = root.querySelector(".bfc-frame");
    fr.style.left = st.fx + "px"; fr.style.top = st.fy + "px"; fr.style.width = st.fw + "px"; fr.style.height = st.fh + "px";
    if (keep) { st.x = st.fw / 2 - keep.cx * scale(); st.y = st.fh / 2 - keep.cy * scale(); }
    else center();
    draw();
  }
  function center() { var r = rotatedSize(), s = scale(); st.x = (st.fw - r.w * s) / 2; st.y = (st.fh - r.h * s) / 2; }
  /* Draw: the <img> is placed so that its rotated box sits at (fx + x, fy + y) at scale s. */
  function draw() {
    clampPos();
    var s = scale(), W = st.img.naturalWidth, H = st.img.naturalHeight, tx = st.fx + st.x, ty = st.fy + st.y, t;
    if (st.rot === 0) t = "translate(" + tx + "px," + ty + "px) scale(" + s + ")";
    else if (st.rot === 90) t = "translate(" + (tx + H * s) + "px," + ty + "px) rotate(90deg) scale(" + s + ")";
    else if (st.rot === 180) t = "translate(" + (tx + W * s) + "px," + (ty + H * s) + "px) rotate(180deg) scale(" + s + ")";
    else t = "translate(" + tx + "px," + (ty + W * s) + "px) rotate(270deg) scale(" + s + ")";
    st.el.style.transform = t;
    var z = root.querySelector(".bfc-zoom"); if (z && Number(z.value) !== st.zoom) z.value = String(st.zoom);
    var zl = root.querySelector(".bfc-zl"); if (zl) zl.textContent = st.zoom.toFixed(1) + "x";
  }
  function setZoom(z, ax, ay) {
    z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    ax = ax === undefined ? st.fw / 2 : ax; ay = ay === undefined ? st.fh / 2 : ay;
    var before = scale(), px = (ax - st.x) / before, py = (ay - st.y) / before;
    st.zoom = z;
    var after = scale();
    st.x = ax - px * after; st.y = ay - py * after;
    draw();
  }

  /* The crop, drawn into a canvas at most MAX_SIDE on its longest side (and never larger than the source allows). */
  function render() {
    var s = scale();
    var outW = st.fw / s, outH = st.fh / s;   // the frame in rotated-source pixels
    var k = Math.min(1, MAX_SIDE / Math.max(outW, outH));
    var cw = Math.max(1, Math.round(outW * k)), ch = Math.max(1, Math.round(outH * k));
    var c = doc.createElement("canvas"); c.width = cw; c.height = ch;
    var g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, cw, ch);
    var f = k / 1;   // canvas px per rotated-source px
    g.save();
    g.translate(-(-st.x / s) * f, -(-st.y / s) * f);
    var W = st.img.naturalWidth, H = st.img.naturalHeight;
    if (st.rot === 90) { g.translate(H * f, 0); g.rotate(Math.PI / 2); }
    else if (st.rot === 180) { g.translate(W * f, H * f); g.rotate(Math.PI); }
    else if (st.rot === 270) { g.translate(0, W * f); g.rotate(-Math.PI / 2); }
    g.drawImage(st.img, 0, 0, W * f, H * f);
    g.restore();
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { if (b) resolve({ blob: b, width: cw, height: ch }); else reject(new Error("The picture could not be made.")); }, "image/jpeg", QUALITY);
    });
  }

  function close() {
    if (!root) return;
    root.hidden = true;
    doc.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    if (st && st.restoreFocus && st.restoreFocus.focus) { try { st.restoreFocus.focus(); } catch (e) { /* gone */ } }
    st = null;
  }
  function onKey(e) { if (e.key === "Escape" && st) { e.preventDefault(); e.stopPropagation(); var c = st.onCancel; close(); if (c) c(); } }
  function onResize() { if (st) layout(); }

  function build() {
    css();
    root = doc.createElement("div");
    root.id = "bfcrop"; root.hidden = true;
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "bfcrop-title");
    root.innerHTML = '<div class="bfc-bar"><button type="button" class="bfc-ghost" data-bfc="cancel">Cancel</button><h2 id="bfcrop-title">Adjust</h2>' +
      '<button type="button" class="bfc-use" data-bfc="use">Use</button></div>' +
      '<div class="bfc-stage"><img class="bfc-img" alt=""><div class="bfc-frame"></div></div>' +
      '<div class="bfc-tools"><button type="button" class="bfc-tool" data-bfc="rotate" aria-label="Rotate 90 degrees">Rotate 90</button>' +
      '<input class="bfc-zoom" type="range" min="1" max="3" step="0.01" value="1" aria-label="Zoom"><span class="bfc-zl">1.0x</span>' +
      '<button type="button" class="bfc-tool" data-bfc="reset">Reset</button></div>';
    doc.body.appendChild(root);
    var stage = root.querySelector(".bfc-stage"), pts = {}, pinch = null;
    stage.addEventListener("pointerdown", function (e) {
      if (!st) return;
      stage.setPointerCapture(e.pointerId);
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 2) {
        var a = pts[ids[0]], b = pts[ids[1]];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: st.zoom };
      }
    });
    stage.addEventListener("pointermove", function (e) {
      if (!st || !pts[e.pointerId]) return;
      var p = pts[e.pointerId], dx = e.clientX - p.x, dy = e.clientY - p.y;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 2 && pinch) {
        var a = pts[ids[0]], b = pts[ids[1]], r = stage.getBoundingClientRect();
        setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / (pinch.d || 1), (a.x + b.x) / 2 - r.left - st.fx, (a.y + b.y) / 2 - r.top - st.fy);
      } else if (ids.length === 1) { st.x += dx; st.y += dy; draw(); }
    });
    function up(e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) pinch = null; }
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", function (e) {
      if (!st) return; e.preventDefault();
      var r = stage.getBoundingClientRect();
      setZoom(st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left - st.fx, e.clientY - r.top - st.fy);
    }, { passive: false });
    root.querySelector(".bfc-zoom").addEventListener("input", function (e) { if (st) setZoom(Number(e.target.value)); });
    root.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-bfc]") : null;
      if (!b || !st) return;
      var what = b.getAttribute("data-bfc");
      if (what === "cancel") { var c = st.onCancel; close(); if (c) c(); }
      else if (what === "rotate") { st.rot = (st.rot + 90) % 360; st.zoom = 1; center(); draw(); }
      else if (what === "reset") { st.rot = 0; st.zoom = 1; center(); draw(); }
      else if (what === "use") {
        b.disabled = true;
        var cb = st.onUse, state = { zoom: st.zoom, x: st.x, y: st.y, rot: st.rot };
        render().then(function (out) { b.disabled = false; close(); out.state = state; if (cb) cb(out); },
          function () { b.disabled = false; });
      }
    });
  }

  function open(o) {
    o = o || {};
    if (!root) build();
    var img = root.querySelector(".bfc-img");
    st = { aspect: o.aspect > 0 ? o.aspect : 1, zoom: 1, x: 0, y: 0, rot: 0, fw: 0, fh: 0, fx: 0, fy: 0, el: img, img: null,
      onUse: o.onUse, onCancel: o.onCancel, restoreFocus: doc.activeElement };
    var fr = root.querySelector(".bfc-frame");
    fr.className = "bfc-frame is-" + (o.shape === "circle" ? "circle" : o.shape === "rounded" ? "rounded" : "rect");
    root.querySelector("#bfcrop-title").textContent = o.title || "Adjust";
    var probe = new Image();
    probe.crossOrigin = "anonymous";
    probe.onload = function () {
      if (!st) return;
      st.img = probe;
      img.src = probe.src;
      root.hidden = false;
      doc.addEventListener("keydown", onKey, true);
      window.addEventListener("resize", onResize);
      layout();
      var u = root.querySelector("[data-bfc=use]"); if (u) u.focus();
    };
    probe.onerror = function () { var c = st && st.onCancel; st = null; if (c) c(new Error("The picture could not be opened.")); };
    probe.src = o.src;
  }

  /* The kept original: the same JPEG rule, uncropped. */
  function compress(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight));
        var c = doc.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        var g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error("The picture could not be made.")); }, "image/jpeg", QUALITY);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file is not a picture this browser can open.")); };
      im.src = url;
    });
  }

  /* upload(blob, folder, name) -> Promise<publicUrl>: the existing three steps, exactly as profile.html's uploadToStorage
     (POST /api/bfp/upload-url with the size, PUT to the signed URL, POST /api/bfp/upload-check), to the existing folders. */
  function upload(blob, folder, name) {
    var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
    var tok = ""; try { tok = localStorage.getItem("bf_token") || ""; } catch (e) { /* none */ }
    function call(path, body) {
      return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw new Error(b.error || "The picture could not be uploaded."); return b; }); });
    }
    var file = String(name || "photo").replace(/\.[a-z0-9]+$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 40) + ".jpg";
    return call("/api/bfp/upload-url", { folder: folder, filename: file, contentType: "image/jpeg", size: blob.size }).then(function (d) {
      return fetch(d.signedUrl, { method: "PUT", headers: { "Content-Type": "image/jpeg", "x-upsert": "true" }, body: blob }).then(function (up) {
        if (!up.ok) throw new Error("The picture could not be uploaded.");
        return call("/api/bfp/upload-check", { path: d.path }).then(function () { return d.publicUrl; });
      });
    });
  }

  window.BFCrop = { open: open, close: close, compress: compress, upload: upload, QUALITY: QUALITY, MAX_SIDE: MAX_SIDE, ZOOM_MIN: ZOOM_MIN, ZOOM_MAX: ZOOM_MAX,
    _state: function () { return st ? { zoom: st.zoom, x: st.x, y: st.y, rot: st.rot, fw: st.fw, fh: st.fh, scale: st.img ? scale() : 0, w: st.img ? rotatedSize().w : 0, h: st.img ? rotatedSize().h : 0 } : null } };
})();
