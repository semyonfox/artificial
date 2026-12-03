/**
 * Prestige Manager - handles the prestige loop, talent tree, and mastery perks.
 *
 * EP formula (new): points = Σ lifetimeProduced[r] × eraMultBase^era(r)
 *                   EP = floor(log10(1 + points / SCALE))
 * Multiplier:       1 + sqrt(lifetimeEP) × multBase   (sqrt; sigmoid-ish)
 *
 * Era skip perks are gone. Mastery perks reward completing an era.
 * Deep production perks unlock at high lifetime EP for endgame.
 */

import { config } from '../core/config.js';
import { getEraIndex, getMainEra, isEraUnlocked } from '../core/data/eras.js';

// use config.eraOrder for era progression
const ERA_ORDER = config.eraOrder;

export class PrestigeManager {
	constructor(gameState) {
		this.gameState = gameState;
	}

	/**
	 * Get or initialize prestige data on the game state.
	 * Migrates older shapes (purchasedPerks, lifetimeEP, completedEras).
	 */
	getPrestigeData() {
		if (!this.gameState.data.prestige) {
			this.gameState.data.prestige = {
				evolutionPoints: 0,
				lifetimeEP: 0,
				totalResets: 0,
				highestEra: 'paleolithic',
				purchasedPerks: [],
				completedEras: [],
				achievementProduction: {},
			};
		}
		const p = this.gameState.data.prestige;
		if (!p.purchasedPerks) p.purchasedPerks = [];
		if (p.lifetimeEP === undefined) p.lifetimeEP = p.evolutionPoints || 0;
		if (!p.completedEras) p.completedEras = [];

		// strip any obsolete era-skip perks from old saves. refund their cost.
		const obsolete = p.purchasedPerks.filter((id) => id.startsWith('eraSkip') || id === 'universalDestiny');
		if (obsolete.length > 0) {
			let refund = 0;
			obsolete.forEach((id) => {
				refund += id === 'universalDestiny' ? 200 : 75;
			});
			p.purchasedPerks = p.purchasedPerks.filter((id) => !obsolete.includes(id));
			p.evolutionPoints += refund;
			if (typeof console !== 'undefined') {
				console.info(`[prestige] removed ${obsolete.length} obsolete era-skip perks, refunded ${refund} EP`);
			}
		}
		return p;
	}

	/**
	 * Resource → era index. Uses config.resourceEra map, defaults to 0.
	 */
	getResourceEraIndex(resource) {
		return config.resourceEra?.[resource] ?? 0;
	}

	/**
	 * Calculate how many EP the player would earn if they prestige now.
	 * Based on lifetime production, weighted by resource era tier.
	 *
	 * EP = floor(log10(1+points)^2 × coefficient)
	 * Squared log: meaningful growth across many orders of magnitude,
	 * never runs away.
	 */
	calculateEPGain() {
		const lifetime = this.gameState.data.lifetimeProduced || {};
		const scaling = config.prestigeScaling || { eraMultBase: 2, coefficient: 0.8 };
		const base = scaling.eraMultBase || 2;
		const coef = scaling.coefficient || 0.8;

		let points = 0;
		for (const [resource, amount] of Object.entries(lifetime)) {
			if (!amount || amount <= 0) continue;
			const era = this.getResourceEraIndex(resource);
			points += amount * Math.pow(base, era);
		}

		if (points <= 0) return 0;
		const logged = Math.log10(1 + points);
		return Math.floor(logged * logged * coef);
	}

	/**
	 * Global production multiplier from accumulated prestige.
	 * mult = 1 + sqrt(lifetimeEP) × multBase
	 * If compoundGrowth perk owned, multBase is steeper.
	 */
	getMultiplier() {
		const prestige = this.gameState.data.prestige;
		const lifetimeEP = prestige?.lifetimeEP ?? prestige?.evolutionPoints ?? 0;
		let multBase = config.prestigeScaling?.multBase || 0.1;
		if (this.hasPerk('compoundGrowth')) multBase *= 4 / 3;
		return 1 + Math.sqrt(Math.max(0, lifetimeEP)) * multBase;
	}

