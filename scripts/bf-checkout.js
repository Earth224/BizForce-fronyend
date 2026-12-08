/* ═════════════════════════════════════════════════════════════════════════
   bf-checkout.js — the Checkout sheet for Buy with BizCash (CB2, Nov 28 2026), built to the owner-approved boards
   "CheckoutSheet" (CB2Checkout: a saved address with Change address) and CB2CheckoutFirst (the address form the first time).

   listing.html opens it for a MEMBER (a free account gets CB1's Buy with BizCash sheet, scripts/bf-access.js; signed out goes
   to sign in). On a phone it is a bottom sheet over a dimmed page; on a desktop the same content in a centred dialog.

     the item      the first photo, the title, "from <seller>";
     Ship to       a physical item only: the saved address (GET /api/marketplace/ship-address) with "Change address", or the
                   form (Full name, Street address, Apartment, suite (optional), City, State, ZIP, "Save this address for next
                   time", ticked); a digital item has no address;
     the sums      Price, Your balance (GET /api/wallet), After this;
     the note      with a saved address: "Only the seller sees your address. If the seller has not shipped yet, they can
                   refund you in full." (CB2CheckoutFirst has no note);
     Confirm       POST /api/marketplace/listings/:id/buy { ship_to, save_address }, then the order page
                   (/order.html?id=<order>&new=1, the "Thank you" banner). A refusal shows its words; nothing moved.

   The field limits are the server's (lib/buyFlow.js SHIP_FIELDS) and migration 211's CHECKs. Escape or a tap on the dimmed
   page closes it.
   ═════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.BFCheckout) return;
  var API = (typeof window.API_URL === "string" && window.API_URL) || "https://dynamic-prosperity-production-5382.up.railway.app";
  var FIELDS = [
    ["name", "Full name", 100, true], ["line1", "Street address", 120, true], ["line2", "Apartment, suite (optional)", 120, false],
    ["city", "City", 80, true], ["region", "State", 80, true], ["postal", "ZIP", 20, true]
  ];
  var NOTE = "Only the seller sees your address. If the seller has not shipped yet, they can refund you in full.";
  var PICKUP = "Local pickup. Arrange it with the seller by message.";   // NAMED (Nov 29 2026, CB2B): the owner's answer 1, the only new words
  var CSS =
    "#bf-checkout{position:fixed;inset:0;z-index:1000;background:rgba(3,5,12,.62);display:flex;align-items:center;justify-content:center}" +
    "#bf-checkout .bfco-sheet{box-sizing:border-box;width:min(480px,calc(100vw - 32px));max-height:calc(100vh - 48px);overflow:auto;background:#0D1328;" +
      "border:1px solid #2B3A6B;border-radius:20px;padding:20px;color:#E6EAF5;font-family:inherit;box-shadow:0 24px 60px rgba(0,0,0,.5)}" +
    "#bf-checkout .bfco-grab{display:none;width:40px;height:5px;border-radius:3px;background:#2B3A6B;margin:0 auto 12px}" +
    "#bf-checkout h2{margin:0;font-size:18px;font-weight:700;line-height:1.3}" +
    "#bf-checkout .bfco-row{display:flex;align-items:center;gap:10px}" +
    "#bf-checkout .bfco-item{margin-top:12px}" +
    "#bf-checkout .bfco-photo{width:52px;height:52px;flex:none;border-radius:12px;object-fit:cover;background:#1B2547;display:block}" +
    "#bf-checkout .bfco-item b{display:block;font-size:16px}" +
    "#bf-checkout .bfco-muted{color:#A9B3CC}#bf-checkout .bfco-small{font-size:12.5px}" +
    "#bf-checkout .bfco-lbl{margin-top:14px;font-size:11px;font-weight:600;letter-spacing:1.6px;color:#8E9BBF;text-transform:uppercase}" +
    "#bf-checkout .bfco-card{border:1px solid #1B2547;border-radius:16px;background:#0B1022;padding:12px;margin-top:8px}" +
    "#bf-checkout .bfco-card b{font-size:14px}" +
    "#bf-checkout .bfco-pickup{margin-top:14px}" +   // in place of the Ship to label and card: the label's 14 px gap above it
    // NAMED (CB2, the board): on phones css/bf-phone.css makes this a 44 px target; the margins below give back the board's
    // 6 px gap and 16 px line (22 px of layout), so the card is the board's height and the tap target stays 44 px
    "#bf-checkout .bfco-change{display:inline-flex;align-items:center;min-height:44px;margin:-8px 0 -14px;padding:0;border:0;background:none;color:var(--bf-accent-a, #22D3EE);font:inherit;font-size:13px;font-weight:600;cursor:pointer}" +
    "#bf-checkout .bfco-form{display:flex;flex-direction:column;gap:8px;margin-top:8px}" +
    "#bf-checkout .bfco-fld{box-sizing:border-box;width:100%;height:40px;min-height:40px;border:1px solid #2B3A6B;border-radius:12px;background:#0B1022;" +
      "padding:0 12px;font:inherit;font-size:15px;color:#E6EAF5;outline:none}" +
    "#bf-checkout .bfco-fld::placeholder{color:#6B7699}#bf-checkout .bfco-fld:focus{border-color:var(--bf-accent-a, #22D3EE)}" +
    "#bf-checkout .bfco-fld[aria-invalid=true]{border-color:#F87171}" +
    "#bf-checkout .bfco-three{display:flex;gap:8px}#bf-checkout .bfco-three .bfco-fld{min-width:0}" +
    // the save row: a 44 px target (css/bf-phone.css) that takes the board's 18 px of layout; its top meets the ZIP row (no overlap
    // with those fields) and the box sits where the board has it, 8 px under them
    "#bf-checkout .bfco-save{display:flex;align-items:flex-start;gap:8px;min-height:44px;box-sizing:border-box;padding-top:8px;margin:-8px 0 -18px;line-height:18px;cursor:pointer}" +
    "#bf-checkout .bfco-save input{position:absolute;opacity:0;width:1px;height:1px}" +
    "#bf-checkout .bfco-box{width:18px;height:18px;border-radius:5px;flex:none;box-sizing:border-box;border:1px solid #2B3A6B;display:flex;align-items:center;justify-content:center;color:#070B18;font-size:11px;font-weight:800}" +
    "#bf-checkout .bfco-save input:checked + .bfco-box{background:var(--bf-accent-a, #22D3EE);border-color:var(--bf-accent-a, #22D3EE)}" +
    "#bf-checkout .bfco-save input:not(:checked) + .bfco-box span{visibility:hidden}" +
    "#bf-checkout .bfco-save input:focus-visible + .bfco-box{outline:2px solid var(--bf-accent-a, #22D3EE);outline-offset:2px}" +
    "#bf-checkout .bfco-sum{display:flex;flex-direction:column;gap:6px;margin-top:12px}" +
    "#bf-checkout .bfco-sum .bfco-row{justify-content:space-between}#bf-checkout .bfco-sum b{font-size:16px}" +   // the board: After this at the body size
    "#bf-checkout .bfco-note{margin:10px 2px}" +
    "#bf-checkout .bfco-err{margin:10px 2px 0;color:#F87171;font-size:13px}#bf-checkout .bfco-err:empty{display:none}" +
    "#bf-checkout .bfco-go{display:flex;align-items:center;justify-content:center;width:100%;height:48px;border:0;border-radius:14px;margin-top:12px;" +
      "background:linear-gradient(90deg,var(--bf-accent-a, #22D3EE),var(--bf-accent-b, #8B5CF6));color:#070B18;font:inherit;font-size:15px;font-weight:800;cursor:pointer}" +
    "#bf-checkout .bfco-note:not([hidden]) + .bfco-err:empty + .bfco-go{margin-top:0}" +
    "#bf-checkout .bfco-first .bfco-sum{margin-top:10px}" +
    "#bf-checkout .bfco-go:disabled{opacity:.55;cursor:default}" +
    "@media (max-width:760px){" +
      "#bf-checkout{align-items:flex-end}" +
      "#bf-checkout .bfco-sheet{width:100%;max-height:calc(100dvh - 40px);border:0;border-top:1px solid #2B3A6B;border-radius:22px 22px 0 0;" +
        "padding:10px 16px calc(24px + env(safe-area-inset-bottom, 0px));box-shadow:none}" +
      "#bf-checkout .bfco-grab{display:block}" +
      "#bf-checkout .bfco-fld{font-size:16px}" +   // iOS never zooms into a field under 16 px (css/bf-phone.css)
    "}";

  function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function n(v) { return Math.round(Number(v) || 0).toLocaleString("en-US"); }
  function token() { try { return localStorage.getItem("bf_token"); } catch (e) { return null; } }
  function addStyle() {
    if (document.getElementById("bf-checkout-css")) return;
    var st = document.createElement("style"); st.id = "bf-checkout-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  function addrText(a) {
    var cityLine = [a.city, [a.region, a.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    return [a.line1, a.line2, cityLine].filter(Boolean).join(", ");
  }
  function getJson(path) {
    return window.fetch(API + path, { headers: { "Authorization": "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  /* o: { listing: {id, title, price_bfc, is_digital}, sellerName, photo } */
  function open(o) {
    if (document.getElementById("bf-checkout")) return;
    addStyle();
    var L = o.listing || {}, price = Math.round(Number(L.price_bfc) || 0);
    /* NAMED (Nov 29 2026, CB2B, the owner's answer 1): BEFORE every item that was not digital asked a ship-to. AFTER the server's
       rule (lib/buyFlow.js needsAddress, migration 211e-2): it ships when it is not digital, not a service, not local pickup and
       not a garage sale item. A pickup item shows PICKUP in place of the address; a service or a digital item shows neither. */
    var physical = L.is_digital !== true && (L.listing_kind || "product") !== "service";
    var pickup = physical && (L.local_pickup === true || L.category === "garage_sale" || L.category_slug === "garage_sale");
    var ships = physical && !pickup;
    var veil = document.createElement("div"); veil.id = "bf-checkout";
    var box = document.createElement("section"); box.className = "bfco-sheet";
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "bfco-title");
    box.innerHTML = '<div class="bfco-grab" aria-hidden="true"></div><h2 id="bfco-title">Checkout</h2>' +
      '<div class="bfco-row bfco-item">' + (o.photo ? '<img class="bfco-photo" src="' + esc(o.photo) + '" alt="">' : '<span class="bfco-photo" aria-hidden="true"></span>') +
        '<div style="flex:1;min-width:0"><b>' + esc(L.title || "This listing") + '</b><div class="bfco-muted bfco-small">from ' + esc(o.sellerName || "the seller") + '</div></div></div>' +
      (ships ? '<div class="bfco-lbl">Ship to</div><div id="bfco-ship"></div>' : "") +
      (pickup ? '<div class="bfco-card bfco-pickup bfco-muted bfco-small" id="bfco-pickup">' + esc(PICKUP) + '</div>' : "") +
      '<div class="bfco-card bfco-sum"><div class="bfco-row"><span class="bfco-muted">Price</span><span>' + n(price) + ' BFC</span></div>' +
        '<div class="bfco-row"><span class="bfco-muted">Your balance</span><span id="bfco-bal">...</span></div>' +
        '<div class="bfco-row"><b>After this</b><b id="bfco-after">...</b></div></div>' +
      '<div class="bfco-muted bfco-small bfco-note" id="bfco-note" hidden>' + esc(NOTE) + '</div>' +
      '<p class="bfco-err" id="bfco-err" role="alert"></p>' +
      '<button type="button" class="bfco-go" id="bfco-go">Confirm purchase</button>';
    veil.appendChild(box); document.body.appendChild(veil);
    var saved = null, editing = true, balance = null, busy = false;
    var shipEl = box.querySelector("#bfco-ship"), note = box.querySelector("#bfco-note"), err = box.querySelector("#bfco-err"), go = box.querySelector("#bfco-go");

    function close(e) { if (e) e.preventDefault(); if (busy) return; if (veil.parentNode) veil.parentNode.removeChild(veil); document.removeEventListener("keydown", onKey); if (o.opener && o.opener.focus) o.opener.focus(); }
    function onKey(e) { if (e.key === "Escape") close(e); }
    veil.addEventListener("click", function (e) { if (e.target === veil) close(e); });
    document.addEventListener("keydown", onKey);

    function renderShip() {
      if (!shipEl) return;
      if (saved && !editing) {
        shipEl.innerHTML = '<div class="bfco-card"><b>' + esc(saved.name) + '</b><div class="bfco-muted bfco-small" style="margin-top:2px">' + esc(addrText(saved)) + '</div>' +
          '<button type="button" class="bfco-change" id="bfco-change">Change address</button></div>';
        shipEl.querySelector("#bfco-change").addEventListener("click", function () { editing = true; renderShip(); var f = shipEl.querySelector("input"); if (f) f.focus(); });
        note.hidden = false; box.classList.remove("bfco-first");
        return;
      }
      var v = saved || {};
      function fld(f, extra) {
        return '<input class="bfco-fld" name="' + f[0] + '" placeholder="' + esc(f[1]) + '" aria-label="' + esc(f[1]) + '" maxlength="' + f[2] + '"' +
          (f[3] ? " required" : "") + ' value="' + esc(v[f[0]] || "") + '"' + (extra || "") + '>';
      }
      shipEl.innerHTML = '<div class="bfco-form">' + fld(FIELDS[0], ' autocomplete="name"') + fld(FIELDS[1], ' autocomplete="address-line1"') + fld(FIELDS[2], ' autocomplete="address-line2"') +
        '<div class="bfco-three">' + fld(FIELDS[3], ' autocomplete="address-level2" style="flex:1.4"') + fld(FIELDS[4], ' autocomplete="address-level1" style="flex:1"') +
          fld(FIELDS[5], ' autocomplete="postal-code" inputmode="numeric" style="flex:1"') + '</div>' +
        '<label class="bfco-save bfco-muted bfco-small"><input type="checkbox" id="bfco-keep" checked><span class="bfco-box" aria-hidden="true"><span>&#10003;</span></span>Save this address for next time</label></div>';
      note.hidden = true; box.classList.add("bfco-first");   // CB2CheckoutFirst has no note, and its price card is 10 px below
    }
    function renderSums() {
      var b = box.querySelector("#bfco-bal"), a = box.querySelector("#bfco-after");
      if (balance === null) { b.textContent = "..."; a.textContent = "..."; return; }
      b.textContent = n(balance) + " BFC";
      a.textContent = n(balance - price) + " BFC";
      if (balance < price) { go.disabled = true; err.textContent = "You need " + n(price - balance) + " more BFC for this."; }
    }
    function readForm() {
      var out = {}, bad = null;
      FIELDS.forEach(function (f) {
        var i = shipEl.querySelector('input[name="' + f[0] + '"]'), v = i ? i.value.replace(/\s+/g, " ").trim() : "";
        var wrong = (f[3] && !v) || v.length > f[2];
        if (i) i.setAttribute("aria-invalid", wrong ? "true" : "false");
        if (wrong && !bad) bad = i;
        out[f[0]] = v;
      });
      return bad ? { bad: bad } : { ship: out };
    }

    renderShip(); renderSums();
    Promise.all([getJson("/api/wallet"), ships ? getJson("/api/marketplace/ship-address") : Promise.resolve(null)]).then(function (r) {
      if (!veil.parentNode) return;
      balance = r[0] && Number.isFinite(Number(r[0].balance)) ? Number(r[0].balance) : null;
      if (ships && r[1] && r[1].address && !shipEl.querySelector(".bfco-fld:focus")) {
        var typed = [].some.call(shipEl.querySelectorAll(".bfco-fld"), function (i) { return i.value; });
        if (!typed) { saved = r[1].address; editing = false; renderShip(); }
      }
      if (balance === null) { box.querySelector("#bfco-bal").textContent = "Not available"; box.querySelector("#bfco-after").textContent = "-"; }
      else renderSums();
    });
    if (go.focus) go.focus();

    go.addEventListener("click", function () {
      if (busy || go.disabled) return;
      err.textContent = "";
      var body = {};
      if (ships) {
        if (saved && !editing) { body.ship_to = saved; body.save_address = false; }
        else {
          var f = readForm();
          if (f.bad) { err.textContent = "Add where it ships: your name, street, city, state and ZIP."; f.bad.focus(); return; }
          body.ship_to = f.ship; body.save_address = !!(box.querySelector("#bfco-keep") || {}).checked;
        }
      }
      busy = true; go.disabled = true; go.textContent = "Paying...";
      window.fetch(API + "/api/marketplace/listings/" + encodeURIComponent(L.id) + "/buy", {
        method: "POST", headers: { "Authorization": "Bearer " + token(), "Content-Type": "application/json" }, body: JSON.stringify(body)
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          // NAMED (Dec 6 2026, MG-B): opened over a live (o.onBought), the sheet closes and the live goes on; otherwise the order page as before
          if (x.ok && x.d && typeof x.d.order_id === "string" && typeof o.onBought === "function") { busy = false; close(); o.onBought(x.d); return; }
          if (x.ok && x.d && typeof x.d.order_id === "string") { window.location.href = "/order.html?id=" + encodeURIComponent(x.d.order_id) + "&new=1"; return; }
          busy = false; go.disabled = false; go.textContent = "Confirm purchase";
          err.textContent = (x.d && x.d.error) || "The purchase did not go through. Nothing was charged.";
        })
        .catch(function () { busy = false; go.disabled = false; go.textContent = "Confirm purchase"; err.textContent = "No connection. Nothing was charged. Try again."; });
    });
  }

  window.BFCheckout = { open: open, FIELDS: FIELDS, NOTE: NOTE };
})();
