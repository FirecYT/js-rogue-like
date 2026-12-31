import Cooldown from '../components/Cooldown';

/**
 * Базовый интерфейс предмета: id, имя, тип, перезарядка.
 */
export interface Item {
	id: string;
	name: string;
	type: 'weapon' | 'modifier' | 'chip';
	cooldown?: Cooldown;
}
