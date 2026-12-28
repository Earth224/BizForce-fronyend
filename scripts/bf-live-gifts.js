/* ═══════════════════════════════════════════════════════════════════════════
   scripts/bf-live-gifts.js — GIFT 2026-12-28: LIVE GIFTS, REAL USD ONLY (spec-25, the owner's approved design). BEFORE: none.

   The eight gifts' pictures, the gift sheet and the effects. scripts/bf-live.js loads it when a Live screen opens and only while the
   server says usd_gifts (ENABLE_LIVE_GIFTS); gifts.html loads it for the pictures alone. The older gifts (bf-gifts.js) are another
   feature and are not touched.
     BFLiveGifts.ready({ root, canSound, mic })     the Live screen is up: the pictures load, the effects' layer and the sound's unlock
     BFLiveGifts.play({ gift, qty, name, amount }, ctx)   the host confirmed a gift: its effect, the same on every screen
     BFLiveGifts.open({ host, sheet, send, onBag, from })   the gift sheet
     BFLiveGifts.pic(key), .name(key)                a gift's picture (markup) and its name
     BFLiveGifts.mic(on)                             this viewer's microphone is going on or off (a guest)
     BFLiveGifts.stop()                              the Live screen closed: the sheet, the effects and the sound stop
   The money goes straight from the viewer to the host; the server sets every price; nothing plays before the host confirms.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
"use strict";
if (window.BFLiveGifts) return;
var AT = "/assets/live-gifts/";
function img(f, c) { return '<img ' + (c ? 'class="' + c + '" ' : "") + 'src="' + AT + f + '.webp" alt="" draggable="false">'; }
/* the design's own list, in its own order: key, name (never translated), picture */
var GIFTS = [
  ["spark", "Spark", img("spark", "g-spk")], ["blaster", "Cash Blaster", img("gun") + '<i class="shine sh-gun"></i>'],
  ["opal", "Black Opal", img("opal") + '<i class="shine sh-opal"></i>'], ["orbit", "Orbit", img("orbit", "g-orb")],
  ["crown", "Gold Crown", img("crown") + '<i class="shine sh-crown"></i>'], ["pyramid", "Pyramid", img("pyramid") + '<i class="shine sh-pyr"></i>'],
  ["phoenix", "Phoenix", img("phoenix_l", "pl") + img("phoenix_r", "pr") + img("phoenix_b", "pb")], ["blacksun", "Black Sun", img("blacksun_c", "bc") + img("blacksun_d", "bd")]
];
function at(key) { for (var i = 0; i < GIFTS.length; i++) if (GIFTS[i][0] === key) return i; return -1; }
function markup(i) { return '<div class="gx" aria-hidden="true">' + GIFTS[i][2] + "</div>"; }
function pic(key) { var i = at(key); return i < 0 ? "" : markup(i); }
function giftName(key) { var i = at(key); return i < 0 ? "" : GIFTS[i][1]; }
function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
/* css(then): then runs once the styles are there; a load that failed is asked for again the next time */
function css(then) {
  var l = document.getElementById("bfgxCss");
  if (!l) { l = document.createElement("link"); l.id = "bfgxCss"; l.rel = "stylesheet"; l.href = "/css/bf-live-gifts.css"; l.onload = function () { l.bfReady = true; }; l.onerror = function () { l.remove(); }; document.head.appendChild(l); }
  if (then) { if (l.bfReady) then(); else l.addEventListener("load", then, { once: true }); }
}
var kept = null;
function pictures() { if (!kept) kept = ["bill", "blacksun_c", "blacksun_d", "crown", "gun", "opal", "orbit", "phoenix_b", "phoenix_l", "phoenix_r", "pyramid", "spark"].map(function (f) { var p = new Image(); p.src = AT + f + ".webp"; return p; }); }

/* ══ THE GIFT SHEET: gifts, then how many and how to pay, then "sent to the host to confirm". It looks and closes as the bag's sheet does:
   its X, a tap outside, Back and Escape. ══ */
