// المصحف بالتفسير وأحكام التجويد. يُحمَّل عند الحاجة فقط (import ديناميكي من app.js).
// المصادر: النص العثماني مع تلوين التجويد من Quran.com، التفسير الميسَّر (مجمع الملك فهد)، تفسير السعدي (spa5k/tafsir_api).
const V = new URL(import.meta.url).searchParams.get('v') || 1;
const K = 'gueschemi.quran';
let Q = { tf: '', tj: true, fs: 30, last: null };
try { Object.assign(Q, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) {}
if (!['', 'muy', 'sad'].includes(Q.tf)) Q.tf = '';
Q.fs = Math.min(48, Math.max(20, +Q.fs || 30));
const keep = () => { try { localStorage.setItem(K, JSON.stringify(Q)); } catch (e) {} };

// نفس ترتيب legend في quran-text.json
const RULES = [
  ['مدّ لازم', 'ست حركات: حرف مدّ يليه سكون أصلي لازم.', '#E53935'],
  ['مدّ واجب متصل', 'أربع أو خمس حركات: حرف مدّ يليه همزة في الكلمة نفسها.', '#FF5722'],
  ['مدّ جائز', 'المنفصل (حرف المدّ آخر كلمة والهمزة أول التي بعدها) والعارض للسكون عند الوقف: يجوز فيه التوسّط أو الإطالة.', '#FF8C00'],
  ['مدّ طبيعي', 'حركتان: حرف مدّ لا يليه همز ولا سكون.', '#D9A000'],
  ['قلقلة', 'اضطراب الصوت عند النطق بأحد حروف (ق ط ب ج د) وهو ساكن.', '#12A89A'],
  ['تفخيم', 'نطق الحرف غليظًا مفخّمًا، كحروف الاستعلاء والراء المفخّمة.', '#007EFF'],
  ['إقلاب', 'قلب النون الساكنة أو التنوين ميمًا عند الباء مع غنّة وإخفاء.', '#00897B'],
  ['إدغام بغنّة', 'النون الساكنة أو التنوين قبل حروف (ي ن م و) في كلمتين، مع غنّة.', '#43A047'],
  ['إدغام شفوي', 'الميم الساكنة قبل ميم مثلها.', '#2E7D32'],
  ['إدغام بلا غنّة', 'النون الساكنة أو التنوين قبل (ل ر) بلا غنّة.', '#8E8E8E'],
  ['إدغام متجانسين', 'التقاء حرفين متفقين مخرجًا ومختلفين صفة، الأول ساكن.', '#7E57C2'],
  ['إدغام متقاربين', 'التقاء حرفين متقاربين مخرجًا أو صفة، الأول ساكن.', '#5C6BC0'],
  ['إخفاء', 'نطق النون الساكنة أو التنوين عند خمسة عشر حرفًا بصفة بين الإظهار والإدغام مع غنّة.', '#7CB342'],
  ['إخفاء شفوي', 'الميم الساكنة قبل الباء مع غنّة.', '#9CCC65'],
  ['غنّة', 'صوت يخرج من الخيشوم في النون والميم المشدّدتين (حركتان).', '#00A86B'],
  ['همزة وصل', 'تُنطق عند الابتداء وتسقط عند الوصل.', '#9AA0A6'],
  ['لام شمسية', 'لام التعريف التي لا تُلفظ قبل الحرف الشمسي ويُشدَّد ما بعدها.', '#9AA0A6'],
  ['حرف لا يُنطق', 'مكتوب ولا يُلفظ عند الوصل.', '#9AA0A6'],
];

let pT = null, pM = null, pS = null;
const jget = (f) => fetch(f + '?v=' + V).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const loadText = () => pT || (pT = jget('quran-text.json').catch((e) => { pT = null; throw e; }));
const loadTaf = (k) => k === 'muy' ? (pM || (pM = jget('tafsir-muyassar.json').catch((e) => { pM = null; throw e; }))) : (pS || (pS = jget('tafsir-saadi.json').catch((e) => { pS = null; throw e; })));
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AR = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const norm = (t) => String(t).replace(/[ً-ٰٟـ]/g, '').replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().trim();

function segs(a) {
  return a.map((s) => s.length > 1 ? '<span class="tj" data-r="' + s[1] + '" style="color:' + RULES[s[1]][2] + '">' + esc(s[0]) + '</span>' : esc(s[0])).join('');
}
function plain(a) { return a.map((s) => esc(s[0])).join(''); }

let tipT = 0;
function tip(html) {
  let t = document.getElementById('qtip');
  if (!t) { t = document.createElement('div'); t.id = 'qtip'; t.className = 'qtip'; t.dir = 'rtl'; document.body.appendChild(t); t.addEventListener('click', () => { t.hidden = true; }); }
  t.innerHTML = html; t.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => { t.hidden = true; }, 6000);
}
function hideTip() { const t = document.getElementById('qtip'); if (t) t.hidden = true; }

