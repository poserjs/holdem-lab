/// <reference lib="webworker" />

import type {
  EngineCommandRequest,
  EngineCommandResponse,
  EngineWorkerRequestMessage,
  EngineWorkerResponseMessage,
} from "../lib/engine-types";
import type { ReplayReport, StrategyReport } from "../lib/strategy-types";

declare const self: DedicatedWorkerGlobalScope;

type WasmEngineModule = typeof import("../lib/wasm/holdem_cfr_kuhn/holdem_cfr_kuhn");

let wasmEngineModulePromise: Promise<WasmEngineModule> | null = null;

function loadWasmEngineModule(): Promise<WasmEngineModule> {
  wasmEngineModulePromise ??= import("../lib/wasm/holdem_cfr_kuhn/holdem_cfr_kuhn");
  return wasmEngineModulePromise;
}

async function executeRequest(
  request: EngineCommandRequest,
): Promise<EngineCommandResponse> {
  const wasmEngine = await loadWasmEngineModule();

  switch (request.command) {
    case "train": {
      const strategy = wasmEngine.train_engine({
        game: request.game,
        iterations: request.iterations,
      }) as StrategyReport;
      return {
        command: "train",
        path: request.path,
        strategy,
      };
    }
    case "optimize": {
      const strategy = wasmEngine.optimize_engine({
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
      const replay = wasmEngine.replay_engine({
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
    const response = await executeRequest(request);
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