var sheet = null, scrim = null, from = null, after = null;
var X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';
var CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>', COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
function usd(cents) { return "$" + (cents / 100).toLocaleString("en-US", cents % 100 ? { minimumFractionDigits: 2 } : {}); }
/* close(then): then runs once the page's own history step is taken back, so what opens next is not closed by it */
function close(fromPop, then) {
  if (!sheet) { if (then) then(); return; }
  sheet.remove(); scrim.remove(); sheet = null; scrim = null; document.removeEventListener("keydown", onKey, true);
  var f = from; from = null;
  if (fromPop !== true && history.state && history.state.bfgxSheet) { after = then || null; leaving = setTimeout(left, 5000); try { history.back(); } catch (e) { left(); } }
  else if (then) then();
  if (!then && f && f.isConnected && f.focus) { try { f.focus(); } catch (e) { /* gone */ } }
}
function onKey(e) { if (e.key === "Escape" && sheet) { e.preventDefault(); e.stopPropagation(); close(); } }
/* the step back is not instant: whatever opens meanwhile waits for it, so a late step never closes it */
var leaving = 0;
function left() { clearTimeout(leaving); leaving = 0; var t = after; after = null; if (t) setTimeout(t, 0); }
window.addEventListener("popstate", function () { if (leaving) { left(); return; } if (sheet) close(true); });
/* the provider opens with the amount where its link can carry one; any other link opens as the host saved it */
function payUrl(p, dollars) {
  var u = String(p.url || "");
  if (p.provider === "cashapp" && /^https:\/\/cash\.app\/\$[\w-]+\/?$/i.test(u)) return u.replace(/\/$/, "") + "/" + dollars;
  if (p.provider === "paypal" && /^https:\/\/(www\.)?(paypal\.me|paypal\.com\/paypalme)\/[\w.-]+\/?$/i.test(u)) return u.replace(/\/$/, "") + "/" + dollars + "USD";
  return u;
}
/* o: { host: { id, name }, sheet() and send(claim), the Live's two calls, each a Promise<{ ok, status, body }>, onBag(), from } */
function open(o) {
  if (leaving) { after = function () { open(o); }; return; }
  css(); pictures(); close(true); after = null;
  if (window.BFBag && window.BFBag.css) window.BFBag.css();
  from = o.from || document.activeElement;
  scrim = document.createElement("div"); scrim.className = "bfbg-scrim"; scrim.id = "bfgxScrim";
  sheet = document.createElement("div"); sheet.className = "bfbg-sheet bfgx-sheet"; sheet.id = "bfgxSheet";
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Send a gift");
  sheet.innerHTML = '<div class="bfbg-grab" aria-hidden="true"></div><div class="bfbg-shh"><b>Send a gift</b><button type="button" class="bfbg-x" id="bfgxX" aria-label="Close">' + X + '</button></div><div id="bfgxBody"><p class="bfbg-note" role="status">Loading...</p></div>';
  document.body.appendChild(scrim); document.body.appendChild(sheet);
  try { if (!(history.state && history.state.bfgxSheet)) history.pushState({ bfgxSheet: true }, ""); } catch (e) { /* none */ }
  document.addEventListener("keydown", onKey, true);
  scrim.addEventListener("click", function () { close(); }); sheet.querySelector("#bfgxX").addEventListener("click", function () { close(); });
  sheet.querySelector("#bfgxX").focus();
  var mine = sheet;
  return o.sheet().then(function (r) {
    if (sheet !== mine) return null;
    if (!r.ok || !r.body || !Array.isArray(r.body.gifts)) { say((r.body && r.body.error) || "Gifts could not be loaded. Try again."); return mine; }
    draw(o, r.body); return mine;
  }, function () { if (sheet === mine) say("BizForce could not be reached just now."); return mine; });
}
function say(t) { var b = sheet && sheet.querySelector("#bfgxBody"); if (b) { b.innerHTML = '<p class="bfbg-msg bad" role="status"></p>'; b.firstChild.textContent = t; } }
function draw(o, d) {
  var host = (typeof d.host === "string" && d.host) || (o.host && o.host.name) || "the host", H = esc(host), gifts = d.gifts.filter(function (g) { return at(g.key) !== -1; }), pays = d.providers || [], sel = gifts[0], qty = 1, prov = null, body = sheet.querySelector("#bfgxBody");
  var any = '<button type="button" class="anyb" id="bfgxAny">Any amount (support bag)</button>';
  if (!pays.length) {
    body.innerHTML = '<div class="wait" id="bfgxNone">' + H + " hasn't set up USD gifts yet</div>" + any;
    q("bfgxAny").addEventListener("click", function () { close(false, o.onBag); });
    return;
  }
  function q(id) { return body.querySelector("#" + id); }
  function row(p) {
    var ic = window.BFBag && window.BFBag.payIcon ? window.BFBag.payIcon(p.provider) : "";
    if (p.provider === "zelle") return '<button type="button" class="bfbg-pay" data-gprov="zelle" aria-expanded="false" aria-controls="bfgxZ"><span>' + ic + '<span translate="no">Zelle</span></span>' + CHEV + '</button><div class="bfbg-zbox" id="bfgxZ" hidden><div>Send with Zelle to</div><div class="bfbg-pill"><span id="bfgxZHandle" translate="no">' + esc(p.handle) +
      '</span><button type="button" class="bfbg-ib" id="bfgxZCopy" aria-label="Copy">' + COPY + '</button></div><div>Name on Zelle: <b translate="no">' + esc(p.name || "") + "</b>. Open your bank's app, choose Zelle, and paste this. Zelle payments can't be cancelled, so check the name before you send.</div><p class=\"bfbg-msg\" id=\"bfgxZMsg\" role=\"status\"></p></div>";
    return '<a class="bfbg-pay" data-gprov="' + esc(p.provider) + '" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer"><span>' + ic + '<span translate="no">' + esc(p.label) + "</span></span>" + ARROW + "</a>";
  }
  var card = '<button type="button" class="bfbg-pay off" id="bfgxCard" disabled><span><span class="bfbg-ic" style="background:#635BFF;color:#fff" translate="no">S</span>Card or Apple Pay<small>once Stripe is connected</small></span>' + ARROW + "</button>";
  var zelle = pays.filter(function (p) { return p.provider === "zelle"; }), links = pays.filter(function (p) { return p.provider !== "zelle"; });
  body.innerHTML = '<div id="bfgx1"><div class="bal"><span>To ' + H + "</span><span>Real USD, straight to " + H + '</span></div><div class="gc" id="bfgxGrid" role="group" aria-label="Gifts">' +
    gifts.map(function (g, i) { return '<button type="button" class="gi" aria-pressed="' + (i === 0) + '" data-g="' + esc(g.key) + '">' + pic(g.key) + '<b translate="no">' + esc(giftName(g.key)) + "</b><span>" + usd(g.cents) + "</span></button>"; }).join("") +
    '</div><button type="button" class="bfbg-gold" id="bfgxSend"></button>' + any + "</div>" +
    '<div id="bfgx2" hidden><button type="button" class="gback" id="bfgxBack">Back to gifts</button><div class="gsum" id="bfgxSum"></div><div class="qty" id="bfgxQty" role="group" aria-label="How many">' +
    [1, 5, 10].map(function (n) { return '<button type="button" aria-pressed="' + (n === 1) + '" data-q="' + n + '">x' + n + "</button>"; }).join("") + "</div>" + links.map(row).join("") + card + zelle.map(row).join("") +
    '<div class="bfbg-ask" id="bfgxAsk" hidden><b>Did you send it?</b><p class="bfbg-note" style="margin:2px 0 8px">Let ' + H + ' know so your gift plays on the Live.</p><button type="button" class="bfbg-gold" id="bfgxSent" style="margin:0">I sent it</button><p class="bfbg-msg" id="bfgxMsg" role="status"></p></div>' +
    '<p class="bfbg-note">Opens the provider with the amount. The payment goes straight to ' + H + "; BizForce never holds it.</p></div>" +
    '<div id="bfgx3" hidden><div class="wait"><b>Sent to ' + H + " to confirm</b>Your gift plays for everyone as soon as " + H + ' confirms it arrived.</div><button type="button" class="bfbg-save" id="bfgxDone">Back to the Live</button></div>';
  function step(n) { [1, 2, 3].forEach(function (k) { q("bfgx" + k).hidden = k !== n; }); sheet.scrollTop = 0; }
  function press(box, on) { Array.prototype.forEach.call(q(box).children, function (b) { b.setAttribute("aria-pressed", String(b === on)); }); }
  function label() { q("bfgxSend").textContent = "Send " + giftName(sel.key) + ", " + usd(sel.cents); }
  function sum() {
    q("bfgxSum").innerHTML = pic(sel.key) + '<span><b translate="no">' + esc(giftName(sel.key)) + (qty > 1 ? " x" + qty : "") + ", " + usd(sel.cents * qty) + "</b><span>Choose how you pay</span></span>";
    links.forEach(function (p) { var a = body.querySelector('a[data-gprov="' + p.provider + '"]'); if (a) a.href = payUrl(p, sel.cents * qty / 100); });
  }
  function ask(p) { prov = p; q("bfgxAsk").hidden = false; }
  Array.prototype.forEach.call(q("bfgxGrid").children, function (b) { b.addEventListener("click", function () { sel = gifts.filter(function (g) { return g.key === b.getAttribute("data-g"); })[0]; press("bfgxGrid", b); label(); }); });
  Array.prototype.forEach.call(q("bfgxQty").children, function (b) { b.addEventListener("click", function () { qty = Number(b.getAttribute("data-q")); press("bfgxQty", b); sum(); }); });
  q("bfgxSend").addEventListener("click", function () { qty = 1; prov = null; press("bfgxQty", q("bfgxQty").children[0]); sum(); q("bfgxAsk").hidden = true; q("bfgxMsg").textContent = ""; step(2); q("bfgxBack").focus(); });
  q("bfgxBack").addEventListener("click", function () { step(1); q("bfgxSend").focus(); });
  q("bfgxAny").addEventListener("click", function () { close(false, o.onBag); });
  q("bfgxDone").addEventListener("click", function () { close(); });
  Array.prototype.forEach.call(body.querySelectorAll("a[data-gprov]"), function (a) { a.addEventListener("click", function () { ask(a.getAttribute("data-gprov")); }); });
  var z = body.querySelector('[data-gprov="zelle"]');
  if (z) {
    z.addEventListener("click", function () { var b = q("bfgxZ"); b.hidden = !b.hidden; z.setAttribute("aria-expanded", String(!b.hidden)); if (!b.hidden) ask("zelle"); });
    q("bfgxZCopy").addEventListener("click", function () {
      var t = q("bfgxZHandle").textContent, m = q("bfgxZMsg"), p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject(new Error("none"));
      p.then(function () { m.textContent = "Copied"; }, function () { m.textContent = "Copy this: " + t; });
    });
  }
  q("bfgxSent").addEventListener("click", function () {
    var b = this, m = q("bfgxMsg"), mine = sheet; if (!prov) return;
    b.disabled = true; m.className = "bfbg-msg"; m.textContent = "";
    o.send({ gift: sel.key, qty: qty, provider: prov }).then(function (r) {
      if (sheet !== mine) return; b.disabled = false;
      if (!r.ok) { m.className = "bfbg-msg bad"; m.textContent = (r.body && r.body.error) || "This is not available just now. Try again in a little while."; return; }
      step(3); q("bfgxDone").focus();
    }, function () { if (sheet !== mine) return; b.disabled = false; m.className = "bfbg-msg bad"; m.textContent = "BizForce could not be reached just now."; });
  });
  label();
}

