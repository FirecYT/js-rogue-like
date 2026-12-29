# js-rogue-like

Тайловый roguelike на TypeScript + Canvas 2D. Карта (чанки, LOD, генераторы, рендер) —
внешний модуль [`@firec/map-module`](https://github.com/FirecYT/map-module).

## Играть

- **В браузере:** <https://firecyt.github.io/js-rogue-like/>
- **Скачать:** <https://github.com/FirecYT/js-rogue-like/releases> — распакуйте
  архив и откройте `index.html`.

## Разработка

```bash
npm install          # зависимости
npm run build:dev    # сборка в build/ (или npm run watch)
npm run serve        # статический сервер на http://localhost:8080/
```

Открыть `http://localhost:8080/` — игра; `http://localhost:8080/?playground` —
песочница-конструкт: лаборатория из 11 комнат в центре (спавн-двор, база,
арсенал, зверинец, арена, стрельбище, комната регионов, крыло телепортов,
секретная комната) и девять регионов за стеной с телепортами, всё оружие,
модификаторы и чипы, враги по зонам, алтари боссов и F9-панель инструментов
(время, спавн, взрывы, бессмертие, кисть, телепорт, seed). Песочница изолирована
от сохранений и меты, раскладка и наполнение живут в `src/debug/playground.ts`
и `src/map/generation/LabLayout.ts`, в обычный забег они не входят.

## Скрипты

| Скрипт | Назначение |
|---|---|
| `build` / `build:prod` | production-сборка webpack |
| `build:dev` | development-сборка (source maps) |
| `package` | собрать папку `release/js-rogue-like` для архива |
| `watch` | пересборка при изменениях |
| `serve` | локальный статический сервер |
| `lint` | ESLint (strict + stylistic) |
| `format` | Prettier |

## Управление

- WASD / стрелки — движение, ЛКМ — стрельба (прицел по курсору)
- Shift — рывок (чип Dash), 1–5 / Q — чипы
- E — подобрать предмет / взаимодействие, Tab — инвентарь
- Колесо мыши — зум (0.5x–4x), F12 — fullscreen

## Структура src/

```
core/         Game (цикл), GameFactory (composition root), интерфейсы ISystem/фазы
components/   Engine, Camera, Keyboard, MouseInput, Cooldown, Inventory, FloatingText
services/     WorldService (фасад map-module), Pathfinder (A*), SystemManager
systems/      Movement, Collision, Effect, Pickup, EnemySpawner, Cleanup,
              Progression, UI, Cutscene, FloatingText, ControlSwitch, Rebirth
entities/     Entity → Player, Enemy, TrainingDummy, PickupItem → {Weapon,Chip,Modifier}Pickup
controllers/  IController → PlayerController, WormPlayerController, EnemyFsmController,
              WormController, TurretController, SettlerController, FollowerController
items/        Item → Weapon | Chip | Modifier + конкретные предметы
effects/      Effect → Bullet, Laser, FireZone, Explosion
events/       EventBus (типизированная шина)
ui/           ScreenManager, Window, HUD и окна (canvas-UI)
map/          тайлы (TILES/TILE_DEFS) и генераторы (Ruins, Void)
debug/        отладочный полигон (?playground)
```
