import type { GameId } from "@/lib/game-config";
import { kuhnTwoPlayerStrategyViewAdapter } from "@/lib/kuhn/strategy-view";
import type { StrategyViewAdapter } from "@/lib/strategy-view-types";

export function getStrategyViewAdapter(game: GameId): StrategyViewAdapter {
  switch (game) {
    case "kuhn_2p":
      return kuhnTwoPlayerStrategyViewAdapter;
  }
}
