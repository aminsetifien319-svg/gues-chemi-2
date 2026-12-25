/* أندرويد: من فتح الرابط داخل ماسنجر/فيسبوك/إنستغرام… نفتحه له في Chrome مباشرة (مرة واحدة)، لأن دخول Google لا يعمل داخل هذه التطبيقات */
(function(){try{var u=navigator.userAgent||'';if(!/Android/i.test(u)||!/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|MicroMessenger|TikTok|Snapchat|; wv\)/i.test(u)||sessionStorage.getItem('gc_intent')||/admin\.html/.test(location.pathname))return;sessionStorage.setItem('gc_intent','1');location.href='intent://'+location.host+location.pathname+location.search+'#Intent;scheme=https;package=com.android.chrome;end';}catch(e){}})();
// يمنع عرض الموقع داخل إطار موقع آخر (clickjacking).
if (window.top !== window.self) { try { window.top.location.replace(window.self.location.href); } catch (e) { document.documentElement.style.display = 'none'; } }
// الوضع الليلي: يتبع إعداد الجهاز أول مرة، ثم يتذكّر اختيار الطالب.
(function () {
  var K = 'gueschemi.theme', d = document.documentElement, t = null;
  try { t = localStorage.getItem(K); } catch (e) {}
  if (t !== 'dark' && t !== 'light') t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  d.setAttribute('data-theme', t);
  function meta() { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = '#0a1a33'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) return;
    t = d.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    d.setAttribute('data-theme', t);
    b.setAttribute('aria-label', t === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
    try { localStorage.setItem(K, t); } catch (e2) {}
    meta();
  });
})();
