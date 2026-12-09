import type { Team } from '../../types/Team';
import type { FactionId } from '../factions';
import type { Weapon } from '../../items/Weapon';
import type { Chip } from '../../items/Chip';
import type { Modifier } from '../../items/modifiers/Modifier';
import { ShotgunWeapon } from '../../items/weapons/ShotgunWeapon';
import { LaserGunWeapon } from '../../items/weapons/LaserGunWeapon';
import { PistolWeapon } from '../../items/weapons/PistolWeapon';
import {
	DamageMultModifier,
	MulticastModifier,
	FrostModifier,
	ShockModifier,
	BurnModifier,
	MarkModifier,
	CorrosionModifier,
} from '../../items/modifiers/catalog';
import { BossCannonWeapon } from '../../items/weapons/BossCannonWeapon';
import { RocketLauncherWeapon } from '../../items/weapons/RocketLauncherWeapon';
import { RailgunWeapon } from '../../items/weapons/RailgunWeapon';
import { PlasmaRifleWeapon } from '../../items/weapons/PlasmaRifleWeapon';

/**
 * Декларативные определения сущностей («конвейер»: описание -> EntityFactory).
 *
 * Всё, чем является сущность, описывается данными: характеристики, внешность,
 * профиль поведения (ИИ), снаряжение и спецификация босса. Новые враги и боссы
 * добавляются записью в реестр без новых классов сущностей.
 */

/** Вид поведения сущности, управляемого контроллером конвейера. */
export type AiKind =
	/** Голова червя: направленное движение с волной и залпами по цели. */
	| 'worm'
	/** Турель: не движется, поворачивает ствол и бьёт по линии видимости. */
	| 'turret'
	/** Полноценный FSM-враг: покой/патруль, аггро с памятью, атака по архетипу, поводок и возврат. */
	| 'enemy'
	/** Сегмент тела: держится позади лидера на заданной дистанции. */
	| 'follower'
	/** Неподвижная сущность без поведения. */
	| 'stationary'
	/** Дружественный NPC: прогуливается вокруг дома, не воюет. */
	| 'settler';

/**
 * Профиль поведения: параметры контроллера conвейера.
 * Необязательные поля зависят от kind.
 */
export interface AiProfile {
	kind: AiKind;
	/** Дистанция обнаружения цели для преследования (chaser, worm). */
	aggroRange?: number;
	/** Дистанция открытия огня (chaser, worm). */
	fireRange?: number;
	/** Интервал пересчёта пути в кадрах (chaser). */
	repathInterval?: number;
	/** Амплитуда поперечной волны движения головы, радианы (worm). */
	waveAmplitude?: number;
	/** Частота волны: приращение фазы за кадр (worm). */
	waveFrequency?: number;
	/** Дистанция, которую сегмент держит до лидера (follower). */
	followDistance?: number;
	/** Архетип поведения FSM-врага (enemy, по умолчанию chaser). */
	behavior?: EnemyBehavior;
	/** Максимальное удаление от точки спавна в погоне; дальше — возврат (enemy). */
	leashRange?: number;
	/** Радиус блуждания в покое вокруг точки спавна (enemy). */
	wanderRadius?: number;
	/** Доля HP, ниже которой трусливый враг убегает (timid). */
	fleeBelow?: number;
	/** Радиус срабатывания самоподрыва камикадзе, px. */
	explodeTrigger?: number;
	/** Радиус поражения взрыва камикадзе, px. */
	explodeRadius?: number;
	/** Урон взрыва камикадзе. */
	explodeDamage?: number;
	/** Множитель скорости в рывке камикадзе. */
	chargeSpeedMult?: number;
	/** Фазы босса: переключаются по порогу доли HP (turret). */
	phases?: AiPhase[];
	/**
	 * Окно уязвимости босса-турели: цикл «закрыт → телеграф → открыт».
	 * Закрытый босс неуязвим и стреляет; в открытом окне он замолкает
	 * и получает полный урон. Даёт игроку ритм «спрячься — накажи».
	 */
	vulnerabilityWindow?: {
		/** Длительность закрытой фазы (босс стреляет), тиков. */
		closedTicks: number;
		/** Длительность предупреждения перед открытием, тиков. */
		telegraphTicks: number;
		/** Длительность открытого окна (босс уязвим и молчит), тиков. */
		openTicks: number;
	};
	/** Деплойер: периодически ставит рядом с собой вспомогательную сущность. */
	deploy?: {
		/** id определения размещаемой сущности. */
		defId: string;
		/** Интервал между установками, кадров. */
		interval: number;
		/** Одновременно живых установок не больше. */
		max: number;
		/** Разброс точки установки от носителя, px. */
		radius?: number;
	};
}

