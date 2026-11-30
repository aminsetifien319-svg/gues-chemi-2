// أذكار جانبية كل مدة (افتراضياً ربع ساعة) على طريقة تطبيقات الأذكار. اختيارية، وتتوقف أثناء الامتحان وقراءة PDF.
const K = 'gueschemi.adhkar';
const LIST = [
  ['رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا', 'من قالها حين يصبح وحين يمسي كان حقًّا على الله أن يرضيه يوم القيامة', 3],
  ['اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا', '', 1],
  ['لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', 'من قالها مائة مرة في اليوم كانت له عدل عشر رقاب، وكُتبت له مائة حسنة، ومُحيت عنه مائة سيئة، وكانت له حرزًا من الشيطان يومه ذلك حتى يمسي', 100],
  ['يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ', '', 3],
  ['اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ', 'سيد الاستغفار: من قالها من النهار موقنًا بها فمات قبل أن يمسي فهو من أهل الجنة، ومن قالها من الليل موقنًا بها فمات قبل أن يصبح فهو من أهل الجنة', 1],
  ['حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ', 'من قالها كفاه الله ما أهمّه من أمر الدنيا والآخرة', 7],
  ['سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'من قالها مائة مرة في اليوم حُطّت خطاياه وإن كانت مثل زبد البحر', 100],
  ['سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', 'كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن', 10],
  ['لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'كنز من كنوز الجنة', 10],
  ['اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', 'من صلّى عليّ حين يصبح عشرًا وحين يمسي عشرًا أدركته شفاعتي يوم القيامة', 10],
  ['بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ', 'لم يضرّه من الله شيء', 3],
  ['اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ', 'من قالها أعتقه الله من النار', 4],
  ['اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ، فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ', 'من قالها حين يصبح فقد أدّى شكر يومه', 1]
];
const EVERY = [0, 5, 15, 30];
let S = { every: 15, i: -1 };
try { Object.assign(S, JSON.parse(localStorage.getItem(K) || '{}')); } catch (e) {}
if (EVERY.indexOf(S.every) < 0) S.every = 15;
const keep = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) {} };

// مدة الظهور بحسب طول النص (عدد الكلمات دون التشكيل)
const dur = (d) => Math.round(Math.min(45, Math.max(8, 5 + (d[0] + ' ' + d[1]).replace(/[\u064B-\u0652\u0670]/g, '').split(/\s+/).length / 2.5)) * 1000);
let card = null, hideT = 0, count = 0, left = S.every * 60;

function busy() {
  const h = location.hash || '';
  return /^#\/exam/.test(h) || !!document.querySelector('.exh, .pv') || document.getElementById('view').hidden;
}
function close() {
  clearTimeout(hideT);
  if (!card) return;
  const c = card; card = null; c.classList.remove('on'); setTimeout(() => c.remove(), 400);
}
function show(force) {
  if (card) close();
  S.i = (S.i + 1 + Math.floor(Math.random() * (LIST.length - 1))) % LIST.length; keep();
  const d = LIST[S.i]; count = 0;
  card = document.createElement('div'); card.className = 'dhk'; card.setAttribute('role', 'status'); card.dir = 'rtl';
  card.innerHTML = '<button type="button" class="dhx" aria-label="إغلاق">✕</button>' +
    '<div class="dht' + (d[0].length > 90 ? ' sm' : '') + '" data-tap>' + d[0] + '</div>' + (d[1] ? '<small class="dhs">' + d[1] + '</small>' : '') +
    '<div class="dhf"><button type="button" class="dhc" data-tap><b class="lat">0</b>/<span class="lat">' + d[2] + '</span></button>' +
    '<span class="dhe">' + EVERY.map((m) => '<button type="button" data-ev="' + m + '"' + (m === S.every ? ' class="a"' : '') + '>' + (m ? m + 'د' : 'إيقاف') + '</button>').join('') + '</span></div>' +
    '<div class="dhn">اللهم اجعله صدقة جارية</div>';
  document.body.appendChild(card);
  requestAnimationFrame(() => card && card.classList.add('on'));
  card.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('.dhx')) { close(); return; }
    const ev = t.closest('[data-ev]');
    if (ev) { S.every = +ev.dataset.ev; left = S.every * 60; keep(); card.querySelectorAll('[data-ev]').forEach((b) => b.classList.toggle('a', b === ev)); clearTimeout(hideT); hideT = setTimeout(close, dur(d)); return; }
    if (t.closest('[data-tap]')) {
      count = Math.min(count + 1, d[2]); card.querySelector('.dhc b').textContent = count;
      try { navigator.vibrate && navigator.vibrate(12); } catch (x) {}
      clearTimeout(hideT);
      if (count >= d[2]) { card.classList.add('done'); hideT = setTimeout(close, 1400); } else hideT = setTimeout(close, dur(d));
    }
  });
  hideT = setTimeout(close, dur(d));
}

function btn() {
  const u = document.getElementById('user'); if (!u || document.getElementById('dhBtn')) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'dhBtn'; b.className = 'theme'; b.title = 'أذكار'; b.setAttribute('aria-label', 'أذكار'); b.textContent = '📿';
  b.addEventListener('click', () => show(true));
  u.parentNode.insertBefore(b, u);
}

setInterval(() => {
  btn();
  if (!S.every || document.visibilityState !== 'visible') return;
  if (--left > 0) return;
  if (busy() || card) { left = 60; return; }
  left = S.every * 60; show(false);
}, 1000);
