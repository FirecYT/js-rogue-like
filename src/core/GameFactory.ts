import Engine from '../components/Engine';
import MouseInput from '../components/MouseInput';
import { TouchControls } from '../components/TouchControls';
import { Camera } from '../components/Camera';
import { InputMapper } from '../input/InputMapper';
import { EntityWorld } from './EntityWorld';
import { WorldService } from '../services/WorldService';
import { Pathfinder } from '../services/Pathfinder';
import { SystemManager } from '../services/SystemManager';
import { MovementSystem } from '../systems/MovementSystem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { FloatingTextSystem } from '../systems/FloatingTextSystem';
import FloatingText from '../components/FloatingText';
import { MEMORY_GOAL } from '../content/goals';
import { CombatFeedbackSystem } from '../systems/CombatFeedbackSystem';
import { BossRewardSystem } from '../systems/BossRewardSystem';
import { CleanupSystem } from '../systems/CleanupSystem';
import { EffectSystem } from '../systems/EffectSystem';
import { PickupSystem } from '../systems/PickupSystem';
import {
	EnemySpawnerSystem,
	countActiveEnemies,
} from '../systems/EnemySpawnerSystem';
import { UISystem } from '../systems/UISystem';
import { ProgressionSystem } from '../systems/ProgressionSystem';
import { CutsceneSystem } from '../systems/CutsceneSystem';
import { ControlSwitchService } from '../services/ControlSwitchService';
import { EntityFactory } from '../services/EntityFactory';
import { ChunkEntityService } from '../services/ChunkEntityService';
import { DashChip } from '../items/chips/DashChip';
import { DamagePlusModifier, PierceModifier } from '../items/modifiers/catalog';
import { DeclarativeEntity } from '../entities/DeclarativeEntity';
import { WormPlayerController } from '../controllers/WormPlayerController';
import { RegionMap } from '../services/RegionMap';
import { RegionFeatureSystem } from '../systems/RegionFeatureSystem';
import { RegionHazardSystem } from '../systems/RegionHazardSystem';
import {
	ChoiceGateSystem,
	type ChoiceGateSummary,
} from '../systems/ChoiceGateSystem';
import type { BootOptions } from './BootOptions';
import type { ThreatScale } from '../content/threat';
import { applyThreatScale } from '../content/threat';
import { applyRandomEliteAffix } from '../content/elites';
import { pickWeightedSpawn } from '../content/spawns';
import { navigateTo } from './BootOptions';
import { GameFlow } from './GameFlow';
import { eventBus } from '../events/EventBus';
import { JournalService } from '../services/JournalService';
import { StatsService } from '../services/StatsService';
import { ThreatService } from '../services/ThreatService';
import {
	loadSave,
	saveSave,
	type SaveData,
	type SavedBody,
	type SavedInventory,
} from '../services/SaveService';
import { WorldStateService } from '../services/WorldStateService';
import { EconomyService } from '../services/EconomyService';
import {
	SCRAP_RULES,
	DATA_RULES,
	killScrap,
	killData,
} from '../content/economy';
import { AudioService } from '../services/AudioService';
import { BunkerPowerService } from '../services/BunkerPowerService';
import { HitStopService } from '../services/HitStopService';
import { loadMeta, saveMeta } from '../services/MetaStorage';
import { settingsState } from '../services/SettingsService';
import { ITEM_DEFINITIONS } from '../content/items/definitions';
import { MainMenuWindow } from '../ui/windows/MainMenuWindow';
import { SlotPickerWindow } from '../ui/windows/SlotPickerWindow';
import { JournalWindow } from '../ui/windows/JournalWindow';
import { StatsWindow } from '../ui/windows/StatsWindow';
import { SettingsWindow } from '../ui/windows/SettingsWindow';
import { AdminWindow } from '../ui/windows/AdminWindow';
import { RunResultsWindow } from '../ui/windows/RunResultsWindow';
import { formatDeathCause } from '../combat/DeathCause';
import { PauseWindow } from '../ui/windows/PauseWindow';
import type { Window } from '../ui/Window';
import type { InputAction } from '../input/InputAction';
import { restoreModifier } from '../items/modifiers/restore';
import type { Chip } from '../items/Chip';
import { isWeapon } from '../items/Weapon';
import { collectTransientFactors } from '../items/transient';
import type Entity from '../entities/Entity';
import { PickupItem } from '../entities/PickupItem';
import { createPickupFromItem } from '../utils';
import { housesForChunk } from '../map/structures/houses';

import { RegionHazard } from '../entities/RegionHazard';
import { InteractSystem } from '../systems/InteractSystem';

