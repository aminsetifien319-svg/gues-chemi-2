// طبقة الاتصال بـ Firebase: الدخول بحساب Google وقراءة/كتابة Firestore.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  initializeAuth, browserPopupRedirectResolver, browserLocalPersistence, indexedDBLocalPersistence, browserSessionPersistence, onAuthStateChanged, onIdTokenChanged, updateCurrentUser, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential, signOut
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  waitForPendingWrites, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, CACHE_SIZE_UNLIMITED,
  doc, getDoc, getDocFromCache, getDocFromServer, onSnapshot, getDocs, setDoc, deleteDoc, collection, serverTimestamp, writeBatch, query, orderBy, limit
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getToken as acToken, initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-check.js';
import * as CFG from './firebase-config.js?v=161';
const firebaseConfig = CFG.firebaseConfig;

export const configMissing = !firebaseConfig.apiKey || String(firebaseConfig.apiKey).indexOf('PASTE') === 0;

let auth = null, db = null, APPCHECK = null;
const UA = typeof navigator !== 'undefined' ? navigator.userAgent : '';
const isWebKit = /iPad|iPhone|iPod/.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || (/safari/i.test(UA) && !/chrome|chromium|crios|fxios|edg|android/i.test(UA));

/* ---------- آيفون: لا يضيع الدخول إن مسح النظام ذاكرة الموقع ----------
   حين تقلّ مساحة الهاتف، يمسح iOS كل ذاكرة الموقع دفعة واحدة (localStorage و IndexedDB) حتى أثناء القراءة، فتظن المكتبة أن الطالب خرج.
   نحتفظ بنسخة من الدخول في sessionStorage (لا يشملها هذا المسح) ونعيده وحده. زر «خروج» يحذفها. */
const UBK = 'gc_ub', UKEY = 'firebase:authUser:' + firebaseConfig.apiKey + ':[DEFAULT]';
let LASTU = null, OUT = false, ENDED = false;
const outAt = () => { try { return +(localStorage.getItem('gc_out') || 0); } catch (e) { return 0; } };
function keepUser(u) { LASTU = u; try { sessionStorage.setItem(UBK, JSON.stringify({ t: Date.now(), u: u.toJSON() })); } catch (e) {} }
function dropUser() { LASTU = null; try { sessionStorage.removeItem(UBK); } catch (e) {} }
function restoreUser() {
  try {
    const b = JSON.parse(sessionStorage.getItem(UBK) || 'null'); if (!b || !b.u) return;
    if (outAt() > b.t) { sessionStorage.removeItem(UBK); return; }   // خرج بنفسه من نافذة أخرى
    if (!localStorage.getItem(UKEY)) localStorage.setItem(UKEY, JSON.stringify(b.u));
  } catch (e) {}
}

/* ---------- البقاء مسجَّلاً ----------
   عند كل فتح، تتحقق مكتبة Firebase من الحساب على الخادم، وأي رد خطأ (ضغط، حصة، App Check، عطل مؤقت) كان يمسح الدخول من الجهاز
   فيرجع الطالب لشاشة الدخول. هنا: لا نخرجه إلا إذا قال الخادم صراحةً إن الجلسة انتهت أو أُلغيت، وغير ذلك يُعامل كانقطاع مؤقت. */
