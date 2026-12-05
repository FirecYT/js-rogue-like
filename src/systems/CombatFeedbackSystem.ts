import type { ISystem, IRenderable } from '../core/interfaces';
import { UpdatePhase } from '../core/interfaces';
import { eventBus } from '../events/EventBus';
import type { Unsubscribe } from '../events/EventBus';

/** Искра: короткоживущая частица от выстрела или попадания. */
interface Spark {
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	maxLife: number;
	color: string;
	size: number;
}

/** След: осевшее пятно от смерти или взрыва. */
interface Decal {
	x: number;
	y: number;
	radius: number;
	color: string;
	alpha: number;
}

/** Телеграф атаки: предупреждение о выстреле, который ещё не случился. */
interface Telegraph {
	x: number;
	y: number;
	angle: number;
	ticks: number;
	maxTicks: number;
	color: string;
}

/** Кольцо вокруг босса: предупреждение о скором окне или само окно уязвимости. */
interface BossRing {
	x: number;
	y: number;
	ticks: number;
	maxTicks: number;
	color: string;
}

/** След отдачи: короткая полоса от старой позиции стрелка к новой. */
interface RecoilTrail {
	fromX: number;
	fromY: number;
	toX: number;
	toY: number;
	ticks: number;
	maxTicks: number;
}

/**
 * Боевая обратная связь: искры выстрелов и попаданий, следы смертей и
 * телеграфы вражеских атак. Система ничего не решает — только показывает
 * то, что уже произошло (или вот-вот произойдёт), чтобы бой читался глазами,
 * а не по цифрам в логе.
 */
export class CombatFeedbackSystem implements ISystem, IRenderable {
	public readonly phase = UpdatePhase.Effects;
	public enabled = true;

	private sparks: Spark[] = [];
	private decals: Decal[] = [];
	private telegraphs: Telegraph[] = [];
	private rings: BossRing[] = [];
	private recoilTrails: RecoilTrail[] = [];
	private unsubscribes: Unsubscribe[] = [];

	/** Пределы, чтобы шквальный огонь не съел кадры. */
	private static readonly MAX_SPARKS = 240;
	private static readonly MAX_DECALS = 120;
	private static readonly MAX_RINGS = 8;
	private static readonly MAX_RECOIL_TRAILS = 16;

	constructor() {
		this.unsubscribes.push(
			eventBus.on('weaponFired', ({ source, specs }) => {
				this.muzzleSparks(source.x, source.y, specs[0]?.angle ?? 0);
			}),
			eventBus.on('entityHit', ({ target, damage }) => {
				this.hitSparks(target.x, target.y, damage);
			}),
			eventBus.on('entityDied', ({ entity }) => {
				this.addDecal(entity.x, entity.y, entity.maxHP > 200 ? 26 : 14);
			}),
			eventBus.on('attackTelegraph', (data) => {
				this.telegraphs.push({
					x: data.x,
					y: data.y,
					angle: data.angle,
					ticks: data.ticks,
					maxTicks: data.ticks,
					color: data.color ?? '#f59e0b',
				});
			}),
			eventBus.on('bossWindow', ({ x, y, stage, ticks }) => {
				if (stage === 'closed') return;
				this.addRing(
					x,
					y,
					ticks,
					stage === 'open' ? '#fbbf24' : '#ef4444'
				);
			}),
			eventBus.on('weaponRecoil', ({ fromX, fromY, toX, toY }) => {
				this.addRecoilTrail(fromX, fromY, toX, toY);
			})
		);
	}

	/** Искры из ствола вдоль направления выстрела. */
	private muzzleSparks(x: number, y: number, angle: number): void {
		for (let i = 0; i < 3; i++) {
			const spread = angle + (Math.random() - 0.5) * 0.7;
			const speed = 1.2 + Math.random() * 2.2;
			this.addSpark({
				x,
				y,
				vx: Math.cos(spread) * speed,
				vy: Math.sin(spread) * speed,
				life: 8 + Math.floor(Math.random() * 6),
				maxLife: 14,
				color: '#fde68a',
				size: 1.5 + Math.random() * 1.5,
			});
		}
	}

	/** Искры от попадания: чем больнее, тем ярче и больше. */
	private hitSparks(x: number, y: number, damage: number): void {
		const count = damage >= 25 ? 8 : 4;
		const color = damage >= 25 ? '#fca5a5' : '#fef3c7';
		for (let i = 0; i < count; i++) {
			const angle = Math.random() * Math.PI * 2;
			const speed = 0.8 + Math.random() * 2.4;
			this.addSpark({
				x,
				y,
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed,
				life: 6 + Math.floor(Math.random() * 8),
				maxLife: 14,
				color,
				size: 1 + Math.random() * 1.8,
			});
		}
	}

	/** Добавляет искру, отбрасывая самую старую под нагрузкой. */
	private addSpark(spark: Spark): void {
		if (this.sparks.length >= CombatFeedbackSystem.MAX_SPARKS) {
			this.sparks.shift();
		}
		this.sparks.push(spark);
	}

	/** Оставляет тёмный след на месте смерти. */
	private addDecal(x: number, y: number, radius: number): void {
		if (this.decals.length >= CombatFeedbackSystem.MAX_DECALS) {
			this.decals.shift();
		}
		this.decals.push({
			x,
			y,
			radius,
			color: '#1c1917',
			alpha: 0.32,
		});
	}

	/** Добавляет кольцо окна уязвимости вокруг босса. */
	private addRing(x: number, y: number, ticks: number, color: string): void {
		if (this.rings.length >= CombatFeedbackSystem.MAX_RINGS) {
			this.rings.shift();
		}
		this.rings.push({ x, y, ticks, maxTicks: ticks, color });
	}

