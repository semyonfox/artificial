/**
 * TradeRouteManager - Manages trade route mechanics
 * Trade routes unlock cross-civilization technologies and provide passive bonuses
 */

import { config } from "../core/config.js";
import { getEventChoice } from "../core/data/events.js";
import { ROUTE_INTERVAL_MS } from "../core/data/tradeRoutes.js";
import { hasAnyCivSpecialization, isEraUnlocked } from "../core/resourceUtils.js";

// a route's whole lifecycle lives in gameState.data.tradeRoutes: activeRoutes
// says it is established and routeProgress[id] is its clock towards the next
// payout. nothing is held here, so load, import, reset and prestige cannot
// leave an established route without a clock
export class TradeRouteManager {
  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
  }

  setGameManager(gm) {
    this.gameManager = gm;
  }

  /**
   * Check if a trade route can be unlocked
   */
  canUnlockRoute(routeId) {
    const route = config.tradeRoutes[routeId];
    if (!route) return { canUnlock: false, reason: "Route not found" };

    // check if already active
    const activeRoutes = this.gameState.data.tradeRoutes?.activeRoutes || [];
    if (activeRoutes.includes(routeId)) {
      return { canUnlock: false, reason: "Route already established" };
    }

    // check era requirement
    const { currentEra, completedBranches } = this.gameState.data;
    if (!isEraUnlocked(currentEra, route.unlockEra, completedBranches)) {
      return {
        canUnlock: false,
        reason: `Requires ${config.eraData[route.unlockEra]?.name || route.unlockEra}`,
      };
    }

    // check civilization requirement (if any)
    if (route.unlockCivs && route.unlockCivs.length > 0) {
      const civSpecs = this.gameState.data.civSpecializations || {};
      const hasCiv = hasAnyCivSpecialization(civSpecs, route.unlockCivs);
      if (!hasCiv) {
        return {
          canUnlock: false,
          reason: `Requires civilization: ${route.unlockCivs.join(" or ")}`,
        };
      }
    }

    // check cost
    if (!this.gameState.canAfford(route.cost)) {
      return { canUnlock: false, reason: "Cannot afford" };
    }

    return { canUnlock: true };
  }

  /**
   * Establish a trade route
   */
  establishRoute(routeId) {
    const { canUnlock, reason } = this.canUnlockRoute(routeId);
    if (!canUnlock) {
      this.gameManager?.showNotification(reason, "error");
      return false;
    }

    const route = config.tradeRoutes[routeId];

    // spend cost
    this.gameState.spendResources(route.cost);

    const { activeRoutes, routeProgress } = this.gameState.data.tradeRoutes;
    activeRoutes.push(routeId);
    routeProgress[routeId] = 0;

    // notify
    this.gameManager?.showNotification(
      `Established ${route.name}! ${route.description}`,
      "success",
      5000
    );
    this.gameManager?.logGameEvent?.({
      name: `Trade Route: ${route.name}`,
      description: route.description,
    });

    // emit event for store sync
    this.gameState.notifyListeners("tradeRouteEstablished", { routeId, route });

    return true;
  }

  calculateRouteProduction(routeId, activeEvent = this.gameState.data.events.active) {
    const multiplier = activeEvent ? (getEventChoice(activeEvent).routeMultiplier ?? 1) : 1;
    return Object.entries(config.tradeRoutes[routeId]?.produces || {}).map(
      ([resource, amount]) => [resource, amount * multiplier],
    );
  }

  /**
   * Pay out every route production that came due in deltaTime ms
   */
  update(deltaTime) {
    const activeEvent = this.gameState.data.events.active;
    const { activeRoutes, routeProgress } = this.gameState.data.tradeRoutes;
    for (const routeId of activeRoutes) {
      let remaining = (routeProgress[routeId] ?? 0) + deltaTime;
      if (remaining >= ROUTE_INTERVAL_MS) {
        const production = this.calculateRouteProduction(routeId, activeEvent);
        for (; remaining >= ROUTE_INTERVAL_MS; remaining -= ROUTE_INTERVAL_MS) {
          for (const [resource, amount] of production) {
            this.gameState.addResource(resource, amount);
          }
        }
      }
      routeProgress[routeId] = remaining;
    }
  }

  /**
   * Check if a route is active
   */
  isRouteActive(routeId) {
    return (
      this.gameState.data.tradeRoutes?.activeRoutes?.includes(routeId) || false
    );
  }

  /**
   * Get bonus multiplier for a resource from all active trade routes
   */
  getRouteMultiplier(resource) {
    let multiplier = 1.0;

    const activeRoutes = this.gameState.data.tradeRoutes?.activeRoutes || [];
    activeRoutes.forEach((routeId) => {
      const route = config.tradeRoutes[routeId];
      if (route?.bonuses?.[resource]) {
        multiplier *= route.bonuses[resource];
      }
    });

    return multiplier;
  }

  /**
   * Get list of available (unlockable) routes for current game state
   */
  getAvailableRoutes() {
    const available = [];
    const { currentEra, completedBranches } = this.gameState.data;

    Object.entries(config.tradeRoutes).forEach(([routeId, route]) => {
      if (isEraUnlocked(currentEra, route.unlockEra, completedBranches)) {
        const { canUnlock, reason } = this.canUnlockRoute(routeId);
        available.push({
          ...route,
          id: routeId,
          canUnlock,
          reason: canUnlock ? null : reason,
          isActive: this.isRouteActive(routeId),
        });
      }
    });

    return available;
  }

  /**
   * Get all active routes with their details
   */
  getActiveRoutes() {
    const activeRoutes = this.gameState.data.tradeRoutes?.activeRoutes || [];
    return activeRoutes.map((routeId) => ({
      id: routeId,
      ...config.tradeRoutes[routeId],
    }));
  }

  /**
   * Reset trade routes (called on prestige)
   */
  reset() {
    this.gameState.data.tradeRoutes = { activeRoutes: [], routeProgress: {} };
  }
}
