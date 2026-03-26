import type { StrategyInfoSetReport, StrategyReport } from "../strategy-types";
import type { KuhnAction, KuhnCard, KuhnPlayer } from "./types";

export type { KuhnAction, KuhnCard, KuhnPlayer } from "./types";

export type PracticeSeat = 1 | 2 | 3 | 4;
export type PracticeStatus = "hero-turn" | "settled" | "complete";
export type PracticePlayerFilter = KuhnPlayer | "any";
export type PracticeCardFilter = KuhnCard | "any";
export type PracticeActor = "hero" | "robot";

export type PracticeFilters = {
  heroPlayer: PracticePlayerFilter;
  heroCard: PracticeCardFilter;
};

export type PracticeHistoryEntry = {
  player: KuhnPlayer;
  action: KuhnAction;
};

export type PracticeHandResult = {
  handNumber: number;
  heroPlayer: KuhnPlayer;
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard];
  history: PracticeHistoryEntry[];
  heroDelta: number;
  robotDelta: number;
  summary: string;
  winner: PracticeActor;
};

export type ActivePracticeHand = {
  handNumber: number;
  heroPlayer: KuhnPlayer;
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard];
  undealtCard: KuhnCard;
  history: PracticeHistoryEntry[];
  contributions: [number, number, number, number];
  folded: [boolean, boolean, boolean, boolean];
  nextPlayer: KuhnPlayer | null;
  availableHeroActions: KuhnAction[];
  log: string[];
  summary: string | null;
  utility: [number, number, number, number] | null;
  warningKeys: string[];
};

export type PracticeSession = {
  targetHands: number;
  handsCompleted: number;
  sequenceHandsDealt: number;
  heroUtility: number;
  robotUtility: number;
  heroWins: number;
  robotWins: number;
  seed: number;
  filters: PracticeFilters;
  rngState: number;
  status: PracticeStatus;
  activeHand: ActivePracticeHand;
  recentResults: PracticeHandResult[];
  warnings: string[];
};

export type StrategyLookup = {
  infoSets: Map<string, StrategyInfoSetReport>;
};

export type PracticeStrategyHint = {
  key: string;
  card: KuhnCard;
  history: string;
  isFallback: boolean;
  actions: Array<{
    action: KuhnAction;
    percentage: number;
  }>;
};

export type PracticeStateSnapshot = {
  history_key: string;
  legal_actions: KuhnAction[];
  next_player: KuhnPlayer | null;
  utility: [number, number, number, number] | null;
};

export type PracticeStateInspector = (request: {
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard];
  history: KuhnAction[];
}) => PracticeStateSnapshot;

type RandomStep = {
  value: number;
  state: number;
};

type StrategyMix = {
  key: string;
  legal: KuhnAction[];
  weightedActions: Array<{
    action: KuhnAction;
    probability: number;
  }>;
  totalProbability: number;
};

type SampledRobotAction = {
  action: KuhnAction;
  state: number;
  warningKey: string | null;
  warning: string | null;
};

const DECK: KuhnCard[] = ["T", "J", "Q", "K", "A"];
const MAX_RECENT_RESULTS = 12;

export function createStrategyLookup(strategy: StrategyReport): StrategyLookup {
  return {
    infoSets: new Map(strategy.info_sets.map((infoSet) => [infoSet.key, infoSet])),
  };
}

export function createPracticeSessionCore(
  inspectState: PracticeStateInspector,
  strategyLookup: StrategyLookup,
  options: {
    seed: number;
    targetHands: number;
    filters?: Partial<PracticeFilters>;
  },
): PracticeSession {
  const seed = normalizeSeed(options.seed);
  const targetHands = clampTargetHands(options.targetHands);
  const filters = normalizePracticeFilters(options.filters);

  return dealNextHandCore(
    inspectState,
    {
      targetHands,
      handsCompleted: 0,
      sequenceHandsDealt: 0,
      heroUtility: 0,
      robotUtility: 0,
      heroWins: 0,
      robotWins: 0,
      seed,
      filters,
      rngState: seed,
      status: "hero-turn",
      activeHand: emptyHand(1),
      recentResults: [],
      warnings: [],
    },
    strategyLookup,
  );
}

