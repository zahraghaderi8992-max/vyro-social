# استقرار Worker هوش مصنوعی VYRO

این Worker اکنون شامل هسته تخصصی SI است. فایل تنظیمات ریشه مخزن `wrangler.toml` مسیر Worker و اتصال Cloudflare Workers AI را مشخص می‌کند.

## پیش‌نیاز
- دسترسی به همان حساب Cloudflare که Worker با نام `vyro-ai-engine` در آن قرار دارد.
- فعال بودن Workers AI برای حساب.
- نصب Node.js و دسترسی به ترمینال.

## استقرار
از ریشه مخزن اجرا کن:

```bash
npx wrangler@latest login
npx wrangler@latest deploy --config wrangler.toml
```

در مرحله ورود، همان حساب Cloudflare مالک Worker فعلی را انتخاب کن. نام Worker و binding هوش مصنوعی در فایل تنظیمات تعریف شده‌اند.

## Secret مربوط به Turnstile
Worker برای مسیر تأیید ثبت‌نام از متغیر محرمانه `TURNSTILE_SECRET` استفاده می‌کند. اگر این secret از قبل در تنظیمات Worker وجود دارد، مقدار آن را تغییر نده. اگر برای اولین استقرار هنوز تعریف نشده، مقدار محرمانه را از داشبورد Cloudflare دریافت و با فرمان زیر ثبت کن:

```bash
npx wrangler@latest secret put TURNSTILE_SECRET
```

مقدار secret را در Git، کد برنامه یا پیام‌های چت قرار نده.

## بررسی پس از استقرار
- درخواست GET به دامنه Worker باید وضعیت سرویس را برگرداند و فیلد `intelligence_core` را با مقدار `SI Hybrid Core v0.1` نشان دهد.
- در VYRO، با ورود به حساب، یک محاسبه با قالب `=2+3*4` بفرست؛ پاسخ باید از موتور تخصصی SI برگردد.
- یک پیام عادی بفرست؛ باید از مسیر مدل زبانی Cloudflare Workers AI پاسخ بگیرد.
- اگر درخواست تخصصی پاسخ نداد، وضعیت quota و لاگ Worker را بررسی کن.

این تنظیمات فقط استقرار Worker را آماده می‌کند؛ فایل‌ها تا اجرای فرمان deploy روی Cloudflare فعال نمی‌شوند.
