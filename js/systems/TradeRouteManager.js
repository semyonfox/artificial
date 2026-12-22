
import { config } from "../core/config.js";
import { getEventChoice } from "../core/data/events.js";
import { ROUTE_INTERVAL_MS } from "../core/data/tradeRoutes.js";
import { hasAnyCivSpecialization, isEraUnlocked } from "../core/resourceUtils.js";

// ADR-0001
export class TradeRouteManager {
  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
  }

  setGameManager(gm) {
    this.gameManager = gm;
  }

  canUnlockRoute(routeId) {
    const route = config.tradeRoutes[routeId];
    if (!route) return { canUnlock: false, reason: "Route not found" };

    const activeRoutes = this.gameState.data.tradeRoutes?.activeRoutes || [];
    if (activeRoutes.includes(routeId)) {
      return { canUnlock: false, reason: "Route already established" };
    }

    const { currentEra, completedBranches } = this.gameState.data;
    if (!isEraUnlocked(currentEra, route.unlockEra, completedBranches)) {
      return {
        canUnlock: false,
        reason: `Requires ${config.eraData[route.unlockEra]?.name || route.unlockEra}`,
      };
    }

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

    if (!this.gameState.canAfford(route.cost)) {
      return { canUnlock: false, reason: "Cannot afford" };
    }

    return { canUnlock: true };
  }

  establishRoute(routeId) {
    const { canUnlock, reason } = this.canUnlockRoute(routeId);
    if (!canUnlock) {
      this.gameManager?.showNotification(reason, "error");
      return false;
    }

    const route = config.tradeRoutes[routeId];

    this.gameState.spendResources(route.cost);

    const { activeRoutes, routeProgress } = this.gameState.data.tradeRoutes;
    activeRoutes.push(routeId);
    routeProgress[routeId] = 0;

    this.gameManager?.showNotification(
      `Established ${route.name}! ${route.description}`,
      "success",
      5000
    );
    this.gameManager?.logGameEvent?.({
      name: `Trade Route: ${route.name}`,
      description: route.description,
    });

    this.gameState.notifyListeners("tradeRouteEstablished", { routeId, route });

    return true;
  }

  calculateRouteProduction(routeId, activeEvent = this.gameState.data.events.active) {
    const multiplier = activeEvent ? (getEventChoice(activeEvent).routeMultiplier ?? 1) : 1;
    return Object.entries(config.tradeRoutes[routeId]?.produces || {}).map(
      ([resource, amount]) => [resource, amount * multiplier * this.getRouteMultiplier(resource)],
    );
  }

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

  isRouteActive(routeId) {
    return (
      this.gameState.data.tradeRoutes?.activeRoutes?.includes(routeId) || false
    );
  }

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

  getActiveRoutes() {
    const activeRoutes = this.gameState.data.tradeRoutes?.activeRoutes || [];
    return activeRoutes.map((routeId) => ({
      id: routeId,
      ...config.tradeRoutes[routeId],
    }));
  }

  reset() {
    this.gameState.data.tradeRoutes = { activeRoutes: [], routeProgress: {} };
  }
}
