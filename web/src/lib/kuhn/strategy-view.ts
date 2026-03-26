import type {
  ParsedInfoSetKey,
  StrategyDecisionGroup,
  StrategyReport,
} from "@/lib/strategy-types";
import { findInfoSet } from "@/lib/strategy-utils";
import type {
  StrategyDecisionTableRow,
  StrategyHistoryTreeNode,
  StrategyViewAdapter,
} from "@/lib/strategy-view-types";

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

const AGGRESSIVE_HISTORY_LABELS = ["c", "k", "b", "f"];

const HISTORY_STRENGTH = Object.fromEntries(
  AGGRESSIVE_HISTORY_LABELS.map((label, index) => [label, index]),
) as Record<string, number>;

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

function otherPlayer(player: number | null): number | null {
  if (player === 0) {
    return 1;
  }

  if (player === 1) {
    return 0;
  }

  return null;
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

function sortCards(cards: string[]): string[] {
  return [...cards].sort((left, right) => {
    const leftIndex = CARD_ORDER.indexOf(left);
    const rightIndex = CARD_ORDER.indexOf(right);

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
  });
}

function historyLengthRank(history: string): number {
  if (history === "root" || history.trim() === "") {
    return 0;
  }

  return history.length;
}

function historyTokenOrder(left: string, right: string): number {
  const maxLength = Math.max(left.length, right.length);

  for (let i = 0; i < maxLength; i += 1) {
    const leftToken = left[i] ?? "";
    const rightToken = right[i] ?? "";

    if (leftToken === rightToken) {
      continue;
    }

    const leftStrength = HISTORY_STRENGTH[leftToken] ?? 999;
    const rightStrength = HISTORY_STRENGTH[rightToken] ?? 999;

    if (leftStrength !== rightStrength) {
      return leftStrength - rightStrength;
    }
  }

  return 0;
}

function lastHistoryToken(history: string | null): string | null {
  if (!history || history === "root") {
    return null;
  }

  return history.slice(-1);
}

function parentHistory(history: string | null): string | null {
  if (!history || history === "root") {
    return null;
  }

  if (history.length === 1) {
    return "root";
  }

  return history.slice(0, -1);
}

function describeHistoryStepForPlayer(token: string | null, actor: number | null): string {
  if (!token) {
    return "Root";
  }

  return `${formatActorLabel(actor)}: ${historyActionLabel(token)}`;
}

function describePlayer(player: number | null, players: string[]): string {
  if (player === null) {
    return "Unknown player";
  }

  return players[player] ?? `player_${player}`;
}

function describeHistory(history: string | null): string {
  if (!history || history === "root") {
    return "Opening action";
  }

  return history
    .split("")
    .map((token, index) => `${formatActorLabel(index % 2)}: ${historyActionLabel(token)}`)
    .join(" -> ");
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
        const leftParsed = parseInfoSetKey(left);
        const rightParsed = parseInfoSetKey(right);

        const leftCard = leftParsed.card ?? "";
        const rightCard = rightParsed.card ?? "";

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

      const leftHistory = left.history ?? "root";
      const rightHistory = right.history ?? "root";

      const historyLength = historyLengthRank(leftHistory) - historyLengthRank(rightHistory);
      if (historyLength !== 0) {
        return historyLength;
      }

      return historyTokenOrder(leftHistory, rightHistory);
    });
}

function buildDecisionTree(strategy: StrategyReport | null): StrategyHistoryTreeNode[] {
  const groups = buildDecisionGroups(strategy);
  const nodeByHistory = new Map<string, StrategyHistoryTreeNode>();
  const roots: StrategyHistoryTreeNode[] = [];

  for (const group of groups) {
    const history = group.history ?? group.id;
    const lastActionPlayer =
      lastHistoryToken(group.history) === null ? null : otherPlayer(group.player);
    nodeByHistory.set(history, {
      ...group,
      branchLabel: describeHistoryStepForPlayer(
        lastHistoryToken(group.history),
        lastActionPlayer,
      ),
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

export const kuhnTwoPlayerStrategyViewAdapter: StrategyViewAdapter = {
  buildDecisionGroups,
  buildDecisionTree,
  buildDecisionTableRows,
  describeHistory,
};
