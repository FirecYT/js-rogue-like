import { LaserGunWeapon } from '../../items/weapons/LaserGunWeapon';
import { ShotgunWeapon } from '../../items/weapons/ShotgunWeapon';
import type { Weapon } from '../../items/Weapon';
import type { Modifier } from '../../items/modifiers/Modifier';
import {
	DamagePlusModifier,
	PierceModifier,
	MulticastModifier,
	ExplosiveEndModifier,
	DamageMultModifier,
	SinusoidalModifier,
	DestructModifier,
} from '../../items/modifiers/catalog';
import { FlamethrowerWeapon } from '../../items/weapons/FlamethrowerWeapon';
import { RocketLauncherWeapon } from '../../items/weapons/RocketLauncherWeapon';
import { BossCannonWeapon } from '../../items/weapons/BossCannonWeapon';
import { RebirthChip } from '../../items/chips/RebirthChip';
import type { Chip } from '../../items/Chip';
import { DashChip } from '../../items/chips/DashChip';
import { TeleportChip } from '../../items/chips/TeleportChip';
import { MinigunWeapon } from '../../items/weapons/MinigunWeapon';
import { RailgunWeapon } from '../../items/weapons/RailgunWeapon';
import { PlasmaRifleWeapon } from '../../items/weapons/PlasmaRifleWeapon';
import { BurstRifleWeapon } from '../../items/weapons/BurstRifleWeapon';
import { ArcThrowerWeapon } from '../../items/weapons/ArcThrowerWeapon';
import { NailgunWeapon } from '../../items/weapons/NailgunWeapon';
import {
	HomingModifier,
	SplitModifier,
	BurnModifier,
	FrostModifier,
	ShockModifier,
	CorrosionModifier,
	MarkModifier,
	ThirdShotNovaModifier,
	KillHealModifier,
	KillExplosionModifier,
	KillHasteModifier,
	FifthShotNovaModifier,
	SlowModifier,
	ThirdShotHealModifier,
	DetonatorModifier,
	ValveModifier,
	EchoModifier,
} from '../../items/modifiers/catalog';
import { HealChip } from '../../items/chips/HealChip';
import { EmergencyLoopChip } from '../../items/chips/EmergencyLoopChip';
import { HasteLoopChip } from '../../items/chips/HasteLoopChip';
import { ChipEchoChip } from '../../items/chips/ChipEchoChip';
import { ShieldChip } from '../../items/chips/ShieldChip';
import { NovaChip } from '../../items/chips/NovaChip';
import { GrenadeChip } from '../../items/chips/GrenadeChip';
import { OverdriveChip } from '../../items/chips/OverdriveChip';
import { PhaseNovaChip } from '../../items/chips/PhaseNovaChip';
import { PurgeChip } from '../../items/chips/PurgeChip';
import { FortifyChip } from '../../items/chips/FortifyChip';
import { AdrenalineChip } from '../../items/chips/AdrenalineChip';
import { VolleyChip } from '../../items/chips/VolleyChip';
import { MinefieldChip } from '../../items/chips/MinefieldChip';
import { EmergencyRepairChip } from '../../items/chips/EmergencyRepairChip';
import { SiphonChip } from '../../items/chips/SiphonChip';
import { BloodCircuitChip } from '../../items/chips/BloodCircuitChip';

/** Запись таблицы спавна региона: определение конвейера + вес. */
export interface RegionSpawnEntry {
	defId: string;
	weight: number;
}

/** Фабрика предмета лута/торговли. */
export type LootFactory = () => Weapon | Modifier | Chip;

/** Палитра региона: цвет метки в HUD. Полы и стены общие для всего мира. */
export interface RegionPalette {
	/** Цвет метки региона в HUD. */
	fog: string;
}

/** Прямоугольник региона в координатах чанков относительно чанка спавна. */
export interface RegionRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Режим заселения чанков региона: обычный чанковый спавн или ручные фичи. */
export type RegionEnemySpawnMode = 'chunks' | 'manual';

