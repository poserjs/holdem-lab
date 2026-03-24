import type {
  ParsedInfoSetKey,
  StrategyDecisionGroup,
  StrategyInfoSetReport,
  StrategyReport,
} from "@/lib/strategy-types";

export type StrategyHistoryTreeNode = StrategyDecisionGroup & {
  branchLabel: string;
  pathLabel: string;
  children: StrategyHistoryTreeNode[];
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

export function parseInfoSetKey(key: string): ParsedInfoSetKey {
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

export function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatUtility(value: number): string {
  return value >= 0 ? `+${value.toFixed(4)}` : value.toFixed(4);
}

export function dominantAction(infoSet: StrategyInfoSetReport): string {
  const dominant = [...infoSet.actions].sort(
    (left, right) => right.average_probability - left.average_probability,
  )[0];

  return dominant ? dominant.name : "n/a";
}

export function describeHistory(history: string | null): string {
  if (!history || history === "root") {
    return "Opening action";
  }

  return history
    .split("")
    .map((token, index) => `${formatActorLabel(index % 2)}: ${historyActionLabel(token)}`)
    .join(" -> ");
}

export function describePlayer(player: number | null, players: string[]): string {
  if (player === null) {
    return "Unknown player";
  }

  return players[player] ?? `player_${player}`;
}

export function sortCards(cards: string[]): string[] {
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

export function collectCards(strategy: StrategyReport | null): string[] {
  if (!strategy) {
    return [];
  }

  const cards = new Set<string>();
  for (const infoSet of strategy.info_sets) {
    const parsed = parseInfoSetKey(infoSet.key);
    if (parsed.card) {
      cards.add(parsed.card);
    }
  }

  return sortCards([...cards]);
}

export function buildDecisionGroups(strategy: StrategyReport | null): StrategyDecisionGroup[] {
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

export function buildDecisionTree(
  strategy: StrategyReport | null,
): StrategyHistoryTreeNode[] {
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

const ACTION_AGGRESSION = {
  check: 0,
  call: 1,
  bet: 2,
  fold: 3,
};

export function sortActionsLeastToMostAggressive<
  T extends { name: string },
>(actions: T[]): T[] {
  return [...actions].sort(
    (left, right) =>
      (ACTION_AGGRESSION[left.name as keyof typeof ACTION_AGGRESSION] ?? 99) -
      (ACTION_AGGRESSION[right.name as keyof typeof ACTION_AGGRESSION] ?? 99),
  );
}

export function findInfoSet(
  strategy: StrategyReport | null,
  key: string | null,
): StrategyInfoSetReport | null {
  if (!strategy || !key) {
    return null;
  }

  return strategy.info_sets.find((infoSet) => infoSet.key === key) ?? null;
}

export function setActionProbability(
  strategy: StrategyReport,
  infoSetKey: string,
  actionIndex: number,
  nextProbability: number,
): StrategyReport {
  const clamped = Math.max(0, Math.min(1, nextProbability));

  return {
    ...strategy,
    info_sets: strategy.info_sets.map((infoSet) => {
      if (infoSet.key !== infoSetKey) {
        return infoSet;
      }

      if (infoSet.actions.length <= 1) {
        return {
          ...infoSet,
          actions: infoSet.actions.map((action) => ({
            ...action,
            average_probability: 1,
          })),
        };
      }

      const current = infoSet.actions.map((action) => action.average_probability);
      const remaining = 1 - clamped;
      const otherTotal = current.reduce((sum, probability, index) => {
        return index === actionIndex ? sum : sum + probability;
      }, 0);
      const fallback = remaining / (infoSet.actions.length - 1);

      return {
        ...infoSet,
        actions: infoSet.actions.map((action, index) => {
          if (index === actionIndex) {
            return {
              ...action,
              average_probability: clamped,
            };
          }

          const scaled =
            otherTotal > 0 ? (current[index] / otherTotal) * remaining : fallback;
          return {
            ...action,
            average_probability: scaled,
          };
        }),
      };
    }),
  };
}

type NamedActionProbability = {
  name: string;
  probability: number;
};

export function setActionProbabilities(
  strategy: StrategyReport,
  infoSetKey: string,
  actionProbabilities: NamedActionProbability[],
): StrategyReport {
  if (actionProbabilities.length === 0) {
    return strategy;
  }

  const sanitized = actionProbabilities.map((entry) => ({
    name: entry.name,
    probability: Math.max(0, Math.min(1, entry.probability)),
  }));

  const total = sanitized.reduce((sum, entry) => sum + entry.probability, 0);
  const nextByName =
    total > 0
      ? new Map(sanitized.map((entry) => [entry.name, entry.probability / total]))
      : new Map(sanitized.map((entry) => [entry.name, 0]));

  return {
    ...strategy,
    info_sets: strategy.info_sets.map((infoSet) => {
      if (infoSet.key !== infoSetKey) {
        return infoSet;
      }

      if (infoSet.actions.length <= 1) {
        return {
          ...infoSet,
          actions: infoSet.actions.map((action) => ({
            ...action,
            average_probability: 1,
          })),
        };
      }

      const fallback = 1 / infoSet.actions.length;
      const replacementTotal = infoSet.actions.reduce((sum, action) => {
        const next = nextByName.get(action.name);
        return next === undefined ? sum : sum + next;
      }, 0);
      const normalizedByTotal = fallback;
      const denominator = replacementTotal > 0 ? replacementTotal : 0;

      return {
        ...infoSet,
        actions: infoSet.actions.map((action) => {
          const next = nextByName.get(action.name);
          const value =
            next === undefined ? (total > 0 ? 0 : normalizedByTotal) : next;

          if (denominator > 0) {
            return {
              ...action,
              average_probability: value / denominator,
            };
          }

          return {
            ...action,
            average_probability: normalizedByTotal,
          };
        }),
      };
    }),
  };
}

export function setInfoSetLocked(
  strategy: StrategyReport,
  infoSetKey: string,
  locked: boolean,
): StrategyReport {
  return {
    ...strategy,
    info_sets: strategy.info_sets.map((infoSet) =>
      infoSet.key === infoSetKey ? { ...infoSet, locked } : infoSet,
    ),
  };
}

export function actionTone(action: string): string {
  if (action === "bet" || action === "call") {
    return "var(--tone-hot)";
  }

  if (action === "check") {
    return "var(--tone-cool)";
  }

  if (action === "fold") {
    return "var(--tone-muted)";
  }

  return "var(--tone-neutral)";
}
