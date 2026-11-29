// إعدادات مشروع Firebase (gues-chemi-2).
// هذه القيم ليست أسراراً، فهي تظهر لأي زائر. الحماية الحقيقية في ملف firestore.rules.
export const firebaseConfig = {
  apiKey: "AIzaSyA-tm6LYtrWfTljc6hvRC0oDVLlIRSGmRk",
  authDomain: "gues-chemi-2.firebaseapp.com",
  projectId: "gues-chemi-2",
  appId: "1:504616937484:web:6c1d1c4c9b1d96152f2629"
};

// App Check: يجعل Firebase يرفض أي طلب لا يأتي من موقعك (حتى لو نُسخ المفتاح أعلاه).
// الصق هنا «مفتاح الموقع» (site key) من reCAPTCHA v3، واتركه فارغاً لتعطيله.
export const appCheckSiteKey = "6LeJACcuAAAAACzgSAq3zr0BPb9BFNytw5Wyh7rS";
// true = Fraud Defense (reCAPTCHA Enterprise) في App Check، false = reCAPTCHA v3 الكلاسيكي
export const appCheckEnterprise = true;

// الدخول على سفاري (آيفون/آيباد/ماك): الصق هنا «Web client ID» من Firebase ← Authentication ← Sign-in method ← Google ← Web SDK configuration.
// يشبه: 504616937484-xxxxxxxx.apps.googleusercontent.com — اتركه فارغاً ليبقى الدخول القديم.
export const googleClientId = "";
