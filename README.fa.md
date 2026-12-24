[![Memento: نرم‌افزار یادداشت‌برداری که آنچه را فراموش کرده‌اید پیدا می‌کند. memento-note.com](docs/banner.fa.png)](https://memento-note.com)

[English](README.md) · [Français](README.fr.md) · **فارسی**

<div dir="rtl">

# ‏Memento – نرم‌افزار یادداشت‌برداری که آنچه را فراموش کرده‌اید پیدا می‌کند

‏Memento بر اساس معنا جستجو می‌کند و هنگام نوشتن، یادداشت‌های قدیمی شما را به یادتان می‌آورد. آن را روی رایانهٔ
خودتان نصب کنید یا آنلاین در **[memento-note.com](https://memento-note.com)** به کار ببرید. یادداشت، فلش‌کارت و صفحهٔ
وب، با هوش مصنوعی فقط اگر خودتان بخواهید.

‏Memento را یک برنامه‌نویس مستقل ایرانی ساخته است. محیط برنامه و راهنمای آن به فارسی و راست‌به‌چپ هم هست.

<p align="right"><a href="https://demo.memento-note.com"><img src="docs/try-demo.fa.png" alt="امتحان نسخهٔ نمایشی" height="44"></a></p>

یک کلیک، بدون حساب کاربری: چند یادداشت نمونه در فضایی که فقط مال شماست و پس از ۲۴ ساعت پاک می‌شود. زبان را در همان
صفحه انتخاب می‌کنید. هوش مصنوعی در نسخهٔ نمایشی شبیه‌سازی شده است.

![یک دفترچه در Memento، به فارسی](docs/home.fa.png)

<p align="right"><a href="https://ko-fi.com/mementonote"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="یک قهوه مهمانم کنید (Ko-fi)"></a></p>

## ‏Memento چه می‌کند

- **بر اساس معنا جستجو می‌کند.** «بودجهٔ سفر» را جستجو کنید تا یادداشت «هزینه‌های لیسبون» پیدا شود.
- **‏Memory Echo.** هنگام نوشتن، یادداشت‌های قدیمی شما دربارهٔ همان موضوع کنار صفحه نشان داده می‌شوند.
- **از روی یادداشت‌های خودتان پاسخ می‌دهد.** سؤالی بپرسید: پاسخ همراه با یادداشت‌هایی می‌آید که از آن‌ها گرفته شده است.
- **دفترچه‌ها به سلیقهٔ شما.** هر دفترچه نمای خودش را دارد (فهرست، گالری، جدول یا کانبان)، با زیردفترچه، برچسب و یادآور.
- **همهٔ کارها در یک جا.** همهٔ کارهای تیک‌زدنی یادداشت‌هایتان، با تاریخ و اولویت، به شکل فهرست یا تقویم.
- **دفتر روزانه.** هر روز یک یادداشت، با تقویمی برای باز کردن هر روزی که بخواهید.
- **به خاطر سپردن را آسان می‌کند.** فلش‌کارت‌هایی که از یادداشت‌هایتان ساخته می‌شوند، با مرور فاصله‌دار.
- **همراه شما فکر می‌کند.** طوفان فکری روی یک بوم، طراحی، نمودار و اسلاید.
- **منتشر می‌کند.** یک یادداشت یا یک دفترچهٔ کامل به صفحهٔ وب تبدیل می‌شود.
- **هر وقت بخواهید می‌روید.** وارد کردن از Evernote، ‏Notion و Markdown؛ خروجی کامل به Markdown، همراه با پیوست‌ها.
- **به ۱۵ زبان**، از جمله زبان‌های راست‌به‌چپ.

یادداشت‌ها، دفترچه‌ها، وارد کردن، خروجی گرفتن و انتشار بدون هیچ هوش مصنوعی کار می‌کنند. اگر خواستید، OpenAI، ‏Mistral،
‏OpenRouter، ‏DeepSeek یا هر سرویس سازگار با OpenAI را با کلید خودتان اضافه کنید، یا مدل‌ها را با Ollama یا LM Studio روی
دستگاه خودتان اجرا کنید. تا وقتی هر شخص در تنظیمات خودش اجازه نداده باشد، چیزی به سرویس هوش مصنوعی فرستاده
نمی‌شود، با یک استثنا: وقتی سرویسی تنظیم شده باشد، متن هر صفحه را پیش از انتشار بررسی می‌کند.

[راهنمای کاربر](memento-note/content/help/fa/README.md) هر بخش را به فارسی و با تصویر توضیح می‌دهد. همین راهنما در خود
برنامه هم هست، پشت دکمهٔ **؟** در پایین نوار کناری.

## نصب

بدون نصب هیچ چیز: [نسخهٔ نمایشی](https://demo.memento-note.com)، یا یک حساب در [memento-note.com](https://memento-note.com).

روی رایانهٔ خودتان، Memento در Docker اجرا می‌شود: روی لینوکس، ویندوز و WSL. ایمیج‌ها آماده دانلود می‌شوند، برای
پردازنده‌های رایانهٔ معمولی (amd64) و ARM ‏(arm64، مثلاً Raspberry Pi 4 یا 5): حدود ۵۰۰ مگابایت برای Memento، به‌علاوهٔ
PostgreSQL و Redis.

[ویدیوی نصب](https://youtu.be/qNw-sAuf6AA) به انگلیسی و روی یوتیوب است. همهٔ گام‌ها در ادامه نوشته شده‌اند و برای نصب
نیازی به ویدیو نیست.

### لینوکس

به [Docker Engine](https://docs.docker.com/engine/install/) با افزونهٔ Compose و به Git نیاز دارید.

</div>

```bash
git clone https://github.com/serameza/memento.git memento
cd memento
./setup.sh
```

<div dir="rtl">

### ویندوز

به [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) (در حال اجرا) و
[Git](https://git-scm.com/download/win) نیاز دارید. در PowerShell:

</div>

```powershell
git clone https://github.com/serameza/memento.git memento
cd memento
powershell -ExecutionPolicy Bypass -File setup.ps1
```

<div dir="rtl">

### ‏WSL

گام‌های لینوکس را در ترمینال WSL انجام دهید. می‌توانید از Docker Desktop استفاده کنید (توزیع خود را در
_Settings → Resources → WSL integration_ فعال کنید) یا Docker Engine را داخل WSL نصب کنید. مخزن را در پوشهٔ خانگی لینوکس
کلون کنید، نه در ‎`/mnt/c`‎: ساختن ایمیج در آنجا بسیار سریع‌تر است.

### سرورهای خانگی و پنل‌های میزبانی

برای CasaOS، ‏ZimaOS، ‏Cosmos، ‏Coolify، ‏Dokploy، ‏Runtipi، ‏TrueNAS، ‏Unraid، ‏OpenMediaVault و Portainer، فایل‌های آماده
را از [‎`deploy/`‎](deploy/README.md) بردارید (راهنمای آن به انگلیسی است). لازم نیست چیزی را کلون کنید.

### اگر Docker Hub باز نمی‌شود

ایمیج Memento از `ghcr.io` دانلود می‌شود و ایمیج‌های PostgreSQL و Redis از Docker Hub. اگر Docker Hub در شبکهٔ شما خطای
403 می‌دهد، یک آینه (mirror) را در تنظیمات Docker ثبت کنید:
[راهنمای رسمی Docker](https://docs.docker.com/docker-hub/image-library/mirror/) (به انگلیسی). این تنظیم فقط برای
Docker Hub است و روی `ghcr.io` اثری ندارد.

### پس از نصب

نشانی <http://localhost:3000> را باز کنید و حساب خود را بسازید. **نخستین حساب، حساب مدیر است.** هر حساب تازه با
دفترچهٔ «گام‌های نخست» و سه یادداشت کوتاه به زبان همان شخص شروع می‌شود.

مدیر، حساب‌های دیگر را اداره می‌کند:

- در «مدیریت ← کاربران»: افزودن یک شخص، دادن گذرواژهٔ تازه، مدیر کردن او یا حذف یک حساب.
- در «مدیریت ← تنظیمات»: بستن ثبت‌نام، تا فقط مدیر بتواند کسی را اضافه کند.

اسکریپت نصب یک فایل ‎`.env`‎ با کلیدهای تصادفی می‌سازد، ایمیج‌ها را دانلود می‌کند و همه چیز را راه می‌اندازد. برای
استفاده از نشانی یا پورت دیگر، همان بار اول آن را بنویسید:

</div>

```bash
MEMENTO_URL=https://notes.example.com APP_PORT=3000 ./setup.sh
```

```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1 -Url https://notes.example.com -Port 3000
```

<div dir="rtl">

پیش از آنکه Memento را روی اینترنت باز کنید، یک پروکسی معکوس با HTTPS ‏(Caddy، ‏nginx یا Traefik) جلوی آن بگذارید.

### افزودن هوش مصنوعی

همه چیز در «مدیریت ← تنظیمات» است: یک سرویس انتخاب کنید و کلید آن را بچسبانید. برای اینکه همه چیز روی دستگاه
خودتان بماند:

</div>

```bash
docker compose --profile ollama up -d
docker compose exec ollama ollama pull embeddinggemma   # search by meaning
docker compose exec ollama ollama pull qwen3:4b         # answers, titles, labels
```

<div dir="rtl">

سپس در «مدیریت ← تنظیمات»، _Ollama_ را با نشانی `http://ollama:11434` انتخاب کنید. بردارها تا ۱۵۳۶ بُعد پذیرفته
می‌شوند. اگر بعداً مدل embedding را عوض کنید، هر شخص یادداشت‌هایش را دوباره از «تنظیمات ← داده‌ها» نمایه می‌کند.

### به‌روزرسانی

</div>

```bash
git pull
docker compose pull
docker compose up -d
```

<div dir="rtl">

برای اجرای تغییرهای خودتان: `docker compose up -d --build` (حدود ۴ گیگابایت حافظهٔ آزاد، ۱۰ گیگابایت فضای دیسک و ۵ تا
۱۵ دقیقه زمان).

پیش از هر تغییر ساختار پایگاه داده، نسخه‌ای از آن در والیوم `backups` ذخیره می‌شود.

### پشتیبان‌گیری و بازگردانی

این فرمان‌ها در همهٔ سیستم‌ها یکسان‌اند. این یکی پایگاه داده را در `memento.dump` می‌نویسد:

</div>

```bash
docker compose exec postgres pg_dump -U memento -Fc -f /tmp/memento.dump memento
docker compose cp postgres:/tmp/memento.dump memento.dump
```

<div dir="rtl">

فایل‌های بارگذاری‌شده در والیوم `uploads` هستند و کلیدهای شما در ‎`.env`‎. هر دو را کنار پایگاه داده نگه دارید: بدون
`MASTER_ENCRYPTION_KEY`، کلیدهای API، گذرواژهٔ SMTP و توکن‌های سرویس‌های متصل که در Memento ذخیره شده‌اند دیگر خواندنی
نیستند.

برای بازگردانی:

</div>

```bash
docker compose stop app mcp
docker compose cp memento.dump postgres:/tmp/memento.dump
docker compose exec postgres pg_restore -U memento -d memento --clean --if-exists /tmp/memento.dump
docker compose start app mcp
```

<div dir="rtl">

### اگر مشکلی پیش آمد

- ‏`docker compose ps` نشان می‌دهد چه چیزی در حال اجراست و `docker compose logs app --tail 100` نشان می‌دهد برنامه چه می‌گوید.
- پورت 3000 از پیش اشغال است: `APP_PORT` و `NEXTAUTH_URL` را در ‎`.env`‎ عوض کنید و دوباره `docker compose up -d` را اجرا کنید.
- پس از ورود دوباره به صفحهٔ ورود برمی‌گردید: `NEXTAUTH_URL` در ‎`.env`‎ باید دقیقاً همان نشانی‌ای باشد که در مرورگر می‌نویسید.
- ‏`docker compose down` همه چیز را متوقف می‌کند و یادداشت‌ها می‌مانند. **افزودن ‎`-v`‎ آن‌ها را پاک می‌کند.**

## اتصال Claude، ‏Cursor یا یک کلاینت MCP دیگر

‏Memento یک سرور [MCP](https://modelcontextprotocol.io) با ۳۷ ابزار دارد: جستجو، خواندن، نوشتن، مرتب کردن و گذاشتن
یادآور. در «تنظیمات ← ابزارهای هوش مصنوعی (MCP)» یک کلید بسازید، سپس:

</div>

```bash
claude mcp add --transport http memento http://localhost:3000/mcp --header "x-api-key: YOUR_KEY"
```

<div dir="rtl">

هر کلید فقط یادداشت‌های کسی را باز می‌کند که آن را ساخته است.

## پیوندهای مفید

- ‏🌐 [‏Memento آنلاین](https://memento-note.com): همان Memento، که برای شما میزبانی، به‌روزرسانی و پشتیبان‌گیری می‌شود. طرح رایگان یادداشت نامحدود دارد. **طرح Pro ماهی ۹٫۹۰ یورو است** و هوش مصنوعی را هم دارد، بدون نیاز به کلید.
- 👀 [نسخهٔ نمایشی، بدون حساب کاربری](https://demo.memento-note.com)
- 🎬 [ویدیوی نصب](https://youtu.be/qNw-sAuf6AA) (به انگلیسی)
- 📚 [راهنمای کاربر](memento-note/content/help/fa/README.md)
- 💬 [گفتگوها](https://github.com/serameza/memento/discussions)
- 🏷️ [نسخه‌ها](https://github.com/serameza/memento/releases)

## خوب است بدانید

- نمایش زندهٔ نشانگر دیگران در طوفان فکری مشترک به سرور جداگانهٔ `socket-server.ts` نیاز دارد که فایل Compose هنوز آن را اجرا نمی‌کند. بقیهٔ بخش‌ها بدون آن کار می‌کنند.
- بدون سرور SMTP، گذرواژهٔ فراموش‌شده را نمی‌توان با ایمیل بازنشانی کرد. از «مدیریت ← کاربران» گذرواژهٔ تازه‌ای به آن شخص بدهید یا اگر تنها مدیر هستید، روی سرور این فرمان را اجرا کنید: `docker compose exec app node scripts/reset-password.mjs person@example.com`
- گذرواژه‌ها هش می‌شوند. کلیدهای API، گذرواژهٔ SMTP و توکن‌های سرویس‌های متصل در پایگاه داده رمزگذاری می‌شوند و صفحهٔ مدیریت دیگر هرگز آن‌ها را نشان نمی‌دهد. خود یادداشت‌ها رمزگذاری نمی‌شوند: از سرور و نسخه‌های پشتیبان آن محافظت کنید.
- برای اینکه دیگران Memento را بدون حساب امتحان کنند، یک [نسخهٔ نمایشی عمومی](docs/DEMO.md) راه بیندازید (صفحه به انگلیسی).

## مشارکت

گزارش اشکال، ترجمه و کد شما پذیرفته می‌شود: [CONTRIBUTING.md](CONTRIBUTING.md) (به انگلیسی) را ببینید. برای مشکل
امنیتی، [SECURITY.md](SECURITY.md) (به انگلیسی) را ببینید.

ساخته‌شده با Next.js، ‏PostgreSQL همراه با pgvector، ‏Prisma، ‏Tiptap و Excalidraw.

## حمایت از پروژه

اگر Memento به کارتان می‌آید، می‌توانید [یک قهوه مهمانم کنید](https://ko-fi.com/mementonote).

## مجوز

کد Memento عمومی است و زیر مجوز [Sustainable Use License](LICENSE) منتشر می‌شود:

- می‌توانید آن را رایگان نصب کنید، به کار ببرید و تغییر دهید، در خانه یا در شرکت خودتان.
- نمی‌توانید آن را بفروشید یا به‌عنوان سرویس پولی به دیگران ارائه دهید.
- این مجوز شامل کد است، نه نام و نشان Memento.

برای هر استفادهٔ دیگر، به contact@memento-note.com بنویسید.

</div>
