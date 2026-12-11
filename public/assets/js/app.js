/* ============================================================
   NIDAAN - application (scanner, assistant, vitals, devices)
   Depends on: data.js (window.NIDAAN_DATA)
   ============================================================ */
(function(){
'use strict';

var DATA = window.NIDAAN_DATA;
var CONDS = DATA.CONDS, SYMPTOMS = DATA.SYMPTOMS, KB = DATA.KB;

var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var clamp = function(v,a,b){ return Math.min(b, Math.max(a, v)); };
var band  = function(v,lo,hi){ return clamp((v-lo)/((hi-lo)||1e-6), 0, 1); };
var pct   = function(v){ return Math.round(v*100)+'%'; };

/* ---------- language ---------- */
var I18N = window.I18N || { ui:{ en:{} }, langs:[], conds:{}, kb:{} };
var LANG = 'en';
try { LANG = localStorage.getItem('nidaan.lang') || 'en'; } catch(e){ LANG = 'en'; }
if (!I18N.ui[LANG]) LANG = 'en';

function T(key){
  var t = I18N.ui[LANG] ? I18N.ui[LANG][key] : null;
  if (t == null) t = I18N.ui.en ? I18N.ui.en[key] : null;
  return t == null ? key : t;
}
function TC(id, field){
  var row = I18N.conds[LANG] && I18N.conds[LANG][id];
  if (row && row[field]) return row[field];
  for (var i=0;i<CONDS.length;i++){ if (CONDS[i].id === id) return CONDS[i][field]; }
  return '';
}
function TK(idx, field){
  var row = I18N.kb[LANG] && I18N.kb[LANG][String(idx)];
  return row && row[field] ? row[field] : null;
}

/* local words -> English keywords, so a Hindi/Tamil query still hits the KB */
var ALIAS = {
  hi:{ 'बुखार':'fever','खांसी':'cough','खाँसी':'cough','सिरदर्द':'headache','सीना':'chest','सीने':'chest',
       'साँस':'breath','पेट':'stomach','दस्त':'diarrhoea','उल्टी':'vomit','पेशाब':'urine','जलन':'burning',
       'शुगर':'diabetes','मधुमेह':'diabetes','बीपी':'bp','रक्तचाप':'bp','थायरॉइड':'thyroid','डेंगू':'dengue',
       'मलेरिया':'malaria','पीरियड':'period','गर्भ':'pregnancy','चिंता':'anxiety','तनाव':'stress',
       'टीका':'vaccine','त्वचा':'skin','दाने':'rash','दवा':'medicine','आपात':'emergency' },
  mr:{ 'ताप':'fever','खोकला':'cough','डोकेदुखी':'headache','छाती':'chest','दम':'breath','पोट':'stomach',
       'जुलाब':'diarrhoea','उलटी':'vomit','लघवी':'urine','जळजळ':'burning','साखर':'diabetes','मधुमेह':'diabetes',
       'रक्तदाब':'bp','थायरॉइड':'thyroid','डेंग्यू':'dengue','मलेरिया':'malaria','पाळी':'period',
       'गर्भ':'pregnancy','चिंता':'anxiety','तणाव':'stress','लस':'vaccine','त्वचा':'skin','पुरळ':'rash',
       'औषध':'medicine','आपत्काल':'emergency' },
  ta:{ 'காய்ச்சல்':'fever','இருமல்':'cough','தலைவலி':'headache','நெஞ்சு':'chest','மூச்சு':'breath',
       'வயிறு':'stomach','வாந்தி':'vomit','சிறுநீர்':'urine','எரிச்சல்':'burning','சர்க்கரை':'diabetes',
       'நீரிழிவு':'diabetes','தைராய்டு':'thyroid','டெங்கு':'dengue','மலேரியா':'malaria','மாதவிடாய்':'period',
       'கர்ப்பம்':'pregnancy','மனக்கவலை':'anxiety','தடுப்பூசி':'vaccine','தோல்':'skin','தடிப்பு':'rash',
       'மருந்து':'medicine','அவசரம்':'emergency' },
  bn:{ 'জ্বর':'fever','কাশি':'cough','মাথাব্যথা':'headache','বুক':'chest','শ্বাস':'breath','পেট':'stomach',
       'ডায়রিয়া':'diarrhoea','বমি':'vomit','প্রস্রাব':'urine','জ্বালা':'burning','সুগার':'diabetes',
       'ডায়াবেটিস':'diabetes','রক্তচাপ':'bp','থাইরয়েড':'thyroid','ডেঙ্গু':'dengue','ম্যালেরিয়া':'malaria',
       'গর্ভ':'pregnancy','দুশ্চিন্তা':'anxiety','টিকা':'vaccine','ত্বক':'skin','র্যাশ':'rash',
       'ওষুধ':'medicine','জরুরি':'emergency' }
};
function normalizeQuery(q){
  var a = ALIAS[LANG];
  if (!a) return q;
  var out = q;
  Object.keys(a).forEach(function(k){ out = out.split(k).join(' ' + a[k] + ' '); });
  return out;
}

/* ============================================================
   5. scanner
   ============================================================ */
var dz = document.getElementById('dz');
var preview = document.getElementById('preview');
var pctx = preview.getContext('2d');
var fileInput = document.getElementById('fileInput');
var video = document.getElementById('video');
var camBar = document.getElementById('camBar');
var btnScan = document.getElementById('btnScan');
var scanStatus = document.getElementById('scanStatus');
var resultsEl = document.getElementById('results');
var resStamp = document.getElementById('resStamp');
var symptomsEl = document.getElementById('symptoms');
var btnClear = document.getElementById('btnClear');

var hasImg = false, region = 'skin', metrics = null, findings = [], camStream = null;
var symptoms = new Set();
var vit = { on:false, hr:76, spo2:98, temp:36.7, sys:118, dia:76 };
var vitSource = { hr:'sim', spo2:'sim', temp:'sim', bp:'sim' };

/* symptom chips */
SYMPTOMS.forEach(function(s){
  var b = document.createElement('button');
  b.className = 'chip'; b.type = 'button';
  b.setAttribute('aria-pressed','false');
  b.dataset.sym = s[0];
  b.textContent = T('sym.' + s[0]);
  b.addEventListener('click', function(){
    var k = s[0];
    if (symptoms.has(k)) { symptoms.delete(k); b.setAttribute('aria-pressed','false'); }
    else { symptoms.add(k); b.setAttribute('aria-pressed','true'); }
    if (metrics) render();
  });
  symptomsEl.appendChild(b);
});

/* region segmented control */
[].slice.call(document.querySelectorAll('.seg button')).forEach(function(btn){
  btn.addEventListener('click', function(){
    [].slice.call(document.querySelectorAll('.seg button')).forEach(function(o){ o.setAttribute('aria-pressed','false'); });
    btn.setAttribute('aria-pressed','true');
    region = btn.dataset.region;
    if (metrics) render();
  });
});

function paint(src, sw, sh){
  pctx.clearRect(0,0,480,480);
  var scale = Math.max(480/sw, 480/sh);
  var w = sw*scale, h = sh*scale;
  pctx.drawImage(src, (480-w)/2, (480-h)/2, w, h);
}

function acceptImage(src, sw, sh){
  paint(src, sw, sh);
  hasImg = true;
  dz.classList.add('has-img');
  btnScan.disabled = false;
  btnClear.disabled = false;
  scanStatus.textContent = T('scan.ready') + ' · ' + sw + '×' + sh;
  resStamp.textContent = T('scan.notScanned');
}

function loadFile(file){
  if (!file || !/^image\//.test(file.type)) { scanStatus.textContent = 'please choose an image file'; return; }
  var fr = new FileReader();
  fr.onload = function(e){
    var im = new Image();
    im.onload = function(){ acceptImage(im, im.naturalWidth, im.naturalHeight); };
    im.onerror = function(){ scanStatus.textContent = 'could not read that image'; };
    im.src = e.target.result;
  };
  fr.readAsDataURL(file);
}

/* procedural sample so the demo works with no photo */
function loadSample(){
  var c = document.createElement('canvas'); c.width = 480; c.height = 480;
  var x = c.getContext('2d');
  var g = x.createRadialGradient(250,200,30,240,240,340);
  g.addColorStop(0,'#d9ab8b'); g.addColorStop(.55,'#c48f74'); g.addColorStop(1,'#8d5c47');
  x.fillStyle = g; x.fillRect(0,0,480,480);
  for (var i=0;i<14000;i++){
    var px = Math.random()*480, py = Math.random()*480, a = Math.random()*0.05;
    x.fillStyle = Math.random() > .5 ? 'rgba(255,255,255,'+a+')' : 'rgba(60,30,20,'+a+')';
    x.fillRect(px, py, 1.6, 1.6);
  }
  var spots = 14;
  for (var s=0;s<spots;s++){
    var cx = 90 + Math.random()*300, cy = 90 + Math.random()*300, rr = 6 + Math.random()*16;
    var rg = x.createRadialGradient(cx,cy,0,cx,cy,rr);
    rg.addColorStop(0,'rgba(158,52,42,.55)');
    rg.addColorStop(.6,'rgba(176,72,58,.30)');
    rg.addColorStop(1,'rgba(176,72,58,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(cx,cy,rr,0,Math.PI*2); x.fill();
  }
  acceptImage(c, 480, 480);
}

/* ---- feature extraction ---- */
function extract(){
  var S = 240;
  var c = document.createElement('canvas'); c.width = S; c.height = S;
  var x = c.getContext('2d', { willReadFrequently:true });
  x.drawImage(preview, 0, 0, S, S);
  var d = x.getImageData(0,0,S,S).data;
  var n = S*S, i, r, g, b, l;
  var sr=0, sg=0, sb=0, sl=0, ssat=0, sred=0, syel=0;
  var lum = new Float32Array(n);
  for (i=0;i<n;i++){
    r = d[i*4]; g = d[i*4+1]; b = d[i*4+2];
    sr += r; sg += g; sb += b;
    l = 0.299*r + 0.587*g + 0.114*b;
    lum[i] = l; sl += l;
    var mx = Math.max(r,g,b), mn = Math.min(r,g,b);
    ssat += mx > 0 ? (mx-mn)/mx : 0;
    sred += r - (g+b)/2;
    syel += (r+g)/2 - b;
  }
  var mr = sr/n, mg = sg/n, mb = sb/n, ml = sl/n, msat = ssat/n;
  var vsum = 0;
  for (i=0;i<n;i++){ var dv = lum[i]-ml; vsum += dv*dv; }
  var sd = Math.sqrt(vsum/n);

  var B = 8, bs = S/B, means = [], by, bx2, yy, xx, sum;
  for (by=0;by<B;by++){
    for (bx2=0;bx2<B;bx2++){
      sum = 0;
      for (yy=0;yy<bs;yy++) for (xx=0;xx<bs;xx++) sum += lum[(by*bs+yy)*S + bx2*bs + xx];
      means.push(sum/(bs*bs));
    }
  }
  var bmean = 0;
  for (i=0;i<means.length;i++) bmean += means[i];
  bmean /= means.length;
  var bvar = 0;
  for (i=0;i<means.length;i++){ var dd = means[i]-bmean; bvar += dd*dd; }
  bvar /= means.length;
  var bsd = Math.sqrt(bvar);

  var dark = 0, hi = 0, tD = ml - 1.25*sd, tH = ml + 1.25*sd;
  for (i=0;i<n;i++){ if (lum[i] < tD) dark++; if (lum[i] > tH) hi++; }

  var lh = 0, rh = 0, cnt = 0;
  for (yy=0;yy<S;yy++){
    for (xx=0;xx<S/2;xx++){ lh += lum[yy*S+xx]; rh += lum[yy*S+(S-1-xx)]; cnt++; }
  }
  var asym = Math.abs(lh-rh)/cnt;

  /* colour indices are relative to luminance, so skin tone and exposure
     affect them far less than raw RGB would */
  var denom = Math.max(ml, 1);
  var redEx = (mr - (mg+mb)/2) / denom;
  var yelEx = ((mr+mg)/2 - mb) / denom;
  var bluEx = (mb - (mr+mg)/2) / denom;

  return {
    red:    clamp((redEx - 0.24) / 0.28, 0, 1),
    yellow: clamp((yelEx - 0.32) / 0.22, 0, 1),
    blue:   clamp((bluEx + 0.24) / 0.30, 0, 1),
    sat:    clamp(msat, 0, 1),
    bright: clamp(ml/255, 0, 1),
    sd:     clamp(sd/255, 0, 1),
    blotch: clamp(bsd/255, 0, 1),
    dark:   dark/n,
    hi:     hi/n,
    asym:   clamp(asym/255, 0, 1)
  };
}

function diagnose(){
  var out = CONDS.map(function(c){
    var s = c.score(metrics);
    if (c.regions.indexOf(region) < 0) s *= 0.42;
    var hit = [];
    if (c.sym){
      Object.keys(c.sym).forEach(function(k){
        if (symptoms.has(k)) { s += c.sym[k]; hit.push(k); }
      });
    }
    return { c:c, s:clamp(s,0,1), hit:hit };
  });
  out.sort(function(a,b){ return b.s - a.s; });

  /* one condition per pattern family at the top: four acne variants are not a
     differential, four different families are. The rest still follows below. */
  var match = out.filter(function(o){ return o.c.regions.indexOf(region) >= 0; });
  var other = out.filter(function(o){ return o.c.regions.indexOf(region) < 0; });
  var head = [], seenFam = {};
  match.forEach(function(o){
    var fam = o.c.family || o.c.id;
    if (!seenFam[fam] && head.length < 6) { seenFam[fam] = 1; head.push(o); }
  });
  var restMatch = match.filter(function(o){ return head.indexOf(o) < 0; });
  return head.concat(restMatch).concat(other);
}

var METBARS = [
  ['red excess', function(m){ return m.red; },       1.00, true],
  ['yellow idx', function(m){ return m.yellow; },    1.00, false],
  ['pallor',     function(m){ return m.bright; },    0.90, false],
  ['texture',    function(m){ return m.sd; },        0.18, false],
  ['blotch',     function(m){ return m.blotch; },    0.09, false],
  ['asymmetry',  function(m){ return m.asym; },      0.05, false]
];

function esc(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function render(){
  if (!metrics) return;
  findings = diagnose();
  var m = metrics;

  /* image quality note */
  var q = null;
  if (m.bright < 0.18) q = 'The image is very dark — feature values will be unreliable. Retake in daylight.';
  else if (m.bright > 0.92) q = 'The image is over-exposed — highlights are clipped. Retake without flash.';
  else if (m.sd < 0.015) q = 'The image looks flat (low detail) — get closer so the surface texture is visible.';

  /* triage */
  var top = findings[0];
  var urgent = (top && (top.c.id === 'cyanosis' || (top.c.id === 'jaundice' && symptoms.has('fever'))))
            || (vit.on && (vit.spo2 < 92 || vit.hr > 125 || vit.sys > 165));
  var warn = !urgent && top && top.s > 0.42;
  var triCls = urgent ? 'triage--urgent' : (warn ? 'triage--warn' : '');
  var triTxt = T(urgent ? 'triage.urgent' : (warn ? 'triage.warn' : 'triage.routine'));

  var html = '';
  html += '<div class="triage '+triCls+'"><span class="dot"></span><span>'+triTxt+'</span></div>';
  if (q) html += '<div class="note" style="margin-bottom:14px">'+esc(q)+'</div>';

  html += '<div class="res-meta">';
  METBARS.forEach(function(b){
    var v = b[1](m);
    var w = clamp(v / b[2], 0, 1) * 100;
    var hot = (b[0] === 'red excess' && m.red > 0.45) || (b[0] === 'yellow idx' && m.yellow > 0.45);
    html += '<div class="mbar"><div class="mbar__k"><span>'+b[0]+'</span><span>'+(v*100).toFixed(1)+'</span></div>'
         +  '<div class="mbar__t"><div class="mbar__f'+(hot?' hot':'')+'" style="width:'+w.toFixed(0)+'%"></div></div></div>';
  });
  html += '</div>';

  var shown = findings.filter(function(f){ return f.s >= 0.16; }).slice(0,4);
  if (!shown.length) shown = findings.slice(0,2);

  shown.forEach(function(f, idx){
    var c = f.c;
    var conf = Math.round(clamp(f.s*100, 6, 88));
    var cls = conf >= 55 ? '' : (conf >= 35 ? 'mid' : 'low');
    html += '<div class="finding">'
      + '<div class="finding__top"><div>'
      +   '<div class="finding__name">'+esc(TC(c.id,'name'))+'</div>'
      +   '<div class="finding__tag">'+esc(TC(c.id,'tag'))+' · '+T('f.rank')+' '+(idx+1)+'</div>'
      + '</div><div class="conf '+cls+'">'+conf+T('f.match')+'</div></div>'
      + '<div class="confbar"><i class="'+cls+'" style="width:'+conf+'%"></i></div>'
      + '<div class="finding__body">'+esc(TC(c.id,'ind'))+' <strong>'+T('f.driven')+':</strong> '
      +   esc(c.why(m).join(', '))
      +   (f.hit.length ? ', plus your symptoms (' + esc(f.hit.join(', ')) + ')' : '')
      + '.</div>'
      + '<details><summary>Care, prescription path &amp; sources</summary>'
      +   '<div class="finding__sec"><h4>'+T('f.care')+'</h4><ul>'
      +     c.care.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')
      +   '</ul></div>'
      +   '<div class="finding__sec"><h4>'+T('f.rx')+'</h4><p>'+esc(c.rx)+'</p></div>'
      +   '<div class="finding__sec"><h4>'+T('f.flags')+'</h4><ul>'
      +     c.flags.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')
      +   '</ul></div>'
      +   (LANG !== 'en' ? '<p class="small dim" style="margin-top:9px">'+esc(T('f.englishNote'))+'</p>' : '')
      +   '<div class="src">'
      +     c.src.map(function(s){ return '<a href="'+s[1]+'" target="_blank" rel="noopener">'+esc(s[0])+'</a>'; }).join('')
      +   '</div>'
      +   '<div style="margin-top:10px"><button class="btn btn--sm btn--ghost" type="button" data-ask="'+esc(c.name)+'">'+T('f.ask')+'</button></div>'
      + '</details>'
      + '</div>';
  });

  html += '<p class="small dim" style="margin-top:6px">'+esc(T('f.foot'))+'</p>';

  resultsEl.innerHTML = html;

  [].slice.call(resultsEl.querySelectorAll('[data-ask]')).forEach(function(b){
    b.addEventListener('click', function(){
      var q = 'Tell me about ' + b.dataset.ask;
      if (window.openChatWidget) window.openChatWidget();
      setTimeout(function(){ ask(q); }, 240);
    });
  });

  /* animate bars after paint */
  requestAnimationFrame(function(){
    [].slice.call(resultsEl.querySelectorAll('.confbar i')).forEach(function(el){
      var w = el.style.width; el.style.width = '0%';
      setTimeout(function(){ el.style.width = w; }, 40);
    });
  });
}

function runScan(){
  if (!hasImg) return;
  dz.classList.add('scanning');
  btnScan.disabled = true;
  scanStatus.textContent = T('scan.analysing');
  resultsEl.innerHTML = '<div class="res-empty">Reading the image on-device — nothing is uploaded.</div>';
  var steps = ['normalising image','extracting colour features','scoring conditions','fusing symptoms + vitals','building care pathway'];
  var k = 0;
  var iv = setInterval(function(){
    if (k < steps.length) { scanStatus.textContent = steps[k] + '…'; k++; }
  }, 230);
  setTimeout(function(){
    clearInterval(iv);
    dz.classList.remove('scanning');
    metrics = extract();
    render();
    btnScan.disabled = false;
    scanStatus.textContent = T('scan.done');
    resStamp.textContent = 'scan ' + new Date().toLocaleTimeString('en-IN', { hour12:false });
  }, 1450);
}

dz.addEventListener('click', function(){ fileInput.click(); });
dz.addEventListener('keydown', function(e){ if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
dz.addEventListener('dragover', function(e){ e.preventDefault(); dz.classList.add('drag'); });
dz.addEventListener('dragleave', function(){ dz.classList.remove('drag'); });
dz.addEventListener('drop', function(e){
  e.preventDefault(); dz.classList.remove('drag');
  if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', function(e){ if (e.target.files[0]) loadFile(e.target.files[0]); });
document.getElementById('btnFile').addEventListener('click', function(){ fileInput.click(); });
document.getElementById('btnSample').addEventListener('click', loadSample);
btnScan.addEventListener('click', runScan);
btnClear.addEventListener('click', function(){
  pctx.clearRect(0,0,480,480);
  hasImg = false; metrics = null; findings = [];
  dz.classList.remove('has-img');
  btnScan.disabled = true; btnClear.disabled = true;
  scanStatus.textContent = T('scan.waiting');
  resStamp.textContent = T('scan.noScan');
  resultsEl.innerHTML = '<div class="res-empty">Findings appear here after a scan — ranked by pattern match, with the feature values that drove each score and the source for every recommendation.</div>';
});

/* camera */
document.getElementById('btnCam').addEventListener('click', function(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    scanStatus.textContent = 'camera not available in this browser — upload a photo instead';
    return;
  }
  navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment', width:{ideal:1280} } })
    .then(function(stream){
      camStream = stream;
      video.srcObject = stream; video.hidden = false; camBar.hidden = false;
      video.play();
      scanStatus.textContent = 'camera live — capture a frame';
    })
    .catch(function(){
      scanStatus.textContent = 'camera blocked — upload a photo instead';
    });
});
document.getElementById('btnShoot').addEventListener('click', function(){
  if (!camStream) return;
  var vw = video.videoWidth || 480, vh = video.videoHeight || 480;
  acceptImage(video, vw, vh);
  stopCam();
});
document.getElementById('btnCamStop').addEventListener('click', stopCam);
function stopCam(){
  if (camStream){ camStream.getTracks().forEach(function(t){ t.stop(); }); camStream = null; }
  video.hidden = true; camBar.hidden = true; video.srcObject = null;
}

var chatLog = document.getElementById('chatLog');
var chatForm = document.getElementById('chatForm');
var chatInput = document.getElementById('chatInput');
var chatSug = document.getElementById('chatSug');

function bubble(who, html){
  var d = document.createElement('div');
  d.className = 'msg msg--' + (who === 'you' ? 'user' : 'bot');
  d.innerHTML = '<div class="msg__who">' + (who === 'you' ? 'you' : 'nidaan assistant') + '</div>'
              + '<div class="msg__b">' + html + '</div>';
  chatLog.appendChild(d);
  chatLog.scrollTop = chatLog.scrollHeight;
  return d;
}

function scanAnswer(){
  var empty = TK(19,'empty') || 'I have not scanned an image yet. Use the scanner above — drop a photo, or press <strong>Load sample</strong> to try it with a generated image — then ask me again.';
  if (!metrics || !findings.length) return '<p>' + empty + '</p>';

  var intro = TK(19,'intro') || 'From your last scan';
  var none  = TK(19,'none')  || 'no symptoms ticked';
  var foot  = TK(19,'foot')  || 'These are pattern matches, not a diagnosis. The full care and prescription pathway for each is in the findings panel.';

  var syms = symptoms.size
    ? Array.from(symptoms).map(function(k){ return T('sym.' + k); }).join(', ')
    : none;

  var top = findings.slice(0,3);
  var html = '<p>' + intro + ' (' + esc(T('region.' + region)) + ', ' + esc(syms) + '):</p><ul>';
  top.forEach(function(f){
    html += '<li><strong>' + esc(TC(f.c.id,'name')) + '</strong> — ' + Math.round(clamp(f.s*100,6,88)) + T('f.match') + '. '
         +  esc(f.c.care[0]) + '</li>';
  });
  html += '</ul><p>' + foot + '</p>';
  return html;
}

function bestAnswer(q){
  var s = ' ' + normalizeQuery(q).toLowerCase().replace(/[^\w\s]/g,' ') + ' ';
  var best = null, bs = 0;
  KB.forEach(function(e){
    var sc = 0;
    e.keys.forEach(function(k){
      if (s.indexOf(k) >= 0) sc += (k.length > 5 ? 2 : 1);
    });
    if (sc > bs){ bs = sc; best = e; }
  });
  return best;
}

function reply(q){
  var e = bestAnswer(q);
  var body;
  if (!e){
    body = (LANG !== 'en' ? '<p class="small dim">' + T('kb.enOnly') + '</p>' : '')
         + '<p>I do not have a vetted answer for that phrasing, and I would rather say so than invent one.</p>'
         + '<p>Try naming the symptom and how long it has lasted — for example <em>"burning urine for 3 days"</em>, '
         + '<em>"fever 39 with body ache"</em>, or <em>"red ring on my arm"</em>. For anything urgent, call 108.</p>';
  } else {
    var idx = KB.indexOf(e);
    var locT = TK(idx,'t'), locB = TK(idx,'b');
    if (locT) {
      body = '<p><strong>' + locT + '</strong></p>' + (locB || e.b).replace('__SCAN__', scanAnswer());
    } else {
      body = '<p><strong>' + e.t + '</strong></p>' + e.b.replace('__SCAN__', scanAnswer());
      if (LANG !== 'en') body += '<p class="small dim" style="margin-top:8px">' + T('kb.enOnly') + '</p>';
    }
  }
  body += '<p class="small dim" style="margin-top:9px">General health information, not a prescription or a diagnosis. A clinician who can examine you decides treatment.</p>';
  var typing = bubble('bot', '<span class="typing"><i></i><i></i><i></i></span>');
  setTimeout(function(){
    typing.querySelector('.msg__b').innerHTML = body;
    chatLog.scrollTop = chatLog.scrollHeight;
  }, 420 + Math.min(900, q.length * 14));
}

function ask(q, shown){
  q = (q || '').trim();
  if (!q) return;
  bubble('you', esc(shown || q));
  chatInput.value = '';
  reply(q);
}

chatForm.addEventListener('submit', function(e){ e.preventDefault(); ask(chatInput.value); });

var SUGS = [
  'Fever 39 °C for 3 days with body ache',
  'Burning while passing urine',
  'What does my scan mean?',
  'BP is 150/95 — what now?',
  'Itchy ring-shaped patch on my arm',
  'Cough for 3 weeks with weight loss'
];
function renderSugs(){
  chatSug.innerHTML = '';
  SUGS.forEach(function(s, i){
    var b = document.createElement('button');
    b.className = 'chip chip--q'; b.type = 'button';
    b.textContent = T('sug.' + (i + 1));
    b.addEventListener('click', function(){ ask(s, T('sug.' + (i + 1))); });
    chatSug.appendChild(b);
  });
}
renderSugs();

bubble('bot', T('chat.greet'));

/* ============================================================
   7. IoT vitals stream
   ============================================================ */
var streaming = false, vitTimer = null, anomalyUntil = 0;
var hist = { hr:[], spo2:[], temp:[], bp:[] };
var elHr = document.getElementById('vHr'), elSpo2 = document.getElementById('vSpo2');
var elTemp = document.getElementById('vTemp'), elBp = document.getElementById('vBp');
var stHr = document.getElementById('stHr'), stSpo2 = document.getElementById('stSpo2');
var stTemp = document.getElementById('stTemp'), stBp = document.getElementById('stBp');
var trHr = document.getElementById('hrTrend'), trSpo2 = document.getElementById('spo2Trend');
var trTemp = document.getElementById('tempTrend'), trBp = document.getElementById('bpTrend');
var mHr = document.getElementById('mHr'), mSpo2 = document.getElementById('mSpo2');
var mTemp = document.getElementById('mTemp'), mBp = document.getElementById('mBp');
var vitStatus = document.getElementById('vitStatus');
var alertLog = document.getElementById('alertLog');

function pushHist(arr, v){
  arr.push(v);
  if (arr.length > 30) arr.shift();
}
function spark(id, arr, lo, hi){
  var el = document.getElementById(id);
  if (!el || arr.length < 2) return;
  var pts = arr.map(function(v, i){
    var x = (i / (arr.length - 1)) * 120;
    var y = 32 - clamp((v - lo) / ((hi - lo) || 1), 0, 1) * 28;
    return x.toFixed(1) + ',' + y.toFixed(1);
  });
  el.setAttribute('points', pts.join(' '));
}
function trend(v, prev){
  if (prev == null) return '—';
  var d = v - prev;
  if (Math.abs(d) < 0.4) return 'stable';
  return d > 0 ? 'rising' : 'falling';
}
function stamp(){
  return new Date().toLocaleTimeString('en-IN', { hour12:false });
}
function logEvent(tag, text){
  var row = document.createElement('div');
  row.className = 'log__row';
  row.innerHTML = '<span class="t">' + stamp() + '</span><b>' + esc(tag) + '</b><span>' + esc(text) + '</span>';
  alertLog.insertBefore(row, alertLog.firstChild);
  while (alertLog.children.length > 14) alertLog.removeChild(alertLog.lastChild);
}

function tick(){
  var now = performance.now();
  var anomaly = now < anomalyUntil;

  var tHr   = anomaly ? 132 : 76;
  var tSpo2 = anomaly ? 88  : 98;
  var tTemp = anomaly ? 38.9 : 36.7;
  var tSys  = anomaly ? 168 : 118;
  var tDia  = anomaly ? 104 : 76;

  if (vitSource.hr === 'sim') vit.hr   = clamp(vit.hr   + (tHr   - vit.hr)   * 0.22 + (Math.random()-.5)*3.2, 40, 190);
  if (vitSource.spo2 === 'sim') vit.spo2 = clamp(vit.spo2 + (tSpo2 - vit.spo2) * 0.22 + (Math.random()-.5)*0.7, 80, 100);
  if (vitSource.temp === 'sim') vit.temp = clamp(vit.temp + (tTemp - vit.temp) * 0.14 + (Math.random()-.5)*0.10, 34, 41);
  if (vitSource.bp === 'sim') vit.sys  = clamp(vit.sys  + (tSys  - vit.sys)  * 0.20 + (Math.random()-.5)*3, 85, 200);
  if (vitSource.bp === 'sim') vit.dia  = clamp(vit.dia  + (tDia  - vit.dia)  * 0.20 + (Math.random()-.5)*2, 50, 120);

  var hr = Math.round(vit.hr), spo2 = Math.round(vit.spo2);
  var temp = +vit.temp.toFixed(1), sys = Math.round(vit.sys), dia = Math.round(vit.dia);

  var prevHr = hist.hr.length ? hist.hr[hist.hr.length-1] : null;
  pushHist(hist.hr, hr); pushHist(hist.spo2, spo2); pushHist(hist.temp, temp); pushHist(hist.bp, sys);

  elHr.innerHTML = hr + '<span>bpm</span>';
  elSpo2.innerHTML = spo2 + '<span>%</span>';
  elTemp.innerHTML = temp.toFixed(1) + '<span>&deg;C</span>';
  elBp.innerHTML = sys + '/' + dia + '<span>mmHg</span>';

  trHr.textContent = trend(hr, prevHr);

  spark('spHr', hist.hr, 50, 150);
  spark('spSpo2', hist.spo2, 85, 100);
  spark('spTemp', hist.temp, 35, 40);
  spark('spBp', hist.bp, 90, 180);

  /* per-metric state */
  var sHr = (hr > 120 || hr < 45) ? 'crit' : (hr > 100 || hr < 55) ? 'warn' : 'ok';
  var sSp = spo2 < 90 ? 'crit' : spo2 < 94 ? 'warn' : 'ok';
  var sTe = temp > 38.5 ? 'crit' : temp > 37.6 ? 'warn' : 'ok';
  var sBp = (sys > 165 || sys < 90) ? 'crit' : sys > 140 ? 'warn' : 'ok';

  function applyState(el, stEl, state, label){
    el.dataset.state = state;
    stEl.textContent = label;
    stEl.style.color = state === 'crit' ? 'var(--coral)' : state === 'warn' ? 'var(--gold)' : 'var(--teal)';
  }
  applyState(mHr, stHr, sHr, sHr === 'crit' ? 'tachycardic' : sHr === 'warn' ? 'elevated' : 'normal');
  applyState(mSpo2, stSpo2, sSp, sSp === 'crit' ? 'hypoxic' : sSp === 'warn' ? 'borderline' : 'normal');
  applyState(mTemp, stTemp, sTe, sTe === 'crit' ? 'febrile' : sTe === 'warn' ? 'low-grade' : 'normal');
  applyState(mBp, stBp, sBp, sBp === 'crit' ? 'critical' : sBp === 'warn' ? 'high' : 'normal');

  if (sSp === 'crit' && !tick._spo2Alert){
    logEvent('spo2', 'SpO₂ ' + spo2 + '% — below 90%. Oxygen assessment needed.');
    tick._spo2Alert = true;
  }
  if (sSp !== 'crit') tick._spo2Alert = false;

  if (anomaly && !tick._anomLogged){
    logEvent('alert', 'Anomaly pattern: HR ' + hr + ', SpO₂ ' + spo2 + '%, temp ' + temp.toFixed(1) + ' °C, BP ' + sys + '/' + dia + '.');
    tick._anomLogged = true;
  }
  if (!anomaly) tick._anomLogged = false;

  renderBodyCheck();
}

document.getElementById('btnStream').addEventListener('click', function(){
  streaming = !streaming;
  this.textContent = streaming ? 'Disconnect device' : 'Connect device';
  if (streaming){
    vit.on = true;
    vitStatus.textContent = 'device online · streaming at 1 Hz · data stays on this device';
    if (metrics) render();
    logEvent('device', 'ESP32-S3 node paired. Stream started.');
    tick();
    vitTimer = setInterval(tick, 1000);
  } else {
    clearInterval(vitTimer);
    vit.on = false;
    vitStatus.textContent = 'device offline · press connect to start the simulated stream';
    if (metrics) render();
    logEvent('device', 'Stream stopped.');
  }
});

document.getElementById('btnAnomaly').addEventListener('click', function(){
  anomalyUntil = performance.now() + 14000;
  if (metrics) render();
  if (!streaming) logEvent('sim', 'Anomaly scheduled — connect the device to see the stream react.');
  else logEvent('sim', 'Injecting anomaly for 14 seconds.');
});

/* ============================================================
   3. scroll reveal
   ============================================================ */
var rvEls = [].slice.call(document.querySelectorAll('.rv'));
if ('IntersectionObserver' in window && !RM){
  var io = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if (en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold:0.15, rootMargin:'0px 0px -40px 0px' });
  rvEls.forEach(function(el){ io.observe(el); });
} else {
  rvEls.forEach(function(el){ el.classList.add('in'); });
}

/* ============================================================
   7b. body check — reads the four vitals and says, in plain
   words, what state the body seems to be in
   ============================================================ */
var VC = {
  en: {
    'pill.idle':'waiting', 'pill.ok':'stable', 'pill.watch':'keep an eye',
    'pill.see':'see a doctor', 'pill.urgent':'get help now',
    waitLine:'Connect a device, or press Connect device, to read your vitals.',
    'line.ok':'All four readings sit inside the normal range. Nothing here needs attention right now.',
    'line.watch':'Mostly normal. {list} is slightly outside the usual range, which is worth a recheck in a few hours.',
    'line.see':'Outside the normal range: {list}. See a doctor within 24 hours.',
    'line.urgent':'This needs attention now: {list}. If you feel unwell, call 108.',
    'adv.fluids':'Drink fluids steadily and rest. Paracetamol as per the label if the fever is uncomfortable.',
    'adv.fever3d':'If the fever lasts more than three days, get a blood test — dengue, malaria and typhoid look alike at this stage.',
    'adv.situp':'Sit upright, avoid exertion, and recheck on a warm finger before believing the number.',
    'adv.call108':'An oxygen reading under 90% is an emergency. Call 108 now.',
    'adv.rest':'Sit quietly for five minutes and recheck. Caffeine, fever, stress and walking all raise the pulse.',
    'adv.bp':'Sit for five minutes with your arm supported before rechecking. One reading proves nothing.',
    'adv.low':'Lie down, drink water or ORS, and stand up slowly.',
    'adv.recheck':'Readings move. Recheck in ten minutes before you decide anything.',
    'adv.source':'These numbers come from the source badge on each card — check that it is not still the simulator.'
  },
  hi: {
    'pill.idle':'इंतज़ार', 'pill.ok':'स्थिर', 'pill.watch':'नज़र रखें',
    'pill.see':'डॉक्टर को दिखाएँ', 'pill.urgent':'तुरंत मदद लें',
    waitLine:'वाइटल्स पढ़ने के लिए डिवाइस जोड़ें, या “डिवाइस जोड़ें” दबाएँ।',
    'line.ok':'चारों रीडिंग सामान्य सीमा में हैं। अभी किसी चीज़ पर ध्यान देने की ज़रूरत नहीं।',
    'line.watch':'ज़्यादातर सामान्य। {list} थोड़ा सीमा से बाहर है — कुछ घंटों में दोबारा जाँचें।',
    'line.see':'सामान्य सीमा से बाहर: {list}। 24 घंटे में डॉक्टर को दिखाएँ।',
    'line.urgent':'इस पर अभी ध्यान देना ज़रूरी है: {list}। तबीयत खराब लगे तो 108 पर कॉल करें।',
    'adv.fluids':'लगातार तरल पिएँ और आराम करें। बुखार असहज हो तो लेबल के अनुसार पैरासिटामोल।',
    'adv.fever3d':'बुखार तीन दिन से ज़्यादा रहे तो खून की जाँच कराएँ — डेंगू, मलेरिया और टाइफ़ॉइड इस अवस्था में एक जैसे दिखते हैं।',
    'adv.situp':'सीधे बैठें, मेहनत न करें, और गर्म उँगली पर दोबारा जाँचें।',
    'adv.call108':'ऑक्सीजन 90% से नीचे आपातकाल है। अभी 108 पर कॉल करें।',
    'adv.rest':'पाँच मिनट शांत बैठकर दोबारा जाँचें। कॉफ़ी, बुखार, तनाव और चलना नाड़ी बढ़ाते हैं।',
    'adv.bp':'पाँच मिनट बैठकर, हाथ टिकाकर दोबारा जाँचें। एक रीडिंग कुछ साबित नहीं करती।',
    'adv.low':'लेट जाएँ, पानी या ORS पिएँ, और धीरे-धीरे उठें।',
    'adv.recheck':'रीडिंग बदलती रहती है। कुछ तय करने से पहले दस मिनट बाद दोबारा जाँचें।',
    'adv.source':'ये आंकड़े हर कार्ड के सोर्स बैज से आते हैं — देखें कि वह अभी भी सिम्युलेटर तो नहीं है।'
  }
};
function vc(key){
  var m = VC[LANG] || VC.en;
  return m[key] || VC.en[key] || key;
}
function vcFmt(key, obj){
  var t = vc(key);
  Object.keys(obj).forEach(function(k){ t = t.split('{' + k + '}').join(obj[k]); });
  return t;
}

var RANK = { ok:0, watch:1, see:2, urgent:3 };

function assessVitals(){
  var hr = Math.round(vit.hr), sp = Math.round(vit.spo2);
  var tp = +vit.temp.toFixed(1), sy = Math.round(vit.sys), di = Math.round(vit.dia);
  var rows = [], worst = 0;

  function add(key, label, value, state, note){
    rows.push({ key:key, label:label, value:value, state:state, note:note });
    if (RANK[state] > worst) worst = RANK[state];
  }

  var hs = 'ok', hn = '';
  if (hr >= 130) { hs = 'urgent'; hn = 'very fast pulse'; }
  else if (hr > 110) { hs = 'see'; hn = 'fast pulse'; }
  else if (hr > 100) { hs = 'watch'; hn = 'pulse a little high'; }
  else if (hr < 45) { hs = 'urgent'; hn = 'very slow pulse'; }
  else if (hr < 55) { hs = 'see'; hn = 'slow pulse'; }
  else if (hr < 60) { hs = 'watch'; hn = 'pulse a little low'; }
  add('hr', T('vitals.hr'), hr + ' bpm', hs, hn);

  var ss = 'ok', sn = '';
  if (sp < 90) { ss = 'urgent'; sn = 'oxygen below 90%'; }
  else if (sp < 94) { ss = 'see'; sn = 'oxygen low'; }
  else if (sp < 96) { ss = 'watch'; sn = 'oxygen borderline'; }
  add('spo2', T('vitals.spo2'), sp + ' %', ss, sn);

  var ts = 'ok', tn = '';
  if (tp >= 39.5) { ts = 'urgent'; tn = 'high fever'; }
  else if (tp >= 38.5) { ts = 'see'; tn = 'fever'; }
  else if (tp > 37.5) { ts = 'watch'; tn = 'temperature slightly up'; }
  else if (tp < 35) { ts = 'see'; tn = 'low body temperature'; }
  else if (tp < 35.8) { ts = 'watch'; tn = 'temperature slightly low'; }
  add('temp', T('vitals.temp'), tp.toFixed(1) + ' °C', ts, tn);

  var bs = 'ok', bn = '';
  if (sy >= 180 || di >= 120) { bs = 'urgent'; bn = 'blood pressure very high'; }
  else if (sy >= 160 || di >= 100) { bs = 'see'; bn = 'blood pressure high'; }
  else if (sy >= 140 || di >= 90) { bs = 'watch'; bn = 'blood pressure raised'; }
  else if (sy < 90 || di < 60) { bs = 'see'; bn = 'blood pressure low'; }
  else if (sy < 100) { bs = 'watch'; bn = 'blood pressure a little low'; }
  add('bp', T('vitals.bp'), sy + ' / ' + di, bs, bn);

  /* combinations say more than any single number */
  var combo = [];
  if (sp < 94 && hr > 100) { combo.push('low oxygen with a fast pulse'); worst = Math.max(worst, 2); }
  if (tp >= 38 && hr > 110) { combo.push('fever with a fast pulse'); worst = Math.max(worst, 2); }
  if (hr > 120 && sy < 100) { combo.push('fast pulse with low blood pressure'); worst = 3; }
  if (sy >= 180 && hr > 110) { combo.push('very high blood pressure with a fast pulse'); worst = 3; }
  if (tp >= 38.5 && sp < 94) { combo.push('fever with low oxygen'); worst = 3; }

  var level = ['ok','watch','see','urgent'][worst];
  var flagged = rows.filter(function(r){ return r.state !== 'ok'; }).map(function(r){ return r.note; });
  var list = flagged.concat(combo).slice(0, 3).join(', ');

  var advice = [];
  if (tp >= 38) advice.push('adv.fluids');
  if (tp >= 38.5) advice.push('adv.fever3d');
  if (sp < 94) advice.push('adv.situp');
  if (sp < 90) advice.push('adv.call108');
  if (hr > 100 || hr < 55) advice.push('adv.rest');
  if (sy >= 140 || di >= 90) advice.push('adv.bp');
  if (sy < 95) advice.push('adv.low');
  advice.push('adv.recheck');
  advice.push('adv.source');

  return { level:level, rows:rows, list:list, advice:advice.slice(0, 4) };
}

function renderBodyCheck(force){
  var el = document.getElementById('bodyCheck');
  if (!el) return;
  var pill = document.getElementById('bcPill');
  var line = document.getElementById('bcLine');
  var rowsEl = document.getElementById('bcRows');
  var advEl = document.getElementById('bcAdvice');
  if (!pill || !line || !rowsEl || !advEl) return;

  if (!vit.on){
    el.dataset.level = 'idle';
    pill.textContent = vc('pill.idle');
    line.textContent = vc('waitLine');
    rowsEl.innerHTML = '';
    advEl.innerHTML = '';
    renderBodyCheck._sig = '';
    return;
  }

  var a = assessVitals();
  var sig = a.level + '|' + a.rows.map(function(r){ return r.value; }).join(',');
  if (!force && sig === renderBodyCheck._sig) return;
  renderBodyCheck._sig = sig;

  el.dataset.level = a.level;
  pill.textContent = vc('pill.' + a.level);
  line.textContent = vcFmt('line.' + a.level, { list: a.list || '—' });

  rowsEl.innerHTML = a.rows.map(function(r){
    return '<div class="bc-row" data-state="' + r.state + '">'
      + '<span class="bc-k">' + esc(r.label) + '</span>'
      + '<span class="bc-v">' + esc(r.value) + '</span>'
      + '<span class="bc-s">' + esc(r.note || 'normal') + '</span></div>';
  }).join('');

  advEl.innerHTML = a.advice.map(function(k){ return '<li>' + esc(vc(k)) + '</li>'; }).join('');
}

/* ============================================================
   7c. health report — analysis of the four readings, as a PDF
   ============================================================ */
function ascii(s){
  return String(s)
    .replace(/\u20b9/g, 'Rs ').replace(/\u2082/g, '2').replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00b7/g, '|').replace(/\u00b0/g, ' deg ').replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7E\n]/g, '');
}
function pdfEsc(s){ return ascii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }

function wrapText(text, max){
  var words = ascii(text).split(/\s+/), out = [], cur = '';
  words.forEach(function(w){
    var next = cur ? cur + ' ' + w : w;
    if (next.length > max){ if (cur) out.push(cur); cur = w; }
    else cur = next;
  });
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

function b64ToHex(b64){
  var bin = atob(b64), out = '', i, c;
  for (i = 0; i < bin.length; i++){
    c = bin.charCodeAt(i).toString(16);
    out += c.length === 1 ? '0' + c : c;
  }
  return out;
}

/* the logo and the ECG strip, prepared once as JPEG for the PDF */
var REPORT_IMG = { logo: null, ecg: null };
function preloadReportImage(src, key, maxW){
  var im = new Image();
  im.onload = function(){
    var sc = Math.min(1, maxW / im.width);
    var c = document.createElement('canvas');
    c.width  = Math.max(1, Math.round(im.width * sc));
    c.height = Math.max(1, Math.round(im.height * sc));
    var x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    REPORT_IMG[key] = { b64: c.toDataURL('image/jpeg', 0.92).split(',')[1], w: c.width, h: c.height };
  };
  im.src = src;
}
preloadReportImage('assets/img/logo.png', 'logo', 600);
preloadReportImage('assets/img/ecg.png', 'ecg', 1200);

/* a small PDF writer: Helvetica, A4, text plus the two images. No libraries. */
function buildPdf(items, imgs){
  var W = 595.28, H = 841.89, M = 54, maxW = W - 2 * M;
  var logo = imgs && imgs.logo, ecg = imgs && imgs.ecg;
  var logoW = 148, logoH = logo ? (logoW * logo.h / logo.w) : 0;
  var top = M + (logo ? logoH + 22 : 0);
  var bottom = M + (ecg ? 40 : 0);

  var pages = [], cur = [], y = H - top;
  items.forEach(function(it){
    var size = it.size || 10;
    var max = Math.max(20, Math.floor(maxW / (size * 0.50)));
    wrapText(it.text || '', max).forEach(function(line){
      var lh = size * 1.42;
      if (y - lh < bottom){ pages.push(cur); cur = []; y = H - top; }
      cur.push({ t: line, s: size, b: !!it.bold, y: y });
      y -= lh;
    });
    y -= (it.gap || 0);
  });
  pages.push(cur);

  var all = [], next = 5, imgIds = {};
  all[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  all[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  all[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

  function addImage(im){
    var hex = b64ToHex(im.b64);
    all[next] = '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ' +
      (hex.length + 1) + ' >>\nstream\n' + hex + '>\nendstream';
    return next++;
  }
  if (logo) imgIds.logo = addImage(logo);
  if (ecg)  imgIds.ecg  = addImage(ecg);

  var kids = [], i;
  for (i = 0; i < pages.length; i++){
    var contentId = next++, pageId = next++;
    kids.push(pageId + ' 0 R');
    var st = '';
    if (i === 0 && logo){
      st += 'q ' + logoW.toFixed(1) + ' 0 0 ' + logoH.toFixed(1) + ' ' + M + ' ' + (H - M - logoH).toFixed(1) + ' cm /ImL Do Q\n';
    }
    st += 'BT\n';
    pages[i].forEach(function(l){
      st += '/' + (l.b ? 'F2' : 'F1') + ' ' + l.s + ' Tf\n1 0 0 1 ' + M + ' ' + l.y.toFixed(1) + ' Tm\n(' + pdfEsc(l.t) + ') Tj\n';
    });
    st += 'ET\n';
    if (i === 0 && ecg){
      var ew = maxW, eh = ew * ecg.h / ecg.w;
      st += 'q ' + ew.toFixed(1) + ' 0 0 ' + eh.toFixed(1) + ' ' + M + ' ' + (M - 8).toFixed(1) + ' cm /ImE Do Q\n';
    }
    all[contentId] = '<< /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream';

    var res = '/Font << /F1 3 0 R /F2 4 0 R >>';
    var xo = [];
    if (imgIds.logo) xo.push('/ImL ' + imgIds.logo + ' 0 R');
    if (imgIds.ecg)  xo.push('/ImE ' + imgIds.ecg + ' 0 R');
    if (xo.length) res += ' /XObject << ' + xo.join(' ') + ' >>';

    all[pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + ']'
      + ' /Resources << ' + res + ' >> /Contents ' + contentId + ' 0 R >>';
  }
  all[2] = '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids.join(' ') + '] >>';

  var total = next - 1, out = '%PDF-1.4\n', offs = [];
  for (i = 1; i <= total; i++){
    offs[i] = out.length;
    out += i + ' 0 obj\n' + all[i] + '\nendobj\n';
  }
  var xref = out.length;
  out += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (i = 1; i <= total; i++) out += ('0000000000' + offs[i]).slice(-10) + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return out;
}

function healthReportPdf(){
  var a = assessVitals();
  var stamp = new Date().toLocaleString('en-IN', { hour12: false });
  var items = [];
  var srcLine = 'pulse ' + vitSource.hr + '  |  SpO2 ' + vitSource.spo2
              + '  |  temperature ' + vitSource.temp + '  |  blood pressure ' + vitSource.bp;

  items.push({ text: 'Health report', size: 18, bold: true, gap: 2 });
  items.push({ text: 'Generated ' + stamp + '   |   build v1.3.0   |   on-device analysis', size: 9, gap: 14 });

  items.push({ text: 'Readings', size: 13, bold: true, gap: 5 });
  a.rows.forEach(function(r){
    items.push({ text: r.label + ':  ' + r.value + '    -    ' + (r.note || 'normal'), size: 11, gap: 2 });
  });

  items.push({ text: '', size: 8, gap: 10 });
  items.push({ text: 'Overall status: ' + vc('pill.' + a.level), size: 13, bold: true, gap: 5 });
  items.push({ text: vcFmt('line.' + a.level, { list: a.list || '-' }), size: 11, gap: 14 });

  items.push({ text: 'What to do next', size: 13, bold: true, gap: 5 });
  a.advice.forEach(function(k){ items.push({ text: '-  ' + vc(k), size: 11, gap: 2 }); });

  items.push({ text: '', size: 8, gap: 10 });
  items.push({ text: 'Where these numbers came from', size: 13, bold: true, gap: 5 });
  items.push({ text: srcLine, size: 10, gap: 2 });
  items.push({ text: 'sim = simulator, ble = Bluetooth device, http = ESP32 node over the network.', size: 9, gap: 12 });

  items.push({ text: 'How this was calculated', size: 13, bold: true, gap: 5 });
  items.push({ text: 'Each reading is banded against an adult resting range - pulse, SpO2, skin temperature and blood pressure - and combinations override the worst single reading. The verdict is the highest band reached. The thresholds are listed in the project README.', size: 10, gap: 12 });

  items.push({ text: 'This is not a diagnosis', size: 12, bold: true, gap: 5 });
  items.push({ text: 'NIDAAN reads four numbers and nothing else: no symptoms, no medication, no age, no pregnancy. It has no clinical validation and no regulatory clearance. If you feel unwell, or the readings are urgent, see a doctor. Emergency in India: 108.', size: 10, gap: 10 });

  return buildPdf(items, REPORT_IMG);
}

function downloadHealthReport(){
  var btns = [document.getElementById('btnReport'), document.getElementById('btnReport2')];
  if (!vit.on){
    btns.forEach(function(b){ if (!b) return; var t = b.textContent; b.textContent = 'connect a device first';
      setTimeout(function(){ b.textContent = t; }, 1800); });
    return;
  }
  var pdf = healthReportPdf();
  var blob = new Blob([pdf], { type: 'application/pdf' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'NIDAAN-health-report-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.pdf';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 2000);
  btns.forEach(function(b){ if (!b) return; var t = b.textContent; b.textContent = 'downloaded';
    setTimeout(function(){ b.textContent = t; }, 1800); });
  logEvent('report', 'Health report downloaded');
}
window.NIDAAN_REPORT = { build: healthReportPdf };

/* ============================================================
   8. device layer A — Web Bluetooth (real health devices)
   ============================================================ */

var ble = { device:null, server:null, connected:false, name:'', battery:null, info:'' };
var bleFilterName = '';   // set by a scanned QR or by ?name= in the URL
var httpTimer = null, httpSeq = -1, httpOn = false;

function bleSupported(){
  return !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
}

function badgeSet(kind, src){
  var el = document.getElementById('badge' + kind);
  if (!el) return;
  el.textContent = src;
  el.dataset.src = src;
}

function bleNote(msg, tone){
  var el = document.getElementById('bleNote');
  if (!el) return;
  el.textContent = msg;
  el.dataset.tone = tone || 'info';
}

function bleRowState(text, state){
  var el = document.getElementById('bleState');
  if (el) { el.textContent = text; el.dataset.state = state || 'off'; }
}

/* IEEE-11073 16-bit SFLOAT */
function sfloat(dv, off){
  var raw = dv.getUint16(off, true);
  var mant = raw & 0x0FFF;
  var exp = (raw >> 12) & 0x000F;
  if (exp > 7) exp = exp - 16;
  if (mant > 0x07FF) mant = mant - 0x1000;
  return mant * Math.pow(10, exp);
}

/* --- characteristic parsers (Bluetooth SIG assigned numbers) --- */
function onHeartRate(dv){
  var flags = dv.getUint8(0);
  var hr = (flags & 0x01) ? dv.getUint16(1, true) : dv.getUint8(1);
  if (!hr || hr < 20 || hr > 240) return;
  vit.hr = hr;
  vitSource.hr = 'ble';
  badgeSet('Hr', 'ble');
  tick();
}

function onTemperature(dv){
  var flags = dv.getUint8(0);
  var c = (flags & 0x01) ? (dv.getFloat32(1, true) - 32) * 5/9 : dv.getFloat32(1, true);
  if (!c || c < 30 || c > 45) return;
  vit.temp = c;
  vitSource.temp = 'ble';
  badgeSet('Temp', 'ble');
  tick();
}

function onPlx(dv){
  var spo2 = sfloat(dv, 2);
  var pr = sfloat(dv, 4);
  if (spo2 > 50 && spo2 <= 100) { vit.spo2 = spo2; vitSource.spo2 = 'ble'; badgeSet('Spo2', 'ble'); }
  if (pr > 20 && pr < 240) { vit.hr = pr; vitSource.hr = 'ble'; badgeSet('Hr', 'ble'); }
  tick();
}

function onBloodPressure(dv){
  var sys = sfloat(dv, 1);
  var dia = sfloat(dv, 3);
  if (sys > 50 && sys < 260) { vit.sys = sys; vitSource.bp = 'ble'; }
  if (dia > 30 && dia < 160) { vit.dia = dia; }
  badgeSet('Bp', 'ble');
  tick();
}

function onBattery(dv){
  ble.battery = dv.getUint8(0);
  var el = document.getElementById('bleBattery');
  if (el) el.textContent = ble.battery + '%';
}

async function subscribe(server, svcUuid, charUuid, handler, label){
  try {
    var svc = await server.getPrimaryService(svcUuid);
    var ch = await svc.getCharacteristic(charUuid);
    await ch.startNotifications();
    ch.addEventListener('characteristicvaluechanged', function(e){ handler(e.target.value); });
    ble.services.push(label);
    return true;
  } catch (err) {
    return false;
  }
}

async function bleConnect(scanAll){
  if (!bleSupported()){
    bleNote('This browser has no Web Bluetooth. Use Chrome or Edge on Android or desktop, served over HTTPS or from localhost. Safari and Firefox do not support it.', 'warn');
    return;
  }
  bleNote(scanAll
    ? 'Showing every nearby Bluetooth device, not just standard health ones. Pick your watch.'
    : 'Opening the browser device picker — choose your band, oximeter, thermometer or BP monitor.', 'info');
  bleRowState('pairing…', 'wait');

  var opts = {
    optionalServices: [
      'heart_rate', 'health_thermometer', 'pulse_oximeter',
      'blood_pressure', 'battery_service', 'device_information'
    ]
  };
  if (scanAll) {
    opts.acceptAllDevices = true;
  } else {
    opts.filters = [
      { services: ['heart_rate'] },
      { services: ['health_thermometer'] },
      { services: ['pulse_oximeter'] },
      { services: ['blood_pressure'] },
      { namePrefix: 'NIDAAN' }
    ];
    if (bleFilterName) opts.filters.push({ namePrefix: bleFilterName });
  }

  var device;
  try {
    device = await navigator.bluetooth.requestDevice(opts);
  } catch (err) {
    bleRowState('not connected', 'off');
    bleNote(err && err.name === 'NotFoundError'
      ? 'No device chosen. Put the device in pairing mode and try again.'
      : 'Pairing failed: ' + (err && err.message ? err.message : 'unknown error'), 'warn');
    return;
  }

  ble.device = device;
  ble.name = device.name || 'Unnamed BLE device';
  device.addEventListener('gattserverdisconnected', bleDropped);

  try {
    var server = await device.gatt.connect();
    ble.server = server;
    ble.connected = true;
    ble.services = [];
    vit.on = true;
    if (metrics) render();

    await subscribe(server, 'heart_rate', 'heart_rate_measurement', onHeartRate, 'heart rate');
    await subscribe(server, 'health_thermometer', 'temperature_measurement', onTemperature, 'thermometer');
    await subscribe(server, 'pulse_oximeter', 'plx_spotcheck_measurement', onPlx, 'pulse oximeter');
    await subscribe(server, 'pulse_oximeter', 'plx_continuous_measurement', onPlx, 'pulse oximeter');
    await subscribe(server, 'blood_pressure', 'blood_pressure_measurement', onBloodPressure, 'blood pressure');

    try {
      var bs = await server.getPrimaryService('battery_service');
      var bl = await bs.getCharacteristic('battery_level');
      var bv = await bl.readValue();
      onBattery(bv);
      await bl.startNotifications();
      bl.addEventListener('characteristicvaluechanged', function(e){ onBattery(e.target.value); });
    } catch (e) { /* no battery service */ }

    try {
      var di = await server.getPrimaryService('device_information');
      var mf = await di.getCharacteristic('manufacturer_name_string');
      var mv = await mf.readValue();
      ble.info = new TextDecoder().decode(mv);
    } catch (e) { ble.info = ''; }

    var nameEl = document.getElementById('bleName');
    if (nameEl) nameEl.textContent = ble.name + (ble.info ? ' · ' + ble.info : '');
    bleRowState(ble.services.length ? 'connected · ' + ble.services.join(', ') : 'connected · no known health service',
                ble.services.length ? 'on' : 'warn');
    bleNote(ble.services.length
      ? 'Streaming from ' + ble.name + '. Values arrive as the device sends them — this is a read-only connection, nothing is written back.'
      : 'Connected to ' + ble.name + ', but no standard health service was found on it. Vitals will stay on simulation.', 'info');
    logEvent('ble', 'Paired ' + ble.name + (ble.services.length ? ' (' + ble.services.join(', ') + ')' : ''));
    bleReport(server, device);
  } catch (err) {
    ble.connected = false;
    bleRowState('connection failed', 'warn');
    bleNote('Could not open the GATT connection: ' + (err && err.message ? err.message : 'unknown error') + '. Some devices need to be awake and unpaired from the phone settings first.', 'warn');
  }
}

/* What does this device actually expose? Answers the only question that matters:
   is the watch closed to browsers, or is it just advertising something we filter out? */
async function bleReport(server, device){
  var el = document.getElementById('bleDiag');
  if (!el) return;
  var out = [];
  out.push('device   ' + (device.name || '(no name)'));
  out.push('id       ' + (device.id || '—'));

  try {
    var all = await server.getPrimaryServices();
    out.push('visible  ' + all.length + ' service(s) this page is allowed to see');
    all.forEach(function(sv){ out.push('         ' + sv.uuid); });
  } catch (e) {
    out.push('visible  enumeration blocked by the browser (' + (e && e.name ? e.name : 'error') + ')');
  }

  var probe = [
    ['heart_rate', '0x180D  heart rate'],
    ['health_thermometer', '0x1809  thermometer'],
    ['pulse_oximeter', '0x1822  pulse oximeter'],
    ['blood_pressure', '0x1810  blood pressure'],
    ['battery_service', '0x180F  battery'],
    ['device_information', '0x180A  device info']
  ];

  for (var i = 0; i < probe.length; i++){
    try {
      var svc = await server.getPrimaryService(probe[i][0]);
      var chs = await svc.getCharacteristics();
      out.push('FOUND    ' + probe[i][1] + '   (' + chs.length + ' char)');
      for (var j = 0; j < chs.length; j++){
        var pr = chs[j].properties || {};
        var props = ['read','write','notify','indicate'].filter(function(k){ return pr[k]; }).join(' ');
        out.push('           ' + chs[j].uuid + '   ' + props);
      }
    } catch (e) {
      out.push('absent   ' + probe[i][1]);
    }
  }

  var found = out.filter(function(l){ return l.indexOf('FOUND') === 0; }).length;
  out.push('');
  out.push(found
    ? 'verdict  ' + found + ' standard health service(s) found — this device can feed the app.'
    : 'verdict  no standard health service. The watch talks to its own phone app only; a browser cannot read it.');
  out.push('note     a watch that is connected to your phone app stops advertising, so it will not appear at all.');

  el.textContent = out.join('\n');
  el.hidden = false;
}

/* ---------- QR: open this page on a phone, or read a device name off a sticker ---------- */
function showQr(){
  var wrap = document.getElementById('qrWrap');
  if (!wrap) return;
  if (!wrap.hidden) { wrap.hidden = true; return; }

  if (!/^https?:$/.test(location.protocol)){
    bleNote('Open the site from a server first — localhost:8080 or your deployed URL. A QR of a file:// path is useless.', 'warn');
    return;
  }
  var url = location.origin + location.pathname + '?connect=1' + (bleFilterName ? '&name=' + encodeURIComponent(bleFilterName) : '');

  try {
    var q = qrcode(0, 'M');
    q.addData(url);
    q.make();
    document.getElementById('qrBox').innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
    document.getElementById('qrUrl').textContent = url;
    wrap.hidden = false;
    logEvent('qr', 'Share QR generated');
  } catch (e) {
    bleNote('Could not build the QR: ' + (e && e.message ? e.message : 'unknown error'), 'warn');
  }
}

function applyQrPayload(text){
  var name = '';
  try {
    var u = new URL(text);
    name = u.searchParams.get('name') || u.searchParams.get('ble') || '';
  } catch (e) {
    name = (text || '').trim();
  }
  if (!name){
    bleNote('That QR does not carry a device name. Expected a link with ?name=Watch, or the plain device name.', 'warn');
    return;
  }
  bleFilterName = name;
  var chip = document.getElementById('qrFilter');
  if (chip){ chip.textContent = 'filter · ' + name; chip.hidden = false; }
  bleNote('QR read: filtering for “' + name + '”. Press Connect and choose it from the list.', 'info');
  logEvent('qr', 'Device filter set to ' + name);
}

async function qrScan(){
  if (!('BarcodeDetector' in window)){
    bleNote('This browser cannot scan QR codes. Chrome and Edge support the BarcodeDetector API — or put the device name in the link as ?name=.', 'warn');
    return;
  }
  var detector;
  try { detector = new BarcodeDetector({ formats: ['qr_code'] }); }
  catch (e) { bleNote('QR scanning is not available in this browser.', 'warn'); return; }

  var video = document.getElementById('qrVideo');
  var stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch (e) {
    bleNote('Camera blocked. Allow camera access, or type the device name in the URL as ?name=.', 'warn');
    return;
  }

  video.srcObject = stream;
  video.hidden = false;
  try { await video.play(); } catch (e) {}

  bleNote('Point the camera at the QR code…', 'info');
  var started = Date.now(), done = false;

  function finish(text){
    if (done) return;
    done = true;
    if (stream) stream.getTracks().forEach(function(t){ t.stop(); });
    video.hidden = true; video.srcObject = null;
    if (!text) bleNote('No QR read in 20 seconds. Better light, or hold the code steadier.', 'warn');
    else applyQrPayload(text);
  }

  async function tickScan(){
    if (done) return;
    if (Date.now() - started > 20000) return finish(null);
    try {
      var codes = await detector.detect(video);
      if (codes && codes.length && codes[0].rawValue) return finish(codes[0].rawValue);
    } catch (e) {}
    setTimeout(tickScan, 350);
  }
  tickScan();
}

function bleDropped(){
  ble.connected = false;
  ['Hr','Spo2','Temp','Bp'].forEach(function(k){ badgeSet(k, 'sim'); });
  vitSource.hr = vitSource.spo2 = vitSource.temp = vitSource.bp = 'sim';
  bleRowState('disconnected', 'off');
  bleNote('Device disconnected. Values fall back to simulation.', 'warn');
  logEvent('ble', 'Device disconnected');
}

function bleDisconnect(){
  if (ble.device && ble.device.gatt && ble.device.gatt.connected){
    ble.device.gatt.disconnect();
  } else {
    bleDropped();
  }
}

/* ============================================================
   9. device layer B — HTTP ingest (ESP32 / any IoT node)
   ============================================================ */
function httpApply(d){
  if (!d) return;
  if (typeof d.hr === 'number')   { vit.hr = d.hr;     vitSource.hr = 'http';   badgeSet('Hr', 'http'); }
  if (typeof d.spo2 === 'number') { vit.spo2 = d.spo2; vitSource.spo2 = 'http'; badgeSet('Spo2', 'http'); }
  if (typeof d.temp === 'number') { vit.temp = d.temp; vitSource.temp = 'http'; badgeSet('Temp', 'http'); }
  if (typeof d.sys === 'number')  { vit.sys = d.sys;   vitSource.bp = 'http';   badgeSet('Bp', 'http'); }
  if (typeof d.dia === 'number')  { vit.dia = d.dia; }
  vit.on = true;
  if (metrics) render();
  tick();
  var el = document.getElementById('httpState');
  if (el) el.textContent = 'live · ' + (d.device || 'iot-node') + ' · ' + (d.ageSec != null ? d.ageSec + 's ago' : 'just now');
}

function httpPoll(){
  fetch('/api/vitals', { cache:'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(j){
      if (!j) return;
      var el = document.getElementById('httpState');
      if (j.seq === httpSeq) {
        if (el && j.seq != null) el.textContent = 'waiting for next packet · last ' + (j.ageSec != null ? j.ageSec + 's ago' : 'earlier');
        return;
      }
      httpSeq = j.seq;
      httpApply(j);
    })
    .catch(function(){
      var el = document.getElementById('httpState');
      if (el) el.textContent = 'no server · run node server.js and open http://localhost:8080';
    });
}

function httpToggle(){
  httpOn = !httpOn;
  var btn = document.getElementById('btnHttp');
  if (btn) btn.textContent = httpOn ? 'Stop hardware mode' : 'Enable hardware mode';
  if (httpOn){
    httpPoll();
    httpTimer = setInterval(httpPoll, 2000);
    bleNote('Hardware mode on: polling /api/vitals every 2 s. POST a JSON packet from your ESP32 to see it here.', 'info');
    logEvent('http', 'Hardware mode started (polling /api/vitals)');
  } else {
    clearInterval(httpTimer);
    httpTimer = null;
    vitSource.hr = vitSource.spo2 = vitSource.temp = vitSource.bp = 'sim';
    ['Hr','Spo2','Temp','Bp'].forEach(function(k){ badgeSet(k, 'sim'); });
    var el = document.getElementById('httpState');
    if (el) el.textContent = 'off';
    logEvent('http', 'Hardware mode stopped');
  }
}

/* ============================================================
   10. wiring
   ============================================================ */
(function wireDevices(){
  var b1 = document.getElementById('btnBle');
  var b2 = document.getElementById('btnBleOff');
  var b3 = document.getElementById('btnHttp');
  var b4 = document.getElementById('btnBleDiag');
  var bc = document.getElementById('btnCheck');
  if (bc) bc.addEventListener('click', function(){ renderBodyCheck(true); });
  var br = document.getElementById('btnReport');
  if (br) br.addEventListener('click', downloadHealthReport);
  var br2 = document.getElementById('btnReport2');
  if (br2) br2.addEventListener('click', downloadHealthReport);
  renderBodyCheck(true);

  var b5 = document.getElementById('btnQrShow');
  var b6 = document.getElementById('btnQrScan');
  if (b1) b1.addEventListener('click', function(){ bleConnect(false); });
  if (b4) b4.addEventListener('click', function(){ bleConnect(true); });
  if (b5) b5.addEventListener('click', showQr);
  if (b6) b6.addEventListener('click', qrScan);

  /* arrive here from a scanned QR: focus the panel and set the filter */
  try {
    var params = new URLSearchParams(location.search);
    var nm = params.get('name');
    if (nm){
      bleFilterName = nm;
      var chip = document.getElementById('qrFilter');
      if (chip){ chip.textContent = 'filter · ' + nm; chip.hidden = false; }
    }
    if (params.get('connect') === '1'){
      setTimeout(function(){
        var sec = document.getElementById('vitals');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        bleNote('Opened from a QR. Press Connect to pair a device on this phone.', 'info');
      }, 700);
    }
  } catch (e) {}
  if (b2) b2.addEventListener('click', bleDisconnect);
  if (b3) b3.addEventListener('click', httpToggle);

  if (!bleSupported()){
    bleRowState('unsupported in this browser', 'warn');
    bleNote('Web Bluetooth is not available here. It works in Chrome and Edge on Android and desktop, over HTTPS or localhost. The simulation and the ESP32 HTTP path work everywhere.', 'warn');
    if (b1) b1.disabled = true;
  } else {
    bleRowState('not connected', 'off');
    bleNote('Put your band, oximeter, thermometer or BP monitor in pairing mode, then press connect. Chrome/Edge only, and the page must be on HTTPS or localhost.', 'info');
  }

  /* keyboard shortcut: B connects, for demo days */
  window.addEventListener('keydown', function(e){
    if (e.key === 'b' && (e.metaKey || e.ctrlKey) && e.shiftKey){ e.preventDefault(); bleConnect(); }
  });
})();

/* ============================================================
   12. language switch
   ============================================================ */
var UI_MAP = [
  ['.nav__links a:nth-of-type(1)','nav.scan'],
  ['.nav__links a:nth-of-type(2)','nav.assistant'],
  ['.nav__links a:nth-of-type(3)','nav.vitals'],
  ['.nav__links a:nth-of-type(4)','nav.model'],
  ['.nav__links a:nth-of-type(5)','nav.safety'],
  ['.nav__badge','nav.badge'],

  ['.hero .label','hero.track'],
  ['.hero h1','hero.title','html'],
  ['.hero .lead','hero.lead'],
  ['.hero__cta a:nth-of-type(1)','hero.cta1'],
  ['.hero__cta a:nth-of-type(2)','hero.cta2'],
  ['.hero__stats > div:nth-child(1) .stat__l','stat.1'],
  ['.hero__stats > div:nth-child(2) .stat__l','stat.2'],
  ['.hero__stats > div:nth-child(3) .stat__l','stat.3'],
  ['.hero__stats > div:nth-child(4) .stat__l','stat.4'],

  ['#scan .sec__head .label','scan.label'],
  ['#scan .sec__head h2','scan.h2'],
  ['#scan .sec__head p','scan.desc'],
  ['#lblInput','scan.input'],
  ['#lblFindings','scan.findings'],
  ['.seg button[data-region="skin"]','region.skin'],
  ['.seg button[data-region="face"]','region.face'],
  ['.seg button[data-region="eye"]','region.eye'],
  ['.seg button[data-region="nail"]','region.nail'],
  ['.seg button[data-region="wound"]','region.wound'],
  ['.dz__empty b','scan.dropT'],
  ['.dz__empty span','scan.dropS'],
  ['#btnFile','scan.choose'],
  ['#btnCam','scan.camera'],
  ['#btnSample','scan.sample'],
  ['#btnClear','scan.clear'],
  ['#scan .field__lab','scan.symLabel'],
  ['#btnScan','scan.run'],

  ['#vitals .sec__head .label','vitals.label'],
  ['#vitals .sec__head h2','vitals.h2'],
  ['#vitals .sec__head p','vitals.desc'],
  ['#btnStream','vitals.connect'],
  ['#btnAnomaly','vitals.anomaly'],
  ['#mHr .metric__k > span:first-child','vitals.hr'],
  ['#mSpo2 .metric__k > span:first-child','vitals.spo2'],
  ['#mTemp .metric__k > span:first-child','vitals.temp'],
  ['#mBp .metric__k > span:first-child','vitals.bp'],
  ['#vitStatus','vitals.offline'],
  ['#btnBle','dev.connect'],
  ['#btnBleOff','dev.disconnect'],
  ['#btnHttp','dev.httpOn'],
  ['#bleName','dev.bleNone'],

  ['#model .label','model.label'],
  ['#model .sec__head h2','model.h2'],
  ['#model .sec__head p','model.desc'],
  ['#safety .label','safety.label'],
  ['#safety .sec__head h2','safety.h2'],
  ['footer .foot p','footer.note'],

  ['.cw__title','chat.title'],
  ['.cw__sub','chat.sub'],
  ['#chatInput','chat.ph','ph'],
  ['#chatForm button','chat.send'],
  ['.cw__foot','chat.note','html'],
  ['.fab__label','chat.fab'],
  ['#chatFab','chat.fabAria','aria'],
  ['#chatClose','chat.close','aria']
];

function applyLangUI(){
  document.documentElement.lang = LANG;
  UI_MAP.forEach(function(row){
    var el = document.querySelector(row[0]);
    if (!el) return;
    var v = T(row[1]);
    var mode = row[2] || 'text';
    if (mode === 'html') el.innerHTML = v;
    else if (mode === 'ph') el.placeholder = v;
    else if (mode === 'aria') el.setAttribute('aria-label', v);
    else el.textContent = v;
  });
}

function buildLangSwitch(){
  var nav = document.querySelector('.nav__in');
  if (!nav || document.getElementById('langSel')) return;
  var wrap = document.createElement('label');
  wrap.className = 'lang';
  var opts = I18N.langs.map(function(l){
    return '<option value="' + l.code + '">' + l.native + '</option>';
  }).join('');
  wrap.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/>'
    + '<path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/></svg>'
    + '<select id="langSel" aria-label="' + (I18N.ui.en['lang.label'] || 'Language') + '">' + opts + '</select>';
  var badge = nav.querySelector('.nav__badge');
  nav.insertBefore(wrap, badge);
  var sel = wrap.querySelector('select');
  sel.value = LANG;
  sel.addEventListener('change', function(){ setLang(this.value); });
}

function setLang(code){
  if (!I18N.ui[code]) return;
  LANG = code;
  try { localStorage.setItem('nidaan.lang', code); } catch(e){}
  applyLangUI();

  [].slice.call(symptomsEl.querySelectorAll('.chip')).forEach(function(b){
    b.textContent = T('sym.' + b.dataset.sym);
  });
  renderSugs();

  var sel = document.getElementById('langSel');
  if (sel) sel.value = code;

  scanStatus.textContent = hasImg ? T('scan.ready') : T('scan.waiting');
  if (!metrics) resStamp.textContent = T('scan.noScan');
  if (metrics) render();

  var msgs = chatLog.querySelectorAll('.msg');
  if (msgs.length === 1 && msgs[0].classList.contains('msg--bot')){
    msgs[0].querySelector('.msg__b').innerHTML = T('chat.greet');
  }
}

applyLangUI();
buildLangSwitch();
})();

/* ============================================================
   11. floating assistant panel (bottom-right)
   ============================================================ */
(function(){
  var fab = document.getElementById('chatFab');
  var panel = document.getElementById('chatWidget');
  var closeBtn = document.getElementById('chatClose');
  var input = document.getElementById('chatInput');
  if (!fab || !panel) return;

  var isOpen = function(){ return panel.classList.contains('open'); };

  function openChat(){
    panel.classList.add('open');
    fab.setAttribute('aria-expanded', 'true');
    fab.classList.add('seen');
    if (input && window.matchMedia('(min-width: 700px)').matches) {
      setTimeout(function(){ input.focus(); }, 140);
    }
  }
  function closeChat(){
    panel.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    fab.focus();
  }
  function toggleChat(){ isOpen() ? closeChat() : openChat(); }

  fab.addEventListener('click', toggleChat);
  if (closeBtn) closeBtn.addEventListener('click', closeChat);

  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && isOpen()) closeChat();
  });

  /* keep focus inside the panel while it is open (simple trap) */
  panel.addEventListener('keydown', function(e){
    if (e.key !== 'Tab') return;
    var f = panel.querySelectorAll('button, input, a[href]');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  [].slice.call(document.querySelectorAll('[data-open-chat]')).forEach(function(a){
    a.addEventListener('click', function(e){ e.preventDefault(); openChat(); });
  });

  window.openChatWidget = openChat;
  window.closeChatWidget = closeChat;
})();
