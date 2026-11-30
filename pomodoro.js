// بومودورو ذكية: مؤقّت دراسة عائم مع أصوات تركيز. تتكامل مع الأذكار (تظهر في الاستراحة فقط) وتتوقف في الامتحان.
const V = new URL(import.meta.url).searchParams.get('v') || 1;
const K = 'gueschemi.pomo';
const MODES = { classic: { n: 'كلاسيكي', f: 25, b: 5, l: 20 }, heavy: { n: 'مواد ثقيلة', f: 50, b: 10, l: 30 }, light: { n: 'خفيف', f: 15, b: 3, l: 10 } };
const PH = { idle: 'جاهز', focus: 'تركيز', break: 'استراحة', long: 'استراحة طويلة' };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
let S = { mode: 'classic', snd: '', vol: 0.5, bsnd: false, auto: false, hist: {}, tasks: [], cur: '', cyc: 0, x: 0.1, y: 0.62 };
try { Object.assign(S, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) {}
if (!MODES[S.mode]) S.mode = 'classic';
if (!S.hist || typeof S.hist !== 'object') S.hist = {};
if (!Array.isArray(S.tasks)) S.tasks = [];
if (typeof S.cur !== 'string') S.cur = '';
if (S.day === today() && S.mins) { S.hist[today()] = { s: S.mins * 60, n: S.n || 0 }; }   // ترحيل من النسخة السابقة
delete S.day; delete S.n; delete S.mins;
// سجلّ الدراسة: ثواني التركيز الفعلية لكل يوم وعدد الجلسات، يُحفظ بين الأيام (آخر 365 يوماً)
const T = () => S.hist[today()] || (S.hist[today()] = { s: 0, n: 0 });
(() => { const ks = Object.keys(S.hist); if (ks.length > 365) ks.sort((a, b) => new Date(a.split('-').join('/')) - new Date(b.split('-').join('/'))).slice(0, ks.length - 365).forEach((k) => delete S.hist[k]); })();
const dayKey = (off) => { const d = new Date(); d.setDate(d.getDate() - off); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const hm = (sec) => { const m = Math.round(sec / 60), h = Math.floor(m / 60); return h ? h + ' س ' + (m % 60) + ' د' : m + ' د'; };
const keep = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };

let saveN = 0, ph = 'idle', run = false, left = MODES[S.mode].f * 60, total = left, last = Date.now(), SOUNDS = [], panel = null, ac = null;
const M = () => MODES[S.mode];
const fmt = (t) => { t = Math.max(0, Math.ceil(t)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const exam = () => /^#\/exam/.test(location.hash || '') || !!document.querySelector('.exh');
const hidden = () => { const v = document.getElementById('view'); return !v || v.hidden || exam(); };
const sync = () => { window.__gcFocus = ph === 'focus' && run; };

/* ===== الصوت ===== */
const au = new Audio(); au.loop = true; au.preload = 'none';
let fadeT = 0;
function fade(to, ms, done) {
  clearInterval(fadeT); const from = au.volume, t0 = Date.now();
  fadeT = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / ms); try { au.volume = from + (to - from) * k; } catch (e) {} if (k >= 1) { clearInterval(fadeT); done && done(); } }, 60);
}
const sKey = (x) => x.f || x.y;
let yt = null, ytId = '';
function ytCmd(f, a) { try { yt && yt.contentWindow && yt.contentWindow.postMessage(JSON.stringify({ event: 'command', func: f, args: a || [] }), '*'); } catch (e) {} }
function ytOn(id) {
  if (!yt) {
    yt = document.createElement('div'); yt.className = 'pmyt';
    yt.innerHTML = '<button type="button" class="pmyx" aria-label="إيقاف الصوت">✕</button><iframe title="صوت التركيز" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe><a class="pmyl" target="_blank" rel="noopener">فتح في يوتيوب</a>';
    document.body.appendChild(yt);
    yt.querySelector('.pmyx').addEventListener('click', () => { S.snd = ''; keep(); soundOff(true); draw(); });
  }
  yt.hidden = false;
  const f = yt.querySelector('iframe');
  if (ytId !== id) { ytId = id; f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?enablejsapi=1&autoplay=1&loop=1&playlist=' + id + '&playsinline=1&rel=0&origin=' + encodeURIComponent(location.origin); yt.querySelector('.pmyl').href = 'https://www.youtube.com/watch?v=' + id; }
  else { ytCmd('playVideo'); }
  setTimeout(() => ytCmd('setVolume', [Math.round(S.vol * 100)]), 1200);
}
function ytOff(hide) { ytCmd('pauseVideo'); if (hide && yt) { yt.hidden = true; } }
function soundOn() {
  const cur = SOUNDS.find((x) => sKey(x) === S.snd);
  if (!S.snd || !cur) return;
  if (cur.y) { if (!au.paused) au.pause(); ytOn(cur.y); return; }
  ytOff(true);
  if (!au.src || au.dataset.f !== S.snd) { au.dataset.f = S.snd; au.src = S.snd + '?v=' + (V); }
  try { au.volume = 0; } catch (e) {}
  const p = au.play(); p && p.catch && p.catch(() => {});
  fade(S.vol, 1500);
}
function soundOff(now) { ytOff(!S.snd || !!now); if (au.paused) return; if (now) { au.pause(); return; } fade(0, 800, () => au.pause()); }
function chime(n) {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    [0, 0.28, 0.56].slice(0, n || 2).forEach((d, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d;
      o.type = 'sine'; o.frequency.value = [660, 880, 1100][i]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 1.2);
    });
  } catch (e) {}
}

