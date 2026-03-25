/// <reference lib="webworker" />

import {
  optimize_engine,
  replay_engine,
  train_engine,
} from "../lib/wasm/holdem_cfr_kuhn/holdem_cfr_kuhn";
import type {
  EngineCommandRequest,
  EngineCommandResponse,
  EngineWorkerRequestMessage,
  EngineWorkerResponseMessage,
} from "../lib/engine-types";
import type { ReplayReport, StrategyReport } from "../lib/strategy-types";

declare const self: DedicatedWorkerGlobalScope;

function executeRequest(request: EngineCommandRequest): EngineCommandResponse {
  switch (request.command) {
    case "train": {
      const strategy = train_engine({
        iterations: request.iterations,
      }) as StrategyReport;
      return {
        command: "train",
        path: request.path,
        strategy,
      };
    }
    case "optimize": {
      const strategy = optimize_engine({
        iterations: request.iterations,
        strategy: request.strategy,
      }) as StrategyReport;
      return {
        command: "optimize",
        path: request.path,
        strategy,
      };
    }
    case "replay": {
      const replay = replay_engine({
        hands: request.hands,
        seed: request.seed,
        strategy: request.strategy,
      }) as ReplayReport;
      return {
        command: "replay",
        replay,
      };
    }
  }
}

self.addEventListener("message", async (event: MessageEvent<EngineWorkerRequestMessage>) => {
  const { id, request } = event.data;

  try {
    const response = executeRequest(request);
    const payload: EngineWorkerResponseMessage = {
      id,
      ok: true,
      response,
    };
    self.postMessage(payload);
  } catch (error) {
    const payload: EngineWorkerResponseMessage = {
      id,
      ok: false,
      error: error instanceof Error ? error.message : "Browser WASM execution failed.",
    };
    self.postMessage(payload);
  }
});
