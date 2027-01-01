/* BizForce service worker — the app shell, and push notifications.

   WHAT IT KEEPS. The app's own static files: the app pages in OFFLINE_PAGES
   and the stylesheet, scripts, icons and manifest in STATIC_FILES. Both are
   explicit lists; nothing else is ever put in the cache. That is what lets a
   page open with no connection. The member's data is not here: it is the
   opt-in saved copy in IndexedDB, kept by scripts/bf-offline.js.

   WHAT IT NEVER KEEPS. Anything under /api, any other origin (the API itself
   is on Railway), any request that is not a GET, and the sign-in and billing
   pages (NEVER_PAGES). Those are not handled at all: the browser fetches
   them exactly as it would with no worker. app.html is the login page and
   the page every ended session lands on, so it is never claimed.

   NETWORK FIRST, WITH A FALLBACK THAT ALWAYS ANSWERS. Online, every page
   and file comes from the network and the cached copy is refreshed. Only
   when the network fails is the cache read. A request this worker takes on
   always gets a Response: the cached file, or for a page, a short page
   saying it needs a connection. (The worker this replaces once claimed
   requests with a bare fetch and no fallback, and a failed navigation
   became an uncaught error; a claimed request here cannot end that way.)

   VERSIONED BY COMMIT. BUILD is replaced with the commit being deployed by
   the build command in netlify.toml, so each deploy is a new worker with a
   new cache, and activating it deletes every older bf-shell cache.

   NOTHING IS QUEUED. There is no sync or background-fetch handler: the
   worker never stores a request to send later. */

var BUILD = "__BF_BUILD__";
/* NAMED (Nov 19 2026, PH1): the shell's own version, bumped when the phone layout changed (css/bf-phone.css on every
   page, the orbit, the top bar). BEFORE the cache was "bf-shell-" + BUILD alone; AFTER it also carries SHELL_REV, so
   even a build whose commit placeholder is left as "local" starts a new cache, and activate deletes the older one. */