/** Отладочные хуки debug-сцены (?playground): доступ к миру и управляемой сущности. */
export interface GameDebugHooks {
	getControlled: () => import('../entities/Entity').default;
	entityWorld: import('../core/EntityWorld').EntityWorld;
	entityFactory: EntityFactory;
	regionMap: RegionMap;
	/** Камера (для смоук-тестов и кадров девлога). */
	camera: Camera;
	/** Состояние мыши (для смоук-тестов сенсорного управления). */
	mouse: MouseInput;
	/** Сенсорный слой: режим и отступ под стики (смоук-тесты). */
	touch: import('../components/TouchControls').TouchControls;
	/** Машина состояний забега (menu/playing/ended). */
	flow: import('./GameFlow').GameFlow;
	/** Менеджер экранов (для смоук-тестов UI). */
	screenManager: import('../ui/ScreenManager').ScreenManager;
	/** Фасад тайлового мира (для смоук-тестов карты). */
	worldService: import('../services/WorldService').WorldService;
	/** Чанковый реестр: populated, sleeping, стабильные ключи (смоук-тесты). */
	chunkEntities: import('../services/ChunkEntityService').ChunkEntityService;
	/** Дельты мира и этапы контракта (смоук-тесты). */
	worldState: import('../services/WorldStateService').WorldStateService;
	/** Дома руин, пересекающие чанк (для смоук-тестов структур). */
	housesAt: (
		chunkX: number,
		chunkY: number
	) => import('../map/structures/houses').HouseRect[];
	/** Статистика системы фич зон (для смоук-тестов). */
	zoneStats: () => {
		chunks: number;
		altars: number;
		traders: number;
		loot: number;
		hazards: {
			crystals: number;
			glass: number;
			ice: number;
			ash: number;
			debris: number;
		};
	};
	/** Темп осмысленных выборов (смоук-тесты гейта). */
	choiceGate: () => ChoiceGateSummary;
	/** Текущая угроза долгого забега. */
	threat: () => ThreatScale;
	/** Собранные фрагменты памяти. */
	fragments: () => string[];
	/** Собрать все фрагменты (только debug-сцена). */
	giveFragments: () => void;
	/** Запас лома (смоук-тесты экономики). */
	scrap: () => number;
	/** Запас данных (смоук-тесты экономики). */
	data: () => number;
	/** Репутация города (смоук-тесты экономики). */
	reputation: () => number;
	/** Выдать тестовый лом (только debug-сцена). */
	giveScrap: (amount: number) => void;
	/** Выдать тестовые данные (только debug-сцена). */
	giveData: (amount: number) => void;
	/** Выдать тестовую репутацию (только debug-сцена). */
	giveReputation: (amount: number) => void;
	/** Сколько раз брокер уже сбивал след. */
	calm: () => number;
	/** Купить «тишину» у брокера (только debug-сцена). */
	buyCalm: () => boolean;
	/** Выдать тестовый чип управляемой сущности (только debug-сцена). */
	giveChip: (id: 'dash') => void;
	/** Выдать тестовый модификатор в слот 0 (только debug-сцена). */
	giveItem: (id: 'damage_plus' | 'pierce') => void;
	/** Открытые записи журнала (смоук-тесты). */
	journalUnlocked: () => string[];
	/** Мгновенная смерть управляемой сущности (смоук-тесты итогов). */
	forceDeath: () => void;
	/** Неуязвимость управляемой сущности (только debug-сцена). */
	setInvulnerable: (value: boolean) => void;
	/** Тайл в мировых координатах (смоук-тесты карты и админ-панели). */
	tileAt: (worldX: number, worldY: number) => number;
	/** Открыть админ-панель полигона (только debug-сцена). */
	openAdmin: () => void;
	/** Закрыть админ-панель полигона, если открыта. */
	closeAdmin: () => void;
	/** Управление временем песочницы (пауза, шаг, ускорение). */
	timeControl?: TimeControlService;
}
import { RebirthSystem } from '../systems/RebirthSystem';
import { StatusEffectSystem } from '../systems/StatusEffectSystem';
import { MutationSystem } from '../systems/MutationSystem';
import { BunkerDoorSystem } from '../systems/BunkerDoorSystem';
import { TriggerSystem } from '../systems/TriggerSystem';
import { ExplosionEffect } from '../effects/ExplosionEffect';
import { PlayerProgression } from '../systems/PlayerProgression';
import { ScreenManager } from '../ui/ScreenManager';
import { PlayerController } from '../controllers/PlayerController';
import Player from '../Player';
import { PistolWeapon } from '../items/weapons/PistolWeapon';
import {
	isDebugHooksEnabled,
	isPlaygroundEnabled,
	populatePlayground,
	PLAYGROUND_FALLBACK_REGION,
	PLAYGROUND_REGION_RECTS,
	PLAYGROUND_LAB_RECT,
} from '../debug/playground';
import {
	World,
	CanvasChunkRenderer,
	ChunkViewManager,
	LODManager,
	SeededRandom,
	DEFAULT_WORLD_CONFIG,
} from '@firec/map-module';
import type {
	TileVisualProvider,
	TileVisualContext,
	TileVisual,
	WorldOptions,
} from '@firec/map-module';
import { getTileDefs, getTileTextures } from '../map/Types';
import {
	autotileCell,
	getAutotileLayout,
	sampleAutotileMask,
} from '../map/autotile';
import { RuinsGenerator } from '../map/generation/RuinsGenerator';
import { VoidGenerator } from '../map/generation/VoidGenerator';
import { CityGenerator } from '../map/generation/CityGenerator';
import { BunkerGenerator } from '../map/generation/BunkerGenerator';
import { IcedFieldsGenerator } from '../map/generation/IcedFieldsGenerator';
import { GlassPlainGenerator } from '../map/generation/GlassPlainGenerator';
import { AltarRegionGenerator } from '../map/generation/AltarRegionGenerator';
import { CrystalHallsGenerator } from '../map/generation/CrystalHallsGenerator';
import { AshWastesGenerator } from '../map/generation/AshWastesGenerator';
import { LabGenerator } from '../map/generation/LabGenerator';
import { DoorLinkSystem } from '../systems/DoorLinkSystem';
import { Game } from './Game';
import type { GameContext } from './GameContext';
import { TimeControlService } from '../services/TimeControlService';

/**
 * Фабрика для создания экземпляра игры со всеми зависимостями.
 * Централизует создание и настройку всех компонентов (composition root).
 */
