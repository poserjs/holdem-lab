"use client";

import { inspect_kuhn_4p_state_engine } from "@/lib/wasm/holdem_cfr_kuhn/holdem_cfr_kuhn";
import type { KuhnAction, KuhnCard, KuhnPlayer } from "@/lib/kuhn_4p/types";

type InspectKuhn4pStateRequest = {
  cards: [KuhnCard, KuhnCard, KuhnCard, KuhnCard];
  history: KuhnAction[];
};

type InspectKuhn4pStateResponse = {
  history_key: string;
  legal_actions: KuhnAction[];
  next_player: KuhnPlayer | null;
  utility: [number, number, number, number] | null;
};

function isKuhnAction(value: unknown): value is KuhnAction {
  return value === "check" || value === "bet" || value === "call" || value === "fold";
}

function normalizeUtility(value: unknown): [number, number, number, number] | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (
    !Array.isArray(value) ||
    value.length !== 4 ||
    value.some((entry) => typeof entry !== "number" || !Number.isFinite(entry))
  ) {
    throw new Error("Shared Kuhn 4-player utility payload is invalid.");
  }

  return [value[0], value[1], value[2], value[3]];
}

export function inspectKuhn4pState(
  request: InspectKuhn4pStateRequest,
): InspectKuhn4pStateResponse {
  const response = inspect_kuhn_4p_state_engine(request) as {
    history_key?: unknown;
    legal_actions?: unknown;
    next_player?: unknown;
    utility?: unknown;
  };

  if (typeof response.history_key !== "string") {
    throw new Error("Shared Kuhn 4-player history key is invalid.");
  }

  if (
    !Array.isArray(response.legal_actions) ||
    response.legal_actions.some((action) => !isKuhnAction(action))
  ) {
    throw new Error("Shared Kuhn 4-player legal-action payload is invalid.");
  }

  if (
    response.next_player !== null &&
    response.next_player !== undefined &&
    response.next_player !== 0 &&
    response.next_player !== 1 &&
    response.next_player !== 2 &&
    response.next_player !== 3
  ) {
    throw new Error("Shared Kuhn 4-player next-player payload is invalid.");
  }

  return {
    history_key: response.history_key,
    legal_actions: response.legal_actions,
    next_player: (response.next_player ?? null) as KuhnPlayer | null,
    utility: normalizeUtility(response.utility),
  };
}