const AUTH_END = /^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_ID_TOKEN|INVALID_REFRESH_TOKEN|MISSING_REFRESH_TOKEN|INVALID_GRANT|CREDENTIAL_TOO_OLD_LOGIN_AGAIN)\b/i;
function noteAuth(code) { try { localStorage.setItem('gc_autherr', JSON.stringify({ c: String(code).slice(0, 80), t: Date.now() })); } catch (e) {} }
export function lastAuthErr() { try { const x = JSON.parse(localStorage.getItem('gc_autherr') || 'null'); return x && Date.now() - x.t < 3 * 864e5 ? x.c : ''; } catch (e) { return ''; } }
function guardAuthFetch() {
  if (typeof window === 'undefined' || !window.fetch || window.fetch.gcGuard) return;
  const real = window.fetch.bind(window);
  const g = async (input, init) => {
    const res = await real(input, init);
    const url = String((input && input.url) || input);
    if (res.ok || !/^https:\/\/(identitytoolkit\.googleapis\.com\/v1\/accounts:lookup|securetoken\.googleapis\.com\/v1\/token)\b/.test(url)) return res;
    let code = '';
    try { const j = await res.clone().json(); code = String((j.error && (j.error.message || j.error.status || j.error)) || ''); } catch (e) {}
    noteAuth(res.status + ' ' + code);
    if (AUTH_END.test(code)) { ENDED = true; return res; }
    throw new TypeError('auth temporary error');   // المكتبة تعامله كانقطاع شبكة: يبقى الطالب مسجَّلاً
  };
  g.gcGuard = 1; window.fetch = g;
}
// الدخول يُحفظ أولاً في localStorage: لا يمسحه المتصفح حين تمتلئ ذاكرة الهاتف كما يفعل مع IndexedDB (حيث الدروس المحفوظة).
// الدخول المحفوظ سابقاً في IndexedDB يُنقل وحده. وإن كانت localStorage ممتلئة نبقى على الترتيب القديم.
function authStores() {
  let ok = false;
  try { localStorage.setItem('gc_t', 'x'.repeat(24000)); ok = true; } catch (e) {}
  try { localStorage.removeItem('gc_t'); } catch (e) {}
  return ok ? [browserLocalPersistence, indexedDBLocalPersistence, browserSessionPersistence] : [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence];
}
if (!configMissing) {
  const app = initializeApp(firebaseConfig);
  // App Check قبل الدخول: طلب التحقق من الحساب عند فتح الموقع يجب أن يحمل رمزه، وإلا قد يُرفض
  if (CFG.appCheckSiteKey) {
    try {
      /* reCAPTCHA قد يتأخر أو لا يُحمَّل على بعض الشبكات والهواتف، وكان الدخول كله ينتظره بلا نهاية فيظهر «timeout».
         الآن: إن لم يجب خلال 8 ثوانٍ نكمل دونه، ونعيد المحاولة في الطلب التالي. */
      const pv = CFG.appCheckEnterprise ? new ReCaptchaEnterpriseProvider(CFG.appCheckSiteKey) : new ReCaptchaV3Provider(CFG.appCheckSiteKey);
      const gt = pv.getToken.bind(pv);
      let pend = null, slowAt = 0;   // بعد أول تأخر: لا ننتظره مرة أخرى لمدة دقيقة (ينتهي في الخلفية ويُستعمل حين يصل)
      pv.getToken = () => {
        if (!pend) pend = gt().finally(() => { pend = null; });
        const w = Date.now() - slowAt < 60000 ? 300 : 8000;
        return Promise.race([pend, new Promise((_, no) => setTimeout(() => { slowAt = Date.now(); no(Object.assign(new Error('app-check slow'), { code: 'appCheck/slow' })); }, w))]);
      };
      APPCHECK = initializeAppCheck(app, { provider: pv, isTokenAutoRefreshEnabled: true });
    } catch (e) {}
  }
  guardAuthFetch();
  restoreUser();
  auth = initializeAuth(app, { popupRedirectResolver: browserPopupRedirectResolver, persistence: authStores() });
  onIdTokenChanged(auth, (u) => { if (u) { ENDED = false; keepUser(u); } });
  // نخزّن الصور في ذاكرة المتصفح بعد أول تحميل حتى لا تُحمَّل كل مرة (أسرع وأوفر).
  // جهاز تعطّلت عليه ذاكرة Firestore المحلية مرتين: نعمل بذاكرة مؤقتة (دون تخزين على الجهاز)
  let memOnly = false;
  try { memOnly = localStorage.getItem('gc_fsmem') === '2' || sessionStorage.getItem('gc_mem1') === '1'; } catch (e) {}
  try {
    if (memOnly) throw new Error('mem');
    // اكتشاف تلقائي للاتصال البديل (long polling) للمتصفحات والشبكات التي تحجب الاتصال المستمر (مثل متصفحات الفلترة).
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager(), cacheSizeBytes: isWebKit ? 80 * 1048576 : CACHE_SIZE_UNLIMITED }), experimentalAutoDetectLongPolling: true });
  } catch (e) {
    db = initializeFirestore(app, { localCache: memoryLocalCache(), experimentalAutoDetectLongPolling: true });
  }
}

/* ---------- إصلاح ذاتي: «FIRESTORE INTERNAL ASSERTION FAILED: Unexpected state» ----------
   يحدث حين تفسد ذاكرة Firestore المحلية في المتصفح (IndexedDB). التقدم والملاحظات محفوظة على الخادم،
   فنمسح هذه الذاكرة المحلية وحدها ونعيد التحميل؛ وإن تكرر العطل على نفس الجهاز نعمل دون ذاكرة محلية. */