export class GameFactory {
	/**
	 * Создаёт и настраивает все компоненты игры, возвращает готовый Game.
	 * @returns Экземпляр Game, готовый к запуску
	 */
	static async create(boot: BootOptions): Promise<Game> {
		// 0. Загрузка: сохранение слота и настройки из localStorage.
		// Песочница изолирована: не читает слоты и не пишет мету.
		const playground = boot.playground;
		const saveData = playground
			? null
			: boot.slot !== null
				? loadSave(boot.slot)
				: null;
		const worldState = new WorldStateService();
		if (saveData) worldState.restore(saveData.world);
		const economy = new EconomyService(
			saveData?.scrap,
			saveData?.upgrades,
			saveData?.reputation,
			saveData?.data,
			saveData?.calm
		);
		const settings = settingsState.current;

		// 1. Базовые компоненты
		const canvas = document.querySelector<HTMLCanvasElement>('#canvas');
		if (!canvas) {
			throw new Error('Canvas not found');
		}

		const engine = new Engine(canvas);
		const mouse = new MouseInput(canvas);
		const input = new InputMapper();
		for (const [action, keys] of Object.entries(settings.bindings)) {
			input.rebind(action as InputAction, keys);
		}
		const camera = new Camera(canvas);
		camera.setMinZoom(settings.minZoom);
		const audio = new AudioService();
		const bunkerPower = new BunkerPowerService(
			worldState.isBunkerPowered(),
			() => {
				worldState.markBunkerUnpowered();
				// Память терминала — это данные: брокер в городе знает,
				// что с ними делать.
				economy.addData(DATA_RULES.terminalReward);
				const body = getControlled();
				floatingTextSystem.add(
					new FloatingText(
						body.x,
						body.y - 44,
						`Данные: +${DATA_RULES.terminalReward}`,
						150
					)
				);
			}
		);
		const hitStop = new HitStopService();
		/** Время песочницы: в обычном забеге всегда 1× и не заморожено. */
		const timeControl = new TimeControlService();

		// 2. Загрузка изображений (пути относительные — работают и локально, и на GitHub Pages).
		// Список берётся из реестра тайлов: новый блок с текстурой грузится сам.
		await engine.loadImages(getTileTextures());

		// 3. Создание мира (тайловая карта): seed забега и карта зон
		const runSeed = playground
			? (boot.seed ?? (Math.random() * 0x7fffffff) | 0)
			: (saveData?.seed ?? boot.seed ?? (Math.random() * 0x7fffffff) | 0);
		const regionMap = new RegionMap(
			DEFAULT_WORLD_CONFIG.chunkSize,
			DEFAULT_WORLD_CONFIG.tileSize,
			playground ? PLAYGROUND_REGION_RECTS : undefined,
			playground ? PLAYGROUND_FALLBACK_REGION : 'ruins',
			playground,
			playground ? PLAYGROUND_LAB_RECT : null
		);
		const world = this.createWorld(runSeed, regionMap, {
			config: {
				loadRadius: settings.renderRadius,
			},
		});
		const visuals = this.createVisuals(world, engine);
		const renderer = new CanvasChunkRenderer({
			tiles: world.tiles,
			worldConfig: world.config,
			visuals: visuals,
			useCache: true,
		});
		const chunkView = new ChunkViewManager({
			worldConfig: world.config,
			renderer,
			lodManager: new LODManager(),
		});

		// 4. Сервисы
		const worldService = new WorldService(world, (tileX, tileY, tile) => {
			worldState.setTile(tileX, tileY, tile);
		});
		// Сломанные стены — дельта мира: применяем их к каждому загруженному
		// чанку до расстановки фич, иначе после загрузки стены «зарастают».
		worldService.onChunkLoaded(() => {
			worldState.applyTiles((tileX, tileY, tile) =>
				worldService.setTileAtTile(tileX, tileY, tile)
			);
		});
		const pathfinder = new Pathfinder(worldService);
		const systemManager = new SystemManager();
		const entityWorld = new EntityWorld();

		// 5. Игрок (спавн в центре стартового чанка)
		const player = new Player(
			(worldService.config.chunkSize * worldService.config.tileSize) / 2,
			(worldService.config.chunkSize * worldService.config.tileSize) / 2
		);
		const playerController = new PlayerController(mouse, input, camera);
		player.controller = playerController;
		player.inventory.setWeapon(new PistolWeapon());
		if (saveData) {
			// Продолжение забега: позиция из сейва. Инвентарь и HP стартового
			// тела применяем сразу; если сохранено вселённое тело, его соберём
			// фабрикой ниже и переключим управление.
			player.x = saveData.controlled.x;
			player.y = saveData.controlled.y;
			if (!saveData.controlled.definitionId) {
				player.maxHP = Math.max(
					1,
					Math.round(saveData.controlled.maxHp)
				);
				player.setHP(saveData.controlled.hp);
				GameFactory.restoreInventory(
					player,
					saveData.controlled.inventory
				);
				GameFactory.restoreBodyRuntime(player, saveData.controlled);
			}
		}
		entityWorld.spawn(player);

		// 6. Управление и UI
		const controlSwitch = new ControlSwitchService(
			player,
			playerController,
			(entity) => {
				// Танковая схема для червя: курс наследуется от ИИ-головы
				if (
					entity instanceof DeclarativeEntity &&
					entity.definition.controlScheme === 'tank'
				) {
					const previous = entity.controller as {
						getHeading?: () => number;
					} | null;
					return new WormPlayerController(
						input,
						mouse,
						previous?.getHeading?.() ?? 0
					);
				}
				return playerController;
			}
		);
		const screenManager = new ScreenManager(engine, mouse, () =>
			controlSwitch.getCurrentControlled()
		);
		const floatingTextSystem = new FloatingTextSystem();
		const playerProgression = new PlayerProgression();
		if (saveData) {
			playerProgression.level = saveData.level;
			playerProgression.experience = saveData.experience;
		}

		const getControlled = () => controlSwitch.getCurrentControlled();
		const flow = new GameFlow(boot.mode === 'menu' ? 'menu' : 'playing');
		const journal = new JournalService(!playground);
		const stats = new StatsService(getControlled, !playground);
		if (saveData) stats.restoreRun(saveData.stats);
		// Угроза считается по длительности забега: после загрузки сейва
		// давление сохраняется без отдельного поля.
		const threat = new ThreatService(
			() => stats.getRunStats().ticks,
			() => economy.getThreatRelief()
		);
		// Цель забега — сменяемый модуль: HUD, Источник и итоги читают
		// прогресс через него, а не через фрагменты напрямую.
		const goal = MEMORY_GOAL;

		// Журнал: подбор предметов, убийства и бартер открывают записи
		eventBus.on('itemPicked', ({ item }) => journal.unlockItem(item.id));
		eventBus.on('entityKilled', ({ killer, victim }) => {
			const def = (
				victim as {
					definition?: {
						id: string;
						experience?: number;
						journal?: string;
						dataYield?: number;
					};
				}
			).definition;
			if (def) journal.unlockEntity(def.id);
			// Лом платят только за врагов и только телу игрока: убийства
			// союзников и нейтралов экономику не кормят.
			if (victim.team === 'enemy' && killer.team === 'player') {
				economy.addScrap(killScrap(def));
				// Данные снимают с цифровых тел отдельно от лома: это не
				// металл, а телеметрия.
				const data = killData(def);
				if (data > 0) {
					economy.addData(data);
					floatingTextSystem.add(
						new FloatingText(
							victim.x,
							victim.y - 56,
							`Данные: +${data}`,
							120
						)
					);
				}
				// Город уважает только предъявленные головы.
				if (def?.journal === 'boss') {
					economy.addReputation(SCRAP_RULES.reputationPerBoss);
					// Три алтарных босса носят фрагменты памяти: за ними
					// и стоит идти в глубину. Что именно выпало — решает цель.
					const progress = goal.onBossKilled(def.id, worldState);
					if (progress) {
						floatingTextSystem.add(
							new FloatingText(
								victim.x,
								victim.y - 40,
								progress,
								180
							)
						);
					}
				}
			}
		});
		// Сданный контракт — единственная бумага, за которую город платит
		// уважением и данными: ящик — это чужая память.
		eventBus.on('contractCompleted', () => {
			economy.addReputation(SCRAP_RULES.reputationPerContract);
			economy.addData(DATA_RULES.contractReward);
			const body = getControlled();
			floatingTextSystem.add(
				new FloatingText(
					body.x,
					body.y - 44,
					`Данные: +${DATA_RULES.contractReward}`,
					160
				)
			);
		});
		eventBus.on('barterCompleted', ({ offerId, playerId }) => {
			if (offerId) journal.unlockItem(offerId);
			if (playerId) journal.unlockItem(playerId);
		});

		// 7. Системы
		const pickupSystem = new PickupSystem(
			entityWorld,
			getControlled,
			input,
			screenManager,
			engine
		);

		systemManager.register(new MovementSystem(entityWorld, worldService));
		systemManager.register(new CollisionSystem(entityWorld, worldService));
		systemManager.register(new RebirthSystem(entityWorld, controlSwitch));
		systemManager.register(new StatusEffectSystem(entityWorld));
		systemManager.register(new MutationSystem(entityWorld, getControlled));
		systemManager.register(
			new BunkerDoorSystem(
				worldService,
				regionMap,
				bunkerPower,
				entityWorld,
				getControlled
			)
		);
		systemManager.register(floatingTextSystem);
		systemManager.register(new CombatFeedbackSystem());
		systemManager.register(
			new BossRewardSystem(entityWorld, floatingTextSystem)
		);

		// Отдача — намеренный прорыв: трясём камеру только у управляемого тела.
		eventBus.on('weaponRecoil', ({ source, distance }) => {
			if (source === getControlled()) {
				camera.shake(Math.min(0.5, distance / 50), 8);
			}
		});
		const effectSystem = new EffectSystem(
			entityWorld,
			worldService,
			(radius, x, y) => {
				camera.shake(Math.min(1, radius / 120), 10);
				audio.explosion(radius, x, y);
			}
		);
		systemManager.register(effectSystem);
		systemManager.register(
			new TriggerSystem((x, y, source, damage, radius) => {
				effectSystem.add(
					new ExplosionEffect(x, y, source, damage, radius)
				);
			})
		);
		systemManager.register(new CleanupSystem(entityWorld, getControlled));
		systemManager.register(pickupSystem);
		const entityFactory = new EntityFactory(
			entityWorld,
			pathfinder,
			getControlled,
			journal,
			effectSystem
		);
		// Чанковые сущности: подписка на загрузку/выгрузку должна быть
		// раньше системы фич, чтобы NPC и боссы восстанавливались до
		// расстановки домов и алтарей.
		const chunkEntities = new ChunkEntityService(
			entityWorld,
			entityFactory,
			worldService,
			getControlled
		);
		if (saveData) chunkEntities.restore(saveData.chunks);
		// Выброшенные в мир предметы не выводятся из seed: возвращаем их
		// на прежние места вместе с модификаторами и состоянием оружия.
		// Сгенерированный лут восстанавливают фичи чанков.
		for (const drop of saveData?.drops ?? []) {
			const definition = ITEM_DEFINITIONS[drop.itemId];
			if (!definition) continue;
			const item = definition.factory();
			if (isWeapon(item)) {
				drop.modifiers?.forEach((saved, index) => {
					if (index >= item.modifierSlots.length) return;
					const modifier = restoreModifier(
						saved ?? null,
						item.modifierSlots[index]
					);
					if (modifier) item.modifierSlots[index] = modifier;
				});
				if (drop.weaponRuntime) item.restoreRuntime(drop.weaponRuntime);
			}
			entityWorld.spawn(createPickupFromItem(item, drop.x, drop.y - 10));
		}
		// Вселённое тело из сейва: собираем по определению и передаём ему
		// управление. Стартовый Player убираем, чтобы не оставлять двойника.
		if (saveData?.controlled.definitionId) {
			try {
				const body = entityFactory.spawn(
					saveData.controlled.definitionId,
					saveData.controlled.x,
					saveData.controlled.y
				);
				body.maxHP = saveData.controlled.maxHp;
				body.setHP(saveData.controlled.hp);
				GameFactory.restoreInventory(
					body,
					saveData.controlled.inventory
				);
				GameFactory.restoreBodyRuntime(body, saveData.controlled);
				entityWorld.remove(player);
				controlSwitch.switchTo(body);
			} catch {
				// Определение из старого/битого сейва больше не существует:
				// продолжаем за стартового игрока, но с сохранённым HP и лутом.
				player.maxHP = Math.max(
					1,
					Math.round(saveData.controlled.maxHp)
				);
				player.setHP(saveData.controlled.hp);
				GameFactory.restoreInventory(
					player,
					saveData.controlled.inventory
				);
				GameFactory.restoreBodyRuntime(player, saveData.controlled);
			}
		}
		// Охрана комнатных спавнеров бункера: та же таблица региона, что и
		// у чанкового спавна, с угрозой и элитными аффиксами.
		const spawnBunkerGuard = (
			x: number,
			y: number,
			ignoreLimit = false
		): boolean => {
			if (
				!ignoreLimit &&
				countActiveEnemies(entityWorld) >= EnemySpawnerSystem.MAX_ACTIVE
			) {
				return false;
			}
			const region = regionMap.regionAtWorld(x, y);
			const defId = pickWeightedSpawn(region.spawns);
			if (!defId) return false;
			const spawned = entityFactory.spawn(defId, x, y);
			const scale = threat.getScale(region.danger ?? 0);
			applyThreatScale(spawned, scale);
			if (Math.random() < scale.eliteChance) {
				applyRandomEliteAffix(spawned);
			}
			return true;
		};
		const interactSystem = new InteractSystem(
			entityWorld,
			getControlled,
			input
		);
		systemManager.register(interactSystem);
		const regionFeatureSystem = new RegionFeatureSystem(
			entityWorld,
			worldService,
			regionMap,
			entityFactory,
			runSeed,
			screenManager,
			engine,
			floatingTextSystem,
			getControlled,
			economy,
			journal,
			worldState,
			bunkerPower,
			goal,
			() => {
				const controlled = getControlled();
				const region = regionMap.regionAtWorld(
					controlled.x,
					controlled.y
				);
				return {
					threat: threat.getLevel(region.danger ?? 0),
					bosses: stats.getRunStats().bosses,
					contract: worldState.getContractStage(),
					fragments: goal.progress(worldState).current,
				};
			},
			chunkEntities,
			spawnBunkerGuard
		);
		systemManager.register(regionFeatureSystem);
		systemManager.register(new DoorLinkSystem(entityWorld));
		const hazardSystem = new RegionHazardSystem(
			entityWorld,
			worldService,
			regionMap,
			runSeed,
			effectSystem
		);
		systemManager.register(hazardSystem);
		const choiceGateSystem = new ChoiceGateSystem(
			entityWorld,
			worldService,
			screenManager,
			engine,
			floatingTextSystem,
			getControlled
		);
		systemManager.register(choiceGateSystem);
		systemManager.register(stats);
		systemManager.register(
			new EnemySpawnerSystem(
				getControlled,
				entityWorld,
				worldService,
				regionMap,
				entityFactory,
				() => regionFeatureSystem.getSafeZones(),
				threat,
				bunkerPower,
				chunkEntities,
				runSeed
			)
		);
		// 7.5. Админ-панель полигона (F9): живое редактирование сущностей,
		// предметов, тайлов и телепортация. Только debug-сцена (?playground).
		let adminWindow: AdminWindow | null = null;
		const isAdminOpen = (): boolean =>
			adminWindow !== null &&
			screenManager.getWindows().includes(adminWindow);
		const openAdminWindow = (): void => {
			if (isAdminOpen()) return;
			const win = new AdminWindow(
				{
					getControlled,
					entityWorld,
					world,
					camera,
					runSeed,
					restartWithSeed: (seed) =>
						navigateTo(`?playground&seed=${seed}`),
					regionCenter: (id) => regionMap.regionCenterWorld(id),
					entityFactory,
					timeControl,
					explode: (x, y, radius, damage) => {
						const explosion = new ExplosionEffect(
							x,
							y,
							getControlled(),
							damage,
							radius
						);
						explosion.damageKind = 'debug';
						effectSystem.add(explosion);
					},
				},
				engine.canvas.width,
				engine.canvas.height,
				() => {
					screenManager.closeWindow(win);
					adminWindow = null;
				}
			);
			adminWindow = win;
			screenManager.openWindow(win);
		};
		const adminToggle = isPlaygroundEnabled()
			? () => {
					if (isAdminOpen()) {
						screenManager.closeWindow(adminWindow as AdminWindow);
						adminWindow = null;
					} else {
						openAdminWindow();
					}
				}
			: undefined;
		systemManager.register(
			new UISystem(
				getControlled,
				entityWorld,
				input,
				screenManager,
				engine,
				floatingTextSystem,
				adminToggle
			)
		);
		systemManager.register(
			new ProgressionSystem(
				getControlled,
				playerProgression,
				screenManager,
				engine,
				floatingTextSystem
			)
		);
		systemManager.register(
			new CutsceneSystem(screenManager, engine, input)
		);

		// 8. Настройка HUD
		screenManager.getHud().setPlayerProgression(playerProgression);
		screenManager.getHud().setScrapGetter(() => economy.getScrap());
		screenManager.getHud().setDataGetter(() => economy.getData());
		screenManager.getHud().setGoalGetter(() => {
			const progress = goal.progress(worldState);
			return {
				label: goal.counterLabel,
				collected: progress.current,
				total: progress.target,
			};
		});
		screenManager.getHud().setThreatGetter(() => {
			const body = getControlled();
			const region = regionMap.regionAtWorld(body.x, body.y);
			return threat.getLevel(region.danger ?? 0);
		});
		screenManager
			.getHud()
			.setPickupInRangeGetter(() => pickupSystem.getPickupInRange());
		screenManager
			.getHud()
			.setInteractInRangeGetter(() =>
				interactSystem.getInteractInRange()
			);
		screenManager.getHud().setHazardHintGetter(() => {
			const body = getControlled();
			if (!body) return null;
			const range = 84;
			for (const entity of entityWorld.all) {
				if (
					!(entity instanceof RegionHazard) ||
					entity.hazardKind !== 'debris' ||
					entity.isDead()
				) {
					continue;
				}
				if (Math.hypot(entity.x - body.x, entity.y - body.y) <= range) {
					return 'Ржавый обломок: взрывается от попадания';
				}
			}
			return null;
		});
		regionFeatureSystem.setOnZoneChange((name, color) => {
			screenManager.getHud().setZoneName(name, color);
		});

		// 9. Отладочный полигон (только при ?playground в URL)
		if (isPlaygroundEnabled()) {
			populatePlayground({
				entityWorld,
				player,
				entityFactory,
				worldService,
				worldState,
				screenManager,
				engine,
				registerDoor: (door) => regionFeatureSystem.registerDoor(door),
				snapCamera: (actor) => camera.snapTo(actor),
			});
		}
		// Сенсорное управление живёт на канвасе и пишет в те же input/mouse.
		const touch = new TouchControls({
			canvas,
			input,
			mouse,
			isGameplay: () =>
				flow.state === 'playing' &&
				screenManager.getTopWindow() === null,
			getInteractPrompt: () => {
				const pickup = pickupSystem.getPickupInRange();
				if (pickup && !pickup.isDead()) {
					return `Подобрать: ${pickup.item.name}`;
				}
				const target = interactSystem.getInteractInRange();
				if (target && !target.isDead()) return target.interactLabel;
				return null;
			},
			getChipSlots: () => {
				const body = getControlled();
				return body.inventory.chips.map((chip, index) =>
					chip
						? {
								name: chip.name,
								ready: body.inventory.isChipReady(index),
							}
						: null
				);
			},
		});
		// Подсказки HUD не прячутся под сенсорными кнопками.
		screenManager
			.getHud()
			.setControlInsetGetter(() => touch.getControlsInset());
		// В тач-режиме E рисует сам слой управления, текстовые подсказки лишние.
		screenManager
			.getHud()
			.setTouchControlsActiveGetter(() => touch.getControlsInset() > 0);
		// Отладочные хуки для смоук-тестов UI (меню, пауза, журнал).
		// Полигон и ?debug: в обычном забеге глобальный __debug не нужен.
		if (isDebugHooksEnabled()) {
			(window as unknown as { __debug?: GameDebugHooks }).__debug = {
				getControlled,
				entityWorld,
				entityFactory,
				mouse,
				touch,
				flow,
				regionMap,
				camera,
				screenManager,
				worldService,
				chunkEntities,
				worldState,
				housesAt: (chunkX: number, chunkY: number) =>
					housesForChunk(chunkX, chunkY, runSeed),
				zoneStats: () => ({
					...regionFeatureSystem.debugStats,
					hazards: { ...hazardSystem.debugStats },
				}),
				choiceGate: () => choiceGateSystem.getSummary(),
				threat: () => {
					const body = getControlled();
					const region = regionMap.regionAtWorld(body.x, body.y);
					return threat.getScale(region.danger ?? 0);
				},
				fragments: () => worldState.getFragments(),
				giveFragments: () => {
					for (const fragment of [
						'fragment_crystal',
						'fragment_ice',
						'fragment_glass',
					]) {
						worldState.collectFragment(fragment);
					}
				},
				scrap: () => economy.getScrap(),
				data: () => economy.getData(),
				reputation: () => economy.getReputation(),
				giveScrap: (amount: number) => {
					economy.addScrap(amount);
				},
				giveData: (amount: number) => {
					economy.addData(amount);
				},
				giveReputation: (amount: number) => {
					economy.addReputation(amount);
				},
				calm: () => economy.getCalm(),
				buyCalm: () => economy.buyCalm(),
				giveChip: (id: 'dash') => {
					if (id === 'dash') {
						getControlled().inventory.addChip(new DashChip());
					}
				},
				setInvulnerable: (value: boolean) => {
					getControlled().invulnerable = value;
				},
				tileAt: (worldX: number, worldY: number) =>
					world.getTileAt(worldX, worldY),
				openAdmin: () => {
					if (isPlaygroundEnabled()) openAdminWindow();
				},
				closeAdmin: () => {
					if (adminWindow) {
						screenManager.closeWindow(adminWindow);
						adminWindow = null;
					}
				},
				timeControl,
				journalUnlocked: () => journal.getUnlocked(),
				forceDeath: () => {
					getControlled().takeDamage(999999, { kind: 'debug' });
				},
				giveItem: (id: 'damage_plus' | 'pierce') => {
					const modifiers = {
						damage_plus: new DamagePlusModifier(),
						pierce: new PierceModifier(),
					} as const;
					getControlled().inventory.installModifier(modifiers[id], 0);
				},
			};
		}

		// 9.5. Окна оболочек: пауза, итоги, меню; мета-счётчик запусков
		const cw = engine.canvas.width;
		const ch = engine.canvas.height;
		const openWindow = (win: Window): void => screenManager.openWindow(win);
		const openJournal = (): void =>
			openWindow(
				new JournalWindow(journal, cw, ch, () =>
					screenManager.closeWindowsOfType(JournalWindow)
				)
			);
		const openStats = (): void =>
			openWindow(
				new StatsWindow(stats, cw, ch, () =>
					screenManager.closeWindowsOfType(StatsWindow)
				)
			);
		const openSettings = (): void =>
			openWindow(
				new SettingsWindow(
					input,
					cw,
					ch,
					(zoom) => camera.setMinZoom(zoom),
					(radius) => {
						world.config.loadRadius = radius;
					},
					() => screenManager.closeWindowsOfType(SettingsWindow)
				)
			);
		const createPauseWindow = (): Window => {
			const win = new PauseWindow(cw, ch, {
				resume: () => screenManager.closeWindow(win),
				// Песочница изолирована от слотов: сохранения в паузе нет.
				...(playground
					? {}
					: {
							save: () =>
								openWindow(
									new SlotPickerWindow(
										'save',
										cw,
										ch,
										(slot) => {
											saveSave(slot, buildSave());
											screenManager.closeWindowsOfType(
												SlotPickerWindow
											);
										},
										() =>
											screenManager.closeWindowsOfType(
												SlotPickerWindow
											)
									)
								),
						}),
				journal: openJournal,
				stats: openStats,
				settings: openSettings,
				quit: () => navigateTo(''),
			});
			return win;
		};
		const createResultsWindow = (victim: Entity): Window =>
			new RunResultsWindow(
				stats.getRunStats(),
				true,
				cw,
				ch,
				() => navigateTo('?run=new'),
				() => navigateTo(''),
				'death',
				undefined,
				undefined,
				formatDeathCause(victim.lastDamage)
			);
		// Победа: цель забега выполнена и финальная точка открыта. Забег
		// завершается так же, как смерть, но с другим экраном итогов.
		// Песочница не завершается: Источник остаётся интерактивным.
		eventBus.on('runVictory', () => {
			if (flow.state !== 'playing' || playground) return;
			flow.state = 'ended';
			stats.endRun(false);
			screenManager.openWindow(
				new RunResultsWindow(
					stats.getRunStats(),
					false,
					cw,
					ch,
					() => navigateTo('?run=new'),
					() => navigateTo(''),
					'victory',
					goal.victoryTitle,
					goal.victoryText
				)
			);
		});
		const buildSave = (): SaveData => {
			// Сохраняем именно текущее управляемое тело: после вселения это
			// может быть не стартовый Player, а сущность из конвейера.
			const body = getControlled();
			const definition = (body as { definition?: { id: string } })
				.definition;
			const transient = GameFactory.transientFactors(body);
			const weapon = body.inventory.weapon;
			const weaponRuntime = weapon?.snapshotRuntime();
			// Активные Dash/Overdrive/BloodCircuit не сохраняем как постоянные:
			// после загрузки их таймеров нет, поэтому вычитаем множители.
			if (weaponRuntime && transient.damage !== 1) {
				weaponRuntime.damageMultiplier /= transient.damage;
			}
			return {
				version: 2,
				seed: runSeed,
				date: new Date().toISOString(),
				controlled: {
					definitionId: definition?.id ?? null,
					x: body.x,
					y: body.y,
					hp: body.getHP(),
					maxHp: body.maxHP,
					team: body.team,
					mutations: [...body.mutations],
					armor: body.armor,
					speedMultiplier: body.speedMultiplier / transient.speed,
					inventory: {
						weapon: weapon?.id ?? null,
						modifiers: (weapon?.modifierSlots ?? []).map(
							(modifier) =>
								modifier
									? {
											id: modifier.id,
											state: modifier.snapshotState?.(),
										}
									: null
						),
						chips: body.inventory.chips.map(
							(chip) => chip?.id ?? null
						),
						weaponRuntime,
						chipCooldowns: body.inventory.chips.map(
							(chip) => chip?.cooldown?.snapshot() ?? null
						),
					},
				},
				level: playerProgression.level,
				experience: playerProgression.experience,
				scrap: economy.getScrap(),
				upgrades: economy.getUpgrades(),
				reputation: economy.getReputation(),
				data: economy.getData(),
				calm: economy.getCalm(),
				world: worldState.snapshot(),
				chunks: chunkEntities.snapshot(),
				drops: entityWorld.all
					.filter(
						(entity): entity is PickupItem =>
							entity instanceof PickupItem &&
							entity.worldKey === null &&
							!entity.isDead()
					)
					.map((pickup) => {
						const item = pickup.item;
						if (isWeapon(item)) {
							return {
								x: pickup.x,
								y: pickup.y,
								itemId: item.id,
								modifiers: item.modifierSlots.map((modifier) =>
									modifier
										? {
												id: modifier.id,
												state: modifier.snapshotState?.(),
											}
										: null
								),
								weaponRuntime: item.snapshotRuntime(),
							};
						}
						return {
							x: pickup.x,
							y: pickup.y,
							itemId: item.id,
						};
					}),
				stats: stats.getRunStats(),
			};
		};

		if (boot.mode === 'play') {
			// Песочница не читает и не пишет мету: открытия журнала живут в памяти.
			if (!playground) {
				const meta = loadMeta();
				meta.stats.runs++;
				saveMeta(meta);
			}
			journal.unlockItem(player.inventory.weapon?.id ?? 'pistol');
		} else {
			screenManager.getHud().setVisible(false);
			openWindow(
				new MainMenuWindow(cw, ch, {
					newRun: () => navigateTo('?run=new'),
					continueRun: () =>
						openWindow(
							new SlotPickerWindow(
								'load',
								cw,
								ch,
								(slot) => navigateTo(`?slot=${slot}`),
								() =>
									screenManager.closeWindowsOfType(
										SlotPickerWindow
									)
							)
						),
					journal: openJournal,
					stats: openStats,
					settings: openSettings,
				})
			);
		}
		screenManager
			.getHud()
			.setDebugGetter(() => ({
				chunks: worldService.getLoadedChunks().length,
			}));

		// Песочница: смерть не заканчивает сессию — тело возвращается на точку
		// входа с полным здоровьем. В обычном забеге функция не вызывается.
		const respawnPlayground = (): void => {
			const body = getControlled();
			body.setHP(body.maxHP);
			for (const statusId of [...body.statuses.keys()]) {
				body.removeStatus(statusId);
			}
			body.lastAttacker = null;
			body.lastDamage = null;
			body.x = Number.isFinite(body.spawnX) ? body.spawnX : player.x;
			body.y = Number.isFinite(body.spawnY) ? body.spawnY : player.y;
		};

		// 10. Контекст игры
		const ctx: GameContext = {
			engine,
			camera,
			audio,
			hitStop,
			timeControl,
			mouse,
			touch,
			input,
			entityWorld,
			worldService,
			pathfinder,
			systemManager,
			screenManager,
			controlSwitch,
			chunkView,
			entityFactory,
			regionMap,
			runSeed,
			flow,
			journal,
			stats,
			playground,
			respawn: respawnPlayground,
			createPauseWindow,
			createResultsWindow,
		};
		// Кнопка паузы в тач-оверлее открывает то же окно, что и Esc.
		touch.setOnPause(() => screenManager.openWindow(createPauseWindow()));

		return new Game(ctx);
	}

