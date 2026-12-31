import type Entity from '../entities/Entity';
import type { DamageInfo, DamageRecord } from './Damage';
import { statusDamageTakenFactor } from './Status';
import { eventBus } from '../events/EventBus';
import { getSimTick } from '../core/SimClock';
import { getStat, effectiveArmor } from '../passives/stats';
import { dispatchHooks } from '../passives/dispatch';

/** Конечное неотрицательное число: битые значения не попадают в урон. */
function sanitize(damage: number): number {
	if (Number.isNaN(damage) || damage === -Infinity) return 0;
	if (damage === Infinity) return Number.MAX_SAFE_INTEGER;
	return Math.max(0, damage);
}

/** Множитель стата: нефинитное значение не ломает расчёт (берётся 1). */
function safeFactor(value: number): number {
	return Number.isFinite(value) ? value : 1;
}

/** Собирает запись последнего урона с текущим тиком симуляции. */
function createDamageRecord(
	amount: number,
	attacker: Entity | null,
	info: DamageInfo
): DamageRecord {
	const record: DamageRecord = {
		amount,
		attacker,
		kind: info.kind,
		tick: getSimTick(),
	};
	if (info.kind === 'status') record.statusId = info.statusId;
	return record;
}

/**
 * Явный конвейер урона:
 * sanitize → outgoingDamage атакующего → множитель статусов →
 * incomingDamage защитника → beforeDamage-хуки → пересанитизация →
 * броня (положительный урон не ниже 1) → HP/запись/события.
 * После факта: damageTaken-хуки, смерть и её события.
 * @param target - Кто получает урон
 * @param rawDamage - Сырое значение урона
 * @param info - Канал урона и атакующий
 */
export function applyDamage(
	target: Entity,
	rawDamage: number,
	info: DamageInfo
): void {
	if (target.isDead() || target.invulnerable) return;
	const attacker = info.attacker ?? null;
	if (attacker) target.lastAttacker = attacker;
	const nonFinite = !Number.isFinite(rawDamage);
	let damage = sanitize(rawDamage);

	// Исходящий множитель атакующего не действует на самоуничтожение и урон без источника.
	if (attacker && info.kind !== 'selfDestruct') {
		damage = sanitize(
			damage * safeFactor(getStat(attacker, 'outgoingDamage'))
		);
	}
	damage = sanitize(damage * statusDamageTakenFactor(target.statuses));
	damage = sanitize(
		damage * safeFactor(getStat(target, 'incomingDamage'))
	);

	const decision = dispatchHooks(target, 'beforeDamage', {
		attacker,
		amount: damage,
		damage,
		info,
	});
	damage = decision.cancelled ? 0 : sanitize(decision.damage ?? damage);

	// Лёд разбивается только ударом, который реально проходит после всех
	// множителей и beforeDamage-хуков (отменённый щитом урон лёд не трогает).
	if (damage > 0 && target.statuses.has('freeze')) {
		target.statuses.delete('freeze');
	}

	const armor = Math.max(0, safeFactor(effectiveArmor(target)));
	const mitigated = damage > 0 ? Math.max(1, damage - armor) : 0;
	if (mitigated > 0) {
		target.applyMitigatedDamage(mitigated);
		target.lastDamage = createDamageRecord(mitigated, attacker, info);
		eventBus.emit('entityDamaged', {
			entity: target,
			damage: mitigated,
			attacker: attacker ?? undefined,
		});
		// Реакции на фактически снятое HP: отменённый щитом удар их не будит.
		dispatchHooks(target, 'damageTaken', {
			attacker,
			amount: mitigated,
			info,
		});
	} else if (nonFinite) {
		// NaN/-Infinity не меняют HP, но причину фиксируем: смерть не без правила.
		target.lastDamage = createDamageRecord(0, attacker, info);
	}

	if (target.getHP() <= 0) {
		if (attacker) {
			eventBus.emit('entityKilled', { killer: attacker, victim: target });
		}
		dispatchHooks(target, 'death', { attacker, info });
		eventBus.emit('entityDied', { entity: target });
	}
}
