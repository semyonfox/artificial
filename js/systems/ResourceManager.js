import { config } from '../core/config.js';
import { formatResourceList } from '../core/resourceUtils.js';

export class ResourceManager {
	/** @param {import("../core/GameState.js").GameState} gameState */
	constructor(gameState) {
		this.gameState = gameState;
		this.gameManager = null;
	}

	setGameManager(gameManager) {
		this.gameManager = gameManager;
	}

	performClickAction(action) {
		if (action.requiresUpgrade && !this.gameState.hasUpgrade(action.requiresUpgrade)) {
			this.gameManager?.showNotification(`Requires ${action.requiresUpgrade}`, 'warning');
			return null;
		}

		if (action.consumes) {
			if (!this.gameState.canAfford(action.consumes)) {
				const needed = formatResourceList(action.consumes);
				this.gameManager?.showNotification(`Need ${needed}`, 'warning');
				return null;
			}
			this.gameState.spendResources(action.consumes);
		}

		if (action.failChance && Math.random() < action.failChance) {
			this.gameManager?.showNotification(
				action.failMessage || 'Action failed!', 'error'
			);
			return { failed: true };
		}

		const results = {};
		const grant = (resource, baseAmount) => {
			const amount = this.calculateProductionAmount(resource, baseAmount);
			this.gameState.addResource(resource, amount);
			results[resource] = (results[resource] || 0) + amount;
		};

		for (const [resource, amount] of Object.entries(action.produces || {})) {
			grant(resource, amount);
		}
		for (const [resource, { probability, amount }] of Object.entries(action.bonusChance || {})) {
			if (Math.random() < probability) grant(resource, amount);
		}

		return results;
	}

	getActionGains({ produces = {}, bonusChance = {} }) {
		const gain = (resource, amount) => ({ [resource]: this.calculateProductionAmount(resource, amount) });
		return {
			produces: Object.assign({}, ...Object.entries(produces).map(([resource, amount]) => gain(resource, amount))),
			bonuses: Object.entries(bonusChance).map(([resource, { probability, amount }]) => ({
				probability,
				goods: gain(resource, amount),
			})),
		};
	}

	calculateProductionAmount(resource, baseAmount) {
		const { prestigeManager: pm, workerManager: wm } = this.gameManager?.systems ?? {};
		const prestigeMult = pm?.getMultiplier() || 1;
		const efficiency = this.gameState.getEfficiencyMultiplier(resource);
		const specMult = this.gameManager?.getSpecializationMultiplier(resource) || 1;
		const masteryMult = pm?.getMasteryMultiplier(resource) || 1;
		const capMult = wm?.getSoftCapMultiplier(resource) ?? 1;
		return Math.max(1, Math.floor(baseAmount * efficiency * prestigeMult * specMult * masteryMult * capMult));
	}
}