/* NAMED (Nov 19 2026, HQ1): BEFORE "ph1"; AFTER "hq1" (the phone card views, the orbit toggle, the Oracle set, the boombox autoplay fix). */
/* NAMED (Nov 19 2026, P2-1): BEFORE "hq1"; AFTER "p21" (the bottom bar, Home, the Inbox). */
/* NAMED (Nov 20 2026, P2-2): BEFORE "p21"; AFTER "p22" (the report, block and mute menu, Moderation, Copyright notices). */
/* NAMED (Nov 20 2026, P2-3): BEFORE "p22"; AFTER "p23" (posts, the Following feed, Talk, follows, the composer). */
/* NAMED (Nov 20 2026, FX1): BEFORE "p23"; AFTER "fx1" (Home's feed and the Profile as the approved design pictures). */
/* NAMED (Nov 20 2026, P3-1): BEFORE "fx1"; AFTER "p31" (free accounts: the members panel, the verification banner, landing by tier). */
/* NAMED (Nov 21 2026, P3-2): BEFORE "p31". AFTER "p32": the Verified badge (bf-verified.js), and the members panel on media and business ID. */
/* NAMED (Nov 21 2026, FX2): BEFORE "p32". AFTER "fx2": the feed's Tip and product strip, the Profile's banner, the Agent Directory's views (bf-agents-views.js) and the Oracle's Sun. */
// NAMED (Nov 21 2026, P3-1B): BEFORE "fx2". AFTER "p31b": the free-account rules (bf-access.js Buy sheet and members intercepts, the Create sheet's Members tags, the composer's photo rule and Show in Google, Talk's members box).
// NAMED (Nov 21 2026, P3-1C): BEFORE "p31b". AFTER "p31c": the wallet says members start with 1,000 BizCash and shows the two new ledger reasons in words.
// NAMED (Nov 22 2026, FX3): BEFORE "p31c". AFTER "fx3": the abyss sun and bf-abyss.js, Termaximus on the phone (the mist, the Guide tab, the chat; the book button gone), the agent cards' colours and icons.
// NAMED (Nov 22 2026, FX3B): BEFORE "fx3". AFTER "fx3b": the first portal drawn before the settle, the moon not redrawn while its photo fails, the five unused agent icon rules removed.
// NAMED (Nov 23 2026, P3-3): BEFORE "fx3b". AFTER "p33": Share, Offer or Need in the composer, the Need post and I can help in the feed, the Market's category filter.
var SHELL_REV = "snd1";   // MUSIC 2026-12-31: music and sounds: sound.html and bf-sounds.js, the feed, New video, the Live, Upload Track's two boxes, Back, the Chinese line. BEFORE: "ft2". FT2 2026-12-31: one support bag on a Live (bf-live-bag.js, bf-live.js), the lit guest layout is the one everyone sees (bf-live.js), "Recaudar apoyo en BizCash" (i18n), room beside the Guide's tab for the Executive Agent page's footer (bf-phone.css). BEFORE: "ft1". FT 2026-12-30: the rings at the approved speeds (bf-avatar.js), room beside the Guide's tab on HQ and in the Digital Cards editor (bf-phone.css, termaximus-guide.js), the Live's answers translated, "apoyo", one Arabic Chiron (i18n). BEFORE: "fix2". FIX2 2026-12-29: the owner's eight items (bf-theme.js, bf-phone.css, bf-boombox.js, bf-back.js, termaximus-presence.js, bf-live.js, digital-cards.html, bf-feed.js, bf-bag.js). BEFORE: "fix1". FIX1 2026-12-28: the device faults put right and the owner's four requests (scripts/bf-back.js is new; bf-feed.js, bf-live.js, bf-live-bag.js, bf-profile-shell.js, bf-tabbar.js, bf-theme.js, dashboard.html, the notes on six pages). BEFORE: "bg2". BAGF 2026-12-28: the support bag on a Live reacts only to confirmed USD (scripts/bf-live.js, bf-live-bag.js, bf-bag.js), its last lines in the four languages. BEFORE: "bg1". BAG 2026-12-28: the support bag on a Live, real USD only and in front (scripts/bf-bag.js, bf-live-bag.js, bf-live.js, gifts.html). BEFORE: "gf1". GIFT 2026-12-28: Live gifts (scripts/bf-live-gifts.js, its stylesheet and pictures, gifts.html). BEFORE: "lf1". LANGF 2026-12-27: the last of the app's own words in the four languages (scripts/i18n.js, proposals.html, bizdoc.html, the dictionaries). BEFORE: "la1". LANG 2026-12-26: the app in English, Spanish, Arabic or Chinese (scripts/i18n.js on every page but lessons, privacy and terms, css/bf-rtl.css, the dictionaries in /i18n/, App language in Settings) and the loading screen's font. BEFORE: "sl1". SL 2026-12-26: Signal Lift: the gear and Reach on your own posts (scripts/bf-feed.js) and its section in Settings (settings.html, scripts/bf-signal-lift.js). BEFORE: "pol1". POL 2026-12-25: the loading screen (scripts/bf-opening.js), the header photo (scripts/bf-header-photo.js), the theme on the Guide tab and the Termaximus switch, the profile's Side look, the help card on agent pages. BEFORE: "snh1". SNH 2026-12-25: Never harm (scripts/bf-help.js, safety-log.html), Stories (scripts/bf-stories.js), the USD gift confirm on Live and member photo shapes in nine more places. BEFORE: "se1".   // SE 2026-12-24: Stage E: talk to navigate and voice on the Oracle page (oracle.html) and in the Guide (scripts/termaximus-presence.js), scripts/bf-navigate.js and scripts/bf-voice.js (precached below), the trust page (trust.html, precached below) and its Trust link in the footer (scripts/bf-legal-footer.js), the Market box's searches counted (marketplace.html), the referral line on the wallet only when available (wallet.html, scripts/termaximus-guide.js). BEFORE "sd1" | SD 2026-12-24: Stage D, the moat: the BUYERS INSIDE BIZFORCE card and the first-win chip on the welcome screen only (oracle.html); Across BizForce this week and Invite and earn (lessons.html); Lead Radar opening on ?source= (agents/lead-radar.html); the invite code kept at sign-up (app.html). BEFORE "fw1" | FW 2026-12-23: the first win in 10 minutes, the first-visit flow on the Oracle page (oracle.html). BEFORE "sc1" | SC 2026-12-23: one short line under an Oracle answer the quicker model gave while the deeper one failed (oracle.html). BEFORE "cmd1" | CMD 2026-12-22: Termaximus's orders this week above What your council learned, and the Edit order sheet (lessons.html). BEFORE "act1" | ACT 2026-12-22: the ACTIVATE BIZFORCE card above Business Profile and the Freedom card removed (dashboard.html); one segment row, Settings's Council active, Morning brief, Alerts and Phone notifications, Update progress, the Activate screen removed (lessons.html). BEFORE "sb1" | SB 2026-12-21: Stage B, the Operator: the Oracle's READ chips, NEXT BEST MOVE, TERMAXIMUS PROPOSES, MORNING BRIEF and ALERT cards (oracle.html), HQ's Freedom, Connections and Activate (lessons.html), the dashboard's Freedom card, and a tapped notification opening its own page. BEFORE "sa1" | SA 2026-12-21: Stage A, the Mind of Termaximus: the Oracle's rating row, MONEY NOW card and What I know tab (oracle.html), the new HQ Lessons page (lessons.html, precached below) and its dashboard card. BEFORE "id3" | PIFX 2026-12-21: the ID card's details, photo, signature and scan to connect; the support box and the donation bag; the Live top bar and bag; photo shapes and rings; the design panel; the footer. BEFORE "id2" | NAMED (Dec 20 2026, PIDB): BEFORE "id1". AFTER "id2": the BizForce ID card and its customizer (the ghost cut-out, the 24 signature fonts, drawn and uploaded signatures, signature protection, the Astrology label; bizforce-id.html, scripts/bf-bizforce-id.js, scripts/bf-signature.js, scripts/bf-ghost.js, css/bf-signature-fonts.css). BEFORE: "id1". PID 2026-12-20: the profile page (the Edit profile sheet, the BizForce ID chip), its phone header (scripts/bf-profile-shell.js) and Live (Share your Live above Tools on a phone, scripts/bf-live.js) changed. BEFORE: TM's revision. TM 2026-12-20: the Oracle and the floating Termaximus send page context (oracle.html, scripts/termaximus-presence.js). BEFORE: TF's revision. TF 2026-12-20: the floating Termaximus sends the time zone (scripts/termaximus-presence.js). BEFORE: "mc1". NAMED (Dec 19 2026, MC): BEFORE "lx1"; AFTER "mc1" (My Chart: Chiron, the living sigil and the Cosmic Calendar; mychart.html, oracle.html). NAMED (Dec 19 2026, LX): Share your Live, the Full camera zoom, 4,000-character descriptions, the Live title and cover (bf-live.js, bf-composer.js, bf-feed.js, bf-post-page.js, inbox.html). BEFORE "om1". NAMED (Dec 18 2026, OM): the Celestial panel moon-phase tracker draws the abyss moon's realistic moon (oracle.html). BEFORE "or1". NAMED (Dec 17 2026, OB): the Oracle on a phone (the star beside the moon opens Your Oracle Profile, the moon opens the Celestial sheet, both as bottom sheets; the page opens at the top) and the desktop profile panel solid (oracle.html). BEFORE "lt1". NAMED (Dec 17 2026, LT): Like and Save, the instant tap and the Light Thread (scripts/bf-pop.js, precached below). BEFORE "ld". NAMED (Dec 16 2026, LDV): desktop Live (bf-live.js: the desktop player, chat panel, 8 guest layouts, framing; a desktop host sends 1280 x 720). BEFORE "f5". FX5: the live guest boxes clear the card in the last SE case and clear the comments on narrow screens (bf-live.js). BEFORE "f4". FX4: the live guest boxes keep clear of the pinned card and the 1-guest Grid is sized to the real screen (bf-live.js). BEFORE "f3". FX3: the live guest Grid sized around a pinned product card (bf-live.js). BEFORE "f2". FX2: the live guest Grid sized to the real screen (bf-live.js: SE and mini; tags on top at 140 px). BEFORE "mg". MGC: Live guests (bf-live.js: the Guests pill and sheet, Request to join, Boxes and Grid, the guest's controls) and Talk's 44 px photo tap beside GIF (bf-feed.js). BEFORE "fx". FXB: FX's fixes (44 px tap areas in the comments sheet, storefront Support on slow loads). BEFORE "rv". RV: reviews from buyers (scripts/bf-reviews.js on the listing, the storefront, the profile and the orders). BEFORE "ms". MS: messages and comments (the starry black glass on both thread views, photos and GIFs and likes in Talk, bf-feed.js). BEFORE "lg". LG: Live gifts (the Gifts button and the pinned card in bf-live.js; bf-gifts.js and /assets/gifts/ are never precached). BEFORE "au". AU: Who engaged, Your audience, the agent reach-out (bf-feed.js changed). BEFORE "gl". GL: the glass finish on the pressed Like and Save, real stars in Save. BEFORE "tp". TP: BEFORE "scm" (Tip BFC: the own-post wallet sheet, the Tip sheet, the shared cosmic sheet; the own-post note removed). SCM-2: BEFORE "pb" (save counts on posts and Market listings, the Market listing rail as PB's buttons). PB: BEFORE "ct" (the fuller post buttons: maroon Like with the Sunburst, cosmic Save, white Share with its swoosh, the 40 px coin). CT: BEFORE "bzc2" (the coin tip effect on Live with its sounds, the BFC-received sparkle, Tip BFC with its count on your own posts). BZC2: BEFORE "bzc" (the approved coin also on the profile's Wallet button, the dashboard's BFC Wallet card and big in the wallet's balance card). BZC: BEFORE "lc" (the BizCash coin is the owner's approved image, images/bizcash/) (LC: BEFORE "lt" (Home's Live button with the word LIVE, the host's LIVE pill, the host's chat) (LT: BEFORE "mgb" (the host's Tools button for Photo, Layout and Product, the host's camera zoom in Split and Corner) (MG-B: BEFORE "mga" (Live photos any size anywhere, the camera layouts Full, Corner and Split, the pinned product with Buy over the live, the slow connection note, the portrait stream never stretched) (MG-A: BEFORE "fl1" (live comments, Tip BFC and Share on the Live viewer screen, the comment menus, the tip sheet, the Live font back to the app's own, the Your Data lines) (FL1: BEFORE "cf1" (For You on Home, BizForce Live, the Moderation Live tab) (CF1: BEFORE "cb8" (the Create sheet fixes: the Product title words, the Offer category row, Tip BizCash, the profile grid tags, Edit post's Category, Where and When, Ask an agent to HQ's AI Agent Tasks, no copyright notice on your own post) (CB8: BEFORE "cb7" (the clip's sound kept: the camera's AAC copied as it is, a soundless result refused, the sound read from the clip's own boxes) (CB7: BEFORE "cb6" (the iPhone clip fix: the attached work video, the watchdog and its ways, the Start tap, H.264 .mov as is, 24 fps on the second pass, a link cancels the clip, "Preparing your video", the link badge in BizForce colours, &vlog=1) (CB6: BEFORE "cb4" (video posts: the Create sheet's Video, the composer's video mode and the clip shrinker, video in the feed) (CB4: BEFORE "cb3" (the Create sheet to the board, the composer's Offer making its listing in one step, the posted sheet) (CB3: BEFORE "cb2" (the order page's shipping, delivery, pickup and service steps, the refund sheet, the dispute form and answer, Moderation's Disputes tab) (CB2 and CB2B: BEFORE "cb1" (the listing page to the board, the Checkout sheet with ship-to or the pickup line, the order page, Stock and Local pickup in the listing forms, the bottom bar on a listing for members, the Market card Buy opening the listing) (CB1: BEFORE "fx4o4" (members' Buy sheet, message the seller from a listing, product and service toasts, own-site labels, Create fallback, the legal footer above the backdrop) (FX4O4: BEFORE "fx4o" (My Chart and the Oracle moon on iPhones: each moon under the header with the top safe area; My Chart moved up, no gap above the chart) (FX4O: BEFORE "fx4b4" (the Oracle's top section on phones; My Chart's order and its moon on phones) (FX4B4: BEFORE "fx4b" (FX4B: BEFORE "fx4s" (FX4S: BEFORE "fx4m" (FX4M: BEFORE "fx4a" (FX4A: BEFORE "h1b" (H1B: BEFORE "h1" (H1: BEFORE "g1" (HOTFIX-G1: BEFORE "lr4b"; LR-4B: BEFORE "lr4"; LR-4: BEFORE "lr3b"; LR-3B: BEFORE "lr3"; LR-3: BEFORE "lr2b"; LR-2B: BEFORE "lr2"; LR-2: BEFORE "lr1b"; LR-1B: BEFORE "lr1")))))))))))))))))))))
var CACHE = "bf-shell-" + BUILD + "-" + SHELL_REV;

