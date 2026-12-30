---
id: remove-threat
title: Избавиться от угрозы по таймеру
status: done
order: 10
tags: [мир, угроза, экономика]
---

## Суть

Убрать рост опасности за время забега целиком, без резерва. Опасность —
свойство места и пула врагов региона, а не количество прошедших минут.

Вместе с таймером уходят только те механики, которые существовали ради него:
военный сбор в ценах, «тишина» брокера и ресурс «данные» — его единственным
потребителем была тишина. Брокер и контракт на чёрный ящик остаются.

## Что входит

- Удалить `src/content/threat.ts`, `src/services/ThreatService.ts`,
  `tests/threat.test.ts`.
- `EnemySpawnerSystem`: убрать `ThreatService`, `applyThreatScale`, параметр
  `scale`; интервалы `POPULATE_INTERVAL = 6` и `SCAN_INTERVAL = 60` не менять.
  Элита временно остаётся на `ELITE_CHANCE` до задачи `region-elites`.
- `HudScreen`: убрать `threatGetter`, `setThreatGetter`, `renderThreat` и
  строку «Данные»; `renderGoal` поднять на освободившееся место.
- Данные удалить полностью: `DATA_RULES`, `killData`, `DataRewardSource`,
  `dataYield` у определений сущностей, `getData`/`addData`/`spendData`,
  начисления и всплывающие тексты у терминала, убийств и контракта,
  debug-хуки `data`/`giveData`, поле `data` в сейве и `EconomySnapshot`.
- «Тишина»: убрать `getCalm`/`calmCost`/`buyCalm`/`getThreatRelief`,
  `calm` из экономики, сейва и отладки, секцию данных и кнопку «Сбить след»
  из `ContractWindow`.
- `EconomyService`/`content/economy.ts`: убрать `riskPriceFactor`,
  `getThreatSurcharge`, параметры `threat` у `barterFee`/`repairCost`/
  `repair`/`reinforceCost`/`reinforce`; базовые пошлины 16/22, 12, 7 и
  скидка репутации остаются.
- Рынок: убрать из `MarketState` поля `threat` и `fragments`, из
  `MARKET_RULES` — `threatStep`, из `marketSignals` — сигнал `threat`.
  Сигналы `contract` и `bosses` остаются. `FortifyChip` остаётся достижимым
  через награды контракта.
- Валидация рынка: `MarketSignalId = 'contract' | 'bosses'` и
  `isMarketSignalId`; `SaveService` и `WorldStateService.restore` отбрасывают
  неизвестные заказы (старый `threat`), `markMarketOrder` принимает только
  известный id. Убрать мёртвые `Trader.marketItems` и `Trader.marketCount`;
  число заказов берётся из `worldState.countMarketOrders()`.
- Экономика и сейв: `GameFactory` создаёт `EconomyService` из снимка и пишет
  `...economy.snapshot()` в `buildSave`; состав полей больше не дублируется.
- Брокер: в `BLACK_BOX_CONTRACT.completed` добавить «Мне больше нечего тебе
  предложить»; журнальную запись переписать без торговли сведениями.
  Контракт по-прежнему даёт предмет и репутацию.
- `RegionFeatureSystem`: `openRepair` больше не передаёт `threat` и не читает
  `getMarketState`; `openTrade` не передаёт `threat` в `TradeWindow`; `Trader.isCity`
  пока остаётся как есть до `region-features`.
- `TradeWindow` и `RepairWindow`: убрать параметр `threat` и строки сбора.
- Сохранить `danger` в регионах: он задаёт число врагов на чанк
  (`1 + danger * 2`, 1–5) и схроны лома при `danger ≥ 0.5`.
- Обновить тесты `tests/economy.test.ts`, `tests/market.test.ts`,
  `tests/chunks.test.ts`, `tests/save.test.ts`, `tests/content.test.ts`,
  `tests/contract.test.ts`, `tests/black-box.test.ts`.
