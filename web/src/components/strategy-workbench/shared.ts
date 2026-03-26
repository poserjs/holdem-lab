import type { KeyboardEvent as ReactKeyboardEvent } from "react";

import type {
  StrategyActionReport,
} from "@/lib/strategy-types";
import type { StrategyHistoryTreeNode } from "@/lib/strategy-view-types";

const integerFormatter = new Intl.NumberFormat("en-US");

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

export function countTreeNodes(nodes: StrategyHistoryTreeNode[]): number {
  return nodes.reduce((count, node) => count + 1 + countTreeNodes(node.children), 0);
}
