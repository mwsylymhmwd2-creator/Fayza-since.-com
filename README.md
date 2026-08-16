# V3 — منصة مس فايزة عبدالمعبود

## ما تم تجهيزه
- Backend Node/Express.
- PostgreSQL عبر `DATABASE_URL`.
- كلمات السر محفوظة باستخدام bcrypt.
- جلسات دخول للطلاب والإدارة.
- إدارة الطلاب.
- إدارة الدروس.
- رفع ملفات الدروس إلى Supabase Storage.
- الطالب يرى محتوى صفه فقط.

## المتغيرات المطلوبة
`DATABASE_URL`
`SUPABASE_URL`
`SUPABASE_SERVICE_ROLE_KEY`
`SUPABASE_BUCKET` (اختياري، الافتراضي: lesson-files)
`SESSION_SECRET`
`INITIAL_ADMIN_USERNAME` (اختياري، الافتراضي: fayza_admin)
`INITIAL_ADMIN_PASSWORD` (اختياري، الافتراضي: ChangeMe_12345)

## تشغيل
npm install
npm start

## مهم
1. أنشئ Bucket في Supabase باسم `lesson-files` واجعله Public فقط إذا كنت تريد روابط الملفات العامة؛ الأفضل في النسخة الإنتاجية استخدام Signed URLs وصلاحيات دقيقة.
2. لا تضع Service Role Key داخل الواجهة أو GitHub؛ تكون Server-side Environment Variable فقط.
3. غيّر كلمة مرور الإدارة قبل الاستخدام الحقيقي.
4. استخدم HTTPS.
5. هذه النسخة هي أساس V3، وما زال يلزم إضافة الاختبارات/الدرجات والصلاحيات التفصيلية والنسخ الاحتياطي قبل الإطلاق الكامل.
6. بيانات الطلاب وأولياء الأمور بيانات شخصية؛ استخدم الحد الأدنى اللازم منها وطبق سياسات الخصوصية والحماية المناسبة.