- Синхронизировать `docs/DOCUMENTATION.md` и вики по списку ниже.

## Вне рамок

- `eliteChance` по регионам, общий сервис спавна и отказ от проверки
  `region.id === 'bunker'` в спавнере — задача `region-elites`.
- Разгрузка `RegionFeatureSystem`, декларативные фичи регионов,
  `SafeZoneRegistry`, проверки id в фичах и `BunkerDoorSystem` — задача
  `region-features`.
- `RegionHazard` и `RegionHazardSystem` — региональные угрозы (кристаллы,
  стекло, лёд, пепел) — к таймеру отношения не имеют и не меняются.
- Секреты, тайник, надпись на стене и наполнение середины — отдельные задачи.
- Охотник и погоня: не возвращать и не собирать из обрезков угрозы.

## Шаги

- [x] Удалить `src/content/threat.ts`, `src/services/ThreatService.ts`,
      `tests/threat.test.ts`; убрать импорты и использование в `GameFactory`,
      `EnemySpawnerSystem`, `HudScreen`.
- [x] Убрать `applyThreatScale` и `ThreatScale` из спавна и `spawnBunkerGuard`;
      оставить `ELITE_CHANCE` до `region-elites`.
- [x] Удалить строку угрозы и данных из HUD, поднять `renderGoal`.
- [x] Удалить данные целиком: экономика, начисления, `dataYield`, окно
      брокера, HUD, сейв, отладка, тесты.
- [x] Убрать «тишину» и военный сбор из экономики, окон и тестов; пошлины
      16/22, 12, 7 сохранить.
- [x] Почистить рынок: типы, сигнал `threat`, `fragments`, валидация
      `marketOrders`, поля `Trader`; поправить `RegionFeatureSystem` и окно
      торговли.
- [x] Перевести экономику и `buildSave` на `EconomySnapshot`.
- [x] Поправить текст завершённого контракта и журнал брокера.
- [x] Добавить тест старого сейва с `data`, `calm` и
      `marketOrders: ['contract', 'threat']`; проверить фильтрацию `threat`,
      сохранность `contract` и отсутствие лишнего места на прилавке.
- [x] Обновить тесты, `docs/DOCUMENTATION.md` и вики.
- [x] Прогнать `npx tsc --noEmit`, `npm run lint`, `npm test`,
      `npm run build`.

## Вопросы

- [x] **Решено:** таймер угрозы убираем полностью, без резерва.
- [x] **Решено:** `danger` в регионах оставляем — он задаёт число врагов на
      чанк и схроны лома, но не является давлением по времени.
- [x] **Решено:** военный сбор и «тишину» брокера убираем; базовые пошлины
      16/22, 12, 7 остаются.
- [x] **Решено:** данные удаляем полностью, а не оставляем счётчиком. Брокер
      остаётся; после сдачи контракта он говорит, что предложить больше нечего.
- [x] **Решено:** валидация заказов рынка и снимок экономики входят в эту
      задачу, потому что удаление `threat`/`calm`/`data` напрямую их ломает.
- [x] **Решено:** `eliteChance`, общий спавн и разгрузка `RegionFeatureSystem`
      вынесены в отдельные задачи; универсальный `SecretSystem` и категория
      `mystery` в журнале не вводятся.
- [x] **Решено:** отдельный пост в девлог нужен — снапшот `p2026.12.30.1`,
      тема «убрать таймер угрозы, данные и военный сбор».

## Готово, когда

- В HUD нет строки «Угроза» и «Данные»; `renderThreat` и геттеры удалены,
  `renderGoal` не оставляет дыру.
- `src/content/threat.ts`, `ThreatService` и `tests/threat.test.ts` удалены.
- HP, урон и элита врагов не зависят от времени забега.
- Ресурса «данные» нет в коде, HUD, окнах, сейве, тестах и вики; брокер
  остаётся и не обещает торговлю сведениями.