var OFFLINE_PAGES = [
  "dashboard.html", "wallet.html", "your-data.html", "settings.html", "run.html", "agents-hub.html", "ai-agents.html",
  "ads-agent.html", "broker-agent.html", "community-agent.html", "email-agent.html", "etsy-agent.html", "executive-agent.html",
  "influencer-agent.html", "operations-agent.html", "publicist-agent.html", "rd-agent.html", "reputation-agent.html",
  "store-agent.html", "vertical-marketing-agent.html",
  "agents/analytics.html", "agents/content.html", "agents/sales.html", "agents/seo.html", "agents/social.html",
  "home.html", "inbox.html",   // NAMED (Nov 19 2026, P2-1): the phone app shell's Home and Inbox
  "moderation.html", "copyright.html",   // NAMED (Nov 20 2026, P2-2): the owner's Moderation and the copyright notice form
  "sound.html",   // MUSIC 2026-12-31: a sound's own page. BEFORE: no such page
  "compose.html",   // NAMED (Nov 20 2026, P2-3): the composer, full screen on a phone
  "lessons.html",   // SA 2026-12-21: the HQ Lessons page. BEFORE: the list ended at compose.html
  "safety-log.html",   // SNH 2026-12-25: the owner's Safety log. BEFORE: not listed
  "gifts.html",   // GIFT 2026-12-28: the host's Gifts page. BEFORE: not listed
  "trust.html"   // SE 2026-12-24: the trust page. BEFORE: the list ended at lessons.html
];
var STATIC_FILES = [
  "/css/bizforce-ui.css",
  "/css/bf-phone.css",   // NAMED (Nov 19 2026, PH1): the phone layout, linked by every page
  "/scripts/i18n.js", "/css/bf-rtl.css",   // LANG 2026-12-26: the app's languages and the Arabic layout; a dictionary is kept when a page first reads it (classify below). BEFORE: not listed
  "/scripts/bf-session.js", "/scripts/bf-offline.js", "/scripts/bf-paywall.js", "/scripts/bf-bfc-notice.js",
  "/scripts/bf-identity.js", "/scripts/bf-agent-order.js", "/scripts/bf-orbit.js", "/scripts/agent-profile.js",
  "/scripts/bf-oracle-moon.js", "/scripts/bf-hq-views.js",   // NAMED (Nov 19 2026, HQ1): the dashboard loads both
  "/scripts/termaximus-guide.js", "/scripts/termaximus-presence.js", "/scripts/email-sequences.js", "/scripts/social-publish.js",
  /* NAMED (Nov 11 2026, polish): every same-origin script an offline page loads. Before, 26 of them were missing (the tab
     folders' bf-tabs.js among them), so a page opened offline had no tabs, no theme and no footer script. The cache's
     version needs no hand bump: BUILD below is the deploying commit (netlify.toml), so this deploy is a new cache. */
  "/scripts/agent-descriptions.js", "/scripts/bf-boombox.js", "/scripts/bf-command-center.js", "/scripts/bf-cycles.js",
  "/scripts/bf-exec-deck.js", "/scripts/bf-hq.js", "/scripts/bf-legal-footer.js", "/scripts/bf-music.js", "/scripts/bf-network.js",
  "/scripts/bf-support.js", "/scripts/bf-tabs.js", "/scripts/bf-theme-studio.js", "/scripts/bf-theme.js", "/scripts/bf-triggers.js",
  "/scripts/bf-why.js", "/scripts/bluesky-connect.js", "/scripts/bluesky-mentions.js", "/scripts/facebook.js", "/scripts/instagram.js",
  "/scripts/mastodon-connect.js", "/scripts/media-picker.js", "/scripts/oauth-return.js", "/scripts/store-changes.js",
  "/scripts/store-connect.js", "/scripts/tiktok.js", "/scripts/youtube.js",
  // NAMED (Nov 18 2026, LOGO1): the brand marks. NAMED (Nov 19 2026, LOGO2): now only the Layered Stack, loaded by
  // dashboard.html for its top bar.
  "/scripts/bf-marks.js",
  // NAMED (Nov 19 2026, P2-1): the bottom bar (bf-session.js loads it), the profile header and Settings, Local.
  "/scripts/bf-tabbar.js", "/scripts/bf-profile-shell.js", "/scripts/bf-local-settings.js",
  "/scripts/bf-signal-lift.js",   // SL 2026-12-26: Settings loads it. BEFORE not listed
  "/scripts/bf-safety.js",   // NAMED (Nov 20 2026, P2-2): the report, block and mute menu (the Inbox, Settings and Executive HQ load it)
  "/scripts/bf-pop.js",   // NAMED (Dec 17 2026, LT): Like and Save's tap and Light Thread, loaded before bf-feed.js. BEFORE not listed
  "/scripts/bf-sounds.js",   // MUSIC 2026-12-31: a post's sound, Add sound, the sound's page and a Live's music. BEFORE: no such file
  "/scripts/bf-feed.js", "/scripts/bf-composer.js",   // NAMED (Nov 20 2026, P2-3): posts on Home and the profile, and the composer
  "/scripts/bf-reviews.js",   // NAMED (Dec 13 2026, RV): reviews (the listing, the storefront, the profile, My Purchases and the order page load it). BEFORE none
  "/scripts/bf-video-shrink.js",   // NAMED (Nov 30 2026, CB6): the composer's clip shrinker (bf-composer.js loads it in video mode)
  "/scripts/bf-home-tabs.js",   // NAMED (Nov 25 2026, H1): Home's Local, Market and Search
  "/scripts/bf-live.js",   // NAMED (Dec 4 2026, FL1): BizForce Live (Home loads it; behind the server's switch)
  "/scripts/bf-live-gifts.js", "/css/bf-live-gifts.css",   // GIFT 2026-12-28: gifts.html loads both (a Live screen too). Its pictures are kept when first read (classify below), so no other page loads them. BEFORE: not listed
  "/scripts/bf-access.js",   // NAMED (Nov 20 2026, P3-1): the members panel and the verification banner (bf-session.js loads it)
  "/scripts/bf-back.js",   // FIX1 2026-12-28: Back closes the open sheet (bf-theme.js loads it on every page). BEFORE: not listed
  "/scripts/bf-opening.js", "/scripts/bf-header-photo.js",   // POL 2026-12-25: the loading screen and the account button's photo. BEFORE: not listed
  "/scripts/bf-help.js", "/scripts/bf-stories.js",   // SNH 2026-12-25: the help and pause cards; Stories (profile.html loads it). BEFORE: not listed
  "/scripts/bf-navigate.js", "/scripts/bf-voice.js",   // SE 2026-12-24: talk to navigate and voice (oracle.html loads both; the Guide on its first open). BEFORE not listed
  // PID 2026-12-20: the Edit profile sheet, the cropper, the BizForce ID card with its QR library, and the ID check (the profile
  // and My BizForce ID load them). BEFORE: not listed
  "/scripts/bf-profile-sheet.js", "/scripts/bf-crop.js", "/scripts/bf-bizforce-id.js", "/scripts/bf-id-verify.js", "/scripts/vendor/qrcode-1.4.4.min.js",
  // PIDB 2026-12-20: the signature switch, pad and upload, and the signature fonts' small stylesheet (My BizForce ID loads them).
  // The fonts themselves, the ghost script, MediaPipe (its WASM and model, about 15 MB) and the tracer are NEVER precached:
  // they load only when used. BEFORE: not listed
  "/scripts/bf-signature.js", "/css/bf-signature-fonts.css",
  // PIFX 2026-12-21: the photo shapes and rings (profile, Home, Inbox load it) and the ID's scan to connect (bizforce-id.html, id.html).
  // The bag's script and pictures, the Live bag and the shapes file load only when used. BEFORE: not listed
  "/scripts/bf-avatar.js", "/scripts/bf-id-scan.js",
  "/scripts/bf-verified.js",   // NAMED (Nov 21 2026, P3-2): the Verified badge (Home, the profile and the storefront load it)
  "/scripts/bf-agents-views.js",   // NAMED (Nov 21 2026, FX2): the Agent Directory's phone views (ai-agents.html loads it)
  // NAMED (Nov 22 2026, FX3): BEFORE "/brand/sun-sdo-hmi-20261121.webp" (the Sun, removed). AFTER the abyss (the chat box's
  // starfield and the HQ orbit's abyss sun; the dashboard loads it, the Termaximus presence fetches it on the other pages)
  "/scripts/bf-abyss.js",
  "/scripts/bf-agent-marks.js",   // NAMED (Nov 22 2026, FX3): the agents' own colours and icons, one map (the dashboard and the Agent Directory load it)
  "/manifest.json", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-192.png", "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png", "/icons/favicon-32.png", "/icons/icon.svg",
  // NAMED (Dec 10 2026, BZC): the BizCash coin's images (the drawn coin was inside the precached scripts, so the image is precached too)
  "/images/bizcash/coin-20.png", "/images/bizcash/coin-22.png", "/images/bizcash/coin-30.png", "/images/bizcash/coin-40.png", "/images/bizcash/coin-80.png", "/images/bizcash/coin-120.png",   // NAMED (Dec 10 2026, PB): + coin-80 and coin-120 (the rail's 40 px coin at 2x and 3x)
  "/images/bizcash/coin-44.png", "/images/bizcash/coin-60.png", "/images/bizcash/coin-66.png", "/images/bizcash/coin-90.png",
  // NAMED (Dec 10 2026, BZC2): the new places' coin files (profile 32; dashboard 28; wallet 90, 100, 112, 128; each 1x, 2x, 3x)
  "/images/bizcash/coin-28.png", "/images/bizcash/coin-32.png", "/images/bizcash/coin-56.png", "/images/bizcash/coin-64.png", "/images/bizcash/coin-84.png", "/images/bizcash/coin-96.png", "/images/bizcash/coin-100.png", "/images/bizcash/coin-112.png", "/images/bizcash/coin-128.png", "/images/bizcash/coin-180.png", "/images/bizcash/coin-200.png", "/images/bizcash/coin-224.png", "/images/bizcash/coin-256.png", "/images/bizcash/coin-270.png", "/images/bizcash/coin-300.png", "/images/bizcash/coin-336.png", "/images/bizcash/coin-384.png",
  // NAMED (Dec 10 2026, CT): the coin tip effect (its coin 150 and burst coins 34, each 1x, 2x, 3x; 300 is above), the three BFC sounds and bf-coin-sound.js
  "/images/bizcash/coin-34.png", "/images/bizcash/coin-68.png", "/images/bizcash/coin-102.png", "/images/bizcash/coin-150.png", "/images/bizcash/coin-450.png",
  // NAMED (Dec 11 2026, TPB): the Tip BFC sheets' exact coins (72 the wallet sheet, 24 Send, 18 each tip row; each 1x, 2x, 3x)
  "/images/bizcash/coin-18.png", "/images/bizcash/coin-24.png", "/images/bizcash/coin-36.png", "/images/bizcash/coin-48.png", "/images/bizcash/coin-54.png", "/images/bizcash/coin-72.png", "/images/bizcash/coin-144.png", "/images/bizcash/coin-216.png",
  "/audio/bfc/bfc-sparkle.mp3", "/audio/bfc/bfc-warp.mp3", "/audio/bfc/bfc-bloom.mp3", "/scripts/bf-coin-sound.js"
];
var NEVER_PAGES = ["app.html", "billing.html", "reset-password.html", "verify-email.html"];

