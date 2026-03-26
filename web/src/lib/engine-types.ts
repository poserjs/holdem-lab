import { normalizeGameId, type GameId } from "@/lib/game-config";
import {
  parseStrategyReport,
  type ReplayReport,
  type StrategyReport,
} from "@/lib/strategy-types";

export type EngineBackend = "server-native" | "browser-wasm";

export const DEFAULT_ENGINE_BACKEND: EngineBackend = "browser-wasm";

export const ENGINE_BACKEND_OPTIONS: {
  value: EngineBackend;
  label: string;
  description: string;
}[] = [
  {
    value: "browser-wasm",
    label: "Browser WASM",
    description:
      "Run the Rust engine in a Web Worker inside this browser tab. Default for zero-config web deployments.",
  },
  {
    value: "server-native",
    label: "Server Native",
    description:
      "Run the compiled Rust executable through the Next.js server after manual native engine setup.",
  },
];

export type TrainEngineRequest = {
  command: "train";
  game: GameId;
  iterations: number;
  path: string;
};

export type OptimizeEngineRequest = {
  command: "optimize";
  iterations: number;
  path: string;
  strategy: StrategyReport;
};

export type ReplayEngineRequest = {
  command: "replay";
  hands: number;
  seed: number;
  strategy: StrategyReport;
};

export type EngineCommandRequest =
  | TrainEngineRequest
  | OptimizeEngineRequest
  | ReplayEngineRequest;

export type TrainEngineResponse = {
  command: "train";
  path: string;
  strategy: StrategyReport;
};

export type OptimizeEngineResponse = {
  command: "optimize";
  path: string;
  strategy: StrategyReport;
};

export type ReplayEngineResponse = {
  command: "replay";
  replay: ReplayReport;
};

export type EngineCommandResponse =
  | TrainEngineResponse
  | OptimizeEngineResponse
  | ReplayEngineResponse;

export type EngineWorkerRequestMessage = {
  id: string;
  request: EngineCommandRequest;
};

export type EngineWorkerResponseMessage =
  | {
      id: string;
      ok: true;
      response: EngineCommandResponse;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

export function isEngineBackend(value: unknown): value is EngineBackend {
  return value === "server-native" || value === "browser-wasm";
}

export function engineBackendLabel(backend: EngineBackend): string {
  return (
    ENGINE_BACKEND_OPTIONS.find((option) => option.value === backend)?.label ?? backend
  );
}

function parsePositiveInteger(value: unknown, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${label} must be a positive integer.`);
  }
  return parsed;
}

function parseNonNegativeInteger(value: unknown, label: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return parsed;
}

function parsePath(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("A strategy path is required.");
  }
  return value;
}

function parseStrategy(value: unknown): StrategyReport {
  return parseStrategyReport(value);
}

function parseGame(value: unknown): GameId {
  return normalizeGameId(value);
}

export function parseEngineCommandRequest(body: unknown): EngineCommandRequest {
  if (!body || typeof body !== "object") {
    throw new Error("Request body must be an object.");
  }

  const candidate = body as {
    command?: unknown;
    game?: unknown;
    hands?: unknown;
    iterations?: unknown;
    path?: unknown;
    seed?: unknown;
    strategy?: unknown;
  };

  if (candidate.command === "train") {
    return {
      command: "train",
      game: parseGame(candidate.game),
      iterations: parsePositiveInteger(candidate.iterations, "Iterations"),
      path: parsePath(candidate.path),
    };
  }

  if (candidate.command === "optimize") {
    return {
      command: "optimize",
      iterations: parsePositiveInteger(candidate.iterations, "Iterations"),
      path: parsePath(candidate.path),
      strategy: parseStrategy(candidate.strategy),
    };
  }

  if (candidate.command === "replay") {
    return {
      command: "replay",
      hands: parsePositiveInteger(candidate.hands, "Hands"),
      seed: parseNonNegativeInteger(candidate.seed, "Seed"),
      strategy: parseStrategy(candidate.strategy),
    };
  }

  throw new Error("Unknown engine command.");
}
