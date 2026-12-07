import {
	TOTAL_FRAGMENTS,
	fragmentForBoss,
} from './fragments';

/**
 * Минимальное состояние мира, которое нужно цели забега. Цель не знает о
 * сущностях, окнах и сейвах — только о прогрессе, который ей даёт мир.
 */
export interface GoalWorldState {
	/** Сколько шагов цели уже сделано. */
	fragmentCount(): number;
	/** Засчитать шаг цели; false — уже был. */
	collectFragment(id: string): boolean;
	/** Все шаги сделаны. */
	isSourceReady(): boolean;
}

/**
 * Сменяемая цель забега. Пока в игре одна — собрать фрагменты памяти и
 * открыть Источник, но HUD, финальная точка и экран итогов говорят с миром
 * только через этот интерфейс. Следующая цель (охота, данные, фракция)
 * добавляется новой реализацией, а не правкой `Source` и счётчиков.
 */
export interface RunGoal {
	/** Стабильный id цели (пригодится для сейва и выбора режима). */
	id: string;
	/** Название цели для журнала и итогов. */
	name: string;
	/** Короткая метка счётчика в HUD. */
	counterLabel: string;
	/** Лор для журнала. */
	description: string;
	/** Текущий прогресс и цель. */
	progress(world: GoalWorldState): { current: number; target: number };
	/** Готов ли финал. */
	isReady(world: GoalWorldState): boolean;
	/** Подпись финальной точки, когда цель выполнена. */
	readyLabel: string;
	/** Текст после открытия финальной точки. */
	openedLabel: string;
	/** Подпись и подсказка, пока цель не выполнена. */
	waitingLabel(world: GoalWorldState): string;
	/** Текст экрана победы. */
	victoryText: string;
	/** Заголовок экрана победы. */
	victoryTitle: string;
	/**
	 * Реакция на убийство босса.
	 * @returns Текст прогресса для всплывающей подсказки или null
	 */
	onBossKilled(bossId: string, world: GoalWorldState): string | null;
}

/**
 * Цель первого забега: три алтарных босса носят фрагменты чужой памяти.
 * Собранные фрагменты открывают Источник в центре Пустоты.
 */
export const MEMORY_GOAL: RunGoal = {
	id: 'memory',
	name: 'Источник и фрагменты памяти',
	counterLabel: 'Фрагменты',
	description:
		'В центре Пустоты стоит чёрный монолит с бледной трещиной — Источник. Смотрители выходили отсюда и сюда же возвращаются, когда им больше нечего помнить. Три алтарных босса носят фрагменты чужой памяти: осколок первого имени, мёрзлую запись и стеклянный отпечаток. Соберите все три и вернитесь к Источнику — он откроется. Что именно он забирает взамен, никто из вернувшихся не рассказывал.',
	progress: (world) => ({
		current: world.fragmentCount(),
		target: TOTAL_FRAGMENTS,
	}),
	isReady: (world) => world.isSourceReady(),
	readyLabel: 'Открыть Источник',
	openedLabel: 'Источник открыт',
	waitingLabel: (world) =>
		`Источник молчит: не хватает фрагментов (${
			TOTAL_FRAGMENTS - world.fragmentCount()
		})`,
	victoryText:
		'Все фрагменты памяти собраны. Источник открылся — и забрал то, что осталось от забега.',
	victoryTitle: 'Источник открыт',
	onBossKilled: (bossId, world) => {
		const fragment = fragmentForBoss(bossId);
		if (!fragment || !world.collectFragment(fragment.id)) return null;
		return `${fragment.name}: ${world.fragmentCount()} / ${TOTAL_FRAGMENTS}`;
	},
};