	/**
	 * Восстанавливает инвентарь тела из сейва: оружие, модификаторы, чипы,
	 * а также их изменяемое состояние (улучшения, тепло, перезарядки).
	 * @param target - Тело, которому ставим снаряжение
	 * @param inv - Сохранённые id предметов и их состояние
	 */
	private static restoreInventory(target: Entity, inv: SavedInventory): void {
		if (inv.weapon && ITEM_DEFINITIONS[inv.weapon]) {
			target.inventory.setWeapon(
				ITEM_DEFINITIONS[inv.weapon].factory() as never
			);
			target.inventory.weapon?.restoreRuntime(inv.weaponRuntime);
		}
		inv.modifiers.forEach((saved, index) => {
			const modifier = restoreModifier(
				saved ?? null,
				target.inventory.weapon?.modifierSlots[index] ?? null
			);
			if (modifier) target.inventory.installModifier(modifier, index);
		});
		inv.chips.forEach((id, index) => {
			if (id && ITEM_DEFINITIONS[id]) {
				target.inventory.installChip(
					ITEM_DEFINITIONS[id].factory() as Chip,
					index
				);
				target.inventory.chips[index]?.cooldown?.restore(
					inv.chipCooldowns?.[index] ?? undefined
				);
			}
		});
	}

	/**
	 * Суммирует временные множители активных чипов, чтобы не записать их в
	 * сейв как постоянные. Сами чипы продолжают работать в текущей сессии.
	 * @param body - Управляемое тело
	 */
	private static transientFactors(body: Entity): {
		speed: number;
		damage: number;
	} {
		return collectTransientFactors(body.inventory.chips);
	}