/**
 * Архетип поведения FSM-врага (этап 10 «жизнь вражеского AI»):
 * - chaser: преследует в упор и стреляет на ходу;
 * - kiter: держит дистанцию огня, отходит, если подошли вплотную;
 * - kamikaze: разгоняется и взрывается рядом с целью, погибая сам;
 * - timid: воюет как kiter, но на низком HP убегает и возвращается домой.
 */
export type EnemyBehavior = 'chaser' | 'kiter' | 'kamikaze' | 'timid';

/**
 * Фаза босса-турели: применяется, когда доля HP впервые опускается до hpBelow.
 * Множители и паттерн относительны к базовым характеристикам оружия.
 */
export interface AiPhase {
	/** Порог доли HP (1 = полная шкала, 0.3 = ниже 30%). */
	hpBelow: number;
	/** Число снарядов залпа (заменяет weapon.shots). */
	shots?: number;
	/** Сектор веера залпа в радианах (заменяет weapon.shotSpread). */
	spread?: number;
	/** Множитель темпа стрельбы: <1 — чаще (меняет weapon.fireRate). */
	fireRateMult?: number;
	/** Множитель урона (weapon.damageMultiplier). */
	damageMult?: number;
	/** Перекраска тела босса в фазе (colorOverride). */
	color?: string;
}

/** Внешность сущности: примитив канваса и цвета. */
export interface AppearanceSpec {
	shape: 'rect' | 'circle';
	/** Характерный размер в пикселях (сторона квадрата или диаметр). */
	size: number;
	color: string;
	/** Цвет обводки (опционально). */
	outline?: string;
	/** Показывать полоску HP над сущностью. */
	showHpBar?: boolean;
}

/** Снаряжение сущности: фабрики предметов (создаются при спавне). */
export interface LoadoutSpec {
	/** Фабрика оружия-оболочки. */
	weapon?: () => Weapon;
	/**
	 * Заменяющие модификаторы слотов оружия (по умолчанию — стартовый
	 * набор самого оружия). Пустые слоты остаются дырками.
	 */
	modifiers?: () => Modifier[];
	/** Фабрики чипов (кладутся в первые свободные слоты). */
	chips?: (() => Chip)[];
}

/** Спецификация босса: тело из сегментов и постановка появления. */
export interface BossSpec {
	/** Титул босса (имя-табличка и строки призыва). */
	title: string;
	/** Число сегментов тела позади головы (0 — босс без тела). */
	segments: number;
	/** Дистанция между сегментами в пикселях. */
	segmentGap?: number;
	/** id определения сегмента (по умолчанию `${id}_segment`). */
	segmentDef?: string;
	/** Строки катсцены при призыве (по умолчанию — стандартные). */
	summonLines?: string[];
	/** Охрана/пилоны босса: определения и смещения от головы. */
	escorts?: { id: string; dx: number; dy: number }[];
	/**
	 * id предмета из `ITEM_DEFINITIONS`, который гарантированно выпадает
	 * на месте гибели головы. Это награда-глагол зоны, а не случайный лут.
	 */
	rewardItemId?: string;
}

/** Полное декларативное описание сущности для конвейера. */
export interface EntityDefinition {
	id: string;
	name: string;
	hp: number;
	speed: number;
	/** Размер хитбокса (и базы внешности) в пикселях. */
	size: number;
	team: Team;
	/** Клан сущности: матрица вражды между кланами (по умолчанию — по команде). */
	faction?: FactionId;
	solid?: boolean;
	targetable?: boolean;
	persistent?: boolean;
	/** Опыт за убийство (для прогрессии игрока). */
	experience?: number;
	/** Данные за убийство: цифровая телеметрия, второй ресурс города. */
	dataYield?: number;
	/** Плоская броня: вычитается из каждого попадания (не ниже 1 урона). */
	armor?: number;
	/**
	 * Схема управления при переходе на это тело (перерождение):
	 * 'topdown' по умолчанию, 'tank' — W вперёд, A/D поворот.
	 */
	controlScheme?: 'topdown' | 'tank';
	appearance: AppearanceSpec;
	ai?: AiProfile;
	loadout?: LoadoutSpec;
	boss?: BossSpec;
	/** Категория журнала: враг, босс или NPC (нет — не попадает в журнал). */
	journal?: 'enemy' | 'boss' | 'npc';
	/** Лор-описание для журнала. */
	description?: string;
}

/**
 * Реестр определений. Ключ равен id определения.
 * Новые сущности добавляются сюда; классы сущностей для них не нужны.
 */