/* ===== قائمة السور ===== */
async function list(view, h) {
  view.innerHTML = '<div class="wrap narrow">' + h.crumbs([['المصحف']]) + '<header class="phead"><h1>المصحف</h1><p>النص العثماني مع أحكام التجويد المُلوَّنة، وتفسير الميسَّر وتفسير السعدي.</p></header><div class="empty card">جارٍ التحميل…</div></div>';
  let D; try { D = await loadText(); } catch (e) { view.querySelector('.empty').textContent = 'تعذّر تحميل المصحف. تحقّق من الاتصال ثم أعد المحاولة.'; return; }
  if (h.stale()) return;
  const last = Q.last && D.surahs[Q.last.s - 1] ? Q.last : null;
  const tiles = D.surahs.map((s, i) => '<a class="qs" href="#/quran/' + (i + 1) + '" data-q="' + esc(norm(s.n) + ' ' + (i + 1)) + '"><b class="qsn">' + AR(i + 1) + '</b><span><b>' + esc(s.n) + '</b><small>' + (s.t === 'meccan' ? 'مكية' : 'مدنية') + ' · ' + AR(s.a.length) + ' آية</small></span></a>').join('');
  view.innerHTML = '<div class="wrap narrow">' + h.crumbs([['المصحف']]) + '<header class="phead"><h1>المصحف</h1><p>النص العثماني مع أحكام التجويد المُلوَّنة، وتفسير الميسَّر وتفسير السعدي.</p></header>' +
    (last ? '<a class="btn pri qlast" href="#/quran/' + last.s + '/' + last.a + '">أكمل القراءة: سورة ' + esc(D.surahs[last.s - 1].n) + ' · آية ' + AR(last.a) + ' ←</a>' : '') +
    '<input id="qsrch" class="qsrch" type="search" placeholder="ابحث باسم السورة أو رقمها" aria-label="بحث في السور" autocomplete="off">' +
    '<div class="qgrid" id="qgrid">' + tiles + '</div><p class="qsrc">المصادر: النص العثماني والتلوين من Quran.com، التفسير الميسَّر (مجمع الملك فهد لطباعة المصحف الشريف)، تفسير السعدي. الخط: Scheherazade New (SIL OFL).</p></div>';
  const inp = view.querySelector('#qsrch'), g = view.querySelector('#qgrid');
  inp.addEventListener('input', () => {
    const q = norm(inp.value).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    g.querySelectorAll('.qs').forEach((a) => { a.hidden = !!q && a.dataset.q.indexOf(q) < 0; });
  });
}

/* ===== القارئ ===== */
let obs = null, viewCleanup = null;
export function cleanup() { if (obs) { obs.disconnect(); obs = null; } hideTip(); }