	/** Добавляет след отдачи и пыль в точке, куда стрелка отбросило. */
	private addRecoilTrail(
		fromX: number,
		fromY: number,
		toX: number,
		toY: number
	): void {
		if (
			this.recoilTrails.length >= CombatFeedbackSystem.MAX_RECOIL_TRAILS
		) {
			this.recoilTrails.shift();
		}
		const ticks = 12;
		this.recoilTrails.push({
			fromX,
			fromY,
			toX,
			toY,
			ticks,
			maxTicks: ticks,
		});

		for (let i = 0; i < 3; i++) {
			const angle = Math.random() * Math.PI * 2;
			const speed = 0.4 + Math.random() * 1.2;
			this.addSpark({
				x: toX,
				y: toY,
				vx: Math.cos(angle) * speed,
				vy: Math.sin(angle) * speed,
				life: 6 + Math.floor(Math.random() * 5),
				maxLife: 11,
				color: '#cbd5e1',
				size: 1 + Math.random() * 1.5,
			});
		}
	}

	/** Тик частиц, телеграфов и затухания следов. */
	update(): void {
		for (let i = this.sparks.length - 1; i >= 0; i--) {
			const spark = this.sparks[i];
			spark.x += spark.vx;
			spark.y += spark.vy;
			spark.vx *= 0.92;
			spark.vy *= 0.92;
			spark.life--;
			if (spark.life <= 0) this.sparks.splice(i, 1);
		}
		for (let i = this.telegraphs.length - 1; i >= 0; i--) {
			this.telegraphs[i].ticks--;
			if (this.telegraphs[i].ticks <= 0) this.telegraphs.splice(i, 1);
		}
		for (let i = this.rings.length - 1; i >= 0; i--) {
			this.rings[i].ticks--;
			if (this.rings[i].ticks <= 0) this.rings.splice(i, 1);
		}
		for (let i = this.recoilTrails.length - 1; i >= 0; i--) {
			this.recoilTrails[i].ticks--;
			if (this.recoilTrails[i].ticks <= 0) {
				this.recoilTrails.splice(i, 1);
			}
		}
		for (const decal of this.decals) {
			decal.alpha = Math.max(0.12, decal.alpha - 0.0004);
		}
	}

	/** Рисует следы, телеграфы и искры в мировых координатах. */
	render(ctx: CanvasRenderingContext2D): void {
		for (const decal of this.decals) {
			ctx.globalAlpha = decal.alpha;
			ctx.fillStyle = decal.color;
			ctx.beginPath();
			ctx.arc(decal.x, decal.y, decal.radius, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.globalAlpha = 1;

		for (const warn of this.telegraphs) {
			const progress = 1 - warn.ticks / Math.max(1, warn.maxTicks);
			ctx.save();
			ctx.translate(warn.x, warn.y);
			ctx.rotate(warn.angle);
			ctx.strokeStyle = warn.color;
			ctx.globalAlpha = 0.25 + progress * 0.55;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.lineTo(110, 0);
			ctx.stroke();
			ctx.globalAlpha = 0.12 + progress * 0.2;
			ctx.fillStyle = warn.color;
			ctx.beginPath();
			ctx.moveTo(0, -6);
			ctx.lineTo(110, -18);
			ctx.lineTo(110, 18);
			ctx.lineTo(0, 6);
			ctx.closePath();
			ctx.fill();
			ctx.restore();
		}
		ctx.globalAlpha = 1;

		for (const ring of this.rings) {
			const progress = 1 - ring.ticks / Math.max(1, ring.maxTicks);
			const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 8);
			ctx.globalAlpha = 0.2 + 0.45 * pulse;
			ctx.strokeStyle = ring.color;
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.arc(ring.x, ring.y, 34 + pulse * 8, 0, Math.PI * 2);
			ctx.stroke();
		}
		ctx.globalAlpha = 1;

		for (const trail of this.recoilTrails) {
			const alpha = trail.ticks / Math.max(1, trail.maxTicks);
			ctx.globalAlpha = alpha * 0.45;
			ctx.strokeStyle = '#e2e8f0';
			ctx.lineWidth = 2 + alpha * 2;
			ctx.beginPath();
			ctx.moveTo(trail.fromX, trail.fromY);
			ctx.lineTo(trail.toX, trail.toY);
			ctx.stroke();
		}
		ctx.globalAlpha = 1;

		for (const spark of this.sparks) {
			ctx.globalAlpha = Math.max(0, spark.life / spark.maxLife);
			ctx.fillStyle = spark.color;
			ctx.fillRect(
				spark.x - spark.size / 2,
				spark.y - spark.size / 2,
				spark.size,
				spark.size
			);
		}
		ctx.globalAlpha = 1;
	}

	/** Количество искр (для тестов и отладки). */
	get sparkCount(): number {
		return this.sparks.length;
	}

	/** Количество следов (для тестов и отладки). */
	get decalCount(): number {
		return this.decals.length;
	}

	/** Количество телеграфов (для тестов и отладки). */
	get telegraphCount(): number {
		return this.telegraphs.length;
	}

	/** Количество колец окна уязвимости (для тестов и отладки). */
	get ringCount(): number {
		return this.rings.length;
	}

	/** Количество следов отдачи (для тестов и отладки). */
	get recoilTrailCount(): number {
		return this.recoilTrails.length;
	}

	/** Отписка от событий и очистка частиц. */
	dispose(): void {
		for (const unsubscribe of this.unsubscribes) unsubscribe();
		this.unsubscribes = [];
		this.sparks = [];
		this.decals = [];
		this.telegraphs = [];
		this.rings = [];
		this.recoilTrails = [];
	}
}
