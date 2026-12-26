// Gues Chemi: دخول Google ← القبول ← حد الأجهزة ← الدروس نصاً، الكيسيام، الامتحان التجريبي، المراجعة، البحث، التقدّم.
import {
  watchUser, signIn, signOutUser, getAccess, sendRequest, loadManifest, getImage,
  loadProgress, saveProgress, getDevices, addDevice, watchManifest, loadSubjects, configMissing,
  YEAR, YEAR_EXPLICIT, YEAR_AR, YEAR_EN, hasYear, switchYear, loadNotes, saveNotes, loadMedia, saveMedia, listChats, saveChat, delChat, cacheDoc, sendReport, fsRecover, lastAuthErr, refreshAuth, healSite, freshReload
} from './firebase.js?v=170';
import { mountPdf } from './pdfv.js?v=170';
import { fmt, typeset } from './rich.js?v=170';
import { theme, subjIcon, subjMotif, chArt } from './art.js?v=170';
import './adhkar.js?v=170';
import './pomodoro.js?v=170';
import './quranremind.js?v=170';
import { startTour, tourActive, TOUR_V, savedStep, guideHTML } from './guide.js?v=170';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIEW = $('#view'), GATE = $('#gate'), SIDE = $('#side');
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const now = () => Date.now();
const DAY = 86400000;
const norm = (s) => String(s || '').split('').sort().join('');
// حالة إجابة: ok كاملة · pa صحيحة جزئياً (لا اقتراح خاطئ لكن ينقص صحيح) · ko اختار اقتراحاً خاطئاً
const qst = (s, ans) => { s = norm(s); const a = norm(ans); if (!s) return ''; if (s === a) return 'ok'; return a && s.split('').every((c) => a.indexOf(c) >= 0) ? 'pa' : 'ko'; };
const chipOf = (x, k) => !x ? '' : x.ok ? 'ok' : (qst(x.s, ITEMS[k] && ITEMS[k].q.ans) || 'ko');
const KIND_AR = { official: 'رسمي', proposed: 'مقترح' };
const SR_DAYS = [1, 2, 4, 8, 16];
const EXAM_MAX = { 20: 30, 40: 60, 60: 90, 80: 120, 100: 150 };   // minutes
const PERQ = [30, 60, 90, 120, 150, 180, 240, 300];                 // seconds per question

let PDFV = null;
let me = null, isAdmin = false, M = null, prog = null, KEY = '', ready = false;
let FLOW = {}, ITEMS = {}, SETKEYS = {};
let quizSel = {}, revRes = {}, revLists = {};
let SUBJ = [], MS = {}, CURS = '', MJS = {};
let OTHER_OK = false;                                   // مقبول أيضاً في السنة الأخرى (أو مشرف)
const OTHER_Y = YEAR === 2 ? 1 : 2;
const OTHER_AR = OTHER_Y === 2 ? 'السنة الثانية' : 'السنة الأولى';
const SUBK = YEAR === 2 ? 'gueschemi.y2.subject' : 'gueschemi.subject';   // المادة المختارة، لكل سنة
let CUR = null, cloud = 'off', pushTimer = 0, tick = 0, installEvt = null, renderId = 0;
const TXT = {};
let viewMode = 'text';
try { viewMode = localStorage.getItem('gueschemi.view') === 'orig' ? 'orig' : 'text'; } catch (e) {}
let langMode = 'both';   // لغة الدرس المكتوب: الاثنان · English · العربية
try { const l = localStorage.getItem('gueschemi.lang'); if (l === 'en' || l === 'ar') langMode = l; } catch (e) {}
let qLang = 'both';      // لغة أسئلة الكيسيام: الاثنان · English · العربية (مستقلة عن لغة الدرس)
try { const l = localStorage.getItem('gueschemi.qlang'); if (l === 'en' || l === 'ar') qLang = l; } catch (e) {}

/* =================================================================
   التقدّم: محفوظ في المتصفح + في حساب الطالب
   ================================================================= */
const cn = (ch) => (ch && (ch.num || ch.id)) || '';
const chT = (ch) => (ch && ch.part === 'tp' ? 'TP ' : 'CH ') + cn(ch);   // «CH 3» للدروس، «TP 3» للأعمال التطبيقية
const allCh = () => SUBJ.reduce((a, x) => a.concat(MS[x.key] ? MS[x.key].chapters : []), []);
const chById = (id) => allCh().find((c) => c.id === id) || { id: id };
const inS = (k) => !!(ITEMS[k] && ITEMS[k].ch.sub === CURS);
const subj = (key) => SUBJ.find((x) => x.key === (key || CURS)) || { key: '', en: 'General Chemistry', ar: 'الكيمياء العامة' };
// لون وزخرفة المادة الحالية على كامل الموقع
function applyTheme() {
  const t = theme(CURS), r = document.documentElement.style;
  document.documentElement.dataset.subj = CURS || 'gen';
  r.setProperty('--sa', t.a); r.setProperty('--sb', t.b); r.setProperty('--sc', t.c); r.setProperty('--motif', subjMotif(CURS));
}
function setSubject(key) {
  if (!MS[key] || (key === CURS && M === MS[key])) return;
  CURS = key; M = MS[key]; applyTheme();
  try { localStorage.setItem(SUBK, key); } catch (e) {}
  IDX = null; exForm = null; revLists = {}; revRes = {};
  const sm = $('.brand small'); if (sm) sm.textContent = subj().en + ' · ' + YEAR_EN + ' Pharmacy';
  M.chapters.forEach((ch) => { chText(ch).catch(() => {}); chFlash(ch).catch(() => {}); });
}
function blank() { return { v: 4, r: {}, a: {}, f: {}, sr: {}, fc: {}, last: '', lastT: 0, exam: null, hist: [], bk: { run: null, h: [] }, tour: 0 }; }
function upgrade(p) {
  if (!p || typeof p !== 'object') return blank();
  const out = blank();
  if (p.v >= 3) return Object.assign(out, p, { v: 4, r: p.r || {}, a: p.a || {}, f: p.f || {}, sr: p.sr || {}, fc: p.fc || {}, hist: p.hist || [], bk: p.bk && typeof p.bk === 'object' ? { run: p.bk.run || null, h: Array.isArray(p.bk.h) ? p.bk.h : [] } : { run: null, h: [] } });
  out.r = p.r || {}; out.last = p.last || '';
  Object.keys(p.q || {}).forEach((s) => Object.keys(p.q[s] || {}).forEach((n) => { const x = p.q[s][n]; if (x && x.s) out.a[s + n] = { s: x.s, ok: !!x.ok, t: 1 }; }));
  return out;
}
function readLocal() {
  try {
    const raw = localStorage.getItem(KEY) || (YEAR === 1 ? localStorage.getItem('gueschemi.v3:' + me.email) || localStorage.getItem('gueschemi.v2:' + me.email) : null);
    return raw ? upgrade(JSON.parse(raw)) : blank();
  } catch (e) { return blank(); }
}
function tOf(x) { return x && typeof x === 'object' ? (x.t || 0) : (x ? 1 : 0); }
function mergeMap(a, b) {
  const o = Object.assign({}, a);
  Object.keys(b || {}).forEach((k) => { if (!(k in o) || tOf(b[k]) > tOf(o[k])) o[k] = b[k]; });
  return o;
}
function merge(a, b) {
  if (!b) return a;
  const o = blank();
  o.r = mergeMap(a.r, b.r); o.a = mergeMap(a.a, b.a); o.f = mergeMap(a.f, b.f); o.sr = mergeMap(a.sr, b.sr); o.fc = mergeMap(a.fc, b.fc);
  const L = (a.lastT || 0) >= (b.lastT || 0) ? a : b; o.last = L.last; o.lastT = L.lastT || 0;
  const H = {}; (a.hist || []).concat(b.hist || []).forEach((h) => { if (h && h.id) H[h.id] = h; });
  o.hist = Object.keys(H).map((k) => H[k]).sort((x, y) => y.end - x.end).slice(0, 20);
  const E = [a.exam, b.exam].filter(Boolean).sort((x, y) => (y.t || y.start) - (x.t || x.start))[0] || null;
  o.exam = E && !H[E.id] ? E : null;
  const ba = a.bk || {}, bb = b.bk || {}, BH = {};   // بنك الامتحانات: كل المحاولات من الجهازين + الامتحان الجاري الأحدث
  (ba.h || []).concat(bb.h || []).forEach((h) => { if (h && h.aid) BH[h.aid] = h; });
  const BR = [ba.run, bb.run].filter(Boolean).sort((x, y) => (y.t || y.start) - (x.t || x.start))[0] || null;
  o.tour = Math.max(a.tour || 0, b.tour || 0);   // الجولة التعريفية: تكفي مرة واحدة على أي جهاز
  o.bk = { h: Object.keys(BH).map((k) => BH[k]).sort((x, y) => y.end - x.end).slice(0, 60), run: BR && !BH[BR.aid] ? BR : null };
  return o;
}
// بعد إعادة ترقيم مادة (أسئلة/صفحات جديدة أُدخلت بين القديمة): ننقل تقدّم الطالب إلى الأرقام الجديدة، مرة واحدة لكل نسخة (علامة في prog.r)
function migrate(p) {
  if (!p) return p;
  // prev: نقلات سابقة (الأقدم أولاً) لمن لم يفتح الموقع بين نسختين
  SUBJ.forEach((sj) => { const m0 = MS[sj.key] && MS[sj.key].mv; (m0 ? (m0.prev || []).concat([m0]) : []).forEach((mv) => {
    if (!mv || !mv.id) return;
    const mk = '_mv_' + mv.id; if (p.r[mk]) return;
    const Q = mv.q || {}, PG = mv.p || {};
    const qk = (k) => (Object.prototype.hasOwnProperty.call(Q, k) ? Q[k] : k);
    const fk = (k) => (k[0] === 'p' && PG[k.slice(1)] ? 'p' + PG[k.slice(1)] : qk(k));
    const rk = (k) => PG[k] || k;
    const remap = (m, f) => { const o = {}; Object.keys(m || {}).forEach((k) => { const nk = f(k); if (!(nk in o) || tOf(m[k]) > tOf(o[nk])) o[nk] = m[k]; }); return o; };
    p.a = remap(p.a, qk); p.sr = remap(p.sr, qk); p.f = remap(p.f, fk); p.r = remap(p.r, rk);
    const ex = (e) => { if (!e || !e.keys) return; e.keys = e.keys.map(qk); ['ans', 'flag', 'lock'].forEach((f) => { if (e[f]) e[f] = remap(e[f], qk); }); };
    ex(p.exam); (p.hist || []).forEach(ex);
    if (p.last) p.last = String(p.last).replace(/\/p\/(\d+)/, (x, n) => '/p/' + rk(n));
    p.r[mk] = { t: 1 };
  }); });
  return p;
}
// نفس الشيء لملاحظات الطالب على الدرس PDF (المفاتيح = رقم الصفحة في ملف الدرس)
function noteMig(ch, d) {
  const K = ch && ch.mvk; if (!d || !d.p || !K || d.pm === ch.mvid) return d;
  const f = (k) => (/^\d+$/.test(String(k)) && K[k] != null ? String(K[k]) : k);
  const P = {}; Object.keys(d.p).forEach((k) => { const nk = f(k); P[nk] = (P[nk] || []).concat(d.p[k]); }); d.p = P;
  if (d.x) { const X = {}; Object.keys(d.x).forEach((k) => { const nk = f(k); X[nk] = (X[nk] || []).concat(d.x[k]); }); d.x = X; }
  if (d.oc) { const O = {}; Object.keys(d.oc).forEach((k) => { O[f(k)] = d.oc[k]; }); d.oc = O; }
  if (d.bm) d.bm = d.bm.map(f).filter((k, i, a) => a.indexOf(k) === i);
  (d.tr || []).forEach((e) => { if (e.kind === 'page' && e.after != null) e.after = +f(e.after); if (e.kind === 'erase' && e.k != null) e.k = f(e.k); });
  d.pm = ch.mvid;
  return d;
}
function save(immediate) {
  try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) {}
  if (cloud === 'off') return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, immediate ? 0 : 2500);
}
async function push() {
  clearTimeout(pushTimer); pushTimer = 0;
  if (!me || cloud === 'off') return;
  try { await saveProgress(me.email, JSON.stringify(prog)); cloud = 'on'; } catch (e) { cloud = 'err'; }
  const s = $('[data-cloud]'); if (s) s.outerHTML = cloudBadge();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pushTimer) push(); });
function cloudBadge() {
  return cloud === 'on' ? '<small data-cloud class="cl on">☁ محفوظ في حسابك على كل أجهزتك</small>'
    : cloud === 'err' ? '<small data-cloud class="cl err">⚠ تعذّرت المزامنة، التقدّم محفوظ على هذا الجهاز</small>'
      : '<small data-cloud class="cl">محفوظ على هذا الجهاز</small>';
}

const res = (key) => { const x = prog.a[key]; return x && !x.d && x.s ? x : null; };
// سؤال بلا تصحيح في الملف الأصلي: يُعرض للتدريب لكن لا يُحسب صحيحاً أو خاطئاً ولا يدخل الامتحان
const isOpen = (key) => !!(ITEMS[key] && !ITEMS[key].q.ans);
const isFav = (id) => { const x = prog.f[id]; return !!(x && x.on); };
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
function srUpdate(key, ok, reviewing) {
  const cur = prog.sr[key];
  if (!ok) { prog.sr[key] = { b: 0, due: startOfDay(now()) + DAY, t: now() }; return; }
  if (!cur || cur.done) return;
  if (!reviewing && cur.due > now()) return;
  const b = cur.b + 1;
  prog.sr[key] = b >= SR_DAYS.length ? { b: b, done: 1, t: now() } : { b: b, due: startOfDay(now()) + SR_DAYS[b] * DAY, t: now() };
}
function setRes(key, s, reviewing) {
  if (isOpen(key)) { prog.a[key] = { s: s, ok: false, open: 1, t: now() }; return null; }
  const ok = s === norm(ITEMS[key].q.ans);
  prog.a[key] = { s: s, ok: ok, t: now() };
  srUpdate(key, ok, reviewing);
  return ok;
}
function clearRes(key) { if (prog.a[key]) prog.a[key] = { d: 1, t: now() }; }
const dueKeys = () => Object.keys(prog.sr).filter((k) => inS(k) && prog.sr[k] && !prog.sr[k].done && prog.sr[k].due <= now());
const readP = (n) => !!prog.r[n];
const sk = (cid, kind) => 'c' + cid + kind[0];
function chStats(ch) {
  const pages = FLOW[ch.id], read = pages.filter((p) => readP(p.n)).length;
  let qn = 0, qa = 0, qok = 0;
  ch.qcm.forEach((set) => SETKEYS[sk(ch.id, set.key)].forEach((k) => { if (isOpen(k)) return; qn++; const x = res(k); if (x) { qa++; if (x.ok) qok++; } }));
  return { pages: pages.length, read: read, qn: qn, qa: qa, qok: qok };
}
const wrongKeys = (cid) => Object.keys(ITEMS).filter((k) => (cid ? ITEMS[k].ch.id === cid : inS(k)) && !isOpen(k) && res(k) && !res(k).ok);
const favKeys = () => Object.keys(ITEMS).filter((k) => inS(k) && isFav(k));
const favPages = () => { const out = []; M.chapters.forEach((ch) => FLOW[ch.id].forEach((p) => { if (isFav('p' + p.n)) out.push({ ch: ch, p: p }); })); return out; };

/* =================================================================
   النصوص (دروس + كيسيام) تُحمَّل عند الحاجة
   ================================================================= */
function chText(ch) {
  if (!ch.text) return Promise.resolve(null);
  if (!TXT[ch.id]) TXT[ch.id] = getImage(ch.text).then((s) => JSON.parse(s)).catch((e) => { delete TXT[ch.id]; throw e; });
  return TXT[ch.id];
}
const FCD = {};
function chFlash(ch) {
  if (!ch.flash) return Promise.resolve(null);
  if (!FCD[ch.id]) FCD[ch.id] = getImage(ch.flash).then((s) => { const L = JSON.parse(s).cards || []; FCARDS[ch.id] = L; return L; }).catch((e) => { delete FCD[ch.id]; FCARDS[ch.id] = null; throw e; });
  return FCD[ch.id];
}
function qText(key) { return chText(ITEMS[key].ch).then((t) => t && t.q[key]); }

/* =================================================================
   شاشات الدخول
   ================================================================= */
function gate(inner) {
  ready = false; VIEW.hidden = true; VIEW.innerHTML = ''; SIDE.hidden = true; $('#menuBtn').hidden = true; $('#searchBtn').hidden = true; closeSide();
  GATE.hidden = false;
  GATE.innerHTML = '<div class="gate"><div class="card"><img class="gate-logo" src="logo.webp" alt="" width="96" height="96"><p class="kick">GUES CHEMI</p>' + inner + '</div></div>';
  window.scrollTo(0, 0);
}
const acts = (a) => '<p class="acts">' + a + '</p>';
const LOGIN_FAIL = 'لم يكتمل الدخول. افتح الموقع في متصفح Chrome نفسه (وليس من داخل تطبيق آخر) ثم أعد المحاولة.';
// من سبق له الدخول على هذا المتصفح: نذكّره بحسابه، ونعرض رمز السبب إن وُجد (للمشرف)
function lastNote() {
  let m = ''; try { m = localStorage.getItem('gc_last') || ''; } catch (e) {}
  const c = m ? lastAuthErr() : '';
  return (m ? '<p class="small">آخر حساب دخلت به هنا: <bdi class="lat" dir="ltr">' + esc(m) + '</bdi>. اختر الحساب نفسه.</p>' : '') +
    (inApp() ? '<p class="err">أنت تفتح الموقع من داخل تطبيق. افتحه في Chrome أو Safari من ⋮ ← «فتح في المتصفح».</p>' : '') +
    '<p class="small lat" dir="ltr">' + esc((c ? c + ' · ' : '') + 'v' + APP_V) + '</p>';
}
function gLogin(msg) {
  if (configMissing) return gate('<h1>الموقع غير مُهيّأ بعد</h1><p>الصق إعدادات Firebase في الملف <b class="lat">firebase-config.js</b>.</p>');
  gate('<h1>' + (YEAR_EXPLICIT ? YEAR_AR + ' صيدلة' : 'دروس الصيدلة') + '</h1><p>الدروس والكيسيام متاحة للطلبة المقبولين فقط. سجّل الدخول بحساب Google.</p>' +
    (msg ? '<p class="err" role="alert">' + esc(msg) + '</p>' : '') +
    acts('<button type="button" class="btn pri g" data-act="login"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>الدخول بحساب Google</button>') + lastNote());
}
// لا طلبات وصول من الموقع: الطالب يراسل المشرف ببريده، والمشرف يضيفه يدوياً في صفحة الإدارة (للسنة الصحيحة)
function gRequest(u) {
  gate('<h1>مرحباً ' + esc((u.name || '').split(' ')[0]) + '</h1><p>حسابك غير مفعّل بعد. للاشتراك في الموقع راسل المشرف وأرسل له بريدك هذا، واذكر سنتك (الأولى أو الثانية صيدلة):</p>' +
    '<p class="mailbox"><bdi class="lat" dir="ltr">' + esc(u.email) + '</bdi></p>' + otherYearNote() +
    acts('<button type="button" class="btn pri" data-act="copymail" data-mail="' + esc(u.email) + '">📋 نسخ البريد</button><button type="button" class="btn" data-act="recheck">تحقّق من جديد</button><button type="button" class="btn" data-act="logout">خروج</button>') +
    '<p class="small">بعد أن يفعّل المشرف حسابك، اضغط «تحقّق من جديد».</p>');
}
const gPending = gRequest;
function otherYearNote() { return OTHER_OK ? '<p class="small">حسابك مقبول في <b>' + OTHER_AR + '</b>: <a href="?y=' + OTHER_Y + '">افتح ' + OTHER_AR + ' ←</a></p>' : ''; }
function gDevices(d) {
  const left = swapLeft(d), can = left === 0;
  const list = (d && d.ids || []).map((id) => { const x = (d.info || {})[id] || {}; const seen = x.ls || x.t;
    return '<li><b>' + esc(x.name || 'جهاز') + '</b> <small class="lat">' + (seen ? new Date(seen).toLocaleDateString('fr-DZ') : '') + '</small>' +
      (can ? ' <button type="button" class="btn sm" data-act="swapdev" data-id="' + esc(id) + '">استبدله بهذا الجهاز</button>' : '') + '</li>'; }).join('');
  gate('<h1>هذا الحساب مستعمل على جهازين</h1><p>كل حساب يعمل على <b>جهازين فقط</b>. هذا الجهاز (<b>' + esc(deviceName()) + '</b>) ليس منهما:</p><ul class="devl">' + list + '</ul>' +
    (inApp() ? '<p class="err">أنت تفتح الموقع من داخل تطبيق (فيسبوك/ماسنجر/إنستغرام…). افتحه في متصفح الهاتف (Chrome أو Safari) من ⋮ ← «فتح في المتصفح».</p>' : '') +
    (can ? '<p>إن كان هذا هاتفك أو حاسوبك الجديد، اضغط <b>«استبدله بهذا الجهاز»</b> بجانب الجهاز الذي لم تعد تستعمله. يمكنك فعل هذا مرة كل ' + SWAP_DAYS + ' يوماً.</p>'
      : '<p>استبدلت جهازاً مؤخراً؛ يمكنك الاستبدال مرة أخرى بعد <b>' + Math.ceil(left / 864e5) + ' يوم</b>، أو اطلب من المشرف «إعادة تعيين الأجهزة».</p>') +
    acts('<button type="button" class="btn pri" data-act="recheck">تحقّق من جديد</button><button type="button" class="btn" data-act="logout">خروج</button>'));
}
function gError(msg, extra) {
  if (/INTERNAL ASSERTION FAILED|Unexpected state/i.test(String(msg)) && !(extra === 'nofix')) { gate('<h1>لحظة…</h1><p>نصلح ذاكرة الموقع على هذا الجهاز ثم يُعاد التحميل تلقائياً.</p>'); fsRecover().then((ok) => { if (ok === false) gError('تعذّر إصلاح ذاكرة المتصفح تلقائياً. امسح بيانات الموقع من إعدادات المتصفح (🔒 بجانب العنوان ← بيانات الموقع ← حذف) ثم ادخل من جديد.', 'nofix'); }); return; }
  if (extra === 'nofix') extra = '';
  gate('<h1>تعذّر الدخول</h1><p class="err" role="alert">' + esc(msg) + '</p>' + (extra || '') +
    acts('<button type="button" class="btn pri" data-act="recheck">حاول مرة أخرى</button><button type="button" class="btn" data-act="logout">خروج</button>'));
}
function friendly(err) {
  const c = err && err.code;
  if (c === 'permission-denied') return 'ليست لديك صلاحية قراءة هذا المحتوى بعد.';
  if (c === 'auth/network-request-failed' || c === 'unavailable') return 'لا يوجد اتصال بالإنترنت.';
  if (c === 'timeout' || c === 'auth/timeout') return 'الاتصال بطيء جداً الآن. اضغط «حاول مرة أخرى».';
  if (c === 'auth/unauthorized-domain') return 'عنوان الموقع غير مضاف في Firebase (Authorized domains).';
  return (err && err.message) ? err.message : 'حدث خطأ غير متوقع.';
}
function renderUser() {
  const u = $('#user');
  if (!me) { u.innerHTML = ''; return; }
  const ini = esc((me.name || me.email).trim().charAt(0).toUpperCase());
  u.innerHTML = (installEvt ? '<button type="button" class="chip inst" data-act="install">⤓ ثبّت التطبيق</button>' : '') +
    (isAdmin && ready ? '<a class="chip" href="admin.html?y=' + YEAR + '">الإدارة</a>' : '') +
    (ready ? dlChip() : '') +
    '<span class="av" title="' + esc(me.email) + '">' + ini + '</span>' +
    '<button type="button" class="chip" data-act="logout">خروج</button>';
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderUser(); });
window.addEventListener('appinstalled', () => { installEvt = null; renderUser(); });
if ('serviceWorker' in navigator) { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); }); }

try { if (/[?&]r=\d/.test(location.search)) history.replaceState(null, '', location.search.replace(/&r=\d+/, '') + location.hash); } catch (e) {}
/* ---------- التحديث التلقائي: كل طالب يحصل على آخر نسخة من الموقع ---------- */
const APP_V = 170;
async function checkUpdate(boot) {
  let j = null;
  try { const r = await fetch('version.json?t=' + now(), { cache: 'no-store' }); if (r.ok) j = await r.json(); } catch (e) { return; }
  if (!j || !(j.v > APP_V)) return;
  let tried = 0; try { tried = +sessionStorage.getItem('gueschemi.upd') || 0; } catch (e) {}
  if ((boot || !ready || safeNow()) && tried < j.v) { try { sessionStorage.setItem('gueschemi.upd', String(j.v)); } catch (e) {} if (pushTimer) { try { await push(); } catch (e) {} } freshReload(); return; }
  updPending = tried < j.v;
  if (!$('#updbar')) document.body.insertAdjacentHTML('beforeend', '<div class="updbar" id="updbar" role="status"><span>نسخة جديدة من الموقع متاحة</span><button type="button" class="btn sm pri" data-act="update">تحديث الآن</button></div>');
}
// الوقت الآمن للتحديث: لا امتحان جارٍ، لا إجابة مختارة لم تُتحقق، لا جلسة بطاقات، لا كتابة
let updPending = false, pendingM = null, unwatch = null;
function safeNow() {
  if (!ready) return true;
  if (prog && prog.exam) return false;
  if (prog && prog.bk && prog.bk.run) return false;
  if (Object.keys(quizSel).some((k) => quizSel[k] && quizSel[k].length)) return false;
  if (FS && parse().v === 'deck' && FS.i > 0 && FS.i < FS.list.length) return false;
  const a = document.activeElement; if (a && /input|textarea|select/i.test(a.tagName || '')) return false;
  return true;
}
function applyManifest(key, nm) {
  MS[key] = nm; MJS[key] = JSON.stringify(nm); if (key === CURS) M = nm;
  Object.keys(TXT).forEach((k) => delete TXT[k]); Object.keys(FCD).forEach((k) => delete FCD[k]); Object.keys(FCARDS).forEach((k) => delete FCARDS[k]); IDX = null;
  const y = window.scrollY; start(null); window.scrollTo(0, y);
}
function onManifest(key, nm) {
  if (!ready || !nm || !nm.chapters || !nm.chapters.length) return;
  if (JSON.stringify(nm) === MJS[key]) return;
  if (safeNow()) applyManifest(key, nm); else pendingM = { key: key, nm: nm };
}
checkUpdate(true);
setInterval(() => checkUpdate(false), 5 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });

/* ---------- الجهاز ---------- */
const SWAP_DAYS = 15;   // الطالب يستبدل جهازاً بنفسه مرة كل 15 يوماً
function getCookie(k) { const m = document.cookie.match(new RegExp('(?:^|; )' + k + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
function setCookie(k, v) { try { document.cookie = k + '=' + encodeURIComponent(v) + '; max-age=63072000; path=/; SameSite=Lax; Secure'; } catch (e) {} }
function saveDeviceId(id) { try { localStorage.setItem('gueschemi.device', id); } catch (e) {} setCookie('gcdev', id); }
function deviceId() {
  let id = '';
  try { id = localStorage.getItem('gueschemi.device') || ''; } catch (e) {}
  if (!id) id = getCookie('gcdev');          // نسخة احتياطية إن مُسح التخزين
  if (!id) id = 'd' + Math.random().toString(36).slice(2, 10) + now().toString(36);
  saveDeviceId(id);
  return id;
}
function osName() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPhone/iPad';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/CrOS/.test(ua)) return 'Chromebook';
  if (/Linux/i.test(ua)) return navigator.maxTouchPoints > 0 ? 'Android' : 'Linux';   // Chrome «نسخة سطح المكتب» على الهاتف
  return 'جهاز';
}
function inApp() { const ua = navigator.userAgent || ''; return /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|MicroMessenger|TikTok|Snapchat|; wv\)/i.test(ua); }
function deviceName() {
  const ua = navigator.userAgent || '';
  const br = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg/.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return osName() + (inApp() ? ' · داخل تطبيق' : br ? ' · ' + br : '');
}
/* بصمة الجهاز نفسه (لا تتغيّر بتغيّر المتصفح أو مسح البيانات) */
let FP = null;
function gpuName() {
  try {
    const c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (!g) return '';
    const x = g.getExtension('WEBGL_debug_renderer_info');
    const r = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) || '');
    return r.replace(/ANGLE \(|\)|Direct3D.*$|OpenGL.*$|vs_.*$/gi, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  } catch (e) { return ''; }
}
function fingerprint() {
  if (FP) return FP;
  const w = screen.width || 0, h = screen.height || 0;
  FP = [osName(), Math.min(w, h) + 'x' + Math.max(w, h), Math.round((window.devicePixelRatio || 1) * 100) / 100,
    navigator.hardwareConcurrency || '', gpuName()].join('|');
  return FP;
}
function sameDevice(a, b) {
  if (!a || !b) return false;
  const x = a.split('|'), y = b.split('|');
  if (x[0] !== y[0] || x[1] !== y[1] || x[2] !== y[2]) return false;   // النظام + الشاشة + الكثافة
  if (x[3] && y[3] && x[3] !== y[3]) return false;                    // عدد الأنوية
  if (x[4] && y[4] && x[4] !== y[4]) return false;                    // معالج الرسوم
  return true;
}
let DEV = null;   // آخر وثيقة أجهزة قرأناها
async function checkDevice() {
  let id = deviceId();
  const fp = fingerprint();
  let d = null;
  try { d = await getDevices(me.email); } catch (e) { return { ok: true }; }   // القواعد القديمة: لا نمنع
  DEV = d;
  const ids = (d && d.ids) || [], info0 = (d && d.info) || {};
  // نفس الجهاز بمتصفح آخر أو بعد مسح البيانات: نعيد له معرّفه القديم
  if (ids.indexOf(id) < 0) {
    const m = ids.find((x) => sameDevice((info0[x] || {}).fp, fp));
    if (m) { id = m; saveDeviceId(m); }
  }
  if (ids.indexOf(id) >= 0) {
    const x = info0[id] || {};
    if (x.fp !== fp || !x.ls || now() - x.ls > 864e5) {   // نحدّث البصمة وآخر ظهور (مرة في اليوم)
      const info = Object.assign({}, info0); info[id] = Object.assign({}, x, { name: deviceName(), fp: fp, ls: now() });
      try { await addDevice(me.email, ids, info, d, false); } catch (e) {}
    }
    return { ok: true };
  }
  if (ids.length >= 2) return { ok: false, d: d };
  const info = Object.assign({}, info0); info[id] = { name: deviceName(), t: now(), ls: now(), fp: fp };
  try { await addDevice(me.email, ids.concat([id]), info, d, false); } catch (e) { return { ok: false, d: d }; }
  return { ok: true };
}
function swapLeft(d) {
  const t = d && d.swapAt && d.swapAt.toMillis ? d.swapAt.toMillis() : 0;
  return Math.max(0, t + SWAP_DAYS * 864e5 - now());
}
async function swapDevice(oldId) {
  const d = DEV; if (!d) return onUser(me);
  const id = deviceId(), fp = fingerprint();
  const ids = (d.ids || []).filter((x) => x !== oldId).concat([id]);
  const info = {}; ids.forEach((x) => { if (d.info && d.info[x]) info[x] = d.info[x]; });
  info[id] = { name: deviceName(), t: now(), ls: now(), fp: fp };
  try { await addDevice(me.email, ids, info, d, true); }
  catch (e) { return gError('تعذّر استبدال الجهاز. إن استبدلت جهازاً منذ أقل من ' + SWAP_DAYS + ' يوماً فانتظر، أو اطلب من المشرف «إعادة تعيين الأجهزة».'); }
  onUser(me);
}

