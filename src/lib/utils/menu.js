export function getMenu(state) {
  const achievements = state.achievements || [];
  const unlocked = achievements.filter((achievement) => achievement.unlocked).length;
  const civReady =
    (state.civSpecializationChoices.length > 0 && !state.currentCivSpecialization) ||
    (state.eraSpecializationChoices.length > 0 && !state.currentEraSpecialization) ||
    state.availableRoutes.some((route) => route.canUnlock && !route.isActive) ||
    state.availableWonders.some((wonder) => wonder.canBuild);

  return [
    ...(state.isBronzeOrLater ? [{ id: 'civilization', label: 'Civilization', dot: civReady }] : []),
    { id: 'production', label: 'Production', name: 'Production planner' },
    { id: 'prestige', label: 'Prestige', dot: state.prestigeView.canPrestige },
    { id: 'achievements', label: `${unlocked}/${achievements.length}`, name: `Achievements ${unlocked}/${achievements.length}` },
    { id: 'log', label: 'Log' },
    { id: 'settings', label: 'Settings' },
  ];
}
