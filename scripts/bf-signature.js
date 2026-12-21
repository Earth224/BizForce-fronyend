/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-signature.js — PIDB 2026-12-20: THE SIGNATURE SECTION OF "MY BIZFORCE ID" (bizforce-id.html). BEFORE: a grid of
   31 Google fonts.

   BFSig.fontPicker(host, o)  the "Signature fonts" dropdown: the closed box shows the signature in the current font, the font's
                              name in small grey and a chevron; it opens a list about 340 px tall of the 24 fonts in two groups
                              (SIGNATURE, SCRIPT) under sticky headings, each option the member's signature in that font with
                              its name on the right, the selected one highlighted and scrolled into view. A saved font that is
                              not one of the 24 stays at the top, selected, until another is picked. The whole set loads the
                              first time the list opens. o: { value, text(), onPick(id) } -> { set(id), refresh(), open(), close() }
   BFSig.pad(host, o)         "Draw yours": live pointer strokes only (no paste, no drop); each stroke a FILLED outline of
                              varying width: Chaikin smoothing (2 passes), the width from the speed (about 1.6 to 7 units,
                              faster is thinner, smoothed from point to point), scaled by the pen's pressure, round ends.
                              Undo, Clear, Use signature. o: { onUse({ paths, w, h }) }
   BFSig.upload(host, o)      "Upload yours": a photo of the signature on white paper; the tick is required; in the browser
                              the picture is scaled to at most 1200 px wide, the paper made transparent
                              (alpha = clamp((195 - luminance) / 110)), trimmed to the ink and traced to paths with
                              imagetracerjs 1.2.6 (scripts/vendor/imagetracer_v1.2.6.js, The Unlicense), 2 colours, keeping
                              only the ink. If tracing fails, the cleaned transparent PNG is sent instead.
                              o: { onUse({ paths, w, h } | { png }) }
   The pure parts (outline, normalise, toPaths, alphaOf, traceToPaths) are exported for scripts/checkSignatureUi.js.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var MIN_W = 1.6, MAX_W = 7;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function r1(n) { return Math.round(n * 10) / 10; }
  function css() {
    if (document.getElementById("bfsig-css")) return;
    var s = document.createElement("style"); s.id = "bfsig-css";
    s.textContent = [
      ".bfs-dd{position:relative}",
      ".bfs-dd-box{display:flex;align-items:center;gap:10px;width:100%;min-height:58px;padding:6px 12px;border-radius:12px;border:1.5px solid rgba(255,255,255,.12);background:#0d1230;color:#e6eaf5;cursor:pointer;text-align:left}",
      ".bfs-dd-box b{flex:1;min-width:0;font-size:26px;font-weight:400;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".bfs-dd-box small,.bfs-opt small{flex:none;font:600 11px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;color:#7f8bb0;letter-spacing:.04em}",
      ".bfs-dd-box svg{flex:none;color:#a9b3cc;transition:transform .15s}",
      ".bfs-dd.is-open .bfs-dd-box svg{transform:rotate(180deg)}",
      ".bfs-list{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:30;max-height:340px;overflow-y:auto;overscroll-behavior:contain;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:#0b1029;box-shadow:0 18px 40px rgba(0,0,0,.55);padding:0 0 6px}",
      ".bfs-list[hidden]{display:none}",
      ".bfs-group{position:sticky;top:0;z-index:1;margin:0;padding:10px 12px 6px;background:#0b1029;font:800 10.5px/1 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;letter-spacing:.2em;color:#22D3EE}",
      ".bfs-opt{display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:4px 12px;border:0;border-radius:10px;background:transparent;color:#e6eaf5;cursor:pointer;text-align:left}",
      ".bfs-opt b{flex:1;min-width:0;font-size:24px;font-weight:400;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".bfs-opt:hover,.bfs-opt:focus-visible{background:rgba(255,255,255,.05);outline:none}",
      ".bfs-opt[aria-selected=\"true\"]{background:rgba(34,211,238,.12);box-shadow:inset 0 0 0 1.5px #22D3EE}",
      ".bfs-pad{position:relative;height:150px;border-radius:14px;border:1.5px dashed rgba(255,255,255,.28);background:#070b18;touch-action:none;overflow:hidden;cursor:crosshair;-webkit-user-select:none;user-select:none}",
      ".bfs-pad svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}",
      ".bfs-line{position:absolute;left:8%;right:8%;bottom:34px;height:1px;background:rgba(230,234,245,.16);pointer-events:none}",
      ".bfs-hint{position:absolute;left:0;right:0;bottom:12px;margin:0;text-align:center;font-size:12.5px;color:rgba(230,234,245,.36);pointer-events:none}",
      ".bfs-pad.has-ink .bfs-hint{display:none}",
      ".bfs-row{display:flex;gap:8px;margin-top:10px}",
      ".bfs-btn{flex:1;height:42px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1a2244;color:#e6eaf5;font:600 14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
      ".bfs-btn:disabled{opacity:.45;cursor:default}",
      ".bfs-use{border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font-weight:800}",
      ".bfs-note{margin:10px 0 0;font-size:13px;line-height:1.45;color:#8f9abb}",
      ".bfs-msg{margin:8px 0 0;font-size:13px;min-height:18px;color:#a9b3cc}.bfs-msg.err{color:#FF8FA3}",
      ".bfs-drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:130px;padding:14px;border-radius:14px;border:1.5px dashed rgba(255,255,255,.28);background:#070b18;color:#cfd6e8;text-align:center;cursor:pointer}",
      ".bfs-drop.is-over{border-color:#22D3EE;background:rgba(34,211,238,.06)}",
      ".bfs-drop[aria-disabled=\"true\"]{opacity:.5;cursor:not-allowed}",
      ".bfs-tick{display:flex;align-items:flex-start;gap:10px;margin-top:12px;font-size:14px;line-height:1.4;cursor:pointer}",
      ".bfs-tick input{flex:none;width:20px;height:20px;margin:1px 0 0;accent-color:#22D3EE}",
      ".bfs-preview{display:block;max-width:100%;max-height:90px;margin:10px auto 0}"
    ].join("");
    document.head.appendChild(s);
  }
  var CHEV = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  /* ── the font dropdown ── */
  function fontPicker(host, o) {
    css();
    var B = window.BFId, value = o.value || B.DEFAULT_FONT, open = false, loadedAll = false, legacy = null;
    host.innerHTML = '<div class="bfs-dd"><button type="button" class="bfs-dd-box" id="bfsFontBox" aria-haspopup="listbox" aria-expanded="false" aria-label="Signature font"><b></b><small></small>' + CHEV + '</button>' +
      '<div class="bfs-list" id="bfsFontList" role="listbox" aria-label="Signature fonts" tabindex="-1" hidden></div></div>';
    var dd = host.querySelector(".bfs-dd"), boxBtn = host.querySelector(".bfs-dd-box"), list = host.querySelector(".bfs-list");
    function isOneOf24(id) { return B.FONTS.some(function (f) { return f[0] === id; }); }
    if (!isOneOf24(value)) legacy = value;
    function style(f, raw) { return "font-family:" + (raw ? f[3] : esc(f[3])) + ";font-weight:" + f[4] + ";font-style:" + f[5]; }
    function build() {
      var html = "";
      if (legacy) { var lf = B.fontOf(legacy); html += '<p class="bfs-group">YOUR CURRENT FONT</p>' + opt(lf); }
      B.FONT_GROUPS.forEach(function (g) {
        html += '<p class="bfs-group" role="presentation">' + g + "</p>";
        B.FONTS.filter(function (f) { return f[2] === g; }).forEach(function (f) { html += opt(f); });
      });
      list.innerHTML = html;
      list.querySelectorAll(".bfs-opt").forEach(function (b) {
        b.addEventListener("click", function () { pick(b.getAttribute("data-v")); close(); boxBtn.focus(); });
      });
      paint();
    }
    function opt(f) { return '<button type="button" class="bfs-opt" role="option" data-v="' + f[0] + '" aria-selected="false"><b style="' + style(f) + '"></b><small>' + esc(f[1]) + "</small></button>"; }
    function paint() {
      var f = B.fontOf(value), t = o.text();
      boxBtn.querySelector("b").setAttribute("style", style(f, true)); boxBtn.querySelector("b").textContent = t; boxBtn.querySelector("small").textContent = f[1];
      list.querySelectorAll(".bfs-opt").forEach(function (b) { b.querySelector("b").textContent = t; b.setAttribute("aria-selected", String(b.getAttribute("data-v") === value)); });
      B.loadFont(value);
    }
    function pick(id) {
      value = id;
      if (legacy && id !== legacy) { legacy = null; build(); }
      paint();
      if (o.onPick) o.onPick(id);
    }
    function show() {
      if (open) return;
      open = true; list.hidden = false; dd.classList.add("is-open"); boxBtn.setAttribute("aria-expanded", "true");
      if (!loadedAll) { loadedAll = true; B.FONTS.forEach(function (f) { B.loadFont(f[0]); }); }
      var sel = list.querySelector('[aria-selected="true"]');
      if (sel) { if (sel.scrollIntoView) sel.scrollIntoView({ block: "nearest" }); try { sel.focus({ preventScroll: true }); } catch (e) { /* old */ } }
      setTimeout(function () { document.addEventListener("pointerdown", outside, true); }, 0);
    }
    function close() {
      if (!open) return;
      open = false; list.hidden = true; dd.classList.remove("is-open"); boxBtn.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", outside, true);
    }
    function outside(e) { if (!dd.contains(e.target)) close(); }
    boxBtn.addEventListener("click", function () { if (open) close(); else show(); });
    list.addEventListener("keydown", function (e) {
      var opts = Array.prototype.slice.call(list.querySelectorAll(".bfs-opt")), i = opts.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); close(); boxBtn.focus(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); var n = opts[Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; if (n) n.focus(); }
    });
    build();
    return { set: function (id) { value = id; if (!isOneOf24(id)) { legacy = id; build(); } else paint(); }, refresh: paint, open: show, close: close, el: dd };
  }

  /* ── the outline of one stroke (pure) ── */
  function chaikin(pts) {
    if (pts.length < 3) return pts.slice();
    var out = [pts[0]];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25, w: a.w * 0.75 + b.w * 0.25 });
      out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75, w: a.w * 0.25 + b.w * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  /* raw: [{ x, y, t (ms), p (pressure 0..1, 0.5 when the device has none) }] -> the stroke's widths, from speed and pressure */
  function widths(raw) {
    var out = [], prev = null, w = (MIN_W + MAX_W) / 2;
    raw.forEach(function (q, i) {
      var target = MAX_W * 0.8;
      if (prev) {
        var dt = Math.max(1, q.t - prev.t), v = Math.hypot(q.x - prev.x, q.y - prev.y) / dt;   // units a millisecond
        target = MAX_W - (MAX_W - MIN_W) * Math.min(1, v / 2.2);                               // faster is thinner
      }
      var pr = typeof q.p === "number" && q.p > 0 && q.p !== 0.5 ? 0.55 + q.p * 0.9 : 1;     // a pen's pressure scales it
      w = i === 0 ? target : w * 0.62 + target * 0.38;                                          // smoothed from point to point
      out.push({ x: q.x, y: q.y, w: Math.max(MIN_W * 0.8, Math.min(MAX_W * 1.4, w * pr)) });
      prev = q;
    });
    return out;
  }
  function capPoints(c, from, r, n) { var out = []; for (var i = 1; i < n; i++) { var a = from + Math.PI * i / n; out.push([c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]); } return out; }
  /* raw points -> one closed polygon (the filled outline), as [[x, y], ...] */
  function outline(raw) {
    var pts = chaikin(chaikin(widths(raw)));
    if (pts.length === 1 || (pts.length === 2 && Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) < 0.5)) {
      var c = pts[0], r = c.w / 2, dot = [];
      for (var k = 0; k < 12; k++) dot.push([c.x + Math.cos(k * Math.PI / 6) * r, c.y + Math.sin(k * Math.PI / 6) * r]);
      return dot;
    }
    var L = [], R = [];
    for (var i = 0; i < pts.length; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1, h = pts[i].w / 2;
      L.push([pts[i].x - dy / n * h, pts[i].y + dx / n * h]); R.push([pts[i].x + dy / n * h, pts[i].y - dx / n * h]);
    }
    var e = pts[pts.length - 1], s0 = pts[0];
    var endAng = Math.atan2(L[L.length - 1][1] - e.y, L[L.length - 1][0] - e.x), startAng = Math.atan2(R[0][1] - s0.y, R[0][0] - s0.x);
    return L.concat(capPoints(e, endAng, e.w / 2, 6), R.reverse(), capPoints(s0, startAng, s0.w / 2, 6));
  }
  /* strokes (raw point lists) -> { paths, w, h }: normalised to the ink's box plus a small margin, numbers to 1 decimal */
  function toPaths(strokes) {
    var polys = strokes.filter(function (s) { return s.length; }).map(outline);
    if (!polys.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    polys.forEach(function (p) { p.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }); });
    var m = Math.max(4, Math.max(x1 - x0, y1 - y0) * 0.03), w = r1(x1 - x0 + m * 2), h = r1(y1 - y0 + m * 2);
    var paths = polys.map(function (p) { return "M" + p.map(function (q) { return r1(q[0] - x0 + m) + " " + r1(q[1] - y0 + m); }).join("L") + "Z"; });
    return { paths: paths, w: w, h: h };
  }
  function liveD(raw) { return raw.length ? "M" + outline(raw).map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join("L") + "Z" : ""; }

  /* ── Draw yours ── */
  function pad(host, o) {
    css();
    host.innerHTML = '<div class="bfs-pad" id="bfsPad" role="img" aria-label="Signature pad"><div class="bfs-line"></div><p class="bfs-hint">Sign here with your finger, mouse or pen</p>' +
      '<svg aria-hidden="true"></svg></div>' +
      '<div class="bfs-row"><button type="button" class="bfs-btn" id="bfsUndo" disabled>Undo</button><button type="button" class="bfs-btn" id="bfsClear" disabled>Clear</button>' +
      '<button type="button" class="bfs-btn bfs-use" id="bfsUse" disabled>Use signature</button></div>' +
      '<p class="bfs-msg" id="bfsPadMsg" role="status"></p>' +
      '<p class="bfs-note">Your real signature, captured with smooth pressure-style ink. Nothing looks more authentic.</p>';
    var el = host.querySelector(".bfs-pad"), svg = el.querySelector("svg"), strokes = [], cur = null, curPath = null, msg = host.querySelector("#bfsPadMsg");
    function say(t, err) { msg.textContent = t || ""; msg.className = "bfs-msg" + (err ? " err" : ""); }
    function point(e) { var r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp || Date.now(), p: typeof e.pressure === "number" ? e.pressure : 0.5 }; }
    function sync() {
      var has = strokes.length > 0;
      el.classList.toggle("has-ink", has || !!cur);
      host.querySelector("#bfsUndo").disabled = !has; host.querySelector("#bfsClear").disabled = !has; host.querySelector("#bfsUse").disabled = !has;
    }
    function redraw() {
      svg.innerHTML = strokes.map(function (s) { return '<path d="' + liveD(s) + '" fill="#E8ECF4"/>'; }).join("");
      curPath = null; sync();
    }
    el.addEventListener("pointerdown", function (e) {
      if (!e.isTrusted || (e.pointerType === "mouse" && e.button !== 0)) return;   // live pointer strokes only
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* none */ }
      cur = [point(e)];
      curPath = document.createElementNS("http://www.w3.org/2000/svg", "path"); curPath.setAttribute("fill", "#E8ECF4"); svg.appendChild(curPath);
      curPath.setAttribute("d", liveD(cur)); say(""); sync();
    });
    el.addEventListener("pointermove", function (e) {
      if (!cur || !e.isTrusted) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (x) { var q = point(x), l = cur[cur.length - 1]; if (Math.hypot(q.x - l.x, q.y - l.y) >= 0.8) cur.push(q); });
      if (curPath) curPath.setAttribute("d", liveD(cur));
    });
    function end(e) { if (!cur) return; if (e && e.isTrusted && e.type !== "pointercancel") strokes.push(cur); cur = null; redraw(); }
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    /* no pasted or dropped pictures: only strokes drawn here count */
    function refuse(e) { e.preventDefault(); e.stopPropagation(); if (e.type !== "dragover" && e.type !== "dragenter") say("Sign with your finger, mouse or pen. Pictures cannot be pasted or dropped here; use Upload yours.", true); }
    ["paste", "drop", "dragover", "dragenter"].forEach(function (t) { el.addEventListener(t, refuse); });
    el.tabIndex = 0;
    host.querySelector("#bfsUndo").addEventListener("click", function () { strokes.pop(); redraw(); });
    host.querySelector("#bfsClear").addEventListener("click", function () { strokes = []; redraw(); say(""); });
    host.querySelector("#bfsUse").addEventListener("click", function () {
      var out = toPaths(strokes);
      if (!out) return;
      if (o.onUse) o.onUse(out, say);
    });
    return { strokes: function () { return strokes; }, clear: function () { strokes = []; redraw(); }, el: el, say: say };
  }

  /* ── Upload yours (the pure parts first) ── */
  function alphaOf(r, g, b) { var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b; return Math.max(0, Math.min(1, (195 - lum) / 110)); }
  /* rgba -> { rgba (ink black, alpha from the paper rule), box [x0, y0, x1, y1] of the ink, or null } */
  function cleanPaper(rgba, w, h) {
    var out = new Uint8ClampedArray(w * h * 4), x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var i = 0; i < w * h; i++) {
      var a = alphaOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) * (rgba[i * 4 + 3] / 255);
      out[i * 4] = 18; out[i * 4 + 1] = 20; out[i * 4 + 2] = 28; out[i * 4 + 3] = Math.round(a * 255);
      if (a > 0.1) { var x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return { rgba: out, box: x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1] };
  }
  function crop(rgba, w, box, pad) {
    var x0 = Math.max(0, box[0] - pad), y0 = Math.max(0, box[1] - pad), x1 = box[2] + pad, y1 = box[3] + pad, ow = x1 - x0, oh = y1 - y0, out = new Uint8ClampedArray(ow * oh * 4);
    var h = rgba.length / 4 / w;
    for (var y = 0; y < oh; y++) for (var x = 0; x < ow; x++) {
      var sx = x + x0, sy = y + y0, d = (y * ow + x) * 4;
      if (sx < w && sy < h) { var s = (sy * w + sx) * 4; out[d] = rgba[s]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s + 2]; out[d + 3] = rgba[s + 3]; }
    }
    return { rgba: out, w: ow, h: oh };
  }
  /* imagetracerjs on the cleaned ink (2 colours: ink, and the transparent paper), keeping only the ink layer's paths, each
     with its holes (drawn the other way round, so they stay holes) */
  function traceToPaths(img) {
    var T = window.ImageTracer;
    if (!T || !T.imagedataToTracedata) throw new Error("no tracer");
    var bin = new Uint8ClampedArray(img.rgba.length);
    for (var i = 0; i < img.w * img.h; i++) { var ink = img.rgba[i * 4 + 3] >= 128; bin[i * 4] = ink ? 0 : 255; bin[i * 4 + 1] = ink ? 0 : 255; bin[i * 4 + 2] = ink ? 0 : 255; bin[i * 4 + 3] = ink ? 255 : 0; }
    var td = T.imagedataToTracedata({ width: img.w, height: img.h, data: bin }, { ltres: 1, qtres: 1, pathomit: 8, rightangleenhance: false, colorsampling: 0, numberofcolors: 2,
      colorquantcycles: 1, mincolorratio: 0, blurradius: 0, roundcoords: 1, pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 0 }] });
    var li = td.palette[0].a === 255 ? 0 : 1, layer = td.layers[li] || [], paths = [];
    function seg(s) { return s.type + r1(s.x2) + " " + r1(s.y2) + ((s.x3 !== undefined) ? " " + r1(s.x3) + " " + r1(s.y3) : ""); }
    layer.forEach(function (p) {
      if (p.isholepath || !p.segments || !p.segments.length) return;
      var d = "M" + r1(p.segments[0].x1) + " " + r1(p.segments[0].y1) + p.segments.map(seg).join("") + "Z";
      (p.holechildren || []).forEach(function (hi) {
        var hp = layer[hi]; if (!hp || !hp.segments.length) return;
        var last = hp.segments[hp.segments.length - 1];
        d += "M" + ((last.x3 !== undefined) ? r1(last.x3) + " " + r1(last.y3) : r1(last.x2) + " " + r1(last.y2));
        for (var k = hp.segments.length - 1; k >= 0; k--) {
          var s = hp.segments[k];
          d += (s.x3 !== undefined) ? "Q" + r1(s.x2) + " " + r1(s.y2) + " " + r1(s.x1) + " " + r1(s.y1) : "L" + r1(s.x1) + " " + r1(s.y1);
        }
        d += "Z";
      });
      paths.push(d);
    });
    if (!paths.length) throw new Error("no ink traced");
    if (paths.join("").length > 590000) throw new Error("too detailed");
    return { paths: paths, w: img.w, h: img.h };
  }
  function pictureOf(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1200 / im.naturalWidth), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ rgba: ctx.getImageData(0, 0, w, h).data, w: w, h: h });
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file is not a picture this browser can open.")); };
      im.src = url;
    });
  }
  function pngOf(img) {
    var c = document.createElement("canvas"); c.width = img.w; c.height = img.h;
    var ctx = c.getContext("2d"), id = ctx.createImageData(img.w, img.h); id.data.set(img.rgba); ctx.putImageData(id, 0, 0);
    return c.toDataURL("image/png");
  }
  var tracerP = null;
  function tracer() {
    if (window.ImageTracer) return Promise.resolve();
    if (!tracerP) tracerP = new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/scripts/vendor/imagetracer_v1.2.6.js"; s.onload = res; s.onerror = function () { tracerP = null; rej(new Error("no tracer")); }; document.head.appendChild(s); });
    return tracerP;
  }
  /* file -> Promise<{ paths, w, h } | { png, w, h, fallback: true }> */
  function process(file) {
    return pictureOf(file).then(function (pic) {
      var clean = cleanPaper(pic.rgba, pic.w, pic.h);
      if (!clean.box) throw new Error("No ink was found. Use a photo of your signature in dark ink on white paper.");
      var img = crop(clean.rgba, pic.w, clean.box, 4);
      return tracer().then(function () { return traceToPaths(img); }).catch(function () {
        var k = Math.min(1, 700 / img.w), small = img;
        if (k < 1) { var c = document.createElement("canvas"); c.width = img.w; c.height = img.h; var id = c.getContext("2d").createImageData(img.w, img.h); id.data.set(img.rgba); c.getContext("2d").putImageData(id, 0, 0);
          var d = document.createElement("canvas"); d.width = Math.round(img.w * k); d.height = Math.round(img.h * k); d.getContext("2d").drawImage(c, 0, 0, d.width, d.height);
          small = { rgba: d.getContext("2d").getImageData(0, 0, d.width, d.height).data, w: d.width, h: d.height }; }
        return { png: pngOf(small), w: small.w, h: small.h, fallback: true };
      });
    });
  }
  function upload(host, o) {
    css();
    /* PIFX 2026-12-21: spec-01's "Upload a mark" wording; the tracing (imagetracer) and its protected PNG fallback are unchanged.
       BEFORE: a photo of a signature on white paper, and a tick for one's own signature */
    host.innerHTML = '<p class="bfs-note" style="margin:0 0 10px">Your initials, a symbol, a nickname or any design. It is turned into a clean vector with no background, never a photo block.</p>' +
      '<label class="bfs-tick"><input type="checkbox" id="bfsTick"><span>I made this mark or have the right to use it. It is not someone else\'s mark.</span></label>' +
      '<label class="bfs-drop" id="bfsDrop" aria-disabled="true"><span>Upload your mark (dark on a light background)</span><input type="file" id="bfsFile" accept="image/*" hidden disabled></label>' +
      '<p class="bfs-msg" id="bfsUpMsg" role="status"></p>' +
      '<p class="bfs-note">The background is removed automatically and the mark is traced into sharp vector lines.</p>';
    var drop = host.querySelector("#bfsDrop"), file = host.querySelector("#bfsFile"), tick = host.querySelector("#bfsTick"), msg = host.querySelector("#bfsUpMsg");
    function say(t, err) { msg.textContent = t || ""; msg.className = "bfs-msg" + (err ? " err" : ""); }
    function sync() { drop.setAttribute("aria-disabled", String(!tick.checked)); file.disabled = !tick.checked; }
    tick.addEventListener("change", function () { sync(); if (tick.checked) say(""); });
    drop.addEventListener("click", function (e) { if (!tick.checked) { e.preventDefault(); say("Tick the box first to confirm you made this mark or have the right to use it.", true); } });
    function take(f) {
      if (!tick.checked) { say("Tick the box first to confirm you made this mark or have the right to use it.", true); return; }
      if (!f || !/^image\//.test(f.type || "")) { say("Choose a picture (JPEG or PNG) of your mark.", true); return; }
      say("Removing the background and tracing your mark...");
      process(f).then(function (out) { out.attest = true; if (o.onUse) o.onUse(out, say); }, function (e) { say(e.message || "That picture could not be read. Try another photo.", true); });
    }
    file.addEventListener("change", function () { var f = file.files && file.files[0]; file.value = ""; take(f); });
    drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("is-over"); });
    drop.addEventListener("dragleave", function () { drop.classList.remove("is-over"); });
    drop.addEventListener("drop", function (e) { e.preventDefault(); drop.classList.remove("is-over"); take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
    return { take: take, say: say, tick: tick };
  }

  window.BFSig = { fontPicker: fontPicker, pad: pad, upload: upload, process: process,
    _outline: outline, _widths: widths, _chaikin: chaikin, _toPaths: toPaths, _alphaOf: alphaOf, _cleanPaper: cleanPaper, _crop: crop, _traceToPaths: traceToPaths, MIN_W: MIN_W, MAX_W: MAX_W };
})();