/* ══ THE EFFECTS: the owner's approved code (effects-reference.js v2), copied by a script. What differs from it, each named:
   GIFT 2026-12-28: the stage is the Live's own video frame, not the mock-up's phone. BEFORE: 390 by 844 always. The design's sizes stay;
     the whole stage is scaled to the frame (K), the frame's extra width is stage too (X keeps the middle in the middle), and a banner on
     a small frame is held at a size that can be read (big).
   GIFT 2026-12-28: a sender's name goes in as plain text (said). BEFORE: names were put into the page as code.
   GIFT 2026-12-28: the sound follows the Live's own mute and the member's Gift sounds switch (canPlay). BEFORE: the mock-up's Sound button.
   GIFT 2026-12-28: an iPhone's sound session is not set to playback while this person's microphone is on. BEFORE: always.
   GIFT 2026-12-28: in Arabic the lanes sit on the right edge. BEFORE: always the left.
   GIFT 2026-12-28: the unused comet is left out (it is not one of the eight gifts). BEFORE: in the file, with no picture.
   Every timer below is this part's own, so closing the Live ends them all. ══ */
(function () {
const timers=new Set(),setTimeout=(f,ms)=>{const t=window.setTimeout(()=>{timers.delete(t);f()},ms);timers.add(t);return t},clearTimeout=t=>{timers.delete(t);window.clearTimeout(t)};
const setInterval=(f,ms)=>{const t=window.setInterval(f,ms);timers.add(t);return t},clearInterval=t=>{timers.delete(t);window.clearInterval(t)};
const GX={gun:AT+'gun.webp',bill:AT+'bill.webp'};
let box=null,layer=null,cv=null,cx=null,ro=null,opts={},W=390,H=844,K=1,X=0,Z=1,RT=false,mic=false;
function said(d,who){const b=d.querySelector('b');b.textContent=who;b.setAttribute('translate','no')}
function big(d,org){if(Z<1.001||!d.parentNode)return;const h=document.createElement('div'),rm=d.remove.bind(d);h.className='fxz';h.style.transformOrigin=org;h.style.transform='scale('+Z+')';d.parentNode.insertBefore(h,d);h.appendChild(d);d.remove=()=>{rm();h.remove()}}
function micOn(){return mic||!!(opts.mic&&opts.mic())}
function loud(){let off=false;try{off=localStorage.getItem('bf_gift_sounds')==='0'}catch(e){}return !!layer&&!off&&!!(opts.canSound&&opts.canSound())}
function canPlay(){return loud()&&!!AC&&AC.state==='running'}
/* ── from here to the end of next(): the approved code ── */
let P=[],D=[],running=false;
function loop(now){if(!cx){running=false;P=[];D=[];return}cx.clearRect(0,0,W,H);cx.globalCompositeOperation='lighter';
 D=D.filter(d=>d(cx,now)!==false);
 P=P.filter(p=>p.l>0);for(const p of P){if(p.seek){p.x+=(p.tx-p.x)*p.seek;p.y+=(p.ty-p.y)*p.seek}else{p.vx*=p.dr||1;p.vy=p.vy*(p.dr||1)+(p.g||0);p.x+=p.vx;p.y+=p.vy}p.l--;
  const f=p.l/p.L,a=Math.max(0,Math.min(1,p.seek?(1-f)*1.4:f))*(p.a||1);const r=p.s;
  const gr=cx.createRadialGradient(p.x,p.y,0,p.x,p.y,r*2.6);gr.addColorStop(0,p.c.replace('A',a));gr.addColorStop(.35,p.c.replace('A',a*.5));gr.addColorStop(1,p.c.replace('A',0));cx.fillStyle=gr;cx.beginPath();cx.arc(p.x,p.y,r*2.6,0,7);cx.fill();
  if(p.core){cx.fillStyle='rgba(255,255,255,'+a+')';cx.beginPath();cx.arc(p.x,p.y,r*.45,0,7);cx.fill()}}
 if(P.length||D.length)requestAnimationFrame(loop);else{running=false;cx.clearRect(0,0,W,H)}}
function go(){if(!running){running=true;requestAnimationFrame(loop)}}
function add(p){p.L=p.l;P.push(p);go()}
function draw(fn){D.push(fn);go()}
const C={cy:'rgba(34,211,238,A)',ice:'rgba(214,246,255,A)',vi:'rgba(124,92,255,A)',li:'rgba(200,184,255,A)',gd:'rgba(242,196,107,A)',pg:'rgba(255,240,184,A)',or:'rgba(247,144,42,A)',rd:'rgba(224,53,43,A)',gr:'rgba(52,211,153,A)',wh:'rgba(255,255,255,A)',bl:'rgba(79,123,255,A)'};
const R=Math.random;
function burst(x,y,n,cols,sp,life,size,g){for(let i=0;i<n;i++){const a=R()*6.283,v=sp*(.3+R());add({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:g||0,dr:.96,l:life*(.6+R()*.6),s:size*(.5+R()),c:cols[i%cols.length],core:R()<.4})}}
function rain(n,cols,life,size){for(let i=0;i<n;i++)setTimeout(()=>add({x:R()*W,y:-10,vx:(R()-.5)*.6,vy:1.5+R()*2.5,g:.02,l:life,s:size*(.5+R()),c:cols[i%cols.length],core:R()<.5}),R()*1400)}
function converge(x,y,n,cols,rad,frames){for(let i=0;i<n;i++){const a=R()*6.283,r=rad*(.5+R()*.7);add({x:x+Math.cos(a)*r,y:y+Math.sin(a)*r,tx:x+(R()-.5)*10,ty:y+(R()-.5)*10,seek:.07+R()*.05,l:frames*(.7+R()*.5),s:1.4+R()*2,c:cols[i%cols.length],core:R()<.5})}}
function el(html,cls,css){const d=document.createElement('div');d.className=cls;d.innerHTML=html;Object.assign(d.style,css||{});layer.appendChild(d);return d}
function dim(ms,col){const d=el('','fxdim');d.style.background=col||'radial-gradient(80% 60% at 50% 40%,rgba(5,7,15,.35),rgba(5,7,15,.82))';d.animate([{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.88},{opacity:0}],{duration:ms,fill:'forwards'});setTimeout(()=>d.remove(),ms)}
function topBanner(who,g,price,ms){const d=el('<span class="av"></span><span><b></b><small>sent '+g+'</small></span><em>'+price+'</em>','fxtop');said(d,who);big(d,'50% 132px');d.animate([{transform:'translate(-50%,-80px)',opacity:0,easing:'cubic-bezier(.2,.8,.2,1)'},{transform:'translate(-50%,0)',opacity:1,offset:.1},{transform:'translate(-50%,0)',opacity:1,offset:.9},{transform:'translate(-50%,-30px)',opacity:0}],{duration:ms,fill:'forwards'});setTimeout(()=>d.remove(),ms)}
/* a gift on screen: wrapper moves, inner svg materializes and dematerializes */
function sprite(svg,size,x,y){const d=el(svg,'fxsp',{width:size+'px',height:size+'px',left:(x-size/2)+'px',top:(y-size/2)+'px'});d.firstChild.style.opacity=0;return d}
function center(d){const r=d.getBoundingClientRect(),p=layer.getBoundingClientRect();return [(r.left-p.left+r.width/2)/K,(r.top-p.top+r.height/2)/K,r.width/K,r.height/K]}
function materialize(d,cols,delay){const [x,y,w]=center(d);converge(x,y,70,cols,w*.9,34);S.mat();
 setTimeout(()=>{d.firstChild.animate([{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'scale(1.08)',offset:.65},{opacity:1,transform:'scale(1)'}],{duration:650,fill:'forwards'});const gl=el('','fxglow');gl.style.left=x+'px';gl.style.top=y+'px';gl.style.width=gl.style.height=(w*.45)+'px';gl.style.background='radial-gradient(circle,'+cols[0].replace('A',.55)+','+cols[0].replace('A',0)+' 70%)';gl.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.4)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.3},{opacity:0,transform:'translate(-50%,-50%) scale(1.2)'}],{duration:450,fill:'forwards'});setTimeout(()=>gl.remove(),450);
  const r=el('','fxring');r.style.left=x+'px';r.style.top=y+'px';r.style.borderColor=cols[0].replace('A',.9);r.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:1},{transform:'translate(-50%,-50%) scale(2.6)',opacity:0}],{duration:700,fill:'forwards'});setTimeout(()=>r.remove(),700)},delay||380)}