	/**
	 * Возвращает телу постоянные бонусы, которые не выводятся из инвентаря:
	 * мутации, броню и скорость. Сами мутации уже вложены в сохранённые
	 * maxHP/armor/speed, поэтому здесь только флаги и итоговые статы.
	 * @param target - Восстановленное тело
	 * @param body - Снимок тела из сейва
	 */
	private static restoreBodyRuntime(target: Entity, body: SavedBody): void {
		target.mutations.clear();
		for (const id of body.mutations ?? []) target.mutations.add(id);
		if (typeof body.armor === 'number' && Number.isFinite(body.armor)) {
			target.armor = Math.max(0, body.armor);
		}
		if (
			typeof body.speedMultiplier === 'number' &&
			Number.isFinite(body.speedMultiplier) &&
			body.speedMultiplier > 0
		) {
			target.speedMultiplier = body.speedMultiplier;
		}
	}

	/**
	 * Создаёт мир с зарегистрированными тайлами и генераторами.
	 */
	private static createWorld(
		runSeed: number,
		regionMap: RegionMap,
		options?: WorldOptions
	): World {
		const world = new World(options);

		for (const def of getTileDefs()) {
			if (def.id === 0) continue;
			world.registerTile({
				id: def.id,
				name: def.name,
				passable: def.passable,
				opaque: def.opaque,
			});
		}

		world.registerGenerator(new VoidGenerator(regionMap));
		world.registerGenerator(new RuinsGenerator(runSeed, regionMap));
		world.registerGenerator(new CityGenerator(regionMap));
		world.registerGenerator(new BunkerGenerator(regionMap));
		world.registerGenerator(new IcedFieldsGenerator(regionMap));
		world.registerGenerator(new GlassPlainGenerator(regionMap));
		world.registerGenerator(new AltarRegionGenerator(regionMap));
		world.registerGenerator(new CrystalHallsGenerator(regionMap));
		world.registerGenerator(new AshWastesGenerator(regionMap));
		if (regionMap.playground) {
			// Лаборатория-конструкт перекрывает fallback Пустоты в центре.
			world.registerGenerator(new LabGenerator(regionMap), 10);
		}
		return world;
	}

