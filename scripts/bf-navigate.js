/* ══════════════════════════════════════════════════════════════════════════
   BF NAVIGATE - talk to navigate (SE, Dec 24 2026; spec-20-stage-e.html).
   SE 2026-12-24: "take me to Lead Radar" in the Oracle or the Guide's ask box answers, then "Going to Lead Radar in 3"
   with Cancel counts 3, 2, 1 and opens the page in the same tab. BEFORE: neither could open a page.

   DESTINATIONS is the backend's lib/navigate.js list, the same keys, labels, pages and names (the backend's
   scripts/checkStageE.js holds the two equal): curated member pages only. members: true marks a page a free account may not
   open (scripts/bf-access.js MEMBER_PAGES, and HQ's lessons.html).
   resolve(text, member) is the same rule as the server's: the whole message is "take me to", "go to", "open", "show me",
   "bring me to" or "navigate to" and one destination; no model call.
   countdown(host, nav) puts the chip in host. Only a curated key opens, at the list's own address. One countdown at a time:
   a new one, cancel(), a new message or leaving the page stops it. Cancel shows "Cancelled. You stay here."
   Nothing is stored and nothing is sent anywhere.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.bfNavigate) return;

  var DESTINATIONS = [
    { key: "dashboard", label: "Dashboard", href: "/dashboard.html", members: true, names: ["dashboard", "hq", "hq dashboard"] },
    { key: "home", label: "Home", href: "/home.html", members: false, names: ["home", "home feed", "feed"] },
    { key: "lead-radar", label: "Lead Radar", href: "/agents/lead-radar.html", members: true, names: ["lead radar", "leads", "radar"] },
    { key: "orders", label: "your orders", href: "/lessons.html", members: true, names: ["orders", "orders this week", "council orders"] },
    { key: "lessons", label: "Lessons", href: "/lessons.html", members: true, names: ["lessons", "what my council learned"] },
    { key: "freedom", label: "Freedom", href: "/lessons.html?view=freedom", members: true, names: ["freedom", "freedom number"] },
    { key: "mychart", label: "My Chart", href: "/mychart.html", members: true, names: ["chart", "my chart", "birth chart", "natal chart"] },
    { key: "oracle", label: "the Oracle", href: "/oracle.html", members: true, names: ["oracle", "termaximus"] },
    { key: "wallet", label: "Wallet", href: "/wallet.html", members: true, names: ["wallet", "bizcash", "bizcash wallet", "bfc wallet"] },
    { key: "agents", label: "Agent Hub", href: "/agents-hub.html", members: true, names: ["agents", "agent hub", "agents hub"] },
    { key: "calendar", label: "Calendar", href: "/calendar.html", members: true, names: ["calendar"] },
    { key: "crm", label: "CRM", href: "/crm.html", members: true, names: ["crm", "contacts"] },
    { key: "market", label: "Market", href: "/marketplace.html", members: false, names: ["market", "marketplace", "bizforce market"] },
    { key: "inbox", label: "Inbox", href: "/inbox.html", members: false, names: ["inbox", "messages"] },
    { key: "profile", label: "Profile", href: "/profile.html", members: false, names: ["profile"] },
    { key: "purchases", label: "My Purchases", href: "/my-purchases.html", members: false, names: ["purchases", "my purchases"] },
    { key: "settings", label: "Settings", href: "/settings.html", members: false, names: ["settings"] },
    { key: "billing", label: "Billing", href: "/billing.html", members: false, names: ["billing", "membership", "subscription"] },
    { key: "your-data", label: "Your data", href: "/your-data.html", members: false, names: ["your data", "data"] },
    { key: "privacy", label: "Privacy", href: "/privacy.html", members: false, names: ["privacy", "privacy policy"] },
    { key: "trust", label: "Trust", href: "/trust.html", members: false, names: ["trust", "trust page"] }
  ];
  var VERBS = ["take me to", "bring me to", "navigate to", "go to", "show me", "open"];
  var MAX_TEXT = 120;
  var SECONDS = 3;

  function byKey(key) { return DESTINATIONS.filter(function (d) { return d.key === key; })[0] || null; }
  function mayOpen(d, member) { return !!d && (member === true || d.members !== true); }
  function destinationOf(text) {
    var t = String(text == null ? "" : text).toLowerCase().replace(/\s+/g, " ").trim();
    if (!t || t.length > MAX_TEXT) return null;
    t = t.replace(/^[\s.,!?;:'"]+|[\s.,!?;:'"]+$/g, "").replace(/^please,? /, "").replace(/,? please$/, "").trim();
    var verb = VERBS.filter(function (v) { return t.indexOf(v + " ") === 0; })[0];
    if (!verb) return null;
    var rest = t.slice(verb.length + 1).trim().replace(/ page$/, "").replace(/^(the|my) /, "").trim();
    if (!rest) return null;
    return DESTINATIONS.filter(function (d) { return d.names.indexOf(rest) !== -1; })[0] || null;
  }
  function resolve(text, member) {
    var d = destinationOf(text);
    if (!d) return null;
    if (!mayOpen(d, member)) {
      return { navigate: null, members_only: true, note: d.label.charAt(0).toUpperCase() + d.label.slice(1) + " is for members. Billing is where membership starts.",
        link: { page: "billing.html", href: "/billing.html" } };
    }
    return { navigate: { key: d.key, label: d.label, href: d.href }, members_only: false, note: "Opening " + d.label + " for you." };
  }

  /* The chip: spec-20's .navc, word for word, under its own class. */
  function addStyle() {
    if (document.getElementById("bf-navigate-style")) return;
    var st = document.createElement("style");
    st.id = "bf-navigate-style";
    st.textContent =
      ".se-navc{margin:8px 16px 0;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;border:1px solid rgba(232,196,106,.45);background:rgba(232,196,106,.07);font-size:13.5px;color:#F1E6C8}" +
      ".se-navc em{font-style:normal;font-weight:800;color:#E8C46A}" +
      ".se-navc button{height:32px;padding:0 14px;border-radius:16px;border:1px solid rgba(232,196,106,.3);background:rgba(0,0,0,.3);font-family:inherit;font-weight:700;font-size:12px;color:#EBDDB6;cursor:pointer;flex:none}" +
      ".se-navc button:focus-visible{outline:2px solid var(--bf-accent-a, #22D3EE);outline-offset:2px}" +
      ".se-navc.gone{opacity:.5}";
    (document.head || document.documentElement).appendChild(st);
  }

  var current = null;   // { el, timer }
  function cancel() {
    if (!current) return false;
    var c = current;
    current = null;
    clearInterval(c.timer);
    c.el.classList.add("gone");
    c.el.textContent = "";
    var said = document.createElement("span");
    said.textContent = "Cancelled. You stay here.";
    c.el.appendChild(said);
    return true;
  }
  function countdown(host, nav) {
    var d = nav && typeof nav.key === "string" ? byKey(nav.key) : null;
    if (!host || !d) return null;
    cancel();
    addStyle();
    var el = document.createElement("div");
    el.className = "se-navc";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    var line = document.createElement("span");
    var label = document.createElement("b");
    label.textContent = d.label;
    var n = SECONDS;
    var num = document.createElement("em");
    num.textContent = String(n);
    line.appendChild(document.createTextNode("Going to "));
    line.appendChild(label);
    line.appendChild(document.createTextNode(" in "));
    line.appendChild(num);
    var stop = document.createElement("button");
    stop.type = "button";
    stop.textContent = "Cancel";
    el.appendChild(line);
    el.appendChild(stop);
    host.appendChild(el);
    var mine = { el: el, timer: 0 };
    stop.addEventListener("click", function (e) { e.stopPropagation(); if (current === mine) cancel(); });
    mine.timer = setInterval(function () {
      if (current !== mine) { clearInterval(mine.timer); return; }
      n--;
      num.textContent = String(n);
      if (n <= 0) {
        clearInterval(mine.timer);
        current = null;
        api.go(d.href);
      }
    }, 1000);
    current = mine;
    return el;
  }

  var api = {
    DESTINATIONS: DESTINATIONS, VERBS: VERBS, SECONDS: SECONDS,
    destinationOf: destinationOf, resolve: resolve, countdown: countdown, cancel: cancel,
    active: function () { return !!current; },
    go: function (href) { window.location.assign(href); }
  };
  window.addEventListener("pagehide", function () { cancel(); });
  window.bfNavigate = api;
})();
