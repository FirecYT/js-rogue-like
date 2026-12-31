import type { Item } from '../../items/Item';
import { PistolWeapon } from '../../items/weapons/PistolWeapon';
import { LaserGunWeapon } from '../../items/weapons/LaserGunWeapon';
import { ShotgunWeapon } from '../../items/weapons/ShotgunWeapon';
import { FlamethrowerWeapon } from '../../items/weapons/FlamethrowerWeapon';
import { RocketLauncherWeapon } from '../../items/weapons/RocketLauncherWeapon';
import { BossCannonWeapon } from '../../items/weapons/BossCannonWeapon';
import { MinigunWeapon } from '../../items/weapons/MinigunWeapon';
import { RailgunWeapon } from '../../items/weapons/RailgunWeapon';
import { PlasmaRifleWeapon } from '../../items/weapons/PlasmaRifleWeapon';
import { BurstRifleWeapon } from '../../items/weapons/BurstRifleWeapon';
import { ArcThrowerWeapon } from '../../items/weapons/ArcThrowerWeapon';
import { NailgunWeapon } from '../../items/weapons/NailgunWeapon';
import {
	DamagePlusModifier,
	DamageMultModifier,
	PierceModifier,
	SinusoidalModifier,
	MulticastModifier,
	ExplosiveEndModifier,
	DestructModifier,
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
import { DashChip } from '../../items/chips/DashChip';
import { TeleportChip } from '../../items/chips/TeleportChip';
import { RebirthChip } from '../../items/chips/RebirthChip';
import { HealChip } from '../../items/chips/HealChip';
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
import { EmergencyLoopChip } from '../../items/chips/EmergencyLoopChip';
import { HasteLoopChip } from '../../items/chips/HasteLoopChip';
import { ChipEchoChip } from '../../items/chips/ChipEchoChip';

/** Вид предмета для вкладок журнала и слотов инвентаря. */
export type ItemKind = 'weapon' | 'modifier' | 'chip';

/**
 * Декларативная запись журнала/сейвов предмета: человекочитаемое имя,
 * лор-описание и фабрика нового экземпляра (id совпадает с id класса).
 */
export interface ItemJournalDefinition {
	id: string;
	kind: ItemKind;
	name: string;
	description: string;
	factory: () => Item;
}

/**
 * Реестр предметов: единая таблица для журнала, сохранений и выдачи.
 * Ключ равен id предмета.
 */
export const ITEM_DEFINITIONS: Record<string, ItemJournalDefinition> = {
	pistol: {
		id: 'pistol',
		kind: 'weapon',
		name: 'Pistol',
		description:
			'Табельный пистолет смотрителя руин: три патрона честного калибра и бесконечный запас терпения. Оружие, с которого начинает каждый вошедший в пустоту.',
		factory: () => new PistolWeapon(),
	},
	laser_gun: {
		id: 'laser_gun',
		kind: 'weapon',
		name: 'Laser Gun',
		description:
			'Лучевой излучатель стеклянных дюн: бьёт тонким лучом с перезарядкой в две секунды. Не оставляет гильз — только оплавленные точки на стенах.',
		factory: () => new LaserGunWeapon(),
	},
	shotgun: {
		id: 'shotgun',
		kind: 'weapon',
		name: 'Shotgun',
		description:
			'Обрез шахтёрского дробовика клана ржавых: ведро дроби в упор решает большинство споров о территориальной принадлежности руин.',
		factory: () => new ShotgunWeapon(),
	},
	flamethrower: {
		id: 'flamethrower',
		kind: 'weapon',
		name: 'Flamethrower',
		description:
			'Смесевый огнемёт восстановителей: выжигает грибницу плесени и всё остальное, что не успело уйти из конуса пламени.',
		factory: () => new FlamethrowerWeapon(),
	},
	rocket_launcher: {
		id: 'rocket_launcher',
		kind: 'weapon',
		name: 'Rocket Launcher',
		description:
			'Реактивный метатель бункера: один выстрел, одна стена меньше. Требует уважения к радиусу собственного поражения.',
		factory: () => new RocketLauncherWeapon(),
	},
	boss_cannon: {
		id: 'boss_cannon',
		kind: 'weapon',
		name: 'Корпусная пушка',
		description:
			'Снятая с корпуса червя корпусная пушка: тяжёлый снаряд, тяжёлая отдача, тяжёлые воспоминания у всего, что выживет после залпа.',
		factory: () => new BossCannonWeapon(),
	},
	minigun: {
		id: 'minigun',
		kind: 'weapon',
		name: 'Minigun',
		description:
			'Многоствольный пулемёт бункерной охраны: четыре выстрела в секунду честного калибра. Точность спорная, аргументация убедительная.',
		factory: () => new MinigunWeapon(),
	},
	railgun: {
		id: 'railgun',
		kind: 'weapon',
		name: 'Railgun',
		description:
			'Рельсотрон кристальных залов: разгоняет снаряд вдоль проводящих граней и отпускает с концом коридора. Перезарядка долгая — попадание последнее.',
		factory: () => new RailgunWeapon(),
	},
	plasma_rifle: {
		id: 'plasma_rifle',
		kind: 'weapon',
		name: 'Plasma Rifle',
		description:
			'Плазменная винтовка пепельных пустошей: неторопливые сгустки света, которые почему-то всегда догоняют того, кто убегал. Работает даже под пеплом.',
		factory: () => new PlasmaRifleWeapon(),
	},
	burst_rifle: {
		id: 'burst_rifle',
		kind: 'weapon',
		name: 'Очередь',
		description:
			'Трёхпульный карабин смотрителей: короткая очередь узким веером — компромисс между честным пистолетом и дробовиком, который бьёт в упор. Экономит патроны ровно настолько, чтобы не думать о них вслух.',
		factory: () => new BurstRifleWeapon(),
	},
	arc_thrower: {
		id: 'arc_thrower',
		kind: 'weapon',
		name: 'Дуговой метатель',
		description:
			'Тяжёлый излучатель из кристальных залов: луч с врождённым разрядом, который перескакивает на соседей. Контур греется быстро и остывает неохотно — как и все, кто здесь работал.',
		factory: () => new ArcThrowerWeapon(),
	},
	nailgun: {
		id: 'nailgun',
		kind: 'weapon',
		name: 'Гвоздемёт',
		description:
			'Скорострельный гвоздемёт бункерных ремонтников: крошечный урон, огромный темп и нагрев. Верующие в калибр смеются, пока гвозди не заканчиваются вместе с ними.',
		factory: () => new NailgunWeapon(),
	},
	mod_damage_plus: {
		id: 'mod_damage_plus',
		kind: 'modifier',
		name: 'Урон +3',
		description:
			'Притирочный модуль ствола: добавляет фиксированную навеску урона к каждому снаряду. Грубо, зато предсказуемо.',
		factory: () => new DamagePlusModifier(),
	},
	mod_damage_mult: {
		id: 'mod_damage_mult',
		kind: 'modifier',
		name: 'Урон ×2',
		description:
			'Компрессор заряда: умножает урон снаряда на коэффициент. Любимец тех, кто сначала стреляет, потом считает.',
		factory: () => new DamageMultModifier(),
	},
	mod_pierce: {
		id: 'mod_pierce',
		kind: 'modifier',
		name: 'Пронзание',
		description:
			'Сердечник из обломка монолита: снаряд проходит сквозь цели, поражая всех на линии. Стекло одобряет.',
		factory: () => new PierceModifier(),
	},
	mod_sinusoidal: {
		id: 'mod_sinusoidal',
		kind: 'modifier',
		name: 'Синусоида',
		description:
			'Стабилизатор-возмутитель: заставляет снаряд идти волной. Попадание становится лотереей, зато скучно не бывает.',
		factory: () => new SinusoidalModifier(),
	},
	mod_multicast: {
		id: 'mod_multicast',
		kind: 'modifier',
		name: 'Мультикаст ×2',
		description:
			'Разветвитель казённой части: одно нажатие — несколько снарядов с веером расхождения. Расход патронов не комментируем.',
		factory: () => new MulticastModifier(2, 0.3),
	},
	mod_explosive_end: {
		id: 'mod_explosive_end',
		kind: 'modifier',
		name: 'Разрывной снаряд',
		description:
			'Контактный детонатор: снаряд завершает путь вспышкой по площади. Держите дистанцию — свою, а не чужую.',
		factory: () => new ExplosiveEndModifier(),
	},
	mod_destruct: {
		id: 'mod_destruct',
		kind: 'modifier',
		name: 'Разрушение',
		description:
			'Инженерный заряд: снаряд крошит стены и перекрытия. Иногда лучший путь через руины — прямо через руины.',
		factory: () => new DestructModifier(),
	},
	mod_homing: {
		id: 'mod_homing',
		kind: 'modifier',
		name: 'Самонаведение',
		description:
			'Сенсорная головка наведения: снаряд доворачивает курс к ближайшей враждебной цели. Промаз остаётся в прошлом, бюджет — в руинах.',
		factory: () => new HomingModifier(),
	},
	mod_split: {
		id: 'mod_split',
		kind: 'modifier',
		name: 'Расщепление',
		description:
			'Призма-расщепитель: один снаряд выходит из ствола широким веером из трёх. Для тех, кто не выбирал между «туда» и «сюда».',
		factory: () => new SplitModifier(),
	},
	mod_burn: {
		id: 'mod_burn',
		kind: 'modifier',
		name: 'Поджиг',
		description:
			'Фосфорная насадка: снаряд оставляет на цели огонь, который не спрашивает разрешения. Пахнет дешёвым триумфом.',
		factory: () => new BurnModifier(),
	},
	mod_frost: {
		id: 'mod_frost',
		kind: 'modifier',
		name: 'Криозаряд',
		description:
			'Криоконтур: замораживает цель и замедляет её. Лёд разбивается от следующего попадания — это не баг, это физика.',
		factory: () => new FrostModifier(),
	},
	mod_shock: {
		id: 'mod_shock',
		kind: 'modifier',
		name: 'Разряд',
		description:
			'Дуговой конденсатор: разряд перескакивает на соседей. Чем плотнее толпа, тем убедительнее аргумент.',
		factory: () => new ShockModifier(),
	},
	mod_corrosion: {
		id: 'mod_corrosion',
		kind: 'modifier',
		name: 'Кислота',
		description:
			'Кислотный сердечник: разъедает броню, и следующие попадания бьют глубже. Всё, что осталось, уже не считается.',
		factory: () => new CorrosionModifier(),
	},
	mod_mark: {
		id: 'mod_mark',
		kind: 'modifier',
		name: 'Метка',
		description:
			'Целеуказатель: помеченная цель получает больше урона от всех. Метка держится дольше, чем обида.',
		factory: () => new MarkModifier(),
	},
	mod_third_shot_nova: {
		id: 'mod_third_shot_nova',
		kind: 'modifier',
		name: 'Третий импульс',
		description:
			'Каждый третий выстрел вызывает импульс вокруг стрелка. Осколки не спрашивают, чьи они.',
		factory: () => new ThirdShotNovaModifier(),
	},
	mod_kill_heal: {
		id: 'mod_kill_heal',
		kind: 'modifier',
		name: 'Пир победы',
		description:
			'Каждое убийство возвращает немного здоровья. Вкус победы — металлический.',
		factory: () => new KillHealModifier(),
	},
	mod_kill_explosion: {
		id: 'mod_kill_explosion',
		kind: 'modifier',
		name: 'Погребальный залп',
		description:
			'Убитый враг детонирует: осколки достают всех, кто стоял слишком близко к своему товарищу.',
		factory: () => new KillExplosionModifier(),
	},
	mod_kill_haste: {
		id: 'mod_kill_haste',
		kind: 'modifier',
		name: 'Импульс охоты',
		description:
			'Каждое убийство разгоняет носителя на несколько секунд. Чем быстрее сеешь, тем быстрее бежишь.',
		factory: () => new KillHasteModifier(),
	},
	mod_fifth_shot_nova: {
		id: 'mod_fifth_shot_nova',
		kind: 'modifier',
		name: 'Пятый удар',
		description:
			'Каждый пятый выстрел срывается в импульс вокруг стрелка. Считайте сами — или не считайте.',
		factory: () => new FifthShotNovaModifier(),
	},
	mod_hit_slow: {
		id: 'mod_hit_slow',
		kind: 'modifier',
		name: 'Замедление',
		description:
			'Попадание налипает на сочленения: цель двигается и стреляет медленнее. Обычная карта статуса, без отдельного триггера.',
		factory: () => new SlowModifier(),
	},
	mod_detonator: {
		id: 'mod_detonator',
		kind: 'modifier',
		name: 'Детонатор',
		description:
			'Разделитель стека: карты правее собираются в отдельный payload и вылетают при попадании основного снаряда. Глубина один, дальше детонаторы не срабатывают.',
		factory: () => new DetonatorModifier(),
	},
	mod_valve: {
		id: 'mod_valve',
		kind: 'modifier',
		name: 'Вентиль',
		description:
			'Сбросной клапан: обнуляет накопленное тепло карт левее. Собственное тепло клапана остаётся — за сброс тоже платят.',
		factory: () => new ValveModifier(),
	},
	mod_echo: {
		id: 'mod_echo',
		kind: 'modifier',
		name: 'Эхо',
		description:
			'Резонатор: повторяет следующую карту ещё раз; тепло карты платится один раз. Несколько эхо подряд складываются — каждое добавляет ещё один повтор. Детонатор не копирует.',
		factory: () => new EchoModifier(),
	},
	mod_third_shot_heal: {
		id: 'mod_third_shot_heal',
		kind: 'modifier',
		name: 'Ровный ритм',
		description:
			'Каждый третий выстрел возвращает немного здоровья. Стрельба в ритм — почти медитация, только громче.',
		factory: () => new ThirdShotHealModifier(),
	},
	dash: {
		id: 'dash',
		kind: 'chip',
		name: 'Dash',
		description:
			'Импульсный чип рывка: короткий сверхсветовой прыжок в сторону движения. Перезарядка болезненна для конденсаторов и для преследователей.',
		factory: () => new DashChip(),
	},
	teleport: {
		id: 'teleport',
		kind: 'chip',
		name: 'Quantum Leap',
		description:
			'Чип квантового скачка: меняет владельца местами с точкой прицеливания. Побочный эффект — ощущение, что точка прицеливания тоже кое-кого поменяла.',
		factory: () => new TeleportChip(),
	},
	rebirth: {
		id: 'rebirth',
		kind: 'chip',
		name: 'Перерождение',
		description:
			'Чип переноса сознания: при смерти тела сознание переезжает в ближайшего живого носителя. Юридически это всё ещё вы. Почти.',
		factory: () => new RebirthChip(),
	},
	heal: {
		id: 'heal',
		kind: 'chip',
		name: 'Repair Kit',
		description:
			'Ремкомплект смотрителя: нанитная паста, жгут и немного упрямства. Возвращает 300 HP мгновенно; заряд восстанавливается мучительно долго.',
		factory: () => new HealChip(),
	},
	shield: {
		id: 'shield',
		kind: 'chip',
		name: 'Shield',
		description:
			'Щитовой контур: четыре секунды полной неуязвимости. Достаточно, чтобы выйти из взрыва, — мало, чтобы перестать в него заходить.',
		factory: () => new ShieldChip(),
	},
	nova: {
		id: 'nova',
		kind: 'chip',
		name: 'Impulse',
		description:
			'Импульсный эмиттер: круговая волна вокруг носителя сносит всё враждебное в радиусе 140 шагов. Споры решает громко и сразу.',
		factory: () => new NovaChip(),
	},
	grenade: {
		id: 'grenade',
		kind: 'chip',
		name: 'Grenade',
		description:
			'Осколочная граната с самонаводящимся упрямством: летит туда, куда показали, и взрывается там, где решила. Инструкция по применению утеряна вместе с изготовителем.',
		factory: () => new GrenadeChip(),
	},
	overdrive: {
		id: 'overdrive',
		kind: 'chip',
		name: 'Overdrive',
		description:
			'Форсажный контур: пять секунд ускорения и усиленного урона. Конденсаторы потом долго напоминают о себе запахом горелой изоляции.',
		factory: () => new OverdriveChip(),
	},
	phase_nova: {
		id: 'phase_nova',
		kind: 'chip',
		name: 'Phase Rupture',
		description:
			'Фазовый разрыв: переносит носителя к прицелу и оставляет в точке выхода импульс. Входить в толпу стало проще; выходить — по-прежнему проблема.',
		factory: () => new PhaseNovaChip(),
	},
	purge: {
		id: 'purge',
		kind: 'chip',
		name: 'Purge',
		description:
			'Очиститель контура: снимает с носителя огонь, лёд, разряд, кислоту и чужую метку. Всё, что осталось, заливает нанитной пастой. Не лечит раны, которых ещё нет.',
		factory: () => new PurgeChip(),
	},
	fortify: {
		id: 'fortify',
		kind: 'chip',
		name: 'Fortify',
		description:
			'Укрепитель брони: на несколько секунд наращивает корпус дополнительными пластинами. Пластины отваливаются по таймеру — вместе с иллюзией безопасности.',
		factory: () => new FortifyChip(),
	},
	adrenaline: {
		id: 'adrenaline',
		kind: 'chip',
		name: 'Adrenaline',
		description:
			'Адреналиновый насос: разгоняет носителя и сбрасывает замедление. Сердце потом напоминает о себе всю оставшуюся перезарядку.',
		factory: () => new AdrenalineChip(),
	},
	volley: {
		id: 'volley',
		kind: 'chip',
		name: 'Volley',
		description:
			'Веерный разъём: выпускает восемь снарядов текущего оружия по кругу. Модификаторы остаются на обычном выстреле — экономика должна страдать.',
		factory: () => new VolleyChip(),
	},
	minefield: {
		id: 'minefield',
		kind: 'chip',
		name: 'Minefield',
		description:
			'Разбрасыватель мин: четыре заряда по диагоналям. Те, кто бросится за вами, узнают о них первыми — и последними.',
		factory: () => new MinefieldChip(),
	},
	emergency_repair: {
		id: 'emergency_repair',
		kind: 'chip',
		name: 'Emergency Repair',
		description:
			'Аварийный ремонт: латает серьёзные повреждения, прожигая контур. Лечение с ценой: носитель загорается сразу после того, как перестаёт умирать.',
		factory: () => new EmergencyRepairChip(),
	},
	siphon: {
		id: 'siphon',
		kind: 'chip',
		name: 'Siphon',
		description:
			'Перегонка: снимает с носителя огонь, лёд, разряд, кислоту, замедление и метку, обменивая каждый стак на здоровье и короткий разгон. Чем хуже дела — тем больше топлива.',
		factory: () => new SiphonChip(),
	},
	blood_circuit: {
		id: 'blood_circuit',
		kind: 'chip',
		name: 'Blood Circuit',
		description:
			'Кровавый контур: перекачивает часть крови в усилитель урона. Платить приходится собственным здоровьем, но контур не убивает носителя — оставляет ему ровно один вдох.',
		factory: () => new BloodCircuitChip(),
	},
	emergency_loop: {
		id: 'emergency_loop',
		kind: 'chip',
		name: 'Аварийный контур',
		description:
			'Пассивный чип: использование любого другого чипа подлечивает носителя. Конденсаторы делятся остатком, пока есть чем делиться.',
		factory: () => new EmergencyLoopChip(),
	},
	haste_loop: {
		id: 'haste_loop',
		kind: 'chip',
		name: 'Разгон контура',
		description:
			'Пассивный чип: использование любого другого чипа на несколько секунд разгоняет носителя. Конденсаторы не одобряют, но кто их спрашивает.',
		factory: () => new HasteLoopChip(),
	},
	chip_echo: {
		id: 'chip_echo',
		kind: 'chip',
		name: 'Эхо чипа',
		description:
			'Пассивный чип: каждый использованный чип оставляет после себя взрыв вокруг носителя. Инженер, проектировавший это, считал побочный эффект функцией.',
		factory: () => new ChipEchoChip(),
	},
};

/**
 * Возвращает запись журнала предмета по id.
 * @param id - Идентификатор предмета
 * @returns Запись или undefined, если предмета нет в реестре
 */
export function getItemDefinition(
	id: string
): ItemJournalDefinition | undefined {
	return ITEM_DEFINITIONS[id];
}