export const ENTITY_DEFINITIONS: Record<string, EntityDefinition> = {
	/** Рядовой моб клана ржавых: преследует и стреляет из дробовика. */
	rust_grunt: {
		id: 'rust_grunt',
		journal: 'enemy',
		description: 'Пехота клана ржавых: бывший шахтёрский персонал, закованный в сварные доспехи. Держится группами, стреляет очередями из обрезанных дробовиков и не задаёт вопросов.',
		name: 'Ржавый боец',
		hp: 12,
		speed: 1.2,
		size: 8,
		team: 'enemy',
		faction: 'rust',
		experience: 5,
		appearance: { shape: 'rect', size: 8, color: '#f90', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'chaser',
			aggroRange: 500,
			fireRange: 400,
			repathInterval: 60,
			leashRange: 1500,
			wanderRadius: 180,
		},
		loadout: { weapon: () => new ShotgunWeapon() },
	},

	/**
	 * БОСС-ЭТАЛОН конвейера: направленный червь из головы и сегментов.
	 * Голова идёт волной к цели и бьёт залпами из корпусной пушки;
	 * сегменты тянутся следом и гибнут вместе с головой.
	 * Чип перерождения в снаряжении: босс играбелен через ControlSwitch.
	 */
	rust_worm: {
		id: 'rust_worm',
		journal: 'boss',
		description: 'Механический червь пустоты: сегментированный бурильный комплекс, сорвавшийся с привязки. Пробивает руины насквозь, реагирует на вибрацию шагов. Пробуждается только у алтаря.',
		name: 'Ржавый червь',
		hp: 350,
		speed: 1.7,
		size: 24,
		team: 'enemy',
		faction: 'rust',
		experience: 120,
		dataYield: 2,
		controlScheme: 'tank',
		appearance: {
			shape: 'circle',
			size: 24,
			color: '#b45309',
			outline: '#fbbf24',
			showHpBar: true,
		},
		ai: {
			kind: 'worm',
			aggroRange: 600,
			fireRange: 420,
			waveAmplitude: 0.5,
			waveFrequency: 0.05,
		},
		loadout: {
			weapon: () => new BossCannonWeapon(),
			modifiers: () => [
				new DamageMultModifier(),
				new MulticastModifier(3, 0.5),
				new CorrosionModifier(),
			],
		},
		boss: {
			title: 'РЖАВЫЙ ЧЕРВЬ',
			segments: 6,
			segmentGap: 26,
			rewardItemId: 'boss_cannon',
		},
	},

	/** Осколочный моб равнины: быстрый боец с лазером. */
	glass_shard: {
		id: 'glass_shard',
		journal: 'enemy',
		description: 'Оживший осколок стеклянной равнины: медленно плывёт к цели и бьёт лучом преломлённого света. Красив, тих и совершенно равнодушен к тому, что вы дышите.',
		name: 'Стеклянный осколок',
		hp: 10,
		speed: 1.6,
		size: 8,
		team: 'enemy',
		faction: 'glass',
		experience: 6,
		appearance: { shape: 'rect', size: 8, color: '#a5f3fc', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'timid',
			aggroRange: 520,
			fireRange: 380,
			repathInterval: 50,
			leashRange: 1400,
			wanderRadius: 200,
			fleeBelow: 0.4,
		},
		loadout: { weapon: () => new LaserGunWeapon(), modifiers: () => [new MarkModifier()] },
	},

	/** Ближний моб равнины: очень быстрый, слабый, с пистолетом. */
	glass_wisp: {
		id: 'glass_wisp',
		journal: 'enemy',
		description: 'Стеклянный блик: быстрая искра отражений, рождается там, где свет ломается о дюны. Нападает роем, сгорает от одного меткого попадания.',
		name: 'Стеклянный блик',
		hp: 6,
		speed: 2.4,
		size: 6,
		team: 'enemy',
		faction: 'glass',
		experience: 4,
		dataYield: 1,
		appearance: { shape: 'circle', size: 6, color: '#e0f2fe', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 600,
			fireRange: 300,
			repathInterval: 40,
			leashRange: 1600,
			wanderRadius: 240,
		},
		loadout: { weapon: () => new PistolWeapon(), modifiers: () => [new ShockModifier()] },
	},

	/** Поселенец: дружелюбный NPC восстановленных домов и города. */
	settler: {
		id: 'settler',
		journal: 'npc',
		description: 'Поселенец восстановленных домов: один из тех, кто решился жить среди руин. Чинит стены, разводит грибницы и охотно делится новостями — но не выходит за порог без необходимости.',
		name: 'Поселенец',
		hp: 30,
		speed: 0.6,
		size: 9,
		team: 'player',
		faction: 'town',
		appearance: { shape: 'circle', size: 9, color: '#93c5fd', showHpBar: false },
		ai: { kind: 'settler' },
		loadout: { weapon: () => new PistolWeapon() },
	},

	/** Моб ледяных полей: медленный стрелок, держит дистанцию. */
	ice_shard: {
		id: 'ice_shard',
		journal: 'enemy',
		description: 'Ледяной осколок: вмороженный в торос обломок дозиметрической вышки поля. Накопив холод, бросается в атаку и рассыпается ледяным взрывом.',
		name: 'Ледяной осколок',
		hp: 12,
		speed: 1.4,
		size: 8,
		team: 'enemy',
		faction: 'frost',
		experience: 6,
		dataYield: 1,
		appearance: { shape: 'rect', size: 8, color: '#bfdbfe', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'kamikaze',
			aggroRange: 500,
			repathInterval: 30,
			leashRange: 1400,
			wanderRadius: 160,
			explodeTrigger: 34,
			explodeRadius: 70,
			explodeDamage: 18,
			chargeSpeedMult: 1.8,
		},
		loadout: { weapon: () => new LaserGunWeapon(), modifiers: () => [new FrostModifier()] },
	},

	/**
	 * БОСС ледяных полей «Иней-мать»: подвижная жрица холода. Держит
	 * дистанцию, бьёт плазмой с морозом и тащит за собой трёх ледяных
	 * осколков-камикадзе. Пока она жива, поле не отпускает.
	 */
	frost_matriarch: {
		id: 'frost_matriarch',
		journal: 'boss',
		description:
			'Иней-мать: высокая фигура из вмороженных в лёд позвонков, которую ледяные осколки приняли за свою. Не командует ими — просто идёт вперёд, и они идут следом. Её залпы несут холод, а свита рассыпается ледяными взрывами.',
		name: 'Иней-мать',
		hp: 360,
		speed: 1.05,
		size: 20,
		armor: 1,
		team: 'enemy',
		faction: 'frost',
		experience: 140,
		dataYield: 3,
		appearance: {
			shape: 'circle',
			size: 20,
			color: '#7dd3fc',
			outline: '#f0f9ff',
			showHpBar: true,
		},
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 680,
			fireRange: 460,
			repathInterval: 50,
			leashRange: 1600,
			wanderRadius: 160,
		},
		loadout: {
			weapon: () => new PlasmaRifleWeapon(),
			modifiers: () => [
				new FrostModifier(),
				new MulticastModifier(2, 0.35),
				new DamageMultModifier(),
			],
		},
		boss: {
			title: 'ИНЕЙ-МАТЬ',
			segments: 0,
			rewardItemId: 'mod_frost',
			escorts: [
				{ id: 'ice_shard', dx: 0, dy: -80 },
				{ id: 'ice_shard', dx: -70, dy: 60 },
				{ id: 'ice_shard', dx: 70, dy: 60 },
			],
			summonLines: [
				'Снег встаёт дыбом: под коркой льда что-то пошло.',
				'ИНЕЙ-МАТЬ пробуждена.',
				'Осколки тянутся к ней, как дети к единственному теплу.',
			],
		},
	},

	/**
	 * БОСС-ЭТАЛОН «турель»: Стеклянный страж не движется, держит ствол на
	 * цели и бьёт лучевыми залпами. Второй эталон поведения конвейера.
	 */
	glass_warden: {
		id: 'glass_warden',
		journal: 'boss',
		description: 'Стеклянный страж: неподвижная турель-хранительница равнины, собранная из цельного монолита. Не преследует — не нужно: её залпы достают всё, что движется в прямой видимости.',
		name: 'Стеклянный страж',
		hp: 300,
		speed: 0,
		size: 22,
		team: 'enemy',
		faction: 'glass',
		experience: 100,
		dataYield: 4,
		controlScheme: 'tank',
		appearance: {
			shape: 'circle',
			size: 22,
			color: '#0ea5e9',
			outline: '#e0f2fe',
			showHpBar: true,
		},
		ai: {
			kind: 'turret',
			fireRange: 480,
			phases: [
				{ hpBelow: 1 },
				{ hpBelow: 0.6, shots: 3, spread: 0.5, fireRateMult: 0.75 },
				{
					hpBelow: 0.3,
					shots: 8,
					spread: Math.PI * 2 * (7 / 8),
					fireRateMult: 0.6,
					damageMult: 1.25,
					color: '#f87171',
				},
			],
		},
		loadout: {
			weapon: () => new LaserGunWeapon(),
			modifiers: () => [new DamageMultModifier(), new MulticastModifier(2, 0.4), new ShockModifier()],
		},
		boss: {
			title: 'СТЕКЛЯННЫЙ СТРАЖ',
			segments: 0,
			rewardItemId: 'mod_split',
		},
	},

	/** Сегмент тела червя: следует за лидером, урон не наносит. */
	rust_worm_segment: {
		id: 'rust_worm_segment',
		name: 'Сегмент червя',
		hp: 60,
		speed: 2.2,
		size: 16,
		team: 'enemy',
		faction: 'rust',
		appearance: { shape: 'circle', size: 16, color: '#92400e', showHpBar: true },
		ai: { kind: 'follower', followDistance: 26 },
	},

	/** Иней-ходок: ranged chaser ледяных полей, достаёт холодом с дистанции. */
	frost_stalker: {
		id: 'frost_stalker',
		journal: 'enemy',
		description:
			'Иней-ходок: долговязая фигура из вмёрзших костей, которую поле собрало само. Идёт ровно, не разгоняясь, и стреляет короткими очередями, от которых пальцы стынут на спусковом крючке.',
		name: 'Иней-ходок',
		hp: 14,
		speed: 1.5,
		size: 8,
		team: 'enemy',
		faction: 'frost',
		experience: 6,
		appearance: {
			shape: 'rect',
			size: 8,
			color: '#7dd3fc',
			outline: '#e0f2fe',
			showHpBar: true,
		},
		ai: {
			kind: 'enemy',
			behavior: 'chaser',
			aggroRange: 560,
			fireRange: 360,
			repathInterval: 45,
			leashRange: 1500,
			wanderRadius: 200,
		},
		loadout: {
			weapon: () => new PistolWeapon(),
			modifiers: () => [new FrostModifier()],
		},
	},

	/** Быстрый пёс клана ржавых: догоняет и кусает очередями. */
	scrap_hound: {
		id: 'scrap_hound',
		journal: 'enemy',
		description: 'Мусорный пёс: четвероногий каркас на гироскопах, собранный ржавыми из подручного лома. Охотится сворами, берёт скоростью и наглостью — пока хозяева спорят о добыче, пёс уже рядом.',
		name: 'Мусорный пёс',
		hp: 8,
		speed: 2.2,
		size: 7,
		team: 'enemy',
		faction: 'scrap',
		experience: 4,
		appearance: { shape: 'rect', size: 7, color: '#d97706', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'chaser',
			aggroRange: 540,
			fireRange: 320,
			repathInterval: 40,
			leashRange: 1500,
			wanderRadius: 240,
		},
		loadout: { weapon: () => new PistolWeapon() },
	},

	/** Тяжёлый ползун пепла: медленный, живучий, бьёт дробью. */
	ash_crawler: {
		id: 'ash_crawler',
		journal: 'enemy',
		description: 'Пепельный ползун: низкий бронированный корпус на гусеничных лентах, весь в спекшейся золе. Никуда не спешит — знает, что дробовик достанет и так.',
		name: 'Пепельный ползун',
		hp: 16,
		speed: 1.0,
		size: 10,
		team: 'enemy',
		faction: 'ash',
		experience: 7,
		appearance: { shape: 'rect', size: 10, color: '#78716c', outline: '#a8a29e', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'chaser',
			aggroRange: 500,
			fireRange: 380,
			repathInterval: 60,
			leashRange: 1400,
			wanderRadius: 160,
		},
		loadout: { weapon: () => new ShotgunWeapon(), modifiers: () => [new BurnModifier()] },
	},

	/** Искра-камикадзе: маленькая, быстрая, очень горячая. */
	cinder_mite: {
		id: 'cinder_mite',
		journal: 'enemy',
		description: 'Золовка: тлеющий комок расплава с зачатками злой воли. Летит к цели молча и на полной скорости — последний метр всегда общий для вас обоих.',
		name: 'Золовка',
		hp: 5,
		speed: 2.6,
		size: 6,
		team: 'enemy',
		faction: 'ash',
		experience: 3,
		appearance: { shape: 'circle', size: 6, color: '#fb923c', outline: '#fde047', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'kamikaze',
			aggroRange: 480,
			repathInterval: 30,
			leashRange: 1300,
			wanderRadius: 140,
			explodeTrigger: 30,
			explodeRadius: 55,
			explodeDamage: 12,
			chargeSpeedMult: 2.0,
		},
	},

	/** Снайпер бункера: держит максимальную дистанцию, бьёт рельсотроном. */
	rust_sniper: {
		id: 'rust_sniper',
		journal: 'enemy',
		description: 'Ржавый снайпер: часами сидит в коридорах бункера, приникнув к рельсотрону. Предпочитает не сближаться — и очень удивляется, когда сближаются с ним.',
		name: 'Ржавый снайпер',
		hp: 10,
		speed: 0.9,
		size: 8,
		team: 'enemy',
		faction: 'rust',
		experience: 8,
		appearance: { shape: 'rect', size: 8, color: '#94a3b8', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 750,
			fireRange: 600,
			repathInterval: 70,
			leashRange: 1800,
			wanderRadius: 120,
		},
		loadout: { weapon: () => new RailgunWeapon(), modifiers: () => [new MarkModifier()] },
	},

	/** Щитоносец бункера: медленный, бронированный, бьёт в упор дробью. */
	rust_bulwark: {
		id: 'rust_bulwark',
		journal: 'enemy',
		description: 'Ржавый щитоносец: сварной корпус на коротких ногах, обвешанный кусками шлюзовых ворот. Достаточно медленный, чтобы его обойти, и достаточно упрямый, чтобы не дать этого сделать.',
		name: 'Ржавый щитоносец',
		hp: 95,
		speed: 0.75,
		size: 18,
		armor: 5,
		team: 'enemy',
		faction: 'rust',
		experience: 22,
		appearance: {
			shape: 'rect',
			size: 18,
			color: '#78716c',
			outline: '#292524',
			showHpBar: true,
		},
		ai: {
			kind: 'enemy',
			behavior: 'chaser',
			aggroRange: 420,
			fireRange: 220,
			repathInterval: 80,
			leashRange: 900,
			wanderRadius: 90,
		},
		loadout: {
			weapon: () => new ShotgunWeapon(),
			modifiers: () => [new CorrosionModifier()],
		},
	},

	/** Оверсир: элитный офицер охраны, держит дистанцию и метит цель. */
	rust_overseer: {
		id: 'rust_overseer',
		journal: 'enemy',
		description: 'Оверсир клана ржавых: последний, кто ещё помнит устав. Носит уцелевший офицерский контур, стреляет плазмой с дистанции и вызывает подкрепление одним нажатием. Подчинённые его не любят; он считает это дисциплиной.',
		name: 'Оверсир',
		hp: 210,
		speed: 1.35,
		size: 14,
		armor: 2,
		team: 'enemy',
		faction: 'rust',
		experience: 65,
		appearance: {
			shape: 'circle',
			size: 14,
			color: '#a78bfa',
			outline: '#4c1d95',
			showHpBar: true,
		},
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 700,
			fireRange: 520,
			repathInterval: 45,
			leashRange: 1400,
			wanderRadius: 140,
		},
		loadout: {
			weapon: () => new PlasmaRifleWeapon(),
			modifiers: () => [new MarkModifier(), new ShockModifier()],
		},
	},

	/**
	 * Деплойер бункера: держит дистанцию и ставит рядом вспомогательные
	 * турели, пока его не заставят замолчать.
	 */
	rust_deployer: {
		id: 'rust_deployer',
		journal: 'enemy',
		description:
			'Ржавый деплойер: инженерный корпус с гнездом установки на спине. Не любит подходить близко и не видит смысла воевать лично, пока можно поставить ещё одну турель и уйти за угол.',
		name: 'Ржавый деплойер',
		hp: 70,
		speed: 1.15,
		size: 13,
		armor: 1,
		team: 'enemy',
		faction: 'rust',
		experience: 30,
		appearance: {
			shape: 'rect',
			size: 13,
			color: '#a8a29e',
			outline: '#44403c',
			showHpBar: true,
		},
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 650,
			fireRange: 420,
			repathInterval: 50,
			leashRange: 1300,
			wanderRadius: 120,
			deploy: {
				defId: 'rust_deployer_turret',
				interval: 260,
				max: 2,
				radius: 55,
			},
		},
		loadout: {
			weapon: () => new PistolWeapon(),
			modifiers: () => [new ShockModifier()],
		},
	},

	/** Турель, которую ставит деплойер: дешёвая, но не безобидная. */
	rust_deployer_turret: {
		id: 'rust_deployer_turret',
		name: 'Выносная турель',
		hp: 32,
		speed: 0,
		size: 10,
		team: 'enemy',
		faction: 'rust',
		experience: 8,
		appearance: {
			shape: 'rect',
			size: 10,
			color: '#78716c',
			outline: '#f59e0b',
			showHpBar: true,
		},
		ai: { kind: 'turret', fireRange: 380 },
		loadout: {
			weapon: () => new PistolWeapon(),
			modifiers: () => [new ShockModifier()],
		},
	},

	/**
	 * БОСС бункера «Смотритель»: неподвижная турель на лафете, окружённая
	 * четырьмя пилонами. Пилоны — отдельные турели, и именно они делают
	 * арену опасной; сам Смотритель переходит в ярость по фазам HP.
	 */
	bunker_warden: {
		id: 'bunker_warden',
		journal: 'boss',
		description:
			'Смотритель бункера: последняя автоматическая турель комплекса, всё ещё исполняющая приказ, которого больше нет. Пилоны по углам зала стреляют сами, а сам Смотритель считает секунды до конца смены. Смена не кончается.',
		name: 'Смотритель',
		hp: 520,
		speed: 0,
		size: 28,
		armor: 3,
		team: 'enemy',
		faction: 'rust',
		experience: 220,
		dataYield: 3,
		appearance: {
			shape: 'circle',
			size: 28,
			color: '#64748b',
			outline: '#f59e0b',
			showHpBar: true,
		},
		ai: {
			kind: 'turret',
			fireRange: 560,
			// Раз в цикл Смотритель открывает люк охлаждения: пока он закрыт,
			// броня держит всё, а в открытое окно можно вложить весь урон.
			vulnerabilityWindow: {
				closedTicks: 220,
				telegraphTicks: 45,
				openTicks: 120,
			},
			phases: [
				{
					hpBelow: 0.66,
					shots: 4,
					spread: 0.7,
					fireRateMult: 0.7,
					damageMult: 1.3,
					color: '#78716c',
				},
				{
					hpBelow: 0.33,
					shots: 6,
					spread: 1.0,
					fireRateMult: 0.5,
					damageMult: 1.6,
					color: '#b91c1c',
				},
			],
		},
		loadout: {
			weapon: () => new LaserGunWeapon(),
			modifiers: () => [new MulticastModifier(3, 0.45), new MarkModifier()],
		},
		boss: {
			title: 'СМОТРИТЕЛЬ',
			segments: 0,
			rewardItemId: 'mod_multicast',
			escorts: [
				{ id: 'bunker_pylon', dx: -140, dy: -140 },
				{ id: 'bunker_pylon', dx: 140, dy: -140 },
				{ id: 'bunker_pylon', dx: -140, dy: 140 },
				{ id: 'bunker_pylon', dx: 140, dy: 140 },
			],
			summonLines: [
				'Смотритель бункера просыпается от шагов в пустом зале.',
				'Четыре пилона поднимают стволы: приказ всё ещё в силе.',
				'Смена не кончается. Отключите питание — или закончите её сами.',
			],
		},
	},

	/** Пилон Смотрителя: неподвижная турель, бьющая шоком по площади. */
	bunker_pylon: {
		id: 'bunker_pylon',
		name: 'Пилон охраны',
		hp: 90,
		speed: 0,
		size: 14,
		team: 'enemy',
		faction: 'rust',
		experience: 18,
		appearance: {
			shape: 'rect',
			size: 14,
			color: '#475569',
			outline: '#38bdf8',
			showHpBar: true,
		},
		ai: {
			kind: 'turret',
			fireRange: 480,
		},
		loadout: {
			weapon: () => new LaserGunWeapon(),
			modifiers: () => [new ShockModifier()],
		},
	},

	/** Часовой кристальных залов: методичный лучник-дистанционщик. */
	crystal_sentinel: {
		id: 'crystal_sentinel',
		journal: 'enemy',
		description: 'Кристальный часовой: выросшая из стены зала призма с лазерной жилой внутри. Патрулирует свои коридоры по вечному расписанию и не понимает слова «гость».',
		name: 'Кристальный часовой',
		hp: 18,
		speed: 1.1,
		size: 9,
		team: 'enemy',
		faction: 'crystal',
		experience: 8,
		dataYield: 1,
		appearance: { shape: 'rect', size: 9, color: '#c084fc', outline: '#e9d5ff', showHpBar: true },
		ai: {
			kind: 'enemy',
			behavior: 'kiter',
			aggroRange: 620,
			fireRange: 420,
			repathInterval: 55,
			leashRange: 1600,
			wanderRadius: 180,
		},
		loadout: { weapon: () => new LaserGunWeapon(), modifiers: () => [new ShockModifier()] },
	},

	/**
	 * БОСС пепельных пустошей: неподвижная крепость на орудийном лафете.
	 * Три фазы: одиночные ракеты → веер → кольцо залпа с удвоенной яростью.
	 */
	scrap_tyrant: {
		id: 'scrap_tyrant',
		journal: 'boss',
		description: 'Скрепный тиран: вросший в платформу артиллерийский лафет, собранный из всего, что пережило падение. Не ходит — ему приносят всё сами. Пробуждается у алтаря пепельных пустошей.',
		name: 'Скрепный тиран',
		hp: 420,
		speed: 0,
		size: 24,
		team: 'enemy',
		faction: 'scrap',
		experience: 150,
		dataYield: 3,
		controlScheme: 'tank',
		appearance: {
			shape: 'circle',
			size: 24,
			color: '#737373',
			outline: '#f97316',
			showHpBar: true,
		},
		ai: {
			kind: 'turret',
			fireRange: 520,
			phases: [
				{ hpBelow: 1 },
				{ hpBelow: 0.6, shots: 4, spread: 1.1, fireRateMult: 0.8 },
				{
					hpBelow: 0.3,
					shots: 10,
					spread: Math.PI * 2 * (9 / 10),
					fireRateMult: 0.6,
					damageMult: 1.25,
					color: '#f97316',
				},
			],
		},
		loadout: {
			weapon: () => new RocketLauncherWeapon(),
			modifiers: () => [new BurnModifier()],
		},
		boss: {
			title: 'СКРЕПНЫЙ ТИРАН',
			segments: 0,
			rewardItemId: 'mod_explosive_end',
			summonLines: [
				'Пепел взмывает столбом: площадка алтаря дрожит.',
				'СКРЕПНЫЙ ТИРАН пробуждён.',
				'Его орудия помнят ещё первый день падения.',
			],
		},
	},

	/**
	 * БОСС кристальных залов: змей из головы и пяти сегментов.
	 * Быстрее ржавого червя, шире волна, плазменный залп.
	 */
	crystal_serpent: {
		id: 'crystal_serpent',
		journal: 'boss',
		description: 'Кристальный змей: живая цепь преломляющих граней, прописанная в коридорах залов. Огибает колонны так плавно, что успеваешь залюбоваться — и зря.',
		name: 'Кристальный змей',
		hp: 300,
		speed: 2.0,
		size: 20,
		team: 'enemy',
		faction: 'crystal',
		experience: 130,
		dataYield: 4,
		controlScheme: 'tank',
		appearance: {
			shape: 'circle',
			size: 20,
			color: '#8b5cf6',
			outline: '#ddd6fe',
			showHpBar: true,
		},
		ai: {
			kind: 'worm',
			aggroRange: 640,
			fireRange: 420,
			waveAmplitude: 0.7,
			waveFrequency: 0.06,
		},
		loadout: {
			weapon: () => new PlasmaRifleWeapon(),
			modifiers: () => [new FrostModifier()],
		},
		boss: {
			title: 'КРИСТАЛЬНЫЙ ЗМЕЙ',
			segments: 5,
			segmentGap: 22,
			rewardItemId: 'mod_sinusoidal',
			summonLines: [
				'Грани арены вспыхивают изнутри: залы проснулись.',
				'КРИСТАЛЬНЫЙ ЗМЕЙ пробуждён.',
				'Он помнит всех, кто ходил по этим коридорам до вас.',
			],
		},
	},

	/** Сегмент тела кристального змея. */
	crystal_serpent_segment: {
		id: 'crystal_serpent_segment',
		name: 'Грань змея',
		hp: 45,
		speed: 2.4,
		size: 14,
		team: 'enemy',
		faction: 'crystal',
		appearance: { shape: 'circle', size: 14, color: '#a78bfa', showHpBar: true },
		ai: { kind: 'follower', followDistance: 22 },
	},

	/** Странник пустошей: мирный NPC, бродит далеко от домов. */
	scavenger: {
		id: 'scavenger',
		journal: 'npc',
		description: 'Мусорщик: одиночка, променявший стены дома на бесконечные переходы между тайниками. Бормочет про урожай лома, кивает всем подряд и никогда не задерживается на одном месте надолго.',
		name: 'Мусорщик',
		hp: 25,
		speed: 0.7,
		size: 9,
		team: 'player',
		faction: 'town',
		appearance: { shape: 'circle', size: 9, color: '#a3e635', showHpBar: false },
		ai: { kind: 'settler' },
	},
};

/**
 * Возвращает определение сущности по id.
 * @param id - Идентификатор определения в реестре
 * @returns Определение сущности
 * @throws Error, если определения нет в реестре
 */
export function getEntityDefinition(id: string): EntityDefinition {
	const definition = ENTITY_DEFINITIONS[id];
	if (!definition) {
		throw new Error(`Unknown entity definition: ${id}`);
	}
	return definition;
}