/* ===== المنطق ===== */
function setPhase(p) {
  ph = p; const m = M(); total = (p === 'focus' ? m.f : p === 'break' ? m.b : p === 'long' ? m.l : m.f) * 60; left = total; sync();
}
function start() {
  setPhase('focus'); run = true; last = Date.now(); chime(1); soundOn(); sync(); draw();
}
function toggle() {
  if (ph === 'idle') { start(); return; }
  run = !run; last = Date.now(); sync();
  if (ph === 'focus' || S.bsnd) { run ? soundOn() : soundOff(); }
  draw();
}
function stop() { run = false; setPhase('idle'); soundOff(); draw(); }
function skip() {
  if (ph === 'idle') return;
  if (ph === 'focus') { toBreak(false); } else { setPhase('idle'); run = false; soundOff(); draw(); }
}
function toBreak(count) {
  if (count) T().n++;
  S.cyc++; setPhase(S.cyc % 4 === 0 ? 'long' : 'break'); run = true; last = Date.now(); keep(); sync();
  if (!S.bsnd) soundOff();
  window.dispatchEvent(new Event('gc:break'));
  draw();
}
function tick() {
  const now = Date.now(), dt = Math.min(2, (now - last) / 1000); last = now;
  const vis = document.visibilityState === 'visible', ex = hidden();
  if (pill) pill.hidden = !!ex;
  if (yt && ex) { ytOff(false); yt.hidden = true; }
  if (run && ex && !au.paused) soundOff(true);
  if (run && vis && !ex) {
    left -= dt; if (ph === 'focus') { T().s += dt; const ct = S.tasks.find((x) => x.id === S.cur); if (ct) ct.s = (ct.s || 0) + dt; if (++saveN % 20 === 0) keep(); }
    if (left <= 0) {
      if (ph === 'focus') { chime(3); toBreak(true); }
      else { chime(2); const a = S.auto; setPhase('idle'); run = false; soundOff(); draw(); if (a) start(); }
      return;
    }
  }
  draw(true);
}
document.addEventListener('visibilitychange', () => {
  last = Date.now(); if (document.visibilityState !== 'visible') keep();
  if (document.visibilityState !== 'visible') { if (!au.paused) au.pause(); }
  else if (run && !hidden() && (ph === 'focus' || S.bsnd)) soundOn();
});