function dematerialize(d,cols,up){const [x,y,w,h]=center(d);S.demat();
 d.firstChild.animate([{opacity:1,transform:'scale(1)'},{opacity:.75,transform:'scale(1.06)',offset:.4},{opacity:0,transform:'scale(1.18)'}],{duration:620,fill:'forwards'});const gl=el('','fxglow');gl.style.left=x+'px';gl.style.top=y+'px';gl.style.width=gl.style.height=(w*.4)+'px';gl.style.background='radial-gradient(circle,'+cols[0].replace('A',.5)+','+cols[0].replace('A',0)+' 70%)';gl.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.6)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.3},{opacity:0,transform:'translate(-50%,-50%) scale(1.3)'}],{duration:500,fill:'forwards'});setTimeout(()=>gl.remove(),500);
 for(let i=0;i<110;i++){const px=x+(R()-.5)*w*.8,py=y+(R()-.5)*h*.8,a=Math.atan2(py-y,px-x);add({x:px,y:py,vx:Math.cos(a)*(1+R()*2.5),vy:Math.sin(a)*(1+R()*2.5)-(up||0),g:up?-.02:.03,dr:.97,l:40+R()*40,s:1.2+R()*2.2,c:cols[i%cols.length],core:R()<.4})}
 setTimeout(()=>d.remove(),640)}

/* ---------- sound (Web Audio, made in code, no files) ---------- */
let AC,M,RV;function ac(){if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)();M=AC.createGain();M.gain.value=.8;M.connect(AC.destination);
 const L=AC.sampleRate*2.8,b=AC.createBuffer(2,L,AC.sampleRate);for(let c=0;c<2;c++){const x=b.getChannelData(c);for(let i=0;i<L;i++)x[i]=(R()*2-1)*Math.pow(1-i/L,3)}RV=AC.createConvolver();RV.buffer=b;const g=AC.createGain();g.gain.value=.45;RV.connect(g).connect(M)}
 if(AC.state==='suspended')AC.resume();return AC}