- В ценах и окнах нет военного сбора; пошлины 16/22, 12, 7 на месте.
- Рынок не выдаёт `fortify` по угрозе; старые заказы `threat` отфильтрованы
  и не занимают место; `contract` сохраняется.
- Старый сейв с `data`, `calm` и заказом `threat` грузится без падения.
- Экономика в сейве собирается из `economy.snapshot()`.
- `tsc`, lint, тесты и build зелёные; документы и вики синхронизированы.

## Детали

### Что удаляется

| Механика | Где жила | Что остаётся |
| --- | --- | --- |
| Шаг угрозы 4 мин, до 12 шагов | `content/threat.ts`, `ThreatService` | — |
| Множители HP/урона | `applyThreatScale`, спавнер, `spawnBunkerGuard` | Базовые статы определений |
| Шанс элиты 12% → 34% | `THREAT_RULES`, `EnemySpawnerSystem` | До `region-elites` — `ELITE_CHANCE = 0.12` |
| «Тишина» за 8 данных | `EconomyService`, `ContractWindow` | — |
| Данные | экономика, HUD, `dataYield`, награды, сейв | — |
| Военный сбор +2.5%/шаг | `CITY_FEE_RULES`, цены, окна | Базовые пошлины 16/22, 12, 7 |
| Сигнал рынка `threat` | `content/market.ts` | Сигналы `contract`, `bosses` |
| HUD «Угроза: N / 12» | `HudScreen.renderThreat` | Строка цели |

`danger` не удаляется: число врагов на чанк — `round(1 + danger * 2 + rng)`,
1–5; шанс и лом схронов — `CACHE_RULES` при `danger ≥ 0.5`.

### Крайние случаи

- **Старые сейвы:** `data`, `calm` игнорируются как неизвестные поля;
  `marketOrders: ['contract', 'threat']` очищаются до `['contract']`, поэтому
  `threat` не занимает место на прилавке. Уже выданный `fortify` в
  `traders` остаётся обычным товаром.
- **Нефинитные числа:** `NaN`/`Infinity` в сейв не пишутся; валидация
  экономики и рынка не пропускает мусор.
- **Региональные угрозы:** `RegionHazard`/`RegionHazardSystem` не трогать;
  при чистке текстов не заменять слово «угроза» подряд.
- **`FortifyChip`:** остаётся в наградах контракта, контент-тест не ломается.

### Влияние на вики

- `docs/wiki/Угроза и осада.md` — удалить страницу целиком, убрать ссылки из
  `Home.md` и `_Sidebar.md`.
- `docs/wiki/Экономика.md`, `docs/wiki/Город.md` — убрать военный сбор,
  данные и «тишину»; пошлины 16/22, 12, 7 остаются, брокер не торгует
  сведениями.
- `docs/wiki/Враги.md` — убрать рост элиты с угрозой; до `region-elites`
  шанс элиты 12%.
- `docs/wiki/Регионы.md` — убрать шаги угрозы от `danger`; оставить число
  врагов и схроны.
- `docs/wiki/Первый забег.md`, `Журнал и лор.md`, `Ржавый червь.md` — убрать
  упоминания данных и угрозы по таймеру, если они есть.
- `docs/DOCUMENTATION.md` — обновить описание спавнера, экономики, рынка,
  сейва и HUD.

## Журнал

- 2026-12-29 — задача создана при переносе `docs/specs/exploration-layer.md` в
  `docs/tasks/`.
- 2026-12-30 — объём уточнён после аудита: данные удаляются полностью,
  добавлены валидация рынка и снимок экономики; `eliteChance` и разгрузка
  `RegionFeatureSystem` вынесены в отдельные задачи.
- 2026-12-30 — правки закончены: угроза, данные, «тишина» и военный сбор
  удалены; рынок валидируется, экономика в сейве идёт через `snapshot()`;
  тесты, `DOCUMENTATION.md` и вики обновлены; проверки зелёные. Проверено
  пользователем, закоммичено.
