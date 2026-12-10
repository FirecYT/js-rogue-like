import { Window } from '../Window';
import { Label } from '../components/Label';
import { Button } from '../components/Button';
import { VerticalLayout } from '../containers/VerticalLayout';
import { ScrollView } from '../containers/ScrollView';
import type { StatsService } from '../../services/StatsService';

/** Формат тиков (60 Гц) в минуты и секунды. */
function formatTicks(ticks: number): string {
	const total = Math.round(ticks / 60);
	return `${Math.floor(total / 60)} мин ${total % 60} сек`;
}

/**
 * Окно статистики: показатели текущего забега и мета-статистика
 * всех забегов из localStorage.
 */
export class StatsWindow extends Window {
	/**
	 * @param stats - Сервис статистики
	 * @param canvasWidth - Ширина канваса
	 * @param canvasHeight - Высота канваса
	 * @param onBack - Закрыть окно
	 */
	constructor(
		stats: StatsService,
		canvasWidth: number,
		canvasHeight: number,
		onBack: () => void
	) {
		super();
		this.title = 'Статистика';
		this.causesPause = true;

		const compact = canvasWidth < 700 || canvasHeight < 560;
		const pad = compact ? 14 : 30;
		const labelWidth = Math.min(360, canvasWidth - pad * 2 - 8);
		const layout = new VerticalLayout();
		layout.spacing = 6;
		layout.padding = { top: compact ? 34 : 40, right: pad, bottom: 10, left: pad };

		const run = stats.getRunStats();
		const meta = stats.getMetaStats();

		const header = new Label('Текущий забег');
		header.setFontSize(20);
		layout.addChild(header);
		layout.addChild(new Label(`Время: ${formatTicks(run.ticks)}`, labelWidth));
		layout.addChild(new Label(`Убийств: ${run.killsTotal} (боссов: ${run.bosses})`, labelWidth));
		layout.addChild(new Label(`Предметов подобрано: ${run.pickups}`, labelWidth));
		layout.addChild(new Label(`Обменов бартера: ${run.trades}`, labelWidth));
		const topKills = Object.entries(run.kills)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 3)
			.map(([id, count]) => `${id} ×${count}`)
			.join(', ');
		layout.addChild(new Label(topKills ? `Чаще всего: ${topKills}` : 'Убийств пока нет', labelWidth));

		const metaHeader = new Label('Все забеги');
		metaHeader.setFontSize(20);
		layout.addChild(metaHeader);
		layout.addChild(new Label(`Завершено забегов: ${meta.runsEnded}`, labelWidth));
		layout.addChild(new Label(`Всего убийств: ${meta.totalKills} (боссов: ${meta.bossesKilled})`, labelWidth));
		layout.addChild(new Label(`Смертей: ${meta.totalDeaths}`, labelWidth));
		layout.addChild(
			new Label(
				meta.bestRunTicks === null
					? 'Лучший забег: —'
					: `Лучший забег: ${formatTicks(meta.bestRunTicks)}`,
				labelWidth
			)
		);

		// Кнопка «Назад» закреплена снизу, остальное — в прокручиваемой
		// области: на телефоне статистика не влезает в экран целиком.
		const back = new Button('Назад', 140, 30);
		back.setOnClick(onBack);

		const backArea = 48;
		const titleHeight = 30;
		const windowWidth = Math.min(layout.width, canvasWidth - 8);
		const scrollHeight = Math.min(
			layout.height,
			Math.max(160, canvasHeight - 8 - backArea - titleHeight)
		);
		this.width = windowWidth;
		this.height = titleHeight + scrollHeight + backArea;

		const scroll = new ScrollView(windowWidth, scrollHeight);
		scroll.setContent(layout);
		scroll.y = titleHeight;
		this.root.addChild(scroll);

		back.x = Math.round((windowWidth - back.width) / 2);
		back.y =
			titleHeight + scrollHeight + Math.round((backArea - back.height) / 2);
		this.root.addChild(back);

		this.centerWindow(canvasWidth, canvasHeight);
		if (this.y < 4) {
			this.y = 4;
			this.root.y = this.y;
		}
	}
}
