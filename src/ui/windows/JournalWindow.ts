import { Window } from '../Window';
import { Label } from '../components/Label';
import { Button } from '../components/Button';
import { VerticalLayout } from '../containers/VerticalLayout';
import { HorizontalLayout } from '../containers/HorizontalLayout';
import { ScrollView } from '../containers/ScrollView';
import type { JournalService, JournalEntry } from '../../services/JournalService';
import {
	getItemDefinition,
	type ItemKind,
} from '../../content/items/definitions';
import { ENTITY_DEFINITIONS } from '../../content/entities/definitions';
import {
	describeItemStats,
	statusGlossary,
} from '../../items/ItemStats';

/** Категории журнала с заголовками вкладок. */
const CATEGORIES: {
	id: 'enemy' | 'boss' | 'npc' | 'item' | 'region';
	title: string;
}[] = [
	{ id: 'enemy', title: 'Враги' },
	{ id: 'boss', title: 'Боссы' },
	{ id: 'npc', title: 'NPC и лор' },
	{ id: 'item', title: 'Предметы' },
	{ id: 'region', title: 'Регионы' },
];

/** Подфильтр категории предметов, чтобы список не распухал. */
const ITEM_FILTERS: { id: 'all' | ItemKind; title: string }[] = [
	{ id: 'all', title: 'Все' },
	{ id: 'weapon', title: 'Оружие' },
	{ id: 'modifier', title: 'Модификаторы' },
	{ id: 'chip', title: 'Чипы' },
];

/** Ширина колонки со списком. */
const LIST_WIDTH = 176;

/** Ширина карточки описания. */
const DETAIL_WIDTH = 286;

/** Ширина кнопки списка (оставляем место под ползунок). */
const LIST_BUTTON_WIDTH = LIST_WIDTH - 12;

/** Названия видов предметов для карточки. */
const KIND_TITLES: Record<ItemKind, string> = {
	weapon: 'Оружие',
	modifier: 'Модификатор',
	chip: 'Чип',
};

/**
 * Журнал мира: вкладки категорий, прокручиваемый список записей
 * (неоткрытые показаны как «???») и прокручиваемая карточка с лором,
 * техническими данными и расшифровкой статусов.
 *
 * Прокрутка — переиспользуемый `ScrollView`, поэтому длинные списки
 * и длинные описания не растягивают окно.
 */
export class JournalWindow extends Window {
	private category: 'enemy' | 'boss' | 'npc' | 'item' | 'region' = 'enemy';
	private itemKind: 'all' | ItemKind = 'all';
	private selected: JournalEntry | null = null;

	private listScrollY = 0;
	private detailScrollY = 0;
	private listView: ScrollView | null = null;
	private detailView: ScrollView | null = null;

	private lastCanvasWidth = 0;
	private lastCanvasHeight = 0;

	/**
	 * @param journal - Сервис журнала
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param onBack - Закрыть окно
	 */
	constructor(
		private readonly journal: JournalService,
		canvasWidth: number,
		canvasHeight: number,
		private readonly onBack: () => void
	) {
		super();
		this.title = 'Журнал смотрителя';
		this.causesPause = true;
		this.lastCanvasWidth = canvasWidth;
		this.lastCanvasHeight = canvasHeight;
		this.createUI();
	}

