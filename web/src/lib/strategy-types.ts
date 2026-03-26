import {
  CURRENT_STRATEGY_FORMAT_VERSION,
  normalizeGameId,
  type GameId,
} from "@/lib/game-config";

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
  format_version: number;
  game: GameId;
  players: string[];
  iterations: number;
  expected_utilities: number[];
  info_sets: StrategyInfoSetReport[];
};

export type ReplayReport = {
  game: GameId;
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
  game: GameId;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }

  return value;
}

function parseGameId(value: unknown, label: string): GameId {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }

  return normalizeGameId(value);
}

function parseInteger(
  value: unknown,
  label: string,
  { min = Number.MIN_SAFE_INTEGER }: { min?: number } = {},
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
    throw new Error(`${label} must be an integer greater than or equal to ${min}.`);
  }

  return value;
}

function parseNumber(value: unknown, label: string): number {
  if (!isFiniteNumber(value)) {
    throw new Error(`${label} must be a finite number.`);
  }

  return value;
}

function parseStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }

  return value.map((entry, index) => parseString(entry, `${label}[${index}]`));
}

function parseNumberArray(value: unknown, label: string): number[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }

  return value.map((entry, index) => parseNumber(entry, `${label}[${index}]`));
}

function parseStrategyActionReport(
  value: unknown,
  label: string,
): StrategyActionReport {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`);
  }

  return {
    name: parseString(value.name, `${label}.name`),
    average_probability: parseNumber(
      value.average_probability,
      `${label}.average_probability`,
    ),
    cumulative_regret: parseNumber(
      value.cumulative_regret,
      `${label}.cumulative_regret`,
    ),
  };
}

function parseStrategyInfoSetReport(
  value: unknown,
  label: string,
): StrategyInfoSetReport {
  if (!isRecord(value)) {
    throw new Error(`${label} must be an object.`);
  }

  if (!Array.isArray(value.actions) || value.actions.length === 0) {
    throw new Error(`${label}.actions must be a non-empty array.`);
  }

  if (value.locked !== undefined && typeof value.locked !== "boolean") {
    throw new Error(`${label}.locked must be a boolean when provided.`);
  }

  return {
    key: parseString(value.key, `${label}.key`),
    player: parseInteger(value.player, `${label}.player`, { min: 0 }),
    visits: parseInteger(value.visits, `${label}.visits`, { min: 0 }),
    locked: value.locked ?? false,
    actions: value.actions.map((action, index) =>
      parseStrategyActionReport(action, `${label}.actions[${index}]`),
    ),
  };
}

export function isStrategyReport(value: unknown): value is StrategyReport {
  try {
    parseStrategyReport(value);
    return true;
  } catch {
    return false;
  }
}

export function parseStrategyReport(value: unknown): StrategyReport {
  if (!isRecord(value)) {
    throw new Error("Strategy report must be an object.");
  }

  if (!Array.isArray(value.info_sets)) {
    throw new Error("Strategy report info_sets must be an array.");
  }

  return normalizeStrategyReport({
    format_version:
      value.format_version === undefined
        ? CURRENT_STRATEGY_FORMAT_VERSION
        : parseInteger(value.format_version, "Strategy report format_version", { min: 1 }),
    game: parseGameId(value.game, "Strategy report game"),
    players: parseStringArray(value.players, "Strategy report players"),
    iterations: parseInteger(value.iterations, "Strategy report iterations", { min: 0 }),
    expected_utilities: parseNumberArray(
      value.expected_utilities,
      "Strategy report expected_utilities",
    ),
    info_sets: value.info_sets.map((infoSet, index) =>
      parseStrategyInfoSetReport(infoSet, `Strategy report info_sets[${index}]`),
    ),
  });
}

export function normalizeStrategyReport(strategy: StrategyReport): StrategyReport {
  return {
    ...strategy,
    format_version: strategy.format_version || CURRENT_STRATEGY_FORMAT_VERSION,
    game: normalizeGameId(strategy.game),
    info_sets: strategy.info_sets.map((infoSet) => ({
      ...infoSet,
      locked: infoSet.locked ?? false,
    })),
  };
}