async function reader(view, h, s, a0) {
  view.innerHTML = '<div class="wrap narrow">' + h.crumbs([['المصحف', '#/quran'], ['سورة']]) + '<div class="empty card">جارٍ التحميل…</div></div>';
  let D; try { D = await loadText(); } catch (e) { view.querySelector('.empty').textContent = 'تعذّر تحميل المصحف. تحقّق من الاتصال ثم أعد المحاولة.'; return; }
  if (h.stale()) return;
  const S = D.surahs[s - 1]; if (!S) { location.replace('#/quran'); return; }
  const N = S.a.length;
  let TF = null, tfErr = false;
  const draw = async () => {
    if (Q.tf && !TF) { try { TF = await loadTaf(Q.tf); } catch (e) { tfErr = true; } if (h.stale()) return; }
    const T = Q.tf && TF ? TF[s - 1] : null;
    const bsm = s !== 1 && s !== 9 ? '<div class="qbsm">' + (Q.tj ? segs(D.surahs[0].a[0]) : plain(D.surahs[0].a[0])) + '</div>' : '';
    const body = S.a.map((a, i) => {
      const n = i + 1, tx = T ? (T[i] || '') : '';
      return '<section class="qa" id="qa-' + n + '" data-a="' + n + '"><div class="qt">' + (Q.tj ? segs(a) : plain(a)) + ' <span class="qn" aria-label="آية ' + n + '">' + AR(n) + '</span></div>' +
        (Q.tf ? '<div class="qf">' + (tx ? esc(tx) : (tfErr ? 'تعذّر تحميل التفسير.' : '<i>تفسير هذه الآية مذكور مع ما قبلها.</i>')) + '</div>' : '') + '</section>';
    }).join('');
    const prev = s > 1 ? '<a class="btn" href="#/quran/' + (s - 1) + '">→ ' + esc(D.surahs[s - 2].n) + '</a>' : '<span></span>';
    const next = s < 114 ? '<a class="btn" href="#/quran/' + (s + 1) + '">' + esc(D.surahs[s].n) + ' ←</a>' : '<span></span>';
    const chip = (k, t) => '<button type="button" class="qc' + (Q.tf === k ? ' a' : '') + '" data-tf="' + k + '">' + t + '</button>';
    const leg = RULES.map((r) => '<div class="qlg"><i style="background:' + r[2] + '"></i><span><b>' + r[0] + '</b><small>' + r[1] + '</small></span></div>').join('');
    view.innerHTML = '<div class="wrap narrow qrd">' + h.crumbs([['المصحف', '#/quran'], ['سورة ' + S.n]]) +
      '<header class="phead qh"><h1>سورة ' + esc(S.n) + '</h1><p>' + (S.t === 'meccan' ? 'مكية' : 'مدنية') + ' · ' + AR(N) + ' آية</p></header>' +
      '<div class="qbar"><div class="qrow"><span>التفسير</span>' + chip('', 'بدون') + chip('muy', 'الميسَّر') + chip('sad', 'السعدي') + '</div>' +
      '<div class="qrow"><button type="button" class="qc' + (Q.tj ? ' a' : '') + '" data-tj>أحكام التجويد ' + (Q.tj ? '●' : '○') + '</button><button type="button" class="qc" data-fs="-2" aria-label="تصغير الخط">أ−</button><button type="button" class="qc" data-fs="2" aria-label="تكبير الخط">أ+</button><button type="button" class="qc" data-leg>دليل الألوان</button></div>' +
      '<div class="qleg" hidden>' + leg + '<p class="qsrc">اضغط على أي حرف مُلوَّن في الآيات لتعرف حكمه.</p></div></div>' +
      '<div class="qbody" style="--qfs:' + Q.fs + 'px">' + bsm + body + '</div>' +
      '<nav class="qnav">' + prev + next + '</nav><p class="qsrc">المصادر: Quran.com · التفسير الميسَّر (مجمع الملك فهد) · تفسير السعدي.</p></div>';
    wire();
  };
  const wire = () => {
    const root = view.querySelector('.qrd');
    root.addEventListener('click', async (e) => {
      const b = e.target.closest('button'), t = e.target.closest('.tj');
      if (b && b.hasAttribute('data-tf')) { Q.tf = b.dataset.tf; keep(); tfErr = false; const y = window.scrollY; await draw(); window.scrollTo(0, y); return; }
      if (b && b.hasAttribute('data-tj')) { Q.tj = !Q.tj; keep(); const y = window.scrollY; await draw(); window.scrollTo(0, y); return; }
      if (b && b.hasAttribute('data-fs')) { Q.fs = Math.min(48, Math.max(20, Q.fs + (+b.dataset.fs))); keep(); root.querySelector('.qbody').style.setProperty('--qfs', Q.fs + 'px'); return; }
      if (b && b.hasAttribute('data-leg')) { const l = root.querySelector('.qleg'); l.hidden = !l.hidden; return; }
      if (t) { const r = RULES[+t.dataset.r]; tip('<i style="background:' + r[2] + '"></i><span><b>' + r[0] + '</b><small>' + r[1] + '</small></span>'); return; }
      const qt = e.target.closest('.qt'); if (qt && Q.tf) { const f = qt.parentNode.querySelector('.qf'); if (f) f.hidden = !f.hidden; }
    });
    if (obs) obs.disconnect();
    if ('IntersectionObserver' in window) {
      let cur = 0, tm = 0;
      obs = new IntersectionObserver((es) => {
        es.forEach((en) => { if (en.isIntersecting) cur = +en.target.dataset.a; });
        clearTimeout(tm); tm = setTimeout(() => { if (cur) { Q.last = { s, a: cur }; keep(); } }, 800);
      }, { rootMargin: '-15% 0px -70% 0px' });
      root.querySelectorAll('.qa').forEach((x) => obs.observe(x));
    }
    if (a0 > 1) { const el = view.querySelector('#qa-' + a0); if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 50); }
  };
  await draw();
}

export function render(view, r, h) {
  cleanup();
  if (r.s) return reader(view, h, r.s, r.a || 1);
  return list(view, h);
}
