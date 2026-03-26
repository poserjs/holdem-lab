import type { KeyboardEvent as ReactKeyboardEvent } from "react";

import type {
  StrategyActionReport,
  StrategyInfoSetReport,
  StrategyReport,
} from "@/lib/strategy-types";
import { findInfoSet, parseInfoSetKey, sortCards } from "@/lib/strategy-utils";
import type { StrategyHistoryTreeNode } from "@/lib/strategy-utils";

const integerFormatter = new Intl.NumberFormat("en-US");

export type DecisionTableRow = {
  card: string;
  infoSet: StrategyInfoSetReport | null;
};

export type ActionProbabilityEntry = {
  name: string;
  probability: number;
};

export const EDGE_SNAP_EPSILON = 0.003;

export function strategyDisplayName(path: string | null): string {
  if (!path) {
    return "Strategy";
  }

  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/\.json$/i, "") || fileName;
}

export function formatRegret(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

export function formatUtility(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  return `${normalized >= 0 ? "+" : ""}${normalized.toFixed(4)}`;
}

export function formatInteger(value: number): string {
  return integerFormatter.format(value);
}

export function probabilityEquals(
  left: StrategyActionReport[],
  right: StrategyActionReport[],
): boolean {
  if (left.length !== right.length) {
    return false;
  }

  const byName = new Map(right.map((action) => [action.name, action.average_probability]));
  for (const action of left) {
    const original = byName.get(action.name);
    if (original === undefined) {
      return false;
    }

    if (Math.abs(action.average_probability - original) > 1e-9) {
      return false;
    }
  }

  return true;
}

export function isActivationKey(event: ReactKeyboardEvent<HTMLElement>): boolean {
  return event.key === "Enter" || event.key === " ";
}

export function buildDecisionTableRows(
  strategy: StrategyReport,
  cards: string[],
  infoSetKeys: string[],
): DecisionTableRow[] {
  const rows = cards.length
    ? cards
    : sortCards(
        infoSetKeys
          .map((infoSetKey) => parseInfoSetKey(infoSetKey).card)
          .filter((card): card is string => Boolean(card)),
      );

  return rows.map((card) => {
    const infoSetKey =
      infoSetKeys.find((candidate) => parseInfoSetKey(candidate).card === card) ?? null;

    return {
      card,
      infoSet: findInfoSet(strategy, infoSetKey),
    };
  });
}

export function countTreeNodes(nodes: StrategyHistoryTreeNode[]): number {
  return nodes.reduce((count, node) => count + 1 + countTreeNodes(node.children), 0);
}
