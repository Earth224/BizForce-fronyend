/* scripts/bf-profile-editor.js — "Customise profile", on the member's own
   profile page (profile.html), for the member only.

   A side panel with a LIVE PREVIEW of the public view: the member's profile
   as a visitor sees it (profile.html?id=<their id>&bf_preview=1, in a frame,
   with a Desktop / Phone toggle), redrawn at every change from the draft.
   Six sections:
     Theme           which look the public profile wears: the original, one of
                     the member's saved themes, or a preset; the full theme
                     studio (Settings, Theme) can apply any look to "My public
                     profile" too. Readability protection applies, and the
                     panel says when it has shaded the backdrop.
     Banner          its height (Small, Medium, Large, Full-bleed, Custom), the
                     image's focal point (the pad: drag it, or the arrow keys,
                     Shift for bigger steps, + and - to zoom) and zoom, the
                     overlay darkness and feathered edges
     Photo           its size, its shape and its ring (none, solid, the theme
                     gradient), the ring's width, glow and colour
     Layout          Standard, Classic centred, Split hero, Magazine, Minimal
     Sections        their order (drag, the Move up and Move down buttons, or
                     the arrow keys on a row's handle) and Show for each
     Grid & Videos   the grid's columns, style and gap, its order; the videos'
                     layout, the featured first video, and their order
   "Save" stores the draft (PUT /api/bfp/profile/design, where it is checked
   against the closed schema again), "Discard" goes back to what is saved,
   and "Reset profile design" (asked twice) puts the profile back on the
   default design.

   Everything the panel shows of a member's own things (their theme names,
   their item titles) is set as text, never as markup. The draft is only ever
   drawn by scripts/bf-profile-design.js, which maps its values to classes
   and tokens. */
/* PIFX 2026-12-21 (the owner's spec-03): the panel rebuilt as "More design options". A solid panel (a full screen on a phone, a
   side panel on a wide screen, the page dimmed behind it); Cancel, the title and Save at the top; the Desktop / Phone toggle,
   the live preview and the tabs pinned at the top while the options scroll; the preview drawn in the page itself from the
   draft (the profile page refuses to be framed, so the framed preview was a blank box); the six tabs in one row that scrolls
   sideways; sliders with value chips; Sections rows with a grip to drag, the full name, a switch and two arrows; Discard and
   Reset at the bottom. Discard goes back to the last save and stays open (greyed out until something changes); Cancel with
   changes asks "Keep editing / Discard changes"; Reset asks first and can still be undone with Discard until Save; Save
   stores the design and closes. Escape, Back and a tap outside act as Cancel. Every option of every tab is kept.
   BEFORE: a see-through side panel titled "Customise profile" with a framed preview that stayed blank, the tabs wrapping,
   Save, Discard and a twice-pressed Reset at the bottom, Close at the top, and a Discard that lost the saved backdrop photo. */