/* =================================================================
   المسار الرئيسي
   ================================================================= */
let LOADN = 0;
// لم يظهر المحتوى لطالب مقبول: نصلح الموقع على هاتفه وحدنا (مرحلتان كل نصف ساعة على الأكثر)، دون أن يفعل شيئاً
async function heal(err) {
  const c = String((err && (err.code || err.message)) || '');
  if (isAdmin || ready || navigator.onLine === false || /resource-exhausted|^429/.test(c)) return false;
  let h = null; try { h = JSON.parse(localStorage.getItem('gc_heal') || 'null'); } catch (e) {}
  if (!h || now() - h.t > 18e5) h = { s: 0, t: now() };
  if (h.s >= 2) return false;
  try { const v = await fetch('version.json?t=' + now(), { cache: 'no-store' }); if (!v.ok) return false; } catch (e) { return false; }   // لا إنترنت فعلاً: لا نمسح شيئاً
  h.s++; try { localStorage.setItem('gc_heal', JSON.stringify(h)); if (!localStorage.getItem('gc_heal')) return false; } catch (e) { return false; }
  gate('<h1>لحظة…</h1><p>نجدّد الموقع على هذا الجهاز وحده. لا تغلق الصفحة. دخولك وتقدّمك محفوظان.</p>');
  await healSite(h.s); return true;
}
// المواد وفهارسها: نعيد المحاولة وحدنا عند فشل القراءة، ونحتفظ بالسبب الحقيقي
async function loadAll() {
  let SL = null, err = null; MS = {}; MJS = {};
  const none = new Set(), WAIT = [0, 2500, 6000];
  for (let k = 0; k < WAIT.length; k++) {
    if (k) {
      if (!ready) gate('<p>الاتصال ضعيف، نعيد المحاولة… <span class="lat">' + (k + 1) + ' / ' + WAIT.length + '</span></p>');
      await new Promise((ok) => setTimeout(ok, WAIT[k]));
      if (/permission-denied|unauthenticated/.test((err && err.code) || '')) await refreshAuth().catch(() => {});
    }
    err = null;
    if (!SL) { try { SL = await loadSubjects(); } catch (e) { err = e; continue; } }
    await Promise.all(SL.filter((x) => !MS[x.key] && !none.has(x.key)).map((x) => loadManifest(x.doc).then((m) => {
      if (m && m.chapters && m.chapters.length) { MS[x.key] = m; MJS[x.key] = JSON.stringify(m); } else none.add(x.key);
    }, (e) => { err = e; })));
    if (!err || (k && Object.keys(MS).length)) break;
  }
  return { SL: SL || [], err: err };
}
/* التحقق من قبول الطالب: نعيد المحاولة تلقائياً عند بطء الشبكة. وإن كان مقبولاً من قبل على هذا الجهاز ولم نستطع التحقق الآن،
   نُدخله (حسابه نفسه، والخادم يبقى هو من يحمي المحتوى) بدل إظهار «تعذّر الدخول». */
const ACCK = (e) => 'gc_acc' + YEAR + ':' + e;
async function accessOf(email) {
  let last = null;
  for (let k = 0; k < 3; k++) {
    try {
      const acc = await getAccess(email);
      try { if (acc === 'admin' || acc === 'allowed') localStorage.setItem(ACCK(email), acc); else localStorage.removeItem(ACCK(email)); } catch (e) {}
      return acc;
    } catch (e) {
      last = e; const c = String((e && e.code) || '');
      if (/permission-denied/.test(c)) break;
      let kept = ''; try { kept = localStorage.getItem(ACCK(email)) || ''; } catch (e2) {}
      if (kept) return kept;
      if (k === 2) break;
      if (!me || me.email !== email) break;
      gate('<p>جارٍ الاتصال بالخادم… (' + (k + 2) + '/3)</p>');
      await new Promise((r) => setTimeout(r, 1500 * (k + 1)));
      if (!me || me.email !== email) break;
    }
  }
  throw last;
}
async function onUser(u) {
  me = u; isAdmin = false; M = null; cloud = 'off';
  renderUser();
  if (!u) {
    let redir = false; try { redir = sessionStorage.getItem('gc_redir') === '1'; sessionStorage.removeItem('gc_redir'); } catch (e) {}
    gLogin(redir ? LOGIN_FAIL : ''); return;
  }
  try { localStorage.setItem('gc_last', u.email); sessionStorage.removeItem('gc_redir'); } catch (e) {}
  try { if (!/firefox|fxios/i.test(navigator.userAgent)) persist(); } catch (e) {}   // نطلب من المتصفح ألا يمسح ذاكرة الموقع
  KEY = (YEAR === 2 ? 'gueschemi.y2.v4:' : 'gueschemi.v4:') + u.email;   // تقدّم منفصل لكل سنة
  gate('<p>جارٍ التحقق من حسابك…</p>');
  try {
    const acc = await accessOf(u.email);
    if (!me || me.email !== u.email) return;   // خرج أو تغيّر الحساب أثناء الانتظار
    OTHER_OK = acc === 'admin' ? true : await hasYear(u.email, OTHER_Y);
    // الطالب غير مقبول في هذه السنة لكنه مقبول في الأخرى، ولم يفتح رابط سنة محددة: نوجّهه لسنته
    if (acc !== 'admin' && acc !== 'allowed' && OTHER_OK) { switchYear(OTHER_Y); return; }
    if (acc === 'admin' || acc === 'allowed') {
      isAdmin = (acc === 'admin');
      if (!isAdmin) { const dv = await checkDevice(); if (!dv.ok) return gDevices(dv.d); }
      const cur = ++LOADN;
      const L = await loadAll();
      if (cur !== LOADN || !me || me.email !== u.email) return;   // خرج الطالب أو أعاد المحاولة أثناء الانتظار
      const SL = L.SL;
      SUBJ = SL.filter((x) => MS[x.key]);
      let want = ''; try { want = localStorage.getItem(SUBK) || ''; } catch (e) {}
      CURS = MS[want] ? want : (SUBJ[0] ? SUBJ[0].key : '');
      M = MS[CURS] || null; applyTheme();
      if (!unwatch && SUBJ.length) { const us = SUBJ.map((x) => watchManifest((nm) => onManifest(x.key, nm), x.doc)); unwatch = () => us.forEach((f) => f && f()); }
      if (!M || !M.chapters || !M.chapters.length) {
        renderUser();
        if (await heal(L.err)) return;
        if (L.err) {   // لم نستطع القراءة: نقول السبب، ولا نقول إن المحتوى غير موجود
          const c = String(L.err.code || L.err.name || 'error');
          return gError(/resource-exhausted|^429/.test(c) ? 'الموقع مزدحم الآن. حسابك مقبول وتقدّمك محفوظ، حاول بعد قليل.' : /permission-denied|unauthenticated/.test(c) ? 'لم يقبل الخادم هذا الجهاز الآن. اضغط «حاول مرة أخرى»، وإن تكرر فأرسل صورة هذه الشاشة للمشرف.' : 'تعذّر تحميل المحتوى: الاتصال بالإنترنت ضعيف أو متقطع. حسابك مقبول وتقدّمك محفوظ.',
            '<p class="small lat" dir="ltr">' + esc(c + ' · ' + String(L.err.message || '').slice(0, 90)) + ' · v' + APP_V + '</p>');
        }
        return gError(isAdmin ? 'لم يُرفع المحتوى بعد. افتح صفحة الإدارة وارفع ملفات المحتوى.' : 'المحتوى غير متاح حالياً، حاول لاحقاً.',
          isAdmin ? acts('<a class="btn pri" href="admin.html?y=' + YEAR + '">صفحة الإدارة (' + YEAR_AR + ')</a><a class="btn" href="?y=' + OTHER_Y + '">' + OTHER_AR + '</a>') : otherYearNote() + '<p class="small lat" dir="ltr">empty ' + SL.length + ' · y' + YEAR + ' · v' + APP_V + '</p>');
      }
      try { localStorage.removeItem('gc_heal'); } catch (e) {}
      let remote = null;
      try { const j = await loadProgress(u.email); remote = j ? upgrade(JSON.parse(j)) : null; cloud = 'on'; } catch (e) { cloud = 'off'; }
      start(remote);
    } else if (acc === 'pending') gPending(u);
    else gRequest(u);
  } catch (err) { if (!me || me.email !== u.email) return; if (!(await heal(err))) gError(friendly(err), '<p class="small lat" dir="ltr">' + esc(String((err && err.code) || 'error') + ' · v' + APP_V) + '</p>'); }
}

function start(remote) {
  FLOW = {}; ITEMS = {}; SETKEYS = {};
  const sm = $('.brand small'); if (sm) sm.textContent = subj().en + ' · ' + YEAR_EN + ' Pharmacy';
  SUBJ.forEach((sj) => { const MM = MS[sj.key]; const FIX = (MM.fix && MM.fix.ans) || {}; MM.chapters.forEach((ch) => {   // كل المواد معاً (وتصحيحات الأجوبة من المحرّر)
    ch.sub = sj.key;
    (MM.mv ? (MM.mv.prev || []).concat([MM.mv]) : []).forEach((mv) => { if (mv && mv.k && mv.k[ch.id]) { ch.mvk = mv.k[ch.id]; ch.mvid = mv.id; } });
    const list = [];
    ch.sections.forEach((s) => s.pages.forEach((p) => list.push({ img: p.img, imgs: p.imgs, n: p.n, t: p.t, qs: p.qs, sec: s.en, secAr: s.ar, rev: false })));
    ch.revision.forEach((p) => list.push({ img: p.img, imgs: p.imgs, n: p.n, t: p.t, qs: p.qs, sec: 'Revision', secAr: p.ar || 'المراجعة', rev: true }));
    FLOW[ch.id] = list;
    ch.qcm.forEach((set) => {
      const s = sk(ch.id, set.key); SETKEYS[s] = [];
      set.q.forEach((q, i) => { const k = s + q.n; if (FIX[k]) q.ans = FIX[k]; ITEMS[k] = { key: k, ch: ch, set: set, q: q, i: i }; SETKEYS[s].push(k); });
    });
  }); });
  prog = merge(migrate(readLocal()), migrate(remote));
  revRes = {}; revLists = {}; quizSel = {};
  ready = true;
  startAI();
  save(true);
  GATE.hidden = true; GATE.innerHTML = '';
  VIEW.hidden = false; SIDE.hidden = false; $('#menuBtn').hidden = false; $('#searchBtn').hidden = false;
  renderUser();
  clearInterval(tick); tick = setInterval(onTick, 1000);
  M.chapters.forEach((ch) => { chText(ch).catch(() => {}); chFlash(ch).then(() => { if (ready) side(parse()); }).catch(() => {}); });   // تحميل مسبق للنصوص والبطاقات
  router();
}

/* ---------- التنقل ---------- */
// الملخص الشامل للمادة: يُعرض في قارئ PDF نفسه (مع الملاحظات) كأنه شابيطر مستقل
function sumCh() {
  const S = M && M.summary;
  if (!S || !S.pdf || !S.pdf.length) return null;
  return { id: S.id, en: S.en, ar: S.ar, pdf: S.pdf, pdfR: S.pdfR, pdfT: S.pdfT, mvk: S.mvk, mvid: S.mvid, sub: CURS, back: '#/', href: '#/summary' };   // mvk: نقل ملاحظات الطالب إذا تغيّر ترقيم صفحات الملخص
}
function parse() {
  const raw = (location.hash || '#/').replace(/^#\/?/, '');
  const h = raw.split('/').filter(Boolean);
  const n = (x) => parseInt(x, 10) || 1;
  if (!h.length) return { v: 'home' };
  if (h[0] === 's' && h[1]) return { v: 'subj', key: h[1] };
  if (h[0] === 'stats') return { v: 'stats' };
  if (h[0] === 'summary' && sumCh()) return { v: 'pdf', ch: sumCh(), i: h[1] ? n(h[1]) - 1 : null };
  if (h[0] === 'mistakes') return { v: 'mistakes' };
  if (h[0] === 'fav') return { v: 'fav' };
  if (h[0] === 'mine') return { v: 'mine', tab: h[1] || 'bm' };
  if (h[0] === 'progress') return { v: 'progress' };
  if (h[0] === 'guide') return { v: 'guide' };
  if (h[0] === 'search') return { v: 'search', q: decodeURIComponent(raw.slice(7) || '') };
  if (h[0] === 'today') return { v: 'review', src: 'today', i: n(h[1]) - 1 };
  if (h[0] === 'cards') { const ch = h[1] && allCh().find((c) => String(c.id) === h[1]); if (ch && ch.sub !== CURS) setSubject(ch.sub); return ch ? { v: 'deck', ch: ch, all: h[2] === 'all' } : { v: 'cards' }; }
  if (h[0] === 'review' && h[1]) return { v: 'review', src: h[1], i: n(h[2]) - 1 };
  if (h[0] === 'bank') {
    const e = h[1] && bankBy(h[1]);
    if (!e) return { v: 'bank' };
    if (h[2] === 'go') return { v: 'bankgo', e: e, tab: h[3] || '' };
    if (h[2] === 'r' && h[3]) return { v: 'bankr', e: e, aid: h[3] };
    return { v: 'bankx', e: e };
  }
  if (h[0] === 'exam') {
    if (h[1] === 'q') return { v: 'examq', i: n(h[2]) - 1 };
    if (h[1] === 'r' && h[2]) return h[3] ? { v: 'examrq', id: h[2], i: n(h[3]) - 1 } : { v: 'examr', id: h[2] };
    return { v: 'exam' };
  }
  if (h[0] === 'quran') { const k = parseInt(h[1], 10); return { v: 'quran', s: k >= 1 && k <= 114 ? k : 0, a: parseInt(h[2], 10) || 1 }; }
  if (h[0] === 'c') {
    const ch = allCh().find((c) => String(c.id) === h[1]);
    if (!ch) return { v: 'home' };
    if (ch.sub && ch.sub !== CURS) setSubject(ch.sub);
    if (h[2] === 'p') { const i = FLOW[ch.id].findIndex((p) => String(p.n) === h[3]); if (i >= 0) return { v: 'page', ch: ch, i: i }; }
    if (h[2] === 'q') { const set = ch.qcm.find((s) => s.key === h[3]); if (set) return { v: 'quiz', ch: ch, set: set, i: Math.max(0, Math.min(set.q.length - 1, n(h[4]) - 1)) }; }
    if (h[2] === 'info' && ch.info) return { v: 'info', ch: ch };
    if (h[2] === 'pdf' && ch.pdf && ch.pdf.length) return { v: 'pdf', ch: ch, i: h[3] ? n(h[3]) - 1 : null };
    return { v: 'chapter', ch: ch };
  }
  return { v: 'home' };
}
function router() {
  if (!ready) return;
  const r = parse();
  if (r.v !== 'deck') FS = null;
  if (r.v === 'subj') { setSubject(r.key); location.replace('#/'); return; }
  if (updPending && safeNow()) { updPending = false; if (pushTimer) push(); freshReload(); return; }
  if (pendingM && safeNow()) { const pm = pendingM; pendingM = null; applyManifest(pm.key, pm.nm); return; }
  CUR = null; renderId++;
  if (PDFV) { try { PDFV(); } catch (e) {} PDFV = null; }
  if (window.__qcleanup) { try { window.__qcleanup(); } catch (e) {} }
  document.body.classList.toggle('pdfmode', r.v === 'pdf');
  if (r.v === 'home') home();
  else if (r.v === 'stats') stats();
  else if (r.v === 'chapter') chapter(r.ch);
  else if (r.v === 'page') page(r.ch, r.i);
  else if (r.v === 'info') infoPage(r.ch);
  else if (r.v === 'pdf') pdfPage(r.ch, r.i);
  else if (r.v === 'quiz') practice(r);
  else if (r.v === 'mistakes') mistakes();
  else if (r.v === 'fav') favorites();
  else if (r.v === 'mine') minePage(r.tab);
  else if (r.v === 'progress') progressPage();
  else if (r.v === 'search') searchPage(r.q);
  else if (r.v === 'review') review(r);
  else if (r.v === 'cards') cardsHome();
  else if (r.v === 'deck') deck(r.ch, r.all);
  else if (r.v === 'quran') quranPage(r);
  else if (r.v === 'bank') bankHome();
  else if (r.v === 'bankx') bankIntro(r.e);
  else if (r.v === 'bankgo') bankRun(r.e, r.tab);
  else if (r.v === 'bankr') bankResult(r.e, r.aid);
  else if (r.v === 'exam') examHome();
  else if (r.v === 'examq') examQ(r.i);
  else if (r.v === 'examr') examResult(r.id);
  else if (r.v === 'examrq') examReview(r.id, r.i);
  else if (r.v === 'guide') guidePage();
  if (r.v === 'page' || r.v === 'quiz' || r.v === 'chapter') { prog.last = location.hash; prog.lastT = now(); save(); }
  side(r);
  closeSide();
  dock(r);
  maybeTour();
}
/* ---------- الجولة التعريفية (إجبارية مرة واحدة لكل طالب) ---------- */
const TG = {
  M: () => M,
  firstCh: () => M.chapters.find((c) => c.part !== 'tp') || M.chapters[0],
  firstPage: () => { const c = TG.firstCh(), F = FLOW[c.id]; return '#/c/' + c.id + '/p/' + (F[1] || F[0]).n; },
  firstQuiz: () => { const c = TG.firstCh(), set = c.qcm.find((x) => x.key === 'official') || c.qcm[0]; return set ? '#/c/' + c.id + '/q/' + set.key + '/1' : '#/c/' + c.id; },
  pdfHref: () => { const c = TG.firstCh(); return c.pdf && c.pdf.length ? '#/c/' + c.id + '/pdf' : sumCh() ? '#/summary' : null; },
  vidCh: () => { const C = (M && M.cvid) || {}; const c = M.chapters.find((x) => (C[x.id] || []).some((v) => v && (YTV.test(v.yt || '') || DRV.test(v.id || '')))); return c ? '#/c/' + c.id : null; },
  hasBank: () => bankAll().length > 0, hasSummary: () => !!sumCh(), hasTp: () => M.chapters.some((c) => c.part === 'tp'),
  nSubj: () => SUBJ.length, otherYear: () => !!OTHER_OK,
  openSide: () => { if ($('#menuBtn') && $('#menuBtn').offsetParent && !SIDE.classList.contains('show')) openSide(); },
  closeSide: () => { if (SIDE.classList.contains('show')) closeSide(); },
};
function tourDone() { prog.tour = TOUR_V; save(true); if (location.hash === '#/' || !location.hash) router(); else location.hash = '#/'; }
function maybeTour() {
  if (!ready || !prog || tourActive() || (prog.tour || 0) >= TOUR_V) return;
  if (prog.exam || (prog.bk && prog.bk.run)) return;   // لا نقطع امتحاناً جارياً
  setTimeout(() => { if (!tourActive() && (prog.tour || 0) < TOUR_V) startTour(TG, savedStep(), tourDone); }, 400);
}
function guidePage() {
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['دليل الموقع']]) + guideHTML(TG) + '</div>';
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act="tour"]'); if (b && !tourActive()) startTour(TG, 0, tourDone); });
window.addEventListener('hashchange', () => { if (parse().v === 'search' && $('#sq')) return; router(); window.scrollTo(0, 0); });
const go = (h) => { if (location.hash === h) router(); else location.hash = h; };

/* ---------- القائمة الجانبية ---------- */
function side(r) {
  const cur = (r.ch && r.ch.id) || 0;
  const nw = wrongKeys().length, nf = favKeys().length + favPages().length, nd = dueKeys().length;
  const ex = prog.exam ? '<em class="lat live">' + fmtT(examLeft()) + '</em>' : '';
  let h = '<nav aria-label="الفهرس">' + subjTabs('insd') + '<a class="sl' + (r.v === 'quran' ? ' on' : '') + '" href="#/quran"><i class="ico">☪</i>المصحف</a>' +
    '<a class="sl' + (r.v === 'home' ? ' on' : '') + '" href="#/"><i class="ico">⌂</i>الرئيسية</a>' +
    '<a class="sl' + (r.v === 'search' ? ' on' : '') + '" href="#/search"><i class="ico">⌕</i>البحث</a>' +
    '<a class="sl' + (r.v === 'progress' ? ' on' : '') + '" href="#/progress"><i class="ico">↗</i>تقدّمي</a>' +
    '<a class="sl' + (r.v === 'guide' ? ' on' : '') + '" href="#/guide"><i class="ico">❓</i>دليل الموقع</a>' +
    (OTHER_OK ? '<a class="sl yr" href="?y=' + OTHER_Y + '"><i class="ico">⇄</i>الانتقال إلى ' + OTHER_AR + '</a>' : '') +
    (M.overview && M.overview.length ? '<a class="sl' + (r.v === 'stats' ? ' on' : '') + '" href="#/stats"><i class="ico">▤</i>الإحصائيات وخطة المراجعة</a>' : '') +
    (sumCh() ? '<a class="sl' + (r.v === 'pdf' && r.ch && r.ch.href ? ' on' : '') + '" href="#/summary"><i class="ico">📘</i>الملخص الشامل</a>' : '') +
    '<p class="sh">أدوات المراجعة</p>' +
    '<a class="sl' + (r.v === 'review' && r.src === 'today' ? ' on' : '') + '" href="#/today"><i class="ico">↻</i>مراجعة اليوم' + (nd ? '<em class="lat live">' + nd + '</em>' : '') + '</a>' +
    '<a class="sl' + (r.v === 'cards' || r.v === 'deck' ? ' on' : '') + '" href="#/cards"><i class="ico">❐</i>بطاقات المراجعة' + (fcDueAll() ? '<em class="lat live">' + fcDueAll() + '</em>' : '') + '</a>' +
    (bankAll().length ? '<a class="sl' + (/^bank/.test(r.v) ? ' on' : '') + '" href="#/bank"><i class="ico">🗂</i>بنك الامتحانات' + (prog.bk && prog.bk.run ? '<em class="lat live" data-bktimer>' + fmtT(bkLeft()) + '</em>' : '') + '</a>' : '') +
    '<a class="sl' + (/^exam/.test(r.v) ? ' on' : '') + '" href="#/exam"><i class="ico">⏱</i>امتحان تجريبي' + ex + '</a>' +
    '<a class="sl' + (r.v === 'mine' ? ' on' : '') + '" href="#/mine"><i class="ico">📌</i>مراجعتي (ملاحظاتي)</a>' +
    '<a class="sl' + (r.v === 'mistakes' || (r.v === 'review' && r.src.indexOf('wrong') === 0) ? ' on' : '') + '" href="#/mistakes"><i class="ico">✗</i>أخطائي' + (nw ? '<em class="lat bad">' + nw + '</em>' : '') + '</a>' +
    '<a class="sl' + (r.v === 'fav' || (r.v === 'review' && r.src === 'fav') ? ' on' : '') + '" href="#/fav"><i class="ico">★</i>المفضلة' + (nf ? '<em class="lat">' + nf + '</em>' : '') + '</a>' +
    '<p class="sh">الشابيطرات</p>';
  M.chapters.forEach((ch) => {
    const st = chStats(ch), open = ch.id === cur;
    h += '<div class="sch' + (open ? ' open' : '') + '" style="--c:var(--c' + ch.id + ')"><a class="sl ch' + (r.v === 'chapter' && open ? ' on' : '') + '" href="#/c/' + ch.id + '">' +
      '<b class="num lat">' + cn(ch) + '</b><span><span class="lat en">' + esc(ch.en) + '</span><small>' + esc(ch.ar) + '</small></span>' +
      '<i class="ring" style="--p:' + pct(st.read + st.qa, st.pages + st.qn) + '"></i></a>';
    if (open) {
      h += '<div class="sub">';
      ch.sections.forEach((s) => {
        const active = r.v === 'page' && s.pages.some((p) => p.n === FLOW[ch.id][r.i].n);
        const done = s.pages.every((p) => readP(p.n));
        h += '<a class="ss' + (active ? ' on' : '') + (done ? ' done' : '') + '" href="#/c/' + ch.id + '/p/' + s.pages[0].n + '"><span class="lat">' + esc(s.key === 'intro' ? '·' : s.key) + '</span>' + esc(s.ar) + '</a>';
      });
      const revActive = r.v === 'page' && FLOW[ch.id][r.i].rev;
      h += '<a class="ss' + (revActive ? ' on' : '') + '" href="#/c/' + ch.id + '/p/' + ch.revision[0].n + '"><span>★</span>المراجعة</a>';
      ch.qcm.forEach((set) => {
        const keys = SETKEYS[sk(ch.id, set.key)], a = keys.filter(res).length;
        h += '<a class="ss q' + (r.v === 'quiz' && r.set === set ? ' on' : '') + '" href="#/c/' + ch.id + '/q/' + set.key + '"><span>✎</span>' + esc(set.ar) + '<em class="lat">' + a + '/' + keys.length + '</em></a>';
      });
      h += '</div>';
    }
    h += '</div>';
  });
  SIDE.innerHTML = h + '</nav><p class="copy">© Gues Chemi · جميع الحقوق محفوظة<br>المحتوى محمي ومرتبط بحسابك<br><bdi class="lat">' + esc(me ? me.email : '') + '</bdi></p>';
}
function subjTabs(where) {
  if (SUBJ.length < 2) return '';
  return '<div class="subjtabs ' + where + '" role="tablist" aria-label="المادة">' + SUBJ.map((x) => '<a role="tab" class="st' + (x.key === CURS ? ' on' : '') + '" aria-selected="' + (x.key === CURS) + '" href="#/s/' + esc(x.key) + '" style="--ta:' + theme(x.key).a + '">' + subjIcon(x.key) + '<span class="stt"><b>' + esc(x.ar) + '</b><small class="lat">' + esc(x.en) + '</small></span></a>').join('') + '</div>';
}
function openSide() { SIDE.classList.add('show'); $('#scrim').hidden = false; }
function closeSide() { SIDE.classList.remove('show'); $('#scrim').hidden = true; }

/* =================================================================
   الصور المحمية
   ================================================================= */