export function dealNextHandCore(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
  strategyLookup: StrategyLookup,
): PracticeSession {
  if (session.handsCompleted >= session.targetHands) {
    return {
      ...session,
      status: "complete",
    };
  }

  let nextRngState = session.rngState;
  let sequenceHandsDealt = session.sequenceHandsDealt;

  while (true) {
    const sequenceHandNumber = sequenceHandsDealt + 1;
    const heroPlayer = ((sequenceHandNumber - 1) % 4) as KuhnPlayer;
    const dealt = dealOrderedCards(nextRngState);
    const heroCard = dealt.cards[heroPlayer];

    nextRngState = dealt.state;
    sequenceHandsDealt = sequenceHandNumber;

    if (!matchesPracticeFilters(session.filters, heroPlayer, heroCard)) {
      continue;
    }

    const handNumber = session.handsCompleted + 1;
    const activeHand: ActivePracticeHand = {
      handNumber,
      heroPlayer,
      cards: dealt.cards,
      undealtCard: dealt.undealt,
      history: [],
      contributions: [1, 1, 1, 1],
      folded: [false, false, false, false],
      nextPlayer: 0,
      availableHeroActions: [],
      log: [
        `Hand ${handNumber} begins.`,
        `You are Player ${heroPlayer} with ${heroCard}.`,
        "All four players ante 1 chip.",
      ],
      summary: null,
      utility: null,
      warningKeys: [],
    };

    return advanceRobotTurns(
      inspectState,
      {
        ...session,
        sequenceHandsDealt,
        rngState: nextRngState,
        status: "hero-turn",
        activeHand,
      },
      strategyLookup,
    );
  }
}

export function applyHeroActionCore(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
  strategyLookup: StrategyLookup,
  action: KuhnAction,
): PracticeSession {
  if (session.status === "complete" || session.activeHand.nextPlayer === null) {
    return session;
  }

  if (session.activeHand.nextPlayer !== session.activeHand.heroPlayer) {
    return session;
  }

  if (!session.activeHand.availableHeroActions.includes(action)) {
    return session;
  }

  const nextSession = applyAction(inspectState, session, session.activeHand.heroPlayer, action);
  return advanceRobotTurns(inspectState, nextSession, strategyLookup);
}

export function canDealNextHand(session: PracticeSession): boolean {
  return session.status === "settled" && session.handsCompleted < session.targetHands;
}

export function heroSeat(): PracticeSeat {
  return 3;
}

export function practiceSeats(): PracticeSeat[] {
  return [1, 2, 3, 4];
}

export function playerToSeat(player: KuhnPlayer, heroPlayer: KuhnPlayer): PracticeSeat {
  const offset = (player - heroPlayer + 4) % 4;

  if (offset === 0) {
    return 3;
  }

  if (offset === 1) {
    return 4;
  }

  if (offset === 2) {
    return 1;
  }

  return 2;
}

export function seatToPlayer(seat: PracticeSeat, heroPlayer: KuhnPlayer): KuhnPlayer {
  if (seat === heroSeat()) {
    return heroPlayer;
  }

  if (seat === 4) {
    return ((heroPlayer + 1) % 4) as KuhnPlayer;
  }

  if (seat === 1) {
    return ((heroPlayer + 2) % 4) as KuhnPlayer;
  }

  return ((heroPlayer + 3) % 4) as KuhnPlayer;
}

export function practiceSeatLabel(seat: PracticeSeat): string {
  if (seat === 3) {
    return "You";
  }

  if (seat === 1) {
    return "Robot A";
  }

  return seat === 2 ? "Robot B" : "Robot C";
}

export function describeHistory(history: PracticeHistoryEntry[]): string {
  if (history.length === 0) {
    return "Opening action";
  }

  return history.map((entry) => `P${entry.player} ${entry.action}`).join(" -> ");
}

export function formatDelta(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  return normalized > 0 ? `+${normalized}` : String(normalized);
}

export function averageUtility(total: number, handsCompleted: number): string {
  if (handsCompleted === 0) {
    return "0.00";
  }

  return (total / handsCompleted).toFixed(2);
}