var NEEDS_CONNECTION = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\">" +
  "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\"><title>Offline — BizForce AI</title></head>" +
  "<body style=\"margin:0;background:#070b18;color:#e8e8ff;font:16px/1.6 system-ui,-apple-system,'Segoe UI',Arial,sans-serif\">" +
  "<main style=\"max-width:560px;margin:0 auto;padding:48px 20px\"><h1 style=\"font-size:1.5rem\">You're offline</h1>" +
  "<p>This page needs a connection: there is no copy of it on this device. Nothing has been sent or changed.</p>" +
  "<p>Reconnect, then reload. This page reloads by itself when the connection comes back.</p></main>" +
  "<script>window.addEventListener(\"online\", function () { location.reload(); });</script></body></html>";

// "/dashboard" and "/dashboard.html" are one page (Netlify serves both).
function pageName(pathname) {
  var p = pathname.replace(/^\/+/, "");
  if (p && !/\.[a-z0-9]+$/i.test(p)) p += ".html";
  return p;
}

/* "pass": not handled; the browser fetches it untouched.
   "page": an app page, network first, cached copy if offline.
   "static": an app file, the same.
   "online-page": any other page of this site, network only, with the
   needs-a-connection page if offline. Never cached. */
function classify(request) {
  if (request.method !== "GET") return "pass";
  var url;
  try { url = new URL(request.url); } catch (e) { return "pass"; }
  if (url.origin !== self.location.origin) return "pass";
  if (url.pathname === "/api" || url.pathname.indexOf("/api/") === 0) return "pass";
  var name = pageName(url.pathname);
  if (NEVER_PAGES.indexOf(name) !== -1) return "pass";
  if (request.mode === "navigate") return OFFLINE_PAGES.indexOf(name) !== -1 ? "page" : "online-page";
  if (STATIC_FILES.indexOf(url.pathname) !== -1) return "static";
  if (/^\/assets\/live-gifts\/[\w-]+\.webp$/.test(url.pathname)) return "static";   // GIFT 2026-12-28: the gifts' pictures, kept as a Live screen or the Gifts page reads them. BEFORE: "pass"
  if (/^\/i18n\/(es|ar|zh)\/[\w-]+\.json$/.test(url.pathname)) return "static";   // LANG 2026-12-26: a member's own dictionaries, kept as they are read, so nobody downloads the others. BEFORE: "pass"
  return "pass";
}

