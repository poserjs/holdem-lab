import type {
  EngineCommandRequest,
  EngineCommandResponse,
} from "@/lib/engine-types";
import { normalizeStrategyReport } from "@/lib/strategy-types";
import {
  loadStrategy,
  optimizeStrategy,
  replayStrategy,
  trainStrategy,
} from "@/lib/server/strategy-store";

export async function executeEngineCommand(
  request: EngineCommandRequest,
): Promise<EngineCommandResponse> {
  switch (request.command) {
    case "train": {
      const path = await trainStrategy(request.path, request.iterations, request.game);
      const strategy = await loadStrategy(path);
      return { command: "train", path, strategy };
    }
    case "optimize": {
      const path = await optimizeStrategy(
        normalizeStrategyReport(request.strategy),
        request.path,
        request.iterations,
      );
      const strategy = await loadStrategy(path);
      return { command: "optimize", path, strategy };
    }
    case "replay": {
      const replay = await replayStrategy(
        normalizeStrategyReport(request.strategy),
        request.hands,
        request.seed,
      );
      return { command: "replay", replay };
    }
  }
}