export function getHeroStrategyHintCore(
  inspectState: PracticeStateInspector,
  hand: ActivePracticeHand | null,
  strategyLookup: StrategyLookup | null,
): PracticeStrategyHint | null {
  if (!hand || !strategyLookup || hand.utility !== null || hand.nextPlayer !== hand.heroPlayer) {
    return null;
  }

  const mix = lookupStrategyMix(inspectState, strategyLookup, hand.cards, hand.history, hand.heroPlayer);
  if (mix.legal.length === 0) {
    return null;
  }

  const isFallback = mix.totalProbability <= 0;
  const denominator = isFallback ? mix.legal.length : mix.totalProbability;
  const actions = mix.weightedActions.map(({ action, probability }) => ({
    action,
    percentage: ((isFallback ? 1 : Math.max(0, probability)) / denominator) * 100,
  }));

  return {
    key: mix.key,
    card: hand.cards[hand.heroPlayer],
    history: describeHistory(hand.history),
    isFallback,
    actions,
  };
}

function normalizeSeed(seed: number): number {
  const normalized = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 7;
  return normalized === 0 ? 7 : normalized;
}

function normalizePracticeFilters(filters?: Partial<PracticeFilters>): PracticeFilters {
  return {
    heroPlayer:
      filters?.heroPlayer === 0 ||
      filters?.heroPlayer === 1 ||
      filters?.heroPlayer === 2 ||
      filters?.heroPlayer === 3
        ? filters.heroPlayer
        : "any",
    heroCard:
      filters?.heroCard === "T" ||
      filters?.heroCard === "J" ||
      filters?.heroCard === "Q" ||
      filters?.heroCard === "K" ||
      filters?.heroCard === "A"
        ? filters.heroCard
        : "any",
  };
}

function clampTargetHands(targetHands: number): number {
  if (!Number.isFinite(targetHands)) {
    return 100;
  }

  return Math.max(1, Math.min(1000, Math.trunc(targetHands)));
}

function emptyHand(handNumber: number): ActivePracticeHand {
  return {
    handNumber,
    heroPlayer: 0,
    cards: ["T", "J", "Q", "K"],
    undealtCard: "A",
    history: [],
    contributions: [1, 1, 1, 1],
    folded: [false, false, false, false],
    nextPlayer: null,
    availableHeroActions: [],
    log: [],
    summary: null,
    utility: null,
    warningKeys: [],
  };
}

function nextRandom(state: number): RandomStep {
  const nextState = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return {
    value: nextState / 2 ** 32,
    state: nextState,
  };
}

function sampleIndex(state: number, length: number): { index: number; state: number } {
  const randomStep = nextRandom(state);
  return {
    index: Math.min(length - 1, Math.floor(randomStep.value * length)),
    state: randomStep.state,
  };
}

function dealOrderedCards(state: number): {
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard];
  undealt: KuhnCard;
  state: number;
} {
  const deck = [...DECK];
  const first = sampleIndex(state, deck.length);
  const playerZeroCard = deck.splice(first.index, 1)[0];
  const second = sampleIndex(first.state, deck.length);
  const playerOneCard = deck.splice(second.index, 1)[0];
  const third = sampleIndex(second.state, deck.length);
  const playerTwoCard = deck.splice(third.index, 1)[0];
  const fourth = sampleIndex(third.state, deck.length);
  const playerThreeCard = deck.splice(fourth.index, 1)[0];

  return {
    cards: [playerZeroCard, playerOneCard, playerTwoCard, playerThreeCard],
    undealt: deck[0],
    state: fourth.state,
  };
}

function matchesPracticeFilters(
  filters: PracticeFilters,
  heroPlayer: KuhnPlayer,
  heroCard: KuhnCard,
): boolean {
  if (filters.heroPlayer !== "any" && filters.heroPlayer !== heroPlayer) {
    return false;
  }

  if (filters.heroCard !== "any" && filters.heroCard !== heroCard) {
    return false;
  }

  return true;
}

