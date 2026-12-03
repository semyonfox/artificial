/**
 * Achievement Manager - Tracks milestones and awards achievements
 */

import { config } from '../core/config.js';

export class AchievementManager {
	constructor(gameState) {
		this.gameState = gameState;
		this.gameManager = null;
		this.checkAccum = 0;
	}

	setGameManager(gameManager) {
		this.gameManager = gameManager;
	}

	/**
	 * Called from game loop. Checks achievements every 2 seconds.
	 */
	update(deltaTime) {
		this.checkAccum += deltaTime;
		if (this.checkAccum < 2000) return;
		this.checkAccum %= 2000;

		this.checkAchievements();
	}

	checkAchievements() {
		const data = this.gameState.data;
		const unlocked = data.progression.achievements;
		let changed = false;

		for (const achievement of config.achievements) {
			if (unlocked.includes(achievement.id)) continue;

			if (achievement.check(data, achievement, this.gameManager?.systems)) {
				unlocked.push(achievement.id);
				changed = true;
				this.onAchievementUnlocked(achievement);
			}
		}

		if (changed) {
			this.gameState.notifyListeners('achievementChange', {
				achievements: this.getAllAchievements(),
			});
		}
	}

	onAchievementUnlocked(achievement) {
		this.gameManager?.showNotification(
			`${achievement.icon} Achievement: ${achievement.name} - ${achievement.description}`,
			'info',
			5000
		);
		this.gameState.notifyListeners('achievementUnlocked', achievement);
	}

	/**
	 * Get all achievements with their unlock status
	 */
	getAllAchievements() {
		const unlocked = this.gameState.data.progression.achievements;
		return config.achievements.map(({ id, category, name, description, icon }) => ({
			id,
			category,
			name,
			description,
			icon,
			unlocked: unlocked.includes(id),
		}));
	}

	getUnlockedCount() {
		return this.gameState.data.progression.achievements.length;
	}

	getTotalCount() {
		return config.achievements.length;
	}
}
