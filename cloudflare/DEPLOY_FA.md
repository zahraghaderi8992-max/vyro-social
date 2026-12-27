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


## انتشار نسخه جدید موتور SI وایرو از GitHub Actions

فایل `.github/workflows/deploy-vyro-ai-engine.yml` فقط با اجرای دستی از بخش Actions منتشر می‌شود؛ هیچ انتشار خودکاری از شاخه آزمایشی انجام نمی‌دهد.

پیش از اجرا، این دو Secret را در تنظیمات مخزن GitHub ثبت کن:
- `CLOUDFLARE_API_TOKEN`: توکن Cloudflare با دسترسی ویرایش Workers.
- `CLOUDFLARE_ACCOUNT_ID`: شناسه حساب Cloudflare.

سپس از GitHub → Actions → Deploy VYRO SI AI Engine → Run workflow استفاده کن. تنظیمات binding مدل‌های Workers AI در `cloudflare/wrangler.toml` تعریف شده است. Secretهای موجود Worker مانند `TURNSTILE_SECRET` باید در داشبورد Cloudflare باقی بمانند؛ هیچ secretی داخل مخزن یا فایل تنظیمات قرار نده.

این انتشار را فقط پس از ادغام شاخه و بررسی تست‌ها انجام بده. انتشار Worker مستقل از انتشار وب‌اپ و Edge Functionهای Supabase است.


### دسترسی GitHub برای Edit Sorce

برای اینکه Edit Sorce بعد از تأیید مالک بتواند فقط در شاخه جداگانه تغییر ثبت کند و Pull Request پیش‌نویس بسازد، یک Fine-grained Personal Access Token بساز که فقط به مخزن `zahraghaderi8992-max/vyro-social` دسترسی داشته باشد و مجوزهای زیر را داشته باشد:
- Contents: Read and write
- Pull requests: Read and write
- Metadata: Read

این توکن را در Cloudflare Worker با نام Secret زیر ثبت کن:
```bash
wrangler secret put GITHUB_TOKEN
```
مقدار توکن را فقط در ورودی محرمانه وارد کن؛ داخل GitHub، کد، فایل `wrangler.toml` یا چت قرار نده.

Edit Sorce فقط پس از تأیید مالک، branch ایزوله و Draft Pull Request می‌سازد. Merge به `main` و انتشار production خودکار نیست. CI روی Pull Request اجرا می‌شود و مالک باید نتیجه را بررسی کند. تغییرات حساس در auth، پرداخت، مجوزها، migrationها، secretها و workflowها توسط عامل خودکار رد می‌شوند و به بررسی دستی نیاز دارند.
