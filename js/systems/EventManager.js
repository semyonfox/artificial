import { config } from "../core/config.js";
import { getMainEra } from "../core/data/eras.js";
import { eventRules, getEvent, getEventChoice } from "../core/data/events.js";

const populationMinimums = {
  paleolithic: 2,
  neolithic: 5,
  bronze: 10,
  iron: 20,
  industrial: 50,
  information: 100,
};

const eraChanceMultipliers = {
  paleolithic: 0.8,
  neolithic: 1.0,
  bronze: 1.2,
  iron: 1.3,
  industrial: 1.5,
  information: 1.8,
};

function getEraEvents(era) {
  return config.events[era] ?? config.events[getMainEra(era)];
}

export class EventManager {
  constructor(gameState) {
    this.gameState = gameState;
    this.gameManager = null;
  }

  setGameManager(gameManager) {
    this.gameManager = gameManager;
  }

  update(deltaMs, produce) {
    this.advanceTime(deltaMs, produce);
    const state = this.gameState.data.events;
    if (state.pending || state.active || state.checkInMs > 0) return;

    state.checkInMs = eventRules.checkIntervalMs;
    const era = this.gameState.data.currentEra;
    const mainEra = getMainEra(era);
    const population = this.gameState.getResource("population");
    if (population < (populationMinimums[mainEra] ?? 2)) return;

    const populationFactor = Math.min(2, 1 + population / 1000);
    const chance = config.probabilities.eventChance * populationFactor *
      (eraChanceMultipliers[mainEra] ?? 1);
    const events = getEraEvents(era);
    if (events?.length && Math.random() < chance) {
      this.offer(events[Math.floor(Math.random() * events.length)]);
    }
  }

  // run production up to each transition with the effects that apply in that slice
  advanceTime(deltaMs, produce) {
    const state = this.gameState.data.events;
    while (deltaMs > 0) {
      const current = state.pending ?? state.active;
      const elapsed = Math.min(deltaMs, current?.remainingMs ?? deltaMs);
      produce?.(elapsed);
      deltaMs -= elapsed;
      if (!current) {
        state.checkInMs = Math.max(0, state.checkInMs - elapsed);
        return;
      }

      const previousSeconds = Math.ceil(current.remainingMs / 1000);
      current.remainingMs -= elapsed;
      if (current.remainingMs > 0) {
        if (Math.ceil(current.remainingMs / 1000) !== previousSeconds) this.notifyChange();
      } else if (state.pending) {
        this.resolveDefault();
      } else {
        const choice = getEventChoice(current);
        if (choice.boon && !state.boons.some(({ eventId }) => eventId === current.eventId)) {
          state.boons.push({ eventId: current.eventId, choiceId: current.choiceId });
        }
        state.active = null;
        this.notifyChange();
      }
    }
  }

  offer(event) {
    const state = this.gameState.data.events;
    if (!event || state.pending || state.active) return false;

    state.pending = { eventId: event.id, remainingMs: eventRules.decisionMs };
    this.gameManager?.showNotification(
      `${event.name}. Choose a response in the event card.`,
      event.type === "disaster" ? "warning" : "info",
      3000,
    );
    this.notifyChange();
    return true;
  }

  triggerEvent(eventName, era = this.gameState.data.currentEra) {
    return this.offer(getEraEvents(era)?.find(({ name }) => name === eventName));
  }

  resolveDefault() {
    const event = getEvent(this.gameState.data.events.pending?.eventId);
    if (event) this.choose(event.id, event.defaultChoice, { automatic: true });
  }

  choose(eventId, choiceId, { automatic = false } = {}) {
    const state = this.gameState.data.events;
    if (!state.pending || state.pending.eventId !== eventId) return false;

    const event = getEvent(eventId);
    const choice = getEventChoice({ eventId, choiceId });
    if (!choice || !this.gameState.canAfford(choice.cost)) return false;

    state.pending = null;
    state.active = { eventId, choiceId, remainingMs: choice.durationMs };
    state.checkInMs = eventRules.cooldownMs;
    this.gameState.spendResources(choice.cost);

    const population = this.gameState.getResource("population");
    // a lost worker could cost resources the current era cannot replace
    const populationReserve = Math.max(1, this.gameState.getTotalWorkers());
    const populationLost = Math.min(
      Math.floor(population * (choice.populationLoss ?? 0)),
      Math.max(0, Math.floor(population) - populationReserve),
    );
    if (populationLost > 0) this.gameState.addResource("population", -populationLost);

    state.history.unshift({ eventId, choiceId, automatic, populationLost });
    state.history.length = Math.min(state.history.length, eventRules.historyLimit);
    const entry = {
      name: event.name,
      description: `${choice.name}${automatic ? " (automatic)" : ""}.`,
    };
    if (event.type === "disaster") this.gameManager?.logGameDisaster(entry);
    else this.gameManager?.logGameEvent(entry);
    this.notifyChange();
    return true;
  }

  getView() {
    const { pending, active, boons, history } = this.gameState.data.events;
    const event = pending && getEvent(pending.eventId);
    const outcomeView = ({ eventId, choiceId, ...details }) => ({
      ...details,
      eventId,
      name: getEvent(eventId).name,
      choice: getEventChoice({ eventId, choiceId }),
    });
    return {
      pending: event && {
        ...event,
        remainingMs: pending.remainingMs,
        choices: event.choices.map((choice) => ({
          ...choice,
          canAfford: this.gameState.canAfford(choice.cost),
        })),
      },
      active: active && outcomeView(active),
      boons: boons.map(outcomeView),
      history: history.map(outcomeView),
    };
  }

  notifyChange() {
    this.gameState.notifyListeners("eventChange");
  }
}
