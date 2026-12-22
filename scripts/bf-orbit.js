/* ══════════════════════════════════════════════════════════════════════════
   bf-orbit.js — the dashboard's top half (Nov 10 2026, orbit top half).

   Five portals on an elliptical orbit around a core: Grow, Sell, Connect,
   Agents and Oracle. Two swappable main boxes (Analytics and Store by
   default), the open portal's boxes as a living grid, an All tools view, and a
   "/" quick search. It replaces the 29-tile feature grid and the AI Agent
   Directory card; every one of those boxes is kept, byte for byte, in
   dashboard.html's <template id="orbitTools">, and is cloned from there.

   ONE READ. Every figure comes from one GET /api/dashboard/top, on load and on
   Refresh. A figure the route did not give is not shown: the box keeps its
   description alone. Nothing here invents a number, and the mailbox is shown
   as connected or not, never with an unread count (none can be known without
   reading the mailbox).

   THE LOOK (Nov 10 2026, visual match) is the approved mockup's, drawn in a
   680 x 330 viewBox and scaled to the panel: a starfield panel, an outer ring
   rx 275 / ry 110, an inner dashed ring rx 150 / ry 60, a core r 34 with a
   decorative halo and three-quarter arc (never a percentage), and portals of
   r 27 ON the ring with their labels 42 units under each circle. At rest
   Oracle is at the top centre, Agents upper right, Connect lower right, Sell
   lower left and Grow upper left (REST_BASE). The open portal grows to r 30
   with a halo and reads "<Name> (open)"; the others keep full opacity.

   MOTION, transform and opacity only. The portals drift along the ring (one
   turn in DRIFT_MS), paused on hover and focus, while a portal is open, and
   while the tab is hidden. Opening a portal turns the orbit so that portal
   comes forward to the lower-left slot (FRONT_DEG; TURN_MS, ease-out), so the
   ring settles in the approved arrangement. Under prefers-reduced-motion there
   is no drift, the turn snaps, and the beam's dot is still.

   THE MOON. The Oracle portal draws tonight's moon on this device from the
   date alone: the age is the time since a known new moon (2000-01-06 18:14
   UTC) modulo the mean synodic month (29.530588853 days), the lit fraction is
   (1 - cos(2 pi age / month)) / 2, and the phase is named in eighths. No
   network.

   STORAGE. localStorage bf_main_boxes (the two main boxes; cleared at sign-out
   by scripts/bf-session.js) and sessionStorage bf_orbit_portal (the open
   portal in this tab; a display choice, left on purpose). Every access is in
   try/catch.

   Every server string is set with textContent. No innerHTML.

   ORBIT STAGE 2 (Nov 11 2026, orbit stage 2).
   THE WEEKLY GOAL. /top's goal: with one set, the core reads THIS WEEK, the
   value large, "of <target> <unit>", and an arc round the core of value /
   target (capped at 100%), "Goal met" past it; a store goal adds "As of
   <time>"; a value the route could not read shows "Unavailable" and no arc,
   never 0. With none, the core is as it was (tracked visits and the fixed
   three-quarter arc) and "Set a weekly goal" sits under it. The setter is a
   dialog (five metrics, the store ones only with a store connected, a target,
   a currency for sales, the week's reset in this device's time zone), saved
   with PUT /api/user/preferences weekly_goal. The Store main box, with a store
   goal, shows "As of <time>" and "Sync now" (the store's own sync route).
   SATELLITES. GET /api/dashboard/pulse every PULSE_MS, only while the tab is
   visible and the orbit is on the screen: a dot for each agent running now on
   a tight orbit round the core (SAT.r), coloured by the portal the pulse names,
   at most SAT.max then "+N"; a slow turn, fading in and out; still under
   reduced motion.
   LINKS AND SPARKS. The pulse names the portal pairs an event can use; each is
   a faint dotted line in the ring's frame, bent through LINK_BEND_R so it
   never crosses the core. An event after the page loaded sends a spark along
   its link (SPARK.ms; transform and opacity only), or from the core to its
   portal; never during a turn (they wait, at most SPARK.queue, the older
   dropped); a still highlight under reduced motion. On a phone: a slim bar in
   the core box, a count of running agents on the Agents disc, and a pulse on
   the portal an event reaches.

   PH1 (Nov 19 2026, the orbit on a phone). BEFORE: up to 640 px the portals
   were a flat row of five discs under a core box, the labels cut to an
   ellipsis ("SELL (op..."), with 104 px of empty sky above the core.
   AFTER: up to 760 px (the site's phone breakpoint, css/bf-phone.css) it is
   the SAME orbit as the desktop's: the core, both rings, the beams, the
   links and their sparks, the satellites, the goal arc, the stars, the
   portals in the same order with the same emblems, colours and halo,
   drifting the same way, turning to the front when opened. Only the shape
   is the phone's: a CIRCLE (rx = ry, PHONE_VIEW) fitted to the stage's width
   with room for every label, in CSS pixels (scale 1): discs of 52 px
   (44 at least), labels in full (wrapped to two lines when " (open)" does
   not fit, never cut), the core sized so no label can reach it at any
   angle. THIS WEEK (the core's own figures, mirrored) and the goal button
   sit under the orbit at the card's full width (.orbit-below). Desktop
   unchanged: above 760 px VIEW is VIEW_WIDE and every figure is as before.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  var DRIFT_MS = 120000;
  var TURN_MS = 600;
  /* NAMED (Nov 21 2026, FX2): THE FIRST SETTLE. BEFORE, when the figures arrived the first portal opened with no turn: the
     slow drift stopped dead and the ring jumped to its resting arrangement in one frame. AFTER it settles there in SETTLE_MS:
     it leaves at the drift's own speed (no jerk), goes the short way round and comes to rest with its speed falling to 0
     (settleCurve, a cubic: the start's position and speed and the end's position and zero speed). Under reduced motion there
     is no drift and no settle: the ring is placed. */
  var SETTLE_MS = 1300;
  function settleCurve(t, D, V) { return D * (1 - Math.pow(1 - t, 3)) + (V - 3 * D) * t * (1 - t) * (1 - t); }
  /* FX3 (Nov 22 2026): THE DRIFT'S CLOCK STARTS WHEN THE FIGURES ARRIVE. BEFORE, the ring drifted from the page's first
     frame, so while the figures loaded it ran past the first portal's front place (Sell's is REST_BASE) and the settle had
     to turn back, by 3 deg/s times the load time. AFTER the ring waits, still, SETTLE_AHEAD behind REST_BASE; when the
     figures arrive the drift starts, and when the front place is SETTLE_DIST ahead the first portal opens with the settle,
     which only goes forward. SETTLE_DIST is half what the drift covers in SETTLE_MS: with it settleCurve is D(1 - (1-t)^2),
     so the speed falls evenly from the drift's to 0 and never rises above it (the fewest degrees a slow frame can skip). A
     first portal further round settles at once, from rest. Under reduced motion the ring is placed, as before. */
  var SETTLE_DIST = 360 / DRIFT_MS * SETTLE_MS / 2;
  /* FX3B (Nov 22 2026): NAMED BEFORE SETTLE_AHEAD = SETTLE_DIST + 0.2, so the drift ran about 70 ms before the settle took
     over: the settle began while the page was still drawing the figures that had just arrived, and a slow frame then
     made the ring catch up in one jump. AFTER the ring waits FIRST_LEAD_MS of drift further back, so the figures are
     drawn (and the first portal's boxes built, prepareGrid) while it drifts, and the settle starts on a quiet page. The
     settle itself (SETTLE_DIST, SETTLE_MS, settleCurve, the drift's speed at its start) is unchanged. */
  var FIRST_LEAD_MS = 1200;
  var SETTLE_AHEAD = SETTLE_DIST + 360 / DRIFT_MS * FIRST_LEAD_MS;
  var STEP_DEG = 72;
  var VIEW = { w: 680, h: 330, cx: 340, cy: 160, rx: 275, ry: 110, innerRx: 150, innerRy: 60, portalR: 27, labelDy: 42, coreR: 34, coreHaloR: 44 };
  /* PH1 (Nov 19 2026): the desktop's view, kept; VIEW is it above 760 px and phoneView(width) up to 760 px. On the phone
     every unit is a CSS pixel: discs of r 26 (52 px), labels 84 px wide and up to two lines (30 px) under each disc, a
     margin at the top for the open halo, the ring's radius the most the width allows (84 to 128), and the core no wider
     than leaves a label clear of it at every angle on the ring. */
  var VIEW_WIDE = VIEW;
  var PHONE_QUERY = "(max-width: 760px)";
  var PHONE_VIEW = { discR: 26, labelW: 84, labelH: 30, labelGap: 4, top: 46, bottom: 6, minR: 84, maxR: 128, coreMax: 120, coreMin: 64 };
  function phoneView(w) {
    var P = PHONE_VIEW, half = P.labelW / 2;
    var r = Math.max(P.minR, Math.min(P.maxR, w / 2 - half - 2));
    var core = Math.max(P.coreMin, Math.min(P.coreMax, 2 * (r - P.discR - P.labelGap - P.labelH - 4), 2 * (r * Math.sin(72 * Math.PI / 180) - half - 6)));
    var cy = P.top + r;
    return { w: w, h: Math.round(cy + r + P.discR + P.labelGap + P.labelH + P.bottom), cx: w / 2, cy: cy, rx: r, ry: r, innerRx: Math.round(r * 0.55), innerRy: Math.round(r * 0.55),
      portalR: P.discR, labelDy: P.discR + P.labelGap + P.labelH / 2, labelHalf: half + 4, labelH: P.labelH, coreR: core / 2, coreHaloR: core / 2 + 6,
      satR: core / 2 + 13, keepR: core / 2 + 18, haloR: 43 * (2 * P.discR / 54), phone: true };
  }
  // A portal at angle a sits at (cx + rx sin a, cy + ry cos a): 0 is the bottom centre, 180 the top centre.
  var FRONT_DEG = -36;    // the lower-left slot, where an opened portal comes to rest
  var REST_BASE = -108;   // Grow -108 (upper left), Sell -36, Connect 36, Agents 108, Oracle 180 (top centre)
  /* ORBIT STAGE 2 (Nov 11 2026, orbit stage 2). The satellites' orbit (r 58 round the core), the stars' clearance round
     the core (r 66, was the halo's 44 + 4), the goal button's place under the core, the sparks, the pulse's period. */
  var SAT = { r: 58, dotR: 3.6, max: 8, fadeMs: 600 };
  var CORE_KEEP_R = 66;
  var GOAL_BTN = { dy: 52, w: 104, h: 20 };
  var SPARK = { ms: 1200, queue: 3, litMs: 1500, fromCoreR: 120 };
  var LINK_BEND_R = 175;
  var PULSE_MS = 30000;
  var GOAL_METRICS = [
    { key: "tracked_visits", name: "Tracked visits", unit: "tracked visits", store: false },
    { key: "store_orders", name: "Store orders", unit: "store orders", store: true },
    { key: "store_sales", name: "Store sales", unit: null, store: true },
    { key: "card_visits", name: "Card visits", unit: "card visits", store: false },
    { key: "marketplace_orders", name: "Marketplace orders", unit: "marketplace orders", store: false }
  ];
  var PORTAL_COLOURS = ["grow", "sell", "connect", "agents", "oracle"];
  /* THE STARS (Nov 11 2026, still stars). The Oracle's abyss stars, kept STILL. oracle.html draws them on a canvas
     (makeStar and drawStarAt), inline in each Oracle page and inside its drift and twinkle loop, so they cannot be shared
     without changing those four pages: this is a faithful static copy in SVG, with drawStarAt's constants (ORACLE_STAR),
     makeStar's tints, sizes and alphas (STAR_LAYERS, from a seeded generator, not a random one each load). Each star: a
     soft radial halo, thin cross rays on the bright large ones, and a sharp core, whitened on the brightest. NAMED (Nov 11
     2026, one living sky): no POSITION animation; they now twinkle in place (ONE LIVING SKY below).
     THE SKY (Nov 11 2026, more and even stars). How many follows the panel's area (STAR_SKY: 40 on the 1152 x 565 panel
     of a 1440 px screen, the same density elsewhere, never under 18 or over 48), in the Oracle's own mix (its layers'
     counts, 240 : 120 : 50, small : medium : large bright). They are spread by a grid over the WHOLE panel, one star to a
     cell at a seeded jittered spot, so the sky is even without looking like a lattice. */
  var STAR_SEED = 36, STAR_LAYOUT_SEED = 1111;
  var ORACLE_STAR = { haloR: 2.2, haloAlpha: 0.5, spikeLen: 6, spikeAlpha: 0.5, spikeWidth: 0.8, coreR: 0.7, coreEdgeAlpha: 0.15, brightAbove: 0.7, brightMix: 0.6 };
  var STAR_TINTS = [{ r: 34, g: 211, b: 238 }, { r: 139, g: 92, b: 246 }, { r: 251, g: 191, b: 36 }];
  var STAR_LAYERS = [{ count: 240, minR: 0.4, maxR: 0.9 }, { count: 120, minR: 0.8, maxR: 1.6 }, { count: 50, minR: 1.4, maxR: 2.6 }];
  var STAR_SIZES = ["small", "medium", "large"];
  // count = clamp(round(refCount x panel area / (refW x refH)), min, max); cells = 1.5 x count, cols and rows even; the first
  // spot within jitter x the cell of its centre, then up to 12 more seeded spots over the cell; no two stars closer than
  // spacing x the cell's smaller side.
  var STAR_SKY = { refW: 1152, refH: 565, refCount: 40, min: 18, max: 48, spare: 1.5, jitter: 0.35, retries: 12, spacing: 0.6 };
  /* ONE LIVING SKY (Nov 11 2026, one living sky). ONE fixed set: the seeds above are constants, the layout keeps clear of
     everywhere anything can ever be (every place on the ring a portal at its open size and its halo can reach, every place
     a label with " (open)" can reach, the core, the search, and the reserved row above the search where the preview and
     status lines appear), and it is laid out again ONLY when the panel's width changes; hovering, opening, turning,
     drifting, previews, Refresh and new figures leave every star where it is.
     ALIVE IN PLACE: each star twinkles (its halo and core between 55% and 100% opacity) over a seeded 2.5 to 6 s with a
     seeded start, so no two pulse together, as the Oracle's stars do (each its own speed and phase); the rays of the
     spiked ones flare with it (opacity and a scale of 0.8 to 1.15 about the star's centre); the large ones glint now and
     then (a seeded 6 to 14 s). CSS keyframes on opacity and scale only: nothing moves. Paused while the tab is hidden or
     the panel is off the screen; none under reduced motion, where each star shines steadily at full.
     THE ORACLE'S COLOURS: its pickTint gives one star in six a tint, one of three, so the sky is 5/6 white and 1/18 each
     cyan, violet and gold; here those shares are dealt out exactly (largest remainder, at least one of each tint, each
     tint on at least one star bigger than the smallest), and a tinted star carries its tint clearly: a stronger halo and
     rays, and a core lightened toward white rather than white. */
  var STAR_TINT_NAMES = ["white", "cyan", "violet", "gold"];
  var STAR_WHITE = { r: 255, g: 255, b: 255 };
  var STAR_SHARES = [5 / 6, 1 / 18, 1 / 18, 1 / 18];
  var STAR_TINT_SEED = 1777;
  // A tinted star: its halo (as wide as the Oracle draws it) at 0.8 x alpha, its rays at 0.8 x alpha, its core's centre the tint 35% toward white,
  // its core's edge at 0.6 x alpha, and never fainter than alpha 0.5.
  var STAR_TINT_LOOK = { haloAlpha: 0.8, rayAlpha: 0.8, coreMix: 0.35, coreEdgeAlpha: 0.6, minAlpha: 0.5 };
  var STAR_TWINKLE = { seed: 4242, minDur: 2.5, maxDur: 6, low: 0.55, flareMin: 0.8, flareMax: 1.15, glintMin: 6, glintMax: 14, glintR: 2.6, glintLen: 4.8 };
  var SYNODIC_DAYS = 29.530588853;
  var KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
  var DAY_MS = 86400000;
  var DEFAULT_MAIN = ["analytics", "store"];
  var SEARCH_MAX = 8;

  var PORTALS = [
    { key: "grow", title: "Grow", tools: ["analytics", "self-reviews", "certifications", "lead-radar", "prospecting", "sms-drip"] },
    { key: "sell", title: "Sell", tools: ["store", "inventory", "marketplace", "services", "crm", "bfc-wallet", "receipts", "crowdfunding", "my-purchases", "garage-sale"] },
    { key: "connect", title: "Connect", tools: ["mailbox", "messages", "business-chat", "digital-cards", "business-identity", "profile-page", "artists"] },
    { key: "agents", title: "Agents", tools: ["agent-directory", "agent-proposals", "integrations", "routines", "saved-prompts"] },
    // SA 2026-12-21: Lessons (lessons.html) directly after Synastry, as the brief places its card. BEFORE: Synastry was followed by The Third.
    { key: "oracle", title: "Oracle", tools: ["oracle", "mychart", "synastry", "lessons", "the-third"] }
  ];
  var UTILITIES = { key: "utilities", title: "Utilities", tools: ["billing", "media-library", "bizdoc", "calendar", "settings", "your-data"] };
  var GROUPS = PORTALS.concat([UTILITIES]);

  /* ── storage, never trusted to work ── */
  function readLocal() { try { return window.localStorage.getItem("bf_main_boxes"); } catch (e) { return null; } }
  function writeLocal(value) { try { window.localStorage.setItem("bf_main_boxes", value); return true; } catch (e) { return false; } }
  function readSession() { try { return window.sessionStorage.getItem("bf_orbit_portal"); } catch (e) { return null; } }
  function writeSession(value) {
    try {
      if (value) window.sessionStorage.setItem("bf_orbit_portal", value);
      else window.sessionStorage.removeItem("bf_orbit_portal");
    } catch (e) { /* storage unavailable: the choice lasts this page only */ }
  }

  /* ── the moon, from the date alone ── */
  function moonPhase(when) {
    var ms = typeof when === "number" ? when : (when instanceof Date ? when.getTime() : Date.now());
    var age = ((ms - KNOWN_NEW_MOON_MS) / DAY_MS) % SYNODIC_DAYS;
    if (age < 0) age += SYNODIC_DAYS;
    var fraction = age / SYNODIC_DAYS;
    var illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2;
    var NAMES = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    var name = NAMES[Math.floor(fraction * 8 + 0.5) % 8];
    return { age: age, fraction: fraction, illumination: illumination, name: name, waxing: fraction < 0.5 };
  }
  /* The lit part of a disc of radius r at (cx, cy): the lit half's outer edge,
     then the terminator, an ellipse of x-radius r*|cos(2 pi f)|, back to the top.
     Waxing is lit on the right, waning on the left (as seen from the north). */
  function moonPath(fraction, cx, cy, r) {
    var f = ((fraction % 1) + 1) % 1;
    var rx = Math.abs(Math.cos(2 * Math.PI * f)) * r;
    var top = cx + " " + (cy - r), bottom = cx + " " + (cy + r);
    var outerSweep = f < 0.5 ? 1 : 0;
    var innerSweep = (f % 0.5) < 0.25 ? 0 : 1;
    return "M " + top + " A " + r + " " + r + " 0 0 " + outerSweep + " " + bottom +
      " A " + rx.toFixed(3) + " " + r + " 0 0 " + innerSweep + " " + top + " Z";
  }

  /* ── the figures: only what the route gave ── */
  function n(x) { return typeof x === "number" && isFinite(x) ? x : null; }
  function plural(k, one, many) { return k + " " + (k === 1 ? one : many); }
  function bytes(b) {
    if (b >= 1073741824) return (b / 1073741824).toFixed(1) + " GB";
    if (b >= 1048576) return (b / 1048576).toFixed(1) + " MB";
    if (b >= 1024) return Math.round(b / 1024) + " KB";
    return b + " B";
  }
  function shortDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return M[d.getUTCMonth()] + " " + d.getUTCDate();
  }
  /* { text, value } for a box, or null when the route gave nothing for it.
     value orders the grid (busiest first); level figures (a balance, storage)
     are shown but are not activity, so their value is 0. */
  function figureFor(slug, top) {
    if (!top) return null;
    var c = top.counts || {};
    var count = function (k, one, many) { var v = n(c[k]); return v === null ? null : { text: plural(v, one, many), value: v }; };
    switch (slug) {
      case "analytics": {
        var v = top.visits;
        if (!v || n(v.this_week) === null) return null;
        if (v.tracked === false) return { text: "No tracked visits yet", value: 0 };
        return { text: plural(v.this_week, "tracked visit", "tracked visits") + " this week", value: v.this_week };
      }
      case "self-reviews": {
        var sr = top.self_reviews;
        if (!sr || !sr.latest_at) return null;
        var when = shortDate(sr.latest_at);
        if (!when) return null;
        var recent = Date.parse(top.generated_at || "") - Date.parse(sr.latest_at) < 7 * DAY_MS;
        return { text: "Latest review " + when, value: recent ? 1 : 0 };
      }
      case "certifications": {
        var ce = top.certifications;
        if (!ce || n(ce.earned) === null || n(ce.total) === null) return null;
        return { text: ce.earned + " of " + ce.total + " earned", value: ce.earned };
      }
      // NAMED (Nov 23 2026, LR-2): BEFORE "scored leads" (the owner account's radar). AFTER counts.leads is the member's own new leads.
      case "lead-radar": return count("leads", "new lead", "new leads");
      case "prospecting": return count("prospects", "prospect", "prospects");
      case "sms-drip": return count("sms_subscribers", "subscriber", "subscribers");
      case "store": {
        var st = top.store;
        if (!st) return null;
        if (st.connected === false) return { text: "Connect a store to see orders", value: 0 };
        if (st.connected !== true || n(st.orders_this_week) === null) return null;
        return { text: plural(st.orders_this_week, "order", "orders") + " this week", value: st.orders_this_week };
      }
      case "inventory": {
        var low = top.store && top.store.low_stock;
        if (!low || n(low.count) === null) return null;
        if (low.count === 0) return { text: "Nothing at or below its reorder point", value: 0 };
        return { text: low.count + " at or below reorder point", value: low.count };
      }
      case "marketplace": {
        var mk = top.marketplace;
        if (!mk || n(mk.orders_this_week) === null) return null;
        return { text: plural(mk.orders_this_week, "order", "orders") + " this week", value: mk.orders_this_week };
      }
      case "crm": return count("crm_customers", "customer", "customers");
      case "bfc-wallet": {
        var w = top.wallet;
        if (!w || n(w.balance) === null) return null;
        return { text: "Balance " + w.balance + " BFC", value: 0, level: true };
      }
      case "crowdfunding": return count("campaigns", "campaign", "campaigns");
      case "my-purchases": return count("purchases", "purchase", "purchases");
      case "mailbox": {
        var mb = top.mailbox;
        if (!mb || typeof mb.connected !== "boolean") return null;
        return { text: mb.connected ? "Connected" : "Not connected", value: 0 };
      }
      case "digital-cards": {
        var cd = top.cards;
        if (!cd || n(cd.count) === null || n(cd.views_today) === null) return null;
        if (cd.count === 0) return { text: "No cards yet", value: 0 };
        return { text: plural(cd.views_today, "visit", "visits") + " today", value: cd.views_today };
      }
      case "agent-directory": {
        var ag = top.agents;
        if (!ag || !Array.isArray(ag.running_now) || !ag.running_now.length) return null;
        return { text: plural(ag.running_now.length, "agent", "agents") + " running now", value: ag.running_now.length };
      }
      case "agent-proposals": {
        var p = n(top.proposals_pending);
        if (p === null) return null;
        if (p === 0) return { text: "Nothing waiting for you", value: 0 };
        return { text: p + " waiting for your approval", value: p };
      }
      case "routines": return count("routines", "routine", "routines");
      case "saved-prompts": return count("saved_prompts", "saved prompt", "saved prompts");
      case "media-library": {
        var md = top.media;
        if (!md || n(md.used_bytes) === null || n(md.cap_bytes) === null) return null;
        return { text: bytes(md.used_bytes) + " of " + bytes(md.cap_bytes) + " used", value: 0, level: true };
      }
      case "bizdoc": return count("bizdoc_documents", "document", "documents");
      default: return null;
    }
  }
  /* Busiest first: boxes with a non-zero figure (or a level figure), by value;
     then the rest in the portal's fixed order. */
  function orderTools(slugs, top) {
    var rows = slugs.map(function (slug, i) { return { slug: slug, i: i, fig: figureFor(slug, top) }; });
    var busy = rows.filter(function (r) { return r.fig && (r.fig.value > 0 || r.fig.level); });
    var rest = rows.filter(function (r) { return busy.indexOf(r) === -1; });
    busy.sort(function (a, b) { return (b.fig.value - a.fig.value) || (a.i - b.i); });
    return busy.concat(rest);
  }
  // What needs the member, per portal: Agents the proposals waiting, Sell the low stock. No badge at 0.
  function attention(top) {
    var out = {};
    var p = top ? n(top.proposals_pending) : null;
    if (p !== null && p > 0) out.agents = p;
    var low = top && top.store && top.store.low_stock ? n(top.store.low_stock.count) : null;
    if (low !== null && low > 0) out.sell = low;
    return out;
  }
  function firstPortal(top) {
    var a = attention(top), best = null;
    PORTALS.forEach(function (p) { if (a[p.key] && (best === null || a[p.key] > a[best])) best = p.key; });
    return best || "sell";
  }

  /* ── the page ── */
  var root = document.getElementById("orbitTop");
  if (!root) return;
  var stage = document.getElementById("orbitStage");
  var svg = document.getElementById("orbitSvg");
  var panel = document.getElementById("orbitPanel");
  var starsSvg = document.getElementById("orbitStars");
  var grid = document.getElementById("orbitGrid");
  var mainWrap = document.getElementById("orbitMain");
  var allTools = document.getElementById("orbitAllTools");
  var preview = document.getElementById("orbitPreview");
  var search = document.getElementById("orbitSearch");
  var results = document.getElementById("orbitResults");
  var refresh = document.getElementById("orbitRefresh");
  var status = document.getElementById("orbitStatus");
  var say = document.getElementById("orbitSay");
  var template = document.getElementById("orbitTools");

  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined && text !== null) x.textContent = String(text); return x; }
  function sv(tag, attrs) { var x = document.createElementNS(SVG_NS, tag); Object.keys(attrs || {}).forEach(function (k) { x.setAttribute(k, attrs[k]); }); return x; }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  // Each tool's box, title and link, from the template: the boxes as the old grid had them.
  var TOOL = {};
  (function readTools() {
    var frag = template && template.content ? template.content : null;
    if (!frag) return;
    Array.prototype.forEach.call(frag.children, function (node) {
      var slug = node.getAttribute("data-card") || (node.id === "agentDirectoryLanding" ? "agent-directory" : null);
      if (!slug) return;
      var h = node.querySelector("h3");
      var a = node.querySelector("a.bf-btn");
      var href = a ? a.getAttribute("href") : (slug === "agent-directory" ? "agents-hub.html" : null);
      TOOL[slug] = { slug: slug, node: node, title: h ? String(h.textContent).trim() : slug, href: href };
    });
  }());
  function groupOf(slug) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].tools.indexOf(slug) !== -1) return GROUPS[i];
    return null;
  }
  function everyTool() { return GROUPS.reduce(function (all, g) { return all.concat(g.tools); }, []).filter(function (s) { return !!TOOL[s]; }); }

  var state = {
    top: null, open: null, mains: readMains(), base: 0, turn: null, hover: false, focus: false, last: 0, frame: 0,
    allOpen: false, active: -1, matches: [], prepared: null   // FX3B: the first portal's boxes built ahead (prepareGrid)
  };
  function readMains() {
    var raw = readLocal(), list = null;
    try { list = raw ? JSON.parse(raw) : null; } catch (e) { list = null; }
    if (!Array.isArray(list) || list.length !== 2 || list[0] === list[1] || !groupOf(list[0]) || !groupOf(list[1])) return DEFAULT_MAIN.slice();
    return list.slice();
  }
  function reduced() { try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  // PH1 (Nov 19 2026): NAMED BEFORE narrow(), "(max-width: 640px)", chose the phone row. AFTER the phone is the orbit's
  // own view (phoneView), at the site's 760 px breakpoint.
  function phone() { try { return !!(window.matchMedia && window.matchMedia(PHONE_QUERY).matches); } catch (e) { return false; } }
  // The ring frame's lengths (the link bend, a spark's start) scale with the ring: 1 on a desktop.
  function ringK() { return VIEW.rx / VIEW_WIDE.rx; }

  /* ── the orbit ── */
  var portalBtn = {}, beam = {}, badge = {}, portalName = {};
  var core, links;
  var below, week;   // PH1: the phone's rows under the orbit
  var goalArc, goalBtn, satSpin, satMore, satCount, satDot = {}, linkPath = {};
  function emblem(key) {
    var g = sv("svg", { viewBox: "0 0 40 40", "class": "orbit-emblem", "aria-hidden": "true", focusable: "false" });
    if (key === "grow") g.appendChild(sv("polygon", { points: "20,6 34,32 6,32" }));
    else if (key === "sell") { g.appendChild(sv("polygon", { points: "20,5 33,12.5 33,27.5 20,35 7,27.5 7,12.5" })); g.appendChild(sv("circle", { cx: "20", cy: "20", r: "4" })); }
    else if (key === "connect") { g.appendChild(sv("circle", { cx: "15", cy: "20", r: "9" })); g.appendChild(sv("circle", { cx: "25", cy: "20", r: "9" })); }
    else if (key === "agents") {
      g.appendChild(sv("circle", { cx: "20", cy: "20", r: "3", "class": "orbit-emblem-fill" }));
      [0, 60, 120].forEach(function (deg) { g.appendChild(sv("ellipse", { cx: "20", cy: "20", rx: "15", ry: "6", transform: "rotate(" + deg + " 20 20)" })); });
    } else if (key === "oracle") {
      var m = moonPhase(Date.now());
      g.setAttribute("class", "orbit-emblem orbit-moon");
      g.setAttribute("data-moon", m.name);
      var title = sv("title", {}); title.textContent = m.name; g.appendChild(title);
      g.appendChild(sv("circle", { cx: "20", cy: "20", r: "14", "class": "orbit-moon-dark" }));
      g.appendChild(sv("path", { d: moonPath(m.fraction, 20, 20, 14), "class": "orbit-moon-lit" }));
    }
    return g;
  }
  // A point on the ring's circle frame (radius rx, before the squash) at angle a, for a turned-with-the-ring drawing.
  function framePoint(a, r) { var rad = a * Math.PI / 180; return (r * Math.sin(rad)).toFixed(1) + " " + (r * Math.cos(rad)).toFixed(1); }
  /* ── the still stars ── */
  // A small seeded generator (mulberry32): the same stars, in the same places, on every load of the same panel size.
  function seeded(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // How many stars a panel of w x h holds: the 1440 px panel's density, never under min or over max.
  function starCount(w, h) {
    return Math.max(STAR_SKY.min, Math.min(STAR_SKY.max, Math.round(STAR_SKY.refCount * (w * h) / (STAR_SKY.refW * STAR_SKY.refH))));
  }
  // The Oracle's mix for n stars: its layers' counts as shares (small, medium, large bright), at least one large.
  function starMix(n) {
    var total = STAR_LAYERS[0].count + STAR_LAYERS[1].count + STAR_LAYERS[2].count;
    var large = Math.max(1, Math.round(n * STAR_LAYERS[2].count / total)), small = Math.round(n * STAR_LAYERS[0].count / total);
    return [small, n - small - large, large];
  }
  // makeStar's look: radius in the layer's range, alpha .12 + u^2 * .8, one star in six tinted, rays when large and bright.
  // want: "spiked" (the large bright ones: makeStar drawn again until it gives rays), "plain" (drawn again until it gives none), or any.
  function oracleStar(rnd, L, want) {
    var star = null;
    for (var n = 0; n < 400 && !star; n++) {
      var r = L.minR + rnd() * (L.maxR - L.minR);
      var alpha = 0.12 + Math.pow(rnd(), 2) * 0.8;
      var tint = rnd() < 1 / 6 ? STAR_TINTS[Math.floor(rnd() * STAR_TINTS.length)] : { r: 255, g: 255, b: 255 };
      var s = { r: r, alpha: alpha, tint: tint, spiked: r > L.minR + (L.maxR - L.minR) * 0.6 && alpha > 0.6 };
      if (!want || (want === "spiked") === s.spiked) star = s;
    }
    return star || { r: L.maxR, alpha: want === "spiked" ? 0.92 : 0.5, tint: { r: 255, g: 255, b: 255 }, spiked: want === "spiked" };
  }
  // n looks in the Oracle's mix, in a seeded order, so the sizes are spread over the sky.
  function starLooks(n) {
    var rnd = seeded(STAR_SEED), out = [], mix = starMix(n === undefined ? STAR_SKY.refCount : n);
    STAR_LAYERS.forEach(function (L, k) {
      for (var i = 0; i < mix[k]; i++) { var s = oracleStar(rnd, L, k === 2 ? "spiked" : null); s.size = STAR_SIZES[k]; out.push(s); }
    });
    for (var j = out.length - 1; j > 0; j--) { var m = Math.floor(rnd() * (j + 1)), t = out[j]; out[j] = out[m]; out[m] = t; }
    starDeal(out);
    return out;
  }
  // The Oracle's colours dealt over these stars (again over the ones placed, once the layout is done, so the shares hold
  // for the sky as drawn). Each tint shows on at least one star bigger than the smallest: a small one of that tint trades
  // with a white medium or large one.
  function starDeal(looks) {
    var tints = starTints(looks.length);
    for (var k = 1; k < STAR_TINT_NAMES.length; k++) {
      var mine = [], white = [];
      looks.forEach(function (s, i) { if (tints[i] === k) mine.push(i); else if (tints[i] === 0 && s.size !== "small") white.push(i); });
      if (mine.length && white.length && mine.every(function (i) { return looks[i].size === "small"; })) { tints[white[0]] = k; tints[mine[0]] = 0; }
    }
    looks.forEach(function (s, i) { s.tint = tints[i] ? STAR_TINTS[tints[i] - 1] : STAR_WHITE; s.tintName = STAR_TINT_NAMES[tints[i]]; });
  }
  // The Oracle's shares dealt to n stars (0 white, 1 cyan, 2 violet, 3 gold): largest remainder, at least one of each tint,
  // in a seeded order.
  function starTints(n) {
    var raw = STAR_SHARES.map(function (s) { return s * n; }), counts = raw.map(Math.floor), left = n - counts.reduce(function (a, b) { return a + b; }, 0);
    raw.map(function (v, k) { return { k: k, f: v - Math.floor(v) }; }).sort(function (a, b) { return b.f - a.f || a.k - b.k; }).slice(0, left).forEach(function (o) { counts[o.k]++; });
    for (var k = 1; k < counts.length; k++) if (counts[k] < 1 && counts[0] > 1) { counts[k]++; counts[0]--; }
    var list = [];
    counts.forEach(function (c, k) { for (var i = 0; i < c; i++) list.push(k); });
    var rnd = seeded(STAR_TINT_SEED);
    for (var j = list.length - 1; j > 0; j--) { var m = Math.floor(rnd() * (j + 1)), t = list[j]; list[j] = list[m]; list[m] = t; }
    return list;
  }
  function starTinted(look) { return !!look.tint && !(look.tint.r === 255 && look.tint.g === 255 && look.tint.b === 255); }
  // How far a star's light reaches: its rays at their longest flare when it has them, else its halo.
  function starReach(look) {
    return look.r * (look.spiked ? ORACLE_STAR.spikeLen * STAR_TWINKLE.flareMax : ORACLE_STAR.haloR);
  }
  // A star's own twinkle, from its place in the sky: a duration of 2.5 to 6 s, a start somewhere in it, and for the large
  // ones a glint every 6 to 14 s, with its own start.
  function starTwinkle(i) {
    var rnd = seeded(STAR_TWINKLE.seed + 7919 * i), T = STAR_TWINKLE;
    var dur = T.minDur + rnd() * (T.maxDur - T.minDur), delay = -rnd() * dur, gl = T.glintMin + rnd() * (T.glintMax - T.glintMin), glDelay = -rnd() * gl;
    return { dur: +dur.toFixed(2), delay: +delay.toFixed(2), glint: +gl.toFixed(2), glintDelay: +glDelay.toFixed(2) };
  }
  // Where a star may not sit, in the panel's pixels: g = { w, h, gap, edge, circles: [{x, y, r}], boxes: [{x, y, w, h}] }.
  function starClear(x, y, reach, g) {
    var k, c, b, dx, dy, room = g.edge + reach - g.gap;
    if (x < room || y < room || x > g.w - room || y > g.h - room) return false;
    for (k = 0; k < g.circles.length; k++) { c = g.circles[k]; if ((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < (c.r + reach) * (c.r + reach)) return false; }
    for (k = 0; k < g.boxes.length; k++) {
      b = g.boxes[k]; dx = Math.max(b.x - x, 0, x - (b.x + b.w)); dy = Math.max(b.y - y, 0, y - (b.y + b.h));
      if (dx * dx + dy * dy < reach * reach) return false;
    }
    return true;
  }
  // The grid: about spare x n cells shaped like the panel, an even number of columns and of rows, so each quadrant is whole cells.
  function starGrid(g, n) {
    var want = Math.ceil(n * STAR_SKY.spare);
    var cols = Math.max(2, 2 * Math.round(Math.sqrt(want * g.w / g.h) / 2)), rows = Math.max(2, 2 * Math.ceil(want / cols / 2));
    return { cols: cols, rows: rows, cw: g.w / cols, ch: g.h / rows };
  }
  /* The seeded layout. Each quadrant takes a quarter of the stars (the odd ones to seeded quadrants), in its cells with room,
     in a seeded order. A star sits at its cell's jittered spot, else the first clear of 12 more seeded spots in the cell (one
     in each twelfth of it, nearest first). A cell with no clear spot is skipped, and its star goes to the most open free
     cell, in its own quadrant first; never a second star in a cell. No two stars closer than spacing x the cell's smaller
     side, no two large ones in neighbouring cells. A large star whose rays fit in no free cell (the phone row has no 16 px
     of clear sky) is drawn as a plain medium one; a small or medium bright one, at alpha .6, which by Oracle's rule has no
     rays. The result's .report says how many cells were skipped and reused, and how many stars were changed. */
  function starLayout(g) {
    var n = starCount(g.w, g.h), grid = starGrid(g, n), looks = starLooks(n), placed = [], used = {};
    var report = { count: n, cols: grid.cols, rows: grid.rows, skipped: 0, rehomed: 0, asMedium: 0, dimmed: 0, unplaced: 0 };
    var minGap = STAR_SKY.spacing * Math.min(grid.cw, grid.ch), cells = [], row, col;
    for (row = 0; row < grid.rows; row++) for (col = 0; col < grid.cols; col++) {
      var rnd = seeded(STAR_LAYOUT_SEED + 7919 * (row * grid.cols + col)), x0 = col * grid.cw, y0 = row * grid.ch;
      var first = { x: x0 + grid.cw * (0.5 + STAR_SKY.jitter * (2 * rnd() - 1)), y: y0 + grid.ch * (0.5 + STAR_SKY.jitter * (2 * rnd() - 1)) }, more = [];
      // NAMED (Nov 11 2026, one living sky): the phone row's sky is small pockets between the discs' halos, so its cells
      // look at 96 spots (a 12 x 8 grid of them) instead of 12 (4 x 3); the rules a star must meet are the same.
      var sc = g.narrow ? 12 : 4, sr = g.narrow ? 8 : 3;
      for (var s = 0; s < sc * sr; s++) more.push({ x: x0 + grid.cw * (s % sc + rnd()) / sc, y: y0 + grid.ch * (Math.floor(s / sc) + rnd()) / sr });
      more.sort(function (a, b) { return Math.hypot(a.x - first.x, a.y - first.y) - Math.hypot(b.x - first.x, b.y - first.y); });
      cells.push({ row: row, col: col, spots: [first].concat(more), q: (row < grid.rows / 2 ? 0 : 2) + (col < grid.cols / 2 ? 0 : 1) });
    }
    var nearLarge = function (cell) { return placed.some(function (p) { return p.look.size === "large" && Math.abs(p.row - cell.row) <= 1 && Math.abs(p.col - cell.col) <= 1; }); };
    var fits = function (pt, reach) {
      return starClear(pt.x, pt.y, reach + g.gap, g) && placed.every(function (p) { var d = Math.hypot(p.x - pt.x, p.y - pt.y); return d >= minGap && d >= p.reach + reach + g.gap; });
    };
    var put = function (cell, look) {
      var reach = starReach(look);
      for (var i = 0; i < cell.spots.length; i++) {
        if (fits(cell.spots[i], reach)) { placed.push({ i: placed.length, x: cell.spots[i].x, y: cell.spots[i].y, reach: reach, look: look, row: cell.row, col: cell.col }); used[cell.row + "," + cell.col] = 1; return true; }
      }
      return false;
    };
    var pick = seeded(STAR_LAYOUT_SEED), quota = [0, 0, 0, 0].map(function () { return Math.floor(n / 4); });
    [0, 1, 2, 3].map(function (q) { return { q: q, k: pick() }; }).sort(function (a, b) { return a.k - b.k; }).slice(0, n % 4).forEach(function (o) { quota[o.q]++; });
    var keyed = cells.map(function (c) { return { c: c, k: pick(), open: c.spots.some(function (pt) { return starClear(pt.x, pt.y, 3 + g.gap, g); }) }; }), chosen = [];
    [0, 1, 2, 3].forEach(function (q) {
      chosen = chosen.concat(keyed.filter(function (o) { return o.c.q === q; }).sort(function (a, b) { return (b.open ? 1 : 0) - (a.open ? 1 : 0) || a.k - b.k; })
        .slice(0, quota[q]).map(function (o) { return o.c; }));
    });
    chosen.sort(function (a, b) { return a.row - b.row || a.col - b.col; });
    var waiting = [], li = 0;
    chosen.forEach(function (cell) {
      var look = looks[li++];
      if (look.size === "large" && nearLarge(cell)) {
        for (var j = li; j < looks.length; j++) if (looks[j].size !== "large") { looks[li - 1] = looks[j]; looks[j] = look; look = looks[li - 1]; break; }
      }
      if (!put(cell, look)) { report.skipped++; waiting.push({ look: look, q: cell.q }); }
    });
    var rehome = function (wt) {
      var reach = starReach(wt.look);
      var free = cells.filter(function (c) { return !used[c.row + "," + c.col] && !(wt.look.size === "large" && nearLarge(c)); })
        .map(function (c) { return { c: c, open: c.spots.filter(function (pt) { return fits(pt, reach); }).length }; }).filter(function (o) { return o.open > 0; })
        .sort(function (a, b) { return (a.c.q === wt.q ? 0 : 1) - (b.c.q === wt.q ? 0 : 1) || b.open - a.open || a.c.row - b.c.row || a.c.col - b.c.col; });
      return free.length > 0 && put(free[0].c, wt.look);
    };
    var plain = seeded(STAR_SEED + 1);
    waiting.forEach(function (wt) {
      if (rehome(wt)) { report.rehomed++; return; }
      if (wt.look.size === "large") {
        var was = wt.look;
        wt.look = oracleStar(plain, STAR_LAYERS[1], "plain"); wt.look.size = "medium"; wt.look.tint = was.tint; wt.look.tintName = was.tintName; report.asMedium++;
        if (rehome(wt)) { report.rehomed++; return; }
      } else if (wt.look.spiked) {
        wt.look = { r: wt.look.r, alpha: 0.6, tint: wt.look.tint, tintName: wt.look.tintName, size: wt.look.size, spiked: false }; report.dimmed++;
        if (rehome(wt)) { report.rehomed++; return; }
      }
      report.unplaced++;
    });
    starDeal(placed.map(function (p) { return p.look; }));
    placed.report = report; placed.grid = grid; placed.minGap = minGap;
    return placed;
  }
  // The widest a portal's label can be, " (open)" and all, from its letters (not measured, so a font arriving late changes
  // nothing): 9 px a title letter (10.5 px bold capitals spaced .08em), 7 px a letter of " (open)", and 12 px either side.
  var STAR_KEEP = { titleCh: 9, openCh: 7, labelPad: 12, labelH: 18, haloR: 43 };
  function starLabelHalf() {
    var most = 0;
    PORTALS.forEach(function (p) { most = Math.max(most, String(p.title || p.key).length); });
    return (most * STAR_KEEP.titleCh + " (open)".length * STAR_KEEP.openCh) / 2 + STAR_KEEP.labelPad;
  }
  // Where the stars may not be: the union of everywhere anything in the panel can EVER be, whatever is open, hovered,
  // turning or shown. Wide: at every degree of the ring a portal can drift to, its open halo (r 43) and its disc at the
  // open size, and its widest label; the core (PH1: the phone's orbit the same way, in its own view).
  // Both: the search and the reserved row above it where the preview and status lines appear. The sky's height is the
  // panel's without the results list (which opens below the search, over the sky, and does not move a star).
  function starGeometry() {
    var pr = panel.getBoundingClientRect();
    var box = function (node, grow) { var r = node.getBoundingClientRect(); return { x: r.left - pr.left - grow, y: r.top - pr.top - grow, w: r.width + 2 * grow, h: r.height + 2 * grow }; };
    var listH = 0;
    if (results && !results.hidden) { var lr = results.getBoundingClientRect(); listH = lr.height ? lr.height + 6 : 0; }
    // The phone row has little room: stars sit closer to it and to the edge there.
    var g = { w: pr.width, h: pr.height - listH, gap: VIEW.phone ? 1 : 4, edge: VIEW.phone ? 3 : 6, narrow: !!VIEW.phone, circles: [], boxes: [] };
    var sr = stage.getBoundingClientRect();
    // PH1 (Nov 19 2026): NAMED BEFORE the phone row had its own branch (each disc, its halo, its label's cell, the core box,
    // the goal button's row). AFTER the phone draws the orbit, so one measure serves both, from VIEW: on the phone its label
    // box, its halo and its core's clearance are the phone's, and the rows under the orbit are kept clear.
    {
      var scale = stage.clientWidth ? stage.clientWidth / VIEW.w : 1, ox = sr.left - pr.left, oy = sr.top - pr.top, half = VIEW.labelHalf || starLabelHalf();
      var labelH = VIEW.labelH || STAR_KEEP.labelH, haloR = VIEW.haloR || STAR_KEEP.haloR;
      for (var a = 0; a < 360; a += 1) {
        var rad = a * Math.PI / 180, x = ox + (VIEW.cx + VIEW.rx * Math.sin(rad)) * scale, y = oy + (VIEW.cy + VIEW.ry * Math.cos(rad)) * scale;
        // the open halo (r 43) and the disc's box at its open size (r 30), wherever a portal drifts on the ring
        g.circles.push({ x: x, y: y, r: haloR * scale });
        g.boxes.push({ x: x - (VIEW.portalR + 3) * scale, y: y - (VIEW.portalR + 3) * scale, w: 2 * (VIEW.portalR + 3) * scale, h: 2 * (VIEW.portalR + 3) * scale });
        g.boxes.push({ x: x - half, y: y + VIEW.labelDy * scale - labelH / 2, w: 2 * half, h: labelH });
      }
      // NAMED (Nov 11 2026, orbit stage 2): BEFORE the core kept r 48 (its halo's 44 + 4). AFTER r 66, the satellites'
      // orbit (r 58) and their dots; and the goal button's box under the core, at its fixed size.
      g.circles.push({ x: ox + VIEW.cx * scale, y: oy + VIEW.cy * scale, r: (VIEW.keepR || CORE_KEEP_R) * scale });
      if (!VIEW.phone) g.boxes.push({ x: ox + (VIEW.cx - GOAL_BTN.w / 2) * scale - 3, y: oy + (VIEW.cy + GOAL_BTN.dy - GOAL_BTN.h / 2) * scale - 3, w: GOAL_BTN.w * scale + 6, h: GOAL_BTN.h * scale + 6 });
      // PH1: on the phone the goal button and THIS WEEK are their own rows under the orbit.
      else if (below) g.boxes.push(box(below, 4));
    }
    if (say) g.boxes.push(box(say, 4));
    var bar = panel.querySelector(".orbit-search");
    if (bar) g.boxes.push(box(bar, 6));
    return g;
  }
  function starGradient(defs, kind, id, attrs, stops) {
    var gr = sv(kind, attrs); gr.setAttribute("id", id);
    stops.forEach(function (s) { gr.appendChild(sv("stop", { offset: String(s[0]), "stop-color": "rgb(" + s[1].r + "," + s[1].g + "," + s[1].b + ")", "stop-opacity": String(+s[2].toFixed(4)) })); });
    defs.appendChild(gr);
  }
  var mixWhite = function (t, f) { return { r: Math.round(t.r + (255 - t.r) * f), g: Math.round(t.g + (255 - t.g) * f), b: Math.round(t.b + (255 - t.b) * f) }; };
  // drawStarAt, alive in place: (a) the halo, then the rays (bright large stars only, under the core), then (b) the core;
  // on the large ones a glint over all. A white star is drawn as the Oracle draws it; a tinted one with STAR_TINT_LOOK.
  // Positions are written once, as numbers, and never animated: the halo and core twinkle by opacity, the rays and the
  // glint by opacity and a scale about the star's own centre (transform-box: fill-box, transform-origin: center).
  function starNode(st, defs) {
    var L = st.look, t = L.tint, O = ORACLE_STAR, T = STAR_TINT_LOOK, tinted = starTinted(L), id = "orbitStar" + st.i, x = st.x.toFixed(1), y = st.y.toFixed(1);
    var a = tinted ? Math.max(L.alpha, T.minAlpha) : L.alpha, tw = starTwinkle(st.i), glint = L.size === "large";
    var g = sv("g", { "class": "orbit-star", "data-star": String(st.i), "data-r": L.r.toFixed(3), "data-alpha": a.toFixed(3), "data-spiked": L.spiked ? "1" : "0",
      "data-size": L.size, "data-cell": st.row + "," + st.col, "data-tint": L.tintName || "white", "data-tw-dur": String(tw.dur), "data-tw-delay": String(tw.delay) });
    if (glint) g.setAttribute("data-gl-dur", String(tw.glint));
    g.setAttribute("style", "--tw-dur:" + tw.dur + "s;--tw-delay:" + tw.delay + "s" + (glint ? ";--gl-dur:" + tw.glint + "s;--gl-delay:" + tw.glintDelay + "s" : ""));
    starGradient(defs, "radialGradient", id + "h", {}, [[0, t, a * (tinted ? T.haloAlpha : O.haloAlpha)], [1, t, 0]]);
    g.appendChild(sv("circle", { cx: x, cy: y, r: (L.r * O.haloR).toFixed(3), fill: "url(#" + id + "h)", "class": "orbit-star-halo" }));
    if (L.spiked) {
      var len = L.r * O.spikeLen, w = O.spikeWidth, ray = [[0, t, 0], [0.5, t, a * (tinted ? T.rayAlpha : O.spikeAlpha)], [1, t, 0]];
      starGradient(defs, "linearGradient", id + "v", { x1: "0", y1: "0", x2: "0", y2: "1" }, ray);
      starGradient(defs, "linearGradient", id + "x", { x1: "0", y1: "0", x2: "1", y2: "0" }, ray);
      var rays = sv("g", { "class": "orbit-star-rays" });
      rays.appendChild(sv("rect", { x: (st.x - w / 2).toFixed(2), y: (st.y - len).toFixed(2), width: String(w), height: (2 * len).toFixed(2), fill: "url(#" + id + "v)", "class": "orbit-star-ray" }));
      rays.appendChild(sv("rect", { x: (st.x - len).toFixed(2), y: (st.y - w / 2).toFixed(2), width: (2 * len).toFixed(2), height: String(w), fill: "url(#" + id + "x)", "class": "orbit-star-ray" }));
      g.appendChild(rays);
    }
    var c = tinted ? mixWhite(t, T.coreMix) : (a > O.brightAbove ? mixWhite(t, O.brightMix) : t);
    starGradient(defs, "radialGradient", id + "c", {}, [[0, c, a], [1, t, a * (tinted ? T.coreEdgeAlpha : O.coreEdgeAlpha)]]);
    g.appendChild(sv("circle", { cx: x, cy: y, r: (L.r * O.coreR).toFixed(3), fill: "url(#" + id + "c)", "class": "orbit-star-core" }));
    if (glint) {
      // A brighter flash now and then: a light-tinted glow and a short cross, hidden between glints.
      var gl = sv("g", { "class": "orbit-star-glint" }), gr = L.r * STAR_TWINKLE.glintR, gLen = L.r * STAR_TWINKLE.glintLen, light = mixWhite(t, tinted ? T.coreMix : 1);
      starGradient(defs, "radialGradient", id + "g", {}, [[0, light, 1], [0.35, t, 0.55], [1, t, 0]]);
      gl.appendChild(sv("circle", { cx: x, cy: y, r: gr.toFixed(3), fill: "url(#" + id + "g)" }));
      gl.appendChild(sv("rect", { x: (st.x - 0.6).toFixed(2), y: (st.y - gLen).toFixed(2), width: "1.2", height: (2 * gLen).toFixed(2), fill: "url(#" + id + "v)" }));
      gl.appendChild(sv("rect", { x: (st.x - gLen).toFixed(2), y: (st.y - 0.6).toFixed(2), width: (2 * gLen).toFixed(2), height: "1.2", fill: "url(#" + id + "x)" }));
      g.appendChild(gl);
    }
    return g;
  }
  // ONE fixed set: laid out once, and again ONLY when the panel's width changes (a height change, a hover, an open portal,
  // a preview, Refresh or new figures never lays them out again).
  var starsDrawn = "";
  function starsWidth() { return String(Math.round(panel.getBoundingClientRect().width)); }
  function drawStars() {
    if (!starsSvg || !panel || !panel.getBoundingClientRect) return;
    var key = starsWidth();
    if (key === starsDrawn) return;
    starsDrawn = key;
    var g = starGeometry();
    while (starsSvg.firstChild) starsSvg.removeChild(starsSvg.firstChild);
    var defs = sv("defs", {});
    starsSvg.appendChild(defs);
    var sky = starLayout(g);
    sky.forEach(function (st) { starsSvg.appendChild(starNode(st, defs)); });
    // The grid it was laid out on, for the checks: columns, rows, and the cells skipped and reused.
    var r = sky.report;
    starsSvg.setAttribute("data-sky", [r.count, r.cols, r.rows, r.skipped, r.rehomed, r.asMedium, r.dimmed, r.unplaced].join(","));
  }
  /* PH1 (Nov 19 2026): the ring's static drawing, from VIEW. buildOrbit draws it once; setView lays it out again when the
     view changes (a phone turned, a window crossing 760 px), on the same nodes, so the links, beams, satellites and the
     goal arc keep their state. On a desktop every value is the one buildOrbit always drew. */
  var ringEl = {}, beamPath = [];
  function layoutRing() {
    var k = ringK();
    ringEl.outer.setAttribute("cx", VIEW.cx); ringEl.outer.setAttribute("cy", VIEW.cy); ringEl.outer.setAttribute("rx", VIEW.rx); ringEl.outer.setAttribute("ry", VIEW.ry);
    ringEl.inner.setAttribute("cx", VIEW.cx); ringEl.inner.setAttribute("cy", VIEW.cy); ringEl.inner.setAttribute("rx", VIEW.innerRx); ringEl.inner.setAttribute("ry", VIEW.innerRy);
    ringEl.frame.setAttribute("transform", "translate(" + VIEW.cx + " " + VIEW.cy + ") scale(1 " + (VIEW.ry / VIEW.rx) + ")");
    var d = "M 0 " + VIEW.rx + " Q " + (22 * k) + " " + (VIEW.rx / 2) + " 0 0";
    beamPath.forEach(function (p) { p.setAttribute("d", d); });
    ringEl.halo.setAttribute("cx", VIEW.cx); ringEl.halo.setAttribute("cy", VIEW.cy); ringEl.halo.setAttribute("r", VIEW.coreHaloR);
    ringEl.arc.setAttribute("d", "M " + VIEW.cx + " " + (VIEW.cy - VIEW.coreHaloR) + " A " + VIEW.coreHaloR + " " + VIEW.coreHaloR + " 0 1 1 " + (VIEW.cx - VIEW.coreHaloR) + " " + VIEW.cy);
    goalArc.setAttribute("cx", VIEW.cx); goalArc.setAttribute("cy", VIEW.cy); goalArc.setAttribute("r", VIEW.coreHaloR);
    goalArc.setAttribute("transform", "rotate(-90 " + VIEW.cx + " " + VIEW.cy + ")");
    ringEl.sats.setAttribute("transform", "translate(" + VIEW.cx + " " + VIEW.cy + ")");
    satMore.setAttribute("x", String((VIEW.satR || SAT.r) + 8));
    Object.keys(satDot).forEach(function (a) { var c = satDot[a].querySelector("circle"); if (c) c.setAttribute("cx", String(VIEW.satR || SAT.r)); });
  }
  function buildOrbit() {
    svg.appendChild(ringEl.outer = sv("ellipse", { cx: VIEW.cx, cy: VIEW.cy, rx: VIEW.rx, ry: VIEW.ry, "class": "orbit-ring" }));
    svg.appendChild(ringEl.inner = sv("ellipse", { cx: VIEW.cx, cy: VIEW.cy, rx: VIEW.innerRx, ry: VIEW.innerRy, "class": "orbit-ring-inner" }));
    // The links and beams live in the ring's frame: a circle of radius rx squashed to the ellipse, so turning one is a rotation.
    var frame = ringEl.frame = sv("g", { "class": "orbit-beams", transform: "translate(" + VIEW.cx + " " + VIEW.cy + ") scale(1 " + (VIEW.ry / VIEW.rx) + ")" });
    /* The faint dotted links (drawn at base 0, turned with the ring). NAMED (Nov 11 2026, orbit stage 2): BEFORE two fixed
       links, Grow to Sell and Sell to Connect. AFTER one for each portal pair the pulse names (drawLinks), each bent
       through LINK_BEND_R; until the first pulse, none. */
    links = sv("g", { "class": "orbit-links" });
    frame.appendChild(links);
    PORTALS.forEach(function (p) {
      var g = sv("g", { "class": "orbit-beam", "data-portal": p.key });
      var d = "M 0 " + VIEW.rx + " Q 22 " + (VIEW.rx / 2) + " 0 0";
      g.appendChild(beamPath[beamPath.length] = sv("path", { d: d, "class": "orbit-beam-glow", "vector-effect": "non-scaling-stroke" }));
      g.appendChild(beamPath[beamPath.length] = sv("path", { d: d, "class": "orbit-beam-line", "vector-effect": "non-scaling-stroke" }));
      g.appendChild(sv("circle", { r: "3.5", "class": "orbit-beam-dot" }));
      g.setAttribute("hidden", "");
      g.style.display = "none";
      frame.appendChild(g);
      beam[p.key] = g;
    });
    svg.appendChild(frame);
    // The core's decorative halo and its fixed three-quarter arc (no goal yet, so never a percentage).
    svg.appendChild(ringEl.halo = sv("circle", { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.coreHaloR, "class": "orbit-core-halo" }));
    svg.appendChild(ringEl.arc = sv("path", { d: "M " + VIEW.cx + " " + (VIEW.cy - VIEW.coreHaloR) + " A " + VIEW.coreHaloR + " " + VIEW.coreHaloR + " 0 1 1 " + (VIEW.cx - VIEW.coreHaloR) + " " + VIEW.cy, "class": "orbit-core-arc" }));
    // NAMED (Nov 11 2026, orbit stage 2): the goal's arc, on the halo, from the top, clockwise, value / target of its 100.
    goalArc = sv("circle", { cx: VIEW.cx, cy: VIEW.cy, r: VIEW.coreHaloR, pathLength: "100", "stroke-dasharray": "0 100",
      transform: "rotate(-90 " + VIEW.cx + " " + VIEW.cy + ")", "class": "orbit-goal-arc", "data-pct": "0" });
    goalArc.style.display = "none";
    svg.appendChild(goalArc);
    // The satellites: a group at the core's centre, turned slowly by CSS; each dot at (SAT.r, 0) turned to its place.
    var satWrap = ringEl.sats = sv("g", { "class": "orbit-sats", transform: "translate(" + VIEW.cx + " " + VIEW.cy + ")" });
    satSpin = sv("g", { "class": "orbit-sats-spin" });
    satWrap.appendChild(satSpin);
    satMore = sv("text", { x: String((VIEW.satR || SAT.r) + 8), y: "4", "class": "orbit-sats-more" });
    satWrap.appendChild(satMore);
    svg.appendChild(satWrap);

    core = el("button", "orbit-core");
    core.type = "button";
    core.id = "orbitCore";
    core.setAttribute("aria-expanded", "false");
    core.setAttribute("aria-controls", "orbitAllTools");
    core.appendChild(el("span", "orbit-core-label", "This week"));
    core.appendChild(el("strong", "orbit-core-figure", ""));
    core.appendChild(el("span", "orbit-core-unit", "Loading..."));
    // NAMED (Nov 11 2026, orbit stage 2): "Goal met", the store goal's "As of", and the phone's slim bar.
    var met = el("span", "orbit-core-met", "Goal met"); met.hidden = true; core.appendChild(met);
    var asOf = el("span", "orbit-core-asof", ""); asOf.hidden = true; core.appendChild(asOf);
    var bar = el("span", "orbit-goal-bar"); bar.setAttribute("aria-hidden", "true"); bar.appendChild(el("span", "orbit-goal-bar-fill")); bar.hidden = true; core.appendChild(bar);
    core.appendChild(el("span", "orbit-core-all", "All tools"));
    core.addEventListener("click", function () { setAllTools(!state.allOpen); });
    stage.appendChild(core);
    goalBtn = el("button", "orbit-goal-set", "Set a weekly goal");
    goalBtn.type = "button";
    goalBtn.id = "orbitGoalSet";
    goalBtn.setAttribute("aria-haspopup", "dialog");
    goalBtn.hidden = true;
    goalBtn.addEventListener("click", function () { openGoalDialog(); });
    stage.appendChild(goalBtn);
    /* PH1 (Nov 19 2026): under the orbit on the phone, at the card's full width: THIS WEEK (the core's label, figure,
       unit, "Goal met" and "As of", mirrored as they change) and the goal button, moved here from the stage while the
       view is the phone's. Hidden above 760 px, where the core shows them and the button sits under it. */
    below = el("div", "orbit-below");
    week = el("p", "orbit-week");
    week.setAttribute("aria-hidden", "true");
    below.appendChild(week);
    if (stage.parentNode) stage.parentNode.insertBefore(below, stage.nextSibling);
    var mirror = function () {
      clear(week);
      [".orbit-core-label", ".orbit-core-figure", ".orbit-core-unit", ".orbit-core-met", ".orbit-core-asof"].forEach(function (sel) {
        var from = core.querySelector(sel);
        if (!from || from.hidden || !from.textContent) return;
        week.appendChild(el(sel === ".orbit-core-figure" ? "strong" : "span", "orbit-week-" + sel.slice(12), from.textContent));
      });
    };
    mirror();
    if (typeof MutationObserver === "function") new MutationObserver(mirror).observe(core, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });

    PORTALS.forEach(function (p) {
      var b = el("button", "orbit-portal");
      b.type = "button";
      b.setAttribute("data-portal", p.key);
      b.setAttribute("aria-label", p.title + ", " + p.tools.length + " tools");
      b.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-controls", "orbitGrid");
      var disc = el("span", "orbit-disc");
      disc.appendChild(el("span", "orbit-halo"));
      disc.appendChild(emblem(p.key));
      var bd = el("span", "orbit-badge");
      bd.id = "orbitBadge-" + p.key;
      bd.hidden = true;
      disc.appendChild(bd);
      // NAMED (Nov 11 2026, orbit stage 2): on a phone, the Agents disc counts the agents running now.
      if (p.key === "agents") { satCount = el("span", "orbit-sat-count"); satCount.id = "orbitSatCount"; satCount.hidden = true; disc.appendChild(satCount); }
      b.appendChild(disc);
      var name = el("span", "orbit-portal-name");
      name.appendChild(el("span", "orbit-portal-title", p.title));
      name.appendChild(document.createTextNode(""));
      b.appendChild(name);
      portalName[p.key] = name;
      badge[p.key] = bd;
      b.addEventListener("click", function () { toggle(p.key); });
      b.addEventListener("mouseenter", function () { showPreview(p.key); });
      b.addEventListener("mouseleave", hidePreview);
      b.addEventListener("focus", function () { showPreview(p.key); });
      b.addEventListener("blur", hidePreview);
      stage.appendChild(b);
      portalBtn[p.key] = b;
    });
    stage.addEventListener("mouseenter", function () { state.hover = true; });
    stage.addEventListener("mouseleave", function () { state.hover = false; kick(); });
    stage.addEventListener("focusin", function () { state.focus = true; });
    stage.addEventListener("focusout", function () { state.focus = false; kick(); });
  }
  function indexOfPortal(key) { for (var i = 0; i < PORTALS.length; i++) if (PORTALS[i].key === key) return i; return -1; }
  function frontBase(key) { return FRONT_DEG - indexOfPortal(key) * STEP_DEG; }
  // The panel's scale (its width / 680), as --os: every circle is sized from it. On a phone the row uses a fixed 46 px disc.
  function size() {
    // PH1: on the phone --os sizes the 52 px discs and --oc the core (the view's own); NAMED BEFORE: narrow() ? 46 / 54.
    var s = VIEW.phone ? (2 * VIEW.portalR) / 54 : (stage.clientWidth ? stage.clientWidth / VIEW.w : 1);
    stage.style.setProperty("--os", s.toFixed(4));
    if (VIEW.phone) stage.style.setProperty("--oc", Math.round(2 * VIEW.coreR) + "px"); else stage.style.removeProperty("--oc");
  }
  /* PH1 (Nov 19 2026): the view for this width. On the phone: phoneView of the stage's width, the SVG's viewBox in CSS
     pixels, the stage as tall as the view, the goal button in the row under the orbit. Above 760 px: VIEW_WIDE, the
     680 x 330 viewBox, the stage's own aspect ratio, the button back in the stage after the core. */
  var viewKey = "";
  function setView() {
    var onPhone = phone(), w = stage.clientWidth || 0;
    var key = onPhone ? "phone:" + Math.round(w) : "wide";
    if (key === viewKey) return false;
    viewKey = key;
    VIEW = onPhone && w > 0 ? phoneView(Math.round(w)) : VIEW_WIDE;
    svg.setAttribute("viewBox", "0 0 " + VIEW.w + " " + VIEW.h);
    stage.style.height = VIEW.phone ? VIEW.h + "px" : "";
    if (VIEW.phone && goalBtn.parentNode !== below) below.appendChild(goalBtn);
    if (!VIEW.phone && goalBtn.parentNode !== stage) stage.insertBefore(goalBtn, core.nextSibling);
    layoutRing();
    if (links && links.getAttribute("data-pairs")) { var pairs = links.getAttribute("data-pairs").split(","); links.removeAttribute("data-pairs"); drawLinks(pairs); }
    return true;
  }
  // Each frame: transforms only. Every portal is the same size (r 27); none is scaled for depth.
  function place() {
    var scale = stage.clientWidth ? stage.clientWidth / VIEW.w : 1;
    PORTALS.forEach(function (p, i) {
      var deg = state.base + i * STEP_DEG, rad = deg * Math.PI / 180;
      var x = VIEW.cx + VIEW.rx * Math.sin(rad), y = VIEW.cy + VIEW.ry * Math.cos(rad);
      portalBtn[p.key].style.transform = "translate(" + (x * scale).toFixed(1) + "px, " + (y * scale).toFixed(1) + "px) translate(-50%, -50%)";
      beam[p.key].setAttribute("transform", "rotate(" + (-deg).toFixed(2) + ")");
    });
    links.setAttribute("transform", "rotate(" + (-state.base).toFixed(2) + ")");
    core.style.transform = "translate(" + (VIEW.cx * scale).toFixed(1) + "px, " + (VIEW.cy * scale).toFixed(1) + "px) translate(-50%, -50%)";
    if (VIEW.phone) { goalBtn.style.transform = ""; return; }   // PH1: its own row under the orbit on the phone
    goalBtn.style.transform = "translate(" + (VIEW.cx * scale).toFixed(1) + "px, " + ((VIEW.cy + GOAL_BTN.dy) * scale).toFixed(1) + "px) translate(-50%, -50%)";
  }
  // PH1 (Nov 19 2026): NAMED BEFORE: ... && !narrow() (the phone row never drifted). AFTER the phone's orbit drifts too.
  function drifting() { return !state.open && !state.hover && !state.focus && !reduced() && !document.hidden; }
  // FX3: the drift runs only once its clock has started (the figures arrived); how far round a portal's front place is, ahead
  function driftRuns() { return !!state.clockOn && drifting(); }
  function ahead(key) { return ((frontBase(key) - state.base) % 360 + 360) % 360; }
  function firstOpen() { var k = state.pending; state.pending = null; openPortal(k, "settle"); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function tick(ts) {
    state.frame = 0;
    var dt = state.last ? Math.min(ts - state.last, 100) : 0;
    state.last = ts;
    if (state.turn) {
      if (!state.turn.start) state.turn.start = ts;
      var ms = state.turn.ms || TURN_MS;   // NAMED (Nov 21 2026, FX2): a settle has its own length and starting speed
      var t = Math.min(1, (ts - state.turn.start) / ms);
      state.base = state.turn.from + (typeof state.turn.v0 === "number" ? settleCurve(t, state.turn.to - state.turn.from, state.turn.v0 * ms) : (state.turn.to - state.turn.from) * easeOut(t));
      // NAMED (Nov 11 2026, orbit stage 2): the sparks that waited for the turn go once it has settled.
      if (t >= 1) { state.turn = null; flushSparks(); }
    } else if (driftRuns()) {
      state.base += dt * 360 / DRIFT_MS;
      if (state.pending && ahead(state.pending) <= SETTLE_DIST) firstOpen();   // FX3: the settle takes over at the drift's speed
    } else if (state.pending) firstOpen();   // FX3: the drift paused (hover, focus): open now
    place();
    if (state.turn || driftRuns()) kick();
  }
  function kick() {
    if (state.frame || document.hidden || typeof window.requestAnimationFrame !== "function") return;
    if (!state.turn && !driftRuns()) { state.last = 0; return; }
    state.frame = window.requestAnimationFrame(tick);
  }
  function turnTo(key) {
    var target = frontBase(key);
    var delta = ((target - state.base) % 360 + 540) % 360 - 180;   // the short way round
    if (reduced()) { state.turn = null; state.base += delta; place(); flushSparks(); return; }   // PH1: NAMED BEFORE reduced() || narrow()
    state.turn = { from: state.base, to: state.base + delta, start: 0 };
    kick();
  }
  // NAMED (Nov 21 2026, FX2): the first settle (see SETTLE_MS); v0 is the drift's speed when it began, in degrees a millisecond
  function settleTo(key, v0) {
    var target = frontBase(key);
    var delta = ((target - state.base) % 360 + 540) % 360 - 180;   // the short way round
    if (reduced()) { state.turn = null; state.base += delta; place(); flushSparks(); return; }
    /* FX3 (Nov 22 2026): NAMED BEFORE start: state.last || performance.now(). With no frame drawn yet that mixed two clocks:
       a frame's time is when the frame began, earlier than now, so the first frame read t below 0 and stepped back (and a
       harness's own frame clock never reached the end). AFTER, as turnTo: the last frame's time, else the first frame's. */
    state.turn = { from: state.base, to: state.base + delta, start: state.last || 0, ms: SETTLE_MS, v0: v0 };
    kick();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { if (state.frame && window.cancelAnimationFrame) window.cancelAnimationFrame(state.frame); state.frame = 0; state.last = 0; }
    else kick();
  });

  /* ── opening a portal ── */
  function toggle(key) { if (state.open === key) fold(); else openPortal(key, true); }
  function openPortal(key, turn) {
    var v0 = drifting() ? 360 / DRIFT_MS : 0;   // NAMED (Nov 21 2026, FX2): the drift's speed, before opening stops it
    if (!state.clockOn) v0 = 0;   // FX3: the drift's clock has not started, so the ring is still
    state.pending = null;
    state.open = key;
    writeSession(key);
    // The open portal is set apart by its halo and "(open)" alone: the others keep full opacity.
    PORTALS.forEach(function (p) {
      var on = p.key === key;
      portalBtn[p.key].setAttribute("aria-pressed", on ? "true" : "false");
      portalBtn[p.key].classList.toggle("is-open", on);
      portalName[p.key].lastChild.nodeValue = on ? " (open)" : "";
    });
    if (turn === "settle") settleTo(key, v0);   // NAMED (Nov 21 2026, FX2)
    else if (turn) turnTo(key); else { state.base = frontBase(key); place(); }
    drawGrid();
  }
  function fold() {
    state.pending = null;   // FX3
    state.open = null;
    writeSession(null);
    PORTALS.forEach(function (p) {
      portalBtn[p.key].setAttribute("aria-pressed", "false");
      portalBtn[p.key].classList.remove("is-open");
      portalName[p.key].lastChild.nodeValue = "";
    });
    drawGrid();
    kick();
  }
  function liveLine(slug) {
    var fig = figureFor(slug, state.top);
    return fig ? el("p", "orbit-live", fig.text) : null;
  }
  function boxFor(slug) {
    var t = TOOL[slug];
    if (!t) return null;
    var box = t.node.cloneNode(true);
    box.classList.add("orbit-box");
    var line = liveLine(slug);
    if (line) {
      var btn = box.querySelector("a.bf-btn, button.bf-btn");
      var p = box.querySelector("p");
      if (p && p.parentNode) p.parentNode.insertBefore(line, p.nextSibling);
      else if (btn && btn.parentNode) btn.parentNode.insertBefore(line, btn);
      else box.appendChild(line);
    }
    return box;
  }
  /* HQ1 (Nov 19 2026): the phone's Compact and Grid views (scripts/bf-hq-views.js) draw one row or tile per box drawn
     here; each draw of the main boxes or the grid tells them, once the boxes are in place. */
  function drawn() {
    var ev;
    try { ev = new CustomEvent("bf-orbit-drawn", { detail: { open: state.open } }); } catch (e) { ev = document.createEvent("CustomEvent"); ev.initCustomEvent("bf-orbit-drawn", false, false, { open: state.open }); }
    root.dispatchEvent(ev);
  }
  function drawGrid() {
    drawGridBoxes();
    drawn();
  }
  /* FX3B (Nov 22 2026): NAMED BEFORE drawGridBoxes always cleared and rebuilt the grid, so the frame that opened the first
     portal (the settle's first) also built its boxes. AFTER, while the ring drifts towards the first portal, prepareGrid
     builds that portal's boxes into the grid while it is still hidden; the open then only reveals them, provided the
     portal, the figures (state.top) and the main boxes are the ones they were built from. Any other draw (a tap on a
     portal, Refresh, a main box swapped) clears and rebuilds as before. */
  function portalFor(key) { var portal = null; PORTALS.forEach(function (p) { if (p.key === key) portal = p; }); return portal; }
  function fillGrid(portal) {
    var slugs = portal.tools.filter(function (s) { return state.mains.indexOf(s) === -1 && TOOL[s]; });
    var ordered = orderTools(slugs, state.top);
    ordered.forEach(function (r, i) {
      var box = boxFor(r.slug);
      if (!box) return;
      if (i === 0 && r.fig && r.fig.value > 0) box.classList.add("orbit-box-wide");
      grid.appendChild(box);
    });
  }
  function prepareGrid(key) {
    var portal = portalFor(key);
    state.prepared = null;
    if (!portal || state.open || !grid.hidden) return;
    clear(grid);
    fillGrid(portal);
    state.prepared = { key: key, top: state.top, mains: state.mains.join("|") };
  }
  function drawGridBoxes() {
    var portal = portalFor(state.open), pr = state.prepared;
    state.prepared = null;
    var ready = !!portal && !!pr && pr.key === portal.key && pr.top === state.top && pr.mains === state.mains.join("|");
    if (!ready) clear(grid);
    if (!portal) { grid.hidden = true; grid.removeAttribute("data-portal"); return; }
    grid.hidden = false;
    grid.setAttribute("data-portal", portal.key);
    grid.setAttribute("aria-label", portal.title + " tools");
    if (!ready) fillGrid(portal);
  }

  /* ── the main boxes ── */
  function spark(series, label) {
    var w = 168, h = 40, max = Math.max.apply(null, series.concat([1]));
    var s = sv("svg", { viewBox: "0 0 " + w + " " + h, "class": "orbit-spark", role: "img", "aria-label": label });
    var pts = series.map(function (v, i) { return (i * (w - 4) / (series.length - 1) + 2).toFixed(1) + "," + (h - 3 - (v / max) * (h - 8)).toFixed(1); });
    // A 1.8 px line over a 5 px glow at 15% (the stylesheet's widths, kept by non-scaling-stroke).
    s.appendChild(sv("polyline", { points: pts.join(" "), "class": "orbit-spark-glow", "vector-effect": "non-scaling-stroke" }));
    s.appendChild(sv("polyline", { points: pts.join(" "), "class": "orbit-spark-line", "vector-effect": "non-scaling-stroke" }));
    var lastPt = pts[pts.length - 1].split(",");
    s.appendChild(sv("circle", { cx: lastPt[0], cy: lastPt[1], r: "2.5", "class": "orbit-spark-dot" }));
    return s;
  }
  /* A main box: one big number and its label, one green line, the 14-day line. No description. */
  function bigNumber(value, label) {
    var big = el("p", "orbit-big");
    big.appendChild(el("strong", null, value));
    big.appendChild(el("span", null, label));
    return big;
  }
  function smallLink(text, href) { var a = el("a", "orbit-connect", text); a.setAttribute("href", href); return a; }
  function trendLine(v) {
    if (v.last_week > 0) { var pct = Math.round((v.this_week - v.last_week) / v.last_week * 100); return (pct >= 0 ? "+" : "") + pct + "% on last week"; }
    return v.this_week > 0 ? "Up from 0 last week" : "Same as last week";
  }
  function analyticsFigures(box) {
    var v = state.top && state.top.visits;
    var wrap = el("div", "orbit-figures");
    if (!state.top) return wrap;
    if (!v || n(v.this_week) === null) { wrap.appendChild(el("p", "orbit-live", "Visits could not be read just now")); return wrap; }
    if (v.tracked === false) {
      wrap.appendChild(bigNumber(0, "tracked visits"));
      wrap.appendChild(smallLink("Add tracked links to see visits", (TOOL.analytics && TOOL.analytics.href) || "/analytics-dashboard.html"));
      return wrap;
    }
    wrap.appendChild(bigNumber(v.this_week, v.this_week === 1 ? "tracked visit" : "tracked visits"));
    if (n(v.last_week) !== null) wrap.appendChild(el("p", "orbit-second", trendLine(v)));
    if (Array.isArray(v.per_day) && v.per_day.length > 1) wrap.appendChild(spark(v.per_day, "Tracked visits, last 14 days"));
    return wrap;
  }
  function storeFigures(box) {
    var st = state.top && state.top.store;
    var wrap = el("div", "orbit-figures");
    if (!state.top) return wrap;
    if (!st) { wrap.appendChild(el("p", "orbit-live", "Your store could not be read just now")); return wrap; }
    if (st.low_stock && n(st.low_stock.count) !== null) wrap.appendChild(bigNumber(st.low_stock.count, st.low_stock.count === 1 ? "item low on stock" : "items low on stock"));
    else wrap.appendChild(el("p", "orbit-live", "Stock could not be read just now"));
    if (st.connected === false) { wrap.appendChild(smallLink("Connect a store to see orders", "store-agent.html")); return wrap; }
    if (n(st.orders_this_week) !== null) wrap.appendChild(el("p", "orbit-second", plural(st.orders_this_week, "order", "orders") + " this week"));
    if (Array.isArray(st.orders_per_day) && st.orders_per_day.length > 1) wrap.appendChild(spark(st.orders_per_day, "Orders, last 14 days"));
    // NAMED (Nov 11 2026, orbit stage 2): with a store goal, how fresh the store's figures are, and Sync now.
    var g = goalOf(state.top);
    if (g && g.store) {
      var fresh = el("div", "orbit-store-fresh");
      var when = asOfText(g.raw.as_of);
      fresh.appendChild(el("span", "orbit-asof", when ? "As of " + when : "Not synced yet"));
      var sync = el("button", "orbit-sync", "Sync now");
      sync.type = "button";
      sync.addEventListener("click", function (e) { e.stopPropagation(); syncStores(sync); });
      fresh.appendChild(sync);
      wrap.appendChild(fresh);
      var nc = notCountedText(g.raw.not_counted);
      if (nc) wrap.appendChild(el("p", "orbit-not-counted", nc));
    }
    return wrap;
  }
  // Any other tool chosen with Swap: its figure as the big number when it starts with one ("18 customers"), else one line.
  function otherFigures(slug) {
    var fig = figureFor(slug, state.top);
    var wrap = el("div", "orbit-figures");
    if (!fig) return wrap;
    var m = /^(\d[\d.,]*) (.+)$/.exec(fig.text);
    wrap.appendChild(m ? bigNumber(m[1], m[2]) : el("p", "orbit-second", fig.text));
    return wrap;
  }
  function drawMains() {
    clear(mainWrap);
    state.mains.forEach(function (slug, i) {
      var t = TOOL[slug];
      if (!t) return;
      var box = t.node.cloneNode(true);
      box.classList.add("orbit-main-box");
      box.setAttribute("data-main", String(i));
      if (!box.getAttribute("data-card")) box.setAttribute("data-card", slug);
      // No long description in a main box: the descriptions stay on the grid boxes.
      Array.prototype.slice.call(box.querySelectorAll("p")).forEach(function (p) { p.parentNode.removeChild(p); });
      // The header row: the icon and title on the left, Swap on the right.
      var head = el("div", "orbit-main-head");
      var icon = box.querySelector(".bf-neon-icon"), title = box.querySelector("h3");
      if (icon) head.appendChild(icon);
      if (title) head.appendChild(title);
      box.insertBefore(head, box.firstChild);
      var stale = box.querySelector(".orbit-dir-head");
      if (stale && !stale.firstChild) stale.parentNode.removeChild(stale);
      var figs = slug === "analytics" ? analyticsFigures(box) : slug === "store" ? storeFigures(box) : otherFigures(slug);
      var open = box.querySelector("a.bf-btn") || box.querySelector(".orbit-dir-actions");
      if (open && open.parentNode) open.parentNode.insertBefore(figs, open);
      else box.appendChild(figs);
      var swap = el("button", "orbit-swap", "Swap");
      swap.type = "button";
      swap.setAttribute("aria-expanded", "false");
      swap.addEventListener("click", function (e) {
        e.stopPropagation();
        var list = box.querySelector(".orbit-swap-list");
        if (list) { list.parentNode.removeChild(list); swap.setAttribute("aria-expanded", "false"); return; }
        box.appendChild(swapList(i));
        swap.setAttribute("aria-expanded", "true");
      });
      head.appendChild(swap);
      mainWrap.appendChild(box);
    });
    drawn();   // HQ1
  }
  function swapList(i) {
    var ul = el("ul", "orbit-swap-list");
    ul.setAttribute("aria-label", "Choose the tool for this box");
    ul.addEventListener("click", function (e) { e.stopPropagation(); });
    everyTool().forEach(function (slug) {
      if (slug === state.mains[i]) return;
      var li = el("li");
      var b = el("button", null, TOOL[slug].title);
      b.type = "button";
      b.setAttribute("data-tool", slug);
      b.addEventListener("click", function (e) { e.stopPropagation(); chooseMain(i, slug); });
      li.appendChild(b);
      ul.appendChild(li);
    });
    return ul;
  }
  function chooseMain(i, slug) {
    var other = state.mains[1 - i];
    if (slug === other) state.mains[1 - i] = state.mains[i];   // choosing the other box's tool swaps the two
    state.mains[i] = slug;
    writeLocal(JSON.stringify(state.mains));
    drawMains();
    drawGrid();
  }

  /* ── All tools ── */
  function setAllTools(on) {
    state.allOpen = on;
    core.setAttribute("aria-expanded", on ? "true" : "false");
    allTools.hidden = !on;
    if (!on) return;
    clear(allTools);
    GROUPS.forEach(function (g) {
      var sec = el("div", "orbit-group");
      sec.setAttribute("data-group", g.key);
      sec.appendChild(el("h3", null, g.title));
      var ul = el("ul");
      g.tools.forEach(function (slug) {
        var t = TOOL[slug];
        if (!t || !t.href) return;
        var li = el("li");
        var a = el("a", null, t.title);
        a.setAttribute("href", t.href);
        li.appendChild(a);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      allTools.appendChild(sec);
    });
  }

  /* ── the preview ── */
  function previewText(key) {
    var p = PORTALS[indexOfPortal(key)];
    var figs = orderTools(p.tools, state.top).filter(function (r) { return r.fig; }).slice(0, 2).map(function (r) { return r.fig.text; });
    return p.title + ": " + (figs.length ? figs.join(" · ") : p.tools.length + " tools");
  }
  function showPreview(key) { preview.textContent = previewText(key); preview.hidden = false; }
  function hidePreview() { preview.hidden = true; }

  /* ── the figures on the orbit: core, badges, beams ── */
  function drawOrbitFigures() {
    var top = state.top;
    // The core: THIS WEEK, the tracked visits large, "tracked visits", All tools. A count, never a percentage.
    var fig = core.querySelector(".orbit-core-figure"), unit = core.querySelector(".orbit-core-unit");
    var v = top && top.visits;
    var figure = "", words;
    if (!top) words = "Loading...";
    else if (!v || n(v.this_week) === null) words = "Visits unavailable";
    else if (v.tracked === false) words = "No tracked visits yet";
    else { figure = String(v.this_week); words = v.this_week === 1 ? "tracked visit" : "tracked visits"; }
    // NAMED (Nov 11 2026, orbit stage 2): with a weekly goal, its value of its target instead (goalView).
    var gv = goalView(top);
    if (gv) { figure = gv.figure; words = gv.words; }
    fig.textContent = figure;
    fig.hidden = !figure;
    unit.textContent = words;
    drawGoal(gv, top);
    var a = attention(top);
    PORTALS.forEach(function (p) {
      var k = a[p.key] || 0;
      badge[p.key].hidden = !(k > 0);
      badge[p.key].textContent = k > 0 ? String(k) : "";
      if (k > 0) portalBtn[p.key].setAttribute("aria-describedby", badge[p.key].id);
      else portalBtn[p.key].removeAttribute("aria-describedby");
      var on = k > 0;
      if (on) { beam[p.key].removeAttribute("hidden"); beam[p.key].style.display = ""; }
      else { beam[p.key].setAttribute("hidden", ""); beam[p.key].style.display = "none"; }
      beam[p.key].classList.toggle("is-still", reduced());
    });
  }

  /* ── ORBIT STAGE 2: the weekly goal (Nov 11 2026, orbit stage 2) ── */
  function apiBase() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function authHeaders(json) {
    var token = null;
    try { token = window.localStorage.getItem("bf_token"); } catch (e) { token = null; }
    var h = { "Authorization": "Bearer " + token };
    if (json) h["Content-Type"] = "application/json";
    return h;
  }
  function metricSpec(key) { for (var i = 0; i < GOAL_METRICS.length; i++) if (GOAL_METRICS[i].key === key) return GOAL_METRICS[i]; return null; }
  function amount(x) { return Number.isInteger(x) ? String(x) : x.toFixed(2); }
  // The goal /top gave, when one is set: its metric, target, currency and value (null when the route could not read it).
  function goalOf(top) {
    var g = top && top.goal;
    if (!g || g.set !== true) return null;
    var spec = metricSpec(g.metric), target = n(g.target);
    if (!spec || target === null || !(target > 0)) return null;
    return { metric: g.metric, spec: spec, target: target, currency: typeof g.currency === "string" ? g.currency : null, value: n(g.value), store: spec.store, raw: g };
  }
  // What the core shows for the goal: the value, "of <target> <unit>", the arc's share (null: no arc), met, as of.
  function goalView(top) {
    var g = goalOf(top);
    if (!g) return null;
    var unit = g.metric === "store_sales" ? (g.currency || "") : g.spec.unit;
    if (g.value === null) return { metric: g.metric, figure: "", words: "Unavailable", pct: null, met: false, asOf: g.store ? asOfText(g.raw.as_of) : null, title: goalTitle(g) };
    var pct = Math.min(100, g.value / g.target * 100);
    return { metric: g.metric, figure: amount(g.value), words: "of " + amount(g.target) + (unit ? " " + unit : ""), pct: +pct.toFixed(2), met: g.value >= g.target,
      asOf: g.store ? asOfText(g.raw.as_of) : null, title: goalTitle(g) };
  }
  function goalTitle(g) {
    if (g.metric === "card_visits" && typeof g.raw.note === "string") return g.raw.note;
    if (g.metric === "store_sales") return notCountedText(g.raw.not_counted);
    return null;
  }
  function asOfText(iso) {
    var t = typeof iso === "string" ? Date.parse(iso) : NaN;
    if (!isFinite(t)) return null;
    try { return new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return new Date(t).toISOString().slice(0, 16).replace("T", " "); }
  }
  // "Other currencies not counted: 1 order in EUR (45.00)". Never converted.
  function notCountedText(list) {
    if (!Array.isArray(list) || !list.length) return null;
    var parts = list.filter(function (c) { return c && n(c.orders) !== null && c.orders > 0; }).map(function (c) {
      return plural(c.orders, "order", "orders") + " in " + (typeof c.currency === "string" && c.currency ? c.currency : "no stated currency") + (n(c.total) !== null ? " (" + c.total.toFixed(2) + ")" : "");
    });
    return parts.length ? "Other currencies not counted: " + parts.join(", ") : null;
  }
  function drawGoal(gv, top) {
    var g = top && top.goal;
    var set = !!(g && g.set === true);
    goalBtn.hidden = !top || !g;
    goalBtn.textContent = set ? "Edit weekly goal" : "Set a weekly goal";
    // With no goal the fixed decorative arc stays, as before; with one, only the goal's arc (none when its value is unknown).
    var deco = svg.querySelector(".orbit-core-arc");
    if (deco) deco.style.display = gv ? "none" : "";
    var on = !!(gv && gv.pct !== null);
    goalArc.style.display = on ? "" : "none";
    goalArc.setAttribute("stroke-dasharray", (on ? gv.pct : 0) + " 100");
    goalArc.setAttribute("data-pct", String(on ? gv.pct : 0));
    goalArc.classList.toggle("is-met", !!(gv && gv.met));
    var met = core.querySelector(".orbit-core-met"), asOf = core.querySelector(".orbit-core-asof"), bar = core.querySelector(".orbit-goal-bar");
    met.hidden = !(gv && gv.met);
    asOf.textContent = gv && gv.asOf ? "As of " + gv.asOf : "";
    asOf.hidden = !(gv && gv.asOf);
    bar.hidden = !on;
    bar.firstChild.style.transform = "scaleX(" + (on ? gv.pct / 100 : 0).toFixed(4) + ")";
    bar.setAttribute("data-pct", String(on ? gv.pct : 0));
    if (gv && gv.title) core.setAttribute("title", gv.title); else core.removeAttribute("title");
    core.setAttribute("data-goal", gv ? gv.metric : "");
  }

  /* The goal setter: a modal dialog; Tab stays inside it, Escape closes it, focus returns to the button that opened it. */
  var dialog = null, dialogOpener = null;
  function deviceZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; } }
  function buildGoalDialog() {
    var back = el("div", "orbit-dialog-back");
    back.id = "orbitGoalDialog";
    back.hidden = true;
    var box = el("div", "orbit-dialog");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "orbitGoalTitle");
    box.setAttribute("aria-describedby", "orbitGoalWeek");
    var h = el("h2", null, "Weekly goal"); h.id = "orbitGoalTitle"; box.appendChild(h);
    var fs = el("fieldset", "orbit-goal-metrics");
    fs.appendChild(el("legend", null, "What to count"));
    GOAL_METRICS.forEach(function (m) {
      var lab = el("label", "orbit-goal-metric");
      var r = el("input"); r.type = "radio"; r.name = "orbitGoalMetric"; r.value = m.key; r.id = "orbitGoalMetric-" + m.key;
      r.addEventListener("change", syncDialog);
      lab.appendChild(r);
      lab.appendChild(el("span", "orbit-goal-name", m.name));
      if (m.store) { var hint = el("span", "orbit-goal-hint", "Connect a store first"); hint.hidden = true; lab.appendChild(hint); }
      fs.appendChild(lab);
    });
    box.appendChild(fs);
    var row = el("div", "orbit-goal-row");
    var tl = el("label", null, "Target this week"); tl.setAttribute("for", "orbitGoalTarget"); row.appendChild(tl);
    var ti = el("input"); ti.id = "orbitGoalTarget"; ti.type = "number"; ti.min = "1"; ti.step = "1"; ti.setAttribute("inputmode", "numeric"); row.appendChild(ti);
    box.appendChild(row);
    var crow = el("div", "orbit-goal-row orbit-goal-cur");
    var cl = el("label", null, "Currency"); cl.setAttribute("for", "orbitGoalCurrency"); crow.appendChild(cl);
    var cs = el("select"); cs.id = "orbitGoalCurrency"; crow.appendChild(cs);
    box.appendChild(crow);
    var wk = el("p", "orbit-goal-week", ""); wk.id = "orbitGoalWeek"; box.appendChild(wk);
    var err = el("p", "orbit-goal-error", ""); err.id = "orbitGoalError"; err.setAttribute("role", "alert"); box.appendChild(err);
    var act = el("div", "orbit-goal-actions");
    var save = el("button", "orbit-goal-save", "Save"); save.type = "button"; save.id = "orbitGoalSave";
    var clr = el("button", "orbit-goal-clear", "Clear goal"); clr.type = "button"; clr.id = "orbitGoalClear";
    var cancel = el("button", "orbit-goal-cancel", "Cancel"); cancel.type = "button"; cancel.id = "orbitGoalCancel";
    save.addEventListener("click", function () { var w = readGoalForm(); if (w.error) { err.textContent = w.error; return; } saveGoal(w.goal); });
    clr.addEventListener("click", function () { saveGoal(null); });
    cancel.addEventListener("click", closeGoalDialog);
    act.appendChild(save); act.appendChild(clr); act.appendChild(cancel);
    box.appendChild(act);
    back.appendChild(box);
    back.addEventListener("click", function (e) { if (e.target === back) closeGoalDialog(); });
    back.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeGoalDialog(); return; }
      if (e.key !== "Tab") return;
      var f = Array.prototype.filter.call(box.querySelectorAll("input, select, button"), function (x) {
        return !x.disabled && !x.closest("[hidden]") && (x.type !== "radio" || x.checked);
      });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.body.appendChild(back);
    return back;
  }
  function chosenMetric() { var r = dialog && dialog.querySelector("input[name=orbitGoalMetric]:checked"); return r ? r.value : null; }
  function syncDialog() {
    var sales = chosenMetric() === "store_sales", ti = dialog.querySelector("#orbitGoalTarget");
    ti.step = sales ? "0.01" : "1";
    ti.min = sales ? "0.01" : "1";
    ti.setAttribute("inputmode", sales ? "decimal" : "numeric");
    dialog.querySelector(".orbit-goal-cur").hidden = !sales;
  }
  function openGoalDialog() {
    if (!dialog) dialog = buildGoalDialog();
    var g = (state.top && state.top.goal) || {};
    var hasStore = Array.isArray(g.stores) ? g.stores.length > 0 : !!(state.top && state.top.store && state.top.store.connected === true);
    var want = g.set ? g.metric : (g.suggested || "tracked_visits");
    GOAL_METRICS.forEach(function (m) {
      var r = dialog.querySelector("#orbitGoalMetric-" + m.key), off = m.store && !hasStore;
      r.disabled = off;
      var hint = r.parentNode.querySelector(".orbit-goal-hint");
      if (hint) hint.hidden = !off;
      if (off && want === m.key) want = "tracked_visits";
    });
    GOAL_METRICS.forEach(function (m) { dialog.querySelector("#orbitGoalMetric-" + m.key).checked = m.key === want; });
    dialog.querySelector("#orbitGoalTarget").value = g.set && n(g.target) !== null ? String(g.target) : "";
    var cs = dialog.querySelector("#orbitGoalCurrency");
    clear(cs);
    var curs = (Array.isArray(g.store_currencies) ? g.store_currencies : []).filter(function (c) { return typeof c === "string" && /^[A-Z]{3}$/.test(c); });
    if (typeof g.currency === "string" && curs.indexOf(g.currency) === -1) curs.unshift(g.currency);
    curs.forEach(function (c) { var o = el("option", null, c); o.value = c; cs.appendChild(o); });
    if (g.currency) cs.value = g.currency;
    dialog.querySelector("#orbitGoalWeek").textContent = "Week resets Monday 00:00, " + deviceZone();
    dialog.querySelector("#orbitGoalError").textContent = "";
    dialog.querySelector("#orbitGoalClear").disabled = !g.set;
    syncDialog();
    dialogOpener = document.activeElement;
    dialog.hidden = false;
    var first = dialog.querySelector("input[name=orbitGoalMetric]:checked") || dialog.querySelector("#orbitGoalTarget");
    if (first) first.focus();
  }
  function closeGoalDialog() {
    if (!dialog) return;
    dialog.hidden = true;
    var back = dialogOpener && document.contains(dialogOpener) ? dialogOpener : goalBtn;
    if (back && back.focus) back.focus();
  }
  // The form as a goal, or the reason it is not one yet.
  function readGoalForm() {
    var metric = chosenMetric(), spec = metricSpec(metric);
    if (!spec) return { error: "Choose what to count." };
    var raw = String(dialog.querySelector("#orbitGoalTarget").value || "").trim(), t = Number(raw);
    if (!raw || !isFinite(t) || t <= 0) return { error: "Enter a target above 0." };
    if (metric !== "store_sales" && !Number.isInteger(t)) return { error: "The target is a whole number." };
    if (metric === "store_sales" && Math.round(t * 100) / 100 !== t) return { error: "The target has at most two decimal places." };
    var goal = { metric: metric, weekly_target: t, time_zone: deviceZone() };
    if (metric === "store_sales") {
      var c = dialog.querySelector("#orbitGoalCurrency").value;
      if (!/^[A-Z]{3}$/.test(String(c || ""))) return { error: "Choose the currency to count." };
      goal.currency = c;
    }
    return { goal: goal };
  }
  function saveGoal(goal) {
    var err = dialog.querySelector("#orbitGoalError");
    err.textContent = "Saving...";
    return fetch(apiBase() + "/api/user/preferences", { method: "PUT", headers: authHeaders(true), body: JSON.stringify({ weekly_goal: goal }) })
      .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }, function () { return { ok: r.ok, body: null }; }); })
      .then(function (res) {
        if (!res.ok) { err.textContent = res.body && typeof res.body.error === "string" ? res.body.error : "The goal could not be saved just now."; return; }
        err.textContent = "";
        closeGoalDialog();
        return load();
      })
      .catch(function () { err.textContent = "The goal could not be saved just now."; });
  }
  // Sync now: each connected store's own sync route, one after another, then the figures again.
  function syncStores(btn) {
    var g = state.top && state.top.goal, stores = g && Array.isArray(g.stores) ? g.stores : [];
    if (!stores.length) return Promise.resolve();
    btn.disabled = true;
    btn.textContent = "Syncing...";
    var chain = Promise.resolve(), failed = 0;
    stores.forEach(function (s) {
      chain = chain.then(function () {
        return fetch(apiBase() + "/api/store/connections/" + encodeURIComponent(String(s.id)) + "/sync", { method: "POST", headers: authHeaders(true), body: "{}" })
          .then(function (r) { if (!r.ok) failed++; }, function () { failed++; });
      });
    });
    return chain.then(function () { return load(); }).then(function () {
      if (failed && status) status.textContent = failed === stores.length ? "Your store could not be synced just now." : "Some of your stores could not be synced just now.";
    });
  }

  /* ── ORBIT STAGE 2: satellites, links and sparks, from the pulse ── */
  var AGENT_WORDS = { rd: "R&D", seo: "SEO" };
  function agentName(key) {
    var k = String(key);
    if (AGENT_WORDS[k]) return AGENT_WORDS[k];
    var w = k.replace(/_/g, " ");
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  function knownPortal(k) { return PORTAL_COLOURS.indexOf(k) !== -1; }
  function pairKey(a, b) { return PORTAL_COLOURS.indexOf(a) < PORTAL_COLOURS.indexOf(b) ? a + "|" + b : b + "|" + a; }
  function frameAt(a, r) { var rad = a * Math.PI / 180; return [r * Math.sin(rad), r * Math.cos(rad)]; }
  // A link from portal a to portal b, at base 0 in the ring's frame: a's place on the ring, the point midway between them
  // the short way round at LINK_BEND_R, b's place.
  function linkPoints(a, b) {
    var A = indexOfPortal(a) * STEP_DEG, B = indexOfPortal(b) * STEP_DEG, d = ((B - A) % 360 + 540) % 360 - 180;
    return [frameAt(A, VIEW.rx), frameAt(A + d / 2, LINK_BEND_R * ringK()), frameAt(B, VIEW.rx)];
  }
  function drawLinks(pairs) {
    if (!Array.isArray(pairs)) return;
    var key = pairs.map(String).join(",");
    if (key === links.getAttribute("data-pairs")) return;
    links.setAttribute("data-pairs", key);
    Object.keys(linkPath).forEach(function (k) { if (linkPath[k].parentNode) linkPath[k].parentNode.removeChild(linkPath[k]); delete linkPath[k]; });
    pairs.forEach(function (p) {
      var ab = String(p).split("|");
      if (ab.length !== 2 || ab[0] === ab[1] || !knownPortal(ab[0]) || !knownPortal(ab[1])) return;
      var k = pairKey(ab[0], ab[1]);
      if (linkPath[k]) return;
      var pts = linkPoints(ab[0], ab[1]);
      var d = "M " + pts.map(function (q) { return q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" L ");
      var path = sv("path", { d: d, "class": "orbit-link", "data-link": k, "vector-effect": "non-scaling-stroke" });
      links.appendChild(path);
      linkPath[k] = path;
    });
  }
  // A dot for each agent running now (at most SAT.max, then "+N"), evenly round the core; new ones fade in, gone ones out.
  function drawSatellites(list) {
    var rows = (Array.isArray(list) ? list : []).filter(function (r) { return r && typeof r.agent === "string"; });
    var shown = rows.slice(0, SAT.max), extra = rows.length - shown.length, keep = {};
    shown.forEach(function (r, i) {
      keep[r.agent] = true;
      var portal = knownPortal(r.portal) ? r.portal : "agents";
      var dot = satDot[r.agent], fresh = !dot;
      if (fresh) {
        dot = sv("g", { "class": "orbit-sat is-entering", "data-agent": r.agent });
        dot.appendChild(sv("title", {}));
        dot.appendChild(sv("circle", { cx: String(VIEW.satR || SAT.r), cy: "0", r: String(SAT.dotR), "class": "orbit-sat-dot" }));
        satSpin.appendChild(dot);
        satDot[r.agent] = dot;
      }
      dot.setAttribute("data-portal", portal);
      dot.setAttribute("class", "orbit-sat orbit-sat-" + portal + (fresh ? " is-entering" : ""));
      dot.setAttribute("transform", "rotate(" + (i * 360 / shown.length - 90).toFixed(2) + ")");
      var since = Date.parse(r.started_at), at = isFinite(since) ? new Date(since).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : null;
      dot.firstChild.textContent = agentName(r.agent) + " agent, running" + (at ? " since " + at : " now");
      if (fresh) { void dot.getBoundingClientRect(); dot.setAttribute("class", "orbit-sat orbit-sat-" + portal); }
    });
    Object.keys(satDot).forEach(function (k) {
      if (keep[k]) return;
      var dot = satDot[k];
      delete satDot[k];
      dot.setAttribute("class", dot.getAttribute("class") + " is-leaving");
      dot.setAttribute("data-leaving", "1");
      setTimeout(function () { if (dot.parentNode) dot.parentNode.removeChild(dot); }, reduced() ? 0 : SAT.fadeMs);
    });
    satMore.textContent = extra > 0 ? "+" + extra : "";
    satCount.textContent = rows.length ? String(rows.length) : "";
    satCount.hidden = !rows.length;
    if (rows.length) satCount.setAttribute("aria-label", plural(rows.length, "agent", "agents") + " running now"); else satCount.removeAttribute("aria-label");
    stage.setAttribute("data-running", String(rows.length));
  }
  var pulse = { since: null, loadedAt: Date.now(), busy: false, last: 0, queue: [], flying: 0 };
  var sparkLayer = null;
  function lightUp(node, cls, ms) { if (!node) return; node.classList.add(cls); setTimeout(function () { node.classList.remove(cls); }, ms); }
  // One event's spark: along its link (or from the core to its portal), or, on a phone, a pulse on the portal it reaches;
  // under reduced motion a still highlight of the link and the portal.
  function playSpark(e) {
    var from = e.portal_from, to = e.portal_to;
    if (!knownPortal(to) || (from !== "core" && !knownPortal(from))) return false;
    var pair = from !== "core" && from !== to ? pairKey(from, to) : null;
    // PH1 (Nov 19 2026): NAMED BEFORE on a phone only a pulse on the portal; AFTER the phone's orbit has the links, so the same spark.
    if (reduced()) { lightUp(pair ? linkPath[pair] : null, "is-lit", SPARK.litMs); lightUp(portalBtn[to], "is-lit", SPARK.litMs); return true; }
    if (from === to) { lightUp(portalBtn[to], "is-pulse", SPARK.ms); return true; }
    var A = indexOfPortal(to) * STEP_DEG;
    var pts = from === "core" ? [frameAt(A, SPARK.fromCoreR * ringK()), frameAt(A, VIEW.rx)] : linkPoints(from, to);
    if (!sparkLayer) { sparkLayer = sv("g", { "class": "orbit-sparks" }); svg.appendChild(sparkLayer); }
    var g = sv("g", { "class": "orbit-link-spark", "data-from": from, "data-to": to, "data-type": String(e.type || ""), "data-link": pair || "core" });
    g.appendChild(sv("circle", { r: "7", "class": "orbit-link-spark-glow" }));
    g.appendChild(sv("circle", { r: "3", "class": "orbit-link-spark-dot" }));
    sparkLayer.appendChild(g);
    pulse.flying++;
    var segs = [], total = 0;
    for (var i = 1; i < pts.length; i++) { var len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(len); total += len; }
    var k = VIEW.ry / VIEW.rx, start = 0;
    function at(t) {
      var dist = t * total, j = 0;
      while (j < segs.length - 1 && dist > segs[j]) { dist -= segs[j]; j++; }
      var f = segs[j] ? Math.min(1, dist / segs[j]) : 1, p = pts[j], q = pts[j + 1];
      var x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f;
      // the frame point turned with the ring (state.base), then squashed to the ellipse
      var phi = Math.atan2(x, y) + state.base * Math.PI / 180, rho = Math.hypot(x, y);
      return [VIEW.cx + rho * Math.sin(phi), VIEW.cy + k * rho * Math.cos(phi)];
    }
    function frame(ts) {
      if (!start) start = ts;
      var t = Math.min(1, (ts - start) / SPARK.ms), e2 = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, xy = at(e2);
      g.setAttribute("transform", "translate(" + xy[0].toFixed(1) + " " + xy[1].toFixed(1) + ")");
      g.style.opacity = String(t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1);
      g.setAttribute("data-t", t.toFixed(3));
      if (t < 1) window.requestAnimationFrame(frame);
      else { if (g.parentNode) g.parentNode.removeChild(g); pulse.flying--; lightUp(portalBtn[to], "is-pulse", 400); }
    }
    var xy0 = at(0);
    g.setAttribute("transform", "translate(" + xy0[0].toFixed(1) + " " + xy0[1].toFixed(1) + ")");
    g.style.opacity = "0";
    window.requestAnimationFrame(frame);
    return true;
  }
  function pulseOn() { return !document.hidden && !starsOff; }
  // An event from before this page loaded never sparks; one that comes during a turn waits (the newest SPARK.queue).
  function sparkFor(e) {
    var t = e && typeof e.at === "string" ? Date.parse(e.at) : NaN;
    if (!isFinite(t) || t <= pulse.loadedAt || !pulseOn()) return false;
    if (state.turn) { pulse.queue.push(e); while (pulse.queue.length > SPARK.queue) pulse.queue.shift(); return false; }
    return playSpark(e);
  }
  function flushSparks() { var q = pulse.queue; pulse.queue = []; q.forEach(playSpark); }
  // The pulse: only while the tab is visible and the orbit is on the screen.
  function pollPulse(force) {
    if (pulse.busy || !pulseOn()) return Promise.resolve(false);
    if (!force && Date.now() - pulse.last < PULSE_MS / 3) return Promise.resolve(false);
    pulse.busy = true;
    pulse.last = Date.now();
    var url = apiBase() + "/api/dashboard/pulse" + (pulse.since ? "?since=" + encodeURIComponent(pulse.since) : "");
    return fetch(url, { headers: authHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (body) {
        if (!body || typeof body !== "object") return false;
        if (typeof body.generated_at === "string") pulse.since = body.generated_at;
        drawLinks(body.links);
        drawSatellites(body.running);
        (Array.isArray(body.events) ? body.events : []).forEach(sparkFor);
        return true;
      })
      .catch(function () { return false; })
      .then(function (ok) { pulse.busy = false; return ok; });
  }

  /* ── the quick search ── */
  function editable(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName.toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || t.isContentEditable === true ||
      (t.getAttribute && t.getAttribute("contenteditable") !== null && t.getAttribute("contenteditable") !== "false");
  }
  function slashKey(e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return false;
    if (editable(e.target) || editable(document.activeElement)) return false;
    return true;
  }
  document.addEventListener("keydown", function (e) {
    if (!slashKey(e)) return;
    e.preventDefault();
    search.focus();
  });
  function matchTools(q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return [];
    return everyTool().filter(function (slug) {
      var g = groupOf(slug);
      return TOOL[slug].title.toLowerCase().indexOf(q) !== -1 || (g && g.title.toLowerCase().indexOf(q) !== -1);
    }).slice(0, SEARCH_MAX);
  }
  function drawResults() {
    clear(results);
    state.matches = matchTools(search.value);
    if (state.active >= state.matches.length) state.active = state.matches.length - 1;
    if (!state.matches.length) {
      results.hidden = true;
      search.setAttribute("aria-expanded", "false");
      search.removeAttribute("aria-activedescendant");
      return;
    }
    state.matches.forEach(function (slug, i) {
      var li = el("li");
      li.id = "orbitResult-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === state.active ? "true" : "false");
      var a = el("a", null, TOOL[slug].title);
      a.setAttribute("href", TOOL[slug].href);
      a.setAttribute("tabindex", "-1");
      li.appendChild(a);
      li.appendChild(el("span", "orbit-result-group", groupOf(slug).title));
      results.appendChild(li);
    });
    results.hidden = false;
    search.setAttribute("aria-expanded", "true");
    if (state.active >= 0) search.setAttribute("aria-activedescendant", "orbitResult-" + state.active);
    else search.removeAttribute("aria-activedescendant");
  }
  function closeSearch() {
    state.active = -1;
    search.value = "";
    drawResults();
  }
  search.addEventListener("input", function () { state.active = 0; drawResults(); });
  search.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!state.matches.length) return;
      e.preventDefault();
      var k = state.matches.length;
      state.active = e.key === "ArrowDown" ? (state.active + 1) % k : (state.active - 1 + k) % k;
      drawResults();
    } else if (e.key === "Enter") {
      if (state.active < 0 || !state.matches[state.active]) return;
      e.preventDefault();
      api.go(TOOL[state.matches[state.active]].href);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
      search.blur();
    }
  });
  // Escape inside the orbit folds the open portal. Scoped to this section, so the guide's own Escape is untouched.
  root.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || e.defaultPrevented || e.target === search) return;
    if (state.allOpen) { setAllTools(false); core.focus(); return; }
    if (state.open) { var was = state.open; fold(); portalBtn[was].focus(); }
  });

  /* ── the one read ── */
  function load() {
    var base = (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK;
    var token = null;
    try { token = window.localStorage.getItem("bf_token"); } catch (e) { token = null; }
    if (status) status.textContent = "Reading your figures...";
    return fetch(base + "/api/dashboard/top", { headers: { "Authorization": "Bearer " + token } })
      .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok || !res.body || typeof res.body !== "object") throw new Error("not read");
        state.top = res.body;
        if (status) status.textContent = "";
      })
      .catch(function () {
        state.top = null;
        if (status) status.textContent = "Your figures could not be read just now. The tools all work; press Refresh to try again.";
      })
      .then(function () {
        drawOrbitFigures();
        drawMains();
        // NAMED (Nov 21 2026, FX2): BEFORE openPortal(..., false), a jump to rest; AFTER "settle", the drift eased to rest
        if (!state.open && !readSession() && !state.chosen) {
          state.chosen = true;
          var first = firstPortal(state.top);
          if (!awaitFront(first)) openPortal(first, "settle");
          else prepareGrid(first);   // FX3B: its boxes are built now, while the ring drifts; the open only reveals them
        }
        else drawGrid();
        if (!state.clockOn) { state.clockOn = true; kick(); }   // FX3: the drift's clock starts with the figures
      });
  }
  /* FX3 (Nov 22 2026): when the first portal's front place is just ahead of the still ring (Sell's, at REST_BASE), the drift
     starts and the portal opens once the place is SETTLE_DIST ahead (tick). Otherwise false: it settles at once. */
  function awaitFront(key) {
    if (state.clockOn || reduced() || !drifting() || indexOfPortal(key) === -1) return false;
    var a = ahead(key);
    if (a <= SETTLE_DIST || a > SETTLE_AHEAD + 0.01) return false;
    state.pending = key;
    state.clockOn = true;
    kick();
    return true;
  }
  refresh.addEventListener("click", function () { load(); });

  var api = {
    PORTALS: PORTALS, UTILITIES: UTILITIES, DRIFT_MS: DRIFT_MS, TURN_MS: TURN_MS, SYNODIC_DAYS: SYNODIC_DAYS,
    VIEW: VIEW, FRONT_DEG: FRONT_DEG, REST_BASE: REST_BASE, frontBase: frontBase,
    SETTLE_MS: SETTLE_MS, settleCurve: settleCurve,   // NAMED (Nov 21 2026, FX2)
    FIRST_LEAD_MS: FIRST_LEAD_MS, SETTLE_DIST: SETTLE_DIST, prepareGrid: prepareGrid,   // NAMED (Nov 22 2026, FX3B)
    ORACLE_STAR: ORACLE_STAR, STAR_TINTS: STAR_TINTS, STAR_LAYERS: STAR_LAYERS, starLooks: starLooks, starReach: starReach, starLayout: starLayout, starGeometry: starGeometry, drawStars: drawStars,
    STAR_SKY: STAR_SKY, starCount: starCount, starMix: starMix, starGrid: starGrid,
    STAR_SHARES: STAR_SHARES, STAR_TINT_NAMES: STAR_TINT_NAMES, STAR_TINT_LOOK: STAR_TINT_LOOK, STAR_TWINKLE: STAR_TWINKLE, STAR_KEEP: STAR_KEEP,
    starTints: starTints, starTwinkle: starTwinkle, starLabelHalf: starLabelHalf,
    moonPhase: moonPhase, moonPath: moonPath, figureFor: figureFor, orderTools: orderTools, attention: attention, firstPortal: firstPortal,
    slashKey: slashKey, state: state, load: load, open: function (k) { openPortal(k, true); }, fold: fold, tools: function () { return TOOL; },
    go: function (url) { window.location.assign(url); },
    // NAMED (Nov 11 2026, orbit stage 2)
    SAT: SAT, CORE_KEEP_R: CORE_KEEP_R, GOAL_BTN: GOAL_BTN, SPARK: SPARK, LINK_BEND_R: LINK_BEND_R, PULSE_MS: PULSE_MS, GOAL_METRICS: GOAL_METRICS,
    goalView: goalView, notCountedText: notCountedText, linkPoints: linkPoints, drawSatellites: drawSatellites, sparkFor: sparkFor, playSpark: playSpark,
    pulse: function () { return pollPulse(true); }, pulseState: pulse, pulseOn: function () { return pulseOn(); },
    openGoal: function () { openGoalDialog(); }, readGoalForm: function () { return readGoalForm(); }, syncStores: syncStores,
    // HQ1 (Nov 19 2026): the Swap list and its choice, for the phone's Compact and Grid rows; the main boxes' slugs.
    swapList: function (i) { return swapList(i); }, chooseMain: function (i, slug) { chooseMain(i, slug); }, mains: function () { return state.mains.slice(); }
  };
  window.BFOrbit = api;

  buildOrbit();
  setView();
  size();
  var remembered = readSession();
  if (remembered && indexOfPortal(remembered) !== -1) { state.chosen = true; openPortal(remembered, false); }
  else { state.base = REST_BASE - (reduced() ? 0 : SETTLE_AHEAD); place(); }   // FX3: NAMED BEFORE state.base = REST_BASE
  drawOrbitFigures();
  drawMains();
  kick();
  window.addEventListener("resize", function () { if (setView()) starsDrawn = ""; size(); place(); });
  drawStars();
  window.addEventListener("resize", drawStars);
  window.addEventListener("load", drawStars);
  // NAMED (Nov 11 2026, one living sky): the panel's own resize lays the stars out again only when its WIDTH changed; a
  // height-only change (a preview, the status line, the results list) is ignored.
  if (typeof ResizeObserver === "function" && panel) {
    try { new ResizeObserver(function () { if (starsWidth() !== starsDrawn) drawStars(); }).observe(panel); } catch (e) { /* the resize and load calls stand */ }
  }
  // The twinkle rests while the tab is hidden or the panel is off the screen.
  var starsOff = false;
  // NAMED (Nov 11 2026, orbit stage 2): the satellites rest with the stars, and the pulse is asked again when the orbit
  // comes back into view (at most once in a third of PULSE_MS).
  function starsPause() {
    var off = !!document.hidden || starsOff;
    if (starsSvg) starsSvg.classList.toggle("is-paused", off);
    stage.classList.toggle("is-paused", off);
    if (!off) pollPulse(false);
  }
  document.addEventListener("visibilitychange", starsPause);
  if (typeof IntersectionObserver === "function" && panel) {
    try { new IntersectionObserver(function (es) { starsOff = !es[es.length - 1].isIntersecting; starsPause(); }).observe(panel); } catch (e) { /* the hidden-tab pause stands */ }
  }
  starsPause();
  setInterval(function () { pollPulse(true); }, PULSE_MS);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
}());