function advanceRobotTurns(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
  strategyLookup: StrategyLookup,
): PracticeSession {
  let nextSession = updateHeroActions(inspectState, session);

  while (nextSession.activeHand.nextPlayer !== null) {
    if (nextSession.activeHand.nextPlayer === nextSession.activeHand.heroPlayer) {
      return updateHeroActions(inspectState, {
        ...nextSession,
        status: "hero-turn",
      });
    }

    const robotPlayer = nextSession.activeHand.nextPlayer;
    const sampled = sampleRobotAction(inspectState, nextSession, strategyLookup, robotPlayer);
    nextSession = applyAction(
      inspectState,
      nextSession,
      robotPlayer,
      sampled.action,
      sampled.warningKey,
    );
    nextSession = {
      ...nextSession,
      rngState: sampled.state,
      warnings:
        sampled.warning && !nextSession.warnings.includes(sampled.warning)
          ? [...nextSession.warnings, sampled.warning]
          : nextSession.warnings,
    };
  }

  return finalizeHand(nextSession);
}

function updateHeroActions(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
): PracticeSession {
  const snapshot = inspectState({
    cards: session.activeHand.cards,
    history: session.activeHand.history.map((entry) => entry.action),
  });
  const availableHeroActions =
    snapshot.next_player === session.activeHand.heroPlayer ? snapshot.legal_actions : [];

  return {
    ...session,
    activeHand: {
      ...session.activeHand,
      availableHeroActions,
    },
  };
}

function applyAction(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
  player: KuhnPlayer,
  action: KuhnAction,
  warningKey?: string | null,
): PracticeSession {
  const nextHistory = [...session.activeHand.history, { player, action }];
  const snapshot = inspectState({
    cards: session.activeHand.cards,
    history: nextHistory.map((entry) => entry.action),
  });
  const nextContributions = [...session.activeHand.contributions] as [
    number,
    number,
    number,
    number,
  ];
  const nextFolded = [...session.activeHand.folded] as [
    boolean,
    boolean,
    boolean,
    boolean,
  ];

  if (action === "bet" || action === "call") {
    nextContributions[player] += 1;
  }

  if (action === "fold") {
    nextFolded[player] = true;
  }

  const actor = player === session.activeHand.heroPlayer ? "You" : `Player ${player}`;
  const nextLog = [...session.activeHand.log, `${actor} ${action}.`];

  return {
    ...session,
    activeHand: {
      ...session.activeHand,
      history: nextHistory,
      contributions: nextContributions,
      folded: nextFolded,
      nextPlayer: snapshot.next_player,
      utility: snapshot.utility,
      log: warningKey ? [...nextLog, `Strategy fallback at ${warningKey}.`] : nextLog,
      warningKeys:
        warningKey && !session.activeHand.warningKeys.includes(warningKey)
          ? [...session.activeHand.warningKeys, warningKey]
          : session.activeHand.warningKeys,
      availableHeroActions: [],
    },
  };
}

function finalizeHand(session: PracticeSession): PracticeSession {
  const { activeHand } = session;
  if (!activeHand.utility) {
    return {
      ...session,
      status: "settled",
    };
  }

  const heroDelta = activeHand.utility[activeHand.heroPlayer];
  const robotDelta = activeHand.utility.reduce((sum, value, player) => {
    return player === activeHand.heroPlayer ? sum : sum + value;
  }, 0);
  const winner: PracticeActor = heroDelta > 0 ? "hero" : "robot";
  const summary = summarizeHand(activeHand, heroDelta);

  return {
    ...session,
    handsCompleted: session.handsCompleted + 1,
    heroUtility: session.heroUtility + heroDelta,
    robotUtility: session.robotUtility + robotDelta,
    heroWins: session.heroWins + (heroDelta > 0 ? 1 : 0),
    robotWins: session.robotWins + (heroDelta < 0 ? 1 : 0),
    status: session.handsCompleted + 1 >= session.targetHands ? "complete" : "settled",
    activeHand: {
      ...activeHand,
      summary,
      log: [...activeHand.log, summary],
      availableHeroActions: [],
    },
    recentResults: [
      {
        handNumber: activeHand.handNumber,
        heroPlayer: activeHand.heroPlayer,
        cards: activeHand.cards,
        history: activeHand.history,
        heroDelta,
        robotDelta,
        summary,
        winner,
      },
      ...session.recentResults,
    ].slice(0, MAX_RECENT_RESULTS),
  };
}