let wmUrl = '';
function watermark() {
  if (wmUrl) return wmUrl;
  const t = esc(me ? me.email : '');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200"><text x="20" y="120" transform="rotate(-18 180 100)" font-family="Arial" font-size="15" fill="rgba(120,132,150,0.14)">' + t + '</text></svg>';
  wmUrl = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
  return wmUrl;
}
// فيديوهات Google Drive المرتبطة بصفحة الدرس (المشاركة مقيّدة بالطلبة المقبولين في Drive نفسه)
const DRV = /^[A-Za-z0-9_-]{20,80}$/, YTV = /^[A-Za-z0-9_-]{11}$/;
function ytBox(v) { return ytList([v]); }   // مشغّل يوتيوب الرسمي: الفيديو يبقى على قناة صاحبه
function vidBox(ch, p) {
  const L = ((M && M.vid) || {})[p.n] || [];
  const ok = L.filter((v) => v && (DRV.test(v.id || '') || YTV.test(v.yt || '')));
  if (!ok.length) return '';
  const yts = ok.filter((v) => v.yt), drv = ok.filter((v) => !v.yt);
  return '<section class="vids">' + (yts.length > 1 ? ytList(yts) : yts.map(ytBox).join('')) + drv.map((v) => '<div class="vid">' + drvFrame(v) + '' +
    '<p class="vbar"><span>🎬 ' + esc(v.t || 'فيديو الدرس') + '</span><button type="button" class="btn sm" data-vfs>⛶ ملء الشاشة</button></p>' +
    '<p class="vhint">إن لم يظهر الفيديو: افتح الموقع في Chrome بنفس حساب Gmail المقبول، أو اضغط «افتح في Google Drive».</p></div>').join('') + '</section>';
}
// عدة فيديوهات يوتيوب لنفس الصفحة: مشغّل واحد + قائمة أجزاء، وينتقل للجزء التالي تلقائياً
// مشغّل ثابت لكل صفحات الشابيطر: لا يُعاد تحميله عند الانتقال بين صفحات نفس الشابيطر (يبقى خارج #view)
let DOCK = null, DOCKK = '';
function dockMini(on) { try { if (on === undefined) return localStorage.getItem('gc.vmini') === '1'; localStorage.setItem('gc.vmini', on ? '1' : '0'); } catch (e) {} return false; }
function dock(r) {
  const ch = (r.v === 'page' || r.v === 'chapter') ? r.ch : null;
  const L = ch && M && M.cvid ? (M.cvid[ch.id] || []).filter((v) => v && (YTV.test(v.yt || '') || DRV.test(v.id || ''))) : [];
  if (!DOCK || !DOCK.isConnected) { DOCKK = ''; DOCK = document.createElement('div'); DOCK.id = 'vdock'; DOCK.hidden = true; VIEW.parentNode.insertBefore(DOCK, VIEW); }
  if (!L.length) { if (DOCKK) { DOCK.innerHTML = ''; DOCKK = ''; } DOCK.hidden = true; return; }
  const k = CURS + ':' + ch.id + ':' + JSON.stringify(L);
  if (k !== DOCKK) {   // شابيطر جديد أو قائمة تغيّرت فقط
    DOCKK = k;
    const yts = L.filter((v) => v.yt), drv = L.filter((v) => !v.yt);
    DOCK.className = 'wrap reader vdock' + (dockMini() ? ' mini' : '');
    DOCK.style.setProperty('--c', 'var(--c' + ch.id + ')');
    DOCK.innerHTML = (yts.length ? ytList(yts, { mini: 1 }) : '') + drv.map((v) => '<div class="vid">' + drvFrame(v) + '<p class="vbar"><span>🎬 ' + esc(v.t || 'فيديو') + '</span><button type="button" class="btn sm" data-vfs>⛶</button></p></div>').join('');
  }
  DOCK.hidden = false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-vmini]'); if (!b || !DOCK) return;
  const on = !DOCK.classList.contains('mini'); DOCK.classList.toggle('mini', on); dockMini(on); b.textContent = on ? '⤢' : '⤡'; b.title = on ? 'تكبير' : 'تصغير';
});
const YTP = '?rel=0&modestbranding=1&fs=0&iv_load_policy=3&playsinline=1';
const SHIELD = '<i class="ysh top" aria-hidden="true"></i><i class="ysh logo" aria-hidden="true"></i>';
const ytSrc = (v, auto) => 'https://www.youtube-nocookie.com/embed/' + v.yt + YTP + '&enablejsapi=1&origin=' + encodeURIComponent(location.origin) + (v.s ? '&start=' + (v.s | 0) : '') + (v.e ? '&end=' + (v.e | 0) : '') + (auto ? '&autoplay=1' : '');
let PLN = 0; const PL = {};
function toast(msg) {
  let t = document.getElementById('gctoast');
  if (!t) { t = document.createElement('div'); t.id = 'gctoast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3200);
}
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const ytFrame = (v, auto) => '<iframe data-pl="1" data-vid="' + v.yt + '" data-ys="' + (v.s | 0) + '" data-ye="' + (v.e | 0) + '" data-yo="' + (v.eo | 0) + '" src="' + ytSrc(v, auto) + '" title="' + esc(v.t || 'فيديو الدرس') + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' + SHIELD;
// واجهة خفيفة: صورة الفيديو فقط، ومشغّل يوتيوب (الثقيل) لا يُحمَّل إلا عند الضغط على «تشغيل»
const ytFacade = (v, i, n) => '<button type="button" class="yfac" data-yplay style="background-image:url(https://i.ytimg.com/vi/' + v.yt + '/hqdefault.jpg)" aria-label="تشغيل ' + esc(v.t || 'الفيديو') + '"><span class="yshade"></span><span class="yft"><small class="lat" dir="ltr">' + (n > 1 ? 'PART ' + (i + 1) + ' / ' + n : 'VIDEO') + '</small>' + esc(v.t || 'فيديو الدرس') + '</span><span class="yplay"><svg viewBox="0 0 68 48" aria-hidden="true"><path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="currentColor"/><path d="M45 24 27 14v20z" fill="#fff"/></svg></span></button>';
function ytList(vs, opts) {
  const id = 'pl' + (++PLN); PL[id] = vs;
  const v = vs[0], n = vs.length;
  return '<div class="vid yt pl clean" id="' + id + '" data-i="0" data-rate="1"><div class="vfr">' + ytFacade(v, 0, n) + '</div>' +
    '<div class="plbar">' + (n > 1 ? '<button type="button" class="vbtn" data-plstep="' + id + ':-1" title="الجزء السابق" aria-label="الجزء السابق">' + IC.prev + '</button><button type="button" class="vbtn" data-plstep="' + id + ':1" title="الجزء التالي" aria-label="الجزء التالي">' + IC.next + '</button>' : '') +
    '<span class="pltit">' + (n > 1 ? '<b class="lat plnum">1/' + n + '</b> ' : '') + '<span class="plname">' + esc(v.t || 'الجزء 1') + '</span></span>' +
    '<span class="vtools">' +
      '<span class="vrate" title="سرعة التشغيل"><span class="vrl">' + IC.speed + '</span><select data-vrate aria-label="سرعة التشغيل">' + RATES.map((r) => '<option value="' + r + '"' + (r === 1 ? ' selected' : '') + '>' + (r === 1 ? 'عادي' : r + '×') + '</option>').join('') + '</select></span>' +
      '<button type="button" class="vbtn" data-vcc title="الترجمة (Sous-titres)" aria-pressed="false">CC</button>' +
      (n > 1 ? '<button type="button" class="vbtn" data-pllist="' + id + '" title="قائمة الأجزاء" aria-label="قائمة الأجزاء">' + IC.list + '</button>' : '') +
      '<button type="button" class="vbtn" data-vfs title="ملء الشاشة" aria-label="ملء الشاشة">' + IC.fs + '</button>' +
      (opts && opts.mini ? '<button type="button" class="vbtn" data-vmini title="تصغير" aria-label="تصغير">' + IC.mini + '</button>' : '') +
    '</span></div>' +
    (n > 1 ? '<ol class="plist">' + vs.map((x, i) => '<li><button type="button" class="plit' + (i ? '' : ' on') + '" data-plgo="' + id + ':' + i + '"><img src="https://i.ytimg.com/vi/' + x.yt + '/mqdefault.jpg" alt="" loading="lazy"><b class="lat">' + (i + 1) + '</b><span>' + esc(x.t || 'الجزء ' + (i + 1)) + '</span></button></li>').join('') + '</ol>' : '') + '</div>';
}
const IC = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6v12M18 6l-8 6 8 6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 6v12M6 6l8 6-8 6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h11M4 12h11M4 18h7M18 15l4 3-4 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  mini: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="11" width="8" height="5" rx="1" fill="currentColor"/></svg>',
  speed: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18a8 8 0 1 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 18l4-6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
};
function ytActivate(box, auto) {   // يحمّل مشغّل يوتيوب مكان الصورة
  const v = PL[box.id][+box.dataset.i]; box.dataset.on = '1';
  box.querySelector('.vfr').innerHTML = ytFrame(v, auto);
}
function plGo(id, i, auto) {
  const box = document.getElementById(id), vs = PL[id]; if (!box || !vs || i < 0 || i >= vs.length) return;
  const v = vs[i]; box.dataset.i = i;
  if (!box.dataset.on) { if (auto) ytActivate(box, true); else box.querySelector('.vfr').innerHTML = ytFacade(v, i, vs.length); }
  else {
    const fr = box.querySelector('iframe');
    fr.dataset.st = ''; fr.dataset.cmd = ''; fr.dataset.rated = ''; fr.dataset.vid = v.yt; fr.dataset.ys = v.s | 0; fr.dataset.ye = v.e | 0; fr.dataset.yo = v.eo | 0; fr.dataset.dur = ''; fr.dataset.adv = '';
    fr.title = v.t || 'فيديو الدرس'; fr.src = ytSrc(v, auto);
  }
  box.querySelectorAll('.plit').forEach((b, k) => b.classList.toggle('on', k === i));
  const nb = box.querySelector('.plnum'); if (nb) nb.textContent = (i + 1) + '/' + vs.length;
  box.querySelector('.plname').textContent = v.t || 'الجزء ' + (i + 1);
  const pl = box.querySelector('.plist'); if (pl) pl.classList.remove('open');
}
function ytApplyPrefs(box, fr) {   // السرعة والترجمة تبقيان عند الانتقال بين الأجزاء
  const r = +box.dataset.rate || 1; if (r !== 1) ytCmd(fr, 'setPlaybackRate', [r]);
  if (box.dataset.cc === '1') { ytCmd(fr, 'loadModule', ['captions']); ytCmd(fr, 'setOption', ['captions', 'reload', true]); }
}
document.addEventListener('change', (e) => {
  const sel = e.target.closest && e.target.closest('[data-vrate]'); if (!sel) return;
  const box = sel.closest('.vid'); box.dataset.rate = sel.value;
  const fr = box.querySelector('iframe'); if (fr) ytCmd(fr, 'setPlaybackRate', [+sel.value]);
});
document.addEventListener('click', (e) => {
  const dp = e.target.closest && e.target.closest('[data-dplay]');
  if (dp) { drvPlay(dp.closest('.drv')); return; }
  const c = e.target.closest && e.target.closest('[data-yplay],[data-plstep],[data-pllist],[data-vfs],[data-vcc]');
  if (c) {
    if (c.dataset.vfs !== undefined) { const d = c.closest('.vid') && c.closest('.vid').querySelector('.drv'); if (d) drvPlay(d); }
    const box = c.closest('.vid');
    if (c.dataset.yplay !== undefined) ytActivate(box, true);
    else if (c.dataset.plstep) { const [id, d] = c.dataset.plstep.split(':'); plGo(id, +box.dataset.i + +d, true); }
    else if (c.dataset.pllist) box.querySelector('.plist').classList.toggle('open');
    else if (c.dataset.vcc !== undefined) {
      const on = box.dataset.cc !== '1'; box.dataset.cc = on ? '1' : ''; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on);
      const fr = box.querySelector('iframe'); if (fr) { if (on) { ytCmd(fr, 'loadModule', ['captions']); ytCmd(fr, 'setOption', ['captions', 'reload', true]); } else ytCmd(fr, 'unloadModule', ['captions']); }
      toast(on ? 'الترجمة مفعّلة (إن كانت متوفرة لهذا الفيديو) — اللغة من ⚙ داخل المشغّل' : 'الترجمة متوقفة');
    }
    else { const f = box.querySelector('.vfr'); if (document.fullscreenElement) document.exitFullscreen(); else { const rq = f.requestFullscreen || f.webkitRequestFullscreen; if (rq) { const pr = rq.call(f); try { Promise.resolve(pr).then(() => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); } catch (e) {} } } }
    return;
  }
  const b = e.target.closest && e.target.closest('[data-plgo]'); if (!b) return;
  const [id, i] = b.dataset.plgo.split(':'); plGo(id, +i, true);
});
const cutLabel = (v) => v.eo ? ' <small class="vcut">✂ بدون المقدمة والخاتمة</small>' : v.s || v.e ? ' <small class="vcut">✂ مقطع <bdi dir="ltr">' + mmss(v.s || 0) + (v.e ? '–' + mmss(v.e) : '') + '</bdi></small>' : '';
const mmss = (x) => { x = x | 0; const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = x % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
// قفل المقطع: إن رجع الطالب إلى ما قبل بداية المقطع (المقدمة) أو تجاوز نهايته، يعيده المشغّل تلقائياً — دون تحميل أي سكربت خارجي
const YTO = 'https://www.youtube-nocookie.com';
function ytCmd(fr, func, args) { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), YTO); } catch (e) {} }
window.addEventListener('message', (e) => {
  if (e.origin !== YTO || typeof e.data !== 'string') return;
  let d; try { d = JSON.parse(e.data); } catch (x) { return; }
  const fr = Array.from(document.querySelectorAll('.vid.yt iframe[data-ys]')).find((f) => f.contentWindow === e.source);
  if (!fr || !d) return;
  const box = fr.dataset.pl ? fr.closest('.pl') : null;
  // حالة المشغّل: 1 تشغيل، 2 إيقاف مؤقت، 3 تحميل، 0 انتهى، 5/‎-1 لم يبدأ — لا نتدخّل أبداً قبل أن يضغط الطالب «تشغيل»
  if (d.event === 'onStateChange' && typeof d.info === 'number') fr.dataset.st = d.info;
  if (d.info && typeof d.info.playerState === 'number') fr.dataset.st = d.info.playerState;
  const st = +(fr.dataset.st || -1);
  if (st === 1 && box && fr.dataset.rated !== '1') { fr.dataset.rated = '1'; ytApplyPrefs(box, fr); }
  if (box && st === 0 && !fr.dataset.adv && +box.dataset.i + 1 < (PL[box.id] || []).length) { fr.dataset.adv = '1'; plGo(box.id, +box.dataset.i + 1, true); return; }
  const vd = d.info && d.info.videoData && d.info.videoData.video_id;
  if (vd && YTV.test(vd) && fr.dataset.vid && vd !== fr.dataset.vid && (st === 1 || st === 3)) {   // فتح الطالب فيديو آخر من اقتراحات يوتيوب: نعيد فيديو الدرس (مرة كل 10 ثوانٍ على الأكثر)
    const nowT = Date.now(); if (nowT - (+fr.dataset.back || 0) < 10000) return; fr.dataset.back = nowT;
    const box2 = fr.closest('.pl'); if (box2) plGo(box2.id, +box2.dataset.i, true); else ytCmd(fr, 'loadVideoById', [{ videoId: fr.dataset.vid, startSeconds: +fr.dataset.ys || 0 }]); return;
  }
  if (d.info && typeof d.info.duration === 'number' && d.info.duration > 0) fr.dataset.dur = d.info.duration;
  if (!d.info || typeof d.info.currentTime !== 'number' || !(st === 1 || st === 3)) return;
  const yo = +fr.dataset.yo || 0, dur = +fr.dataset.dur || 0;
  const s = +fr.dataset.ys || 0, en = +fr.dataset.ye || (yo && dur > yo ? dur - yo : 0), t = d.info.currentTime;
  const nowT = Date.now(); if (nowT - (+fr.dataset.cmd || 0) < 1500) return;   // لا نرسل أوامر متلاحقة
  if (s && t < s - 1) { fr.dataset.cmd = nowT; ytCmd(fr, 'seekTo', [s, true]); }
  else if (en && t > en + (yo ? 0 : 1)) { fr.dataset.cmd = nowT; if (box && !fr.dataset.adv && +box.dataset.i + 1 < (PL[box.id] || []).length) { fr.dataset.adv = '1'; plGo(box.id, +box.dataset.i + 1, true); } else { ytCmd(fr, 'seekTo', [en, true]); ytCmd(fr, 'pauseVideo'); } }
});
function ytListen(root) {
  (root || document).querySelectorAll('.vid.yt iframe[data-ys]').forEach((fr) => {
    if (fr.dataset.ok) return; fr.dataset.ok = '1';
    const hello = () => { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'gc' }), YTO); } catch (e) {} };
    fr.addEventListener('load', () => { hello(); setTimeout(hello, 1500); });
  });
}
new MutationObserver(() => ytListen()).observe(document.documentElement, { childList: true, subtree: true });
function origFigs(ch, p) { return [p.img].concat(p.imgs || []).map((im) => fig(im, 'zoomable page' + (ch.ratio ? ' tall' : ''), ch.ratio || '16 / 9')).join(''); }
// Drive: our own full poster (Drive's mobile preview crops it); the Drive player loads on tap
function drvFrame(v) {
  return '<div class="vfr drv" data-drv="' + esc(v.id) + '" data-t="' + esc(v.t || 'فيديو الدرس') + '"><button type="button" class="dposter" data-dplay aria-label="تشغيل الفيديو">' +
    '<img src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(v.id) + '&sz=w1280" alt="" loading="lazy" referrerpolicy="no-referrer">' +
    '<span class="dplay" aria-hidden="true"></span></button></div>';
}
document.addEventListener('error', (e) => { const t = e.target; if (t && t.matches && t.matches('.dposter img')) t.remove(); }, true);
document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.drv')) e.preventDefault(); });
function drvPlay(fr) {
  if (!fr || fr.querySelector('iframe')) return;
  // sandbox without allow-popups / allow-top-navigation: Drive's "open in new window" button cannot open the file outside the site
  fr.innerHTML = '<iframe src="https://drive.google.com/file/d/' + encodeURIComponent(fr.dataset.drv) + '/preview" title="' + esc(fr.dataset.t || '') + '" allow="autoplay" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
    '<span class="dshield" aria-hidden="true"></span><i class="wm dwm"></i>';
  fr.querySelector('.dwm').style.backgroundImage = watermark();
  fr.classList.add('on');
}
const isCov = (ch) => ch && ch.art === 'cover' && ch.cover;
const bgDiv = (id, cls) => '<span class="' + cls + '" data-bg="' + esc(id) + '" aria-hidden="true"></span>';
function fig(id, cls, ratio) {
  return '<figure class="pg ' + (cls || '') + '" data-img="' + esc(id) + '" style="aspect-ratio:' + (ratio || '16 / 9') + '"><span class="sk"></span><i class="wm"></i></figure>';
}
function hydrate(root) {
  typeset(root || VIEW);
  $$('[data-bg]', root || VIEW).forEach((e) => { if (e.dataset.done) return; e.dataset.done = '1'; getImage(e.dataset.bg).then((src) => { e.style.backgroundImage = 'url("' + src + '")'; e.classList.add('ok'); }).catch(() => {}); });
  $$('.wm', root || VIEW).forEach((w) => { if (!w.style.backgroundImage) w.style.backgroundImage = watermark(); });
  $$('figure[data-img]', root || VIEW).forEach((f) => {
    if (f.dataset.done) return;
    f.dataset.done = '1';
    getImage(f.dataset.img).then((src) => {
      const im = new Image();
      im.alt = ''; im.draggable = false; im.decoding = 'async';
      im.onload = () => { f.style.aspectRatio = im.naturalWidth + ' / ' + im.naturalHeight; if (im.naturalWidth > 3.2 * im.naturalHeight) f.classList.add('wide'); f.classList.add('ok'); };
      im.src = src;
      f.insertBefore(im, f.firstChild);
    }).catch(() => { f.classList.add('bad'); const s = f.querySelector('.sk'); if (s) s.textContent = 'تعذّر تحميل الصورة. تحقق من الاتصال ثم حدّث الصفحة.'; });
  });
}
function prefetch(id) { if (id) getImage(id).catch(() => {}); }
const star = (id, label) => '<button type="button" class="star' + (isFav(id) ? ' on' : '') + '" data-fav="' + esc(id) + '" aria-pressed="' + isFav(id) + '" title="أضف إلى المفضلة">' + (isFav(id) ? '★' : '☆') + (label ? '<span>' + (isFav(id) ? 'في المفضلة' : 'أضف للمفضلة') + '</span>' : '') + '</button>';
const modeSwitch = (what) => '<div class="seg" role="group" aria-label="طريقة العرض"><button type="button" data-mode="text" class="' + (viewMode === 'text' ? 'on' : '') + '">' + (what === 'q' ? 'السؤال مكتوباً' : 'الدرس مكتوباً') + '</button><button type="button" data-mode="orig" class="' + (viewMode === 'orig' ? 'on' : '') + '">' + (what === 'q' ? 'صورة السؤال' : 'الصفحة الأصلية') + '</button></div>';
const langSwitch = () => '<div class="seg lang" role="group" aria-label="لغة الدرس"><button type="button" data-lang="both" class="' + (langMode === 'both' ? 'on' : '') + '">الاثنان</button><button type="button" data-lang="en" class="lat' + (langMode === 'en' ? ' on' : '') + '">English</button><button type="button" data-lang="ar" class="' + (langMode === 'ar' ? 'on' : '') + '">العربية</button></div>';
const qLangSwitch = () => '<div class="seg lang qlang" role="group" aria-label="لغة السؤال"><button type="button" data-qlang="both" class="' + (qLang === 'both' ? 'on' : '') + '">الاثنان</button><button type="button" data-qlang="en" class="lat' + (qLang === 'en' ? ' on' : '') + '">English</button><button type="button" data-qlang="ar" class="' + (qLang === 'ar' ? 'on' : '') + '">العربية</button></div>';
// يعلّم كل جزء له اللغتان معاً، فلا يُخفى إلا ما له مقابل باللغة الأخرى (لا يختفي نص أبداً)
const hasTxt = (el) => !!el && (el.textContent.trim() !== '' || !!el.querySelector('img,table,svg'));
function qLangMark(root) {
  if (!root) return false;
  let any = false;
  const qt = $('.qtext', root);
  if (qt) { const pr = hasTxt($('.stem[dir=ltr]', qt)) && hasTxt($('.stem.sa', qt)); qt.classList.toggle('pair', pr); any = any || pr; }
  $$('.orow .ot', root).forEach((o) => { const pr = hasTxt($('.oe', o)) && hasTxt($('.oa', o)); o.classList.toggle('pair', pr); any = any || pr; });
  $$('.solt .bi', root).forEach((b) => { const pr = hasTxt($(':scope > .en', b)) && hasTxt($(':scope > .ar', b)); b.classList.toggle('pair', pr); any = any || pr; });
  return any;
}
// قائمة «في هذه الصفحة» + تمارين الجزء
function lessonExtras(ch, p) {
  const body = $('#lbody'); if (!body) return;
  if (!$('.bi, .mono[dir=rtl], .bx h3 .ar', body)) {   // درس بلغة واحدة: لا معنى لزر اللغة
    const sw = $('.seg.lang'); if (sw) sw.hidden = true;
    const art = $('.lesson', body); if (art) art.setAttribute('data-lang', 'both');
  }
  const hs = $$('.lesson .bx > h3', body);
  if (hs.length >= 3) {
    const items = hs.map((h, i) => { h.id = 'h' + i; const en = h.querySelector('.en'), ar = h.querySelector('.ar'); return '<li><a href="#" data-goto="h' + i + '">' + (en ? '<span class="lat" dir="ltr">' + esc(en.textContent) + '</span>' : '') + (ar ? '<span dir="rtl">' + esc(ar.textContent) + '</span>' : '') + '</a></li>'; }).join('');
    body.insertAdjacentHTML('afterbegin', '<nav class="ltoc"><b>في هذه الصفحة <small class="lat">' + hs.length + '</small></b><ol>' + items + '</ol></nav>');
  }
  const qs = (p.qs || []).filter((k) => ITEMS[k]);
  if (qs.length) {
    const chips = qs.map((k) => { const it = ITEMS[k], r = res(k); return '<a class="pq' + (r ? (r.ok ? ' ok' : ' ko') : '') + '" href="#/c/' + it.ch.id + '/q/' + it.set.key + '/' + (it.i + 1) + '"><b class="lat">' + it.q.n + '</b><small>' + KIND_AR[it.set.key] + '</small></a>'; }).join('');
    body.insertAdjacentHTML('beforeend', '<aside class="prac"><h4>✎ تدرّب على هذا الجزء <small>' + qs.length + ' ' + (qs.length > 2 && qs.length < 11 ? 'أسئلة' : 'سؤال') + '</small></h4><div class="pqs">' + chips + '</div></aside>');
  }
}
const loading = '<div class="loadtx"><span class="sk"></span></div>';
const crumbs = (items) => '<nav class="crumb"><a href="#/">الرئيسية</a>' + items.map((x) => '<span>›</span>' + (x[1] ? '<a href="' + x[1] + '">' + x[0] + '</a>' : '<b>' + x[0] + '</b>')).join('') + '</nav>';

/* =================================================================
   الصفحة الرئيسية
   ================================================================= */
let HPART = {}; try { HPART = JSON.parse(localStorage.getItem('gueschemi.hp') || '{}') || {}; } catch (e0) { HPART = {}; }
const isTpOv = (o) => /\bTP\b/.test((o.en || '') + ' ' + (o.ar || ''));
const hpBoxes = (nC, nT) => '<div class="hpsel"><button type="button" data-hp="cours" class="' + (HPART[CURS] === 'cours' ? 'on' : '') + '"><b>📖 الدروس</b><small class="lat">Cours · ' + nC + '</small></button><button type="button" data-hp="tp" class="' + (HPART[CURS] === 'tp' ? 'on' : '') + '"><b>🧪 الأعمال التطبيقية</b><small class="lat">TP · ' + nT + '</small></button></div>';
function home() {
  let tp = 0, tr = 0, tq = 0, ta = 0, tok = 0;
  const card = (ch) => {
    const s = chStats(ch); tp += s.pages; tr += s.read; tq += s.qn; ta += s.qa; tok += s.qok;
    const off = ch.qcm.find((x) => x.key === 'official'), pro = ch.qcm.find((x) => x.key === 'proposed');
    return '<a class="ccard' + (isCov(ch) ? ' cov' : '') + '" href="#/c/' + ch.id + '" style="--c:var(--c' + ch.id + ')">' + (isCov(ch) ? bgDiv(ch.cover, 'cban') : '') +
      '<span class="cnum"><small>' + (ch.part === 'tp' ? 'TP' : 'CH') + '</small><b class="lat">' + cn(ch) + '</b></span>' + (isCov(ch) ? '' : '<span class="cart">' + chArt(ch) + '</span>') +
      '<span class="ctx"><span class="lat en">' + esc(ch.en) + '</span><span class="ar">' + esc(ch.ar) + '</span><span class="tp lat">' + esc(ch.topics) + '</span>' +
      '<span class="facts">' + (ch.share != null ? '<span><b class="lat">' + ch.share + '%</b> من الامتحان</span>' : '') + '<span><b class="lat">' + s.pages + '</b> صفحة</span><span><b class="lat">' + (off ? off.q.length : 0) + '</b> رسمي</span><span><b class="lat">' + (pro ? pro.q.length : 0) + '</b> مقترح</span></span>' +
      '<span class="pbar"><i style="width:' + pct(s.read, s.pages) + '%"></i></span><span class="pl">الدروس <b class="lat">' + s.read + '/' + s.pages + '</b> · الكيسيام <b class="lat">' + s.qa + '/' + s.qn + '</b>' + (s.qa ? ' · صحيح <b class="lat">' + pct(s.qok, s.qa) + '%</b>' : '') + '</span></span></a>';
  };
  const cours = M.chapters.filter((c) => c.part !== 'tp'), tps = M.chapters.filter((c) => c.part === 'tp');
  const hp = tps.length ? HPART[CURS] : 'cours';
  const cards = hp === 'cours' ? cours.map(card).join('') : '', tpCards = hp === 'tp' ? tps.map(card).join('') : '';
  const nOff = Object.keys(ITEMS).filter((k) => inS(k) && ITEMS[k].set.key === 'official' && !isOpen(k)).length, nPro = Object.keys(ITEMS).filter((k) => inS(k) && ITEMS[k].set.key !== 'official').length;
  const first = (me.name || '').split(' ')[0];
  const nw = wrongKeys().length, nf = favKeys().length + favPages().length, nd = dueKeys().length, lastEx = prog.hist[0];
  VIEW.innerHTML =
    '<div class="hero' + (M.hero ? ' hcov' : '') + '">' + (M.hero ? bgDiv(M.hero, 'hero-bg') : '<div class="hero-art">' + subjIcon(CURS, 'hico') + '</div>') + '<div class="hero-in">' + subjTabs('hero') + '<p class="kick lat">' + subjIcon(CURS, 'kico') + esc(subj().en) + ' · ' + YEAR_EN + ' Pharmacy</p>' +
    '<h1>' + (first ? 'أهلاً ' + esc(first) + '، ' : '') + esc(subj().ar) + ' كاملة، شابيطر بشابيطر</h1>' +
    '<p class="lead">اقرأ كل درس مكتوباً، حلّ كيسيام الامتحانات والكيسيام المقترح، راجع أخطاءك كل يوم، ثم اختبر نفسك في امتحان تجريبي بالوقت.</p>' +
    '<form class="hsearch" data-search><input type="search" name="q" placeholder="ابحث في الدروس والأسئلة… مثلاً ' + ({ org: 'hybridization أو alkene', bio: 'Gram أو virus', stat: 'median أو variance', ana: 'sagittal أو تشريح', hist: 'Hippocrates أو جالينوس', bph: 'dimension أو dyne', bot: 'hyphae أو Ascomycetes', anc: 'pKa أو solvation', gnt: 'mitosis أو crossing-over', bch: 'glycolysis أو Km' }[CURS] || 'Slater أو هوند') + '" aria-label="بحث" autocomplete="off"><button type="submit" class="btn pri">بحث</button></form>' +
    '<div class="kpis"><span><b class="lat">' + nOff + '</b>كيسيام رسمي محلول</span><span><b class="lat">' + nPro + '</b>كيسيام مقترح</span><span><b class="lat">' + cours.reduce((n_, c_) => n_ + chStats(c_).pages, 0) + '</b>صفحة دروس</span><span><b class="lat">' + cours.length + '</b>شابيطرات</span>' + (tps.length ? '<span><b class="lat">' + tps.length + '</b>أعمال تطبيقية TP</span>' : '') + '</div>' +
    '<p class="acts">' + (prog.last ? '<a class="btn pri" href="' + esc(prog.last) + '">تابع من حيث توقفت ←</a>' : '<a class="btn pri" href="#/c/' + M.chapters[0].id + '">ابدأ بالشابيطر الأول ←</a>') + '<a class="btn ghost" href="#/exam">امتحان تجريبي</a></p>' +
    '</div></div>' +
    '<div class="wrap">' + (hp ? '<div class="overall card"><div><b>تقدّمك العام' + (tps.length ? (hp === 'tp' ? ' · الأعمال التطبيقية' : ' · الدروس') : '') + '</b>' + cloudBadge() + '</div>' +
    '<div class="ov"><span>الدروس</span><span class="pbar"><i style="width:' + pct(tr, tp) + '%"></i></span><b class="lat">' + pct(tr, tp) + '%</b></div>' +
    '<div class="ov"><span>الكيسيام</span><span class="pbar"><i style="width:' + pct(ta, tq) + '%"></i></span><b class="lat">' + pct(ta, tq) + '%</b></div>' +
    '<div class="ov"><span>الإجابات الصحيحة</span><span class="pbar ok"><i style="width:' + pct(tok, ta) + '%"></i></span><b class="lat">' + pct(tok, ta) + '%</b></div></div>' : '') +
    '<a class="minebn" href="#/mine"><b>📌 مراجعتي</b><small>كل ما ظلّلته وعلّمته ⭐ وغطّيته بشريط المراجعة وكتبته في الدروس، في مكان واحد</small><i>افتح ←</i></a>' +
    '<div class="tools five">' +
    '<a class="tool quran" href="#/quran"><i>☪</i><b>المصحف</b><small>بالتفسير وأحكام التجويد</small></a>' +
    '<a class="tool today" href="#/today"><i>↻</i><b>مراجعة اليوم</b><small>' + (nd ? '<span class="lat">' + nd + '</span> سؤالاً حان موعد مراجعته' : 'لا شيء اليوم، أحسنت') + '</small></a>' +
    '<a class="tool exam" href="#/exam"><i>⏱</i><b>' + (prog.exam ? 'امتحان جارٍ' : 'امتحان تجريبي') + '</b><small>' + (prog.exam ? 'الوقت المتبقي <span class="lat" data-timer>' + fmtT(examLeft()) + '</span>' : lastEx ? 'آخر نتيجة: <span class="lat">' + lastEx.ok + '/' + lastEx.n + '</span> (' + pct(lastEx.ok, lastEx.n) + '%)' : '20 إلى 100 سؤال بالوقت الذي تختاره') + '</small></a>' +
    (bankAll().length ? '<a class="tool bank" href="#/bank"><i>🗂</i><b>بنك الامتحانات</b><small>' + (prog.bk && prog.bk.run ? 'امتحان جارٍ · <span class="lat" data-bktimer>' + fmtT(bkLeft()) + '</span>' : 'المواضيع الرسمية بوقتها وورقة إجابة حقيقية') + '</small></a>' : '') +
    '<a class="tool wrong" href="#/mistakes"><i>✗</i><b>أخطائي</b><small>' + (nw ? '<span class="lat">' + nw + '</span> سؤالاً تحتاج مراجعة' : 'لا أخطاء الآن') + '</small></a>' +
    '<a class="tool fav" href="#/fav"><i>★</i><b>المفضلة</b><small>' + (nf ? '<span class="lat">' + nf + '</span> عنصراً محفوظاً' : 'احفظ أي درس أو سؤال بالنجمة') + '</small></a>' +
    '<a class="tool cards" href="#/cards"><i>❐</i><b>بطاقات المراجعة</b><small>' + (fcDueAll() ? '<span class="lat">' + fcDueAll() + '</span> بطاقة حان موعدها' : 'التعاريف والقوانين في بطاقات سريعة') + '</small></a>' +
    '</div>' +
    (M.overview && M.overview.length ? '<a class="ovban" href="#/stats">' + bgDiv(M.overview[0].img, 'ovimg') + '<span class="ovtx"><b>📊 ' + esc(M.overview[0].ar || 'إحصائيات الامتحان') + '</b><small>كم سؤالاً جاء من كل درس في كل سنة، ووزن كل درس في الامتحان</small><i>افتح ←</i></span></a>' : '') +
    (sumCh() ? '<a class="ovban sumban" href="#/summary">' + bgDiv(M.summary.pdf[0], 'ovimg') + '<span class="ovtx"><b>📘 الملخص الشامل</b><small>' + esc(M.summary.ar) + ' · <span class="lat">' + M.summary.pdf.length + '</span> صفحة · اكتب ملاحظاتك عليه</small><i>افتح ←</i></span></a>' : '') +
    (tps.length ? hpBoxes(cours.length, tps.length) + (hp ? '' : '<p class="hint" style="text-align:center;margin:8px 0 18px">اختر «الدروس» أو «الأعمال التطبيقية» لتظهر لك محتوياتها وإحصائياتها</p>') : '<h2 class="h2">الشابيطرات</h2>') +
    (hp === 'tp' ? '<div class="cgrid" id="tp">' + tpCards + '</div>' : hp ? '<div class="cgrid">' + cards + '</div>' : '') + '</div>';
  hydrate();
}

