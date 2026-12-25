// لوحة الإدارة: قبول الطلبة، إدارة القائمة، ورفع المحتوى (الفهرس + حزم الصور) إلى Firestore.
import {
  watchUser, signIn, signOutUser, isAdminUser, listRequests, listAllowed,
  approve, reject, removeAllowed, addAllowed, authAgeHours, uploadImage, uploadManifest, listProgress, loadManifest, listDevices, resetDevices, loadSubjects, saveSubjects, DEFAULT_SUBJECTS, configMissing, YEAR, YEAR_AR, listReports, setReportStatus, delReport, getImage
} from './firebase.js?v=169';
import { mountEditor } from './editor.js?v=169';

const $ = (s, r) => (r || document).querySelector(s);
const box = $('#box');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let me = null, note = '', busy = false, edMounted = false;
const NEWTXT = /^x[xt]\d+_[0-9a-f]{10}$/;   // معرّفات النص الجديدة (مشتقة من المحتوى)

// اختيار السنة: كل سنة لها طلباتها وطلبتها ومحتواها
function yearBar() {
  const base = location.origin + location.pathname.replace(/admin\.html$/, '');
  return '<div class="card yearbar"><h2>السنة الدراسية</h2><div class="seg" role="group">' +
    [1, 2].map((y) => '<a class="' + (y === YEAR ? 'on' : '') + '" href="admin.html?y=' + y + '">' + (y === 1 ? 'السنة الأولى' : 'السنة الثانية') + '</a>').join('') + '</div>' +
    '<p class="small">كل ما في هذه الصفحة الآن خاص بـ<b>' + YEAR_AR + '</b>. رابط الطلبة: <bdi class="lat" dir="ltr">' + esc(base + 'y' + YEAR + '.html') + '</bdi> <button type="button" class="btn sm" id="copylink" data-link="' + esc(base + 'y' + YEAR + '.html') + '">نسخ الرابط</button></p>' +
    '<p class="small">لإعطاء طالب السنتين معاً: أضف بريده في «الطلبة المقبولون» في كل سنة.</p></div>';
}
function gate(inner) { box.innerHTML = '<div class="gate" style="min-height:60vh"><div class="card">' + inner + '</div></div>'; }

function li(it, kind) {
  const btns = kind === 'req'
    ? '<button type="button" class="btn sm pri" data-a="approve">قبول</button><button type="button" class="btn sm" data-a="reject" data-label="رفض">رفض</button>'
    : '<button type="button" class="btn sm" data-a="remove" data-label="حذف">حذف</button>';
  return '<li data-email="' + esc(it.email) + '" data-name="' + esc(it.name) + '"><span class="em">' + esc(it.email) + '</span><span class="nm">' + esc(it.name) + '</span>' + btns + '</li>';
}

async function render(u) {
  me = u;
  $('#out').hidden = !u;
  if (!u) { const ed = $('#ed'); if (ed) { ed.hidden = true; ed.innerHTML = ''; } edMounted = false; }
  if (configMissing) { gate('<h1>الموقع غير مُهيّأ</h1><p>الصق إعدادات Firebase في الملف <b class="lat">firebase-config.js</b>.</p>'); return; }
  if (!u) { gate('<h1>لوحة الإدارة</h1><p>سجّل الدخول بحساب المشرف.</p><p class="acts" style="justify-content:center"><button type="button" class="btn pri" id="login">الدخول بحساب Google</button></p>'); return; }
  box.innerHTML = '<p>جارٍ التحقق…</p>';
  try {
    if (!(await isAdminUser(u.email))) {
      gate('<h1>ليست لديك صلاحية</h1><p>هذه الصفحة للمشرف فقط.</p><p class="acts" style="justify-content:center"><a class="btn pri" href="index.html">العودة للموقع</a></p>');
      await signOutUser().catch(() => {});
      return;
    }
    // أمان المشرف: دخول حديث (أقل من 12 ساعة)، وإلا نطلب تسجيل الدخول من جديد
    let age = 0; try { age = await authAgeHours(); } catch (e) {}
    if (age > MAX_AGE_H) {
      gate('<h1>تأكيد الهوية</h1><p>لحماية لوحة الإدارة، سجّل الدخول من جديد (آخر دخول منذ أكثر من ' + MAX_AGE_H + ' ساعة).</p><p class="acts" style="justify-content:center"><button type="button" class="btn pri" id="relogin">تسجيل الدخول من جديد</button></p>');
      return;
    }
    armIdle();
    await refresh();
    if (!edMounted) { edMounted = true; mountEditor($('#ed')); }
  } catch (err) { gate('<h1>حدث خطأ</h1><p class="err">' + esc(err && err.message ? err.message : err) + '</p>'); }
}

