/* ══════════════════════════════════════════════════════════════════════════
   BF SESSION GUARD — what it fixes.

   Every protected page carried this inline, in the head:

     <script>(function(){var t=localStorage.getItem("bf_token");
       if(!t)window.location.replace("/app.html");})();</script>

   That tests whether a token STRING EXISTS. It never tests whether the token
   is still valid, and nothing anywhere in the frontend handled a 401 — a
   search of the repo for "401" or "Unauthorized" found no handling at all.

   The access token is a JWT signed with expiresIn "7d", so on day eight the
   string was still sitting in localStorage and the guard was still satisfied
   by it. The page rendered, the shell drew, and then every API call came back
   401 into per-call error handling that says things like "something went
   wrong". The user was shown a broken product instead of a login screen.

   This file replaces that snippet with the same presence check plus the two
   things it could never do: renew the session when the server says the token
   has expired, and — when renewal is not possible — redirect to the login
   page carrying the reason.

   RENEWAL IS THE POINT NOW. The backend issues a refresh token at login and
   register and rotates it on every use (POST /api/auth/refresh). A 401 is no
   longer the end of a session; it is the moment to exchange the refresh token
   for a new access token and carry on. The redirect is the fallback, not the
   first move.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var TOKEN_KEY   = "bf_token";
  var REFRESH_KEY = "bf_refresh";
  var USER_KEY    = "bf_user";
  var LOGIN_PAGE  = "/app.html";

  /* ── 0. Clearing this device: ONE function, every sign-out path ─────────
     Everything a signed-in member leaves in this browser that is theirs:
     the credentials, the offline-copy setting and copy (scripts/bf-offline.js),
     dashboard.html's task-mailbox and agent-memory caches, the Oracle's birth
     name and date, the sales page's daily goal, the Termaximus insights
     cached for this tab, and bf_theme, the member's themes as scripts/bf-theme.js
     caches them (their look, and their backdrop photo's address), so the next
     person at this browser, and the sign-in page, see the original look, and
     bf_music, the music player's memory (scripts/bf-music.js: the track, the
     position, the volume, the queue and the player's settings) and, in this
     tab, bf_music_live (that music has played in this session and was not
     stopped, so the other pages show the player), and bf_main_boxes, the two
     tools the member chose with Swap for the dashboard's main boxes
     (scripts/bf-orbit.js; added Nov 10 2026, orbit top half), bf_hq_view and
     bf_hq_orbit, the phone dashboard's card view and whether its orbit is shown
     (scripts/bf-hq-views.js, the device copy of the member's saved choice;
     added Nov 19 2026, HQ1), bf_agents_view, the phone Agent Directory's view
     (scripts/bf-agents-views.js, the device copy of the member's saved choice;
     added Nov 21 2026, FX2), and, in this
     tab, bf_card_pick, the card the card maker's picker last opened (one of
     the member's card ids; added Nov 13 2026, S3).
     Called by dashboard.html's and settings.html's Sign Out, by endSession below, by the account delete on your-data.html, and by
     app.html whenever it opens with no session.

     LEFT ON PURPOSE (display choices, not a member's data): bf_editor_theme,
     bf_recent_highlights and bf_recent_textcolors (the editor's look and
     recent colours), tmx_presence_active, tmx_presence_pos, tmx_mist_corner,
     tmx_chat_pos and tmx_agent_language (Termaximus on or off, where it and
     its chat box sit, and the language it speaks), oracle_corner_star_pos and bf_oracle_moon_pos (where
     two Oracle widgets sit), bf_active_calendar (which calendar is shown),
     bf_exec_tab (the Executive command deck's last tab on this device),
     bf_home_tab (Home's last tab on this device, Local, Following or Market:
     scripts/bf-home-tabs.js; added Nov 25 2026, H1),
     bf_cc_tab (sessionStorage: the dashboard Command Center's last tab in
     this tab; both kept through scripts/bf-tabs.js), bf_ag_tab_<agent>
     (sessionStorage: each agent page's last tab in this tab, also through
     scripts/bf-tabs.js; added Nov 11 2026, agent tabs), bf_card_ed_tab
     (sessionStorage: the card maker's last editing tab in this tab, also
     through scripts/bf-tabs.js; added Nov 11 2026, card QR optional),
     bf_boombox (where the music boombox sits and whether it is minimised),
     bf_tmx_not_now (which of Termaximus's suggestions were set aside with
     "Not now" on this device, and until when: fixed rule names, no data),
     bf_agent_order (card order), bf_orbit_portal (sessionStorage: which
     dashboard orbit portal is open in this tab, scripts/bf-orbit.js),
     bf_return_to (the public page to return to after signing in, which
     app.html must still find), and bf_oauth_return (sessionStorage: which
     sign-in, youtube or tiktok, is coming back to the Social page in this
     tab, cleared when that return is handled), and bf_store_return
     (sessionStorage: which store's page, etsy, amazon or shopify, the Store page is
     coming back from in this tab, removed when that return is read), and bf_open (sessionStorage:
      this app open's loading screen has played, scripts/bf-opening.js; no data;
      POL 2026-12-25). The backend's scripts/checkOfflineMode.js
     fails on any storage key in the frontend that is on neither list.

     A page that must not run the session guard (settings.html, app.html,
     your-data.html signed out) loads this file with data-clear-only: it gets
     clearDevice and nothing else. */
  var PER_USER_LOCAL = [
    "bf_token", "bf_refresh", "bf_user",
    "bf_offline_copy",
    "bizforce_ai_mailbox", "bf_agent_memories",
    "bf_oracle_name", "bf_oracle_date",
    "bf_main_boxes",
    "bf_hq_view", "bf_hq_orbit",
    "bf_agents_view",
    "mcTargetGoalConversions",
    "bf_theme",
    "bf_music",
    "bf_recent_searches",   // NAMED (Nov 25 2026, H1): the member's recent searches on Home (scripts/bf-home-tabs.js), cleared at sign-out
    "bf_au_hint_seen",   // NAMED (Dec 11 2026, AU): "Tap a number to see who" was shown (scripts/bf-feed.js); the server keeps it too. BEFORE none
    // PIFX 2026-12-21: which new posts' rings this member has seen (scripts/bf-avatar.js), and the device copy of their Gift sounds
    // setting (scripts/bf-bag.js; the server keeps it, member_support.gift_sounds). Both are the member's, so sign-out clears them. BEFORE: not listed
    "bf_av_seen", "bf_gift_sounds",
    "bf_header_photo"   // POL 2026-12-25: the account button's photo (scripts/bf-header-photo.js), the member's. BEFORE: not listed
  ];
  var PER_USER_SESSION_PREFIXES = ["bf_tmx_insight:", "bf_tmx_trail", "bf_music_live", "bf_card_pick"];
  var OFFLINE_DB = "bf-offline";

  function clearDevice() {
    PER_USER_LOCAL.forEach(function (key) {
      try { localStorage.removeItem(key); } catch (e) { /* storage unavailable */ }
    });
    try {
      for (var i = sessionStorage.length - 1; i >= 0; i--) {
        var key = sessionStorage.key(i);
        if (key && PER_USER_SESSION_PREFIXES.some(function (p) { return key.indexOf(p) === 0; })) sessionStorage.removeItem(key);
      }
    } catch (e) { /* storage unavailable */ }
    try { if (window.indexedDB) window.indexedDB.deleteDatabase(OFFLINE_DB); } catch (e) { /* nothing to delete */ }
  }

  window.BFSession = {
    clearDevice: clearDevice,
    PER_USER_LOCAL: PER_USER_LOCAL.slice(),
    PER_USER_SESSION_PREFIXES: PER_USER_SESSION_PREFIXES.slice()
  };
  var thisScript = typeof document !== "undefined" ? document.currentScript : null;
  /* settings.html runs no session guard (data-clear-only) but is a signed-in
     page all the same: its tag's data-music asks for the music player, and the
     mist's boombox with it, whenever a member is signed in. */
  if (thisScript && thisScript.hasAttribute && thisScript.hasAttribute("data-music") && read(TOKEN_KEY)) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadMusicPlayer);
    else loadMusicPlayer();
  }
  if (thisScript && thisScript.hasAttribute && thisScript.hasAttribute("data-clear-only")) return;

  /* Last-resort default only. The live value is read from window.API_URL at
     call time instead, because this script runs in <head> and every page
     declares `var API_URL = "..."` in a later script — so the constant does not
     exist yet at load, but always does by the time a fetch happens. */
  var API_ORIGIN_FALLBACK = "https://dynamic-prosperity-production-5382.up.railway.app";

  /* Routes that ISSUE credentials. A 401 from one of these means "those
     credentials were wrong", not "your session ended", and acting on it would
     be a loop.

     /api/auth/refresh IS ON THIS LIST AND MUST STAY ON IT. A 401 from the
     refresh route means the refresh token is dead — it is the one answer that
     definitively ends the session — and treating it as "try refreshing" would
     recurse forever, each failure triggering another attempt. The refresh call
     below also goes out through nativeFetch rather than the wrapper, so the
     loop is closed twice over: even if this list were edited, the refresh
     request would never reach the interceptor. */
  var EXEMPT_PATHS = [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/refresh",
    "/api/auth/password-reset",
    "/api/auth/verify-email"
  ];

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ }
  }

  /* ── 1. The presence guard, unchanged in behaviour ──────────────────────
     Same test and same effect as the snippet this replaces. It stays a
     presence test on purpose: decoding the JWT here to check `exp` would move
     an authority decision into the client, and the client's clock is not
     evidence. The server answers; this listens. */
  if (!read(TOKEN_KEY)) {
    /* A shared campaign's donate link (campaigns.html?campaign=<share id>),
       opened signed out, is the page to come back to after sign-in: app.html's
       signInReturnTo reads bf_return_to once and accepts only this site. */
    if (window.location.pathname === "/campaigns.html" && /^\?campaign=[a-z2-7]{16}$/.test(window.location.search)) {
      write("bf_return_to", window.location.pathname + window.location.search);
    }
    /* NAMED (Nov 19 2026, P2-1): Home and the Inbox, opened signed out, are the pages to come back to after sign-in
       (an Inbox link carries only its tab or the member id of a conversation; app.html accepts nothing else). */
    if ((window.location.pathname === "/home.html" && !window.location.search) ||
        (window.location.pathname === "/inbox.html" && /^(\?(tab=(messages|approvals|notifications)|with=[0-9a-f-]{36}))?$/.test(window.location.search))) {
      write("bf_return_to", window.location.pathname + window.location.search);
    }
    window.location.replace(LOGIN_PAGE);
    return;
  }

  /* THE MUSIC PLAYER rides on every signed-in page this guard protects: the
     dashboard's console, the pop-out window, and a mini-bar everywhere else.
     A page that already loads scripts/bf-music.js itself is left alone. */
  function loadMusicPlayer() {
    loadTabBar();
    loadAccess();
    loadCoinSound();   // NAMED (Dec 10 2026, CT)
    if (window.BFMusic || document.querySelector("script[src$='/scripts/bf-music.js']")) return;
    var tag = document.createElement("script");
    tag.src = "/scripts/bf-music.js";
    tag.defer = true;
    (document.body || document.head || document.documentElement).appendChild(tag);
  }
  /* NAMED (Nov 19 2026, P2-1): THE PHONE APP'S BOTTOM BAR rides with the music player on every signed-in page this guard
     protects (and on settings.html, through data-music): scripts/bf-tabbar.js decides where it shows (phone only, never on
     the sign-in, legal, public or Oracle pages) and holds the Create sheet. A page that loads it itself is left alone. */
  function loadTabBar() {
    if (window.BFTabbar || document.querySelector("script[src$='/scripts/bf-tabbar.js']")) return;
    var tag = document.createElement("script");
    tag.src = "/scripts/bf-tabbar.js";
    tag.defer = true;
    (document.body || document.head || document.documentElement).appendChild(tag);
  }
  /* NAMED (Nov 20 2026, P3-1): FREE ACCOUNTS. scripts/bf-access.js rides with the bottom bar on every signed-in page this guard
     protects: the members panel on a member-only page for a free account (and on the bar's HQ tab), and the banner with
     "Resend email" while the email is not confirmed. A page that loads it itself is left alone. */
  function loadAccess() {
    if (window.bfAccess || document.querySelector("script[src$='/scripts/bf-access.js']")) return;
    var tag = document.createElement("script");
    tag.src = "/scripts/bf-access.js";
    tag.defer = true;
    (document.body || document.head || document.documentElement).appendChild(tag);
  }
  /* NAMED (Dec 10 2026, CT): THE BFC SOUNDS. scripts/bf-coin-sound.js rides with the bottom bar on every signed-in page this guard
     protects: the first-tap audio unlock, the Live coin effect's sounds, and the sparkle when the member receives BFC. A page that
     loads it itself is left alone. BEFORE: none. */
  function loadCoinSound() {
    if (window.BFCoinSound || document.querySelector("script[src$='/scripts/bf-coin-sound.js']")) return;
    var tag = document.createElement("script");
    tag.src = "/scripts/bf-coin-sound.js";
    tag.defer = true;
    (document.body || document.head || document.documentElement).appendChild(tag);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadMusicPlayer);
    else loadMusicPlayer();
  }

  var nativeFetch = window.fetch;
  if (typeof nativeFetch !== "function") return;

  var redirecting = false;

  function apiOrigin() {
    var configured = (typeof window.API_URL === "string" && window.API_URL) || API_ORIGIN_FALLBACK;
    try { return new URL(configured, window.location.href).origin; } catch (e) { return null; }
  }

  /* fetch accepts a string, a URL, or a Request. All three are resolved against
     the current document so a relative path is comparable to an absolute one,
     and anything unparseable yields null — which the checks below read as "not
     the API", the safe direction: an unrecognised call can never sign anyone
     out. */
  function urlOf(input) {
    try {
      if (typeof input === "string") return new URL(input, window.location.href);
      if (input instanceof URL) return input;
      if (input && typeof input.url === "string") return new URL(input.url, window.location.href);
    } catch (e) { /* fall through */ }
    return null;
  }

  function isApiCall(u) {
    var origin = apiOrigin();
    return !!u && !!origin && u.origin === origin;
  }

  function isExempt(u) {
    if (!u) return true;
    for (var i = 0; i < EXEMPT_PATHS.length; i++) {
      if (u.pathname.indexOf(EXEMPT_PATHS[i]) === 0) return true;
    }
    return false;
  }

  function endSession() {
    if (redirecting) return;
    redirecting = true;

    /* The token, and the refresh token with it: a live credential that can
       mint access tokens without a password, so leaving it behind after the
       session has ended would be leaving the front door key under the mat.
       And every other per-member key, cache and copy (section 0). */
    clearDevice();

    /* THE REASON TRAVELS IN THE URL, and app.html reads it. A redirect that
       drops the reason lands the user on a login form having been thrown out
       of a page they were using, which reads as the app logging them out at
       random. In the query string rather than sessionStorage so it survives
       regardless of storage being writable — the same condition that may have
       made the session unreadable in the first place. */
    window.location.replace(LOGIN_PAGE + "?session=expired");
  }

  /* ── 2. Renewal ─────────────────────────────────────────────────────────

     ONE ATTEMPT AT A TIME, SHARED BY EVERY CALLER. A page that fires five
     requests on load will get five 401s within milliseconds of each other. If
     each started its own refresh, the first would rotate the token and the
     other four would present a refresh token that had just been revoked —
     which the backend reads as REUSE, not as a race, and answers by revoking
     every session the user has. Five parallel refreshes would not merely be
     wasteful; they would log the user out of everything and look exactly like
     a stolen credential in the server logs.

     So the in-flight promise is held here and every caller awaits the same
     one. It is cleared when it settles, so a later 401 can start a fresh
     attempt — the sharing window is precisely the time one is running. */
  var refreshInFlight = null;

  function performRefresh() {
    var refreshToken = read(REFRESH_KEY);
    if (!refreshToken) return Promise.resolve(false);

    var origin = apiOrigin();
    if (!origin) return Promise.resolve(false);

    /* nativeFetch, not window.fetch: this request must never pass through the
       interceptor below. See the note on EXEMPT_PATHS. */
    return nativeFetch(origin + "/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken })
    }).then(function (response) {
      if (!response || !response.ok) return false;

      return response.json().then(function (data) {
        if (!data || !data.token || !data.refresh_token) return false;

        /* BOTH are replaced. The backend rotates on every use, so the refresh
           token just spent is already revoked server-side — keeping it would
           guarantee that the next renewal is read as reuse. */
        write(TOKEN_KEY, data.token);
        write(REFRESH_KEY, data.refresh_token);
        if (data.profile) write(USER_KEY, JSON.stringify(data.profile));
        return true;
      }, function () { return false; });
    }, function () { return false; });
  }

  function refreshSession() {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = performRefresh().then(function (ok) {
      refreshInFlight = null;
      return ok;
    }, function () {
      refreshInFlight = null;
      return false;
    });

    return refreshInFlight;
  }

  /* The retry has to carry the NEW access token. The caller built its headers
     before the refresh happened, so replaying the request untouched would send
     the same expired token straight back and earn the same 401 — the renewal
     would work and the retry would still fail. Only an existing Authorization
     header is rewritten; a request that was not authenticated by header is
     left exactly as it was. */
  function retryArgs(input, init) {
    var token = read(TOKEN_KEY);
    if (!token) return [input, init];

    var headers = (init && init.headers) || null;

    if (headers && typeof headers.get === "function" && typeof headers.set === "function") {
      var cloned = new Headers(headers);
      if (cloned.has("Authorization")) cloned.set("Authorization", "Bearer " + token);
      return [input, Object.assign({}, init, { headers: cloned })];
    }

    if (headers && typeof headers === "object") {
      var rebuilt = {};
      for (var name in headers) {
        if (!Object.prototype.hasOwnProperty.call(headers, name)) continue;
        rebuilt[name] = (name.toLowerCase() === "authorization")
          ? ("Bearer " + token)
          : headers[name];
      }
      return [input, Object.assign({}, init, { headers: rebuilt })];
    }

    /* A Request object carries its own headers and its own body. Rebuilding it
       is only safe while the body has not been read; every call in this app
       passes a URL string plus an init object, so this branch exists for
       completeness rather than for a caller that exists today. */
    if (input && typeof input.url === "string" && typeof Request === "function") {
      try {
        var reqHeaders = new Headers(input.headers);
        if (reqHeaders.has("Authorization")) {
          reqHeaders.set("Authorization", "Bearer " + token);
          return [new Request(input, { headers: reqHeaders }), init];
        }
      } catch (e) { /* fall through and replay as-is */ }
    }

    return [input, init];
  }

  /* ── 3. The interceptor ────────────────────────────────────────────────── */
  window.fetch = function (input, init) {
    var target = urlOf(input);
    var self = this;

    if (!isApiCall(target) || isExempt(target)) {
      return nativeFetch.apply(self, arguments);
    }

    /* Captured before the request goes out so a 401 can tell the difference
       between "my token expired" and "my token was already replaced while I
       was in flight" — see below. */
    var tokenAtSend = read(TOKEN_KEY);

    return nativeFetch.apply(self, arguments).then(function (response) {
      if (!response || response.status !== 401) return response;

      /* NO REFRESH TOKEN, NO ATTEMPT. This is the state of everyone who signed
         in before refresh tokens existed: they hold a bf_token and nothing
         else. There is nothing to exchange, so they go straight to the login
         page with the reason, which is exactly what this file did before
         renewal was possible. */
      if (!read(REFRESH_KEY)) {
        endSession();
        return response;
      }

      /* If the stored token changed while this request was in flight, another
         caller already renewed. Retry on the new token rather than spending a
         second rotation to reach the same place. */
      var renewal = (read(TOKEN_KEY) !== tokenAtSend)
        ? Promise.resolve(true)
        : refreshSession();

      return renewal.then(function (renewed) {
        if (!renewed) {
          endSession();
          return response;
        }

        /* REPLAYING THE REQUEST WORKS BECAUSE THE BODIES HERE ARE STRINGS —
           JSON.stringify output, or FormData, both of which can be sent twice.
           A streamed body could not: a ReadableStream is consumed by the first
           send and the second would fail or silently transmit nothing. If a
           streaming upload is ever introduced, THIS is the line that breaks,
           and it will break as a request that succeeds with an empty body
           rather than as an error. */
        var args = retryArgs(input, init);

        return nativeFetch.apply(self, args).then(function (retried) {
          /* ONCE, NEVER TWICE. A 401 on the retry means the brand-new access
             token was rejected too, so the problem is not staleness and
             another refresh would not fix it — it would just spend rotations
             against a server that has already said no. */
          if (retried && retried.status === 401) {
            endSession();
          }
          return retried;
        });
      });
    });
  };
})();