export function isFsCorrupt(err) {
  const m = String((err && (err.message || err.reason && err.reason.message)) || err || '');
  return /INTERNAL ASSERTION FAILED|Unexpected state|IndexedDB|primary lease/i.test(m);
}
let _fixing = false;
export async function fsRecover() {
  if (_fixing) return; _fixing = true;
  let n = 0;
  try { n = +(localStorage.getItem('gc_fsmem') || 0); } catch (e) {}
  if (n >= 2) { _fixing = false; return false; }   // جرّبنا الحلّين: لا نعيد التحميل بلا نهاية
  try { localStorage.setItem('gc_fsmem', String(n + 1)); } catch (e) {}
  try {
    const dbs = (indexedDB.databases ? await indexedDB.databases() : []) || [];
    await Promise.all(dbs.filter((x) => x && x.name && /^firestore\//.test(x.name)).map((x) => new Promise((ok) => {
      const r = indexedDB.deleteDatabase(x.name); r.onsuccess = r.onerror = r.onblocked = () => ok();
    })));
  } catch (e) {}
  location.reload();
  return true;
}
/* إصلاح تلقائي: طالب مقبول لم يظهر له المحتوى. لا نمسح الدخول ولا التقدم ولا الملاحظات.
   المرحلة 1: نحذف ملفات الموقع القديمة من الهاتف ونحمّل آخر نسخة. المرحلة 2: نجدّد ذاكرة Firestore، بعد إرسال كل ما لم يُحفظ. */
export async function healSite(stage) {
  try {
    if (window.caches) for (const k of await caches.keys()) if (k.indexOf('gc-') === 0) await caches.delete(k);
    if (navigator.serviceWorker) for (const g of await navigator.serviceWorker.getRegistrations()) await g.unregister();
  } catch (e) {}
  if (stage >= 2) {
    let sent = false;
    try { await timeout(waitForPendingWrites(db), 6000); sent = true; } catch (e) {}
    try {
      if (!sent || !indexedDB.databases) sessionStorage.setItem('gc_mem1', '1');   // بقي شيء لم يُرسل: لا نحذف، بل نتجاوز الذاكرة القديمة في هذه الجلسة فقط
      else await timeout(Promise.all((await indexedDB.databases()).filter((x) => x && /^firestore\//.test(x.name || '')).map((x) => new Promise((ok) => { const q = indexedDB.deleteDatabase(x.name); q.onsuccess = q.onerror = q.onblocked = () => ok(); }))), 5000);
    } catch (e) {}
  }
  freshReload();
}
// إعادة تحميل تتجاوز أي نسخة مخزّنة من الصفحة (المتصفح أو GitHub)
export function freshReload() { location.replace(location.pathname + '?y=' + YEAR + '&r=' + Date.now() + (location.hash || '')); }
if (typeof window !== 'undefined') {
  const h = (e) => { if (isFsCorrupt(e && (e.reason || e.error || e.message))) fsRecover(); };
  window.addEventListener('unhandledrejection', h);
  window.addEventListener('error', h);
}

// دون إنترنت: نقرأ من ذاكرة الجهاز مباشرة بدل انتظار الخادم
const fromServer = (ref) => (typeof navigator !== 'undefined' && navigator.onLine === false) ? getDocFromCache(ref) : getDocFromServer(ref);
const timeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);
/* طريق بديل للقراءة (طلب HTTPS عادي) حين يفشل اتصال Firestore المستمر، كما في شبكات ضعيفة أو تحجبه.
   ويعطينا السبب الحقيقي أيضاً (مثل resource-exhausted = انتهت الحصة). بنفس صلاحيات الطالب: القواعد تُطبَّق عليه كالعادة. */
async function restDoc(col, id) {
  const u = auth && auth.currentUser; if (!u) throw Object.assign(new Error('no user'), { code: 'unauthenticated' });
  const h = { Authorization: 'Bearer ' + await timeout(u.getIdToken(), 15000) };
  if (APPCHECK) { try { h['X-Firebase-AppCheck'] = (await timeout(acToken(APPCHECK), 10000)).token; } catch (e) {} }
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl && setTimeout(() => ctl.abort(), 45000);
  try {
    const res = await fetch('https://firestore.googleapis.com/v1/projects/' + firebaseConfig.projectId + '/databases/(default)/documents/' + col + '/' + encodeURIComponent(id), { headers: h, signal: ctl ? ctl.signal : undefined });
    if (res.status === 404) return null;
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((j.error && j.error.message) || 'HTTP ' + res.status), { code: String((j.error && j.error.status) || res.status).toLowerCase().replace(/_/g, '-') });
    const o = {}; Object.keys(j.fields || {}).forEach((k) => { o[k] = j.fields[k].stringValue; });
    return o;
  } finally { clearTimeout(tm); }
}
// نسأل Firestore أولاً، فإن تأخر 5 ثوانٍ أو فشل نسأل بالطريق البديل معه، ونأخذ أول جواب ناجح
let NETBAD = 0;   // آخر مرة تعطّل فيها الاتصال المستمر: نبدأ عندها بالطريق البديل فوراً
const wrapDoc = (d) => ({ exists: () => !!d, data: () => d });
function hedge(sdk, col, id) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return sdk();
  return new Promise((ok, no) => {
    let done = false, started = false, open = 1, last = null;
    const win = (s) => { if (!done) { done = true; clearTimeout(tm); ok(s); } };
    const lose = (e, rest) => { open--; if (rest || !last) last = e; if (!open && !done) { done = true; no(last); } };
    const rest = () => { if (started || done) return; started = true; open++; NETBAD = Date.now(); restDoc(col, id).then((d) => win(wrapDoc(d)), (e) => lose(e, true)); };
    const tm = setTimeout(rest, Date.now() - NETBAD < 60000 ? 0 : 5000);
    sdk().then(win, (e) => { clearTimeout(tm); rest(); lose(e); });
  });
}
const lower = (s) => String(s || '').trim().toLowerCase();

