import type {
  StrategyDecisionGroup,
  StrategyInfoSetReport,
  StrategyReport,
} from "@/lib/strategy-types";

export type StrategyDecisionTableRow = {
  card: string;
  infoSet: StrategyInfoSetReport | null;
};

export type StrategyHistoryTreeNode = StrategyDecisionGroup & {
  branchLabel: string;
  pathLabel: string;
  children: StrategyHistoryTreeNode[];
};

export type StrategyViewAdapter = {
  buildDecisionGroups: (strategy: StrategyReport | null) => StrategyDecisionGroup[];
  buildDecisionTree: (strategy: StrategyReport | null) => StrategyHistoryTreeNode[];
  buildDecisionTableRows: (
    strategy: StrategyReport,
    cards: string[],
    infoSetKeys: string[],
  ) => StrategyDecisionTableRow[];
  describeHistory: (history: string | null) => string;
};