	/**
	 * Prestige is allowed once player has reached at least Neolithic.
	 */
	canPrestige() {
		const eraIdx = getEraIndex(this.gameState.data.currentEra);
		return eraIdx >= 1;
	}

	/**
	 * No era-skip perks any more; every run begins at Paleolithic.
	 */
	getStartingEra() {
		return 'paleolithic';
	}

	/**
	 * Is a perk visible (unlock condition met)?
	 */
	isPerkVisible(perkId) {
		const perk = config.prestigeTalentTree.find((p) => p.id === perkId);
		if (!perk) return false;
		const prestige = this.getPrestigeData();

		// era-completion-gated (mastery perks)
		if (perk.requiresCompletedEra) {
			return prestige.completedEras.includes(perk.requiresCompletedEra);
		}
		// lifetime-EP-gated (deep production perks)
		if (perk.requiresLifetimeEP) {
			return prestige.lifetimeEP >= perk.requiresLifetimeEP;
		}
		// era-reached-gated (older perks)
		if (perk.unlockEra) {
			return isEraUnlocked(prestige.highestEra, perk.unlockEra, prestige.completedEras);
		}
		return true;
	}

	/**
	 * Can the player purchase this perk right now?
	 */
	isPerkAvailable(perkId) {
		const perk = config.prestigeTalentTree.find((p) => p.id === perkId);
		if (!perk) return false;
		const prestige = this.getPrestigeData();
		if (prestige.purchasedPerks.includes(perkId)) return false;
		if (prestige.evolutionPoints < perk.cost) return false;
		return this.isPerkVisible(perkId);
	}

	/**
	 * Attempt to buy a perk. Returns success.
	 */
  purchasePerk(perkId) {
    if (!this.isPerkAvailable(perkId)) return false;
    const perk = config.prestigeTalentTree.find((p) => p.id === perkId);
    const prestige = this.getPrestigeData();
    prestige.evolutionPoints -= perk.cost;
    prestige.purchasedPerks.push(perkId);
    this.gameState.notifyListeners('prestigeChange', { prestige });
    return true;
	}

	hasPerk(perkId) {
		return this.gameState.data.prestige?.purchasedPerks?.includes(perkId) ?? false;
	}

	/**
	 * Worker interval multiplier from perks (lower = faster).
	 */
	getWorkerIntervalMultiplier() {
		let mult = 1.0;
		if (this.hasPerk('workerEfficiency')) mult *= 0.85;
		if (this.hasPerk('timeDilation')) mult *= 0.70;
		return mult;
	}

	getWorkerCostMultiplier() {
		return this.hasPerk('masterCrafter') ? 0.75 : 1.0;
	}

	getUpgradeCostMultiplier() {
		return this.hasPerk('engineeringGenius') ? 0.80 : 1.0;
	}

	getPopulationGrowthMultiplier() {
		return this.hasPerk('populationBoom') ? 3.0 : 1.0;
	}

	getGrainMultiplier() {
		const eraIdx = getEraIndex(this.gameState.data.currentEra);
		return this.hasPerk('fertileLands') && eraIdx >= 1 ? 2.0 : 1.0;
	}

	/**
	 * Combined mastery multiplier for a given resource across all owned
	 * era-mastery perks. Each owned mastery gives ×1.5 to its resources.
	 */
	getMasteryMultiplier(resource) {
		const masteryMap = config.eraMasteryResources || {};
		let mult = 1.0;
		for (const [perkId, resources] of Object.entries(masteryMap)) {
			if (!this.hasPerk(perkId)) continue;
			if (resources.includes(resource)) mult *= 1.5;
		}
		return mult;
	}

	/**
	 * If chainBonus perk owned and worker has consumes inputs, return 1.5.
	 */
	getChainBonusMultiplier(workerData) {
		if (!this.hasPerk('chainBonus')) return 1.0;
		if (workerData?.consumes && Object.keys(workerData.consumes).length > 0) return 1.5;
		return 1.0;
	}