/* ---------- السنة الدراسية: الأولى أو الثانية (كل سنة لها محتواها وطلبتها في مجموعات منفصلة) ---------- */
const _yq = (() => { try { return new URLSearchParams(location.search).get('y'); } catch (e) { return null; } })();
export const YEAR_EXPLICIT = _yq === '1' || _yq === '2';
export const YEAR = (() => {
  let y = 1;
  try { if (YEAR_EXPLICIT) { y = +_yq; localStorage.setItem('gueschemi.year', String(y)); } else y = localStorage.getItem('gueschemi.year') === '2' ? 2 : 1; } catch (e) { y = _yq === '2' ? 2 : 1; }
  return y;
})();
export const YEAR_AR = YEAR === 2 ? 'السنة الثانية' : 'السنة الأولى';
export const YEAR_EN = YEAR === 2 ? '2nd-year' : '1st-year';
// اسم المجموعة حسب السنة: السنة الأولى بدون لاحقة (كما كانت)، والثانية بلاحقة 2
const C = (name, y) => ((y || YEAR) === 2 ? name + '2' : name);
export function yearUrl(y) { return location.pathname + '?y=' + y + (location.hash || ''); }
export function switchYear(y) { try { localStorage.setItem('gueschemi.year', String(y)); } catch (e) {} location.href = yearUrl(y); }
// هل الحساب مقبول في سنة معيّنة؟ (يُستعمل لتوجيه الطالب تلقائياً لسنته)
export async function hasYear(email, y) {
  try { const s = await hedge(() => fromServer(doc(db, C('allowed', y), email)), C('allowed', y), email); return s.exists(); } catch (e) { return false; }
}

/* ---------- الدخول ---------- */
export function watchUser(cb) {
  if (configMissing) { cb(null); return; }
  let shown = null; const tries = [];
  onAuthStateChanged(auth, async (u) => {
    if (!u && LASTU && !OUT && !ENDED && Date.now() - outAt() > 60000) {   // اختفى الدخول دون أن يضغط «خروج»: نعيده فوراً دون شاشة الدخول
      while (tries.length && Date.now() - tries[0] > 60000) tries.shift();
      if (tries.length < 5) { tries.push(Date.now()); try { await updateCurrentUser(auth, LASTU); return; } catch (e) {} }
    }
    if (!u) dropUser();
    const em = u && u.email ? lower(u.email) : '';
    if (em && em === shown) return;   // نفس الطالب عاد: يبقى في صفحته
    shown = em;
    cb(em ? { email: em, name: u.displayName || '', photo: u.photoURL || '' } : null);
  });
}