	/**
	 * Создаёт визуальные провайдеры из реестра тайлов.
	 *
	 * Регион, чанк и координата на выбор текстуры не влияют: за это
	 * отвечает только id блока. `sprite` — один PNG, `random` — вариант
	 * из набора по seed чанка, `autotile` — ячейка атласа по раскладке
	 * из `autotileLayouts.json` (`edge16` по 4 сторонам или `blob47` по
	 * 8 соседям с внутренними углами).
	 */
	private static createVisuals(
		world: World,
		engine: Engine
	): Map<number, TileVisualProvider> {
		const visuals = new Map<number, TileVisualProvider>();

		for (const def of getTileDefs()) {
			const visual = def.visual;
			if (!visual) continue;

			if (visual.kind === 'sprite') {
				visuals.set(def.id, {
					sprite: engine.getImage(visual.texture),
				});
				continue;
			}

			if (visual.kind === 'random') {
				const textures = visual.textures;
				visuals.set(def.id, (ctx: TileVisualContext): TileVisual => {
					// Стабильный выбор: тот же seed и та же клетка — тот же
					// вариант, поэтому рисунок не мигает между кадрами.
					const chunkHash = new SeededRandom(ctx.chunk.seed);
					const blockHash = chunkHash.fork(
						ctx.localX + ctx.localY * 16
					);
					const variant = blockHash.nextInt(0, textures.length);
					return { sprite: engine.getImage(textures[variant]) };
				});
				continue;
			}

			const tileSize = visual.tileSize ?? world.config.tileSize;
			const gap = visual.gap ?? 1;
			const layout = getAutotileLayout(visual.layout ?? 'edge16');

			visuals.set(def.id, (ctx: TileVisualContext): TileVisual => {
				const isSame = (dx: number, dy: number): boolean =>
					world.getTileAtTile(
						ctx.globalTileX + dx,
						ctx.globalTileY + dy
					) === def.id;
				const cell = autotileCell(layout, sampleAutotileMask(layout, isSame));

				return {
					sprite: engine.getImage(visual.texture),
					spriteRect: {
						x: cell.column * (tileSize + gap),
						y: cell.row * (tileSize + gap),
						width: tileSize,
						height: tileSize,
					},
				};
			});
		}

		return visuals;
	}
}
