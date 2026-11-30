// تذكير يومي بقراءة ما تيسّر من القرآن. بطاقة تظهر مرة واحدة في اليوم حتى يضغط الطالب «قرأتُ».
// نص العبارة مطابق لما يعرضه Quran.com مباشرة (المزمل: 20)، وراجعتُه بعد جلبه من واجهتهم.
const K = 'gueschemi.qrem';
const AYA = 'فَٱقْرَءُوا۟ مَا تَيَسَّرَ مِنَ ٱلْقُرْءَانِ';
const SNOOZE = 3 * 3600 * 1000, FIRST = 20;   // الظهور الأول بعد 20 ثانية من فتح الموقع
const day = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
let S = { done: '', until: 0 };
try { Object.assign(S, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) {}
const keep = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };

let card = null, left = FIRST;
const blocked = () => /^#\/exam/.test(location.hash || '') || !!document.querySelector('.exh') || !!document.querySelector('.dhk') || document.getElementById('view').hidden;
function close() { if (card) { card.remove(); card = null; } }
function show() {
  card = document.createElement('div'); card.className = 'qrm'; card.dir = 'rtl'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'تذكير يومي بقراءة القرآن');
  card.innerHTML = '<div class="qrt">تذكير يومي</div><div class="qra">﴿' + AYA + '﴾</div><div class="qrs">المزمّل: ٢٠ · اقرأ اليوم ما تيسّر لك من القرآن ولو صفحة.</div>' +
    '<div class="qrb"><button type="button" class="qrd" data-d>قرأتُ ✓</button><button type="button" data-l>لاحقًا</button></div>';
  document.body.appendChild(card);
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-d')) {
      S.done = day(); keep();
      card.innerHTML = '<div class="qrt">تقبّل الله منك 🤍</div>'; setTimeout(close, 2200);
    } else { S.until = Date.now() + SNOOZE; keep(); close(); }
  });
}
setInterval(() => {
  if (document.visibilityState !== 'visible' || card) return;
  if (S.done === day() || Date.now() < S.until) return;
  if (left > 0) { left -= 1; return; }
  if (blocked()) return;
  show();
}, 1000);
