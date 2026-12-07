import {
	ENTITY_DEFINITIONS,
	type EntityDefinition,
} from '../content/entities/definitions';
import {
	ITEM_DEFINITIONS,
	type ItemJournalDefinition,
} from '../content/items/definitions';
import {
	REGION_DEFINITIONS,
	REGION_ORDER,
} from '../content/regions/definitions';
import { loadMeta, saveMeta, type MetaState } from './MetaStorage';
import { BLACK_BOX_CONTRACT } from '../content/contracts';

/** Статическая запись журнала о торговце (не сущность конвейера). */
export const TRADER_JOURNAL = {
	id: 'n:trader',
	name: 'Руинный торговец',
	description:
		'Молчаливый меновщик из домов восстановителей: раскладывает прилавок из трёх предметов и меняет их строго «предмет на предмет». Денег не признаёт: после падения пустоты валютой снова стали вещи. В городе торговцы придерживают для уважаемых клиентов ещё пару мест — репутация здесь заменяет рекомендательное письмо.',
};

/** Статическая запись журнала о полевом медике (не сущность конвейера). */
export const MEDIC_JOURNAL = {
	id: 'n:medic',
	name: 'Полевой медик',
	description:
		'Медик восстановленных домов: бывший фельдшер шахт, который штопает всех подряд — смотрителей, поселенцев, случайных мусорщиков. Берёт не деньгами и не вещами, а ожиданием: после приёма ему нужно отдышаться.',
};

/** Статическая запись журнала о городском ремонтнике. */
export const MECHANIC_JOURNAL = {
	id: 'n:mechanic',
	name: 'Городской ремонтник',
	description:
		'Ремонтник городской мастерской: чинит тела по счётчику недостающего здоровья и берёт за это ломом. За отдельную плату наваривает на корпус лишний слой — говорит, что это не броня, а «запас на будущее». После перерождения всё равно смотрит на тебя как на чужой механизм.',
};

/** Статическая запись журнала о скупщике лома. */
export const SALVAGER_JOURNAL = {
	id: 'n:salvager',
	name: 'Скупщик лома',
	description:
		'Скупщик у городских ворот: принимает всё, что ещё можно переплавить, и платит ломом. Не интересуется, откуда вещь и чья она была. За проданный ствол оставляет табельный пистолет — «чтобы клиент не ушёл без работы».',
};

/**
 * Запись журнала о цели забега: Источник и фрагменты памяти. Одна запись
 * на всю линию, чтобы не заводить отдельную категорию ради трёх предметов.
 */
export const SOURCE_JOURNAL = {
	id: 'n:source',
	name: 'Источник и фрагменты памяти',
	description:
		'В центре Пустоты стоит чёрный монолит с бледной трещиной — Источник. Смотрители выходили отсюда и сюда же возвращаются, когда им больше нечего помнить. Три алтарных босса носят фрагменты чужой памяти: осколок первого имени, мёрзлую запись и стеклянный отпечаток. Соберите все три и вернитесь к Источнику — он откроется. Что именно он забирает взамен, никто из вернувшихся не рассказывал.',
};

/** Запись списка журнала с категорией. */
export interface JournalEntry {
	id: string;
	name: string;
	description: string;
	category: 'enemy' | 'boss' | 'npc' | 'item' | 'region';
}

/**
 * Журнал мира (в духе Risk of Rain 2): записи о врагах, боссах, NPC и
 * предметах открываются по встрече/подбору и хранятся между забегами.
 */
export class JournalService {
	private readonly meta: MetaState;
	private readonly unlocked: Set<string>;
	private readonly fresh: Set<string>;

	constructor() {
		this.meta = loadMeta();
		this.unlocked = new Set(this.meta.journal);
		this.fresh = new Set(this.meta.journalNew);
	}

	/**
	 * Открывает запись журнала (идемпотентно).
	 * @param id - Id записи с префиксом категории (e:/i:/n:)
	 */
	unlock(id: string): void {
		if (this.unlocked.has(id)) return;
		this.unlocked.add(id);
		this.fresh.add(id);
		this.meta.journal = [...this.unlocked];
		this.meta.journalNew = [...this.fresh];
		saveMeta(this.meta);
	}

