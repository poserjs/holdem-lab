import type { GameId } from "@/lib/game-config";
import { kuhnTwoPlayerStrategyViewAdapter } from "@/lib/kuhn/strategy-view";
import { kuhnThreePlayerStrategyViewAdapter } from "@/lib/kuhn_3p/strategy-view";
import { kuhnFourPlayerStrategyViewAdapter } from "@/lib/kuhn_4p/strategy-view";
import type { StrategyViewAdapter } from "@/lib/strategy-view-types";

export function getStrategyViewAdapter(game: GameId): StrategyViewAdapter {
  switch (game) {
    case "kuhn_2p":
      return kuhnTwoPlayerStrategyViewAdapter;
    case "kuhn_3p":
      return kuhnThreePlayerStrategyViewAdapter;
    case "kuhn_4p":
      return kuhnFourPlayerStrategyViewAdapter;
  }
}
