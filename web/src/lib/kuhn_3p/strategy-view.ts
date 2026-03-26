import type {
  ParsedInfoSetKey,
  StrategyDecisionGroup,
  StrategyReport,
} from "@/lib/strategy-types";
import { findInfoSet, sortCards } from "@/lib/strategy-utils";
import type {
  StrategyDecisionTableRow,
  StrategyHistoryTreeNode,
  StrategyViewAdapter,
} from "@/lib/strategy-view-types";

type HistorySegment = {
  player: number | null;
  token: string;
};

const CARD_ORDER = [
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "T",
  "10",
  "J",
  "Q",
  "K",
  "A",
];

const HISTORY_ACTION_LABELS: Record<string, string> = {
  b: "bet",
  c: "check",
  f: "fold",
  k: "call",
};

function historyActionLabel(token: string): string {
  return HISTORY_ACTION_LABELS[token] ?? token;
}

function formatActorLabel(player: number | null): string {
  if (player === null) {
    return "player ?";
  }

  return `player ${player}`;
}

function parseInfoSetKey(key: string): ParsedInfoSetKey {
  const parts = new Map(
    key.split("|").map((part) => {
      const [name, ...rest] = part.split("=");
      return [name, rest.join("=")];
    }),
  );

  const playerValue = parts.get("player");
  const parsedPlayer =
    playerValue !== undefined && playerValue.trim() !== ""
      ? Number.parseInt(playerValue, 10)
      : Number.NaN;

  return {
    raw: key,
    player: Number.isFinite(parsedPlayer) ? parsedPlayer : null,
    card: parts.get("card") ?? null,
    history: parts.get("history") ?? null,
  };
}

function parseHistorySegments(history: string | null): HistorySegment[] {
  if (!history || history === "root") {
    return [];
  }

  return history.split("/").map((segment) => {
    const [playerPart = "", token = ""] = segment.split(":");
    const match = /^p(\d+)$/.exec(playerPart);
    return {
      player: match ? Number.parseInt(match[1], 10) : null,
      token,
    };
  });
}

function historyDepth(history: string | null): number {
  return parseHistorySegments(history).length;
}

function lastHistorySegment(history: string | null): HistorySegment | null {
  const segments = parseHistorySegments(history);
  return segments.at(-1) ?? null;
}

function parentHistory(history: string | null): string | null {
  const segments = parseHistorySegments(history);
  if (segments.length === 0) {
    return null;
  }

  if (segments.length === 1) {
    return "root";
  }

  return segments
    .slice(0, -1)
    .map((segment) => `p${segment.player ?? "?"}:${segment.token}`)
    .join("/");
}

function describeHistoryStep(segment: HistorySegment | null): string {
  if (!segment) {
    return "Root";
  }

  return `${formatActorLabel(segment.player)}: ${historyActionLabel(segment.token)}`;
}

function describeHistory(history: string | null): string {
  const segments = parseHistorySegments(history);
  if (segments.length === 0) {
    return "Opening action";
  }

  return segments
    .map((segment) => `${formatActorLabel(segment.player)}: ${historyActionLabel(segment.token)}`)
    .join(" -> ");
}

function describePlayer(player: number | null, players: string[]): string {
  if (player === null) {
    return "Unknown player";
  }

  return players[player] ?? `player_${player}`;
}

function buildDecisionGroups(strategy: StrategyReport | null): StrategyDecisionGroup[] {
  if (!strategy) {
    return [];
  }

  const groups = new Map<string, StrategyDecisionGroup>();

  for (const infoSet of strategy.info_sets) {
    const parsed = parseInfoSetKey(infoSet.key);
    const groupId =
      parsed.player === null || parsed.history === null
        ? `misc:${infoSet.key}`
        : `player:${parsed.player}|history:${parsed.history}`;
    const playerLabel = describePlayer(parsed.player, strategy.players);
    const historyLabel = describeHistory(parsed.history);

    if (!groups.has(groupId)) {
      groups.set(groupId, {
        id: groupId,
        label: `${playerLabel} / ${historyLabel}`,
        player: parsed.player,
        history: parsed.history,
        cards: [],
        infoSetKeys: [],
      });
    }

    const group = groups.get(groupId);
    if (!group) {
      continue;
    }

    if (parsed.card && !group.cards.includes(parsed.card)) {
      group.cards.push(parsed.card);
    }
    group.infoSetKeys.push(infoSet.key);
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      cards: sortCards(group.cards),
      infoSetKeys: [...group.infoSetKeys].sort((left, right) => {
        const leftCard = parseInfoSetKey(left).card ?? "";
        const rightCard = parseInfoSetKey(right).card ?? "";
        const leftIndex = CARD_ORDER.indexOf(leftCard);
        const rightIndex = CARD_ORDER.indexOf(rightCard);

        if (leftIndex >= 0 && rightIndex >= 0) {
          return rightIndex - leftIndex;
        }

        if (leftIndex >= 0) {
          return -1;
        }

        if (rightIndex >= 0) {
          return 1;
        }

        return left.localeCompare(right);
      }),
    }))
    .sort((left, right) => {
      const leftPlayer = left.player ?? Number.MAX_SAFE_INTEGER;
      const rightPlayer = right.player ?? Number.MAX_SAFE_INTEGER;

      if (leftPlayer !== rightPlayer) {
        return leftPlayer - rightPlayer;
      }

      const depthDelta = historyDepth(left.history) - historyDepth(right.history);
      if (depthDelta !== 0) {
        return depthDelta;
      }

      return (left.history ?? "root").localeCompare(right.history ?? "root");
    });
}

function buildDecisionTree(strategy: StrategyReport | null): StrategyHistoryTreeNode[] {
  const groups = buildDecisionGroups(strategy);
  const nodeByHistory = new Map<string, StrategyHistoryTreeNode>();
  const roots: StrategyHistoryTreeNode[] = [];

  for (const group of groups) {
    const history = group.history ?? group.id;
    nodeByHistory.set(history, {
      ...group,
      branchLabel: describeHistoryStep(lastHistorySegment(group.history)),
      pathLabel: describeHistory(group.history),
      children: [],
    });
  }

  for (const group of groups) {
    const history = group.history ?? group.id;
    const node = nodeByHistory.get(history);
    if (!node) {
      continue;
    }

    const parent = parentHistory(group.history);
    if (!parent) {
      roots.push(node);
      continue;
    }

    const parentNode = nodeByHistory.get(parent);
    if (parentNode) {
      parentNode.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function buildDecisionTableRows(
  strategy: StrategyReport,
  cards: string[],
  infoSetKeys: string[],
): StrategyDecisionTableRow[] {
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

export const kuhnThreePlayerStrategyViewAdapter: StrategyViewAdapter = {
  buildDecisionGroups,
  buildDecisionTree,
  buildDecisionTableRows,
  describeHistory,
};