/* ===== الواجهة ===== */
let pill = null;
const CIRC = 2 * Math.PI * 21;
function mkPill() {
  pill = document.createElement('button'); pill.type = 'button'; pill.className = 'pmp'; pill.setAttribute('aria-label', 'مؤقّت الدراسة'); pill.hidden = true;
  pill.innerHTML = '<svg viewBox="0 0 50 50" width="38" height="38"><circle cx="25" cy="25" r="21" class="pmb"/><circle cx="25" cy="25" r="21" class="pmr" stroke-dasharray="' + CIRC.toFixed(1) + '" stroke-dashoffset="0" transform="rotate(-90 25 25)"/></svg><span class="pmt"></span>';
  document.body.appendChild(pill);
  const place = () => { const w = innerWidth, h = innerHeight, z = 38; pill.style.left = Math.round(Math.min(w - z - 6, Math.max(6, S.x * w - z / 2))) + 'px'; pill.style.top = Math.round(Math.min(h - z - 6, Math.max(70, S.y * h - z / 2))) + 'px'; };
  place(); addEventListener('resize', place);
  let d = null;
  pill.addEventListener('pointerdown', (e) => { e.preventDefault(); d = { x: e.clientX, y: e.clientY, m: false }; try { pill.setPointerCapture(e.pointerId); } catch (x) {} });
  pill.addEventListener('pointermove', (e) => { if (!d) return; if (!d.m && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return; d.m = true; S.x = e.clientX / innerWidth; S.y = e.clientY / innerHeight; place(); });
  pill.addEventListener('pointerup', () => { if (!d) return; const m = d.m; d = null; if (m) keep(); else panel ? closePanel() : openPanel(); });
  pill.addEventListener('pointercancel', () => { d = null; });
}
function draw(light) {
  if (!pill) return;
  const t = pill.querySelector('.pmt'), r = pill.querySelector('.pmr');
  pill.className = 'pmp ' + ph + (run ? ' run' : '');
  const tv = ph === 'idle' ? '▶' : fmt(left); if (t.textContent !== tv) t.textContent = tv;
  r.style.strokeDashoffset = ph === 'idle' ? 0 : (CIRC * (1 - Math.max(0, left) / total)).toFixed(1);
  if (!panel) return;
  const set = (sel, v) => { const e = panel.querySelector(sel); if (e && e.textContent !== v) e.textContent = v; };
  set('.pmph', PH[ph] + (ph !== 'idle' && !run ? ' (متوقّف)' : ''));
  set('.pmbig', fmt(left));
  set('[data-go]', ph === 'idle' ? '▶ ابدأ' : run ? '⏸ إيقاف مؤقّت' : '▶ تابع');
  set('.pmst', 'اليوم: ' + hm(T().s) + ' دراسة · ' + T().n + ' جلسة');
  if (!light && panel.querySelector('.pmsx:not([hidden])')) stats();
  if (!light) {
    panel.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('a', b.dataset.mode === S.mode));
    panel.querySelectorAll('[data-snd]').forEach((b) => b.classList.toggle('a', b.dataset.snd === S.snd));
  }
}
function stats() {
  const x = panel && panel.querySelector('.pmsx'); if (!x) return;
  const days = []; for (let i = 6; i >= 0; i--) { const k = dayKey(i), e = S.hist[k] || { s: 0, n: 0 }; days.push({ k, s: e.s, i }); }
  let week = 0, all = 0, sess = 0, best = 0, streak = 0;
  days.forEach((d) => { week += d.s; });
  Object.keys(S.hist).forEach((k) => { all += S.hist[k].s; sess += S.hist[k].n; if (S.hist[k].s > best) best = S.hist[k].s; });
  for (let i = S.hist[dayKey(0)] && S.hist[dayKey(0)].s >= 60 ? 0 : 1; ; i++) { const e = S.hist[dayKey(i)]; if (e && e.s >= 60) streak++; else break; if (i > 400) break; }
  const mx = Math.max(1800, ...days.map((d) => d.s)), names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  x.innerHTML = '<div class="pmbars">' + days.map((d) => { const dt = new Date(); dt.setDate(dt.getDate() - d.i); return '<div class="pmbar"><i style="height:' + Math.max(3, Math.round(d.s / mx * 60)) + 'px"' + (d.i === 0 ? ' class="t"' : '') + '></i><b>' + (d.s >= 60 ? Math.round(d.s / 60) : '·') + '</b><small>' + names[dt.getDay()].slice(0, 3) + '</small></div>'; }).join('') + '</div>' +
    '<div class="pmgrid"><div><b>' + hm(T().s) + '</b>اليوم</div><div><b>' + hm(week) + '</b>آخر 7 أيام</div><div><b>' + hm(all) + '</b>المجموع</div><div><b>' + streak + '</b>أيام متتالية</div><div><b>' + sess + '</b>جلسة مكتملة</div><div><b>' + hm(best) + '</b>أفضل يوم</div></div>' +
    '<div class="pmnote">يُحفظ الوقت على هذا الجهاز ويتراكم بين الجلسات والأيام. الأعمدة بالدقائق.</div>';
}
/* ===== المهام والدروس ===== */
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function curLesson() {
  const m = /^#\/c\/([^\/?]+)/.exec(location.hash || ''); if (!m) return null;
  const q = (sel) => { const e = document.querySelector(sel); return e ? e.textContent.trim() : ''; };
  const en = q('.pvttl b.lat') || q('.ctx .en') || q('#view h1 .lat'), ar = q('.pvttl small') || q('.ctx .ar') || q('#view h1 .ar');
  return { t: [en, ar].filter(Boolean).join(' — ') || 'الدرس الحالي', h: '#/c/' + m[1] };
}
function addTask(t, h) {
  t = (t || '').trim().slice(0, 120); if (!t) return;
  if (h && S.tasks.some((x) => x.h === h && !x.d)) { const o = S.tasks.find((x) => x.h === h && !x.d); S.cur = o.id; keep(); return; }
  const id = 't' + Date.now().toString(36) + Math.floor(Math.random() * 99);
  S.tasks.unshift({ id, t, h: h || '', d: 0, s: 0 }); if (S.tasks.length > 60) S.tasks.length = 60;
  keep();
}
function tasksUI() {
  const box = panel && panel.querySelector('.pmtl'); if (!box) return;
  const L = S.tasks.slice().sort((a, b) => a.d - b.d);
  box.innerHTML = L.length ? L.map((x) => '<div class="pmti' + (x.d ? ' d' : '') + (x.id === S.cur ? ' c' : '') + '" data-id="' + x.id + '">' +
    '<button type="button" class="pmck" data-tdone aria-label="إنجاز">' + (x.d ? '✓' : '') + '</button>' +
    '<button type="button" class="pmtt" data-tsel>' + esc(x.t) + '<small>' + (x.id === S.cur ? '● قيد الدراسة · ' : '') + (x.s >= 30 ? hm(x.s) : 'لم يبدأ') + '</small></button>' +
    (x.h ? '<button type="button" class="pmlk" data-tgo aria-label="فتح الدرس">↗</button>' : '') +
    '<button type="button" class="pmdl" data-tdel aria-label="حذف">✕</button></div>').join('') : '<div class="pmnote">لا مهام بعد. أضف مهمة أو افتح درسًا ثم اضغط «+ الدرس الحالي».</div>';
  const c = S.tasks.find((x) => x.id === S.cur), cl = panel.querySelector('.pmcur');
  if (cl) cl.textContent = c ? '🎯 الآن: ' + c.t : '';
}
function closePanel() { if (panel) { panel.remove(); panel = null; } }
function openPanel() {
  panel = document.createElement('div'); panel.className = 'pmd'; panel.dir = 'rtl';
  const sounds = SOUNDS.length ? '<div class="pml">أصوات التركيز</div><div class="pmc"><button type="button" data-snd="">بدون</button>' + SOUNDS.map((x) => '<button type="button" data-snd="' + sKey(x) + '">' + x.n + (x.y ? '<small>يوتيوب</small>' : '') + '</button>').join('') + '</div>' +
    '<div class="pmv"><span>🔈</span><input type="range" min="0" max="100" value="' + Math.round(S.vol * 100) + '" data-vol aria-label="الصوت"><span>🔊</span></div>' +
    '<label class="pmtg"><input type="checkbox" data-bsnd' + (S.bsnd ? ' checked' : '') + '>استمرار الصوت وقت الاستراحة</label>' : '';
  panel.innerHTML = '<button type="button" class="pmx" data-x aria-label="إغلاق">✕</button><div class="pmph"></div><div class="pmbig"></div><div class="pmcur"></div>' +
    '<div class="pmc"><button type="button" class="pmgo" data-go></button><button type="button" data-skip>⏭ تخطّي</button><button type="button" data-stop>■ إنهاء</button></div>' +
    '<div class="pml">النمط</div><div class="pmc">' + Object.keys(MODES).map((k) => '<button type="button" data-mode="' + k + '">' + MODES[k].n + '<small>' + MODES[k].f + '/' + MODES[k].b + '</small></button>').join('') + '</div>' +
    sounds + '<label class="pmtg"><input type="checkbox" data-auto' + (S.auto ? ' checked' : '') + '>ابدأ الجلسة التالية تلقائيًّا</label><div class="pmst"></div><button type="button" class="pmsb" data-tasks>📝 مهامي والدروس التي سأقرؤها</button><div class="pmtk" hidden><div class="pmta"><input type="text" class="pmin" maxlength="120" placeholder="مهمة أو درس… (مثال: مراجعة Mitose)" aria-label="مهمة جديدة"><button type="button" data-tadd>＋</button></div><button type="button" class="pmsb" data-tcur>+ الدرس الحالي</button><div class="pmtl"></div></div><button type="button" class="pmsb" data-stats>📊 إحصائيات دراستي</button><div class="pmsx" hidden></div>';
  document.body.appendChild(panel); draw(); tasksUI();
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-x')) closePanel();
    else if (t.hasAttribute('data-go')) toggle();
    else if (t.hasAttribute('data-skip')) skip();
    else if (t.hasAttribute('data-stop')) stop();
    else if (t.hasAttribute('data-tasks')) { const x = panel.querySelector('.pmtk'); x.hidden = !x.hidden; if (!x.hidden) tasksUI(); }
    else if (t.hasAttribute('data-tadd')) { const i = panel.querySelector('.pmin'); addTask(i.value); i.value = ''; tasksUI(); }
    else if (t.hasAttribute('data-tcur')) { const l = curLesson(); if (l) { addTask(l.t, l.h); tasksUI(); } else { const i = panel.querySelector('.pmin'); i.placeholder = 'افتح درسًا أولًا ثم ارجع'; } }
    else if (t.closest('.pmti')) {
      const id = t.closest('.pmti').dataset.id, k = S.tasks.find((x) => x.id === id); if (!k) return;
      if (t.hasAttribute('data-tdone')) { k.d = k.d ? 0 : 1; if (k.d && S.cur === id) S.cur = ''; }
      else if (t.hasAttribute('data-tsel')) { S.cur = S.cur === id ? '' : id; k.d = 0; }
      else if (t.hasAttribute('data-tdel')) { S.tasks = S.tasks.filter((x) => x.id !== id); if (S.cur === id) S.cur = ''; }
      else if (t.hasAttribute('data-tgo')) { closePanel(); location.hash = k.h; return; }
      keep(); tasksUI();
    }
    else if (t.hasAttribute('data-stats')) { const x = panel.querySelector('.pmsx'); x.hidden = !x.hidden; if (!x.hidden) stats(); }
    else if (t.dataset.mode) { S.mode = t.dataset.mode; keep(); if (ph === 'idle') { setPhase('idle'); } draw(); }
    else if (t.hasAttribute('data-snd')) { S.snd = t.dataset.snd; keep(); if (run && (ph === 'focus' || S.bsnd)) { au.pause(); S.snd ? soundOn() : 0; } else if (!S.snd) soundOff(true); draw(); }
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('pmin')) { addTask(e.target.value); e.target.value = ''; tasksUI(); } });
  panel.addEventListener('input', (e) => { if (e.target.hasAttribute('data-vol')) { S.vol = e.target.value / 100; try { au.volume = S.vol; } catch (x) {} ytCmd('setVolume', [Math.round(S.vol * 100)]); keep(); } });
  panel.addEventListener('change', (e) => {
    if (e.target.hasAttribute('data-auto')) { S.auto = e.target.checked; keep(); }
    if (e.target.hasAttribute('data-bsnd')) { S.bsnd = e.target.checked; keep(); }
  });
}

fetch('sounds.json?v=' + (V)).then((r) => r.json()).then((j) => { if (Array.isArray(j)) SOUNDS = j.filter((x) => x && (x.f || x.y) && x.n); }).catch(() => {});
mkPill(); setPhase('idle'); setInterval(tick, 500);
