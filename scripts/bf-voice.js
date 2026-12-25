/* ══════════════════════════════════════════════════════════════════════════
   BF VOICE - the mic and Read aloud (SE, Dec 24 2026; spec-20-stage-e.html).
   SE 2026-12-24: the mic in the Oracle's input bar and the Guide's ask box, and "Read aloud" under a Termaximus reply.
   BEFORE: typing only, and nothing was spoken.

   THE MIC (attachMic) is made only where the browser has speech recognition (SpeechRecognition or
   webkitSpeechRecognition); elsewhere nothing is added at all. Tap: the browser asks for the microphone itself; while
   listening the input shows "Listening..." and the waveform; the final words fill the input and onFinal sends them. Tap
   again, or 8 seconds without words, stops listening. An error (refused, nothing heard, no microphone) is one short line
   through onError and the mic resets.
   READ ALOUD (readAloud) is made only where the browser has speech synthesis. It speaks the reply in the member's language
   (Settings' choice, tmx_agent_language) when one is set; tapping again stops; one at a time; stopReading() (a new message)
   and leaving the page stop it.
   This file sends nothing to BizForce and keeps no audio; recognition and the voice are the browser's own.
   Styles: spec-20's .mic, .wave, .ra and .spk, word for word, under their own classes.
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (window.bfVoice) return;

  var SILENCE_MS = 8000;
  var LISTENING = "Listening...";
  var ERRORS = {
    "not-allowed": "Microphone access is off, so I cannot listen. You can type instead.",
    "service-not-allowed": "Microphone access is off, so I cannot listen. You can type instead.",
    "no-speech": "I did not hear anything. Tap the mic to try again.",
    "audio-capture": "No microphone was found. You can type instead.",
    other: "Voice input stopped. You can type instead."
  };
  var MIC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  var SPK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';

  function addStyle() {
    if (document.getElementById("bf-voice-style")) return;
    var st = document.createElement("style");
    st.id = "bf-voice-style";
    st.textContent =
      ".se-mic{width:34px;height:34px;border-radius:17px;border:1px solid rgba(232,196,106,.45);background:rgba(0,0,0,.35);display:grid;place-items:center;cursor:pointer;color:#E8C46A;padding:0;flex:none;align-self:center;font-family:inherit}" +
      ".se-mic svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.9}" +
      ".se-mic[aria-pressed=true]{background:linear-gradient(135deg,#E8C46A,#B8862E);color:#1a1204;box-shadow:0 0 14px rgba(232,196,106,.6)}" +
      ".se-mic:focus-visible,.se-spk:focus-visible{outline:2px solid var(--bf-accent-a, #22D3EE);outline-offset:2px}" +
      ".se-wave{display:none;gap:3px;align-items:center;height:20px;align-self:center;flex:none}.se-listening .se-wave{display:inline-flex}.se-listening input::placeholder{color:#E8C46A}" +
      ".se-wave i{width:3px;height:6px;border-radius:2px;background:#E8C46A;animation:seWv .9s ease-in-out infinite}" +
      ".se-wave i:nth-child(2){animation-delay:.1s}.se-wave i:nth-child(3){animation-delay:.2s}.se-wave i:nth-child(4){animation-delay:.3s}.se-wave i:nth-child(5){animation-delay:.4s}" +
      "@keyframes seWv{50%{height:18px}}" +
      ".se-ra{margin:8px 16px 0}" +
      ".se-spk{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:15px;border:1px solid rgba(232,196,106,.28);background:rgba(0,0,0,.25);font-family:inherit;font-weight:700;font-size:12px;color:#EBDDB6;cursor:pointer}" +
      ".se-spk svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.8}" +
      ".se-spk[aria-pressed=true]{background:linear-gradient(135deg,#E8C46A,#B8862E);color:#1a1204;border-color:transparent}" +
      "@media (prefers-reduced-motion:reduce){.se-wave i{animation:none}}";
    (document.head || document.documentElement).appendChild(st);
  }

  function lang() {
    try {
      var l = localStorage.getItem("tmx_agent_language");
      return l && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(l) ? l : "";
    } catch (e) { return ""; }
  }
  function micSupported() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  function synthSupported() { return !!(window.speechSynthesis && window.SpeechSynthesisUtterance); }

  /* o = { bar, input, before, onFinal(text), onError(message) } -> { mic, wave, listening(), stop() } or null */
  function attachMic(o) {
    if (!micSupported() || !o || !o.bar || !o.input) return null;
    addStyle();
    var wave = document.createElement("span");
    wave.className = "se-wave";
    wave.setAttribute("aria-hidden", "true");
    wave.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
    var mic = document.createElement("button");
    mic.type = "button";
    mic.className = "se-mic";
    mic.setAttribute("aria-label", "Speak");
    mic.setAttribute("aria-pressed", "false");
    mic.innerHTML = MIC_SVG;
    o.bar.insertBefore(wave, o.before || null);
    o.bar.insertBefore(mic, o.before || null);

    var rec = null, on = false, silence = 0, placeholder = o.input.getAttribute("placeholder");
    function ui(state) {
      mic.setAttribute("aria-pressed", String(state));
      o.bar.classList.toggle("se-listening", state);
      if (state) o.input.setAttribute("placeholder", LISTENING);
      else if (placeholder === null) o.input.removeAttribute("placeholder");
      else o.input.setAttribute("placeholder", placeholder);
    }
    function finish() {
      clearTimeout(silence);
      if (!on) return;
      on = false;
      ui(false);
      var r = rec;
      rec = null;
      if (r) {
        r.onresult = r.onerror = r.onend = null;
        try { r.abort(); } catch (e) { /* already ended */ }
      }
    }
    function armSilence() {
      clearTimeout(silence);
      silence = setTimeout(finish, SILENCE_MS);
    }
    function start() {
      stopReading();
      var R = window.SpeechRecognition || window.webkitSpeechRecognition;
      try {
        rec = new R();
        var l = lang();
        if (l) rec.lang = l;
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;
      } catch (e) { rec = null; if (o.onError) o.onError(ERRORS.other); return; }
      rec.onresult = function (e) {
        armSilence();
        var fin = "", interim = "";
        for (var i = e.resultIndex || 0; i < e.results.length; i++) {
          var r = e.results[i];
          if (r && r[0]) { if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
        }
        if (fin.trim()) {
          o.input.value = fin.replace(/\s+/g, " ").trim();
          finish();
          if (o.onFinal) o.onFinal(o.input.value);
        } else if (interim.trim()) {
          o.input.value = interim.replace(/\s+/g, " ").trim();
        }
      };
      rec.onerror = function (e) {
        var code = e && e.error;
        finish();
        if (code !== "aborted" && o.onError) o.onError(ERRORS[code] || ERRORS.other);
      };
      rec.onend = function () { finish(); };
      on = true;
      o.input.value = "";
      ui(true);
      armSilence();
      try { rec.start(); } catch (e2) { finish(); if (o.onError) o.onError(ERRORS.other); }
    }
    mic.addEventListener("click", function (e) {
      e.stopPropagation();
      if (on) finish(); else start();
    });
    return { mic: mic, wave: wave, listening: function () { return on; }, stop: finish };
  }

  var speaking = null;   // { btn, u }
  function resetSpk(btn) {
    btn.setAttribute("aria-pressed", "false");
    btn.querySelector("span").textContent = "Read aloud";
  }
  function stopReading() {
    if (!speaking) return false;
    var s = speaking;
    speaking = null;
    resetSpk(s.btn);
    try { window.speechSynthesis.cancel(); } catch (e) { /* nothing speaking */ }
    return true;
  }
  /* getText() -> the reply's words. Returns the .se-ra row, or null where speech synthesis is missing. */
  function readAloud(getText) {
    if (!synthSupported()) return null;
    addStyle();
    var row = document.createElement("div");
    row.className = "se-ra";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "se-spk";
    btn.setAttribute("aria-pressed", "false");
    btn.innerHTML = SPK_SVG + "<span>Read aloud</span>";
    row.appendChild(btn);
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (speaking && speaking.btn === btn) { stopReading(); return; }
      stopReading();
      var text = String((getText && getText()) || "").trim();
      if (!text) return;
      var u;
      try { u = new window.SpeechSynthesisUtterance(text); } catch (e2) { return; }
      var l = lang();
      if (l) u.lang = l;
      u.onend = u.onerror = function () { if (speaking && speaking.u === u) { speaking = null; resetSpk(btn); } };
      speaking = { btn: btn, u: u };
      btn.setAttribute("aria-pressed", "true");
      btn.querySelector("span").textContent = "Stop";
      try { window.speechSynthesis.speak(u); } catch (e3) { stopReading(); }
    });
    return row;
  }

  window.addEventListener("pagehide", function () { stopReading(); });
  window.bfVoice = {
    SILENCE_MS: SILENCE_MS, LISTENING: LISTENING, ERRORS: ERRORS,
    micSupported: micSupported, synthSupported: synthSupported, attachMic: attachMic, readAloud: readAloud, stopReading: stopReading,
    speaking: function () { return !!speaking; }
  };
})();
