/* BizForce AI — Agent Profile Core
 * Reads window.AGENT_PROFILE_CONFIG and injects live task sections into any agent page.
 * Config shape: { agentType, agentLabel, accentColor, taskTypes: [{value,label}] }
 */
(function () {
  var cfg = window.AGENT_PROFILE_CONFIG || {};
  var API_URL = "https://dynamic-prosperity-production-5382.up.railway.app";
  var AGENT_TYPE  = String(cfg.agentType  || "general").toLowerCase();
  var AGENT_LABEL = String(cfg.agentLabel || "Agent");
  var ACCENT      = String(cfg.accentColor || (typeof BFTheme !== "undefined" ? BFTheme.color("--bf-accent-a", "#22d3ee") : "#22d3ee"));
  var TASK_TYPES  = Array.isArray(cfg.taskTypes) ? cfg.taskTypes : [{ value: "general", label: "General Task" }];
  /* This agent's own tools, the same idea as taskTypes: declared per page, so one
     mechanism serves eighteen pages without any of them being special-cased here.
     An agent with none configured gets NO tools section at all — see inject(). */
  /* THE COMMAND DECK (executive-agent.html, scripts/bf-exec-deck.js): one
     command box on its Command tab is the launcher, and "Make a plan" there is
     the plan tool. So on a deck page this file draws no launcher, no tools, no
     Live Status and no Task History; Autonomous mode, Scheduled runs, Agent
     Stats and "How this agent learns" are drawn as everywhere and moved into
     the deck's tabs. Every other page is unchanged. */
  var DECK        = cfg.deck === true;
  var TOOLS       = Array.isArray(cfg.tools) && !DECK ? cfg.tools : [];
  // NAMED (Nov 11 2026, agent tabs): Launch Task is on the Run tab now, not above.
  var LAUNCH_WORDS = DECK ? "send it a task from the Command tab" : "press Launch Task on the Run tab";
  var HAS_SOCIAL_DRAFTS = TASK_TYPES.some(function(t) { return t.value === "social_media_drafts"; });

  var pollTimer     = null;
  var activeTaskId  = null;
  var pendingPrompt = "";

  /* ── helpers ── */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function fmt(v) {
    if (!v) return "—";
    try { return new Date(v).toLocaleString(); } catch (e) { return String(v); }
  }
  function tok() { return localStorage.getItem("bf_token") || ""; }

  /* A 402 is a paywall answer: the server says what was blocked, that nothing
     ran, and where to subscribe. Shown in those words with a Billing link
     (scripts/bf-paywall.js), never as "HTTP 402". True when it was shown;
     false for any other answer, or on a page without bf-paywall.js, so the
     caller carries on exactly as before. */
  function showPaywall(el, res) {
    var notice = (window.bfPaywall && res) ? window.bfPaywall.from(res.status, res.data) : null;
    if (!notice || !el) return false;
    el.className = "ap-tool-msg err";
    window.bfPaywall.render(el, notice);
    return true;
  }

  /* ── inject CSS ── */
  var css = [
    ".ap-section{margin-top:32px}",
    ".ap-card{padding:24px;border-radius:20px;background:rgba(12,18,38,.72);border:1px solid rgba(255,255,255,.08);",
      "backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 16px 48px rgba(0,0,0,.35);",
      "transition:border-color .3s,box-shadow .3s}",
    ".ap-card:hover{border-color:rgba(var(--bf-accent-a3-rgb, 0,229,255),.25);box-shadow:0 16px 48px rgba(0,0,0,.35),0 0 30px rgba(var(--bf-accent-a3-rgb, 0,229,255),.08)}",
    ".ap-section-label{margin:0 0 16px;font-size:.75rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--bf-accent-a, #22d3ee)}",
    ".ap-row{display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap;align-items:center}",
    ".ap-select{flex:1;min-width:160px;padding:11px 14px;border-radius:12px;",
      "border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.2);background:rgba(8,12,28,.9);",
      "color:#e8e8ff;font-size:.875rem;outline:none;font-family:inherit;cursor:pointer}",
    ".ap-select:focus{border-color:rgba(var(--bf-accent-a3-rgb, 0,229,255),.55)}",
    ".ap-textarea{width:100%;min-height:108px;padding:14px;border-radius:14px;",
      "border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.2);background:rgba(8,12,28,.9);",
      "color:#e8e8ff;font-size:.9rem;line-height:1.6;resize:vertical;outline:none;",
      "font-family:inherit;margin-bottom:14px;box-sizing:border-box}",
    ".ap-textarea:focus{border-color:rgba(var(--bf-accent-a3-rgb, 0,229,255),.55)}",
    ".ap-textarea::placeholder{color:#555c78}",
    ".ap-btn{display:inline-flex;align-items:center;gap:8px;padding:13px 24px;border:none;border-radius:14px;",
      "font-size:.82rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fff;",
      "background:linear-gradient(135deg,var(--bf-accent-a2, #06b6d4)var(--bf-accent-mid, ),var(--bf-accent-b2, #8b5cf6));cursor:pointer;",
      "transition:all .25s;box-shadow:0 4px 20px rgba(0,198,255,.25);font-family:inherit}",
    ".ap-btn:hover{transform:translateY(-2px);box-shadow:0 8px 28px rgba(0,198,255,.35),0 0 20px rgba(var(--bf-accent-b-rgb, 168,85,247),.25)}",
    ".ap-btn:disabled{opacity:.55;cursor:not-allowed;transform:none!important}",
    ".ap-msg{margin-top:12px;font-size:.85rem;min-height:20px;color:#8892b8}",
    ".ap-msg.ok{color:#4ade80}.ap-msg.err{color:#f87171}",
    /* spinner */
    "@keyframes ap-spin{to{transform:rotate(360deg)}}",
    ".ap-spinner{width:14px;height:14px;border-radius:50%;",
      "border:2px solid rgba(255,255,255,.3);border-top-color:#fff;",
      "animation:ap-spin .7s linear infinite;display:inline-block;flex-shrink:0}",
    /* autonomy toggle — lives inside the Run Task card, below the divider */
    ".ap-auto{margin-top:20px;padding-top:18px;border-top:1px solid rgba(255,255,255,.08)}",
    ".ap-auto-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}",
    ".ap-auto-copy{flex:1;min-width:200px}",
    ".ap-auto-title{font-size:.9rem;font-weight:700;color:#e8e8ff;margin-bottom:4px}",
    ".ap-auto-desc{font-size:.78rem;color:#8892b8;line-height:1.55}",
    ".ap-auto-switch{position:relative;display:inline-block;width:46px;height:26px;flex-shrink:0}",
    ".ap-auto-switch input{position:absolute;opacity:0;width:0;height:0}",
    ".ap-auto-slider{position:absolute;inset:0;border-radius:999px;cursor:pointer;",
      "background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.16);",
      "transition:background .25s,border-color .25s}",
    ".ap-auto-slider::before{content:\"\";position:absolute;top:3px;left:3px;width:18px;height:18px;",
      "border-radius:50%;background:#cfd3ea;transition:transform .25s,background .25s}",
    ".ap-auto-switch input:checked + .ap-auto-slider{background:linear-gradient(90deg,var(--bf-accent-a2, #06b6d4)var(--bf-accent-mid, ),var(--bf-accent-b2, #8b5cf6));",
      "border-color:rgba(var(--bf-accent-b2-rgb, 139,92,246),.55)}",
    ".ap-auto-switch input:checked + .ap-auto-slider::before{transform:translateX(20px);background:#fff}",
    ".ap-auto-switch input:disabled + .ap-auto-slider{cursor:not-allowed;opacity:.5}",
    /* UNKNOWN is a THIRD look, not a dimmed "off". A failed read must not be
       able to pass for a switch that is merely disabled in the off position:
       the knob sits mid-track and the fill is hatched, so it reads as "no
       answer" rather than as "not enabled". */
    ".ap-auto-switch.unknown .ap-auto-slider{opacity:1;",
      "background:repeating-linear-gradient(45deg,rgba(248,113,113,.18) 0 4px,rgba(255,255,255,.05) 4px 8px);",
      "border-color:rgba(248,113,113,.4)}",
    ".ap-auto-switch.unknown .ap-auto-slider::before{transform:translateX(10px);background:#f87171}",
    ".ap-auto-msg{margin-top:10px;font-size:.78rem;min-height:18px;color:#8892b8}",
    ".ap-auto-msg.ok{color:#4ade80}.ap-auto-msg.err{color:#f87171}",
    /* scheduler — same card, below the autonomy toggle */
    ".ap-sched{margin-top:20px;padding-top:18px;border-top:1px solid rgba(255,255,255,.08)}",
    ".ap-sched-title{font-size:.9rem;font-weight:700;color:#e8e8ff;margin-bottom:4px}",
    ".ap-sched-desc{font-size:.78rem;color:#8892b8;line-height:1.55;margin-bottom:14px}",
    /* SET. What the agent is actually going to do, in words. */
    ".ap-sched-summary{padding:14px 16px;border-radius:14px;",
      "background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.07);border:1px solid rgba(var(--bf-accent-a2-rgb, 6,182,212),.28)}",
    ".ap-sched-when{font-size:.85rem;font-weight:700;color:#e8e8ff;line-height:1.5}",
    ".ap-sched-instr{margin-top:8px;font-size:.8rem;color:#c3c9e6;line-height:1.55;",
      "white-space:pre-wrap;word-break:break-word}",
    ".ap-sched-instr-label{display:block;font-size:.7rem;letter-spacing:.08em;",
      "text-transform:uppercase;color:#8892b8;margin-bottom:3px}",
    ".ap-sched-last{margin-top:8px;font-size:.75rem;color:#8892b8}",
    ".ap-sched-last.failed{color:#f5b5b5}",
    ".ap-sched-last a{color:var(--bf-accent-a, #22d3ee)}",
    /* WAITING. Paused, or held for the subscription: the schedule exists and
       is kept, and it is not going to run until the line says what changes. */
    ".ap-sched-state{margin-top:10px;padding:9px 12px;border-radius:10px;font-size:.78rem;",
      "line-height:1.55;color:#fde68a;background:rgba(250,204,21,.08);border:1px solid rgba(250,204,21,.35)}",
    /* NONE. A real answer, and it says what the absence means. */
    ".ap-sched-empty{padding:12px 14px;border-radius:12px;font-size:.8rem;color:#8892b8;",
      "background:rgba(255,255,255,.03);border:1px dashed rgba(255,255,255,.14);line-height:1.55}",
    /* UNKNOWN is a THIRD look, and deliberately not a dimmed version of either
       of the other two. A failed read must not be able to pass for "no schedule
       set": the hatching and the warning border say "no answer", where the
       dashed empty state says "answered, and the answer is none". */
    ".ap-sched-unknown{padding:12px 14px;border-radius:12px;font-size:.8rem;color:#f5b5b5;",
      "line-height:1.55;border:1px solid rgba(248,113,113,.4);",
      "background:repeating-linear-gradient(45deg,rgba(248,113,113,.14) 0 5px,rgba(255,255,255,.03) 5px 10px)}",
    ".ap-sched-form{margin-top:14px}",
    ".ap-sched-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}",
    ".ap-sched-field{display:flex;flex-direction:column;gap:5px}",
    ".ap-sched-label{font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:#8892b8}",
    ".ap-sched-hint{font-size:.72rem;color:#7b83a6;margin-top:5px;line-height:1.5}",
    ".ap-sched-actions{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}",
    ".ap-sched-btn{padding:9px 16px;border-radius:10px;border:none;cursor:pointer;",
      "font-size:.8rem;font-weight:700;color:#05070f;",
      "background:linear-gradient(90deg,var(--bf-accent-a2, #06b6d4)var(--bf-accent-mid, ),var(--bf-accent-b2, #8b5cf6))}",
    ".ap-sched-btn:disabled{opacity:.5;cursor:not-allowed}",
    ".ap-sched-btn.ghost{background:transparent;color:#c3c9e6;",
      "border:1px solid rgba(255,255,255,.18)}",
    ".ap-sched-btn.danger{background:transparent;color:#f87171;",
      "border:1px solid rgba(248,113,113,.45)}",
    /* The delete confirmation. Inline rather than a window.confirm: a native
       dialog cannot carry the sentence about the instruction not being kept, and
       that sentence is the reason this step exists at all. */
    ".ap-sched-confirm{margin-top:12px;padding:12px 14px;border-radius:12px;",
      "border:1px solid rgba(248,113,113,.45);background:rgba(248,113,113,.08);",
      "font-size:.8rem;color:#f5d0d0;line-height:1.6}",
    ".ap-sched-msg{margin-top:10px;font-size:.78rem;min-height:18px;color:#8892b8}",
    ".ap-sched-msg.ok{color:#4ade80}.ap-sched-msg.err{color:#f87171}",
    /* agent tools — same card, below the scheduler */
    ".ap-tools{margin-top:20px;padding-top:18px;border-top:1px solid rgba(255,255,255,.08)}",
    ".ap-tools-title{font-size:.9rem;font-weight:700;color:#e8e8ff;margin-bottom:4px}",
    ".ap-tools-desc{font-size:.78rem;color:#8892b8;line-height:1.55;margin-bottom:14px}",
    ".ap-tool{margin-top:12px;border-radius:14px;border:1px solid rgba(255,255,255,.1);",
      "background:rgba(255,255,255,.02);overflow:hidden}",
    ".ap-tool-head{width:100%;text-align:left;padding:12px 14px;background:transparent;border:none;",
      "cursor:pointer;display:flex;align-items:center;gap:10px;color:#e8e8ff;font-size:.85rem;font-weight:700}",
    ".ap-tool-caret{margin-left:auto;color:#8892b8;font-size:.75rem;flex-shrink:0}",
    ".ap-tool-sub{display:block;font-size:.75rem;font-weight:400;color:#8892b8;margin-top:3px;line-height:1.5}",
    ".ap-tool-body{padding:0 14px 14px}",
    ".ap-tool-field{display:flex;flex-direction:column;gap:5px;margin-bottom:10px}",
    ".ap-tool-label{font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:#8892b8}",
    ".ap-tool-req{color:#f472b6;margin-left:4px}",
    ".ap-tool-hint{font-size:.72rem;color:#7b83a6;line-height:1.5}",
    ".ap-tool-checks{display:flex;flex-wrap:wrap;gap:10px}",
    ".ap-tool-check{display:flex;align-items:center;gap:6px;font-size:.8rem;color:#c3c9e6}",
    ".ap-tool-rows{display:flex;flex-direction:column;gap:8px}",
    ".ap-tool-row{display:grid;gap:8px}",
    ".ap-tool-addrow{align-self:flex-start;padding:6px 12px;border-radius:9px;font-size:.75rem;",
      "background:transparent;color:#c3c9e6;border:1px solid rgba(255,255,255,.18);cursor:pointer}",
    ".ap-tool-run{padding:9px 16px;border-radius:10px;border:none;cursor:pointer;font-size:.8rem;",
      "font-weight:700;color:#05070f;background:linear-gradient(90deg,var(--bf-accent-a2, #06b6d4)var(--bf-accent-mid, ),var(--bf-accent-b2, #8b5cf6))}",
    ".ap-tool-run:disabled{opacity:.5;cursor:not-allowed}",
    ".ap-tool-msg{margin-top:10px;font-size:.78rem;min-height:18px;color:#8892b8}",
    ".ap-tool-msg.err{color:#f87171}",
    ".ap-tool-result{margin-top:14px;display:flex;flex-direction:column;gap:14px}",

    /* THE GATE. ready_to_post / ready_to_send false means the draft would breach a
       platform's terms or start a public argument. It is the loudest thing in the
       result and it sits above the draft, because someone who copies the text out
       without seeing this is the exact harm the backend check exists to prevent. */
    ".ap-gate{padding:14px 16px;border-radius:12px;border:2px solid #f87171;",
      "background:rgba(248,113,113,.14);color:#ffd7d7;font-size:.82rem;line-height:1.6}",
    ".ap-gate-title{display:flex;align-items:center;gap:8px;font-weight:800;color:#fca5a5;",
      "text-transform:uppercase;letter-spacing:.06em;font-size:.75rem;margin-bottom:6px}",
    ".ap-gate ul{margin:8px 0 0;padding-left:18px}",
    ".ap-gate li{margin-bottom:4px}",

    /* THREE VOICES, DELIBERATELY DIFFERENT.

       Generated text is the model writing: normal prose, on the card ground.
       Measured is arithmetic the server did: monospace figures on a cyan-edged
       panel, because a character count is a fact of a different kind.
       Provenance is the page speaking about the other two: muted, bordered,
       explicitly split into what was counted and what was inferred.

       A page that renders all three in one voice invites the model's claims to be
       read with the authority of the counts, which is the thing the backend
       returning them separately exists to prevent. */
    ".ap-zone-label{font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;",
      "color:#8892b8;margin-bottom:6px;display:flex;align-items:center;gap:7px}",
    ".ap-zone-label::after{content:\"\";flex:1;height:1px;background:rgba(255,255,255,.08)}",

    ".ap-generated{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.03);",
      "border:1px solid rgba(255,255,255,.09);font-size:.84rem;color:#e2e6f5;line-height:1.65}",
    ".ap-generated pre{white-space:pre-wrap;word-break:break-word;margin:0;font:inherit}",
    ".ap-gen-item{padding:10px 0;border-bottom:1px solid rgba(255,255,255,.06)}",
    ".ap-gen-item:last-child{border-bottom:none}",
    ".ap-gen-key{font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;color:#8892b8;margin-bottom:3px}",

    ".ap-measured{padding:14px 16px;border-radius:12px;background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.07);",
      "border:1px solid rgba(var(--bf-accent-a2-rgb, 6,182,212),.3)}",
    ".ap-measured .ap-zone-label{color:#67e8f9}",
    ".ap-measured .ap-zone-label::after{background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.25)}",
    ".ap-m-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}",
    ".ap-m-cell{background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.06);border-radius:9px;padding:8px 10px}",
    ".ap-m-key{font-size:.68rem;color:#8892b8;text-transform:uppercase;letter-spacing:.05em}",
    ".ap-m-val{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.9rem;font-weight:700;color:#a5f3fc;margin-top:2px;word-break:break-word}",
    ".ap-m-val.bad{color:#fca5a5}.ap-m-val.good{color:#86efac}",
    ".ap-not-measured{color:#8892b8;font-style:italic}",
    ".ap-m-note{margin-top:10px;font-size:.78rem;color:#cffafe;line-height:1.6}",
    ".ap-m-list{margin:6px 0 0;padding-left:16px;font-size:.76rem;color:#cffafe;line-height:1.6}",

    ".ap-prov{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.02);",
      "border:1px dashed rgba(255,255,255,.18)}",
    ".ap-prov-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}",
    ".ap-prov-col h5{margin:0 0 5px;font-size:.72rem;text-transform:uppercase;letter-spacing:.06em}",
    ".ap-prov-col.counted h5{color:#67e8f9}",
    ".ap-prov-col.inferred h5{color:#c4b5fd}",
    ".ap-prov-col ul{margin:0;padding-left:16px;font-size:.76rem;line-height:1.6;color:#a9b0cc}",
    ".ap-prov-caveat{margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.08);",
      "font-size:.76rem;color:#8892b8;line-height:1.6}",
    /* "Nothing was read", said EARLY. The provenance panel is the fourth zone of
       five, so on a tool whose output is long — a ten-competitor comparison — its
       flags sit far below the fold, and the one thing a reader has to know about
       that output is exactly the thing they would have to scroll to find. This
       strip carries the same fact at the top, compactly, and the flags below
       still carry the detail.

       Amber and quiet rather than red: it must not compete with the gate banner,
       which means a draft is unsafe to use. This means the output is a
       recollection rather than research, which is a different kind of warning. */
    ".ap-nothing-read{padding:10px 13px;border-radius:11px;",
      "border:1px solid rgba(251,191,36,.38);background:rgba(251,191,36,.07);",
      "font-size:.78rem;color:#fde68a;line-height:1.6}",
    ".ap-nothing-read strong{color:#fcd34d}",
    ".ap-nothing-read-list{margin:6px 0 0;display:flex;flex-wrap:wrap;gap:5px}",
    ".ap-nothing-read-item{font-size:.68rem;padding:2px 7px;border-radius:99px;",
      "background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.3);color:#fde68a}",
    ".ap-prov-flags-label{font-size:.7rem;letter-spacing:.06em;text-transform:uppercase;",
      "color:#8892b8;margin-top:10px}",
    ".ap-prov-flags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}",
    ".ap-prov-flag{font-size:.68rem;padding:3px 8px;border-radius:99px;",
      "background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.28);color:#fca5a5}",

    ".ap-ref{padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.02);",
      "border:1px solid rgba(255,255,255,.07);font-size:.76rem;color:#8892b8;line-height:1.6}",

    /* executive plan — the only tool with its own renderer. Three looks for three
       kinds of assignment, because one that can be run, one that is prose, and one
       that names a route which does not exist must not read the same. */
    ".ap-plan-now{padding:14px 16px;border-radius:12px;border:1px solid rgba(74,222,128,.38);",
      "background:rgba(74,222,128,.07)}",
    ".ap-plan-now .ap-zone-label{color:#86efac}",
    ".ap-plan-now .ap-zone-label::after{background:rgba(74,222,128,.25)}",
    ".ap-plan-now-list{display:flex;flex-direction:column;gap:10px}",
    ".ap-plan-empty{font-size:.8rem;color:#fca5a5;line-height:1.6}",

    ".ap-plan-ratio{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;",
      "padding:11px 14px;border-radius:11px;background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.07);",
      "border:1px solid rgba(var(--bf-accent-a2-rgb, 6,182,212),.28);font-size:.78rem;color:#cffafe;line-height:1.55}",
    ".ap-plan-ratio-num{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:1.3rem;font-weight:800;color:#a5f3fc;flex-shrink:0}",

    ".ap-plan-waves{padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.02);",
      "border:1px solid rgba(255,255,255,.08)}",
    ".ap-plan-wave{display:flex;align-items:center;gap:9px;font-size:.8rem;color:#c3c9e6;",
      "padding:3px 0}",
    ".ap-plan-wave-n{width:20px;height:20px;border-radius:50%;flex-shrink:0;display:flex;",
      "align-items:center;justify-content:center;font-size:.7rem;font-weight:700;",
      "background:rgba(var(--bf-accent-b2-rgb, 139,92,246),.25);color:#c4b5fd}",

    ".ap-plan-all{display:flex;flex-direction:column;gap:10px}",

    /* RUNNABLE: a left edge in the accent, because it is the thing you can act on. */
    ".ap-asg{padding:12px 14px;border-radius:11px;background:rgba(255,255,255,.03);",
      "border:1px solid rgba(255,255,255,.1);border-left-width:3px}",
    ".ap-asg.runnable{border-left-color:var(--bf-accent-a2, #06b6d4)}",
    /* PROSE: no route, so a muted edge — real work, but nothing to press. */
    ".ap-asg.prose{border-left-color:rgba(255,255,255,.2);opacity:.92}",
    /* YOURS: founder work. A warm amber edge and a tinted ground, at FULL opacity —
       the prose style is muted because nothing can be pressed on it, and muting
       this one would say the same thing about the line nobody else can do. Amber
       rather than red so it cannot be mistaken for the broken style, and distinctly
       not the cyan of a runnable route, because there is nothing here to run. */
    ".ap-asg.founder{border-left-color:#fbbf24;border-color:rgba(251,191,36,.32);",
      "background:rgba(251,191,36,.06);opacity:1}",
    ".ap-asg-agent.is-you{color:#fcd34d}",
    ".ap-asg-yours{font-size:.65rem;text-transform:uppercase;letter-spacing:.06em;",
      "padding:2px 8px;border-radius:99px;background:rgba(251,191,36,.16);color:#fde68a}",
    ".ap-asg-yourjob{font-size:.78rem;color:#fde68a;background:rgba(251,191,36,.09);",
      "padding:5px 8px;border-radius:7px;margin-bottom:7px}",
    /* BROKEN: names an agent or tool that does not exist. Hatched and red-edged so
       it cannot be mistaken for either of the other two at a glance. */
    ".ap-asg.broken{border-color:rgba(248,113,113,.45);border-left-color:#f87171;",
      "background:repeating-linear-gradient(45deg,rgba(248,113,113,.1) 0 6px,rgba(255,255,255,.02) 6px 12px)}",

    ".ap-asg-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:7px}",
    ".ap-asg-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.75rem;color:#8892b8}",
    ".ap-asg-agent{font-size:.85rem;font-weight:700;color:#e8e8ff}",
    ".ap-asg-pri{font-size:.65rem;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;",
      "border-radius:99px;background:rgba(255,255,255,.07);color:#8892b8}",
    ".ap-asg-pri.high{background:rgba(248,113,113,.16);color:#fca5a5}",
    ".ap-asg-pri.medium{background:rgba(251,191,36,.14);color:#fde68a}",
    ".ap-asg-now{margin-left:auto;font-size:.65rem;text-transform:uppercase;letter-spacing:.06em;",
      "padding:2px 8px;border-radius:99px;background:rgba(74,222,128,.16);color:#86efac}",
    ".ap-asg-route{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.74rem;color:#a5f3fc;background:rgba(var(--bf-accent-a2-rgb, 6,182,212),.1);padding:5px 8px;",
      "border-radius:7px;margin-bottom:7px;word-break:break-all}",
    ".ap-asg-noroute{font-size:.72rem;color:#7b83a6;font-style:italic;margin-bottom:7px}",
    ".ap-asg-task{font-size:.82rem;color:#e2e6f5;line-height:1.55;margin-bottom:6px}",
    ".ap-asg-field{font-size:.75rem;color:#a9b0cc;line-height:1.5;margin-top:3px}",
    ".ap-asg-field span{display:inline-block;min-width:72px;color:#7b83a6;",
      "text-transform:uppercase;font-size:.65rem;letter-spacing:.05em}",
    ".ap-asg-field.missing{color:#fca5a5}",
    ".ap-asg-problems{margin-top:8px;padding:8px 10px;border-radius:8px;",
      "background:rgba(248,113,113,.14);color:#ffd7d7;font-size:.76rem;line-height:1.55}",
    ".ap-asg-problems strong{color:#fca5a5}",

    /* A 502 is a PARSE FAILURE, not an empty result, and the raw text is shown so
       the failure is diagnosable rather than merely reported. */
    ".ap-parsefail{padding:14px 16px;border-radius:12px;border:1px solid rgba(251,191,36,.45);",
      "background:rgba(251,191,36,.08);color:#fde68a;font-size:.82rem;line-height:1.6}",
    ".ap-parsefail pre{margin:10px 0 0;padding:10px;border-radius:8px;background:rgba(0,0,0,.35);",
      "color:#e2e6f5;font-size:.74rem;max-height:260px;overflow:auto;white-space:pre-wrap;word-break:break-word}",

    /* SEO audit — its own renderer, below. FLAGS are what fixed rules found in the
       measurements: a guideline gets an amber edge, an error a solid red frame and
       a filled tag, so the two cannot be read as the same weight. The client-
       rendered banner is orange and tagged as a heuristic, so it is not mistaken
       for a flag or for the amber "no explanation" panel. */
    ".ap-seo-audit{display:flex;flex-direction:column;gap:14px}",
    ".ap-ds-theme{padding:10px 0;border-top:1px solid rgba(255,255,255,.07)}",
    ".ap-ds-theme:first-of-type{border-top:none}",
    ".ap-ds-theme-label{font-weight:700;color:#e8e8ff;margin-bottom:3px}",
    ".ap-ds-want{font-size:.84rem;line-height:1.55;color:#c9cfe8}",
    ".ap-ds-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}",
    ".ap-ds-chip{font-size:.68rem;padding:2px 8px;border-radius:99px;background:rgba(var(--bf-accent-a-rgb, 34,211,238),.08);",
      "border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.3);color:#a5f3fc}",
    ".ap-ds-support{font-size:.74rem;color:#8892b8}",
    ".ap-ds-drop{font-size:.76rem;color:#fcd34d;margin-top:8px}",
    ".ap-ds-note{font-size:.74rem;color:#8892b8;margin:6px 0}",
    ".ap-ds-none{font-size:.76rem;color:#8892b8}",
    ".ap-ds-table{width:100%;border-collapse:collapse;font-size:.78rem}",
    ".ap-ds-table td{padding:3px 6px;border-bottom:1px solid rgba(255,255,255,.06)}",
    ".ap-ds-n{text-align:right;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap}",
    ".ap-seo-flagzone .ap-zone-label{color:#fcd34d}",
    ".ap-seo-flags{display:flex;flex-direction:column;gap:8px}",
    ".ap-seo-flag{padding:10px 13px;border-radius:11px;border:1px solid rgba(251,191,36,.3);",
      "border-left:3px solid #fbbf24;background:rgba(251,191,36,.05);transition:box-shadow .3s}",
    ".ap-seo-flag.error{border:2px solid #f87171;border-left-width:5px;background:rgba(248,113,113,.11)}",
    ".ap-seo-flag-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}",
    ".ap-seo-flag-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.78rem;font-weight:800;color:#fde68a}",
    ".ap-seo-flag.error .ap-seo-flag-id{color:#fca5a5}",
    ".ap-seo-basis{font-size:.62rem;text-transform:uppercase;letter-spacing:.06em;padding:2px 7px;",
      "border-radius:99px;background:rgba(251,191,36,.14);color:#fde68a}",
    ".ap-seo-flag.error .ap-seo-basis{background:#f87171;color:#1a0505;font-weight:800}",
    ".ap-seo-rule{font-size:.82rem;font-weight:600;color:#e8e8ff;line-height:1.5}",
    ".ap-seo-evidence{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.76rem;color:#cbd2ee;margin-top:3px;line-height:1.55;word-break:break-word}",
    ".ap-seo-noflags{padding:10px 13px;border-radius:11px;border:1px solid rgba(74,222,128,.32);",
      "background:rgba(74,222,128,.06);font-size:.8rem;color:#bbf7d0;line-height:1.6}",
    ".ap-seo-shell{padding:11px 14px;border-radius:11px;border:1px solid rgba(251,146,60,.5);",
      "background:rgba(251,146,60,.08);font-size:.8rem;color:#fed7aa;line-height:1.6}",
    ".ap-seo-shell strong{color:#fdba74}",
    ".ap-seo-tag{display:inline-block;margin-right:6px;padding:1px 7px;border-radius:99px;font-size:.62rem;",
      "text-transform:uppercase;letter-spacing:.06em;background:rgba(251,146,60,.18);color:#fdba74}",
    ".ap-seo-points{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:9px}",
    ".ap-seo-chip{display:inline-block;margin:4px 4px 0 0;padding:1px 8px;border-radius:99px;",
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.66rem;",
      "background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.2);color:#c3c9e6;cursor:pointer}",
    ".ap-seo-chip:hover{border-color:var(--bf-accent-a, #22d3ee);color:#a5f3fc}",
    ".ap-seo-hit{box-shadow:0 0 0 2px var(--bf-accent-a, #22d3ee),0 0 18px rgba(var(--bf-accent-a-rgb, 34,211,238),.45)}",
    ".ap-seo-dropped{margin-top:9px;font-size:.76rem;color:#8892b8}",
    ".ap-seo-group{border-radius:9px;transition:box-shadow .3s}",
    ".ap-seo-group+.ap-seo-group{margin-top:12px}",
    ".ap-seo-group-title{font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;",
      "color:#67e8f9;margin-bottom:6px}",
    ".ap-seo-mono{margin-top:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;",
      "font-size:.74rem;color:#cffafe;line-height:1.6;word-break:break-word}",
    ".ap-seo-nm-list{margin:4px 0 0;padding-left:18px}",
    /* live status */
    ".ap-live-row{display:flex;align-items:center;gap:12px;margin-bottom:8px;flex-wrap:wrap}",
    ".ap-dot{width:10px;height:10px;border-radius:50%;background:#666;flex-shrink:0}",
    ".ap-dot.idle{background:#555c78}",
    ".ap-dot.running{background:var(--bf-accent-a, #22d3ee);box-shadow:0 0 8px rgba(var(--bf-accent-a-rgb, 34,211,238),.65);animation:ap-pulse 1.2s infinite}",
    ".ap-dot.ok{background:#4ade80}",
    ".ap-dot.err{background:#f87171}",
    "@keyframes ap-pulse{0%,100%{opacity:1}50%{opacity:.35}}",
    ".ap-live-label{font-size:.9rem;font-weight:700;color:#e8e8ff}",
    ".ap-live-meta{font-size:.78rem;color:#8888aa}",
    /* stats */
    ".ap-stats-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;margin-bottom:16px}",
    ".ap-stat{padding:14px 16px;border-radius:14px;background:rgba(8,12,28,.65);border:1px solid rgba(255,255,255,.06)}",
    ".ap-stat-label{font-size:.65rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8888aa;margin-bottom:5px}",
    ".ap-stat-val{font-size:1.35rem;font-weight:800}",
    /* bar chart */
    ".ap-chart{display:flex;align-items:flex-end;gap:5px;height:52px;margin-bottom:8px}",
    ".ap-bar{flex:1;border-radius:4px 4px 0 0;min-height:4px;transition:height .5s ease;cursor:default}",
    ".ap-chart-labels{display:flex;gap:5px;margin-bottom:4px}",
    ".ap-chart-day{flex:1;text-align:center;font-size:.6rem;color:#555c78}",
    ".ap-chart-empty{margin:4px 0 0;font-size:.8rem;color:#8892b8}",
    ".ap-stats-note{margin:10px 0 0;font-size:.72rem;color:#7b83a6;line-height:1.5}",
    /* the readable result (readableToolRun): summary, cards with labelled rows, one-line provenance */
    ".ap-read-summary{margin:0 0 14px;font-size:.98rem;line-height:1.6;color:#eef1ff}",
    ".ap-read-sec{margin:0 0 14px}",
    ".ap-read-h{margin:0 0 8px;font-size:.78rem;font-weight:800;letter-spacing:.06em;color:#c4b5fd}",
    ".ap-read-p{margin:0 0 8px;font-size:.88rem;line-height:1.6;color:#dfe6ff}",
    ".ap-read-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}",
    ".ap-read-card{padding:12px 14px;border-radius:12px;background:rgba(8,12,28,.65);border:1px solid rgba(255,255,255,.08)}",
    ".ap-read-card-title{margin:0 0 8px;font-size:.88rem;font-weight:700;color:#e8e8ff;line-height:1.4}",
    ".ap-read-rows{margin:0;display:grid;gap:6px}",
    ".ap-read-row{display:grid;grid-template-columns:minmax(80px,32%) 1fr;gap:8px;font-size:.8rem;line-height:1.5}",
    ".ap-read-row dt{color:#8892b8;font-weight:700}",
    ".ap-read-row dd{margin:0;color:#dfe6ff;overflow-wrap:anywhere}",
    ".ap-read-list{margin:0;padding-left:18px;font-size:.84rem;line-height:1.55;color:#dfe6ff}",
    ".ap-read-how{margin-top:14px;padding:10px 13px;border-radius:11px;border:1px dashed rgba(255,255,255,.16);background:rgba(255,255,255,.02)}",
    ".ap-read-how>summary{cursor:pointer;font-size:.8rem;color:#c3c9e6;line-height:1.5}",
    ".ap-read-how-open{color:var(--bf-accent-a, #22d3ee);text-decoration:underline;text-underline-offset:2px}",
    ".ap-read-how[open]>summary{margin-bottom:10px}",
    ".ap-rate-icon{flex-shrink:0}",
    ".ap-gate-icon{flex-shrink:0}",
    /* result card (fresh task output) */
    "@keyframes ap-fadein{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}",
    ".ap-result-card{padding:20px 22px;border-radius:16px;background:rgba(8,12,28,.88);",
      "border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.4);",
      "box-shadow:0 0 28px rgba(var(--bf-accent-a3-rgb, 0,229,255),.13),0 8px 32px rgba(0,0,0,.45);",
      "animation:ap-fadein .4s ease}",
    ".ap-result-sublabel{font-size:.63rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;",
      "color:var(--bf-accent-a, #22d3ee);margin-bottom:6px}",
    ".ap-result-input{font-size:.82rem;color:#c4b5fd;line-height:1.55;padding:10px 14px;border-radius:10px;",
      "background:rgba(var(--bf-accent-b-rgb, 168,85,247),.08);border:1px solid rgba(var(--bf-accent-b-rgb, 168,85,247),.22);",
      "margin-bottom:14px;word-break:break-word}",
    ".ap-result-body{font-size:.875rem;color:#e8e8ff;line-height:1.7;word-break:break-word;",
      "max-height:420px;overflow-y:auto;padding:12px 14px;border-radius:10px;",
      "background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.04);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.1)}",
    /* history list */
    ".ap-history{display:flex;flex-direction:column;gap:12px}",
    ".ap-hist-item{padding:16px 18px;border-radius:14px;background:rgba(8,12,28,.65);",
      "border:1px solid rgba(255,255,255,.06);transition:border-color .25s,transform .25s}",
    ".ap-hist-item:hover{border-color:rgba(var(--bf-accent-a3-rgb, 0,229,255),.28);transform:translateY(-2px)}",
    ".ap-hist-title{font-size:.875rem;font-weight:700;color:#e8e8ff;margin-bottom:4px;line-height:1.4}",
    ".ap-hist-meta{font-size:.73rem;color:#8888aa;margin-bottom:6px}",
    ".ap-hist-preview{font-size:.8rem;color:#8892b8;line-height:1.55;",
      "display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
    ".ap-hist-tag{display:inline-block;margin-top:8px;padding:3px 9px;border-radius:999px;",
      "font-size:.65rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;",
      "background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.1);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.22);color:var(--bf-accent-a, #22d3ee)}",
    ".ap-hist-tag.completed{background:rgba(74,222,128,.1);border-color:rgba(74,222,128,.3);color:#4ade80}",
    ".ap-hist-tag.failed{background:rgba(248,113,113,.1);border-color:rgba(248,113,113,.3);color:#f87171}",
    ".ap-hist-tag.processing{background:rgba(var(--bf-accent-a-rgb, 34,211,238),.1);border-color:rgba(var(--bf-accent-a-rgb, 34,211,238),.3);color:var(--bf-accent-a, #22d3ee)}",
    /* expand/collapse button */
    ".ap-hist-expand{display:inline-block;margin-top:10px;padding:4px 10px;",
      "border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.25);border-radius:8px;background:none;",
      "color:var(--bf-accent-a, #22d3ee);font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;",
      "cursor:pointer;font-family:inherit;transition:border-color .2s}",
    ".ap-hist-expand:hover{border-color:rgba(var(--bf-accent-a3-rgb, 0,229,255),.55)}",
    /* full response in history item */
    ".ap-hist-full{display:none;margin-top:10px;font-size:.82rem;color:#e8e8ff;line-height:1.65;",
      "word-break:break-word;max-height:320px;overflow-y:auto;",
      "padding:10px 12px;border-radius:10px;",
      "background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.04);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.1)}",
    ".ap-empty-state{padding:22px;text-align:center;font-size:.875rem;color:#8888aa;",
      "border:1px dashed rgba(var(--bf-accent-b-rgb, 168,85,247),.3);border-radius:14px;background:rgba(var(--bf-accent-b-rgb, 168,85,247),.05)}",
    /* markdown rendered output */
    ".ap-md-h1,.ap-md-h2{font-size:1rem;font-weight:800;color:#e8e8ff;margin:12px 0 5px}",
    ".ap-md-h3,.ap-md-h4{font-size:.9rem;font-weight:700;color:var(--bf-accent-a, #22d3ee);margin:10px 0 4px}",
    ".ap-md-h5,.ap-md-h6{font-size:.82rem;font-weight:700;color:#c4b5fd;margin:8px 0 3px}",
    ".ap-md-p{margin:0 0 5px;line-height:1.65}",
    ".ap-md-gap{height:5px}",
    ".ap-md-ul,.ap-md-ol{margin:3px 0 8px;padding-left:18px}",
    ".ap-md-ul li,.ap-md-ol li{margin-bottom:3px;line-height:1.6}",
    ".ap-md-hr{border:none;border-top:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.18);margin:10px 0}",
    ".ap-md-table{width:100%;border-collapse:collapse;margin:8px 0;font-size:.8rem}",
    ".ap-md-table th,.ap-md-table td{padding:6px 10px;border:1px solid rgba(255,255,255,.1);text-align:left;line-height:1.45}",
    ".ap-md-table th{background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.08);color:var(--bf-accent-a, #22d3ee);font-weight:700;font-size:.72rem;letter-spacing:.04em}",
    ".ap-md-table tr:nth-child(even) td{background:rgba(255,255,255,.03)}",
    ".ap-md-pre{background:rgba(8,12,28,.9);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.15);border-radius:8px;padding:10px 12px;margin:8px 0;overflow-x:auto}",
    ".ap-md-pre code{font-family:monospace;font-size:.78rem;color:#a5f3fc;line-height:1.55}",
    ".ap-md-code{font-family:monospace;font-size:.82em;background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.08);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.2);border-radius:4px;padding:1px 5px;color:#a5f3fc}",
    /* approve / reject on result card */
    ".ap-approve-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 18px;border:none;border-radius:10px;",
      "font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#fff;",
      "background:linear-gradient(135deg,#059669,#10b981);cursor:pointer;transition:all .2s;",
      "box-shadow:0 2px 12px rgba(16,185,129,.3);font-family:inherit}",
    ".ap-approve-btn:hover{transform:translateY(-1px);box-shadow:0 4px 18px rgba(16,185,129,.45)}",
    ".ap-approve-btn:disabled{opacity:.55;cursor:not-allowed;transform:none!important}",
    ".ap-reject-btn{display:inline-flex;align-items:center;gap:6px;padding:9px 18px;",
      "border:1px solid rgba(248,113,113,.35);border-radius:10px;",
      "font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;",
      "color:#f87171;background:rgba(248,113,113,.06);cursor:pointer;transition:all .2s;font-family:inherit}",
    ".ap-reject-btn:hover{border-color:rgba(248,113,113,.65);background:rgba(248,113,113,.12)}",
    ".ap-reject-btn:disabled{opacity:.45;cursor:not-allowed}",
    /* approval queue */
    ".ap-queue-empty{padding:18px;text-align:center;font-size:.85rem;color:#8888aa;",
      "border:1px dashed rgba(74,222,128,.25);border-radius:12px;background:rgba(74,222,128,.04)}",
    ".ap-queue-list{display:flex;flex-direction:column;gap:10px}",
    ".ap-queue-item{padding:14px 16px;border-radius:12px;background:rgba(8,12,28,.65);",
      "border:1px solid rgba(74,222,128,.18);transition:border-color .2s,transform .2s}",
    ".ap-queue-item:hover{border-color:rgba(74,222,128,.4);transform:translateY(-1px)}",
    ".ap-queue-item-head{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}",
    ".ap-queue-platform{padding:3px 9px;border-radius:999px;font-size:.65rem;font-weight:700;letter-spacing:.08em;",
      "text-transform:uppercase;background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.1);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.25);color:var(--bf-accent-a, #22d3ee)}",
    ".ap-queue-status{padding:3px 9px;border-radius:999px;font-size:.65rem;font-weight:700;letter-spacing:.08em;",
      "text-transform:uppercase;background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.3);color:#4ade80}",
    ".ap-queue-time{font-size:.68rem;color:#8888aa;margin-left:auto}",
    ".ap-queue-preview{font-size:.82rem;color:#8892b8;line-height:1.55;",
      "display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}",
    /* individual post cards inside a social drafts result */
    ".ap-social-post{padding:14px 16px;border-radius:12px;background:rgba(var(--bf-accent-a3-rgb, 0,229,255),.03);",
      "border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.1);margin-bottom:10px}",
    ".ap-social-post:last-child{margin-bottom:0}",
    ".ap-social-post-num{font-size:.63rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;",
      "color:var(--bf-accent-a, #22d3ee);margin-bottom:8px}",
    /* the learning loop: the rating bar under a result, and its panel */
    ".ap-rate{margin-top:14px;padding:12px 14px;border-radius:12px;border:1px solid rgba(124,58,237,.25);background:rgba(124,58,237,.05)}",
    ".ap-rate-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}",
    ".ap-rate-q{font-size:.8rem;font-weight:700;color:#c4b5fd}",
    ".ap-rate-btn{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:.78rem;font-weight:700;color:#d6dbff;padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.15);background:transparent;cursor:pointer}",
    ".ap-rate-btn[aria-pressed=true]{background:rgba(124,58,237,.3);border-color:#a78bfa}",
    ".ap-rate-reason,.ap-rate-comment,.ap-learn-add input,.ap-learn-pref{background:rgba(8,12,28,.65);color:#e5e7ff;border:1px solid rgba(255,255,255,.15);",
      "border-radius:8px;padding:6px 9px;font-size:.8rem;min-width:0}",
    ".ap-rate-comment{flex:1 1 220px}",
    ".ap-rate-save,.ap-rate-pin,.ap-learn-btn{font-size:.76rem;font-weight:700;padding:6px 12px;border-radius:8px;cursor:pointer;",
      "border:1px solid rgba(var(--bf-accent-a-rgb, 34,211,238),.35);background:rgba(var(--bf-accent-a-rgb, 34,211,238),.08);color:var(--bf-accent-a, #22d3ee)}",
    ".ap-rate-msg{font-size:.76rem;color:#8892b8;min-height:14px}",
    ".ap-rate-msg.ok{color:#4ade80}.ap-rate-msg.err{color:#f87171}",
    ".ap-learn-copy{font-size:.86rem;color:#e5e7ff;margin:0 0 12px}",
    ".ap-learn-score{font-size:.9rem;color:#e5e7ff;margin-bottom:8px}",
    ".ap-learn-arrow{color:var(--bf-accent-a, #22d3ee);font-weight:700}",
    ".ap-learn-outcomes{list-style:none;padding:0;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.8rem;color:#c7cbe8}",
    ".ap-learn-outcomes span{color:#8892b8}",
    ".ap-learn-h{font-size:.82rem;font-weight:800;color:#c4b5fd;margin:16px 0 6px}",
    ".ap-learn-note{font-size:.74rem;color:#8892b8;margin:4px 0}",
    ".ap-learn-item{display:flex;align-items:flex-start;gap:8px;margin-bottom:8px;flex-wrap:wrap}",
    ".ap-learn-item-text{flex:1 1 220px;font-size:.8rem;color:#c7cbe8;white-space:pre-wrap;word-break:break-word}",
    ".ap-learn-pref{flex:1 1 220px}",
    ".ap-learn-suggest{font-size:.8rem;color:#e5e7ff;padding:8px 10px;border-radius:8px;background:rgba(var(--bf-accent-a-rgb, 34,211,238),.06);margin-bottom:8px}",
    ".ap-learn-add{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}",
    ".ap-learn-add input{flex:1 1 220px}",
    ".ap-learn-told{margin-top:12px;font-size:.78rem;color:#8892b8}",
    ".ap-learn-told pre{white-space:pre-wrap;word-break:break-word;font-size:.74rem;color:#c7cbe8;max-height:320px;overflow:auto}"
  ].join("");

  var styleEl = document.createElement("style");
  styleEl.textContent = css;
  document.head.appendChild(styleEl);

  /* ── build day labels for chart ── */
  function dayLabels() {
    var days = ["Su","Mo","Tu","We","Th","Fr","Sa"], out = [];
    var now = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now);
      d.setDate(d.getDate() - i);
      out.push(days[d.getDay()]);
    }
    return out;
  }

  /* ── task type options ── */
  function taskTypeOptions() {
    return TASK_TYPES.map(function (t) {
      return '<option value="' + esc(t.value) + '">' + esc(t.label) + '</option>';
    }).join("");
  }

  /* ── schedule option lists and wording ── */

  // 0 = Sunday through 6 = Saturday, which is the encoding agent_schedules
  // .day_of_week uses. Stated here because the other obvious convention starts
  // the week on Monday and the two are off by one all the way along.
  var SCHED_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  var SCHED_MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  function dayOfWeekOptions() {
    return SCHED_DAY_NAMES.map(function (name, i) {
      return '<option value="' + i + '">' + esc(name) + '</option>';
    }).join("");
  }

  function ordinal(n) {
    var rem100 = n % 100;
    if (rem100 >= 11 && rem100 <= 13) return n + "th";
    if (n % 10 === 1) return n + "st";
    if (n % 10 === 2) return n + "nd";
    if (n % 10 === 3) return n + "rd";
    return n + "th";
  }

  function dayOfMonthOptions() {
    var out = "", d;
    for (d = 1; d <= 31; d++) {
      /* 29, 30 and 31 are labelled with what actually happens in a short month,
         because the alternative is someone picking the 31st and quietly getting
         eight runs a year. The runner clamps to the month's last day — migration
         102's header is explicit about it — so the label states the clamp rather
         than leaving the picker to imply a month that does not exist. */
      var suffix = d >= 29 ? " (or the last day, in shorter months)" : "";
      out += '<option value="' + d + '">' + ordinal(d) + suffix + '</option>';
    }
    return out;
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function hourOptions() {
    var out = "", h;
    for (h = 0; h <= 23; h++) {
      out += '<option value="' + h + '">' + pad2(h) + ':00 UTC</option>';
    }
    return out;
  }

  /* A date-only column formatted from its own parts, NOT through `new Date`.
     last_run_on is a DATE ("2026-09-09") and new Date() reads a bare date string
     as UTC midnight, so toLocaleDateString renders it as the previous day for
     every viewer west of Greenwich. That is the timezone trap this project has
     already been bitten by, and it is worth avoiding in the one place whose
     whole job is to report which day something happened. */
  function fmtDateOnly(value) {
    var parts = String(value || "").split("-");
    if (parts.length !== 3) return String(value || "");
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    if (!y || !m || !d || m < 1 || m > 12) return String(value);
    return ordinal(d) + " " + SCHED_MONTH_NAMES[m - 1] + " " + y;
  }

  /* The label this page gives a task value, falling back to the raw value.
     The fallback is reachable: the stored schedule is whatever the server holds,
     and this page's taskTypes can change underneath it, so a schedule may name a
     task this list no longer offers. Showing the raw value is honest; showing
     nothing would make the summary read as though no task were set. */
  function taskLabel(value) {
    var i;
    for (i = 0; i < TASK_TYPES.length; i++) {
      if (TASK_TYPES[i].value === value) return TASK_TYPES[i].label;
    }
    return String(value || "—");
  }

  /* What the schedule says, as a sentence. The point of this control is that
     someone coming back to the page can read what their agent is set to do
     without reading it off a row of dropdowns. */
  function scheduleSentence(row) {
    var when;
    if (row.cadence === "weekly") {
      when = "every " + (SCHED_DAY_NAMES[row.day_of_week] || "week");
    } else if (row.cadence === "monthly") {
      when = "on the " + ordinal(row.day_of_month) + " of each month";
      if (row.day_of_month >= 29) when += " (or its last day, in shorter months)";
    } else {
      when = "every day";
    }
    return "Runs the " + taskLabel(row.task_type) + " task " + when +
      " at " + pad2(Number(row.hour_utc)) + ":00 UTC.";
  }

  /* ── inject all new sections ── */
  function inject() {
    var page = document.querySelector(".page");
    if (!page) return;

    var accentRgb = ACCENT;

    var html = [
      /* ── 1. Task launcher ── (none on the command deck: the card keeps only
         Autonomous mode and Scheduled runs, and goes to the Settings tab)
         NAMED (Nov 11 2026, agent tabs): on every other page the launcher and
         this agent's tools are one card (#apRunSection, the Run tab) and
         Autonomous mode with Scheduled runs another (#apScheduleSection, the
         Schedule tab), by the owner's request. The deck's card is unchanged. */
      '<div class="ap-section"' + (DECK ? ' id="apSettingsSection"' : ' id="apRunSection"') + '>',
        '<div class="ap-card">',
          DECK ? '' : [
          '<h2 class="ap-section-label">Run ' + esc(AGENT_LABEL) + ' Task</h2>',
          // SNH 2026-12-25: the task input in one wrapper that takes no box of its own, so the pause card can stand in its place. BEFORE: no wrapper
          '<div data-bf-oracle-input style="display:contents">',
          '<div class="ap-row">',
            '<select class="ap-select" id="apTaskType">' + taskTypeOptions() + '</select>',
          '</div>',
          '<textarea class="ap-textarea" id="apTaskPrompt"',
            ' placeholder="Describe what you want the ' + esc(AGENT_LABEL) + ' to do..."></textarea>',
          '<button type="button" class="ap-btn" id="apLaunchBtn">Launch Task</button>',
          '</div>',
          '<div class="ap-msg" id="apMsg"></div>',
          /* One line, and it reaches all eighteen agent pages because this
             markup is shared. A task worth typing twice belongs in the library,
             and the moment somebody is typing it is the moment to say so. */
          '<p class="ap-sched-note" style="margin:10px 0 0;font-size:.78rem;color:#8892b8">',
            'Run this often? Keep it in ',
            '<a href="/saved-prompts.html" style="color:var(--bf-accent-a, #22d3ee)">Saved Prompts</a>',
            ' and fill in the parts that change.',
          '</p>',
          /* NOTHING AT ALL when this agent has no tools. Twelve of the eighteen
             agents have none, and a "coming soon" panel on twelve pages is worse
             than an absence: it takes up the same room as a working control,
             invites a click that does nothing, and has to be maintained. An agent
             with no tools configured renders no markup here, no heading, and no
             divider. */
          TOOLS.length ? toolsMarkup() : "",
          '</div>',
          '</div>',
          '<div class="ap-section" id="apScheduleSection">',
          '<div class="ap-card">'
          ].join(""),

          /* NAMED (Nov 11 2026, agent tabs): outside the command deck this is the
             Schedule tab's own card now; the reasoning below still holds for the
             switch and the schedule, which stay together.
             IN THIS CARD, NOT A PANEL OF ITS OWN. Running the agent by hand
             and letting it run by itself are the two ways this agent does
             work, and the agent model requires them in one surface. Split
             across two cards, someone can read the manual controls, decide the
             agent is idle unless they press the button, and never scroll to the
             switch that says otherwise. */
          '<div class="ap-auto">',
            '<div class="ap-auto-head">',
              '<div class="ap-auto-copy">',
                '<div class="ap-auto-title">Autonomous mode</div>',
                '<div class="ap-auto-desc">',
                  'Lets the ' + esc(AGENT_LABEL) + ' carry out its scheduled runs below in the ',
                  'background, without you launching them. Off means it ',
                  'only ever runs when you ' + LAUNCH_WORDS + '.',
                '</div>',
              '</div>',
              /* Starts DISABLED and marked unknown. It is enabled only by a
                 GET that succeeded, so at no point before an answer arrives
                 does it show a position it cannot back up. */
              '<label class="ap-auto-switch unknown" id="apAutoSwitch">',
                '<input type="checkbox" id="apAutoToggle" disabled>',
                '<span class="ap-auto-slider"></span>',
              '</label>',
            '</div>',
            '<div class="ap-auto-msg" id="apAutoMsg">Checking…</div>',
          '</div>',

          /* STILL THE SAME CARD. Launch is "run it now", the toggle is "it may
             run itself", and this is "and here is when" — three parts of one
             decision about how this agent does work, so they share one surface.
             A schedule in a panel of its own could be read while the toggle
             above it said something that contradicted it. */
          '<div class="ap-sched" id="ap-live-schedule">',
            '<div class="ap-sched-title">Scheduled runs</div>',
            '<div class="ap-sched-desc">',
              'A standing instruction the ' + esc(AGENT_LABEL) + ' carries out on a repeating ',
              'schedule. It runs only while Autonomous mode above is on — the schedule is when, ',
              'the switch is whether.',
            '</div>',

            /* Ships in the UNKNOWN state, like the toggle does, so nothing is
               claimed about whether a schedule exists before the server has
               answered. The loader replaces this with the summary or the empty
               state; a failed read leaves it showing. */
            '<div class="ap-sched-unknown" id="apSchedUnknown">Checking for a schedule…</div>',

            '<div class="ap-sched-summary" id="apSchedSummary" hidden>',
              '<div class="ap-sched-when" id="apSchedWhen"></div>',
              '<div class="ap-sched-instr">',
                '<span class="ap-sched-instr-label">Standing instruction</span>',
                '<span id="apSchedInstr"></span>',
              '</div>',
              '<div class="ap-sched-last" id="apSchedLast" hidden></div>',
              '<div class="ap-sched-state" id="apSchedState" hidden></div>',
            '</div>',

            '<div class="ap-sched-empty" id="apSchedEmpty" hidden>',
              'No schedule set. This ' + esc(AGENT_LABEL) + ' runs only when you ' + (DECK ? LAUNCH_WORDS : 'launch it from the Run tab') + '.',
            '</div>',

            '<div class="ap-sched-actions" id="apSchedViewActions" hidden>',
              '<button type="button" class="ap-sched-btn ghost" id="apSchedEditBtn">Edit schedule</button>',
              /* Pause beside Remove, because they answer the same wish — stop
                 this — and only one of them keeps the instruction. Resume takes
                 Pause's place while the schedule is paused. */
              '<button type="button" class="ap-sched-btn ghost" id="apSchedPauseBtn">Pause</button>',
              '<button type="button" class="ap-sched-btn" id="apSchedResumeBtn" hidden>Resume</button>',
              '<button type="button" class="ap-sched-btn danger" id="apSchedDeleteBtn">Remove</button>',
            '</div>',

            /* The confirmation says what removal costs BEFORE it happens:
               deleting takes the instruction with it, and Pause is the way to
               stop a schedule without losing it. Someone should not find that
               out by losing a prompt they wrote. */
            '<div class="ap-sched-confirm" id="apSchedConfirm" hidden>',
              'Remove this schedule? The standing instruction is not kept — it is deleted with ',
              'the schedule, so you would have to write it again. To stop it for a while and ',
              'keep the instruction, choose Pause instead.',
              '<div class="ap-sched-actions">',
                '<button type="button" class="ap-sched-btn danger" id="apSchedConfirmBtn">Remove schedule and instruction</button>',
                '<button type="button" class="ap-sched-btn ghost" id="apSchedCancelDeleteBtn">Keep it</button>',
              '</div>',
            '</div>',

            '<div class="ap-sched-form" id="apSchedForm" hidden>',
              '<div class="ap-sched-grid">',
                '<div class="ap-sched-field">',
                  '<label class="ap-sched-label" for="apSchedTask">Task to run</label>',
                  /* This page's own task list, from AGENT_PROFILE_CONFIG. It is
                     what makes a Sales schedule different from an SEO one
                     without this control being written eighteen times. */
                  '<select class="ap-select" id="apSchedTask">' + taskTypeOptions() + '</select>',
                '</div>',
                '<div class="ap-sched-field">',
                  '<label class="ap-sched-label" for="apSchedCadence">How often</label>',
                  '<select class="ap-select" id="apSchedCadence">',
                    '<option value="daily">Every day</option>',
                    '<option value="weekly">Every week</option>',
                    '<option value="monthly">Every month</option>',
                  '</select>',
                '</div>',
                '<div class="ap-sched-field" id="apSchedDowField" hidden>',
                  '<label class="ap-sched-label" for="apSchedDow">Day of week</label>',
                  '<select class="ap-select" id="apSchedDow">' + dayOfWeekOptions() + '</select>',
                '</div>',
                '<div class="ap-sched-field" id="apSchedDomField" hidden>',
                  '<label class="ap-sched-label" for="apSchedDom">Day of month</label>',
                  '<select class="ap-select" id="apSchedDom">' + dayOfMonthOptions() + '</select>',
                '</div>',
                '<div class="ap-sched-field">',
                  /* UTC IS SAID ON THE CONTROL, not left to be assumed. The
                     column is hour_utc and the server does no conversion, so a
                     label reading only "Hour" would be read as local time by
                     everyone not in UTC and the run would land hours off. */
                  '<label class="ap-sched-label" for="apSchedHour">Hour (UTC)</label>',
                  '<select class="ap-select" id="apSchedHour">' + hourOptions() + '</select>',
                '</div>',
              '</div>',
              '<div class="ap-sched-field" style="margin-top:10px">',
                '<label class="ap-sched-label" for="apSchedPrompt">Standing instruction</label>',
                '<textarea class="ap-textarea" id="apSchedPrompt"',
                  ' placeholder="What should the ' + esc(AGENT_LABEL) + ' do each time this runs?"></textarea>',
                '<div class="ap-sched-hint">',
                  'Required. This exact text is what the ' + esc(AGENT_LABEL) + ' is asked to do on ',
                  'every run, so write it as a standing instruction rather than a one-off note.',
                '</div>',
              '</div>',
              '<div class="ap-sched-actions">',
                '<button type="button" class="ap-sched-btn" id="apSchedSaveBtn">Save schedule</button>',
                '<button type="button" class="ap-sched-btn ghost" id="apSchedCancelBtn" hidden>Cancel</button>',
              '</div>',
            '</div>',

            '<div class="ap-sched-msg" id="apSchedMsg"></div>',
          '</div>',

          /* The tools are drawn in the Run card above (none on the command deck). */
        '</div>',
      '</div>',

      /* ── 2. Live status ── REMOVED (Nov 11 2026, agent tabs) on every page:
         the Live Activity strip's Now card under the page header already says
         what the agent is doing, once (the command deck never had one). */

      /* ── 3. Stats + weekday chart. ONE STATS TRUTH: every figure here is
         this agent's GET /api/agents/<type>/live (renderLiveStats), the same
         ai_tasks count, dry runs left out, as the panel under the header. ── */
      '<div class="ap-section" id="apStatsSection">',
        '<div class="ap-card">',
          '<h2 class="ap-section-label">Agent Stats</h2>',
          '<div class="ap-stats-row">',
            '<div class="ap-stat">',
              '<div class="ap-stat-label">Runs, last 7 days</div>',
              '<div class="ap-stat-val" id="apStatTotal" style="color:' + esc(accentRgb) + '">—</div>',
            '</div>',
            '<div class="ap-stat">',
              '<div class="ap-stat-label">Completed</div>',
              '<div class="ap-stat-val" id="apStatDone" style="color:#4ade80">—</div>',
            '</div>',
            '<div class="ap-stat">',
              '<div class="ap-stat-label">Failed</div>',
              '<div class="ap-stat-val" id="apStatFailed" style="color:#f87171">—</div>',
            '</div>',
            '<div class="ap-stat">',
              '<div class="ap-stat-label">Last run</div>',
              '<div class="ap-stat-val" id="apStatLast" style="font-size:.78rem;color:#c4b5fd">—</div>',
            '</div>',
          '</div>',
          '<div class="ap-chart" id="apChart" hidden></div>',
          '<div class="ap-chart-labels" id="apChartDays" hidden></div>',
          '<p class="ap-chart-empty" id="apChartEmpty">Loading this week…</p>',
          '<p class="ap-stats-note">This agent’s runs in the last 7 days, dry runs left out: the same count as the panel under the page header.</p>',
        '</div>',
      '</div>',

      /* ── 4. Task history ── (on the command deck, the History tab's compact
         list, scripts/bf-exec-deck.js, replaces these full-text cards) */
      DECK ? '' : [
      '<div class="ap-section">',
        '<div class="ap-card">',
          '<h2 class="ap-section-label">Task History</h2>',
          '<div id="apHistory"><div class="ap-empty-state">Loading history…</div></div>',
        '</div>',
      '</div>'
      ].join(""),

      /* ── 4b. How this agent learns from you: score, examples, preferences ── */
      learningSectionHtml(),

      /* ── 5. Approval queue (social drafts only) ── */
      HAS_SOCIAL_DRAFTS ? (
        '<div class="ap-section">' +
          '<div class="ap-card">' +
            '<h2 class="ap-section-label">Approval Queue</h2>' +
            '<div id="apApprovalQueue"><div class="ap-queue-empty">Loading your approval queue…</div></div>' +
          '</div>' +
        '</div>'
      ) : ""
    ].join("");

    var reportsGrid = document.getElementById("reportsGrid");
    if (reportsGrid) {
      reportsGrid.insertAdjacentHTML("beforebegin", html);
    } else {
      page.insertAdjacentHTML("beforeend", html);
    }

    /* expand/collapse delegation on history container */
    var histEl = document.getElementById("apHistory");
    if (histEl) {
      histEl.addEventListener("click", function (e) {
        var target = e.target;
        while (target && target !== histEl) {
          if (target.className && target.className.indexOf("ap-hist-expand") !== -1) {
            var item = target.parentNode;
            var fullEl = item.querySelector ? item.querySelector(".ap-hist-full") : null;
            if (fullEl) {
              var isHidden = fullEl.style.display !== "block";
              fullEl.style.display = isHidden ? "block" : "none";
              target.textContent = isHidden ? "Hide response ▴" : "Show full response ▾";
            }
            return;
          }
          target = target.parentNode;
        }
      });
    }

    var launchBtn = document.getElementById("apLaunchBtn");
    if (launchBtn && !DECK) launchBtn.addEventListener("click", launchTask);

    // The tab folders (none on the command deck, which has its own); before the tools bind, so #tool=<id> finds its tab.
    agTabs = buildAgentTabs(page) || agTabs;

    /* The deck's tabs hold what is left of this card and the two below it:
       Settings takes Autonomous mode, Scheduled runs and "How this agent
       learns", History takes Agent Stats. Moved, not redrawn, so every
       listener bound below still holds. */
    if (DECK) {
      [["apSettingsSection", "deckSettings"], ["apStatsSection", "deckStats"], ["apLearnSection", "deckSettings"]].forEach(function (pair) {
        var node = document.getElementById(pair[0]), slot = document.getElementById(pair[1]);
        if (node && slot && slot.appendChild) slot.appendChild(node);
      });
    }

    var autoToggle = document.getElementById("apAutoToggle");
    if (autoToggle) {
      autoToggle.addEventListener("change", function () {
        saveAutonomy(autoToggle.checked === true);
      });
    }

    bindSchedule();
    bindTools();
    bindLearning();
    /* Returns null, and adds nothing to the page, on a browser without the API. */
    bindDictation();

    renderAutonomy();
    loadAutonomy();
    renderSchedule();
    loadSchedule();
    // The deck's History tab reads the runs itself (scripts/bf-exec-deck.js).
    if (!DECK) loadHistory();
    loadLearning();
    loadPlatformLearning();
    if (HAS_SOCIAL_DRAFTS) loadApprovalQueue();
    loadBusinessContext();
    loadLastRun();
    liveMount();
  }

  /* ══ AGENT TABS (Nov 11 2026, agent tabs) ════════════════════════════════
     Every agent page but the command deck is one scripts/bf-tabs.js panel, as
     the dashboard's Command Center is. Above it, unchanged: the back link, the
     header, the Live Activity strip and the Refresh Data / Open Dashboard row.
     In it, the sections are MOVED, not redrawn, so every listener holds:
       Run       the launcher, Saved Prompts and this agent's tools (#apRunSection)
       Schedule  Autonomous mode and Scheduled runs (#apScheduleSection)
       Activity  Agent Stats, Task History, and the Approval Queue where drafts are
       Learning  "How this agent learns from you" (#apLearnSection)
       Business  the Business Profile Context card
       and, only where AGENT_PROFILE_CONFIG.specificTab = { name, sectionIds }
       says so, one tab of the page's own sections, in that order.
     Hashes #ag-<tab>; the last tab in this browser tab is sessionStorage
     bf_ag_tab_<agent> (try/catch, in bf-tabs.js); the default is Run. A link to
     anything inside a tab (#ap-live-schedule, #tool=<id>, Recent runs' "Open
     ...") opens that tab first. Without bf-tabs.js (an old cached copy, a
     stubbed page) nothing moves and every section stays where it was drawn. */
  var AG_TABS = [{ key: "run", name: "Run" }, { key: "schedule", name: "Schedule" }, { key: "activity", name: "Activity" }, { key: "learning", name: "Learning" }, { key: "business", name: "Business" }];
  var SPECIFIC_TAB = cfg.specificTab && cfg.specificTab.name && Array.isArray(cfg.specificTab.sectionIds) && cfg.specificTab.sectionIds.length ? cfg.specificTab : null;
  var AG_TAB_KEY = "bf_ag_tab_" + AGENT_TYPE;
  var agTabs = null;

  function agTabKey(name) { return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  function sectionOf(id, cls) { var n = document.getElementById(id); return n && n.closest ? n.closest(cls) : null; }

  // What each tab holds, found now; a page's own section that is drawn later is adopted when it appears.
  function agTabSections(key) {
    if (key === "run") return [document.getElementById("apRunSection")];
    if (key === "schedule") return [document.getElementById("apScheduleSection")];
    if (key === "activity") return [document.getElementById("apStatsSection"), sectionOf("apHistory", ".ap-section"), sectionOf("apApprovalQueue", ".ap-section")];
    if (key === "learning") return [document.getElementById("apLearnSection")];
    if (key === "business") return [sectionOf("businessContextGrid", ".context-card")];
    return SPECIFIC_TAB.sectionIds.map(function (id) { return document.getElementById(id); });
  }

  function buildAgentTabs(page) {
    if (DECK || !window.BFTabs || typeof window.BFTabs.create !== "function" || document.getElementById("agTabs")) return null;
    var tabs = AG_TABS.slice();
    if (SPECIFIC_TAB) tabs.push({ key: agTabKey(SPECIFIC_TAB.name), name: String(SPECIFIC_TAB.name), specific: true });
    var holder = document.createElement("section");
    holder.id = "agTabs";
    holder.className = "ag-tabs";
    holder.setAttribute("aria-label", AGENT_LABEL);
    // Kept with the markup, like the strip's: the stylesheet in <head> stays as it was. Hidden means hidden.
    var style = document.createElement("style");
    style.textContent =
      "#agTabs{margin-top:28px}" +
      "#agTabs .ag-panel[hidden],#agTabs .deck-panel[hidden]{display:none !important}" +
      "#agTabs .ag-panel > :first-child{margin-top:0}" +
      "#apScheduleSection .ap-auto{margin-top:0;padding-top:0;border-top:0}" +
      /* PH1 (Nov 19 2026): on a phone the Run, Schedule, Activity and Learning tabs are one row that scrolls sideways, its
         right edge fading out (a mask) so a cut tab reads as "more this way"; the row's end padding lets the last tab
         scroll clear of the fade. Desktop unchanged. */
      "@media (max-width:760px){#agTabs .deck-tabs-scroll{padding-inline-end:32px;scroll-padding-inline:0 32px;" +
        "-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 32px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 32px),transparent)}}";
    holder.appendChild(style);
    var list = document.createElement("div");
    list.className = "deck-tabs deck-tabs-scroll";
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", AGENT_LABEL + " sections");
    holder.appendChild(list);
    tabs.forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "deck-tab";
      b.id = "agTab-" + t.key;
      b.setAttribute("data-ag-tab", t.key);
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", "agPanel-" + t.key);
      b.setAttribute("aria-selected", "false");
      b.setAttribute("tabindex", "-1");
      b.textContent = t.name;
      list.appendChild(b);
    });
    tabs.forEach(function (t) {
      var p = document.createElement("div");
      p.className = "deck-panel ag-panel";
      p.id = "agPanel-" + t.key;
      p.setAttribute("role", "tabpanel");
      p.setAttribute("aria-labelledby", "agTab-" + t.key);
      p.setAttribute("tabindex", "0");
      p.hidden = true;
      holder.appendChild(p);
    });
    // Under the Refresh Data / Open Dashboard row; else under the strip; else at the page's end.
    var toolbar = page.querySelector(".toolbar"), strip = document.getElementById("apLive");
    var after = toolbar || strip;
    if (after && after.parentNode) after.parentNode.insertBefore(holder, after.nextSibling);
    else page.appendChild(holder);

    function fill() {
      tabs.forEach(function (t) {
        var panel = document.getElementById("agPanel-" + t.key);
        agTabSections(t.key).forEach(function (n) { if (n && panel) panel.appendChild(n); });
      });
    }
    fill();
    // A page's own section drawn after this (Email's sequences) joins its tab in its configured place.
    if (SPECIFIC_TAB && typeof window.MutationObserver === "function") {
      var waiting = SPECIFIC_TAB.sectionIds.filter(function (id) { return !document.getElementById(id); });
      if (waiting.length) {
        var obs = new MutationObserver(function () {
          if (!waiting.some(function (id) { return document.getElementById(id); })) return;
          fill();
          waiting = waiting.filter(function (id) { return !document.getElementById(id); });
          if (!waiting.length) obs.disconnect();
        });
        obs.observe(page, { childList: true, subtree: true });
      }
    }

    var api = window.BFTabs.create({
      root: holder,
      tabs: tabs.map(function (t) { return t.key; }),
      attr: "data-ag-tab",
      tabId: function (n) { return "agTab-" + n; },
      panelId: function (n) { return "agPanel-" + n; },
      hash: function (n) { return "#ag-" + n; },
      nameOf: function (h) { var m = /^ag-([a-z0-9-]+)$/.exec(h); return m ? m[1] : null; },
      storage: { kind: "session", key: AG_TAB_KEY },
      fallback: "run",
      // #tool=<id> opens Run; a hash naming anything inside a tab opens that tab and brings it into view.
      extraRoute: function (h, tabsApi) {
        if (/^tool=/.test(h)) { tabsApi.select("run", { hash: false }); return true; }
        var target = null;
        try { target = document.getElementById(decodeURIComponent(h)); } catch (e) { target = null; }
        var k = target ? tabsApi.tabHolding(target) : null;
        if (!k) return false;
        tabsApi.select(k, { hash: false });
        if (target.scrollIntoView) target.scrollIntoView({ block: "center" });
        return true;
      }
    });
    // An in-page link to something in another tab opens that tab before the browser looks for it.
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href^='#']") : null;
      if (!a) return;
      var id = a.getAttribute("href").slice(1), target = null;
      try { target = id ? document.getElementById(decodeURIComponent(id)) : null; } catch (err) { target = null; }
      if (target) revealInTab(target);
    }, true);
    api.route();
    return api;
  }

  // Open the tab that holds a node (a no-op on the command deck, which reveals its own, and without tabs).
  function revealInTab(node) {
    var k = agTabs && node ? agTabs.tabHolding(node) : null;
    if (k && k !== agTabs.current()) agTabs.select(k, { push: true });
  }

  /* ══ AUTONOMY ═══════════════════════════════════════════════════════════
     GET and PUT /api/agent-autonomy, scoped to this page's AGENT_TYPE.

     THREE STATES, AND THE THIRD IS THE POINT. autonomyState is true, false, or
     null — and null is not a synonym for false. This switch decides whether an
     agent goes and does things on its own, so a read that failed must not be
     rendered as "off": that is a confident claim about whether something is
     running unattended, made from no information. The control stays disabled
     and visibly unknown until the server has actually answered. */
  var autonomyState  = null;
  var autonomySaving = false;

  /* Keeps the HTTP status AND whether the body actually parsed. Both matter, and
     a `.catch` that collapses a parse failure into `{}` loses both: the status
     is then missing from the failure message, and — far worse — an unparseable
     body becomes indistinguishable from a successful read that returned nothing.
     See the `parsed` checks in loadAutonomy and loadSchedule for why that
     distinction is the whole point on both of these controls.

     Shared by both rather than copied into each: they make the same request
     shape for the same reason, and a second copy is a second place for the
     parse-failure handling to drift. */
  function readJsonResult(r) {
    return r.json().then(
      function (d) { return { ok: r.ok, status: r.status, data: d,  parsed: true  }; },
      function ()  { return { ok: r.ok, status: r.status, data: {}, parsed: false }; }
    );
  }

  /* ALWAYS says what could not be loaded, with the server's reason added rather
     than substituted. The reason on its own ("unauthorized", "boom", a bare
     status) does not tell anyone WHICH thing failed, or that the control beside
     it is therefore not reporting anything — and on controls that say whether an
     agent acts unattended, "unauthorized" next to a switch is not an adequate
     account of why the switch cannot be trusted.

     `claim` is the sentence that names what is NOT being asserted, which differs
     per control: the toggle is not showing whether it is on, the schedule is not
     showing whether one exists. */
  function loadFailMsg(subject, claim, detail) {
    var base = subject + " could not be loaded — " + claim + ". Reload to try again.";
    return detail ? base + " (" + detail + ")" : base;
  }

  /* Flagged rather than recognised by its text downstream: the catches below have
     to tell an already-framed failure from a raw transport rejection, and doing
     that by matching on the message would break the moment the wording changed. */
  function loadFail(subject, claim, detail) {
    var e = new Error(loadFailMsg(subject, claim, detail));
    e.framed = true;
    return e;
  }

  /* A FAILED LOAD, SAID WHERE THE DATA WOULD HAVE BEEN, WITH A WAY TO TRY
     AGAIN. The three list loaders below used to turn a failed request into an
     empty list ("No drafts in queue yet", "No tasks run yet", zeroed stats) or
     into nothing at all, so a failure read as an account with no activity.

     The note goes ABOVE whatever is already in the container rather than
     replacing it: rows drawn by an earlier successful load were true when
     drawn. Only a placeholder that claims emptiness is cleared first. Any
     earlier note is removed, so there is only ever one.

     The retry never stays disabled. With no session it says so and stays
     usable — the loaders return before fetching without a token, and nothing
     would redraw it. Otherwise every loader redraws its container when it
     finishes, success, emptiness and failure alike, which replaces this
     button; and a synchronous throw re-enables it. */
  function showLoadFailure(container, message, retry, opts) {
    if (!container) return;
    opts = opts || {};
    removeLoadFailure(container);
    if (opts.clearIf && container.querySelector(opts.clearIf) && !(opts.keepIf && container.querySelector(opts.keepIf))) {
      container.innerHTML = "";
    }
    var wrap = document.createElement("div");
    wrap.className = "ap-load-fail";
    if (opts.spanGrid) wrap.style.gridColumn = "1 / -1";
    var msg = document.createElement("div");
    msg.className = "ap-msg err";
    msg.textContent = message;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ap-btn";
    btn.textContent = "Try again";
    btn.addEventListener("click", function () {
      if (!tok()) {
        msg.textContent = "Your session has ended — sign in again to load this.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Retrying…";
      try {
        retry();
      } catch (e) {
        btn.disabled = false;
        btn.textContent = "Try again";
      }
    });
    wrap.appendChild(msg);
    wrap.appendChild(btn);
    container.insertBefore(wrap, container.firstChild);
  }

  function removeLoadFailure(container) {
    var old = container && container.querySelector(".ap-load-fail");
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }

  // A non-2xx is a failure, not an empty answer.
  function okJson(r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }

  var AUTO_SUBJECT = "Autonomous mode";
  var AUTO_CLAIM   = "this switch is not showing whether it is on";

  function setAutoMsg(text, cls) {
    var el = document.getElementById("apAutoMsg");
    if (!el) return;
    el.textContent = text || "";
    el.className = "ap-auto-msg" + (cls ? " " + cls : "");
  }

  function renderAutonomy() {
    var input = document.getElementById("apAutoToggle");
    var wrap  = document.getElementById("apAutoSwitch");
    if (!input || !wrap) return;

    if (autonomyState === null) {
      // Unknown. Never checked, never merely "off" — see the .unknown style.
      input.checked  = false;
      input.disabled = true;
      wrap.className = "ap-auto-switch unknown";
      return;
    }

    input.checked  = autonomyState === true;
    input.disabled = autonomySaving;
    wrap.className = "ap-auto-switch";
  }

  function loadAutonomy() {
    var token = tok();

    if (!token) {
      autonomyState = null;
      renderAutonomy();
      setAutoMsg("Sign in to change this setting.", "");
      return;
    }

    setAutoMsg("Checking…", "");

    fetch(API_URL + "/api/agent-autonomy", {
      headers: { "Authorization": "Bearer " + token }
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok) {
          throw loadFail(AUTO_SUBJECT, AUTO_CLAIM, (res.data && res.data.error) || ("HTTP " + res.status));
        }

        /* AN UNREADABLE BODY IS NOT AN EMPTY LIST. This used to fall back to
           `[]` whenever the payload was missing or unparseable, which then took
           the no-row branch below and rendered a confident, interactive "Off" —
           the one thing this control must never do on a read that did not
           actually succeed. A 200 can carry something that is not the expected
           JSON (a proxy or gateway interstitial, a truncated body), and "I could
           not read the answer" is not the same statement as "the server says
           there is no row".

           The distinction is exactly `autonomy` being a real array: `[]` IS an
           answer and means off (see below), whereas an absent or non-array
           `autonomy`, or a body that never parsed, is no answer at all and has
           to stay unknown. */
        if (!res.parsed || !res.data || !Array.isArray(res.data.autonomy)) {
          throw loadFail(AUTO_SUBJECT, AUTO_CLAIM, "unexpected response");
        }

        var rows = res.data.autonomy;
        var row = null;

        for (var i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].agent_type === AGENT_TYPE) { row = rows[i]; break; }
        }

        /* NO ROW IS A REAL ANSWER, and the only place null is not. Migration
           064 is explicit that the absence of a row means disabled and that no
           job may default a missing row to enabled, so "not found" here is the
           server telling us it is off — unlike a failed request, which tells
           us nothing. */
        autonomyState = row ? row.enabled === true : false;
        renderAutonomy();
        setAutoMsg(autonomyState ? "On — this agent can start its own tasks." : "Off — this agent only runs when you launch it.", "");
      })
      .catch(function (error) {
        /* LEFT DISABLED AND UNKNOWN. Not defaulted to off, not left looking
           switchable. Someone who reads a greyed-out switch in the off
           position concludes the agent is idle; if the read failed because the
           network blinked and the agent is in fact enabled, that conclusion is
           wrong in the direction that matters. */
        autonomyState = null;
        renderAutonomy();
        /* The thrown messages above are already framed by loadFailMsg; a
           transport rejection (no response at all) arrives here unframed, so it
           gets the same framing rather than surfacing a bare "Failed to fetch". */
        setAutoMsg(
          error && error.framed
            ? error.message
            : loadFailMsg(AUTO_SUBJECT, AUTO_CLAIM, error && error.message),
          "err"
        );
      });
  }

  function saveAutonomy(next) {
    var token = tok();
    if (!token) return;

    var previous = autonomyState;

    autonomySaving = true;
    autonomyState  = next;
    renderAutonomy();
    setAutoMsg("Saving…", "");

    fetch(API_URL + "/api/agent-autonomy", {
      method: "PUT",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      // A real boolean, never a string. The backend rejects "true" with a 400
      // precisely because a string would be truthy, and it is right to.
      body: JSON.stringify({ agent_type: AGENT_TYPE, enabled: next === true })
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok) {
          /* res.status is real here because readJsonResult carries it through. It
             did not when this object was built inline as { ok, data }, so an
             error body without an `error` field produced the message "could not
             be saved (HTTP undefined)". */
          throw new Error((res.data && res.data.error) || ("The setting could not be saved (HTTP " + res.status + ")."));
        }

        autonomySaving = false;
        renderAutonomy();
        setAutoMsg(next ? "On — this agent can start its own tasks." : "Off — this agent only runs when you launch it.", "ok");
      })
      .catch(function (error) {
        /* PUT BACK WHERE IT WAS. A switch that moves on screen and does not
           persist is worse than one that refuses to move: the next person to
           look at it reads the wrong answer off the control itself, and there
           is nothing on the page to contradict it. Reverting to `previous`
           rather than to !next keeps the unknown state unknown if that is
           where it started. */
        autonomySaving = false;
        autonomyState  = previous;
        renderAutonomy();
        setAutoMsg((error && error.message) || "That change could not be saved.", "err");
      });
  }

  /* ══ SCHEDULE ═══════════════════════════════════════════════════════════
     GET, PUT and DELETE /api/agent-schedules, scoped to this page's AGENT_TYPE.

     THE SAME THREE STATES AS THE TOGGLE, for the same reason. scheduleState is
     null, SCHED_NONE, or a row object:

       null        the read failed. NOT a synonym for "no schedule".
       SCHED_NONE  the read succeeded and this agent has no schedule.
       object      the read succeeded and this is the schedule.

     Collapsing the first two is the failure that matters here, and it is worse
     than it looks: someone with a schedule who is told they have none will write
     another, the PUT upserts on (user_id, agent_type), and the row they could not
     read is overwritten by the one they just created. What they believe and what
     exists diverge with no error anywhere — and the instruction they had written
     is gone. So a failed read leaves the controls disabled and visibly unknown,
     and says so. */
  var SCHED_NONE = "none";

  var SCHED_SUBJECT = "The schedule";
  var SCHED_CLAIM   = "this is not showing whether one exists";

  var scheduleState    = null;
  var scheduleEditing  = false;
  var scheduleSaving   = false;
  var scheduleDeleting = false;
  var scheduleConfirmingDelete = false;
  var schedulePausing  = false;
  /* GET's subscription_active: true, false, or null when the server could not
     read the plan. Only false says the schedule is waiting for it. */
  var scheduleSubscriptionActive = null;

  /* The words the card uses for each state, in one place. */
  var SCHED_WORDS = {
    pausedOwner:    "Paused. It will not run until you press Resume. The instruction, the days and the time are kept.",
    pausedFailures: function (n) {
      return "Paused after " + n + " failed runs in a row. It will not run again until you press Resume.";
    },
    lapsed:         "Paused while your subscription is inactive. Resumes automatically when it's active again.",
    pausedTrigger:  "Paused by one of your triggers. It will not run until you press Resume."
  };

  /* A timestamp in the viewer's own time. last_attempt_at is a full instant,
     unlike last_run_on, so new Date is right here. */
  function fmtWhen(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || "");
    try {
      return d.toLocaleString(undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return d.toISOString();
    }
  }

  /* The last run, as the runner recorded it: when, how it went, why in the
     server's own words, and the task when one was queued. A row from before
     the runner recorded outcomes has only last_run_on, and says only that. */
  function renderScheduleLast(lastEl, row) {
    lastEl.textContent = "";
    lastEl.className = "ap-sched-last";
    if (row.last_run_status && row.last_attempt_at) {
      var text = "Last run: " + fmtWhen(row.last_attempt_at) + " — ";
      if (row.last_run_status === "succeeded") {
        text += "succeeded.";
      } else if (row.last_run_status === "failed") {
        text += "failed. " + (row.last_error || "No reason was recorded.");
        lastEl.className = "ap-sched-last failed";
      } else {
        text += (row.last_error || "skipped.");
      }
      lastEl.appendChild(document.createTextNode(text));
      /* A run that did not go ahead: "Why?" opens the decisions the runner
         recorded for this schedule (scripts/bf-why.js). */
      if (row.last_run_status !== "succeeded" && row.id) {
        lastEl.appendChild(document.createTextNode(" "));
        var why = document.createElement("button");
        why.type = "button";
        why.className = "bf-why-link";
        why.setAttribute("data-bf-why", "schedule:" + row.id);
        why.setAttribute("aria-label", "Why did this run, or not run?");
        why.textContent = "Why?";
        lastEl.appendChild(why);
      }
      if (row.last_run_status === "succeeded" && row.last_task_id) {
        lastEl.appendChild(document.createTextNode(" "));
        var link = document.createElement("a");
        link.href = "/run.html?id=" + encodeURIComponent(row.last_task_id);
        link.textContent = "Open the task";
        lastEl.appendChild(link);
      }
      show(lastEl, true);
    } else if (row.last_run_on) {
      /* A fact about what happened, not a status. "Last ran on 9th September
         2026" is a record; "Active" or "Healthy" would be a claim about the
         present that this row cannot support. */
      lastEl.textContent = "Last ran on " + fmtDateOnly(row.last_run_on) + ".";
      show(lastEl, true);
    } else {
      show(lastEl, false);
    }
  }

  /* Why the schedule is waiting, when it is. Both can be true at once, and
     then both are said: Resume alone would not make a lapsed schedule run. */
  function renderScheduleState(stateEl, row) {
    var lines = [];
    if (row.paused === true) {
      lines.push(row.paused_reason === "failures"
        ? SCHED_WORDS.pausedFailures(row.consecutive_failures || 3)
        : row.paused_reason === "trigger" ? SCHED_WORDS.pausedTrigger : SCHED_WORDS.pausedOwner);
    }
    if (scheduleSubscriptionActive === false) lines.push(SCHED_WORDS.lapsed);
    stateEl.textContent = lines.join(" ");
    show(stateEl, lines.length > 0);
  }

  function setSchedMsg(text, cls) {
    var el = document.getElementById("apSchedMsg");
    if (!el) return;
    el.textContent = text || "";
    el.className = "ap-sched-msg" + (cls ? " " + cls : "");
  }

  function schedEl(id) { return document.getElementById(id); }

  function show(el, visible) { if (el) el.hidden = !visible; }

  /* Only the cadence's own day field is shown. Both are in the markup so the
     values survive a cadence change while the form is open, but only one is ever
     visible and — see scheduleFormPayload — only one is ever sent. */
  function syncSchedDayFields() {
    var cadenceEl = schedEl("apSchedCadence");
    var cadence = cadenceEl ? cadenceEl.value : "daily";
    show(schedEl("apSchedDowField"), cadence === "weekly");
    show(schedEl("apSchedDomField"), cadence === "monthly");
  }

  function setSchedFormDisabled(disabled) {
    ["apSchedTask", "apSchedCadence", "apSchedDow", "apSchedDom", "apSchedHour",
     "apSchedPrompt", "apSchedSaveBtn"].forEach(function (id) {
      var el = schedEl(id);
      if (el) el.disabled = disabled;
    });
  }

  /* Writes the form from a row, or from defaults when there is no row. Called
     only when the form is OPENED — never from renderSchedule — so that a failed
     save cannot wipe what the person had just typed while telling them it did
     not save. */
  function fillScheduleForm(row) {
    var taskEl    = schedEl("apSchedTask");
    var cadenceEl = schedEl("apSchedCadence");
    var dowEl     = schedEl("apSchedDow");
    var domEl     = schedEl("apSchedDom");
    var hourEl    = schedEl("apSchedHour");
    var promptEl  = schedEl("apSchedPrompt");
    if (!taskEl || !cadenceEl || !hourEl || !promptEl) return;

    if (row) {
      /* A stored task this page no longer offers would otherwise leave the
         select on its first option — showing a different task from the one that
         is actually scheduled. Added as an option so the form states the truth. */
      if (row.task_type && !Array.prototype.some.call(taskEl.options, function (o) {
        return o.value === row.task_type;
      })) {
        var opt = document.createElement("option");
        opt.value = row.task_type;
        opt.textContent = row.task_type + " (not offered on this page)";
        taskEl.appendChild(opt);
      }
      taskEl.value    = row.task_type || (TASK_TYPES[0] && TASK_TYPES[0].value) || "general";
      cadenceEl.value = row.cadence || "daily";
      hourEl.value    = String(row.hour_utc == null ? 7 : row.hour_utc);
      promptEl.value  = row.prompt || "";
      if (dowEl) dowEl.value = String(row.day_of_week == null ? 1 : row.day_of_week);
      if (domEl) domEl.value = String(row.day_of_month == null ? 1 : row.day_of_month);
    } else {
      taskEl.value    = (TASK_TYPES[0] && TASK_TYPES[0].value) || "general";
      cadenceEl.value = "daily";
      /* 7 matches the column default, so the form agrees with what the server
         would have chosen rather than quietly proposing a different hour. */
      hourEl.value    = "7";
      promptEl.value  = "";
      if (dowEl) dowEl.value = "1";
      if (domEl) domEl.value = "1";
    }
    syncSchedDayFields();
  }

  function renderSchedule() {
    var unknownEl = schedEl("apSchedUnknown");
    var summaryEl = schedEl("apSchedSummary");
    var emptyEl   = schedEl("apSchedEmpty");
    var formEl    = schedEl("apSchedForm");
    var viewEl    = schedEl("apSchedViewActions");
    var confirmEl = schedEl("apSchedConfirm");
    var cancelEl  = schedEl("apSchedCancelBtn");
    if (!unknownEl || !summaryEl || !emptyEl || !formEl) return;

    /* UNKNOWN. Nothing is asserted and nothing is editable: a disabled form
       beside a blank summary would read as "no schedule yet", which is exactly
       the claim a failed read cannot make. */
    if (scheduleState === null) {
      show(unknownEl, true);
      show(summaryEl, false);
      show(emptyEl, false);
      show(formEl, false);
      show(viewEl, false);
      show(confirmEl, false);
      setSchedFormDisabled(true);
      return;
    }

    show(unknownEl, false);
    setSchedFormDisabled(scheduleSaving || scheduleDeleting);

    var hasSchedule = scheduleState !== SCHED_NONE;

    if (hasSchedule) {
      schedEl("apSchedWhen").textContent  = scheduleSentence(scheduleState);
      schedEl("apSchedInstr").textContent = scheduleState.prompt || "";
      var lastEl = schedEl("apSchedLast");
      if (lastEl) renderScheduleLast(lastEl, scheduleState);
      var stateEl = schedEl("apSchedState");
      if (stateEl) renderScheduleState(stateEl, scheduleState);
    }

    var isPaused = hasSchedule && scheduleState.paused === true;
    show(schedEl("apSchedPauseBtn"),  hasSchedule && !isPaused);
    show(schedEl("apSchedResumeBtn"), isPaused);
    ["apSchedPauseBtn", "apSchedResumeBtn", "apSchedEditBtn", "apSchedDeleteBtn"].forEach(function (id) {
      var b = schedEl(id);
      if (b) b.disabled = schedulePausing || scheduleDeleting;
    });

    show(summaryEl, hasSchedule && !scheduleEditing);
    /* Shown whenever there is no schedule, INCLUDING while the create form is
       open — the form is open in that state by default, and gating this line on
       the form being closed hid the only thing distinguishing "none" from
       "unknown". A create form on its own does not say whether a schedule
       already exists; this line does. */
    show(emptyEl,   !hasSchedule);
    show(viewEl,    hasSchedule && !scheduleEditing && !scheduleConfirmingDelete);
    show(confirmEl, hasSchedule && scheduleConfirmingDelete && !scheduleEditing);
    show(formEl,    scheduleEditing);
    // Cancel only means something when there is a saved schedule to go back to.
    show(cancelEl,  scheduleEditing && hasSchedule);

    var confirmBtn = schedEl("apSchedConfirmBtn");
    if (confirmBtn) confirmBtn.disabled = scheduleDeleting;
  }

  function loadSchedule() {
    var token = tok();

    if (!token) {
      scheduleState = null;
      renderSchedule();
      setSchedMsg("Sign in to set a schedule.", "");
      return;
    }

    setSchedMsg("Checking…", "");

    fetch(API_URL + "/api/agent-schedules", {
      headers: { "Authorization": "Bearer " + token }
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok) {
          throw loadFail(SCHED_SUBJECT, SCHED_CLAIM,
            (res.data && res.data.error) || ("HTTP " + res.status));
        }

        /* An unreadable body is not an empty list, exactly as on the autonomy
           read. `schedules` being a real array is the test: [] is the server
           saying this account has none, while a missing or non-array `schedules`,
           or a body that never parsed, is no answer at all and stays unknown. */
        if (!res.parsed || !res.data || !Array.isArray(res.data.schedules)) {
          throw loadFail(SCHED_SUBJECT, SCHED_CLAIM, "unexpected response");
        }

        var rows = res.data.schedules;
        scheduleSubscriptionActive = typeof res.data.subscription_active === "boolean"
          ? res.data.subscription_active : null;
        var row = null;
        var i;
        for (i = 0; i < rows.length; i++) {
          if (rows[i] && rows[i].agent_type === AGENT_TYPE) { row = rows[i]; break; }
        }

        scheduleState   = row || SCHED_NONE;
        scheduleEditing = !row;   // nothing saved yet: the form IS the view
        scheduleConfirmingDelete = false;
        fillScheduleForm(row);
        renderSchedule();
        setSchedMsg(row ? "" : "", "");
      })
      .catch(function (error) {
        /* LEFT UNKNOWN AND DISABLED. Never "no schedule set": that sentence,
           shown to someone who has one, is what causes them to write a second
           instruction over the first. */
        scheduleState   = null;
        scheduleEditing = false;
        scheduleConfirmingDelete = false;
        renderSchedule();
        setSchedMsg(
          error && error.framed
            ? error.message
            : loadFailMsg(SCHED_SUBJECT, SCHED_CLAIM, error && error.message),
          "err"
        );
      });
  }

  /* The body of a PUT. Two things about it are load bearing.

     hour_utc IS ALWAYS PRESENT. The API replaces a schedule rather than patching
     one, so an absent hour_utc is not "leave the hour alone" — it is the column
     default, 07:00 UTC. A payload that omitted it would silently move somebody's
     03:00 run to the morning, and the control would then display the hour it had
     moved them to as though they had chosen it.

     ONLY THE CADENCE'S OWN DAY IS SENT. The other is left out entirely rather
     than sent as null: the server writes null into the unused column itself, and
     sending a day the cadence does not use would be stating a fact about a
     schedule that has no such day. */
  function scheduleFormPayload() {
    var cadence = schedEl("apSchedCadence").value;
    var payload = {
      agent_type: AGENT_TYPE,
      task_type:  schedEl("apSchedTask").value,
      prompt:     String(schedEl("apSchedPrompt").value || "").trim(),
      cadence:    cadence,
      hour_utc:   parseInt(schedEl("apSchedHour").value, 10)
    };
    if (cadence === "weekly")  payload.day_of_week  = parseInt(schedEl("apSchedDow").value, 10);
    if (cadence === "monthly") payload.day_of_month = parseInt(schedEl("apSchedDom").value, 10);
    return payload;
  }

  function saveSchedule() {
    var token = tok();
    if (!token) return;
    // Unknown means we do not know what we would be overwriting. Not editable.
    if (scheduleState === null) return;

    var payload = scheduleFormPayload();

    /* Checked here as well as on the server, because the server's 400 is correct
       but arrives after a round trip and reads as a failure; this reads as the
       field being required, which is what it is. */
    if (!payload.prompt) {
      setSchedMsg("Write the standing instruction first — it is what the agent will be asked to do on every run.", "err");
      return;
    }
    if (!(payload.hour_utc >= 0 && payload.hour_utc <= 23)) {
      setSchedMsg("Pick the hour this should run.", "err");
      return;
    }

    var previousState   = scheduleState;
    var previousEditing = scheduleEditing;

    scheduleSaving = true;
    renderSchedule();
    setSchedMsg("Saving…", "");

    fetch(API_URL + "/api/agent-schedules", {
      method: "PUT",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok) {
          throw new Error((res.data && res.data.error) ||
            ("The schedule could not be saved (HTTP " + res.status + ")."));
        }

        scheduleSaving = false;
        /* The server's row, not the payload, so what is displayed is what was
           stored — including the columns this form never sends. Falling back to
           the payload only if the response carried no row. */
        scheduleState   = (res.data && res.data.schedule) ? res.data.schedule : payload;
        scheduleEditing = false;
        scheduleConfirmingDelete = false;
        renderSchedule();
        setSchedMsg("Schedule saved.", "ok");
      })
      .catch(function (error) {
        /* THE PREVIOUS STATE STANDS. What is on screen must keep describing what
           the server actually holds, so a failed save leaves the old schedule —
           or the old absence of one — in place rather than adopting the edit.

           The form stays open with the typed values untouched, which is why
           fillScheduleForm is not called from here or from renderSchedule: the
           work is not lost, it is simply not claimed to have been saved. */
        scheduleSaving  = false;
        scheduleState   = previousState;
        scheduleEditing = previousEditing;
        renderSchedule();
        setSchedMsg((error && error.message) || "The schedule could not be saved.", "err");
      });
  }

  function deleteSchedule() {
    var token = tok();
    if (!token) return;
    if (scheduleState === null || scheduleState === SCHED_NONE) return;

    var previousState = scheduleState;

    scheduleDeleting = true;
    renderSchedule();
    setSchedMsg("Removing…", "");

    fetch(API_URL + "/api/agent-schedules/" + encodeURIComponent(AGENT_TYPE), {
      method: "DELETE",
      headers: { "Authorization": "Bearer " + token }
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok) {
          throw new Error((res.data && res.data.error) ||
            ("The schedule could not be removed (HTTP " + res.status + ")."));
        }

        scheduleDeleting = false;
        scheduleConfirmingDelete = false;
        scheduleState   = SCHED_NONE;
        scheduleEditing = true;       // back to the blank form, which is the view
        fillScheduleForm(null);
        renderSchedule();
        setSchedMsg("Schedule removed. The instruction was deleted with it.", "ok");
      })
      .catch(function (error) {
        /* The schedule is still there. Reverting rather than showing it gone
           matters more on a delete than anywhere else: a control that claims a
           removal that did not happen leaves an agent running on a schedule its
           owner believes they have cancelled. */
        scheduleDeleting = false;
        scheduleState    = previousState;
        scheduleConfirmingDelete = false;
        renderSchedule();
        setSchedMsg((error && error.message) || "The schedule could not be removed.", "err");
      });
  }

  /* PUT /api/agent-schedules/<agent>/pause or /resume. Only the paused state
     changes; the server answers with the row, which is what is then shown.
     A failure leaves the schedule as it was on screen, as a failed delete does:
     a control that claims a pause that did not happen leaves an agent running
     that its owner believes is stopped. */
  function setSchedulePaused(pause) {
    var token = tok();
    if (!token) return;
    if (scheduleState === null || scheduleState === SCHED_NONE) return;

    schedulePausing = true;
    renderSchedule();
    setSchedMsg(pause ? "Pausing…" : "Resuming…", "");

    fetch(API_URL + "/api/agent-schedules/" + encodeURIComponent(AGENT_TYPE) + (pause ? "/pause" : "/resume"), {
      method: "PUT",
      headers: { "Authorization": "Bearer " + token }
    })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok || !res.parsed || !res.data || !res.data.schedule) {
          throw new Error((res.data && res.data.error) ||
            ("The schedule could not be " + (pause ? "paused" : "resumed") + " (HTTP " + res.status + ")."));
        }
        schedulePausing = false;
        scheduleState = res.data.schedule;
        renderSchedule();
        setSchedMsg(pause
          ? "Schedule paused. The instruction, the days and the time are kept."
          : "Schedule resumed. It runs next at its usual time; runs missed while it was paused are not made up.", "ok");
      })
      .catch(function (error) {
        schedulePausing = false;
        renderSchedule();
        setSchedMsg((error && error.message) ||
          ("The schedule could not be " + (pause ? "paused" : "resumed") + "."), "err");
      });
  }

  function bindSchedule() {
    var pauseBtn = schedEl("apSchedPauseBtn");
    if (pauseBtn) pauseBtn.addEventListener("click", function () { setSchedulePaused(true); });
    var resumeBtn = schedEl("apSchedResumeBtn");
    if (resumeBtn) resumeBtn.addEventListener("click", function () { setSchedulePaused(false); });

    var cadenceEl = schedEl("apSchedCadence");
    if (cadenceEl) cadenceEl.addEventListener("change", syncSchedDayFields);

    var saveBtn = schedEl("apSchedSaveBtn");
    if (saveBtn) saveBtn.addEventListener("click", saveSchedule);

    var editBtn = schedEl("apSchedEditBtn");
    if (editBtn) editBtn.addEventListener("click", function () {
      if (scheduleState === null || scheduleState === SCHED_NONE) return;
      scheduleEditing = true;
      scheduleConfirmingDelete = false;
      fillScheduleForm(scheduleState);
      renderSchedule();
      setSchedMsg("", "");
    });

    var cancelBtn = schedEl("apSchedCancelBtn");
    if (cancelBtn) cancelBtn.addEventListener("click", function () {
      if (scheduleState === null || scheduleState === SCHED_NONE) return;
      scheduleEditing = false;
      fillScheduleForm(scheduleState);   // discard the edit, show what is stored
      renderSchedule();
      setSchedMsg("", "");
    });

    /* Asks first, and the asking is where the cost is stated. */
    var deleteBtn = schedEl("apSchedDeleteBtn");
    if (deleteBtn) deleteBtn.addEventListener("click", function () {
      if (scheduleState === null || scheduleState === SCHED_NONE) return;
      scheduleConfirmingDelete = true;
      renderSchedule();
      setSchedMsg("", "");
    });

    var confirmBtn = schedEl("apSchedConfirmBtn");
    if (confirmBtn) confirmBtn.addEventListener("click", deleteSchedule);

    var keepBtn = schedEl("apSchedCancelDeleteBtn");
    if (keepBtn) keepBtn.addEventListener("click", function () {
      scheduleConfirmingDelete = false;
      renderSchedule();
      setSchedMsg("", "");
    });
  }

  /* ══ AGENT TOOLS ════════════════════════════════════════════════════════
     The agent's own tools — POST /api/agents/<agentType>/<tool id> — rendered
     from the `tools` array in AGENT_PROFILE_CONFIG.

     ONE MECHANISM, NOT FOURTEEN. Each tool declares its fields and this builds
     the form, sends the body and renders the response. Nothing here knows what
     an Etsy tag limit is or what a press release contains; that lives in the
     config and in the server's answer. A tool added to the backend needs a
     config entry on one page, not a change in this file.

     THE RESULT IS THE POINT. Every one of these routes returns three kinds of
     statement and they are rendered in three visibly different voices:

       generated   what the model wrote — a draft, in prose
       measured    arithmetic the server did — counts, fits, overruns
       provenance  the split between the two, and what was never read

     A character count and a claim about what buyers want are not the same kind
     of thing, and a page that renders them identically lends the count's
     authority to the claim. That is the entire reason the backend returns them
     as separate objects, and it would be undone here by a single results box. */

  // Keys handled by their own renderer rather than as generated content.
  var TOOL_GATE_KEYS = ["ready_to_post", "ready_to_send", "contains_unverifiable_figures"];
  // task_id and persisted are the server's bookkeeping for the ai_tasks row a
  // tool run is saved to — not content, and never "written by the model".
  var TOOL_SKIP_KEYS = ["success", "task_id", "persisted"];

  /* KEYS THAT COMMENT ON THE MEASURED BLOCK, and therefore render AFTER it.

     The analytics tools return their arithmetic in `measured` and the model's
     reading of it in a separate key — `interpretation` on the funnel, `review` on
     the KPI tool. That separation is the entire point of those two tools: the
     numbers are exact and the reading is opinion about them.

     Rendered as ordinary generated content, they would appear ABOVE the panel
     they are discussing, so the first thing read would be the opinion and the
     figures would look like supporting detail underneath. On these two it is the
     other way round. So they get their own zone after the measured panel, with a
     label that says what they are, rather than being flattened into the generated
     voice alongside a draft email.

     A key listed here renders after the numbers on any tool that returns it —
     nothing here is analytics-specific. */
  var TOOL_AFTER_MEASURED_KEYS = ["interpretation", "review"];
  /* Reference material: platform limits, policy rules, standing statements. Real
     and worth showing, but it is neither the draft nor a measurement of it, so it
     gets its own quiet zone instead of competing with either. */
  var TOOL_REF_KEYS = ["constraints", "limits", "thresholds", "guides", "platform_limits",
    "platform_terms", "limitations", "rules", "statement", "clean_scan_is_not_approval",
    "suggested_tag_set_note", "suggested_tag_set_reason", "rules_checked", "outreach_note"];

  function toolDomId(toolId, suffix) {
    return "apTool_" + String(toolId).replace(/[^A-Za-z0-9]/g, "_") + (suffix ? "_" + suffix : "");
  }

  // snake_case / kebab-case to a readable label.
  function humanise(key) {
    return String(key || "")
      .replace(/[_-]+/g, " ")
      .replace(/^\s*\w/, function (c) { return c.toUpperCase(); });
  }

  function toolFieldMarkup(toolId, field) {
    var id = toolDomId(toolId, "f_" + field.name);
    /* A multiselect and a rows group have no single control to point at, so they
       get a plain label rather than one whose `for` names an element that does not
       exist — which renders as a label that does nothing when clicked. */
    var isGroup = field.type === "multiselect" || field.type === "rows";
    var label = '<label class="ap-tool-label"' + (isGroup ? "" : ' for="' + id + '"') + '>' +
      esc(field.label || humanise(field.name)) +
      (field.required ? '<span class="ap-tool-req">*</span>' : "") + '</label>';
    var hint = field.hint ? '<div class="ap-tool-hint">' + esc(field.hint) + '</div>' : "";
    var control;

    if (field.type === "textarea") {
      control = '<textarea class="ap-textarea" id="' + id + '"' +
        (field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : "") + '></textarea>';
    } else if (field.type === "select") {
      control = '<select class="ap-select" id="' + id + '">' +
        (field.noDefault ? '<option value="">Choose…</option>' : field.required ? "" : '<option value="">(not set)</option>') +
        (field.options || []).map(function (o) {
          return '<option value="' + esc(o.value) + '">' + esc(o.label || o.value) + '</option>';
        }).join("") + '</select>';
    } else if (field.type === "multiselect") {
      // The wrapper carries the field id so the group is addressable as one thing;
      // each box carries id_<n>, which is what toolPayload reads back.
      control = '<div class="ap-tool-checks" id="' + id + '">' + (field.options || []).map(function (o, i) {
        var oid = id + "_" + i;
        return '<label class="ap-tool-check"><input type="checkbox" id="' + oid + '" value="' +
          esc(o.value) + '"> ' + esc(o.label || o.value) + '</label>';
      }).join("") + '</div>';
    } else if (field.type === "checkbox") {
      control = '<label class="ap-tool-check"><input type="checkbox" id="' + id + '"' +
        (field.checkedByDefault ? " checked" : "") + '> ' + esc(field.checkboxLabel || "Yes") + '</label>';
    } else if (field.type === "number") {
      control = '<input class="ap-select" type="number" id="' + id + '"' +
        (field.min !== undefined ? ' min="' + field.min + '"' : "") +
        (field.max !== undefined ? ' max="' + field.max + '"' : "") +
        (field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : "") + '>';
    } else if (field.type === "rows") {
      /* A repeatable group — the comparables list on the Etsy pricing tool is the
         only one so far. Rendered as three blank rows with an add button; empty
         rows are dropped when the body is built, so an unused row costs nothing. */
      var cols = field.columns || [];
      var template = function (rowIndex) {
        return '<div class="ap-tool-row" style="grid-template-columns:repeat(' + cols.length +
          ',minmax(0,1fr))">' + cols.map(function (c) {
            /* A column may be a SELECT as well as a text or number input — the KPI
               review needs a per-row direction ("better when up" / "better when
               down"), and that is a choice rather than something to type.

               Extended here rather than special-cased in that tool: a row group
               that can only hold free text is a row group the next structured
               array will have to work around. The payload side needed no change,
               because it reads every [data-col] in the row and `.value` means the
               same thing on a select as on an input. */
            if (c.type === "select") {
              return '<select class="ap-select" data-col="' + esc(c.name) + '"' +
                ' title="' + esc(c.label || c.name) + '">' +
                (c.required ? "" : '<option value="">' + esc(c.label || c.name) + '</option>') +
                (c.options || []).map(function (o) {
                  return '<option value="' + esc(o.value) + '"' +
                    (o.value === c.defaultValue ? " selected" : "") + '>' +
                    esc(o.label || o.value) + '</option>';
                }).join("") + '</select>';
            }
            return '<input class="ap-select" data-col="' + esc(c.name) + '"' +
              (c.type === "number" ? ' type="number" step="any"' : ' type="text"') +
              ' placeholder="' + esc(c.label || c.name) + '">';
          }).join("") + '</div>';
      };
      control = '<div class="ap-tool-rows" id="' + id + '">' +
        template(0) + template(1) + template(2) + '</div>' +
        '<button type="button" class="ap-tool-addrow" data-addrow="' + id + '">+ Add row</button>';
    } else {
      control = '<input class="ap-select" type="text" id="' + id + '"' +
        (field.placeholder ? ' placeholder="' + esc(field.placeholder) + '"' : "") + '>';
    }

    /* A field shown only for some values of another (Social Search's per-platform
       fields) is drawn hidden; bindTool shows it while the controlling select holds
       one of its values, and toolPayload never sends it while it is hidden. */
    var shown = field.showWhen ? ' id="' + toolDomId(toolId, "w_" + field.name) + '" hidden' : "";
    return '<div class="ap-tool-field"' + shown + '>' + label + control + hint + '</div>';
  }

  // Whether a showWhen field's controlling select holds one of its values.
  function toolFieldShown(tool, field) {
    var ctl = document.getElementById(toolDomId(tool.id, "f_" + field.showWhen.field));
    return !!ctl && (field.showWhen.values || []).indexOf(ctl.value) !== -1;
  }

  function toolsMarkup() {
    return [
      '<div class="ap-tools">',
        '<div class="ap-tools-title">' + esc(AGENT_LABEL) + ' tools</div>',
        '<div class="ap-tools-desc">',
          'The things only this agent does. Each one returns a draft plus the counts the server ',
          'measured against the real limits, kept separate so you can see which is which.',
        '</div>',
        TOOLS.map(function (tool) {
          // An owner-only tool starts as an empty slot; drawAdminTools fills it
          // once /api/auth/me says admin, and leaves it empty for anyone else.
          return tool.adminOnly
            ? '<div id="' + toolDomId(tool.id, "gate") + '"></div>'
            : toolMarkup(tool);
        }).join(""),
      '</div>'
    ].join("");
  }

  function toolMarkup(tool) {
    return [
      '<div class="ap-tool">',
        '<button type="button" class="ap-tool-head" data-tool-toggle="' + esc(tool.id) + '">',
          '<span>', esc(tool.label || tool.id),
            tool.description ? '<span class="ap-tool-sub">' + esc(tool.description) + '</span>' : "",
          '</span>',
          '<span class="ap-tool-caret" id="' + toolDomId(tool.id, "caret") + '">Show</span>',
        '</button>',
        '<div class="ap-tool-body" id="' + toolDomId(tool.id, "body") + '" hidden>',
          (tool.fields || []).map(function (f) { return toolFieldMarkup(tool.id, f); }).join(""),
          '<button type="button" class="ap-tool-run" data-tool-run="' + esc(tool.id) + '">',
            esc(tool.runLabel || "Run"),
          '</button>',
          '<div class="ap-tool-msg" id="' + toolDomId(tool.id, "msg") + '"></div>',
          '<div class="ap-tool-result" id="' + toolDomId(tool.id, "result") + '"></div>',
        '</div>',
      '</div>'
    ].join("");
  }

  /* Builds the request body from a tool's declared fields. Empty optional fields
     are OMITTED rather than sent blank: the routes treat an absent field as "not
     supplied" and several of them have defaults that a blank string would not
     trigger. */
  function toolPayload(tool) {
    var body = {};
    var missing = [];

    (tool.fields || []).forEach(function (field) {
      if (field.showWhen && !toolFieldShown(tool, field)) return;
      var id = toolDomId(tool.id, "f_" + field.name);
      var el = document.getElementById(id);

      if (field.type === "multiselect") {
        var picked = (field.options || []).map(function (o, i) {
          return document.getElementById(id + "_" + i);
        }).filter(function (box) { return box && box.checked; })
          .map(function (box) { return box.value; });
        if (picked.length) body[field.name] = picked;
        else if (field.required) missing.push(field.label || field.name);
        return;
      }

      if (field.type === "rows") {
        var wrap = document.getElementById(id);
        var rows = [];
        if (wrap) {
          Array.prototype.forEach.call(wrap.querySelectorAll(".ap-tool-row"), function (rowEl) {
            var row = {};
            var any = false;
            Array.prototype.forEach.call(rowEl.querySelectorAll("[data-col]"), function (input) {
              var raw = String(input.value || "").trim();
              if (raw === "") return;
              any = true;
              var col = (field.columns || []).filter(function (c) {
                return c.name === input.getAttribute("data-col");
              })[0];
              row[input.getAttribute("data-col")] = (col && col.type === "number") ? Number(raw) : raw;
            });
            if (any) rows.push(row);
          });
        }
        if (rows.length) body[field.name] = rows;
        else if (field.required) missing.push(field.label || field.name);
        return;
      }

      if (!el) return;

      if (field.type === "checkbox") {
        // Always sent: these map to booleans the server reads explicitly, and an
        // absent one would take the server default rather than the user's choice.
        body[field.name] = el.checked === true;
        return;
      }

      var value = String(el.value || "").trim();
      if (value === "") {
        if (field.required) missing.push(field.label || field.name);
        return;
      }

      if (field.type === "number") {
        var n = Number(value);
        if (!isFinite(n)) { missing.push(field.label || field.name); return; }
        body[field.name] = n;
        return;
      }

      if (field.type === "list") {
        var items = value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        if (items.length) body[field.name] = items;
        else if (field.required) missing.push(field.label || field.name);
        return;
      }

      body[field.name] = value;
    });

    return { body: body, missing: missing };
  }

  /* ── result rendering ── */

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  /* A NULL ON A LIMIT CHECK IS A CHECK NOT MADE. A key that reports a limit
     being met or broken (fits…, within…, over…, exceeds…, ready…, …_ready,
     too_long…) is null when no limit was entered to check against, and it
     reads as exactly that — never as "No", 0 or the broken-limit colour, and
     never as the bare word "null". Read from the key's own wording, like the
     colouring in renderMeasured. Any other null is the ordinary "—". */
  var LIMIT_CHECK_KEY = /^(within|fits|over|exceeds|headline_within|ready)|_ready$|too_long/;
  function renderNullFor(key) {
    return LIMIT_CHECK_KEY.test(String(key || ""))
      ? '<span class="ap-not-measured">not measured — no limit entered</span>'
      : "—";
  }

  // A compact, depth-limited rendering of whatever a value happens to be.
  function renderScalarish(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (Array.isArray(value)) {
      if (!value.length) return "None";
      if (value.every(function (v) { return !isPlainObject(v) && !Array.isArray(v); })) {
        return esc(value.join(", "));
      }
      return '<ul class="ap-m-list">' + value.map(function (v) {
        return "<li>" + (isPlainObject(v) ? renderObjectInline(v) : esc(String(v))) + "</li>";
      }).join("") + "</ul>";
    }
    if (isPlainObject(value)) return renderObjectInline(value);
    return esc(String(value));
  }

  function renderObjectInline(obj) {
    return Object.keys(obj).map(function (k) {
      var v = obj[k];
      if (v === null || v === undefined) {
        return "<strong>" + esc(humanise(k)) + ":</strong> " + renderNullFor(k);
      }
      if (isPlainObject(v) || Array.isArray(v)) {
        return "<strong>" + esc(humanise(k)) + ":</strong> " + renderScalarish(v);
      }
      // A per-item yes/no reads as Yes or No, not true/false. A null never gets here: it is "—" above.
      if (typeof v === "boolean") {
        return "<strong>" + esc(humanise(k)) + ":</strong> " + (v ? "Yes" : "No");
      }
      return "<strong>" + esc(humanise(k)) + ":</strong> " + esc(String(v === "" ? "—" : v));
    }).join(" &middot; ");
  }

  /* MEASURED. Figures, in a monospace face on their own panel. Booleans that
     report a limit being broken are coloured, because "within limit: No" is the
     line someone needs to catch and it should not read like every other cell. */
  function renderMeasured(measured) {
    if (!isPlainObject(measured)) return "";

    var note = measured.note;
    var cells = [];

    Object.keys(measured).forEach(function (key) {
      if (key === "note") return;
      var value = measured[key];

      if (isPlainObject(value) || (Array.isArray(value) && value.length &&
          value.some(function (v) { return isPlainObject(v); }))) {
        cells.push('<div class="ap-m-cell" style="grid-column:1/-1">' +
          '<div class="ap-m-key">' + esc(humanise(key)) + '</div>' +
          '<div class="ap-m-note">' + renderScalarish(value) + '</div></div>');
        return;
      }

      /* A false on a key that asks "does this fit / is it within / is it ready"
         is a problem; a false on "disputes the reviewer" or "over limit" is the
         good outcome. Read from the key's own wording rather than from a list of
         special cases, so a new measured field is coloured sensibly without this
         function being edited. */
      var cls = "";
      if (typeof value === "boolean") {
        var positiveWhenTrue = /^(within|fits|is_complete|ready|matched_nothing|headline_within)/.test(key);
        var negativeWhenTrue = /^(disputes|offers|over|exceeds)/.test(key);
        if (positiveWhenTrue) cls = value ? " good" : " bad";
        else if (negativeWhenTrue) cls = value ? " bad" : " good";
      } else if (typeof value === "number" && /(_over|over_|missing|failed|unreadable|triggered)/.test(key)) {
        cls = value > 0 ? " bad" : "";
      }

      cells.push('<div class="ap-m-cell">' +
        '<div class="ap-m-key">' + esc(humanise(key)) + '</div>' +
        '<div class="ap-m-val' + cls + '">' + (value === null ? renderNullFor(key) : renderScalarish(value)) + '</div></div>');
    });

    return '<div class="ap-measured">' +
      '<div class="ap-zone-label">Measured by the server</div>' +
      '<div class="ap-m-grid">' + cells.join("") + '</div>' +
      (note ? '<div class="ap-m-note">' + esc(String(note)) + '</div>' : "") +
      '</div>';
  }

  /* PROVENANCE. The two columns are the whole point: what was counted on the
     left, what the model supplied on the right, so the difference is visible at a
     glance rather than asserted in a sentence. */
  function renderProvenance(prov) {
    if (!isPlainObject(prov)) return "";

    var counted = Array.isArray(prov.measured_from) ? prov.measured_from : [];
    var inferred = Array.isArray(prov.inferred_by_model) ? prov.inferred_by_model : [];

    // The false flags are the "nothing was read" assertions — shown as chips so
    // the absences are countable rather than buried in the caveat sentence.
    var flags = Object.keys(prov).filter(function (k) {
      return typeof prov[k] === "boolean" && prov[k] === false;
    });

    return '<div class="ap-prov">' +
      '<div class="ap-zone-label">Where this came from</div>' +
      '<div class="ap-prov-split">' +
        '<div class="ap-prov-col counted"><h5>Counted by the server</h5>' +
          (counted.length
            ? '<ul>' + counted.map(function (x) { return "<li>" + esc(String(x)) + "</li>"; }).join("") + '</ul>'
            : '<ul><li>Nothing</li></ul>') +
        '</div>' +
        '<div class="ap-prov-col inferred"><h5>Written by the model</h5>' +
          (inferred.length
            ? '<ul>' + inferred.map(function (x) { return "<li>" + esc(String(x)) + "</li>"; }).join("") + '</ul>'
            : '<ul><li>Nothing</li></ul>') +
        '</div>' +
      '</div>' +
      (flags.length
        // Labelled, because eight unexplained chips read as decoration.
        ? '<div class="ap-prov-flags-label">What was not read or done</div>' +
          '<div class="ap-prov-flags">' + flags.map(function (f) {
            return '<span class="ap-prov-flag">' + esc(humanise(f).replace(/^./, function (c) {
              return c.toUpperCase();
            })) + ': no</span>';
          }).join("") + '</div>'
        : "") +
      (prov.caveat ? '<div class="ap-prov-caveat">' + esc(String(prov.caveat)) + '</div>' : "") +
      '</div>';
  }

  // The gate's warning sign: a drawn triangle in the line style, never a pictograph character.
  var GATE_ICON = '<svg class="ap-gate-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';

  /* THE GATE. Rendered first and loudest when the server says this draft is not
     ready. The reason is spelled out from the measured block's own findings
     rather than left as a bare flag, because "not ready" without the phrases is
     not actionable. */
  function renderGate(data) {
    var measured = isPlainObject(data.measured) ? data.measured : {};
    var title = null;
    var lead = null;
    var reasons = [];

    /* THREE CASES, ONE BANNER. The first two mean "this draft is not ready to go
       out". The third means something different and needs its own wording: the
       numbers in the output were never looked up.

       It earns the banner rather than a line in the measured block for the same
       reason the other two do — the harm is someone acting on it. A fabricated
       competitor revenue or headcount is arguably worse than a reply that argues
       back: it is read, believed because of where it sits in a comparison, and a
       deal gets priced on it. The measured block reports it accurately and
       quietly, and quietly is the wrong volume for this one. */
    if (data.ready_to_post === false) {
      title = "Do not post this as written";
      lead = measured.note || "The server marked this draft not ready.";
    } else if (data.ready_to_send === false) {
      title = "Do not send this as written";
      lead = measured.note || "The server marked this draft not ready.";
    } else if (isPlainObject(data.execution_order) &&
               Array.isArray(data.execution_order.circular_dependencies) &&
               data.execution_order.circular_dependencies.length > 0) {
      /* A CIRCULAR DEPENDENCY IS A GATE-LEVEL FACT, not a note. The plan cannot
         start — not "is inefficient", cannot start — and every individual line in
         it reads perfectly well, which is exactly why it needs to be said at the
         top rather than discovered by someone trying to work out what to do first.

         Ranked above the benchmark and figure cases because it invalidates the
         whole output rather than part of it. */
      var circ = data.execution_order.circular_dependencies;
      title = "This plan cannot start — " + circ.length + " assignment(s) wait on each other";
      lead = data.execution_order.note ||
        "Assignments " + circ.join(", ") + " depend on each other in a loop, so there is no order " +
        "in which they can be run. Break the loop before starting any of this.";
    } else if (measured.interpretation_cites_a_benchmark === true ||
               measured.review_cites_a_benchmark === true) {
      /* The same class of problem as a fabricated competitor figure, arriving in a
         different shape: the model has smuggled an industry average into its
         reading of the user's own numbers. BizForce holds no industry data, so the
         benchmark is invented — and it is more dangerous here than elsewhere
         because it sits next to arithmetic that IS exact, and borrows its
         credibility.

         Note these two live inside `measured` rather than at the top level, which
         is why the gate reads from there. */
      title = "This cites a benchmark that does not exist";
      lead = measured.note ||
        "The reading below compares your figures to an industry average, typical rate or " +
        "benchmark. BizForce holds no industry data of any kind, so that comparison was invented " +
        "rather than looked up. Your own arithmetic above is exact; the comparison is not.";
    } else if (data.contains_unverifiable_figures === true) {
      title = "These numbers were not looked up — delete them";
      /* Deliberately "delete rather than check". Checking implies the figure came
         from somewhere and needs confirming. It did not come from anywhere: this
         route reads nothing, so the number was generated, and a generated figure
         that happens to verify is still not a source. */
      lead = measured.note ||
        "Specific figures in this output were not read from any source. This tool reads nothing " +
        "external, so the numbers below were generated rather than found — delete them rather " +
        "than trying to confirm them.";
    }

    if (!title) return "";

    (measured.disputing_phrases_found || []).forEach(function (p) {
      reasons.push('"' + p.matched_text + '" — ' + p.problem);
    });
    (data.messages || []).forEach(function (m) {
      (m.incentive_phrases_found || []).forEach(function (p) {
        reasons.push('"' + p.matched_text + '" — ' + p.problem);
      });
    });
    /* Which assignment waits on which, named rather than left as "there is a
       cycle" — the first is actionable and the second is not. */
    if (isPlainObject(data.execution_order)) {
      (data.execution_order.circular_detail || []).forEach(function (c) {
        reasons.push("#" + c.assignment + " waits on " +
          ((c.waits_on || []).join(", ") || "itself"));
      });
    }
    /* The benchmark claims, named the way the other cases name their phrases. Both
       analytics tools use the same shape under different keys. */
    (measured.benchmark_claims_in_the_interpretation || [])
      .concat(measured.benchmark_claims_in_the_review || [])
      .forEach(function (b) {
        reasons.push('"' + b.matched_text + '" — ' + b.problem);
      });
    /* The offending figures, named the way the other two name their phrases.
       Read off each comparison entry, with the competitor it appeared under so a
       long comparison can be navigated back to the problem. */
    (data.comparison || []).forEach(function (entry) {
      (entry.unverifiable_figures_found || []).forEach(function (f) {
        reasons.push('"' + f.matched_text + '" — ' + f.problem +
          (entry.competitor ? " (under " + entry.competitor + ")" : ""));
      });
    });
    if (measured.words_over_limit > 0) {
      reasons.push(measured.words_over_limit + " words over the " + measured.word_limit + "-word limit");
    }

    return '<div class="ap-gate">' +
      '<div class="ap-gate-title">' + GATE_ICON + esc(title) + '</div>' +
      esc(String(lead)) +
      (reasons.length
        ? '<ul>' + reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + '</ul>'
        : "") +
      '</div>';
  }

  // GENERATED. Everything the model wrote, in ordinary prose on the card ground.
  function renderGenerated(data, tool) {
    var parts = [];

    generatedKeys(data, tool).forEach(function (key) {
      var value = data[key];
      parts.push('<div class="ap-gen-item">' +
        '<div class="ap-gen-key">' + esc(humanise(key)) + '</div>' +
        (typeof value === "string"
          ? "<pre>" + esc(value) + "</pre>"
          : renderScalarish(value)) +
        '</div>');
    });

    if (!parts.length) return "";
    return '<div class="ap-generated">' +
      '<div class="ap-zone-label">Written by the model</div>' + parts.join("") + '</div>';
  }

  /* The keys of a result that the model wrote, in the result's own order: the
     one rule for "Written by the model", shared by renderGenerated and the
     readable result (readableToolRun) so the two can never disagree. */
  function generatedKeys(data, tool) {
    var keys = [];

    /* THE USER'S OWN INPUT IS NOT MODEL WRITING. Most routes echo their inputs
       back — `keyword`, `seed`, `goal`, `industry` — and rendering those under a
       heading that says "Written by the model" is simply false. It also matters
       for one tool specifically: content/audit makes no model call at all, so its
       only non-measured key is the echoed keyword, and without this exclusion the
       page would print a "Written by the model" panel over a word the user typed
       on a response where the model was never called.

       Derived from the tool's own declared field names rather than a list of keys
       kept here, so it stays correct as tools are added. */
    var echoed = (tool && Array.isArray(tool.fields))
      ? tool.fields.map(function (f) { return f.name; })
      : [];

    Object.keys(data).forEach(function (key) {
      if (TOOL_SKIP_KEYS.indexOf(key) !== -1) return;
      if (TOOL_GATE_KEYS.indexOf(key) !== -1) return;
      if (TOOL_REF_KEYS.indexOf(key) !== -1) return;
      if (echoed.indexOf(key) !== -1) return;
      // Rendered after the measured panel instead; see renderAfterMeasured.
      if (TOOL_AFTER_MEASURED_KEYS.indexOf(key) !== -1) return;
      if (key === "measured" || key === "provenance") return;

      var value = data[key];
      if (value === null || value === undefined || value === "") return;
      keys.push(key);
    });

    return keys;
  }

  function renderReference(data) {
    var parts = [];
    TOOL_REF_KEYS.forEach(function (key) {
      if (!(key in data)) return;
      var value = data[key];
      if (value === null || value === undefined || value === "") return;
      parts.push("<div><strong>" + esc(humanise(key)) + ":</strong> " +
        (typeof value === "string" ? esc(value) : renderScalarish(value)) + "</div>");
    });
    if (!parts.length) return "";
    return '<div class="ap-ref">' +
      '<div class="ap-zone-label">Limits, rules and standing statements</div>' + parts.join("") + '</div>';
  }

  /* The provenance flags that mean "this was not looked up", as opposed to the
     ones that mean "this was not sent" or "this was not approved". Only the
     reading ones belong in the early notice: a tool that did not post to Instagram
     is unremarkable, while a tool that did research nothing is the headline. */
  var NOT_READ_FLAG = /(_read|_performed|_contacted|_checked|_reviewed)$/;

  /* Rendered above the content when a response asserts several of those. Three is
     the threshold: one or two absences is ordinary scope, while several together
     is the shape of a tool that looked nothing up at all — which is true of both
     R&D tools, and true of others that say so. Applied from the flags themselves
     rather than by naming particular tools, so a new route that reads nothing gets
     the notice without this file being edited. */
  function renderNothingRead(prov) {
    if (!isPlainObject(prov)) return "";

    /* ONLY WHEN A MODEL WROTE PART OF THIS RESPONSE. The notice says what follows
       is the model's recollection, which is false of a tool that never called one
       (content/audit, store/stock-margin, a policy check with no rewrites). Read
       from provenance.inferred_by_model, which every tool's provenance carries:
       empty means nothing here was written by a model. model_call_made: false,
       where a route states it, also rules the notice out. */
    var inferred = Array.isArray(prov.inferred_by_model) ? prov.inferred_by_model : [];
    if (prov.model_call_made === false || !inferred.length) return "";

    var absent = Object.keys(prov).filter(function (k) {
      return prov[k] === false && NOT_READ_FLAG.test(k);
    });
    if (absent.length < 3) return "";

    return '<div class="ap-nothing-read">' +
      '<strong>Nothing was looked up.</strong> ' +
      'This tool read no external source, so everything below is the model\'s recollection rather ' +
      'than research — and a figure it states is a recollection of a number, which is the thing it ' +
      'gets wrong most confidently. Verify anything a decision rests on.' +
      '<div class="ap-nothing-read-list">' +
        absent.map(function (k) {
          return '<span class="ap-nothing-read-item">' + esc(humanise(k)) + ': no</span>';
        }).join("") +
      '</div>' +
      '</div>';
  }

  /* The reading of the numbers, after the numbers. Visually the generated voice —
     it is the model writing — but labelled as commentary on the panel above it so
     the order reads as intended rather than as an accident of key ordering. */
  function renderAfterMeasured(data) {
    var parts = [];

    TOOL_AFTER_MEASURED_KEYS.forEach(function (key) {
      if (!(key in data)) return;
      var value = data[key];
      if (value === null || value === undefined || value === "") return;
      if (isPlainObject(value) && !Object.keys(value).some(function (k) {
        var v = value[k];
        return v !== null && v !== undefined && v !== "" &&
          !(Array.isArray(v) && v.length === 0);
      })) return;   // an object whose every field is empty says nothing

      parts.push(typeof value === "string"
        ? "<pre>" + esc(value) + "</pre>"
        : renderScalarish(value));
    });

    if (!parts.length) return "";
    return '<div class="ap-generated">' +
      '<div class="ap-zone-label">The model\'s reading of those numbers</div>' +
      parts.join("") + '</div>';
  }

  /* ── THE EXECUTIVE PLAN GETS ITS OWN RENDERER ────────────────────────────────
     It is the only tool in the set whose output is a list of things to GO AND DO
     rather than something to read, and the generic renderer would flatten it into
     a column of objects — technically complete and useless, because the three
     things that matter would be invisible.

     What matters, in order:

       1. WHICH ASSIGNMENTS CAN START NOW. execution_order.can_start_now is the
          single most useful fact in the response and it is the one a column of
          objects buries. It goes first, before the full list.

       2. AN ASSIGNMENT WITH A ROUTE READS DIFFERENTLY FROM PROSE. One names a
          thing that can be run; the other is a sentence. Showing the route is the
          difference between a dispatcher and a document, so it is shown.

       3. AN ASSIGNMENT WITH PROBLEMS IS NOT RUNNABLE and must not look like the
          others. It names an agent or tool that does not exist, so acting on it
          means calling a route that 404s — the generic renderer would show it in
          the same typeface as a valid one, which is the precise failure the
          backend validation exists to prevent.

     Keyed off the tool id, so nothing else in this file becomes tool-aware. */
  var TOOL_RENDERERS = { "plan": renderExecutivePlan };

  /* ── The body the plan produced, and the control that runs it ──────────────
     Newer plans carry three keys per assignment: `inputs` (the request body the
     server validated against the tool's declared fields, or null), `inputs_missing`
     (required fields the plan did not supply) and `inputs_dropped` (fields the
     model supplied that the tool does not accept). A plan without those keys is an
     older response and renders exactly as it always did — no body lines, no
     button — because there is no stored body to run.

     Values are shown compactly: strings as they are, arrays joined, anything else
     as JSON. Never a summary of them — the point is to see what would be sent. */
  function planInputValueText(v) {
    if (v === null || v === undefined) return "—";
    if (typeof v === "string") return v;
    if (Array.isArray(v) && v.every(function (x) { return !isPlainObject(x) && !Array.isArray(x); })) return v.join(", ");
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function planInputsMarkup(a) {
    var out = "";
    if (isPlainObject(a.inputs) && Object.keys(a.inputs).length) {
      out += Object.keys(a.inputs).map(function (k) {
        return '<div class="ap-asg-field"><span>' + esc(k) + '</span>' + esc(planInputValueText(a.inputs[k])) + '</div>';
      }).join("");
    }
    if (Array.isArray(a.inputs_missing) && a.inputs_missing.length) {
      out += '<div class="ap-asg-field missing"><span>Not supplied</span>' +
        esc(a.inputs_missing.join(", ")) + ' — the plan did not supply these required fields</div>';
    }
    if (Array.isArray(a.inputs_dropped) && a.inputs_dropped.length) {
      out += '<div class="ap-asg-field"><span>Not accepted</span>' +
        esc(a.inputs_dropped.join(", ")) + ' — the tool does not accept these, so they were left out</div>';
    }
    return out;
  }

  /* Why an assignment cannot be run, in the server's words. inputs_missing first,
     then problems; when neither is present there is nothing truthful to say and
     nothing is said — the card's own route/founder/prose line already covers it. */
  function planNotRunnableLine(a) {
    if (Array.isArray(a.inputs_missing) && a.inputs_missing.length) {
      return '<div class="ap-asg-field missing"><span>Not runnable</span>the plan did not supply ' +
        esc(a.inputs_missing.join(", ")) + '</div>';
    }
    if (Array.isArray(a.problems) && a.problems.length) {
      return '<div class="ap-asg-field missing"><span>Not runnable</span>' +
        esc(a.problems.join(" ")) + '</div>';
    }
    return "";
  }

  function planDispatchMarkup(a, planTaskId) {
    var hasInputKeys = a.inputs !== undefined || Array.isArray(a.inputs_missing) || Array.isArray(a.inputs_dropped);
    if (!hasInputKeys) return "";
    if (a.is_dispatchable !== true) return planNotRunnableLine(a);
    if (!planTaskId) return "";
    var inputNames = isPlainObject(a.inputs) ? Object.keys(a.inputs) : [];
    return '<div class="ap-asg-field">' +
      '<button type="button" class="ap-tool-run" data-plan-dispatch="1"' +
        ' data-plan-task="' + esc(String(planTaskId)) + '"' +
        ' data-assignment-id="' + esc(String(a.id)) + '"' +
        ' data-plan-tool="' + esc(String(a.tool || "")) + '"' +
        ' data-plan-inputs="' + esc(JSON.stringify(inputNames)) + '">Run this assignment</button>' +
      '<div class="ap-tool-msg" data-plan-dispatch-msg></div>' +
      '<div data-plan-dispatch-result></div>' +
      '</div>';
  }

  function assignmentCard(a, isReady, planTaskId) {
    var broken = Array.isArray(a.problems) && a.problems.length > 0;

    /* FOUR KINDS, NOT THREE. Founder work used to fall through to the prose style,
       which is the muted one meaning "a real agent, but no tool fits it" — and that
       reads as a lesser assignment. It is the opposite: it is the line nobody else
       can do, and it is often the most important one in the plan.

       So it gets its own style, and it is checked BEFORE dispatchable and prose but
       AFTER broken — a founder assignment that named a tool is still a
       contradiction the backend flags, and a flagged card must read as flagged
       whatever kind it is. */
    var founder = a.is_founder_task === true;
    var cls = "ap-asg" + (broken
      ? " broken"
      : (founder ? " founder" : (a.is_dispatchable ? " runnable" : " prose")));

    /* "you" is the right value and reads oddly in lowercase beside
       "vertical_marketing". Rendered as a person rather than as an agent name,
       because that is what it is. */
    var who = founder ? "You" : (a.agent || "(no agent)");

    return '<div class="' + cls + '">' +
      '<div class="ap-asg-head">' +
        '<span class="ap-asg-id">#' + esc(String(a.id)) + '</span>' +
        '<span class="ap-asg-agent' + (founder ? " is-you" : "") + '">' + esc(who) + '</span>' +
        (founder ? '<span class="ap-asg-yours">your own work</span>' : "") +
        (a.priority && a.priority !== "unstated"
          ? '<span class="ap-asg-pri ' + esc(a.priority) + '">' + esc(a.priority) + '</span>' : "") +
        (isReady ? '<span class="ap-asg-now">can start now</span>' : "") +
      '</div>' +

      /* The route, where there is one — the dispatchable half of the plan. Where
         there is not, what fills that line depends on WHY there is no route:
         founder work has no tool because no tool could do it, which is a different
         statement from an agent whose tools did not fit. */
      (a.route
        ? '<div class="ap-asg-route">' + esc(a.route) + '</div>'
        : (broken
            ? ""
            : (founder
                ? '<div class="ap-asg-yourjob">No tool does this — it is yours to do.</div>'
                : '<div class="ap-asg-noroute">No tool for this — prose assignment</div>'))) +

      (a.task ? '<div class="ap-asg-task">' + esc(a.task) + '</div>' : "") +
      (a.input ? '<div class="ap-asg-field"><span>Input</span>' + esc(a.input) + '</div>' : "") +
      // The validated body, where the plan produced one (newer plans only).
      planInputsMarkup(a) +
      (a.success_signal
        ? '<div class="ap-asg-field"><span>Done when</span>' + esc(a.success_signal) + '</div>'
        : '<div class="ap-asg-field missing"><span>Done when</span>no success signal given</div>') +
      (Array.isArray(a.depends_on) && a.depends_on.length
        ? '<div class="ap-asg-field"><span>After</span>#' + a.depends_on.join(", #") + '</div>'
        : "") +

      /* The problems, spelled out. An assignment that cannot be run has to say
         why, or the reader concludes the tool is broken rather than the plan. */
      (broken
        ? '<div class="ap-asg-problems">' +
            '<strong>Not runnable.</strong> ' +
            a.problems.map(function (p) { return esc(p); }).join(" ") +
          '</div>'
        : "") +
      // The Run control, or the server's reason there is none (newer plans only).
      planDispatchMarkup(a, planTaskId) +
      '</div>';
  }

  /* ── Running one assignment ─────────────────────────────────────────────────
     POSTs exactly { executive_task_id, assignment_id } to /api/assignments/dispatch
     — the server runs the stored body; nothing from this page is sent as the
     tool's input. One delegated listener, bound the first time a plan renders,
     because the cards are HTML strings inserted after the fact.

     THREE OUTCOMES, KEPT APART. ok true: the tool ran, its body is rendered with
     the same renderer its own panel would use, the button is replaced by a "ran"
     line and cannot be clicked again. ok false: the server refused, and the
     refusal is shown in its own words — never as a success — with the button live
     again. No answer (network failure or a non-200): the request failed and
     nothing is claimed about the tool either way, because a request that got no
     answer is unknown, not failed. */
  var planDispatchBound = false;

  function bindPlanDispatch() {
    if (planDispatchBound) return;
    planDispatchBound = true;
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-plan-dispatch]") : null;
      if (!btn) return;
      dispatchPlanAssignment(btn);
    });
  }

  function dispatchPlanAssignment(btn) {
    var wrap = btn.parentNode;
    var msgEl = wrap ? wrap.querySelector("[data-plan-dispatch-msg]") : null;
    var resultEl = wrap ? wrap.querySelector("[data-plan-dispatch-result]") : null;
    function msg(text, cls) {
      if (!msgEl) return;
      msgEl.textContent = text || "";
      msgEl.className = "ap-tool-msg" + (cls ? " " + cls : "");
    }

    if (btn.getAttribute("data-plan-done") === "1") return;
    var token = tok();
    if (!token) { msg("Sign in to run this.", "err"); return; }

    var payload = {
      executive_task_id: btn.getAttribute("data-plan-task"),
      assignment_id: Number(btn.getAttribute("data-assignment-id"))
    };
    var toolId = btn.getAttribute("data-plan-tool") || "";
    var inputNames = [];
    try { inputNames = JSON.parse(btn.getAttribute("data-plan-inputs") || "[]"); } catch (err) { inputNames = []; }

    btn.disabled = true;
    if (resultEl) resultEl.innerHTML = "";
    msg("Running…", "");

    return fetch(API_URL + "/api/assignments/dispatch", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    })
      .then(readJsonResult)
      .then(function (res) {
        if (showPaywall(msgEl, res)) { btn.disabled = false; return; }

        if (!res.ok || !res.parsed || !isPlainObject(res.data)) {
          btn.disabled = false;
          msg("The request failed (HTTP " + res.status + "). Whether the tool ran is unknown.", "err");
          return;
        }

        if (res.data.ok === true) {
          /* The tool's own body, through the renderer its own panel uses. The
             echoed-input exclusion needs the tool's field names, which are exactly
             the stored inputs' keys. */
          if (resultEl) {
            resultEl.innerHTML = renderToolResult(
              { id: toolId, fields: inputNames.map(function (n) { return { name: n }; }) },
              isPlainObject(res.data.result) ? res.data.result : {}
            );
          }
          btn.setAttribute("data-plan-done", "1");
          var ran = document.createElement("div");
          ran.className = "ap-asg-field";
          ran.innerHTML = '<span>Ran</span>' +
            (res.data.result && res.data.result.task_id
              ? 'saved to Task History as task ' + esc(String(res.data.result.task_id))
              : 'the tool ran') +
            (res.data.chain_id ? ' (chain ' + esc(String(res.data.chain_id)) + ')' : "");
          btn.parentNode.replaceChild(ran, btn);
          msg("", "");
          return;
        }

        // A refusal, in the server's words. Not a success, and not a failure of the request.
        if (resultEl) {
          resultEl.innerHTML = '<div class="ap-nothing-read"><strong>Not run</strong> — ' +
            esc(String(res.data.refused_reason || "refused")) +
            (res.data.detail ? ': ' + esc(String(res.data.detail)) : "") + '</div>';
        }
        btn.disabled = false;
        msg("", "");
      })
      .catch(function (error) {
        btn.disabled = false;
        msg("The request did not get an answer" + ((error && error.message) ? " (" + error.message + ")" : "") +
          ". Whether the tool ran is unknown.", "err");
      });
  }

  function renderExecutivePlan(tool, data) {
    var order = isPlainObject(data.execution_order) ? data.execution_order : {};
    var measured = isPlainObject(data.measured) ? data.measured : {};
    var assignments = Array.isArray(data.assignments) ? data.assignments : [];
    if (!assignments.length) return "";

    /* The plan's own ai_tasks row id, which is what /api/assignments/dispatch
       takes as executive_task_id. Passed down to every card, because a card only
       sees its assignment. Without it there is nothing to dispatch against and
       no button is drawn. */
    var planTaskId = data.task_id || null;
    bindPlanDispatch();

    var byId = {};
    assignments.forEach(function (a) { byId[a.id] = a; });

    var readyIds = Array.isArray(order.can_start_now) ? order.can_start_now : [];
    var readyMap = {};
    readyIds.forEach(function (id) { readyMap[id] = true; });

    var out = "";

    /* 1. START HERE. Rendered first and on its own, because "what do I do now" is
       the question the plan exists to answer and scrolling a list of twelve
       objects to work it out is the thing this renderer is replacing. */
    out += '<div class="ap-plan-now">' +
      '<div class="ap-zone-label">Start here</div>' +
      (readyIds.length
        ? '<div class="ap-plan-now-list">' +
            readyIds.map(function (id) {
              var a = byId[id];
              return a ? assignmentCard(a, true, planTaskId) : "";
            }).join("") +
          '</div>'
        : '<div class="ap-plan-empty">Nothing can start yet — every assignment waits on another. ' +
          'See the dependency problem above.</div>') +
      '</div>';

    /* 2. The ratio, as the one figure that says what kind of plan this is. */
    /* 2. The ratio — now over AGENT WORK, not over the whole plan.

       "of this plan" was accurate when every assignment had an agent. It is not
       any more: founder assignments are excluded from the backend's denominator,
       deliberately, because no tool exists for work only a person can do and
       counting it as a miss would score a well-judged plan below a vague one. So
       the line has to say "of the agent work" or it misreports its own figure.

       And the percentage is NULL on a plan that is entirely founder work, because
       there is no agent work to take a ratio of. Printed as a sentence rather than
       as "null%", which is what String(null) would have produced here. */
    var founderCount = Number(measured.for_the_founder) || 0;
    var ratio = measured.real_tool_ratio_percent;

    if (ratio === null || ratio === undefined) {
      out += '<div class="ap-plan-ratio">' +
        '<span class="ap-plan-ratio-num">—</span>' +
        '<span>Every assignment in this plan is yours to do, so there is no agent work to ' +
          'dispatch and no ratio to report.</span>' +
        '</div>';
    } else {
      out += '<div class="ap-plan-ratio">' +
        '<span class="ap-plan-ratio-num">' + esc(String(ratio)) + '%</span>' +
        '<span>of the agent work names a tool that exists and can be run as written — ' +
          esc(String(measured.naming_a_real_tool)) + ' of ' +
          esc(String(measured.agent_work_count !== undefined
            ? measured.agent_work_count : measured.assignment_count)) + ' agent assignment(s)' +
          (measured.prose_only ? ', ' + esc(String(measured.prose_only)) + ' prose only' : "") +
          (measured.with_problems
            ? ', ' + esc(String(measured.with_problems)) + ' naming something that does not exist' : "") +
          '.' +
          /* Founder work is reported alongside rather than inside the ratio, so it
             reads as a separate fact about the plan instead of as a shortfall in
             the figure it is excluded from. */
          (founderCount
            ? ' A further ' + esc(String(founderCount)) + ' assignment(s) are yours rather than ' +
              'an agent\'s, and are not counted in that figure.'
            : "") +
        '</span>' +
        '</div>';
    }

    /* 3. The waves, so the order is visible as an order rather than as a field on
       each card. */
    if (Array.isArray(order.waves) && order.waves.length > 1) {
      out += '<div class="ap-plan-waves">' +
        '<div class="ap-zone-label">Order</div>' +
        order.waves.map(function (wave, i) {
          return '<div class="ap-plan-wave">' +
            '<span class="ap-plan-wave-n">' + (i + 1) + '</span>' +
            '<span>#' + wave.join(", #") + '</span></div>';
        }).join("") +
        '</div>';
    }

    // 4. Everything, in id order, so nothing is only visible via a wave.
    out += '<div class="ap-plan-all">' +
      '<div class="ap-zone-label">All ' + assignments.length + ' assignment(s)</div>' +
      assignments.slice().sort(function (a, b) { return a.id - b.id; })
        .map(function (a) { return assignmentCard(a, !!readyMap[a.id], planTaskId); }).join("") +
      '</div>';

    if (Array.isArray(order.unresolved_references) && order.unresolved_references.length) {
      out += '<div class="ap-ref">' +
        '<div class="ap-zone-label">Dependencies pointing nowhere</div>' +
        order.unresolved_references.map(function (u) {
          return "<div>#" + esc(String(u.assignment)) + " waits on #" + esc(String(u.references)) +
            ", which is not in this plan.</div>";
        }).join("") + '</div>';
    }

    return out;
  }

  /* `persisted` is the server saying whether this run reached Task History. It
     is false ONLY when the run happened and saving it failed — the work is on
     screen but will not be in the history list, and the person should know that
     before they close the panel. True, or absent on a tool that does not persist
     yet, shows nothing. Quiet amber, the same register as "nothing was read":
     a caveat about the result, not a fault in it. */
  function renderUnsaved(data) {
    if (!data || data.persisted !== false) return "";
    return '<div class="ap-nothing-read">This result was not saved to Task History.</div>';
  }

  /* ── THE SEO AUDIT GETS THE WHOLE RESULT, NOT JUST THE GENERATED ZONE ────────
     The plan's renderer replaces the generated zone and leaves the rest to the
     shared panels. The audit cannot: what it measured is a dozen nested objects
     that the flat measured grid would run together, its flags must come FIRST
     because they are the finding, and its explanation is a list of points that
     each cite the flag they rest on. So it renders the whole result, still in the
     same three voices and still through the shared gate and provenance panels:

       flags        what fixed rules found in the measurements — the finding
       explanation  the model's reading of the flags, every point citing its ids
       measured     the server's figures, grouped, in the measured panel
       provenance   the shared dashed panel, unchanged

     THE FAILURES MUST NOT LOOK LIKE PASSES. "No flags raised" is printed only for
     a flags array that is really empty; a response without flags or measured is
     shown as unreadable, never as a clean page; a null explanation is an amber
     panel saying why, never an empty one. A 422 or a network failure never
     reaches this function — runTool shows the server's message and no result.

     Keyed agent/tool, because a bare tool id is not unique across pages: the
     content agent has an "audit" too, which must keep the generic renderer. */
  var TOOL_WHOLE_RENDERERS = { "seo/audit": renderSeoAudit, "rd/demand-signals": renderDemandSignals };

  function wholeRendererFor(tool) {
    if (!tool) return null;
    var own = Object.prototype.hasOwnProperty;
    // An executive dispatch passes the qualified id; a panel on its own page the bare one.
    if (own.call(TOOL_WHOLE_RENDERERS, tool.id)) return TOOL_WHOLE_RENDERERS[tool.id];
    var qualified = AGENT_TYPE + "/" + tool.id;
    return own.call(TOOL_WHOLE_RENDERERS, qualified) ? TOOL_WHOLE_RENDERERS[qualified] : null;
  }

  // The measured block's groups, in reading order. A key not listed here still
  // renders, under "Other": nothing the server measured is dropped.
  var SEO_AUDIT_GROUPS = [
    { title: "Page", keys: ["final_status", "final_url", "final_url_is_https", "redirect_count",
      "redirect_chain", "page_html_read", "title", "meta_description", "canonical",
      "robots_directives", "lang", "viewport", "client_rendering"] },
    { title: "Headings", keys: ["h1", "heading_sequence", "heading_skips"] },
    { title: "Images", keys: ["images"] },
    { title: "Links", keys: ["links"] },
    { title: "robots.txt", keys: ["robots_txt"] },
    { title: "Sitemap", keys: ["sitemap"] },
    { title: "Structured data", keys: ["json_ld"] }
  ];

  // Ids arrive from the server's own list, but they go into a selector.
  function seoAuditId(id) { return String(id).replace(/[^A-Za-z0-9_]/g, ""); }

  var seoAuditChipsBound = false;
  function bindSeoAuditChips() {
    if (seoAuditChipsBound) return;
    seoAuditChipsBound = true;
    document.addEventListener("click", function (e) {
      var chip = e.target && e.target.closest ? e.target.closest("[data-seo-cite]") : null;
      if (!chip) return;
      var root = chip.closest(".ap-seo-audit");
      if (!root) return;
      var id = seoAuditId(chip.getAttribute("data-seo-cite"));
      var target = root.querySelector('[data-seo-flag="' + id + '"]') ||
        root.querySelector('[data-seo-measure~="' + id + '"]');
      if (!target) return;
      if (target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("ap-seo-hit");
      void target.offsetWidth;   // restart the highlight on a second tap
      target.classList.add("ap-seo-hit");
      setTimeout(function () { target.classList.remove("ap-seo-hit"); }, 1800);
    });
  }

  function seoAuditChips(ids) {
    return (Array.isArray(ids) ? ids : []).map(function (id) {
      return '<button type="button" class="ap-seo-chip" data-seo-cite="' + esc(seoAuditId(id)) + '">' +
        esc(String(id)) + '</button>';
    }).join("");
  }

  /* Above the flags, because it changes what their absence means: F8, F9 and F16
     are not checked on a page like this. Labelled a heuristic, as the server
     labels it — it is a guess about how the page is built. */
  function seoAuditShellBanner(m) {
    var cr = m.client_rendering;
    if (!isPlainObject(cr) || cr.appears_client_rendered !== true) return "";
    return '<div class="ap-seo-shell"><span class="ap-seo-tag">Heuristic</span>' +
      '<strong>This page looks client-rendered.</strong> Its HTML holds little content (' +
      esc(String(cr.visible_text_length)) + ' characters of visible text, ' +
      esc(String(cr.script_count)) + ' script(s)), so the content checks — one H1, heading ' +
      'levels, image alt attributes — could not be made on it.' +
      (cr.basis ? '<div style="margin-top:5px;font-size:.74rem;opacity:.85">' + esc(String(cr.basis)) + '</div>' : "") +
      '</div>';
  }

  function seoAuditUnreadPage(m) {
    if (m.page_html_read !== false) return "";
    return '<div class="ap-nothing-read"><strong>The page\'s HTML was not read.</strong> It answered HTTP ' +
      esc(String(m.final_status)) + ', so its title, headings, images, links and structured data below ' +
      'are absent, not zero.</div>';
  }

  function seoAuditFlags(flags) {
    var body;
    if (flags.length === 0) {
      body = '<div class="ap-seo-noflags"><strong>No flags raised.</strong> None of the fixed rules fired on ' +
        'what was measured. That is not a verdict on rankings or traffic — see what was not measured.</div>';
    } else {
      body = '<div class="ap-seo-flags">' + flags.map(function (f) {
        var isError = f && f.basis === "error";
        return '<div class="ap-seo-flag' + (isError ? " error" : "") + '" data-seo-flag="' + esc(seoAuditId(f.id)) + '">' +
          '<div class="ap-seo-flag-head">' +
            '<span class="ap-seo-flag-id">' + esc(String(f.id)) + '</span>' +
            '<span class="ap-seo-basis">' + esc(String(f.basis || "guideline")) + '</span>' +
          '</div>' +
          '<div class="ap-seo-rule">' + esc(String(f.rule || "")) + '</div>' +
          '<div class="ap-seo-evidence">' + esc(String(f.evidence || "")) + '</div>' +
          '</div>';
      }).join("") + '</div>';
    }
    return '<div class="ap-seo-flagzone">' +
      '<div class="ap-zone-label">Flagged by fixed rules over the measurements</div>' + body + '</div>';
  }

  function seoAuditExplanation(data) {
    var dropped = Number(data.points_dropped) || 0;
    var droppedLine = dropped > 0
      ? '<div class="ap-seo-dropped">' + dropped + (dropped === 1 ? " point was" : " points were") +
        ' dropped for citing nothing that was measured.</div>'
      : "";

    if (!Array.isArray(data.explanation)) {
      return '<div class="ap-nothing-read"><strong>No explanation.</strong> ' +
        esc(String(data.explanation_error || "The server returned no explanation and gave no reason.")) +
        ' The flags above and the measured results below are complete without it.</div>';
    }

    var body = data.explanation.length
      ? '<ol class="ap-seo-points">' + data.explanation.map(function (p) {
          return '<li>' + esc(String((p && p.point) || "")) +
            '<div>' + seoAuditChips(p && p.cites) + '</div></li>';
        }).join("") + '</ol>'
      : '<div>The model gave no point that cited anything measured, so there is no explanation. ' +
        'The flags above and the measured results below are complete without it.</div>';

    return '<div class="ap-generated">' +
      '<div class="ap-zone-label">Written by the model — what to fix first, citing the ids it rests on</div>' +
      body + droppedLine + '</div>';
  }

  function seoAuditCell(key, value) {
    var wide = isPlainObject(value) ||
      (Array.isArray(value) && value.some(function (v) { return isPlainObject(v); }));
    return '<div class="ap-m-cell"' + (wide ? ' style="grid-column:1/-1"' : "") + '>' +
      '<div class="ap-m-key">' + esc(humanise(key)) + '</div>' +
      '<div class="' + (wide ? "ap-seo-mono" : "ap-m-val") + '">' + renderScalarish(value) + '</div></div>';
  }

  function seoAuditGroup(title, keys, m) {
    var cells;
    // A group that is one object — images, links, robots.txt — shows its fields as cells.
    if (keys.length === 1 && isPlainObject(m[keys[0]])) {
      var obj = m[keys[0]];
      cells = Object.keys(obj).map(function (k) { return seoAuditCell(k, obj[k]); });
    } else {
      cells = keys.map(function (k) { return seoAuditCell(k, m[k]); });
    }
    return '<div class="ap-seo-group" data-seo-measure="' + esc(keys.map(seoAuditId).join(" ")) + '">' +
      '<div class="ap-seo-group-title">' + esc(title) + '</div>' +
      '<div class="ap-m-grid">' + cells.join("") + '</div></div>';
  }

  function seoAuditMeasured(m) {
    var seen = {};
    var groups = SEO_AUDIT_GROUPS.map(function (g) {
      var keys = g.keys.filter(function (k) { return Object.prototype.hasOwnProperty.call(m, k); });
      keys.forEach(function (k) { seen[k] = true; });
      return keys.length ? seoAuditGroup(g.title, keys, m) : "";
    });
    var other = Object.keys(m).filter(function (k) { return !seen[k]; });
    if (other.length) groups.push(seoAuditGroup("Other", other, m));
    return '<div class="ap-measured">' +
      '<div class="ap-zone-label">Measured by the server</div>' + groups.join("") + '</div>';
  }

  // Always shown, never collapsed: the limits of the audit are part of its answer.
  function seoAuditNotMeasured(list) {
    var items = Array.isArray(list) ? list : [];
    return '<div class="ap-ref">' +
      '<div class="ap-zone-label">Not measured by this audit</div>' +
      (items.length
        ? '<ul class="ap-seo-nm-list">' + items.map(function (x) { return "<li>" + esc(String(x)) + "</li>"; }).join("") + '</ul>'
        : 'The server did not list what this audit leaves out; read it as covering only the figures above.') +
      '</div>';
  }

  /* ── Demand signals (rd/demand-signals) ─────────────────────────────────────
     Its own renderer because the generic one would print "<5" as a value and
     bury the themes under the counts. THEMES come first, in the model's voice;
     then MEASURED, counted by code; then what is NOT measured, always visible;
     then provenance. A count the server suppressed ("<5") is shown as "fewer
     than 5" and never as a number. Nothing here prints a post, a handle or an
     address: the server sends none, and nothing renders an unknown field. */
  function demandCount(v) {
    if (typeof v === "number" && isFinite(v)) return String(v);
    var m = typeof v === "string" ? /^<(\d+)$/.exec(v) : null;
    if (m) return "fewer than " + m[1];
    return "not reported";
  }

  function demandRows(list, labelKey) {
    if (!Array.isArray(list) || !list.length) return '<div class="ap-ds-none">None in this window.</div>';
    return '<table class="ap-ds-table"><tbody>' + list.map(function (x) {
      return '<tr><td>' + esc(String((x && x[labelKey]) || "")) + '</td><td class="ap-ds-n">' + esc(demandCount(x && x.rows)) + '</td></tr>';
    }).join("") + '</tbody></table>';
  }

  function demandThemes(data, sampleCount) {
    var drops = [];
    var dropped = Number(data.points_dropped) || 0;
    var privacy = Number(data.privacy_drops) || 0;
    if (dropped > 0) {
      drops.push(dropped + (dropped === 1 ? " theme was" : " themes were") +
        " dropped for citing no keyword in scope, or claiming more support than the sample has.");
    }
    if (privacy > 0) {
      drops.push(privacy + (privacy === 1 ? " theme was" : " themes were") +
        " removed because it repeated a sampled post word for word.");
    }
    var dropsHtml = drops.map(function (t) { return '<div class="ap-ds-drop">' + esc(t) + '</div>'; }).join("");

    if (!Array.isArray(data.themes)) {
      return '<div class="ap-nothing-read ap-ds-nothemes"><strong>No themes.</strong> ' +
        esc(String(data.explanation_error || "The server returned no themes and gave no reason.")) +
        ' The measured counts below are complete without them.</div>' + dropsHtml;
    }
    var body = data.themes.length
      ? data.themes.map(function (t) {
          var keywords = Array.isArray(t && t.keywords) ? t.keywords : [];
          return '<div class="ap-ds-theme">' +
            '<div class="ap-ds-theme-label">' + esc(String((t && t.label) || "")) + '</div>' +
            '<div class="ap-ds-want">' + esc(String((t && t.what_people_want) || "")) + '</div>' +
            '<div class="ap-ds-chips">' + keywords.map(function (k) { return '<span class="ap-ds-chip">' + esc(String(k)) + '</span>'; }).join("") + '</div>' +
            '<div class="ap-ds-support">supported by ' + esc(demandCount(t && t.supporting_posts)) + ' of ' + esc(sampleCount) + ' sampled posts</div>' +
          '</div>';
        }).join("")
      : '<div>No theme survived the checks, so there are no themes. The measured counts below are complete without them.</div>';
    return '<div class="ap-generated">' +
      '<div class="ap-zone-label">Written by the model — what people want or object to, from a cleaned sample</div>' +
      body + dropsHtml + '</div>';
  }

  function demandMeasured(m) {
    var scores = isPlainObject(m.intent_scores) ? m.intent_scores : {};
    var buckets = isPlainObject(scores.buckets) ? scores.buckets : {};
    var sample = isPlainObject(m.sample) ? m.sample : {};
    var cell = function (label, value) {
      return '<div class="ap-m-cell"><div class="ap-m-key">' + esc(label) + '</div><div class="ap-m-val">' + esc(value) + '</div></div>';
    };
    return '<div class="ap-measured">' +
      '<div class="ap-zone-label">Measured by the server</div>' +
      '<div class="ap-m-grid">' +
        cell("Theme", String(m.theme || "")) +
        cell("Window", (m.window_days != null ? m.window_days + " days" : "not reported") + (m.window_start ? " from " + String(m.window_start).slice(0, 10) : "")) +
        cell("Posts in the window", demandCount(m.rows_in_window)) +
        cell("With text", demandCount(m.rows_with_text)) +
        cell("Undated posts", demandCount(m.undated_rows)) +
        cell("Dated before the window", demandCount(m.dated_before_window)) +
      '</div>' +
      '<div class="ap-ds-note">Undated posts are counted, but never given a date: they are in no month, no window and no sample.</div>' +
      '<div class="ap-ds-note">Any count below 5 is shown as "fewer than 5", never as the number.</div>' +
      '<div class="ap-seo-group-title">By keyword</div>' + demandRows(m.by_keyword, "keyword") +
      '<div class="ap-seo-group-title">By source</div>' + demandRows(m.by_source, "source") +
      '<div class="ap-seo-group-title">By month the post was written</div>' + demandRows(m.by_month, "month") +
      '<div class="ap-seo-group-title">Intent scores (the scorer\'s real scores only)</div>' +
      '<div class="ap-m-grid">' +
        cell("Real scores", demandCount(scores.real_scores)) +
        cell("Without a real score", demandCount(scores.without_a_real_score)) +
        Object.keys(buckets).map(function (b) { return cell(b, demandCount(buckets[b])); }).join("") +
      '</div>' +
      '<div class="ap-seo-group-title">The sample the model read</div>' +
      '<div class="ap-m-grid">' +
        cell("Posts sampled", demandCount(sample.posts)) +
        cell("Requested", sample.requested != null ? String(sample.requested) : "not reported") +
        cell("Keywords represented", demandCount(sample.keywords_represented)) +
      '</div>' +
      (sample.cleaning ? '<div class="ap-ds-note">' + esc(String(sample.cleaning)) + '</div>' : "") +
      '</div>';
  }

  // Always shown, never collapsed: what this report cannot say is part of its answer.
  function demandNotMeasured(list) {
    var items = Array.isArray(list) ? list : [];
    return '<div class="ap-ref ap-ds-notmeasured">' +
      '<div class="ap-zone-label">Not measured by this report</div>' +
      (items.length
        ? '<ul class="ap-seo-nm-list">' + items.map(function (x) { return "<li>" + esc(String(x)) + "</li>"; }).join("") + '</ul>'
        : 'The server did not list what this report leaves out; read it as covering only the counts above.') +
      '</div>';
  }

  function renderDemandSignals(tool, data) {
    var m = data && data.measured;
    if (!isPlainObject(m)) {
      return '<div class="ap-parsefail">' +
        '<div class="ap-zone-label" style="color:#fbbf24">The demand report could not be read</div>' +
        'The response did not carry the measured counts, so nothing is being reported as a result — ' +
        'not "no demand", and not any themes.</div>';
    }
    var sampleCount = demandCount(isPlainObject(m.sample) ? m.sample.posts : null);
    return '<div class="ap-seo-audit ap-demand">' + [
      demandThemes(data, sampleCount),
      demandMeasured(m),
      demandNotMeasured(data.not_measured),
      renderProvenance(data.provenance),
      renderUnsaved(data)
    ].filter(Boolean).join("") + '</div>';
  }

  function renderSeoAudit(tool, data) {
    var m = data.measured;
    if (!isPlainObject(m) || !Array.isArray(data.flags)) {
      return '<div class="ap-parsefail">' +
        '<div class="ap-zone-label" style="color:#fbbf24">The audit could not be read</div>' +
        'The response did not carry both the measured results and the flags, so nothing is being ' +
        'reported as a result — not a clean page, and not a list of problems.</div>';
    }
    bindSeoAuditChips();
    return '<div class="ap-seo-audit">' + [
      renderGate(data),
      renderNothingRead(data.provenance),
      seoAuditShellBanner(m),
      seoAuditUnreadPage(m),
      seoAuditFlags(data.flags),
      seoAuditExplanation(data),
      seoAuditMeasured(m),
      seoAuditNotMeasured(data.not_measured),
      renderProvenance(data.provenance),
      renderUnsaved(data)
    ].filter(Boolean).join("") + '</div>';
  }

  /* A LENGTH IN ITS OWN UNIT. Bluesky's limit is in graphemes, and the server
     says so in measured.length_unit. When it is set, every length on the result
     is relabelled in that unit — length becomes "graphemes", chars_over_limit
     "graphemes over limit", platform_limits.max_characters "max graphemes" — so
     a grapheme count is never shown as characters. A result without
     length_unit is returned unchanged. */
  function withLengthUnit(data) {
    var measured = isPlainObject(data) && isPlainObject(data.measured) ? data.measured : null;
    var unit = measured && typeof measured.length_unit === "string"
      ? measured.length_unit.replace(/[^A-Za-z_]/g, "") : "";
    if (!unit) return data;
    function relabel(key) {
      if (key === "length") return unit;
      if (/^chars_/.test(key)) return unit + key.slice(5);
      if (key === "max_characters") return "max_" + unit;
      return key;
    }
    function relabelled(obj, drop) {
      var out = {};
      Object.keys(obj).forEach(function (k) { if (k !== drop) out[relabel(k)] = obj[k]; });
      return out;
    }
    var copy = {};
    Object.keys(data).forEach(function (k) { copy[k] = data[k]; });
    copy.measured = relabelled(measured, "length_unit");
    if (isPlainObject(data.platform_limits)) copy.platform_limits = relabelled(data.platform_limits);
    return copy;
  }

  function renderToolResult(tool, data) {
    data = withLengthUnit(data);
    var whole = wholeRendererFor(tool);
    if (whole) return whole(tool, data);

    /* A per-tool renderer replaces the generated zone only. The gate, the measured
       panel and the provenance block are the same everywhere and stay that way —
       they are the part that must not vary between tools. */
    var custom = tool && TOOL_RENDERERS[tool.id];
    if (custom) {
      return [
        renderGate(data),
        renderNothingRead(data.provenance),
        custom(tool, data),
        renderMeasured(data.measured),
        renderProvenance(data.provenance),
        renderReference(data),
        renderUnsaved(data)
      ].filter(Boolean).join("");
    }

    return [
      // The gate first — an unsafe draft outranks everything else on the page.
      renderGate(data),
      // Then "nothing was read", before the content it qualifies rather than after.
      renderNothingRead(data.provenance),
      renderGenerated(data, tool),
      renderMeasured(data.measured),
      // The interpretation comes AFTER the arithmetic it interprets.
      renderAfterMeasured(data),
      renderProvenance(data.provenance),
      renderReference(data),
      renderUnsaved(data)
    ].filter(Boolean).join("");
  }

  /* A 502 FROM THESE ROUTES IS A PARSE FAILURE, and it carries raw_output. Shown
     as exactly that, with the raw text, rather than as an empty result — "no
     keywords found" would be a claim about the request when what failed was the
     model's formatting, and the raw text is the only thing that makes the failure
     diagnosable. */
  function renderParseFailure(data) {
    return '<div class="ap-parsefail">' +
      '<div class="ap-zone-label" style="color:#fbbf24">Could not read the model\'s answer</div>' +
      esc(String((data && data.error) || "The model's output could not be parsed.")) +
      (data && data.raw_output
        ? "<pre>" + esc(String(data.raw_output)) + "</pre>"
        : "") +
      '</div>';
  }

  /* POL 2026-12-25: THE HELP CARD under a decline, as on the Oracle (scripts/bf-help.js, loaded the first time it is wanted), for the
     agent's tools here and the two pages with tools of their own (agents/seo.html, agents/content.html). It sits inside the message, so
     the next run's message takes it away. BEFORE: the decline's words only. */
  function helpUnder(el, answer) {
    if (!el || !answer || answer.safety_help !== true) return;
    var said = el.textContent;
    function put() { if (window.BFHelp && el.textContent === said) window.BFHelp.after(el); }
    if (window.BFHelp) { put(); return; }
    var s = document.createElement("script"); s.src = "/scripts/bf-help.js"; s.onload = put; document.head.appendChild(s);
  }
  window.bfHelpUnder = helpUnder;

  function setToolMsg(toolId, text, cls) {
    var el = document.getElementById(toolDomId(toolId, "msg"));
    if (!el) return;
    el.textContent = text || "";
    el.className = "ap-tool-msg" + (cls ? " " + cls : "");
  }

  function runTool(tool) {
    var token = tok();
    var resultEl = document.getElementById(toolDomId(tool.id, "result"));
    var runBtn = document.querySelector('[data-tool-run="' + tool.id + '"]');

    if (!token) {
      setToolMsg(tool.id, "Sign in to run this.", "err");
      return;
    }

    var built = toolPayload(tool);
    if (built.missing.length) {
      setToolMsg(tool.id, "Fill in: " + built.missing.join(", "), "err");
      return;
    }

    if (runBtn) runBtn.disabled = true;
    if (resultEl) resultEl.innerHTML = "";
    setToolMsg(tool.id, "Running…", "");

    fetch(API_URL + "/api/agents/" + AGENT_TYPE + "/" + tool.id, {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(built.body)
    })
      .then(readJsonResult)
      .then(function (res) {
        if (runBtn) runBtn.disabled = false;

        if (res.status === 502) {
          // Not an error message and not an empty result — the parse failure and
          // its raw text, which is what a 502 from these routes actually means.
          if (resultEl) resultEl.innerHTML = renderParseFailure(res.data);
          setToolMsg(tool.id, "The model's answer could not be read. Nothing is being reported as a result.", "err");
          return;
        }

        if (showPaywall(document.getElementById(toolDomId(tool.id, "msg")), res)) return;

        if (!res.ok) {
          var detail = (res.data && res.data.error) || ("HTTP " + res.status);
          if (res.data && Array.isArray(res.data.valid_platforms)) {
            detail += " (accepted: " + res.data.valid_platforms.join(", ") + ")";
          }
          setToolMsg(tool.id, detail, "err");
          helpUnder(document.getElementById(toolDomId(tool.id, "msg")), res.data);   // POL 2026-12-25. BEFORE: the words only
          return;
        }

        if (!res.parsed || !isPlainObject(res.data)) {
          setToolMsg(tool.id, "The response could not be read. Nothing is being reported.", "err");
          return;
        }

        if (resultEl) resultEl.innerHTML = renderToolResult(tool, res.data);
        // A page may add to a result after it is drawn (email-sequences.js files
        // a sequence from under it). The result itself is never changed here.
        if (resultEl && typeof window.bfAfterToolResult === "function") {
          window.bfAfterToolResult(AGENT_TYPE, tool.id, res.data, resultEl);
        }
        setToolMsg(tool.id, "", "");
        // The run is rated through its ai_tasks row, which only a saved run has; last,
        // under anything the page added.
        // A bar that cannot be drawn never costs the member the result above it.
        if (resultEl && res.data.task_id) {
          try {
            resultEl.insertAdjacentHTML("beforeend", ratingBarHtml(String(res.data.task_id)));
            attachRatingBars(resultEl);
          } catch (e) {}
        }
      })
      .catch(function (error) {
        if (runBtn) runBtn.disabled = false;
        setToolMsg(tool.id, (error && error.message) || "That could not be run.", "err");
      });
  }

  function bindTools() {
    if (!TOOLS.length) return;

    TOOLS.forEach(function (tool) {
      if (!tool.adminOnly) bindTool(tool);
    });
    drawAdminTools();
    openToolFromHash();
    if (typeof window.addEventListener === "function") window.addEventListener("hashchange", openToolFromHash);
  }

  /* A link from Executive Headquarters: #tool=<id>, optionally &prefill=<text>.
     Read on arrival and nothing more: it opens that tool's section and, when the
     field is empty, puts the text in the tool's first text field. It runs
     nothing; the member still presses the tool's own button. */
  function openToolFromHash() {
    var hash = "";
    try { hash = String((window.location && window.location.hash) || ""); } catch (e) { hash = ""; }
    var m = /^#tool=([a-z0-9-]+)(?:&prefill=([^&]*))?$/.exec(hash);
    if (!m) return;
    var tool = TOOLS.filter(function (t) { return t.id === m[1] && !t.adminOnly; })[0];
    var body = tool && document.getElementById(toolDomId(tool.id, "body"));
    if (!body) return;
    body.hidden = false;
    var caret = document.getElementById(toolDomId(tool.id, "caret"));
    if (caret) caret.textContent = "Hide";
    if (m[2]) {
      var field = (tool.fields || []).filter(function (f) { return f.type === "textarea" || f.type === "text" || !f.type; })[0];
      var input = field && document.getElementById(toolDomId(tool.id, "f_" + field.name));
      if (input && !input.value) { try { input.value = decodeURIComponent(m[2]).slice(0, 2000); } catch (e) {} }
    }
    var head = document.querySelector('[data-tool-toggle="' + tool.id + '"]');
    if (head) revealInTab(head);   // the Run tab (Nov 11 2026, agent tabs)
    if (head && typeof head.scrollIntoView === "function") head.scrollIntoView({ block: "start" });
  }

  /* OWNER-ONLY TOOLS. A tool with adminOnly: true is drawn and bound only when
     /api/auth/me says role "admin". For anyone else its slot stays empty — no
     button that would only answer 403. A /api/auth/me that cannot be read is
     an error line in the slot, never the form and never silence, because an
     unknown is not "not the owner". */
  function drawAdminTools() {
    var gated = TOOLS.filter(function (tool) { return tool.adminOnly; });
    if (!gated.length) return Promise.resolve();
    var token = tok();
    return fetch(API_URL + "/api/auth/me", { headers: { "Authorization": "Bearer " + token } })
      .then(readJsonResult)
      .then(function (res) {
        if (!res.ok || !res.parsed || !isPlainObject(res.data) || !isPlainObject(res.data.user)) {
          throw new Error((res.data && typeof res.data.error === "string" && res.data.error) || ("HTTP " + res.status));
        }
        return res.data.user.role === "admin";
      })
      .then(function (admin) {
        gated.forEach(function (tool) {
          var slot = document.getElementById(toolDomId(tool.id, "gate"));
          if (!slot) return;
          slot.innerHTML = admin ? toolMarkup(tool) : "";
          if (admin) bindTool(tool);
        });
      }, function (err) {
        gated.forEach(function (tool) {
          var slot = document.getElementById(toolDomId(tool.id, "gate"));
          if (!slot) return;
          slot.innerHTML = '<div class="ap-tool-msg err">Whether this account can use ' + esc(tool.label || tool.id) +
            ' could not be checked — reload to try again. (' + esc((err && err.message) || "unknown error") + ')</div>';
        });
      });
  }

  function bindTool(tool) {
    (function () {
      var head = document.querySelector('[data-tool-toggle="' + tool.id + '"]');
      if (head) {
        head.addEventListener("click", function () {
          var body = document.getElementById(toolDomId(tool.id, "body"));
          var caret = document.getElementById(toolDomId(tool.id, "caret"));
          if (!body) return;
          body.hidden = !body.hidden;
          if (caret) caret.textContent = body.hidden ? "Show" : "Hide";
        });
      }

      var runBtn = document.querySelector('[data-tool-run="' + tool.id + '"]');
      if (runBtn) runBtn.addEventListener("click", function () { runTool(tool); });

      (tool.fields || []).forEach(function (field) {
        if (field.type !== "rows") return;
        var id = toolDomId(tool.id, "f_" + field.name);
        var addBtn = document.querySelector('[data-addrow="' + id + '"]');
        var wrap = document.getElementById(id);
        if (!addBtn || !wrap) return;
        addBtn.addEventListener("click", function () {
          var first = wrap.querySelector(".ap-tool-row");
          if (!first) return;
          var clone = first.cloneNode(true);
          Array.prototype.forEach.call(clone.querySelectorAll("input"), function (i) { i.value = ""; });
          wrap.appendChild(clone);
        });
      });

      (tool.fields || []).forEach(function (field) {
        if (!field.showWhen) return;
        var ctl = document.getElementById(toolDomId(tool.id, "f_" + field.showWhen.field));
        var wrap = document.getElementById(toolDomId(tool.id, "w_" + field.name));
        if (!ctl || !wrap) return;
        var sync = function () { wrap.hidden = !toolFieldShown(tool, field); };
        ctl.addEventListener("change", sync);
        sync();
      });
    })();
  }

  /* ── button loading state ── */
  function setBtnLoading(loading) {
    var btn = document.getElementById("apLaunchBtn");
    if (!btn) return;
    if (loading) {
      btn.disabled = true;
      btn.innerHTML = '<span class="ap-spinner"></span>Running…';
    } else {
      btn.disabled = false;
      btn.textContent = "Launch Task";
    }
  }

  /* ── status helpers ── */
  function setMsg(text, cls) {
    var el = document.getElementById("apMsg");
    if (!el) return;
    el.textContent = text;
    el.className = "ap-msg" + (cls ? " " + cls : "");
  }

  /* NAMED (Nov 11 2026, agent tabs): the Live Status panel is gone, so a task
     launched here reports on the Live Activity strip's Now card instead, until
     the strip's next read of /live says what the server knows. */
  function setLive(dotCls, label, meta) {
    liveSet("now", label || "Idle", meta || "", dotCls === "running" ? "is-running" : null);
  }

  /* ── lightweight markdown → HTML renderer ── */
  function renderMarkdown(raw) {
    if (!raw) return "";
    function escH(s) {
      return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    }
    function inline(s) {
      return s
        .replace(/`([^`\n]+)`/g, '<code class="ap-md-code">$1</code>')
        .replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>")
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
        .replace(/_([^_\n]+)_/g, "<em>$1</em>");
    }
    var lines = raw.split("\n");
    var out = [], inUl = false, inOl = false, inTable = false, tableHeadDone = false, inCode = false, codeBuf = [];
    function closeLists() {
      if (inUl) { out.push("</ul>"); inUl = false; }
      if (inOl) { out.push("</ol>"); inOl = false; }
    }
    function closeTable() {
      if (!inTable) return;
      out.push(tableHeadDone ? "</tbody></table>" : "</thead></table>");
      inTable = false; tableHeadDone = false;
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^[ \t]*```/.test(line)) {
        if (!inCode) { closeLists(); closeTable(); inCode = true; codeBuf = []; }
        else { inCode = false; out.push('<pre class="ap-md-pre"><code>' + escH(codeBuf.join("\n")) + "</code></pre>"); }
        continue;
      }
      if (inCode) { codeBuf.push(line); continue; }
      if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line.trim())) {
        closeLists(); closeTable();
        out.push('<hr class="ap-md-hr">'); continue;
      }
      if (/^\|/.test(line)) {
        closeLists();
        if (/^\|[\s:|-]+\|$/.test(line)) {
          if (inTable && !tableHeadDone) { out.push("</thead><tbody>"); tableHeadDone = true; }
          continue;
        }
        var cells = line.replace(/^\||\|$/g, "").split("|");
        if (!inTable) { inTable = true; tableHeadDone = false; out.push('<table class="ap-md-table"><thead>'); }
        var tag = tableHeadDone ? "td" : "th";
        out.push("<tr>" + cells.map(function(c){ return "<" + tag + ">" + inline(escH(c.trim())) + "</" + tag + ">"; }).join("") + "</tr>");
        continue;
      }
      if (inTable) closeTable();
      var hm = line.match(/^(#{1,6})\s+(.*)/);
      if (hm) {
        closeLists();
        out.push('<div class="ap-md-h' + hm[1].length + '">' + inline(escH(hm[2])) + '</div>'); continue;
      }
      if (/^[-*+] /.test(line)) {
        if (inOl) { out.push("</ol>"); inOl = false; }
        if (!inUl) { out.push('<ul class="ap-md-ul">'); inUl = true; }
        out.push("<li>" + inline(escH(line.slice(2))) + "</li>"); continue;
      }
      if (/^\d+\. /.test(line)) {
        if (inUl) { out.push("</ul>"); inUl = false; }
        if (!inOl) { out.push('<ol class="ap-md-ol">'); inOl = true; }
        out.push("<li>" + inline(escH(line.replace(/^\d+\. /,""))) + "</li>"); continue;
      }
      if (/^\s*$/.test(line)) {
        closeLists(); closeTable();
        out.push('<div class="ap-md-gap"></div>'); continue;
      }
      closeLists(); closeTable();
      out.push('<p class="ap-md-p">' + inline(escH(line)) + '</p>');
    }
    closeLists(); closeTable();
    if (inCode) out.push('<pre class="ap-md-pre"><code>' + escH(codeBuf.join("\n")) + "</code></pre>");
    return out.join("");
  }

  /* strips markdown symbols for plain-text preview snippets */
  function stripMarkdown(raw) {
    if (!raw) return "";
    return raw
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\*\*\*(.+?)\*\*\*/g, "$1")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__(.+?)__/g, "$1")
      .replace(/\*(.+?)\*/g, "$1")
      .replace(/_(.+?)_/g, "$1")
      .replace(/^[-*+] /gm, "")
      .replace(/^\d+\. /gm, "")
      .replace(/^\|.+\|$/gm, "")
      .replace(/^[\s\-:|]+$/gm, "")
      .replace(/^\s*[-*_]{3,}\s*$/gm, "")
      .replace(/\n+/g, " ")
      .trim();
  }

  /* ── prepend fresh result card into Task History ── */
  function prependResultCard(task) {
    var histEl = document.getElementById("apHistory");
    if (!histEl) return;

    var emptyEl = histEl.querySelector(".ap-empty-state");
    if (emptyEl) emptyEl.parentNode.removeChild(emptyEl);

    var wrapper = histEl.querySelector(".ap-history");
    if (!wrapper) {
      wrapper = document.createElement("div");
      wrapper.className = "ap-history";
      histEl.insertBefore(wrapper, histEl.firstChild);
    }

    var prompt    = task.prompt || pendingPrompt || "Task";
    var result    = task.result || "";
    var timestamp = fmt(task.updated_at || task.created_at || new Date().toISOString());
    var taskType  = task.task_type || "general";
    var isSocial  = (taskType === "social_media_drafts");

    var card = document.createElement("div");
    card.className = "ap-result-card";

    /* common header — same for all task types */
    card.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;flex-wrap:wrap">' +
        '<div class="ap-result-status" style="font-size:.9rem;font-weight:800;color:' + (isSocial ? (typeof BFTheme !== "undefined" ? BFTheme.color("--bf-accent-a", "#22d3ee") : "#22d3ee") : "#4ade80") + '">' +
          (isSocial ? "✦ Drafts Ready — Review Below" : "✓ Task Completed") +
        '</div>' +
        '<div style="font-size:.72rem;color:#8888aa">' + esc(timestamp) + ' · ' + esc(taskType) + '</div>' +
      '</div>' +
      '<div class="ap-result-sublabel" style="color:#c4b5fd">Your Request</div>' +
      '<div class="ap-result-input">' + esc(prompt) + '</div>';

    if (isSocial) {
      /* split on the machine-parseable delimiter the prompt builder uses */
      var posts = result.split(/\n?---POST---\n?/).map(function(s) { return s.trim(); }).filter(Boolean);
      if (!posts.length) posts = result ? [result] : ["No result returned."];

      var draftsLabel = document.createElement("div");
      draftsLabel.className = "ap-result-sublabel";
      draftsLabel.textContent = posts.length + (posts.length === 1 ? " Draft" : " Drafts") + " — Approve individually";
      card.appendChild(draftsLabel);

      posts.forEach(function(postContent, idx) {
        var postCard = document.createElement("div");
        postCard.className = "ap-social-post";

        var postNum = document.createElement("div");
        postNum.className = "ap-social-post-num";
        postNum.textContent = "Post " + (idx + 1) + " of " + posts.length;
        postCard.appendChild(postNum);

        var contentEl = document.createElement("div");
        contentEl.className = "ap-result-body";
        contentEl.innerHTML = renderMarkdown(postContent);
        postCard.appendChild(contentEl);

        var actions = document.createElement("div");
        actions.style.cssText = "display:flex;gap:10px;margin-top:10px;flex-wrap:wrap";
        var approveBtn = document.createElement("button");
        approveBtn.type = "button";
        approveBtn.className = "ap-approve-btn";
        approveBtn.innerHTML = "✓ Approve &amp; Save Draft";
        var rejectBtn = document.createElement("button");
        rejectBtn.type = "button";
        rejectBtn.className = "ap-reject-btn";
        rejectBtn.textContent = "✕ Reject";
        var msgEl = document.createElement("div");
        msgEl.className = "ap-approve-msg";
        msgEl.style.cssText = "margin-top:6px;font-size:.78rem;min-height:14px;color:#8892b8";

        approveBtn.addEventListener("click", function() { approveDraft(postContent, postCard); });
        rejectBtn.addEventListener("click",  function() { rejectDraft(postCard); });

        actions.appendChild(approveBtn);
        actions.appendChild(rejectBtn);
        postCard.appendChild(actions);
        postCard.appendChild(msgEl);
        card.appendChild(postCard);
      });
    } else {
      /* non-social: render full result as one block */
      var respLabel = document.createElement("div");
      respLabel.className = "ap-result-sublabel";
      respLabel.textContent = "AI Response";
      var respBody = document.createElement("div");
      respBody.className = "ap-result-body";
      respBody.innerHTML = renderMarkdown(result || "No result returned.");
      card.appendChild(respLabel);
      card.appendChild(respBody);
    }

    if (task.id) {
      try {
        card.insertAdjacentHTML("beforeend", ratingBarHtml(String(task.id)));
        attachRatingBars(card);
      } catch (e) {}
    }

    wrapper.insertBefore(card, wrapper.firstChild);
    try { saveToLibrary(task); } catch(e) {}
  }

  /* "PUBLISHED." ONLY WITH PROOF. The answer to POST /api/social-drafts proves a
     post went out only when its draft is status "published" AND carries the
     platform's id for the post (platform_post_uri, or zernio_post_id from the
     Zernio path). Anything less is said as what it is: published: false keeps
     its own sentence, a scheduled draft is scheduled, and everything else is a
     saved draft — never "Published." on the strength of a missing flag. The
     same function is in agents/content.html. */
  function draftSaveOutcome(data) {
    var draft = data && data.draft && typeof data.draft === "object" ? data.draft : {};
    var postId = (typeof draft.platform_post_uri === "string" && draft.platform_post_uri) ||
      (typeof draft.zernio_post_id === "string" && draft.zernio_post_id);
    if (draft.status === "published" && postId) {
      return { status: "✓ Published", message: "Published." };
    }
    if (data && data.published === false) {
      return { status: "✓ Saved as draft", message: "Saved as a draft — not published. Publishing to social accounts is turned off for now." };
    }
    if (draft.status === "scheduled") {
      return { status: "✓ Scheduled", message: "Scheduled; not published yet." };
    }
    return { status: "✓ Saved as draft", message: "Saved as a draft; not published." };
  }

  /* ── approve draft → POST /api/social-drafts ── */
  function approveDraft(result, card) {
    var approveBtn = card.querySelector(".ap-approve-btn");
    var rejectBtn  = card.querySelector(".ap-reject-btn");
    var msgEl      = card.querySelector(".ap-approve-msg");
    var token = tok();
    if (!token) {
      if (msgEl) { msgEl.textContent = "Not signed in."; msgEl.style.color = "#f87171"; }
      return;
    }
    if (approveBtn) { approveBtn.disabled = true; approveBtn.innerHTML = '<span class="ap-spinner"></span>Saving…'; }
    if (rejectBtn)  rejectBtn.disabled = true;

    fetch(API_URL + "/api/social-drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
      body: JSON.stringify({ platform: "instagram", content: result, status: "pending" })
    })
    .then(function(r) { return r.json().then(function(d) { return { ok: r.ok, data: d }; }); })
    .then(function(res) {
      if (!res.ok) throw new Error(res.data.error || "Save failed");
      var actionRow = card.querySelector(".ap-approve-btn") && card.querySelector(".ap-approve-btn").parentNode;
      if (actionRow) actionRow.style.display = "none";
      var statusEl = card.querySelector(".ap-result-status");
      /* Says what the server did — see the same line in agents/content.html. */
      var outcome = draftSaveOutcome(res.data);
      if (statusEl) { statusEl.textContent = outcome.status; statusEl.style.color = "#4ade80"; }
      if (msgEl) { msgEl.textContent = outcome.message; msgEl.style.color = "#4ade80"; }
      loadApprovalQueue();
    })
    .catch(function(e) {
      if (approveBtn) { approveBtn.disabled = false; approveBtn.innerHTML = "✓ Approve &amp; Save Draft"; }
      if (rejectBtn)  rejectBtn.disabled = false;
      if (msgEl) { msgEl.textContent = e.message || "Save failed."; msgEl.style.color = "#f87171"; }
    });
  }

  /* ── reject draft → fade-remove card ── */
  function rejectDraft(card) {
    card.style.transition = "opacity .3s ease, transform .3s ease";
    card.style.opacity = "0";
    card.style.transform = "translateY(-6px)";
    setTimeout(function() { if (card.parentNode) card.parentNode.removeChild(card); }, 320);
  }

  /* ── load & render approval queue ── */
  function loadApprovalQueue() {
    var el = document.getElementById("apApprovalQueue");
    if (!el) return;
    var token = tok();
    /* The one way this load never starts. Returning here used to leave the
       placeholder claiming an empty queue; it would now leave "Loading…" up
       for good, so it says what is actually true. */
    if (!token) {
      el.innerHTML = '<div class="ap-queue-empty">Sign in to see your approval queue.</div>';
      return;
    }
    fetch(API_URL + "/api/social-drafts", {
      headers: { "Authorization": "Bearer " + token }
    })
    .then(okJson)
    .then(function(data) {
      var drafts = (data && Array.isArray(data.drafts)) ? data.drafts : [];
      renderApprovalQueue(drafts);
    })
    .catch(function(err) {
      showLoadFailure(document.getElementById("apApprovalQueue"),
        "Your approval queue could not be loaded (" + ((err && err.message) || "the request failed") +
        ") — this is not a statement that it is empty.",
        loadApprovalQueue, { clearIf: ".ap-queue-empty", keepIf: ".ap-queue-list" });
    });
  }

  function renderApprovalQueue(drafts) {
    var el = document.getElementById("apApprovalQueue");
    if (!el) return;
    if (!drafts.length) {
      el.innerHTML = '<div class="ap-queue-empty">No drafts in queue yet. Approve a Social Media Drafts result to add one.</div>';
      return;
    }
    var html = '<div class="ap-queue-list">';
    drafts.slice(0, 20).forEach(function(d) {
      var preview  = d.content ? (d.content.length > 220 ? d.content.slice(0, 220) + "…" : d.content) : "—";
      var platform = d.platform || "general";
      var status   = d.status   || "pending";
      html +=
        '<div class="ap-queue-item">' +
          '<div class="ap-queue-item-head">' +
            '<span class="ap-queue-platform">' + esc(platform) + '</span>' +
            '<span class="ap-queue-status">'   + esc(status)   + '</span>' +
            '<span class="ap-queue-time">'     + esc(fmt(d.created_at)) + '</span>' +
            (d.proposal_id ? whyLinkHtml("proposal:" + d.proposal_id) : '') +
          '</div>' +
          '<div class="ap-queue-preview">' + esc(preview) + '</div>' +
        '</div>';
    });
    html += '</div>';
    el.innerHTML = html;
  }

  /* ── DICTATION ────────────────────────────────────────────────────────────

     The browser's own speech recognition, and nothing else: no server, no
     upload, no dependency, and nothing recorded or stored anywhere. The audio
     never reaches this application — the browser hands back text and that text
     goes into the task box.

     NOTE ON PRIVACY, SO IT IS NOT OVERSTATED: in Chrome and Edge this API sends
     audio to a Google speech service to be transcribed. That is the browser's
     doing, outside this page's reach and covered by the permission prompt the
     user answers. What is true of THIS code is that it keeps nothing: no
     recording is made, no audio is read, and the only thing retained is the text
     the user can see in the box.

     SUPPORT IS DETECTED, NEVER ASSUMED. If the constructor is missing the button
     is not built at all — a microphone button that cannot listen is worse than no
     button, because it looks like a broken feature rather than an absent one.
     Today that detection excludes Firefox, which does not implement the API;
     Chrome, Edge and Safari (all prefixed as webkitSpeechRecognition) get it. The
     detection is what decides, so a browser that ships it tomorrow needs no change
     here. */
  function speechRecognitionCtor() {
    if (typeof window === "undefined") return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  /* Every error the Web Speech API can raise, each with something true to say.
     None of them is silent, and none of them leaves the box unusable — typing is
     always still there, which is why these read as statements rather than
     failures.

     "not-allowed" AND "service-not-allowed" ARE NORMAL ANSWERS, NOT FAULTS. The
     user was asked for the microphone and said no, or their browser said no on
     their behalf. The reply says what is blocked and where to unblock it, in the
     neutral message colour rather than the red one, because nothing went wrong. */
  var DICTATION_MESSAGES = {
    "not-allowed": {
      text: "The microphone is blocked for this site. Allow it from the padlock or " +
        "camera icon in your browser's address bar, then press Dictate again. " +
        "Typing still works in the meantime.",
      tone: ""
    },
    "service-not-allowed": {
      text: "Your browser or operating system is not allowing speech recognition for " +
        "this site. Check its microphone and privacy settings, then press Dictate " +
        "again. Typing still works in the meantime.",
      tone: ""
    },
    "audio-capture": {
      text: "No microphone was found. Check that one is connected and enabled, then " +
        "press Dictate again.",
      tone: "err"
    },
    "no-speech": {
      text: "Nothing was heard, so nothing was added. Press Dictate and speak again.",
      tone: ""
    },
    "network": {
      text: "Speech recognition could not reach the service it needs. Nothing was " +
        "added — check your connection, or type the task instead.",
      tone: "err"
    },
    "aborted": {
      /* Raised by our own stop() as well as by the browser interrupting, so this
         is deliberately not an error: in the common case it is the user pressing
         Stop dictating. */
      text: "Dictation stopped.",
      tone: ""
    },
    "language-not-supported": {
      text: "Dictation is not available for this page's language, so nothing was " +
        "added. You can type the task instead.",
      tone: "err"
    },
    "bad-grammar": {
      text: "Dictation could not use its grammar settings, so nothing was added. " +
        "You can type the task instead.",
      tone: "err"
    }
  };

  function dictationMessage(code) {
    if (Object.prototype.hasOwnProperty.call(DICTATION_MESSAGES, String(code))) {
      return DICTATION_MESSAGES[String(code)];
    }
    /* An error the spec adds later, or a browser invents. Saying the code is more
       use than "something went wrong", because it is the only thing that makes the
       report searchable. */
    return {
      text: "Dictation stopped: the browser reported \"" + String(code || "unknown") +
        "\". Nothing was added — you can type the task instead.",
      tone: "err"
    };
  }

  function bindDictation() {
    var Recognition = speechRecognitionCtor();
    if (!Recognition) return null;

    var box = document.getElementById("apTaskPrompt");
    var launch = document.getElementById("apLaunchBtn");
    if (!box || !launch || !launch.parentNode) return null;

    /* Built here rather than in inject() so that on a browser without the API the
       markup is exactly what it was before this feature existed. */
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "apDictateBtn";
    btn.className = "ap-sched-btn ghost";
    btn.setAttribute("aria-pressed", "false");
    /* The one piece of styling this needed. .ap-row would give the gap, but the
       Launch button is not in one, and wrapping it would restructure markup shared
       by eighteen pages for a margin. Everything else — the button, its listening
       colour, the pulsing dot, the message line — reuses ap-sched-btn/.ghost,
       .danger, .ap-dot/.running and .ap-msg as they are. */
    btn.style.marginLeft = "10px";
    btn.style.verticalAlign = "middle";

    var dot = document.createElement("span");
    dot.className = "ap-dot idle";
    dot.style.display = "inline-block";
    dot.style.marginRight = "7px";
    btn.appendChild(dot);

    var label = document.createElement("span");
    label.textContent = "Dictate";
    btn.appendChild(label);

    var msgEl = document.createElement("div");
    msgEl.id = "apDictateMsg";
    msgEl.className = "ap-msg";

    launch.parentNode.insertBefore(btn, launch.nextSibling);
    launch.parentNode.insertBefore(msgEl, btn.nextSibling);

    var recognition = null;
    var listening = false;

    function say(text, tone) {
      msgEl.className = "ap-msg" + (tone ? " " + tone : "");
      msgEl.textContent = text || "";
    }

    /* The listening state, in the page's own vocabulary: the same small button
       turns from ghost to danger red, the .ap-dot beside it goes from idle grey to
       the pulsing cyan this page already uses for "running", and the label says
       what the next press will do — the two-state button pattern used elsewhere in
       this file. aria-pressed carries the same state to a screen reader. */
    function setListening(on) {
      listening = on;
      btn.className = on ? "ap-sched-btn danger" : "ap-sched-btn ghost";
      dot.className = on ? "ap-dot running" : "ap-dot idle";
      label.textContent = on ? "Stop dictating" : "Dictate";
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    }

    /* APPEND, NEVER REPLACE. Somebody half way through typing a sentence who
       reaches for the microphone must find their sentence still there. The
       transcript is added to the end of whatever is in the box, with one space
       inserted only when the existing text does not already end in whitespace, and
       the caret is left at the end so typing continues where the speech stopped. */
    function append(text) {
      if (!text) return;
      var existing = box.value == null ? "" : String(box.value);
      var joiner = (existing === "" || /\s$/.test(existing)) ? "" : " ";
      box.value = existing + joiner + text;
      try {
        box.selectionStart = box.value.length;
        box.selectionEnd = box.value.length;
      } catch (e) { /* a browser that will not take a caret position; the text is in */ }
      if (typeof box.focus === "function") box.focus();
    }

    function start() {
      if (listening) return;

      recognition = new Recognition();
      recognition.continuous = true;
      /* FINAL RESULTS ONLY, DELIBERATELY. Interim results would mean writing a
         guess into the box and replacing it on every event — and "replace what I
         just put in the box" is exactly the operation that eats the sentence the
         user typed before pressing the button, the moment an index is off by one
         or an event arrives out of order. Speech is appended once it is settled;
         the pulsing dot is what says it is listening in the meantime. */
      recognition.interimResults = false;
      recognition.lang = (document.documentElement && document.documentElement.lang) || "en-US";

      recognition.onresult = function (event) {
        var chunk = "";
        var results = event && event.results ? event.results : [];
        var from = event && typeof event.resultIndex === "number" ? event.resultIndex : 0;
        for (var i = from; i < results.length; i++) {
          if (results[i] && results[i].isFinal && results[i][0]) {
            chunk += results[i][0].transcript;
          }
        }
        chunk = chunk.replace(/^\s+|\s+$/g, "");
        if (!chunk) return;
        append(chunk);
        say("Added. Still listening — press Stop dictating when you are done.");
      };

      recognition.onerror = function (event) {
        var message = dictationMessage(event && event.error);
        say(message.text, message.tone);
        /* onend follows an error in every browser that implements this, but the
           state is cleared here too: a button stuck on "Stop dictating" over a
           recogniser that has already given up is the one outcome with no way
           out. */
        setListening(false);
      };

      recognition.onend = function () {
        recognition = null;
        setListening(false);
      };

      try {
        recognition.start();
      } catch (e) {
        /* start() throws if it is called while already running. Nothing is
           listening in that case either, so the state is cleared and said. */
        recognition = null;
        setListening(false);
        say("Dictation could not start. Press Dictate to try again, or type the task.", "err");
        return;
      }

      setListening(true);
      say("Listening. Speak, then press Stop dictating — your text is added to the box.");
    }

    /* WHEN LISTENING STOPS, AND WHY THOSE MOMENTS:

         the button is pressed again  — the explicit stop;
         the recogniser ends itself   — onend, which also fires after an error;
         the page is being left       — pagehide, which covers navigation, a closed
                                        tab and the back/forward cache, where
                                        unload alone does not;
         the tab is hidden            — visibilitychange, so a microphone is never
                                        live on a page nobody is looking at.

       BLUR IS DELIBERATELY NOT ONE OF THEM. The textarea loses focus the instant
       the user reaches for the Stop button — and again when the browser raises its
       own permission prompt — so stopping on blur would end dictation exactly when
       somebody is trying to use it. "Loses focus for good" is the page going away,
       and that is what is listened for. */
    function stop() {
      if (!recognition) { setListening(false); return; }
      try {
        recognition.stop();
      } catch (e) {
        try { recognition.abort(); } catch (e2) { /* already gone */ }
        recognition = null;
        setListening(false);
      }
    }

    btn.addEventListener("click", function () {
      if (listening) stop(); else start();
    });

    if (typeof window.addEventListener === "function") {
      window.addEventListener("pagehide", function () { if (listening) stop(); });
    }
    if (typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", function () {
        if (document.hidden && listening) stop();
      });
    }

    return { button: btn, message: msgEl, stop: stop, isListening: function () { return listening; } };
  }

  /* ── task submission ── */
  function launchTask() {
    var promptEl = document.getElementById("apTaskPrompt");
    var typeEl   = document.getElementById("apTaskType");
    var token    = tok();

    if (!token)  { setMsg("Not signed in.", "err"); return; }
    var userPrompt = promptEl ? promptEl.value.trim() : "";
    if (!userPrompt) { setMsg("Enter a task prompt first.", "err"); return; }

    var taskType  = typeEl ? typeEl.value : "general";
    pendingPrompt = userPrompt;

    if (taskType === "social_media_drafts") {
      setBtnLoading(true);
      setMsg("Loading business profile…");
      setLive("running", "Preparing…", "Fetching business context");

      console.log("[Content Agent] Fetching business profile:", API_URL + "/api/business-profile", "| Auth: Bearer " + token.slice(0, 12) + "…");
      fetch(API_URL + "/api/business-profile", {
        headers: { "Authorization": "Bearer " + token }
      })
      .then(function (r) {
        if (!r.ok) throw new Error("Could not load business profile (HTTP " + r.status + ")");
        return r.json();
      })
      .then(function (d) {
        var finalPrompt = buildSocialPrompt(d.profile, userPrompt);
        setMsg("Launching task…");
        setLive("running", "Launching…", "Sending to " + AGENT_LABEL);
        doSubmit(finalPrompt, taskType, userPrompt, promptEl);
      })
      .catch(function (e) {
        setBtnLoading(false);
        setMsg(e.message || "Could not load profile.", "err");
        setLive("err", "Error", e.message || "");
      });
    } else {
      setBtnLoading(true);
      setMsg("Launching task…");
      setLive("running", "Launching…", "Sending to " + AGENT_LABEL);
      doSubmit(userPrompt, taskType, userPrompt, promptEl);
    }
  }

  /* builds enriched prompt that produces exactly 5 discrete posts separated by ---POST--- */
  function buildSocialPrompt(profile, userPrompt) {
    var p = profile || {};
    var lines = [
      "You are a social media copywriter. Produce exactly 5 ready-to-post social media posts.",
      "",
      "STRICT RULES:",
      "- Each post must be self-contained: full caption and relevant hashtags only.",
      "- Do NOT write a strategy, content calendar, plan, section headers, commentary, or any intro/outro text.",
      "- Separate every post with this exact delimiter on its own line: ---POST---",
      "- No text before the first post. No text after the last post. Only the 5 posts and the 4 delimiters between them.",
      "",
      "BUSINESS CONTEXT:"
    ];
    if (p.business_name)     lines.push("Business Name: "       + p.business_name);
    if (p.industry)          lines.push("Industry: "            + p.industry);
    if (p.brand_voice)       lines.push("Brand Voice: "         + p.brand_voice);
    if (p.brand_values)      lines.push("Brand Values: "        + p.brand_values);
    if (p.target_audience)   lines.push("Target Audience: "     + p.target_audience);
    if (p.business_goals)    lines.push("Business Goals: "      + p.business_goals);
    if (p.products_services) lines.push("Products & Services: " + p.products_services);
    if (p.description)       lines.push("About the Business: "  + p.description);
    if (p.banned_topics)     lines.push("Topics to Avoid: "     + p.banned_topics);
    lines.push(
      "",
      "USER REQUEST:", userPrompt,
      "",
      "OUTPUT — exactly 5 posts, each separated by ---POST--- (the delimiter must appear on its own line):"
    );
    return lines.join("\n");
  }

  /* sends prompt to /api/ai/tasks; displayPrompt is shown in the result card */
  function doSubmit(finalPrompt, taskType, displayPrompt, promptEl) {
    var token = tok();
    fetch(API_URL + "/api/ai/tasks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify({
        agent_type: AGENT_TYPE,
        task_type:  taskType,
        prompt:     finalPrompt
      })
    })
    .then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
    })
    .then(function (res) {
      if (res.data && res.data.paused === true) { var hs = document.createElement("script"); hs.src = "/scripts/bf-help.js"; hs.onload = function () { if (window.BFHelp) window.BFHelp.paused(); }; document.head.appendChild(hs); }   // SNH 2026-12-25: 423. BEFORE: the error line only
      if (!res.ok) { var no = new Error(res.data.error || ("Server error " + res.status)); no.answer = res.data; throw no; }   // POL 2026-12-25: + the answer, for the help card. BEFORE: the words only

      var taskId       = res.data.task && res.data.task.id;
      var directResult = res.data.result || (res.data.task && res.data.task.result);

      if (promptEl) promptEl.value = "";

      if (directResult) {
        setBtnLoading(false);
        setMsg("Task completed!", "ok");
        setLive("ok", "Completed", fmt(new Date().toISOString()));
        prependResultCard({
          prompt: displayPrompt, result: directResult,
          task_type: taskType, created_at: new Date().toISOString(), status: "completed"
        });
        loadHistory();
      } else if (taskId) {
        activeTaskId = taskId;
        setMsg("Task running — waiting for result…", "ok");
        setLive("running", "Running", "Task ID: " + taskId);
        startPoll(taskId, displayPrompt);
      } else {
        setBtnLoading(false);
        setMsg("Task accepted.", "ok");
        setLive("ok", "Accepted", "");
      }
    })
    .catch(function (e) {
      setBtnLoading(false);
      setMsg(e.message || "Task failed.", "err");
      helpUnder(document.getElementById("apMsg"), e.answer);   // POL 2026-12-25. BEFORE: the words only
      setLive("err", "Error", e.message || "");
    });
  }

  /* ── task polling ── */
  function startPoll(taskId, promptText) {
    if (pollTimer) clearInterval(pollTimer);
    var ticks = 0;
    pollTimer = setInterval(function () {
      ticks++;
      if (ticks > 72) {
        clearInterval(pollTimer);
        setBtnLoading(false);
        setLive("idle", "Idle", "Polling timed out — check mailbox for results");
        return;
      }
      var token = tok();
      if (!token) { clearInterval(pollTimer); setBtnLoading(false); return; }

      fetch(API_URL + "/api/ai/tasks/" + taskId, {
        headers: { "Authorization": "Bearer " + token }
      })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !data.task) return;
        var t = data.task;
        if (t.status === "completed") {
          clearInterval(pollTimer);
          setBtnLoading(false);
          setMsg("Task completed!", "ok");
          setLive("ok", "Completed", "Finished: " + fmt(t.updated_at || t.created_at));
          if (!t.prompt) t.prompt = promptText;
          prependResultCard(t);
          loadHistory();
        } else if (t.status === "requires_approval") {
          /* Terminal, not in-progress. The agent finished and filed a proposal;
             nothing further will arrive on this task. Without this branch it fell
             to the else below, kept polling, and reported a six-minute timeout for
             work that had already succeeded. */
          clearInterval(pollTimer);
          setBtnLoading(false);
          setMsg("Task complete — proposal awaiting your approval.", "ok");
          setLive("ok", "Awaiting approval", "Finished: " + fmt(t.updated_at || t.created_at));
        } else if (t.status === "failed") {
          clearInterval(pollTimer);
          setBtnLoading(false);
          setMsg("Task failed: " + (t.error || "Unknown error"), "err");
          setLive("err", "Failed", t.error || "");
        } else {
          setLive("running", "Running", "Status: " + (t.status || "processing") + " · " + fmt(t.created_at));
        }
      })
      .catch(function () {});
    }, 5000);
  }

  /* ── load history from API ── */
  function loadHistory() {
    var token = tok();
    if (!token) return;

    fetch(API_URL + "/api/ai/tasks?agent_type=" + encodeURIComponent(AGENT_TYPE) + "&limit=50", {
      headers: { "Authorization": "Bearer " + token }
    })
    .then(okJson)
    .then(function (data) {
      var tasks = (data && Array.isArray(data.tasks)) ? data.tasks : [];
      renderHistory(tasks);
    })
    .catch(function (err) {
      /* Agent Stats does not come from this read (renderLiveStats), so a
         failure here says only that the list is missing. */
      showLoadFailure(document.getElementById("apHistory"),
        "Your task history could not be loaded (" + ((err && err.message) || "the request failed") +
        ") — the list here is not a record of what this agent has done.",
        loadHistory, { clearIf: ".ap-empty-state", keepIf: ".ap-history" });
    });
  }

  /* ── stats + bar chart: ONE STATS TRUTH ───────────────────────────────────
     From this agent's /live answer (liveRender calls this), and nothing else:
     runs_7d, completed_7d and failed_7d count ai_tasks with dry runs left out,
     and days_ago_7d splits runs_7d by day (bucket 0 is the last 24 hours). The
     old tiles counted a 50-row page of the history list, dry runs included,
     and the pages' own tile read ai_agents.tasks_completed, which only an
     approved proposal moves; neither is shown any more. A section the server
     could not read says so, never 0. The chart shows only when there is a run
     to draw; otherwise it says "No runs this week". */
  function renderLiveStats(a) {
    var setVal = function (id, v) {
      var el = document.getElementById(id);
      if (el) el.textContent = String(v);
    };
    var chartEl   = document.getElementById("apChart");
    var daysLblEl = document.getElementById("apChartDays");
    var emptyEl   = document.getElementById("apChartEmpty");
    var showChart = function (on, words) {
      if (chartEl) chartEl.hidden = !on;
      if (daysLblEl) daysLblEl.hidden = !on;
      if (emptyEl) { emptyEl.hidden = on; emptyEl.textContent = words || ""; }
    };
    var runs = a && a.runs;
    if (!runs || runs.unavailable !== undefined) {
      ["apStatTotal", "apStatDone", "apStatFailed", "apStatLast"].forEach(function (id) { setVal(id, "Could not be read"); });
      showChart(false, "This week's runs could not be read just now.");
      return;
    }
    setVal("apStatTotal",  runs.runs_7d);
    setVal("apStatDone",   typeof runs.completed_7d === "number" ? runs.completed_7d : "—");
    setVal("apStatFailed", runs.failed_7d);
    setVal("apStatLast",   runs.last ? fmt(runs.last.finished_at || runs.last.started_at) : "Never");

    if (!chartEl) return;
    var byDay = Array.isArray(runs.days_ago_7d) && runs.days_ago_7d.length === 7 ? runs.days_ago_7d : null;
    var buckets = [0,0,0,0,0,0,0];
    if (byDay) byDay.forEach(function (n, ago) { buckets[6 - ago] = Number(n) || 0; });
    var drawn = buckets.reduce(function (s, n) { return s + n; }, 0);
    if (!byDay || !drawn) {
      chartEl.innerHTML = "";
      if (daysLblEl) daysLblEl.innerHTML = "";
      showChart(false, "No runs this week");
      return;
    }
    showChart(true, "");
    var peak = Math.max.apply(null, buckets) || 1;
    var labels = dayLabels();
    var accentSafe = esc(ACCENT);

    chartEl.innerHTML = buckets.map(function (v, i) {
      var pct   = v / peak;
      var h     = Math.max(4, Math.round(pct * 48));
      var alpha = (0.22 + pct * 0.6).toFixed(2);
      return '<div class="ap-bar" style="height:' + h + 'px;background:' + accentSafe +
        ';opacity:' + alpha + '" title="' + v + ' task' + (v === 1 ? '' : 's') +
        ' · ' + esc(labels[i]) + '"></div>';
    }).join("");

    if (daysLblEl) {
      daysLblEl.innerHTML = labels.map(function (l) {
        return '<div class="ap-chart-day">' + esc(l) + '</div>';
      }).join("");
    }
  }

  /* ── history list ── */
  function renderHistory(tasks) {
    var el = document.getElementById("apHistory");
    if (!el) return;

    if (!tasks.length) {
      el.innerHTML = '<div class="ap-empty-state">No tasks run yet for ' + esc(AGENT_LABEL) +
        '. Use the launcher above to run your first task.</div>';
      return;
    }

    var html = '<div class="ap-history">';
    tasks.slice(0, 15).forEach(function (t) {
      var promptText = t.prompt || t.task_type || "Task";
      var title      = promptText.length > 90 ? promptText.slice(0, 90) + "…" : promptText;
      var hasResult  = !!(t.result);
      var plainPreview = hasResult ? stripMarkdown(t.result) : "Processing…";
      var preview = plainPreview.length > 180 ? plainPreview.slice(0, 180) + "…" : plainPreview;
      var statusCls  = (t.status === "completed") ? "completed"
        : (t.status === "failed") ? "failed"
        : "processing";

      html +=
        '<div class="ap-hist-item">' +
          '<div class="ap-hist-title">' + esc(title) + '</div>' +
          '<div class="ap-hist-meta">' + esc(fmt(t.created_at)) + ' · ' + esc(t.task_type || "general") + '</div>' +
          '<div class="ap-hist-preview">' + esc(preview) + '</div>' +
          (hasResult ? '<div class="ap-hist-full">' + renderMarkdown(t.result) + '</div>' : '') +
          '<span class="ap-hist-tag ' + statusCls + '">' + esc(t.status || "unknown") + '</span>' +
          (t.id ? whyLinkHtml("ai_task:" + t.id) : '') +
          (hasResult ? '<button class="ap-hist-expand" type="button">Show full response ▾</button>' : '') +
        '</div>';
    });
    html += '</div>';
    el.innerHTML = html;
  }

  /* ── save completed task result to Content Library ── */
  function saveToLibrary(task) {
    if (!task || !task.result) return;
    try {
      fetch("https://dynamic-prosperity-production-5382.up.railway.app/api/content-library", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + (localStorage.getItem("bf_token") || ""),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          type:       "blog",
          title:      AGENT_TYPE + " task",
          keyword:    task.task_type || "",
          source_url: "",
          body:       task.result || ""
        })
      }).catch(function () {});
    } catch (e) {}
  }

  /* ── business context: GET /api/business-profile and nothing else ──────────
     The grid shows "Loading…" until the server answers, then the profile's own
     fields. No profile is said as no profile; a failed read is said as a
     failed read, with nothing shown in the profile's place. Nothing here reads
     bf_user, bf_executive_memory, bf_executive_agent_memory or a page's agent
     key in them: what those held was written in this browser, and the
     executive stores by the dashboard's removed simulations. */
  function loadBusinessContext() {
    var grid = document.getElementById("businessContextGrid");
    if (!grid) return;
    var token = tok();
    if (!token) {
      grid.innerHTML = '<p class="ap-msg err" style="grid-column:1/-1">Sign in to see your business profile.</p>';
      return;
    }
    try {
      fetch(API_URL + "/api/business-profile", {
        headers: { "Authorization": "Bearer " + token }
      })
      .then(okJson)
      .then(function(d) {
        removeLoadFailure(grid);
        if (!d || !d.profile) {
          grid.innerHTML = '<p class="ap-msg" style="grid-column:1/-1">No business profile is saved yet.</p>';
          return;
        }
        var p = d.profile;
        var fields = [
          { label: "Business",    value: p.business_name   || "—" },
          { label: "Industry",    value: p.industry        || "—" },
          { label: "Website",     value: p.website         || "—" },
          { label: "Location",    value: p.location        || "—" },
          { label: "Competitors", value: p.top_competitors || "—" }
        ];
        var html = "";
        for (var i = 0; i < fields.length; i++) {
          html += '<div class="context-item"><label>' + esc(fields[i].label) + '</label><span>' + esc(String(fields[i].value)) + '</span></div>';
        }
        grid.innerHTML = html;
      })
      .catch(function(err) { showContextFailure(grid, err); });
    } catch (e) {
      showContextFailure(grid, e);
    }
  }

  function showContextFailure(grid, err) {
    grid.innerHTML = "";
    showLoadFailure(grid,
      "Your business profile could not be loaded from the server (" + ((err && err.message) || "the request failed") +
      "), so none of it is shown.",
      loadBusinessContext, { spanGrid: true });
  }

  /* ── "Last run": this agent's newest ai_tasks row ──────────────────────────
     GET /api/ai/tasks?agent_type=…&limit=1. Its time, linked to the run itself
     on run.html. An agent that has never run has no last run, and the line is
     removed rather than saying "Never" on a guess; a failed read says so. */
  function loadLastRun() {
    var el = document.getElementById("lastRunText");
    if (!el) return;
    var token = tok();
    if (!token) return;
    fetch(API_URL + "/api/ai/tasks?agent_type=" + encodeURIComponent(AGENT_TYPE) + "&limit=1", {
      headers: { "Authorization": "Bearer " + token }
    })
    .then(okJson)
    .then(function (data) {
      var newest = data && Array.isArray(data.tasks) ? data.tasks[0] : undefined;
      if (!data || !Array.isArray(data.tasks)) throw new Error("the answer was not a list of runs");
      if (!newest) {
        var line = el.closest ? el.closest(".toolbar-meta") : null;
        if (line && line.parentNode) line.parentNode.removeChild(line);
        return;
      }
      el.innerHTML = '<a href="/run.html?id=' + encodeURIComponent(newest.id) + '" style="color:inherit">' +
        esc(fmt(newest.created_at)) + '</a>';
    })
    .catch(function (err) {
      el.textContent = "could not be read (" + ((err && err.message) || "the request failed") + ")";
    });
  }

  /* ── THE LEARNING LOOP: rate, pin and tune ─────────────────────────────────
     A Helpful / Not helpful bar under every agent result (a task, a tool run, and a stored run
     on run.html), and the "How this agent learns from you" panel on the agent
     page: the score, the outcomes, "Your examples", the preferences, and the
     exact words the agent is told. The server (GET /api/agents/:agentType/
     learning) answers all of it; nothing is kept in the browser. The model does
     not change, and the panel says so in LEARNING_COPY. */
  var RATE_REASONS = ["Too long", "Too short", "Wrong tone", "Off topic", "Inaccurate", "Other"];
  var LEARNING_COPY = "Your ratings and pinned examples shape how this agent writes for you. The AI model itself does not change.";
  /* The two rating controls are drawn icons in the BizForce line style
     (currentColor, the 24-unit grid, round joins), each beside its word. No
     emoji: scripts/checkNoEmoji.js fails on one anywhere in BizForce's own text. */
  var RATE_ICON_ATTRS = ' class="ap-rate-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6"' +
    ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  var RATE_ICON_UP = '<svg' + RATE_ICON_ATTRS + '><path d="M7 11v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3z"/>' +
    '<path d="M7 11l4-8a2.5 2.5 0 0 1 2.5 2.5V9h5.2a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 17.4 21H7"/></svg>';
  var RATE_ICON_DOWN = '<svg' + RATE_ICON_ATTRS + '><path d="M17 13V3h3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3z"/>' +
    '<path d="M17 13l-4 8a2.5 2.5 0 0 1-2.5-2.5V15H5.3a2 2 0 0 1-2-2.3l1.3-8A2 2 0 0 1 6.6 3H17"/></svg>';

  function learnFetch(method, path, body) {
    var token = tok();
    if (!token) return Promise.reject(new Error("Sign in first."));
    var init = { method: method, headers: { "Authorization": "Bearer " + token } };
    if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    return fetch(API_URL + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error((data && typeof data.error === "string" && data.error) || ("HTTP " + r.status));
        return data;
      });
    });
  }

  function ratingBarHtml(taskId) {
    return '<div class="ap-rate" data-rate-task="' + esc(taskId) + '">' +
      '<div class="ap-rate-row">' +
        '<span class="ap-rate-q">Rate this result</span>' +
        '<button type="button" class="ap-rate-btn" data-rate="up" aria-pressed="false" aria-label="Helpful">' + RATE_ICON_UP + '<span class="ap-rate-word">Helpful</span></button>' +
        '<button type="button" class="ap-rate-btn" data-rate="down" aria-pressed="false" aria-label="Not helpful">' + RATE_ICON_DOWN + '<span class="ap-rate-word">Not helpful</span></button>' +
        '<select class="ap-rate-reason" aria-label="Reason (optional)"><option value="">Reason (optional)</option>' +
          RATE_REASONS.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join("") +
        '</select>' +
      '</div>' +
      '<div class="ap-rate-row">' +
        '<input type="text" class="ap-rate-comment" maxlength="200" placeholder="Comment (optional, up to 200 characters)" aria-label="Comment (optional)">' +
        '<button type="button" class="ap-rate-save">Save rating</button>' +
        '<button type="button" class="ap-rate-pin" hidden>Use this as an example</button>' +
      '</div>' +
      '<div class="ap-rate-msg" role="status"></div>' +
    '</div>';
  }

  function drawRating(bar, fb, outcome) {
    bar.setAttribute("data-rating", fb ? fb.rating : "");
    bar.setAttribute("data-pinned", fb && fb.pinned ? "1" : "");
    Array.prototype.forEach.call(bar.querySelectorAll(".ap-rate-btn"), function (b) {
      b.setAttribute("aria-pressed", fb && fb.rating === b.getAttribute("data-rate") ? "true" : "false");
    });
    var reason = bar.querySelector(".ap-rate-reason");
    var comment = bar.querySelector(".ap-rate-comment");
    if (fb && reason) reason.value = fb.reason || "";
    if (fb && comment) comment.value = fb.comment || "";
    var pin = bar.querySelector(".ap-rate-pin");
    if (pin) {
      pin.hidden = !(fb && fb.rating === "up");
      pin.textContent = fb && fb.pinned ? "Pinned as an example · Remove" : "Use this as an example";
    }
    var msg = bar.querySelector(".ap-rate-msg");
    if (msg && outcome) {
      msg.textContent = "Outcome: proposal " + outcome.proposal + (outcome.published ? ", published" : "") + ".";
    }
  }

  function setRateMsg(bar, text, cls) {
    var msg = bar.querySelector(".ap-rate-msg");
    if (!msg) return;
    msg.textContent = text;
    msg.className = "ap-rate-msg" + (cls ? " " + cls : "");
  }

  function attachRatingBars(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll(".ap-rate[data-rate-task]"), function (bar) {
      if (bar.getAttribute("data-rate-bound")) return;
      bar.setAttribute("data-rate-bound", "1");
      var taskId = bar.getAttribute("data-rate-task");
      learnFetch("GET", "/api/agents/feedback/" + encodeURIComponent(taskId))
        .then(function (data) { drawRating(bar, data.feedback, data.outcome); })
        .catch(function (err) { setRateMsg(bar, "Your rating could not be read: " + err.message, "err"); });

      function save(rating) {
        var reason = bar.querySelector(".ap-rate-reason").value;
        var comment = bar.querySelector(".ap-rate-comment").value;
        setRateMsg(bar, "Saving…", "");
        return learnFetch("PUT", "/api/agents/feedback/" + encodeURIComponent(taskId), { rating: rating, reason: reason || null, comment: comment || null })
          .then(function (data) {
            drawRating(bar, data.feedback, null);
            setRateMsg(bar, "Rating saved. You can change it any time.", "ok");
            loadLearning();
          })
          .catch(function (err) { setRateMsg(bar, err.message, "err"); });
      }
      bar.addEventListener("click", function (e) {
        var t = e.target;
        // The drawn icon and its word sit inside the button; a click on either is the button's.
        if (t && t.closest && t.closest(".ap-rate-btn")) t = t.closest(".ap-rate-btn");
        if (t.classList.contains("ap-rate-btn")) { save(t.getAttribute("data-rate")); return; }
        if (t.classList.contains("ap-rate-save")) {
          var current = bar.getAttribute("data-rating");
          if (!current) { setRateMsg(bar, "Choose Helpful or Not helpful first.", "err"); return; }
          save(current);
          return;
        }
        if (t.classList.contains("ap-rate-pin")) {
          var pinned = bar.getAttribute("data-pinned") === "1";
          learnFetch("POST", "/api/agents/feedback/" + encodeURIComponent(taskId) + "/pin", { pinned: !pinned })
            .then(function (data) {
              drawRating(bar, data.feedback, null);
              setRateMsg(bar, pinned ? "Removed from your examples."
                : "Pinned. The newest two examples go in this agent's prompts for you" +
                  (data.unpinned && data.unpinned.length ? "; your oldest example was unpinned to keep five." : "."), "ok");
              loadLearning();
            })
            .catch(function (err) { setRateMsg(bar, err.message, "err"); });
        }
      });
    });
  }

  function learningSectionHtml() {
    return '<div class="ap-section" id="apLearnSection">' +
      '<div class="ap-card" id="apLearn">' +
        '<h2 class="ap-section-label">How this agent learns from you</h2>' +
        '<p class="ap-learn-copy">' + esc(LEARNING_COPY) + '</p>' +
        '<div class="ap-learn-score" id="apLearnScore">Loading your score…</div>' +
        '<ul class="ap-learn-outcomes" id="apLearnOutcomes"></ul>' +
        '<h3 class="ap-learn-h">Your examples</h3>' +
        '<p class="ap-learn-note">Results you rated Helpful and chose with "Use this as an example". Up to five are kept; the newest two go in this agent\'s prompts for you.</p>' +
        '<div id="apLearnExamples"></div>' +
        '<h3 class="ap-learn-h">What this agent knows about your preferences</h3>' +
        '<div id="apLearnSuggest"></div>' +
        '<div id="apLearnLessons"></div>' +
        '<div id="apLearnPrefs"></div>' +
        '<div class="ap-learn-add">' +
          '<input type="text" id="apLearnPrefInput" maxlength="80" placeholder="Add a preference, e.g. Use short paragraphs" aria-label="New preference">' +
          '<button type="button" class="ap-learn-btn" id="apLearnPrefAdd">Add preference</button>' +
        '</div>' +
        '<details class="ap-learn-told"><summary>Exactly what this agent is told</summary>' +
          '<pre id="apLearnGuidance"></pre></details>' +
        '<div id="apLearnPlatform"></div>' +
        '<div class="ap-msg" id="apLearnMsg"></div>' +
      '</div>' +
    '</div>';
  }

  function setLearnMsg(text, cls) {
    var el = document.getElementById("apLearnMsg");
    if (!el) return;
    el.textContent = text;
    el.className = "ap-msg" + (cls ? " " + cls : "");
  }

  function scoreHtml(score) {
    if (!score) return "";
    var head = score.enough
      ? '<strong>' + esc(score.percent + "% helpful") + '</strong>' +
        (score.arrow ? ' <span class="ap-learn-arrow">' + esc(score.arrow) + " " + esc((score.change_points > 0 ? "+" : "") + score.change_points) +
          ' points</span> against the 30 days before (' + esc(score.previous.percent + "%") + ')' : "")
      : '<strong>Score: not enough ratings yet</strong> (a score needs at least 5 ratings in 30 days)';
    return head + '<div class="ap-learn-note">' + esc(score.based_on) + ' in the last ' + esc(score.window_days) + ' days.</div>';
  }

  function outcomesHtml(o) {
    if (!o) return '<li>Outcomes could not be read.</li>';
    var rows = [
      ["Proposals approved", o.proposals_approved],
      ["Proposals rejected", o.proposals_rejected],
      ["Published", o.published],
      ["Claims refusals", o.claims_refusals],
      ["Arrivals through your tracked links", o.arrivals]
    ].filter(function (r) { return typeof r[1] === "number"; });
    return rows.map(function (r) { return '<li><span>' + esc(r[0]) + '</span> ' + esc(r[1]) + '</li>'; }).join("") +
      '<li class="ap-learn-note">Last ' + esc(o.window_days) + ' days, from records BizForce already keeps.</li>';
  }

  function renderLearning(data) {
    var score = document.getElementById("apLearnScore");
    if (!score) return;
    score.innerHTML = scoreHtml(data.score);
    document.getElementById("apLearnOutcomes").innerHTML = outcomesHtml(data.outcomes);

    var ex = data.examples || [];
    document.getElementById("apLearnExamples").innerHTML = ex.length
      ? ex.map(function (e) {
          return '<div class="ap-learn-item"><div class="ap-learn-item-text">' + esc(e.excerpt) +
            '<div class="ap-learn-note">' + esc(e.task_type || "") + ' · ' + esc(fmt(e.created_at)) + '</div></div>' +
            '<button type="button" class="ap-learn-btn" data-unpin="' + esc(e.task_id) + '">Remove</button></div>';
        }).join("")
      : '<p class="ap-learn-note">None yet. Rate a result Helpful, then choose "Use this as an example".</p>';

    var sug = data.suggestions || [];
    document.getElementById("apLearnSuggest").innerHTML = sug.map(function (s) {
      return '<div class="ap-learn-suggest">You rated ' + esc(s.count) + ' recent results Not helpful as "' + esc(s.reason) +
        '". Add the preference "' + esc(s.text) + '"? ' +
        '<button type="button" class="ap-learn-btn" data-accept="' + esc(s.text) + '">Add it</button></div>';
    }).join("");

    var lessonBox = document.getElementById("apLearnLessons");
    if (lessonBox) lessonBox.innerHTML = lessonsHtml(data.lessons, data.lessons_from);

    var prefs = data.preferences || [];
    var limits = data.limits || {};
    document.getElementById("apLearnPrefs").innerHTML = prefs.length
      ? prefs.map(function (p) {
          return '<div class="ap-learn-item"><input type="text" class="ap-learn-pref" maxlength="80" value="' + esc(p.text) +
            '" data-pref="' + esc(p.id) + '" aria-label="Preference">' +
            '<button type="button" class="ap-learn-btn" data-save-pref="' + esc(p.id) + '">Save</button>' +
            '<button type="button" class="ap-learn-btn" data-remove-pref="' + esc(p.id) + '">Remove</button></div>';
        }).join("") + '<p class="ap-learn-note">' + esc(prefs.length + " of " + (limits.preferences || 8)) + ' preferences.</p>'
      : '<p class="ap-learn-note">None yet. Add one below, or accept a suggestion when one appears.</p>';

    document.getElementById("apLearnGuidance").textContent = data.guidance
      ? data.guidance.replace(/^\n+/, "")
      : "Nothing yet: with no examples or preferences, this agent is told nothing about you beyond your business profile.";
  }

  /* LESSONS, offered and never saved by being shown. The server derives them by
     rule from the counts in the member's latest weekly self-review (no model
     call); "Add it" saves one as a preference (source "lesson"), within the
     same limit as every other preference. */
  function lessonsHtml(lessons, from) {
    if (lessons === null || lessons === undefined) return '<p class="ap-learn-note">Lessons from your weekly review could not be read just now.</p>';
    if (!lessons.length) return "";
    var period = from && from.period_start ? " of " + fmt(from.period_start) + " to " + fmt(from.period_end) : "";
    return '<h3 class="ap-learn-h">Lessons from your weekly review</h3>' +
      '<p class="ap-learn-note">Worked out by fixed rules from the counts in your weekly self-review' + esc(period) +
      '. Nothing is saved unless you add it; a lesson you add is a preference you can edit or remove.</p>' +
      lessons.map(function (l) {
        return '<div class="ap-learn-suggest" data-lesson-rule="' + esc(l.rule) + '">' + esc(l.text) + ' ' +
          '<button type="button" class="ap-learn-btn" data-accept-lesson="' + esc(l.text) + '">Add it</button></div>';
      }).join("");
  }

  function loadLearning() {
    if (!document.getElementById("apLearn")) return;
    learnFetch("GET", "/api/agents/" + encodeURIComponent(AGENT_TYPE) + "/learning")
      .then(function (data) { renderLearning(data); setLearnMsg("", ""); })
      .catch(function (err) {
        var score = document.getElementById("apLearnScore");
        if (score) score.textContent = "Your ratings, examples and preferences could not be loaded (" + err.message + ").";
      });
  }

  function loadPlatformLearning() {
    var slot = document.getElementById("apLearnPlatform");
    if (!slot) return;
    learnFetch("GET", "/api/auth/me").then(function (me) {
      if (!me || !me.user || me.user.role !== "admin") return;
      return learnFetch("GET", "/api/admin/agent-learning").then(function (data) {
        var rows = (data && data.agents) || [];
        slot.innerHTML = '<h3 class="ap-learn-h">Platform view (owner only)</h3>' +
          '<p class="ap-learn-note">All members together, per agent, last ' + esc(data.window_days) + ' days. Counts only: no member is identified.</p>' +
          (rows.length ? '<ul class="ap-learn-outcomes">' + rows.map(function (r) {
            return '<li><span>' + esc(r.agent_type) + '</span> ' + esc(r.label) + ' · ' + esc(r.rated) + ' rated' +
              (r.arrow ? ' · ' + esc(r.arrow + " " + r.change_points + " points") : "") + '</li>';
          }).join("") + '</ul>' : '<p class="ap-learn-note">No ratings yet.</p>');
      });
    }).catch(function () { slot.innerHTML = ""; });
  }

  function bindLearning() {
    var box = document.getElementById("apLearn");
    if (!box) return;
    function addPref(text, source) {
      return learnFetch("POST", "/api/agents/" + encodeURIComponent(AGENT_TYPE) + "/preferences", { text: text, source: source })
        .then(function () { setLearnMsg("Preference saved.", "ok"); loadLearning(); })
        .catch(function (err) { setLearnMsg(err.message, "err"); });
    }
    box.addEventListener("click", function (e) {
      var t = e.target;
      var id;
      if (t.id === "apLearnPrefAdd") {
        var input = document.getElementById("apLearnPrefInput");
        var text = (input.value || "").trim();
        if (!text) { setLearnMsg("Type a preference first.", "err"); return; }
        addPref(text, "member").then(function () { input.value = ""; });
      } else if (t.getAttribute("data-accept")) {
        addPref(t.getAttribute("data-accept"), "suggestion");
      } else if (t.getAttribute("data-accept-lesson")) {
        addPref(t.getAttribute("data-accept-lesson"), "lesson");
      } else if ((id = t.getAttribute("data-save-pref"))) {
        var field = box.querySelector('input[data-pref="' + id + '"]');
        learnFetch("PUT", "/api/agents/" + encodeURIComponent(AGENT_TYPE) + "/preferences/" + encodeURIComponent(id), { text: field ? field.value : "" })
          .then(function () { setLearnMsg("Preference saved.", "ok"); loadLearning(); })
          .catch(function (err) { setLearnMsg(err.message, "err"); });
      } else if ((id = t.getAttribute("data-remove-pref"))) {
        learnFetch("DELETE", "/api/agents/" + encodeURIComponent(AGENT_TYPE) + "/preferences/" + encodeURIComponent(id))
          .then(function () { setLearnMsg("Preference removed.", "ok"); loadLearning(); })
          .catch(function (err) { setLearnMsg(err.message, "err"); });
      } else if ((id = t.getAttribute("data-unpin"))) {
        learnFetch("POST", "/api/agents/feedback/" + encodeURIComponent(id) + "/pin", { pinned: false })
          .then(function () { setLearnMsg("Removed from your examples.", "ok"); loadLearning(); })
          .catch(function (err) { setLearnMsg(err.message, "err"); });
      }
    });
  }

  window.bfRatingBarHtml = ratingBarHtml;
  window.bfAttachRatingBars = attachRatingBars;

  /* ── for run.html: a stored tool run, through the same renderers ───────────
     A tool run's ai_tasks row has task_type "agent/tool" and the route's
     response body in `output` (without task_id and persisted, which are added
     back here: the row exists, so it was saved). Returns the HTML, or null when
     the row is not a tool run with a stored body. */
  /* Each tool's declared field names, by "agent/tool": the same lists the agent
     pages declare in AGENT_PROFILE_CONFIG.tools, which run.html does not load.
     renderGenerated uses them to leave the user's own echoed input out of
     "Written by the model". checkRunViewerAndAgentPages proves this map equals
     every page's config. */
  var STORED_TOOL_FIELDS = {
    "ads/copy": ["product", "angle", "platform", "audience"],
    "ads/policy-check": ["copy", "suggest_rewrites"],
    "analytics/arrivals": ["weeks"],
    "analytics/funnel": ["stages", "funnel_name", "context"],
    "analytics/kpi-review": ["metrics", "period", "context"],
    "broker/due-diligence": ["deal_type", "context"],
    "broker/term-sheet": ["deal", "deal_type", "parties", "consideration", "governing_law"],
    "community/audience": ["window_days", "brand"],
    "community/engagement-calendar": ["cadence", "community_type", "capacity"],
    "community/onboarding": ["community_type", "platform", "goal"],
    "content/audit": ["article", "keyword"],
    "content/outline": ["keyword", "audience", "angle"],
    "email/sequence": ["goal", "audience", "sequence_type", "steps"],
    "email/subject-lines": ["purpose", "audience", "count"],
    "etsy/keyword-research": ["seed", "context", "max_tags", "max_tag_length"],
    "etsy/pricing-strategy": ["listing_title", "listing_description", "current_price", "unit_cost", "comparables"],
    "executive/plan": ["goal", "horizon", "constraints"],
    "influencer/outreach": ["creator", "campaign", "channel"],
    "influencer/partnership-offer": ["collaboration", "creator", "budget", "territory"],
    "operations/checklist": ["task", "frequency", "context"],
    "operations/sop": ["process", "context", "owner"],
    "publicist/pitch": ["angle", "outlet_type", "journalist"],
    "publicist/press-release": ["news", "company_name", "city", "quote_from", "contact"],
    "rd/brief": ["question", "decision", "context"],
    "rd/competitor-scan": ["competitors", "your_product", "dimensions"],
    "rd/demand-signals": ["theme", "window_days", "sample_size"],
    "reputation/review-request": ["moment", "channel", "platform"],
    "reputation/review-response": ["review", "rating", "situation"],
    "seo/audit": ["url"],
    "seo/social-search": ["platform", "target_phrase", "title", "description", "tags", "caption", "suggest_rewrites"],
    "store/stock-margin": ["window_days"],
    "social/calendar": ["goal", "cadence", "platforms", "weeks"],
    "social/post": ["idea", "platform"],
    "vertical_marketing/objections": ["industry", "offer", "price_context"],
    "vertical_marketing/claims-scan": ["text", "scan_stored", "profile"],
    "vertical_marketing/positioning": ["industry", "offering", "audience"]
  };

  function renderStoredToolRun(task) {
    if (!task || !isPlainObject(task.output)) return null;
    var parts = String(task.task_type || "").split("/");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    var qualified = parts[0] + "/" + parts[1];
    var tool = {
      id: Object.prototype.hasOwnProperty.call(TOOL_WHOLE_RENDERERS, qualified) ? qualified : parts[1],
      fields: (STORED_TOOL_FIELDS[qualified] || []).map(function (name) { return { name: name }; })
    };
    var data = Object.assign({}, task.output, { task_id: task.id, persisted: true });
    // The whole-result tools keep their own renderer; every other run reads as the readable result.
    if (wholeRendererFor(tool)) return renderToolResult(tool, data);
    return readableToolRun(tool, withLengthUnit(data));
  }

  /* ── THE READABLE RESULT: run.html and the command deck's result drawer ────
     A stored run leads with what a person reads first: a plain summary (the
     first section's first lines), then the model's entries as tidy cards with
     small labelled rows, never "Day: 1 · Hook: … · Week: 1" run on in a line.
     Nothing honest is dropped. The gate stays first and loud, the measured
     panel stays open, the rating bar is the page's, outside all of this, and
     the provenance (the "Nothing was looked up" notice and its chips, the
     counted/written split, the limits) is collapsed to ONE line that opens
     to all of it, unchanged: the same renderers draw it inside the details.
     The whole-result tools (seo/audit, rd/demand-signals) keep their own. */
  var READ_TITLE_KEYS = ["title", "name", "headline", "subject", "subject_line", "hook", "label", "theme", "day", "week", "step", "date", "platform"];
  var READ_SUMMARY_KEYS = /^(summary|overview|executive_summary|strategy|positioning|positioning_statement|headline|intro|introduction|recommendation|answer)$/;
  var READ_SUMMARY_LINES = 3;
  var READ_SUMMARY_MAX = 420;

  // Markdown marks taken off, so the summary reads as a sentence: "# Plan" is "Plan".
  function plainLine(line) {
    return String(line).replace(/^\s{0,3}#{1,6}\s+/, "").replace(/^\s*[-*+]\s+/, "").replace(/^\s*\d+[.)]\s+/, "")
      .replace(/[*_`]{1,3}([^*_`]+)[*_`]{1,3}/g, "$1").replace(/\s+/g, " ").trim();
  }

  /* The first section's first lines: up to the first blank line, at most three
     lines and a little over 400 characters, cut at a word. "" when there is no text. */
  function summaryText(text) {
    var first = String(text == null ? "" : text).replace(/\r\n/g, "\n").replace(/^\s+/, "").split(/\n\s*\n/)[0] || "";
    var lines = first.split("\n").map(plainLine).filter(Boolean).slice(0, READ_SUMMARY_LINES);
    var out = lines.join(" ");
    if (out.length > READ_SUMMARY_MAX) out = out.slice(0, READ_SUMMARY_MAX).replace(/\s+\S*$/, "") + "…";
    return out;
  }

  function summaryHtml(text) {
    var s = summaryText(text);
    return s ? '<p class="ap-read-summary">' + esc(s) + '</p>' : "";
  }

  // A run of the model's own text, as paragraphs; escaped, never rendered.
  function readParagraphs(text) {
    return String(text).replace(/\r\n/g, "\n").split(/\n\s*\n/).map(function (p) {
      p = p.replace(/^\s+|\s+$/g, "");
      return p ? '<p class="ap-read-p">' + esc(p).replace(/\n/g, "<br>") + '</p>' : "";
    }).join("");
  }

  function readScalar(key, v) {
    if (v === null || v === undefined || v === "") return renderNullFor(key);
    if (typeof v === "boolean") return v ? "Yes" : "No";
    return esc(String(v));
  }

  // One value inside a card row, kept small: lists as lists, objects as rows of their own.
  function readValue(key, v, depth) {
    if (Array.isArray(v)) {
      if (!v.length) return "None";
      if (v.every(function (x) { return !isPlainObject(x) && !Array.isArray(x); })) {
        return v.length > 1 && v.join(", ").length > 60
          ? '<ul class="ap-read-list">' + v.map(function (x) { return "<li>" + esc(String(x)) + "</li>"; }).join("") + '</ul>'
          : esc(v.join(", "));
      }
      if (depth > 1) return renderScalarish(v);
      return '<ul class="ap-read-list">' + v.map(function (x) {
        return "<li>" + (isPlainObject(x) ? readRows(x, null, depth + 1) : esc(String(x))) + "</li>";
      }).join("") + '</ul>';
    }
    if (isPlainObject(v)) return depth > 1 ? renderObjectInline(v) : readRows(v, null, depth + 1);
    return readScalar(key, v);
  }

  function readRows(obj, skip, depth) {
    var rows = Object.keys(obj).filter(function (k) { return k !== skip; }).map(function (k) {
      return '<div class="ap-read-row"><dt>' + esc(humanise(k)) + '</dt><dd>' + readValue(k, obj[k], depth || 0) + '</dd></div>';
    });
    return rows.length ? '<dl class="ap-read-rows">' + rows.join("") + '</dl>' : "";
  }

  // A card's title: its first title-like field, "Day 1" for a number.
  function readCard(obj, index) {
    var key = READ_TITLE_KEYS.filter(function (k) {
      return Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== null && obj[k] !== "" && !isPlainObject(obj[k]) && !Array.isArray(obj[k]);
    })[0];
    var title = key === undefined ? "Item " + (index + 1)
      : typeof obj[key] === "number" ? humanise(key).replace(/^./, function (c) { return c.toUpperCase(); }) + " " + obj[key]
      : String(obj[key]);
    return '<article class="ap-read-card"><h4 class="ap-read-card-title">' + esc(title) + '</h4>' + readRows(obj, key, 0) + '</article>';
  }

  function readEntries(data, keys) {
    var glance = [];
    var parts = keys.map(function (key) {
      var v = data[key], head = '<h3 class="ap-read-h">' + esc(humanise(key).replace(/^./, function (c) { return c.toUpperCase(); })) + '</h3>';
      if (typeof v === "string") return '<section class="ap-read-sec">' + head + readParagraphs(v) + '</section>';
      if (Array.isArray(v) && v.length && v.every(isPlainObject)) {
        return '<section class="ap-read-sec">' + head + '<div class="ap-read-cards">' + v.map(readCard).join("") + '</div></section>';
      }
      if (Array.isArray(v)) return '<section class="ap-read-sec">' + head + (v.length ? '<ul class="ap-read-list">' + v.map(function (x) {
        return "<li>" + (isPlainObject(x) || Array.isArray(x) ? renderScalarish(x) : esc(String(x))) + "</li>";
      }).join("") + '</ul>' : '<p class="ap-read-p">None</p>') + '</section>';
      if (isPlainObject(v)) return '<section class="ap-read-sec">' + head + '<div class="ap-read-cards"><article class="ap-read-card">' + readRows(v, null, 0) + '</article></div></section>';
      glance.push(key);
      return "";
    });
    var glanceHtml = glance.length ? '<section class="ap-read-sec"><div class="ap-read-cards"><article class="ap-read-card">' +
      readRows(glance.reduce(function (o, k) { o[k] = data[k]; return o; }, {}), null, 0) + '</article></div></section>' : "";
    return glanceHtml + parts.join("");
  }

  // The summary: a summary-like field first, else the first text the model wrote, else what the entries are.
  function readSummaryOf(data, keys) {
    var texts = keys.filter(function (k) { return typeof data[k] === "string"; });
    var pick = texts.filter(function (k) { return READ_SUMMARY_KEYS.test(k); })[0] || texts[0];
    if (pick) return summaryHtml(data[pick]);
    var list = keys.filter(function (k) { return Array.isArray(data[k]) && data[k].length; })[0];
    if (list) return '<p class="ap-read-summary">' + esc(humanise(list).replace(/^./, function (c) { return c.toUpperCase(); }) + ": " +
      data[list].length + (data[list].length === 1 ? " entry" : " entries")) + ', each below.</p>';
    return "";
  }

  // The one line the provenance collapses to. The words lead with what is most true of this run.
  function provenanceLine(data) {
    var prov = isPlainObject(data.provenance) ? data.provenance : null;
    if (prov && renderNothingRead(prov)) return "Written from the model’s own knowledge — nothing was looked up.";
    var counted = prov && Array.isArray(prov.measured_from) && prov.measured_from.length;
    var inferred = prov && Array.isArray(prov.inferred_by_model) && prov.inferred_by_model.length;
    if (counted && inferred) return "Counted by the server and written by the model.";
    if (inferred) return "Written by the model.";
    if (counted) return "Counted by the server; no model wrote any of it.";
    return "";
  }

  function readableToolRun(tool, data) {
    var keys = generatedKeys(data, tool);
    var custom = tool && TOOL_RENDERERS[tool.id];
    var how = [renderNothingRead(data.provenance), renderProvenance(data.provenance), renderReference(data)].filter(Boolean).join("");
    var line = provenanceLine(data);
    return '<div class="ap-read">' + [
      // The gate first, and never folded away: an unsafe draft outranks everything.
      renderGate(data),
      readSummaryOf(data, keys),
      custom ? custom(tool, data)
        : (keys.length ? '<div class="ap-generated"><div class="ap-zone-label">Written by the model</div>' + readEntries(data, keys) + '</div>' : ""),
      renderMeasured(data.measured),
      renderAfterMeasured(data),
      how ? '<details class="ap-read-how"><summary>' + (line ? '<span class="ap-read-how-line">' + esc(line) + '</span> ' : "") +
        '<span class="ap-read-how-open">How this was made</span></summary>' + how + '</details>' : "",
      renderUnsaved(data)
    ].filter(Boolean).join("") + '</div>';
  }

  window.bfRunSummary = summaryHtml;

  window.bfLoadBusinessContext = loadBusinessContext;
  window.bfLoadLastRun = loadLastRun;
  window.bfRenderStoredToolRun = renderStoredToolRun;

  /* ══ LIVE ACTIVITY ══════════════════════════════════════════════════════
     The panel under the agent's header on all eighteen pages: Now · Last ·
     Next · Approvals · Score · This month, from GET /api/agents/<type>/live
     and nothing else. Every value is the server's; an empty state says what
     is true, and a section the server could not read says so, never 0.

     POLLING. Every 60 s; every 15 s while this agent has a run in progress.
     Stopped while the tab is hidden (fetched again on show) and while offline
     ("Offline — live activity paused"); /live is not one of bf-offline.js's
     saved reads, so an offline answer is never an old copy. A 429 or a 5xx
     doubles the wait each time, up to 5 minutes, and a good answer resets it.

     Its styles travel inside the panel, so the shared stylesheet above is
     unchanged. prefers-reduced-motion stops the glow, the pulse, the
     heartbeat and the transitions. The signature slot below the cells holds
     each agent's own module, on all eighteen pages (SIGNATURE MODULES,
     below). */
  var LIVE_IDLE_MS = 60000;
  var LIVE_BUSY_MS = 15000;
  var LIVE_MAX_BACKOFF_MS = 300000;
  var live = { timer: null, ticker: null, base: LIVE_IDLE_MS, failures: 0, data: null, top: null, at: 0, stopped: null, note: "" };

  var LIVE_NEXT_REASONS = {
    no_schedule:           ["No schedule", "Set one in Scheduled runs below"],
    disabled:              ["Schedule switched off", "It will not run until it is switched on"],
    paused:                ["Paused", "Resume it in Scheduled runs below"],
    scheduler_off:         ["Scheduled runs are off", "The server is not running schedules right now"],
    autonomy_off:          ["Autonomous mode is off", "The schedule will not run until it is on"],
    subscription_inactive: ["Waiting for your subscription", "Scheduled runs resume when it is active"],
    subscription_unknown:  ["Subscription could not be checked", "Nothing is claimed about the next run"],
    no_slot_in_32_days:    ["No run in the next 32 days", ""]
  };
  var LIVE_STATUS_WORDS = { completed: "Completed", failed: "Failed", processing: "In progress", requires_approval: "Awaiting approval" };

  function liveMarkup() {
    var cell = function (key, label) {
      return '<div class="ap-live-cell" data-live-cell="' + key + '">' +
        '<div class="ap-live-k">' + label + '</div>' +
        '<div class="ap-live-v" id="apLive_' + key + '">…</div>' +
        '<div class="ap-live-s" id="apLive_' + key + '_s"></div>' +
      '</div>';
    };
    return '<section class="ap-live" id="apLive" aria-label="Live activity">' +
      '<style>' +
        '.ap-live{position:relative;margin:18px 0 22px;padding:16px 18px 14px;border-radius:18px;background:rgba(10,14,32,.72);' +
          'backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 10px 40px rgba(0,0,0,.45);isolation:isolate}' +
        '.ap-live::before{content:"";position:absolute;inset:0;border-radius:18px;padding:1px;z-index:-1;' +
          'background:linear-gradient(120deg,rgba(var(--bf-accent-a3-rgb, 0,229,255),.55),rgba(var(--bf-accent-b-rgb, 168,85,247),.35),rgba(var(--bf-accent-a3-rgb, 0,229,255),.08),rgba(var(--bf-accent-b-rgb, 168,85,247),.55));' +
          'background-size:300% 300%;animation:apLiveRim 9s ease-in-out infinite;' +
          '-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask-composite:exclude}' +
        '@keyframes apLiveRim{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}' +
        '.ap-live-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}' +
        '.ap-live-title{font-size:.72rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#cfd6ff}' +
        '.ap-live-beat{flex:1;height:18px;min-width:40px;opacity:0;transition:opacity .4s ease}' +
        '.ap-live.is-live .ap-live-beat{opacity:.85}' +
        '.ap-live-beat polyline{fill:none;stroke:var(--bf-accent-a, #22d3ee);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;' +
          'stroke-dasharray:240;stroke-dashoffset:240;filter:drop-shadow(0 0 3px rgba(var(--bf-accent-a3-rgb, 0,229,255),.7))}' +
        '.ap-live.is-live .ap-live-beat polyline{animation:apLiveBeat 2.4s linear infinite}' +
        '@keyframes apLiveBeat{0%{stroke-dashoffset:240}70%{stroke-dashoffset:0}100%{stroke-dashoffset:-240}}' +
        '.ap-live-status{font-size:.74rem;color:#8892b8;font-variant-numeric:tabular-nums;white-space:nowrap}' +
        '.ap-live-status::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;vertical-align:1px;background:#4b5578}' +
        '.ap-live.is-live .ap-live-status::before{background:#34d399;box-shadow:0 0 8px rgba(52,211,153,.8)}' +
        '.ap-live.is-off .ap-live-status::before{background:#fbbf24}' +
        '.ap-live-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}' +
        '@media (max-width:980px){.ap-live-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
        '@media (max-width:560px){.ap-live-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
        // NAMED (Nov 11 2026, polish): on a phone the status line wraps ("Retrying in 120s - the request did not complete" ran
        // past the edge at 390 px on every agent page); wider screens keep it on one line.
        '@media (max-width:560px){.ap-live-status{white-space:normal;overflow-wrap:anywhere;min-width:0}}' +
        // PH1 (Nov 19 2026, the agent pages on a phone). NAMED BEFORE: a tile's figure and its line under it were cut to an
        // ellipsis ("Done · 11/19/2026, 5:3..."). AFTER, up to the site's phone breakpoint (760 px): both wrap in full, never
        // cut; at 390 px and below the tiles are one column, so each line has the card's width. Desktop unchanged.
        '@media (max-width:760px){.ap-live-v,.ap-live-s{overflow:visible;text-overflow:clip;white-space:normal;overflow-wrap:anywhere}' +
          '.ap-live-v a{display:inline-flex;align-items:center;min-height:44px}' +
          '.ap-sig-list li{overflow:visible;text-overflow:clip;white-space:normal;overflow-wrap:anywhere}}' +
        '@media (max-width:390px){.ap-live-grid{grid-template-columns:1fr}}' +
        '.ap-live-cell{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.1);min-width:0}' +
        '.ap-live-k{font-size:.62rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8892b8;margin-bottom:5px}' +
        '.ap-live-v{font-size:.98rem;font-weight:700;color:#e8e8ff;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' +
          'transition:opacity .35s ease,transform .35s ease}' +
        '.ap-live-v a{color:inherit;text-decoration:none;border-bottom:1px dashed rgba(var(--bf-accent-a3-rgb, 0,229,255),.45)}' +
        '.ap-live-v a:hover,.ap-live-v a:focus-visible{color:var(--bf-accent-a, #22d3ee);outline:none}' +
        '.ap-live-v.is-changing{opacity:0;transform:translateY(3px)}' +
        '.ap-live-s{margin-top:3px;font-size:.72rem;color:#8892b8;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.ap-live-cell.is-running{border-color:rgba(52,211,153,.45);animation:apLivePulse 2.2s ease-in-out infinite}' +
        '.ap-live-cell.is-running .ap-live-v{color:#34d399}' +
        '.ap-live-cell.is-stalled .ap-live-v{color:#fbbf24}' +
        '.ap-live-cell.is-unread .ap-live-v{color:#fca5a5;font-weight:600;font-size:.86rem}' +
        '@keyframes apLivePulse{0%,100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}50%{box-shadow:0 0 0 4px rgba(52,211,153,.14)}}' +
        '.ap-live-signature:empty{display:none}' +
        '.ap-live{--ap-live-accent:var(--bf-accent-a, #22d3ee);--ap-live-accent-2:var(--bf-accent-b, #a855f7);--ap-live-muted:#8892b8;--ap-live-grid:rgba(255,255,255,.06)}' +
        '.ap-sig{margin-top:14px;padding-top:14px;border-top:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.1)}' +
        '.ap-sig-head{display:flex;align-items:baseline;gap:10px;margin-bottom:10px;flex-wrap:wrap}' +
        '.ap-sig-title{font-size:.72rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#cfd6ff}' +
        '.ap-sig-sub{font-size:.72rem;color:#8892b8}' +
        '.ap-sig-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}' +
        '.ap-sig-tile{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(var(--bf-accent-b-rgb, 168,85,247),.14);min-width:0}' +
        '.ap-sig-tk{font-size:.62rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8892b8;margin-bottom:5px}' +
        '.ap-sig-tv{font-size:.98rem;font-weight:700;color:#e8e8ff;font-variant-numeric:tabular-nums}' +
        '.ap-sig-tv a,.ap-sig-list a,.ap-sig-empty a{color:var(--bf-accent-a, #22d3ee);text-decoration:none;border-bottom:1px dashed rgba(var(--bf-accent-a3-rgb, 0,229,255),.45)}' +
        '.ap-sig-ts{margin-top:3px;font-size:.72rem;color:#8892b8;font-variant-numeric:tabular-nums}' +
        '.ap-sig-tile.is-unread .ap-sig-tv{color:#fca5a5;font-weight:600;font-size:.86rem}' +
        '.ap-sig-tile.is-warn .ap-sig-tv{color:#fbbf24}' +
        '.ap-sig-tile.is-ok .ap-sig-tv{color:#34d399}' +
        '.ap-sig-bars{display:grid;gap:5px;margin-top:6px}' +
        '.ap-sig-bar{display:grid;grid-template-columns:minmax(70px,auto) 1fr 3ch;gap:8px;align-items:center;font-size:.72rem;color:#b8c0e6;font-variant-numeric:tabular-nums}' +
        '.ap-sig-track{height:6px;border-radius:3px;background:rgba(255,255,255,.06);overflow:hidden}' +
        '.ap-sig-fill{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,var(--bf-accent-a, #22d3ee)var(--bf-accent-mid, ),var(--bf-accent-b, #a855f7))}' +
        '.ap-sig-n{text-align:right}' +
        '.ap-sig-list{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:4px;font-size:.76rem;color:#b8c0e6}' +
        '.ap-sig-list li{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.ap-sig-empty{font-size:.86rem;color:#b8c0e6}' +
        '.ap-sig-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:12px}' +
        '.ap-sig-chart{margin:0;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.025);border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.08);min-width:0}' +
        '.ap-sig-chart figcaption{font-size:.62rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#8892b8;margin-bottom:6px}' +
        '.ap-sig-canvas{position:relative;height:130px}' +
        '.ap-sig-table{width:100%;border-collapse:collapse;font-size:.72rem;color:#b8c0e6;font-variant-numeric:tabular-nums}' +
        '.ap-sig-table th,.ap-sig-table td{padding:3px 6px;text-align:right;border-bottom:1px solid rgba(255,255,255,.05)}' +
        '.ap-sig-table th:first-child,.ap-sig-table td:first-child{text-align:left}' +
        '.ap-sig-table tr.is-apart td{border-top:1px dashed rgba(251,191,36,.35)}' +
        '.ap-sig--thin{border-top-color:var(--ap-sig-accent,rgba(0,229,255,.1))}' +
        '.ap-sig--thin .ap-sig-title{color:var(--ap-sig-accent,#cfd6ff)}' +
        '.ap-sig--thin .ap-sig-tile{border-color:var(--ap-sig-accent,rgba(168,85,247,.14))}' +
        '.ap-sig-go{margin-left:6px;padding:4px 10px;border-radius:8px;border:1px solid rgba(var(--bf-accent-a3-rgb, 0,229,255),.35);background:transparent;color:var(--bf-accent-a, #22d3ee);font:inherit;font-size:.76rem;cursor:pointer}' +
        '.ap-sig--thin .ap-sig-go{border-color:var(--ap-sig-accent,rgba(0,229,255,.35));color:var(--ap-sig-accent,#22d3ee)}' +
        '.ap-sig-check li.is-set{color:#a7f3d0}.ap-sig-check li.is-missing{color:#8892b8}' +
        '.ap-sig-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}' +
        '@media (prefers-reduced-motion:reduce){.ap-live::before,.ap-live-cell.is-running,.ap-live.is-live .ap-live-beat polyline{animation:none}' +
          '.ap-live-v,.ap-live-beat{transition:none}.ap-live.is-live .ap-live-beat polyline{stroke-dashoffset:0}}' +
      '</style>' +
      '<div class="ap-live-head">' +
        '<span class="ap-live-title">Live activity</span>' +
        '<svg class="ap-live-beat" viewBox="0 0 120 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
          '<polyline points="0,9 34,9 40,9 44,2 49,16 53,6 57,9 120,9"></polyline></svg>' +
        '<span class="ap-live-status" id="apLiveStatus">Connecting…</span>' +
      '</div>' +
      '<div class="ap-live-grid">' +
        cell("now", "Now") + cell("last", "Last") + cell("next", "Next") +
        cell("approvals", "Approvals") + cell("score", "Score") + cell("month", "This month") +
      '</div>' +
      '<div class="ap-live-signature" id="apLiveSignature"></div>' +
    '</section>';
  }

  function liveSet(key, value, sub, state, href) {
    var v = document.getElementById("apLive_" + key), s = document.getElementById("apLive_" + key + "_s");
    if (!v) return;
    var cellEl = v.parentNode;
    var html = href ? '<a href="' + esc(href) + '">' + esc(value) + '</a>' : esc(value);
    if (v.innerHTML !== html) {
      if (v.getAttribute("data-shown") === "1" && v.classList) {
        v.classList.add("is-changing");
        setTimeout(function () { v.classList.remove("is-changing"); }, 180);
      }
      v.innerHTML = html;
      v.setAttribute("data-shown", "1");
    }
    if (s) s.textContent = sub || "";
    if (cellEl && cellEl.classList) {
      ["is-running", "is-stalled", "is-unread"].forEach(function (c) { cellEl.classList.remove(c); });
      if (state) cellEl.classList.add(state);
    }
  }

  function liveUnread(key, section) {
    liveSet(key, "Could not be read", section && section.unavailable ? "The server could not read this just now" : "", "is-unread");
  }

  function liveTaskName(t) {
    return t ? String(t).replace(/\//g, " · ").replace(/_/g, " ") : "a task";
  }

  function liveRender() {
    var a = live.data, top = live.top || {};
    if (!a) return;
    renderLiveStats(a);

    var now = a.now || {};
    if (now.unavailable !== undefined) liveUnread("now", now);
    else if (now.state === "running") liveSet("now", "Running", liveTaskName(now.task_type) + " · since " + fmt(now.since), "is-running");
    else if (now.state === "stalled") liveSet("now", "Stalled — no result after " + (top.stall_after_min || 10) + " min", "Started " + fmt(now.since), "is-stalled");
    else liveSet("now", "Idle", "Nothing in progress");

    var runs = a.runs || {};
    if (runs.unavailable !== undefined) liveUnread("last", runs);
    else if (!runs.last) liveSet("last", "No runs yet", "Nothing in the last 7 days");
    else {
      liveSet("last", (LIVE_STATUS_WORDS[runs.last.status] || runs.last.status) + " · " + fmt(runs.last.finished_at || runs.last.started_at),
        runs.runs_7d + (runs.runs_7d === 1 ? " run" : " runs") + " · " + runs.failed_7d + " failed in 7 days", null,
        "/run.html?id=" + encodeURIComponent(runs.last.task_id));
    }

    var next = a.next;
    if (next && next.unavailable !== undefined) liveUnread("next", next);
    else if (next && next.at) liveSet("next", fmt(next.at), (next.cadence || "") + " · " + liveTaskName(next.task_type), null, "#ap-live-schedule");
    else {
      var why = LIVE_NEXT_REASONS[a.next_reason] || ["No schedule", ""];
      var sub = a.next_reason === "paused" && a.schedule && a.schedule.paused_reason ? a.schedule.paused_reason : why[1];
      liveSet("next", why[0], sub, null, "#ap-live-schedule");
    }

    var p = a.proposals || {};
    if (p.unavailable !== undefined) liveUnread("approvals", p);
    else liveSet("approvals", p.pending ? p.pending + " waiting" : "None waiting",
      p.pending && p.newest && p.newest[0] ? p.newest[0].title : "Nothing needs your approval", null, "/proposals.html");

    var sc = a.score || {};
    if (sc.unavailable !== undefined) liveUnread("score", sc);
    else if (!sc.up && !sc.down) liveSet("score", "No ratings yet", "Rate a result Helpful or Not helpful");
    else liveSet("score", sc.up + " helpful · " + sc.down + " not helpful", sc.pinned + " pinned as examples");

    var usd = a.spend_month_usd, calls = top.daily_calls || {};
    var callsLine = calls.unavailable !== undefined || typeof calls.used !== "number"
      ? "Today's model calls could not be read"
      : "Your model calls today: " + calls.used + " of " + calls.limit;
    if (usd && usd.unavailable !== undefined) liveSet("month", "Could not be read", callsLine, "is-unread");
    else liveSet("month", "$" + Number(usd || 0).toFixed(2) + " model spend", callsLine);
  }

  function liveStatus() {
    var root = document.getElementById("apLive"), el = document.getElementById("apLiveStatus");
    if (!el) return;
    var text;
    if (live.stopped === "offline") text = "Offline — live activity paused";
    else if (live.stopped === "hidden") text = "Paused while this tab is hidden";
    else if (live.stopped === "signed-out") text = "Sign in to see live activity";
    else if (live.note) text = live.note;
    else if (live.at) text = "Live · updated " + Math.max(0, Math.round((Date.now() - live.at) / 1000)) + "s ago";
    else text = "Connecting…";
    el.textContent = text;
    if (root && root.classList) {
      root.classList.toggle("is-live", !live.stopped && !live.note && !!live.at);
      root.classList.toggle("is-off", live.stopped === "offline");
    }
  }

  function liveTicker(on) {
    if (live.ticker) { clearInterval(live.ticker); live.ticker = null; }
    if (on) live.ticker = setInterval(liveStatus, 1000);
  }

  function liveOffline() {
    if (window.BFOffline && typeof window.BFOffline.isOffline === "function" && window.BFOffline.isOffline()) return true;
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  function liveSchedule(ms) {
    if (live.timer) clearTimeout(live.timer);
    live.timer = setTimeout(liveFetch, ms);
  }

  function liveStop(reason) {
    if (live.timer) clearTimeout(live.timer);
    live.timer = null;
    live.stopped = reason;
    liveTicker(false);
    liveStatus();
  }

  /* 2×, 4×, 8× … the interval in force, never more than 5 minutes. */
  function liveBackoff(status) {
    live.failures += 1;
    var wait = Math.min(LIVE_MAX_BACKOFF_MS, live.base * Math.pow(2, live.failures));
    live.note = "Retrying in " + Math.round(wait / 1000) + "s — " + (status ? "the server answered " + status : "the request did not complete");
    liveTicker(false);
    liveStatus();
    liveSchedule(wait);
  }

  function liveFetch() {
    live.timer = null;
    if (document.hidden) { liveStop("hidden"); return; }
    if (liveOffline()) { liveStop("offline"); return; }
    var token = tok();
    if (!token) { liveStop("signed-out"); return; }
    live.stopped = null;
    fetch(API_URL + "/api/agents/" + encodeURIComponent(AGENT_TYPE) + "/live", { headers: { "Authorization": "Bearer " + token } })
      .then(function (r) {
        if (r.status === 429 || r.status >= 500) { liveBackoff(r.status); return null; }
        if (!r.ok) {
          live.note = "Live activity could not be read (" + r.status + ")";
          liveStatus();
          liveSchedule(live.base);
          return null;
        }
        return r.json();
      })
      .then(function (data) {
        if (!data) return;
        if (!data.agent) throw new Error("the answer had no agent");
        live.failures = 0;
        live.note = "";
        live.top = data;
        live.data = data.agent;
        live.at = Date.now();
        live.base = data.agent.now && data.agent.now.state === "running" ? LIVE_BUSY_MS : LIVE_IDLE_MS;
        liveRender();
        sigRender(data.agent.signature || null);
        liveStatus();
        liveTicker(true);
        liveSchedule(live.base);
      })
      .catch(function () {
        if (liveOffline()) { liveStop("offline"); return; }
        liveBackoff(0);
      });
  }

  function liveMount() {
    var page = document.querySelector(".page");
    var header = page && page.querySelector ? page.querySelector(".agent-header") : null;
    if (!header || typeof header.insertAdjacentHTML !== "function" || document.getElementById("apLive")) return;
    header.insertAdjacentHTML("afterend", liveMarkup());

    // Next opens the schedule card, wherever this page puts it.
    var nextCell = document.getElementById("apLive_next");
    if (nextCell) {
      nextCell.addEventListener("click", function (e) {
        var link = e.target && e.target.closest ? e.target.closest("a") : null;
        var card = document.querySelector(".ap-sched");
        if (!link || !card) return;
        e.preventDefault();
        // On the command deck the schedule sits in the Settings tab: open it first.
        if (window.BFExecDeck && typeof window.BFExecDeck.reveal === "function") window.BFExecDeck.reveal(card);
        // On every other agent page it sits in the Schedule tab: open that.
        revealInTab(card);
        if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
        if (card.scrollIntoView) card.scrollIntoView({ block: "center" });
        card.focus();
      });
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) liveStop("hidden");
      else liveFetch();
    });
    window.addEventListener("offline", function () { liveStop("offline"); });
    window.addEventListener("online", function () { liveFetch(); });
    liveFetch();
  }

  /* ══ SIGNATURE MODULES ══════════════════════════════════════════════════
     Every agent fills #apLiveSignature from agent.signature in the same /live
     answer (lib/agentSignatures.js), and only from it: Analytics, Store,
     Social, Email, SEO and Sales with their own data; Executive, Content,
     Operations and R&D with plans, posts, routines and runs; the eight thin
     agents with their own recent runs, in the page's accent, or the first
     tool to try, named as the page labels it. Every string is set with textContent. A section the server
     could not read says "Could not be read", never 0; a real empty says so and
     links to where to start. Nothing here animates as if work were happening:
     the module redraws only when the answer changes, and the charts animate
     once, on first draw, unless prefers-reduced-motion is set.

     Analytics draws with Chart.js 4.4.1, loaded on agents/analytics.html by
     the same SRI tag as agents/lead-radar.html. Each chart's numbers are also
     a table (hidden from sight, read by screen readers) and an aria-label; if
     Chart.js did not load, the table is shown instead. */
  var sig = { key: "", charts: [], drawn: false };

  function sigEl(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }

  function sigLink(text, href) {
    var a = sigEl("a", null, text);
    a.setAttribute("href", href);
    if (/^https:/.test(href)) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); }
    return a;
  }

  function sigUnread(section) {
    return section === null || section === undefined || (typeof section === "object" && section.unavailable !== undefined);
  }

  // A tile: label, value (text or a link), sub line, and a state class.
  function sigTile(label, value, sub, state) {
    var t = sigEl("div", "ap-sig-tile" + (state ? " " + state : ""));
    t.appendChild(sigEl("div", "ap-sig-tk", label));
    var v = sigEl("div", "ap-sig-tv");
    if (value && value.nodeType) v.appendChild(value); else v.textContent = String(value);
    t.appendChild(v);
    if (sub) t.appendChild(sub.nodeType ? sub : sigEl("div", "ap-sig-ts", sub));
    return t;
  }

  function sigUnreadTile(label) {
    return sigTile(label, "Could not be read", "The server could not read this just now", "is-unread");
  }

  function sigBars(rows) {
    var max = rows.reduce(function (m, r) { return Math.max(m, r.value); }, 0);
    var box = sigEl("div", "ap-sig-bars");
    rows.forEach(function (r) {
      var row = sigEl("div", "ap-sig-bar");
      row.setAttribute("data-bar", r.key || r.label);
      row.appendChild(sigEl("span", null, r.label));
      var track = sigEl("span", "ap-sig-track"), fill = sigEl("span", "ap-sig-fill");
      fill.style.width = (max ? Math.round((r.value / max) * 100) : 0) + "%";
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(sigEl("span", "ap-sig-n", r.value));
      box.appendChild(row);
    });
    return box;
  }

  function sigModule(kind, title, sub) {
    var m = sigEl("div", "ap-sig ap-sig--" + kind);
    m.setAttribute("data-sig", kind);
    var head = sigEl("div", "ap-sig-head");
    head.appendChild(sigEl("span", "ap-sig-title", title));
    if (sub) head.appendChild(sigEl("span", "ap-sig-sub", sub));
    m.appendChild(head);
    return m;
  }

  function sigEmpty(text, linkText, href) {
    var p = sigEl("p", "ap-sig-empty", text + (linkText ? " " : ""));
    if (linkText) p.appendChild(sigLink(linkText, href));
    return p;
  }

  function sigPlural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* ── charts (Analytics) ── */
  function sigTheme() {
    var root = document.getElementById("apLive");
    var cs = root && window.getComputedStyle ? window.getComputedStyle(root) : null;
    var v = function (name, fallback) {
      var x = cs ? String(cs.getPropertyValue(name) || "").trim() : "";
      /* A canvas cannot draw var(): a value left unsubstituted is the theme token's colour, or its fallback. */
      var t = /^var\(\s*(--[a-z0-9-]+)\s*,\s*([^()]*)\)$/.exec(x);
      if (t) x = typeof BFTheme !== "undefined" ? BFTheme.color(t[1], t[2].trim()) : t[2].trim();
      return x || fallback;
    };
    return { accent: v("--ap-live-accent", ACCENT || (typeof BFTheme !== "undefined" ? BFTheme.color("--bf-accent-a", "#22d3ee") : "#22d3ee")), accent2: v("--ap-live-accent-2", (typeof BFTheme !== "undefined" ? BFTheme.color("--bf-accent-b", "#a855f7") : "#a855f7")), muted: v("--ap-live-muted", "#8892b8"), grid: v("--ap-live-grid", "rgba(255,255,255,.06)") };
  }

  function sigReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function sigDayLabels(from, n) {
    var start = Date.parse(from + "T00:00:00Z"), out = [];
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (var i = 0; i < n; i++) { var d = new Date(start + i * 86400000); out.push(months[d.getUTCMonth()] + " " + d.getUTCDate()); }
    return out;
  }

  // One chart in a figure: the canvas with its aria-label, and the same numbers as a table.
  function sigChart(id, caption, type, labels, values, summary, colour) {
    var fig = sigEl("figure", "ap-sig-chart");
    fig.setAttribute("data-chart", id);
    fig.appendChild(sigEl("figcaption", null, caption));
    var wrap = sigEl("div", "ap-sig-canvas");
    var canvas = sigEl("canvas");
    canvas.id = id;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", caption + ". " + summary);
    wrap.appendChild(canvas);
    fig.appendChild(wrap);
    var table = sigEl("table", "ap-sig-table ap-sig-sr");
    var head = sigEl("tr");
    head.appendChild(sigEl("th", null, type === "bar" ? "Agent" : "Day"));
    head.appendChild(sigEl("th", null, caption.indexOf("Arrivals") === 0 ? "Arrivals" : "Runs"));
    table.appendChild(head);
    labels.forEach(function (l, i) {
      var tr = sigEl("tr");
      tr.appendChild(sigEl("td", null, l));
      tr.appendChild(sigEl("td", null, values[i]));
      table.appendChild(tr);
    });
    fig.appendChild(table);
    if (typeof window.Chart !== "function") {
      wrap.parentNode.removeChild(wrap);
      table.className = "ap-sig-table";
      fig.appendChild(sigEl("div", "ap-sig-ts", "The chart could not load; the numbers are in the table."));
      return fig;
    }
    var t = sigTheme();
    var c = colour === 2 ? t.accent2 : t.accent;
    fig.__chartSpec = {
      type: type,
      data: { labels: labels, datasets: [{ data: values, label: caption, borderColor: c, backgroundColor: type === "bar" ? c : (typeof BFTheme !== "undefined" ? BFTheme.color("--bf-accent-a", "rgba(34,211,238,.12)") : "rgba(34,211,238,.12)"),
        fill: type !== "bar", tension: 0.3, pointRadius: 0, borderWidth: 2, borderRadius: type === "bar" ? 4 : 0 }] },
      options: {
        animation: sig.drawn || sigReducedMotion() ? false : { duration: 400 },
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: t.muted, maxTicksLimit: type === "bar" ? 8 : 6, autoSkip: true }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: t.muted, precision: 0 }, grid: { color: t.grid } }
        }
      }
    };
    return fig;
  }

  function sigSeriesSummary(labels, values, noun) {
    var total = values.reduce(function (n, x) { return n + x; }, 0), best = 0;
    values.forEach(function (x, i) { if (x > values[best]) best = i; });
    return sigPlural(total, noun, noun + "s") + " in all" + (total ? "; the most was " + values[best] + " on " + labels[best] : "") + ".";
  }

  function sigAnalytics(s) {
    var m = sigModule("analytics", "Last 30 days", "From " + s.days_from + ", UTC days");
    var tiles = sigEl("div", "ap-sig-tiles");
    var runs = s.runs, arr = s.arrivals;
    tiles.appendChild(sigUnread(runs) ? sigUnreadTile("Runs") : sigTile("Runs", sigPlural(runs.total, "run", "runs"), "Dry runs are not counted"));
    if (sigUnread(arr)) tiles.appendChild(sigUnreadTile("Blog arrivals"));
    else if (arr.none) tiles.appendChild(sigTile("Blog arrivals", "Cannot be counted", "None of your posts carries a tracked link yet"));
    else tiles.appendChild(sigTile("Blog arrivals", sigPlural(arr.total, "arrival", "arrivals"), "Through " + sigPlural(arr.tracked_posts, "tracked post", "tracked posts") + " · not visitors"));
    m.appendChild(tiles);

    var charts = sigEl("div", "ap-sig-charts");
    var labels = sigDayLabels(s.days_from, s.days || 30);
    if (!sigUnread(runs)) {
      if (runs.total) {
        charts.appendChild(sigChart("apSigRunsDay", "Runs per day", "line", labels, runs.per_day, sigSeriesSummary(labels, runs.per_day, "run")));
        var names = runs.by_agent.map(function (a) { return a.name; }), counts = runs.by_agent.map(function (a) { return a.runs; });
        charts.appendChild(sigChart("apSigByAgent", "Runs by agent", "bar", names, counts,
          runs.by_agent.map(function (a) { return a.name + " " + a.runs; }).join(", ") + ".", 2));
      } else {
        charts.appendChild(sigEmpty("No runs in the last 30 days, so there is nothing to chart."));
      }
    }
    if (!sigUnread(arr) && !arr.none) {
      if (arr.total) charts.appendChild(sigChart("apSigArrivals", "Arrivals per day", "line", labels, arr.per_day, sigSeriesSummary(labels, arr.per_day, "arrival")));
      else charts.appendChild(sigEmpty("No arrivals through your tracked links in the last 30 days."));
    }
    if (charts.childNodes.length) m.appendChild(charts);
    return m;
  }

  function sigStore(s) {
    var m = sigModule("store", "Your shop", "From your Inventory page and BizCash trades");
    var tiles = sigEl("div", "ap-sig-tiles");
    var st = s.stock;
    if (sigUnread(st)) tiles.appendChild(sigUnreadTile("Inventory"));
    else if (!st.items) {
      m.appendChild(sigEmpty("No inventory yet.", "Add inventory", "/inventory.html"));
    } else {
      tiles.appendChild(sigTile("Inventory", sigPlural(st.items, "item", "items"), sigLink("Open Inventory", "/inventory.html")));
      // Where the stock comes from: what the member entered, or a store they connected (changed only with approval, migration 175).
      var src = st.sources || { manual: st.items, shopify: 0, woocommerce: 0, etsy: 0, amazon: 0 };
      var srcParts = [];
      if (src.manual) srcParts.push("Manual " + src.manual);
      if (src.shopify) srcParts.push("Shopify " + src.shopify);
      if (src.woocommerce) srcParts.push("WooCommerce " + src.woocommerce);
      if (src.etsy) srcParts.push("Etsy " + src.etsy);
      if (src.amazon) srcParts.push("Amazon " + src.amazon);
      tiles.appendChild(sigTile("Stock source", srcParts.join(", ") || "Manual", (src.shopify || src.woocommerce || src.etsy || src.amazon) ?"Read from your store; changed only when you approve" : "Entered on your Inventory page"));
      var low = !st.with_reorder_point
        ? sigTile("Low stock", "No reorder points", "Set one on an item to be told when it runs low")
        : st.low.count
          ? sigTile("Low stock", st.low.count + " at or below reorder point", st.low.named.join(", "), "is-warn")
          : sigTile("Low stock", "None", "Nothing is at or below its reorder point", "is-ok");
      tiles.appendChild(low);
      var b = st.margin_bands;
      var mt = sigTile("Margin", sigPlural(st.items - b.not_priced, "item", "items") + " priced", null);
      mt.appendChild(sigBars([
        { key: "loss", label: "Loss", value: b.loss }, { key: "under_20", label: "Under 20%", value: b.under_20 },
        { key: "from_20_to_40", label: "20–40%", value: b.from_20_to_40 }, { key: "from_40", label: "40% and up", value: b.from_40 },
        { key: "not_priced", label: "No cost or price", value: b.not_priced }]));
      tiles.appendChild(mt);
    }
    tiles.appendChild(sigUnread(s.pending) ? sigUnreadTile("Store proposals")
      : sigTile("Store proposals", s.pending ? sigLink(s.pending + " waiting", "/proposals.html") : "None waiting", "Market listings wait for your approval"));
    var tr = s.trades_30d;
    if (sigUnread(tr)) tiles.appendChild(sigUnreadTile("BizCash trades"));
    else if (!tr.sales && !tr.purchases) tiles.appendChild(sigTile("BizCash trades", "None in 30 days", "Market sales and purchases in BFC"));
    else tiles.appendChild(sigTile("BizCash trades", sigPlural(tr.sales, "sale", "sales") + " · " + tr.sales_bfc + " BFC",
      sigPlural(tr.purchases, "purchase", "purchases") + " · " + tr.purchases_bfc + " BFC, last 30 days"));
    m.appendChild(tiles);
    return m;
  }

  function sigSocial(s) {
    var m = sigModule("social", "Bluesky", "Your own account, and what was posted from here");
    var tiles = sigEl("div", "ap-sig-tiles");
    var c = s.connection;
    if (sigUnread(c)) tiles.appendChild(sigUnreadTile("Connection"));
    else if (c.status === "disconnected" || !c.handle) {
      m.appendChild(sigEmpty("Not connected.", "Connect Bluesky", "#bskyConnect"));
    } else {
      var sub = sigEl("div", "ap-sig-ts", c.last_ok_at ? "Last worked " + fmt(c.last_ok_at) : "Not used yet");
      if (c.last_error_code) sub.textContent += " · last error " + c.last_error_code + (c.last_error_at ? " at " + fmt(c.last_error_at) : "");
      tiles.appendChild(c.connected ? sigTile("Connection", "Connected as " + c.handle, sub, "is-ok")
        : sigTile("Connection", "Reconnect needed", sub, "is-warn"));
      var a = s.automation || {};
      var latest = a.latest;
      tiles.appendChild(sigTile("Automatic posting", a.on ? "On" : "Off",
        sigUnread(latest) && latest !== null ? "Its change log could not be read" : latest ? "Turned " + latest.to + " " + fmt(latest.at) : "Never changed"));
    }
    var d = s.drafts_30d;
    if (sigUnread(d)) tiles.appendChild(sigUnreadTile("Drafts, 30 days"));
    else {
      var total = d.pending_approval + d.published + d.refused + d.failed + d.other;
      if (!total) tiles.appendChild(sigTile("Drafts, 30 days", "None", "No draft was made in the last 30 days"));
      else {
        var dt = sigTile("Drafts, 30 days", sigPlural(total, "draft", "drafts"), null);
        var rows = [{ key: "pending_approval", label: "Waiting", value: d.pending_approval }, { key: "published", label: "Published", value: d.published },
          { key: "refused", label: "Refused", value: d.refused }, { key: "failed", label: "Failed", value: d.failed }];
        if (d.other) rows.push({ key: "other", label: "Saved", value: d.other });
        dt.appendChild(sigBars(rows));
        tiles.appendChild(dt);
        var nt = sigTile("Newest", d.newest.length ? d.newest[0].label : "None", null);
        var ul = sigEl("ul", "ap-sig-list");
        d.newest.forEach(function (x) {
          var li = sigEl("li");
          li.appendChild(x.href ? sigLink(x.label, x.href) : sigEl("span", null, x.label));
          li.appendChild(document.createTextNode(" · " + fmt(x.at) + (x.excerpt ? " · " + x.excerpt : "")));
          ul.appendChild(li);
        });
        nt.appendChild(ul);
        tiles.appendChild(nt);
      }
    }
    m.appendChild(tiles);
    return m;
  }

  var SIG_SEQ_STATUS = { draft: "Draft", pending_approval: "Waiting for approval", active: "Running", paused: "Paused", cancelled: "Cancelled", completed: "Finished" };

  function sigEmail(s) {
    var m = sigModule("email", "Sequences", "Your sequences and whether mail can go out");
    var tiles = sigEl("div", "ap-sig-tiles");
    var q = s.sequences;
    if (sigUnread(q)) tiles.appendChild(sigUnreadTile("Sequences"));
    else if (!q.count) m.appendChild(sigEmpty("No sequences yet.", "Propose one", "#esPanel"));
    else {
      var st = sigTile("Sequences", sigPlural(q.count, "sequence", "sequences"), null);
      var ul = sigEl("ul", "ap-sig-list");
      q.list.forEach(function (x) { ul.appendChild(sigEl("li", null, x.name + " · " + (SIG_SEQ_STATUS[x.status] || x.status) + " · " + x.active + " active")); });
      st.appendChild(ul);
      tiles.appendChild(st);
      tiles.appendChild(sigTile("Enrolments", q.enrolments_active + " active · " + q.enrolments_stopped + " stopped", "Across all your sequences"));
      tiles.appendChild(sigTile("Next send", q.next_send_at ? fmt(q.next_send_at) : "None scheduled", q.next_send_at ? "The earliest active enrolment" : "No active enrolment has a send due"));
    }
    var snd = s.sender || { blockers: [] };
    if (snd.ready) tiles.appendChild(sigTile("Sender", "Ready", snd.daily_cap ? "Up to " + snd.daily_cap + " marketing emails a day" : "", "is-ok"));
    else {
      var bt = sigTile("Sender", "Blocked", null, "is-warn");
      var bl = sigEl("ul", "ap-sig-list ap-sig-blockers");
      snd.blockers.forEach(function (b) { var li = sigEl("li", null, b.text); li.style.whiteSpace = "normal"; li.setAttribute("data-blocker", b.key); bl.appendChild(li); });
      bt.appendChild(bl);
      tiles.appendChild(bt);
    }
    m.appendChild(tiles);
    return m;
  }

  function sigSeo(s) {
    var m = sigModule("seo", "Search, last 30 days", "Audits, posts and the arrivals they brought");
    var tiles = sigEl("div", "ap-sig-tiles");
    var au = s.audits_30d, la = s.latest_audit;
    if (sigUnread(au)) tiles.appendChild(sigUnreadTile("Audits"));
    else {
      var sub = null;
      if (la && la.unavailable !== undefined) sub = "The latest audit could not be read";
      else if (la) {
        sub = sigEl("div", "ap-sig-ts");
        sub.appendChild(sigLink("Latest " + fmt(la.at), "/run.html?id=" + encodeURIComponent(la.task_id)));
        sub.appendChild(document.createTextNode(la.errors === null ? " · its flags were not stored" : " · " + sigPlural(la.errors, "error", "errors") + " · " + sigPlural(la.guidelines, "guideline", "guidelines") + " · no score: an audit stores its flags"));
      } else sub = "No audit has completed yet";
      tiles.appendChild(sigTile("Audits", sigPlural(au.runs, "audit", "audits"), sub));
    }
    var pp = s.posts_published_30d;
    tiles.appendChild(sigUnread(pp) ? sigUnreadTile("Blog posts") : sigTile("Blog posts", pp + " published", "In the last 30 days"));
    var ar = s.arrivals_30d;
    if (sigUnread(ar)) tiles.appendChild(sigUnreadTile("Blog arrivals"));
    else if (ar.none) tiles.appendChild(sigTile("Blog arrivals", "Cannot be counted", "None of your posts carries a tracked link yet"));
    else tiles.appendChild(sigTile("Blog arrivals", sigPlural(ar.total, "arrival", "arrivals"), "Through " + sigPlural(ar.tracked_posts, "tracked post", "tracked posts") + " · not visitors"));
    var op = s.latest_optimize;
    if (sigUnread(op) && op !== null) tiles.appendChild(sigUnreadTile("Optimize"));
    else if (!op) tiles.appendChild(sigTile("Optimize", "Not run yet", "No website optimize run on record"));
    else tiles.appendChild(sigTile("Optimize", sigLink((LIVE_STATUS_WORDS[op.status] || op.status) + " · " + fmt(op.at), "/run.html?id=" + encodeURIComponent(op.task_id)), "The latest website optimize run"));
    m.appendChild(tiles);
    return m;
  }

  var SIG_STAGES = { new: "New", drafted: "Drafted", contacted: "Contacted", replied: "Replied", converted: "Converted" };

  function sigCount(v) { return typeof v === "number" ? String(v) : "Could not be read"; }

  function sigSales(s) {
    var m = sigModule("sales", "Pipeline", "Your own leads, by stage");
    var p = s.pipeline;
    if (sigUnread(p)) m.appendChild(sigEl("div", "ap-sig-tiles")).appendChild(sigUnreadTile("Pipeline"));
    else if (!p.total) m.appendChild(sigEmpty("No leads in your pipeline yet."));
    else {
      var tiles = sigEl("div", "ap-sig-tiles");
      var pt = sigTile("Pipeline", sigPlural(p.total, "lead", "leads"), null);
      pt.appendChild(sigBars(Object.keys(p.stages).map(function (k) { return { key: k, label: SIG_STAGES[k] || k, value: p.stages[k] }; })));
      tiles.appendChild(pt);
      m.appendChild(tiles);
    }
    if (s.radar) {
      var r = s.radar;
      var head = sigEl("div", "ap-sig-head");
      head.style.marginTop = "12px";
      head.appendChild(sigEl("span", "ap-sig-title", "Lead Radar finds"));
      head.appendChild(sigEl("span", "ap-sig-sub", "Your account only"));
      m.appendChild(head);
      var table = sigEl("table", "ap-sig-table ap-sig-radar");
      var hr = sigEl("tr");
      ["Source", "7 days", "30 days"].forEach(function (h) { hr.appendChild(sigEl("th", null, h)); });
      table.appendChild(hr);
      var row = function (label, pair, cls) {
        var tr = sigEl("tr", cls || null);
        tr.appendChild(sigEl("td", null, label));
        tr.appendChild(sigEl("td", null, sigCount(pair.d7)));
        tr.appendChild(sigEl("td", null, sigCount(pair.d30)));
        table.appendChild(tr);
      };
      // NAMED (Nov 23 2026, LR-2): the member's own leads, so Inside BizForce and Threads rows join (when the server sends them).
      if (r.bizforce) row("Inside BizForce", r.bizforce);
      row("Bluesky", r.bluesky);
      if (r.threads) row("Threads", r.threads);
      if (r.member) row("Your audience", r.member);   // NAMED (Dec 11 2026, AU, Part 5): members from Your audience. BEFORE none
      row("YouTube — " + r.youtube.note, r.youtube, "is-apart");
      m.appendChild(table);
    }
    return m;
  }

  /* ── the remaining twelve ── */
  function sigRunList(newest, withType) {
    var ul = sigEl("ul", "ap-sig-list");
    newest.forEach(function (x) {
      var li = sigEl("li");
      li.appendChild(sigLink((LIVE_STATUS_WORDS[x.status] || x.status) + " · " + fmt(x.at), "/run.html?id=" + encodeURIComponent(x.task_id)));
      if (withType !== false) li.appendChild(document.createTextNode(" · " + liveTaskName(x.task_type)));
      ul.appendChild(li);
    });
    return ul;
  }

  // Click the page's own control, wherever it sits, and bring it into view.
  function sigPress(selector, label) {
    var b = sigEl("button", "ap-sig-go", label);
    b.type = "button";
    b.setAttribute("data-press", selector);
    b.addEventListener("click", function () {
      var target = document.querySelector(selector);
      if (!target) return;
      revealInTab(target);   // in its tab, wherever that is (Nov 11 2026, agent tabs)
      if (target.scrollIntoView) target.scrollIntoView({ block: "center" });
      target.click();
    });
    return b;
  }

  var SIG_ASSIGNMENT = { ready: "Ready", not_dispatchable: "Not dispatchable", ran: "Ran", refused: "Refused", failed: "Failed" };

  function sigExecutive(s) {
    var m = sigModule("executive", "Plans", "Your latest plans and what became of each assignment");
    var plans = s.plans;
    if (sigUnread(plans)) { m.appendChild(sigEl("div", "ap-sig-tiles")).appendChild(sigUnreadTile("Plans")); return m; }
    if (!plans.length) {
      var p = sigEmpty("No plans yet —");
      p.appendChild(document.createTextNode(" "));
      p.appendChild(sigLink("start one in the Command Center", "/dashboard.html#commandCenterSection"));
      m.appendChild(p);
      return m;
    }
    var tiles = sigEl("div", "ap-sig-tiles");
    plans.forEach(function (plan) {
      var t = sigTile("Plan · " + fmt(plan.created_at), plan.goal || "A plan with no stated goal",
        plan.started ? sigPlural(plan.assignments_total, "assignment", "assignments") : "Not started");
      t.setAttribute("data-plan", plan.id);
      var ul = sigEl("ul", "ap-sig-list");
      plan.assignments.forEach(function (a) {
        var li = sigEl("li");
        li.setAttribute("data-assignment", a.id);
        li.appendChild(document.createTextNode("#" + a.id + " " + (a.agent || "an agent") + (a.tool ? " · " + a.tool : "") + " — "));
        if (a.state === "ran" && a.run) li.appendChild(sigLink(a.run.label, "/run.html?id=" + encodeURIComponent(a.run.task_id)));
        else li.appendChild(sigEl("span", null, (SIG_ASSIGNMENT[a.state] || a.state) + (a.refused_reason ? ": " + a.refused_reason : "")));
        li.style.whiteSpace = "normal";
        ul.appendChild(li);
      });
      t.appendChild(ul);
      tiles.appendChild(t);
    });
    m.appendChild(tiles);
    return m;
  }

  function sigContent(s) {
    var m = sigModule("content", "Published, last 30 days", "Posts, outlines and audits, and what every agent reads about you");
    var tiles = sigEl("div", "ap-sig-tiles");
    var pub = s.published_30d;
    tiles.appendChild(sigUnread(pub) ? sigUnreadTile("Posts published") : sigTile("Posts published", sigPlural(pub, "post", "posts"), "In the last 30 days"));
    var runs = s.runs_30d;
    if (sigUnread(runs)) tiles.appendChild(sigUnreadTile("Outlines and audits"));
    else {
      var rt = sigTile("Outlines and audits", (runs.by_type["content/outline"] || 0) + " outlines · " + (runs.by_type["content/audit"] || 0) + " audits",
        runs.count ? null : "None run in the last 30 days");
      if (runs.count) rt.appendChild(sigRunList(runs.newest));
      tiles.appendChild(rt);
    }
    var pr = s.profile;
    if (sigUnread(pr)) tiles.appendChild(sigUnreadTile("Business Profile"));
    else {
      var ptile = sigTile("Business Profile", pr.exists ? pr.set + " of " + pr.of + " set" : "Not filled in yet", null, pr.set === pr.of ? "is-ok" : "is-warn");
      var ul = sigEl("ul", "ap-sig-list ap-sig-check");
      pr.fields.forEach(function (f) {
        var li = sigEl("li", f.set ? "is-set" : "is-missing", (f.set ? "✓ " : "○ ") + f.label);
        li.setAttribute("data-field", f.label);
        ul.appendChild(li);
      });
      ptile.appendChild(ul);
      if (pr.set < pr.of && document.getElementById("editProfileBtn")) ptile.appendChild(sigPress("#editProfileBtn", "Edit Profile"));
      tiles.appendChild(ptile);
    }
    m.appendChild(tiles);
    return m;
  }

  function sigOperations(s) {
    var m = sigModule("operations", "Routines and runs", "Your routines, and SOPs and checklists from the last 30 days");
    var tiles = sigEl("div", "ap-sig-tiles");
    var ro = s.routines;
    if (sigUnread(ro)) tiles.appendChild(sigUnreadTile("Routines"));
    else if (!ro.count) {
      var e = sigTile("Routines", "No routines yet", null);
      e.appendChild(sigLink("Make one on the Routines page", "/routines.html"));
      tiles.appendChild(e);
    } else {
      var rt = sigTile("Routines", sigPlural(ro.count, "routine", "routines"), null);
      var ul = sigEl("ul", "ap-sig-list");
      ro.list.forEach(function (x) {
        ul.appendChild(sigEl("li", null, x.name + " · " + sigPlural(x.run_count, "run", "runs") + " · " + (x.last_run_at ? "last " + fmt(x.last_run_at) : "never run")));
      });
      rt.appendChild(ul);
      rt.appendChild(sigLink("Open Routines", "/routines.html"));
      tiles.appendChild(rt);
    }
    var runs = s.runs_30d;
    if (sigUnread(runs)) tiles.appendChild(sigUnreadTile("SOPs and checklists"));
    else {
      var st = sigTile("SOPs and checklists", (runs.by_type["operations/sop"] || 0) + " SOPs · " + (runs.by_type["operations/checklist"] || 0) + " checklists",
        runs.count ? null : "None run in the last 30 days");
      if (runs.count) st.appendChild(sigRunList(runs.newest));
      tiles.appendChild(st);
    }
    m.appendChild(tiles);
    return m;
  }

  function sigRd(s) {
    var m = sigModule("rd", "Signals and scans", "Demand-signal runs and competitor scans, last 30 days");
    var tiles = sigEl("div", "ap-sig-tiles");
    var runs = s.runs_30d;
    if (sigUnread(runs)) tiles.appendChild(sigUnreadTile("Runs"));
    else {
      tiles.appendChild(sigTile("Demand signals", sigPlural(runs.by_type["rd/demand-signals"] || 0, "run", "runs"), "In the last 30 days"));
      tiles.appendChild(sigTile("Competitor scans", sigPlural(runs.by_type["rd/competitor-scan"] || 0, "scan", "scans"), "In the last 30 days"));
      if (runs.count) {
        var nt = sigTile("Newest", liveTaskName(runs.newest[0].task_type), null);
        nt.appendChild(sigRunList(runs.newest));
        tiles.appendChild(nt);
      } else tiles.appendChild(sigTile("Newest", "None yet", "Nothing run in the last 30 days"));
    }
    m.appendChild(tiles);
    return m;
  }

  // The eight thin agents: their own recent runs, in the page's own accent, or the first thing to do.
  function sigThin(s) {
    var m = sigModule(s.kind, "Recent runs", "This agent's own runs, last 30 days");
    m.className += " ap-sig--thin";
    m.style.setProperty("--ap-sig-accent", ACCENT);
    var runs = s.runs_30d;
    if (sigUnread(runs)) { m.appendChild(sigEl("div", "ap-sig-tiles")).appendChild(sigUnreadTile("Runs")); return m; }
    if (!runs.count) {
      var fa = s.first_action;
      var p = sigEmpty("No runs yet." + (fa ? " Open \"" + fa.open + "\" and press \"" + fa.press + "\"." : ""));
      if (fa) { p.appendChild(document.createTextNode(" ")); p.appendChild(sigPress("[data-tool-toggle=\"" + fa.tool + "\"]", "Open " + fa.open)); }
      m.appendChild(p);
      return m;
    }
    var tiles = sigEl("div", "ap-sig-tiles");
    var t = sigTile("Runs", sigPlural(runs.count, "run", "runs"), null);
    t.appendChild(sigRunList(runs.newest));
    tiles.appendChild(t);
    m.appendChild(tiles);
    return m;
  }

  var SIG_RENDER = { analytics: sigAnalytics, store: sigStore, social: sigSocial, email: sigEmail, seo: sigSeo, sales: sigSales,
    executive: sigExecutive, content: sigContent, operations: sigOperations, rd: sigRd,
    ads: sigThin, reputation: sigThin, community: sigThin, influencer: sigThin, publicist: sigThin, broker: sigThin, etsy: sigThin, vertical_marketing: sigThin };

  function sigRender(s) {
    var slot = document.getElementById("apLiveSignature");
    if (!slot) return;
    var key = s ? JSON.stringify(s) : "";
    if (key === sig.key) return;
    sig.key = key;
    sig.charts.forEach(function (c) { try { c.destroy(); } catch (e) {} });
    sig.charts = [];
    while (slot.firstChild) slot.removeChild(slot.firstChild);
    var draw = s && SIG_RENDER[s.kind];
    // The command deck's Plans tab is the one plan board on that page, so its panel draws no Plans module.
    if (DECK && s && s.kind === "executive") draw = null;
    if (!draw) return;
    try {
      slot.appendChild(draw(s));
      var figs = slot.querySelectorAll ? slot.querySelectorAll("figure.ap-sig-chart") : [];
      for (var i = 0; i < figs.length; i++) {
        var spec = figs[i].__chartSpec, canvas = figs[i].querySelector("canvas");
        if (spec && canvas && typeof window.Chart === "function") {
          try { sig.charts.push(new window.Chart(canvas, spec)); }
          catch (e) { figs[i].appendChild(sigEl("div", "ap-sig-ts", "The chart could not be drawn; the numbers are in the table.")); figs[i].querySelector("table").className = "ap-sig-table"; }
        }
      }
      sig.drawn = true;
    } catch (e) {
      while (slot.firstChild) slot.removeChild(slot.firstChild);
      slot.appendChild(sigEl("p", "ap-sig-empty", "This agent's live summary could not be shown."));
    }
  }

  /* ── "Why?" (scripts/bf-why.js) ──────────────────────────────────────────
     A "Why?" button beside each run and each queued proposal opens the
     decisions the server recorded for it. bf-why.js answers the button; it is
     loaded once here unless the page already carries it (the Executive HQ). */
  function whyLinkHtml(target) {
    return '<button type="button" class="bf-why-link" data-bf-why="' + esc(target) + '" aria-label="Why did this run, or not run?">Why?</button>';
  }
  function loadWhy() {
    if (window.BFWhy || document.querySelector('script[src="/scripts/bf-why.js"]')) return;
    var s = document.createElement("script");
    s.src = "/scripts/bf-why.js";
    document.body.appendChild(s);
  }

  document.addEventListener("DOMContentLoaded", loadWhy);

  /* ── boot ── */
  document.addEventListener("DOMContentLoaded", inject);
})();