/* =================================================================
   الإحصائيات
   ================================================================= */
function stats() {
  const hasTp = M.chapters.some((c) => c.part === 'tp'), sp = hasTp ? (HPART[CURS] || 'cours') : 'cours';
  const ovs = hasTp ? M.overview.filter((o) => isTpOv(o) === (sp === 'tp')) : M.overview;
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['الإحصائيات']]) + (hasTp ? (HPART[CURS] ? '' : (HPART[CURS] = 'cours', '')) + hpBoxes(M.chapters.filter((c) => c.part !== 'tp').length, M.chapters.filter((c) => c.part === 'tp').length) : '') +
    '<header class="phead"><h1>الإحصائيات وخطة المراجعة</h1><p>تحليل أسئلة الامتحانات الرسمية' + (yrSpan(officialQs()) ? ' (' + yrSpan(officialQs()).replace(' → ', ' إلى ') + ')' : '') + ': أهمية كل شابيطر، المواضيع المتكررة، وكيف توزع وقت مراجعتك. اضغط على أي لوحة لتكبيرها.</p></header>' +
    ovs.map((p, i) => '<section class="ovp"><h2><span class="lat">' + (i + 1) + '</span>' + esc(p.ar) + '<small class="lat">' + esc(p.en) + '</small></h2>' + fig(p.img, 'zoomable', '16 / 9') + '</section>').join('') + '</div>';
  hydrate();
}

/* =================================================================
   الشابيطر
   ================================================================= */
function chapter(ch) {
  const s = chStats(ch);
  const secs = ch.sections.map((sec) =>
    '<div class="sec"><h3><span class="lat key">' + esc(sec.key === 'intro' ? '·' : sec.key) + '</span><span>' + esc(sec.ar) + '<small class="lat">' + esc(sec.en) + '</small></span></h3><ol class="plist">' +
    sec.pages.map((p) => '<li><a href="#/c/' + ch.id + '/p/' + p.n + '"' + (readP(p.n) ? ' class="done"' : '') + '><span class="lat">' + esc(p.t) + '</span>' + (isFav('p' + p.n) ? '<i class="fv">★</i>' : '') + '<i class="ck"></i></a></li>').join('') +
    '</ol></div>').join('');
  const rev = ch.revision.map((p) => '<a class="tile" href="#/c/' + ch.id + '/p/' + p.n + '"><b>' + esc(p.ar || 'مراجعة') + '</b><small class="lat">' + esc(p.t) + '</small>' + (readP(p.n) ? '<i class="ck"></i>' : '') + '</a>').join('');
  const qs = ch.qcm.map((set) => {
    const keys = SETKEYS[sk(ch.id, set.key)], a = keys.filter(res).length, ok = keys.filter((k) => res(k) && res(k).ok).length;
    return '<a class="qtile ' + set.key + '" href="#/c/' + ch.id + '/q/' + set.key + '"><span class="qk">' + (set.key === 'official' ? 'EXAM' : 'NEW') + '</span><b>' + esc(set.ar) + '</b><small><span class="lat">' + qWord(set.q.length) + '</span>' + (set.key === 'official' ? (yrSpan(set.q) ? ' من امتحانات ' + yrSpan(set.q).replace(' → ', ' إلى ') : ' من الامتحانات') : ' بنفس أسلوب الامتحان') + '</small>' +
      '<span class="pbar"><i style="width:' + pct(a, set.q.length) + '%"></i></span><span class="pl">' + (a ? 'أجبت عن <b class="lat">' + a + '/' + set.q.length + '</b> · صحيح <b class="lat">' + ok + '</b>' : 'لم تبدأ بعد') + '</span><span class="go">' + (a && a < set.q.length ? 'تابع' : a ? 'راجع' : 'ابدأ') + ' ←</span></a>';
  }).join('');
  const nw = wrongKeys(ch.id).length;
  VIEW.innerHTML = '<div class="chero' + (isCov(ch) ? ' cov' : '') + '" style="--c:var(--c' + ch.id + ')">' + (isCov(ch) ? bgDiv(ch.cover, 'chero-bg') : '<div class="chart-bg">' + chArt(ch, 'art big') + '</div>') + '<div class="wrap chero-in"><div class="ctext"><nav class="crumb inv"><a href="#/">الرئيسية</a><span>›</span><b>' + chT(ch) + '</b></nav>' +
    '<p class="kick lat">' + (ch.part === 'tp' ? 'Practical ' : 'Chapter ') + cn(ch) + '</p><h1><span class="lat">' + esc(ch.en) + '</span><span class="ar">' + esc(ch.ar) + '</span></h1><p class="tp lat">' + esc(ch.topics) + '</p>' +
    (ch.share != null ? '<div class="chips"><span><b class="lat">' + ch.share + '%</b> من أسئلة الامتحان</span><span>الترتيب <b class="lat">#' + ch.rank + '</b></span><span><b class="lat">' + ch.app + '</b> ظهوراً في الامتحانات</span></div>' : '<div class="chips"><span><b class="lat">' + FLOW[ch.id].length + '</b> صفحة</span><span><b class="lat">' + ch.qcm.reduce((a, x) => a + x.q.length, 0) + '</b> سؤال كيسيام</span></div>') +
    '<p class="acts"><a class="btn pri" href="#/c/' + ch.id + '/p/' + FLOW[ch.id][0].n + '">' + (s.read ? 'تابع الدروس' : 'ابدأ الدرس') + ' ←</a><a class="btn ghost" href="#/c/' + ch.id + '/q/official">كيسيام الامتحانات</a>' + (ch.pdf && ch.pdf.length ? '<a class="btn ghost" href="#/c/' + ch.id + '/pdf">📄 الدرس كاملاً PDF</a>' : '') + (ch.info ? '<a class="btn ghost" href="#/c/' + ch.id + '/info">▦ الملخص في صورة</a>' : '') + dlBtn(ch) + '</p></div>' +
    '<div class="ccover' + (ch.ratio ? ' tall' : '') + '">' + fig(ch.cover, 'cover', ch.ratio || '16 / 9') + '</div></div></div>' +
    '<div class="wrap"><div class="cprog card"><div class="ov"><span>الدروس المقروءة</span><span class="pbar"><i style="width:' + pct(s.read, s.pages) + '%"></i></span><b class="lat">' + s.read + '/' + s.pages + '</b></div>' +
    '<div class="ov"><span>الكيسيام المحلول</span><span class="pbar"><i style="width:' + pct(s.qa, s.qn) + '%"></i></span><b class="lat">' + s.qa + '/' + s.qn + '</b></div></div>' +
    '<h2 class="h2">الدروس</h2><div class="secs">' + secs + '</div>' +
    '<h2 class="h2">الكيسيام</h2><div class="qgrid">' + qs + '</div>' +
    (nw ? '<p class="wrongline">لديك <b class="lat">' + nw + '</b> أخطاء في هذا الشابيطر. <a href="#/review/wrong' + ch.id + '/1">راجعها الآن ←</a></p>' : '') +
    '<h2 class="h2">أدوات المراجعة</h2><div class="tgrid">' + (ch.pdf && ch.pdf.length ? '<a class="tile pdft" href="#/c/' + ch.id + '/pdf"><b>📄 الدرس كاملاً PDF مع ملاحظاتك</b><small>الدرس والكيسيام والحلول · <span class="lat">' + ch.pdf.length + '</span> صفحة · اكتب وظلّل وتُحفظ ملاحظاتك</small>' + (readP('f' + ch.id) ? '<i class="ck"></i>' : '') + '</a>' : '') + (ch.info ? '<a class="tile inft" href="#/c/' + ch.id + '/info"><b>▦ الملخص في صورة</b><small>Infographic · كل الدرس في صفحة واحدة</small>' + (readP('i' + ch.id) ? '<i class="ck"></i>' : '') + '</a>' : '') + (ch.flash ? '<a class="tile fct" href="#/cards/' + ch.id + '"><b>❐ بطاقات المراجعة</b><small>Flashcards · ' + fcLine(ch) + '</small></a>' : '') + rev + '</div></div>';
  hydrate();
}

/* =================================================================
   صفحة الدرس (نص + صور توضيحية، أو الصفحة الأصلية)
   ================================================================= */
/* مساعد Gemini: السياق من نص الدرس أولاً */
const strip = (h) => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)>/gi, '\n$&'); return d.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim(); };
function pageTxt(T, n) { const P = T && T.pages && T.pages[n]; return P ? ((P.en || '') + (P.ar ? ' · ' + P.ar : '') + '\n' + strip(P.html)) : ''; }
function lessonSearch(T, query, skip) {   // أقرب صفحات الدرس إلى السؤال (كلمات مشتركة)
  if (!T || !T.pages) return '';
  const words = (query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !/^(ما|هي|هو|التي|الذي|هذا|هذه|لماذا|كيف|what|the|and|why|how)$/.test(w));
  if (!words.length) return '';
  const sc = Object.keys(T.pages).filter((n) => String(n) !== String(skip)).map((n) => { const t = pageTxt(T, n).toLowerCase(); let k = 0; words.forEach((w) => { if (t.indexOf(w) >= 0) k++; }); return [k, n, t]; }).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 2);
  return sc.map((x) => pageTxt(T, x[1])).join('\n---\n').slice(0, 5000);
}
async function aiCtx(question) {
  const r = parse();
  if (/^exam/.test(r.v) && prog && prog.exam) return { block: 'الامتحان التجريبي جارٍ: المساعد متوقف حتى تنهي الامتحان.' };
  if (window.__gcPdfCtx) { try { const c = window.__gcPdfCtx(); if (c) { const ch = c.ch; let T = null; try { T = ch ? await chText(ch) : null; } catch (e) {} if (question && T) c.more = lessonSearch(T, question); delete c.ch; return c; } } catch (e) {} }
  const ch = r.ch;
  if (!ch) return { label: 'Gues Chemi', text: '', key: 'home', kind: 'home' };
  let T = null; try { T = await chText(ch); } catch (e) {}
  let lab = ch.en + ' · ' + ch.ar, key = 'c' + ch.id, text = '', kind = 'chapter', skip = null;
  if (r.v === 'page') { const p = FLOW[ch.id][r.i]; lab += ' · ' + (p.secAr || '') + ' · ' + (p.t || ''); key += 'p' + p.n; text = pageTxt(T, p.n); skip = p.n; kind = 'page'; }
  else if (r.v === 'quiz') {
    const q = r.set.q[r.i], Q = T && T.q && T.q['c' + ch.id + r.set.key[0] + q.n];
    lab += ' · كيسيام ' + (r.set.ar || '') + ' · السؤال ' + (r.i + 1); key += 'q' + r.set.key + r.i; kind = 'qcm'; skip = q.p;
    if (Q) text = 'سؤال كيسيام (قد يكون أكثر من جواب صحيح):\n' + (Q.en || '') + (Q.ar ? '\n' + Q.ar : '') + '\n' + (Q.opts || []).map((o) => o.L + ') ' + (o.en || '') + (o.ar ? ' / ' + o.ar : '')).join('\n') +
      (q.ans ? '\nالجواب الرسمي: ' + q.ans.split('').join(', ') : '\nلا يوجد تصحيح رسمي لهذا السؤال.') + (Q.s ? '\nالتصحيح المرفق في الموقع:\n' + strip(Q.s) : '');
    if (q.p) text += '\n\nصفحة الدرس المرتبطة بالسؤال:\n' + pageTxt(T, q.p);
  }
  else if (T && T.pages) { text = 'محتوى الفصل (عناوين): ' + Object.keys(T.pages).map((n) => T.pages[n].en + (T.pages[n].ar ? ' / ' + T.pages[n].ar : '')).join(' · '); }
  const c = { label: lab, text: text.slice(0, 9000), key: key, kind: kind };
  if (question && T) c.more = lessonSearch(T, question, skip);
  return c;
}
/* ---------- الدراسة دون إنترنت: تحميل درس كامل إلى الجهاز ---------- */
const DLK = (ch) => 'gueschemi.dl.' + YEAR + '.' + ch.id;
function dlState(ch) { try { return JSON.parse(localStorage.getItem(DLK(ch)) || 'null'); } catch (e) { return null; } }
function dlBtn(ch) {
  const st = dlState(ch), fresh = st && st.b === (ch.build || '') && st.ok;
  return '<button type="button" class="btn ghost dlb' + (fresh ? ' done' : '') + '" data-act="dl" data-ch="' + ch.id + '">' + (fresh ? '✓ محمّل للدراسة دون إنترنت' : st ? '⬇ حدّث النسخة المحمّلة' : '⬇ تحميل للدراسة دون إنترنت') + '</button>';
}
const DL_KEYS = { img: 1, imgs: 1, cover: 1, art: 1, info: 1, text: 1, stext: 1, flash: 1, pdf: 1, pdfT: 1 };
const DL_RX = /\bx[a-z]{0,4}\d*[a-z0-9]*_[a-z0-9_]+\b/g;
let DLRUN = null;
// يحمّل كل ملفات كائن (درس أو مادة) إلى ذاكرة الجهاز
async function dlIds(obj, onProg) {
  const todo = [], seen = new Set();
  const add = (id) => { if (typeof id === 'string' && id.indexOf('_') > 0 && !seen.has(id) && id.length < 80) { seen.add(id); todo.push(id); } };
  (function walk(o, k) {
    if (Array.isArray(o)) o.forEach((x) => walk(x, k));
    else if (o && typeof o === 'object') Object.keys(o).forEach((kk) => walk(o[kk], kk));
    else if (typeof o === 'string' && (DL_KEYS[k] || /^x[a-z]{0,4}\d*[a-z0-9]*_[a-z0-9_]+$/.test(o))) add(o);
  })(obj, '');
  let done = 0, fail = 0, bytes = 0, i = 0;
  if (onProg) onProg(done, todo.length, bytes);
  async function worker() {
    while (i < todo.length) {
      const id = todo[i++];
      try {
        const r = await cacheDoc(id);
        bytes += r.d.length;
        if (r.d && r.d.slice(0, 5) !== 'data:') (r.d.match(DL_RX) || []).forEach(add);   // صور داخل نصوص الدرس
      } catch (e) { fail++; }
      done++; if (onProg && (done % 3 === 0 || done === todo.length)) onProg(done, todo.length, bytes);
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { ok: fail === 0 || fail < todo.length * 0.02, fail: fail, bytes: bytes, n: todo.length };
}
function dlShell() {   // ملفات الموقع نفسها (حتى يفتح دون إنترنت)
  return Promise.all(['pdfv.js', 'ai.js', 'rich.js', 'art.js', 'katex.min.js', 'katex.min.css', 'katex-auto-render.min.js', 'katex-mhchem.min.js'].map((f) => fetch(f + (f.indexOf('katex') === 0 ? '' : '?v=' + APP_V)).catch(() => {}))).catch(() => {});
}
const MB = (b) => Math.round(b / 1048576);
function saveDl(ch, r) { try { localStorage.setItem(DLK(ch), JSON.stringify({ b: ch.build || '', ok: r.ok, t: now(), n: r.n, mb: MB(r.bytes) })); } catch (e) {} }
function persist() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }
async function downloadCh(ch, btn) {
  if (DLRUN) { toast('يوجد تحميل جارٍ، انتظر حتى ينتهي.'); return; }
  if (!navigator.onLine) { btn.textContent = '⚠ تحتاج الإنترنت للتحميل'; return; }
  DLRUN = 'ch'; persist();
  const r = await dlIds(ch, (d, n, b) => { if (btn.isConnected) btn.textContent = '⬇ جارٍ التحميل… ' + d + '/' + n + ' (' + MB(b) + ' MB)'; });
  await dlShell();
  saveDl(ch, r); DLRUN = null;
  if (btn.isConnected) btn.outerHTML = dlBtn(ch);
  renderUser();
  toast(r.ok ? '✓ حُمّل الدرس (' + MB(r.bytes) + ' MB). يمكنك دراسته دون إنترنت.' : '⚠ لم يكتمل التحميل (' + r.fail + ' ملف). أعد المحاولة بإنترنت أفضل.');
}
/* تحميل كل المواد والدروس ضربة واحدة (زر في أعلى الموقع) */
let DLALL = null;   // {i, n, mb}
function allChapters() { return [].concat(...Object.values(MS || {}).map((m) => m.chapters || [])); }
function dlAllState() {
  const L = allChapters(); if (!L.length) return { n: 0, fresh: 0 };
  const fresh = L.filter((ch) => { const st = dlState(ch); return st && st.ok && st.b === (ch.build || ''); }).length;
  return { n: L.length, fresh: fresh };
}
function dlChip() {
  if (DLALL) return '<button type="button" class="chip dlall run" data-act="dlall" title="جارٍ تحميل كل الدروس">⬇ ' + DLALL.i + '/' + DLALL.n + '<span class="wd"> · ' + DLALL.mb + 'MB</span></button>';
  const s = dlAllState(); if (!s.n) return '';
  if (s.fresh === s.n) return '<button type="button" class="chip dlall done" data-act="dlall" title="كل الدروس محمّلة للدراسة دون إنترنت">✓<span class="wd"> محمّل</span></button>';
  return '<button type="button" class="chip dlall" data-act="dlall" title="تحميل كل الدروس للدراسة دون إنترنت">⬇ ' + (s.fresh ? 'أكمل<span class="wd"> التحميل</span>' : 'تحميل<span class="wd"> الكل</span>') + '</button>';
}
async function downloadAll() {
  if (DLALL) { toast('التحميل جارٍ: ' + DLALL.i + '/' + DLALL.n + ' درس · ' + DLALL.mb + ' MB'); return; }
  if (DLRUN) { toast('يوجد تحميل جارٍ، انتظر حتى ينتهي.'); return; }
  const s = dlAllState();
  if (s.n && s.fresh === s.n) { toast('✓ كل الدروس (' + s.n + ') محمّلة. يمكنك الدراسة دون إنترنت.'); return; }
  if (!navigator.onLine) { toast('⚠ تحتاج الإنترنت للتحميل.'); return; }
  if (!confirm('تحميل كل المواد والدروس (' + s.n + ' درس) للدراسة دون إنترنت؟\n\nالحجم كبير (قد يصل إلى مئات MB)، فاستعمل Wi-Fi إن أمكن، واترك الموقع مفتوحاً حتى ينتهي.\nالدروس المحمّلة سابقاً لا تُحمّل مرة ثانية.')) return;
  persist(); DLRUN = 'all';
  const subs = Object.values(MS || {});
  const L = allChapters().filter((ch) => { const st = dlState(ch); return !(st && st.ok && st.b === (ch.build || '')); });
  DLALL = { i: 0, n: L.length, mb: 0 }; renderUser();
  let bytes = 0, bad = 0;
  // صور المادة العامة (الغلاف، الإحصائيات…)
  for (const m of subs) { const o = Object.assign({}, m); delete o.chapters; try { bytes += (await dlIds(o)).bytes; } catch (e) {} }
  for (const ch of L) {
    if (!navigator.onLine) { bad++; break; }
    const r = await dlIds(ch, (d, n, b) => { DLALL.mb = MB(bytes + b); const c = document.querySelector('.chip.dlall'); if (c) c.innerHTML = '⬇ ' + (DLALL.i + 1) + '/' + DLALL.n + '<span class="wd"> · ' + DLALL.mb + 'MB</span>'; });
    bytes += r.bytes; saveDl(ch, r); if (!r.ok) bad++;
    DLALL.i++; DLALL.mb = MB(bytes);
  }
  await dlShell();
  DLALL = null; DLRUN = null; renderUser();
  document.querySelectorAll('.dlb').forEach((b) => { const ch = allChapters().find((c) => String(c.id) === b.dataset.ch); if (ch) b.outerHTML = dlBtn(ch); });
  toast(bad ? '⚠ لم يكتمل تحميل ' + bad + ' درس. اضغط «أكمل التحميل» عندما يكون الإنترنت أفضل.' : '✓ حُمّل كل شيء (' + MB(bytes) + ' MB). يمكنك الآن الدراسة دون إنترنت.');
}
/* شريط «دون إنترنت» */
function netBar() {
  let b = document.getElementById('gcnet');
  if (navigator.onLine) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'gcnet'; b.textContent = '📴 أنت دون إنترنت — تعمل الدروس التي حمّلتها أو فتحتها سابقاً، وتُحفظ ملاحظاتك وتقدّمك على الجهاز ثم تُرفع لاحقاً.'; document.body.appendChild(b); }
}
window.addEventListener('online', netBar); window.addEventListener('offline', netBar); netBar();

/* مساعد Gemini: يُحمَّل عند أول ضغطة فقط */
let aiOn = false;
function startAI() {
  if (aiOn) return; aiOn = true;
  import('./ai.js?v=170').then((m) => m.mountAI({
    email: () => (me && me.email) || '',
    getCtx: aiCtx,
    listChats: () => listChats(me.email), saveChat: (id, j) => saveChat(me.email, id, j), delChat: (id) => delChat(me.email, id)
  })).catch(() => { aiOn = false; });
}
/* الدرس PDF: الصفحات صور محمية + أدوات كتابة، والملاحظات تُحفظ في حساب الطالب */
function pdfPage(ch, i) {
  if (!readP('f' + ch.id)) { prog.r['f' + ch.id] = now(); save(); }
  VIEW.innerHTML = '<div class="pvwrap"></div>';
  PDFV = mountPdf(VIEW.firstChild, {
    ch: ch, start: i, esc: esc, wm: watermark, getImage: getImage, uid: me.email,
    loadNotes: (cid) => loadNotes(me.email, cid), saveNotes: (cid, j) => saveNotes(me.email, cid, j), mig: (d) => noteMig(ch, d),
    loadMedia: (id) => loadMedia(me.email, id), saveMedia: (id, d) => saveMedia(me.email, id, d)
  });
}
/* الملخص البصري (Infographic): كل الدرس في صورة واحدة للمراجعة السريعة */
function infoPage(ch) {
  if (!readP('i' + ch.id)) { prog.r['i' + ch.id] = now(); save(); }
  VIEW.innerHTML = '<div class="wrap reader infopg">' + crumbs([[chT(ch) + ' · ' + esc(ch.ar), '#/c/' + ch.id], ['الملخص في صورة']]) +
    '<header class="rhead" style="--c:var(--c' + ch.id + ')">' + (isCov(ch) ? bgDiv(ch.cover, 'rart rcov') : '<span class="rart">' + chArt(ch) + '</span>') +
    '<div><p class="kick"><span>الملخص في صورة</span><span class="lat"> · Infographic</span></p><h1 class="lat">' + esc(ch.en) + '</h1><p class="sub">' + esc(ch.ar) + ' · مراجعة سريعة لكل الدرس قبل الامتحان</p></div></header>' +
    '<p class="hint"><button type="button" class="btn sm" data-zoom>⤢ تكبير وملء الشاشة</button><span>اضغط على الصورة لتكبيرها وتحريكها.</span></p>' +
    '<div class="infobox">' + fig(ch.info, 'zoomable info', ch.infoRatio || '9 / 16') + '</div>' +
    '<p class="acts center"><a class="btn pri" href="#/c/' + ch.id + '/p/' + FLOW[ch.id][0].n + '">اقرأ الدرس كاملاً ←</a><a class="btn" href="#/c/' + ch.id + '/q/official">كيسيام الامتحانات</a><a class="btn ghost" href="#/c/' + ch.id + '">رجوع إلى الشابيطر</a></p></div>';
  hydrate();
}
function page(ch, i) {
  const rid = renderId;
  const list = FLOW[ch.id], p = list[i], prev = list[i - 1], next = list[i + 1];
  if (!readP(p.n)) { prog.r[p.n] = now(); save(); }
  const secPages = list.filter((x) => x.sec === p.sec && x.rev === p.rev);
  const k = secPages.indexOf(p) + 1;
  const nav = (x, dir) => x ? '<a class="pn ' + dir + '" data-nav="' + dir + '" href="#/c/' + ch.id + '/p/' + x.n + '"><small>' + (dir === 'prev' ? '→ السابق' : 'التالي ←') + '</small><span class="lat">' + esc(x.t) + '</span></a>' : '<span class="pn empty"></span>';
  const endNext = next ? nav(next, 'next') : '<a class="pn next" data-nav="next" href="#/c/' + ch.id + '/q/official"><small>انتهت الدروس ←</small><span>انتقل إلى كيسيام الامتحانات</span></a>';
  VIEW.innerHTML = '<div class="wrap reader">' + crumbs([[chT(ch) + ' · ' + esc(ch.ar), '#/c/' + ch.id], [esc(p.secAr)]]) +
    '<header class="rhead" style="--c:var(--c' + ch.id + ')">' + (isCov(ch) ? bgDiv(ch.cover, 'rart rcov') : '<span class="rart">' + chArt(ch) + '</span>') + '<div><p class="kick"><span>' + esc(p.secAr) + '</span>' + (p.rev ? '' : '<span class="lat"> · ' + esc(p.sec) + '</span>') + '</p><h1 class="lat">' + esc(p.t) + '</h1><p class="artitle" dir="rtl" data-artitle></p></div>' +
    '<div class="rmeta">' + star('p' + p.n, true) + '<span class="lat" dir="ltr">' + k + ' / ' + secPages.length + '</span><span class="sep"></span><span>صفحة <b class="lat">' + (i + 1) + '</b> من <b class="lat">' + list.length + '</b></span></div></header>' +
    '<div class="rbar"><i style="width:' + pct(i + 1, list.length) + '%;background:var(--c' + ch.id + ')"></i></div>' +
    '<div class="rtools">' + modeSwitch('p') + (viewMode !== 'orig' && ch.text ? langSwitch() : '') + '</div>' +
    vidBox(ch, p) + '<div class="lbody" id="lbody">' + (viewMode === 'orig' || !ch.text ? origFigs(ch, p) + '<p class="hint"><button type="button" class="btn sm" data-zoom>⤢ تكبير وملء الشاشة</button><span>على الهاتف: أدِر الشاشة أفقياً أو استعمل زر التكبير.</span></p>' : loading) + '</div>' +
    '<p class="repline"><button type="button" class="btn sm ghost2 rep" data-act="report" data-kind="page" data-label="' + esc(subj(ch.sub).ar + ' · ' + chT(ch) + ' ' + ch.ar + ' · ' + p.secAr + ' · صفحة ' + (i + 1)) + '" data-href="#/c/' + ch.id + '/p/' + p.n + '">⚑ وجدت خطأ في هذه الصفحة؟</button></p>' +
    '<div class="pnav">' + nav(prev, 'prev') + endNext + '</div></div>';
  hydrate();
  chText(ch).then((T) => {
    if (rid !== renderId || !T) return;
    const P = T.pages[p.n];
    const at = $('[data-artitle]'); if (at && P && P.ar) at.textContent = P.ar;
    if (viewMode !== 'orig' && P && !(P.html || '').trim()) { $('#lbody').innerHTML = origFigs(ch, p); hydrate($('#lbody')); return; }   // صفحة بلا نص (كيسيام، ملخص، خريطة ذهنية): الصفحة الأصلية
    if (viewMode !== 'orig' && P) {
      $('#lbody').innerHTML = '<article class="lesson" data-lang="' + langMode + '" style="--c:var(--c' + ch.id + ')"><i class="wm tw"></i>' + fmt(P.html) + (ch.build ? '<p class="cbuild lat">' + esc(ch.build) + '</p>' : '') + '</article>';
      lessonExtras(ch, p);
      hydrate($('#lbody'));
    }
  }).catch(() => { if (rid === renderId && viewMode !== 'orig') { $('#lbody').innerHTML = origFigs(ch, p); hydrate(); } });
  prefetch(next && next.img);
}