	/** Пересобирает интерфейс под текущие категорию, фильтр и выбор. */
	private createUI(): void {
		this.root.children = [];
		const layout = new VerticalLayout();
		layout.spacing = 6;
		layout.padding = { top: 36, right: 12, bottom: 12, left: 12 };

		const tabs = new HorizontalLayout();
		tabs.spacing = 4;
		for (const category of CATEGORIES) {
			const button = new Button(category.title, 84, 24);
			button.setOnClick(() => {
				if (this.category === category.id) return;
				this.category = category.id;
				this.itemKind = 'all';
				this.selected = null;
				this.listScrollY = 0;
				this.detailScrollY = 0;
				this.createUI();
			});
			tabs.addChild(button);
		}
		layout.addChild(tabs);

		if (this.category === 'item') {
			const filters = new HorizontalLayout();
			filters.spacing = 4;
			for (const filter of ITEM_FILTERS) {
				const active = this.itemKind === filter.id;
				const button = new Button(
					active ? `[${filter.title}]` : filter.title,
					92,
					22
				);
				button.setOnClick(() => {
					if (this.itemKind === filter.id) return;
					this.itemKind = filter.id;
					this.selected = null;
					this.listScrollY = 0;
					this.detailScrollY = 0;
					this.createUI();
				});
				filters.addChild(button);
			}
			layout.addChild(filters);
		}

		const bodyHeight = Math.max(
			180,
			Math.min(340, this.lastCanvasHeight - 190)
		);

		const body = new HorizontalLayout();
		body.spacing = 10;

		const list = new VerticalLayout();
		list.spacing = 3;
		const entries = this.filteredEntries();
		for (const entry of entries) {
			const badge = this.journal.isNew(entry.id) ? '  •  новое' : '';
			const button = new Button(
				entry.unlocked ? entry.name + badge : '???',
				LIST_BUTTON_WIDTH,
				22
			);
			if (entry.unlocked) {
				button.setOnClick(() => {
					this.selected = entry;
					this.journal.markRead(entry.id);
					this.listScrollY = this.listView?.scrollY ?? 0;
					this.detailScrollY = 0;
					this.createUI();
				});
			}
			list.addChild(button);
		}
		if (entries.length === 0) {
			list.addChild(new Label('Здесь пока пусто.'));
		}

		const listView = new ScrollView(LIST_WIDTH, bodyHeight);
		listView.setContent(list);
		listView.scrollTo(this.listScrollY);
		this.listView = listView;
		body.addChild(listView);

		const detail = new VerticalLayout();
		detail.spacing = 4;
		this.buildDetail(detail);

		const detailView = new ScrollView(DETAIL_WIDTH, bodyHeight);
		detailView.setContent(detail);
		detailView.scrollTo(this.detailScrollY);
		this.detailView = detailView;
		body.addChild(detailView);

		layout.addChild(body);

		const back = new Button('Назад', 120, 26);
		back.setOnClick(this.onBack);
		layout.addChild(back);

		this.root.addChild(layout);
		this.autoSize();
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
	}

	/** Правая карточка: лор, технические данные и статусы. */
	private buildDetail(detail: VerticalLayout): void {
		if (!this.selected) {
			detail.addChild(
				new Label(
					'Выберите запись из списка, чтобы прочитать описание.',
					280
				)
			);
			return;
		}

		const name = new Label(this.selected.name, 280);
		name.setFontSize(18);
		detail.addChild(name);

		if (this.selected.category === 'item') {
			const definition = getItemDefinition(this.selected.id.slice(2));
			if (definition?.kind) {
				const kindLabel = new Label(KIND_TITLES[definition.kind], 280);
				kindLabel.setFontSize(10);
				kindLabel.setColor('#94a3b8');
				detail.addChild(kindLabel);
			}
		}

		const lore = new Label(this.selected.description, 280);
		lore.setFontSize(11);
		lore.setColor('#cbd5e1');
		detail.addChild(lore);

		// Награда босса известна из его определения: не нужно вписывать её
		// в лор вручную, и будущие боссы получат строку автоматически.
		if (this.selected.category === 'boss') {
			const boss = ENTITY_DEFINITIONS[this.selected.id.slice(2)];
			const rewardId = boss?.boss?.rewardItemId;
			const reward = rewardId ? getItemDefinition(rewardId) : undefined;
			if (reward) {
				const header = new Label('Награда за голову', 280);
				header.setFontSize(13);
				header.setColor('#fbbf24');
				detail.addChild(header);

				const rewardLabel = new Label(reward.name, 280);
				rewardLabel.setFontSize(11);
				rewardLabel.setColor('#e2e8f0');
				detail.addChild(rewardLabel);
			}
		}

		if (this.selected.category !== 'item') return;

		const definition = getItemDefinition(this.selected.id.slice(2));
		if (!definition) return;
		const stats = describeItemStats(definition.factory());
		if (stats.lines.length === 0) return;

		const header = new Label('Технические данные', 280);
		header.setFontSize(13);
		header.setColor('#fbbf24');
		detail.addChild(header);

		const statsLabel = new Label(stats.lines.join('\n'), 280);
		statsLabel.setFontSize(11);
		statsLabel.setColor('#e2e8f0');
		detail.addChild(statsLabel);

		const glossary = statusGlossary(stats.statuses);
		if (glossary.length > 0) {
			const statusHeader = new Label('Статусы', 280);
			statusHeader.setFontSize(13);
			statusHeader.setColor('#fbbf24');
			detail.addChild(statusHeader);
			const glossaryLabel = new Label(glossary.join('\n'), 280);
			glossaryLabel.setFontSize(10);
			glossaryLabel.setColor('#94a3b8');
			detail.addChild(glossaryLabel);
		}
	}

	/** Записи текущей категории с учётом подфильтра предметов. */
	private filteredEntries(): (JournalEntry & { unlocked: boolean })[] {
		const entries = this.journal.entries(this.category);
		if (this.category !== 'item' || this.itemKind === 'all') {
			return entries;
		}
		return entries.filter(
			(entry) =>
				getItemDefinition(entry.id.slice(2))?.kind === this.itemKind
		);
	}
}