/** Фича региона, обрабатывающая загруженный чанк. */
export type RegionFeatureId =
	| 'houses'
	| 'city'
	| 'bunker'
	| 'void-source'
	| 'wild';

/** Id генератора чанков региона. */
export type RegionGeneratorId =
	| 'void'
	| 'ruins'
	| 'city'
	| 'bunker'
	| 'altar'
	| 'iced'
	| 'glass'
	| 'ash'
	| 'crystal';

/**
 * Декларативное определение региона мира. Мир собран из регионов:
 * каждый регион занимает прямоугольник чанков (или весь мир как
 * fallback) и обслуживается своим генератором, палитрой, таблицей
 * спавна и структурами — как в Noita и оригинальной игре.
 */
export interface RegionDefinition {
	id: string;
	name: string;
	/** Лор-описание региона (журнал, категория «Регионы»). */
	description: string;
	palette: RegionPalette;
	/** Прямоугольник чанков относительно спавна; null — регион по умолчанию. */
	rect: RegionRect | null;
	/** Генератор чанков региона. */
	generator: RegionGeneratorId;
	/** Таблица спавна мобов: id определений конвейера + веса. */
	spawns: RegionSpawnEntry[];
	/** Враги не спавнятся в регионе (безопасная зона). */
	safe?: boolean;
	/** Глубина выживания 0..1: задаёт число врагов на чанк (1 + danger * 2, 1–5) и шанс схронов. */
	danger?: number;
	/** Шанс, что обычный враг региона родится элитой (0..1). */
	eliteChance: number;
	/** Кто заселяет регион: чанковый спавнер или фичи региона вручную. */
	enemySpawn: RegionEnemySpawnMode;
	/** Фичи, которые обустраивают чанк региона. */
	features: RegionFeatureId[];
	/** Торговцы региона торгуют по городским правилам (рынок, репутация). */
	traderIsCity?: boolean;
	/** Босс алтаря региона (для алтарных регионов). */
	bossDefId?: string;
	/** Пул лута для тайников, прилавков и структур. */
	loot: LootFactory[];
	/** Пол и стены рисуются спрайтами из images/, а не процедурной палитрой. */
	/** Множитель плотности руин (0..1 от базовой) для руин-генератора. */
	ruinsDensity?: number;
	/** Шанс тайника с лутом на чанк; нужен всем регионам с непустым пулом. */
	lootChance?: number;
	/** Шанс костра (точки отдыха) на чанк в диких регионах. */
	campfireChance?: number;
	/** Шанс встречи мусорщика (бродячий NPC) на чанк в диких регионах. */
	scavengerChance?: number;
}

/**
 * Реестр регионов. Порядок важен: первые конкретные прямоугольники,
 * последним — fallback-регион (rect: null). Раскладка зафиксирована
 * дизайн-решением: Void в центре, Ruins вокруг, City через 50 чанков
 * вверх, Bunker через 100 вправо от City, алтарь червя через 50 влево
 * от City, IcedFields через 200 влево от спавна, Стеклянная равнина
 * зеркально через 200 вправо.
 */