/* =================================================================
   شاشة السؤال الموحّدة (تدريب · مراجعة · امتحان · تصحيح)
   ================================================================= */
// سؤال كل خياراته خاطئة في PDF (التصحيح «—»): نضيف خيار «لا يوجد جواب» ورمزه 0
const NONE = '0';
const ansLbl = (a) => a === NONE ? 'لا يوجد جواب' : a;
const NONE_NOTE = '<div class="nonenote" dir="rtl"><b>ℹ️ ملاحظة:</b> في هذا السؤال كل الخيارات خاطئة (التصحيح في PDF: «—»)، وأضفنا خيار «لا يوجد جواب» للتدريب فقط. <b>في الاختبار الحقيقي لا يوجد هذا الخيار: اترك خانة السؤال فارغة ولا تشطب أي شيء.</b></div>';
function noneRow(q, sel, r, locked, letters) {
  if (q.ans !== NONE) return '';
  let c = letters ? 'opt none' : 'orow none';
  if (sel.indexOf(NONE) >= 0) c += ' on';
  if (r) c += r.s.indexOf(NONE) >= 0 ? ' good' : ' miss';
  const dis = locked ? ' disabled' : '', pr = ' aria-pressed="' + (sel.indexOf(NONE) >= 0) + '"';
  if (letters) return '<button type="button" class="' + c + '" data-opt="' + NONE + '"' + dis + pr + '><b>لا يوجد جواب</b></button>';
  return '<button type="button" class="' + c + '" data-opt="' + NONE + '"' + dis + pr + '><b class="ol lat">∅</b><span class="ot"><span class="oa" dir="rtl"><b>لا يوجد جواب</b> · None of the options is correct</span></span>' + (r && r.s.indexOf(NONE) >= 0 ? '<i class="om">✓</i>' : '') + '</button>';
}
function optRows(key, q, T, sel, r, locked) {
  const opts = q.opts.split('').map((L) => {
    const o = T && T.opts.find((x) => x.L === L);
    let c = 'orow';
    if (sel.indexOf(L) >= 0) c += ' on';
    if (r && q.ans) { const good = q.ans.indexOf(L) >= 0, picked = r.s.indexOf(L) >= 0; c += good && picked ? ' good' : good ? ' miss' : picked ? ' bad' : ' dim'; } else if (r && r.s.indexOf(L) >= 0) c += ' on';
    const body = o ? '<span class="ot">' + (o.en ? '<span class="oe" dir="ltr">' + fmt(o.en) + '</span>' : '') + (o.ar ? '<span class="oa" dir="rtl">' + fmt(o.ar) + '</span>' : '') + (o.fig || '') + '</span>' : '<span class="ot"></span>';
    const mark = r && q.ans ? (q.ans.indexOf(L) >= 0 ? '<i class="om">✓</i>' : r.s.indexOf(L) >= 0 ? '<i class="om">✗</i>' : '') : '';
    return '<button type="button" class="' + c + '" data-opt="' + L + '"' + (locked ? ' disabled' : '') + ' aria-pressed="' + (sel.indexOf(L) >= 0) + '"><b class="ol lat">' + L + '</b>' + body + mark + '</button>';
  }).join('');
  return '<div class="olist" dir="ltr">' + opts + noneRow(q, sel, r, locked, false) + '</div>' + (q.ans === NONE ? NONE_NOTE : '');
}
function letterRow(q, sel, r, locked) {
  return '<div class="opts">' + q.opts.split('').map((L) => {
    let c = 'opt';
    if (sel.indexOf(L) >= 0) c += ' on';
    if (r && q.ans) { const good = q.ans.indexOf(L) >= 0, picked = r.s.indexOf(L) >= 0; c += good && picked ? ' good' : good ? ' miss' : picked ? ' bad' : ' dim'; }
    return '<button type="button" class="' + c + '" data-opt="' + L + '"' + (locked ? ' disabled' : '') + ' aria-pressed="' + (sel.indexOf(L) >= 0) + '"><b class="lat">' + L + '</b></button>';
  }).join('') + noneRow(q, sel, r, locked, true) + '</div>' + (q.ans === NONE ? NONE_NOTE : '');
}
function qscreen(ctx) {
  CUR = ctx;
  const rid = renderId;
  const keys = ctx.keys, i = Math.max(0, Math.min(keys.length - 1, ctx.i)), key = keys[i], it = ITEMS[key], q = it.q;
  ctx.i = i;
  const mode = ctx.mode, live = mode === 'exam';
  const r = ctx.result(key);
  const sel = live ? (prog.exam.ans[key] || '').split('').filter(Boolean) : r ? r.s.split('') : (quizSel[key] || []);
  const locked = !!r || (live && (examLeft() <= 0 || (prog.exam.lock && prog.exam.lock[key])));
  ctx.locked = locked;
  const chips = keys.map((k, j) => { const st = ctx.chip(k, j); const dis = ctx.chipDisabled && ctx.chipDisabled(j); return dis ? '<span class="qc dis' + (j === i ? ' cur' : '') + '"><span class="lat">' + (j + 1) + '</span></span>' : '<a class="qc' + (j === i ? ' cur' : '') + (st ? ' ' + st : '') + '" href="' + ctx.href(j) + '" aria-label="سؤال ' + (j + 1) + '"><span class="lat">' + (ctx.num ? ctx.num(k, j) : j + 1) + '</span></a>'; }).join('');
  const open = !q.ans;
  const lessonLink = q.p ? '<a href="#/c/' + it.ch.id + '/p/' + q.p + '">افتح الدرس ←</a>' : '<a href="#/c/' + it.ch.id + '">افتح الدروس ←</a>';
  const verdict = r && open ? '<div class="verdict open" role="status"><b>📖 هذا السؤال بلا تصحيح في الملف</b><span>إجابتك: <b class="lat">' + esc(r.s) + '</b> · اعتمد على الدرس في حلك. ' + lessonLink + '</span></div>' : r ? '<div class="verdict ' + (r.ok ? 'ok' : qst(r.s, q.ans) === 'pa' ? 'pa' : 'ko') + '" role="status"><b>' + (r.ok ? '✓ إجابة صحيحة' : qst(r.s, q.ans) === 'pa' ? '◐ إجابة صحيحة جزئياً · ينقصك: <span class="lat">' + esc(ansLbl(norm(q.ans).split('').filter((c) => norm(r.s).indexOf(c) < 0).join(''))) + '</span>' : r.s ? '✗ إجابة غير صحيحة' : '— لم تُجب عن هذا السؤال') + '</b><span>' + (r.s ? 'إجابتك: <b class="lat">' + esc(ansLbl(r.s)) + '</b> · ' : '') + 'الصحيح: <b class="lat">' + esc(ansLbl(q.ans)) + '</b></span></div>' : '';
  const years = (open ? '<span class="yrs nokey">بدون تصحيح · اعتمد على الدرس</span>' : '') + (q.years && q.years.length ? '<span class="yrs">ظهر في: <b class="lat">' + q.years.join(' · ') + '</b>' + (q.years.length > 1 ? ' <em class="lat">×' + q.years.length + '</em>' : '') + '</span>' : (it.set.key === 'proposed' ? '<span class="yrs">سؤال مقترح</span>' : ''));
  const src = mode === 'practice' ? '' : '<a class="srcq" href="#/c/' + it.ch.id + '/q/' + it.set.key + '/' + (it.i + 1) + '" style="--c:var(--c' + it.ch.id + ')"><b class="lat">' + chT(it.ch) + '</b> ' + KIND_AR[it.set.key] + ' · س<span class="lat">' + q.n + '</span></a>';
  const flagged = live && prog.exam.flag && prog.exam.flag[key];
  let action = '';
  if (live) action = '<button type="button" class="btn ghost2 flag' + (flagged ? ' on' : '') + '" data-q="flag">' + (flagged ? '⚑ مُعلَّم للمراجعة' : '⚐ علّم للمراجعة') + '</button>';
  else if (!r) action = '<button type="button" class="btn pri check" data-q="check"' + (sel.length ? '' : ' disabled') + '>تحقّق من الإجابة</button>';
  if (!live && it.ch.text) action += '<button type="button" class="btn ghost2 aiq" data-act="aiq">✨ اشرح مع Gemini</button>';
  if (!live) action += '<button type="button" class="btn ghost2 rep" data-act="report" data-kind="q" data-label="' + esc(subj(it.ch.sub).ar + ' · ' + chT(it.ch) + ' ' + it.ch.ar + ' · ' + KIND_AR[it.set.key] + ' س' + it.q.n) + '" data-href="#/c/' + it.ch.id + '/q/' + it.set.key + '/' + (it.i + 1) + '" title="أبلغ عن خطأ في هذا السؤال">⚑ خطأ؟</button>';
  const prevB = i > 0 && !(ctx.noPrev) ? '<a class="btn" data-nav="prev" href="' + ctx.href(i - 1) + '">→ السابق</a>' : '<span></span>';
  const nextB = ctx.nextBtn ? ctx.nextBtn(i) : (i < keys.length - 1 ? '<a class="btn' + (r || live ? ' pri' : '') + '" data-nav="next" href="' + ctx.href(i + 1) + '">التالي ←</a>' : (ctx.end || '<span></span>'));
  const mid = mode === 'practice' && r ? '<button type="button" class="btn ghost2" data-q="retry">أعد هذا السؤال</button>' : '<span></span>';
  const textMode = !!it.ch.text;   // الأسئلة دائماً مكتوبة (الصورة تُستعمل فقط إن تعذّر النص)
  VIEW.innerHTML = '<div class="wrap quiz' + (live ? ' live' : '') + '" style="--c:var(--c' + (mode === 'practice' ? it.ch.id : 0) + ',var(--cyan2))">' + ctx.top +
    '<div class="qchips" aria-label="الأسئلة">' + chips + '</div>' +
    '<article class="qcard" data-qlang="' + qLang + '"><i class="wm tw"></i><div class="qtop"><span class="qn">السؤال <b class="lat">' + (i + 1) + '</b> من <b class="lat">' + keys.length + '</b></span>' + src + years + (ctx.qtimer || '') + star(key) + '</div>' + (textMode ? '<div class="qlangbar" hidden>' + qLangSwitch() + '</div>' : '') +
    '<div id="qbody">' + (textMode ? loading : fig(q.q, 'qimg zoomable', '9 / 4') + '<p class="zhint">اضغط على السؤال لتكبيره</p>') + '</div>' +
    '<div class="opick"><p>' + (r ? 'إجابتك:' : live ? 'اختر الإجابة أو الإجابات (تُحفظ تلقائياً، والتصحيح بعد التسليم):' : 'اختر الإجابة أو الإجابات الصحيحة (قد تكون أكثر من واحدة):') + '</p>' + (textMode ? '' : letterRow(q, sel, r, locked)) + action + '</div>' +
    verdict + (r && !open ? '<div class="sol"><p class="solh">الحل والشرح</p><div id="sbody">' + (textMode ? loading : fig(q.s, 'simg zoomable', '9 / 3')) + '</div></div>' : '') +
    '<div class="qnav">' + prevB + mid + nextB + '</div></article>' +
    '<p class="kbd lat">A–F · Enter · ← →</p></div>';
  hydrate();
  if (textMode) {
    qText(key).then((T) => {
      if (rid !== renderId) return;
      if (!T) { $('#qbody').innerHTML = fig(q.q, 'qimg zoomable', '9 / 4') + letterRow(q, sel, r, locked); const sb0 = $('#sbody'); if (sb0) sb0.innerHTML = fig(q.s, 'simg zoomable', '9 / 3'); hydrate(); return; }
      $('#qbody').innerHTML = '<div class="qtext">' + (T.en ? '<p class="stem" dir="ltr">' + fmt(T.en) + '</p>' : '') + (T.ar ? '<p class="stem sa" dir="rtl">' + fmt(T.ar) + '</p>' : '') + (T.fig || '') + '</div>' + optRows(key, q, T, sel, r, locked);
      const sb = $('#sbody'); if (sb) sb.innerHTML = T.s ? '<div class="solt">' + fmt(T.s) + '</div>' : (q.s && q.s !== q.q ? fig(q.s, 'simg zoomable', '9 / 3') : '');
      const bar = $('.qlangbar'); if (bar) bar.hidden = !qLangMark($('.qcard'));
      hydrate();
    }).catch(() => { if (rid === renderId) { $('#qbody').innerHTML = fig(q.q, 'qimg zoomable', '9 / 4') + letterRow(q, sel, r, locked); hydrate(); } });
  }
  const nk = keys[i + 1]; if (nk) prefetch(ITEMS[nk].q.q);
  const cur = $('.qc.cur'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function scoreLine(keys, get) {
  const a = keys.filter((k) => get(k)).length, ok = keys.filter((k) => get(k) && get(k).ok).length;
  return { a: a, ok: ok, html: '<div class="qscore"><span>أجبت <b class="lat">' + a + '/' + keys.length + '</b></span><span class="okc">صحيح <b class="lat">' + ok + '</b></span><span class="koc">خطأ <b class="lat">' + (a - ok) + '</b></span></div>' };
}

/* ---------- 1) تدريب الشابيطر ---------- */
function practice(r) {
  const ch = r.ch, set = r.set, keys = SETKEYS[sk(ch.id, set.key)];
  const sc = scoreLine(keys, res), n = keys.length;
  const summary = sc.a === n ? '<div class="qsum card ' + (sc.ok / n >= 0.5 ? 'pass' : 'fail') + '"><div><small>النتيجة النهائية</small><b class="lat">' + sc.ok + ' / ' + n + '</b><span class="lat">' + pct(sc.ok, n) + '%</span></div>' +
    '<p>' + (sc.ok === n ? 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.' : 'راجع الأسئلة الحمراء وشرحها، ثم أعد محاولتها.') + '</p>' +
    '<p class="acts">' + (sc.ok < n ? '<button type="button" class="btn pri" data-q="wrong">أعد الأخطاء فقط</button>' : '') + '<button type="button" class="btn" data-q="reset">ابدأ من جديد</button></p></div>' : '';
  const base = '#/c/' + ch.id + '/q/' + set.key + '/';
  qscreen({
    mode: 'practice', keys: keys, i: r.i, href: (j) => base + (j + 1), result: res,
    chip: (k) => chipOf(res(k), k),
    end: '<a class="btn" href="#/c/' + ch.id + '">رجوع للشابيطر</a>', set: set, ch: ch,
    top: crumbs([[chT(ch) + ' · ' + esc(ch.ar), '#/c/' + ch.id], [esc(set.ar)]]) +
      '<header class="qhead"><div><p class="kick">' + (set.key === 'official' ? 'EXAM' : 'PROPOSED') + ' · <span class="lat">' + esc(ch.en) + '</span></p><h1>' + esc(set.ar) + '</h1></div>' + sc.html + (sc.a ? '<button type="button" class="btn sm qreset" data-q="reset" title="يمسح كل إجاباتك في هذه الأسئلة لتحلها من جديد">↺ إعادة الحل من البداية</button>' : '') + '</header>' +
      '<div class="rbar"><i style="width:' + pct(sc.a, n) + '%;background:var(--c' + ch.id + ')"></i></div>' + summary
  });
}

/* ---------- 2) المراجعة: أخطائي · المفضلة · مراجعة اليوم ---------- */
function reviewList(src) {
  if (src === 'fav') return favKeys();
  if (src === 'today') return dueKeys();
  const m = /^wrong(\d*)$/.exec(src); if (!m) return [];
  return wrongKeys(m[1] ? parseInt(m[1], 10) : 0);
}
const REV_T = { today: ['مراجعة اليوم', '#/today'], fav: ['المفضلة', '#/fav'] };
function review(r) {
  if (!revLists[r.src] || (r.i === 0 && !revLists[r.src].some((k) => revRes[k]))) revLists[r.src] = reviewList(r.src);
  const keys = revLists[r.src];
  const isW = r.src.indexOf('wrong') === 0, cid = isW ? parseInt(r.src.slice(5), 10) || 0 : 0;
  const back = isW ? ['أخطائي', '#/mistakes'] : REV_T[r.src] || ['المراجعة', '#/'];
  const title = isW ? 'مراجعة الأخطاء' + (cid ? ' · ' + chT(chById(cid)) : '') : r.src === 'today' ? 'مراجعة اليوم' : 'مراجعة المفضلة';
  if (!keys.length) {
    const nextDue = Object.keys(prog.sr).map((k) => prog.sr[k]).filter((x) => x && !x.done).map((x) => x.due).sort((a, b) => a - b)[0];
    VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([[title]]) +
      '<div class="empty card"><b>' + (r.src === 'today' ? 'لا توجد أسئلة للمراجعة اليوم 🎉' : isW ? 'لا توجد أخطاء للمراجعة 🎉' : 'لا توجد أسئلة في المفضلة') + '</b><p>' +
      (r.src === 'today' ? 'كل سؤال تخطئ فيه يعود إليك هنا بعد يوم، ثم بعد يومين، ثم 4، ثم 8، ثم 16 يوماً حتى تحفظه.' + (nextDue ? ' أقرب مراجعة: <b class="lat">' + new Date(nextDue).toLocaleDateString('fr-DZ') + '</b>.' : '') : isW ? 'كل الأسئلة التي أجبت عنها صحيحة. تابع حل الكيسيام أو جرّب امتحاناً تجريبياً.' : 'اضغط ☆ في أي سؤال لحفظه هنا.') +
      '</p><p class="acts"><a class="btn pri" href="#/exam">امتحان تجريبي</a><a class="btn" href="#/">الرئيسية</a></p></div></div>';
    return;
  }
  const get = (k) => revRes[k] || null;
  const sc = scoreLine(keys, get), n = keys.length;
  const summary = sc.a === n ? '<div class="qsum card ' + (sc.ok / n >= 0.5 ? 'pass' : 'fail') + '"><div><small>نتيجة المراجعة</small><b class="lat">' + sc.ok + ' / ' + n + '</b><span class="lat">' + pct(sc.ok, n) + '%</span></div><p>' + (r.src === 'today' ? 'الأسئلة الصحيحة تعود إليك بعد مدة أطول، والخاطئة تعود غداً.' : isW ? 'الأسئلة التي صححتها خرجت من قائمة «أخطائي».' : 'أنهيت مراجعة المفضلة.') + '</p><p class="acts"><button type="button" class="btn pri" data-q="again">مراجعة جديدة</button><a class="btn" href="' + back[1] + '">رجوع</a></p></div>' : '';
  qscreen({
    mode: 'review', keys: keys, i: r.i, href: (j) => (r.src === 'today' ? '#/today/' : '#/review/' + r.src + '/') + (j + 1), result: get,
    chip: (k) => chipOf(get(k), k), src: r.src,
    end: '<a class="btn" href="' + back[1] + '">إنهاء المراجعة</a>',
    top: crumbs((r.src === 'today' ? [] : [[back[0], back[1]]]).concat([[title]])) +
      '<header class="qhead"><div><p class="kick">' + (r.src === 'today' ? 'SPACED REPETITION' : 'REVIEW') + '</p><h1>' + title + '</h1></div>' + sc.html + '</header>' +
      '<div class="rbar"><i style="width:' + pct(sc.a, n) + '%;background:var(--cyan2)"></i></div>' + summary
  });
}

function mistakes() {
  const all = wrongKeys();
  const rows = M.chapters.map((ch) => {
    const w = wrongKeys(ch.id), done = SETKEYS[sk(ch.id, 'official')].concat(SETKEYS[sk(ch.id, 'proposed')] || []).filter(res).length;
    return '<div class="mrow" style="--c:var(--c' + ch.id + ')"><span class="cnum sm"><b class="lat">' + cn(ch) + '</b></span><span class="mt"><b>' + esc(ch.ar) + '</b><small class="lat">' + esc(ch.en) + '</small></span>' +
      '<span class="mc"><b class="lat">' + w.length + '</b> خطأ من <span class="lat">' + done + '</span> محلول</span>' +
      (w.length ? '<a class="btn sm pri" href="#/review/wrong' + ch.id + '/1">راجع</a>' : '<span class="okc">✓</span>') + '</div>';
  }).join('');
  const chips = all.map((k) => '<a class="mq" href="#/c/' + ITEMS[k].ch.id + '/q/' + ITEMS[k].set.key + '/' + (ITEMS[k].i + 1) + '" style="--c:var(--c' + ITEMS[k].ch.id + ')"><b class="lat">' + chT(ITEMS[k].ch) + '</b> ' + KIND_AR[ITEMS[k].set.key] + ' <span class="lat">' + ITEMS[k].q.n + '</span></a>').join('');
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['أخطائي']]) +
    '<header class="phead"><h1>أخطائي</h1><p>كل سؤال أجبت عنه خطأً، في التدريب أو في الامتحان التجريبي، يظهر هنا حتى تصححه.</p></header>' +
    '<div class="mhead card"><div><b class="lat big">' + all.length + '</b><span>سؤالاً تحتاج مراجعة</span></div>' + (all.length ? '<a class="btn pri" href="#/review/wrong/1">راجع كل الأخطاء ←</a>' : '<a class="btn pri" href="#/exam">جرّب امتحاناً تجريبياً</a>') + '</div>' +
    '<div class="mlist card">' + rows + '</div>' +
    (all.length ? '<h2 class="h2">الأسئلة</h2><div class="mqs">' + chips + '</div>' : '') + '</div>';
}

/* ---------- أبلغ عن خطأ: يصل البلاغ إلى صفحة الإدارة ---------- */
const REP_CATS = { q: ['الجواب الصحيح خاطئ', 'خطأ في نص السؤال', 'خطأ في الترجمة', 'السؤال لا يظهر جيداً', 'أخرى'], page: ['معلومة خاطئة', 'خطأ في الترجمة', 'خطأ إملائي', 'صورة أو جدول لا يظهر', 'أخرى'], pdf: ['معلومة خاطئة', 'خطأ في الترجمة', 'صفحة لا تظهر', 'مشكلة في أدوات الكتابة', 'أخرى'] };
function reportBox(r) {
  const old = $('#repbox'); if (old) old.remove();
  const cats = REP_CATS[r.kind] || REP_CATS.page;
  const box = document.createElement('div'); box.id = 'repbox'; box.className = 'repbox'; box.setAttribute('role', 'dialog');
  box.innerHTML = '<div class="repcard"><div class="rephead"><b>⚑ أبلغ عن خطأ</b><button type="button" class="aix" data-rx aria-label="إغلاق">✕</button></div>' +
    '<p class="small">' + esc(r.label || '') + '</p><div class="repcats">' + cats.map((c, i) => '<button type="button" class="chip' + (i === 0 ? ' on' : '') + '" data-rc="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
    '<textarea class="input" rows="4" maxlength="1000" placeholder="اشرح الخطأ باختصار (مثلاً: الجواب الصحيح هو B حسب الدرس صفحة 12)…"></textarea>' +
    '<p class="acts"><button type="button" class="btn pri" data-rs>إرسال البلاغ</button><button type="button" class="btn" data-rx>إلغاء</button></p><p class="repmsg small" role="status"></p></div>';
  document.body.appendChild(box);
  const ta = box.querySelector('textarea'); setTimeout(() => ta.focus(), 50);
  let cat = cats[0];
  box.addEventListener('click', async (e) => {
    if (e.target === box || e.target.closest('[data-rx]')) { box.remove(); return; }
    const c = e.target.closest('[data-rc]'); if (c) { cat = c.dataset.rc; box.querySelectorAll('[data-rc]').forEach((x) => x.classList.toggle('on', x === c)); return; }
    const s = e.target.closest('[data-rs]'); if (!s) return;
    const msg = ta.value.trim(), out = box.querySelector('.repmsg');
    if (msg.length < 3 && cat === 'أخرى') { out.textContent = 'اكتب وصفاً قصيراً للخطأ.'; return; }
    const dk = 'gueschemi.rep.' + new Date().toISOString().slice(0, 10); let n = 0; try { n = +localStorage.getItem(dk) || 0; } catch (x) {}
    if (n >= 15) { out.textContent = 'وصلت حد البلاغات اليوم (15). شكراً لك!'; return; }
    s.disabled = true; out.textContent = 'جارٍ الإرسال…';
    try { await sendReport(me, { kind: r.kind, label: r.label, href: r.href, cat: cat, msg: msg }); try { localStorage.setItem(dk, String(n + 1)); } catch (x) {} out.textContent = ''; box.querySelector('.repcard').innerHTML = '<div class="rephead"><b>✓ شكراً لك!</b><button type="button" class="aix" data-rx>✕</button></div><p>وصل بلاغك إلى المشرف، وسيُصحَّح الخطأ في أقرب تحديث.</p>'; setTimeout(() => { if (box.isConnected) box.remove(); }, 2500); }
    catch (x) { s.disabled = false; out.textContent = navigator.onLine ? 'تعذّر الإرسال. حاول لاحقاً.' : 'تحتاج الإنترنت لإرسال البلاغ.'; }
  });
}
window.__gcReport = (r) => reportBox(r);

/* ---------- «مراجعتي»: ما ظلّله الطالب وعلّمه وغطّاه وكتبه في كل الدروس ---------- */
const MINE_TABS = [['bm', '⭐ العلامات'], ['hl', '🖍 ما ظلّلته'], ['tp', '🩹 بطاقات الشريط'], ['nt', '📝 ملاحظاتي']];
async function minePage(tab) {
  const myId = renderId;
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['مراجعتي']]) + '<header class="phead"><h1>📌 مراجعتي</h1><p>كل ما ظلّلته وعلّمته وغطّيته بشريط المراجعة وكتبته في الدروس PDF.</p></header><div class="card"><p>جارٍ جمع ملاحظاتك من كل الدروس…</p></div></div>';
  const chs = allCh().filter((c) => c.pdf && c.pdf.length);
  const res = { bm: [], hl: [], tp: [], nt: [] };
  const lineText = (TXp, b) => {   // نص الدرس تحت مستطيل (من طبقة النص)
    if (!TXp) return '';
    const out = [];
    TXp.forEach((l) => {
      const oy = Math.min(l[3], b[3]) - Math.max(l[1], b[1]), ox = Math.min(l[2], b[2]) - Math.max(l[0], b[0]);
      if (oy <= (l[3] - l[1]) * 0.35 || ox <= 0) return;
      let t = l[4]; const frac = ox / Math.max(1, l[2] - l[0]);
      if (frac < 0.85 && !/[\u0600-\u06FF]/.test(t)) { const a = Math.max(0, Math.floor((Math.max(l[0], b[0]) - l[0]) / (l[2] - l[0]) * t.length)), z = Math.ceil((Math.min(l[2], b[2]) - l[0]) / (l[2] - l[0]) * t.length); t = t.slice(a, z); }
      if (t.trim()) out.push(t.trim());
    });
    return out.join(' ');
  };
  await Promise.all(chs.map(async (ch) => {
    let d = null; try { const j = await loadNotes(me.email, ch.id); d = j ? JSON.parse(j) : null; } catch (e) {}
    if (!d) { try { d = JSON.parse(localStorage.getItem('gueschemi.pvn.' + me.email + '.' + ch.id) || 'null'); } catch (e) {} }
    if (!d || !d.p) return;
    d = noteMig(ch, d);
    const P = d.p, lesson = (k) => /^\d+$/.test(k);
    const needTX = Object.keys(P).some((k) => lesson(k) && P[k].some((s) => s.t === 'h' || s.t === 'tp')) || (d.bm || []).length;
    let TX = null; if (needTX && ch.pdfT) { try { TX = JSON.parse(await getImage(ch.pdfT)).p || null; } catch (e) {} }
    const link = (k) => '#/c/' + ch.id + '/pdf/' + (lesson(k) ? (+k + 1) : 1);
    const where = (k) => lesson(k) ? 'ص ' + (+k + 1) : 'صفحة ملاحظات';
    (d.bm || []).forEach((k) => res.bm.push({ ch: ch, k: k, href: link(k), where: where(k), sn: lesson(k) && TX && TX[+k] ? TX[+k].slice(0, 3).map((l) => l[4]).join(' ').slice(0, 140) : '' }));
    Object.keys(P).forEach((k) => {
      if (/^(tr|te)/.test(k)) return;   // سلة المحذوفات
      P[k].forEach((s) => {
        if (s.t === 'h' && lesson(k)) {
          let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < s.pts.length; i += 2) { x0 = Math.min(x0, s.pts[i]); y0 = Math.min(y0, s.pts[i + 1]); x1 = Math.max(x1, s.pts[i]); y1 = Math.max(y1, s.pts[i + 1]); }
          const pad = 120, t = lineText(TX && TX[+k], [x0, y0 - pad, x1, y1 + pad]);
          res.hl.push({ ch: ch, k: k, href: link(k), where: where(k), t: t, c: s.c });
        } else if (s.t === 'tp') {
          res.tp.push({ ch: ch, k: k, href: link(k), where: where(k), t: lesson(k) ? lineText(TX && TX[+k], [s.x, s.y, s.x + s.w, s.y + (s.h || 200)]) : '' });
        } else if (s.t === 'x' && (s.s || '').trim()) res.nt.push({ ch: ch, k: k, href: link(k), where: where(k), t: s.s.trim() });
        else if (s.t === 'ck') (s.v || []).forEach((it) => { if ((it.s || '').trim()) res.nt.push({ ch: ch, k: k, href: link(k), where: where(k), t: (it.d ? '☑ ' : '☐ ') + it.s.trim() }); });
        else if (s.t === 'tb' && (s.v || []).some(Boolean)) res.nt.push({ ch: ch, k: k, href: link(k), where: where(k), t: '▦ ' + (s.v || []).filter(Boolean).join(' | ') });
      });
      if (d.oc && d.oc[k] && d.oc[k].t) res.nt.push({ ch: ch, k: k, href: link(k), where: where(k), t: '✍️ ' + d.oc[k].t });
    });
  }));
  if (myId !== renderId) return;
  // دمج التظليلات المتتالية في نفس الصفحة بنفس النص
  const seen = new Set(); res.hl = res.hl.filter((x) => { const key = x.ch.id + x.k + x.t; if (seen.has(key)) return false; seen.add(key); return true; });
  const cur = MINE_TABS.some((t) => t[0] === tab) ? tab : 'bm', L = res[cur];
  const byCh = {}; L.forEach((x) => { (byCh[x.ch.id] = byCh[x.ch.id] || []).push(x); });
  const order = (a, b) => (+a.k || 0) - (+b.k || 0);
  const item = (x) => {
    if (cur === 'tp') return '<div class="mineit tpc"><button type="button" class="tpcard" data-act="tpflip">' + (x.t ? '<span class="cov">🩹 اضغط لكشف ما تحت الشريط</span><span class="txt">' + esc(x.t) + '</span>' : '<span class="cov">🩹 شريط على صورة أو رسم</span><span class="txt">افتح الصفحة لتراه</span>') + '</button><a href="' + x.href + '" class="go">' + x.where + ' ←</a></div>';
    if (cur === 'hl') return '<div class="mineit"><span class="hlt" style="--hc:' + esc(x.c || '#fde047') + '">' + (x.t ? esc(x.t) : '<i>تظليل على رسم أو صورة</i>') + '</span><a href="' + x.href + '" class="go">' + x.where + ' ←</a></div>';
    if (cur === 'bm') return '<a class="mineit bm" href="' + x.href + '"><b>⭐ ' + x.where + '</b><small>' + esc(x.sn || '') + '</small></a>';
    return '<div class="mineit"><span class="nt">' + esc(x.t).replace(/\n/g, '<br>') + '</span><a href="' + x.href + '" class="go">' + x.where + ' ←</a></div>';
  };
  const empty = { bm: 'علّم الصفحات المهمة بـ ⭐ من زر ▦ «كل الصفحات» داخل الدرس PDF.', hl: 'ظلّل الأفكار المهمة بقلم التظليل داخل الدرس PDF، وستظهر هنا.', tp: 'غطِّ التعاريف والأجوبة بأداة 🩹 «شريط المراجعة» داخل الدرس PDF، ثم راجعها هنا كبطاقات.', nt: 'ما تكتبه بلوحة المفاتيح، وقوائم المهام والجداول، وخط يدك بعد البحث فيه، يظهر هنا.' };
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['مراجعتي']]) +
    '<header class="phead"><h1>📌 مراجعتي</h1><p>كل ما ظلّلته وعلّمته وغطّيته بشريط المراجعة وكتبته في الدروس PDF. اضغط على رقم الصفحة لتفتحها.</p></header>' +
    '<div class="minetabs">' + MINE_TABS.map((t) => '<a href="#/mine/' + t[0] + '" class="' + (t[0] === cur ? 'on' : '') + '">' + t[1] + ' <span class="lat">' + res[t[0]].length + '</span></a>').join('') + '</div>' +
    (cur === 'tp' && L.length ? '<p class="acts" style="margin:0 0 10px"><button type="button" class="btn sm" data-act="tpall">👀 كشف الكل / إخفاء الكل</button></p>' : '') +
    (L.length ? Object.keys(byCh).map((id) => { const ch = byCh[id][0].ch; return '<section class="minech" style="--c:var(--c' + ch.id + ')"><h2 class="h2"><span class="lat">' + chT(ch) + '</span> ' + esc(ch.ar) + ' <small class="lat">' + byCh[id].length + '</small></h2>' + byCh[id].sort(order).map(item).join('') + '</section>'; }).join('')
      : '<div class="empty card"><b>لا شيء هنا بعد</b><p>' + empty[cur] + '</p></div>') + '</div>';
}
function quranPage(r) {
  const rid = renderId;
  VIEW.innerHTML = '<div class="wrap narrow"><div class="empty card">جارٍ التحميل…</div></div>';
  import('./quran.js?v=' + APP_V).then((m) => { if (rid !== renderId) return; window.__qcleanup = m.cleanup; m.render(VIEW, r, { crumbs: crumbs, stale: () => rid !== renderId }); })
    .catch(() => { if (rid === renderId) VIEW.innerHTML = '<div class="wrap narrow"><div class="empty card">تعذّر تحميل المصحف. تحقّق من الاتصال ثم أعد المحاولة.</div></div>'; });
}
function favorites() {
  const pages = favPages(), qs = favKeys();
  const pl = pages.map((x) => '<a class="tile" href="#/c/' + x.ch.id + '/p/' + x.p.n + '" style="border-color:var(--c' + x.ch.id + ')"><b>' + esc(x.p.secAr) + ' <small class="lat">' + chT(x.ch) + '</small></b><small class="lat">' + esc(x.p.t) + '</small></a>').join('');
  const ql = qs.map((k) => '<a class="mq" href="#/c/' + ITEMS[k].ch.id + '/q/' + ITEMS[k].set.key + '/' + (ITEMS[k].i + 1) + '" style="--c:var(--c' + ITEMS[k].ch.id + ')"><b class="lat">' + chT(ITEMS[k].ch) + '</b> ' + KIND_AR[ITEMS[k].set.key] + ' <span class="lat">' + ITEMS[k].q.n + '</span>' + (res(k) ? (res(k).ok ? ' <i class="okc">✓</i>' : ' <i class="koc">✗</i>') : '') + '</a>').join('');
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['المفضلة']]) +
    '<header class="phead"><h1>المفضلة</h1><p>اضغط على النجمة ☆ في أي صفحة درس أو سؤال ليُحفظ هنا.</p></header>' +
    (!pages.length && !qs.length ? '<div class="empty card"><b>لا شيء في المفضلة بعد</b><p>افتح أي درس أو سؤال واضغط ☆.</p></div>' : '') +
    (pages.length ? '<h2 class="h2">صفحات الدروس <small class="lat">' + pages.length + '</small></h2><div class="tgrid">' + pl + '</div>' : '') +
    (qs.length ? '<h2 class="h2">الأسئلة <small class="lat">' + qs.length + '</small></h2><p class="acts" style="margin:0 0 12px"><a class="btn pri" href="#/review/fav/1">راجع أسئلة المفضلة ←</a></p><div class="mqs">' + ql + '</div>' : '') + '</div>';
}