/* سفاري (آيفون/آيباد/ماك) يمنع تخزين صفحة الدخول التابعة لـ firebaseapp.com، فيفشل الدخول ويرجع الطالب للصفحة.
   الحل: الدخول بنافذة Google الرسمية (Google Identity Services) ثم تمرير المفتاح لـ Firebase. يحتاج googleClientId في firebase-config.js */
const useGis = () => !!CFG.googleClientId && isWebKit && !configMissing;
let gisP = null;
function gisLoad() {
  if (!gisP) gisP = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = () => res(); sc.onerror = () => { gisP = null; rej(new Error('gsi')); }; document.head.appendChild(sc); });
  return gisP;
}
if (typeof document !== 'undefined' && useGis()) gisLoad().catch(() => {});   // نحمّلها مسبقاً: سفاري يمنع النافذة إن لم تُفتح فور الضغط
const gisErr = (msg, code) => Object.assign(new Error(msg), { code: code });
function gisSignIn() {
  return new Promise((resolve, reject) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: CFG.googleClientId, scope: 'openid email profile', prompt: 'select_account',
      callback: (r) => {
        if (!r || r.error || !r.access_token) { reject(gisErr((r && (r.error_description || r.error)) || 'تعذّر الدخول', 'auth/gis-' + ((r && r.error) || 'failed'))); return; }
        signInWithCredential(auth, GoogleAuthProvider.credential(null, r.access_token)).then(() => resolve(), reject);
      },
      error_callback: (e) => { const t = e && e.type; reject(t === 'popup_closed' ? gisErr('closed', 'auth/popup-closed-by-user') : gisErr(t === 'popup_failed_to_open' ? 'اسمح بالنوافذ المنبثقة (Pop-ups) في سفاري ثم أعد المحاولة.' : 'تعذّر الدخول: ' + (t || ''), 'auth/gis-' + (t || 'error'))); }
    });
    tc.requestAccessToken();
  });
}
export async function signIn() {
  if (useGis() && window.google && window.google.accounts && window.google.accounts.oauth2) return gisSignIn();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
      try { sessionStorage.setItem('gc_redir', '1'); } catch (e) {}
      await signInWithRedirect(auth, provider);
      return;
    }
    throw err;
  }
}

// كم ساعة مرّت منذ آخر تسجيل دخول فعلي (وليس منذ فتح الصفحة)
export async function authAgeHours() {
  const u = auth && auth.currentUser; if (!u) return 1e9;
  const r = await u.getIdTokenResult();
  return (Date.now() / 1000 - Number(r.claims.auth_time || 0)) / 3600;
}
export async function refreshAuth() { const u = auth && auth.currentUser; if (u) await timeout(u.getIdToken(true), 15000); }
export async function signOutUser() {
  OUT = true; dropUser(); try { localStorage.setItem('gc_out', String(Date.now())); } catch (e) {}
  try { await signOut(auth); } finally { OUT = false; }
}

/* ---------- صلاحية الطالب ---------- */
const readDoc = (col, id) => { const ref = doc(db, col, id); return hedge(() => fromServer(ref).catch(() => getDoc(ref)), col, id); };
export async function getAccess(email) {
  const adm = await readDoc('admins', email);
  if (adm.exists()) return 'admin';
  const al = await readDoc(C('allowed'), email);
  if (al.exists()) return 'allowed';
  const rq = await getDoc(doc(db, C('requests'), email)).catch(() => null);
  return rq && rq.exists() ? 'pending' : 'none';
}

export async function sendRequest(user) {
  await setDoc(doc(db, C('requests'), user.email), {
    email: user.email,
    name: String(user.name || '').slice(0, 100),
    createdAt: serverTimestamp()
  });
}

/* ---------- المحتوى ---------- */
// الفهرس صغير ويُقرأ من الخادم دائماً حتى يظهر أي تحديث فوراً.
export async function loadManifest(id) {
  const ref = doc(db, C('content'), id || 'manifest');
  // من الخادم دائماً (مع محاولة ثانية وطريق بديل)، ولا نرجع للنسخة المحفوظة إلا دون إنترنت.
  const s = await hedge(() => fromServer(ref)
    .catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => fromServer(ref)))
    .catch(() => getDoc(ref)), C('content'), id || 'manifest');
  if (!s.exists()) return null;
  return JSON.parse(s.data().json);
}