function keyFor(request, kind) {
  var url = new URL(request.url);
  return kind === "page" ? "/" + pageName(url.pathname) : url.pathname;
}

function needsConnection() {
  return new Response(NEEDS_CONNECTION, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function keep(cache, key, response) {
  if (!response || !response.ok || response.redirected || response.type !== "basic") return null;
  return cache.put(key, response);
}

self.addEventListener("install", function (event) {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    var all = OFFLINE_PAGES.map(function (p) { return "/" + p; }).concat(STATIC_FILES);
    /* A file that fails is skipped rather than failing the install: a worker
       that installs with most of the shell is better than none. */
    return Promise.all(all.map(function (key) {
      return fetch(key, { cache: "no-cache" }).then(function (r) { return keep(cache, key, r); }, function () { return null; });
    }));
  }));
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf("bf-shell-") === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (event) {
  var kind = classify(event.request);
  if (kind === "pass") return;
  if (kind === "online-page") {
    event.respondWith(fetch(event.request).catch(function () { return needsConnection(); }));
    return;
  }
  var key = keyFor(event.request, kind);
  event.respondWith(fetch(event.request).then(function (response) {
    var copy = response && response.ok ? response.clone() : null;
    if (copy) caches.open(CACHE).then(function (cache) { return keep(cache, key, copy); }).catch(function () {});
    return response;
  }, function () {
    return caches.open(CACHE).then(function (cache) { return cache.match(key); }).then(function (hit) {
      if (hit) return hit;
      return kind === "page" ? needsConnection() : Response.error();
    }, function () {
      return kind === "page" ? needsConnection() : Response.error();
    });
  }));
});