export const REGION_DEFINITIONS: Record<string, RegionDefinition> = {
	/** Ядро пустоты в центре мира: безопасная пустота. */
	void_core: {
		id: 'void_core',
		name: 'Пустота',
		description:
			'Ядро Пустоты: ровная тёмная платформа в центре мира, единственное место, где ничего не случается само. Смотрители просыпаются здесь — и отсюда расходятся во все стороны руин.',
		palette: {
			fog: '#6b7280',
		},
		rect: { x: -8, y: -8, w: 16, h: 16 },
		generator: 'void',
		spawns: [],
		safe: true,
		eliteChance: 0,
		enemySpawn: 'chunks',
		features: ['void-source'],
		loot: [],
	},

	/** Город выживших: здания, дороги, дружелюбные NPC, без врагов. */
	city: {
		id: 'city',
		name: 'Город',
		description:
			'Город выживших: кварталы зданий-ячеек, разделённые дорогами. Единственное крупное поселение после падения: здесь живут, чинят стены и меняют найденное в пустошах на прилавках. Оружие носят, но в черте города не пускают в ход.',
		palette: {
			fog: '#e5e7eb',
		},
		rect: { x: -20, y: -70, w: 40, h: 40 },
		lootChance: 0.05,
		generator: 'city',
		spawns: [],
		safe: true,
		eliteChance: 0,
		enemySpawn: 'chunks',
		features: ['city'],
		traderIsCity: true,
		loot: [
			() => new ShotgunWeapon(),
			() => new DamagePlusModifier(),
			() => new DashChip(),
			() => new HealChip(),
			() => new KillHealModifier(),
			() => new OverdriveChip(),
			() => new PurgeChip(),
			() => new EmergencyRepairChip(),
			() => new BurstRifleWeapon(),
			() => new ThirdShotHealModifier(),
		],
	},

	/** Бункер справа от города: закрытые коридоры, охрана, богатый лут. */
	bunker: {
		id: 'bunker',
		danger: 0.5,
		name: 'Бункер',
		description:
			'Бункер: подземный военный склад к востоку от города, запечатанный после падения. Сетка комнат и коридоров, дежурные посты клана ржавых и лучшие стволы, какие вообще можно найти в пустошах.',
		palette: {
			fog: '#9ca3af',
		},
		rect: { x: 80, y: -70, w: 40, h: 40 },
		lootChance: 0.12,
		generator: 'bunker',
		bossDefId: 'bunker_warden',
		eliteChance: 0.15,
		enemySpawn: 'manual',
		features: ['bunker', 'wild'],
		spawns: [
			{ defId: 'rust_grunt', weight: 4 },
			{ defId: 'rust_sniper', weight: 2 },
			{ defId: 'rust_bulwark', weight: 2 },
			{ defId: 'rust_overseer', weight: 1 },
			{ defId: 'rust_deployer', weight: 1 },
		],
		loot: [
			() => new LaserGunWeapon(),
			() => new MulticastModifier(2, 0.3),
			() => new ExplosiveEndModifier(),
			() => new ShotgunWeapon(),
			() => new FlamethrowerWeapon(),
			() => new RocketLauncherWeapon(),
			() => new BossCannonWeapon(),
			() => new DestructModifier(),
			() => new DetonatorModifier(),
			() => new MinigunWeapon(),
			() => new HomingModifier(),
			() => new MarkModifier(),
			() => new ThirdShotNovaModifier(),
			() => new GrenadeChip(),
			() => new ShieldChip(),
			() => new KillExplosionModifier(),
			() => new KillHasteModifier(),
			() => new ChipEchoChip(),
			() => new ValveModifier(),
			() => new EchoModifier(),
			() => new FifthShotNovaModifier(),
			() => new FortifyChip(),
			() => new VolleyChip(),
			() => new MinefieldChip(),
			() => new BloodCircuitChip(),
			() => new NailgunWeapon(),
			() => new ArcThrowerWeapon(),
			() => new SlowModifier(),
			() => new HasteLoopChip(),
		],
	},

	/** Кристальные залы к югу от бункера: комнаты, проросшие кристаллом. */
	crystal_halls: {
		id: 'crystal_halls',
		danger: 0.75,
		name: 'Кристальные залы',
		description:
			'Кристальные залы: подземный комплекс к югу от бункера, где переборки проросли фиолетовым кристаллом, а освещение давно стало живым. Часовые-призмы до сих пор обходят коридоры по вечному расписанию, а на арене в центре залов спит Кристальный змей.',
		palette: {
			fog: '#c4b5fd',
		},
		rect: { x: 80, y: 30, w: 40, h: 40 },
		lootChance: 0.12,
		generator: 'crystal',
		eliteChance: 0.2,
		enemySpawn: 'chunks',
		features: ['wild'],
		spawns: [
			{ defId: 'crystal_sentinel', weight: 3 },
			{ defId: 'glass_wisp', weight: 1 },
		],
		bossDefId: 'crystal_serpent',
		loot: [
			() => new RailgunWeapon(),
			() => new PlasmaRifleWeapon(),
			() => new MinigunWeapon(),
			() => new HomingModifier(),
			() => new DamageMultModifier(),
			() => new ShockModifier(),
			() => new TeleportChip(),
			() => new PhaseNovaChip(),
			() => new AdrenalineChip(),
			() => new SiphonChip(),
			() => new ArcThrowerWeapon(),
			() => new EchoModifier(),
			() => new HasteLoopChip(),
		],
	},

	/** Алтарь механического червя влево от города. */
	worm_altar: {
		id: 'worm_altar',
		danger: 1,
		name: 'Алтарь червя',
		description:
			'Алтарь червя: каменное кольцо-подиум посреди выжженной площадки к западу от города. Здесь спит механический червь — и здесь же хранители оставили заначки для тех, кто решится его пробудить.',
		palette: {
			fog: '#f97316',
		},
		rect: { x: -106, y: -56, w: 12, h: 12 },
		lootChance: 0.1,
		generator: 'altar',
		eliteChance: 0.25,
		enemySpawn: 'chunks',
		features: ['wild'],
		spawns: [{ defId: 'rust_grunt', weight: 2 }],
		bossDefId: 'rust_worm',
		campfireChance: 0.06,
		loot: [
			() => new PierceModifier(),
			() => new ShotgunWeapon(),
			() => new RebirthChip(),
			() => new NovaChip(),
			() => new EmergencyLoopChip(),
		],
	},

	/** Ледяные поля влево от спавна: открытый снег и лёд. */
	iced_fields: {
		id: 'iced_fields',
		danger: 0.9,
		name: 'Ледяные поля',
		description:
			'Ледяные поля: открытое снежное пространство далеко на западе, усеянное обломками дозиметрических вышек. Из вмороженного железа встают ледяные осколки — они копят холод и отдают его целиком, в одном взрыве.',
		palette: {
			fog: '#a5f3fc',
		},
		rect: { x: -230, y: -30, w: 60, h: 60 },
		lootChance: 0.08,
		generator: 'iced',
		eliteChance: 0.25,
		enemySpawn: 'chunks',
		features: ['wild'],
		campfireChance: 0.04,
		scavengerChance: 0.06,
		spawns: [
			{ defId: 'ice_shard', weight: 3 },
			{ defId: 'frost_stalker', weight: 2 },
		],
		bossDefId: 'frost_matriarch',
		loot: [
			() => new LaserGunWeapon(),
			() => new PierceModifier(),
			() => new FrostModifier(),
			() => new TeleportChip(),
			() => new DamageMultModifier(),
		],
	},

	/** Стеклянная равнина вправо от спавна: дюны, осколки, алтарь стража. */
	glass_plain: {
		id: 'glass_plain',
		danger: 0.9,
		name: 'Стеклянная равнина',
		description:
			'Стеклянная равнина: зеркальное отражение ледяных полей на востоке — дюны спечённого песка, в которых свет ломается на осколки и блики. В центре равнины несёт вечную вахту Стеклянный страж.',
		palette: {
			fog: '#67e8f9',
		},
		rect: { x: 170, y: -30, w: 60, h: 60 },
		lootChance: 0.08,
		generator: 'glass',
		eliteChance: 0.25,
		enemySpawn: 'chunks',
		features: ['wild'],
		spawns: [
			{ defId: 'glass_shard', weight: 3 },
			{ defId: 'glass_wisp', weight: 2 },
		],
		bossDefId: 'glass_warden',
		campfireChance: 0.04,
		scavengerChance: 0.06,
		loot: [
			() => new LaserGunWeapon(),
			() => new MulticastModifier(2, 0.3),
			() => new ExplosiveEndModifier(),
			() => new TeleportChip(),
			() => new DamageMultModifier(),
			() => new SplitModifier(),
		],
	},

	/** Пепельные пустоши к югу от ледяных полей: зола, ползуны, тиран. */
	ash_wastes: {
		id: 'ash_wastes',
		danger: 0.85,
		name: 'Пепельные пустоши',
		description:
			'Пепельные пустоши: выжженное поле далеко на юго-западе, где вместо снега лежит тёплый пепел. В золе копошатся бронированные ползуны и тлеющие зольки, а на каменном подиуме в центре дремлет Скрепный тиран — крепость, которая научилась стрелять.',
		palette: {
			fog: '#a8a29e',
		},
		rect: { x: -230, y: 30, w: 60, h: 60 },
		lootChance: 0.08,
		generator: 'ash',
		eliteChance: 0.2,
		enemySpawn: 'chunks',
		features: ['wild'],
		campfireChance: 0.05,
		scavengerChance: 0.07,
		spawns: [
			{ defId: 'ash_crawler', weight: 3 },
			{ defId: 'cinder_mite', weight: 2 },
			{ defId: 'scrap_hound', weight: 1 },
		],
		bossDefId: 'scrap_tyrant',
		loot: [
			() => new PlasmaRifleWeapon(),
			() => new SplitModifier(),
			() => new ValveModifier(),
			() => new ShieldChip(),
			() => new NovaChip(),
			() => new ShotgunWeapon(),
			() => new PierceModifier(),
			() => new BurnModifier(),
			() => new GrenadeChip(),
			() => new ThirdShotHealModifier(),
		],
	},

	/** Руины: регион по умолчанию вокруг ядра пустоты. */
	ruins: {
		id: 'ruins',
		danger: 0.35,
		name: 'Ржавые пустоши',
		description:
			'Ржавые пустоши: бесконечные руины вокруг Ядра Пустоты — то, что осталось от мира после падения. Среди обломков прячутся тайники, а восстановители поднимают из них дома, где снова горит свет и стоят прилавки.',
		palette: {
			fog: '#d97706',
		},
		rect: null,
		generator: 'ruins',
		eliteChance: 0.05,
		enemySpawn: 'chunks',
		features: ['houses', 'wild'],
		spawns: [
			{ defId: 'rust_grunt', weight: 3 },
			{ defId: 'scrap_hound', weight: 2 },
			{ defId: 'rust_worm', weight: 0 },
		],
		campfireChance: 0.05,
		scavengerChance: 0.07,
		loot: [
			() => new ShotgunWeapon(),
			() => new DamagePlusModifier(),
			() => new PierceModifier(),
			() => new DashChip(),
			() => new SinusoidalModifier(),
			() => new CorrosionModifier(),
			() => new HealChip(),
			() => new KillHasteModifier(),
			() => new DetonatorModifier(),
			() => new BurstRifleWeapon(),
			() => new SlowModifier(),
		],
		ruinsDensity: 1,
		lootChance: 0.12,
	},
};

/** Упорядоченный список регионов: конкретные раньше fallback. */
export const REGION_ORDER: string[] = [
	'void_core',
	'city',
	'bunker',
	'crystal_halls',
	'worm_altar',
	'iced_fields',
	'glass_plain',
	'ash_wastes',
	'ruins',
];

/**
 * Возвращает определение региона по id.
 * @param id - Идентификатор региона
 * @returns Определение региона
 * @throws Error, если региона нет в реестре
 */
export function getRegionDefinition(id: string): RegionDefinition {
	const definition = REGION_DEFINITIONS[id];
	if (!definition) {
		throw new Error(`Unknown region definition: ${id}`);
	}
	return definition;
}