// مراقبة الفهرس مباشرة: أي تعديل من المشرف يصل للطلبة دون إعادة فتح الموقع.
export function watchManifest(cb, id) {
  try {
    return onSnapshot(doc(db, C('content'), id || 'manifest'), (s) => { if (s.exists() && !s.metadata.fromCache) { try { cb(JSON.parse(s.data().json)); } catch (e) {} } }, () => {});
  } catch (e) { return () => {}; }
}

// تحميل وثيقة إلى ذاكرة الجهاز للاستعمال دون إنترنت (بلا حفظ في الذاكرة المؤقتة للصفحة)
export async function cacheDoc(id) {
  const ref = doc(db, C('content'), 'img_' + id);
  let s = null, hit = true;
  try { s = await getDocFromCache(ref); } catch (e) { hit = false; s = await fromServer(ref); }
  if (!s.exists()) return { d: '', hit: hit };
  return { d: s.data().d || '', hit: hit };
}

// الصور ثابتة (رقم النسخة داخل المعرّف)، فنقرؤها من ذاكرة المتصفح أولاً.
const memo = new Map();
export function getImage(id) {
  if (memo.has(id)) return memo.get(id);
  const ref = doc(db, C('content'), 'img_' + id);
  const p = getDocFromCache(ref).catch(() => getDoc(ref)).catch(() => restDoc(C('content'), 'img_' + id).then((d) => ({ exists: () => !!d, data: () => d }))).then((s) => {
    if (!s.exists()) throw new Error('missing image ' + id);
    return s.data().d;
  });
  p.catch(() => memo.delete(id));
  memo.set(id, p);
  return p;
}

/* ---------- تقدّم الطالب (يتبعه على كل أجهزته) ---------- */
export async function loadProgress(email) {
  const s = await hedge(() => fromServer(doc(db, C('progress'), email)), C('progress'), email);
  return s.exists() ? s.data().json : null;
}

export async function saveProgress(email, json) {
  await setDoc(doc(db, C('progress'), email), { json: json, updatedAt: serverTimestamp() });
}

/* ---------- ملاحظات الطالب على الدرس PDF (خاصة به، لكل فصل وثيقة) ---------- */
// كل صفحة في وثيقة مستقلة (notes/<email>/ch/<chapter>/pg/<page>) حتى لا يوجد حدّ لحجم الملاحظات.
// الوثيقة الرئيسية تحمل الباقي فقط (صفحات الملاحظات المضافة، العلامات…). نكتب الصفحات التي تغيّرت فقط.
const NOTE_SENT = {};   // آخر ما حُفظ لكل صفحة: لنكتب المتغيّر فقط
export async function loadNotes(email, cid) {
  const base = doc(db, C('notes'), lower(email), 'ch', String(cid));
  const s = await fromServer(base).catch(() => getDoc(base));
  if (!s.exists()) { NOTE_SENT[cid] = {}; return null; }
  let meta = null; try { meta = JSON.parse(s.data().json); } catch (e) { return s.data().json; }
  if (!meta || meta.v !== 2) { NOTE_SENT[cid] = {}; return s.data().json; }   // الصيغة القديمة: وثيقة واحدة
  const q = await getDocs(collection(base, 'pg'));
  const sent = {}, p = {};
  q.docs.forEach((d) => { const j = d.data().json; sent[d.id] = j; try { p[d.id] = JSON.parse(j); } catch (e) {} });
  NOTE_SENT[cid] = sent;
  delete meta.keys; meta.p = p;
  return JSON.stringify(meta);
}
export async function saveNotes(email, cid, json) {
  const base = doc(db, C('notes'), lower(email), 'ch', String(cid));
  const d = JSON.parse(json), P = d.p || {}; delete d.p; d.v = 2; d.keys = Object.keys(P);
  const sent = NOTE_SENT[cid] || {}, next = Object.assign({}, sent);
  const ops = [];
  Object.keys(P).forEach((k) => {
    const j = JSON.stringify(P[k]);
    if (j.length > 950000) { const e = new Error('page-full'); e.code = 'page-full'; e.page = k; throw e; }
    if (sent[k] !== j) { ops.push(['set', k, j]); next[k] = j; }
  });
  Object.keys(sent).forEach((k) => { if (!(k in P)) { ops.push(['del', k]); delete next[k]; } });
  let meta = JSON.stringify(d); if (meta.length > 900000) { delete d.oc; meta = JSON.stringify(d); }
  // على دفعات (حدود Firestore: 500 عملية و~10MB لكل دفعة)، والوثيقة الرئيسية في الأخير
  let b = writeBatch(db), n = 0, size = 0;
  for (const o of ops) {
    const sz = o[0] === 'set' ? o[2].length : 50;
    if (n >= 400 || size + sz > 8000000) { await b.commit(); b = writeBatch(db); n = 0; size = 0; }
    if (o[0] === 'set') b.set(doc(base, 'pg', o[1]), { json: o[2], updatedAt: serverTimestamp() }); else b.delete(doc(base, 'pg', o[1]));
    n++; size += sz;
  }
  b.set(base, { json: meta, updatedAt: serverTimestamp() });
  await b.commit();
  NOTE_SENT[cid] = next;
}