function sampleRobotAction(
  inspectState: PracticeStateInspector,
  session: PracticeSession,
  strategyLookup: StrategyLookup,
  player: KuhnPlayer,
): SampledRobotAction {
  const mix = lookupStrategyMix(
    inspectState,
    strategyLookup,
    session.activeHand.cards,
    session.activeHand.history,
    player,
  );

  const warningKey = mix.totalProbability <= 0 ? mix.key : null;
  const warning = warningKey
    ? `Missing or empty strategy mix for ${warningKey}. Practice mode used a uniform fallback.`
    : null;
  const randomStep = nextRandom(session.rngState);

  if (mix.totalProbability <= 0) {
    const fallbackIndex = Math.min(
      mix.legal.length - 1,
      Math.floor(randomStep.value * mix.legal.length),
    );
    return {
      action: mix.legal[fallbackIndex],
      state: randomStep.state,
      warningKey,
      warning,
    };
  }

  let cursor = randomStep.value * mix.totalProbability;
  for (const weightedAction of mix.weightedActions) {
    cursor -= Math.max(0, weightedAction.probability);
    if (cursor <= 0) {
      return {
        action: weightedAction.action,
        state: randomStep.state,
        warningKey,
        warning,
      };
    }
  }

  return {
    action: mix.weightedActions[mix.weightedActions.length - 1].action,
    state: randomStep.state,
    warningKey,
    warning,
  };
}

function lookupStrategyMix(
  inspectState: PracticeStateInspector,
  strategyLookup: StrategyLookup,
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard],
  history: PracticeHistoryEntry[],
  player: KuhnPlayer,
): StrategyMix {
  const snapshot = inspectState({
    cards,
    history: history.map((entry) => entry.action),
  });
  const key = `player=${player}|card=${cards[player]}|history=${snapshot.history_key}`;
  const legal = snapshot.legal_actions;
  const infoSet = strategyLookup.infoSets.get(key);
  const weightedActions = legal.map((action) => ({
    action,
    probability:
      infoSet?.actions.find((candidate) => candidate.name === action)?.average_probability ?? 0,
  }));
  const totalProbability = weightedActions.reduce(
    (sum, weightedAction) => sum + Math.max(0, weightedAction.probability),
    0,
  );

  return {
    key,
    legal,
    weightedActions,
    totalProbability,
  };
}

function formatChipCount(value: number): string {
  return `${value} ${value === 1 ? "chip" : "chips"}`;
}

function summarizeHand(activeHand: ActivePracticeHand, heroDelta: number): string {
  const survivors = [0, 1, 2, 3].filter((player) => !activeHand.folded[player]) as KuhnPlayer[];
  const winner = winnerPlayer(activeHand.utility);
  const amount = formatChipCount(Math.abs(heroDelta));

  if (survivors.length === 1) {
    return winner === activeHand.heroPlayer
      ? `Everyone folded. You win ${amount}.`
      : `Everyone folded to Player ${winner}. You lose ${amount}.`;
  }

  const winnerLabel = `Player ${winner} (${activeHand.cards[winner]})`;
  const loserLabels = formatPlayerLabels(
    survivors
      .filter((player) => player !== winner)
      .map((player) => `Player ${player} (${activeHand.cards[player]})`),
  );

  return winner === activeHand.heroPlayer
    ? `Showdown ${winnerLabel} beats ${loserLabels}. You win ${amount}.`
    : `Showdown ${winnerLabel} beats ${loserLabels}. You lose ${amount}.`;
}

function formatPlayerLabels(labels: string[]): string {
  if (labels.length <= 1) {
    return labels[0] ?? "";
  }

  if (labels.length === 2) {
    return `${labels[0]} and ${labels[1]}`;
  }

  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

function winnerPlayer(utility: [number, number, number, number] | null): KuhnPlayer {
  const values = utility ?? [0, 0, 0, 0];
  let winner: KuhnPlayer = 0;

  for (const player of [1, 2, 3] as const) {
    if (values[player] > values[winner]) {
      winner = player;
    }
  }

  return winner;
}