	/**
	 * Offline progress configuration. Default + offlineMaster perk override.
	 */
	getOfflineConfig() {
		if (this.hasPerk('offlineMaster')) {
			return { fullHours: 16, reducedHours: 48, reducedRate: 0.75, rateMult: 1.5 };
		}
		return { fullHours: 8, reducedHours: 24, reducedRate: 0.5, rateMult: 1.0 };
	}

	/**
	 * Build talent tree view for UI. Filters to visible perks, annotates state.
	 */
	getTalentTree() {
		const prestige = this.getPrestigeData();
		return config.prestigeTalentTree
			.filter((perk) => this.isPerkVisible(perk.id))
			.map((perk) => ({
				...perk,
				purchased: prestige.purchasedPerks.includes(perk.id),
				canAfford: prestige.evolutionPoints >= perk.cost,
				available: this.isPerkAvailable(perk.id),
			}));
	}

	/**
	 * Perform prestige. Returns EP gained.
	 */
	prestige() {
		if (!this.canPrestige()) return 0;
		const epGain = this.calculateEPGain();
		const prestige = this.getPrestigeData();

		prestige.evolutionPoints += epGain;
		prestige.lifetimeEP += epGain;
		prestige.totalResets += 1;

		// track highest era reached + completed eras. "completed" means the
		// player advanced past the era, so all eras strictly before currentIdx
		// count. exception: the final era has no successor, so reaching it
		// counts as completing it (otherwise its mastery perk is unreachable).
		const { currentEra, completedBranches } = this.gameState.data;
		const mainEra = getMainEra(currentEra);
		const currentIdx = getEraIndex(mainEra);
		if (currentIdx > getEraIndex(prestige.highestEra)) prestige.highestEra = mainEra;
		const completedUpTo = currentEra !== mainEra || currentIdx === ERA_ORDER.length - 1
			? currentIdx + 1
			: currentIdx;
		prestige.completedEras = [...new Set([
			...prestige.completedEras,
			...ERA_ORDER.slice(0, completedUpTo),
			...completedBranches,
		])];

		// preserve carry-over data before reset
		const achievements = [...this.gameState.data.progression.achievements];
		const settings = { ...this.gameState.data.settings };
		const achievementProduction = { ...prestige.achievementProduction };
		for (const { resource, lifetimeTarget } of config.achievements) {
			if (lifetimeTarget === undefined) continue;
			const total = (prestige.achievementProduction?.[resource] || 0) +
				this.gameState.getLifetimeProduced(resource);
			if (total > 0) achievementProduction[resource] = Math.min(total, lifetimeTarget);
		}
		const prestigeData = {
			...prestige,
			purchasedPerks: [...prestige.purchasedPerks],
			completedEras: [...prestige.completedEras],
			achievementProduction,
		};

		this.gameState.reset();

		// restore carry-over
    this.gameState.data.prestige = prestigeData;
    this.gameState.data.progression.achievements = achievements;
    this.gameState.data.settings = settings;
    this.gameState.notifyListeners('prestigeChange', { prestige: prestigeData });

		this.applyPrestigePerks();
		return epGain;
	}

	/**
	 * Apply perk effects that take action at the start of a new run.
	 */
	applyPrestigePerks() {
		const prestige = this.getPrestigeData();
		if (this.hasPerk('quickStart')) {
			this.gameState.addResource('sticks', 10);
			this.gameState.addResource('stones', 10);
			this.gameState.addResource('meat', 10);
			this.gameState.addResource('cookedMeat', 10);
			this.gameState.addResource('bones', 10);
			this.gameState.addResource('fur', 10);
		}
		if (this.hasPerk('ancestralMemory')) {
			const highestEra = prestige.highestEra;
			const maxPop = config.balance.maxPopulationPerEra[highestEra] || 50;
			const startPop = Math.floor(maxPop * 0.25);
			if (startPop > this.gameState.getResource('population')) {
				this.gameState.addResource('population', startPop - this.gameState.getResource('population'));
			}
		}
		// firstWorkers handled by GameManager (needs automation hooks)
	}
}
