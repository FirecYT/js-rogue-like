# Версии спек

Сводка по файлам `docs/specs/`. Версия — тег, на котором спеку сверяли с
игрой; `—` значит, что спека ещё не сверена.

| Файл | Статус | Проверено на | Связанные файлы |
| --- | --- | --- | --- |
| `mobile-controls.md` | принято | p2026.12.11.1 | `src/components/TouchControls.ts` |
| `exploration-layer.md` | на ревью | — | `src/content/threat.ts`, `src/services/ThreatService.ts`, `src/content/regions/definitions.ts`, `src/content/market.ts`, `src/content/economy.ts`, `src/services/WorldStateService.ts` |

## Как обновлять

1. Меняешь поведение — правь спеку и строку «Проверено на» в её шапке.
2. Обновляй эту таблицу тем же коммитом.
3. Устаревшую спеку не удаляй: статус `устарело` и ссылка на замену.