function summarize(json) {
  let p = null; try { p = JSON.parse(json); } catch (e) { return null; }
  if (!p) return null;
  const a = p.a || {}; let ans = 0, ok = 0;
  Object.keys(a).forEach((k) => { if (a[k] && !a[k].d && a[k].s) { ans++; if (a[k].ok) ok++; } });
  const hist = p.hist || [];
  const best = hist.reduce((m, h) => Math.max(m, h.n ? Math.round(100 * h.ok / h.n) : 0), 0);
  return { read: Object.keys(p.r || {}).length, ans: ans, ok: ok, exams: hist.length, best: best, last: hist[0] };
}
function fmtDate(d) {
  if (!d) return '—';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 2) return 'الآن';
  if (mins < 60) return 'منذ ' + mins + ' د';
  if (mins < 1440) return 'منذ ' + Math.round(mins / 60) + ' س';
  return d.toLocaleDateString('fr-DZ');
}
let TOT = null, MSALL = null, repFilter = 'new';
const siteLink = (h) => 'index.html' + (YEAR === 2 ? '?y=2' : '') + (h || '');
/* ---------- بلاغات الطلبة ---------- */
function reportsCard(reps) {
  const nNew = reps.filter((r) => r.st !== 'done').length;
  const L = reps.filter((r) => repFilter === 'all' || (repFilter === 'new' ? r.st !== 'done' : r.st === 'done'));
  const kindAr = { q: 'سؤال', page: 'صفحة درس', pdf: 'PDF' };
  return '<div class="card" id="reports"><h2>⚑ بلاغات الطلبة عن الأخطاء <small>' + nNew + ' جديدة</small></h2>' +
    '<p class="row-form">' + [['new', 'الجديدة'], ['done', 'المعالَجة'], ['all', 'الكل']].map((f) => '<button type="button" class="btn sm' + (repFilter === f[0] ? ' pri' : '') + '" data-a="repf" data-f="' + f[0] + '">' + f[1] + '</button>').join(' ') + '</p>' +
    (L.length ? '<ul class="list reps">' + L.map((r) => '<li class="rep' + (r.st === 'done' ? ' done' : '') + '"><div><b>' + esc(r.cat || 'بلاغ') + '</b> <small class="pill">' + esc(kindAr[r.kind] || r.kind || '') + '</small><br><a href="' + esc(siteLink(r.href)) + '" target="_blank" rel="noopener">' + esc(r.label || r.href || '') + ' ↗</a>' +
      (r.msg ? '<p class="repm">' + esc(r.msg) + '</p>' : '') + '<small class="lat">' + esc(r.email || '') + ' · ' + fmtDate(r.at) + '</small></div>' +
      '<span class="acts">' + (r.st !== 'done' ? '<button type="button" class="btn sm pri" data-a="repdone" data-id="' + esc(r.id) + '">✓ صُحّح</button>' : '<button type="button" class="btn sm" data-a="repnew" data-id="' + esc(r.id) + '">↺ أعده جديداً</button>') + '<button type="button" class="btn sm" data-a="repdel" data-id="' + esc(r.id) + '" data-label="🗑">🗑</button></span></li>').join('') + '</ul>'
      : '<p class="small">' + (repFilter === 'new' ? 'لا توجد بلاغات جديدة 👍' : 'لا شيء هنا.') + '</p>') + '</div>';
}
/* ---------- إحصائيات: النشاط، أصعب الأسئلة، الدروس الأكثر قراءة ---------- */
let QTXT = {};
function statsCard(allowed, progress) {
  if (!MSALL) return '';
  const okEmails = new Set(allowed.map((a) => a.email)), now0 = Date.now();
  const P = progress.filter((x) => okEmails.has(x.email)).map((x) => { let p = null; try { p = JSON.parse(x.json); } catch (e) {} return { at: x.at, p: p }; }).filter((x) => x.p);
  const act1 = P.filter((x) => x.at && now0 - x.at.getTime() < 864e5).length, act7 = P.filter((x) => x.at && now0 - x.at.getTime() < 7 * 864e5).length;
  // خريطة: مفتاح السؤال ← (المادة، الشابتر، النوع، الرقم) · رقم الصفحة ← الشابتر
  const Q = {}, PG = {};
  MSALL.forEach(([sj, m]) => m.chapters.forEach((ch) => {
    ch.qcm.forEach((set) => set.q.forEach((q, i) => { Q['c' + ch.id + set.key[0] + q.n] = { sj: sj, ch: ch, set: set.key, n: q.n, i: i, open: !q.ans }; }));
    ch.sections.forEach((s) => s.pages.forEach((pg) => { PG[pg.n] = ch; })); ch.revision.forEach((pg) => { PG[pg.n] = ch; });
  }));
  const qs = {}, rd = {};
  P.forEach(({ p }) => {
    Object.keys(p.a || {}).forEach((k) => { const a = p.a[k], q = Q[k]; if (!q || !a || a.d || !a.s || a.open || q.open) return; const o = qs[k] || (qs[k] = { n: 0, bad: 0 }); o.n++; if (!a.ok) o.bad++; });
    const seen = new Set(); Object.keys(p.r || {}).forEach((n) => { const ch = PG[n] || (n[0] === 'f' || n[0] === 'i' ? null : null); if (ch) seen.add(ch); });
    seen.forEach((ch) => { const o = rd[ch.id] || (rd[ch.id] = { ch: ch, students: 0, pages: 0 }); o.students++; });
    Object.keys(p.r || {}).forEach((n) => { const ch = PG[n]; if (ch) rd[ch.id].pages++; });
  });
  const hard = Object.keys(qs).filter((k) => qs[k].n >= 3).sort((a, b) => qs[b].bad / qs[b].n - qs[a].bad / qs[a].n || qs[b].n - qs[a].n).slice(0, 15);
  const top = Object.values(rd).sort((a, b) => b.students - a.students || b.pages - a.pages).slice(0, 10);
  const kindAr = { official: 'رسمي', proposed: 'مقترح' };
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  return '<div class="card" id="stats"><h2>📊 إحصائيات <small>Stats</small></h2>' +
    '<div class="stgrid"><div><b class="lat">' + act1 + '</b><small>نشِط اليوم</small></div><div><b class="lat">' + act7 + '</b><small>نشِط هذا الأسبوع</small></div><div><b class="lat">' + allowed.length + '</b><small>طالب مقبول</small></div><div><b class="lat">' + Object.keys(qs).length + '</b><small>سؤال أجاب عنه الطلبة</small></div></div>' +
    '<h3>❌ أصعب الأسئلة <small>(أجاب عنها 3 طلبة أو أكثر)</small></h3>' +
    (hard.length ? '<div class="tscroll"><table class="ptab"><thead><tr><th>السؤال</th><th>أخطأ</th><th>من</th><th>نسبة الخطأ</th></tr></thead><tbody>' + hard.map((k) => { const q = Q[k], o = qs[k]; const href = '#/c/' + q.ch.id + '/q/' + q.set + '/' + (q.i + 1); return '<tr><td><a href="' + esc(siteLink(href)) + '" target="_blank" rel="noopener">' + esc(q.sj.ar) + ' · CH ' + q.ch.id + ' · ' + kindAr[q.set] + ' س' + q.n + ' ↗</a><div class="small qtx" data-qk="' + esc(k) + '">' + esc(QTXT[k] || '') + '</div></td><td class="lat">' + o.bad + '</td><td class="lat">' + o.n + '</td><td><span class="lat ' + (pct(o.bad, o.n) >= 50 ? 'koc' : '') + '">' + pct(o.bad, o.n) + '%</span><span class="pbar"><i style="width:' + pct(o.bad, o.n) + '%;background:#ef4444"></i></span></td></tr>'; }).join('') + '</tbody></table></div><p class="small">هذه الأسئلة تحتاج شرحاً أكثر، أو قد يكون جوابها في الملف خاطئاً: تحقّق منها.</p>' : '<p class="small">لا توجد بيانات كافية بعد.</p>') +
    '<h3>📖 الدروس الأكثر قراءة</h3>' +
    (top.length ? '<div class="tscroll"><table class="ptab"><thead><tr><th>الدرس</th><th>عدد الطلبة</th><th>صفحات مقروءة</th></tr></thead><tbody>' + top.map((o) => '<tr><td>CH ' + o.ch.id + ' · ' + esc(o.ch.ar) + '</td><td class="lat">' + o.students + '<span class="pbar"><i style="width:' + pct(o.students, P.length) + '%"></i></span></td><td class="lat">' + o.pages + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="small">لا توجد بيانات بعد.</p>') + '</div>';
}
// نص أصعب الأسئلة (يُحمَّل بعد العرض)
async function fillQText() {
  const els = [...document.querySelectorAll('.qtx[data-qk]')].filter((e) => !e.textContent); if (!els.length || !MSALL) return;
  const byCh = {}; MSALL.forEach(([, m]) => m.chapters.forEach((ch) => { byCh[ch.id] = ch; }));
  const need = {}; els.forEach((e) => { const cid = (e.dataset.qk.match(/^c(\d+)/) || [])[1]; if (cid && byCh[cid] && byCh[cid].text) need[cid] = byCh[cid]; });
  await Promise.all(Object.values(need).map(async (ch) => {
    try { const T = JSON.parse(await getImage(ch.text)); Object.keys(T.q || {}).forEach((k) => { const x = T.q[k]; QTXT[k] = String((x && (x.en || x.ar)) || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140); }); } catch (e) {}
  }));
  els.forEach((e) => { if (e.isConnected) e.textContent = QTXT[e.dataset.qk] || ''; });
}
function progressCard(allowed, progress, devices) {
  const map = {}; progress.forEach((x) => { map[x.email] = x; });
  const dev = {}; (devices || []).forEach((d) => { dev[d.email] = d; });
  const dcell = (email) => { const d = dev[email]; const n = d ? d.ids.length : 0; const names = d ? d.ids.map((id) => (d.info[id] || {}).name || 'جهاز').join('، ') : ''; return '<td class="dv" title="' + esc(names) + '"><span class="lat">' + n + '/2</span>' + (n ? ' <button type="button" class="btn sm" data-a="resetdev" data-email="' + esc(email) + '" data-label="إعادة تعيين">إعادة تعيين</button>' : '') + '</td>'; };
  const rows = allowed.map((st) => {
    const x = map[st.email], s = x && summarize(x.json);
    if (!s) return '<tr><td class="em">' + esc(st.email) + '</td><td colspan="5" class="small">لم يدخل بعد</td>' + dcell(st.email) + '</tr>';
    const pc = (a, b) => b ? Math.round(100 * a / b) : 0;
    return '<tr><td class="em">' + esc(st.email) + '</td><td class="lat">' + fmtDate(x.at) + '</td>' +
      '<td><span class="lat">' + s.read + (TOT ? '/' + TOT.pages : '') + '</span>' + (TOT ? '<span class="pbar"><i style="width:' + pc(s.read, TOT.pages) + '%"></i></span>' : '') + '</td>' +
      '<td><span class="lat">' + s.ans + (TOT ? '/' + TOT.qs : '') + '</span>' + (TOT ? '<span class="pbar"><i style="width:' + pc(s.ans, TOT.qs) + '%"></i></span>' : '') + '</td>' +
      '<td class="lat ' + (pc(s.ok, s.ans) >= 50 ? 'okc' : 'koc') + '">' + (s.ans ? pc(s.ok, s.ans) + '%' : '—') + '</td>' +
      '<td class="lat">' + (s.exams ? s.exams + ' · ' + s.best + '%' : '—') + '</td>' + dcell(st.email) + '</tr>';
  }).join('');
  const full = (devices || []).filter((d) => d.ids.length >= 2).length;
  return '<div class="card"><h2>تقدّم الطلبة <small>Progress</small></h2>' +
    ((devices || []).length ? '<p class="small">حسابات وصلت حدّ الجهازين: <b class="lat">' + full + '</b> · <button type="button" class="btn sm" data-a="resetall" data-label="إعادة تعيين أجهزة الجميع">إعادة تعيين أجهزة الجميع</button></p>' : '') +
    (allowed.length ? '<div class="tscroll"><table class="ptab"><thead><tr><th>الطالب</th><th>آخر نشاط</th><th>الدروس</th><th>الكيسيام</th><th>صحيح</th><th>امتحانات · أفضل</th><th>الأجهزة</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="small">لا يوجد طلبة مقبولون بعد.</p>') + '</div>';
}

async function refresh() {
  const [req, allowed, progress, devices, reps] = await Promise.all([listRequests(), listAllowed(), listProgress().catch(() => []), listDevices().catch(() => []), listReports().catch(() => [])]);
  if (!MSALL) { try { const SL = await loadSubjects(); MSALL = (await Promise.all(SL.map(async (x) => [x, await loadManifest(x.doc).catch(() => null)]))).filter((x) => x[1] && x[1].chapters); } catch (e) {} }
  if (!TOT) {
    try {
      const SL = await loadSubjects(); const ms = (await Promise.all(SL.map((x) => loadManifest(x.doc).catch(() => null)))).filter((x) => x && x.chapters);
      const m = { chapters: ms.reduce((a, x) => a.concat(x.chapters), []) };
      if (m.chapters.length) TOT = { pages: m.chapters.reduce((a, c) => a + c.sections.reduce((b, s) => b + s.pages.length, 0) + c.revision.length, 0), qs: m.chapters.reduce((a, c) => a + c.qcm.reduce((b, s) => b + s.q.length, 0), 0) };
    } catch (e) {}
  }
  let status = '';
  try {
    const SL = await loadSubjects();
    const rows = await Promise.all(SL.map(async (x) => { let m = null; try { m = await loadManifest(x.doc); } catch (e) {} return [x, m]; }));
    status = rows.map(([x, m]) => {
      if (!m || !m.chapters) return '<tr><td>' + esc(x.ar || x.key) + '</td><td colspan="2" class="koc">غير موجود على الخادم</td></tr>';
      const tx = m.chapters.filter((c) => c.text);
      const fresh = tx.filter((c) => NEWTXT.test(c.textBase || c.text)).length;
      const ok = tx.length && fresh === tx.length;
      return '<tr><td>' + esc(x.ar || x.key) + ' <small class="lat">(' + m.chapters.length + ')</small></td><td class="lat">' + esc(m.build || '—') + '</td><td class="' + (ok ? 'okc' : 'koc') + '">' + (ok ? '✓ النص المصحّح' : '✗ نص قديم (' + fresh + '/' + tx.length + ')') + '</td><td><button type="button" class="btn" data-restore="' + esc(x.doc) + '" title="استرجاع الفهرس كما كان قبل آخر رفع">↩ استرجاع</button></td></tr>';
    }).join('');
  } catch (e) {}
  box.innerHTML = yearBar() +
    (status ? '<div class="card"><h2>حالة المحتوى على الخادم <small>Live content</small></h2><div class="tscroll"><table class="ptab"><thead><tr><th>المادة (عدد الدروس)</th><th>نسخة المحتوى</th><th>النص المكتوب</th><th>قبل آخر رفع</th></tr></thead><tbody>' + status + '</tbody></table></div><p class="small">إن ظهر «✗ نص قديم» فالمادة لم تُرفع بالملفات الجديدة بعد. زر «↩ استرجاع» يعيد فهرس المادة كما كان قبل آخر رفع (إن حُفظت نسخة احتياطية).</p></div>' : '') +
    '<div class="card"><h2>طلبات الوصول · ' + YEAR_AR + ' <small>' + req.length + ' pending</small></h2>' +
    (req.length ? '<ul class="list" id="reqs">' + req.map((r) => li(r, 'req')).join('') + '</ul>' : '<p class="small">لا توجد طلبات الآن.</p>') + '</div>' +
    reportsCard(reps) +
    '<div class="card"><h2>الطلبة المقبولون · ' + YEAR_AR + ' <small>' + allowed.length + ' students</small></h2>' +
    (allowed.length ? '<p class="row-form"><button type="button" class="btn" id="copymails" data-mails="' + esc(allowed.map((r) => r.email).join(', ')) + '">📋 نسخ إيميلات الطلبة المقبولين (لمشاركة فيديوهات Drive)</button></p>' : '') +
    '<div class="row-form"><input class="input" id="newmail" type="email" placeholder="student@gmail.com" autocomplete="off" dir="ltr"><button type="button" class="btn pri" id="add">إضافة بريد</button></div>' +
    (allowed.length ? '<ul class="list" id="alw">' + allowed.map((r) => li(r, 'alw')).join('') + '</ul>' : '<p class="small">لا يوجد طلبة مقبولون بعد.</p>') + '</div>' +
    progressCard(allowed, progress, devices) + statsCard(allowed, progress) +
    '<div class="card"><h2>محتوى الموقع · ' + YEAR_AR + ' <small>Content</small></h2>' +
    '<p class="small"><b>اختر ملف المحتوى zip كما هو، دون فكّ الضغط</b>، ثم اضغط «رفع المحتوى». (يمكنك أيضاً اختيار ملفات json بعد فكّ الضغط: manifest وكل ملفات pack معاً.) تعديلاتك من المحرّر تبقى محفوظة، وما رُفع سابقاً من هذا المتصفح يُتخطّى. إن توقف الرفع يظهر السبب هنا، وأعد الضغط فيكمل من حيث توقف.</p>' +
    '<div class="row-form"><input class="input" id="file" type="file" multiple><button type="button" class="btn pri" id="upload">رفع المحتوى</button></div>' +
    '<div class="prog-up" id="up" hidden><span class="pbar"><i id="upbar" style="width:0%"></i></span><p class="small" id="uptxt"></p></div>' +
    '<p id="msg" class="' + (note.indexOf('✓') === 0 ? 'okmsg' : 'err') + '" role="status">' + esc(note) + '</p></div>';
  fillQText();
}

async function readJson(f) {
  let t = ''; try { t = await f.text(); } catch (e) { throw new Error('تعذّرت قراءة الملف ' + f.name + ' من الهاتف (' + ((e && e.message) || e) + '). نزّله مرة أخرى ثم أعد الرفع.'); }
  try { return JSON.parse(t); } catch (e) { throw new Error('الملف ' + f.name + ' ليس JSON صالحاً أو لم يكتمل تنزيله.'); }
}
// قراءة ملف zip مباشرة في المتصفح: كل ملف داخله يُفكّ وحده عند الحاجة، حتى لا تمتلئ ذاكرة الهاتف
async function unzip(f) {
  const bad = () => new Error('الملف ' + f.name + ' تالف أو لم يكتمل تنزيله. نزّله مرة أخرى.');
  const n = Math.min(f.size, 66000), tb = new DataView(await f.slice(f.size - n).arrayBuffer());
  let e = -1; for (let i = n - 22; i >= 0; i--) if (tb.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw bad();
  const cnt = tb.getUint16(e + 10, true), size = tb.getUint32(e + 12, true), off = tb.getUint32(e + 16, true);
  const cd = new DataView(await f.slice(off, off + size).arrayBuffer()), out = [];
  let p = 0;
  for (let i = 0; i < cnt; i++) {
    if (p + 46 > cd.byteLength || cd.getUint32(p, true) !== 0x02014b50) throw bad();
    const m = cd.getUint16(p + 10, true), cs = cd.getUint32(p + 20, true), nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true), lo = cd.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(cd.buffer, p + 46, nl)); p += 46 + nl + xl + cl;
    if (!/\.json$/i.test(name) || /(^|\/)(\.|__MACOSX)/.test(name)) continue;
    out.push({ name: name.replace(/^.*\//, ''), text: async () => {
      const lh = new DataView(await f.slice(lo, lo + 30).arrayBuffer()), s = lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true), b = f.slice(s, s + cs);
      if (m === 0) return b.text();
      if (typeof DecompressionStream === 'undefined') throw new Error('هذا المتصفح لا يفكّ zip، افتح الصفحة من Chrome محدَّث');
      return new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    } });
  }
  return out;
}
// سبب التوقف بكلام واضح، مع الرمز
function why(e) {
  const c = String((e && e.code) || ''), m = String((e && e.message) || e);
  const t = c === 'resource-exhausted' ? 'انتهت حصة Firebase المجانية (كتابات اليوم أو مساحة التخزين). انتظر إلى الغد ثم أعد الضغط، وإن تكرر فالمساحة ممتلئة'
    : /permission-denied|unauthenticated|^40[13]$/.test(c) ? 'رفض Firebase الكتابة. اضغط خروج ثم ادخل بحساب الإدارة من جديد'
    : /network|timeout|unavailable|deadline|aborted/.test(c) ? 'الاتصال بالإنترنت ضعيف أو انقطع. أعد الضغط على «رفع المحتوى» وسيكمل من حيث توقف' : '';
  return t ? t + '. (' + c + ': ' + m.slice(0, 160) + ')' : m;
}
async function putDoc(id, d) {
  for (let tries = 1; ; tries++) {
    try { return await uploadImage(id, d); } catch (e) {
      if (tries >= 4 || /resource-exhausted|permission-denied|invalid-argument/.test(String(e && e.code))) throw e;
      await new Promise((r) => setTimeout(r, 1500 * tries));
    }
  }
}

