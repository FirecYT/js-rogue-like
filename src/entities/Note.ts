import Entity from './Entity';
import type { Interactable } from '../types/Interactable';
import type { WorldStateService } from '../services/WorldStateService';

/** Параметры записки/таблички. */
export interface NoteOptions {
	/** Стабильный id для отметки прочитанного. */
	id: string;
	/** Заголовок окна. */
	title: string;
	/** Текст записки; пустой текст не открывает окно. */
	text: string;
	/** Подсказка взаимодействия. */
	label?: string;
	/** Состояние мира для отметки прочитанного. */
	worldState?: WorldStateService;
}

/**
 * Записка, табличка или терминал: по E открывает текстовое окно.
 * Текст с пустыми строками не создаёт пустое окно; факт прочтения
 * хранится в состоянии мира и переживает сохранение.
 */
export class Note extends Entity implements Interactable {
	public readonly persistent = true;
	public readonly noteId: string;
	public readonly noteTitle: string;
	public readonly text: string;
	private readonly worldState?: WorldStateService;
	private readonly label?: string;

	/** Колбэк открытия окна (ставит система фич / песочница). */
	public onRead: ((note: Note, actor: Entity) => void) | null = null;

	/**
	 * @param x - Мировая координата X
	 * @param y - Мировая координата Y
	 * @param options - Содержимое и id записки
	 */
	constructor(x: number, y: number, options: NoteOptions) {
		super(x, y, 1);
		this.team = 'neutral';
		this.targetable = false;
		this.solid = false;
		this.width = 16;
		this.height = 16;
		this.noteId = options.id;
		this.noteTitle = options.title;
		this.text = options.text;
		this.label = options.label;
		this.worldState = options.worldState;
	}

	/** Есть ли у записки непустой текст. */
	hasText(): boolean {
		return this.text.trim().length > 0;
	}

	/** Прочитана ли записка. */
	isRead(): boolean {
		return this.worldState?.isNoteRead(this.noteId) ?? false;
	}

	/** Подсказка для HUD. */
	get interactLabel(): string {
		if (!this.hasText()) return 'Пустая записка';
		return this.label ?? 'Прочитать';
	}

	/**
	 * Взаимодействие: отмечает прочтение и открывает окно, если есть текст.
	 * @param actor - Управляемая сущность
	 */
	interact(actor: Entity): void {
		if (!this.hasText()) return;
		this.worldState?.markNoteRead(this.noteId);
		this.onRead?.(this, actor);
	}

	/**
	 * Отрисовка: лист бумаги с полосками текста (прочитанная тусклее).
	 * @param ctx - Контекст канваса
	 */
	render(ctx: CanvasRenderingContext2D): void {
		const read = this.isRead();
		ctx.fillStyle = read ? '#6b7280' : '#e5e7eb';
		ctx.fillRect(this.x - 7, this.y - 8, 14, 16);
		ctx.strokeStyle = '#374151';
		ctx.lineWidth = 1;
		ctx.strokeRect(this.x - 7, this.y - 8, 14, 16);
		ctx.strokeStyle = read ? '#4b5563' : '#9ca3af';
		ctx.beginPath();
		ctx.moveTo(this.x - 4, this.y - 4);
		ctx.lineTo(this.x + 4, this.y - 4);
		ctx.moveTo(this.x - 4, this.y);
		ctx.lineTo(this.x + 4, this.y);
		ctx.moveTo(this.x - 4, this.y + 4);
		ctx.lineTo(this.x + 2, this.y + 4);
		ctx.stroke();
	}
}