	/**
	 * Помечает запись прочитанной (снимает метку «Новое»).
	 * @param id - Id записи
	 */
	markRead(id: string): void {
		if (!this.fresh.has(id)) return;
		this.fresh.delete(id);
		this.meta.journalNew = [...this.fresh];
		saveMeta(this.meta);
	}

	/**
	 * Не прочитана ли запись в журнале (метка «Новое»).
	 * @param id - Id записи
	 * @returns true, если запись открыта, но ещё не прочитана
	 */
	isNew(id: string): boolean {
		return this.fresh.has(id);
	}

	/**
	 * Открыта ли запись.
	 * @param id - Id записи
	 * @returns true, если запись открыта
	 */
	isUnlocked(id: string): boolean {
		return this.unlocked.has(id);
	}

	/** Открывает запись врага/босса/NPC из определений конвейера. */
	unlockEntity(defId: string): void {
		const def = ENTITY_DEFINITIONS[defId];
		if (def?.journal) this.unlock(`${def.journal === 'npc' ? 'n' : 'e'}:${defId}`);
	}

	/** Открывает запись предмета. */
	unlockItem(itemId: string): void {
		if (ITEM_DEFINITIONS[itemId]) this.unlock(`i:${itemId}`);
	}

	/** Открывает запись региона (при первом посещении). */
	unlockRegion(regionId: string): void {
		if (REGION_DEFINITIONS[regionId]) this.unlock(`r:${regionId}`);
	}

	/**
	 * Открытые id записей (для смоук-тестов и отладки).
	 * @returns Массив открытых id
	 */
	getUnlocked(): string[] {
		return [...this.unlocked];
	}

	/**
	 * Список записей категории (открытые и закрытые).
	 * @param category - Категория журнала
	 * @returns Записи с флагом открытия
	 */
	entries(
		category: 'enemy' | 'boss' | 'npc' | 'item' | 'region'
	): (JournalEntry & { unlocked: boolean })[] {
		const result: (JournalEntry & { unlocked: boolean })[] = [];
		if (category === 'region') {
			for (const id of REGION_ORDER) {
				const def = REGION_DEFINITIONS[id];
				result.push({
					id: `r:${def.id}`,
					name: def.name,
					description: def.description,
					category: 'region',
					unlocked: this.isUnlocked(`r:${def.id}`),
				});
			}
			return result;
		}
		if (category === 'item') {
			for (const def of Object.values(ITEM_DEFINITIONS) as ItemJournalDefinition[]) {
				result.push({
					id: `i:${def.id}`,
					name: def.name,
					description: def.description,
					category: 'item',
					unlocked: this.isUnlocked(`i:${def.id}`),
				});
			}
			return result;
		}
		for (const def of Object.values(ENTITY_DEFINITIONS) as EntityDefinition[]) {
			if (def.journal !== category) continue;
			result.push({
				id: `${category === 'npc' ? 'n' : 'e'}:${def.id}`,
				name: def.name,
				description: def.description ?? '',
				category,
				unlocked: this.isUnlocked(`${category === 'npc' ? 'n' : 'e'}:${def.id}`),
			});
		}
		if (category === 'npc') {
			result.push({
				...TRADER_JOURNAL,
				category: 'npc',
				unlocked: this.isUnlocked(TRADER_JOURNAL.id),
			});
			result.push({
				...MEDIC_JOURNAL,
				category: 'npc',
				unlocked: this.isUnlocked(MEDIC_JOURNAL.id),
			});
			result.push({
				...MECHANIC_JOURNAL,
				category: 'npc',
				unlocked: this.isUnlocked(MECHANIC_JOURNAL.id),
			});
			result.push({
				...SALVAGER_JOURNAL,
				category: 'npc',
				unlocked: this.isUnlocked(SALVAGER_JOURNAL.id),
			});
			result.push({
				...BLACK_BOX_CONTRACT.journal,
				category: 'npc',
				unlocked: this.isUnlocked(BLACK_BOX_CONTRACT.journal.id),
			});
			result.push({
				...SOURCE_JOURNAL,
				category: 'npc',
				unlocked: this.isUnlocked(SOURCE_JOURNAL.id),
			});
		}
		return result;
	}
}
