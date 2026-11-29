# راه‌اندازی یکپارچه Google و Cloudflare برای وایرو

## آنچه در کد فعلی وجود دارد
- ثبت‌نام وایرو از Supabase Auth استفاده می‌کند.
- Cloudflare Worker میزبان درگاه Turnstile، پروکسی Supabase و موتور Workers AI است.
- مخزن اصلی همچنان `zahraghaderi8992-max/vyro-social` و شاخه انتشار `main` است.
- هیچ کلید خصوصی یا OAuth secret نباید در مخزن یا متغیرهای `VITE_*` قرار بگیرد.

## Google for Developers
برای فعال‌سازی ورود با Google:
1. در Google Cloud Console یک Project بساز و Google Auth Platform را پیکربندی کن.
2. OAuth consent screen را تکمیل کن و OAuth Client از نوع Web application بساز.
3. آدرس callback نمایش‌داده‌شده در Supabase Dashboard → Authentication → URL Configuration / Providers را به Authorized redirect URIs اضافه کن.
4. در Supabase Dashboard → Authentication → Providers → Google، Client ID و Client Secret را وارد و Provider را فعال کن.
5. در Supabase URL Configuration، آدرس وب وایرو و callbackهای توسعه را در Redirect URLs مجاز ثبت کن.
6. پس از آن می‌توان دکمه OAuth را در UI فعال کرد. چون ثبت‌نام وایرو کد دعوت اجباری دارد، پیش از فعال‌کردن Google signup باید کنترل کد دعوت در مسیر callback/server-side اعمال شود؛ صرفاً افزودن دکمه OAuth می‌تواند شرط دعوت را دور بزند.

## Cloudflare
- Worker موجود: `vyro-ai-engine.vyro-social.workers.dev`
- Secret لازم برای Turnstile: `TURNSTILE_SECRET`
- Secretها را در Worker Settings → Variables and Secrets ثبت کن، نه در کد.
- در Turnstile داشبورد، hostnameهای واقعی وب و action برابر `signup` را مجاز کن.
- برای ثبت‌نام، توکن Turnstile باید در Worker اعتبارسنجی شود؛ سپس Supabase Auth ثبت‌نام را انجام دهد.
- اگر hostname یا callback جدیدی اضافه شد، allowlist و تنظیمات CORS Worker را هم به‌روزرسانی کن.

## سرویس‌های Google دیگر
Firebase، Google AI، YouTube Data API و Cloud Run سرویس‌های جداگانه‌اند و هرکدام پروژه، API فعال، سهمیه و credential مختص خود را می‌خواهند. فقط سرویس‌هایی را فعال کن که در کد واقعاً مصرف می‌شوند؛ قرار دادن کلید در فرانت‌اند امن نیست.
