export type StrategyActionReport = {
  name: string;
  average_probability: number;
  cumulative_regret: number;
};

export type StrategyInfoSetReport = {
  key: string;
  player: number;
  visits: number;
  locked: boolean;
  actions: StrategyActionReport[];
};

export type StrategyReport = {
  game: string;
  players: string[];
  iterations: number;
  expected_utilities: number[];
  info_sets: StrategyInfoSetReport[];
};

export type ReplayReport = {
  game: string;
  players: string[];
  hands: number;
  seed: number;
  saved_expected_utilities: number[];
  exact_expected_utilities: number[];
  simulated_total_utilities: number[];
  simulated_average_utilities: number[];
};

export type StrategyFileEntry = {
  path: string;
  name: string;
  game: string;
  iterations: number;
  infoSetCount: number;
  updatedAt: string;
};

export type ParsedInfoSetKey = {
  raw: string;
  player: number | null;
  card: string | null;
  history: string | null;
};

export type StrategyDecisionGroup = {
  id: string;
  label: string;
  player: number | null;
  history: string | null;
  cards: string[];
  infoSetKeys: string[];
};

export function isStrategyReport(value: unknown): value is StrategyReport {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StrategyReport>;
  return (
    typeof candidate.game === "string" &&
    Array.isArray(candidate.players) &&
    Array.isArray(candidate.expected_utilities) &&
    Array.isArray(candidate.info_sets)
  );
}

export function normalizeStrategyReport(strategy: StrategyReport): StrategyReport {
  return {
    ...strategy,
    info_sets: strategy.info_sets.map((infoSet) => ({
      ...infoSet,
      locked: infoSet.locked ?? false,
    })),
  };
}
