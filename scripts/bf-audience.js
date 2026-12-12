/* ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   bf-audience.js: Your audience (AU, Dec 11 2026; audience.html; boards AUAudience, AU2Track, AU2Select, AU2Person,
   AU2Draft and AU2Review). NAMED (Dec 11 2026, AU): BEFORE none.

   The people who follow you or liked, commented on or tipped your posts or listings (never saves; nobody can see who
   saved). The header card (POTENTIAL CUSTOMERS), the filter chips (Most engaged, Followers, Liked, Commented, Tipped,
   Not contacted, Contacted, Replied), the rows (what they did, Follows you, N interactions, last X ago, the status
   line, the Sales Agent and Message), Select mode (Select all N in <filter>, Message myself, Agent reach out to N),
   one person's sheet (REACH OUT, WHAT THEY DID), the Sales Agent's draft (WHY THIS MESSAGE, Tone, Edit, New draft,
   Approve and send) and Approve messages (Skip, Edit, Approve, Approve all and send).

   NOTHING IS EVER SENT WITHOUT YOUR APPROVAL: only Approve, Approve and send or Approve all and send send an agent's
   message (lib/audience.js), through BizForce messages with its rules; over the day's 20 it waits ("Waiting: sends
   tomorrow"). Message myself opens the Inbox (one person) or sends the words you wrote yourself (many).
   The shared cosmic sheet, avatars and coin are scripts/bf-feed.js's (BFFeed); the Sales Agent's mark is the app's own
   (scripts/bf-agent-marks.js, BFAgentMarks "sales"), never a copy. Black glass; no gradients but the Sales mark's own.
   ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var F = window.BFFeed;
  if (!F) return;
  var esc = F.esc, n = F.n;
  /* Every request joins the API base here, in this file, as bf-feed.js's call() does (checkApiBase reads each file's own
     wrappers; BEFORE call was BFFeed.call). */
  var API_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";
  function api() { return (typeof window.API_URL === "string" && window.API_URL) || API_FALLBACK; }
  function call(method, path, body) {
    var headers = { "Authorization": "Bearer " + (function () { try { return localStorage.getItem("bf_token") || ""; } catch (e) { return ""; } })() };
    if (body) headers["Content-Type"] = "application/json";
    return window.fetch(api() + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, body: d || {} }; }); });
  }
  var $ = function (id) { return document.getElementById(id); };

  var T = {
    title: "Your audience", approveTitle: "Approve messages",
    cap: "POTENTIAL CUSTOMERS",
    desc: "Your followers and everyone who liked, commented on, tipped or shared your posts and listings.",
    select: "Select", done: "Done",
    filters: [["engaged", "Most engaged"], ["followers", "Followers"], ["liked", "Liked"], ["commented", "Commented"], ["tipped", "Tipped"],
      ["not_contacted", "Not contacted"], ["contacted", "Contacted"], ["replied", "Replied"]],
    reading: "Reading your audience...", down: "Your audience could not be read just now.",
    none: "Nobody here yet.", fy: "Follows you", msg: "Message",
    inter: function (c, at) { return n(c) + (Number(c) === 1 ? " interaction" : " interactions") + " · last " + F.tipAgo(at); },
    last: function (at) { return "last " + F.tipAgo(at); },
    selectAll: function (c, f) { return "Select all " + n(c) + " in " + f; },
    selected: function (c) { return n(c) + " selected"; },
    myself: "Message myself", reach: "Agent reach out", reachTo: function (c) { return "Agent reach out to " + n(c); },
    promise: "Your agent writes the message. Nothing is sent until you approve it.",
    profile: "View profile", radar: "Add to Lead Radar", inRadar: "In Lead Radar",
    reachOut: "REACH OUT", did: "WHAT THEY DID", since: "Follows you since ",
    drafted: "Sales Agent drafted this", to: function (name) { return "To " + name + " · in BizForce messages"; },
    why: "WHY THIS MESSAGE", tone: "Tone", tones: [["friendly", "Friendly"], ["short", "Short"], ["offer", "Offer"]],
    edit: "Edit", newDraft: "New draft", approveSend: "Approve and send",
    sentFrom: "Sent from your account. You can edit every word first.",
    writing: "The Sales Agent is writing...", sent: "Sent.", skip: "Skip", approve: "Approve", approved: "Approved", skipped: "Skipped",
    wrote: function (c, k) { return "Sales Agent wrote " + n(c) + (Number(c) === 1 ? " message. " : " messages. ") + n(k) + " of " + n(c) + " approved."; },
    approveAll: "Approve all and send", onlyApproved: "Only approved messages are sent. Daily message limits still apply.",
    batchMax: function (c) { return "The agent drafts " + c + " at a time."; },
    off: "This member is not taking new messages.",
    write: "Write your message", sendTo: function (c) { return "Send to " + n(c); }, many: function (c) { return "Message " + n(c) + (Number(c) === 1 ? " person" : " people"); },
    sentTo: function (k, c) { return "Sent to " + n(k) + " of " + n(c) + "."; }, manyMax: 50, manyOver: "Up to 50 at a time.",
    failed: "That did not work. Check your connection."
  };
  var PATH = {
    heart: "M12 21.2C11.4 21.2 2.5 15.6 2.5 8.9 2.5 5.9 4.8 3.6 7.6 3.6c1.8 0 3.4 .9 4.4 2.3 1-1.4 2.6-2.3 4.4-2.3 2.8 0 5.1 2.3 5.1 5.3 0 6.7-8.9 12.3-9.5 12.3z",
    talk: "M12 3C6.5 3 2.2 6.6 2.2 11.2c0 2.5 1.3 4.7 3.4 6.2-.2 1.3-.9 2.6-1.9 3.6 2-.1 3.8-.9 5-2 1 .3 2.1.4 3.3.4 5.5 0 9.8-3.7 9.8-8.2S17.5 3 12 3z"
  };
  function ic(kind, fill) { return '<svg class="au-ic" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="' + PATH[kind] + '" fill="' + fill + '"/></svg>'; }
  function coin() { return F.coinImg(16).replace('class="bf-coin"', 'class="bf-coin au-coin"'); }
  /* the Sales Agent's mark: the app's own drawing and colour (bf-agent-marks.js), in the round black-glass ring of the boards */
  function sales(size) {
    var M = window.BFAgentMarks;
    var drawing = M ? M.svg("sales") : "";
    return '<span class="bfau-sales' + (size ? " is-" + size : "") + '" aria-hidden="true" style="color:' + esc(M ? M.colour("sales") : "var(--bf-accent-b, #a855f7)") + '">' + drawing + '</span>';
  }
  function label(id) { for (var i = 0; i < T.filters.length; i++) if (T.filters[i][0] === id) return T.filters[i][1]; return ""; }
  function since(iso) {
    var t = Date.parse(iso); if (!t) return "";
    var d = new Date(t), same = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString("en-US", same ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
  }
  function stClass(st) { return st && st.state ? " is-" + st.state : ""; }

  var S = { filter: "engaged", rows: [], total: null, count: 0, offset: 0, done: false, loading: false, select: false, chosen: new Set(), people: {}, gen: 0 };

  /* ── the list ── */
  function drawChips() {
    $("auChips").innerHTML = T.filters.map(function (f) {
      var on = f[0] === S.filter;
      return '<button type="button" role="tab" class="bfcs-chip bfau-chip au-chip' + (on ? " is-on" : "") + '" data-f="' + f[0] + '" aria-selected="' + on + '">' + esc(f[1]) + '</button>';
    }).join("");
  }
  function didIcons(x) {
    return (x.did && x.did.like ? ic("heart", "#C9D1E6") + " " : "") + (x.did && x.did.comment ? ic("talk", "#C9D1E6") + " " : "") + (x.did && x.did.tip ? coin() + " " : "");
  }
  function rowHtml(x) {
    var p = x.person || {}, id = p.id || "";
    S.people[id] = x;
    if (S.select) {
      var on = S.chosen.has(id);
      return '<div class="au-row is-sel" data-id="' + esc(id) + '"><button type="button" class="au-box' + (on ? " is-on" : "") + '" role="checkbox" aria-checked="' + on + '" aria-label="' + esc(p.name || "A member") + '" data-pick="' + esc(id) + '">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12l5 5 9-10" stroke="#070B18" stroke-width="3" fill="none"/></svg></button>' +
        F.cosAvatar(p) + '<div class="au-who"><b>' + esc(p.name || "A member") + '</b><div class="au-muted au-did">' + didIcons(x) + '</div><div class="au-muted">' + esc(T.last(x.last_at)) + '</div></div></div>';
    }
    var st = x.status || {};
    return '<div class="au-row" data-id="' + esc(id) + '"><button type="button" class="au-open" data-open="' + esc(id) + '" aria-label="' + esc(p.name || "A member") + '">' + F.cosAvatar(p) + '</button>' +
      '<div class="au-who" data-open="' + esc(id) + '"><b>' + esc(p.name || "A member") + '</b>' +
      '<div class="au-muted au-did">' + didIcons(x) + (x.follows_you ? '&nbsp;<span class="au-fy">' + esc(T.fy) + '</span>' : "") + '</div>' +
      '<div class="au-muted">' + esc(T.inter(x.interactions, x.last_at)) + '</div>' +
      '<div class="au-st' + stClass(st) + '">' + esc(st.line || "") + '</div></div>' +
      '<div class="bfau-acts au-acts"><button type="button" class="au-agent" data-agent="' + esc(id) + '" aria-label="' + esc(T.reach + ", " + (p.name || "a member")) + '">' + sales() + '</button>' +
      '<a class="bfau-b" href="/inbox.html?with=' + encodeURIComponent(id) + '">' + esc(T.msg) + '</a></div></div>';
  }
  function drawList() {
    var list = $("auList");
    if (!S.rows.length) { list.innerHTML = '<p class="au-muted au-empty">' + esc(S.loading ? T.reading : (S.err ? T.down : T.none)) + '</p>'; return; }
    list.innerHTML = S.rows.map(rowHtml).join("");
  }
  function drawSelect() {
    $("auSel").textContent = S.select ? T.done : T.select;
    $("auSel").setAttribute("aria-pressed", String(S.select));
    $("auCard").hidden = S.select;
    $("auAll").hidden = !S.select;
    $("auBar").hidden = !S.select;
    document.body.classList.toggle("au-selecting", S.select);
    var all = S.count > 0 && S.chosen.size === S.count;
    $("auAllBox").classList.toggle("is-on", all);
    $("auAllBox").setAttribute("aria-checked", String(all));
    $("auAllText").textContent = T.selectAll(S.count, label(S.filter));
    $("auCount").textContent = T.selected(S.chosen.size);
    $("auReachN").textContent = T.reachTo(S.chosen.size);
    $("auMyself").disabled = $("auReach").disabled = S.chosen.size === 0;
  }
  function load(reset) {
    if (reset) { S.rows = []; S.offset = 0; S.done = false; S.err = false; S.gen++; }
    if (S.loading || S.done) return;
    S.loading = true;
    var gen = S.gen;
    if (reset) drawList();
    call("GET", "/api/audience?filter=" + encodeURIComponent(S.filter) + "&offset=" + S.offset).then(function (r) {
      if (gen !== S.gen) return;
      S.loading = false;
      if (!r.ok || !r.body || !Array.isArray(r.body.rows)) { S.err = true; drawList(); return; }
      var b = r.body;
      S.total = b.total; S.count = b.filter_count || 0;
      $("auTotal").textContent = n(b.total);
      S.rows = S.rows.concat(b.rows);
      S.offset = S.rows.length;
      S.done = S.rows.length >= S.count || !b.rows.length;
      drawList(); drawSelect();
    }).catch(function () { if (gen !== S.gen) return; S.loading = false; S.err = true; drawList(); });
  }

  /* ── select mode ── */
  function pickAll() {
    if (S.chosen.size === S.count && S.count) { S.chosen.clear(); drawList(); drawSelect(); return; }
    call("GET", "/api/audience?ids=1&filter=" + encodeURIComponent(S.filter)).then(function (r) {
      if (!r.ok || !r.body || !Array.isArray(r.body.ids)) return;
      S.chosen = new Set(r.body.ids);
      drawList(); drawSelect();
    });
  }

  /* ── one person (AU2Person) ── */
  function personSheet(id, from) {
    var sheet = F.cosSheet({ id: "bfcs-person", cls: "bfcs-au bfcs-person", height: 590, label: "Person", from: from,
      html: '<div class="au-list" id="auPerson"><p class="bfcs-muted">' + esc(T.reading) + '</p></div>' });
    var box = sheet.el.querySelector("#auPerson");
    call("GET", "/api/audience/person/" + encodeURIComponent(id)).then(function (r) {
      if (sheet.closed()) return;
      if (!r.ok || !r.body || !r.body.person) { box.innerHTML = '<p class="bfcs-muted">' + esc((r.body && r.body.error) || T.down) + '</p>'; return; }
      var b = r.body, p = b.person, st = b.status || {};
      var sub = [b.city, b.follows_since ? T.since + since(b.follows_since) : ""].filter(Boolean).join(" · ");
      box.innerHTML = '<div class="au-phead">' + F.cosAvatar(p) + '<div><b>' + esc(p.name) + '</b>' + (sub ? '<div class="bfcs-muted">' + esc(sub) + '</div>' : "") + '</div></div>' +
        '<div class="bfcs-muted au-lab">' + esc(T.reachOut) + '</div>' +
        '<div class="au-two"><a class="bfau-b bfau-c is-big" href="/inbox.html?with=' + encodeURIComponent(p.id) + '">' + esc(T.myself) + '</a>' +
        '<button type="button" class="bfau-b bfau-c is-big" id="auPReach"' + (b.can_agent ? "" : " disabled") + '>' + sales(24) + esc(T.reach) + '</button></div>' +
        '<div class="bfcs-muted au-promise">' + esc(b.can_agent ? T.promise : T.off) + '</div>' +
        '<div class="au-pacts"><a class="bfau-b" href="' + esc(F.safeUrl(p.link) || "#") + '">' + esc(T.profile) + '</a>' +
        '<button type="button" class="bfau-b" id="auPRadar"' + (st.in_radar ? " disabled" : "") + '>' + esc(st.in_radar ? T.inRadar : T.radar) + '</button></div>' +
        '<div class="bfcs-muted au-lab au-lab2">' + esc(T.did) + '</div>' +
        (b.did || []).map(didRow).join("");
      var reach = box.querySelector("#auPReach");
      if (reach) reach.addEventListener("click", function () { draftSheet(p, reach); });
      var radar = box.querySelector("#auPRadar");
      radar.addEventListener("click", function () {
        radar.disabled = true;
        call("POST", "/api/audience/person/" + encodeURIComponent(p.id) + "/lead").then(function (x) {
          if (x.ok && x.body && x.body.in_radar) { radar.textContent = T.inRadar; load(true); } else radar.disabled = false;
        }).catch(function () { radar.disabled = false; });
      });
    }).catch(function () { if (!sheet.closed()) box.innerHTML = '<p class="bfcs-muted">' + esc(T.down) + '</p>'; });
  }
  function didRow(x) {
    var icon = x.kind === "tip" ? coin() : ic(x.kind === "comment" ? "talk" : "heart", "#E6EAF5");
    var text = x.kind === "comment" ? 'Commented “' + x.text + '” on ' + x.title
      : x.kind === "like" ? "Liked " + x.title
      : x.kind === "listing_like" ? "Liked your listing " + x.title
      : "Tipped " + n(x.amount) + " BFC" + (x.title ? " on " + x.title : "");
    return '<div class="au-didrow"><span class="au-didic">' + icon + '</span><div class="au-didtx">' + esc(text) + '</div><span class="bfcs-muted">' + esc(F.ago(x.at)) + '</span></div>';
  }

  /* ── the Sales Agent's draft for one person (AU2Draft) ── */
  function draftSheet(p, from) {
    var state = { d: null, tone: "friendly", editing: false, busy: false, polls: 0, timer: null };
    var sheet = F.cosSheet({ id: "bfcs-draft", cls: "bfcs-au bfcs-draft", height: 640, label: T.drafted, from: from,
      onClose: function () { clearTimeout(state.timer); },
      html: '<div class="au-list"><div class="au-dhead">' + sales(36) + '<div><b>' + esc(T.drafted) + '</b><div class="bfcs-muted">' + esc(T.to(p.name || "A member")) + '</div></div></div>' +
        '<div class="bfcs-muted au-lab au-lab3">' + esc(T.why) + '</div><div class="au-why" id="auWhy"></div>' +
        '<div class="au-draft" id="auDraft"><span class="bfcs-muted">' + esc(T.writing) + '</span></div>' +
        '<div class="au-tone"><span class="bfcs-muted">' + esc(T.tone) + '</span>' + T.tones.map(function (t) {
          return '<button type="button" class="bfcs-chip au-tchip" data-tone="' + t[0] + '" aria-pressed="false">' + esc(t[1]) + '</button>';
        }).join("") + '</div>' +
        '<div class="au-three"><button type="button" class="bfau-b is-big" id="auEdit">' + esc(T.edit) + '</button>' +
        '<button type="button" class="bfau-b is-big" id="auNew">' + esc(T.newDraft) + '</button>' +
        '<button type="button" class="bfau-b bfau-c is-big" id="auSend">' + esc(T.approveSend) + '</button></div>' +
        '<p class="bfcs-err" id="auDErr" role="alert"></p>' +
        '<div class="bfcs-muted au-fine" id="auFine">' + esc(T.sentFrom) + '</div></div>' });
    var root = sheet.el, err = root.querySelector("#auDErr");
    function draw() {
      var d = state.d;
      root.querySelector("#auWhy").innerHTML = d ? (d.why || []).map(function (w) { return '<span class="bfcs-chip au-wchip">' + esc(w) + '</span>'; }).join("") : "";
      Array.prototype.forEach.call(root.querySelectorAll(".au-tchip"), function (c) { var on = c.getAttribute("data-tone") === state.tone; c.classList.toggle("is-on", on); c.setAttribute("aria-pressed", String(on)); });
      var box = root.querySelector("#auDraft");
      if (!state.editing) box.innerHTML = d && !d.drafting && d.body ? esc(d.body) : '<span class="bfcs-muted">' + esc(T.writing) + '</span>';
      var ready = !!(d && !d.drafting && d.body && d.status === "pending");
      root.querySelector("#auEdit").disabled = !ready || state.busy;
      root.querySelector("#auSend").disabled = !ready || state.busy;
      root.querySelector("#auNew").disabled = !d || d.status !== "pending" || state.busy;
    }
    function poll() {
      clearTimeout(state.timer);
      if (sheet.closed() || !state.d || !state.d.drafting || state.polls > 60) return;
      state.timer = setTimeout(function () {
        state.polls++;
        call("GET", "/api/audience/drafts?member=" + encodeURIComponent(p.id)).then(function (r) {
          if (sheet.closed()) return;
          var d = r.ok && r.body && (r.body.drafts || []).filter(function (x) { return x.id === state.d.id; })[0];
          if (d) { state.d = d; state.tone = d.tone; }
          draw(); poll();
        }).catch(poll);
      }, 2500);
    }
    function start() {
      call("POST", "/api/audience/drafts", { member_ids: [p.id], tone: state.tone }).then(function (r) {
        if (sheet.closed()) return;
        var d = r.ok && r.body && r.body.drafts && r.body.drafts[0];
        if (!d) { err.textContent = (r.body && r.body.error) || (r.body && r.body.skipped && r.body.skipped[0] && r.body.skipped[0].reason === "messages_off" ? T.off : T.failed); root.querySelector("#auDraft").innerHTML = ""; return; }
        state.d = d; state.tone = d.tone; draw(); poll();
      }).catch(function () { if (!sheet.closed()) err.textContent = T.failed; });
    }
    function redraft(tone) {
      if (!state.d || state.busy) return;
      state.busy = true; state.editing = false; err.textContent = "";
      call("POST", "/api/audience/drafts/" + encodeURIComponent(state.d.id) + "/redraft", { tone: tone }).then(function (r) {
        state.busy = false;
        if (sheet.closed()) return;
        if (!r.ok) { err.textContent = (r.body && r.body.error) || T.failed; draw(); return; }
        state.tone = r.body.tone; state.d.tone = r.body.tone; state.d.why = r.body.why || state.d.why; state.d.drafting = true; state.d.body = ""; state.polls = 0;
        draw(); poll();
      }).catch(function () { state.busy = false; err.textContent = T.failed; draw(); });
    }
    Array.prototype.forEach.call(root.querySelectorAll(".au-tchip"), function (c) {
      c.addEventListener("click", function () { var t = c.getAttribute("data-tone"); if (t !== state.tone) redraft(t); });
    });
    root.querySelector("#auNew").addEventListener("click", function () { redraft(state.tone); });
    root.querySelector("#auEdit").addEventListener("click", function () {
      if (state.editing || !state.d) return;
      state.editing = true;
      var box = root.querySelector("#auDraft");
      box.innerHTML = '<textarea class="au-ta" id="auTa" maxlength="2000" aria-label="Message"></textarea>';
      var ta = box.querySelector("#auTa"); ta.value = state.d.body; ta.focus();
    });
    root.querySelector("#auSend").addEventListener("click", function () {
      if (!state.d || state.busy) return;
      var ta = root.querySelector("#auTa"), body = ta ? ta.value.trim() : null;
      state.busy = true; err.textContent = ""; draw();
      call("POST", "/api/audience/drafts/" + encodeURIComponent(state.d.id) + "/approve", body !== null ? { body: body } : {}).then(function (r) {
        state.busy = false;
        if (sheet.closed()) return;
        if (!r.ok) { err.textContent = (r.body && r.body.error) || T.failed; draw(); return; }
        state.d.status = r.body.status;
        if (r.body.status === "sent") { root.querySelector("#auFine").textContent = T.sent; load(true); setTimeout(function () { sheet.close(); }, 900); }
        else if (r.body.status === "waiting") { root.querySelector("#auFine").textContent = r.body.note || "Waiting: sends tomorrow"; load(true); }
        else err.textContent = r.body.error || T.failed;
        draw();
      }).catch(function () { state.busy = false; err.textContent = T.failed; draw(); });
    });
    draw(); start();
  }

  /* ── Message myself, to many: your own words, sent to each person through BizForce messages ── */
  function manySheet(ids, from) {
    var list = ids.slice(0, T.manyMax);
    var sheet = F.cosSheet({ id: "bfcs-many", cls: "bfcs-au bfcs-send", height: 380, label: T.many(list.length), from: from,
      html: '<div class="bfau-h">' + esc(T.many(list.length)) + '</div>' + (ids.length > T.manyMax ? '<div class="bfcs-muted au-lab">' + esc(T.manyOver) + '</div>' : "") +
        '<textarea class="au-ta au-many" id="auManyTa" maxlength="5000" placeholder="' + esc(T.write) + '" aria-label="' + esc(T.write) + '"></textarea>' +
        '<p class="bfcs-err" id="auManyErr" role="alert"></p>' +
        '<div class="bfcs-foot"><button type="button" class="cbtn" id="auManySend">' + esc(T.sendTo(list.length)) + '</button></div>' });
    var root = sheet.el, btn = root.querySelector("#auManySend"), err = root.querySelector("#auManyErr");
    btn.addEventListener("click", function () {
      var text = root.querySelector("#auManyTa").value.trim();
      if (!text) return;
      btn.disabled = true;
      var ok = 0, i = 0, firstErr = "";
      (function next() {
        if (sheet.closed()) return;
        if (i >= list.length) { err.textContent = T.sentTo(ok, list.length) + (firstErr ? " " + firstErr : ""); if (ok) load(true); return; }
        call("POST", "/api/messages", { receiver_id: list[i++], content: text }).then(function (r) { if (r.ok) ok++; else if (!firstErr) firstErr = (r.body && r.body.error) || ""; next(); })
          .catch(function () { if (!firstErr) firstErr = T.failed; next(); });
      })();
    });
  }

  /* ── Approve messages (AU2Review) ── */
  var R = { batch: null, drafts: [], timer: null, polls: 0, over: 0, editing: {} };
  function openReview(batch, over) {
    R.batch = batch; R.drafts = []; R.polls = 0; R.over = over || 0; R.editing = {};
    $("auMain").hidden = true; $("auBar").hidden = true; $("auReview").hidden = false;
    document.body.classList.add("au-reviewing");
    window.scrollTo(0, 0);
    loadReview();
  }
  function closeReview() {
    clearTimeout(R.timer); R.batch = null;
    $("auReview").hidden = true; $("auMain").hidden = false;
    document.body.classList.remove("au-reviewing");
    S.select = false; S.chosen.clear(); drawSelect(); load(true);
  }
  function loadReview() {
    clearTimeout(R.timer);
    if (!R.batch) return;
    call("GET", "/api/audience/drafts?batch=" + encodeURIComponent(R.batch)).then(function (r) {
      if (!R.batch) return;
      if (r.ok && r.body && Array.isArray(r.body.drafts)) R.drafts = r.body.drafts;
      drawReview();
      if (R.drafts.some(function (d) { return d.drafting; }) && R.polls++ < 60) R.timer = setTimeout(loadReview, 2500);
    }).catch(function () { R.timer = setTimeout(loadReview, 4000); });
  }
  function drawReview() {
    var c = R.drafts.length, k = R.drafts.filter(function (d) { return d.status === "sent" || d.status === "waiting"; }).length;
    $("auRSub").textContent = T.wrote(c, k) + (R.over ? " " + T.batchMax(20) : "");
    $("auRList").innerHTML = R.drafts.map(function (d) {
      var p = d.member || {}, done = d.status !== "pending";
      var tag = d.status === "sent" ? '<span class="au-rtag">' + esc(T.approved) + '</span>'
        : d.status === "waiting" ? '<span class="au-rtag is-wait">' + esc(d.note || "Waiting: sends tomorrow") + '</span>'
        : d.status === "skipped" ? '<span class="au-rtag is-skip">' + esc(T.skipped) + '</span>'
        : d.status === "pending" ? "" : '<span class="au-rtag is-err">' + esc(d.error || T.failed) + '</span>';
      var body = d.drafting ? '<span class="bfcs-muted">' + esc(T.writing) + '</span>'
        : R.editing[d.id] !== undefined ? '<textarea class="au-ta" data-ta="' + esc(d.id) + '" maxlength="2000" aria-label="Message to ' + esc(p.name) + '">' + esc(R.editing[d.id]) + '</textarea>' : esc(d.body);
      return '<div class="au-rcard' + (d.status === "sent" || d.status === "waiting" ? " is-ok" : "") + '" data-d="' + esc(d.id) + '"><div class="au-rhead">' + F.cosAvatar(p) + '<b>' + esc(p.name) + '</b>' + tag + '</div>' +
        '<div class="au-rbody">' + body + '</div>' +
        (done || d.drafting ? "" : '<div class="au-racts"><button type="button" class="bfau-b" data-skip="' + esc(d.id) + '">' + esc(T.skip) + '</button>' +
          '<button type="button" class="bfau-b" data-edit="' + esc(d.id) + '">' + esc(T.edit) + '</button><span class="au-sp"></span>' +
          '<button type="button" class="bfau-b bfau-c" data-ok="' + esc(d.id) + '">' + esc(T.approve) + '</button></div>') + '</div>';
    }).join("");
    $("auAllSend").disabled = !R.drafts.some(function (d) { return d.status === "pending" && !d.drafting; });
  }
  function draftBy(id) { return R.drafts.filter(function (d) { return d.id === id; })[0]; }
  function reviewAct(e) {
    var b = e.target.closest("button");
    if (!b) return;
    var id;
    if ((id = b.getAttribute("data-edit"))) { var d = draftBy(id); if (d) { R.editing[id] = d.body; drawReview(); } return; }
    if ((id = b.getAttribute("data-skip"))) { b.disabled = true; call("POST", "/api/audience/drafts/" + encodeURIComponent(id) + "/skip").then(loadReview, loadReview); return; }
    if ((id = b.getAttribute("data-ok"))) {
      b.disabled = true;
      var ta = $("auRList").querySelector('[data-ta="' + id + '"]');
      call("POST", "/api/audience/drafts/" + encodeURIComponent(id) + "/approve", ta ? { body: ta.value.trim() } : {}).then(function () { delete R.editing[id]; loadReview(); }, loadReview);
    }
  }
  function approveAll() {
    $("auAllSend").disabled = true;
    var edits = Object.keys(R.editing).map(function (id) {
      var ta = $("auRList").querySelector('[data-ta="' + id + '"]');
      return ta ? call("POST", "/api/audience/drafts/" + encodeURIComponent(id) + "/edit", { body: ta.value.trim() }) : null;
    }).filter(Boolean);
    Promise.all(edits).then(function () {
      R.editing = {};
      return call("POST", "/api/audience/drafts/approve-all", { batch_id: R.batch });
    }).then(loadReview, loadReview);
  }
  function reachMany(from) {
    var ids = Array.from(S.chosen);
    if (!ids.length) return;
    $("auReach").disabled = true;
    call("POST", "/api/audience/drafts", { member_ids: ids, tone: "friendly" }).then(function (r) {
      $("auReach").disabled = false;
      if (!r.ok || !r.body || !r.body.batch_id) { $("auBarErr").textContent = (r.body && r.body.error) || T.failed; return; }
      var over = (r.body.skipped || []).filter(function (x) { return x.reason === "over_batch"; }).length;
      openReview(r.body.batch_id, over);
    }).catch(function () { $("auReach").disabled = false; $("auBarErr").textContent = T.failed; });
  }

  /* ── start ── */
  function start() {
    F.addStyle();
    if (!(function () { try { return localStorage.getItem("bf_token"); } catch (e) { return null; } })()) { $("auMain").hidden = true; $("auOut").hidden = false; return; }
    $("auDesc").textContent = T.desc;
    drawChips(); drawSelect(); load(true);
    $("auChips").addEventListener("click", function (e) {
      var c = e.target.closest("[data-f]"); if (!c) return;
      S.filter = c.getAttribute("data-f"); S.chosen.clear(); drawChips(); drawSelect(); load(true);
      c.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    $("auSel").addEventListener("click", function () { S.select = !S.select; S.chosen.clear(); $("auBarErr").textContent = ""; drawSelect(); drawList(); });
    $("auAllBox").addEventListener("click", pickAll);
    $("auList").addEventListener("click", function (e) {
      var pick = e.target.closest("[data-pick]");
      if (pick) { var id = pick.getAttribute("data-pick"); if (S.chosen.has(id)) S.chosen.delete(id); else S.chosen.add(id); pick.classList.toggle("is-on", S.chosen.has(id)); pick.setAttribute("aria-checked", String(S.chosen.has(id))); drawSelect(); return; }
      var ag = e.target.closest("[data-agent]");
      if (ag) { var x = S.people[ag.getAttribute("data-agent")]; if (x) draftSheet(x.person, ag); return; }
      var op = e.target.closest("[data-open]");
      if (op && !e.target.closest("a")) personSheet(op.getAttribute("data-open"), op);
    });
    $("auMyself").addEventListener("click", function () {
      var ids = Array.from(S.chosen);
      if (ids.length === 1) { location.href = "/inbox.html?with=" + encodeURIComponent(ids[0]); return; }
      manySheet(ids, $("auMyself"));
    });
    $("auReach").addEventListener("click", function () { reachMany($("auReach")); });
    $("auRBack").addEventListener("click", closeReview);
    $("auRList").addEventListener("click", reviewAct);
    $("auAllSend").addEventListener("click", approveAll);
    $("auReachIc").innerHTML = sales(24);
    $("auRIc").innerHTML = sales(24);
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; }) && S.rows.length) load(false); }, { rootMargin: "400px 0px" }).observe($("auMore"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.BFAudience = { T: T, S: S, R: R, sales: sales, load: load, personSheet: personSheet, draftSheet: draftSheet, openReview: openReview };
})();
