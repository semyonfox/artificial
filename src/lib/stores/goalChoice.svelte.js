import { getGoals, suggestGoal } from '../utils/goal.js';

export const choice = $state({ id: '' });

export function pickGoal(state) {
  const goals = getGoals(state);
  return { goals, goal: goals.find(({ id }) => id === choice.id) ?? suggestGoal(goals) };
}
