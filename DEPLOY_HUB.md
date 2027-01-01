# Запуск Игрового Хаба «НАВАЙБКОЖЕНО» в Telegram за 5 минут

Пошаговая инструкция: как поднять **один единый Telegram Mini App Хаб** для всех будущих игр канала — со статистикой игрока, голосованием за следующий выпуск и прямыми ссылками на каждую игру.

> **Главный плюс:** вы настраиваете бота в `@BotFather` **один раз навсегда**. Все будущие выпуски (#2, #3, #10…) добавляются за 30 секунд простым пушем в тот же репозиторий — бесплатно, без сервера и без внешних CDN (работает в РФ мгновенно).

---

## Шаг 1 (1 мин): Локальный тест Хаба на ПК и телефоне

1. Откройте PowerShell / терминал в корневой папке проекта `navaibkozheno`:
   ```powershell
   cd c:\Users\Macko\Projects\Business\navaibkozheno
   python serve_hub.py
   ```
2. Сервер выведет ссылки сразу для ПК и для телефона (в той же Wi-Fi сети):
   - **Весь Хаб (ПК):** `http://localhost:8080/`
   - **Диплинк сразу в Выпуск #1 (ПК):** `http://localhost:8080/?startapp=bridge_rush`
   - **Весь Хаб (Телефон по Wi-Fi):** `http://192.168.x.x:8080/`
   - **Диплинк #1 (Телефон по Wi-Fi):** `http://192.168.x.x:8080/?startapp=bridge_rush`
3. Откройте Хаб на телефоне и проверьте:
   - Запуск **«МОСТ ИЗ РЕКЛАМЫ»** с карточки каталога → кнопка **`← Все игры`** возвращает обратно в Хаб, а монеты и рекорд подтягиваются в шапку Хаба автоматически.
   - Голосование за Выпуск #2 и #3 запоминается после перезагрузки страницы.
   - Прямой диплинк `/?startapp=bridge_rush` мгновенно открывает игру #1.

**Полезные ссылки для записи роликов в TikTok** (в Chrome `F12` → режим телефона `9:16`):
- `http://localhost:8080/?startapp=bridge_rush&demo=1` — про-автопилот для сочных кадров геймплея
- `http://localhost:8080/?startapp=bridge_rush&adbot=1` — смешной «бот из рекламы»

<details>
<summary>Если телефон не открывает http://192.168.x.x:8080/</summary>

- Проверьте, что ПК и телефон подключены к одной Wi-Fi сети (не мобильный интернет и не гостевая сеть).
- Разрешите Python доступ в частную сеть в окне **Брандмауэра Windows** (или откройте порт `8080` в PowerShell от имени администратора:
  `New-NetFirewallRule -DisplayName "Navaibkozheno Hub Dev 8080" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow`).
- Если порт 8080 занят, запустите `python serve_hub.py --port 8081`.
</details>

---

## Шаг 2 (1.5 мин): Бесплатный HTTPS-деплой на GitHub Pages

Telegram Mini Apps требуют **HTTPS**. В корне уже настроен официальный workflow `.github/workflows/pages.yml` — он автоматически выкладывает **только** чистый сайт (`index.html`, `hub.css`, `hub.js`, `games.json`, `hub_assets/`, `brand/avatar_text_02_brutal_lime.png` и `games/` без `*.py`/`*.md`), не публикуя черновики и папки `episode_01_*` для TikTok!

1. Создайте **один** публичный репозиторий на [github.com/new](https://github.com/new), например `navaibkozheno-hub` (без README / .gitignore).
2. Залейте папку `navaibkozheno` в репозиторий:
   ```powershell
   cd c:\Users\Macko\Projects\Business\navaibkozheno
   git init
   git add .
   git commit -m "Launch Navaibkozheno Game Hub + Episode #1 Bridge Rush"
   git branch -M main
   git remote add origin https://github.com/<ВАШ_НИК>/navaibkozheno-hub.git
   git push -u origin main
   ```
   *(Если не хотите хранить черновики промо-роликов в Git, перед `git add .` можно добавить `episode_01_*/` в `.gitignore` — на деплой это не повлияет, workflow и так их исключает.)*
3. Включите GitHub Pages:
   - Откройте в репозитории **Settings → Pages**.
   - В блоке **Build and deployment → Source** выберите **GitHub Actions**.
4. Откройте вкладку **Actions**: через ~30–60 секунд задача **Deploy Navaibkozheno Game Hub to GitHub Pages** станет зелёной и выдаст вашу постоянную HTTPS-ссылку:
   ```text
   https://<ВАШ_НИК>.github.io/navaibkozheno-hub/
   ```
5. Откройте её на телефоне — Хаб и «Мост из рекламы» должны загрузиться мгновенно.

---

## Шаг 3 (1 мин): Настраиваем ОДИН единый бот в `@BotFather`

1. Откройте [@BotFather](https://t.me/BotFather) и создайте бота командой `/newbot`:
   - **Имя:** `НАВАЙБКОЖЕНО · Игры`
   - **Username:** например `navaibkozheno_bot`
   - Сохраните выданный **Bot Token** (`123456789:AAH...`).
2. Создайте Mini App командой `/newapp` → выберите созданного бота:
   - **Title:** `НАВАЙБКОЖЕНО · Игры`
   - **Description:** `Игровой хаб канала «Навайбкожено»: играем в игры по идеям подписчиков прямо в Telegram, без рекламы и доната!`
   - **Photo (`640×360`):** загрузите обложку (подойдёт `hub_assets/card_bridge_rush.png`, сжатая до `640×360`).
   - **Demo GIF:** отправьте `/empty` (можно добавить позже).
   - **Web App URL:** вставьте HTTPS-ссылку Хаба из Шага 2:
     ```text
     https://<ВАШ_НИК>.github.io/navaibkozheno-hub/
     ```
   - **Short name:** `app`
3. **Обязательно включите главную кнопку в профиле бота:**
   В `@BotFather` откройте `/mybots` → выберите бота → **Bot Settings → Configure Mini App → Enable Mini App** → вставьте тот же URL `https://<ВАШ_НИК>.github.io/navaibkozheno-hub/`.

---

## Шаг 4 (1 мин): Две ссылки — Каталог, Выпуск #1 и Моды Minecraft

Теперь у вашего канала есть **готовые ссылки** на одном и том же боте `@navaibkozheno_bot`:

| Куда ставить | Ссылка | Что произойдёт по клику |
| :--- | :--- | :--- |
| **Шапка канала (Bio) и общий закреп** | `https://t.me/navaibkozheno_bot/app` | Откроется **весь Мульти-Хаб**: игры канала, моды Minecraft и голосование |
| **Пост Выпуска #1 и трафик из TikTok** | `https://t.me/navaibkozheno_bot/app?startapp=bridge_rush` | Мгновенно откроется **«Мост из рекламы»**, а кнопка **`← Все игры`** (и системная «Назад» в Telegram) вернёт игрока в общий Хаб! |
| **Раздел модов Minecraft** | `https://t.me/navaibkozheno_bot/app?startapp=mods` | Сразу откроет вкладку **`⛏️ МОДЫ MINECRAFT`** (а `?startapp=mod_<id>` подсветит конкретный мод) |

### Публикуем пост с кнопками в канал «Навайбкожено» за 10 секунд

1. Добавьте вашего бота `@<ВАШ_БОТ>` в администраторы канала **«Навайбкожено»** с правом **«Публикация сообщений»**.
2. Выполните в Windows PowerShell (подставьте свой токен, `@username` канала и `@username` бота):

```powershell
$token   = "ВАШ_BOT_TOKEN"
$channel = "@ВАШ_КАНАЛ"
$bot     = "ВАШ_БОТ"

$ep1Url = "https://t.me/$bot/app?startapp=bridge_rush"
$hubUrl = "https://t.me/$bot/app"

$body = @{
    chat_id = $channel
    text    = "🔥 ВЫПУСК #1: СДЕЛАЛ ТУ САМУЮ ИГРУ ИЗ РЕКЛАМЫ — ПРЯМО В TELEGRAM!`n`nСиние ворота ×2, шины 271, толпа бойцов и мега-боссы — без скачивания, рекламы и доната.`n`nЗалетай бить рекорд и голосуй в нашем Игровом Хабе, какую игру пилим во 2-м выпуске 👇"
    reply_markup = @{
        inline_keyboard = @(
            ,@(
                @{ text = "🎮 ИГРАТЬ: МОСТ ИЗ РЕКЛАМЫ (#1)"; url = $ep1Url }
            )
            ,@(
                @{ text = "🕹 ВСЕ ИГРЫ ХАБА И ГОЛОСОВАНИЕ"; url = $hubUrl }
            )
        )
    }
} | ConvertTo-Json -Depth 5 -Compress

Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/sendMessage" `
    -Method Post `
    -ContentType "application/json; charset=utf-8" `
    -Body ([System.Text.Encoding]::UTF8.GetBytes($body))
```

3. Закрепите пост в канале и добавьте `t.me/<ВАШ_БОТ>/app` в **описание канала (Bio)**.

---

## Шаг 5 (30 сек): Как добавить Выпуск #2 (и все следующие игры)

Нового бота создавать **не нужно**! Когда сделаете Выпуск #2 (например, `gd_reverse`):

1. **Положите игру** в папку `games/gd_reverse/` (с точкой входа `games/gd_reverse/index.html`).
   - *(Чтобы в игре работала кнопка возврата в Хаб, просто проверяйте `?hub=1` и переходите на `../../index.html`, как сделано в `games/bridge_rush/js/game.js`.)*
2. **Обновите обложку** `960×540` в `hub_assets/card_soon_gd.png` (или положите новую `hub_assets/card_gd_reverse.png`).
3. **В файле `games.json`** переключите запись `gd_reverse` из `"voting"` в `"live"`:
   ```json
   {
     "id": "gd_reverse",
     "episode": 2,
     "status": "live",
     "badge": "ВЫПУСК #2 · АРКАДА",
     "title": "GEOMETRY DASH НАОБОРОТ",
     "subtitle": "ИИ-бот пытается пройти уровень, а ты сам ставишь ему шипы и пилы.",
     "requestBy": "@artem_gd",
     "path": "./games/gd_reverse/index.html?hub=1",
     "cover": "./hub_assets/card_soon_gd.png",
     "tags": ["АРКАДА", "60 FPS", "ОДНИМ ПАЛЬЦЕМ"],
     "statsKey": "navaibkozheno_gd_reverse:meta_v1"
   }
   ```
4. **Запушьте обновление на GitHub:**
   ```powershell
   cd c:\Users\Macko\Projects\Business\navaibkozheno
   git add .
   git commit -m "Release Episode #2: Geometry Dash Reverse"
   git push
   ```
5. Через **30 секунд** GitHub Actions обновит Хаб, а прямая ссылка на новый выпуск уже работает автоматически:
   ```text
   https://t.me/<ВАШ_БОТ>/app?startapp=gd_reverse
   ```

---

## Шаг 6 (2 мин): 24/7 бот `/start` на Vercel (`/api/telegram`)

В репозитории уже лежит zero-dependency Vercel Serverless Function [`api/telegram.js`](./api/telegram.js) — бот `@navaibkozheno_bot` отвечает на `/start`, `/games`, `/mods`, `/idea`, `/help` и кнопку **«💡 Предложить идею»** круглосуточно без включённого ПК.

1. **Добавьте переменные окружения в Vercel** (**Project → Settings → Environment Variables**):
   - `BOT_TOKEN` *(обязательно)* — токен бота из `@BotFather` (**никогда не коммитьте его в Git!**).
   - `WEBHOOK_SECRET` *(опционально, рекомендуется)* — любая случайная строка (например, 32 символа) для проверки заголовка `x-telegram-bot-api-secret-token`.
2. **Задеплойте / передеплойте** проект на Vercel (`git push` в `main` или кнопка **Redeploy** в дашборде Vercel), чтобы переменные применились.
3. **Проверьте health-check в браузере:**
   ```text
   https://navaibkozheno-hub.vercel.app/api/telegram
   ```
   Ожидаемый ответ `200 OK` (без утечки токенов):
   ```json
   {"ok":true,"bot":"@navaibkozheno_bot","configured":true,"hasSecret":true}
   ```
4. **Привяжите webhook и меню команд одним запуском скрипта `setup_bot_webhook.ps1`** (токен никуда не сохраняется):
   ```powershell
   cd c:\Users\Macko\Projects\Business\navaibkozheno
   # Без секрета:
   .\setup_bot_webhook.ps1 -BotToken "ВАШ_BOT_TOKEN"

   # Или с WEBHOOK_SECRET (значение должно совпадать с Vercel Env Var):
   .\setup_bot_webhook.ps1 -BotToken "ВАШ_BOT_TOKEN" -Secret "ВАШ_WEBHOOK_SECRET"
   ```
5. Откройте `@navaibkozheno_bot` в Telegram и нажмите `/start` — бот пришлёт приветственный пост с обложкой и кнопками на Хаб, «Мост из рекламы», «Моды Minecraft» и канал `@navaibkozheno`.

---

## Шаг 7 (30 сек): Как добавлять новые моды Minecraft в `mods.json`

1. **Загрузите файл мода** (`.jar` для Java или `.mcaddon` для Bedrock) в **GitHub Releases** репозитория (бесплатно, прямая HTTPS-ссылка, до 2 ГБ) либо положите лёгкий файл в папку `mods_files/` в репо.
2. **Положите обложку `960×540`** в `hub_assets/card_mod_<id>.png`.
3. **Обновите `mods.json`** — переведите существующую идею из `"voting"` в `"live"` (или добавьте новый объект):
   ```json
   {
     "id": "mc_bridge_weapons",
     "episode": 1,
     "status": "live",
     "badge": "ВЫПУСК #1 · MINECRAFT",
     "title": "ПУШКИ ИЗ МОСТА В MINECRAFT",
     "subtitle": "Золотой миниган, плазма-лазер, ракетница и синие ворота ×2 прямо в твоём мире Minecraft!",
     "requestBy": "@danil_mc",
     "edition": "Java + Bedrock",
     "mcVersion": "1.20.1 – 1.21.4",
     "loader": "Forge / Fabric / .mcaddon",
     "fileSize": "4.2 МБ",
     "downloadUrl": "https://github.com/<ВАШ_НИК>/navaibkozheno-hub/releases/download/mod-v1/bridge-weapons.jar",
     "installSteps": [
       "Скачай файл мода (.jar для Java или .mcaddon для Bedrock).",
       "Java: скопируй .jar в папку .minecraft/mods (нужен Forge или Fabric).",
       "Bedrock: просто нажми на .mcaddon — Minecraft импортирует мод сам."
     ],
     "cover": "./hub_assets/card_mod_weapons.png",
     "tags": ["ОРУЖИЕ", "JAVA + BEDROCK", "БЕСПЛАТНО"]
   }
   ```
4. **Запушьте на GitHub** (`git add .`, `git commit`, `git push`) — Vercel обновит Хаб за ~20 секунд:
   - Карточка автоматически получит кнопки **`СКАЧАТЬ МОД`**, **`КАК УСТАНОВИТЬ`** (модалка с `installSteps`) и **`Поделиться`**.
   - Прямая ссылка на конкретный мод заработает сразу:
     ```text
     https://t.me/navaibkozheno_bot/app?startapp=mod_mc_bridge_weapons
     ```

---

## Частые вопросы

- **Обновил игру, а в Telegram открывается старая версия:** Telegram WebView иногда кэширует стартовую страницу. Откройте `@BotFather` → `/myapps` → выберите приложение → **Edit Web App URL** и допишите параметр версии в конец ссылки: `https://<ВАШ_НИК>.github.io/navaibkozheno-hub/?v=2`.
- **Потеряются ли монеты и рекорды при выходе новых выпусков?** Нет — все игры живут на одном домене GitHub Pages (`localStorage` общий для Хаба и каждой игры в `games/<id>/`), поэтому прогресс сохраняется и автоматически суммируется в шапке Хаба.