// صور وتسجيلات الطالب داخل ملاحظاته (كل ملف وثيقة مستقلة، خاصة به)
export async function loadMedia(email, id) {
  const ref = doc(db, C('notesm'), lower(email), 'm', id);
  const s = await getDocFromCache(ref).catch(() => getDoc(ref));
  if (!s.exists()) throw new Error('missing media');
  return s.data().d;
}
export async function saveMedia(email, id, d) {
  await setDoc(doc(db, C('notesm'), lower(email), 'm', id), { d: d, updatedAt: serverTimestamp() });
}

/* ---------- بلاغات الطلبة عن الأخطاء ---------- */
export async function sendReport(user, r) {
  const ref = doc(collection(db, C('reports')));
  await setDoc(ref, { email: lower(user.email), name: String(user.displayName || '').slice(0, 80), kind: String(r.kind || '').slice(0, 10), label: String(r.label || '').slice(0, 200), href: String(r.href || '').slice(0, 200), cat: String(r.cat || '').slice(0, 40), msg: String(r.msg || '').slice(0, 1000), st: 'new', at: serverTimestamp() });
}
export async function listReports() {
  const s = await getDocs(query(collection(db, C('reports')), orderBy('at', 'desc'), limit(300)));
  return s.docs.map((d) => Object.assign({ id: d.id }, d.data(), { at: d.data().at && d.data().at.toDate ? d.data().at.toDate() : null }));
}
export async function setReportStatus(id, st) { await setDoc(doc(db, C('reports'), id), { st: st }, { merge: true }); }
export async function delReport(id) { await deleteDoc(doc(db, C('reports'), id)); }

/* ---------- محادثات Gemini لكل طالب (سجلّه الخاص) ---------- */
export async function listChats(email) {
  const s = await getDocs(query(collection(db, 'aichat', lower(email), 'c'), orderBy('updatedAt', 'desc'), limit(40)));
  return s.docs.map((d) => d.data().json).filter(Boolean);
}
export async function saveChat(email, id, json) {
  await setDoc(doc(db, 'aichat', lower(email), 'c', id), { json: json, updatedAt: serverTimestamp() });
}
export async function delChat(email, id) { await deleteDoc(doc(db, 'aichat', lower(email), 'c', id)); }

/* ---------- الأجهزة (جهازان كحد أقصى لكل حساب) ---------- */
export async function getDevices(email) {
  const s = await fromServer(doc(db, 'devices', email));
  return s.exists() ? s.data() : null;
}

export async function addDevice(email, ids, info, prev, swap) {
  const o = { ids: ids, info: info, updatedAt: serverTimestamp() };
  if (swap) o.swapAt = serverTimestamp();
  else if (prev && prev.swapAt) o.swapAt = prev.swapAt;   // نحتفظ بتاريخ آخر استبدال كما هو
  await setDoc(doc(db, 'devices', email), o);
}

export async function listDevices() {
  const s = await getDocs(collection(db, 'devices'));
  return s.docs.map((d) => ({ email: d.id, ids: d.data().ids || [], info: d.data().info || {}, swapAt: d.data().swapAt || null }));
}

export async function resetDevices(email) { await deleteDoc(doc(db, 'devices', lower(email))); }

/* ---------- الإدارة ---------- */
export async function listProgress() {
  const s = await getDocs(collection(db, C('progress')));
  return s.docs.map((d) => {
    const x = d.data();
    return { email: d.id, json: x.json || '', at: x.updatedAt && x.updatedAt.toDate ? x.updatedAt.toDate() : null };
  });
}