self.addEventListener("push", function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }

  var title = data.title || "BizForce";
  var body = data.body || "";
  /* SB 2026-12-21: the page the notification opens (the brief or the fix): this site's own paths only. BEFORE: no url kept. */
  var url = (typeof data.url === "string" && /^\/(?!\/)/.test(data.url)) ? data.url : "/";

  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      /* These pointed at /favicon.ico, which has never existed in this
         repo — push notifications have been rendering with no icon.
         Repointed at the app icons added alongside the manifest. */
      icon: "/icons/icon-192.png",
      badge: "/icons/favicon-32.png",
      data: { url: url }   // SB 2026-12-21. BEFORE: no data.
    })
  );
});

/* SB 2026-12-21: a tap opens the notification's own page (data.url, this site's paths only): an open BizForce window goes
   there and comes forward, otherwise a new window opens on it. BEFORE: an open window came forward where it was, or "/"
   opened. */
self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var nd = event.notification.data || {};
  var target = (typeof nd.url === "string" && /^\/(?!\/)/.test(nd.url)) ? nd.url : "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var c = clientList[i];
        if ("focus" in c) {
          if (target !== "/" && "navigate" in c) {
            return c.navigate(target).then(function (nav) { return (nav || c).focus(); }).catch(function () { return c.focus(); });
          }
          return c.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(target);
      }
    })
  );
});