/* =================================================================
   بطاقات المراجعة (Flashcards) · تكرار متباعد: 1 · 3 · 7 · 14 · 30 يوماً
   ================================================================= */
const FC_DAYS = [0, 1, 3, 7, 14, 30];
const FCARDS = {};
let FS = null;
const fcRec = (id) => { const x = prog.fc[id]; return x && x.t ? x : null; };
const fcIsDue = (c) => { const x = fcRec(c.id); return !x || x.due <= now(); };
function fcStat(ch) {
  const L = FCARDS[ch.id] || []; let nw = 0, due = 0, mast = 0;
  L.forEach((c) => { const x = fcRec(c.id); if (!x) nw++; else { if (x.due <= now()) due++; if (x.b >= 4) mast++; } });
  return { n: L.length, nw: nw, due: due, mast: mast };
}
function fcDueAll() { return M.chapters.reduce((a, ch) => a + fcStat(ch).due, 0); }
function fcLine(ch) { const s = fcStat(ch); return s.n ? s.n + ' cards · ✓ ' + s.mast : 'Flashcards'; }
const cardText = (t) => fmt(esc(t || ''));
function cardsHome() {
  const rid = renderId;
  const pend = M.chapters.filter((ch) => ch.flash && !(ch.id in FCARDS));
  if (pend.length) Promise.all(pend.map((ch) => chFlash(ch).catch(() => null))).then(() => { if (rid === renderId) { cardsHome(); side(parse()); } });
  const any = M.chapters.some((ch) => ch.flash);
  const rows = M.chapters.filter((ch) => ch.flash).map((ch) => {
    const s = fcStat(ch), todo = s.nw + s.due;
    return '<div class="fcrow card" style="--c:var(--c' + ch.id + ')"><span class="cnum sm"><b class="lat">' + cn(ch) + '</b></span>' +
      '<span class="mt"><b>' + esc(ch.ar) + '</b><small class="lat">' + esc(ch.en) + '</small></span>' +
      '<span class="fcst"><span><b class="lat">' + s.n + '</b> بطاقة</span><span><b class="lat">' + s.nw + '</b> جديدة</span><span class="due"><b class="lat">' + s.due + '</b> للمراجعة</span><span class="okc"><b class="lat">' + s.mast + '</b> محفوظة</span></span>' +
      '<span class="pbar ok"><i style="width:' + pct(s.mast, s.n) + '%"></i></span>' +
      '<span class="fca">' + (todo ? '<a class="btn sm pri" href="#/cards/' + ch.id + '">ابدأ <span class="lat">(' + todo + ')</span></a>' : '<span class="okc">✓ لا شيء الآن</span>') + '<a class="btn sm" href="#/cards/' + ch.id + '/all">كل البطاقات</a></span></div>';
  }).join('');
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['بطاقات المراجعة']]) +
    '<header class="phead"><h1>بطاقات المراجعة</h1><p>اقرأ السؤال، حاول أن تتذكّر الجواب، ثم اقلب البطاقة. ما تعرفه يعود إليك بعد 1 ثم 3 ثم 7 ثم 14 ثم 30 يوماً، وما لا تعرفه يعود في الجلسة نفسها.</p></header>' +
    (any ? '<div class="fclist">' + rows + '</div>' : '<div class="empty card"><b>لم تُرفع البطاقات بعد</b><p>ستظهر هنا عندما يرفعها المشرف.</p></div>') + '</div>';
}
function deck(ch, all) {
  const rid = renderId;
  if (!(ch.id in FCARDS)) {
    VIEW.innerHTML = '<div class="wrap narrow">' + loading + '</div>';
    chFlash(ch).catch(() => {}).then(() => { if (rid === renderId) deck(ch, all); });
    return;
  }
  const L = FCARDS[ch.id] || [], byId = {};
  L.forEach((c) => { byId[c.id] = c; });
  if (!FS || FS.cid !== ch.id || FS.all !== all) {
    const pick = all ? shuffle(L.slice()) : L.filter(fcIsDue);
    const list = all ? pick : pick.filter((c) => fcRec(c.id)).concat(pick.filter((c) => !fcRec(c.id)));
    FS = { cid: ch.id, all: all, list: list.map((c) => c.id), i: 0, flip: false, ok: 0, ko: 0, again: {} };
  }
  const base = '#/cards/' + ch.id + (all ? '/all' : '');
  const top = crumbs([['بطاقات المراجعة', '#/cards'], [chT(ch) + ' · ' + esc(ch.ar)]]) +
    '<header class="qhead"><div><p class="kick">FLASHCARDS · <span class="lat">' + esc(ch.en) + '</span></p><h1>' + (all ? 'كل البطاقات' : 'بطاقات اليوم') + '</h1></div>' +
    '<div class="qscore"><span>عرفتها <b class="lat okc">' + FS.ok + '</b></span><span>لم أعرفها <b class="lat koc">' + FS.ko + '</b></span></div></header>';
  const n = FS.list.length;
  if (!n || FS.i >= n) {
    const next = L.map((c) => fcRec(c.id)).filter(Boolean).map((x) => x.due).filter((d) => d > now()).sort((a, b) => a - b)[0];
    VIEW.innerHTML = '<div class="wrap narrow fcw" style="--c:var(--c' + ch.id + ')">' + top +
      (n ? '<div class="qsum card ' + (FS.ok >= FS.ko ? 'pass' : 'fail') + '"><div><small>انتهت الجلسة</small><b class="lat">' + FS.ok + ' ✓</b><span class="lat">' + FS.ko + ' ✗</span></div><p>البطاقات التي عرفتها ستعود إليك لاحقاً حسب جدول المراجعة.' + (next ? ' أقرب موعد: <b class="lat">' + new Date(next).toLocaleDateString('fr-DZ') + '</b>.' : '') + '</p>'
        : '<div class="empty card"><b>لا توجد بطاقات للمراجعة الآن 🎉</b><p>' + (next ? 'أقرب موعد: <b class="lat">' + new Date(next).toLocaleDateString('fr-DZ') + '</b>.' : '') + '</p>') +
      '<p class="acts"><a class="btn pri" href="#/cards/' + ch.id + '/all">راجع كل البطاقات</a><button type="button" class="btn" data-fc="again">جلسة جديدة</button><a class="btn" href="#/cards">رجوع</a></p></div></div>';
    return;
  }
  const c = byId[FS.list[FS.i]];
  if (!c) { FS.i++; deck(ch, all); return; }
  const x = fcRec(c.id);
  const lvl = '<span class="flvl" title="مستوى الحفظ">' + [1, 2, 3, 4, 5].map((k) => '<i class="' + (x && x.b >= k ? 'on' : '') + '"></i>').join('') + '</span>';
  VIEW.innerHTML = '<div class="wrap narrow fcw" style="--c:var(--c' + ch.id + ')">' + top +
    '<div class="rbar"><i style="width:' + pct(FS.i, n) + '%;background:var(--c' + ch.id + ')"></i></div>' +
    '<p class="fcpos">البطاقة <b class="lat">' + (FS.i + 1) + '</b> من <b class="lat">' + n + '</b>' + (x ? '' : ' · <span class="fnew">جديدة</span>') + lvl + '</p>' +
    '<div class="fcard' + (FS.flip ? ' flip' : '') + '" data-fc="flip" role="button" tabindex="0" aria-label="اقلب البطاقة"><div class="fcin">' +
    '<div class="fface front"><small class="fsec lat">' + esc(c.s || '') + '</small><p class="fq" dir="ltr">' + cardText(c.f) + '</p>' + (c.fa ? '<p class="fqa" dir="rtl">' + cardText(c.fa) + '</p>' : '') + '<em class="fhint">اضغط لقلب البطاقة</em></div>' +
    '<div class="fface back"><small class="fsec">الجواب</small><p class="fq" dir="ltr">' + cardText(c.b) + '</p>' + (c.ba ? '<p class="fqa" dir="rtl">' + cardText(c.ba) + '</p>' : '') + '</div>' +
    '</div></div>' +
    '<div class="fcact">' + (FS.flip ? '<button type="button" class="btn fno" data-fc="no">✗ لم أعرفها</button><button type="button" class="btn fyes" data-fc="yes">✓ عرفتها</button>' : '<button type="button" class="btn pri" data-fc="flip">اقلب البطاقة</button>') + '</div>' +
    '<p class="kbd lat" dir="ltr">Space · 1 ✗ · 2 ✓</p></div>';
  hydrate();
}
function fcFlip() { if (!FS) return; FS.flip = !FS.flip; const el = $('.fcard'); if (el) { el.classList.toggle('flip', FS.flip); const a = $('.fcact'); if (a) a.innerHTML = FS.flip ? '<button type="button" class="btn fno" data-fc="no">✗ لم أعرفها</button><button type="button" class="btn fyes" data-fc="yes">✓ عرفتها</button>' : '<button type="button" class="btn pri" data-fc="flip">اقلب البطاقة</button>'; } }
function fcRate(ok) {
  if (!FS || !FS.flip) return;
  const id = FS.list[FS.i]; if (!id) return;
  const x = fcRec(id), b = ok ? Math.min(5, ((x && x.b) || 0) + 1) : 0;
  prog.fc[id] = { b: b, due: ok ? startOfDay(now()) + FC_DAYS[b] * DAY : now(), t: now() };
  if (!ok && !FS.again[id]) { FS.again[id] = 1; FS.list.push(id); }
  if (ok) FS.ok++; else FS.ko++;
  FS.i++; FS.flip = false; save();
  router(); window.scrollTo(0, 0);
}

/* =================================================================
   البحث
   ================================================================= */
let IDX = null, searchTimer = 0;
function normS(s) {
  return String(s || '').toLowerCase().replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ')
    .replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 8320)).replace(/[⁰¹²³⁴-⁹]/g, (c) => ({ '⁰': '0', '¹': '1', '²': '2', '³': '3' }[c] || String(c.charCodeAt(0) - 8304)))
    .replace(/[\u200e\u200f\u2060\u2066-\u2069]/g, '').replace(/\s+/g, ' ');
}
const plainText = (h) => String(h || '').replace(/<figure[\s\S]*?<\/figure>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
async function buildIndex() {
  if (IDX) return IDX;
  const out = [];
  for (const ch of M.chapters) {
    let T = null; try { T = ch.stext ? await getImage(ch.stext).then((s) => JSON.parse(s)) : await chText(ch); } catch (e) {}   // stext: نص البحث فقط للدروس بالتصميم الجديد
    FLOW[ch.id].forEach((p) => {
      const P = T && T.pages[p.n];
      const body = P ? plainText(P.html) : '';
      out.push({ type: 'p', ch: ch, p: p, title: p.t, sub: (P && P.ar) || p.secAr, body: body, nt: normS(p.t + ' ' + ((P && P.ar) || '') + ' ' + p.secAr + ' ' + p.sec), nb: normS(body) });
    });
    Object.keys(ITEMS).filter((k) => ITEMS[k].ch.id === ch.id).forEach((k) => {
      const Q = T && T.q[k]; const it = ITEMS[k];
      const body = Q ? plainText(Q.en + ' ' + Q.ar + ' ' + Q.opts.map((o) => o.en + ' ' + o.ar).join(' ')) : '';
      out.push({ type: 'q', ch: ch, key: k, title: Q ? plainText(Q.en) : 'سؤال ' + it.q.n, sub: Q ? plainText(Q.ar) : '', body: body, nt: normS(Q ? Q.en + ' ' + Q.ar : ''), nb: normS(body + ' ' + (Q ? plainText(Q.s) : '')) });
    });
  }
  IDX = out; return out;
}
function snippet(text, terms) {
  const low = normS(text);
  let at = -1; for (const t of terms) { const j = low.indexOf(t); if (j >= 0 && (at < 0 || j < at)) at = j; }
  if (at < 0) return esc(text.slice(0, 160));
  const s = Math.max(0, at - 60), e = Math.min(text.length, at + 120);
  let frag = esc((s ? '…' : '') + text.slice(s, e) + (e < text.length ? '…' : ''));
  terms.forEach((t) => { if (t.length < 2 || /[؀-ۿ]/.test(t)) return; const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'); frag = frag.replace(re, '<mark>$1</mark>'); });
  return frag;
}
async function runSearch(q) {
  const box = $('#sres'); if (!box) return;
  const terms = normS(q).trim().split(' ').filter((t) => t.length > 0);
  if (!terms.length) { box.innerHTML = '<p class="small">اكتب كلمة أو أكثر بالإنجليزية أو العربية: مثلاً <b class="lat">Hund</b>، <b class="lat">VSEPR</b>، «الكهروسلبية»، «نظائر».</p>'; return; }
  box.innerHTML = '<p class="small">جارٍ البحث…</p>';
  const idx = await buildIndex();
  if ($('#sq') && normS($('#sq').value).trim() !== terms.join(' ')) return;
  const hits = [];
  idx.forEach((d) => {
    let score = 0;
    for (const t of terms) { const a = d.nt.indexOf(t) >= 0, b = d.nb.indexOf(t) >= 0; if (!a && !b) return; score += a ? 3 : 1; }
    hits.push([score + (d.type === 'p' ? 0.5 : 0), d]);
  });
  hits.sort((x, y) => y[0] - x[0]);
  const pages = hits.filter((h) => h[1].type === 'p').slice(0, 30), qs = hits.filter((h) => h[1].type === 'q').slice(0, 40);
  const pr = pages.map(([, d]) => '<a class="sr" href="#/c/' + d.ch.id + '/p/' + d.p.n + '" style="--c:var(--c' + d.ch.id + ')"><span class="sbadge lat">' + chT(d.ch) + '</span><b class="lat">' + esc(d.title) + '</b><small>' + esc(d.sub || '') + '</small><span class="snip" dir="auto">' + snippet(d.body, terms) + '</span></a>').join('');
  const qr = qs.map(([, d]) => { const it = ITEMS[d.key]; return '<a class="sr" href="#/c/' + it.ch.id + '/q/' + it.set.key + '/' + (it.i + 1) + '" style="--c:var(--c' + it.ch.id + ')"><span class="sbadge lat">' + chT(it.ch) + ' · ' + KIND_AR[it.set.key] + ' ' + it.q.n + '</span><b class="lat" dir="ltr">' + esc(d.title) + '</b><small dir="rtl">' + esc(d.sub) + '</small></a>'; }).join('');
  box.innerHTML = (!pages.length && !qs.length ? '<div class="empty card"><b>لا نتائج</b><p>جرّب كلمة أخرى أو تهجئة مختلفة.</p></div>' : '') +
    (pages.length ? '<h2 class="h2">الدروس <small class="lat">' + pages.length + '</small></h2><div class="srs">' + pr + '</div>' : '') +
    (qs.length ? '<h2 class="h2">الأسئلة <small class="lat">' + qs.length + '</small></h2><div class="srs">' + qr + '</div>' : '');
}
function searchPage(q) {
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['البحث']]) +
    '<header class="phead"><h1>البحث في الدروس والأسئلة</h1></header>' +
    '<form class="sbox" data-search><input id="sq" type="search" name="q" value="' + esc(q || '') + '" placeholder="مثلاً: Slater، هوند، isotopes، الكهروسلبية…" aria-label="بحث" autocomplete="off"><button type="submit" class="btn pri">بحث</button></form>' +
    '<div id="sres"></div></div>';
  const inp = $('#sq'); inp.focus();
  inp.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { try { history.replaceState(null, '', '#/search/' + encodeURIComponent(inp.value)); } catch (e) {} runSearch(inp.value); }, 220);
  });
  runSearch(q || '');
}

/* =================================================================
   تقدّمي: منحنى النتائج + أضعف الشابيطرات
   ================================================================= */
function lineChart(points) {
  const W = 640, H = 220, L = 38, R = 14, T = 14, B = 30;
  const n = points.length, x = (i) => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = (v) => T + (100 - v) * (H - T - B) / 100;
  let g = '';
  [0, 25, 50, 75, 100].forEach((v) => { g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="gl' + (v === 50 ? ' mid' : '') + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + v + '%</text>'; });
  const path = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(' ');
  const area = path + ' L' + x(n - 1).toFixed(1) + ' ' + y(0) + ' L' + x(0).toFixed(1) + ' ' + y(0) + ' Z';
  const dots = points.map((p, i) => '<g class="pt"><circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="4.5"/><text x="' + x(i).toFixed(1) + '" y="' + (y(p.v) - 10).toFixed(1) + '" text-anchor="middle" class="vl">' + p.v + '%</text><text x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle" class="ax">' + esc(p.l) + '</text><title>' + esc(p.tip) + '</title></g>').join('');
  return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="تطور نتائج الامتحانات التجريبية" dir="ltr">' + g + '<path d="' + area + '" class="ar"/><path d="' + path + '" class="ln"/>' + dots + '</svg>';
}
function progressPage() {
  let tp = 0, tr = 0, tq = 0, ta = 0, tok = 0;
  const per = M.chapters.map((ch) => { const s = chStats(ch); tp += s.pages; tr += s.read; tq += s.qn; ta += s.qa; tok += s.qok; return { ch: ch, s: s }; });
  const hist = prog.hist.slice().reverse().slice(-15);
  const pts = hist.map((h) => ({ v: pct(h.ok, h.n), l: new Date(h.end).toLocaleDateString('fr-DZ', { day: '2-digit', month: '2-digit' }), tip: h.ok + '/' + h.n }));
  const best = prog.hist.reduce((m, h) => Math.max(m, pct(h.ok, h.n)), 0);
  const weak = per.filter((x) => x.s.qa >= 3).sort((a, b) => a.s.qok / a.s.qa - b.s.qok / b.s.qa);
  const bars = per.map((x) => { const acc = pct(x.s.qok, x.s.qa); return '<div class="pbrow" style="--c:var(--c' + x.ch.id + ')"><span class="pbl"><b class="lat">' + chT(x.ch) + '</b> ' + esc(x.ch.ar) + '</span><span class="pbar"><i style="width:' + acc + '%"></i></span><b class="lat">' + (x.s.qa ? acc + '%' : '—') + '</b><small class="lat">' + x.s.qok + '/' + x.s.qa + '</small></div>'; }).join('');
  const sets = ['official', 'proposed'].map((kind) => { let a = 0, ok = 0; Object.keys(ITEMS).forEach((k) => { if (inS(k) && ITEMS[k].set.key === kind && res(k)) { a++; if (res(k).ok) ok++; } }); return '<span><b class="lat">' + pct(ok, a) + '%</b>' + (kind === 'official' ? 'صحيح في الأسئلة الرسمية' : 'صحيح في الأسئلة المقترحة') + '</span>'; }).join('');
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['تقدّمي']]) +
    '<header class="phead"><h1>تقدّمي</h1><p>نتائجك في الامتحانات التجريبية، ودقتك في كل شابيطر، لتعرف أين تركّز.</p></header>' +
    '<div class="kpis light"><span><b class="lat">' + pct(tr, tp) + '%</b>من الدروس مقروءة</span><span><b class="lat">' + ta + '/' + tq + '</b>سؤالاً محلولاً</span><span><b class="lat">' + pct(tok, ta) + '%</b>إجابات صحيحة</span><span><b class="lat">' + prog.hist.length + '</b>امتحاناً تجريبياً' + (best ? ' · أفضل <span class="lat">' + best + '%</span>' : '') + '</span>' + sets + '</div>' +
    '<h2 class="h2">تطور نتائج الامتحانات التجريبية</h2><div class="card chartbox">' + (pts.length ? lineChart(pts) : '<div class="empty"><b>لا توجد نتائج بعد</b><p>أجرِ أول امتحان تجريبي ليظهر منحنى تطورك هنا.</p><p class="acts"><a class="btn pri" href="#/exam">ابدأ امتحاناً</a></p></div>') + '</div>' +
    '<h2 class="h2">دقتك حسب الشابيطر</h2><div class="card pbars">' + bars + '</div>' +
    (weak.length ? '<h2 class="h2">أين تركّز الآن؟</h2><div class="weak">' + weak.slice(0, 3).map((x, j) => '<div class="wk card" style="--c:var(--c' + x.ch.id + ')"><span class="wn lat">' + (j + 1) + '</span><div><b>' + esc(x.ch.ar) + ' <small class="lat">' + chT(x.ch) + '</small></b><p>دقتك <b class="lat">' + pct(x.s.qok, x.s.qa) + '%</b>' + (x.ch.share != null ? ' · وزنه في الامتحان <b class="lat">' + x.ch.share + '%</b>' : '') + '</p></div>' + (wrongKeys(x.ch.id).length ? '<a class="btn sm pri" href="#/review/wrong' + x.ch.id + '/1">راجع أخطاءه</a>' : '<a class="btn sm" href="#/c/' + x.ch.id + '">افتح الشابيطر</a>') + '</div>').join('') + '</div>' : '') +
    '</div>';
}

/* =================================================================
   الامتحان التجريبي
   ================================================================= */
