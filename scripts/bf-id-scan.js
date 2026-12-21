/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-id-scan.js — PIFX 2026-12-21: SCAN TO CONNECT (Part B.5, the owner's spec-01). BEFORE: none (the code on the back
   of a BizForce ID opened the plain check page, with "Open profile").

   BFIdScan.settings(host, o)  the owner's "When someone scans my ID" section: five choices (My BizForce profile, My digital
                               business card, My credentials and resume, My website, A product or service), each one's own
                               details below it, "Let people send me their contact", and "See what they see when they scan".
                               o: { value (GET /api/id/me/scan's settings), listings, businessCard, firstName, onChange(value),
                               unavailable }. -> { get(), set(value), el }
   BFIdScan.render(host, ans, o) what a scan shows after the verified bar, from GET /api/id/scan/:number's answer: the
                               destination (a website opens after an "Opening <domain>" step) and the contact swap form.
                               o.preview: nothing is sent and nothing opens (the owner's preview).
   BFIdScan.preview(ans)       the owner's preview, full screen: X, Escape, Back and a tap outside close it.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var DESTS = [
    ["profile", "My BizForce profile", "Opens your profile", '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'],
    ["card", "My digital business card", "Opens your card with Save contact", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6M7 14h4"/>'],
    ["creds", "My credentials and resume", "Opens your resume page", '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'],
    ["site", "My website", "Opens your website", '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>'],
    ["item", "A product or service", "Opens one listing", '<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/>']
  ];
  var CRED_MAX = 20;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]; }); }
  function safeHttps(u) { return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : null; }
  function token() { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } }
  /* The website rule, as the server reads it (lib/idScan.js checkWebsite), for live typing. */
  function checkWebsite(raw) {
    var s = String(raw || "").trim();
    if (!s) return { error: "Type your website's address." };
    if (!/^https:\/\//i.test(s)) return { error: "Your website's address must start with https://" };
    var u; try { u = new URL(s); } catch (e) { return { error: "That is not a web address." }; }
    if (u.username || u.password) return { error: "A web address cannot hold a user name or password." };
    var h = u.hostname.toLowerCase();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.indexOf(":") !== -1 || h.charAt(0) === "[") return { error: "Use your website's name, not an IP address." };
    if (h === "localhost" || h.indexOf(".") === -1 || /\.(localhost|local|internal|lan|home|test|invalid|example)$/.test(h)) return { error: "That is not a public website." };
    return { url: u.href, domain: h.replace(/^www\./, "") };
  }

  function css() {
    if (document.getElementById("bfids-css")) return;
    var s = document.createElement("style");
    s.id = "bfids-css";
    s.textContent = [
      ".bfq-o{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:11px 12px;border-radius:14px;border:1.5px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);margin-bottom:8px;color:#e6eaf5;cursor:pointer;font:inherit}",
      ".bfq-o[aria-checked=true]{border-color:rgba(34,211,238,.7);background:rgba(34,211,238,.07)}",
      ".bfq-o[aria-disabled=true]{opacity:.5;cursor:default}",
      ".bfq-i{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:#121733;flex:none}",
      ".bfq-i svg{width:18px;height:18px;stroke:#22D3EE;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}",
      ".bfq-o b{display:block;font:800 14px/1.25 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}.bfq-o span.bfq-s{display:block;font-size:12px;color:#8f9abb}",
      ".bfq-rd{margin-left:auto;width:20px;height:20px;border-radius:50%;border:2px solid rgba(255,255,255,.25);flex:none}",
      ".bfq-o[aria-checked=true] .bfq-rd{border:6px solid #22D3EE}",
      ".bfq-sub{padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.02);margin:-2px 0 10px}",
      ".bfq-sub label{display:block;margin-bottom:10px}.bfq-sub label>span{display:block;margin-bottom:6px;font-size:13px;color:#a9b3cc}",
      ".bfq-sub input,.bfq-sub select{width:100%;height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#0d1230;color:#e6eaf5;font:500 15px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfq-err{margin:4px 0 0;font-size:13px;color:#FF8FA3;min-height:0}",
      ".bfq-crow{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:12px;background:rgba(255,255,255,.04);margin-bottom:6px;font-size:13px}",
      ".bfq-crow b{font-weight:800}.bfq-crow span{color:#8f9abb}",
      ".bfq-x{margin-left:auto;flex:none;width:32px;height:32px;border-radius:9px;border:1px solid rgba(255,255,255,.12);background:none;color:#a9b3cc;cursor:pointer;font:700 16px/1 system-ui,sans-serif}",
      ".bfq-add{display:grid;grid-template-columns:1fr 1fr 74px;gap:6px;margin-top:6px}",
      ".bfq-add input{height:40px;font-size:14px}",
      ".bfq-btn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:#1a2244;color:#e6eaf5;font:700 13.5px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;cursor:pointer}",
      ".bfq-note{margin:8px 0 0;font-size:12.5px;color:#8f9abb}",
      /* the scan page and the preview */
      ".bfs-dest{margin-top:16px;display:flex;flex-direction:column;gap:12px}",
      ".bfs-go{display:flex;align-items:center;justify-content:center;min-height:48px;padding:0 16px;border-radius:14px;border:0;background:linear-gradient(90deg,#22D3EE,#4F7BFF,#7C5CFF);color:#05070f;font:800 15px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-decoration:none;cursor:pointer;text-align:center}",
      ".bfs-sec{display:flex;align-items:center;justify-content:center;min-height:46px;padding:0 16px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#e6eaf5;font:700 14px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif;text-decoration:none;cursor:pointer}",
      ".bfs-box{padding:14px;border-radius:16px;background:rgba(18,26,54,.75);border:1px solid rgba(255,255,255,.08)}",
      ".bfs-box h3{margin:0 0 8px;font:800 12px/1 system-ui,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#22D3EE}",
      ".bfs-cred{padding:8px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:14px}.bfs-cred:last-child{border-bottom:0}.bfs-cred span{display:block;color:#a9b3cc;font-size:12.5px}",
      ".bfs-opening{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px;border-radius:16px;background:rgba(18,26,54,.75);text-align:center}",
      ".bfs-opening b{font-size:17px}.bfs-bar{width:100%;height:4px;border-radius:2px;background:rgba(255,255,255,.08);overflow:hidden}",
      ".bfs-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#22D3EE,#7C5CFF);transition:width 1.4s linear}",
      ".bfs-form label{display:block;margin-bottom:10px}.bfs-form label span{display:block;margin-bottom:5px;font-size:13px;color:#a9b3cc}",
      ".bfs-form input{width:100%;height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:#0d1230;color:#e6eaf5;font:500 16px system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfs-msg{margin:6px 0 0;font-size:14px;min-height:18px}.bfs-msg.bad{color:#FF8FA3}.bfs-msg.ok{color:#34E5A1}",
      ".bfs-ov{position:fixed;inset:0;z-index:2147482100;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,7,15,.7);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}",
      ".bfs-phone{position:relative;width:min(380px,100%);max-height:calc(100vh - 32px);overflow-y:auto;padding:22px 16px 20px;border-radius:26px;background:#070b18;border:1px solid rgba(255,255,255,.12);color:#e6eaf5;font:500 15px/1.4 system-ui,-apple-system,\"Segoe UI\",Arial,sans-serif}",
      ".bfs-phone .bfs-ptitle{margin:0 44px 12px 0;font:800 13px/1.3 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#a9b3cc}",
      ".bfs-px{position:absolute;top:10px;right:10px;width:44px;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.16);background:rgba(18,26,54,.8);color:#e6eaf5;cursor:pointer;display:flex;align-items:center;justify-content:center}",
      ".bfs-vbar{display:flex;align-items:center;gap:12px;padding:12px;border-radius:16px;background:rgba(52,229,161,.08);border:1px solid rgba(52,229,161,.3)}",
      ".bfs-vbar img,.bfs-vbar .bfs-ini{width:48px;height:48px;border-radius:50%;object-fit:cover;flex:none;background:#121a36;display:flex;align-items:center;justify-content:center;font-weight:800}",
      ".bfs-vbar b{display:block}.bfs-vbar span{display:block;font-size:12.5px;color:#34E5A1;font-weight:800;letter-spacing:.1em}"
    ].join("");
    document.head.appendChild(s);
  }

  /* ── the owner's settings ── */
  function settings(host, o) {
    css();
    o = o || {};
    var v = norm(o.value), errs = {};
    function norm(x) {
      x = x || {};
      return { dest: DESTS.some(function (d) { return d[0] === x.dest; }) ? x.dest : "profile", website: x.website || "", item_id: x.item_id || null, swap: x.swap !== false,
        resume_path: x.resume_path || null, resume_url: x.resume_url || null, credentials: Array.isArray(x.credentials) ? x.credentials.slice(0, CRED_MAX) : [] };
    }
    function changed() { if (o.onChange) o.onChange(get()); }
    function get() { return { dest: v.dest, website: v.website, item_id: v.item_id, swap: v.swap, resume_path: v.resume_path, credentials: v.credentials.slice() }; }
    function sub() {
      if (v.dest === "card") {
        return o.businessCard ? '<p class="bfq-note" style="margin:0">Your scan opens your digital business card, where people can save your contact.</p>' :
          '<p class="bfq-note" style="margin:0">You have no digital business card yet. <a href="/digital-cards.html" style="color:#22D3EE">Make one</a>, then choose this again.</p>';
      }
      if (v.dest === "site") {
        return '<label><span>Website address (https only)</span><input id="bfqSite" type="url" inputmode="url" placeholder="https://yourbusiness.com" maxlength="300" value="' + esc(v.website) + '"></label>' +
          '<p class="bfq-err" id="bfqSiteErr">' + esc(errs.website || "") + "</p>";
      }
      if (v.dest === "item") {
        var ls = o.listings || [];
        if (!ls.length) return '<p class="bfq-note" style="margin:0">You have no active listings yet. List a product or service in the Market, then choose it here.</p>';
        return '<label><span>Which listing</span><select id="bfqItem"><option value="">Choose one</option>' + ls.map(function (l) {
          return '<option value="' + esc(l.id) + '"' + (String(l.id) === String(v.item_id) ? " selected" : "") + ">" + esc(l.title) + " (" + esc(l.kind) + ")</option>";
        }).join("") + "</select></label>";
      }
      if (v.dest === "creds") {
        return '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><button type="button" class="bfq-btn" id="bfqPdf">' + (v.resume_path ? "Replace resume PDF" : "Upload resume PDF") + "</button>" +
          (v.resume_path ? '<span class="bfq-note" style="margin:0">Resume uploaded.</span><button type="button" class="bfq-btn" id="bfqPdfRemove">Remove</button>' : "") +
          '<input type="file" id="bfqPdfFile" accept="application/pdf" hidden></div><p class="bfq-err" id="bfqPdfErr"></p>' +
          '<div id="bfqCreds">' + v.credentials.map(function (c, i) {
            return '<div class="bfq-crow"><div><b>' + esc(c.title) + "</b><span>" + esc([c.where, c.year].filter(Boolean).join(" · ")) + '</span></div><button type="button" class="bfq-x" data-rm="' + i + '" aria-label="Remove ' + esc(c.title) + '">&times;</button></div>';
          }).join("") + "</div>" +
          (v.credentials.length < CRED_MAX ? '<div class="bfq-add"><input id="bfqCT" maxlength="80" placeholder="Title" aria-label="Credential title"><input id="bfqCW" maxlength="80" placeholder="Where" aria-label="Where"><input id="bfqCY" maxlength="4" inputmode="numeric" placeholder="Year" aria-label="Year"></div>' +
            '<button type="button" class="bfq-btn" id="bfqCAdd" style="margin-top:8px">+ Add credential</button><p class="bfq-err" id="bfqCErr"></p>' : "");
      }
      return "";
    }
    function paint() {
      host.innerHTML = '<div role="radiogroup" aria-label="When someone scans my ID" id="bfqOpts">' + DESTS.map(function (d) {
        var off = d[0] === "card" && !o.businessCard;
        return '<button type="button" class="bfq-o" role="radio" data-dest="' + d[0] + '" aria-checked="' + (v.dest === d[0]) + '"' + (off ? ' aria-disabled="true"' : "") + '><span class="bfq-i"><svg viewBox="0 0 24 24" aria-hidden="true">' + d[3] + "</svg></span>" +
          "<span><b>" + esc(d[1]) + '</b><span class="bfq-s">' + esc(d[2]) + '</span></span><span class="bfq-rd" aria-hidden="true"></span></button>' +
          (v.dest === d[0] && sub() ? '<div class="bfq-sub" id="bfqSub">' + sub() + "</div>" : "");
      }).join("") + "</div>";
      wire();
    }
    function wire() {
      Array.prototype.forEach.call(host.querySelectorAll("[data-dest]"), function (b) {
        b.addEventListener("click", function () {
          var d = b.getAttribute("data-dest");
          if (d === "card" && !o.businessCard) { v.dest = "card"; paint(); return; }
          v.dest = d; errs = {}; paint(); changed();
        });
        b.addEventListener("keydown", function (e) {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          var i = DESTS.map(function (x) { return x[0]; }).indexOf(v.dest), n = DESTS[(i + (e.key === "ArrowDown" ? 1 : DESTS.length - 1)) % DESTS.length][0];
          v.dest = n; paint(); changed();
          var nb = host.querySelector('[data-dest="' + n + '"]'); if (nb) nb.focus();
        });
      });
      var site = host.querySelector("#bfqSite");
      if (site) site.addEventListener("input", function () {
        v.website = site.value; var c = checkWebsite(site.value); errs.website = c.error || ""; host.querySelector("#bfqSiteErr").textContent = errs.website; changed();
      });
      var item = host.querySelector("#bfqItem");
      if (item) item.addEventListener("change", function () { v.item_id = item.value || null; changed(); });
      var add = host.querySelector("#bfqCAdd");
      if (add) add.addEventListener("click", function () {
        var t = host.querySelector("#bfqCT").value.trim(), w = host.querySelector("#bfqCW").value.trim(), y = host.querySelector("#bfqCY").value.trim(), er = host.querySelector("#bfqCErr");
        if (!t) { er.textContent = "Give the credential a title."; return; }
        if (y && !/^(19[5-9]\d|20\d\d|2100)$/.test(y)) { er.textContent = "A year is four digits, like 2019."; return; }
        v.credentials.push({ title: t.slice(0, 80), where: w.slice(0, 80), year: y }); paint(); changed();
        var nt = host.querySelector("#bfqCT"); if (nt) nt.focus();
      });
      Array.prototype.forEach.call(host.querySelectorAll("[data-rm]"), function (b) {
        b.addEventListener("click", function () { v.credentials.splice(Number(b.getAttribute("data-rm")), 1); paint(); changed(); });
      });
      var pdf = host.querySelector("#bfqPdf"), file = host.querySelector("#bfqPdfFile"), rm = host.querySelector("#bfqPdfRemove");
      if (pdf) pdf.addEventListener("click", function () { file.click(); });
      if (rm) rm.addEventListener("click", function () { v.resume_path = null; v.resume_url = null; paint(); changed(); });
      if (file) file.addEventListener("change", function () {
        var f = file.files && file.files[0]; file.value = "";
        var er = host.querySelector("#bfqPdfErr");
        if (!f) return;
        if (f.type !== "application/pdf" || f.size > 10 * 1024 * 1024) { er.textContent = "Choose one PDF of 10 MB or less."; return; }
        er.textContent = "Uploading your resume...";
        uploadPdf(f).then(function (d) { v.resume_path = d.path; v.resume_url = d.publicUrl; paint(); changed(); }, function (e) { er.textContent = e.message || "Your resume could not be uploaded. Try again."; });
      });
    }
    paint();
    return { el: host, get: get, resumeUrl: function () { return v.resume_url || null; }, set: function (x) { v = norm(x); errs = {}; paint(); }, error: function () { return v.dest === "site" ? checkWebsite(v.website).error || null : v.dest === "item" && !v.item_id ? "Choose one of your listings." : v.dest === "card" && !o.businessCard ? "Make your digital business card first." : null; } };
  }
  /* One PDF to the "resumes" folder, by the same three steps as every upload (POST /api/bfp/upload-url, PUT, upload-check). */
  function uploadPdf(f) {
    var h = { "Content-Type": "application/json", Authorization: "Bearer " + token() };
    function call(path, body) {
      return fetch(API + path, { method: "POST", headers: h, body: JSON.stringify(body) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { if (!r.ok) throw new Error(b.error || "Your resume could not be uploaded."); return b; }); });
    }
    var name = String(f.name || "resume").replace(/\.pdf$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 40) + ".pdf";
    return call("/api/bfp/upload-url", { folder: "resumes", filename: name, contentType: "application/pdf", size: f.size }).then(function (d) {
      return fetch(d.signedUrl, { method: "PUT", headers: { "Content-Type": "application/pdf", "x-upsert": "true" }, body: f }).then(function (up) {
        if (!up.ok) throw new Error("Your resume could not be uploaded.");
        return call("/api/bfp/upload-check", { path: d.path }).then(function () { return d; });
      });
    });
  }

  /* ── what a scan shows ── */
  var openTimer = null;
  function render(host, ans, o) {
    css();
    o = o || {};
    if (openTimer) { clearTimeout(openTimer); openTimer = null; }
    var open = (ans && ans.open) || null, first = String(((ans && ans.holder) || {}).name || "").trim().split(/\s+/)[0] || "this member", html = "";
    if (open && open.kind === "site" && safeHttps(open.url)) {
      html += '<div class="bfs-opening" id="bfsOpening"><b>Opening ' + esc(open.domain) + '</b><div class="bfs-bar"><i></i></div>' +
        '<a class="bfs-go" id="bfsGoNow" href="' + esc(open.url) + '" rel="noopener noreferrer nofollow">Open now</a><button type="button" class="bfs-sec" id="bfsStay">Stay here</button></div>';
    } else if (open && open.kind === "creds") {
      var cr = Array.isArray(open.credentials) ? open.credentials : [];
      html += '<div class="bfs-box"><h3>Credentials</h3>' + (cr.length ? cr.map(function (c) { return '<div class="bfs-cred"><b>' + esc(c.title) + "</b><span>" + esc([c.where, c.year].filter(Boolean).join(" · ")) + "</span></div>"; }).join("") : '<p style="margin:0;color:#a9b3cc">No credentials listed yet.</p>') + "</div>" +
        (safeHttps(open.resume_url) ? '<a class="bfs-go" href="' + esc(open.resume_url) + '" target="_blank" rel="noopener noreferrer">Open resume (PDF)</a>' : "") +
        (open.profile ? '<a class="bfs-sec" href="' + esc(open.profile) + '">Open profile</a>' : "");
    } else if (open && (open.kind === "card" || open.kind === "item" || open.kind === "profile") && /^\/[^\s"'<>]*$/.test(String(open.url || ""))) {
      var label = open.kind === "card" ? "Open business card" : open.kind === "item" ? "Open " + (open.label || "listing") : "Open profile";
      html += '<a class="bfs-go" id="bfsOpen" href="' + esc(open.url) + '">' + esc(label) + "</a>";
    }
    if (ans && ans.swap) {
      html += '<div class="bfs-box bfs-swap" id="bfsSwap"><button type="button" class="bfs-sec" id="bfsSwapOpen" style="width:100%">Send ' + esc(first) + " my contact</button>" +
        '<form class="bfs-form" id="bfsSwapForm" hidden novalidate><h3 style="margin-top:4px">Send ' + esc(first) + ' your contact</h3>' +
        '<label><span>Your name</span><input id="bfsName" maxlength="80" autocomplete="name"></label>' +
        '<label><span>Email or phone</span><input id="bfsContact" maxlength="120" autocomplete="email"></label>' +
        '<label><span>Where you met (optional)</span><input id="bfsMet" maxlength="120"></label>' +
        '<div style="display:flex;gap:8px"><button type="submit" class="bfs-go" style="flex:1">Send</button><button type="button" class="bfs-sec" id="bfsSwapCancel">Cancel</button></div>' +
        '<p class="bfs-msg" id="bfsSwapMsg" role="status"></p></form></div>';
    }
    host.innerHTML = '<div class="bfs-dest">' + html + "</div>";
    var stay = host.querySelector("#bfsStay");
    if (stay) {
      var bar = host.querySelector(".bfs-bar i");
      stay.addEventListener("click", function () { if (openTimer) clearTimeout(openTimer); openTimer = null; host.querySelector("#bfsOpening b").textContent = "Not opened: " + open.domain; stay.hidden = true; });
      if (o.preview) { stay.hidden = true; host.querySelector("#bfsGoNow").addEventListener("click", function (e) { e.preventDefault(); }); }
      else {
        requestAnimationFrame(function () { if (bar) bar.style.width = "100%"; });
        openTimer = setTimeout(function () { openTimer = null; location.href = open.url; }, 1500);
      }
    }
    if (o.preview) Array.prototype.forEach.call(host.querySelectorAll("a"), function (a) { a.addEventListener("click", function (e) { e.preventDefault(); }); });
    var so = host.querySelector("#bfsSwapOpen"), form = host.querySelector("#bfsSwapForm");
    if (so) {
      so.addEventListener("click", function () { so.hidden = true; form.hidden = false; form.querySelector("#bfsName").focus(); });
      host.querySelector("#bfsSwapCancel").addEventListener("click", function () { form.hidden = true; so.hidden = false; so.focus(); });
      form.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); form.hidden = true; so.hidden = false; so.focus(); } });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var msg = form.querySelector("#bfsSwapMsg"), name = form.querySelector("#bfsName").value.trim(), contact = form.querySelector("#bfsContact").value.trim(), met = form.querySelector("#bfsMet").value.trim();
        if (!name) { msg.className = "bfs-msg bad"; msg.textContent = "Type your name."; return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) && (contact.match(/\d/g) || []).length < 7) { msg.className = "bfs-msg bad"; msg.textContent = "Type an email address or a phone number."; return; }
        if (o.preview) { msg.className = "bfs-msg ok"; msg.textContent = "In the preview nothing is sent."; return; }
        msg.className = "bfs-msg"; msg.textContent = "Sending...";
        var h = { "Content-Type": "application/json" }, t = token(); if (t) h.Authorization = "Bearer " + t;
        fetch(API + "/api/id/swap/" + encodeURIComponent(ans.number), { method: "POST", headers: h, body: JSON.stringify({ name: name, contact: contact, met: met }) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
          .then(function (r) {
            if (!r.ok) { msg.className = "bfs-msg bad"; msg.textContent = (r.body && r.body.error) || "Your contact could not be sent. Try again."; return; }
            form.innerHTML = '<p class="bfs-msg ok" id="bfsSwapDone">Sent. ' + esc(first) + " will see your contact in their Inbox.</p>";
          }, function () { msg.className = "bfs-msg bad"; msg.textContent = "Your contact could not be sent. Try again."; });
      });
    }
  }
  function verifiedBar(ans) {
    var h = (ans && ans.holder) || {}, photo = safeHttps(h.photo);
    return '<div class="bfs-vbar">' + (photo ? '<img src="' + esc(photo) + '" alt="">' : '<span class="bfs-ini">' + esc(String(h.name || "?").charAt(0)) + "</span>") +
      "<div><b>" + esc(h.name || "A BizForce member") + "</b><span>VERIFIED MEMBER</span></div></div>";
  }
  var pv = null, pvFrom = null;
  function closePreview() {
    if (!pv) return;
    if (openTimer) { clearTimeout(openTimer); openTimer = null; }
    pv.remove(); pv = null;
    document.removeEventListener("keydown", pvKey, true);
    if (pvFrom && pvFrom.focus) try { pvFrom.focus(); } catch (e) { /* gone */ }
    if (history.state && history.state.bfidsPreview) { try { history.back(); } catch (e) { /* none */ } }
  }
  function pvKey(e) { if (e.key === "Escape" && pv) { e.preventDefault(); e.stopPropagation(); closePreview(); } }
  window.addEventListener("popstate", function () { if (pv) { var p = pv; pv = null; p.remove(); document.removeEventListener("keydown", pvKey, true); } });
  function preview(ans) {
    css();
    closePreview();
    pvFrom = document.activeElement;
    pv = document.createElement("div");
    pv.className = "bfs-ov"; pv.id = "bfidsPreview"; pv.setAttribute("role", "dialog"); pv.setAttribute("aria-modal", "true"); pv.setAttribute("aria-label", "What people see when they scan");
    pv.innerHTML = '<div class="bfs-phone"><button type="button" class="bfs-px" id="bfidsPreviewX" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<p class="bfs-ptitle">What they see when they scan</p>' + verifiedBar(ans) + '<div id="bfidsPreviewDest"></div></div>';
    document.body.appendChild(pv);
    render(pv.querySelector("#bfidsPreviewDest"), ans, { preview: true });
    pv.querySelector("#bfidsPreviewX").addEventListener("click", closePreview);
    pv.addEventListener("click", function (e) { if (e.target === pv) closePreview(); });
    document.addEventListener("keydown", pvKey, true);
    try { history.pushState({ bfidsPreview: true }, ""); } catch (e) { /* none */ }
    pv.querySelector("#bfidsPreviewX").focus();
  }
  window.BFIdScan = { settings: settings, render: render, preview: preview, closePreview: closePreview, verifiedBar: verifiedBar, checkWebsite: checkWebsite, DESTS: DESTS, uploadPdf: uploadPdf };
})();
