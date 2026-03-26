export type GameId = "kuhn_2p" | "kuhn_3p";

export const CURRENT_STRATEGY_FORMAT_VERSION = 1;

export type GameDefinition = {
  id: GameId;
  label: string;
  defaultStrategyDirectory: string;
  trainedFileName: string;
  variantFileName: string;
  supportsPractice: boolean;
};

const GAME_DEFINITIONS: Record<GameId, GameDefinition> = {
  kuhn_2p: {
    id: "kuhn_2p",
    label: "Kuhn Poker (2 players)",
    defaultStrategyDirectory: "strategies",
    trainedFileName: "kuhn_2p_strategy_trained.json",
    variantFileName: "kuhn_2p_strategy_variant.json",
    supportsPractice: true,
  },
  kuhn_3p: {
    id: "kuhn_3p",
    label: "Kuhn Poker (3 players)",
    defaultStrategyDirectory: "strategies",
    trainedFileName: "kuhn_3p_strategy_trained.json",
    variantFileName: "kuhn_3p_strategy_variant.json",
    supportsPractice: true,
  },
};

export const DEFAULT_GAME_ID: GameId = "kuhn_2p";

export const GAME_OPTIONS = Object.values(GAME_DEFINITIONS);

export function isGameId(value: unknown): value is GameId {
  return value === "kuhn_2p" || value === "kuhn_poker" || value === "kuhn_3p";
}

export function normalizeGameId(value: unknown): GameId {
  if (value === "kuhn_2p" || value === "kuhn_poker") {
    return "kuhn_2p";
  }

  if (value === "kuhn_3p") {
    return "kuhn_3p";
  }

  throw new Error("Strategy report game must be a supported game identifier.");
}

export function gameDefinition(game: GameId): GameDefinition {
  return GAME_DEFINITIONS[game];
}

export function gameLabel(game: GameId): string {
  return gameDefinition(game).label;
}
