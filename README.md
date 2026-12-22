# Замер

Приложение для замера натяжных потолков: https://azimus122469-sketch.github.io/zamer/app/

Исходник и сборка — в песочнице (`app.html` → `node build.mjs` → папка `app/`).
Корень сайта сразу ведёт в `app/`. `sw.js` в корне снимает со старых телефонов фоновый скрипт прежнего приложения — не удалять.

## Сервер (Supabase)

Старый проект Supabase (`wcajckbtqfmtzbrrxndf`) больше не существует, поэтому сервер «Замера» собран заново:

- `supabase/schema.sql` — короткие ссылки заказчику (`zamer_put_link`, `zamer_get_link`) и ключи подписки (`zamer_check_license`). Таблицы закрыты, снаружи доступны только эти функции.
- `supabase/functions/real-photo/index.ts` — «Реалистичность»: кадр 3D → фото от ИИ (OpenAI). Разворачивать без проверки JWT. Секреты функции: `OPENAI_API_KEY`, `AI_PASS` (пароль замерщиков, можно несколько через запятую); по желанию `OPENAI_IMAGE_MODEL` (по умолчанию `gpt-image-1`) и `AI_QUALITY` (`low` / `medium` / `high`).
- Адрес сервера в приложении: `LINK_API` / `LINK_KEY` и `AI_URL` в `app/index.html`, `LINK_API` / `LINK_KEY` в `v/index.html`.