async function upload(files) {
  const up = $('#up'), bar = $('#upbar'), txt = $('#uptxt');
  let src = [];
  for (const f of files) { if (/\.zip$/i.test(f.name) || /zip/.test(f.type || '')) src = src.concat(await unzip(f)); else src.push(f); }
  if (!src.length) throw new Error('لا يوجد ملف محتوى داخل ما اخترته. ملف الموقع (gues-chemi-site) يُرفع على GitHub وليس هنا.');
  const isB = (f) => /^bank[_-]/i.test(f.name), bf = src.filter(isB);
  if (bf.length) { if (bf.length !== src.length) throw new Error('ملف بنك الامتحانات (bank_…json) يُرفع وحده، دون ملفات المحتوى الأخرى.'); return uploadBank(bf); }
  const isM = (f) => /^manifest/i.test(f.name), mf = src.filter(isM), pf = src.filter((f) => !isM(f));
  if (mf.length > 1) throw new Error('اخترت أكثر من مادة (' + mf.map((f) => f.name).join('، ') + '). ارفع كل مادة وحدها.');
  const readPack = async (f) => { const j = await readJson(f); if (j && j.docs && j.pack) return j; throw new Error('لم أتعرّف على الملف ' + f.name + '. ملف الموقع (gues-chemi-site) يُرفع على GitHub وليس هنا.'); };
  if (!mf.length) {
    const packs = []; for (const f of pf) packs.push(await readPack(f));
    if (packs.length && packs.every((p) => p.patch)) return uploadPatch(packs);
    throw new Error('لم تختر الملف manifest.json.');
  }
  const manifest = await readJson(mf[0]);
  if (!manifest || !Array.isArray(manifest.chapters) || !manifest.overview) throw new Error('لم أتعرّف على الملف ' + mf[0].name + '.');
  // رفض ملفات المحتوى القديمة (قبل التصحيح) حتى لا تُرفع بالخطأ
  const oldTx = manifest.chapters.filter((c) => c.text && !NEWTXT.test(c.text));
  if (oldTx.length || !manifest.build) throw new Error('هذه ملفات محتوى قديمة (قبل التصحيح). احذف المجلدات والملفات القديمة، ثم فكّ ضغط الملف الجديد الأحدث (ينتهي اسمه بـ ‎-1311c.zip‎ أو ‎-1311r.zip‎ للمواد المعاد كتابتها) واختر ملفاته.');
  // تحقق أن كل صور الفهرس موجودة في الحزم المختارة (أو مرفوعة سابقاً)
  const need = new Set();
  manifest.overview.forEach((p) => need.add(p.img));
  manifest.chapters.forEach((c) => { need.add(c.cover); if (c.text) need.add(c.text); c.sections.forEach((s) => s.pages.forEach((p) => need.add(p.img))); c.revision.forEach((p) => need.add(p.img)); c.qcm.forEach((s) => s.q.forEach((q) => { need.add(q.q); need.add(q.s); })); });
  up.hidden = false; bar.style.width = '0%';
  let done = 0, sent = 0, skipped = 0, part = 0; const seen = new Set();
  // نتذكّر في هذا المتصفح الصور التي رُفعت، فإن انقطع الرفع نكمل من حيث توقف.
  const DONE_KEY = (YEAR === 2 ? 'gueschemi.y2.uploaded:' : 'gueschemi.uploaded:') + me.email;   // لكل سنة: صور السنة الأولى ليست مرفوعة في الثانية
  let doneSet = new Set();
  try { doneSet = new Set(JSON.parse(localStorage.getItem(DONE_KEY) || '[]')); } catch (e) {}
  const remember = () => { try { localStorage.setItem(DONE_KEY, JSON.stringify(Array.from(doneSet))); } catch (e) {} };
  let wl = null; try { wl = await navigator.wakeLock.request('screen'); } catch (e) {}   // لا تنطفئ الشاشة أثناء الرفع
  try {
    // حزمة بعد حزمة: نقرأ ملفاً ونرفعه ثم ننتقل للتالي
    for (const f of pf) {
      part++; txt.textContent = 'جارٍ قراءة الملف ' + part + ' من ' + pf.length + '…';
      const P = await readPack(f), ids = Object.keys(P.docs); let k = 0, dn = 0;
      const step = () => { done++; dn++; bar.style.width = Math.round(100 * (part - 1 + dn / ids.length) / pf.length) + '%'; txt.textContent = 'الملف ' + part + ' من ' + pf.length + ' · ' + dn + ' / ' + ids.length + ' · رُفع ' + sent + ' · موجود مسبقاً ' + skipped; };
      const worker = async () => {
        while (k < ids.length) {
          const id = ids[k++]; seen.add(id);
          if (doneSet.has(id)) { skipped++; step(); continue; }
          try { await putDoc(id, P.docs[id]); } catch (e) { k = ids.length; throw e; }
          doneSet.add(id); remember(); sent++; step();
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    }
  } catch (e) { throw new Error('توقف الرفع في الملف ' + part + ' من ' + pf.length + ' بعد رفع ' + sent + '. ' + why(e)); }
  finally { try { if (wl) wl.release(); } catch (e) {} }
  const missing = Array.from(need).filter((id) => !seen.has(id) && !doneSet.has(id)), total = new Set([...need, ...seen]).size;
  if (missing.length) throw new Error('صور ناقصة (' + missing.length + '): اختر كل ملفات pack ثم أعد الرفع. أول صورة ناقصة: ' + missing[0]);
  txt.textContent = 'جارٍ حفظ الفهرس…';
  const sub = manifest.subject && manifest.subject.key && manifest.subject.key !== 'gen' ? manifest.subject : null;
  const docId = sub ? 'manifest_' + sub.key : 'manifest';
  let cur = null; try { cur = await loadManifest(docId); } catch (e) { throw new Error('تعذّرت قراءة الفهرس الحالي (الاتصال ضعيف). لم يتغيّر شيء. أعد الضغط على «رفع المحتوى».'); }
  if (cur) keepEdits(manifest, cur);
  if (cur && Array.isArray(cur.bank) && !manifest.bank) manifest.bank = cur.bank;   // بنك الامتحانات يبقى عند إعادة رفع محتوى المادة
  if (cur && cur.chapters && !manifest.addOnly) {   // حماية: رفع كامل سيحذف دروساً موجودة على الخادم ليست في الملف
    const lost = cur.chapters.filter((oc) => !manifest.chapters.some((nc) => nc.id === oc.id));
    if (lost.length && !window.confirm('تنبيه: هذا الرفع سيحذف من الموقع ' + lost.length + ' درس/دروس موجودة الآن:\n' + lost.map((c) => '• ' + (c.en || c.id)).join('\n') + '\n\nإن كان الملف درساً جديداً فقط فهو ملف قديم أو صفحة الإدارة قديمة (حدّث الصفحة). هل تريد المتابعة والحذف؟')) throw new Error('أُلغي الرفع: لم يُحذف شيء.');
  }
  if (cur && cur.chapters) { try { await uploadManifest(cur, docId + '_prev'); } catch (e) {} }   // نسخة احتياطية من الفهرس قبل الاستبدال (للاسترجاع)
  if (manifest.addOnly) {   // إضافة درس جديد فقط: الدروس الموجودة تبقى كما هي دون أي تغيير
    if (!cur || !cur.chapters) throw new Error('هذه المادة غير موجودة على الخادم بعد، فلا يمكن إضافة درس إليها.');
    manifest.chapters.forEach((nc) => { const oc = cur.chapters.find((x) => x.id === nc.id); if (oc && oc.en !== nc.en) throw new Error('رقم الدرس ' + nc.id + ' مستعمل لدرس آخر (' + oc.en + ')، لم يُرفع شيء.'); });
    const chs_ = cur.chapters.slice();
    manifest.chapters.forEach((nc) => { const i_ = chs_.findIndex((x) => x.id === nc.id); if (i_ >= 0) chs_[i_] = nc; else chs_.push(nc); });
    (manifest.patch || []).forEach((p) => {   // تحديث نسب الامتحان للدروس الموجودة فقط (لا يمس محتواها)
      const c = chs_.find((x) => x.id === p.id);
      if (c && (!p.en || c.en === p.en)) ['share', 'rank', 'app'].forEach((k) => { if (p[k] !== undefined) c[k] = p[k]; });
    });
    const merged = Object.assign({}, cur, { build: manifest.build, chapters: chs_ });
    await uploadManifest(merged, docId);
  } else
  await uploadManifest(manifest, docId);
  let verified = false;
  try { const back = await loadManifest(docId); verified = !!back && back.build === manifest.build && manifest.chapters.every((c) => { const b = back.chapters.find((x) => x.id === c.id); return b && (b.textBase || b.text) === (c.textBase || c.text); }); } catch (e) {}
  if (!verified) throw new Error('حُفظ الفهرس لكن التحقق من الخادم فشل. أعد الضغط على «رفع المحتوى».');
  if (sub && !manifest.addOnly) {   // سجل المواد: الكيمياء العامة + هذه المادة
    let L = []; try { L = await loadSubjects(); } catch (e) { throw new Error('رُفع المحتوى، لكن تعذّرت قراءة قائمة المواد (الاتصال ضعيف). لم نغيّر القائمة حتى لا تختفي مواد. أعد الضغط على «رفع المحتوى».'); }
    if (YEAR === 1 && !L.some((x) => x.key === 'gen')) L.unshift(DEFAULT_SUBJECTS[0]);
    const e = { key: sub.key, doc: docId, en: sub.en || sub.key, ar: sub.ar || sub.key };
    const i = L.findIndex((x) => x.key === sub.key); if (i >= 0) L[i] = e; else L.push(e);
    await saveSubjects(L);
  }
  TOT = null;
  return { sub: sub ? (sub.ar || sub.key) : '', sent: sent, skipped: skipped, total: total, ch: manifest.chapters.length, build: manifest.build };
}
// بنك الامتحانات: ملف صغير bank_<المادة>.json يضيف مواضيع امتحانات إلى المادة دون أن يمس دروسها
async function uploadBank(files) {
  const up = $('#up'), bar = $('#upbar'), txt = $('#uptxt');
  let n = 0, sub = '', added = 0, upd = 0;
  for (const f of files) {
    const j = await readJson(f);
    if (!j || !j.bank || !j.subject || !Array.isArray(j.exams) || !j.exams.length) throw new Error('لم أتعرّف على الملف ' + f.name + '.');
    j.exams.forEach((e) => { if (!e.id || !Array.isArray(e.q) || !e.q.length || e.q.some((q) => !q.t || !Array.isArray(q.o) || (!q.a && !q.x))) throw new Error('موضوع ناقص في ' + f.name + ': ' + (e.id || '?')); });
    const docId = 'manifest_' + j.subject;
    txt.textContent = 'جارٍ قراءة فهرس المادة…'; up.hidden = false; bar.style.width = '30%';
    let cur = null; try { cur = await loadManifest(docId); } catch (e) { throw new Error('تعذّرت قراءة فهرس المادة (الاتصال ضعيف). لم يتغيّر شيء. أعد المحاولة.'); }
    if (!cur || !cur.chapters) throw new Error('المادة ' + j.subject + ' غير موجودة على الخادم بعد. ارفع محتواها أولاً.');
    try { await uploadManifest(cur, docId + '_prev'); } catch (e) {}
    const B = Array.isArray(cur.bank) ? cur.bank.slice() : [];
    j.exams.forEach((e) => { const i = B.findIndex((x) => x.id === e.id); if (i >= 0) { B[i] = e; upd++; } else { B.push(e); added++; } });
    const merged = Object.assign({}, cur, { bank: B, bankV: j.v || Date.now() });
    txt.textContent = 'جارٍ حفظ المواضيع…'; bar.style.width = '70%';
    await uploadManifest(merged, docId);
    let ok = false; try { const back = await loadManifest(docId); ok = !!back && Array.isArray(back.bank) && j.exams.every((e) => back.bank.some((x) => x.id === e.id && JSON.stringify(x) === JSON.stringify(e))) && back.chapters.length === cur.chapters.length; } catch (e) {}
    if (!ok) throw new Error('حُفظت المواضيع لكن التحقق من الخادم فشل. أعد المحاولة.');
    bar.style.width = '100%'; n += j.exams.length; sub = (cur.subject && cur.subject.ar) || j.subject;
  }
  TOT = null;
  return { bank: true, sub: sub, n: n, added: added, upd: upd };
}
// لا نفقد تعديلات المحرّر ولا البطاقات عند إعادة رفع نفس المحتوى
function keepEdits(nm, cur) {
  nm.chapters.forEach((nc) => {
    const oc = (cur.chapters || []).find((x) => x.id === nc.id); if (!oc) return;
    if (oc.textBase && oc.textBase === nc.text) { nc.text = oc.text; nc.textBase = oc.textBase; }
    if (oc.flash && !nc.flash) { nc.flash = oc.flash; if (oc.flashBase) nc.flashBase = oc.flashBase; }
  });
  if (cur.vid) nm.vid = cur.vid;   // روابط الفيديو
  if (cur.cvid) nm.cvid = cur.cvid;
  if (cur.fix) {
    // تصحيحات المحرّر تبقى فقط للأسئلة التي لم تتغيّر صورتها؛ إن تغيّر المحتوى تُحذف حتى لا تُطبَّق على سؤال آخر بنفس الرقم
    const oldImg = {};
    (cur.chapters || []).forEach((c) => (c.qcm || []).forEach((s) => s.q.forEach((q) => { oldImg['c' + c.id + s.key[0] + q.n] = q.q; })));
    const A0 = Object.assign({}, (cur.fix && cur.fix.ans) || {}), keep = {};
    // إن أعيد ترقيم الأسئلة (nm.mv: القديم ← الجديد، مطابقة بالنص) ننقل التصحيح إلى رقمه الجديد
    const DONE = cur.mv ? (cur.mv.prev || []).concat([cur.mv]).map((x) => x.id) : [];
    const LST = (nm.mv ? (nm.mv.prev || []).concat([nm.mv]) : []).filter((x) => x && x.q && DONE.indexOf(x.id) < 0);
    const MQ = LST.length ? {} : null, A = {}, moved = {};
    LST.forEach((x) => { Object.keys(MQ).forEach((k) => { if (x.q[MQ[k]]) MQ[k] = x.q[MQ[k]]; }); Object.keys(x.q).forEach((k) => { if (!(k in MQ)) MQ[k] = x.q[k]; }); });
    Object.keys(A0).forEach((k) => { if (MQ && MQ[k]) { A[MQ[k]] = A0[k]; moved[MQ[k]] = 1; } else if (!MQ || !(k in MQ)) A[k] = A0[k]; });
    nm.chapters.forEach((c) => c.qcm.forEach((s) => s.q.forEach((q) => { const k = 'c' + c.id + s.key[0] + q.n; if (A[k] && (moved[k] || oldImg[k] === q.q)) { keep[k] = A[k]; q.ans = A[k]; } })));
    nm.fix = Object.assign({}, cur.fix, { ans: keep });
  }
}
// حزمة إضافية (مثل البطاقات): ترفع ملفاتها ثم تُضاف إلى الفهرس الموجود
async function uploadPatch(packs) {
  const up = $('#up'), bar = $('#upbar'), txt = $('#uptxt');
  // ملف تصحيح لمادة واحدة (sub): يغيّر نص الدروس المذكورة فقط (أسئلة + صور)، دون لمس الصفحات أو تقدّم الطلبة
  const subs = Array.from(new Set(packs.map((p) => p.sub || '')));
  if (subs.length > 1) throw new Error('اخترت ملفات تصحيح لأكثر من مادة. ارفع كل مادة وحدها.');
  const docId = subs[0] ? 'manifest_' + subs[0] : undefined;
  const cur = await loadManifest(docId);
  if (!cur || !cur.chapters) throw new Error('ارفع المحتوى الأساسي أولاً (manifest.json وملفات pack)، ثم التصحيح.');
  const docs = []; packs.forEach((p) => Object.keys(p.docs).forEach((k) => docs.push([k, p.docs[k]])));
  up.hidden = false; let done = 0;
  for (const [id, d] of docs) {
    await putDoc(id, d);
    done++; bar.style.width = Math.round(100 * done / docs.length) + '%'; txt.textContent = done + ' / ' + docs.length;
  }
  let n = 0; const skip = [];
  packs.forEach((p) => Object.keys(p.patch).forEach((cid) => {
    const c = cur.chapters.find((x) => String(x.id) === String(cid)); if (!c) return;
    const P = p.patch[cid];
    if (P.flash) { if (c.flashBase === P.flash) return; c.flash = P.flash; delete c.flashBase; n++; }
    if (P.text) {
      if (c.text === P.text) { n++; return; }   // مرفوع من قبل
      if (c.text !== P.from) { skip.push(c.en || c.id); return; }   // نص الدرس عُدِّل في الموقع: لا نكتب فوقه
      c.text = P.text; delete c.textBase; n++;
      if (P.ans) c.qcm.forEach((g) => g.q.forEach((q) => { const k = 'c' + c.id + (g.key === 'official' ? 'o' : 'p') + q.n; if (P.ans[k]) q.ans = P.ans[k]; }));
    }
  }));
  if (skip.length) throw new Error('لم يتغيّر الفهرس: نص هذه الدروس معدَّل في الموقع، فلم أكتب فوقه: ' + skip.join('، '));
  txt.textContent = 'جارٍ حفظ الفهرس…';
  if (docId) { try { await uploadManifest(await loadManifest(docId), docId + '_prev'); } catch (e) {} }
  await uploadManifest(cur, docId);
  if (docId) {
    let ok = false; try { const back = await loadManifest(docId); ok = !!back && packs.every((p) => Object.keys(p.patch).every((cid) => { const P = p.patch[cid], b = back.chapters.find((x) => String(x.id) === String(cid)); return !P.text || (b && b.text === P.text); })); } catch (e) {}
    if (!ok) throw new Error('حُفظ التصحيح لكن التحقق من الخادم فشل. أعد المحاولة.');
  }
  TOT = null;
  return { patch: true, fix: !!docId, total: docs.length, ch: n };
}

let armed = null, armTimer = 0;
// خروج تلقائي بعد 30 دقيقة دون نشاط
const MAX_AGE_H = 12, IDLE_MIN = 30;
let idleT = 0;
function armIdle() {
  clearTimeout(idleT);
  idleT = setTimeout(async () => { if (busy) { armIdle(); return; } await signOutUser().catch(() => {}); gate('<h1>انتهت الجلسة</h1><p>خرجتَ تلقائياً بعد ' + IDLE_MIN + ' دقيقة دون نشاط، لحماية لوحة الإدارة.</p><p class="acts" style="justify-content:center"><button type="button" class="btn pri" id="login">الدخول بحساب Google</button></p>'); }, IDLE_MIN * 60000);
}
['click', 'keydown', 'input', 'pointermove'].forEach((ev) => document.addEventListener(ev, () => { if (me) armIdle(); }, { passive: true }));
document.addEventListener('click', async (e) => {
  const t = e.target;
  const rb = t.closest && t.closest('[data-a^="rep"]');
  if (rb) {
    const a = rb.dataset.a, id = rb.dataset.id;
    if (a === 'repf') { repFilter = rb.dataset.f; await refresh(); return; }
    if (a === 'repdel' && rb.dataset.sure !== '1') { rb.dataset.sure = '1'; rb.textContent = 'تأكيد الحذف؟'; return; }
    rb.disabled = true;
    try { if (a === 'repdone') await setReportStatus(id, 'done'); else if (a === 'repnew') await setReportStatus(id, 'new'); else if (a === 'repdel') await delReport(id); } catch (err) { note = err.message || String(err); }
    await refresh(); return;
  }
  if (t.id === 'relogin') { try { await signOutUser(); await signIn(); } catch (err) { gate('<h1>تعذّر الدخول</h1><p class="err">' + esc(err.message || err) + '</p>'); } return; }
  if (t.id === 'out') { await signOutUser(); return; }
  if (t.id === 'copylink') { const v = t.dataset.link || ''; try { await navigator.clipboard.writeText(v); } catch (err) {} t.textContent = '✓ نُسخ'; return; }
  if (t.id === 'copymails') {
    const v = t.dataset.mails || '';
    try { await navigator.clipboard.writeText(v); } catch (err) { const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) {} ta.remove(); }
    t.textContent = '✓ نُسخت ' + v.split(',').length + ' إيميلات. الصقها في خانة المشاركة في Google Drive'; return;
  }
  if (t.id === 'login') { try { await signIn(); } catch (err) { if (!(err && err.code === 'auth/popup-closed-by-user')) gate('<h1>تعذّر الدخول</h1><p class="err">' + esc(err.message || err) + '</p>'); } return; }
  if (t.id === 'add') {
    const v = ($('#newmail').value || '').trim().toLowerCase();
    if (!EMAIL.test(v)) { note = 'البريد غير صحيح.'; await refresh(); return; }
    try { await addAllowed(v); note = '✓ أُضيف ' + v; } catch (err) { note = err.message || String(err); }
    await refresh(); return;
  }
  if (t.dataset && t.dataset.restore) {
    const id = t.dataset.restore; let prev = null, cur = null;
    try { prev = await loadManifest(id + '_prev'); cur = await loadManifest(id); } catch (e) {}
    if (!prev || !prev.chapters) { note = 'لا توجد نسخة احتياطية لهذه المادة (تُحفظ ابتداءً من هذه النسخة من صفحة الإدارة).'; await refresh(); return; }
    // نجمع: كل دروس النسخة السابقة + أي درس جديد في الحالية ليس فيها
    const chs = prev.chapters.slice();
    ((cur && cur.chapters) || []).forEach((c) => { const i = chs.findIndex((x) => x.id === c.id); if (i >= 0) chs[i] = c; else chs.push(c); });
    if (!window.confirm('سيصبح في المادة ' + chs.length + ' دروس:\n' + chs.map((c) => '• ' + (c.en || c.id)).join('\n') + '\n\nمتابعة؟')) return;
    try { const m = Object.assign({}, prev, cur || {}, { chapters: chs }); if (cur && cur.chapters) await uploadManifest(cur, id + '_prev'); await uploadManifest(m, id); note = '✓ استُرجعت الدروس: ' + chs.length + ' دروس الآن.'; } catch (err) { note = err.message || String(err); }
    TOT = null; MSALL = null; await refresh(); return;
  }
  if (t.id === 'upload') {
    if (busy) return;
    const files = Array.from(($('#file').files) || []);
    const msg = $('#msg');
    if (!files.length) { msg.className = 'err'; msg.textContent = 'اختر الملفات أولاً.'; return; }
    busy = true; t.disabled = true; msg.className = ''; msg.textContent = 'جارٍ قراءة الملفات… لا تغلق الصفحة.';
    try {
      const r = await upload(files);
      msg.className = 'okmsg'; msg.textContent = r.bank ? '✓ اكتمل (' + r.sub + '): بنك الامتحانات · ' + r.n + ' موضوع (جديد ' + r.added + '، محدَّث ' + r.upd + '). ✓ تم التحقق من الخادم.' : r.patch ? (r.fix ? '✓ اكتمل: صُحِّح ' + r.ch + ' دروس (' + r.total + ' ملفات: صور الأسئلة ونصها). ✓ تم التحقق من الخادم.' : '✓ اكتمل: أضيفت بطاقات المراجعة إلى ' + r.ch + ' شابيطرات (' + r.total + ' ملفات).') : '✓ اكتمل' + (r.sub ? ' (' + r.sub + ')' : '') + ': ' + r.ch + ' شابيطرات، ' + r.total + ' صورة (رُفع ' + r.sent + '، موجود مسبقاً ' + r.skipped + '). ✓ تم التحقق من الخادم: النص المصحّح منشور (نسخة ' + r.build + ').';
      if (edMounted) mountEditor($('#ed'));
      note = msg.textContent; busy = false; try { await refresh(); } catch (e2) {} return;
    } catch (err) { msg.className = 'err'; msg.textContent = why(err); }
    busy = false; t.disabled = false; return;
  }
  const ra = t.closest('[data-a="resetall"]');
  if (ra) {
    if (armed !== ra) { armed = ra; ra.textContent = 'تأكيد؟ سيُعاد تسجيل جهاز كل طالب عند دخوله'; clearTimeout(armTimer); armTimer = setTimeout(() => { ra.textContent = ra.dataset.label; armed = null; }, 5000); return; }
    armed = null; ra.disabled = true;
    try { const L = await listDevices(); let n = 0; for (const d of L) { await resetDevices(d.email); n++; } note = '✓ أُعيد تعيين أجهزة ' + n + ' حساب'; } catch (err) { note = err.message || String(err); }
    await refresh(); return;
  }
  const rd = t.closest('[data-a="resetdev"]');
  if (rd) {
    if (armed !== rd) { armed = rd; rd.textContent = 'تأكيد؟'; clearTimeout(armTimer); armTimer = setTimeout(() => { rd.textContent = rd.dataset.label; armed = null; }, 4000); return; }
    armed = null;
    try { await resetDevices(rd.dataset.email); note = '✓ أُعيد تعيين أجهزة ' + rd.dataset.email; } catch (err) { note = err.message || String(err); }
    await refresh(); return;
  }
  const b = t.closest('[data-a]');
  if (b) {
    const row = b.closest('li'), email = row.dataset.email, a = b.dataset.a;
    try {
      if (a === 'approve') { await approve(email, row.dataset.name); note = '✓ قُبل ' + email; await refresh(); return; }
      if (armed !== b) {
        armed = b; b.textContent = 'تأكيد؟';
        clearTimeout(armTimer); armTimer = setTimeout(() => { b.textContent = b.dataset.label; armed = null; }, 4000);
        return;
      }
      armed = null; clearTimeout(armTimer);
      if (a === 'reject') await reject(email); else await removeAllowed(email);
      note = '✓ تم'; await refresh();
    } catch (err) { note = err.message || String(err); await refresh(); }
  }
});

window.addEventListener('beforeunload', (e) => { if (busy) { e.preventDefault(); e.returnValue = ''; } });
{ const sb = $('#admsub'); if (sb) sb.textContent = 'لوحة الإدارة · ' + YEAR_AR; }
watchUser(render);