(function () {
  "use strict";
  if (window.BFProfileEditor) return;

  var doc = document;
  var D = function () { return window.BFProfileDesign; };
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var HEX = /^#[0-9a-f]{6}$/;
  var TABS = [
    { id: "theme", label: "Theme" }, { id: "banner", label: "Banner" }, { id: "photo", label: "Photo" },
    { id: "layout", label: "Layout" }, { id: "sections", label: "Sections" }, { id: "grid", label: "Grid & Videos" }
  ];
  var HEIGHT_NAMES = { s: "Small", m: "Medium", l: "Large", full: "Full-bleed", custom: "Custom" };
  var SIZE_NAMES = { s: "S", m: "M", l: "L", xl: "XL" };
  var RING_NAMES = { none: "None", solid: "Solid", gradient: "Theme gradient" };
  var STYLE_NAMES = { square: "Square", portrait: "Portrait", masonry: "Masonry" };
  var GAP_NAMES = { s: "Small", m: "Medium", l: "Large" };
  var VIDEO_NAMES = { carousel: "Row carousel", grid: "Grid" };
  var LAYOUT_NOTES = {
    standard: "Today's page: the photo beside your name, over the banner.",
    classic: "Everything centred under the banner.",
    split: "A split hero: your photo on the left, your name and details on the right.",
    magazine: "A big banner with your photo overlapping it, the name in large type.",
    minimal: "Text first: a slim accent line, your name large, the photo small.",
    // PID 2026-12-20: the Side layout, also chosen in the Edit profile sheet. BEFORE: five notes
    side: "Your photo larger, on the right over the banner; your name and handle on the left."
  };
  var MSG = {
    unsaved: "Unsaved changes. Save to show them to visitors.",
    saved: "Saved. Visitors now see this design.",
    discarded: "Changes discarded.",
    reset: "Your profile is back to the default design.",
    confirmReset: "Confirm: back to the default design",
    resetDraft: "Back to the default design. Save to keep it, or Discard to undo."   // PIFX 2026-12-21. BEFORE: none
  };

  var ctx = null, draft = null, saved = null, photoUrl = null, panel = null, frame = null, themeRows = [], themeChoice = null, view = "desktop";
  var base = "", resetPending = false, scrim = null, histPushed = false;   // PIFX 2026-12-21: the draft as last saved, for Discard and dirty()

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function el(tag, attrs, text) {
    var e = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function q(sel) { return panel ? panel.querySelector(sel) : null; }
  function say(text, kind) { var s = q(".pde-status"); if (s) { s.textContent = text; s.setAttribute("data-kind", kind || "info"); } }

  /* ── the preview ──────────────────────────────────────────────────────── */
  /* PIFX 2026-12-21: the preview is drawn here, from the draft: the banner (its height, focal point, zoom, overlay and feathered
     edges, with the page's own banner image), the photo (its size, shape and ring, with the member's own photo), the layout,
     the sections in their order (hidden ones left out) and the grid's columns. BEFORE: a frame of the public page, posted the
     draft, which the page's no-framing rule left blank. */
  function pageImage(sels, bg) {
    for (var i = 0; i < sels.length; i++) {
      var n = doc.querySelector(sels[i]);
      if (!n) continue;
      if (!bg && n.tagName === "IMG" && n.getAttribute("src")) return n.getAttribute("src");
      if (bg) { var b = window.getComputedStyle ? window.getComputedStyle(n).backgroundImage : ""; if (b && b !== "none" && /url\(/.test(b)) return b; }
    }
    return null;
  }
  function post() {
    if (!frame || !draft) return;
    var P = frame, Dd = D(), b = draft.banner || {}, p = draft.photo || {};
    var bh = b.height === "custom" ? (b.custom_px || 300) : b.height === "full" ? 520 : (Dd.BANNER_PX[b.height] || 300);
    P.setAttribute("data-layout", draft.layout || "standard");
    var ban = P.querySelector(".pv-ban"), img = P.querySelector(".pv-img"), ov = P.querySelector(".pv-ov"), fe = P.querySelector(".pv-fe");
    ban.style.height = Math.round(Math.max(48, Math.min(150, bh * 0.27))) + "px";
    var bsrc = pageImage(["#bannerImg"], false), bgi = bsrc ? "url(\"" + String(bsrc).replace(/["\\]/g, "") + "\")" : pageImage(["#bannerEl"], true);
    img.style.backgroundImage = bgi || "linear-gradient(135deg,#1d3b6a,#3a2a6e 55%,#0e1a3a)";
    img.style.backgroundPosition = (b.focus_x == null ? 50 : b.focus_x) + "% " + (b.focus_y == null ? 50 : b.focus_y) + "%";
    img.style.transform = "scale(" + ((b.zoom || 100) / 100) + ")";
    ov.style.opacity = String(b.overlay == null ? 0 : b.overlay);
    var f = b.feather || 0;
    fe.style.boxShadow = f ? "inset 0 0 " + (f * 0.8) + "px " + (f * 0.5) + "px #0b0f22" : "none";
    var av = P.querySelector(".pv-av"), sz = Math.round((Dd.PHOTO_PX[p.size] || 140) * 0.36);
    av.style.width = av.style.height = sz + "px";
    var pic = av.querySelector("i"), src = pageImage(["#avatarImg"], false);
    pic.style.backgroundImage = src ? "url(\"" + String(src).replace(/["\\]/g, "") + "\")" : "linear-gradient(135deg,var(--bf-accent-a, #22D3EE),var(--bf-btn-b, #7C5CFF))";   // theme tokens (checkThemeSpectrums N1)
    var clip = Dd.CLIP[p.shape] || Dd.CLIP.circle;
    pic.style.clipPath = clip; av.style.clipPath = clip;
    var w = p.ring === "none" ? 0 : Math.max(0, Math.min(12, p.ring_width || 0)) * 0.6;
    av.style.padding = w + "px";
    av.style.background = p.ring === "solid" ? (p.ring_color || "var(--bf-accent-a, #22d3ee)") : p.ring === "gradient" ? "linear-gradient(135deg,var(--bf-accent-a, #22d3ee),var(--bf-accent-b, #a855f7))" : "transparent";
    av.style.filter = p.ring !== "none" && p.ring_glow ? "drop-shadow(0 0 " + Math.round(p.ring_glow * 10) + "px " + (p.ring === "solid" ? (p.ring_color || "var(--bf-accent-a, #22d3ee)") : "var(--bf-accent-a, #22d3ee)") + ")" : "none";
    P.querySelector(".pv-name").textContent = ctx && ctx.name ? String(ctx.name) : "Your name";
    var sec = P.querySelector(".pv-sec");
    sec.textContent = "";
    (draft.sections || []).filter(function (x) { return x.show !== false; }).forEach(function (x) {
      var r = el("div", { "data-key": x.key }, Dd.SECTION_NAMES[x.key] || x.key);
      if (x.key === "grid") {
        var g = draft.grid || {}, row = el("span", { class: "pv-grid" });
        row.style.gridTemplateColumns = "repeat(" + (g.columns || 3) + ",1fr)"; row.style.gap = Math.round((Dd.GAP_PX[g.gap] || 8) / 4) + "px";
        for (var k = 0; k < (g.columns || 3); k++) row.appendChild(el("i"));
        r.appendChild(row);
      }
      sec.appendChild(r);
    });
    P.querySelector(".pv-theme").textContent = draft.theme ? "Theme: " + (themeName() || "a saved look") : "The original look";
  }
  function themeName() {
    var r = (themeRows || []).filter(function (x) { return x.key === themeChoice; })[0];
    return r ? r.name : "";
  }
  function dirty() { return !!draft && (resetPending || JSON.stringify(draft) !== base); }
  function paintDirty() {
    if (!panel) return;
    var d = dirty(), sv = q("[data-act=save]"), ds = q("[data-act=discard]");
    if (sv) sv.disabled = !d;
    if (ds) ds.disabled = !d;
  }
  function changed() {
    say(MSG.unsaved, "info");
    var r = q(".pde-read");
    if (r) r.textContent = readabilityNote();
    post();
    paintDirty();
  }
  function readabilityNote() {
    if (!draft.theme) return "The original look is readable as it is.";
    var T = window.BFTheme;
    var r = T && T.readability ? T.readability(draft.theme) : null;
    if (!r) return "";
    return r.protected ? "Readability protection is on: the backdrop is shaded so text stays readable." : "Readable as it is.";
  }

  /* ── small controls ───────────────────────────────────────────────────── */
  function radios(name, legend, options, labels, get, set) {
    var fs = el("fieldset", { class: "pde-field" });
    fs.appendChild(el("legend", {}, legend));
    var row = el("div", { class: "pde-choices" });
    options.forEach(function (v) {
      var id = "pde-" + name + "-" + v;
      var lab = el("label", { for: id, class: "pde-choice" });
      var r = el("input", { type: "radio", name: "pde-" + name, id: id, value: String(v) });
      r.checked = get() === v;
      r.addEventListener("change", function () { if (r.checked) { set(v); changed(); } });
      lab.appendChild(r);
      lab.appendChild(doc.createTextNode(" " + labels[v]));
      row.appendChild(lab);
    });
    fs.appendChild(row);
    return fs;
  }
  function slider(name, label, min, max, step, get, set, unit) {
    var wrap = el("div", { class: "pde-field pde-range" });
    var id = "pde-" + name;
    var lab = el("label", { for: id }, label);
    var out = el("output", { for: id, class: "pde-out" });
    var r = el("input", { type: "range", id: id, min: String(min), max: String(max), step: String(step) });
    r.value = String(get());
    out.textContent = r.value + (unit || "");
    r.addEventListener("input", function () { set(Number(r.value)); out.textContent = r.value + (unit || ""); fill(r); changed(); });
    fill(r);   // PIFX 2026-12-21: the track fills to the value. BEFORE: a plain track
    wrap.appendChild(lab); wrap.appendChild(r); wrap.appendChild(out);
    return wrap;
  }
  function fill(r) { var lo = Number(r.min) || 0, hi = Number(r.max) || 100; r.style.setProperty("--p", ((Number(r.value) - lo) / ((hi - lo) || 1) * 100) + "%"); }
  function check(name, label, get, set) {
    var lab = el("label", { class: "pde-check", for: "pde-" + name });
    var c = el("input", { type: "checkbox", id: "pde-" + name });
    c.checked = !!get();
    c.addEventListener("change", function () { set(c.checked); changed(); });
    lab.appendChild(c);
    lab.appendChild(doc.createTextNode(" " + label));
    return lab;
  }

  /* A list to reorder: drag a row, press Move up or Move down, or use the
     up and down arrow keys on its handle. items: [{ id, label }]; done(ids). */
  var GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="3" r="1.4"/><circle cx="11" cy="3" r="1.4"/><circle cx="5" cy="8" r="1.4"/><circle cx="11" cy="8" r="1.4"/><circle cx="5" cy="13" r="1.4"/><circle cx="11" cy="13" r="1.4"/></svg>';
  var ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>', ARROW_DN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  /* PIFX 2026-12-21: drag a row by its grip with a finger or a mouse; it settles where it is let go. BEFORE: none */
  function gripDrag(handle, li, ol, done) {
    handle.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      var y0 = e.clientY, h = li.offsetHeight + 8 || 48, list = Array.prototype.slice.call(ol.children), i0 = list.indexOf(li), to = i0, moved = false;
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* none */ }
      function mv(ev) { var dy = ev.clientY - y0; if (Math.abs(dy) > 4) moved = true; li.classList.add("is-drag"); li.style.transform = "translateY(" + dy + "px)"; to = Math.max(0, Math.min(list.length - 1, i0 + Math.round(dy / h))); }
      function up() {
        handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
        li.classList.remove("is-drag"); li.style.transform = "";
        if (moved && to !== i0) { if (to < i0) ol.insertBefore(li, list[to]); else ol.insertBefore(li, list[to].nextSibling); done(); }
      }
      handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
    });
  }
  function orderList(name, items, done, extra) {
    var ol = el("ol", { class: "pde-order", "data-part": name, "aria-label": name === "sections" ? "Section order" : name === "grid" ? "Grid order" : "Video order" });
    var dragFrom = null;
    function ids() { return Array.prototype.map.call(ol.children, function (li) { return li.getAttribute("data-id"); }); }
    function move(li, by) {
      var list = Array.prototype.slice.call(ol.children), i = list.indexOf(li), j = i + by;
      if (i === -1 || j < 0 || j >= list.length) return false;
      if (by < 0) ol.insertBefore(li, list[j]); else ol.insertBefore(li, list[j].nextSibling);
      done(ids());
      changed();
      return true;
    }
    items.forEach(function (it) {
      var li = el("li", { class: "pde-row", draggable: "true", "data-id": it.id });
      var handle = el("button", { type: "button", class: "pde-handle", "aria-label": "Move " + it.label + ". Use the up and down arrow keys." });
      handle.innerHTML = GRIP;   // PIFX 2026-12-21: a grip that drags by touch or mouse too. BEFORE: the word Drag, mouse drag only
      gripDrag(handle, li, ol, function () { done(ids()); changed(); });
      handle.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        if (move(li, e.key === "ArrowUp" ? -1 : 1)) handle.focus();
      });
      li.appendChild(handle);
      li.appendChild(el("span", { class: "pde-row-name" }, it.label));
      if (extra) extra(li, it);
      var up = el("button", { type: "button", class: "pde-move", "data-move": "up", "aria-label": "Move " + it.label + " up", title: "Move up" });
      var dn = el("button", { type: "button", class: "pde-move", "data-move": "down", "aria-label": "Move " + it.label + " down", title: "Move down" });
      up.innerHTML = ARROW_UP; dn.innerHTML = ARROW_DN;   // PIFX 2026-12-21: arrow buttons. BEFORE: the words Move up and Move down
      up.addEventListener("click", function () { move(li, -1); up.focus(); });
      dn.addEventListener("click", function () { move(li, 1); dn.focus(); });
      li.appendChild(up); li.appendChild(dn);
      li.addEventListener("dragstart", function (e) { dragFrom = li; if (e.dataTransfer) { try { e.dataTransfer.setData("text/plain", it.id); e.dataTransfer.effectAllowed = "move"; } catch (err) { /* older browsers */ } } });
      li.addEventListener("dragover", function (e) { if (dragFrom) e.preventDefault(); });
      li.addEventListener("drop", function (e) {
        e.preventDefault();
        if (!dragFrom || dragFrom === li) return;
        var list = Array.prototype.slice.call(ol.children);
        if (list.indexOf(dragFrom) < list.indexOf(li)) ol.insertBefore(dragFrom, li.nextSibling); else ol.insertBefore(dragFrom, li);
        dragFrom = null;
        done(ids());
        changed();
      });
      li.addEventListener("dragend", function () { dragFrom = null; });
      ol.appendChild(li);
    });
    if (!items.length) ol.appendChild(el("li", { class: "pde-empty" }, "Nothing here yet."));
    return ol;
  }

  /* ── the six sections ─────────────────────────────────────────────────── */
  function themeTab(box) {
    box.appendChild(el("p", { class: "pde-note" }, "The look your public profile wears. Visitors see this, never their own theme."));
    var fs = el("fieldset", { class: "pde-field" });
    fs.appendChild(el("legend", {}, "Wear on my public profile"));
    var list = el("div", { class: "pde-themes" });
    themeRows.forEach(function (row) {
      var id = "pde-theme-" + row.key.replace(/[^a-z0-9-]/gi, "-");
      var lab = el("label", { for: id, class: "pde-choice" });
      var r = el("input", { type: "radio", name: "pde-theme", id: id, value: row.key });
      r.checked = themeChoice === row.key;
      r.addEventListener("change", function () {
        if (!r.checked) return;
        themeChoice = row.key;
        draft.theme = row.theme ? clone(row.theme) : null;
        photoUrl = row.photo_url || null;
        changed();
      });
      lab.appendChild(r);
      lab.appendChild(doc.createTextNode(" " + row.name));
      list.appendChild(lab);
    });
    fs.appendChild(list);
    box.appendChild(fs);
    box.appendChild(el("p", { class: "pde-read", role: "status" }, readabilityNote()));
    var p = el("p", { class: "pde-note" }, "For every control, the corners, the middle tone, opacity, size, the photo backdrop, motion and every element colour, design a look in the theme studio and apply it to \"My public profile\". ");
    p.appendChild(el("a", { href: "/settings.html", class: "pde-link" }, "Open the theme studio"));
    box.appendChild(p);
  }
  function bannerTab(box) {
    var b = draft.banner;
    box.appendChild(radios("height", "Banner height", D().BANNER_HEIGHTS, HEIGHT_NAMES, function () { return b.height; }, function (v) { b.height = v; }));
    box.appendChild(slider("custom", "Custom height", 120, 640, 10, function () { return b.custom_px; }, function (v) { b.custom_px = v; b.height = "custom"; var c = q("#pde-height-custom"); if (c) c.checked = true; }, " px"));
    /* The focal point pad, as in the theme studio's photo editor. */
    var padWrap = el("div", { class: "pde-field" });
    padWrap.appendChild(el("span", { class: "pde-label", id: "pdePadLabel" }, "Focal point"));
    var pad = el("div", { class: "pde-pad", tabindex: "0", role: "group", "aria-labelledby": "pdePadLabel",
      "aria-description": "Drag, or use the arrow keys (Shift for bigger steps); + and - zoom." });
    var dot = el("span", { class: "pde-pad-dot" });
    pad.appendChild(dot);
    function placeDot() { dot.style.left = b.focus_x + "%"; dot.style.top = b.focus_y + "%"; pad.setAttribute("aria-valuetext", Math.round(b.focus_x) + "% across, " + Math.round(b.focus_y) + "% down"); }
    function setFocus(x, y) { b.focus_x = Math.round(Math.min(100, Math.max(0, x))); b.focus_y = Math.round(Math.min(100, Math.max(0, y))); placeDot(); syncRange("pde-zoom", b.zoom); changed(); }
    var dragging = false;
    function fromPointer(e) { var r = pad.getBoundingClientRect(); if (!r.width || !r.height) return; setFocus((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); }
    pad.addEventListener("pointerdown", function (e) { dragging = true; fromPointer(e); });
    pad.addEventListener("pointermove", function (e) { if (dragging) fromPointer(e); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { pad.addEventListener(n, function () { dragging = false; }); });
    pad.addEventListener("keydown", function (e) {
      var step = e.shiftKey ? 10 : 1;
      var dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0, dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      if (dx || dy) { e.preventDefault(); setFocus(b.focus_x + dx, b.focus_y + dy); return; }
      if (e.key === "+" || e.key === "=" || e.key === "-") {
        e.preventDefault();
        b.zoom = Math.min(300, Math.max(100, b.zoom + (e.key === "-" ? -10 : 10)));
        syncRange("pde-zoom", b.zoom);
        changed();
      }
    });
    placeDot();
    padWrap.appendChild(pad);
    box.appendChild(padWrap);
    box.appendChild(slider("zoom", "Zoom", 100, 300, 5, function () { return b.zoom; }, function (v) { b.zoom = v; }, "%"));
    box.appendChild(slider("overlay", "Overlay darkness", 0, 85, 1, function () { return Math.round(b.overlay * 100); }, function (v) { b.overlay = v / 100; }, "%"));
    box.appendChild(slider("feather", "Feathered edges", 0, 50, 1, function () { return b.feather; }, function (v) { b.feather = v; }, "%"));
  }
  function syncRange(id, v) { var r = q("#" + id); if (r) { r.value = String(v); var o = r.parentNode.querySelector("output"); if (o) o.textContent = String(v) + (id === "pde-zoom" ? "%" : ""); } }
  function photoTab(box) {
    var p = draft.photo;
    box.appendChild(radios("size", "Photo size", D().PHOTO_SIZES, SIZE_NAMES, function () { return p.size; }, function (v) { p.size = v; }));
    var fs = el("fieldset", { class: "pde-field" });
    fs.appendChild(el("legend", {}, "Shape"));
    var row = el("div", { class: "pde-shapes" });
    D().SHAPES.forEach(function (s) {
      var bt = el("button", { type: "button", class: "pde-shape", "data-shape": s, "aria-pressed": p.shape === s ? "true" : "false" });
      var sample = el("span", { class: "pde-shape-sample", "aria-hidden": "true" });
      sample.style.clipPath = D().CLIP[s];   // the shape's own constant
      bt.appendChild(sample);
      bt.appendChild(el("span", {}, D().SHAPE_NAMES[s]));
      bt.addEventListener("click", function () {
        p.shape = s;
        Array.prototype.forEach.call(row.children, function (x) { x.setAttribute("aria-pressed", x === bt ? "true" : "false"); });
        changed();
      });
      row.appendChild(bt);
    });
    fs.appendChild(row);
    box.appendChild(fs);
    box.appendChild(radios("ring", "Ring", D().RINGS, RING_NAMES, function () { return p.ring; }, function (v) { p.ring = v; }));
    box.appendChild(slider("ringw", "Ring width", 0, 12, 1, function () { return p.ring_width; }, function (v) { p.ring_width = v; }, " px"));
    box.appendChild(slider("glow", "Glow", 0, 100, 1, function () { return Math.round(p.ring_glow * 100); }, function (v) { p.ring_glow = v / 100; }, "%"));
    var cw = el("div", { class: "pde-field" });
    cw.appendChild(el("label", { for: "pde-ringc" }, "Ring colour"));
    var c = el("input", { type: "color", id: "pde-ringc" });
    c.value = p.ring_color;
    c.addEventListener("input", function () { var v = String(c.value).toLowerCase(); if (HEX.test(v)) { p.ring_color = v; changed(); } });
    cw.appendChild(c);
    box.appendChild(cw);
  }
  function layoutTab(box) {
    var fs = el("fieldset", { class: "pde-field" });
    fs.appendChild(el("legend", {}, "Layout"));
    D().LAYOUTS.forEach(function (l) {
      var id = "pde-layout-" + l;
      var lab = el("label", { for: id, class: "pde-layout" });
      var r = el("input", { type: "radio", name: "pde-layout", id: id, value: l });
      r.checked = draft.layout === l;
      r.addEventListener("change", function () { if (r.checked) { draft.layout = l; changed(); } });
      lab.appendChild(r);
      lab.appendChild(el("strong", {}, " " + D().LAYOUT_NAMES[l]));
      lab.appendChild(el("span", { class: "pde-note" }, LAYOUT_NOTES[l]));
      fs.appendChild(lab);
    });
    box.appendChild(fs);
  }
  function sectionsTab(box) {
    box.appendChild(el("p", { class: "pde-note" }, "Drag the grip, or use the arrows, or the arrow keys on the grip. The switch shows or hides a section."));   // PIFX 2026-12-21. BEFORE: the note spoke of Move up, Move down and unticking Show
    var items = draft.sections.map(function (s) { return { id: s.key, label: D().SECTION_NAMES[s.key] }; });
    box.appendChild(orderList("sections", items, function (keys) {
      var show = {};
      draft.sections.forEach(function (s) { show[s.key] = s.show; });
      draft.sections = keys.map(function (k) { return { key: k, show: show[k] !== false }; });
    }, function (li, it) {
      var c = el("input", { type: "checkbox", class: "pde-show", role: "switch", "aria-label": "Show " + it.label });   // PIFX 2026-12-21: drawn as a switch. BEFORE: a tick box
      c.checked = draft.sections.filter(function (s) { return s.key === it.id; })[0].show !== false;
      c.addEventListener("change", function () {
        draft.sections.forEach(function (s) { if (s.key === it.id) s.show = c.checked; });
        changed();
      });
      var lab = el("label", { class: "pde-check" });
      lab.appendChild(c);
      lab.appendChild(doc.createTextNode(" Show"));
      li.appendChild(lab);
    }));
  }
  function itemsOf(list, part) {
    return D().ordered(list || [], part, draft).filter(function (it) { return it && typeof it.id === "string" && UUID.test(it.id); })
      .map(function (it) { return { id: it.id, label: String(it.title || "Untitled") }; });
  }
  function gridTab(box) {
    var g = draft.grid, v = draft.videos;
    box.appendChild(el("h3", { class: "pde-h" }, "Grid"));
    box.appendChild(radios("cols", "Columns", D().GRID_COLUMNS, { 2: "2", 3: "3", 4: "4" }, function () { return g.columns; }, function (x) { g.columns = x; }));
    box.appendChild(radios("gstyle", "Grid style", D().GRID_STYLES, STYLE_NAMES, function () { return g.style; }, function (x) { g.style = x; }));
    box.appendChild(radios("gap", "Gap", D().GAPS, GAP_NAMES, function () { return g.gap; }, function (x) { g.gap = x; }));
    box.appendChild(el("span", { class: "pde-label" }, "Grid order"));
    box.appendChild(orderList("grid", itemsOf(ctx.grid, "grid"), function (ids) { g.order = ids; }));
    box.appendChild(el("h3", { class: "pde-h" }, "Videos"));
    box.appendChild(radios("vlayout", "Video layout", D().VIDEO_LAYOUTS, VIDEO_NAMES, function () { return v.layout; }, function (x) { v.layout = x; }));
    box.appendChild(check("featured", "Feature the first video large", function () { return v.featured; }, function (x) { v.featured = x; }));
    box.appendChild(el("span", { class: "pde-label" }, "Video order"));
    box.appendChild(orderList("videos", itemsOf(ctx.videos, "videos"), function (ids) { v.order = ids; }));
  }
  var BUILD = { theme: themeTab, banner: bannerTab, photo: photoTab, layout: layoutTab, sections: sectionsTab, grid: gridTab };

  /* ── the panel ────────────────────────────────────────────────────────── */
  var CSS = [
    ".pde-scrim{position:fixed;inset:0;z-index:2147483090;background:rgba(2,3,10,.7);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}",
    ".pde-scrim[hidden]{display:none}",
    ".pde{position:fixed;top:0;right:0;bottom:0;z-index:2147483100;width:min(620px,100vw);display:flex;flex-direction:column;background:#070913;color:#F2F4FA;border-left:1px solid rgba(255,255,255,.09);box-shadow:-12px 0 40px rgba(0,0,0,.55);font:14px/1.45 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
    ".pde[hidden]{display:none}",
    ".pde-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;border-bottom:1px solid rgba(255,255,255,.09)}",
    ".pde-head h2{margin:0;font-size:17px;font-weight:800;text-align:center;flex:1}",
    ".pde button{font:inherit;cursor:pointer;color:#F2F4FA}",
    ".pde-hb{height:36px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);font-weight:700!important}",
    ".pde-hb.pde-save{border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070F!important;font-weight:800!important}",
    ".pde button:disabled{opacity:.4;cursor:default}",
    ".pde button:focus-visible,.pde input:focus-visible,.pde a:focus-visible,.pde-pad:focus-visible{outline:2px solid #22D3EE;outline-offset:2px}",
    ".pde-scroll{flex:1;overflow-y:auto;padding:0 14px 20px;overscroll-behavior:contain}",
    ".pde-stick{position:sticky;top:0;z-index:3;background:#070913;margin:0 -14px;padding:12px 14px 10px;border-bottom:1px solid rgba(255,255,255,.09)}",
    ".pde-views{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:13px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);margin-bottom:10px}",
    ".pde-views button{height:34px;border-radius:10px;border:0;background:transparent;font-weight:800!important;font-size:13px!important;color:#8A93AD!important;display:flex;align-items:center;justify-content:center;gap:6px}",
    ".pde-views button svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8}",
    ".pde-views button[aria-pressed=true]{background:linear-gradient(90deg,#22D3EE,#7C5CFF);color:#05070F!important}",
    ".pde-stage{display:flex;justify-content:center}",
    ".pde-preview{position:relative;width:100%;border-radius:16px;border:1px solid rgba(255,255,255,.09);background:#0b0f22;overflow:hidden;transition:width .25s}",
    ".pde[data-view=phone] .pde-preview{width:390px;max-width:100%}",
    ".pde[data-view=phone] .pde-preview{width:230px}",
    ".pv-tag{position:absolute;right:8px;top:8px;z-index:3;font:800 9px/1 system-ui,sans-serif;letter-spacing:.16em;color:rgba(255,255,255,.8);background:rgba(0,0,0,.45);padding:4px 8px;border-radius:8px}",
    ".pv-ban{position:relative;height:80px;overflow:hidden}",
    ".pv-img{position:absolute;inset:0;background-size:cover;transition:transform .15s}",
    ".pv-ov{position:absolute;inset:0;background:#000}.pv-fe{position:absolute;inset:0;pointer-events:none}",
    ".pv-av{position:absolute;z-index:2;left:12px;top:46px;box-sizing:border-box;display:block}",
    ".pv-av i{display:block;width:100%;height:100%;background:center/cover no-repeat}",
    ".pde-preview[data-layout=classic] .pv-av,.pde-preview[data-layout=magazine] .pv-av{left:50%;transform:translateX(-50%)}",
    ".pde-preview[data-layout=side] .pv-av{left:auto;right:12px}",
    ".pde-preview[data-layout=minimal] .pv-av{transform:scale(.7);transform-origin:left top}",
    ".pv-in{padding:28px 12px 12px}",
    ".pde-preview[data-layout=classic] .pv-in,.pde-preview[data-layout=magazine] .pv-in{text-align:center}",
    ".pde-preview[data-layout=split] .pv-in{padding-left:45%}",
    ".pv-name{display:block;font:900 15px/1.2 system-ui,sans-serif}.pde-preview[data-layout=magazine] .pv-name{font-size:19px}",
    ".pv-theme{font-size:11px;color:#8A93AD}",
    ".pv-sec{display:flex;flex-direction:column;gap:6px;margin-top:10px;text-align:left}",
    ".pv-sec>div{min-height:18px;border-radius:7px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);font:700 10px/18px system-ui,sans-serif;color:#C9D1E6;padding:0 8px}",
    ".pv-grid{display:grid;padding:4px 0}.pv-grid i{display:block;height:14px;border-radius:3px;background:rgba(34,211,238,.18)}",
    ".pde-tabs{display:flex;gap:6px;overflow-x:auto;margin:12px -14px 0;padding:0 14px}",   // its scrollbar is the app's one rule (checkScrollbars S4)
    ".pde-tab{flex:none;height:38px;padding:0 14px;border-radius:19px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);font-weight:700!important;font-size:13px!important;color:#8A93AD!important;white-space:nowrap}",
    ".pde-tab[aria-selected=true]{color:#05070F!important;border-color:transparent;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF)}",
    ".pde-body{padding:4px 0 0}",
    ".pde-field{border:0;margin:0 0 12px;padding:0}",
    ".pde-field legend,.pde-label{display:block;font:800 11px/1.4 system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#22D3EE;margin:16px 0 8px}",
    ".pde-choices,.pde-shapes,.pde-themes{display:flex;flex-wrap:wrap;gap:8px}",
    ".pde-themes{flex-direction:column;gap:6px}",
    ".pde-choice,.pde-check{display:inline-flex;align-items:center;gap:6px}",
    ".pde-choices .pde-choice,.pde-themes .pde-choice{min-height:40px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03)}",
    ".pde-choice:has(input:checked){border-color:rgba(34,211,238,.6);background:rgba(34,211,238,.08)}",
    ".pde-choice input{accent-color:#22D3EE}",
    ".pde-range{display:grid;grid-template-columns:1fr auto;gap:8px 10px;align-items:center;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03)}",
    ".pde-range label{font-weight:700;color:#F2F4FA}",
    ".pde-range input[type=range]{grid-column:1/-1;grid-row:2}",
    ".pde-out{grid-column:2;grid-row:1;font:800 12px system-ui,sans-serif;color:#22D3EE;background:rgba(34,211,238,.1);padding:3px 9px;border-radius:9px;min-width:48px;text-align:center}",
    ".pde input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:24px;background:transparent;margin:0}",
    ".pde input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,#22D3EE,#7C5CFF) 0/var(--p,0%) 100% no-repeat,rgba(255,255,255,.12)}",
    ".pde input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:#fff;margin-top:-8px;box-shadow:0 0 0 4px rgba(34,211,238,.25),0 2px 6px rgba(0,0,0,.5)}",
    ".pde input[type=range]::-moz-range-track{height:6px;border-radius:3px;background:rgba(255,255,255,.12)}",
    ".pde input[type=range]::-moz-range-progress{height:6px;border-radius:3px;background:linear-gradient(90deg,#22D3EE,#7C5CFF)}",
    ".pde input[type=range]::-moz-range-thumb{width:22px;height:22px;border:0;border-radius:50%;background:#fff}",
    ".pde-pad{position:relative;width:220px;max-width:100%;height:110px;border-radius:12px;background:linear-gradient(135deg,#1a2350,#0c1030);border:1px solid rgba(255,255,255,.15);touch-action:none;cursor:crosshair}",
    ".pde-pad-dot{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#22D3EE;box-shadow:0 0 0 2px #050814}",
    ".pde-shape{display:inline-flex;flex-direction:column;align-items:center;gap:4px;width:80px;padding:8px 4px;border-radius:12px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03)}",
    ".pde-shape[aria-pressed=true]{border-color:#22D3EE;color:#22D3EE!important}",
    ".pde-shape-sample{display:block;width:34px;height:34px;background:linear-gradient(135deg,#22D3EE,#7C5CFF)}",
    ".pde-layout{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;margin-bottom:8px;padding:10px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03)}",
    ".pde-layout:has(input:checked){border-color:rgba(34,211,238,.6)}",
    ".pde-layout .pde-note{grid-column:2;margin:0}",
    ".pde-note{color:#8A93AD;font-size:13px;margin:8px 0 10px}",
    ".pde-read{color:#C9D1E6;font-size:13px}",
    ".pde-link{color:#22D3EE}",
    ".pde-h{font:800 11px/1.4 system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#22D3EE;margin:16px 0 8px}",
    ".pde-order{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:8px}",
    ".pde-row{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 4px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.09);user-select:none;-webkit-user-select:none;transition:box-shadow .15s}",
    ".pde-row.is-drag{position:relative;z-index:4;box-shadow:0 10px 26px rgba(0,0,0,.6);border-color:rgba(34,211,238,.5);background:#111734;transition:none}",
    ".pde-row-name{flex:1;min-width:0;font-weight:700;overflow-wrap:anywhere}",
    ".pde-row:has(.pde-show:not(:checked)) .pde-row-name{color:#8A93AD;text-decoration:line-through}",
    ".pde-handle{flex:none;width:34px;height:40px;border:0;background:none;display:grid;place-items:center;cursor:grab;color:#8A93AD!important;touch-action:none}",
    ".pde-handle svg{width:16px;height:16px;fill:currentColor}",
    ".pde-move{flex:none;width:36px;height:36px;border-radius:11px;border:1px solid rgba(255,255,255,.09);background:#121733;display:grid;place-items:center}",
    ".pde-move svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2}",
    ".pde-check{font-size:0}",
    ".pde-show{-webkit-appearance:none;appearance:none;flex:none;width:46px;height:26px;border-radius:13px;margin:0;position:relative;background:rgba(255,255,255,.14);cursor:pointer;transition:background .2s}",
    ".pde-show::after{content:\"\";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:10px;background:#fff;transition:transform .2s}",
    ".pde-show:checked{background:linear-gradient(90deg,#22D3EE,#7C5CFF)}.pde-show:checked::after{transform:translateX(20px)}",
    ".pde-empty{color:#8A93AD}",
    ".pde-foot{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px calc(16px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.09);background:#070913}",
    ".pde-status{flex:1 1 100%;margin:0;min-height:1.3em;color:#8A93AD;font-size:12px}",
    ".pde-status[data-kind=err]{color:#FF8FA3}.pde-status[data-kind=ok]{color:#22D3EE}",
    ".pde-foot>button{flex:1;height:44px;border-radius:13px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);font-weight:800!important}",
    ".pde-cfs{position:absolute;inset:0;z-index:8;background:rgba(0,0,0,.45)}",
    ".pde-cf{position:absolute;left:0;right:0;bottom:0;z-index:9;border-radius:22px 22px 0 0;border-top:1px solid rgba(34,211,238,.35);background:#0B0F22;padding:16px 16px calc(22px + env(safe-area-inset-bottom,0px))}",
    ".pde-cf b{display:block;font-size:17px;font-weight:900;margin-bottom:4px}.pde-cf p{margin:0 0 14px;color:#C9D1E6}",
    ".pde-cf .pde-cfrow{display:flex;gap:8px}.pde-cf .pde-cfrow button{flex:1;height:46px;border-radius:13px;font-weight:800!important;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.05)}",
    ".pde-cf .pde-cfrow .pde-dan{border:0;background:linear-gradient(90deg,#FF5C7A,#E0457B);color:#fff}",
    ".pde-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483120;background:#111734;border:1px solid rgba(34,211,238,.4);padding:9px 14px;border-radius:12px;font:700 13px system-ui,sans-serif;color:#F2F4FA;pointer-events:none}",
    "@media (max-width:700px){.pde{width:100vw;border-left:0}}",
    "@media (prefers-reduced-motion: reduce){.pde-preview,.pv-img,.pde-show,.pde-show::after{transition:none}}"
  ].join("\n");
  function injectStyle() {
    if (doc.getElementById("bf-profile-editor-style")) return;
    var st = el("style", { id: "bf-profile-editor-style" });
    st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  function showTab(id) {
    var body = q(".pde-body");
    body.innerHTML = "";
    var box = el("div", { role: "tabpanel", id: "pde-panel-" + id, "aria-labelledby": "pde-tab-" + id, class: "pde-tabpanel" });
    BUILD[id](box);
    body.appendChild(box);
    Array.prototype.forEach.call(panel.querySelectorAll(".pde-tab"), function (t) {
      var on = t.getAttribute("data-tab") === id;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
    });
    panel.setAttribute("data-tab", id);
  }
  var DESK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
  var PHONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>';
  function build() {
    injectStyle();
    scrim = el("div", { class: "pde-scrim", id: "pdeScrim" });
    scrim.hidden = true;
    scrim.addEventListener("click", function () { cancel(); });
    doc.body.appendChild(scrim);
    panel = el("aside", { class: "pde", id: "pdEditor", role: "dialog", "aria-modal": "true", "aria-labelledby": "pdeTitle", "data-view": view });
    panel.hidden = true;
    var head = el("div", { class: "pde-head" });
    var close = el("button", { type: "button", class: "pde-close pde-hb", id: "pdeCancel", "data-act": "close" }, "Cancel");
    var save = el("button", { type: "button", class: "pde-save pde-hb", id: "pdeSave", "data-act": "save" }, "Save");
    head.appendChild(close);
    head.appendChild(el("h2", { id: "pdeTitle" }, "More design options"));
    head.appendChild(save);
    panel.appendChild(head);
    var scroll = el("div", { class: "pde-scroll" });
    var stick = el("div", { class: "pde-stick" });
    var views = el("div", { class: "pde-views", role: "group", "aria-label": "Preview size" });
    ["desktop", "phone"].forEach(function (v) {
      var b = el("button", { type: "button", "data-view": v, "aria-pressed": v === view ? "true" : "false" });
      b.innerHTML = v === "desktop" ? DESK : PHONE;
      b.appendChild(doc.createTextNode(v === "desktop" ? "Desktop" : "Phone"));
      b.addEventListener("click", function () { setView(v); });
      views.appendChild(b);
    });
    stick.appendChild(views);
    var stage = el("div", { class: "pde-stage" });
    frame = el("div", { class: "pde-preview", role: "img", "aria-label": "Live preview of your public profile, as visitors see it" });
    frame.innerHTML = '<span class="pv-tag" aria-hidden="true">LIVE PREVIEW</span><div class="pv-ban"><div class="pv-img"></div><div class="pv-ov"></div><div class="pv-fe"></div></div>' +
      '<span class="pv-av"><i></i></span><div class="pv-in"><b class="pv-name"></b><span class="pv-theme"></span><div class="pv-sec"></div></div>';
    stage.appendChild(frame);
    stick.appendChild(stage);
    var tabs = el("div", { class: "pde-tabs", role: "tablist", "aria-label": "More design options" });
    TABS.forEach(function (t) {
      var b = el("button", { type: "button", role: "tab", class: "pde-tab", id: "pde-tab-" + t.id, "data-tab": t.id, "aria-controls": "pde-panel-" + t.id }, t.label);
      b.addEventListener("click", function () { showTab(t.id); });
      b.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        var i = TABS.map(function (x) { return x.id; }).indexOf(t.id), j = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
        showTab(TABS[j].id);
        panel.querySelector("#pde-tab-" + TABS[j].id).focus();
      });
      tabs.appendChild(b);
    });
    stick.appendChild(tabs);
    scroll.appendChild(stick);
    scroll.appendChild(el("div", { class: "pde-body" }));
    panel.appendChild(scroll);
    var foot = el("div", { class: "pde-foot" });
    foot.appendChild(el("p", { class: "pde-status", role: "status", "aria-live": "polite" }));
    var discard = el("button", { type: "button", "data-act": "discard" }, "Discard");
    var reset = el("button", { type: "button", "data-act": "reset" }, "Reset profile design");
    save.addEventListener("click", function () { doSave().then(function (ok) { if (ok) { closePanel(); toast(MSG.saved); } }); });
    discard.addEventListener("click", doDiscard);
    reset.addEventListener("click", doReset);
    foot.appendChild(discard); foot.appendChild(reset);
    panel.appendChild(foot);
    close.addEventListener("click", function () { cancel(); });
    panel.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      e.preventDefault(); e.stopPropagation();
      if (q(".pde-cf")) closeAsk(); else cancel();
    });
    doc.body.appendChild(panel);
  }
  function setView(v) {
    view = v === "phone" ? "phone" : "desktop";
    panel.setAttribute("data-view", view);
    Array.prototype.forEach.call(panel.querySelectorAll(".pde-views button"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-view") === view ? "true" : "false"); });
  }
  /* PIFX 2026-12-21: the question sheet inside the panel (Cancel with changes, Reset). BEFORE: none */
  function ask(title, text, no, yes, act) {
    closeAsk();
    askFrom = doc.activeElement;   // PIFX 2026-12-21: focus goes back here when the question closes. BEFORE: none
    var cs = el("div", { class: "pde-cfs" }), cf = el("div", { class: "pde-cf", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "pdeCfT" });
    cf.appendChild(el("b", { id: "pdeCfT" }, title)); cf.appendChild(el("p", null, text));
    var row = el("div", { class: "pde-cfrow" }), bNo = el("button", { type: "button", class: "pde-keep" }, no), bYes = el("button", { type: "button", class: "pde-dan" }, yes);
    row.appendChild(bNo); row.appendChild(bYes); cf.appendChild(row);
    cs.addEventListener("click", closeAsk);
    bNo.addEventListener("click", closeAsk);
    bYes.addEventListener("click", function () { closeAsk(); act(); });
    panel.appendChild(cs); panel.appendChild(cf);
    bNo.focus();
  }
  /* PIFX 2026-12-21: closing the question puts focus back in the panel (on what asked it, else Cancel), so Escape and the keys
     still reach the panel. BEFORE: focus fell to the page with the question's buttons */
  var askFrom = null;
  function closeAsk() {
    var had = q(".pde-cf"), inside = had && had.contains(doc.activeElement);
    ["pde-cf", "pde-cfs"].forEach(function (c) { var n = q("." + c); if (n) n.remove(); });
    if (had && (inside || doc.activeElement === doc.body) && panel && !panel.hidden) {
      var t = askFrom && askFrom.isConnected && panel.contains(askFrom) ? askFrom : q("#pdeCancel");
      if (t) t.focus();
    }
    askFrom = null;
  }
  function toast(t) {
    var n = doc.createElement("div"); n.className = "pde-toast"; n.setAttribute("role", "status"); n.textContent = t;
    doc.body.appendChild(n); setTimeout(function () { n.remove(); }, 2200);
  }
  function cancel() {
    if (!panel || panel.hidden) return;
    if (dirty()) { ask("Discard your changes?", "You have changes that are not saved.", "Keep editing", "Discard changes", function () { doDiscard(); closePanel(); }); return; }
    closePanel();
  }

  /* ── saving ───────────────────────────────────────────────────────────── */
  /* A request to the API's one base (BFTheme.apiOrigin, the Railway
     backend), signed in as the member: a Promise of { ok, status, body }. */
  function send(path, method, body) {
    var token = null;
    try { token = window.localStorage.getItem("bf_token"); } catch (e) { token = null; }
    var opts = { method: method, headers: { "Authorization": "Bearer " + token } };
    if (body !== undefined) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    if (!window.BFTheme || !window.BFTheme.apiOrigin()) return Promise.reject(new Error("no API address"));
    return window.fetch(window.BFTheme.apiOrigin() + path, opts).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (b) { return { ok: res.ok, status: res.status, body: b }; });
    });
  }
  function startFrom(design) {
    saved = design ? clone(design) : null;
    draft = D().normalise(saved) || clone(D().DEFAULT);
    themeChoice = draft.theme ? "saved" : "original";
    base = JSON.stringify(draft); resetPending = false;   // PIFX 2026-12-21. BEFORE: no record of the saved draft
    paintDirty();
  }
  function doSave() {
    say("Saving...", "info");
    /* PIFX 2026-12-21: a Reset that is saved as it is puts the profile back on the default design (the old Reset's request);
       anything changed after it is saved as a design. BEFORE: Reset reset at once, on its second press */
    if (resetPending && JSON.stringify(draft) === JSON.stringify(D().normalise(null) || D().DEFAULT)) return serverReset();
    return send("/api/bfp/profile/design", "PUT", { design: draft }).then(function (r) {
      if (!r.ok) { say("Not saved: " + ((r.body && r.body.error) || "the server refused it") + ".", "err"); return false; }
      photoUrl = r.body.design_photo_url || null;
      ctx.savedPhotoUrl = photoUrl;   // PIFX 2026-12-21: Discard goes back to this photo. BEFORE: the photo of the first open
      startFrom(r.body.profile_design);
      themeRows = themeRowsFrom(lastThemes);
      showTab(panel.getAttribute("data-tab") || "theme");
      if (ctx.onSaved) ctx.onSaved(saved, photoUrl);
      say(MSG.saved, "ok");
      post();
      return true;
    }, function () { say("Not saved: the server could not be reached.", "err"); return false; });
  }
  function doDiscard() {
    startFrom(saved);
    photoUrl = ctx.savedPhotoUrl || photoUrl;
    themeRows = themeRowsFrom(lastThemes);
    showTab(panel.getAttribute("data-tab") || "theme");
    closeAsk();
    say(MSG.discarded, "info");
    post();
    paintDirty();
  }
  /* PIFX 2026-12-21: Reset asks first, then puts the default design in the draft; Discard still undoes it until Save.
     BEFORE: pressed twice, it reset the saved design at once */
  function doReset() {
    ask("Reset profile design?", "Everything in this panel goes back to the BizForce default. You can still Discard before you Save.", "Keep my design", "Reset", function () {
      draft = D().normalise(null) || clone(D().DEFAULT);
      themeChoice = "original";
      resetPending = true;
      showTab(panel.getAttribute("data-tab") || "theme");
      changed();
      say(MSG.resetDraft, "info");
    });
    return Promise.resolve(false);
  }
  function serverReset() {
    return send("/api/bfp/profile/design", "DELETE").then(function (r) {
      if (!r.ok) { say("Not reset: " + ((r.body && r.body.error) || "the server refused it") + ".", "err"); return false; }
      photoUrl = null;
      ctx.savedPhotoUrl = null;
      startFrom(null);
      themeRows = themeRowsFrom(lastThemes);
      showTab(panel.getAttribute("data-tab") || "theme");
      if (ctx.onSaved) ctx.onSaved(null, null);
      say(MSG.reset, "ok");
      post();
      return true;
    }, function () { say("Not reset: the server could not be reached.", "err"); return false; });
  }

  /* The looks to choose from: the original, the saved profile theme, the
     member's own saved themes, and the presets. */
  var lastThemes = [];
  function themeRowsFrom(themes) {
    var rows = [{ key: "original", name: "The original look", theme: null }];
    if (saved && saved.theme) rows.push({ key: "saved", name: "My saved profile theme", theme: saved.theme, photo_url: ctx.savedPhotoUrl || null });
    (themes || []).forEach(function (t) {
      if (t && typeof t.id === "string" && t.theme) rows.push({ key: "mine-" + t.id, name: String(t.name || "Untitled"), theme: t.theme, photo_url: t.photo_url || null });
    });
    var T = window.BFTheme;
    ((T && T.PRESETS) || []).forEach(function (p) { if (p.id !== "original") rows.push({ key: "preset-" + p.id, name: p.name + " (preset)", theme: p.theme }); });
    return rows;
  }

  function openPanel() {
    if (!ctx) return;
    if (!panel) build();
    if (panel.hidden) opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;   // PIFX 2026-12-21: focus goes back here on close. BEFORE: none
    startFrom(saved);
    photoUrl = ctx.savedPhotoUrl || null;
    themeRows = themeRowsFrom(lastThemes);
    panel.hidden = false;
    scrim.hidden = false;
    closeAsk();
    /* PIFX 2026-12-21: Back acts as Cancel. BEFORE: Back left the page */
    /* PIFX 2026-12-21: opened from Edit profile, whose sheet has just closed with its own Back still on the way, the panel waits
       for that Back to land before it adds its own step; else that Back would be taken for the member's and close the panel at
       once. BEFORE: the step was added at once */
    if (!histPushed) {
      var pushOwn = function () { if (panel && !panel.hidden && !histPushed) { try { history.pushState({ bfPde: true }, ""); histPushed = true; } catch (e) { /* none */ } } };
      if (history.state && history.state.pfsh) {
        var landed = false, once = function () { if (landed) return; landed = true; window.removeEventListener("popstate", once); setTimeout(pushOwn, 0); };
        window.addEventListener("popstate", once);
        setTimeout(once, 600);   // the sheet's Back never came: the step is added all the same
      } else pushOwn();
    }
    showTab("theme");
    say("Changes show in the preview. Save to show them to visitors.", "info");
    var t = panel.querySelector("#pde-tab-theme");
    if (t) t.focus();
    post();
    send("/api/themes", "GET").then(function (r) {
      if (!r.ok || !r.body || !Array.isArray(r.body.themes)) return;
      lastThemes = r.body.themes;
      themeRows = themeRowsFrom(lastThemes);
      if (panel.getAttribute("data-tab") === "theme") showTab("theme");
    }, function () { /* the saved looks stay out; the presets are there */ });
  }
  window.addEventListener("popstate", function () {
    if (!histPushed || !panel || panel.hidden) return;
    histPushed = false;
    if (dirty()) { try { history.pushState({ bfPde: true }, ""); histPushed = true; } catch (e) { /* none */ } cancel(); return; }
    closePanel();
  });
  function closePanel() {
    if (!panel) return;
    closeAsk();
    panel.hidden = true;
    if (scrim) scrim.hidden = true;
    if (histPushed) { histPushed = false; try { history.back(); } catch (e) { /* none */ } }
    /* PIFX 2026-12-21: focus goes back to what opened the panel (Edit profile's More design options), else to the page's
       button. BEFORE: always to the page's button, which PID hid, so focus was lost */
    /* PIFX 2026-12-21: else the profile's Edit button, which opened the sheet; the first that can take focus (one in a closed
       sheet cannot) */
    var tries = [opener, doc.getElementById("pfsEdit"), doc.getElementById("editBtn"), doc.getElementById("customiseBtn")];
    opener = null;
    for (var i = 0; i < tries.length; i++) { var x = tries[i]; if (x && x.isConnected && !x.closest("[hidden]")) { x.focus(); if (doc.activeElement === x) break; } }
  }
  var opener = null;

  /* mount({ userId, name, saved, savedPhotoUrl, grid: [{ id, title }], videos: [{ id, title }], onSaved(design, photoUrl) }) */
  function mount(opts) {
    if (!window.BFProfileDesign) return false;
    ctx = opts || {};
    saved = ctx.saved ? clone(ctx.saved) : null;
    /* PID 2026-12-20: the panel opens from the Edit profile sheet's "More design options" row (scripts/bf-profile-sheet.js);
       the separate Customise profile button stays hidden, as the owner decided. BEFORE: mount showed that button and gave it
       openPanel. */
    var b = doc.getElementById("customiseBtn");
    if (b) { b.hidden = true; b.onclick = openPanel; }
    return true;
  }

  window.BFProfileEditor = {
    mount: mount, open: openPanel, close: closePanel, TABS: TABS, MSG: MSG,
    draft: function () { return draft ? clone(draft) : null; },
    saved: function () { return saved ? clone(saved) : null; },
    save: doSave, discard: doDiscard, reset: doReset, setView: setView, showTab: function (id) { showTab(id); },
    cancel: cancel, dirty: function () { return dirty(); }   // PIFX 2026-12-21. BEFORE: none
  };
})();