function examLeft() {
  const e = prog && prog.exam; if (!e) return 0;
  if (e.mode === 'q') return Math.max(0, Math.round((e.qs + e.qdur * 1000 - now()) / 1000));
  return Math.max(0, Math.round((e.start + e.dur * 1000 - now()) / 1000));
}
function fmtT(s) { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
function fmtDur(sec) { const h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60); return (h ? h + ' سا ' : '') + (m ? m + ' د' : (h ? '' : '0 د')); }
function onTick() {
  if (!ready) return;
  if (prog.bk && prog.bk.run) {
    const bl = bkLeft();
    $$('[data-bktimer]').forEach((el) => { el.textContent = fmtT(bl); el.classList.toggle('warn', bl <= 300); });
    if (bl <= 0) bankSubmit(true);
  }
  if (!prog.exam) return;
  const left = examLeft();
  $$('[data-timer]').forEach((el) => { el.textContent = fmtT(left); el.classList.toggle('warn', left <= (prog.exam.mode === 'q' ? 10 : 300)); });
  const live = $('.sl em.live'); if (live && $('.sl[href="#/exam"] em.live')) $('.sl[href="#/exam"] em.live').textContent = fmtT(left);
  if (left <= 0) { if (prog.exam.mode === 'q') advanceQ(true); else submitExam(true); }
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
// years span of a list of questions, e.g. "16/17 → 25/26" (handles "2019/20", "Ratr 24/25")
function yrSpan(qs) {
  const ys = [];
  qs.forEach((q) => (q.years || []).forEach((y) => { const m = String(y).match(/(\d{2,4})\s*\/\s*(\d{2})(?!.*\d{2,4}\s*\/)/); if (m) ys.push((m[1].slice(-2)) + '/' + m[2]); }));
  if (!ys.length) return '';
  const u = Array.from(new Set(ys)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  return u.length === 1 ? u[0] : u[0] + ' → ' + u[u.length - 1];
}
const qWord = (n) => !n ? 'لا توجد أسئلة' : n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : (n >= 3 && n <= 10 ? n + ' أسئلة' : n + ' سؤالاً');
const officialQs = () => { const L = []; M.chapters.forEach((c) => (c.qcm || []).forEach((st) => { if (st.key === 'official') st.q.forEach((q) => L.push(q)); })); return L; };
function poolFor(src, chs) {
  return Object.keys(ITEMS).filter((k) => chs.indexOf(ITEMS[k].ch.id) >= 0 && !isOpen(k) && (src === 'all' || ITEMS[k].set.key === src));
}
function buildExam(n, src, chs, weighted) {
  const pool = poolFor(src, chs);
  if (!weighted) return shuffle(pool.slice()).slice(0, n);
  const by = {}; pool.forEach((k) => { (by[ITEMS[k].ch.id] = by[ITEMS[k].ch.id] || []).push(k); });
  const cs = M.chapters.filter((c) => by[c.id]);
  const total = cs.reduce((a, c) => a + (c.share || 1), 0);
  const quota = {}; let used = 0;
  cs.forEach((c) => { quota[c.id] = Math.min(by[c.id].length, Math.floor(n * (c.share || 1) / total)); used += quota[c.id]; });
  const order = cs.slice().sort((a, b) => (b.share || 1) - (a.share || 1));
  for (let g = 0; used < n && g < 2000; g++) { const c = order[g % order.length]; if (quota[c.id] < by[c.id].length) { quota[c.id]++; used++; } }
  const keys = [];
  cs.forEach((c) => { shuffle(by[c.id].slice()).slice(0, quota[c.id]).forEach((k) => keys.push(k)); });
  return shuffle(keys);
}
let exForm = null;
function examHome() {
  const e = prog.exam;
  if (exForm && (exForm.sub !== CURS || exForm.chs.some((id) => !M.chapters.some((c) => c.id === id)))) exForm = null;   // subject changed: rebuild the form
  if (!exForm) {
    const ids = M.chapters.map((c) => c.id), src0 = poolFor('official', ids).length >= 40 ? 'official' : 'all', np = poolFor(src0, ids).length;
    const n0 = [40, 20].find((x) => x <= np) || 20;
    exForm = { sub: CURS, n: n0, src: src0, chs: ids, weighted: M.chapters.some((c) => c.share != null), tmode: 't', h: Math.floor(EXAM_MAX[n0] / 60), m: EXAM_MAX[n0] % 60, pq: 90 };
  }
  const f = exForm;
  const hist = prog.hist.map((h) => '<a class="hrow" href="#/exam/r/' + h.id + '"><span class="lat">' + new Date(h.end).toLocaleDateString('fr-DZ') + '</span><span>' + h.n + ' سؤالاً · ' + ({ all: 'رسمي + مقترح', proposed: 'مقترح', official: 'رسمي' }[h.src] || '') + (h.mode === 'q' ? ' · وقت لكل سؤال' : '') + '</span><b class="lat ' + (exMark(h).mark >= 10 ? 'okc' : 'koc') + '">' + String(exMark(h).mark.toFixed(2)).replace('.', ',') + '/20 · ' + h.ok + '/' + h.n + '</b><span class="lat">' + fmtT(h.used) + '</span></a>').join('');
  const cur = e ? '<div class="exnow card"><div><p class="kick">امتحان جارٍ</p><b><span class="lat">' + e.keys.length + '</span> سؤالاً · أجبت عن <span class="lat">' + Object.keys(e.ans).filter((k) => e.ans[k]).length + '</span></b><span class="timer lat" data-timer>' + fmtT(examLeft()) + '</span></div>' +
    '<p class="acts"><a class="btn pri" href="#/exam/q/' + ((e.mode === 'q' ? e.cur : 0) + 1) + '">تابع الامتحان ←</a><button type="button" class="btn" data-q="abandon">إلغاء الامتحان</button></p></div>' : '';
  if (e) {
    VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['امتحان تجريبي']]) + '<header class="phead"><h1>امتحان تجريبي</h1></header>' + cur + (hist ? '<h2 class="h2">نتائجك السابقة</h2><div class="hist card">' + hist + '</div>' : '') + '</div>';
    return;
  }
  const radio = (name, val, label, sub, on, dis) => '<label class="ropt' + (dis ? ' dis' : '') + '"><input type="radio" name="' + name + '" value="' + val + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>';
  const allIds = M.chapters.map((c) => c.id), nOff = poolFor('official', allIds).length, nPro = poolFor('proposed', allIds).length, ySpan = yrSpan(officialQs());
  if ((f.src === 'official' && !nOff) || (f.src === 'proposed' && !nPro)) f.src = 'all';
  const pool = poolFor(f.src, f.chs).length;
  const maxMin = EXAM_MAX[f.n] || Math.round(f.n * 1.5);
  const hOpts = []; for (let h = 0; h <= Math.floor(maxMin / 60); h++) hOpts.push('<option value="' + h + '"' + (h === f.h ? ' selected' : '') + '>' + h + '</option>');
  const mOpts = []; for (let m = 0; m < 60; m += 5) mOpts.push('<option value="' + m + '"' + (m === f.m ? ' selected' : '') + '>' + String(m).padStart(2, '0') + '</option>');
  const total = f.h * 60 + f.m, over = total > maxMin, zero = total <= 0;
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['امتحان تجريبي']]) +
    '<header class="phead"><h1>امتحان تجريبي</h1><p>اختر عدد الأسئلة ومصدرها والشابيطرات والوقت. الأسئلة عشوائية في كل مرة، ولا يظهر التصحيح إلا بعد التسليم، وتذهب أخطاؤك تلقائياً إلى «أخطائي» و«مراجعة اليوم».</p></header>' +
    '<div class="exset card" id="exset">' +
    '<h3>1 · عدد الأسئلة <small>متاح الآن: <b class="lat">' + pool + '</b></small></h3><div class="ropts five">' + [20, 40, 60, 80, 100].map((n) => radio('n', n, n + ' سؤالاً', 'حتى ' + fmtDur(EXAM_MAX[n] * 60), f.n === n, n > pool)).join('') + '</div>' +
    '<h3>2 · مصدر الأسئلة</h3><div class="ropts">' + radio('src', 'official', 'الامتحانات الرسمية', qWord(nOff) + (ySpan ? ' (' + ySpan + ')' : ''), f.src === 'official', !nOff) + radio('src', 'proposed', 'الكيسيام المقترح', qWord(nPro), f.src === 'proposed', !nPro) + radio('src', 'all', 'معاً', qWord(nOff + nPro), f.src === 'all') + '</div>' +
    '<h3>3 · الشابيطرات</h3><div class="chks">' + M.chapters.map((c) => '<label class="chk" style="--c:var(--c' + c.id + ')"><input type="checkbox" name="ch" value="' + c.id + '"' + (f.chs.indexOf(c.id) >= 0 ? ' checked' : '') + '><span><b class="lat">' + chT(c) + '</b> ' + esc(c.ar) + '</span></label>').join('') + '</div>' +
    (M.chapters.some((c) => c.share != null) ? '<label class="tgl"><input type="checkbox" name="weighted"' + (f.weighted ? ' checked' : '') + '><span>وزّع الأسئلة حسب أهمية كل شابيطر في الامتحان الحقيقي</span></label>' : '') +
    '<h3>4 · الوقت</h3><div class="ropts">' + radio('tmode', 't', 'وقت للامتحان كله', 'تتنقل بحرية بين الأسئلة', f.tmode === 't') + radio('tmode', 'q', 'وقت لكل سؤال', 'ينتقل تلقائياً عند انتهاء الوقت', f.tmode === 'q') + '</div>' +
    (f.tmode === 't' ? '<div class="tsel"><label>الساعات <select name="h">' + hOpts.join('') + '</select></label><label>الدقائق <select name="m">' + mOpts.join('') + '</select></label><span class="small">الحد الأقصى لـ <b class="lat">' + f.n + '</b> سؤالاً: <b>' + fmtDur(maxMin * 60) + '</b></span></div>' + (over ? '<p class="err">الوقت أكبر من الحد الأقصى، سيُضبط على ' + fmtDur(maxMin * 60) + '.</p>' : zero ? '<p class="err">اختر وقتاً أكبر من صفر.</p>' : '')
      : '<div class="tsel"><label>لكل سؤال <select name="pq">' + PERQ.map((s) => '<option value="' + s + '"' + (s === f.pq ? ' selected' : '') + '>' + (s < 60 ? s + ' ثانية' : (s % 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s / 60) + ' دقيقة') + '</option>').join('') + '</select></label><span class="small">المدة الكلية: <b>' + fmtDur(f.pq * f.n) + '</b> · الحد الأقصى 5 دقائق للسؤال</span></div>') +
    '<p class="acts"><button type="button" class="btn pri big" data-q="startexam"' + (pool < 1 || f.n > pool || (f.tmode === 't' && zero) ? ' disabled' : '') + '>ابدأ الامتحان ⏱</button></p>' +
    (f.n > pool ? '<p class="err">عدد الأسئلة المتاحة (' + pool + ') أقل من ' + f.n + '. اختر عدداً أصغر أو أضف شابيطرات أو مصدراً آخر.</p>' : '') +
    '<p class="small">قاعدة التصحيح: يُحسب السؤال صحيحاً فقط إذا اخترت كل الإجابات الصحيحة ولا شيء غيرها.</p></div>' +
    (hist ? '<h2 class="h2">نتائجك السابقة</h2><div class="hist card">' + hist + '</div>' : '') + '</div>';
}
function readExForm() {
  const box = $('#exset'); if (!box) return;
  const v = (n) => { const x = $('input[name="' + n + '"]:checked', box); return x ? x.value : ''; };
  exForm.n = parseInt(v('n'), 10) || exForm.n; exForm.src = v('src') || exForm.src; exForm.tmode = v('tmode') || exForm.tmode;
  exForm.chs = $$('input[name="ch"]:checked', box).map((x) => parseInt(x.value, 10));
  const w = $('input[name="weighted"]', box); exForm.weighted = !!(w && w.checked);
  const hs = $('select[name="h"]', box), ms = $('select[name="m"]', box), ps = $('select[name="pq"]', box);
  if (hs) exForm.h = parseInt(hs.value, 10) || 0; if (ms) exForm.m = parseInt(ms.value, 10) || 0; if (ps) exForm.pq = parseInt(ps.value, 10) || 60;
}
function onExFormChange(e) {
  if (!e.target.closest('#exset')) return;
  const prevN = exForm.n;
  readExForm();
  if (e.target.name === 'n' && exForm.n !== prevN) { const mx = EXAM_MAX[exForm.n]; exForm.h = Math.floor(mx / 60); exForm.m = mx % 60; }
  const y = window.scrollY; examHome(); window.scrollTo(0, y);
}
document.addEventListener('change', (e) => { if (ready && parse().v === 'exam' && !prog.exam) onExFormChange(e); });
function startExam() {
  readExForm();
  const f = exForm, pool = poolFor(f.src, f.chs).length;
  if (!f.chs.length || f.n > pool) return;
  const keys = buildExam(f.n, f.src, f.chs, f.weighted);
  const id = 'x' + now().toString(36);
  if (f.tmode === 'q') {
    const pq = Math.min(300, Math.max(30, f.pq));
    prog.exam = { id: id, t: now(), start: now(), mode: 'q', qdur: pq, dur: pq * keys.length, cur: 0, qs: now(), lock: {}, keys: keys, ans: {}, flag: {}, src: f.src };
  } else {
    const maxMin = EXAM_MAX[f.n] || Math.round(f.n * 1.5);
    const mins = Math.max(1, Math.min(maxMin, f.h * 60 + f.m));
    prog.exam = { id: id, t: now(), start: now(), mode: 't', dur: mins * 60, keys: keys, ans: {}, flag: {}, src: f.src };
  }
  save(true); go('#/exam/q/1');
}
function advanceQ(auto) {
  const e = prog.exam; if (!e || e.mode !== 'q') return;
  const k = e.keys[e.cur]; if (k) e.lock[k] = 1;
  e.cur++; e.qs = now(); e.t = now();
  save(true);
  if (e.cur >= e.keys.length) { submitExam(auto); return; }
  go('#/exam/q/' + (e.cur + 1));
}
function examTop(e) {
  const ans = e.keys.filter((k) => e.ans[k]).length, fl = e.keys.filter((k) => e.flag && e.flag[k]).length;
  return crumbs([['امتحان تجريبي', '#/exam'], ['جارٍ']]) +
    '<header class="qhead exh"><div><p class="kick">MOCK EXAM' + (e.mode === 'q' ? ' · ' + fmtDur(e.qdur) + ' لكل سؤال' : '') + '</p><h1>امتحان تجريبي</h1></div><div class="qscore"><span class="timer lat" data-timer>' + fmtT(examLeft()) + '</span><span>أجبت <b class="lat">' + ans + '/' + e.keys.length + '</b></span>' + (fl ? '<span>⚑ <b class="lat">' + fl + '</b></span>' : '') +
    '<button type="button" class="btn sm pri" data-q="submit">تسليم</button></div></header>' +
    '<div class="rbar"><i style="width:' + pct(e.mode === 'q' ? e.cur : ans, e.keys.length) + '%;background:var(--cyan2)"></i></div>';
}
function examQ(i) {
  const e = prog.exam;
  if (!e) { go('#/exam'); return; }
  if (e.mode === 'q' && i !== e.cur) { go('#/exam/q/' + (e.cur + 1)); return; }
  const isQ = e.mode === 'q';
  qscreen({
    mode: 'exam', keys: e.keys, i: i, href: (j) => '#/exam/q/' + (j + 1), result: () => null,
    chip: (k) => (e.flag && e.flag[k] ? 'fl ' : '') + (e.ans[k] ? 'ans' : '') + (isQ && e.lock[k] ? ' lk' : ''),
    chipDisabled: isQ ? (j) => j !== e.cur : null, noPrev: isQ,
    nextBtn: isQ ? (j) => '<button type="button" class="btn pri" data-q="nextq">' + (j < e.keys.length - 1 ? 'التالي ←' : 'إنهاء وتسليم') + '</button>' : null,
    end: '<button type="button" class="btn pri" data-q="submit">تسليم الامتحان</button>',
    top: examTop(e)
  });
}
function submitExam(auto) {
  const e = prog.exam; if (!e) return;
  let ok = 0; const by = {};
  e.keys.forEach((k) => {
    const s = e.ans[k] || '', it = ITEMS[k]; if (!it) return;
    const good = !!s && s === norm(it.q.ans); if (good) ok++;
    by[it.ch.id] = by[it.ch.id] || [0, 0]; by[it.ch.id][1]++; if (good) by[it.ch.id][0]++;
    if (s) setRes(k, s, false);
  });
  const end = Math.min(now(), e.start + e.dur * 1000 + 2000);
  const h = { id: e.id, start: e.start, end: end, n: e.keys.length, ok: ok, used: Math.round((end - e.start) / 1000), dur: e.dur, src: e.src, mode: e.mode || 't', keys: e.keys, ans: e.ans, by: by, auto: !!auto };
  prog.hist.unshift(h); prog.hist = prog.hist.slice(0, 20);
  prog.exam = null; save(true);
  go('#/exam/r/' + h.id);
}
const histById = (id) => prog.hist.find((h) => h.id === id);
// علامة الامتحان التجريبي بالتصحيح الجزئي الرسمي (Partiel normal): أي اقتراح خاطئ = 0، وإلا نقطة جزئية لكل اقتراح متطابق
function exQ(k, s) { const it = ITEMS[k]; if (!it || !it.q.ans) return null; return bkQ('p1', it.q.ans, s || '', (it.q.opts || 'ABCDE').length); }
function exMark(h) {
  let pts = 0, n = 0; h.keys.forEach((k) => { const v = exQ(k, h.ans[k]); if (v === null) return; pts += v; n++; });
  return { pts: pts, n: n, mark: n ? Math.round(2000 * pts / n) / 100 : 0 };
}
function examResult(id) {
  const h = histById(id);
  if (!h) { go('#/exam'); return; }
  const p = pct(h.ok, h.n), xm = exMark(h), mark = String(xm.mark.toFixed(2)).replace('.', ',');
  const rows = M.chapters.filter((c) => h.by[c.id]).map((c) => { const b = h.by[c.id]; return '<div class="ov" style="--c:var(--c' + c.id + ')"><span><b class="lat">' + chT(c) + '</b> ' + esc(c.ar) + '</span><span class="pbar"><i style="width:' + pct(b[0], b[1]) + '%"></i></span><b class="lat">' + b[0] + '/' + b[1] + '</b></div>'; }).join('');
  const chips = h.keys.map((k, j) => { const s = h.ans[k] || '', st = s ? (ITEMS[k] && s === norm(ITEMS[k].q.ans) ? 'ok' : qst(s, ITEMS[k] && ITEMS[k].q.ans) || 'ko') : 'na', v = exQ(k, s); return '<a class="qc ' + st + '" href="#/exam/r/' + h.id + '/' + (j + 1) + '" title="' + (v === null ? '' : fmtN(v)) + '"><span class="lat">' + (j + 1) + '</span>' + (v === null ? '' : '<small class="lat qpt">' + fmtN(v) + '</small>') + '</a>'; }).join('');
  const weak = M.chapters.filter((c) => h.by[c.id] && h.by[c.id][0] / h.by[c.id][1] < 0.5).map((c) => chT(c));
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['امتحان تجريبي', '#/exam'], ['النتيجة']]) +
    '<div class="exres card ' + (p >= 50 ? 'pass' : 'fail') + '"><div class="big"><b class="lat">' + mark + '</b><small>/ 20</small></div><div><p class="kick">' + (h.auto ? 'انتهى الوقت · سُلّم تلقائياً' : 'النتيجة') + '</p><h1><span class="lat">' + h.ok + ' / ' + h.n + '</span> إجابة صحيحة كاملة · <span class="lat">' + p + '%</span></h1><p class="small">العلامة بالتصحيح الجزئي الرسمي (Partiel): <b class="lat">' + fmtN(xm.pts) + ' / ' + xm.n + '</b> نقطة. أي اقتراح خاطئ في السؤال = <span class="lat">0</span>، وإن لم تخطئ تأخذ جزءاً من النقطة على كل اقتراح متطابق مع التصحيح.</p>' +
    '<p>الوقت المستعمل <b class="lat">' + fmtT(h.used) + '</b> من <b class="lat">' + fmtT(h.dur) + '</b>' + (weak.length ? ' · ركّز على: <b class="lat">' + weak.join('، ') + '</b>' : '') + '</p>' +
    '<p class="acts"><a class="btn pri" href="#/exam/r/' + h.id + '/1">راجع الأسئلة مع الحل</a>' + (h.n - h.ok ? '<a class="btn" href="#/mistakes">أخطائي</a>' : '') + '<a class="btn" href="#/progress">تقدّمي</a><a class="btn" href="#/exam">امتحان جديد</a></p></div></div>' +
    '<h2 class="h2">حسب الشابيطر</h2><div class="card exby">' + rows + '</div>' +
    '<h2 class="h2">الأسئلة</h2><div class="qchips wrapc">' + chips + '</div><p class="small">أخضر: صحيح كامل · أصفر برتقالي: صحيح جزئياً · أحمر: اقتراح خاطئ · رمادي: لم تُجب. الرقم الصغير تحت كل سؤال: نقطته.</p></div>';
}
function examReview(id, i) {
  const h = histById(id);
  if (!h) { go('#/exam'); return; }
  const get = (k) => ({ s: h.ans[k] || '', ok: !!h.ans[k] && h.ans[k] === norm(ITEMS[k].q.ans) });
  qscreen({
    mode: 'examres', keys: h.keys.filter((k) => ITEMS[k]), i: i, href: (j) => '#/exam/r/' + id + '/' + (j + 1), result: get,
    chip: (k) => h.ans[k] ? chipOf(get(k), k) : 'na',
    end: '<a class="btn" href="#/exam/r/' + id + '">رجوع للنتيجة</a>',
    top: crumbs([['امتحان تجريبي', '#/exam'], ['النتيجة', '#/exam/r/' + id], ['المراجعة']]) +
      '<header class="qhead"><div><p class="kick">MOCK EXAM · REVIEW</p><h1>تصحيح الامتحان</h1></div><div class="qscore"><span class="okc">صحيح <b class="lat">' + h.ok + '/' + h.n + '</b></span></div></header>'
  });
}

/* =================================================================
   بنك الامتحانات: مواضيع رسمية كاملة بوقتها الرسمي وورقة إجابة كالحقيقية
   ================================================================= */
const BKL = ['A', 'B', 'C', 'D', 'E'];
// قاعدة التنقيط (barème 1 point / question)
const BK_RULE_DEF = 'p1';
const BK_RULES = {
  aon: 'السؤال صحيح فقط إذا وضعت العلامة على كل الإجابات الصحيحة ولا شيء غيرها (1 أو 0).',
  p1: 'Système partiel: إن وضعت علامة على اقتراح خاطئ واحد يُلغى السؤال (0). وإلا يُحسب كل اقتراح متوافق مع التصحيح 0,2 (المؤشَّر الصحيح + غير المؤشَّر الخاطئ). سؤال بلا إجابة = 0.',
  p2: 'Système partiel: كل اقتراح متوافق مع التصحيح +0,2 وكل اقتراح مخالف −0,2، ولا تنزل نقطة السؤال عن 0. سؤال بلا إجابة = 0.',
  p3: 'Système partiel: إن وضعت علامة على اقتراح خاطئ يُلغى السؤال (0). وإلا تأخذ جزءاً من النقطة بعدد الإجابات الصحيحة التي اخترتها.'
};
function bankAll() {
  const L = [];
  SUBJ.forEach((sj) => { const m = MS[sj.key]; ((m && m.bank) || []).forEach((e) => { if (e && e.id && e.q && e.q.length) L.push(Object.assign({ sk: sj.key, sAr: sj.ar, sEn: sj.en }, e)); }); });
  return L;
}
const bankBy = (id) => bankAll().find((e) => e.id === id);
function bkS() { if (!prog.bk || typeof prog.bk !== 'object') prog.bk = { run: null, h: [] }; if (!Array.isArray(prog.bk.h)) prog.bk.h = []; return prog.bk; }
function bkLeft() { const r = bkS().run; return r ? Math.max(0, Math.round((r.start + r.dur * 1000 - now()) / 1000)) : 0; }
let BKH = false;   // نص الموضوع HTML جاهز (من محتوى المادة المرفوع من الإدارة)
const bkTx = (s) => BKH ? String(s == null ? '' : s) : esc(s).replace(/_([^_]+)_/g, '<i>$1</i>').replace(/\^([^^]+)\^/g, '<sup>$1</sup>');
const bkSort = (s) => BKL.filter((L) => String(s || '').indexOf(L) >= 0).join('');
// نقطة سؤال واحد من 1
function bkQ(rule, key, s, n) {
  s = bkSort(s); key = bkSort(key); n = n || 5; const LL = BKL.slice(0, n);
  if (!s) return 0;
  const good = s.split('').filter((L) => key.indexOf(L) >= 0).length, bad = s.length - good;
  if (rule === 'aon') return s === key ? 1 : 0;
  const conc = LL.filter((L) => (s.indexOf(L) >= 0) === (key.indexOf(L) >= 0)).length;
  if (rule === 'p2') return Math.max(0, (conc - (n - conc)) / n);
  if (bad) return 0;
  if (rule === 'p3') return good / key.length;
  return conc / n;
}
function bkScore(e, g) {
  const rule = e.rule || BK_RULE_DEF; let pts = 0, full = 0, ans = 0;
  const per = e.q.map((q, i) => { const s = bkSort(g[i + 1]); if (s) ans++; if (q.x) return null; const p = bkQ(rule, q.a, s, q.o.length); pts += p; if (s && s === bkSort(q.a)) full++; return p; });   // q.x: سؤال ملغى في التصحيح الرسمي
  const ng = e.q.filter((q) => !q.x).length || 1;
  const note = Math.round(20 * pts / ng * 100) / 100;
  return { note: note, pts: pts, per: per, full: full, ans: ans, rule: rule, ng: ng };
}
const fmtN = (x) => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');
const bkName = (e) => e.kind + ' · ' + e.year;
function bkSub(e) { return (e.variant ? 'Variant ' + e.variant + ' · ' : '') + e.q.length + ' QCM · ' + e.dur + ' min · ' + e.date; }

/* ---------- القائمة ---------- */
function bankHome() {
  const L = bankAll(), st = bkS(), run = st.run && bankBy(st.run.id);
  const groups = {}; L.forEach((e) => { (groups[e.sk] = groups[e.sk] || []).push(e); });
  const card = (e) => {
    const H = st.h.filter((h) => h.id === e.id), best = H.reduce((m, h) => Math.max(m, h.note), -1);
    return '<a class="bkcard card" href="#/bank/' + e.id + '"><span class="bkk lat">' + esc(e.kind) + '</span><span class="bkt"><b class="lat">' + esc(e.year) + '</b><small class="lat">' + esc(bkSub(e)) + '</small></span>' +
      '<span class="bks">' + (run && st.run.id === e.id ? '<em class="lat live">' + fmtT(bkLeft()) + '</em>' : H.length ? '<b class="lat">' + fmtN(best) + '</b><small>أفضل نقطة · ' + H.length + ' محاولة</small>' : '<small>لم تجربه بعد</small>') + '</span></a>';
  };
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['بنك الامتحانات']]) +
    '<header class="phead"><h1>بنك الامتحانات</h1><p>المواضيع الرسمية كما جاءت في الامتحان، بنفس الترتيب والوقت الرسمي، وورقة إجابة مثل الحقيقية. لا يظهر التصحيح إلا بعد التسليم، ثم تأخذ نقطتك على 20 حسب التصحيح الرسمي، مع شرح كل اقتراح.</p></header>' +
    (run ? '<div class="exnow card"><div><p class="kick">امتحان جارٍ</p><b>' + esc(run.sAr) + ' · <span class="lat">' + esc(bkName(run)) + '</span></b><span class="timer lat" data-bktimer>' + fmtT(bkLeft()) + '</span></div><p class="acts"><a class="btn pri" href="#/bank/' + run.id + '/go">تابع الامتحان ←</a></p></div>' : '') +
    (L.length ? Object.keys(groups).map((k) => '<h2 class="h2">' + esc(groups[k][0].sAr) + ' <small class="lat">' + esc(groups[k][0].sEn) + '</small></h2><div class="bklist">' + groups[k].map(card).join('') + '</div>').join('')
      : '<div class="empty card"><b>لا توجد مواضيع بعد</b><p>ستظهر هنا مواضيع الامتحانات عند إضافتها.</p></div>') + '</div>';
}

/* ---------- صفحة الموضوع قبل البدء ---------- */
function bankIntro(e) {
  const st = bkS(), H = st.h.filter((h) => h.id === e.id);
  if (st.run && st.run.id === e.id) { go('#/bank/' + e.id + '/go'); return; }
  const other = st.run && bankBy(st.run.id);
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['بنك الامتحانات', '#/bank'], [esc(bkName(e))]]) +
    '<header class="phead"><p class="kick lat">' + esc(e.sEn) + '</p><h1>' + esc(e.sAr) + ' · <span class="lat">' + esc(bkName(e)) + '</span></h1><p class="lat">' + esc(bkSub(e)) + '</p></header>' +
    '<div class="card bkrules"><h3>كيف يجري الامتحان؟</h3><ul>' +
    '<li>الوقت الرسمي: <b class="lat">' + e.dur + ' min</b>. يبدأ العدّ عند الضغط على «ابدأ»، ولا يتوقف إن خرجت من الصفحة. عند انتهاء الوقت تُسلَّم الورقة وحدها.</li>' +
    '<li><b>الموضوع</b>: نفس الأسئلة بنفس الترتيب. اضغط على حرف الاقتراح لتضع حوله دائرة بقلم الرصاص (مسودة، تغيّرها كما تشاء، ولا تُحسب).</li>' +
    '<li><b>ورقة الإجابة</b>: هي التي تُصحَّح. اضغط على المربع لتضع فيه علامة ✱ بالحبر. كما في الامتحان: <b>لا يمكن المسح</b>. إن أخطأت اطلب «ورقة جديدة» فارغة وانقل إجاباتك من جديد.</li>' +
    '<li>لا يظهر التصحيح إلا بعد التسليم. التنقيط: نقطة لكل سؤال. ' + esc(BK_RULES[e.rule || BK_RULE_DEF]) + '</li></ul>' +
    (other ? '<p class="err">عندك امتحان آخر جارٍ (' + esc(other.sAr) + ' · <span class="lat">' + esc(bkName(other)) + '</span>). سلّمه أولاً.</p><p class="acts"><a class="btn pri" href="#/bank/' + other.id + '/go">تابع الامتحان الجاري ←</a></p>'
      : '<p class="acts"><button type="button" class="btn pri big" data-bk="start" data-id="' + e.id + '">ابدأ الامتحان ⏱ <span class="lat">' + e.dur + ' min</span></button></p>') + '</div>' +
    (H.length ? '<h2 class="h2">محاولاتك السابقة</h2><div class="hist card">' + H.map((h) => '<a class="hrow" href="#/bank/' + e.id + '/r/' + h.aid + '"><span class="lat">' + new Date(h.end).toLocaleDateString('fr-DZ') + '</span><span>' + (h.auto ? 'انتهى الوقت' : 'سُلّمت') + ' · ' + fmtT(h.used) + '</span><b class="lat">' + fmtN(h.note) + ' / 20</b></a>').join('') + '</div>' : '') + '</div>';
}
function bankStart(id) {
  const e = bankBy(id), st = bkS(); if (!e || st.run) return;
  st.run = { id: id, aid: 'b' + now().toString(36), start: now(), t: now(), dur: e.dur * 60, g: {}, d: {}, sheet: 1 };
  save(true); go('#/bank/' + id + '/go');
}

