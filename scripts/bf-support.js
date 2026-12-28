/* ══════════════════════════════════════════════════════════════════════════
   BF SUPPORT — members supporting each other.

   On the support page (bizforceai.net/support/<username>, served with the
   member already filled in by the backend's lib/supportPage.js), and as a
   block on the public profile, the storefront and the card:
     - the member's support links, each a button that opens the provider in a
       new tab (rel="noopener noreferrer") under the provider's disclaimer.
       The URLs arrive rebuilt by the server from provider and handle; one
       that is not https is not drawn;
     - "Support with BizCash" for a signed-in member who is not the page's
       owner: an amount and an optional note (140 characters, seen only by
       the two members), a confirm step, then POST /api/wallet/support. A
       signed-out visitor gets "Sign in to support with BizCash", which comes
       back to this page after sign-in (bf_return_to, as the storefront does);
     - on the support page: Share (the device's share sheet, or the link
       copied: "Link copied") and a QR code of the page's own URL, drawn with
       the card's QR library.
   For the member themself: "Your support link" with Copy and Share, and the
   support settings (links, headline, the page switch, discovery).

   Everything a member typed is drawn with textContent, never as HTML.
   ══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  "use strict";

  var API = (typeof root.API_URL === "string" && root.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var SITE = "https://bizforceai.net";
  var USERNAME = /^[a-z0-9_-]{1,40}$/i;

  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  /* The blocks' look where they sit inside another page (the support page
     carries its own stylesheet). Scoped to the .sup-* classes. */
  function injectCss() {
    if (document.getElementById("bfSupportCss") || document.getElementById("supportPage")) return;
    var st = document.createElement("style");
    st.id = "bfSupportCss";
    st.textContent =
      ".sup-title{font-size:1.05rem;margin:0 0 10px}" +
      ".sup-links{list-style:none;padding:0;margin:0 0 12px;display:grid;gap:10px}" +
      ".sup-link{display:inline-block;padding:9px 14px;border-radius:10px;background:#2b3a8f;color:#fff;font-weight:600;text-decoration:none}" +
      ".sup-disclaimer{display:block;font-size:.8rem;opacity:.75;margin-top:4px}" +
      ".sup-box{border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:14px;margin-top:10px}" +
      ".sup-box input,.sup-box textarea,.sup-link-row input,.sup-link-row select{width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.25);color:inherit;font:inherit;margin-top:6px}" +
      ".sup-btn{margin-top:10px;padding:9px 14px;border-radius:10px;border:1px solid #4a5ab8;background:#2b3a8f;color:#fff;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;display:inline-block}" +
      ".sup-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}" +
      ".sup-status{min-height:1.3em;margin:6px 0 0;font-size:.88rem}" +
      ".sup-own-url{word-break:break-all}" +
      ".sup-toggle{display:flex;gap:8px;align-items:center;margin-top:10px}" +
      ".sup-link:focus-visible,.sup-btn:focus-visible{outline:2px solid #f7dd8a;outline-offset:2px}";
    document.head.appendChild(st);
  }
  injectCss();
  function supportUrl(username) { return SITE + "/support/" + encodeURIComponent(String(username).toLowerCase()); }

  /* The link copied to the clipboard, or by a hidden textarea where the
     Clipboard API is missing (the card editor's fallback). */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error("copy refused"));
    });
  }
  /* The device's share sheet when it has one; otherwise the link is copied. */
  function share(url, title, status) {
    if (navigator.share) {
      return navigator.share({ title: title, url: url }).then(function () { status.textContent = ""; }, function (e) {
        if (e && e.name === "AbortError") return;
        return copyText(url).then(function () { status.textContent = "Link copied"; }, function () { status.textContent = "Copy this link: " + url; });
      });
    }
    return copyText(url).then(function () { status.textContent = "Link copied"; }, function () { status.textContent = "Copy this link: " + url; });
  }

  /* ── the links ─────────────────────────────────────────────────────────── */
  function linkList(links) {
    var ul = el("ul", { "class": "sup-links" });
    (links || []).forEach(function (l) {
      if (!l || typeof l.url !== "string" || l.url.indexOf("https://") !== 0) return;
      var li = el("li");
      var a = el("a", { "class": "sup-link", href: l.url, target: "_blank", rel: "noopener noreferrer" }, "Support on " + l.label);
      li.appendChild(a);
      li.appendChild(el("span", { "class": "sup-disclaimer" }, l.disclaimer));
      ul.appendChild(li);
    });
    return ul;
  }

  /* ── BizCash support ───────────────────────────────────────────────────── */
  /* parts: { form, amount, note, confirm, confirmText, confirmBtn, cancelBtn, status, signIn } */
  function wireBizCash(parts, member) {
    var pending = null;
    if (!token()) {
      parts.form.hidden = true;
      parts.signIn.hidden = false;
      parts.signIn.addEventListener("click", function () { try { localStorage.setItem("bf_return_to", window.location.href); } catch (e) {} });
      return;
    }
    parts.signIn.hidden = true;
    parts.form.hidden = false;
    parts.form.addEventListener("submit", function (e) {
      e.preventDefault();
      var amount = Number(parts.amount.value);
      if (!Number.isInteger(amount) || amount < 1) { parts.status.textContent = "Enter a whole number of BFC, 1 or more."; return; }
      pending = { amount: amount, note: parts.note.value };
      parts.confirmText.textContent = "Send " + amount.toLocaleString("en-US") + " BFC to " + member.displayName + " (@" + member.username + ") as support?";
      parts.form.hidden = true;
      parts.confirm.hidden = false;
      parts.status.textContent = "";
      parts.confirmBtn.focus();
    });
    parts.cancelBtn.addEventListener("click", function () {
      pending = null;
      parts.confirm.hidden = true;
      parts.form.hidden = false;
      parts.amount.focus();
    });
    parts.confirmBtn.addEventListener("click", function () {
      if (!pending) return;
      var send = pending;
      pending = null;
      parts.confirmBtn.disabled = true;
      parts.status.textContent = "Sending…";
      fetch(API + "/api/wallet/support", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token() },
        body: JSON.stringify({ username: member.username, amount: send.amount, note: send.note })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; });
      }).then(function (res) {
        if (!res.ok) {
          parts.status.textContent = (res.d && res.d.error) || ("Support could not be sent (error " + res.status + "). Nothing was sent.");
          return;
        }
        parts.status.textContent = "Sent " + send.amount.toLocaleString("en-US") + " BFC to @" + member.username + " as support. Thank you.";
        parts.amount.value = ""; parts.note.value = "";
      }, function () {
        parts.status.textContent = "BizForce could not be reached just now. Nothing was sent.";
      }).then(function () {
        parts.confirmBtn.disabled = false;
        parts.confirm.hidden = true;
        parts.form.hidden = false;
      });
    });
  }

  /* Is the signed-in visitor this member? Asked of the server, so no id is
     ever compared in the page. Resolves false when signed out. */
  function isOwn(username) {
    if (!token()) return Promise.resolve(false);
    return fetch(API + "/api/support/me", { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return !!(d && d.support_url && d.support_url === supportUrl(username)); }, function () { return false; });
  }

  /* ── the support page ──────────────────────────────────────────────────── */
  function supportPage(main) {
    if (main.getAttribute("data-state") === "shell") {
      var u = new URLSearchParams(window.location.search).get("u");
      if (u && USERNAME.test(u)) window.location.replace("/support/" + encodeURIComponent(u.toLowerCase()));
      return;
    }
    if (main.getAttribute("data-state") !== "on") return;
    var member = { username: main.getAttribute("data-username"), displayName: main.getAttribute("data-display-name") };
    var url = main.getAttribute("data-support-url");
    var shareStatus = document.getElementById("supShareStatus");
    document.getElementById("supShareBtn").addEventListener("click", function () { share(url, "Support " + member.displayName + " on BizForce", shareStatus); });
    document.getElementById("supCopyBtn").addEventListener("click", function () {
      copyText(url).then(function () { shareStatus.textContent = "Link copied"; }, function () { shareStatus.textContent = "Copy this link: " + url; });
    });
    var canvas = document.getElementById("supQr");
    if (root.QRCode && canvas) root.QRCode.toCanvas(canvas, url, { width: 148, margin: 1 }, function () {});
    var parts = {
      form: document.getElementById("supBfcForm"), amount: document.getElementById("supAmount"), note: document.getElementById("supNote"),
      confirm: document.getElementById("supConfirm"), confirmText: document.getElementById("supConfirmText"),
      confirmBtn: document.getElementById("supConfirmBtn"), cancelBtn: document.getElementById("supCancelBtn"),
      status: document.getElementById("supBfcStatus"), signIn: document.getElementById("supSignIn")
    };
    isOwn(member.username).then(function (own) {
      if (own) {
        parts.form.hidden = true; parts.signIn.hidden = true;
        parts.status.textContent = "This is your support page. Share it with the buttons below.";
        return;
      }
      wireBizCash(parts, member);
    });
  }

  /* ── the block on the profile, storefront and card ─────────────────────────
     opts: { username, displayName, links, bizcash: true|false }. Draws nothing
     when there are no links and no BizCash to offer. */
  function mountPublic(container, opts) {
    if (!container) return;
    container.textContent = "";
    var links = (opts.links || []).filter(function (l) { return l && typeof l.url === "string" && l.url.indexOf("https://") === 0; });
    var canBizCash = opts.bizcash === true && opts.username && USERNAME.test(opts.username);
    if (!links.length && !canBizCash) { container.hidden = true; return; }
    container.hidden = false;
    container.appendChild(el("h2", { "class": "sup-title" }, "Support " + (opts.displayName || "this member")));
    if (links.length) container.appendChild(linkList(links));
    if (!canBizCash) return;
    isOwn(opts.username).then(function (own) {
      if (own) return;
      var box = el("div", { "class": "sup-box" });
      var signIn = el("a", { "class": "sup-btn", href: "/app.html" }, "Sign in to support with BizCash");
      var form = el("form"); form.hidden = true;
      var id = "sup" + Math.random().toString(36).slice(2, 8);
      form.appendChild(el("label", { "for": id + "A" }, "Amount (BFC)"));
      var amount = el("input", { id: id + "A", type: "number", min: "1", step: "1", inputmode: "numeric", required: "" });
      form.appendChild(amount);
      form.appendChild(el("label", { "for": id + "N" }, "Note (optional, 140 characters, only you and this member see it)"));
      var note = el("input", { id: id + "N", type: "text", maxlength: "140", autocomplete: "off" });
      form.appendChild(note);
      form.appendChild(el("button", { type: "submit", "class": "sup-btn" }, "Support with BizCash"));
      var confirm = el("div"); confirm.hidden = true;
      var confirmText = el("p");
      var row = el("div", { "class": "sup-row" });
      var confirmBtn = el("button", { type: "button", "class": "sup-btn" }, "Send");
      var cancelBtn = el("button", { type: "button", "class": "sup-btn" }, "Cancel");
      row.appendChild(confirmBtn); row.appendChild(cancelBtn);
      confirm.appendChild(confirmText); confirm.appendChild(row);
      var status = el("p", { "class": "sup-status", role: "status", "aria-live": "polite" });
      [signIn, form, confirm, status].forEach(function (n) { box.appendChild(n); });
      box.appendChild(el("a", { href: supportUrl(opts.username) }, "Open @" + opts.username + "'s support page"));
      container.appendChild(box);
      wireBizCash({ form: form, amount: amount, note: note, confirm: confirm, confirmText: confirmText, confirmBtn: confirmBtn,
        cancelBtn: cancelBtn, status: status, signIn: signIn }, { username: opts.username, displayName: opts.displayName || opts.username });
    });
  }

  /* ── "Your support link", on the member's own profile, card and wallet ──── */
  function mountOwnLink(container) {
    if (!container || !token()) return;
    fetch(API + "/api/support/me", { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        container.textContent = "";
        if (!d || !d.support_url) { container.hidden = true; return; }
        container.hidden = false;
        container.appendChild(el("h3", { "class": "sup-title" }, "Your support link"));
        var a = el("a", { href: d.support_url, "class": "sup-own-url" }, d.support_url);
        container.appendChild(a);
        if (!d.page_live) container.appendChild(el("p", { "class": "sup-disclaimer" }, "Your support page is off. Add a support link or turn it on in your profile's Support links."));
        var row = el("div", { "class": "sup-row" });
        var copy = el("button", { type: "button", "class": "sup-btn" }, "Copy");
        var shareBtn = el("button", { type: "button", "class": "sup-btn" }, "Share");
        var status = el("p", { "class": "sup-status", role: "status", "aria-live": "polite" });
        copy.addEventListener("click", function () { copyText(d.support_url).then(function () { status.textContent = "Link copied"; }, function () { status.textContent = "Copy this link: " + d.support_url; }); });
        shareBtn.addEventListener("click", function () { share(d.support_url, "Support me on BizForce", status); });
        row.appendChild(copy); row.appendChild(shareBtn);
        container.appendChild(row);
        container.appendChild(status);
      }, function () { container.hidden = true; });
  }

  /* ── the settings, on the member's own profile ─────────────────────────── */
  /* PIFX 2026-12-21 (the owner's spec-02): the support box restyled. The Support page switch; the link as a pill with Copy and
     Share; up to 5 USD wallet options as rows with a remove button and "+ Add a payment link" (Cash App, PayPal, a Stripe
     payment link, Zelle with the email or phone and the name on Zelle, and the other providers already taken); the notes that
     what is entered is shown to visitors and that Zelle payments can't be cancelled; Accept BizCash gifts; the headline; the
     search-engine switch; Gift sounds; a gradient Save; the provider note. Only the owner ever sees it.
     BEFORE: outlined inputs with plain purple buttons ("Add a support link", "Save support links") and two checkboxes. */
  var SET_PROVIDERS = ["cashapp", "paypal", "stripe", "zelle", "venmo", "kofi", "buymeacoffee", "patreon"];
  function setCss() {
    if (document.getElementById("bfSupSetCss")) return;
    var st = document.createElement("style");
    st.id = "bfSupSetCss";
    st.textContent =
      ".sps{border-radius:20px;border:1px solid rgba(255,255,255,.09);background:rgba(13,17,36,.75);padding:16px;color:#F2F4FA;font:500 15px/1.45 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}" +
      ".sps-row{display:flex;align-items:center;gap:10px}.sps-row.sp{justify-content:space-between}" +
      ".sps-h{font:800 17px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}" +
      ".sps-small{font-size:13px;color:#8A93AD;margin:4px 0 12px}" +
      ".sps-pill{display:flex;align-items:center;gap:8px;min-height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);padding:0 6px 0 14px;font:600 13px system-ui,sans-serif;color:#cfe9ff}" +
      ".sps-pill span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".sps-ib{flex:none;width:36px;height:36px;border-radius:11px;border:1px solid rgba(255,255,255,.09);background:#121733;display:grid;place-items:center;cursor:pointer;color:#cfe9ff;padding:0}" +
      ".sps-ib svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8}" +
      ".sps-lbl{font:800 11px system-ui,sans-serif;letter-spacing:.16em;color:#22D3EE;margin:16px 0 8px;text-transform:uppercase}" +
      ".sps-lk{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);margin-bottom:8px}" +
      ".sps-dot{flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;font:900 12px system-ui,sans-serif}" +
      ".sps-lk .t{flex:1;min-width:0}.sps-lk .t b{display:block;font:800 14px system-ui,sans-serif}.sps-lk .t span{display:block;font-size:12px;color:#8A93AD;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".sps-ghost{width:100%;min-height:44px;border-radius:14px;border:1px dashed rgba(34,211,238,.45);background:rgba(34,211,238,.05);font:800 14px system-ui,sans-serif;color:#22D3EE;cursor:pointer}" +
      ".sps-ghost:disabled{opacity:.5;cursor:default}" +
      ".sps-add{padding:12px;border-radius:14px;border:1px solid rgba(34,211,238,.3);background:rgba(34,211,238,.04);margin-bottom:8px}" +
      ".sps-add label{display:block;margin-bottom:8px}.sps-add label span{display:block;font-size:12.5px;color:#a9b3cc;margin-bottom:4px}" +
      ".sps-inp{width:100%;min-height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.04);padding:0 14px;color:#F2F4FA;font:500 16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;outline:none;box-sizing:border-box}" +
      ".sps-inp:focus{border-color:rgba(34,211,238,.6)}select.sps-inp{appearance:auto}" +
      ".sps-tgl{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.03);margin-bottom:8px;font:700 14px system-ui,sans-serif}" +
      ".sps-tg{flex:none;width:46px;height:26px;border-radius:13px;border:0;position:relative;background:rgba(255,255,255,.14);cursor:pointer;padding:0}" +
      ".sps-tg::after{content:\"\";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:10px;background:#fff;transition:transform .2s}" +
      ".sps-tg[aria-checked=true]{background:linear-gradient(90deg,#22D3EE,#7C5CFF)}.sps-tg[aria-checked=true]::after{transform:translateX(20px)}" +
      ".sps-tg:disabled{opacity:.45;cursor:default}" +
      ".sps-btn{min-height:44px;padding:0 16px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#F2F4FA;font:700 14px system-ui,sans-serif;cursor:pointer}" +
      ".sps-save{width:100%;min-height:48px;border-radius:14px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070F;font:800 15px system-ui,sans-serif;margin-top:8px;cursor:pointer}" +
      ".sps-note{font-size:12px;color:#8A93AD;margin:12px 0 0}.sps-warn{font-size:12px;color:#C9D1E6;margin:2px 0 8px}" +
      ".sps-status{min-height:1.3em;margin:8px 0 0;font-size:13.5px}.sps-status.bad{color:#FF8FA3}" +
      "@media (prefers-reduced-motion: reduce){.sps-tg::after{transition:none}}";
    document.head.appendChild(st);
  }
  var ICON_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
  var ICON_SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var LOOK = { cashapp: ["$", "#00D632", "#05070F"], paypal: ["P", "#1c4fd8", "#fff"], stripe: ["S", "#635BFF", "#fff"], zelle: ["Z", "#6D1ED4", "#fff"],
    venmo: ["V", "#3D95CE", "#fff"], kofi: ["K", "#FF5E5B", "#fff"], buymeacoffee: ["B", "#FFDD00", "#05070F"], patreon: ["P", "#F96854", "#fff"] };
  function switchEl(id, label, on) {
    var b = el("button", { type: "button", "class": "sps-tg", role: "switch", id: id, "aria-checked": String(!!on), "aria-label": label });
    b.addEventListener("click", function () { if (!b.disabled) b.setAttribute("aria-checked", String(b.getAttribute("aria-checked") !== "true")); });
    return b;
  }
  function isOn(b) { return b.getAttribute("aria-checked") === "true"; }
  function mountSettings(container) {
    if (!container || !token()) return;
    setCss();
    var status = el("p", { "class": "sps-status", role: "status", "aria-live": "polite" });
    function say(t, bad) { status.textContent = t || ""; status.className = "sps-status" + (bad ? " bad" : ""); }
    function draw(d) {
      container.textContent = "";
      var box = el("div", { "class": "sps", id: "supSettingsBox" });
      container.appendChild(box);
      var max = d.max_links || 5;
      var labels = {}; (d.providers || []).forEach(function (p) { labels[p.provider] = p; });
      var head = el("div", { "class": "sps-row sp" });
      head.appendChild(el("b", { "class": "sps-h", id: "supPageOnL" }, "Support page"));
      var pageOn = switchEl("supPageOn", "Support page", d.page_live);
      head.appendChild(pageOn);
      box.appendChild(head);
      box.appendChild(el("p", { "class": "sps-small" }, "Visitors see the donation bag on your profile when this is on."));
      if (d.support_url) {
        var pill = el("div", { "class": "sps-pill", id: "supLinkPill" });
        pill.appendChild(el("span", null, d.support_url.replace(/^https:\/\//, "")));
        var copy = el("button", { type: "button", "class": "sps-ib", "aria-label": "Copy", id: "supCopyLink" }); copy.innerHTML = ICON_COPY;
        var shareB = el("button", { type: "button", "class": "sps-ib", "aria-label": "Share", id: "supShareLink" }); shareB.innerHTML = ICON_SHARE;
        copy.addEventListener("click", function () { copyText(d.support_url).then(function () { say("Link copied"); }, function () { say("Copy this link: " + d.support_url); }); });
        shareB.addEventListener("click", function () { share(d.support_url, "Support me on BizForce", status); });
        pill.appendChild(copy); pill.appendChild(shareB);
        box.appendChild(pill);
      }
      box.appendChild(el("div", { "class": "sps-lbl" }, "USD wallet options (up to " + max + ")"));
      var rows = el("div", { id: "supLinkRows" });
      box.appendChild(rows);
      /* each row keeps what is sent on Save: { provider, value, name } */
      var list = (d.links || []).map(function (l) { return { provider: l.provider, value: l.provider === "zelle" ? l.handle : l.url, name: l.name || "", shown: l.provider === "zelle" ? l.handle : String(l.url || "").replace(/^https:\/\//, "") }; });
      var addBtn = el("button", { type: "button", "class": "sps-ghost", id: "supAddLinkBtn" }, "+ Add a payment link");
      var addBox = el("div", { "class": "sps-add", id: "supAddBox" }); addBox.hidden = true;
      function paintRows() {
        rows.textContent = "";
        list.forEach(function (l, i) {
          var look = LOOK[l.provider] || ["$", "#22D3EE", "#05070F"], lab = (labels[l.provider] && labels[l.provider].label) || l.provider;
          var r = el("div", { "class": "sps-lk", "data-provider": l.provider });
          var dot = el("span", { "class": "sps-dot", "aria-hidden": "true" }, look[0]); dot.style.background = look[1]; dot.style.color = look[2];
          var t = el("div", { "class": "t" }); t.appendChild(el("b", null, lab)); t.appendChild(el("span", null, l.shown + (l.provider === "zelle" && l.name ? " (" + l.name + ")" : "")));
          var rm = el("button", { type: "button", "class": "sps-ib", "aria-label": "Remove " + lab }); rm.innerHTML = ICON_X;
          rm.addEventListener("click", function () { list.splice(i, 1); paintRows(); addBtn.focus(); });
          r.appendChild(dot); r.appendChild(t); r.appendChild(rm);
          rows.appendChild(r);
        });
        addBtn.disabled = list.length >= max;
        if (list.length >= max) addBox.hidden = true;
      }
      /* the add form */
      var selL = el("label"); selL.appendChild(el("span", null, "Wallet"));
      var sel = el("select", { "class": "sps-inp", id: "supAddProvider", "aria-label": "Wallet" });
      SET_PROVIDERS.filter(function (k) { return labels[k]; }).concat((d.providers || []).map(function (p) { return p.provider; }).filter(function (k) { return SET_PROVIDERS.indexOf(k) === -1; }))
        .forEach(function (k) { sel.appendChild(el("option", { value: k }, k === "stripe" ? "Stripe payment link" : labels[k].label)); });
      selL.appendChild(sel); addBox.appendChild(selL);
      var valL = el("label"); var valS = el("span", null, "Link or name"); valL.appendChild(valS);
      var val = el("input", { "class": "sps-inp", id: "supAddValue", type: "text", autocomplete: "off", maxlength: "200" }); valL.appendChild(val); addBox.appendChild(valL);
      var nameL = el("label"); nameL.appendChild(el("span", null, "Name on Zelle"));
      var nameI = el("input", { "class": "sps-inp", id: "supAddName", type: "text", autocomplete: "name", maxlength: "60" }); nameL.appendChild(nameI); addBox.appendChild(nameL);
      var addRow = el("div", { "class": "sps-row" });
      var addOk = el("button", { type: "button", "class": "sps-btn", id: "supAddOk" }, "Add");
      var addCancel = el("button", { type: "button", "class": "sps-btn", id: "supAddCancel" }, "Cancel");
      addRow.appendChild(addOk); addRow.appendChild(addCancel); addBox.appendChild(addRow);
      function hint() {
        var z = sel.value === "zelle", p = labels[sel.value];
        valS.textContent = z ? "Email or US phone number your Zelle uses" : "Link or name";
        val.placeholder = p ? p.example : ""; nameL.hidden = !z;
      }
      sel.addEventListener("change", hint); hint();
      function closeAdd() { addBox.hidden = true; val.value = ""; nameI.value = ""; addBtn.focus(); }
      addBtn.addEventListener("click", function () { if (list.length >= max) { say("At most " + max + " wallet options.", true); return; } addBox.hidden = false; sel.focus(); });
      addCancel.addEventListener("click", closeAdd);
      addBox.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); closeAdd(); } });
      addOk.addEventListener("click", function () {
        var v = val.value.trim();
        if (!v) { say("Type the link or name first.", true); val.focus(); return; }
        if (sel.value === "zelle" && !nameI.value.trim()) { say("Give the name on your Zelle account.", true); nameI.focus(); return; }
        list.push({ provider: sel.value, value: v, name: nameI.value.trim(), shown: v.replace(/^https:\/\//, "") });
        say("Added. Save to keep it."); paintRows(); closeAdd();
      });
      box.appendChild(addBox);
      box.appendChild(addBtn);
      box.appendChild(el("p", { "class": "sps-note", style: "margin-top:8px" }, "Whatever you enter is shown to visitors; use an email to keep your phone private."));
      box.appendChild(el("p", { "class": "sps-warn" }, "Zelle payments can't be cancelled."));
      paintRows();
      var extrasOff = d.extras_unavailable === true;
      var acc = el("div", { "class": "sps-tgl", style: "margin-top:12px" }); acc.appendChild(el("span", { id: "supAcceptL" }, "Accept BizCash gifts"));
      var accept = switchEl("supAcceptBizcash", "Accept BizCash gifts", d.accept_bizcash !== false); acc.appendChild(accept); box.appendChild(acc);
      box.appendChild(el("div", { "class": "sps-lbl" }, "Headline (optional)"));
      var headline = el("input", { id: "supHeadline", type: "text", maxlength: "120", autocomplete: "off", "class": "sps-inp", placeholder: "Support my work and my mission", "aria-label": "Headline (optional)" });
      headline.value = d.headline || "";
      box.appendChild(headline);
      box.appendChild(el("div", { style: "height:10px" }));
      var dis = el("div", { "class": "sps-tgl" }); dis.appendChild(el("span", null, "List my support page in search engines"));
      var discover = switchEl("supDiscover", "List my support page in search engines", d.discoverable); dis.appendChild(discover); box.appendChild(dis);
      var snd = el("div", { "class": "sps-tgl" }); snd.appendChild(el("span", null, "Gift sounds"));
      var sounds = switchEl("supGiftSounds", "Gift sounds", d.gift_sounds !== false); snd.appendChild(sounds); box.appendChild(snd);
      // GIFT 2026-12-28: the host's own Gifts page, only while the server has it on. BEFORE: none
      if (d.gifts_page === true) {
        var gp = el("a", { "class": "sps-tgl", id: "supGiftsPage", href: "/gifts.html", style: "color:inherit;text-decoration:none;min-height:50px;box-sizing:border-box" }); gp.appendChild(el("span", null, "Gifts"));
        var gc = el("span", { "aria-hidden": "true", style: "display:grid" }); gc.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#8A93AD" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>'; gp.appendChild(gc); box.appendChild(gp);
      }
      if (extrasOff) {
        accept.disabled = true; sounds.disabled = true;
        box.appendChild(el("p", { "class": "sps-note", style: "margin-top:0" }, "Accept BizCash gifts and Gift sounds are not available just now."));
      }
      var save = el("button", { type: "button", "class": "sps-save", id: "supSaveBtn" }, "Save");
      save.addEventListener("click", function () {
        var links = list.map(function (l) { return l.provider === "zelle" ? { provider: "zelle", value: l.value, name: l.name } : { provider: l.provider, value: l.value }; });
        var body = { links: links, headline: headline.value, page_on: isOn(pageOn), discoverable: isOn(discover) };
        if (!extrasOff) { body.accept_bizcash = isOn(accept); body.gift_sounds = isOn(sounds); }
        say("Saving...");
        save.disabled = true;
        fetch(API + "/api/support/me", {
          method: "PUT",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token() },
          body: JSON.stringify(body)
        }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, b: b }; }); })
          .then(function (res) {
            save.disabled = false;
            if (!res.ok) {
              var which = /^links\[(\d+)\]$/.exec(res.b.field || "");
              say((which ? "Wallet option " + (Number(which[1]) + 1) + ": " : "") + (res.b.error || "Your support settings could not be saved."), true);
              return;
            }
            if (root.BFBag && typeof res.b.gift_sounds === "boolean") root.BFBag.setSounds(res.b.gift_sounds);
            else { try { localStorage.setItem("bf_gift_sounds", res.b.gift_sounds === false ? "0" : "1"); } catch (e) { /* none */ } }
            draw(res.b);
            say("Saved.");
          }, function () { save.disabled = false; say("BizForce could not be reached just now. Nothing was saved.", true); });
      });
      box.appendChild(save);
      box.appendChild(status);
      box.appendChild(el("p", { "class": "sps-note" }, "Payments go straight to you through each provider. BizForce does not handle, hold or refund them. BizCash is an in-app credit for BizForce only."));
    }
    fetch(API + "/api/support/me", { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, b: b }; }); })
      .then(function (res) {
        if (!res.ok) { container.textContent = ""; container.appendChild(el("p", { "class": "sup-status" }, res.b.error || "Support settings could not be loaded.")); return; }
        draw(res.b);
      }, function () { container.textContent = "Support settings could not be loaded."; });
  }

  /* ── PIFX 2026-12-21: the donation bag on the profile, for visitors (spec-02, spec-04) ──────────────────────
     The member's real bag (a random angle) in its live mist, "Support <name>", the headline and "Tap the bag to give"; the
     sheet has BizCash (5, 10, 25, 50 or any amount; members only; the existing POST /api/wallet/support) and USD (the wallet
     options). A support page that is off shows visitors nothing at all. BEFORE: the links as buttons and a BizCash form. */
  function loadGifts() {
    if (root.BFBag) return Promise.resolve(root.BFBag);
    return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/scripts/bf-bag.js"; s.onload = function () { res(root.BFBag); }; s.onerror = rej; document.head.appendChild(s); });
  }
  function bagCss() {
    if (document.getElementById("bfSupBagCss")) return;
    var st = document.createElement("style");
    st.id = "bfSupBagCss";
    st.textContent = ".spb{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;padding:6px 0}" +
      ".spb h3{margin:6px 0 0;font:900 20px/1.2 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}.spb p{margin:4px 0 0;color:#C9D1E6;font-size:14px}.spb .spb-tap{font-size:13px;color:#8A93AD;margin-top:6px}";
    document.head.appendChild(st);
  }
  function mountBag(container, opts) {
    if (!container || !opts || !/^[0-9a-f-]{36}$/i.test(String(opts.userId || ""))) { if (container) container.hidden = true; return Promise.resolve(false); }
    return fetch(API + "/api/support/of/" + encodeURIComponent(opts.userId)).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var links = d && d.on ? (d.links || []) : [];
      var bizcash = !!(d && d.on && d.accept_bizcash !== false && d.username && USERNAME.test(d.username));
      if (!d || !d.on || (!links.length && !bizcash)) { container.textContent = ""; container.hidden = true; return false; }
      return loadGifts().then(function (G) {
        bagCss();
        var name = opts.displayName || d.name || "this member";
        container.textContent = ""; container.hidden = false;
        var wrap = el("div", { "class": "spb", id: "supBagCard" });
        var b = G.bag({ size: 120, label: "Support " + name, onTap: open });
        b.id = "supBagBtn";
        wrap.appendChild(b);
        wrap.appendChild(el("h3", null, "Support " + name));
        if (d.headline) wrap.appendChild(el("p", null, d.headline));
        wrap.appendChild(el("p", { "class": "spb-tap" }, "Tap the bag to give"));
        container.appendChild(wrap);
        function open() {
          G.openSheet({ name: name, links: links, acceptBizcash: bizcash, recipientId: opts.userId, context: "profile", bagEl: b,
            sendBizcash: bizcash ? function (amount) {
              return fetch(API + "/api/wallet/support", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token() },
                body: JSON.stringify({ username: d.username, amount: amount }) })
                .then(function (r) { return r.json().catch(function () { return {}; }).then(function (x) { return { ok: r.ok, body: x }; }); });
            } : null });
        }
        return true;
      });
    }, function () { container.hidden = true; return false; });
  }

  root.BFSupport = { mountPublic: mountPublic, mountOwnLink: mountOwnLink, mountSettings: mountSettings, supportUrl: supportUrl, copyText: copyText, share: share,
    mountBag: mountBag };   // PIFX 2026-12-21: + mountBag. BEFORE: none

  var main = document.getElementById("supportPage");
  if (main) supportPage(main);
})(window);
