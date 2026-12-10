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
	/** В компактном режиме карточка открывается вместо списка. */
	private showDetail = false;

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
		const compact = this.lastCanvasWidth < 620;
		const pad = compact ? 10 : 12;
		const innerWidth = Math.max(
			200,
			Math.min(compact ? this.lastCanvasWidth - pad * 2 : 600, this.lastCanvasWidth - 8)
		);
		const layout = new VerticalLayout();
		layout.spacing = 6;
		layout.padding = { top: compact ? 34 : 36, right: pad, bottom: 12, left: pad };

		// Вкладки: на телефоне две строки по три/две кнопки.
		const rows = compact
			? [CATEGORIES.slice(0, 3), CATEGORIES.slice(3)]
			: [CATEGORIES];
		const tabWidth = compact
			? Math.min(100, Math.floor((innerWidth - 8) / 3))
			: 84;
		for (const rowCategories of rows) {
			const tabs = new HorizontalLayout();
			tabs.spacing = 4;
			for (const category of rowCategories) {
				const button = new Button(category.title, tabWidth, 24);
				button.setOnClick(() => {
					if (this.category === category.id) return;
					this.category = category.id;
					this.itemKind = 'all';
					this.selected = null;
					this.showDetail = false;
					this.listScrollY = 0;
					this.detailScrollY = 0;
					this.createUI();
				});
				tabs.addChild(button);
			}
			layout.addChild(tabs);
		}

		if (this.category === 'item') {
			const filters = new HorizontalLayout();
			filters.spacing = 4;
			const filterWidth = compact
				? Math.floor((innerWidth - 12) / 4)
				: 92;
			for (const filter of ITEM_FILTERS) {
				const active = this.itemKind === filter.id;
				const button = new Button(
					active ? `[${filter.title}]` : filter.title,
					filterWidth,
					22
				);
				button.setOnClick(() => {
					if (this.itemKind === filter.id) return;
					this.itemKind = filter.id;
					this.selected = null;
					this.showDetail = false;
					this.listScrollY = 0;
					this.detailScrollY = 0;
					this.createUI();
				});
				filters.addChild(button);
			}
			layout.addChild(filters);
		}

		const bodyHeight = compact
			? Math.max(150, Math.min(420, this.lastCanvasHeight - 210))
			: Math.max(180, Math.min(340, this.lastCanvasHeight - 190));

		if (compact) {
			if (this.showDetail && this.selected) {
				const backToList = new Button('← К списку', 120, 24);
				backToList.setOnClick(() => {
					this.showDetail = false;
					this.createUI();
				});
				layout.addChild(backToList);

				const detail = new VerticalLayout();
				detail.spacing = 4;
				this.buildDetail(detail, innerWidth - 12);
				const detailView = new ScrollView(innerWidth, bodyHeight);
				detailView.setContent(detail);
				detailView.scrollTo(this.detailScrollY);
				this.detailView = detailView;
				layout.addChild(detailView);
			} else {
				layout.addChild(this.buildList(innerWidth, bodyHeight, true));
			}
		} else {
			// Десктоп: список и карточка рядом, как раньше.
			const body = new HorizontalLayout();
			body.spacing = 10;
			body.addChild(this.buildList(LIST_WIDTH, bodyHeight, false));

			const detail = new VerticalLayout();
			detail.spacing = 4;
			this.buildDetail(detail, DETAIL_WIDTH - 12);
			const detailView = new ScrollView(DETAIL_WIDTH, bodyHeight);
			detailView.setContent(detail);
			detailView.scrollTo(this.detailScrollY);
			this.detailView = detailView;
			body.addChild(detailView);
			layout.addChild(body);
		}

		// В компактном режиме окно во всю ширину, поэтому «Назад» —
		// тоже во всю ширину: иначе кнопка жалась бы к левому краю.
		const back = new Button('Назад', compact ? innerWidth : 120, 26);
		back.setOnClick(this.onBack);
		layout.addChild(back);

		this.root.addChild(layout);
		this.autoSize();
		// Окно не должно вылезать за края на узких экранах.
		this.width = Math.min(this.width, this.lastCanvasWidth - 8);
		this.centerWindow(this.lastCanvasWidth, this.lastCanvasHeight);
		if (this.y < 4) {
			this.y = 4;
			this.root.y = this.y;
		}
	}

	/**
	 * Строит прокручиваемый список записей текущей категории.
	 * @param width - Ширина вьюпорта
	 * @param height - Высота вьюпорта
	 * @param compact - Компактный режим: карточка открывается по нажатию
	 */
	private buildList(
		width: number,
		height: number,
		compact: boolean
	): ScrollView {
		const list = new VerticalLayout();
		list.spacing = 3;
		const entries = this.filteredEntries();
		const buttonWidth = width - 12;
		for (const entry of entries) {
			const badge = this.journal.isNew(entry.id) ? '  •  новое' : '';
			const button = new Button(
				entry.unlocked ? entry.name + badge : '???',
				buttonWidth,
				22
			);
			if (entry.unlocked) {
				button.setOnClick(() => {
					this.selected = entry;
					this.journal.markRead(entry.id);
					this.listScrollY = this.listView?.scrollY ?? 0;
					this.detailScrollY = 0;
					this.showDetail = compact;
					this.createUI();
				});
			}
			list.addChild(button);
		}
		if (entries.length === 0) {
			list.addChild(new Label('Здесь пока пусто.'));
		}

		const view = new ScrollView(width, height);
		view.setContent(list);
		view.scrollTo(this.listScrollY);
		this.listView = view;
		return view;
	}

	/** Правая карточка: лор, технические данные и статусы. */
	private buildDetail(detail: VerticalLayout, width = 280): void {
		if (!this.selected) {
			detail.addChild(
				new Label(
					'Выберите запись из списка, чтобы прочитать описание.',
					width
				)
			);
			return;
		}

		const name = new Label(this.selected.name, width);
		name.setFontSize(18);
		detail.addChild(name);

		if (this.selected.category === 'item') {
			const definition = getItemDefinition(this.selected.id.slice(2));
			if (definition?.kind) {
				const kindLabel = new Label(KIND_TITLES[definition.kind], width);
				kindLabel.setFontSize(10);
				kindLabel.setColor('#94a3b8');
				detail.addChild(kindLabel);
			}
		}

		const lore = new Label(this.selected.description, width);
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
				const header = new Label('Награда за голову', width);
				header.setFontSize(13);
				header.setColor('#fbbf24');
				detail.addChild(header);

				const rewardLabel = new Label(reward.name, width);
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

		const header = new Label('Технические данные', width);
		header.setFontSize(13);
		header.setColor('#fbbf24');
		detail.addChild(header);

		const statsLabel = new Label(stats.lines.join('\n'), width);
		statsLabel.setFontSize(11);
		statsLabel.setColor('#e2e8f0');
		detail.addChild(statsLabel);

		const glossary = statusGlossary(stats.statuses);
		if (glossary.length > 0) {
			const statusHeader = new Label('Статусы', width);
			statusHeader.setFontSize(13);
			statusHeader.setColor('#fbbf24');
			detail.addChild(statusHeader);
			const glossaryLabel = new Label(glossary.join('\n'), width);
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
