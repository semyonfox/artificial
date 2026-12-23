import { config } from "./config.js";
import { eventRules, getEvent, getEventChoice } from "./data/events.js";
import { MAX_SAFE_PLAY_TIME_MS } from "./validateState.js";

export function loadEventState(events, saved) {
  const { active, pending } = saved ?? {};
  const activeChoice = active && getEventChoice(active);
  if (activeChoice && Number.isFinite(active.remainingMs) && active.remainingMs > 0) {
    events.active = {
      eventId: active.eventId,
      choiceId: active.choiceId,
      remainingMs: Math.min(active.remainingMs, activeChoice.durationMs),
    };
  } else if (getEvent(pending?.eventId) && Number.isFinite(pending.remainingMs) && pending.remainingMs > 0) {
    events.pending = {
      eventId: pending.eventId,
      remainingMs: Math.min(pending.remainingMs, eventRules.decisionMs),
    };
  }

  if (Number.isFinite(saved?.checkInMs)) {
    events.checkInMs = Math.max(0, Math.min(saved.checkInMs, eventRules.cooldownMs));
  }
  if (Array.isArray(saved?.boons)) {
    const seen = new Set();
    for (const boon of saved.boons) {
      if (!boon || !getEventChoice(boon)?.boon || seen.has(boon.eventId)) continue;
      const { eventId, choiceId } = boon;
      seen.add(eventId);
      events.boons.push({ eventId, choiceId });
    }
  }
  if (Array.isArray(saved?.history)) {
    for (const outcome of saved.history) {
      const choice = outcome && getEventChoice(outcome);
      if (!choice) continue;
      const { eventId, choiceId, automatic, populationLost } = outcome;
      events.history.push({
        eventId,
        choiceId,
        automatic: automatic === true,
        populationLost: choice.populationLoss && Number.isFinite(populationLost)
          ? Math.max(0, Math.floor(populationLost))
          : 0,
      });
      if (events.history.length === eventRules.historyLimit) break;
    }
  }
}

export function loadAchievementProgress(state, saved) {
  const progress = state.data.achievementProgress;
  const savedTime = (time) =>
    Number.isFinite(time) && time >= 0 ? Math.min(time, MAX_SAFE_PLAY_TIME_MS) : null;

  // older saves cannot prove the run started without workers
  progress.workersUsed = saved?.workersUsed !== false || state.getTotalWorkers() > 0;
  progress.longestFedChainMs = savedTime(saved?.longestFedChainMs);
  progress.starvationRecovered = saved?.starvationRecovered === true;
  for (const { id, consumes } of config.eraData[state.data.currentEra].workers) {
    const tracked = saved?.workers?.[id];
    if (!tracked || !state.data.workers[id]) continue;
    progress.workers[id] = {
      fedChainMs: consumes ? savedTime(tracked.fedChainMs) : null,
      starved: tracked.starved === true,
    };
  }
}
