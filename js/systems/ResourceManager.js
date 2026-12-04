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

	getPrestigeMultiplier() {
		return this.gameManager?.systems?.prestigeManager?.getMultiplier() || 1;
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

		const prestigeMult = this.getPrestigeMultiplier();
		const pm = this.gameManager?.systems?.prestigeManager;
		const wm = this.gameManager?.systems?.workerManager;
		const results = {};

		if (action.produces) {
			for (const [resource, baseAmount] of Object.entries(action.produces)) {
				const amount = this.calculateProductionAmount(resource, baseAmount, {
					prestigeMult,
					pm,
					wm,
				});
				this.gameState.addResource(resource, amount);
				results[resource] = amount;
			}
		}

		if (action.bonusChance) {
			for (const [resource, info] of Object.entries(action.bonusChance)) {
				if (Math.random() < info.probability) {
					const baseAmount = info.amount || 1;
					const amount = this.calculateProductionAmount(resource, baseAmount, {
						prestigeMult,
						pm,
						wm,
					});
					this.gameState.addResource(resource, amount);
					results[resource] = (results[resource] || 0) + amount;
				}
			}
		}


		return results;
	}

	calculateProductionAmount(resource, baseAmount, { prestigeMult, pm, wm } = {}) {
		const efficiency = this.gameState.getEfficiencyMultiplier(resource);
		const specMult = this.gameManager?.getSpecializationMultiplier(resource) || 1;
		const masteryMult = pm?.getMasteryMultiplier(resource) || 1;
		const capMult = wm?.getSoftCapMultiplier(resource) ?? 1;
		return Math.max(1, Math.floor(baseAmount * efficiency * prestigeMult * specMult * masteryMult * capMult));
	}

	showGatheringResult(action, results) {
		if (!this.gameManager) return;

		if (!this.gatheringNotificationCount) this.gatheringNotificationCount = 0;
		this.gatheringNotificationCount++;

		if (this.gatheringNotificationCount < 3) return;
		this.gatheringNotificationCount = 0;

		const resultText = formatResourceList(results);

		this.gameManager.showNotification(`${action}: +${resultText}`, 'success', 2000);
	}

}