function out(){const c=ac(),g=c.createGain();g.connect(M);g.connect(RV);return g}
function osc(f,t,d,type,v,o,f2){const c=ac(),x=c.createOscillator(),g=c.createGain();x.type=type||'sine';x.frequency.setValueAtTime(f,t);if(f2)x.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.02,d/4));g.gain.exponentialRampToValueAtTime(.0001,t+d);x.connect(g).connect(o);x.start(t);x.stop(t+d+.05)}
function swell(f,t,d,type,v,o,f2){const c=ac(),x=c.createOscillator(),g=c.createGain();x.type=type||'sine';x.frequency.setValueAtTime(f,t);if(f2)x.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+d*.6);g.gain.exponentialRampToValueAtTime(.0001,t+d);x.connect(g).connect(o);x.start(t);x.stop(t+d+.05)}
function noise(t,d,f0,f1,q,v,o,type){const c=ac(),L=Math.max(1,c.sampleRate*d),b=c.createBuffer(1,L,c.sampleRate),x=b.getChannelData(0);for(let i=0;i<L;i++)x[i]=R()*2-1;const s=c.createBufferSource(),fl=c.createBiquadFilter(),g=c.createGain();s.buffer=b;fl.type=type||'bandpass';fl.Q.value=q;fl.frequency.setValueAtTime(f0,t);fl.frequency.exponentialRampToValueAtTime(f1,t+d);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+d*.25);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(fl).connect(g).connect(o);s.start(t)}
const S={
 mat(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();noise(t,.45,600,6000,1.5,.12,o);[1318,1760,2349,3136].forEach((f,i)=>osc(f,t+.25+i*.04,.6,'sine',.05,o))},
 demat(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();noise(t,.5,7000,800,1.2,.1,o);[3136,2349,1760].forEach((f,i)=>osc(f,t+i*.05,.5,'sine',.035,o))},
 spark(n){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();const f=[2093,2349,2637,3136,3520][n%5];osc(f,t,.5,'sine',.12,o);osc(f*2.01,t,.18,'sine',.04,o);osc(f*1.5,t+.03,.3,'triangle',.03,o)},
 blasterStart(d){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();
  /* electric motor: spins up, hums while firing, spins down */
  const m=c.createOscillator(),m2=c.createOscillator(),lp=c.createBiquadFilter(),g=c.createGain();m.type='sawtooth';m2.type='square';
  m.frequency.setValueAtTime(60,t);m.frequency.exponentialRampToValueAtTime(420,t+.7);m.frequency.setValueAtTime(420,t+d-.5);m.frequency.exponentialRampToValueAtTime(70,t+d+.3);
  m2.frequency.setValueAtTime(61.5,t);m2.frequency.exponentialRampToValueAtTime(426,t+.7);m2.frequency.setValueAtTime(426,t+d-.5);m2.frequency.exponentialRampToValueAtTime(71,t+d+.3);
  lp.type='lowpass';lp.frequency.setValueAtTime(300,t);lp.frequency.linearRampToValueAtTime(2200,t+.7);lp.Q.value=4;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.07,t+.5);g.gain.setValueAtTime(.07,t+d-.4);g.gain.exponentialRampToValueAtTime(.0001,t+d+.35);
  m.connect(lp);m2.connect(lp);lp.connect(g).connect(o);m.start(t);m2.start(t);m.stop(t+d+.4);m2.stop(t+d+.4);
  /* paper rustle while the bills stream out */
  const L=c.sampleRate*(d),bf=c.createBuffer(1,L,c.sampleRate),x=bf.getChannelData(0);for(let i=0;i<L;i++)x[i]=(R()*2-1)*(R()<.08?1:.25);
  const s=c.createBufferSource(),hp=c.createBiquadFilter(),rg=c.createGain();s.buffer=bf;hp.type='highpass';hp.frequency.value=3500;rg.gain.setValueAtTime(0,t+.6);rg.gain.linearRampToValueAtTime(.06,t+.9);rg.gain.setValueAtTime(.06,t+d-.3);rg.gain.linearRampToValueAtTime(0,t+d+.2);s.connect(hp).connect(rg).connect(o);s.start(t)},
 blaster(n){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();
  /* each shot: a crisp bill flick (thwip) with a small mechanical clack */
  for(let k=0;k<3;k++){const s=t+k*.045;noise(s,.05,7000,1400,3,.32,o);osc(2600-k*300,s,.04,'square',.02,o,900)}
  noise(t,.02,1200,600,4,.25,o);osc(140,t,.06,'sine',.12,o,80)},
 kaching(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();
  /* cash register: lever clunk, drawer slide, bell, coins */
  osc(110,t,.08,'square',.06,o,60);noise(t,.07,1500,500,2,.3,o);noise(t+.08,.35,900,2600,1.2,.12,o);noise(t+.42,.05,2000,700,3,.3,o);
  [[2637,.45],[3520,.47],[5274,.49]].forEach(([f,d])=>{osc(f,t+d,1.6,'triangle',.1,o);osc(f*2.01,t+d,.6,'sine',.03,o)});
  for(let k=0;k<12;k++)osc(3500+R()*3500,t+.5+R()*.6,.09,'sine',.035,o)},
 opal(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();[1046,1318,1568,2093,2637,3136].forEach((f,i)=>{osc(f,t+i*.07,1.4,'sine',.07,o);osc(f*2.76,t+i*.07,.4,'sine',.02,o)})},
 orbit(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();swell(55,t,2.6,'sine',.35,o,82);swell(220,t,2.4,'sawtooth',.03,o,330);noise(t,2.2,200,1800,.7,.14,o);[659,880,1175].forEach((f,i)=>osc(f,t+.9+i*.12,1.6,'triangle',.05,o))},
 crown(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();[[392,0],[523,.12],[659,.24],[784,.36]].forEach(([f,d])=>{osc(f,t+.5+d,.9,'sawtooth',.05,o);osc(f*2,t+.5+d,.5,'square',.012,o)});[523,659,784,1046].forEach(f=>osc(f,t+1,1.8,'sawtooth',.035,o));for(let i=0;i<14;i++)osc(2600+R()*2400,t+1+R()*1.4,.25,'sine',.025,o)},
 pyramid(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();swell(41,t,4.5,'sine',.4,o,55);[110,164.8,220].forEach(f=>{swell(f,t+.3,4,'sawtooth',.025,o);swell(f*1.005,t+.3,4,'sawtooth',.02,o)});noise(t,2,80,900,.8,.18,o,'lowpass');[880,1318].forEach((f,i)=>osc(f,t+1.8+i*.3,2.4,'sine',.07,o));osc(60,t+1.8,.8,'sine',.4,o,40)},
 phoenix(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();noise(t,5,120,500,.6,.3,o,'lowpass');for(let i=0;i<40;i++)noise(t+R()*5,.04,3000,1800,3,.12,o);
  [[t+1.3,1400,2600],[t+1.55,2200,1300],[t+3.6,1500,2900]].forEach(([s,a,b])=>{const x=c.createOscillator(),m=c.createOscillator(),mg=c.createGain(),g=c.createGain();x.type='sawtooth';x.frequency.setValueAtTime(a,s);x.frequency.exponentialRampToValueAtTime(b,s+.45);m.frequency.value=38;mg.gain.value=90;m.connect(mg).connect(x.frequency);const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=2400;bp.Q.value=2;g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(.09,s+.05);g.gain.exponentialRampToValueAtTime(.0001,s+.55);x.connect(bp).connect(g).connect(o);x.start(s);m.start(s);x.stop(s+.6);m.stop(s+.6)});
  osc(70,t+1.2,1,'sine',.35,o,40)},
 blacksun(){if(!canPlay())return;const c=ac(),t=c.currentTime,o=out();swell(32,t,3,'sine',.45,o,40);[65.4,98,130.8,196].forEach(f=>{swell(f,t,2.8,'sawtooth',.03,o);swell(f*1.007,t,2.8,'sawtooth',.025,o)});noise(t+.4,2.4,300,9000,.6,.18,o,'highpass');
  osc(50,t+2.75,1.6,'sine',.6,o,28);noise(t+2.75,1.2,4000,600,.7,.3,o);[523,659,784,1046,1318].forEach((f,i)=>osc(f,t+2.8+i*.02,3.2,'triangle',.05,o));for(let i=0;i<24;i++)osc(2400+R()*3000,t+3.2+R()*2.6,.3,'sine',.02,o)}
};
/* ---------- phones: unlock sound on the first touch ----------
   iPhones keep web sound off until a tap starts it, and the silent switch mutes it.
   A tap now starts the sound engine, plays a silent clip to put the phone in "media" mode
   (so the silent switch does not mute gift sounds), and asks Safari for playback audio. */
let unlocked=false,sil=null;const SIL='data:audio/wav;base64,UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAPAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
function unlock(){if(!layer)return;try{if(navigator.audioSession&&!micOn())navigator.audioSession.type='playback'}catch(e){}
 try{const c=ac();if(c.state!=='running')c.resume();const b=c.createBuffer(1,1,22050),s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(0)}catch(e){}
 if(!unlocked){unlocked=true;try{if(!sil){sil=new Audio(SIL);sil.loop=true;sil.setAttribute('playsinline','');sil.volume=0.01;}const p=sil.play();if(p&&p.catch)p.catch(()=>{unlocked=false})}catch(e){unlocked=false}}}
