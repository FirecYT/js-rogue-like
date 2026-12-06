import Entity from './Entity';

/** Тип региональной угрозы: кристалл, стекло, лёд или пепельное облако. */
export type RegionHazardKind =
	| 'crystal'
	| 'glass'
	| 'ice'
	| 'ash'
	| 'debris';

/** Параметры одного типа угрозы. */
interface HazardStats {
	hp: number;
	size: number;
	solid: boolean;
	targetable: boolean;
	/** Урон взрыва при разрушении (0 — не взрывается). */
	burstDamage: number;
	/** Радиус взрыва при разрушении. */
	burstRadius: number;
}

/** Таблица угроз: HP, размер и параметры разрушения. */
export const HAZARD_STATS: Record<RegionHazardKind, HazardStats> = {
	crystal: {
		hp: 24,
		size: 20,
		solid: true,
		targetable: true,
		burstDamage: 16,
		burstRadius: 72,
	},
	glass: {
		hp: 12,
		size: 18,
		solid: true,
		targetable: true,
		burstDamage: 24,
		burstRadius: 58,
	},
	ice: {
		hp: 20,
		size: 18,
		solid: true,
		targetable: true,
		burstDamage: 8,
		burstRadius: 82,
	},
	ash: {
		hp: 1,
		size: 34,
		solid: false,
		targetable: false,
		burstDamage: 0,
		burstRadius: 0,
	},
	debris: {
		hp: 18,
		size: 20,
		solid: true,
		targetable: true,
		burstDamage: 20,
		burstRadius: 66,
	},
};

/**
 * Региональная угроза: разрушаемый кристалл/стекло/лёд или пепельное
 * облако. Разрушаемые угрозы принадлежат нейтральной фракции и лопаются
 * от любого попадания; система `RegionHazardSystem` превращает смерть
 * в короткий взрыв с уроном и статусом.
 */
export class RegionHazard extends Entity {
	/**
	 * @param hazardKind - Тип угрозы
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 */
	constructor(
		public readonly hazardKind: RegionHazardKind,
		x: number,
		y: number
	) {
		const stats = HAZARD_STATS[hazardKind];
		super(x, y, stats.hp);
		this.team = 'neutral';
		this.solid = stats.solid;
		this.targetable = stats.targetable;
		this.width = stats.size;
		this.height = stats.size;
		// Пепельное облако не убивается и живёт до выгрузки чанка.
		if (hazardKind === 'ash') this.invulnerable = true;
	}

	/**
	 * Отрисовка угрозы примитивами: угловатые кристаллы и мягкое облако.
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const t = Date.now() / 600;
		switch (this.hazardKind) {
			case 'crystal':
				this.renderCrystal(ctx);
				break;
			case 'glass':
				this.renderGlass(ctx);
				break;
			case 'ice':
				this.renderIce(ctx, t);
				break;
			case 'ash':
				this.renderAsh(ctx, t);
				break;
			case 'debris':
				this.renderDebris(ctx);
				break;
		}
	}

	/**
	 * Магентовый кристалл с тёмной сердцевиной.
	 * @param ctx - Контекст канваса
	 */
	private renderCrystal(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#4c1d95';
		ctx.beginPath();
		ctx.moveTo(this.x, this.y - 14);
		ctx.lineTo(this.x + 11, this.y - 2);
		ctx.lineTo(this.x + 6, this.y + 12);
		ctx.lineTo(this.x - 6, this.y + 12);
		ctx.lineTo(this.x - 11, this.y - 2);
		ctx.closePath();
		ctx.fill();
		ctx.fillStyle = '#c084fc';
		ctx.beginPath();
		ctx.moveTo(this.x, this.y - 14);
		ctx.lineTo(this.x + 4, this.y - 2);
		ctx.lineTo(this.x, this.y + 4);
		ctx.lineTo(this.x - 4, this.y - 2);
		ctx.closePath();
		ctx.fill();
	}

	/**
	 * Бледное стеклянное веретено с острыми краями.
	 * @param ctx - Контекст канваса
	 */
	private renderGlass(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = 'rgba(148, 233, 255, 0.6)';
		ctx.beginPath();
		ctx.moveTo(this.x - 2, this.y - 16);
		ctx.lineTo(this.x + 10, this.y + 2);
		ctx.lineTo(this.x + 2, this.y + 14);
		ctx.lineTo(this.x - 9, this.y - 3);
		ctx.closePath();
		ctx.fill();
		ctx.strokeStyle = '#e0f2fe';
		ctx.lineWidth = 1;
		ctx.stroke();
	}

	/**
	 * Ледяной шип с холодным блеском.
	 * @param ctx - Контекст канваса
	 * @param t - Медленная фаза мерцания
	 */
	private renderIce(ctx: CanvasRenderingContext2D, t: number): void {
		const glow = 0.5 + Math.sin(t) * 0.15;
		ctx.fillStyle = `rgba(125, 211, 252, ${glow})`;
		ctx.beginPath();
		ctx.moveTo(this.x, this.y - 16);
		ctx.lineTo(this.x + 9, this.y + 10);
		ctx.lineTo(this.x - 9, this.y + 10);
		ctx.closePath();
		ctx.fill();
		ctx.fillStyle = '#f0f9ff';
		ctx.fillRect(this.x - 1, this.y - 10, 2, 14);
	}

	/**
	 * Полупрозрачное пепельное облако с тлеющими искрами.
	 * @param ctx - Контекст канваса
	 * @param t - Медленная фаза покачивания
	 */
	private renderAsh(ctx: CanvasRenderingContext2D, t: number): void {
		ctx.fillStyle = 'rgba(120, 113, 108, 0.18)';
		for (let i = 0; i < 4; i++) {
			const angle = t + i * 1.7;
			ctx.beginPath();
			ctx.arc(
				this.x + Math.cos(angle) * 12,
				this.y + Math.sin(angle * 0.8) * 9,
				16 + (i % 2) * 7,
				0,
				Math.PI * 2
			);
			ctx.fill();
		}
		ctx.fillStyle = 'rgba(251, 146, 60, 0.5)';
		ctx.fillRect(this.x - 2 + Math.sin(t) * 8, this.y - 2, 3, 3);
	}

	/**
	 * Ржавый обломок с крестовиной и прогнившей кромкой.
	 * @param ctx - Контекст канваса
	 */
	private renderDebris(ctx: CanvasRenderingContext2D): void {
		ctx.fillStyle = '#4a3527';
		ctx.fillRect(this.x - 10, this.y - 10, 20, 20);
		ctx.strokeStyle = '#b45309';
		ctx.lineWidth = 2;
		ctx.strokeRect(this.x - 10, this.y - 10, 20, 20);
		ctx.strokeStyle = '#7c5a43';
		ctx.beginPath();
		ctx.moveTo(this.x - 7, this.y - 7);
		ctx.lineTo(this.x + 7, this.y + 7);
		ctx.moveTo(this.x + 7, this.y - 7);
		ctx.lineTo(this.x - 7, this.y + 7);
		ctx.stroke();
		ctx.fillStyle = '#f97316';
		ctx.fillRect(this.x + 4, this.y + 4, 4, 3);
	}
}
