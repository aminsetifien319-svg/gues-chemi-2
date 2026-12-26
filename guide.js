// الجولة التعريفية الإجبارية: تأخذ الطالب في كل أجزاء الموقع، خطوة بخطوة، على الشاشات الحقيقية.
// لا يوجد زر تخطٍّ: «التالي» و«السابق» فقط. تُحفظ نهايتها في تقدّم الطالب (تتبعه على كل أجهزته).
export const TOUR_V = 1;
const KS = 'gueschemi.tourStep';

// G: واجهة صغيرة يعطيها app.js (الفهرس، فتح القائمة…)
export function buildSteps(G) {
  const M = G.M(), ch = G.firstCh(), q1 = G.firstQuiz(), pg = G.firstPage(), pdf = G.pdfHref(), bank = G.hasBank(), sum = G.hasSummary(), tp = G.hasTp(), subj = G.nSubj(), yr = G.otherYear(), stats = M.overview && M.overview.length;
  const S = []; let sc = '';
  const sec = (n) => { sc = n; };
  const add = (o) => { if (o) { o.sec = sc; S.push(o); } };
  // ---------- البداية ----------
  sec('البداية');
  add({ go: '#/', t: 'مرحباً بك في Gues Chemi 👋', b: 'هذه جولة تعرّفك على <b>كل</b> ما في الموقع، على الشاشات الحقيقية. تستغرق بضع دقائق، ولا يمكن تخطّيها لأنها تختصر عليك أسابيع من الحيرة.<br>اقرأ كل خطوة ثم اضغط <b>«التالي»</b>. يمكنك الرجوع بـ <b>«السابق»</b>، وتجد الدليل كاملاً لاحقاً في القائمة: <b>❓ دليل الموقع</b>.' });
  // ---------- الشريط العلوي ----------
  sec('الشريط العلوي');
  add({ go: '#/', sel: '#menuBtn', t: 'زر القائمة ☰', b: 'يفتح القائمة الجانبية التي فيها كل شيء: الشابيطرات، أدوات المراجعة، والمواد. على الحاسوب تكون القائمة ظاهرة دائماً على الجانب.' });
  add({ go: '#/', sel: '#searchBtn', t: 'البحث ⌕', b: 'ابحث عن أي كلمة في كل الدروس والأسئلة (بالفرنسية أو الإنجليزية أو العربية). على الحاسوب اضغط الزر <b class="lat">/</b> للبحث بسرعة.' });
  add({ go: '#/', sel: '[data-theme-toggle]', t: 'الوضع الليلي / النهاري', b: 'يغيّر ألوان الموقع: داكن للمذاكرة ليلاً حتى لا تتعب عيناك، وفاتح للنهار.' });
  add({ go: '#/', sel: '[data-act="dlall"]', t: 'تحميل الدروس للدراسة دون إنترنت ⬇', b: 'يحمّل كل دروس المادة على جهازك مرة واحدة، فتستطيع قراءتها لاحقاً حتى دون إنترنت (في الحافلة، في الإقامة…). يظهر عليه ✓ عندما يكتمل التحميل.' });
  add({ go: '#/', sel: '[data-act="logout"]', t: 'الخروج', b: 'للخروج من حسابك. حسابك مرتبط بجيمايلك: تقدّمك وملاحظاتك محفوظة على الخادم، فتجدها كما هي عندما تدخل من أي جهاز.' });
  // ---------- الرئيسية ----------
  sec('الصفحة الرئيسية');
  add(subj > 1 ? { go: '#/', sel: '.subjtabs.hero', t: 'المواد 📚', b: 'كل مادة لها لسان هنا. اضغط على المادة التي تريد دراستها، فيتغيّر كل الموقع (الدروس، الأسئلة، الإحصائيات) إلى تلك المادة.' } : null);
  add({ go: '#/', sel: '.hsearch', t: 'البحث من الصفحة الرئيسية', b: 'نفس البحث: اكتب كلمة واضغط «بحث» لتجد كل الصفحات والأسئلة التي ذُكرت فيها.' });
  add({ go: '#/', sel: '.hero .acts .btn.pri', t: 'تابع من حيث توقفت ←', b: 'في أول مرة يأخذك إلى الشابيطر الأول. بعد ذلك يتذكّر الموقع آخر صفحة أو سؤال كنت فيه، فيرجعك إليه مباشرة.' });
  add({ go: '#/', pre: () => { const b = document.querySelector('[data-hp="cours"]'); if (b && !document.querySelector('.overall')) b.click(); }, sel: '.overall', t: 'تقدّمك العام', b: 'ثلاثة أشرطة: نسبة الدروس التي قرأتها، نسبة الكيسيام التي حللتها، ونسبة إجاباتك الصحيحة. تمتلئ وحدها كلما درست.' });
  add({ go: '#/', sel: '.minebn', t: '📌 مراجعتي', b: 'كل ما ظلّلته وكتبته وعلّمته بنجمة وغطّيته بشريط المراجعة داخل الدروس (PDF) تجده مجموعاً في مكان واحد. سنراه بالتفصيل بعد قليل.' });
  add({ go: '#/', sel: '.tools', t: 'أدوات المراجعة', b: 'اختصارات لكل أدوات المراجعة: المصحف، مراجعة اليوم، الامتحان التجريبي' + (bank ? '، بنك الامتحانات' : '') + '، أخطائي، المفضلة، وبطاقات المراجعة. سنمرّ عليها واحدة واحدة.' });
  add(stats ? { go: '#/', sel: '.ovban:not(.sumban)', t: '📊 الإحصائيات', b: 'كم سؤالاً جاء من كل درس في كل سنة، ووزن كل درس في الامتحان، والمواضيع التي تتكرر. تعرف منها أين تركّز وقتك.' } : null);
  add(sum ? { go: '#/', sel: '.sumban', t: '📘 الملخص الشامل', b: 'ملخص المادة كلها في ملف واحد، تقرؤه وتكتب عليه ملاحظاتك مثل أي درس PDF.' } : null);
  add(tp ? { go: '#/', sel: '[data-hp="cours"]', t: 'الدروس والأعمال التطبيقية', b: 'في هذه المادة قسمان: <b>📖 الدروس</b> و<b>🧪 الأعمال التطبيقية (TP)</b>. اضغط على أحدهما لتظهر لك شابيطراته.' } : null);
  add({ go: '#/', pre: () => { const b = document.querySelector('[data-hp="cours"]'); if (b && !document.querySelector('.cgrid')) b.click(); }, sel: '.cgrid', t: 'الشابيطرات', b: 'كل شابيطر في بطاقة، والدائرة عليها تبيّن كم أنهيت منه. اضغط على بطاقة لتفتح الشابيطر.' });
  // ---------- القائمة الجانبية ----------
  sec('القائمة الجانبية');
  add({ go: '#/', side: 1, sel: '#side a[href="#/quran"]', t: 'القائمة الجانبية', b: 'هذه هي القائمة. في أعلاها <b>☪ المصحف</b> ثم <b>الرئيسية</b> و<b>البحث</b>.' });
  add({ go: '#/', side: 1, sel: '#side a[href="#/progress"]', t: '↗ تقدّمي', b: 'صفحة فيها تقدّمك في كل شابيطر بالتفصيل، ونتائج امتحاناتك التجريبية.' });
  add(yr ? { go: '#/', side: 1, sel: '#side a.yr', t: 'الانتقال بين السنتين', b: 'إن كان حسابك مسجّلاً في السنتين، تنتقل من هنا إلى محتوى السنة الأخرى.' } : null);
  add({ go: '#/', side: 1, sel: '#side .sh', t: 'أدوات المراجعة في القائمة', b: 'نفس أدوات الصفحة الرئيسية. الرقم الصغير بجانب كل أداة يقول لك كم عنصراً ينتظرك فيها (أسئلة حان موعدها، أخطاء، بطاقات…).' });
  add({ go: '#/', side: 1, sel: '#side .sch', t: 'الشابيطرات في القائمة', b: 'كل شابيطر هنا، والدائرة تبيّن تقدّمك فيه. عندما تكون داخل شابيطر تنفتح تحته أقسامه: الأجزاء، المراجعة ★، وكيسيام الامتحانات والكيسيام المقترح ✎ مع عدد ما حللته.' });
  add({ go: '#/', side: 1, sel: '#side a[href="#/guide"]', t: '❓ دليل الموقع', b: 'هنا تجد هذا الشرح كاملاً مكتوباً في أي وقت، وتستطيع إعادة الجولة منه.' });
  // ---------- الشابيطر ----------
  sec('صفحة الشابيطر');
  add({ go: '#/c/' + ch.id, sel: '.phead, .chead, h1', t: 'صفحة الشابيطر', b: 'هنا كل ما يخص الشابيطر: عنوانه، أهميته في الامتحان، وأقسامه.' });
  add({ go: '#/c/' + ch.id, sel: 'a.btn.pri[href^="#/c/' + ch.id + '/p/"]', t: 'ابدأ الدرس', b: 'يفتح الدرس من صفحته الأولى. الدرس مكتوب نصاً (تستطيع تكبيره ونسخه والبحث فيه) ومعه الصفحة الأصلية.' });
  add(pdf ? { go: '#/c/' + ch.id, sel: 'a[href="' + pdf + '"]', t: '📄 الدرس كاملاً PDF', b: 'الدرس كاملاً في قارئ PDF خاص، تكتب عليه بالقلم وتظلّل وتضع شريط المراجعة… ونحفظ لك كل ما تكتبه.' } : null);
  add({ go: '#/c/' + ch.id, sel: '[data-act="dl"]', t: '⬇ تحميل الشابيطر', b: 'يحمّل هذا الشابيطر وحده للدراسة دون إنترنت.' });
  add({ go: '#/c/' + ch.id, sel: '.qtile', t: 'الكيسيام ✎', b: '<b>كيسيام الامتحانات الرسمية (EXAM)</b>: أسئلة الامتحانات السابقة الخاصة بهذا الشابيطر، محلولة ومشروحة، مع سنوات ظهورها.<br><b>الكيسيام المقترح (NEW)</b>: أسئلة جديدة بنفس أسلوب الامتحان لتتدرّب أكثر.' });
  add({ go: '#/c/' + ch.id, sel: '.tile:not(.pdft)', t: 'المراجعة ★', b: 'في آخر كل شابيطر: <b>الملخص</b> و<b>الخريطة الذهنية</b>. اقرأهما قبل الامتحان لتراجع الشابيطر في دقائق.' });
  // ---------- فيديوهات الدروس ----------
  sec('فيديوهات الدروس');
  const vc = G.vidCh();
  if (vc) {
    add({ go: vc, sel: '#vdock .vid', t: 'فيديو الشابيطر 🎬', b: 'فيديوهات شرح الدرس تظهر في أعلى صفحة الشابيطر وفي كل صفحات دروسه. اضغط ▶ للتشغيل. <b>المشغّل يبقى يعمل وأنت تنتقل بين صفحات الدرس</b>، فتسمع الشرح وتقرأ في نفس الوقت.' });
    add({ go: vc, sel: '#vdock .plbar', t: 'أجزاء الفيديو', b: 'إن كان الشرح في عدة أجزاء: ⏮ ⏭ للجزء السابق والتالي، والقائمة ☰ لاختيار أي جزء. عند نهاية جزء يبدأ التالي وحده. اسم الجزء ورقمه مكتوبان على الشريط.' });
    add({ go: vc, sel: '#vdock [data-vrate]', t: 'سرعة التشغيل', b: 'من 0.5× (أبطأ لتفهم جيداً) إلى 2× (أسرع للمراجعة).' });
    add({ go: vc, sel: '#vdock [data-vcc]', t: 'الترجمة CC', b: 'تشغيل أو إيقاف الترجمة (Sous-titres) إن كانت متوفرة للفيديو.' });
    add({ go: vc, sel: '#vdock [data-vfs]', t: 'ملء الشاشة ⛶', b: 'يكبّر الفيديو على كامل الشاشة. أدِر الهاتف أفقياً لمشاهدة أوضح.' });
    add({ go: vc, sel: '#vdock [data-vmini]', t: 'تصغير المشغّل', b: 'يصغّر الفيديو في زاوية الشاشة ليبقى يعمل وأنت تقرأ الدرس تحته. اضغطه مرة أخرى لتكبيره.' });
  } else {
    add({ go: '#/', t: 'فيديو الشابيطر 🎬', b: 'عندما تُضاف فيديوهات شرح لدرس، تظهر في أعلى صفحة الشابيطر وفي كل صفحات دروسه. المشغّل يبقى يعمل وأنت تنتقل بين الصفحات، وفيه: الأجزاء ⏮ ⏭ وقائمة الأجزاء ☰، سرعة التشغيل من 0.5× إلى 2×، الترجمة CC، ملء الشاشة ⛶، وزر التصغير لتشاهد وتقرأ معاً.' });
  }
  add({ go: vc || '#/', t: 'فيديو داخل صفحة الدرس', b: 'بعض صفحات الدروس فيها فيديو خاص بها تحت نص الصفحة. إن لم يظهر الفيديو، افتح الموقع في <b>Chrome</b> بنفس حساب Gmail المسجّل، أو اضغط «افتح في Google Drive».' });
  // ---------- صفحة الدرس ----------
  sec('قراءة الدرس');
  add({ go: pg, sel: '[data-mode="text"]', t: 'الدرس مكتوباً / الصفحة الأصلية', b: '<b>«الدرس مكتوباً»</b>: النص قابل للتكبير والنسخ والبحث. <b>«الصفحة الأصلية»</b>: صورة الصفحة كما صُمّمت (تكبّرها باللمس).' });
  add({ go: pg, sel: '[data-lang="both"]', t: 'لغة الدرس', b: 'اختر: <b>الاثنان</b> (الإنجليزية وتحتها الشرح بالعربية)، أو <b>English</b> وحدها، أو <b>العربية</b> وحدها. يتذكّر الموقع اختيارك.' });
  add({ go: pg, sel: '.star[data-fav]', t: '☆ المفضلة', b: 'احفظ هذه الصفحة في المفضلة لترجع إليها بسرعة. النجمة موجودة أيضاً على كل سؤال.' });
  add({ go: pg, sel: '[data-act="report"]', t: '⚑ وجدت خطأ؟', b: 'إن رأيت خطأً في صفحة أو سؤال، اضغط هنا واكتب ما رأيت. يصل مباشرة إلى المسؤول ليصحّحه.' });
  add({ go: pg, sel: '.pn.next', t: 'التالي والسابق', b: 'تنقّل بين صفحات الدرس. كل صفحة تفتحها تُحسب «مقروءة» ويزيد تقدّمك تلقائياً.' });
  // ---------- الكيسيام ----------
  sec('حلّ الكيسيام');
  add({ go: q1, sel: '.qchips', t: 'أرقام الأسئلة وألوانها', b: 'كل رقم سؤال، واضغط على أي رقم للانتقال إليه:<br>⬜ <b>أبيض</b>: لم تحلّه بعد.<br>🟩 <b style="color:#16a34a">أخضر</b>: اخترت كل الإجابات الصحيحة.<br>🟧 <b style="color:#d97706">أصفر برتقالي</b>: صحيحة جزئياً، اخترت إجابات صحيحة لكن نقصتك واحدة أو أكثر.<br>🟥 <b style="color:#dc2626">أحمر</b>: اخترت اقتراحاً خاطئاً.<br>والإطار الملوّن حول الرقم هو السؤال المفتوح أمامك.' });
  add({ go: q1, sel: '.qtop', t: 'معلومات السؤال', b: 'رقم السؤال، والسنوات التي ظهر فيها في الامتحان (مثلاً <span class="lat">21/22 · 18/19 ×2</span> يعني ظهر مرتين في 18/19)، والنجمة لحفظه في المفضلة.' });
  add({ go: q1, sel: '.qlang, [data-qlang="both"]', t: 'لغة السؤال', b: 'السؤال بالإنجليزية وترجمته بالعربية، أو لغة واحدة فقط.' });
  add({ go: q1, sel: '.orow', t: 'اختر إجابتك', b: 'اضغط على الاقتراح لاختياره، واضغط مرة أخرى لإلغائه. <b>قد تكون أكثر من إجابة صحيحة</b>، كما في الامتحان الحقيقي.' });
  add({ go: q1, sel: '[data-q="check"]', t: 'تحقّق من الإجابة', b: 'بعد الاختيار اضغط هنا: يظهر الصحيح والخطأ، ثم <b>الشرح</b> مفصّلاً لكل اقتراح بالإنجليزية والعربية. الأسئلة التي ليس لها تصحيح رسمي مكتوب عليها «اعتمد على الدرس».' });
  add({ go: q1, sel: '[data-act="aiq"]', t: '✨ اشرح مع Gemini', b: 'إن لم تفهم السؤال أو الشرح، اضغط هنا: مساعد ذكي يشرح لك السؤال اعتماداً على نص الدرس نفسه، وتستطيع أن تسأله ما شئت.' });
  add({ go: q1, sel: '.aifab', t: 'المساعد ✨ في كل الصفحات', b: 'هذا الزر البنفسجي العائم موجود في كل الموقع: اسأله عن أي شيء في الدرس الذي أمامك.' });
  add({ go: q1, sel: '[data-nav="next"]', t: 'السؤال التالي', b: 'أي سؤال تخطئ فيه يذهب وحده إلى <b>«أخطائي»</b> وإلى <b>«مراجعة اليوم»</b> ليرجع إليك لاحقاً حتى تتقنه.' });
  // ---------- قارئ PDF ----------
  sec('قارئ PDF والملاحظات');
  add(pdf ? { go: pdf, pre: () => { try { localStorage.setItem('gueschemi.pvtour', '1'); localStorage.setItem('gueschemi.pvhint', '1'); } catch (e) {} }, sel: '[data-tool="pen"]', t: 'قارئ PDF: القلم ✏️', b: 'اكتب وارسم على الدرس بإصبعك أو بالقلم. اضغطه مرة ثانية لاختيار النوع واللون والسُمك.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="hl"]', t: 'قلم التظليل 🖍', b: 'ظلّل الجمل المهمة. كل ما تظلّله يظهر لاحقاً في «📌 مراجعتي». يمكنك حفظ ألوانك الخاصة.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="text"]', t: 'الكتابة بلوحة المفاتيح', b: 'اضغط في أي مكان من الصفحة واكتب ملاحظة نصية.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="er"]', t: 'الممحاة', b: 'تمسح ما كتبته أو ظلّلته. <b>تراجع</b> و<b>إعادة</b> بجانبها لإلغاء آخر خطوة.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="lasso"]', t: 'التحديد', b: 'حدّد ما كتبته لتحريكه أو تكبيره أو حذفه.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="sel"]', t: 'تحديد نص من الدرس', b: 'حدّد جملة من الدرس لتنسخها، أو تبحث عنها في Google، أو تسأل عنها Gemini.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="tape"]', t: '🩹 شريط المراجعة', b: 'غطِّ جواباً أو تعريفاً بالشريط، ثم اضغط عليه لتكشفه: تختبر نفسك على الدرس نفسه. الأشرطة تُجمع في «📌 مراجعتي».' } : null);
  add(pdf ? { go: pdf, sel: '[data-act="ins"]', t: 'إدراج', b: 'أضف صفحة فارغة أو صورة أو شكلاً داخل الدرس.' } : null);
  add(pdf ? { go: pdf, sel: '[data-act="ruler"]', t: 'المسطرة', b: 'لرسم خطوط مستقيمة وتسطير الجمل بدقة.' } : null);
  add(pdf ? { go: pdf, sel: '[data-act="pages"]', t: 'كل الصفحات', b: 'يعرض كل صفحات الدرس مصغّرة لتقفز إلى أي صفحة.' } : null);
  add(pdf ? { go: pdf, sel: '[data-act="find"]', t: 'البحث في ملاحظاتي', b: 'ابحث في كل ما كتبته على الدرس.' } : null);
  add(pdf ? { go: pdf, sel: '[data-tool="laser"]', t: 'مؤشر الليزر', b: 'نقطة مضيئة تختفي وحدها، مفيدة عندما تشرح لزميلك.' } : null);
  add(pdf ? { go: pdf, sel: '.pvnew', t: 'علامة جديدة ＋ / إخفاء 👁 / طباعة / ملء الشاشة', b: '<b>＋</b> يضيف علامة ⭐ على الصفحة (تجدها في «مراجعتي»). <b>👁</b> يخفي ملاحظاتك مؤقتاً لترى الدرس نظيفاً. <b>طباعة</b> لطباعة الدرس مع ملاحظاتك، و<b>ملء الشاشة</b> للقراءة المريحة.' } : null);
  add(pdf ? { go: pdf, sel: '[data-act="help"]', t: 'المساعدة ؟', b: 'فيه شرح أدوات القارئ، وإعادة جولته، والإبلاغ عن خطأ في الصفحة. كل ما تكتبه يُحفظ وحده ويتبعك على كل أجهزتك.' } : null);
  // ---------- أدوات المراجعة ----------
  sec('أدوات المراجعة');
  add({ go: '#/today', sel: '#view .wrap', t: '↻ مراجعة اليوم', b: 'كل سؤال أخطأت فيه يرجع إليك هنا بعد <b>1 ثم 2 ثم 4 ثم 8 ثم 16 يوماً</b> (التكرار المتباعد). إن أجبت صحيحاً يبتعد موعده، وإن أخطأت يرجع غداً. <b>افتحها كل يوم</b> ولو لعشر دقائق.' });
  add({ go: '#/mistakes', sel: '#view .wrap', t: '✗ أخطائي', b: 'كل الأسئلة التي أخطأت فيها، مرتّبة حسب الشابيطر. أعد حلّها حتى تختفي من هنا.' });
  add({ go: '#/fav', sel: '#view .wrap', t: '★ المفضلة', b: 'كل الصفحات والأسئلة التي حفظتها بالنجمة، لتراجعها بسرعة قبل الامتحان.' });
  add({ go: '#/cards', sel: '#view .wrap', t: '❐ بطاقات المراجعة', b: 'التعاريف والقوانين والأرقام المهمة في بطاقات: ترى الوجه، تتذكّر، ثم تقلب البطاقة. قل للموقع هل تذكّرتها أم لا، فيعيد عليك الصعبة أكثر من السهلة.' });
  add({ go: '#/mine', sel: '.minetabs', t: '📌 مراجعتي', b: '<b>⭐ العلامات</b>: الصفحات التي علّمتها. <b>🖍 ما ظلّلته</b>: كل الجمل المظلّلة. <b>🩹 بطاقات الشريط</b>: كل ما غطّيته بشريط المراجعة لتختبر نفسك. <b>📝 ملاحظاتي</b>: كل ما كتبته. اضغط على أي عنصر ليفتح الدرس في مكانه.' });
  sec('الامتحانات');
  add({ go: '#/exam', sel: '#view .wrap', t: '⏱ امتحان تجريبي', b: 'تختار عدد الأسئلة (من 20 إلى 100)، مصدرها (رسمي، مقترح، أو الاثنان)، الشابيطرات، والوقت (للامتحان كله أو لكل سؤال). الأسئلة عشوائية في كل مرة، و<b>التصحيح لا يظهر إلا بعد التسليم</b>، مثل الامتحان الحقيقي. العلامة على 20 <b>بالتصحيح الجزئي الرسمي (Partiel)</b>: أي اقتراح خاطئ يجعل السؤال 0، وإن لم تخطئ تأخذ جزءاً من النقطة. نتائجك السابقة تُحفظ أسفل الصفحة.' });
  add(bank ? { go: '#/bank', sel: '#view .wrap', t: '🗂 بنك الامتحانات', b: 'مواضيع الامتحانات <b>الرسمية</b> كاملة كما جاءت، كل موضوع بوقته الرسمي. تقرأ الورقة كما كانت، وتضع إجاباتك على <b>ورقة إجابة حقيقية</b> بعلامة ✱. يمكنك التعليم بقلم الرصاص في الورقة أولاً (مسودة). الوقت يُحتسب، وعند انتهائه يُسلَّم الموضوع وحده.' } : null);
  add(bank ? { go: '#/bank', sel: '#view .wrap', t: 'التنقيط في بنك الامتحانات', b: 'التنقيط بالنظام الرسمي <b>Partiel</b>: أي اقتراح خاطئ تعلّمه يجعل السؤال 0، وإن لم تخطئ تأخذ جزءاً من النقطة على كل اقتراح صحيح. بعد التسليم ترى علامتك على 20، وورقتك مصحّحة، وشرح كل سؤال.' } : null);
  add(stats ? { go: '#/stats', sel: '#view .wrap', t: '📊 الإحصائيات وخطة المراجعة', b: 'تحليل أسئلة الامتحانات الرسمية: أهمية كل شابيطر، المواضيع المتكررة، وكيف توزّع وقتك. ابدأ دائماً بالشابيطرات الأكثر وزناً.' } : null);
  sec('أدوات مساعدة');
  add({ go: '#/progress', sel: '#view .wrap', t: '↗ تقدّمي', b: 'تقدّمك في كل شابيطر: الصفحات المقروءة، الأسئلة المحلولة، ونسبة الصحيح. كل شيء يُحفظ على حسابك ويتزامن بين هاتفك وحاسوبك.' });
  add({ go: '#/quran', sel: '#view .wrap', t: '☪ المصحف', b: 'القرآن كاملاً بالتفسير وأحكام التجويد. يظهر لك كل يوم تذكير لطيف بقراءة ما تيسّر، تضغط فيه «قرأتُ» أو «لاحقاً».' });
  add({ go: '#/', sel: '.pmp', t: '⏲ مؤقّت الدراسة (Pomodoro)', b: 'هذه الدائرة العائمة مؤقّت دراسة: تدرس مدة (مثلاً 25 دقيقة) ثم تأخذ استراحة. اضغطها لتختار النمط وأصوات التركيز وتكتب مهامك. يمكنك سحبها إلى أي مكان، وتختفي وحدها أثناء الامتحان.' });
  add({ go: '#/', t: 'الأذكار والصلاة على النبي ﷺ', b: 'تظهر بطاقة ذكر صغيرة كل مدة (5 أو 15 أو 30 دقيقة، أو إيقاف). اضغط على الذكر لتعدّ، واختر المدة التي تناسبك من البطاقة نفسها. لا تظهر أثناء الامتحان.' });
  sec('الخاتمة');
  add({ go: '#/', t: 'حسابك ومحتواك محميان 🔒', b: 'الموقع مرتبط بحسابك فقط، والمحتوى محمي وعليه بريدك. <b>لا تشارك حسابك</b>، فالحساب يعمل على عدد محدود من الأجهزة.' });
  add({ go: '#/', t: 'طريقة الدراسة المقترحة 🎯', b: '1) اقرأ الشابيطر مكتوباً، وظلّل واكتب ملاحظاتك في PDF.<br>2) حلّ كيسيام الامتحانات الرسمية ثم المقترح، واقرأ الشرح.<br>3) افتح <b>مراجعة اليوم</b> و<b>بطاقات المراجعة</b> كل يوم.<br>4) قبل الامتحان: الملخص والخريطة الذهنية، ثم <b>امتحان تجريبي</b> و<b>بنك الامتحانات</b> بالوقت.' });
  add({ go: '#/', t: '🎉 أنهيت الجولة', b: 'أصبحت تعرف كل ما في الموقع. إن نسيت شيئاً، تجد هذا الشرح كاملاً في القائمة: <b>❓ دليل الموقع</b>، ومنه تعيد الجولة متى شئت.<br><br>بالتوفيق في دراستك! 🤍' });
  // فهرس الأقسام في خطوة الترحيب
  const secs = []; S.forEach((x) => { if (secs.indexOf(x.sec) < 0) secs.push(x.sec); });
  S.forEach((x) => { x.si = secs.indexOf(x.sec); x.sn = secs.length; const same = S.filter((y) => y.sec === x.sec); x.k = same.indexOf(x) + 1; x.kn = same.length; });
  S[0].b += '<ol class="gtol">' + secs.slice(1).map((n) => '<li>' + n + '</li>').join('') + '</ol>';
  return S;
}