['pointerdown','touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,unlock,{capture:true,passive:true}));
/* ---------- small gifts: lane banners with combo count ---------- */
const lanes=[null,null];
function laneBanner(who,i,G,ic,qty,key){let L=lanes.findIndex(l=>l&&l.who===who&&l.i===i);if(L<0)L=lanes.findIndex(l=>!l);if(L<0)L=0;
 let o=lanes[L];if(!o||o.who!==who||o.i!==i){if(o){o.d.remove();clearTimeout(o.t)}
  const d=el('<span class="av"></span><span class="tx"><b></b><small>sent '+G[i][1]+'</small></span><span class="gic">'+ic(i)+'</span><em class="cnt"></em>','fxlane');said(d,who);d.style.top=(L?318:372)+'px';big(d,(RT?'100%':'0')+' 395px');
  d.animate([{transform:RT?'translateX(110%)':'translateX(-110%)'},{transform:'none'}],{duration:350,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});o=lanes[L]={who,i,d,n:0};
  const g=d.querySelector('.gic');g.style.opacity=0;setTimeout(()=>{const r=g.getBoundingClientRect(),p=layer.getBoundingClientRect();converge((r.left-p.left+r.width/2)/K,(r.top-p.top+r.height/2)/K,26,[C.gd,C.pg,C.cy],40,22);setTimeout(()=>g.animate([{opacity:0,transform:'scale(.4)'},{opacity:1,transform:'scale(1)'}],{duration:380,fill:'forwards'}),260)},200)}
 let k=0;const step=()=>{o.n++;const c=o.d.querySelector('.cnt');c.textContent='x'+o.n;c.animate([{transform:'scale(2.3)',opacity:.2},{transform:'scale(.9)',opacity:1,offset:.6},{transform:'scale(1)'}],{duration:260});
  const r=o.d.querySelector('.gic').getBoundingClientRect(),pr=layer.getBoundingClientRect();burst((r.left-pr.left+r.width/2)/K,(r.top-pr.top+r.height/2)/K,12,[C.gd,C.pg,C.cy],2.4,34,2.2);
  if(key==='spark')S.spark(o.n);if(++k<qty)setTimeout(step,qty>10?90:200)};setTimeout(step,620);
 clearTimeout(o.t);o.t=setTimeout(()=>{const g=o.d.querySelector('.gic'),r=g.getBoundingClientRect(),pr=layer.getBoundingClientRect();burst((r.left-pr.left+r.width/2)/K,(r.top-pr.top+r.height/2)/K,30,[C.gd,C.pg,C.cy,C.wh],2.6,40,1.8);
  o.d.animate([{opacity:1},{opacity:0,transform:RT?'translateX(30px)':'translateX(-30px)'}],{duration:350,fill:'forwards'});setTimeout(()=>o.d.remove(),350);lanes[L]=null},3000+qty*200)}

/* ---------- flying bills: real paper flutter in 3D ---------- */
let B=[],bRun=false;
function bill(x,y,vx,vy){const e=document.createElement('img');e.src=GX.bill;e.className='fxbill';layer.appendChild(e);
 B.push({e,x,y,vx,vy,rz:R()*360,rx:R()*360,ry:R()*360,vrz:(R()-.5)*14,vrx:6+R()*10,vry:(R()-.5)*12,l:260+R()*80});if(!bRun){bRun=true;requestAnimationFrame(bLoop)}}
function bLoop(){B=B.filter(b=>{b.vx*=.975;b.vy=b.vy*.975+.12;if(b.vy>1.9){b.vy=1.9;b.vx+=Math.sin(b.l*.1)*.3}if(b.x>W-40)b.vx-=.4;b.x+=b.vx;b.y+=b.vy;b.rz+=b.vrz;b.rx+=b.vrx;b.ry+=b.vry;b.vrz*=.99;b.l--;
  const a=Math.min(1,b.l/30);b.e.style.opacity=a;b.e.style.transform='translate('+b.x+'px,'+b.y+'px) rotateZ('+b.rz+'deg) rotateX('+b.rx+'deg) rotateY('+b.ry+'deg)';
  if(b.l<=0||b.y>H+40){b.e.remove();return false}return true});if(B.length)requestAnimationFrame(bLoop);else bRun=false}
/* ---------- each gift ---------- */
const FX={
 blaster(who,i,G,ic,q){const shots=Math.min(12+(q-1)*4,40),T=1000+shots*230+1500;
  dim(T,'radial-gradient(80% 60% at 50% 45%,rgba(5,15,8,.25),rgba(5,7,15,.78))');topBanner(who,G[i][1]+(q>1?' x'+q:''),'$'+G[i][2]*q,T);
  const s=el('<div class="gx"><img src="'+GX.gun+'" alt=""><i class="shine sh-gun"></i></div>','fxsp',{width:'240px',height:'152px',left:X+'px',top:'470px'});s.firstChild.style.opacity=0;s.style.transform='rotate(-16deg)';
  materialize(s,[C.gd,C.cy,C.pg],300);
  setTimeout(()=>S.blasterStart(shots*.23+.6),500);
  for(let k=0;k<shots;k++)setTimeout(()=>{S.blaster(k);
   s.animate([{transform:'rotate(-16deg) translate(0,0)'},{transform:'rotate(-20deg) translate(-12px,3px)'},{transform:'rotate(-16deg) translate(0,0)'}],{duration:180});
   const mx=218+X,my=516;const f=el('','fxmuz');f.style.left=mx+'px';f.style.top=my+'px';f.animate([{opacity:1,transform:'translate(-50%,-50%) scale(.4)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.6)'}],{duration:220,fill:'forwards'});setTimeout(()=>f.remove(),230);
   for(let n=0;n<8;n++){const ang=-.95+(R()-.5)*1,sp=7+R()*6;bill(mx-33,my-16,Math.cos(ang)*sp,Math.sin(ang)*sp-2)}
   burst(mx,my,10,[C.gd,C.pg,C.wh],2.6,22,1.6)},1000+k*230);
  setTimeout(()=>{S.kaching();rain(70,[C.gd,C.pg],150,1.8);for(let n=0;n<24;n++)setTimeout(()=>bill(R()*(W-60),-50,(R()-.5)*1.5,1+R()),n*60)},1000+shots*230+150);
  setTimeout(()=>dematerialize(s,[C.gd,C.cy,C.pg,C.wh]),1000+shots*230+600)},
 spark(who,i,G,ic,q){laneBanner(who,i,G,ic,q,'spark');
  const s=sprite(ic(i),300,195+X,250);materialize(s,[C.cy,C.ice,C.wh],420);
  s.animate([{transform:'rotate(0) scale(1)'},{transform:'rotate(10deg) scale(1.06)'}],{duration:900,delay:1000,iterations:Math.max(2,Math.ceil(q*.4)),direction:'alternate',easing:'ease-in-out'});
  for(let k=0;k<Math.min(q,10);k++)setTimeout(()=>{s.animate([{transform:'scale(1)'},{transform:'scale(1.18)'},{transform:'scale(1)'}],{duration:220,composite:'add'});burst(195+X,250,26,[C.cy,C.ice,C.wh],3.2,40,2)},620+k*200);
  setTimeout(()=>dematerialize(s,[C.cy,C.ice,C.wh]),1500+Math.min(q,10)*200+900)},
 opal(who,i,G,ic,q){laneBanner(who,i,G,ic,q);S.opal();const s=sprite(ic(i),210,195+X,250);materialize(s,[C.cy,C.gr,C.vi,C.or]);
  s.animate([{transform:'rotate(-6deg)'},{transform:'rotate(6deg)'},{transform:'rotate(0)'}],{duration:2400,delay:400});
  setTimeout(()=>{const sw=el('','fxsweep opal');sw.animate([{transform:'translateX(-120%) skewX(-20deg)'},{transform:'translateX(260%) skewX(-20deg)'}],{duration:1300,fill:'forwards',easing:'ease-in-out'});setTimeout(()=>sw.remove(),1300);burst(195+X,250,50,[C.cy,C.gr,C.vi,C.or],3.6,55,2.4)},1100);
  setTimeout(()=>dematerialize(s,[C.cy,C.gr,C.vi,C.or,C.wh],.6),2900)},
 orbit(who,i,G,ic,q){laneBanner(who,i,G,ic,q);S.orbit();dim(4200,'radial-gradient(70% 50% at 50% 35%,rgba(10,12,40,.3),rgba(5,7,15,.72))');
  for(let k=0;k<50;k++)add({x:R()*W,y:R()*H*.75,vx:0,vy:0,l:220+R()*40,s:.7+R()*1.3,c:C.wh,a:.85});
  const s=sprite(ic(i),320,195+X,270);materialize(s,[C.cy,C.li,C.ice,C.bl]);
  s.animate([{transform:'translate(0,0) scale(1)'},{transform:'translate(0,-10px) scale(1.04)',offset:.5},{transform:'translate(0,0) scale(1)'}],{duration:2600,delay:900});
  setTimeout(()=>{for(let k=0;k<2;k++){const r=el('','fxring');r.style.left=(195+X)+'px';r.style.top='270px';r.style.borderColor='rgba(34,211,238,.85)';r.animate([{transform:'translate(-50%,-50%) scale(.6) scaleY(.35)',opacity:1},{transform:'translate(-50%,-50%) scale(4) scaleY(.35)',opacity:0}],{duration:1300,delay:k*380,fill:'forwards'});setTimeout(()=>r.remove(),1300+k*380)}},1200);
  setTimeout(()=>dematerialize(s,[C.cy,C.li,C.ice,C.bl,C.wh]),3500)},
 crown(who,i,G,ic,q){S.crown();dim(4600);topBanner(who,G[i][1]+(q>1?' x'+q:''),'$'+G[i][2]*q,4600);
  const s=sprite(ic(i),230,195+X,120);materialize(s,[C.gd,C.pg,C.wh],300);
  s.animate([{transform:'translateY(0)',easing:'cubic-bezier(.3,.8,.3,1)'},{transform:'translateY(0)',offset:.25},{transform:'translateY(110px) rotate(2deg)',offset:.5},{transform:'translateY(104px)',offset:.6},{transform:'translateY(106px)'}],{duration:3600,fill:'forwards'});
  setTimeout(()=>{burst(195+X,230,80,[C.gd,C.pg,C.wh],4.2,60,2.6,.04);rain(80,[C.gd,C.pg],150,2);const sh=el('','fxsweep gold');sh.animate([{transform:'translateX(-120%) skewX(-20deg)'},{transform:'translateX(260%) skewX(-20deg)'}],{duration:1100,fill:'forwards'});setTimeout(()=>sh.remove(),1100)},1900);
  setTimeout(()=>dematerialize(s,[C.gd,C.pg,C.wh],1.2),3900)},
 pyramid(who,i,G,ic,q){S.pyramid();dim(6000);topBanner(who,G[i][1]+(q>1?' x'+q:''),'$'+G[i][2]*q,6000);
  for(let k=0;k<120;k++)setTimeout(()=>add({x:60+X+R()*270,y:H-60+R()*40,tx:195+X+(R()-.5)*200,ty:330+R()*140,seek:.05,l:40,s:1.5+R()*1.5,c:[C.gd,C.pg][k%2]}),R()*700);
  const s=sprite(ic(i),330,195+X,330);materialize(s,[C.gd,C.pg,C.wh],650);
  s.animate([{transform:'translateY(40px)',easing:'cubic-bezier(.2,.8,.2,1)'},{transform:'translateY(0)',offset:.25},{transform:'translateY(-6px)'}],{duration:4600,fill:'forwards'});
  setTimeout(()=>{const bm=el('','fxbeam');bm.animate([{opacity:0,transform:'translateX(-50%) scaleY(0)'},{opacity:1,transform:'translateX(-50%) scaleY(1)',offset:.15},{opacity:.9,offset:.85},{opacity:0}],{duration:3300,fill:'forwards'});setTimeout(()=>bm.remove(),3300);
   burst(195+X,282,70,[C.pg,C.gd,C.wh],5,70,2.6);for(let k=0;k<5;k++){const r=el('','fxring');r.style.left=(195+X)+'px';r.style.top='330px';r.style.borderColor='rgba(242,196,107,.75)';r.animate([{transform:'translate(-50%,-50%) scale(.2)',opacity:1},{transform:'translate(-50%,-50%) scale(4.4)',opacity:0}],{duration:1600,delay:k*380,fill:'forwards'});setTimeout(()=>r.remove(),1600+k*380)}},1800);
  setTimeout(()=>dematerialize(s,[C.gd,C.pg,C.wh],-.6),5100)},
 phoenix(who,i,G,ic,q){S.phoenix();dim(6600,'radial-gradient(80% 60% at 50% 70%,rgba(70,12,5,.45),rgba(5,4,8,.88))');topBanner(who,G[i][1]+(q>1?' x'+q:''),'$'+G[i][2]*q,6600);
  const fl=el('','fxflame');fl.animate([{transform:'translateY(100%)',opacity:0},{transform:'translateY(0)',opacity:1,offset:.14},{transform:'translateY(0)',opacity:1,offset:.7},{transform:'translateY(100%)',opacity:0}],{duration:6600,fill:'forwards'});setTimeout(()=>fl.remove(),6600);
  /* rebirth: a column of fire, embers gather, the phoenix forms inside it */
  const col=setInterval(()=>{for(let k=0;k<7;k++)add({x:195+X+(R()-.5)*90,y:H-40,vx:(R()-.5)*.8,vy:-4-R()*5,g:.02,dr:.99,l:70+R()*30,s:3+R()*4,c:[C.or,C.rd,C.gd,C.pg][k%4],core:k%3===0})},40);setTimeout(()=>clearInterval(col),1500);
  const s=sprite(ic(i),360,195+X,320);materialize(s,[C.or,C.gd,C.pg,C.rd],1100);
  s.animate([{transform:'translateY(30px) scale(.9)'},{transform:'translateY(0) scale(1)',offset:.3},{transform:'translateY(-14px) scale(1.04)',offset:.6},{transform:'translateY(-4px) scale(1)',offset:.8},{transform:'translateY(-160px) scale(.85)'}],{duration:5000,delay:1100,fill:'forwards'});
  const tr=setInterval(()=>{const [x,y,w,h]=center(s);for(let k=0;k<8;k++){const sx=x+(R()-.5)*w*.85,sy=y-h*.1+(R()-.5)*h*.35;add({x:sx,y:sy,vx:(R()-.5)*1.4,vy:-.5-R()*1.8,g:-.02,dr:.97,l:34+R()*24,s:2.5+R()*3.5,c:[C.or,C.rd,C.gd,C.pg][k%4],core:k%4===0})}for(let k=0;k<3;k++)add({x:x+(R()-.5)*30,y:y+h*.3,vx:(R()-.5)*1.5,vy:2+R()*2,g:.04,l:50,s:2,c:[C.or,C.gd][k%2]})},45);
  setTimeout(()=>{burst(195+X,320,90,[C.or,C.gd,C.pg,C.rd],6,70,3);const r=el('','fxring');r.style.left=(195+X)+'px';r.style.top='320px';r.style.borderColor='rgba(247,144,42,.9)';r.animate([{transform:'translate(-50%,-50%) scale(.2)',opacity:1},{transform:'translate(-50%,-50%) scale(5)',opacity:0}],{duration:1300,fill:'forwards'});setTimeout(()=>r.remove(),1300)},1700);
  setTimeout(()=>{clearInterval(tr);dematerialize(s,[C.or,C.rd,C.gd,C.pg,C.wh],1.6);rain(60,[C.or,C.gd],150,2)},5800)},
 blacksun(who,i,G,ic,q){S.blacksun();dim(8000,'radial-gradient(70% 50% at 50% 38%,rgba(10,8,4,.6),rgba(0,0,0,.95))');topBanner(who,G[i][1]+(q>1?' x'+q:''),'$'+G[i][2]*q,8000);
  for(let k=0;k<110;k++)add({x:R()*W,y:R()*H,vx:0,vy:0,l:440,s:.7+R()*1.3,c:C.wh,a:.75});
  const s=sprite(ic(i),360,195+X,310);materialize(s,[C.gd,C.pg,C.wh,C.or],500);
  s.animate([{transform:'scale(.5)',easing:'cubic-bezier(.2,.8,.2,1)'},{transform:'scale(1)',offset:.3},{transform:'scale(1.04)',offset:.85},{transform:'scale(1.08)'}],{duration:6600,delay:500,fill:'forwards'});
  setTimeout(()=>{const fl=el('','fxflash');fl.animate([{opacity:0},{opacity:.95,offset:.15},{opacity:0}],{duration:1000,fill:'forwards'});setTimeout(()=>fl.remove(),1000);
   burst(195+X,310,170,[C.gd,C.pg,C.wh,C.or],7,90,2.6);for(let k=0;k<3;k++){const r=el('','fxring');r.style.left=(195+X)+'px';r.style.top='310px';r.style.borderColor='rgba(252,231,166,.9)';r.style.borderWidth='3px';r.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:1},{transform:'translate(-50%,-50%) scale(6)',opacity:0}],{duration:1800,delay:k*260,fill:'forwards'});setTimeout(()=>r.remove(),1800+k*260)}},2750);
  setTimeout(()=>rain(130,[C.gd,C.pg],170,1.8),3300);
  const tx=el('<b></b><span>summoned the</span><i translate="no">BLACK SUN</i>','fxtitle');said(tx,who);big(tx,'50% 478px');tx.animate([{opacity:0,transform:'translateY(14px)'},{opacity:0,offset:.38},{opacity:1,transform:'none',offset:.48},{opacity:1,offset:.88},{opacity:0}],{duration:8000,fill:'forwards'});setTimeout(()=>tx.remove(),8000);
  setTimeout(()=>dematerialize(s,[C.gd,C.pg,C.wh,C.or],0),7100)}
};
let queue=[],busy=false;
const BIG={crown:4700,pyramid:6100,phoenix:6700,blacksun:8100,blaster:6000};
function giftFX(who,i,G,ic,qty){const key=G[i][0];qty=qty||1;try{ac()}catch(e){}
 if(BIG[key]){queue.push([who,i,G,ic,qty]);if(!busy)next()}else FX[key](who,i,G,ic,qty)};
