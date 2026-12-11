/* ============================================================
   NIDAAN - animated healthcare background + hero monitor strip
   Exposes window.NIDAAN_BG.ecgShape(u)
   ============================================================ */
(function(){
'use strict';

var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var clamp = function(v,a,b){ return Math.min(b, Math.max(a, v)); };
function cssv(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

/* ============================================================
   1. animated healthcare background
   ============================================================ */
var bg = document.getElementById('bgCanvas');
var bx = bg.getContext('2d');
var W = 0, H = 0, DPR = 1;
var parts = [], ripples = [], boost = 0, tStart = performance.now();
var COL = { trace:'#3fb8a4', particle:'rgba(232,220,200,.3)', mesh:'rgba(63,184,164,.2)', ripple:'rgba(63,184,164,.55)' };

function readColors(){
  COL.trace    = cssv('--trace')    || COL.trace;
  COL.particle = cssv('--particle') || COL.particle;
  COL.mesh     = cssv('--mesh')     || COL.mesh;
  COL.ripple   = cssv('--ripple')   || COL.ripple;
}

function buildParts(){
  var n = window.innerWidth < 640 ? 22 : (window.innerWidth < 1100 ? 34 : 46);
  parts = [];
  for (var i=0;i<n;i++){
    parts.push({
      x: Math.random()*W,
      y: Math.random()*H,
      vx: (Math.random()-.5)*0.20,
      vy: (Math.random()-.5)*0.20,
      r: Math.random()*1.8 + 0.7,
      ph: Math.random()*Math.PI*2
    });
  }
}

function resize(){
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  bg.width = Math.round(W*DPR); bg.height = Math.round(H*DPR);
  bx.setTransform(DPR,0,0,DPR,0,0);
  buildParts();
  readColors();
  if (RM) drawFrame(0);
}
window.addEventListener('resize', resize);

/* ECG-ish waveform, u in 0..1 across one beat */
function ecgShape(u){
  var g = function(c,w){ var d=(u-c)/w; return Math.exp(-d*d/2); };
  return 0.10*g(0.14,0.030) + 1.00*g(0.270,0.019) - 0.16*g(0.243,0.011)
       - 0.32*g(0.302,0.013) + 0.20*g(0.470,0.042) + 0.06*g(0.600,0.070);
}

function drawFrame(now){
  var t = (now - tStart) / 1000;
  bx.clearRect(0,0,W,H);

  /* --- drifting particles + mesh --- */
  var i, p, q, dx, dy, dist;
  for (i=0;i<parts.length;i++){
    p = parts[i];
    p.x += p.vx * (1 + boost*0.35);
    p.y += p.vy * (1 + boost*0.35);
    if (p.x < -20) p.x = W+20; if (p.x > W+20) p.x = -20;
    if (p.y < -20) p.y = H+20; if (p.y > H+20) p.y = -20;
  }
  bx.lineWidth = 1;
  for (i=0;i<parts.length;i++){
    for (var j=i+1;j<parts.length;j++){
      p = parts[i]; q = parts[j];
      dx = p.x-q.x; dy = p.y-q.y; dist = dx*dx + dy*dy;
      if (dist < 15000){
        bx.globalAlpha = (1 - dist/15000) * 0.34;
        bx.strokeStyle = COL.mesh;
        bx.beginPath(); bx.moveTo(p.x,p.y); bx.lineTo(q.x,q.y); bx.stroke();
      }
    }
  }
  bx.globalAlpha = 1;
  for (i=0;i<parts.length;i++){
    p = parts[i];
    var pr = p.r * (1 + 0.22*Math.sin(t*1.1 + p.ph) + boost*0.12);
    bx.fillStyle = COL.particle;
    bx.beginPath(); bx.arc(p.x, p.y, pr, 0, Math.PI*2); bx.fill();
  }

  /* --- ECG trace across the lower third --- */
  var baseY = H * 0.80;
  var beatPx = Math.max(180, W / 2.4);
  var amp = H * 0.055 * (1 + boost * 0.45);
  var scroll = t * 0.42;

  bx.beginPath();
  for (var x=0; x<=W; x+=3){
    var u = ((x/beatPx) - scroll) % 1;
    if (u < 0) u += 1;
    var y = baseY - ecgShape(u) * amp;
    if (x===0) bx.moveTo(x,y); else bx.lineTo(x,y);
  }
  bx.lineJoin = 'round'; bx.lineCap = 'round';
  bx.strokeStyle = COL.trace; bx.globalAlpha = 0.10; bx.lineWidth = 7; bx.stroke();
  bx.globalAlpha = 0.20; bx.lineWidth = 3; bx.stroke();
  bx.globalAlpha = 0.55; bx.lineWidth = 1.3; bx.stroke();
  bx.globalAlpha = 1;

  /* --- tap ripples --- */
  for (i=ripples.length-1;i>=0;i--){
    var r = ripples[i];
    r.rad += (r.max - r.rad) * 0.055 + 0.8;
    r.a *= 0.972;
    if (r.a < 0.012 || r.rad > r.max){ ripples.splice(i,1); continue; }
    bx.globalAlpha = r.a;
    bx.strokeStyle = COL.ripple;
    bx.lineWidth = 1.6;
    bx.beginPath(); bx.arc(r.x, r.y, r.rad, 0, Math.PI*2); bx.stroke();
    bx.globalAlpha = r.a * 0.5;
    bx.beginPath(); bx.arc(r.x, r.y, r.rad*0.62, 0, Math.PI*2); bx.stroke();
  }
  bx.globalAlpha = 1;

  boost *= 0.965;
  if (boost < 0.01) boost = 0;

  if (!RM) requestAnimationFrame(drawFrame);
}

function addRipple(x,y){
  var maxR = Math.max(W,H) * 0.30;
  ripples.push({ x:x, y:y, rad:8, max:maxR, a:0.62 });
  if (ripples.length > 6) ripples.shift();
  boost = Math.min(boost + 1.1, 3);
}
window.addEventListener('pointerdown', function(e){
  addRipple(e.clientX, e.clientY);
  if (RM) drawFrame(performance.now());
}, { passive:true });

resize();
if (RM) drawFrame(performance.now()); else requestAnimationFrame(drawFrame);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', readColors);

/* ============================================================
   2. hero monitor strip
   ============================================================ */
var ecgLine = document.getElementById('ecgLine');
var monClock = document.getElementById('monClock');
var heroHr = document.getElementById('hHr');
var heroSpo2 = document.getElementById('hSpo2');
var heroTemp = document.getElementById('hTemp');
var monT = 0;

function drawHeroEcg(){
  var pts = [], N = 150, w = 420, h = 92, mid = 46, amp = 30;
  for (var i=0;i<=N;i++){
    var u = ((i/N)*2.6 - monT) % 1;
    if (u < 0) u += 1;
    pts.push((i/N*w).toFixed(1) + ',' + (mid - ecgShape(u)*amp).toFixed(1));
  }
  ecgLine.setAttribute('points', pts.join(' '));
  monT += 0.045;
}
setInterval(function(){
  drawHeroEcg();
  monClock.textContent = new Date().toLocaleTimeString('en-IN', { hour12:false });
}, 90);
drawHeroEcg();
monClock.textContent = new Date().toLocaleTimeString('en-IN', { hour12:false });

/* hero numbers drift a little so it feels live */
setInterval(function(){
  heroHr.innerHTML = (74 + Math.round(Math.random()*9)) + '<span>bpm</span>';
  heroSpo2.innerHTML = (97 + Math.round(Math.random()*2)) + '<span>%</span>';
  heroTemp.innerHTML = (36.4 + Math.random()*0.7).toFixed(1) + '<span>&deg;C</span>';
}, 2600);

window.NIDAAN_BG = { ecgShape: ecgShape };
})();