export async function isAdminUser(email) {
  const s = await readDoc('admins', email);
  return s.exists();
}

export async function listRequests() {
  const s = await getDocs(collection(db, C('requests')));
  return s.docs.map((d) => ({ email: d.id, name: d.data().name || '' }));
}

export async function listAllowed() {
  const s = await getDocs(collection(db, C('allowed')));
  return s.docs.map((d) => ({ email: d.id, name: d.data().name || '' }));
}

export async function approve(email, name) {
  const b = writeBatch(db);
  b.set(doc(db, C('allowed'), lower(email)), { email: lower(email), name: name || '', approvedAt: serverTimestamp() });
  b.delete(doc(db, C('requests'), lower(email)));
  await b.commit();
}

export async function reject(email) { await deleteDoc(doc(db, C('requests'), lower(email))); }

export async function removeAllowed(email) { await deleteDoc(doc(db, C('allowed'), lower(email))); }

export async function addAllowed(email) {
  await setDoc(doc(db, C('allowed'), lower(email)), { email: lower(email), name: '', approvedAt: serverTimestamp() });
}

/* كتابة بطلب HTTPS عادي له مهلة وجواب واضح. كتابة Firestore العادية تنتظر بلا نهاية وبلا رسالة
   إن ضعفت الشبكة أو انتهت الحصة، فيبدو الرفع متوقفاً. القواعد نفسها تُطبَّق على هذا الطريق. */
async function restSet(col, id, fields, stamp) {
  const u = auth && auth.currentUser; if (!u) throw Object.assign(new Error('no user'), { code: 'unauthenticated' });
  const h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await timeout(u.getIdToken(), 20000) };
  if (APPCHECK) { try { h['X-Firebase-AppCheck'] = (await timeout(acToken(APPCHECK), 15000)).token; } catch (e) {} }
  const root = 'projects/' + firebaseConfig.projectId + '/databases/(default)/documents';
  const F = {}; Object.keys(fields).forEach((k) => { F[k] = { stringValue: fields[k] }; });
  const w = { update: { name: root + '/' + col + '/' + id, fields: F } };
  if (stamp) w.updateTransforms = [{ fieldPath: stamp, setToServerValue: 'REQUEST_TIME' }];
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl && setTimeout(() => ctl.abort(), 90000);
  try {
    let res; try { res = await fetch('https://firestore.googleapis.com/v1/' + root + ':commit', { method: 'POST', headers: h, body: JSON.stringify({ writes: [w] }), signal: ctl ? ctl.signal : undefined }); } catch (e) { throw Object.assign(new Error(String((e && e.message) || e)), { code: 'network' }); }
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw Object.assign(new Error((j.error && j.error.message) || 'HTTP ' + res.status), { code: String((j.error && j.error.status) || res.status).toLowerCase().replace(/_/g, '-') }); }
  } finally { clearTimeout(tm); }
}
export async function uploadImage(id, data) { await restSet(C('content'), 'img_' + id, { d: data }); }

export async function uploadManifest(manifest, id) {
  const json = JSON.stringify(manifest);
  if (json.length > 900000) throw new Error('الفهرس كبير جداً.');
  await restSet(C('content'), id || 'manifest', { json: json }, 'updatedAt');
}

/* ---------- المواد (الكيمياء العامة، العضوية، …) ---------- */
export const DEFAULT_SUBJECTS = [{ key: 'gen', doc: 'manifest', en: 'General Chemistry', ar: 'الكيمياء العامة' }];
export async function loadSubjects() {
  const ref = doc(db, C('content'), 'subjects');
  // فشل القراءة يُرمى كخطأ، ولا يُعامل كأن السنة بلا محتوى
  const s = await hedge(() => fromServer(ref).catch(() => getDoc(ref)), C('content'), 'subjects');
  if (!s.exists()) return YEAR === 2 ? [] : DEFAULT_SUBJECTS.slice();
  const DEF = YEAR === 2 ? [] : DEFAULT_SUBJECTS.slice();
  try { const L = JSON.parse(s.data().json); return Array.isArray(L) && L.length ? L : DEF; } catch (e) { return DEF; }
}
export async function saveSubjects(list) {
  await restSet(C('content'), 'subjects', { json: JSON.stringify(list) }, 'updatedAt');
}