function next(){const q=queue.shift();if(!q){busy=false;return}busy=true;const key=q[2][q[1]][0];FX[key](...q);const d=key==='blaster'?1000+Math.min(12+(q[4]-1)*4,40)*230+1600:BIG[key];setTimeout(next,d)}
/* ── the approved code ends here ── */
function size(){
  if(!box)return;const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;
  K=Math.min(w/390,h/844);W=w/K;H=h/K;X=(W-390)/2;Z=Math.max(1,.85/K);
  const k=Math.min(2*K,1600/W);layer.style.width=W+'px';layer.style.height=H+'px';layer.style.transform='scale('+K+')';
  cv.width=Math.round(W*k);cv.height=Math.round(H*k);cx.setTransform(k,0,0,k,0,0);
}
function vol(){if(M)M.gain.value=loud()?.8:0}
function mount(o){
  if(!o||!o.root)return;opts=o;RT=document.documentElement.dir==='rtl';
  if(box&&box.parentNode===o.root){box.classList.toggle('is-rtl',RT);return}
  unmount();opts=o;box=document.createElement('div');box.className='bfgx'+(RT?' is-rtl':'');box.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden';box.setAttribute('aria-hidden','true');
  layer=document.createElement('div');layer.className='fx';cv=document.createElement('canvas');cv.className='fxc';layer.appendChild(cv);cx=cv.getContext('2d');box.appendChild(layer);o.root.appendChild(box);
  size();if(window.ResizeObserver){ro=new ResizeObserver(size);ro.observe(box)}
  o.root.addEventListener('volumechange',vol,true);
  if(navigator.userActivation&&navigator.userActivation.hasBeenActive)unlock();
}
function unmount(){
  timers.forEach(t=>{window.clearTimeout(t);window.clearInterval(t)});timers.clear();
  P=[];D=[];B=[];queue=[];calmQ=[];busy=false;calmBusy=false;lanes[0]=lanes[1]=null;
  if(ro){ro.disconnect();ro=null}if(opts.root)opts.root.removeEventListener('volumechange',vol,true);
  if(box)box.remove();box=layer=cv=cx=null;
  if(sil){sil.pause();unlocked=false}if(M)M.gain.value=0;if(AC&&AC.state==='running')AC.suspend().catch(()=>{});
  try{if(navigator.audioSession&&navigator.audioSession.type==='playback')navigator.audioSession.type='auto'}catch(e){}
}
/* Reduced motion: the gift's picture and who sent it, still, for a short while; no particles, no movement. One at a time. */
let calmQ=[],calmBusy=false;
function calm(){
  const a=calmQ.shift();if(!a||!layer){calmBusy=false;return}calmBusy=true;const [who,i,G,ic,q]=a,key=G[i][0],fade=d=>{d.animate([{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.9},{opacity:0}],{duration:2600,fill:'forwards'});setTimeout(()=>d.remove(),2600)};
  const t=el('<span class="av"></span><span><b></b><small>sent '+G[i][1]+(q>1?' x'+q:'')+'</small></span><em>$'+G[i][2]*q+'</em>','fxtop',{transform:'translate(-50%,0)'});said(t,who);big(t,'50% 132px');fade(t);fade(el(ic(i),'fxcalm'));
  if(key==='blaster')S.kaching();else S[key](1);setTimeout(calm,2800);
}
function show(i,d,o){
    mount(o);if(!layer||document.hidden)return;vol();
    const q=[1,5,10].indexOf(d.qty)===-1?1:d.qty,who=String(d.name||'A member').slice(0,60),G=GIFTS.map(g=>[g[0],g[1],0,g[2]]);
    G[i][2]=(Number(String(d.amount||'').replace(/[^\d.]/g,''))||0)/q;
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){calmQ.push([who,i,G,markup,q]);if(!calmBusy)calm()}else giftFX(who,i,G,markup,q);
}
window.BFLiveGifts={
  pic:pic,name:giftName,open:open,close:close,isOpen:()=>!!sheet,css:css,
  ready(o){css();pictures();mount(o)},
  play(d,o){
    const i=at(d&&d.gift);if(i<0||!o||!o.root)return false;css(()=>{if(o.root.isConnected)show(i,d,o)});return true;
  },
  mic(on){mic=!!on;try{if(mic&&navigator.audioSession&&navigator.audioSession.type==='playback')navigator.audioSession.type='auto'}catch(e){}},
  stop(){close();unmount();mic=false},
  _state:()=>({mounted:!!box,big:busy||calmBusy,waiting:queue.length+calmQ.length,left:layer?layer.querySelectorAll('.fx > :not(canvas)').length:0,particles:P.length,bills:B.length,sound:AC?AC.state:null,gain:M?M.gain.value:null,scale:K})
};
})();
})();
