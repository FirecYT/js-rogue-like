# Техническая документация js-rogue-like

> Полное описание архитектуры, кода, контентных таблиц и инструментария.
> Соответствует текущему состоянию ветки `master`.
> Лор и дизайн-видение — в `DESIGN.md`.

---

## Оглавление

1. [Обзор](#1-обзор)
2. [Стек, сборка, запуск](#2-стек-сборка-запуск)
3. [Архитектура: слои и поток данных](#3-архитектура-слои-и-поток-данных)
4. [Ядро (core)](#4-ядро-core)
5. [Системы (systems)](#5-системы-systems)
6. [Сервисы (services)](#6-сервисы-services)
7. [Сущности и компоненты](#7-сущности-и-компоненты)
8. [Конвейер сущностей](#8-конвейер-сущностей)
9. [Искусственный интеллект и контроллеры](#9-искусственный-интеллект-и-контроллеры)
10. [Предметы: оружие, модификаторы, чипы](#10-предметы-оружие-модификаторы-чипы)
11. [Эффекты и снаряды](#11-эффекты-и-снаряды)
12. [Мир: регионы, генерация, структуры](#12-мир-регионы-генерация-структуры)
13. [UI: canvas-фреймворк и окна](#13-ui-canvas-фреймворк-и-окна)
14. [Оболочка: меню, сейвы, журнал, статистика, настройки](#14-оболочка-меню-сейвы-журнал-статистика-настройки)
15. [События (EventBus)](#15-события-eventbus)
16. [Фракции и боевая модель](#16-фракции-и-боевая-модель)
17. [Прогрессия и уровни](#17-прогрессия-и-уровни)
18. [Ввод и управление](#18-ввод-и-управление)
19. [Отладка: __debug-хуки и playground](#19-отладка-__debug-хуки-и-playground)
20. [Тестирование](#20-тестирование)
21. [Репозиторий и артефакты](#21-репозиторий-и-артефакты)
22. [Не реализовано / точки расширения](#22-не-реализовано--точки-расширения)

---

## 1. Обзор

**Жанр и формат:** 2D top-down rogue-like. Чистый TypeScript + Canvas 2D,
без игрового движка; единственный внешний игровой модуль — `@firec/map-module`
(тайловый мир с чанковой подгрузкой).

**Масштаб:** 140 TypeScript-файлов, ~14 000 строк в `src/`; 30 файлов
юнит-тестов (125 тестов); E2E-смоук на puppeteer.

**Ключевые свойства:**

| Свойство | Значение |
|---|---|
| Частота симуляции | Фиксированные 60 Гц (аккумулятор времени, догон ≤250 мс за кадр) |
| Рендер | Canvas 2D каждый кадр (rAF); весь UI и сенсорные стики — тоже canvas, без DOM-оверлеев |
| Мир | Бесконечные чанки 16×16 тайлов, тайл 32 px (чанк = 512×512 px) |
| Структура мира | Мир собран из **регионов**: прямоугольник чанков + собственный генератор, палитра, таблица спавна, пул лута |
| Контент | Декларативные реестры (`ENTITY_DEFINITIONS`, `ITEM_DEFINITIONS`, `REGION_DEFINITIONS`): новые враги/предметы/регионы добавляются данными, без новых классов |
| Персистентность | localStorage: 3 слота сохранений, мета (журнал + статистика), настройки |
| Оболочка | Главное меню с attract-камерой, пауза, итоги забега, журнал открытий, настройки с ремапом клавиш |
| Тайминги | Все кулдауны и таймеры — в кадрах фиксированного тика, не в миллисекундах |

---

## 2. Стек, сборка, запуск

### Зависимости

| Пакет | Роль |
|---|---|
| `typescript` ^5.5 (strict) | Язык; компиляция через `ts-loader` |
| `webpack` 5 + `webpack-cli` | Сборка в `build/index.js` |
| `eslint` 9 + `eslint-webpack-plugin` | Линт (flat config) внутри сборки |
| `prettier` | Форматирование (табы) |
| `vitest` ^4 (dev) | Юнит-тесты |
| `@firec/map-module` | `World`, `ChunkGenerator`, `GeneratorRegistry`, `SeededRandom`, `CanvasChunkRenderer`, `ChunkViewManager` |

### Скрипты npm

| Скрипт | Команда | Назначение |
|---|---|---|
| `build` | `webpack --mode production` | Прод-сборка |
| `build:dev` | `webpack --mode development` | Отладочная сборка |
| `watch` | `webpack --watch --progress` | Пересборка при изменениях |
| `test` | `vitest run` | Юнит-тесты (однократный прогон) |
| `serve` | `node serve.js` | Локальный статик-сервер |
| `lint` / `format` | eslint / prettier | Качество кода |

### Точка входа и параметры URL

`src/index.ts`:
```ts
const game = await GameFactory.create(parseBootOptions());
game.start();
window.addEventListener('beforeunload', () => game.dispose());
```

| URL | Поведение |
|---|---|
| `index.html` | Главное меню: attract-камера кружит над миром, симуляция стоит |
| `index.html?run=new` | Новый забег (seed случайный), спавн в Ядре Пустоты |
| `index.html?slot=N` (1..3) | Продолжить забег из слота N (мир воссоздаётся из seed) |
| `index.html?playground` | Песочница-конструкт: лаборатория из 16 комнат в центре, девять регионов за стеной с телепортами, всё снаряжение и враги, F9-инструменты; изолирована от слотов и меты |
| `…&seed=N` | Фиксированный seed забега (детерминированная генерация мира; приоритет у seed из сейва слота) |

`__debug`-хуки доступны в `?playground` и `?debug`.

### Ключи localStorage

| Ключ | Содержимое |
|---|---|
| `jsrl.save.1` … `jsrl.save.3` | Снимки забегов (`SaveData`, см. §6/§14) |
| `jsrl.meta.v1` | Мета между забегами: журнал, непрочитанные записи, суммарная статистика |
| `jsrl.settings.v1` | Настройки: бинды, зум, радиус рендера, HUD, debug-оверлей |

---

## 3. Архитектура: слои и поток данных

```
src/
├── index.ts                 # бутстрап: parseBootOptions → GameFactory.create → start
├── Player.ts                # класс игрока
├── core/                    # Game (цикл), GameFactory (composition root),
│                            # GameContext, EntityWorld, GameFlow, BootOptions, interfaces
├── systems/                 # 14 систем кадра (фазы UpdatePhase)
├── services/                # сервисы: WorldService, Pathfinder, RegionMap,
│                            # EntityFactory, RegionEnemySpawner,
│                            # Journal/Stats/Settings/Meta/Save,
│                            # ControlSwitch, SystemManager
├── controllers/             # ИИ и управление: FSM-враги, червь, турель, поселенец,
│                            # сегмент, игрок (top-down и танковая схемы), чипы
├── entities/                # Entity (база), DeclarativeEntity (конвейер), Trader,
│                            # ContractBroker, BlackBox, Altar, пикапы, TrainingDummy,
│                            # Door, Switch, Note, TeleportPad, Spawner (общие интерактивные объекты)
├── components/              # GameObject, Inventory, Camera, Engine, Keyboard,
│                            # MouseInput, TouchControls, Cooldown, FloatingText
├── items/                   # Item/Weapon/Chip/Modifier, CastState, каталоги
├── effects/                 # Снаряды и зоны: Bullet, Laser, Rocket, FireZone, Explosion
├── content/                 # КОНТЕНТНЫЕ РЕЕСТРЫ (данные, не классы):
│   ├── entities/definitions.ts   # ENTITY_DEFINITIONS, AiProfile, AiPhase
│   ├── items/definitions.ts      # ITEM_DEFINITIONS (id → фабрика)
│   ├── regions/definitions.ts    # REGION_DEFINITIONS, REGION_ORDER
│   └── upgrades.ts               # пул улучшений уровня
├── map/                     # генераторы чанков регионов, дома руин,
│                            # LabLayout/LabGenerator (планировка лаборатории песочницы)
├── ui/                      # canvas-UI-фреймворк: Component/Container/Window,
│                            # ScreenManager, 15 окон, HUD
├── input/                   # InputAction (enum), InputMapper (ремап)
├── events/                  # EventBus (типизированная шина)
├── types/                   # Team, EntityTraits, Interactable
├── debug/playground.ts      # раскладка зон и наполнение песочницы-конструкта
└── utils.ts
```

**Кадр игры:**

```
Game.tick (rAF)
 ├─ аккумулятор += min(dt, 250ms); while (аккумулятор ≥ 1/60c) → Game.update()
 └─ Game.render()

Game.update()
 ├─ flow.state === 'menu'? → attract-камера (круг R=6200, 0.0016 рад/тик),
 │                            worldService, screenManager, return
 ├─ camera.update() + follow(controlled)
 ├─ worldService.update(controlled.x, controlled.y)   # чанки вокруг игрока
 ├─ mouse.update() (+ зум колесом)
 ├─ screenManager.isGamePaused()
 │    ├─ да  → systemManager.updateWhilePaused()      # только runsWhilePaused
 │    └─ нет → systemManager.update()                 # все системы по фазам
 ├─ screenManager.update()      # мышь передаётся только верхнему окну стека
 └─ keyboard.update() + глобальные клавиши (Esc: закрыть окно → иначе пауза)

Game.render() → фон/чанки (ChunkView) → системы (IRenderable) → сущности
                → эффекты → screenManager.render (затемнение + HUD + окна)
```

**Архитектурные правила:**

- Системы не ссылаются друг на друга — только `GameContext` и шина событий.
- Подписки на события возвращают `Unsubscribe`; системы отписываются в `dispose()`.
- Контент описывается данными в реестрах; поведение собирается конвейером
  (`EntityFactory`) из определения.
- UI живёт на canvas (Component/Container/Window), без DOM-элементов поверх игры.
  Сенсорные стики и кнопки тоже рисуются на канвасе (`TouchControls`) и пишут
  в те же `InputMapper` и `MouseInput`, что клавиатура и мышь.
- Окна с флагом `causesPause` останавливают симуляцию; ввод мыши получает
  только верхнее окно стека (перекрытые окна не ловят клики).

---

## 4. Ядро (core)

### Game

Игровой цикл с фиксированным шагом: `TICK_MS = 1000/60`, ограничение догона
`MAX_CATCHUP_MS = 250` (защита от «спирали смерти» при лагах/фоновой вкладке).
В меню (`flow.state === 'menu'`) симуляция не идёт — только attract-камера,
мир и UI. Esc в забеге: закрыть верхнее окно → иначе пауза (окно итогов
не закрывается).

### GameFlow

`state: 'menu' | 'playing' | 'ended'` + `menuTicks` (счётчик тиков меню для
attract-камеры). Переходы: меню → playing (новый забег / загрузка слота),
playing → ended (смерть без чипа перерождения → окно итогов), ended → menu
или playing.

### BootOptions

`parseBootOptions()` разбирает URL в `{ mode: 'menu'|'play', playground, slot, seed }`.
`navigateTo(query)` — навигация между оболочкой и забегом через URL.

### GameFactory — composition root

`GameFactory.create(boot)` собирает всё: Engine/canvas, `World` (map-module)
с зарегистрированными генераторами регионов, камеру, ввод, EntityWorld,
сервисы, системы, игрока (новый или из сейва), окна оболочки, подписки
журнала на события, `__debug`-хуки; возвращает `Game`.

Порядок сборки: WorldService → RegionMap → Pathfinder → ControlSwitch →
ScreenManager+HUD → EffectSystem → EntityFactory(…, effectSystem) → системы
по фазам → JournalService/StatsService + подписки событий → окна оболочки.

Журнал открытий подписан на события:
```ts
eventBus.on('itemPicked',      ({ item }) => journal.unlockItem(item.id));
eventBus.on('entityKilled',    ({ victim }) => journal.unlockEntity(victim.definition.id));
eventBus.on('barterCompleted', ({ offerId, playerId }) => { unlockItem(offerId); unlockItem(playerId); });
```

### GameContext

Неизменяемый контейнер зависимостей: `engine, camera, mouse, input,
entityWorld, worldService, pathfinder, systemManager, screenManager,
controlSwitch, chunkView, entityFactory, regionMap, runSeed, flow, journal,
stats, createPauseWindow, createResultsWindow`.

### EntityWorld

Единственный владелец списка сущностей: `spawn(entity)`, `all: readonly Entity[]`.
Системы итерируют `all`.

### SystemManager

Реестр систем: `register()` (сортировка по `phase`), `update()`,
`updateWhilePaused()` (только `runsWhilePaused`), `render()` (для
`IRenderable`), `dispose()` (отписка всех).

### UpdatePhase

| Фаза | № | Системы |
|---|---|---|
| Input | 0 | — (ввод читается из Keyboard/MouseInput напрямую) |
| Movement | 1 | MovementSystem |
| Collision | 2 | CollisionSystem |
| Combat | 3 | StatusEffectSystem, PassiveEffectSystem |
| Effects | 4 | EffectSystem, FloatingTextSystem |
| Pickup | 5 | PickupSystem, InteractSystem |
| Spawner | 6 | EnemySpawnerSystem, RegionFeatureSystem, MechanismSystem |
| Cleanup | 7 | CleanupSystem |
| UI | 8 | UISystem, ProgressionSystem, CutsceneSystem, StatsService |

---

## 5. Системы (systems)

| Система | Фаза | Ответственность и ключевые константы |
|---|---|---|
| `MovementSystem` | Movement | `controller.update(entity, world)` для всех управляемых, `inventory.update()`, `entity.update()` (кастомная логика, например респавн манекена) |
| `CollisionSystem` | Collision | Отталкивание solid-сущностей при пересечении хитбоксов (сущность↔сущность; тайлы — в `WorldService.tryMove`) |
| `StatusEffectSystem` | Combat | Тикает статусы: длительности, горение, цепной шок; замедление/метка/коррозия работают через геттеры `Entity` |
| `PassiveEffectSystem` | Combat | Пассивные эффекты (`src/passives/`): тикает время и временные эффекты, раздаёт хуки `hit/kill/weaponFired/chipUsed` по уведомлениям шины; `tick`-хуки и истечение живут здесь. Урон и `beforeDamage`/`damageTaken`/`death` ведёт `combat/DamagePipeline.ts` (`Entity.takeDamage`). Контекст: мир, `ExplosionEffect`, `ControlSwitchService`, проверка проходимости |
| `BunkerDoorSystem` | Spawner | Гермодвери бункера (регионы с фичей `bunker`): потребитель канала `bunker_alarm` — на время тревоги закрывает внутренние проёмы комнат (`bunkerDoorGap`), после — открывает; не трогает внешние стены, арену Смотрителя и тайлы, занятые сущностями |
| `EffectSystem` | Effects | Контейнер эффектов: `add(effect)`, обновление по списку сущностей, создание снарядов из `weaponFired` (ProjectileSpec), `explodeOnHit`, детонация ракет (onDeath → ExplosionEffect) |
| `FloatingTextSystem` | Effects | Всплывающие тексты (урон, опыт, названия регионов): жизненный цикл + рендер |
| `CombatFeedbackSystem` | Effects | Искры выстрелов/попаданий (лимит 240), следы смертей (лимит 120), телеграфы атак из `attackTelegraph`, кольца окна уязвимости из `bossWindow`; рендер в мировых координатах |
| `BossRewardSystem` | Cleanup | Подписка на `entityDied`: если погибла голова босса с `BossSpec.rewardItemId`, кладёт тематический предмет на землю обычным `PickupItem` (без `worldKey`, поэтому он сохраняется в `drops`) и подписывает награду всплывающим текстом. Сегменты и пилоны без `rewardItemId` награду не дают |
| `PickupSystem` | Pickup | Подбор пикапов на E; при занятых слотах — PickupWindow; эмитит `itemPicked` |
| `InteractSystem` | Pickup | Ближайший доступный `Interactable` в радиусе → подсказка `[E] <interactLabel>` в HUD; вызов `interact()` по E. Побеждает ближайший, а не первый в мире; объекты с `canInteract() === false` пропускаются |
| `EnemySpawnerSystem` | Spawner | Заселение **всех загруженных чанков**, а не кольца вокруг игрока: при `chunkLoaded` чанк попадает в очередь и получает 1–5 врагов (детерминировано seed'ом чанка; «`danger` региона» задаёт число `round(1 + danger × 2 + rng)`, шанс элиты — `region.eliteChance`). До 16 чанков за проход раз в 6 тиков. Заселённый чанк помечается в `ChunkEntityService` и не наполняется заново. Далёкие чанки сразу **sleeping**: их враги лежат в памяти и просыпаются в 5 чанках от игрока, живой чанк засыпает дальше 6 чанков. Лимит **80** активных рядовых применяется только к чанкам, которые останутся в симуляции (в радиусе сна 6); чанки дальше заселяются в память без лимита и сразу засыпают. Чанковый спавн пропускает регионы с `enemySpawn: 'manual'` (бункер) — там работают комнатные `BunkerSpawner` (общий `Spawner`) и патрульные |
| `RegionFeatureSystem` | Spawner | Координатор фич регионов по загрузке чанка: вызывает только фичи, объявленные в `region.features` (`houses`, `city`, `bunker`, `void-source`, `wild`) из `src/systems/region-features/`, ставит алтарь по `region.bossDefId` в центре региона, ведёт метку региона, журнал встреч и контракт с чёрным ящиком (см. §14); `debugStats`. Двери регистрируются в `chunkDoors` и пересинхронизируют тайлы на `chunkLoaded`, чтобы закрытая дверь не «открывалась» перегенерацией чанка. Чёрный ящик ставится идемпотентно: при загрузке зала и сразу после принятия контракта, даже если бункер уже пройден; зал бункера ищется по фиче `bunker`, а не по строковому id. Зависимости координатора и фич передаются объектом `RegionFeatureDeps`; интерактивные окна и награды — в `RegionFeatureInteractions` |
| `MechanismSystem` | Spawner | Сеть механизмов по каналам: каждый тик собирает источники (`MechanismSource`, `channels`, OR активных) и потребителей (`MechanismSink`, AND по `requiredChannels` и предикату), применяет сигнал при расхождении `getSignalState()`. Pull-режим подхватывает чанки и удалённые сущности; `getChannelSignal(channel)` для систем. Рычаг — уровень сразу во все свои `channels`, кнопка — импульс 120 тиков (`Switch.impulseTicks`), таймер в `Switch.update()`; дверь повторяет уровень, телепад с `channel` активен по сигналу, активный спавнер выпускает врагов при сигнале всех `requiredChannels` и условии `canSpawn`. Бункер: `bunker_power` — уровень рубильника, `bunker_alarm` — импульсы камер (600 тиков, кулдаун 240) и реле `BunkerAlarm` (900 тиков при отключении питания), сохраняемый в `bunkerAlarmTicks` |
| `RegionHazardSystem` | Spawner | Угрозы по чанкам диких регионов: кристаллы (взрыв 16, радиус 72, шок), стекло (взрыв 24, радиус 58), лёд (взрыв 8, радиус 82, заморозка), ржавые обломки (взрыв 20, радиус 66, коррозия), пепел (аура замедления 84 px каждые 30 тиков). Угрозы нейтральны и лопаются от любого попадания; раскладка детерминирована seed'ом |
| `ChoiceGateSystem` | Spawner | Гейт темпа: считает осмысленные выборы (`levelUpChoice`, `itemPicked`, `barterCompleted`, `contractCompleted`), целевой интервал — **130 с**. При отставании ставит рядом «Обломок памяти» (`MemoryCache`) с тремя программами с ценой; обломок живёт **120 с**, максимум **4** за забег. Сводка — `getSummary()` / `__debug.choiceGate()` |
| `CleanupSystem` | Cleanup | Удаляет мёртвых из EntityWorld; защищает управляемую сущность и `persistent` |
| `ProgressionSystem` | UI | Подписка на `entityKilled`: опыт управляемого-убийцы, всплывающий `+N`, LEVEL UP → LevelUpWindow; после выбора эмитит `levelUpChoice` |
| `CutsceneSystem` | UI | Подписка на `cutsceneStart`: CutsceneWindow (пауза), далее — клик/E |
| `UISystem` | UI | Глобальные UI-действия: Tab (инвентарь), F12 (fullscreen) |
| `PlayerProgression` | — | Данные уровня: `level`, `experience`, `experienceToNext = level × 100`, `progress` |

---

## 6. Сервисы (services)

### WorldService — фасад тайлового мира

| Метод | Назначение |
|---|---|
| `isPassable(worldX, worldY)` | Проходимость тайла |
| `canFit(x, y, w, h)` | Помещается ли хитбокс |
| `tryMove(x, y, nx, ny, w, h)` | Движение с коллизией о тайлы (скольжение вдоль стен) |
| `hasLineOfSight(x1,y1,x2,y2,maxDist)` | Луч видимости (аггро, стрельба) |
| `destroyTile(worldX, worldY)` | Разрушение тайла стены (→ пол): Destruct-модификатор, взрывы, червь |
| `setTileAt(worldX, worldY, tile)` | Обратная установка тайла (гермодвери бункера) |
| `getPassableNeighbors(...)` | Проходимые соседи тайла (для A*) |
| `worldToTile / tileToWorld` | Преобразования координат |
| `worldToChunk(worldX, worldY)` | Мировые пиксели → координаты чанка |
| `config` | `{ chunkSize: 16, tileSize: 32 }` |
| `update(x, y)` | Центрирование догрузки чанков |
| `onChunkLoaded(cb)` | Подписка на догрузку чанка (фичи, восстановление сущностей, очередь спавна) |
| `onChunkUnloaded(cb)` | Подписка на выгрузку чанка (сохранение живых врагов/NPC) |
| `getLoadedChunks()` | Загруженные чанки |

### Pathfinder

A* по тайлам: `findPath({ start, end, maxNodes }): Path` (`Path = WorldCoord[]`,
`[0]` — стартовая точка). Клиенты кэшируют путь и пересчитывают раз в N кадров.

### RegionMap

Макрораскладка мира (детерминирована, одинакова во всех забегах):
`regionAtChunk(cx, cy)`, `regionAtWorld(x, y)` — первый подходящий
прямоугольник в `REGION_ORDER`, иначе fallback `ruins`; `regionCenterWorld(id)`.

### EntityFactory — конвейер сущностей

- `spawn(defId, x, y): DeclarativeEntity` — собирает сущность из определения:
  статы, внешность, контроллер по `ai.kind`, снаряжение (loadout); открывает
  запись журнала, если спавн в пределах **900 px** от управляемой сущности.
- `spawnBoss(defId, x, y)` — голова + цепочка сегментов (`BossSpec.segments`,
  `segmentGap`) и/или охрана (`BossSpec.escorts`: id + смещение); сегменты
  гибнут вместе с головой, пилоны — самостоятельные сущности.
  `BossSpec.rewardItemId` задаёт гарантированный предмет за голову: его
  выдаёт `BossRewardSystem`, а не случайный лут региона.
- Конструктор: `new EntityFactory(entityWorld, pathfinder, getTarget, journal?, effectSystem?)`.

### RegionEnemySpawner — общий спавн врагов региона

Выбор определения, создание сущности и бросок элиты в одном месте:
`spawn(region, x, y, rng?)`. Берёт взвешенное определение из `region.spawns`,
создаёт его через `EntityFactory` и с шансом `region.eliteChance` навешивает
случайный аффикс (`content/elites.ts`). Ограничения (лимит активных, дистанция
от игрока, проходимость точки, безопасные зоны) остаются на вызывающем.
Используется `EnemySpawnerSystem`, комнатными спавнерами бункера и
патрульными.

### SafeZoneRegistry — безопасные зоны мира

Реестр точек `{ x, y, radius }`, где спавн врагов запрещён: дома руин
добавляют зоны при регистрации (`HOUSE_SAFE_RADIUS = 256`). Владелец —
отдельный сервис: `RegionFeatureSystem` только пишет в него, а
`EnemySpawnerSystem` читает через `contains(x, y, margin)`. `getSafeZones()`
и `clear()` — для отладки и тестов.

### ChunkEntityService — сущности по чанкам

Хранит врагов, боссов и NPC в привязке к чанкам:

- на `chunkUnloaded` снимает **HP/maxHP**, позицию, элитный аффикс, броню,
  скорость, `weaponRuntime`, состояние FSM и домашнюю точку, убирает сущность
  из `EntityWorld` и хранит снимок до повторной загрузки;
- на `chunkLoaded` восстанавливает сущностей **до** `RegionFeatureSystem`,
  поэтому живые NPC с `stableKey` не дублируются домами/алтарями;
- `stream()` каждый тик будит сохранённые чанки в радиусе 5 чанков от игрока
  и усыпляет живые дальше 6 чанков; `settleChunk()` сразу убирает из
  симуляции только что заселённый далёкий чанк;
- босс сохраняется головой: свита и сегменты (`bossOwner`) убираются и
  пересобираются `EntityFactory.spawnBoss`, раненый босс возвращается с тем же HP;
- заселённые чанки (`markPopulated`) не наполняются спавнером повторно;
- `deadStableKeys` не дают возродить убитого уникального NPC после загрузки;
- `snapshot()/restore()` кладут состояние в `SaveData.chunks`.

### ControlSwitchService

Хранит текущую управляемую сущность; `switchTo(entity)` переставляет
контроллер игрока (top-down или танковый по `controlScheme` тела) — основа
перерождения и играбельности боссов.

### JournalService

Журнал открытий: до встречи запись показана как «???». API: `unlock(id)`,
`unlockEntity(defId)` → `e:`/`n:`, `unlockItem(itemId)` → `i:`,
`unlockRegion(regionId)` → `r:`, `markRead(id)`, `isNew(id)`, `isUnlocked(id)`,
`getUnlocked()`, `entries(category)`. Персистится через MetaStorage
(`journal`, `journalNew`).

Источники открытия записей:

| Запись | Открывается |
|---|---|
| Враги/NPC (`e:`/`n:`) | спавн в 900 px от игрока; периодический скан встреч (радиус 900 px, раз в 30 кадров); убийство (`entityKilled`) |
| Предметы (`i:`) | подбор (`itemPicked`); обе стороны бартера (`barterCompleted`) |
| Торговец (`n:trader`) | открытие окна бартера |
| Медик (`n:medic`) | встреча в радиусе 900 px (скан) или первое успешное лечение |
| Ремонтник и скупщик (`n:mechanic`, `n:salvager`) | открытие окна ремонта или скупки |
| Источник (`n:source`) | спавн в центральном чанке Пустоты |
| Регионы (`r:`) | первое посещение региона |

### StatsService

Статистика забега (`RunStats`): `ticks` (кадры 60 Гц), `kills` (по id),
`killsTotal`, `bosses`, `pickups`, `trades`. Подписки: `entityKilled` (только
убийства управляемой сущности), `itemPicked`, `barterCompleted`.
`endRun(died)` — однократное слияние в мету; `restoreRun(saved)` — из сейва.

### MetaStorage

`loadMeta()/saveMeta(state)`, ключ `jsrl.meta.v1`, устойчивость к битым
данным (дефолты при ошибке парсинга).
`MetaState = { journal: string[], journalNew: string[], stats: MetaStats }`;
`MetaStats = { runs, runsEnded, totalKills, totalDeaths, bestRunTicks,
totalTrades, totalPickups, bossesKilled }`.

### SettingsService

`loadSettings()/saveSettings()/settingsState.current`, ключ
`jsrl.settings.v1`, частичные данные сливаются с дефолтами:

| Поле | Дефолт | Смысл |
|---|---|---|
| `bindings` | `{}` | Переопределённые клавиши (действие → коды) |
| `minZoom` | `0.2` | Минимальный зум камеры (0.1–0.5) |
| `renderRadius` | `8` | Радиус загрузки/рендера чанков (6–14) |
| `hud.zoneLabel` | `true` | Метка региона |
| `hud.hpBars` | `true` | Полоски HP над сущностями |
| `hud.floatingTexts` | `true` | Всплывающие тексты |
| `debugOverlay` | `false` | Оверлей FPS/чанков |

### SaveService

3 слота (`jsrl.save.1..3`), `SaveData` (version 3; совместимость старых версий в активной разработке не поддерживается — `loadSave` отклоняет всё, кроме version 3):
```ts
{ version: 3, seed: number, date: string /*ISO*/,
  controlled: {
    definitionId: string|null, // null — стартовый Player, иначе вселённое тело
    x, y, hp, maxHp, team,
    mutations?: string[], upgrades?: Record<string, number>, // флаги мутаций и счётчики апгрейдов
    armor?: number, speedMultiplier?: number, // только базы, без эффектов
    inventory: {
      weapon: string|null, modifiers: ({ id, state? }|null)[], chips: (string|null)[],
      weaponRuntime?: { fireRate, damageMultiplier, heat, overheated, spin,
                        idleTicks, lastShotTicks, fuel, fuelLocked,
                        cooldown: { duration, remaining } },
      chipCooldowns?: ({ duration, remaining }|null)[]
    }
  },
  level: number, experience: number, // прогресс сознания (переживает смену тела)
  scrap?: number, upgrades?: number, reputation?: number, // лом, укрепления и репутация города
  world: { altars: string[], looted: string[], traders: Record<string, (string|null)[]>,
           marketOrders?: Record<string, ('contract'|'bosses')[]>,
           tiles?: Record<string, number>, // `tileX:tileY` → id тайла (сломанные стены)
           bunkerPowered?: boolean, bunkerAlarmTicks?: number,
           fragments?: string[],
           doors?: Record<string, boolean>,    // ключ двери → открыта
           switches?: Record<string, boolean>, // ключ переключателя → включён
           readNotes?: string[],               // id прочитанных записок
           contract: 'available'|'accepted'|'box_taken'|'completed' },
  drops?: { x, y, itemId, modifiers?, weaponRuntime? }[],
         // выброшенные/потерянные предметы в мире (оружие — с модификаторами)
  chunks?: { populated: string[], deadStableKeys: string[],
             chunks: Record<string, {
               defId, x, y, hp, maxHp, eliteAffix?, speedMultiplier?, armor?,
               weaponRuntime?, stableKey?, boss?, aiState?, homeX?, homeY?
             }[]> },
  stats: RunStats }
```
`listSlots(): SlotInfo[]` (`exists, date, level, ticks`) для окна выбора слота.
Мир детерминированно воссоздаётся из `seed`; предметы — из `ITEM_DEFINITIONS` по id.
Сейвы версии 1 автоматически мигрируют в версию 2 при загрузке. Старые сейвы
без `scrap`/`upgrades` получают нули, отрицательные и битые значения клампятся.

Изменяемое состояние тела тоже переживает загрузку: улучшения урона и темпа
оружия (`weaponRuntime`), тепло, топливо, раскрутка, заряд и текущая
перезарядка, перезарядки чипов по слотам, флаги мутаций, броня и скорость.
Мутации восстанавливаются как флаги: их статы уже вложены в сохранённые
`maxHp`/`armor`/`speedMultiplier`, поэтому повторного применения нет. Битые
`stats` нормализуются (`readStats`), иначе таймер забега получал NaN.
Старые поля `data` и `calm` игнорируются, а неизвестные заказы рынка
(например, `threat`) отбрасываются при чтении и восстановлении мира.
Кратковременные боевые статусы (горение, заморозка) и активные эффекты чипов
не сохраняются — после загрузки тело начинает тик с чистого состояния.
Временные множители Dash/Overdrive/BloodCircuit вычитаются из снимка
(`collectTransientFactors`), поэтому активный рывок не превращается в вечное
ускорение; их таймеры не пишутся. Выброшенное оружие сохраняет модификаторы по
слотам и `weaponRuntime`, а не только `itemId`. У каждой карты хранится её
изменяемое состояние (`state`): число копий и разброс мультикаста/расщепления,
бонус и множитель урона, амплитуда и частота волны. Благодаря этому карта
мультикаста ×3 с босса после загрузки не превращается в базовую ×2. Если в
старом сейве состояния нет, но в слоте уже стоит та же карта из конструктора
оружия, она сохраняется как есть.

Сломанные стены сохраняются как дельты тайлов: `WorldService.destroyTile`
сообщает координаты и `WorldStateService` хранит `tileX:tileY → tile`. При
загрузке чанка дельты применяются до расстановки фич, поэтому бункер и руины
не «зарастают» обратно. Обратимые двери (`Door`) в дельты не попадают: их
открытость хранится в `world.doors`, состояние переключателей — в
`world.switches`, прочитанные записки — в `world.readNotes`. При загрузке
чанка `RegionFeatureSystem.syncChunkDoors` повторно применяет состояние
зарегистрированных дверей к тайлам. Старые сейвы без этих полей грузятся.

Выброшенные предметы (`drops`) — это `PickupItem` без `worldKey`: лут из
тайников восстанавливается генерацией по seed, а всё, что игрок выронил или
оставил после бартера, возвращается на координаты. Подобранный предмет из
`entityWorld` исчезает и в следующий сейв не попадает.

Сущности чанков (`chunks`) хранят то, что нельзя вывести из seed: раненых
врагов, элиту, боссов и поселенцев. `populated` запрещает повторное заселение
зачищенного чанка, `deadStableKeys` — возрождение убитого уникального NPC.
При выгрузке чанка `ChunkEntityService` снимает HP/позицию/оружие/FSM и убирает
сущность из мира; при загрузке возвращает её до расстановки фич. Босс
восстанавливается головой вместе со свитой и сегментами. Лимит активных
рядовых врагов — 80; дальние чанки живут в снимке, а не в симуляции.

### EconomyService — лом и городские услуги

Основная валюта — **лом**. Правила и цены собраны в `content/economy.ts`:
убийство даёт `max(1, round(опыт / 4))` лома, босс — ×4; разбор вещи —
6 (модификатор), 10 (чип), 12 (оружие), 18 (тяжёлые стволы). Ремонт стоит
`ceil(недостающие HP × 0.02)` (минимум 1); укрепление корпуса даёт
`max(10, round(maxHP × 0.05))` HP и стоит `25 + 15 × куплено`, цена растёт.
К обеим ценам применяется скидка репутации.

`EconomyService`: `getScrap/addScrap/spendScrap`, `repairCost/repair`,
`reinforceGain/reinforceCost/reinforce`, `barterFee/getDiscount`,
`sellFromInventory`, `snapshot/restore`. Лом, репутация и укрепления
переживают смену тела и входят в сейв через `economy.snapshot()`. При разборе
последнего ствола скупщик оставляет табельный пистолет — без оружия игрок не
остаётся.

Репутация города (0..50) растёт за сданный контракт (+4) и убитых боссов (+2);
каждое очко даёт 1% скидки на ремонт и укрепление, но не больше 25%. Скидка
действует на весь забег и сохраняется в сейве. С 20 очками городской торговец
выставляет четвёртое место на прилавке, с 40 — пятое (`traderBonusSlots`).
Руинные торговцы живут по старым правилам: три места и никаких поблажек.

Ассортимент города реагирует на события забега (`content/market.ts`,
`marketSignals`): сданный контракт добавляет на витрину `railgun`, два убитых
босса — `siphon`. Заказов не больше двух, порядок фиксирован (контракт →
боссы), а каждое место добавляется сверх репутационных. Выданный заказ живёт
на прилавке как обычный товар; после бартера он не возвращается —
`WorldStateService.markMarketOrder` помнит id сигналов и переживает сейв.
Неизвестные id из старых сейвов отфильтровываются. Окно бартера подписывает
заказы строкой «Городские заказы: …».

Бартер в городе стоит лома (`CITY_FEE_RULES`, `cityBarterFee`): 16 за обычный
ствол, 22 за тяжёлый, 12 за чип, 7 за модификатор. К пошлине применяется
скидка репутации; цена округляется вверх и не бывает меньше 1. Окно торговли
показывает пошлину и скидку, а без нужной суммы обмен не проходит. В руинах
по-прежнему чистый обмен 1:1 — там городского совета нет.

Схроны глубины (`content/economy.ts`, `CACHE_RULES`) появляются только при
`danger ≥ 0.5`: шанс на чанк `danger × 0.06`, внутри `round(8 + danger × 24)`
лома (минимум 10). Это плата за риск: на мягкой окраине схронов нет, в
алтаре червя — самые жирные. Вскрытый схрон попадает в `looted`, поэтому
не возвращается после загрузки.

### RunGoal — цель забега

`content/goals.ts` — сменяемый модуль цели. `RunGoal` знает только о
`GoalWorldState` (`fragmentCount`, `collectFragment`, `isSourceReady`) и отдаёт
HUD метку и прогресс, Источнику — подписи взаимодействия, экрану итогов —
заголовок и текст победы, а реакции на боссов — готовую строку прогресса.
Первая реализация — `MEMORY_GOAL`: три фрагмента с алтарных боссов открывают
Источник. HUD, `Source`, `RunResultsWindow` и журнал не импортируют фрагменты
напрямую; новая цель (охота, фракция) добавляется второй реализацией.

---

## 7. Сущности и компоненты

### Иерархия

```
GameObject (x, y, hp/maxHP, isDead, getHP, abstract render)
└── Entity (+ Inventory, speed = base × multiplier, width/height,
│           persistent, team, targetable, invulnerable, solid,
│           spawnX/spawnY (точка спавна для ИИ), lastAttacker,
│           takeDamage → entityKilled (при attacker) + entityDied,
│           setHP, heal, getCooldowns)
    ├── Player            # HP 1000, speed 3, damage 10, 10×10 px, цвет по HP
    ├── DeclarativeEntity # конвейер: всё из EntityDefinition
    │                     #   (+ controller, experience, colorOverride)
    ├── Trader            # прилавок offers[3..5], «Торговать (бартер)»
    ├── Altar             # «Пробудить хранителя руин», одноразовый призыв
    │                     #   босса (bossDefId) + катсцена
    ├── TrainingDummy     # persistent, респавн 180 кадров, показывает урон
    └── PickupItem → WeaponPickup / ModifierPickup / ChipPickup
```

### Inventory

- `weapon: Weapon | null` — одно оружие; `replaceWeapon()` возвращает старое.
- `weapon.modifierSlots` — слоты модификаторов (3–12, зависит от ствола);
  слоты оружия принимают только модификаторы, сам снаряд определяется
  оружием.
- `chips[5]` — активные чипы (клавиши 1–5/Q).
- `fire(angle)`: готовность → `cooldown.setDuration(weapon.fireRate)`,
  `start()`, `weapon.fire(entity, angle)` → `weapon.registerShot(extraHeat)`:
  тепло карт прибавляется к `heatPerShot` и греет любой ствол.
- `useChip(i)`, `isChipReady(i)`, `addItem(item)` (роутинг по `type`).

### Camera

Следование lerp `0.05`; зум колесом шагами `×2^steps` в диапазоне
`[minZoom (настройка), 4]`; `setMinZoom()`; `setFollowPoint(x, y)` для
attract-режима меню; `shake(power, frames)` — затухающая тряска от взрывов.
Прицеливание учитывает зум и положение камеры.

### Прочие компоненты

- **Engine** — canvas + 2D-контекст + кэш изображений; fullscreen по F12.
- **Keyboard** — синглтон: `isDown(code)`, `isKeyPressedOnce(code)`, `update()`.
- **MouseInput** — x/y (экранные), cx/cy (мировые), кнопки, `wheelDelta`.
- **Cooldown** — кадровая перезарядка: `start/update/isReady/setDuration`;
  поддерживает дробную длительность (раскрутка минигана), счётчик не уходит в минус.
- **FloatingText** — всплывающий текст с временем жизни в кадрах.
- **AudioService** — готовые WAV из `audio/`: выстрелы по типу снаряда,
  попадания по игроку, смерть, чипы, отдача и взрывы. WebAudio только
  декодирует и микширует файлы, синтеза в рантайме нет; контекст создаётся
  лениво, ошибки загрузки и звука не ломают игру. Если буфер ещё не готов
  или `fetch` недоступен (страница открыта по `file://`), сэмпл играется
  напрямую через `<audio>` без панорамы. Звук пространственный: громкость
  падает с расстоянием (радиус слышимости 900 px), панорама — по
  направлению к источнику.
- **HitStopService** — короткая заморозка симуляции (до 6 тиков) на убийствах
  врагов и тяжёлых попаданиях (≥25 урона); камера, ввод и UI продолжают жить.

---

## 8. Конвейер сущностей

### EntityDefinition — полное описание сущности данными

```ts
interface EntityDefinition {
  id: string; name: string;
  hp: number; speed: number; size: number;       // size = хитбокс и база внешности
  team: Team;                                    // 'player' | 'enemy' | 'neutral'
  faction?: FactionId;                           // клан для матрицы вражды (§16)
  solid?: boolean; targetable?: boolean; persistent?: boolean;
  experience?: number;                           // опыт за убийство
  controlScheme?: 'topdown' | 'tank';            // схема управления этим телом
  appearance: { shape: 'rect'|'circle'; size; color; outline?; showHpBar? };
  ai?: AiProfile;                                // поведение (§9)
  loadout?: { weapon?(); modifiers?(); chips?[] };
  boss?: { title; segments; segmentGap?; segmentDef?; summonLines?; escorts?; rewardItemId? };
  journal?: 'enemy' | 'boss' | 'npc';            // категория журнала
  description?: string;                          // лор для журнала
}
```

### ENTITY_DEFINITIONS — реестр сущностей

| id | Имя | HP | Скор. | Размер | Команда | Опыт | AI | Снаряжение | Журнал |
|---|---|---|---|---|---|---|---|---|---|
| `rust_grunt` | Ржавый боец | 12 | 1.2 | 8 | enemy | 5 | enemy/**chaser** (агро 500, огонь 400, репуть 60, поводок 1500, блуждание 180) | Shotgun | enemy |
| `rust_worm` | Ржавый червь (БОСС) | 350 | 1.7 | 24 | enemy | 120 | worm (агро 600, огонь 420, волна 0.5/0.05); boss: 6 сегментов, gap 26; tank | BossCannon + RebirthChip | boss |
| `rust_worm_segment` | Сегмент червя | 60 | 2.2 | 16 | enemy | — | follower (дистанция 26) | — | — |
| `glass_shard` | Стеклянный осколок | 10 | 1.6 | 8 | enemy | 6 | enemy/**timid** (агро 520, огонь 380, репуть 50, поводок 1400, блуждание 200, бегство < 40% HP) | LaserGun | enemy |
| `glass_wisp` | Стеклянный блик | 6 | 2.4 | 6 | enemy | 4 | enemy/**kiter** (агро 600, огонь 300, репуть 40, поводок 1600, блуждание 240) | Pistol | enemy |
| `ice_shard` | Ледяной осколок | 12 | 1.4 | 8 | enemy | 6 | enemy/**kamikaze** (агро 500, репуть 30, поводок 1400, блуждание 160; подрыв: триггер 34 px, радиус 70, урон 18, разгон ×1.8) | LaserGun (не используется) | enemy |
| `frost_stalker` | Иней-ходок | 14 | 1.5 | 8 | enemy | 6 | enemy/**chaser** (агро 560, огонь 360, репуть 45, поводок 1500, блуждание 200) | Pistol + Frost | enemy |
| `frost_matriarch` | Иней-мать (БОСС) | 360 | 1.05 | 20 | enemy | 140 | enemy/**kiter** (агро 680, огонь 460, репуть 50, поводок 1600, блуждание 160); броня 1; boss: 0 сегментов, 3 осколка охраны | PlasmaRifle + Frost + Multicast(2, 0.35) + DamageMult | boss |
| `glass_warden` | Стеклянный страж (БОСС) | 300 | 0 | 22 | enemy | 100 | turret (огонь 480, **фазы** ниже); tank; boss: 0 сегментов | LaserGun + DamageMult + Multicast(2, 0.4) + RebirthChip | boss |
| `scrap_hound` | Мусорный пёс | 8 | 2.2 | 7 | enemy | 4 | enemy/**chaser** (агро 540, огонь 320, репуть 40, поводок 1500, блуждание 240) | Pistol | enemy |
| `ash_crawler` | Пепельный ползун | 16 | 1.0 | 10 | enemy | 7 | enemy/**chaser** (агро 500, огонь 380, репуть 60, поводок 1400, блуждание 160) | Shotgun | enemy |
| `cinder_mite` | Золовка | 5 | 2.6 | 6 | enemy | 3 | enemy/**kamikaze** (агро 480, репуть 30, поводок 1300, блуждание 140; подрыв: триггер 30 px, радиус 55, урон 12, разгон ×2.0) | — | enemy |
| `rust_sniper` | Ржавый снайпер | 10 | 0.9 | 8 | enemy | 8 | enemy/**kiter** (агро 750, огонь 600, репуть 70, поводок 1800, блуждание 120) | Railgun | enemy |
| `rust_bulwark` | Ржавый щитоносец | 95 | 0.75 | 18 | enemy | 22 | enemy/**chaser** (агро 420, огонь 220, репуть 80, поводок 900, блуждание 90); броня 5 | Shotgun + Corrosion | enemy |
| `rust_overseer` | Оверсир | 210 | 1.35 | 14 | enemy | 65 | enemy/**kiter** (агро 700, огонь 520, репуть 45, поводок 1400, блуждание 140); броня 2 | PlasmaRifle + Mark + Shock | enemy |
| `rust_deployer` | Ржавый деплойер | 70 | 1.15 | 13 | enemy | 30 | enemy/**kiter** + `deploy` (турель каждые 260 тиков, максимум 2, радиус 55); броня 1 | Pistol + Shock | enemy |
| `rust_deployer_turret` | Выносная турель | 32 | 0 | 10 | enemy | 8 | turret (огонь 380) | Pistol + Shock | — |
| `bunker_warden` | Смотритель (БОСС) | 520 | 0 | 28 | enemy | 220 | turret (огонь 560, **фазы** ниже, **окно уязвимости**); броня 3; boss: 0 сегментов, 4 пилона | LaserGun + Multicast(3, 0.45) + Mark | boss |
| `bunker_pylon` | Пилон охраны | 90 | 0 | 14 | enemy | 18 | turret (огонь 480) | LaserGun + Shock | — |
| `crystal_sentinel` | Кристальный часовой | 18 | 1.1 | 9 | enemy | 8 | enemy/**kiter** (агро 620, огонь 420, репуть 55, поводок 1600, блуждание 180) | LaserGun | enemy |
| `scrap_tyrant` | Скрепный тиран (БОСС) | 420 | 0 | 24 | enemy | 150 | turret (огонь 520, **фазы** ниже); tank; boss: 0 сегментов | RocketLauncher + RebirthChip | boss |
| `crystal_serpent` | Кристальный змей (БОСС) | 300 | 2.0 | 20 | enemy | 130 | worm (агро 640, огонь 420, волна 0.7/0.06); boss: 5 сегментов, gap 22; tank | PlasmaRifle + RebirthChip | boss |
| `crystal_serpent_segment` | Грань змея | 45 | 2.4 | 14 | enemy | — | follower (дистанция 22) | — | — |
| `settler` | Поселенец | 30 | 0.6 | 9 | player | — | settler (прогулки у дома) | Pistol (декорация) | npc |
| `scavenger` | Мусорщик | 25 | 0.7 | 9 | player | — | settler (прогулки у точки спавна) | — | npc |

Не-конвейерные NPC (отдельные классы, §12): `Trader` (бартер), `Medic`
(полное лечение по E, перезарядка 900 кадров), `Mechanic` (ремонт тела и
укрепление корпуса за лом), `Salvager` (скупка добычи за лом),
`ContractBroker` (выдаёт контракт на чёрный ящик), `BlackBox` (сюжетный
объект бункера), `Source` (Источник в центре Пустоты — цель забега,
открывается со всеми фрагментами памяти), `Altar` (призыв босса).

### Фазы glass_warden (`AiProfile.phases`)

| Фаза | Условие (доля HP) | Залп | Темп | Урон | Внешность |
|---|---|---|---|---|---|
| 0 | ≤ 1.0 (старт) | базовый (1 × Multicast 2) | ×1 | ×1 | синий `#0ea5e9` |
| 1 | ≤ 0.6 | 3 снаряда, веер 0.5 рад | ×0.75 (чаще) | ×1 | — |
| 2 | ≤ 0.3 | 8 снарядов, кольцо 2π | ×0.6 | ×1.25 | красный `#f87171` (`colorOverride`) |

### Фазы scrap_tyrant

| Фаза | Условие (доля HP) | Залп | Темп | Урон | Внешность |
|---|---|---|---|---|---|
| 0 | ≤ 1.0 (старт) | 1 ракета | ×1 | ×1 | серый `#737373` |
| 1 | ≤ 0.6 | 4 ракеты, веер 1.1 рад | ×0.8 | ×1 | — |
| 2 | ≤ 0.3 | 10 ракет, кольцо 2π | ×0.6 | ×1.25 | оранжевый `#f97316` |

Фазы применяются `TurretController.updatePhase()`: перезапись
`weapon.fireRate/shots/shotSpread/damageMultiplier` от захваченных базовых
значений + `colorOverride` тела. `phaseIndex` публичен.

### Окно уязвимости Смотрителя

`AiProfile.vulnerabilityWindow` задаёт цикл босса-турели:
`closed` (220 тиков) → `telegraph` (45) → `open` (120) → снова `closed`.

- В `closed` и `telegraph` босс неуязвим (`invulnerable = true`) и не стреляет
  в телеграфе; в `closed` атакует как обычная турель.
- В `open` босс теряет неуязвимость, молчит и подсвечивается золотым
  `colorOverride` — это окно игрока на полный урон.
- Переходы эмитят `bossWindow { x, y, stage, ticks }`; `CombatFeedbackSystem`
  рисует красное кольцо-предупреждение и золотое кольцо открытого окна.
- Вселение в босса (`RebirthChip`) снимает `invulnerable`, иначе игрок
  унаследовал бы неуязвимость закрытой фазы.

### Арена Смотрителя

Генератор бункера при `bossDefId: 'bunker_warden'` вырубает в центре региона
открытый зал радиусом 10 тайлов и ставит четыре колонны 2×2 тайла по
диагоналям (5–6 тайлов от центра). Колонны — укрытия: они блокируют пули
и линию видимости пилонов, но не перекрывают осевые проходы к боссу.
Алтарь и пилоны при этом гарантированно стоят на полу, а не в стыке
комнатных стен.

---

## 9. Искусственный интеллект и контроллеры

`IController.update(entity, world)` — единый интерфейс; контроллер назначается
`EntityFactory.createController` по `ai.kind`:

| kind | Контроллер | Для кого |
|---|---|---|
| `enemy` | **EnemyFsmController** | все рядовые враги (4 архетипа) |
| `worm` | WormController | головы rust_worm, crystal_serpent |
| `turret` | TurretController (+фазы, +окно уязвимости) | glass_warden, scrap_tyrant, bunker_warden |
| `follower` | FollowerController | сегменты червя и змея |
| `settler` | SettlerController | поселенцы, мусорщики |
| `stationary` | — (null) | неподвижные |
| — | PlayerController / WormPlayerController | управляемая сущность |

### EnemyFsmController — конечный автомат рядовых врагов

**Состояния** (публичное поле `state`):

| Состояние | Поведение |
|---|---|
| `idle` | Блуждание у точки спавна (`wanderRadius`, скорость ×0.5) со случайными паузами 60–180 кадров (шанс 40%) |
| `chase` | Погоня через A* к цели (или к последней известной позиции); стрельба/архетипное поведение |
| `search` | Обыск последней известной позиции (240 кадров): подходы, осмотры по кругу |
| `flee` | Бегство прямо от цели (×1.25), пока дистанция > 1.5×агро → `return` |
| `return` | Возврат домой (×1.1), лечение 1 HP/30 кадров; в точке спавна (<24 px) — полное восстановление → `idle` |

**Обнаружение цели (аггро):**

- по **прямой видимости**: цель в `aggroRange` **и** `hasLineOfSight` —
  сквозь стены враги игрока не «чувствуют»;
- по **свежему урону**: после `takeDamage` 300 кадров действует память
  атакующего (`Entity.lastAttacker`) — аггро в радиусе `aggroRange × 1.5`
  без требования видимости (атакованный враг знает, откуда прилетело).
- по **клановой вражде**: раз в 24 кадра враг пересматривает ближайшую
  враждебную цель (`areFactionsHostile`) с линией видимости в радиусе
  `aggroRange × 1.25`. Игрок получает приоритет ×0.8, поэтому клановая
  драка не отменяет угрозу; удар чужого клана запоминается как личная
  обида на 300 кадров. Так в смешанных регионах (кристальные залы,
  пепельные пустоши, руины) кланы дерутся между собой, а не только с
  игроком.

**Движение в бою (`moveAlong`):** всегда строится A*-путь (пересчёт раз в
`repathInterval`); прямолинейный ход допустим только когда цель видна. Если
путь не найден и цели не видно — враг стоит на месте (дальше отработают память
цели → `search` → `return`). Враги огибают стены, а не давят в них.

**Память цели:** при видимости каждый кадр запоминается `lastKnown`,
`memoryTimer = 180`; без видимости таймер тикает, по исходу — `search`;
не нашёл — `return`.

**Поводок (leash):** `dist(дом) > leashRange` → немедленный `return`; в
`return` при новом аггро и `dist(дом) < leashRange × 0.8` — обратно в `chase`.

**Архетипы (`AiProfile.behavior`):**

| Архетип | Тактика | Кто использует |
|---|---|---|
| `chaser` | Сближается по пути и стреляет в `fireRange` при LOS | rust_grunt, scrap_hound, ash_crawler, rust_bulwark |
| `kiter` | Держит дистанцию ~`fireRange × 0.75`; ближе `0.55×` — отходит; стреляет при LOS | glass_wisp, rust_sniper, crystal_sentinel, rust_overseer |
| `kamikaze` | Разгон `speed × chargeSpeedMult`; на `explodeTrigger` px — `ExplosionEffect(explodeRadius, explodeDamage)` и гибель (без attacker → опыт не начисляется) | ice_shard, cinder_mite |
| `timid` | Как kiter, но при HP < `fleeBelow × maxHP` → `flee` | glass_shard |

Константы: `MEMORY_FRAMES = 180`, `SEARCH_FRAMES = 240`,
`DAMAGE_MEMORY_FRAMES = 300`.

### WormController (голова червя)

Вне аггро (600 px) — патруль (плавный поворот курса); внутри — курс на цель с
поперечной волной (`waveAmplitude 0.5`, `waveFrequency 0.05` рад/кадр), залпы
из BossCannon в `fireRange 420` при LOS. FollowerController-сегменты держат
`followDistance 26` за предыдущим звеном; смерть головы убивает тело.

### WormPlayerController (танковая схема)

Управление телом червя после перерождения: **W/S** — ход вдоль курса,
**A/D** — поворот (`TURN_RATE = 0.05` рад/кадр), **ЛКМ** — выстрел вдоль курса.

### SettlerController

Прогулки в небольшом радиусе вокруг дома (seed от координат), без боя.

### ChipUsage (общее для контроллеров игрока)

Shift → готовые чипы `dash`: **последовательно** (по умолчанию — один рывок
за раз, следующий стартует после активной фазы предыдущего) или
**параллельно** (все сразу, множители перемножаются: 3 × 3 = 9). Режим —
`Settings.chipActivation`, переключается в `SettingsWindow`. 1–5/Q →
активные чипы по слотам.

---

## 10. Предметы: оружие, модификаторы, чипы

### Модель: оружие-оболочка + очередь модификаторов

- **Weapon** — «оболочка»: `fireRate`, `baseDamage`, `projectileId`, `shots`,
  `shotSpread`, `damageMultiplier`, `modifierSlotsCount` (3–12, у каждого
  ствола своё), `cooldown`, `innateStatuses` (собственные статусы снаряда —
  идентичность оружия).
- Механики идентичности (все поля в `Weapon`, тикают через `Inventory.update`):
  `heatPerShot/maxHeat/coolRate/overheatPenalty` — перегрев и штрафная
  перезарядка (базово `coolRate = 0.5` у всех стволов; Laser 1.4, Plasma 2,
  Nailgun 0.7, Arc 0.6 переопределяют); `spinUpTime/spinBonus/spinDecayDelay` — раскрутка темпа;
  `chargeBonus/chargeTime` — бонус урона после простоя; `recoil` — отдача
  стрелка; `fuelPerShot/maxFuel/fuelRegen/fuelRefillThreshold` — бак топлива.
  `Inventory.isWeaponReady()` учитывает `mechanicReady()`, HUD показывает
  полосу соответствующей механики.
- `Weapon.fire(source, angle)`: `resolveModifierStack` (`items/modifiers/stack.ts`)
  прогоняет карты слотов **слева направо**, применяя каждую операцию к
  **CastState** (`damage, pierce, wave, copies, spread, explodeOnHit, destruct,
  homing, statuses, heat`). «Детонатор» делит слоты: левее — основной снаряд,
  правее — `payload` (отдельный `CastState`, 50% базового урона, +50% тепла,
  глубина 1). `resolveShot()` строит **ProjectileSpec** (`projectileId, angle,
  damage, statuses, …, payload?, payloadTrigger?`) и эмитит `weaponFired`;
  EffectSystem создаёт из них снаряды и при попадании материализует payload.
- **Отдача — намеренный прорыв.** После выстрела `recoil` сдвигает стрелка
  назад **без проверки коллизий**: дробовик в упор может затащить его в стену
  или сквозь неё. Это не баг, а фича; `weaponRecoil` даёт `CombatFeedbackSystem`
  след и пыль, `AudioService` — низкий удар, камера — короткую тряску.
- Копии основного выстрела распределяются веером:
  `copies = min(128, floor(shots × state.copies))`, углы `-spread/2 … +spread/2`;
  копии payload — `min(128, floor(payload.copies))` без умножения на `shots`.
- **Технические данные** предметов собирает `items/ItemStats.ts`
  (`describeItemStats`): урон/темп/снаряд/слоты, тепло/топливо/раскрутка/заряд,
  отдача, установленные модификаторы, кулдаун и параметры чипов. У карт —
  цифры самой карты, «Цена: …» и «Теги: …» (сводного превью сборки нет).
  `statusGlossary` расшифровывает статусы. Строки показываются в окне подбора,
  журнале и тултипах слотов.

### Оружие (у каждого ствола свой `modifierSlotsCount`)

| Класс | id | fireRate (кадров) | baseDamage | projectileId | Слоты | Особенность |
|---|---|---|---|---|---|---|
| PistolWeapon | `pistol` | 15 | 5 | bullet | 3 | стартовое оружие игрока |
| LaserGunWeapon | `laser_gun` | 30 | 25 | laser | 4 | луч (LaserBeam); врождённая `mark`; нагрев 8/выстрел, перегрев 75 тиков |
| ShotgunWeapon | `shotgun` | 25 | 4 | bullet | 7 | 5 дробин, spread 0.8; отдача 6 px |
| FlamethrowerWeapon | `flamethrower` | 20 | 3 | fire_zone | 5 | зона огня (всегда `burn`); бак 100, расход 4, реген 1.1 |
| RocketLauncherWeapon | `rocket_launcher` | 90 | 15 | rocket | 8 | детонация → взрыв; врождённая `burn`; отдача 12 px |
| BossCannonWeapon | `boss_cannon` | 90 | 12 | bullet | 12 | корпусная пушка (оружие червя; встречается в бункере); встроенные `DamageMultModifier` и `MulticastModifier(3, 0.5)` в первых двух слотах |
| MinigunWeapon | `minigun` | 6 | 3 | bullet | 3 | раскрутка до +50% за 40 выстрелов, спад через 35 тиков; разброс 0.12 |
| RailgunWeapon | `railgun` | 75 | 70 | laser | 5 | редкий тяжёлый луч; врождённая `corrosion`; заряд до +60% за 150 тиков |
| PlasmaRifleWeapon | `plasma_rifle` | 40 | 30 | plasma | 4 | медленный крупный шар; врождённая `shock`; нагрев 12, остывание 2 |
| BurstRifleWeapon | `burst_rifle` | 12 | 3 | bullet | 6 | короткая очередь из 3 пуль, веер 0.14; отдача 2 px |
| ArcThrowerWeapon | `arc_thrower` | 50 | 12 | laser | 4 | тяжёлый луч; врождённая `shock`; нагрев 22, остывание 0.6, штраф 120 |
| NailgunWeapon | `nailgun` | 6 | 2 | bullet | 3 | очень быстрый темп; разброс 0.08; нагрев 2.5, остывание 0.7 |

### Модификаторы (`items/modifiers/catalog.ts`, `stack.ts`)

| Класс | id | Эффект (в `CastState`) | Цена |
|---|---|---|---|
| DamagePlusModifier | `mod_damage_plus` | `damage += 3` | +2 тепла |
| DamageMultModifier | `mod_damage_mult` | `damage *= 2` | +6 тепла |
| PierceModifier | `mod_pierce` | `pierce = true; damage *= 0.9` | −10% урона |
| SinusoidalModifier | `mod_sinusoidal` | `wave { amplitude: 4, frequency: 0.35 }` | +1 тепла |
| MulticastModifier(count, spread) | `mod_multicast` | `copies = clamp(copies * count); spread += spread` | 2 тепла × count, разброс карты |
| ExplosiveEndModifier | `mod_explosive_end` | `explodeOnHit = true` (взрыв при пронзании и в конце полёта) | +4 тепла |
| DestructModifier | `mod_destruct` | `destruct = true` (снаряд разрушает стены → пол) | +4 тепла |
| HomingModifier | `mod_homing` | `homing = true; damage *= 0.85` (радиус 460 px, доворот 0.1 рад/кадр) | −15% урона, +2 тепла |
| SplitModifier | `mod_split` | `copies = clamp(copies * 3); spread += 1.4; damage *= 0.8` | +4 тепла, −20% урона, +1.4 разброса |
| BurnModifier | `mod_burn` | `statuses += burn` (180 тиков) | +2 тепла |
| FrostModifier | `mod_frost` | `statuses += freeze` (120 тиков) | +2 тепла |
| ShockModifier | `mod_shock` | `statuses += shock` (90 тиков, цепной разряд) | +3 тепла |
| CorrosionModifier | `mod_corrosion` | `statuses += corrosion` (240 тиков, +% получаемого урона) | +4 тепла |
| MarkModifier | `mod_mark` | `statuses += mark` (240 тиков, +% получаемого урона) | +3 тепла |
| SlowModifier | `mod_hit_slow` | `statuses += slow` (90 тиков, 1 стак) | +2 тепла |
| DetonatorModifier | `mod_detonator` | разделяет стек: карты правее — `payload` при попадании (50% урона, глубина 1) | +2 тепла; payload +50% тепла |
| ValveModifier | `mod_valve` | `heat = 0` (обнуляет тепло карт левее) | +2 тепла |
| EchoModifier | `mod_echo` | повторяет эффект следующей карты; N Эхо подряд = N+1 применений, цена карты в тепле платится один раз; Детонатор не копирует | +2 тепла за Эхо |
| ThirdShotNovaModifier | `mod_third_shot_nova` | хук `weaponFired` (каждый 3-й): взрыв 22, радиус 90 | +2 тепла |
| KillHealModifier | `mod_kill_heal` | хук `kill`: +8 HP | +3 тепла |
| KillExplosionModifier | `mod_kill_explosion` | хук `kill` (кулдаун 20): взрыв 28 урона, радиус 100 | +3 тепла |
| KillHasteModifier | `mod_kill_haste` | хук `kill`: самоналожение `haste` на 180 тиков | +2 тепла |
| FifthShotNovaModifier | `mod_fifth_shot_nova` | хук `weaponFired` (каждый 5-й): взрыв 35 урона, радиус 140 | +2 тепла |
| ThirdShotHealModifier | `mod_third_shot_heal` | хук `weaponFired` (каждый 3-й): +10 HP | +4 тепла |

Три прежних карты на использование чипа стали пассивными чипами
(`emergency_loop`, `haste_loop`, `chip_echo`) и в каталоге модификаторов
отсутствуют.

### Боевые статусы (`combat/Status.ts`)

| id | Эффект | Стаки |
|---|---|---|
| `burn` | периодический урон, 3 HP/30 тиков за стак | 5 |
| `freeze` | скорость ×0.45 за стак; снимается при получении урона | 3 |
| `shock` | урон по носителю + цепь на 3 соседей в радиусе 130 | 3 |
| `corrosion` | +12% получаемого урона за стак | 5 |
| `stun` | обездвиживает (контроллер не обновляется); любой взрыв контузит на 20 тиков | 1 |
| `slow` | скорость ×0.75 за стак | 3 |
| `mark` | +8% получаемого урона за стак | 5 |
| `haste` | скорость ×1.18 за стак (бафф от триггеров) | 3 |

`Entity.statuses`, `applyStatus/removeStatus/hasStatus/isStunned`; `StatusEffectSystem`
тикает длительности, горение и цепной шок. `PassiveEffectSystem` слушает
`entityHit`, `entityKilled`, `chipUsed`, `weaponFired` и запускает хуки
`PassiveEffect` (`src/passives/`).

У каждого статуса в `STATUS_DEFINITIONS` есть `description` и вывод
`statusEffectSummary` (числовая расшифровка) / `statusTooltip` (что это, стаки,
остаток времени). `StatusStrip` показывает ряд иконок со стаками в HUD и
инвентаре; наведение раскрывает подсказку.

### Протокол смерти (`combat/Damage.ts`, `combat/DamagePipeline.ts`, `combat/DeathCause.ts`, `combat/EntityName.ts`)

`applyDamage(target, damage, info)` (через `Entity.takeDamage`) — явный
конвейер: sanitize → `outgoingDamage` атакующего (кроме `selfDestruct`) →
множитель статусов → `incomingDamage` защитника → `beforeDamage`-хуки →
пересанитизация → броня (положительный урон не ниже 1, стат ≥ 0) → HP,
`lastDamage` и события. `freeze` снимается только если прошедший до брони
урон > 0; `damageTaken` — только при фактически снятом HP > 0. `DamageInfo`
требует явный канал
(`projectile`, `explosion`, `hazard`, `selfDestruct`, `debug`, `status` с
`statusId`) и необязательного атакующего. Каждый удар после проверки
смерти/неуязвимости обновляет `Entity.lastDamage` (`amount` после брони и
множителей статусов, `attacker`, `kind`, `statusId`, тик из `SimClock`).
Нефинитный урон не попадает в HP и сейв: `+Infinity` становится конечным
смертельным ударом, `NaN` / `-Infinity` дают 0, но причина фиксируется.
`lastDamage` не сериализуется: он живёт только до экрана итогов.

Каналы задают владельцы эффектов: снаряды и лучи — `projectile`,
`ExplosionEffect` и `FireZone` — `explosion`, `RegionHazardSystem` помечает
осколки угроз как `hazard`, статусы — `status` + `statusId`, самоподрыв
камикадзе — `selfDestruct`, отладочные команды — `debug`. `formatDeathCause`
превращает запись в сухую строку «Причина смерти: ...» (до 48 символов) или
`null`; `RunResultsWindow` показывает её только при `outcome === 'death'` и
никогда не создаёт пустой ярлык. `entityDisplayName` даёт человеческие имена
для `DeclarativeEntity`, `RegionHazard`, `Player`, NPC и манекена.

### Чипы (`items/chips/`)

| Чип | id | Кулдаун | Действие |
|---|---|---|---|
| DashChip | `dash` | 60 кадров | `speedMultiplier × 3` на короткую активную фазу; множитель снимается по таймеру и при снятии чипа (парные умножение/деление — накопления нет) |
| TeleportChip | `teleport` | 120 кадров | Мгновенный перенос к курсору |
| RebirthChip | `rebirth` | — | Пассивный: при смерти носителя управление переходит ближайшему живому **враждебному** телу (враг/босс) |
| HealChip | `heal` | 900 кадров | Мгновенно +300 HP |
| ShieldChip | `shield` | 1200 кадров | Неуязвимость на 240 кадров (парная установка/снятие флага, как у даша) |
| NovaChip | `nova` | 480 кадров | Круговой взрыв вокруг носителя (урон 40, радиус 140) через снаряд-спецификацию `explosion` |
| GrenadeChip | `grenade` | 300 кадров | Снаряд-граната к прицелу; взрыв 60 урона, радиус 90 |
| OverdriveChip | `overdrive` | 900 кадров | 5 секунд: скорость ×1.6, урон оружия ×1.3; множители снимаются по таймеру |
| PhaseNovaChip | `phase_nova` | 480 кадров | Прыжок к прицелу (до 190 px) + импульс 35 урона, радиус 80 в точке выхода |
| PurgeChip | `purge` | 600 кадров | Снимает burn/freeze/shock/corrosion/stun/slow/mark и лечит на 8 HP |
| FortifyChip | `fortify` | 900 кадров | +8 брони на 300 кадров; бонус снимается по таймеру и при снятии чипа |
| AdrenalineChip | `adrenaline` | 700 кадров | Снимает slow/freeze и накладывает `haste` на 300 кадров |
| VolleyChip | `volley` | 500 кадров | Круговой залп 8 снарядов текущего оружия (урон ×1.5); модификаторы не участвуют |
| MinefieldChip | `minefield` | 600 кадров | 4 мины-ракеты по диагоналям; урон 25, радиус 70 |
| EmergencyRepairChip | `emergency_repair` | 1000 кадров | +45 HP и само-поджог на 120 кадров |
| SiphonChip | `siphon` | 720 кадров | Снимает burn/corrosion/shock/freeze/slow/mark и обменивает каждый стак на 6 HP и 0.5 с `haste` (максимум 5 с) |
| BloodCircuitChip | `blood_circuit` | 840 кадров | Платит 15% максимального HP (не убивает) и даёт урон оружия ×1.45 на 6 с; множитель снимается по таймеру и при снятии чипа |

### ITEM_DEFINITIONS

Реестр `id → { id, kind: 'weapon'|'modifier'|'chip', name, description,
factory() }` — источник для сохранений (id), журнала (`i:`-записи), лута и
торговли. **Инвариант (проверяется юнит-тестом):** каждый предмет реестра
достиим в обычной игре — стартовый `pistol` + пулы лута регионов покрывают
все id (см. таблицу регионов в §12).

### Достижимость предметов по регионам

| Предмет | Где найти |
|---|---|
| pistol | стартовое оружие |
| shotgun | руины, город, бункер, алтарь червя, пепельные пустоши |
| laser_gun | бункер, ледяные поля, стеклянная равнина |
| flamethrower, rocket_launcher, boss_cannon | бункер |
| minigun | бункер, кристальные залы |
| railgun | кристальные залы |
| plasma_rifle | кристальные залы, пепельные пустоши |
| mod_damage_plus | руины, город |
| mod_pierce | руины, алтарь червя, ледяные поля, пепельные пустоши |
| mod_sinusoidal | руины |
| mod_multicast, mod_explosive_end | бункер, стеклянная равнина |
| mod_damage_mult | ледяные поля, стеклянная равнина, кристальные залы |
| mod_destruct | бункер |
| mod_homing | бункер, кристальные залы |
| mod_split | стеклянная равнина, пепельные пустоши |
| dash | руины, город |
| teleport | ледяные поля, стеклянная равнина, кристальные залы |
| rebirth | алтарь червя |
| heal | руины, город |
| shield | бункер, пепельные пустоши |
| nova | алтарь червя, пепельные пустоши |
| grenade | бункер, пепельные пустоши |
| overdrive | город |
| phase_nova | кристальные залы |
| purge, emergency_repair | город |
| fortify, volley, minefield | бункер |
| adrenaline | кристальные залы |
| siphon | кристальные залы |
| blood_circuit | бункер |

### Улучшения уровня (`content/upgrades.ts`)

При LEVEL UP предлагается 4 случайных уникальных варианта из пула
`LEVEL_UP_UPGRADES` (`pickLevelUpOptions(4)`): программы сознания и мутации тела
с ценой.

| id | Эффект |
|---|---|
| `weapon_damage` | Урон оружия +20% |
| `weapon_speed` | Перезарядка −12% (`fireRate × 0.88`, минимум 3) |
| `max_health` | Здоровье +60 |
| `move_speed` | Скорость движения +15% |
| `glass_cannon` | Урон +35%, максимум HP −60 (не ниже 30) |
| `berserk` | Урон +20%, максимум HP −30 (не ниже 30) |
| `plating` | Максимум HP +30, скорость −8% |
| `overclock` | Перезарядка −20%, урон −10% |
| `mutation_acid_blood` | Мутация «Кислотная кровь»: максимум HP −15%, ответная коррозия вокруг при получении урона |
| `mutation_regeneration` | Мутация «Регенерация»: максимум HP −20%, +2 HP каждые 0.5 с после 2.5 с без урона |
| `mutation_chitin` | Мутация «Хитиновый панцирь»: +5 брони, скорость −12% |

Мутации хранятся в `Entity.mutations`; повторно та же мутация не предлагается
(`pickLevelUpOptions` исключает уже полученные `mutation_<id>`).

---

## 11. Эффекты и снаряды

Базовый `Effect` (x, y, angle, source, damage, `team` источника):
`canHit(entity)` = не источник, жив, `targetable`; игрок и нейтральные
угрозы бьют по старой схеме команд, а два врага разных кланов задевают
друг друга только при вражде в матрице фракций (§16). Свои не задеваются,
взрыв камикадзе не бьёт однокланников, но может зацепить чужой клан.

| Эффект | Поведение |
|---|---|
| `BulletEffect` | Прямолинейный снаряд; урон при пересечении; гибнет о стены/по времени; `homing` — доворот курса к ближайшей цели |
| `PlasmaBall` | Наследник пули: медленный (3.5) крупный снаряд, время жизни 150 кадров, свечение; поддерживает те же флаги (pierce/wave/homing/взрыв) |
| `LaserBeam` | Неподвижный отрезок `duration` кадров; урон всем в полосе |
| `RocketEffect` | Летит, детонирует о стену/сущность/таймер; `onDeath` → EffectSystem создаёт взрыв |
| `FireZone` | Круг периодического урона (огнемёт) |
| `ExplosionEffect` | 12 кадров; на 6-м кадре урон в радиусе; радиус настраивается (дефолт 40); применяют ракеты, ExplosiveEnd, камикадзе, чип Nova (спецификация `explosion` с `radius`) |

---

## 12. Мир: регионы, генерация, структуры

### Параметры мира

- Чанк 16×16 тайлов, тайл 32 px → чанк = 512×512 px; мировые px = чанки × 512.
- Координаты регионов — в чанках **относительно чанка спавна**; раскладка
  фиксирована и одинакова во всех забегах.
- Вне прямоугольников регионов — fallback `ruins` (бесконечные руины).
- Seed забега детерминирует дома, лут и расстановку NPC; генерация рельефа
  детерминирована координатами чанка.

### REGION_DEFINITIONS — полная таблица

| id | Название | Rect (чанки x,y,w,h) | Генератор | Безопасен | Спавны (веса) | Босс | Пул лута | Тайник/чанк | Особенность |
|---|---|---|---|---|---|---|---|---|---|
| `void_core` | Пустота | `{-8,-8,16,16}` (центр) | void | ✅ | — | — | — | — | Точка спавна игрока |
| `city` | Город | `{-20,-70,40,40}` | city | ✅ | — | — | Shotgun, DamagePlus, Dash, Heal | 0.05 | Здания-ячейки, жители, торговцы, медики |
| `bunker` | Бункер | `{80,-70,40,40}` | bunker | bunker_warden | rust_grunt (4), rust_sniper (2), rust_bulwark (2), rust_overseer (1), rust_deployer (1) | — | LaserGun, Multicast(2,0.3), ExplosiveEnd, Shotgun, Flamethrower, RocketLauncher, BossCannon, Destruct, Minigun, Homing, Grenade, Shield, Fortify, Volley, Minefield, KillExplosion, KillHaste, ChipNova, HitBurn, HitCorrosion, FifthShotNova | 0.12 | Комнаты/коридоры, богатый лут; терминал питания, камеры, деплойеры, Смотритель с пилонами |
| `crystal_halls` | Кристальные залы | `{80,30,40,40}` | crystal | — | crystal_sentinel (3), glass_wisp (1) | `crystal_serpent` | Railgun, PlasmaRifle, Minigun, Homing, DamageMult, Teleport | 0.12 | Комнаты кристалла, арена змея в центре |
| `worm_altar` | Алтарь червя | `{-106,-56,12,12}` | altar | — | rust_grunt (2) | `rust_worm` | Pierce, Shotgun, Rebirth, Nova | 0.10 | Алтарь в центре региона, костры 0.06 |
| `iced_fields` | Ледяные поля | `{-230,-30,60,60}` | iced | — | ice_shard (3), frost_stalker (2) | `frost_matriarch` | LaserGun, Pierce, Frost, Teleport, DamageMult | 0.08 | Открытое поле, обломки, алтарь Иней-матери в центре |
| `glass_plain` | Стеклянная равнина | `{170,-30,60,60}` | glass | — | glass_shard (3), glass_wisp (2) | `glass_warden` | LaserGun, Multicast(2,0.3), ExplosiveEnd, Teleport, DamageMult, Split | 0.08 | Дюны, алтарь стража в центре |
| `ash_wastes` | Пепельные пустоши | `{-230,30,60,60}` | ash | — | ash_crawler (3), cinder_mite (2), scrap_hound (1) | `scrap_tyrant` | PlasmaRifle, Split, Shield, Nova, Shotgun, Pierce | 0.08 | Поле золы, алтарь тирана в центре |
| `ruins` | Ржавые пустоши | `null` (fallback) | ruins | — | rust_grunt (3), scrap_hound (2), rust_worm (0) | — | Shotgun, DamagePlus, Pierce, Dash, Sinusoidal, Heal | 0.12 | `ruinsDensity 1`, дома; червь только у `worm_altar` |

«Тайник/чанк» — `lootChance`: вероятность наземного тайника с предметом из
пула региона на загруженный чанк. Инвариант фиксирует юнит-тест: у каждого
региона с непустым пулом лута шанс больше нуля. Дополнительные поля диких
регионов: `campfireChance` (костры: руины/пепел 0.05, поля 0.04, алтарь червя
0.06) и `scavengerChance` (мусорщики: руины/пепел 0.07, поля 0.06).
`danger` (0..1) задаёт число врагов на чанк: `round(1 + danger × 2 + rng)`
(1–5) и шанс схронов при `danger ≥ 0.5`; на время забега и статы врагов он не
влияет. Значения: руины 0.35, бункер 0.5, кристальные залы 0.75, пепел 0.85,
лёд и стекло 0.9, алтарь червя 1.0.

`eliteChance` — обязательный шанс элитного врага (0..1) у каждого региона;
`enemySpawn` — кто заселяет регион: `chunks` (чанковый спавнер) или `manual`
(фичи региона; у бункера — комнатные спавнеры и патрули). `features` —
список фич региона, которые обустраивают его чанки: `void_core` —
`['void-source']`, `city` — `['city']` (и `traderIsCity: true` — городские
правила торговцев), `bunker` — `['bunker', 'wild']`, `ruins` —
`['houses', 'wild']`, остальные дикие регионы — `['wild']`.

| Регион | `eliteChance` | `enemySpawn` |
|---|---|---|
| `void_core` | 0 | `chunks` |
| `city` | 0 | `chunks` |
| `bunker` | 0.15 | `manual` |
| `crystal_halls` | 0.20 | `chunks` |
| `worm_altar` | 0.25 | `chunks` |
| `iced_fields` | 0.25 | `chunks` |
| `glass_plain` | 0.25 | `chunks` |
| `ash_wastes` | 0.20 | `chunks` |
| `ruins` | 0.05 | `chunks` |

Каждый регион имеет `name` и `description` (лор — текст записи журнала в
категории «Регионы»). `REGION_ORDER = [void_core, city, bunker, crystal_halls,
worm_altar, iced_fields, glass_plain, ash_wastes, ruins]` (конкретные
прямоугольники раньше fallback; непересечение прямоугольников проверяет
юнит-тест).

### Схема раскладки (координаты чанков)

```
  СЕВЕР (y < 0)                                x
            iced_fields            city           worm_altar        bunker
           x=-230…-170          x=-20…20        x=-106…-95        x=80…120
              y=-30…30           y=-70…-30       y=-56…-45        y=-70…-30
               ┌──────┐            ┌──────┐        ┌───┐           ┌──────┐
               │ 60×60│            │ 40×40│        │12²│           │ 40×40│
               └──────┘            └──────┘        └───┘           └──────┘
    ◄── 200 чанков ──►    void_core (СПАВН)    ◄─ 50 ─►   ◄── 100 чанков ──►
                          x=-8…8, y=-8…8
               ┌──────┐         (0,0)
               │ 60×60│  glass_plain
               └──────┘  x=170…230, y=-30…30
  ЮГ (y ≥ 30)
               ┌──────┐                                        ┌──────┐
               │ 60×60│  ash_wastes              crystal_halls │ 40×40│
               └──────┘  x=-230…-170, y=30…90    x=80…120      └──────┘
                                                 y=30…70
```

Южные регионы зеркальны северным: пепельные пустоши под ледяными полями,
кристальные залы под бункером (между ними и бункером — полоса руин).

### Генераторы чанков (`map/generation/`)

Регистрируются в `GeneratorRegistry` (@firec/map-module); каждый обслуживает
свой регион (`ChunkGenerator.canGenerate/getPriority`).

| Генератор | Регион | Описание |
|---|---|---|
| `VoidGenerator` | void_core | Ровный тёмный пол безопасной пустоты |
| `RuinsGenerator` | ruins | Процедурные руины (плотность `ruinsDensity`); штамповка домов |
| `CityGenerator` | city | Сетка ячеек `CELL_TILES = 64` (4×4 чанка): здания с дверями (`DOOR_WIDTH = 4`), дороги |
| `BunkerGenerator` | bunker | Сетка комнат `ROOM_TILES = 32`, коридоры, двери 4, внешние ворота (`GATE_HALF = 4`); прямоугольник берётся из региона тайла — базовый класс для «комнатных» регионов |
| `CrystalHallsGenerator` | crystal_halls | Наследник бункера: та же сетка комнат + открытая арена с кольцом-подиумом в центре (алтарь Кристального змея) |
| `IcedFieldsGenerator` | iced_fields | Открытое поле: ровный пол + детерминированные скопления обломков (базовый класс для открытых полей) |
| `GlassPlainGenerator` | glass_plain | Стеклянные дюны + алтарная платформа стража в центре |
| `AltarRegionGenerator` | worm_altar | Ровная площадка + кольцо-подиум в центре |
| `AshWastesGenerator` | ash_wastes | Поле золы (густые скопления обломков 1–5 на чанк) + платформа алтаря Скрепного тирана в центре |
| `structures.ts` | — | Общие штампы: кольцо алтарной платформы (Chebyshev) и пр. |

### Тайлы и реестр блоков (`src/map/Types.ts`)

Единственный источник правды о блоках — `TileRegistry`. Один id — одно
определение: `name`, `passable`, `opaque`, `visual`. Регион, чанк и координата
на выбор текстуры не влияют: `TILES.FLOOR` везде рисуется вариантами
`images/floor_3..6.png`, `TILES.WALL` — `images/walls.png` (раскладка
`blob47`).

| `kind` | Что это | Формат файла |
|---|---|---|
| `sprite` | одна текстура на все клетки | PNG 32×32 |
| `random` | набор текстур, вариант стабильно выбирается по seed чанка и клетке | PNG 32×32 каждый |
| `autotile` (`layout: 'edge16'`, по умолчанию) | атлас 4×4, вариант по соседям N/E/S/W (биты 1/2/4/8) | PNG 131×131: 4 ячейки 32 px + зазор 1 px |
| `autotile` (`layout: 'blob47'`) | blob-атлас 8×6: 47 вариантов по 8 соседям с внутренними углами + запасная ячейка | PNG 263×197: 8×6 ячеек 32 px + зазор 1 px |

`getTileTextures()` собирает пути из реестра, `GameFactory` грузит их через
`Engine.loadImages`, а провайдер выбирает текстуру или `spriteRect`.
Отдельного списка картинок в фабрике нет: новый блок с текстурой
подхватывается сам. `random` детерминирован: после перезагрузки и из сейва
рисунок на той же клетке остаётся прежним, а между кадрами не мигает.
`floor_0..2` — старые рунные тайлы зданий, они удалены: у `TILES.BUILDING`
теперь своя текстура.

Автотайлы:

- Таблицы раскладок — `src/map/autotileLayouts.json`: сетка, признак
  использования углов и массив ячеек с битовыми масками соседей
  (`N, NE, E, SE, S, SW, W, NW`; `null` — запасная ячейка). Новая
  раскладка с тем же правилом соседей добавляется записью в JSON.
- `src/map/autotile.ts` — чистая логика: канонизация маски, сборка по
  `isSame(dx, dy)`, выбор ячейки и размер атласа. `GameFactory` только
  передаёт ей мир и движок.
- `blob47`: угловой бит учитывается только при обеих прилегающих
  сторонах; все 256 сырых масок сводятся к 47 каноническим. Раскладка
  ячеек по маскам — в `autotileLayouts.json` и шаблоне
  `docs/templates/autotile-blob47-labeled.png`.
- Шаблоны для рисования — `docs/templates/` (`autotile-edge16-*` и
  `autotile-blob47-*`: labeled-схема и чистый атлас), пересборка —
  `npm run templates:autotile`, подробности в `docs/templates/README.md`.
- `images/walls.png` — атлас `blob47` 263×197 из 47 уникальных ячеек в
  раскладке из `autotileLayouts.json`; запасная ячейка `(1, 5)`
  прозрачна.

Добавить блок (в том числе из мода) — одна запись до создания игры:

```ts
import { registerTile } from './src/map/Types';

const GLASS = registerTile({
	name: 'glass',
	passable: false,
	opaque: false,
	visual: { kind: 'sprite', texture: 'mods/my-mod/glass.png' },
});
// Дальше используйте GLASS в генераторе или кисти админки.
```

`id` можно не указывать — реестр выдаст следующий свободный. Явный `id`
нужен только для стабильных встроенных блоков (`TILES.*`). Путь к текстуре —
относительно корня игры, поэтому мод может положить PNG рядом с собой.
Варианты случайного замощения: `{ kind: 'random', textures: [...] }`.
Атлас для нового автоблока: `{ kind: 'autotile', texture: 'mods/my-mod/pipe.png' }`
(edge16, 131×131) или `{ kind: 'autotile', texture: '...', layout: 'blob47' }`
(263×197). Неизвестный `layout` реестр отвергает при регистрации.

Палитра `RegionPalette { fog }` теперь хранит только цвет метки региона в
HUD. Полы и стены от региона не зависят.

### Дома руин (`map/structures/houses.ts`)

«Восстановленные дома» — безопасные структуры с торговцами и поселенцами.

| Константа | Значение | Смысл |
|---|---|---|
| `BLOCK_CHUNKS` | 8 | Блок размещения = 8×8 чанков = 128×128 тайлов |
| `HOUSE_W × HOUSE_H` | 12 × 10 | Размер дома в тайлах |
| `HOUSE_CHANCE` | 0.45 | Шанс дома на блок (детерминированно от seed) |
| Отступ | 8…(128−размер−8) | Положение дома в блоке |

API: `houseOfBlock(bx, by, runSeed)`, `housesForChunk(chunkX, chunkY, runSeed)`
(дома, пересекающие чанк, включая соседние блоки), `houseWallAt(house, gx, gy)`
(контур — стена; **дверь** — 2 тайла в центре южной стены),
`houseInterior(house)` (внутренность с отступом 1 тайл).

### RegionFeatureSystem — фичи по загрузке чанков

`RegionFeatureSystem` — координатор: на первом обустройстве чанка ставит
алтарь по `region.bossDefId` (если он есть и ещё не использован), затем
вызывает обработчики фич из `region.features` в порядке объявления. Каждая
фича — отдельный класс в `src/systems/region-features/` (`HousesFeature`,
`CityFeature`, `BunkerFeature`, `VoidSourceFeature`, `WildFeature`);
поведение региона задаётся данными, а не строковым id. Безопасные зоны
дома пишутся в `SafeZoneRegistry`, окна и награды — в
`RegionFeatureInteractions`.

| Фича | Правило |
|---|---|
| Дома (ruins) | Каждый дом регистрируется один раз: 1–2 поселенца (±96/±64 px от центра), торговец с шансом **60%**, медик с шансом **35%**; безопасная зона `HOUSE_SAFE_RADIUS = 256` в `SafeZoneRegistry`. В южном проёме — `Door` 2×1 (`ruins_door_X_Y`, открыта по умолчанию), внутри у угла — `Note` (`ruins_note_X_Y` из `NOTE_DEFINITIONS.ruins_house`) |
| Ячейки города | Якорный чанк (1,1) каждой сетки 4×4: здание с шансом **55%**, 1–2 жителя (±256 px), торговец с шансом **50%**, медик с шансом **25%**. В верхней стене — `Door` 4×1 (`city_door_X_Y`, открыта), под ней рычаг `Switch` (`city_switch_X_Y`, канал той же двери, включён), снаружи над проёмом — `Note` (`city_note_X_Y`, `NOTE_DEFINITIONS.city_notice`) |
| Ворота бункера | При первой загрузке чанка бункера — 4 внешние створки `Door` (`bunker_gate_north/south/west/east`) в проёмах `bunkerGateRects`, закрыты по умолчанию, открываются по E |
| Питание бункера | Терминал (`PowerTerminal`) в центре, рядом `Switch` (`bunker_power_lever`, канал `bunker_power`: рычаг включает и выключает питание; при выключении реле `BunkerAlarm` поднимает тревогу на 900 тиков) и `Note` (`bunker_memo`, «Памятка смены»). Терминал гасит тот же канал через рубильник |
| Алтари | В центральном чанке региона с `bossDefId`, один на регион; `Altar(bossDefId)` + катсцена призыва. Исключений по id региона нет |
| Тайники лута | Во всех несейфовых регионах с непустым пулом и `lootChance` (0.05–0.12 на чанк): пикап случайного предмета из пула региона в проходимой точке чанка (до 10 попыток) |
| Торговцы | `Trader` с 3 предложениями из `region.loot`; открытие окна → `n:trader` в журнал |
| Медики | `Medic` в домах и городе: полное лечение по E, перезарядка 900 кадров; встреча/лечение → `n:medic` в журнал |
| Брокер и контракт | В центральном чанке города — `ContractBroker` (один на город): выдаёт контракт на чёрный ящик, принимает его и выдаёт награду. Окно — `ContractWindow`, запись журнала `n:broker`. После сдачи контракта других предложений у брокера нет |
| Городские службы | Рядом с брокером (центральный чанк города): `Mechanic` (`RepairWindow`: ремонт тела и укрепление корпуса за лом) и `Salvager` (`SalvageWindow`: разбор вещей за лом). Записи журнала `n:mechanic` и `n:salvager` |
| Чёрный ящик | Если контракт взят, в зале Смотрителя (центральный чанк бункера) появляется `BlackBox`; забор по E переводит контракт в `box_taken`, после сдачи — `completed`. Постановка идемпотентна: ящик появляется и сразу после принятия контракта, если бункер уже был пройден |
| Комнаты бункера | В каждой комнате (2×2 чанка, кроме арены) стоят `BunkerSpawner` (частный случай общего `Spawner` с каналами `bunker_power` и `bunker_alarm`: активен только при питании и тревоге) и один патрульный из `region.spawns`; патрульный появляется при заселении чанка и мешает обойти камеры. `debugStats.spawners/patrols` |
| Источник | В центральном чанке Пустоты стоит `Source`. Подписи и готовность берутся из `RunGoal` (`MEMORY_GOAL`): пока фрагментов меньше трёх, он молчит и подсказывает, сколько не хватает; со всеми открывается и эмитит `runVictory`. Запись журнала `n:source` |
| Схрон глубины | В регионах с `danger ≥ 0.5` каждый чанк с шансом `danger × 0.06` получает `ScrapCache`: `round(8 + danger × 24)` лома (минимум 10). Вскрывается по E, сразу зачисляет лом и помечает ключ `chunk:cache` в состоянии мира, чтобы не возрождаться после загрузки |
| Мусорщики | Бродячий NPC (`scavenger`, ai settler) в диких регионах с `scavengerChance`; journal-запись открывается сканом встреч |
| Костры | `Campfire` в диких регионах с `campfireChance`: лечит команду player на 1 HP/30 кадров в радиусе 130 px |
| Регион в журнале | Смена региона управляемой сущностью → `unlockRegion` + объявление названия (FloatingText + метка HUD) |
| Скан встреч | Раз в 30 кадров: сущности с `definition.journal` (и медики) в радиусе 900 px от игрока открывают свою запись журнала (так открываются поселенцы и мусорщики — они спавнятся вместе с чанком, часто дальше 900 px от игрока) |
| debugStats | `{ chunks, houses, traders, settlers, altars, loot, medics, scavengers, campfires, terminals, cameras, spawners, patrols, brokers, blackBoxes, mechanics, salvagers, sources, doors, switches, notes }` → `__debug.zoneStats()` |

Интерактивные объекты (`src/entities/Door.ts`, `Switch.ts`, `Note.ts`,
`TeleportPad.ts`, `Spawner.ts`) — обычные `Entity` + `Interactable`/`MechanismSink`
с `persistent = true`, общие для основного мира и песочницы:

- `Door` перекрывает проём тайлами `WALL`/`FLOOR` (без `tileDeltas`), не
  закрывается, если в проёме стоит живое тело; состояние — в
  `WorldStateService.doors` по ключу. Дверь без `channel` открывается по E;
  дверь на канале (`city_door_*`, двери лаборатории) — потребитель
  `MechanismSink`: повторяет уровень сигнала и клавишей E не предлагается
  (`canInteract() === false`).
- `Switch` — рычаг или кнопка; рычаг по E переключает уровень и пишет его в
  `WorldStateService.switches`, вещая сразу во все каналы `channels` (одиночный
  `channel` — первый из них); кнопка запускает импульс на `impulseTicks`
  (по умолчанию 120 тиков, таймер в `update()`, повторное нажатие
  перезапускает без сложения, состояние в сейв не пишется). `onChange` — для
  внешних эффектов, не для сети.
- `Note` ссылается на текст из `src/content/notes.ts`; по E отмечает
  прочтение (`readNotes`) и открывает `NoteWindow` (пустой текст окно не
  открывает).
- `TeleportPad` по E переносит тело в целевую точку; с `channel` —
  потребитель сети (работает только при сигнале), без канала всегда активен;
  в `update()` после загрузки чанка безопасно сдвигает плиту и перенесённое
  тело на ближайший проходимый тайл.
- `Spawner` — активный спавнер-сущность: выпускает врагов вокруг себя
  (`spawnEnemy`, по умолчанию радиус 48–140 px, до 8 попыток по проходимым
  точкам), пока активен, игрок ближе `activationRadius` (420 px) и выполнено
  `canSpawn()`. Держит до `maxAlive` (4) живых врагов в `countRadius`
  (280 px), пауза между появлениями `intervalTicks` (90 тиков), при лимите
  повтор через `limitRetryTicks` (30). С `channel` — потребитель
  `MechanismSystem` (несколько спавнеров могут сидеть на одном канале; можно
  задать несколько `channels` — сработают только все сразу); без канала
  активен по умолчанию. `BunkerSpawner` — частный случай с каналами
  `bunker_power` и `bunker_alarm`.

---

## 13. UI: canvas-фреймворк и окна

### Фреймворк (`ui/`)

- **Component** — база: позиция/размер, `getText()`, `getGlobalPosition()`, render.
- **Container** (+ `AbsoluteContainer`, `VerticalLayout`, `HorizontalLayout`).
- **ScrollView** — переиспользуемая прокручиваемая область: фиксированный
  вьюпорт, произвольный контент (`setContent`), колесо, перетаскиваемый
  ползунок и свайп пальцем по контенту (порог 8 px, после свайпа отпускание
  не засчитывается как клик), обрезка по вьюпорту. Своих DOM-слушателей не
  вешает: колесо приходит из `MouseInput` и «съедается» только над вьюпортом,
  поэтому камера мира не зумится под списком. Контент вне области получает
  «мёртвую» мышь.
- **Компоненты**: `Button` (текст/hover/click), `Label`, `ItemSlot` (слот
  предмета с тултипом), `Tooltip`, `Crosshair`.
- **Window** — корневой контейнер с фоном/заголовком (`title`), `autoSize()`,
  `centerWindow()`, флаг **`causesPause`** (модальность), `update(mouse)`,
  `render(ctx)`.
- **ScreenManager** — стек окон + HUD: `pushWindow/popWindow/openWindow/
  closeWindow/getWindows/getTopWindow`, `isGamePaused()` (у любого окна
  `causesPause`); ввод мыши получает **только верхнее окно** (перекрытые
  окна обновляются с «мёртвой» мышью и не ловят клики сквозь стек); рендер:
  затемнение `#0008` под стеком, окна снизу вверх, подсказка при наведении.
  В сенсорном режиме (`setTouchMode`) всплывающие подсказки не показываются:
  курсора-наведения на телефоне нет.

### Сенсорное управление (`components/TouchControls.ts`)

Слой рисуется на канвасе вместе с HUD, без DOM и CSS. Слушает `touchstart/
touchmove/touchend` на канвасе, координаты переводит в буфер канваса.
Геометрия считается чистой функцией
`computeTouchMetrics(width, height, interactVisible)`. Высота страницы задаётся
через `--app-height` из `visualViewport` (`Engine.resize`), поэтому адресная
строка и системная панель телефона не обрезают нижний край.

- **Правый нижний угол** — закреплённый пад «огонь + цель»: пока палец отклонён,
  пишется прицел и `mouse.pressed`; мёртвая зона 18% хода. Рядом дуга под
  большой палец: сверху рывок (удержание), слева кнопка чипа и сумка.
- **Левый стик плавающий**: постоянной ручки нет, стик рождается ровно под
  пальцем в левой половине (ниже 28% высоты) и исчезает после отпускания.
  Восемь направлений, мёртвая зона 18% хода.
- **Чипы**: одна кнопка. Тап — применить текущий слот, удержание 330 мс —
  панель пяти слотов (тап или перетаскивание на слот применяет его и делает
  текущим), свайп по кнопке — перебор занятых слотов. Текущий слот хранится в
  `localStorage` (`rogue.touch.chipSlot`); если слот опустел, берётся первый
  занятый. Панель живёт 4 секунды после отпускания.
- **Сумка** отправляет `InputAction.Inventory` и открывает `InventoryWindow`:
  мир замирает, как на ПК, но кнопка не спрятана в меню паузы. **Пауза** —
  отдельная кнопка `II` сверху по центру.
- **`E` контекстная**: кнопка появляется только когда рядом объект
  (`interactLabel`) или предмет (`Подобрать: …`), и подпись обрезается по
  ширине. HUD в тач-режиме эти подсказки не дублирует
  (`setTouchControlsActiveGetter`).
- Слой включается только после настоящего касания. На компьютере с тачскрином
  (Firefox сообщает `maxTouchPoints > 0`) управление не появляется, пока экран не
  тронули; первое нажатие мыши или клавиши снова его прячет. `?touch=1`
  включает принудительно, `?touch=0` выключает.
- Ввод не дублирует контроллеры: стик вызывает `InputMapper.setVirtualDown`,
  кнопки — `pressVirtual`, прицел пишется в `MouseInput`. `InputMapper.update()`
  сбрасывает одноразовые нажатия раз в кадр, `clearVirtual()` — при паузе,
  открытии окна, смене ориентации и потере фокуса.
- Вне забега (меню, окна) слой не рисуется, а касание становится мышью —
  так выбираются пункты меню, кнопки и ползунки.
- `getControlsInset()` отдаёт высоту занятой снизу зоны в координатах
  канваса: HUD поднимает над ней подсказку об опасном обломке; при видимой
  кнопке `E` отступ считается от неё, чтобы текст не ложился на кнопку.

### Адаптивные окна

- `MainMenuWindow` сжимает отступы и кнопки при высоте < 560 px.
- `SettingsWindow` и `StatsWindow` держат заголовок и кнопку «Назад»
  закреплёнными, а содержимое — в `ScrollView` (свайп на телефоне).
- `JournalWindow` при ширине < 620 px переходит в одноколоночный режим:
  вкладки в две строки, список и карточка открываются по очереди
  («← К списку»).
- `InventoryWindow` при высоте < 560 px уменьшает слоты, а чипы
  раскладывает сеткой 3×2, чтобы кнопка «Закрыть» осталась на экране.
- `CutsceneWindow` прижимается к низу, растёт вверх и уменьшает шрифт
  16→14→12 px, пока текст не влезет.
- `HudScreen` при `canvas.width < 700 || canvas.height < 560` переходит в
  компактный режим: чипы рядом сверху справа, HP — горизонтальной полосой,
  оружие и статусы — справа, низ экрана свободен под стики.

### Окна (16)

| Окно | causesPause | Содержание |
|---|---|---|
| `MainMenuWindow` | ✅ | «РУИНЫ ПУСТОТЫ»: Новый забег / Продолжить… / Журнал / Статистика / Настройки |
| `SlotPickerWindow` | ✅ | 3 слота (дата, уровень, время); режимы «загрузка» (из меню) и «запись» (из паузы) |
| `PauseWindow` | ✅ | Продолжить / Сохранить… / Журнал / Статистика / Настройки / Выйти в меню |
| `JournalWindow` («Журнал смотрителя») | ✅ | Вкладки: Враги / Боссы / NPC / Предметы / **Регионы**; неоткрытые записи — «???»; бейдж «• новое»; прокручиваемые списки на `ScrollView`; подфильтры предметов (все/оружие/модификаторы/чипы); прокручиваемая карточка с лором, техническими данными и расшифровкой статусов; при ширине < 620 px — одноколоночный режим «список → карточка» |
| `StatsWindow` | ✅ | Статистика забега + мета (тики → мм:сс); содержимое в `ScrollView`, «Назад» закреплена снизу |
| `SettingsWindow` | ✅ | Ремап клавиш, мин. зум, дальность рендера, тумблеры HUD, debug-оверлей, режим активации Dash-чипов (последовательно/параллельно) |
| `RunResultsWindow` («Забег завершён») | ✅ | Показатели забега; исход `death` / `victory` / `exit`: заголовок и текст победы приходят из `RunGoal`; при смерти — непустая строка причины из `lastDamage` (только для `death`); Новый забег / В главное меню |
| `TradeWindow` | ✅ | Бартер 1:1 без валюты: прилавок (3 предложения, в городе до 5 по репутации) → выбор → ряд предметов игрока **того же типа** → обмен слотами; эмитит `barterCompleted { offerId, playerId }`; закрывается кнопкой «Закрыть» |
| `RepairWindow` | ✅ | Ремонт тела за лом (цена от недостающих HP) и покупка укрепления корпуса (+5% max HP, цена растёт); показывает баланс, число укреплений и скидку репутации |
| `SalvageWindow` | ✅ | Скупка добычи: прокручиваемый список оружия/модификаторов/чипов с ценой в ломе, кнопка «Сдать»; после продажи последнего ствола выдаёт табельный пистолет |
| `CutsceneWindow` | ✅ | Реплики катсцен (призыв босса и пр.), далее — клик/E; окно прижато к низу, растёт вверх, шрифт 16→14→12 px |
| `LevelUpWindow` | ✅ | Выбор 1 из 3 улучшений уровня; окно, открытое при зажатой ЛКМ, блокирует ввод до отпускания — случайный выбор под курсором исключён |
| `InventoryWindow` | — | Tab: оружие/модификаторы/чипы, 3 колонки, интерактивные слоты (перестановка, снятие), ряд статусов с подсказками, список полученных мутаций тела; при высоте < 560 px слоты меньше, чипы — сеткой 3×2 |
| `AdminWindow` («Админ-панель полигона») | — | F9 (только `?playground`): живой инструментарий — см. §19; игру **не** ставит на паузу |
| `PickupWindow` | ✅ | Выбор слота для подбираемого предмета; лор, технические данные и расшифровка статусов рядом со слотами |
| `NoteWindow` | ✅ | Записка/табличка/терминал: заголовок, непустые абзацы текста в `ScrollView` (колесо, свайп, ползунок), кнопка «Закрыть»; `Esc` закрывает верхнее окно. Пустой текст окно не открывает |
| `HudScreen` | — | Полоса опыта сверху; HP + чипы справа внизу; иконки статусов с тултипами; оружие + модификаторы слева внизу; метка региона, лом и счётчик цели забега; подсказка `[E] <label>`; прицел; debug-оверлей (FPS/чанки); при ширине < 700 px или высоте < 560 px — компактный режим (чипы рядом сверху, горизонтальная HP-полоса, низ свободен под тач) |

---

## 14. Оболочка: меню, сейвы, журнал, статистика, настройки

### Поток игры

```
[без параметров] → ГЛАВНОЕ МЕНЮ (attract-камера: круг R=6200 px, 0.0016 рад/тик;
                   симуляция стоит, мир грузится вокруг камеры)
   ├─ «Новый забег»   → ?run=new   → новый seed, спавн в Ядре Пустоты
   ├─ «Продолжить…»   → SlotPickerWindow → ?slot=N → мир из seed сейва
   └─ «Журнал» / «Статистика» / «Настройки» → окна поверх меню
[в забеге]
   ├─ Esc → PauseWindow (пауза симуляции)
   │     ├─ «Сохранить…» → SlotPickerWindow (запись в слот 1..3)
   │     └─ «Выйти в меню» → меню
   └─ смерть без чипа Rebirth → flow 'ended' → RunResultsWindow
         ├─ «Новый забег» → ?run=new
         └─ «В главное меню» → меню (мета сохранена)
```

### Журнал (категории и id)

| Категория | Префикс id | Источники записей |
|---|---|---|
| Враги | `e:` | `ENTITY_DEFINITIONS` с `journal: 'enemy'` |
| Боссы | `e:` | `ENTITY_DEFINITIONS` с `journal: 'boss'` |
| NPC | `n:` | `journal: 'npc'` (поселенец, мусорщик) + статические записи `n:trader`, `n:medic` |
| Предметы | `i:` | `ITEM_DEFINITIONS` |
| Регионы | `r:` | `REGION_DEFINITIONS` (порядок `REGION_ORDER`) |

Непрочитанные записи хранятся в `journalNew` (мета) и помечаются бейджем
«• новое» до первого открытия в окне журнала.

### Мета-прогресс (`jsrl.meta.v1`)

`journal[]`, `journalNew[]`, `stats { runs, runsEnded, totalKills,
totalDeaths, bestRunTicks, totalTrades, totalPickups, bossesKilled }`.

### Сохранения

См. `SaveData` в §6. Сохраняются: текущее управляемое тело (после вселения —
его `definitionId`), позиция/HP/инвентарь, уровень и опыт сознания, лом и
купленные укрепления корпуса, статистика забега, seed мира и дельты мира
(`WorldStateService`: использованные алтари, подобранные тайники, изменённые
прилавки торговцев, отключённое питание и остаток тревоги бункера, этап контракта на чёрный
ящик, сломанные стены), выброшенные предметы и сущности по чанкам (враги,
элита, боссы, поселенцы). Загрузка воссоздаёт мир из seed, накладывает
дельты и возвращает в загруженные чанки их живых обитателей.

---

## 15. События (EventBus)

Типизированная шина: `on(name, listener): Unsubscribe`, `emit(name, data)`.

| Событие | Payload | Эмитент | Подписчики |
|---|---|---|---|
| `entityKilled` | `{ killer, victim }` | `DamagePipeline` (только при attacker) | ProgressionSystem, JournalService, StatsService, PassiveEffectSystem, GameFactory (лом, репутация, фрагменты) |
| `weaponFired` | `{ source, specs: ProjectileSpec[] }` | `Weapon.fire` и чипы | EffectSystem, PassiveEffectSystem, CombatFeedbackSystem |
| `weaponRecoil` | `{ source, fromX, fromY, toX, toY, distance }` | `Weapon.fire` (после смещения отдачей) | CombatFeedbackSystem, AudioService, GameFactory (тряска камеры) |
| `entityHit` | `{ source, target, damage }` | `Effect.applyStatuses` | PassiveEffectSystem, CombatFeedbackSystem |
| `entityDied` | `{ entity }` | `DamagePipeline` (всегда при смерти) | CombatFeedbackSystem, ChunkEntityService (память о погибших NPC); перерождение — `death`-хук `RebirthChip` |
| `attackTelegraph` | `{ x, y, angle, ticks, color? }` | TurretController (замах турели/босса) | CombatFeedbackSystem |
| `bossWindow` | `{ x, y, stage, ticks }` | TurretController (окно уязвимости босса) | CombatFeedbackSystem |
| `chipUsed` | `{ entity, chipId }` | `Inventory.useChip` | PassiveEffectSystem |
| `cutsceneStart` | `{ lines: string[] }` | Altar | CutsceneSystem |
| `itemPicked` | `{ item, by }` | PickupSystem | JournalService, StatsService |
| `barterCompleted` | `{ offerId, playerId }` | TradeWindow (offerId — отданный торговцу, playerId — полученный) | JournalService, StatsService |
| `contractCompleted` | `{ rewardId }` | RegionFeatureSystem | ChoiceGateSystem, GameFactory (репутация) |
| `levelUpChoice` | `{ entity, upgradeId, label, source }` | ProgressionSystem, ChoiceGateSystem | ChoiceGateSystem |
| `lootPicked` | `{ key }` | PickupSystem (тайник с устойчивым ключом) | RegionFeatureSystem → WorldStateService |
| `runVictory` | `{}` | RegionFeatureSystem (открытый Источник) | GameFactory (итоги победы) |

---

## 16. Фракции и боевая модель

- `Team = 'player' | 'enemy' | 'neutral'` — базовая команда для целей и
  союзников; `areHostile(a, b) = a !== b` остаётся для админ-панели и
  перерождения.
- `FactionId` (`content/factions.ts`) — клан: `player`, `town`, `wild`,
  `rust`, `crystal`, `glass`, `frost`, `ash`, `scrap`. У сущности есть
  `Entity.faction`, у определения — `EntityDefinition.faction`; без метки
  союзники игрока получают `town`, остальные — `wild`.
- `areFactionsHostile(a, b)` — симметричная матрица вражды. Свой клан не
  бьёт своих; город и «без знамени» не воюют первыми. Ржавые враждуют с
  кристаллами и скрепью, стеклянные — с кристаллами и пепельными, иней — с
  пепельными. Поэтому в кристальных залах, пепельных пустошах и руинах
  кланы дерутся между собой, а не только с игроком.
- `Effect.canHit`: цель жива, `targetable`, не источник. Игрок и
  нейтральные угрозы сохраняют старые правила команд; два врага разных
  кланов задевают друг друга только при вражде по матрице. Урон по
  однокланникам невозможен, но взрыв камикадзе может зацепить чужой клан.
- FSM-враг раз в 24 кадра выбирает ближайшую враждебную цель (игрок
  приоритетнее ×0.8); удар чужого клана запоминается как личная обида на
  300 кадров. Туррели и черви по-прежнему целятся в управляемую сущность,
  но получают урон от чужих кланов.
- `Entity.takeDamage(damage, attacker?)` → при смерти `entityKilled` (если
  attacker) + `entityDied`; фиксирует `lastAttacker` (аггро FSM по урону).
  Плоская броня `armor` вычитается из каждого попадания, но урон не ниже 1:
  щитоносец гасит мелкую дробь, крупные снаряды пробивают.
- Враги используют те же статусы, что и игрок: `ice_shard` морозит, `frost_stalker`
  и `frost_matriarch` бьют холодом, `ash_crawler` и `scrap_tyrant` поджигают,
  `rust_sniper` метит, `glass_wisp`/`crystal_sentinel` бьют шоком, `rust_worm`
  разъедает коррозией. Статусы накладываются через `loadout.modifiers` и
  наследуются взрывами ракет.
- Флаги: `invulnerable` (debug), `persistent` (не удаляется Cleanup).

---

## 17. Прогрессия и уровни

- Опыт за убийство (только если убийца — управляемая сущность):
  rust_grunt 5, glass_wisp 4, glass_shard 6, ice_shard 6, frost_stalker 6,
  scrap_hound 4, ash_crawler 7, cinder_mite 3, rust_sniper 8,
  crystal_sentinel 8;
  боссы: rust_worm 120, glass_warden 100, crystal_serpent 130,
  scrap_tyrant 150, frost_matriarch 140, bunker_warden 220.
- Порог уровня: `experienceToNext = level × 100`.
- LEVEL UP → `LevelUpWindow` (пауза) → 1 из 3 случайных улучшений (§10).
- Уровень/опыт сохраняются в слот и восстанавливаются при загрузке.

---

## 18. Ввод и управление

### InputAction и дефолтные биндинги

| Действие | Клавиши по умолчанию |
|---|---|
| MoveUp / Down / Left / Right | W/S/A/D + стрелки |
| Dash | ShiftLeft / ShiftRight (нужен чип `dash`) |
| Chip1…Chip5 | 1…5 (Chip1 дублирует Q) |
| Interact | E (подбор, торговля, алтарь, реплики катсцен) |
| Inventory | Tab |
| Fullscreen | F12 |
| Admin | F9 — админ-панель полигона (доступна только при `?playground`) |

- `InputMapper.rebind(action, keys)` / `getBindings()`; переопределения
  хранятся в `settings.bindings`, применяются при старте; SettingsWindow
  даёт UI ремапа («нажмите клавишу»).
- Виртуальный ввод: `setVirtualDown(action, down)`, `pressVirtual(action)`,
  `clearVirtual()`; одноразовые нажатия живут до `update()` текущего кадра.
- Мышь: ЛКМ — выстрел (в top-down — к курсору с учётом зума и камеры; в
  танковой схеме — вдоль корпуса), колесо — зум. На тач-экране те же действия
  приходят из `TouchControls`, поэтому контроллеры не знают о способе ввода.

### Схемы управления телами (`controlScheme`)

| Схема | Тела | Управление |
|---|---|---|
| `topdown` (дефолт) | Игрок | WASD — движение, ЛКМ — выстрел к курсору |
| `tank` | rust_worm, glass_warden (после перерождения) | W/S — ход вдоль курса, A/D — поворот (0.05 рад/кадр), ЛКМ — выстрел вдоль курса |

---

## 19. Отладка: __debug-хуки и playground

### `window.__debug` (только `?playground` / `?debug`)

| Хук | Назначение |
|---|---|
| `getControlled()` | Текущая управляемая сущность |
| `entityWorld` | Контейнер сущностей (`.all`) |
| `entityFactory` | Конвейер (`spawn(defId,x,y)`, `spawnBoss(...)`) |
| `regionMap` | `regionAtWorld/regionAtChunk` |
| `screenManager` | Стек окон (`getWindows()`, `isGamePaused()`) |
| `worldService` | Фасад мира (тайлы, LOS) |
| `housesAt(cx, cy)` | Дома, пересекающие чанк |
| `zoneStats()` | `{ chunks, houses, traders, settlers, altars, loot, medics, scavengers, campfires, terminals, doors, switches, notes, …, hazards }` |
| `journalUnlocked()` | Открытые id журнала |
| `giveChip('dash')` / `giveItem('damage_plus'\|'pierce')` | Выдача тестовых предметов |
| `setInvulnerable(bool)` | Неуязвимость управляемого (debug-сцена) |
| `forceDeath()` | Мгновенная смерть (debug-сцена; игнорируется при invulnerable) |
| `tileAt(px, py)` | id тайла в мировых координатах |
| `openAdmin()` / `closeAdmin()` | Открыть/закрыть админ-панель (только `?playground`) |
| `timeControl` | Управление временем песочницы (`scale`, `frozen`, `toggleFrozen()`, `requestStep()`, `cycleScale()`, `reset()`) |

### Playground (`?playground`)

Песочница — отдельный режим-конструкт, не часть обычного забега. Карта
живёт в `RegionMap` через overrides (`PLAYGROUND_REGION_RECTS`,
`PLAYGROUND_LAB_RECT`, `PLAYGROUND_FALLBACK_REGION` в `src/debug/playground.ts`):

- **Лаборатория** — в центральном fallback-регионе `void_core`, чанки
  `LAB_CHUNK_BOUNDS = {-4, -3, 10×6}`, центр — тайл `(0, 0)`. Планировка
  (`LabLayout.ts`, 16 комнат и 15 коридоров): спавн-двор, база, арсенал,
  кладовая, зверинец, арена, комната отдыха, стрельбище, комната регионов,
  крыло телепортов, секретная комната и комната механизмов с четырьмя
  стендами-ячейками и стендом активного спавнера. Внутри — 8 дверей
  (`lab_base`, `lab_armory`, `lab_secret` и 5 стендов механизмов) с рычагами,
  10 записок/терминалов, плита прибытия, 9 плит-порталов, плита-стенд с
  каналом и спавнер-стенд с рычагом. Тайлы —
  `TILES.FLOOR`/`TILES.WALL` (генератор `LabGenerator`, приоритет 10 в
  песочнице), Источник стоит в центре лаборатории.
- **Девять дальних зон** по `REGION_ORDER`: `{ x: 1000·n, y: 1000, w: 500,
  h: 500 }` чанков (выровнено на 4 и 2 чанка). Каждый регион окружён
  периметром из стены (`RegionMap.isPlaygroundPerimeterTile` в
  генераторах). В центре зоны — плита возврата в лабораторию; попадание —
  из крыла телепортов. Внутри работают обычные генераторы и спавны региона.

Наполнение (`populatePlayground`, без таймеров и катсцен):

- арсенал — пикапы всех предметов реестра (12 стволов, 27 модификаторов,
  17 чипов), зверинец и арена — рядовые враги по видам, манекены и алтари
  боссов, стрельбище — манекены, комната отдыха — костры и медики;
- NPC города (поселенцы и мусорщик) — в соответствующей зоне; смерть не
  заканчивает сессию: тело возвращается на точку входа с полным HP;
- плиты переносят тело по E; если целевая точка в стене или чанк ещё не
  загружен, плита и тело безопасно сдвигаются на ближайший проходимый тайл.

Изоляция: `?playground` не читает и не пишет слоты сохранений и
`MetaStorage` (журнал и статистика живут в памяти вкладки), в паузе нет
пункта «Сохранить…», счётчик запусков не растёт. Детерминированный
перезапуск — `?playground&seed=N`.

### Админ-панель полигона (F9, `AdminWindow`)

Полный инструментарий debug-сцены: окно **не ставит игру на паузу**, все
правки применяются к живому миру мгновенно. Числовые параметры правятся
кнопками-степперами «−/+» (текстового ввода на канвасе нет). Строка «Цель»
выбирает объект правок: управляемая сущность, ближайший враг, торговец,
медик, алтарь, босс или цикл по всем сущностям мира.

| Вкладка | Возможности |
|---|---|
| Сущность | HP / макс. HP / скорость степперами; неуязвимость, целеуказание, команда (player/enemy/neutral); вылечить, убить, «цель ко мне», «меня к цели»; живой профиль ИИ: аггро-радиус, дальность огня, архетип FSM (chaser/kiter/kamikaze/timid), поводок, урон и радиус взрыва камикадзе |
| Снаряжение | Выдача любого оружия/чипа/модификатора из реестра `ITEM_DEFINITIONS` прокруткой «< / >» в выбранный слот (в т.ч. боссам и манекенам); степперы оружия: урон, темп, снаряды за выстрел, разброс, множитель урона; персональные параметры чипов (множитель и длительность рывка, объём лечения, урон/радиус импульса, длительность щита, дальность прыжка, перезарядки) и модификаторов (прибавка/множитель урона, копии и разброс мультикаста и расщепления, амплитуда и частота волны) |
| Мир | Кисть тайлов (любой тайл `TILE_DEFS`, 1×1 или 3×3) и телепорт-клик: режим включается кнопкой, применяется щелчком **вне окна**; регенерация чанка под игроком и 3×3 вокруг; смена seed степперами и перезапуск полигона через `?playground&seed=N` |
| Телепорт | Прыжок к ближайшему торговцу/медику/костру/алтарю/боссу/врагу (по загруженным чанкам, с поиском проходимой точки); прыжок в центр любого региона раскладки; телепорт-клик по миру |
| Песочница | Время: заморозка/пуск, покадровый шаг, скорость ×0.25…×8 и сброс ×1; бессмертие героя, «убить всех врагов», полный HP; смена команды и фракции цели; спавн любого вида (враги, боссы, NPC) одиночно и массово; выдача всех предметов реестра рядом с героем; режим клика по миру: спавн выбранного вида, взрыв (радиус 160, урон 120), «ядерка» (радиус 700, урон 9999), кисть или телепорт |

Строка под вкладками показывает тайл под курсором и мировые координаты;
строка статуса — результат последней операции. Горячая клавиша F9
(`InputAction.Admin`) открывает и закрывает панель; в обычном забеге
действие не привязано ни к чему. Правки экземпляров (оружие, чипы, профиль
ИИ) живут до смерти/пересоздания сущности; новые экземпляры создаются со
значениями по умолчанию из реестров.

---

## 20. Тестирование

### Юнит-тесты (`npm test`, vitest)

Окружение node + in-memory-заглушка localStorage (`tests/setup.ts`).
30 файлов / 125 тестов:

| Файл | Покрытие |
|---|---|
| `tests/metaStorage.test.ts` | Дефолты, round-trip, устойчивость к битому JSON |
| `tests/journal.test.ts` | unlock/isNew, markRead, префиксы `e:`/`i:`, персистентность между экземплярами |
| `tests/settings.test.ts` | Дефолты, сохранение, частичное слияние |
| `tests/stats.test.ts` | Счётчики забега по событиям (только свои убийства), боссы/пикапы/трейды, однократный `endRun` |
| `tests/save.test.ts` | Сейвы v2: управляемое тело, инвентарь, статистика, дельты мира, миграция v1 → v2, валидация |
| `tests/rebirth.test.ts` | Перерождение: смена управляемого тела, запрет для боссов, сохранение нового тела |
| `tests/regionMap.test.ts` | Все регионы раскладки (включая южные), ruins-fallback, world↔chunk согласованность |
| `tests/houses.test.ts` | Детерминизм от seed, наличие домов, интерьер/стены/дверь |
| `tests/inputMapper.test.ts` | Дефолты, rebind, изоляция экземпляров, виртуальные удержания и одноразовые нажатия тача |
| `tests/admin.test.ts` | Настраиваемость предметов админ-панелью: дефолты и применение полей чипов (рывок ×3 → свой множитель, объём лечения, урон/радиус импульса, длительность щита, дальность прыжка) и модификаторов (прибавка/множитель урона, копии/разброс, волна); привязка F9 → `InputAction.Admin` |
| `tests/content.test.ts` | **Достижимость каждого предмета** через стартовый набор + лут-пулы регионов; валидность ссылок лута на реестр; `lootChance > 0` у регионов с пулом; **каждый враг встречается в спавн-таблице**; **каждый босс доступен** (алтарь региона или спавн); непересечение прямоугольников регионов; описания у всех регионов и журнальных сущностей; в определениях сущностей нет поля данных |
| `tests/status.test.ts` | Боевые статусы: метка/коррозия усиливают урон, заморозка замедляет и снимается попаданием, предел стаков, горение и цепной шок |
| `tests/triggers.test.ts` | Триггеры модификаторов: третий/пятый выстрел, лечение и разгон за убийство, детонация за убийство, импульс от чипа |
| `tests/upgrades.test.ts` | Прогрессия 1 из 4: уникальность вариантов, trade-off «стеклянной пушки» и «разгона» |
| `tests/mutations.test.ts` | Мутации тела: выдача из пула без повторов, хитиновая броня/скорость, регенерация вне боя, ответная кислота только по врагам в радиусе |
| `tests/elites.test.ts` | Элитные аффиксы: обычный враг усиливается по HP/скорости/урону/броне и перекрашивается; боссы и NPC аффикс не получают |
| `tests/region-elites.test.ts` | Элиты как свойство региона: явный `eliteChance` и `enemySpawn` у каждого региона, шанс руин ниже бункера, характеристики врага не зависят от времени |
| `tests/camera.test.ts` | Тряска камеры: смещение, затухание, нулевая сила |
| `tests/chips.test.ts` | Чипы: граната к прицелу, разгон с парным снятием множителей, фазовый прыжок с импульсом, очистка/укрепление/адреналин/веер/мины/аварийный ремонт, перегонка дебаффов и кровавый контур |
| `tests/weapons.test.ts` | Идентичность оружия: врождённые статусы лазера, рельсы, плазмы и ракетницы |
| `tests/weapons-mechanics.test.ts` | Нагрев/перегрев, раскрутка и очередь минигана, заряд после простоя, топливо, отдача |
| `tests/audio-spatial.test.ts` | Затухание и панорама звука по расстоянию и направлению |
| `tests/feedback.test.ts` | Искры выстрелов/попаданий, следы смерти, затухание телеграфа и кольца окна, лимиты частиц, затухающий след отдачи |
| `tests/deployer.test.ts` | Деплойер ставит выносную турель, увидев цель |
| `tests/boss.test.ts` | Сборка боссов: Смотритель с четырьмя пилонами и циклом окна уязвимости, червь с сегментами |
| `tests/bunker-arena.test.ts` | Арена Смотрителя: расчищенный зал, четыре колонны, свободные проходы |
| `tests/hitstop.test.ts` | Hit-stop: заморозка за убийство врага, игнор союзника, тяжёлое попадание и предел суммы |
| `tests/armor.test.ts` | Броня: плоское вычитание, минимум 1 урона |
| `tests/bunker.test.ts` | Бункер на каналах: реле тревоги и его истечение/сохранение, камера как потребитель питания и источник импульса, конус, стены, слепая камера |
| `tests/bunker-doors.test.ts` | Гермодвери: закрываются по импульсу канала тревоги и открываются после, внешние стены и арена не затрагиваются |
| `tests/contract.test.ts` | Контракт на чёрный ящик: этапы по порядку, round-trip снимка мира, откат битого этапа, все награды есть в реестре предметов |
| `tests/region-hazards.test.ts` | Региональные угрозы: детерминированная раскладка кристаллов, аура замедления пепла, взрыв кристалла со статусом |
| `tests/choice-gate.test.ts` | Гейт темпа: обломок памяти при простое, отсутствие лишних обломков при достатке выборов, применение программы с ценой, замена и лимит обломков |
| `tests/economy.test.ts` | Экономика лома: награда за убийства (включая боссов), начисление/списание без минуса, цена и результат ремонта, отказ без лома и мёртвым, укрепление корпуса с ростом цены, скидка репутации и её предел, расширение прилавка по репутации, схроны глубины и их шанс, скупка вещей с выдачей пистолета, round-trip снимка |
| `tests/fragments.test.ts` | Фрагменты памяти: привязка к боссам, запрет повторного сбора, готовность Источника только с тремя, сохранение и отбрасывание битых id |
| `tests/goals.test.ts` | Цель забега: прогресс и подписи `MEMORY_GOAL`, начисление фрагментов за нужных боссов и молчание за остальных, подписи Источника из цели |
| `tests/factions.test.ts` | Фракции: симметрия матрицы, клановый friendly fire в `Effect.canHit`, старые правила для игрока и угроз, клан из определения, выбор чужого клана целью и личная обида |
| `tests/item-stats.test.ts` | Технические строки всех предметов реестра: урон/темп/снаряд, веер и отдача дробовика, статусы и энциклопедия, вклад модификаторов, цены и теги, кулдаун и эффект чипов |
| `tests/modifier-stack.test.ts` | Глубина модификаторов: порядок стека (арифметика, проценты), «Детонатор» и payload (50% урона, +50% тепла, глубина 1), «Вентиль», цепочка «Эхо» (N+1 применений, цена карты один раз), лимит копий 128, слоты 3–12, цены/теги, удалённые дубли и «Замедление», тепло карт, остывание 0.5/тик и перегрев, сейв карт, материализация payload в EffectSystem |
| `tests/dash-activation.test.ts` | Dash: последовательная цепочка (по одному рывку, ожидание активной фазы) и параллельный запуск с перемножением множителей |
| `tests/ui-window.test.ts` | Защита окна от «зажатого» клика: отпускание кнопки, зажатой до открытия, не выбирает пункт; обычный клик работает; колесо над окном не уходит в камеру |
| `tests/scroll-view.test.ts` | `ScrollView`: прокрутка колесом и ограничение диапазона, «съедание» колеса над вьюпортом, сдвиг контента, мёртвая мышь вне области, перетаскивание ползунка, свайп пальцем и подавление клика после свайпа |
| `tests/touch-controls.test.ts` | Геометрия сенсорного слоя: пад, дуга кнопок и панель чипов в границах экрана без пересечений, плавающий стик в левой половине, отступ HUD, перебор и выбор слотов чипов; `MouseInput.detached` |

### Публикация

- `.github/workflows/pages.yml` — при пуше в `master` собирает игру и публикует
  её на GitHub Pages.
- `.github/workflows/release.yml` — по тегам `v*` и `p*` собирает zip и
  прикрепляет его к GitHub Release:
  - `v*` — полноценный играбельный релиз (стабильная версия);
  - `p*` — снапшот любых правок, помечается как pre-release.

Порядок выпуска версии:

```bash
npm run build
npm run package        # проверка локальной папки release/
git tag v1.0.0         # стабильный релиз
# или
git tag p2026.12.05    # снапшот правок
git push origin v1.0.0
```

После пуша тега откройте вкладку **Releases** репозитория: workflow сам
соберёт архив и создаст релиз. Плавающего `preview` больше нет: снапшоты —
это отдельные теги `p*`, как снимки разработки. Для GitHub Pages один раз
включите **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### E2E-смоук (puppeteer, 9 сценариев)

Прогоняется против статик-сервера с игрой. Сценарии стартуют с фиксированным
seed (`?…&seed=777001`) — раскладка мира детерминирована. В конце каждого
сценария — скриншоты; итог `SMOKE: OK/FAIL`.

| Сценарий | URL | Проверяет |
|---|---|---|
| `game` | `?run=new` | движение, базовый геймплей |
| `playground` | `?playground` | подбор оружия, Tab-инвентарь, стрельба, мир не статичен |
| `altar` | `?playground` | призыв босса у алтаря (катсцена не перехватывает E), босс активен |
| `fixes` | `?playground` | скорость 3 → даш → 3 (без остаточного ускорения); перерождение во врага |
| `worm` | `?playground` | танковая схема червя: поворот, ход, перемещение |
| `zones` | `?playground` | регион спавна; руины: имя региона и спавны; облёт: zoneStats; дом: поселенцы и отсутствие «живущих» врагов; бартер 1:1 (+ журнал обеих сторон); город: жители без врагов; алтарь червя; **бункер/кристальные залы: наземные тайники лута ≥1**; **алтари змея и тирана**; спавны пепла из таблицы; журнал: все посещённые регионы, `n:settler`, `n:scavenger`, `n:medic` |
| `ai` | `?playground` | FSM: idle→chase, поводок→return→idle с полным HP; камикадзе взрывается; timid убегает <40% HP; kiter держит дистанцию; фазы босса 0/1/2 (shots 1/3/8, цвет) |
| `admin` | `?playground` | открытие панели хуком и F9 (toggle); скорость +0.2 за клик степпера; выдача оружия прокруткой; чип прокруткой в слот 1 и множитель рывка 3 → 3.5; перевыдача оружия цели-врагу; кисть стены кликом вне окна и восстановление регеном 3×3; телепорт к ближайшему торговцу; перезапуск с seed+1 через URL |
| `shell` | (меню) | меню→забег; клик не проходит сквозь журнал к меню; бейдж «• новое» снимается при прочтении; пауза→сейв в слот 1→загрузка `?slot=1` (позиция/оружие/моды); журнал открывает врага по встрече и по убийству дальнего врага; смерть→итоги→меню |

---

## 21. Репозиторий и артефакты

- Ветка разработки: `master`. История линейная, включает как оригинальную
  историю проекта, так и полный инкрементальный рефакторинг
  (от `64fc91f` до текущего HEAD): ядро и цикл → геймплей и фракции → UI и
  прогрессия → очередь заклинаний → конвейер сущностей и боссы → ревизия
  модификаторов → танковая схема червя → регионы и бартер → мир регионов с
  генераторами → оболочка (меню/сейвы/журнал/настройки) → FSM-враги и фазы
  боссов → юнит-тесты → исправления по отзывам и журнал регионов → лут-тайники
  во всех регионах и seed забега из URL → контент-пак: кристальные залы и
  пепельные пустоши, два босса, пять врагов, мусорщик/медик/костры, три оружия,
  два модификатора и три чипа.
- Сборка: `npm run build` → `build/index.js` (+ `index.html`, `images/`, `audio/`).
- Дистрибутив истории: git-bundle `js-rogue-like-refactor.bundle` (ветка
  master целиком) — позволяет развернуть репозиторий без доступа к удалённому
  origin:
  ```bash
  git init -b master && git fetch <path>/js-rogue-like-refactor.bundle master
  git reset --mixed FETCH_HEAD
  ```
- Смоук-стенд: отдельная папка с puppeteer-окружением (`smoke.js` +
  probe-скрипты для локализации сбоев); запускается против любого
  статик-сервера со сборкой.

---

## 22. Не реализовано / точки расширения

| Пункт | Статус / как расширять |
|---|---|
| Текстуры блоков | Один id — один визуал: `sprite`/`random` из PNG 32×32 (`images/tiles/<name>.png`, `images/floor_3..6.png`) или атлас автоблока `images/walls.png` (263×197, `blob47`). Регион на вид не влияет; новый блок регистрируется в `src/map/Types.ts` и грузится автоматически |
| Дипломатия фракций | Матрица вражды и клановый friendly fire реализованы (`content/factions.ts`). Дальше — союзы, репутация с кланами и смена вражды по событиям мира |
| Урон по своим | Однокланники не задеваются; между враждебными кланами friendly fire включён (матрица) |
| Опыт с камикадзе | Самоподрыв идёт без attacker → `entityKilled` не эмитится → опыт не начисляется (осознанное поведение) |
| Аудио | Готовые WAV в `audio/` (выстрелы, попадание, смерть, чип, отдача, взрыв); музыка и эмбиент — нет |
| Мобильное управление | Нет (клавиатура + мышь) |
| Новые враги/боссы | Запись в `ENTITY_DEFINITIONS` (+ при необходимости контроллер и `AiKind`); боссы — `BossSpec` (сегменты, пилоны-escorts) или `AiProfile.phases` (турель) |
| Новые предметы | Класс в `items/` + запись в `ITEM_DEFINITIONS` + добавление в лут-пулы регионов (тест `content.test.ts` проследит достижимость) |
| Новые регионы | Запись в `REGION_DEFINITIONS` (+ генератор в `map/generation/` при необходимости), порядок в `REGION_ORDER` |

---

*При изменении контентных таблиц обновляйте соответствующие разделы
(§8, §10, §12) и проверяйте `npm test` — тест `content.test.ts` фиксирует
инвариант достижимости предметов.*
