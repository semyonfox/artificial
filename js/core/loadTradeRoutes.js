import { ROUTE_INTERVAL_MS, tradeRoutes } from "./data/tradeRoutes.js";

// ADR-0001
export function loadTradeRoutes({ activeRoutes, routeProgress }) {
  const routes = Array.isArray(activeRoutes)
    ? [...new Set(activeRoutes)].filter((id) => Object.hasOwn(tradeRoutes, id))
    : [];
  return {
    activeRoutes: routes,
    routeProgress: Object.fromEntries(routes.map((id) => {
      const elapsed = routeProgress?.[id];
      return [id, Number.isFinite(elapsed) ? Math.min(Math.max(0, elapsed), ROUTE_INTERVAL_MS) : 0];
    })),
  };
}