/* ---------- الورقة ---------- */
function bkPaper(e, r) {
  BKH = !!e.html;
  const L = e.look === 'o', D = r ? r.d || {} : {};
  const hd = L
    ? '<div class="bph o"><div class="bpl"><span>' + bkTx(e.head[0]) + '</span><span>' + bkTx((e.hr || [])[0] || '') + '</span></div><div class="bpl"><span>' + bkTx(e.head[1] || '') + '</span><span>' + bkTx((e.hr || [])[1] || '') + '</span></div><h2>' + bkTx(e.title) + '</h2><div class="bpi"><b>' + bkTx(e.instr) + '</b><b>' + bkTx(e.var || '') + '</b></div></div>'
    : '<div class="bph a">' + e.head.map((x) => '<b>' + bkTx(x) + '</b>').join('') + '<h2>' + bkTx(e.title) + '</h2>' + (e.time ? '<b class="bptime">' + bkTx(e.time) + '</b>' : '') + '<div class="bpi"><b>' + bkTx(e.instr) + '</b><b>' + bkTx(e.var || '') + '</b></div></div>';
  const opt = (i, j) => { const q = e.q[i], l = 'abcde'[j], on = String(D[i + 1] || '').indexOf(BKL[j]) >= 0; return '<p class="bpo' + (on ? ' dr' : '') + '"' + (r ? ' data-bk="draft" data-q="' + (i + 1) + '" data-l="' + BKL[j] + '"' : '') + '><span class="bpl2">' + (L ? '<i class="crc">' + l + '</i>' : (e.up ? l.toUpperCase() : l) + '.') + '</span><span>' + bkTx(q.o[j]) + '</span></p>'; };
  // seg: رقم السؤال كاملاً، أو [رقم، يظهر نص السؤال؟، من اقتراح، إلى اقتراح] لسؤال يكمل في العمود التالي كما في الورقة
  const seg = (sg) => { const a = typeof sg === 'number' ? [sg, 1, 0, 4] : sg, i = a[0] - 1; const q = e.q[i]; let h = '<div class="bpq' + (a[1] ? '' : ' cont') + '">' + (a[1] ? (q.pre ? '<div class="bppre">' + bkTx(q.pre) + '</div>' : '') + '<p class="bpt"><span class="bpn">' + (e.qp || '') + a[0] + (e.qp ? ' :' : '.') + '</span> <b>' + bkTx(q.t) + '</b></p>' + (q.fig ? '<div class="bpfig">' + q.fig + '</div>' : '') : ''); for (let j = a[2]; j >= 0 && j <= a[3] && j < q.o.length; j++) h += opt(i, j); return h + '</div>'; };
  const P = e.pages && e.pages.length ? e.pages : [[e.q.map((q, i) => i + 1).slice(0, Math.ceil(e.q.length / 2)), e.q.map((q, i) => i + 1).slice(Math.ceil(e.q.length / 2))]];
  const pages = P.map((pg, k) => '<div class="bppage">' + (k ? '' : hd) + '<div class="bpcols' + (pg.length === 1 ? ' one' : '') + '">' + pg.map((col) => '<div class="bpcol">' + col.map(seg).join('') + '</div>').join('') + '</div>' +
    (e.foot === 'none' ? '' : '<p class="bpfoot ' + (e.foot || 'box') + '">' + (e.foot === 'page' ? 'page ' + (k + 1) : '<span>' + (e.flab && e.flab[k] ? e.flab[k] : k + 1) + '</span>') + '</p>') + '</div>').join('');
  return '<div class="bpaper ' + (L ? 'look-o' : 'look-a') + '" dir="ltr" lang="' + (e.lang || 'en') + '">' + pages + '</div>';
}
function bkBoxes(n, v, cls) { let s = ''; for (let i = 0; i < n; i++) s += '<i class="' + (cls || '') + '">' + esc((v || '')[i] || '') + '</i>'; return s; }
function bkGrid(e, g, res) {
  const n = e.q.length, blocks = [];
  for (let b = 0; b < n; b += 10) blocks.push([b + 1, Math.min(n, b + 10)]);
  const colA = [], colB = [];
  blocks.forEach((bl) => (bl[0] <= 25 ? colA : colB).push(bl));
  const row = (i) => {
    const s = bkSort(g[i]), key = res ? bkSort(e.q[i - 1].a || '') : '';
    return '<div class="bgr"><span class="bgn">' + i + '.</span>' + BKL.slice(0, e.nopt || 5).map((L) => {
      const m = s.indexOf(L) >= 0, k = key.indexOf(L) >= 0;
      const c = res ? (m ? (k ? ' ok' : ' ko') : (k ? ' miss' : '')) : '';
      return '<button type="button" class="bgb' + (m ? ' on' : '') + c + '"' + (res ? ' tabindex="-1"' : ' data-bk="mark" data-q="' + i + '" data-l="' + L + '"') + ' aria-label="' + i + ' ' + L + '">' + (m ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3 21 21M21 3 3 21M12 1v22M1 12h22"/></svg>' : '') + '</button>';
    }).join('') + (res ? '<b class="bgp lat">' + (res.per[i - 1] == null ? 'ملغى' : fmtN(res.per[i - 1])) + '</b>' : '') + '</div>';
  };
  const block = (bl) => { let h = '<div class="bgk"><div class="bgr bgh"><span class="bgn"></span>' + BKL.slice(0, e.nopt || 5).map((L) => '<span>' + L + '</span>').join('') + (res ? '<span class="bgp"></span>' : '') + '</div>'; for (let i = bl[0]; i <= bl[1]; i++) h += row(i); return h + '</div>'; };
  const nm = String((me && me.name) || '').trim().toUpperCase().split(/\s+/), nom = nm.length > 1 ? nm.slice(-1)[0] : nm[0] || '', pre = nm.length > 1 ? nm.slice(0, -1).join(' ') : '';
  return '<div class="bsheet" dir="ltr" lang="en" style="--n:' + (e.nopt || 5) + '"><div class="bsh"><div class="bsu"><b>' + esc(e.uni || 'Université Ferhat Abbas Sétif 1 - Faculté de Médecine') + '</b><span>Department of Pharmacy - Exam: ' + esc(e.mat || e.sEn || '') + ' (' + esc(e.kind) + ')</span><span>' + esc(e.date) + '</span></div></div>' +
    '<div class="bsf"><label>Last name:</label><div class="bxs">' + bkBoxes(16, nom) + '</div></div><div class="bsf"><label>First name:</label><div class="bxs">' + bkBoxes(16, pre) + '</div></div>' +
    '<div class="bsf two"><label>Room/Seat<br>Reg. No.</label><div class="bxs">' + bkBoxes(4) + '<span class="sl2">/</span>' + bkBoxes(4) + '</div><label class="dn">Date of<br>birth</label><div class="bxs">' + bkBoxes(2) + '<span class="sl2">/</span>' + bkBoxes(2) + '</div></div>' +
    '<p class="bsn"><b>NB: Do not erase with correction fluid</b></p><p class="bsi">Tick the boxes with a black pen using a thick asterisk: a cross with a horizontal or vertical bar ( <svg viewBox="0 0 24 24" class="ast"><path d="M3 3 21 21M21 3 3 21M12 1v22M1 12h22"/></svg> )</p>' +
    '<div class="bgcols"><div>' + colA.map(block).join('') + '</div><div>' + colB.map(block).join('') + '</div></div><p class="bspg">Page 1 / 1</p></div>';
}
function bankRun(e, tab) {
  const st = bkS(), r = st.run;
  if (!r || r.id !== e.id) { go('#/bank/' + e.id); return; }
  if (bkLeft() <= 0) { bankSubmit(true); return; }
  const n = e.q.length, done = Object.keys(r.g).filter((k) => r.g[k]).length;
  VIEW.innerHTML = '<div class="wrap bkrun">' + crumbs([['بنك الامتحانات', '#/bank'], [esc(bkName(e))]]) +
    '<div class="bktop card"><span class="timer lat" data-bktimer>' + fmtT(bkLeft()) + '</span>' +
    '<span class="bktabs"><a class="btn sm' + (tab !== 'g' ? ' pri' : '') + '" href="#/bank/' + e.id + '/go">الموضوع</a><a class="btn sm' + (tab === 'g' ? ' pri' : '') + '" href="#/bank/' + e.id + '/go/g">ورقة الإجابة <span class="lat">' + done + '/' + n + '</span></a></span>' +
    '<button type="button" class="btn sm" data-bk="submit">تسليم</button></div>' +
    (tab === 'g'
      ? '<p class="small bkhint">هذه الورقة هي التي تُصحَّح. العلامة بالحبر لا تُمسح.' + (r.sheet > 1 ? ' (الورقة رقم <span class="lat">' + r.sheet + '</span>)' : '') + '</p>' + bkGrid(e, r.g) +
        '<p class="acts"><button type="button" class="btn" data-bk="newsheet">ورقة جديدة فارغة</button><button type="button" class="btn pri" data-bk="submit">تسليم الورقة</button></p>'
      : '<p class="small bkhint">اضغط على حرف الاقتراح لتضع دائرة بقلم الرصاص (مسودة). ثم انقل إجاباتك إلى «ورقة الإجابة».</p>' + bkPaper(e, r) +
        '<p class="acts"><a class="btn pri" href="#/bank/' + e.id + '/go/g">إلى ورقة الإجابة ←</a></p>') + '</div>';
}
function bankSubmit(auto) {
  const st = bkS(), r = st.run; if (!r) return;
  const e = bankBy(r.id);
  if (!e) { st.run = null; save(true); go('#/bank'); return; }
  const sc = bkScore(e, r.g), end = Math.min(now(), r.start + r.dur * 1000 + 2000);
  const h = { aid: r.aid, id: r.id, sk: e.sk, start: r.start, end: end, used: Math.round((end - r.start) / 1000), dur: r.dur, g: r.g, note: sc.note, full: sc.full, rule: sc.rule, sheet: r.sheet || 1, auto: !!auto };
  st.h.unshift(h); st.h = st.h.slice(0, 60); st.run = null; save(true);
  go('#/bank/' + e.id + '/r/' + h.aid);
}
function bankResult(e, aid) {
  BKH = !!e.html;
  const h = bkS().h.find((x) => x.aid === aid && x.id === e.id);
  if (!h) { go('#/bank/' + e.id); return; }
  const sc = bkScore(Object.assign({}, e, { rule: h.rule }), h.g);
  const cor = e.q.map((q, i) => {
    const s = bkSort(h.g[i + 1]), key = bkSort(q.a || ''), p = sc.per[i];
    return '<div class="bkc card ' + (p == null ? 'xx' : p >= 1 ? 'ok' : p > 0 ? 'pa' : 'ko') + '"><div class="bkch"><b class="lat">' + (i + 1) + '</b><span>إجابتك: <b class="lat">' + (s || '—') + '</b> · ' + (p == null ? 'سؤال ملغى في التصحيح الرسمي (لا يُحسب)' : 'التصحيح: <b class="lat">' + key + '</b>') + '</span><b class="lat bkpt">' + (p == null ? '' : fmtN(p)) + '</b></div>' +
      '<div class="bpq" dir="ltr" lang="' + (e.lang || 'en') + '">' + (q.pre ? '<div class="bppre">' + bkTx(q.pre) + '</div>' : '') + '<p class="bpt"><b>' + bkTx(q.t) + '</b></p>' + (q.fig ? '<div class="bpfig">' + q.fig + '</div>' : '') + q.o.map((o, j) => { const L = BKL[j], k = key.indexOf(L) >= 0, m = s.indexOf(L) >= 0; return '<p class="bpo' + (k ? ' key' : '') + (m ? (k ? ' me' : ' bad') : '') + '"><span class="bpl2">' + (e.up ? 'ABCDE' : 'abcde')[j] + '.</span><span>' + bkTx(o) + '</span>' + (m ? '<em>✱</em>' : '') + '</p>'; }).join('') + '</div>' + (q.s ? '<details class="bksol" open><summary>الشرح · Explanation</summary><div class="solt">' + q.s + '</div></details>' : '') + '</div>';
  }).join('');
  VIEW.innerHTML = '<div class="wrap narrow">' + crumbs([['بنك الامتحانات', '#/bank'], [esc(bkName(e)), '#/bank/' + e.id], ['النتيجة']]) +
    '<div class="exres card ' + (h.note >= 10 ? 'pass' : 'fail') + '"><div class="big"><b class="lat">' + fmtN(h.note) + '</b><small>/ 20</small></div><div><p class="kick">' + (h.auto ? 'انتهى الوقت · سُلّمت تلقائياً' : 'النتيجة') + ' · <span class="lat">' + esc(e.sEn + ' · ' + bkName(e)) + '</span></p>' +
    '<h1><span class="lat">' + sc.full + ' / ' + sc.ng + '</span> سؤالاً صحيحاً بالكامل</h1><p>الوقت المستعمل <b class="lat">' + fmtT(h.used) + '</b> من <b class="lat">' + fmtT(h.dur) + '</b> · أجبت عن <b class="lat">' + sc.ans + '/' + e.q.length + '</b></p>' +
    '<p class="small">' + esc(BK_RULES[h.rule] || '') + '</p><p class="acts"><button type="button" class="btn pri" data-bk="again" data-id="' + e.id + '">أعد الامتحان</button><a class="btn" href="#/bank">بنك الامتحانات</a></p></div></div>' +
    '<h2 class="h2">ورقة إجابتك مصحّحة</h2><p class="small">أخضر: علامة صحيحة · أحمر: علامة خاطئة · إطار أخضر: إجابة صحيحة لم تضع عليها علامة. الرقم بجانب كل سطر: نقطة السؤال.</p>' + bkGrid(e, h.g, sc) +
    '<h2 class="h2">التصحيح سؤالاً بسؤال</h2>' + cor + '</div>';
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-bk]'); if (!b || !ready) return;
  const st = bkS(), cmd = b.dataset.bk;
  if (cmd === 'start') { bankStart(b.dataset.id); return; }
  if (cmd === 'again') { const e = bankBy(b.dataset.id); if (!e) return; if (st.run) { go('#/bank/' + st.run.id + '/go'); return; } bankStart(e.id); return; }
  const r = st.run; if (!r) return;
  if (cmd === 'draft') {
    const q = b.dataset.q, L = b.dataset.l, s = String(r.d[q] || '');
    r.d[q] = bkSort(s.indexOf(L) >= 0 ? s.replace(L, '') : s + L); r.t = now(); save();
    b.classList.toggle('dr'); return;
  }
  if (cmd === 'mark') {
    const q = b.dataset.q, L = b.dataset.l, s = String(r.g[q] || '');
    if (s.indexOf(L) >= 0) { toast('لا يمكن المسح، كما في الامتحان. إن أخطأت اطلب «ورقة جديدة فارغة».'); return; }
    r.g[q] = bkSort(s + L); r.t = now(); save();
    b.classList.add('on'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3 21 21M21 3 3 21M12 1v22M1 12h22"/></svg>';
    const c = $('.bktabs .lat'); if (c) c.textContent = Object.keys(r.g).filter((k) => r.g[k]).length + '/' + (bankBy(r.id) || { q: [] }).q.length;
    try { navigator.vibrate && navigator.vibrate(8); } catch (x) {}
    return;
  }
  if (cmd === 'newsheet') { arm(b, 'تأكيد: ورقة جديدة فارغة؟ تضيع كل علاماتك', () => { r.g = {}; r.sheet = (r.sheet || 1) + 1; r.t = now(); save(true); router(); toast('ورقة جديدة. انقل إجاباتك من جديد.'); }); return; }
  if (cmd === 'submit') {
    const e = bankBy(r.id), left = e ? e.q.length - Object.keys(r.g).filter((k) => r.g[k]).length : 0;
    arm(b, left ? 'بقي ' + left + ' دون إجابة، سلّم؟' : 'تأكيد التسليم؟', () => bankSubmit(false));
  }
});

/* =================================================================
   التفاعل مع الأسئلة
   ================================================================= */
function paintOpt(L, on) { $$('[data-opt="' + L + '"]').forEach((b) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
function toggleOpt(L) {
  const c = CUR; if (!c) return;
  const key = c.keys[c.i], q = ITEMS[key].q;
  if ((q.opts.indexOf(L) < 0 && !(L === NONE && q.ans === NONE)) || c.locked) return;
  if (c.mode === 'exam') {
    const e = prog.exam; if (!e || examLeft() <= 0) return;
    const s = (e.ans[key] || '').split('').filter(Boolean); const j = s.indexOf(L);
    if (j >= 0) s.splice(j, 1); else { if (L === NONE) s.length = 0; else { const z = s.indexOf(NONE); if (z >= 0) s.splice(z, 1); } s.push(L); }
    e.ans[key] = norm(s.join('')); e.t = now(); save();
    $$('[data-opt]').forEach((b) => { const on = s.indexOf(b.dataset.opt) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const chip = $('.qc.cur'); if (chip) chip.classList.toggle('ans', !!e.ans[key]);
    const a = e.keys.filter((k) => e.ans[k]).length; const scb = $('.exh .qscore span:nth-child(2) b'); if (scb) scb.textContent = a + '/' + e.keys.length;
    if (e.mode !== 'q') { const bar = $('.quiz .rbar i'); if (bar) bar.style.width = pct(a, e.keys.length) + '%'; }
    return;
  }
  if (c.result(key)) return;
  const s = quizSel[key] || []; const j = s.indexOf(L);
  if (j >= 0) s.splice(j, 1); else { if (L === NONE) s.length = 0; else { const z = s.indexOf(NONE); if (z >= 0) s.splice(z, 1); } s.push(L); }
  quizSel[key] = s;
  $$('[data-opt]').forEach((b) => { const on = s.indexOf(b.dataset.opt) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const ck = $('[data-q="check"]'); if (ck) ck.disabled = !s.length;
}
function check() {
  const c = CUR; if (!c || (c.mode !== 'practice' && c.mode !== 'review')) return;
  const key = c.keys[c.i], s = norm((quizSel[key] || []).join(''));
  if (!s) return;
  const ok = setRes(key, s, c.mode === 'review' && c.src === 'today');
  if (c.mode === 'review') revRes[key] = { s: s, ok: !!ok, open: ok === null };
  delete quizSel[key]; save();
  const y = window.scrollY; router(); window.scrollTo(0, y);
  setTimeout(() => { const v = $('.verdict'); if (v && v.scrollIntoView) v.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
}

/* =================================================================
   العارض المكبّر
   ================================================================= */
const ZL = [1, 1.5, 2, 3];
let vz = 0, vrot = false, vimg = null;
function openViewer(src, title) {
  vz = 0;
  const st = $('#vstage');
  st.innerHTML = '<img alt="" draggable="false"><i class="wm" style="background-image:' + watermark() + '"></i>';
  vimg = st.querySelector('img'); vimg.onload = layoutViewer; vimg.src = src;
  $('#vtitle').textContent = title || '';
  $('#viewer').hidden = false; document.body.classList.add('noscroll');
  vrot = false;
  if (window.innerHeight > window.innerWidth * 1.2) { const tmp = new Image(); tmp.onload = () => { vrot = tmp.naturalWidth > tmp.naturalHeight * 1.25; layoutViewer(); }; tmp.src = src; }
  layoutViewer();
}
function layoutViewer() {
  if (!vimg || !vimg.naturalWidth) return;
  const box = $('#vscroll'), st = $('#vstage'), z = ZL[vz];
  const W = box.clientWidth, H = box.clientHeight, r = vimg.naturalHeight / vimg.naturalWidth;
  let iw, ih;
  if (!vrot) { iw = Math.min(W, H / r) * z; ih = iw * r; st.style.width = iw + 'px'; st.style.height = ih + 'px'; vimg.style.cssText = 'width:' + iw + 'px;height:' + ih + 'px'; }
  else { iw = Math.min(H, W / r) * z; ih = iw * r; st.style.width = ih + 'px'; st.style.height = iw + 'px'; vimg.style.cssText = 'width:' + iw + 'px;height:' + ih + 'px;transform-origin:0 0;transform:translateX(' + ih + 'px) rotate(90deg)'; }
  $('#vzoom').textContent = Math.round(z * 100) + '%';
}
function closeViewer() { $('#viewer').hidden = true; $('#vstage').innerHTML = ''; vimg = null; document.body.classList.remove('noscroll'); }
window.addEventListener('resize', () => { if (!$('#viewer').hidden) layoutViewer(); });

/* =================================================================
   الأحداث
   ================================================================= */
function arm(btn, label, fn) {
  if (btn.dataset.armed === '1') { fn(); return; }
  const orig = btn.textContent; btn.dataset.armed = '1'; btn.textContent = label;
  setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ''; btn.textContent = orig; } }, 4000);
}
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-search]'); if (!f) return;
  e.preventDefault();
  const q = (f.querySelector('input[name="q"]') || {}).value || '';
  if (parse().v === 'search') runSearch(q); else go('#/search/' + encodeURIComponent(q));
});
document.addEventListener('click', async (e) => {
  const t = e.target;
  const a = t.closest('[data-act]');
  if (a) {
    const act = a.dataset.act;
    if (act === 'login') { try { await signIn(); } catch (err) { gLogin(err && /popup-closed-by-user|cancelled-popup-request/.test(err.code || '') ? LOGIN_FAIL : friendly(err)); const c_ = String((err && err.code) || ''), p_ = GATE.querySelector('.err'); if (c_ && p_) p_.insertAdjacentHTML('beforeend', ' <bdi class="lat" dir="ltr">(' + esc(c_) + ')</bdi>'); } }
    else if (act === 'logout') { try { localStorage.removeItem('gc_last'); } catch (e2) {} if (unwatch) { unwatch(); unwatch = null; } pendingM = null; if (pushTimer) await push(); clearInterval(tick); quizSel = {}; revRes = {}; revLists = {}; IDX = null; Object.keys(TXT).forEach((k) => delete TXT[k]); Object.keys(FCD).forEach((k) => delete FCD[k]); Object.keys(FCARDS).forEach((k) => delete FCARDS[k]); FS = null; wmUrl = ''; ready = false; cloud = 'off'; await signOutUser(); }
    else if (act === 'copymail') { const m = a.dataset.mail || ''; const done = () => { a.textContent = '✓ نُسخ البريد'; setTimeout(() => { if (a.isConnected) a.textContent = '📋 نسخ البريد'; }, 2500); }; try { await navigator.clipboard.writeText(m); done(); } catch (e2) { const ta = document.createElement('textarea'); ta.value = m; ta.style.cssText = 'position:fixed;top:-100px;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e3) {} ta.remove(); } }
    else if (act === 'recheck') onUser(me);
    else if (act === 'dlall') downloadAll();
    else if (act === 'report') reportBox({ kind: a.dataset.kind, label: a.dataset.label, href: a.dataset.href });
    else if (act === 'tpflip') a.classList.toggle('open');
    else if (act === 'tpall') { const L = $$('.tpcard'), open = !L.every((x) => x.classList.contains('open')); L.forEach((x) => x.classList.toggle('open', open)); }
    else if (act === 'dl') { const ch = [].concat(...Object.values(MS || {}).map((m) => m.chapters || [])).find((c) => String(c.id) === a.dataset.ch) || (M && M.chapters.find((c) => String(c.id) === a.dataset.ch)); if (ch) downloadCh(ch, a); }
    else if (act === 'swapdev') { if (confirm('استبدال هذا الجهاز بالجهاز الحالي؟ لن تتمكن من استبدال آخر قبل ' + SWAP_DAYS + ' يوماً.')) swapDevice(a.dataset.id); }
    else if (act === 'aiq') { if (window.__gcAsk) window.__gcAsk(null, 'اشرح لي هذا السؤال: ما المطلوب، ولماذا كل اقتراح صحيح أو خاطئ، اعتماداً على الدرس.'); }
    else if (act === 'update') { a.disabled = true; try { if (pushTimer) await push(); } catch (e2) {} freshReload(); }
    else if (act === 'install' && installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e2) {} installEvt = null; renderUser(); }
    return;
  }
  if (t.closest('#menuBtn')) { SIDE.classList.contains('show') ? closeSide() : openSide(); return; }
  if (t.closest('#searchBtn')) { go('#/search'); return; }
  if (t.closest('#scrim')) { closeSide(); return; }
  const qlg = t.closest('button[data-qlang]');
  if (qlg) { qLang = qlg.dataset.qlang; try { localStorage.setItem('gueschemi.qlang', qLang); } catch (e2) {} $$('button[data-qlang]').forEach((b) => b.classList.toggle('on', b.dataset.qlang === qLang)); $$('.qcard').forEach((a) => a.setAttribute('data-qlang', qLang)); return; }
  const lg = t.closest('button[data-lang]');
  if (lg) { langMode = lg.dataset.lang; try { localStorage.setItem('gueschemi.lang', langMode); } catch (e2) {} $$('button[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === langMode)); $$('.lesson').forEach((a) => a.setAttribute('data-lang', langMode)); return; }
  const gt = t.closest('[data-goto]');
  if (gt) { e.preventDefault(); const el = document.getElementById(gt.dataset.goto); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const hb = t.closest('[data-hp]');
  if (hb) { HPART[CURS] = hb.dataset.hp; try { localStorage.setItem('gueschemi.hp', JSON.stringify(HPART)); } catch (e2) {} const y = window.scrollY; router(); window.scrollTo(0, y); return; }
  const md = t.closest('[data-mode]');
  if (md) { viewMode = md.dataset.mode; try { localStorage.setItem('gueschemi.view', viewMode); } catch (e2) {} const y = window.scrollY; router(); window.scrollTo(0, y); return; }
  const f = t.closest('[data-fav]');
  if (f) {
    const id = f.dataset.fav, on = !isFav(id);
    prog.f[id] = { on: on ? 1 : 0, t: now() }; save();
    f.classList.toggle('on', on); f.setAttribute('aria-pressed', String(on));
    f.firstChild.textContent = on ? '★' : '☆';
    const lab = f.querySelector('span'); if (lab) lab.textContent = on ? 'في المفضلة' : 'أضف للمفضلة';
    side(parse());
    return;
  }
  const o = t.closest('[data-opt]');
  if (o && !o.disabled && !t.closest('figure.zoomable.ok')) { toggleOpt(o.dataset.opt); return; }
  const fc = t.closest('[data-fc]');
  if (fc) {
    const a2 = fc.dataset.fc;
    if (a2 === 'flip') fcFlip(); else if (a2 === 'yes') fcRate(true); else if (a2 === 'no') fcRate(false);
    else if (a2 === 'again') { FS = null; router(); }
    return;
  }
  const qb = t.closest('[data-q]');
  if (qb) {
    const cmd = qb.dataset.q;
    if (cmd === 'check') { check(); return; }
    if (cmd === 'startexam') { startExam(); return; }
    if (cmd === 'nextq') { advanceQ(false); return; }
    if (cmd === 'abandon') { arm(qb, 'تأكيد: إلغاء الامتحان؟', () => { prog.exam = null; save(true); router(); }); return; }
    if (cmd === 'submit') {
      const ex = prog.exam; if (!ex) return;
      const left = ex.keys.filter((k) => !ex.ans[k]).length;
      arm(qb, left ? 'بقي ' + left + ' دون إجابة، سلّم؟' : 'تأكيد التسليم؟', () => submitExam(false));
      return;
    }
    if (cmd === 'flag') { const ex = prog.exam, c = CUR; if (!ex || !c) return; const k = c.keys[c.i]; ex.flag = ex.flag || {}; ex.flag[k] = !ex.flag[k]; save(); const y = window.scrollY; router(); window.scrollTo(0, y); return; }
    if (cmd === 'again') { const c = CUR; if (c && c.src) { c.keys.forEach((k) => delete revRes[k]); delete revLists[c.src]; go(c.src === 'today' ? '#/today/1' : '#/review/' + c.src + '/1'); } return; }
    const c = CUR; if (!c || c.mode !== 'practice') return;
    const keys = c.keys;
    if (cmd === 'retry') { clearRes(keys[c.i]); save(); router(); }
    else if (cmd === 'wrong') {
      const w = keys.filter((k) => res(k) && !res(k).ok); w.forEach(clearRes); save();
      go('#/c/' + c.ch.id + '/q/' + c.set.key + '/' + (keys.indexOf(w[0]) + 1));
    } else if (cmd === 'reset') {
      arm(qb, 'اضغط مرة أخرى: مسح كل إجاباتك (' + keys.filter((k) => res(k)).length + ')', () => { keys.forEach(clearRes); save(); go('#/c/' + c.ch.id + '/q/' + c.set.key + '/1'); toast('مُسحت إجاباتك. حلّ الأسئلة من جديد'); });
    }
    return;
  }
  const z = t.closest('[data-zoom]') ? $('figure.zoomable.ok', VIEW) : t.closest('figure.zoomable.ok');
  if (z) { const im = z.querySelector('img'); if (im) openViewer(im.src, (($('.rhead h1') || $('.qn') || {}).textContent) || ''); return; }
  const v = t.closest('[data-v]');
  if (v) {
    const cv = v.dataset.v;
    if (cv === 'close') closeViewer();
    else if (cv === 'in') { vz = Math.min(ZL.length - 1, vz + 1); layoutViewer(); }
    else if (cv === 'out') { vz = Math.max(0, vz - 1); layoutViewer(); }
    else if (cv === 'rot') { vrot = !vrot; layoutViewer(); }
  }
});

document.addEventListener('keydown', (e) => {
  const k = (e.key || '').toLowerCase();
  const typing = /input|textarea|select/i.test((e.target.tagName || ''));
  if ((e.ctrlKey || e.metaKey) && ['c', 'x', 's', 'p', 'u'].indexOf(k) >= 0 && !(typing && ['c', 'x'].indexOf(k) >= 0) && !(k === 'c' && (window.getSelection() + '') && document.getSelection().anchorNode && document.getSelection().anchorNode.parentElement && document.getSelection().anchorNode.parentElement.closest('.aimsgs'))) { e.preventDefault(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'a' && !typing) { e.preventDefault(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!$('#viewer').hidden) { if (k === 'escape') closeViewer(); else if (k === '+' || k === '=') { vz = Math.min(ZL.length - 1, vz + 1); layoutViewer(); } else if (k === '-') { vz = Math.max(0, vz - 1); layoutViewer(); } return; }
  if (!ready || typing) return;
  if (k === '/') { go('#/search'); e.preventDefault(); return; }
  if (FS && parse().v === 'deck') {
    if (k === ' ' || k === 'enter') { if ((e.target.tagName || '') === 'BUTTON') return; fcFlip(); e.preventDefault(); return; }
    if (k === '1') { fcRate(false); e.preventDefault(); return; }
    if (k === '2') { fcRate(true); e.preventDefault(); return; }
  }
  if (CUR) {
    if (/^[a-f]$/.test(k)) { toggleOpt(k.toUpperCase()); e.preventDefault(); return; }
    if (k === 'enter') { const c = $('[data-q="check"]'); if (c && !c.disabled) { check(); e.preventDefault(); return; } const nq = $('[data-q="nextq"]'); if (nq) { advanceQ(false); e.preventDefault(); } return; }
  }
  if (k === 'arrowleft') { const n = $('[data-nav="next"]'); if (n && n.href) { location.href = n.href; e.preventDefault(); } }
  if (k === 'arrowright') { const p = $('[data-nav="prev"]'); if (p && p.href) { location.href = p.href; e.preventDefault(); } }
});

['contextmenu', 'copy', 'cut', 'dragstart', 'selectstart'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (/input|textarea/i.test((e.target && e.target.tagName) || '')) return;
  if (ev !== 'contextmenu' && e.target && e.target.closest && e.target.closest('.aimsgs')) return;   // يُسمح بنسخ أجوبة Gemini
  e.preventDefault();
}));

watchUser(onUser);