let el = null, steps = [], idx = 0, G = null, onEnd = null, raf = 0;
export function tourActive() { return !!el; }
export function startTour(g, from, done) {
  G = g; onEnd = done; steps = buildSteps(G); idx = Math.max(0, Math.min(steps.length - 1, from || 0));
  if (!el) {
    el = document.createElement('div'); el.className = 'gtour'; el.dir = 'rtl';
    el.innerHTML = '<div class="gtblock"></div><i class="gtspot" hidden></i><div class="gtcard" role="dialog" aria-modal="true"><div class="gtsec"><b class="gts"></b><span class="gtn"></span></div><div class="gtdots"></div><div class="gtbar"><i></i></div><h3 class="gtt"></h3><div class="gtb"></div><div class="gtacts"><button type="button" class="btn" data-g="prev">→ السابق</button><button type="button" class="btn pri" data-g="next">التالي ←</button></div></div>';
    document.body.appendChild(el); document.body.classList.add('gtouring');
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]'); if (!b) { e.preventDefault(); e.stopPropagation(); return; }
      if (b.dataset.g === 'next') go(idx + 1); else go(idx - 1);
    }, true);
    addEventListener('resize', place); addEventListener('keydown', key, true);
  }
  go(idx);
}
function key(e) {
  if (!el) return;
  if (e.key === 'Enter' || e.key === 'ArrowLeft') { e.preventDefault(); go(idx + 1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); go(idx - 1); }
  else if (e.key === 'Escape' || e.key === '/') { e.preventDefault(); e.stopPropagation(); }
}
let cur = null, token = 0;
async function go(i) {
  if (i < 0) return;
  if (i >= steps.length) { finish(); return; }
  idx = i; const my = ++token; const s = steps[i];
  try { localStorage.setItem(KS, String(i)); } catch (e) {}
  const card = el.querySelector('.gtcard'); card.classList.add('wait');
  if (s.pre) s.pre();
  if (s.go && location.hash !== s.go && !(s.go === '#/' && (location.hash === '' || location.hash === '#'))) { location.hash = s.go; await new Promise((r) => setTimeout(r, 120)); if (my !== token) return; }
  if (s.pre && s.go === '#/') s.pre();
  if (s.side) G.openSide(); else G.closeSide();
  cur = null;
  if (s.sel) {
    const t0 = Date.now();
    while (Date.now() - t0 < 4000) {
      if (s.side) G.openSide();
      const c = Array.from(document.querySelectorAll(s.sel)).find((x) => x.offsetParent || x.getClientRects().length);
      if (c) { cur = c; break; }
      await new Promise((r) => setTimeout(r, 150));
      if (my !== token) return;
    }
  } else await new Promise((r) => setTimeout(r, 350));
  if (my !== token) return;
  if (cur) { try { cur.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {} await new Promise((r) => setTimeout(r, 300)); if (my !== token) return; }
  el.querySelector('.gts').textContent = 'القسم ' + (s.si + 1) + ' من ' + s.sn + ' · ' + s.sec;
  el.querySelector('.gtn').textContent = s.k + ' / ' + s.kn;
  el.querySelector('.gtdots').innerHTML = Array.from({ length: s.sn }, (_, j) => '<i class="' + (j < s.si ? 'd' : j === s.si ? 'c' : '') + '"></i>').join('');
  const ccard = el.querySelector('.gtcard'); if (s.k === 1) { ccard.classList.remove('newsec'); void ccard.offsetWidth; ccard.classList.add('newsec'); }
  el.querySelector('.gtbar i').style.width = Math.round(100 * (i + 1) / steps.length) + '%';
  el.querySelector('.gtt').innerHTML = s.t;
  el.querySelector('.gtb').innerHTML = s.b;
  el.querySelector('[data-g="prev"]').disabled = i === 0;
  el.querySelector('[data-g="next"]').textContent = i === steps.length - 1 ? 'ابدأ الدراسة ✓' : 'التالي ←';
  card.classList.remove('wait');
  place();
  cancelAnimationFrame(raf); const loop = () => { if (!el || my !== token) return; if (s.side) G.openSide(); place(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
}
function place() {
  if (!el) return;
  const spot = el.querySelector('.gtspot'), card = el.querySelector('.gtcard'), W = innerWidth, H = innerHeight;
  if (!cur || !cur.isConnected) { spot.hidden = true; card.classList.add('mid'); card.style.left = card.style.top = ''; return; }
  const r = cur.getBoundingClientRect(), p = 6;
  const x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), w = Math.min(W - 8, r.width + 2 * p), h = Math.min(H - 8, r.height + 2 * p);
  spot.hidden = false; spot.style.left = x + 'px'; spot.style.top = y + 'px'; spot.style.width = w + 'px'; spot.style.height = h + 'px';
  card.classList.remove('mid');
  const cw = Math.min(380, W - 24), ch = card.offsetHeight || 220;
  let top = y + h + 12; if (top + ch > H - 8) top = y - ch - 12; if (top < 8) top = Math.max(8, H - ch - 12);
  let left = Math.min(W - cw - 12, Math.max(12, x + w / 2 - cw / 2));
  card.style.width = cw + 'px'; card.style.left = left + 'px'; card.style.top = top + 'px';
}
function finish() {
  cancelAnimationFrame(raf); token++;
  try { localStorage.removeItem(KS); } catch (e) {}
  removeEventListener('resize', place); removeEventListener('keydown', key, true);
  if (el) { el.remove(); el = null; } document.body.classList.remove('gtouring');
  if (G) G.closeSide();
  const f = onEnd; onEnd = null; if (f) f();
}
export function savedStep() { try { return parseInt(localStorage.getItem(KS) || '0', 10) || 0; } catch (e) { return 0; } }

// صفحة «دليل الموقع»: نفس الشرح مكتوباً
export function guideHTML(g) {
  const S = buildSteps(g);
  return '<header class="phead"><h1>❓ دليل الموقع</h1><p>كل ما في Gues Chemi، خطوة بخطوة. يمكنك إعادة الجولة على الشاشات الحقيقية في أي وقت.</p></header>' +
    '<p class="acts"><button type="button" class="btn pri" data-act="tour">▶ أعد الجولة التعريفية</button></p>' +
    S.filter((x) => x.si > 0).reduce((h, x, j, A) => h + (j === 0 || A[j - 1].sec !== x.sec ? (j ? '</ol>' : '') + '<h2 class="h2 gsec"><span class="lat">' + x.si + '</span> ' + x.sec + '</h2><ol class="guide">' : '') + '<li class="card"><h3>' + x.t + '</h3><p>' + x.b + '</p></li>', '') + '</ol>';
}
