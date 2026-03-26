"use client";

import type { StrategyDecisionGroup, StrategyReport } from "@/lib/strategy-types";
import type {
  StrategyHistoryTreeNode,
  StrategyViewAdapter,
} from "@/lib/strategy-view-types";

import { DecisionTable } from "./decision-table";
import { type ActionProbabilityEntry } from "./shared";
import { SwitchToggle } from "./switch-toggle";

type DecisionTreePanelProps = {
  strategy: StrategyReport | null;
  strategyViewAdapter: StrategyViewAdapter;
  decisionTree: StrategyHistoryTreeNode[];
  visibleNodeCount: number;
  expandedNodeIds: Set<string>;
  selectedGroupId: string | null;
  selectedInfoSetKey: string | null;
  baselineStrategy: StrategyReport | null;
  loadedStrategyLabel: string;
  showCards: boolean;
  onToggleShowCards: (checked: boolean) => void;
  onToggleNode: (nodeId: string) => void;
  onSelectGroup: (group: StrategyDecisionGroup) => void;
  onSelectInfoSet: (group: StrategyDecisionGroup, infoSetKey: string) => void;
  onSetActionProbabilities: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  onSplitDrag: (dragging: boolean) => void;
  onToggleLock: (infoSetKey: string, locked: boolean) => void;
  onResetInfoSet: (infoSetKey: string) => void;
};

type DecisionTreeNodeProps = {
  node: StrategyHistoryTreeNode;
  strategy: StrategyReport;
  strategyViewAdapter: StrategyViewAdapter;
  depth: number;
  expandedNodeIds: Set<string>;
  selectedGroupId: string | null;
  selectedInfoSetKey: string | null;
  onToggleNode: (nodeId: string) => void;
  onSelectGroup: (group: StrategyDecisionGroup) => void;
  onSelectInfoSet: (group: StrategyDecisionGroup, infoSetKey: string) => void;
  onSetActionProbabilities: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  showCards: boolean;
  onSplitDrag: (dragging: boolean) => void;
  onToggleLock: (infoSetKey: string, locked: boolean) => void;
  onResetInfoSet: (infoSetKey: string) => void;
  baselineStrategy: StrategyReport | null;
  rootLabel: string;
};

function DecisionTreeNode({
  node,
  strategy,
  strategyViewAdapter,
  depth,
  expandedNodeIds,
  selectedGroupId,
  selectedInfoSetKey,
  onToggleNode,
  onSelectGroup,
  onSelectInfoSet,
  onSetActionProbabilities,
  showCards,
  onSplitDrag,
  onToggleLock,
  onResetInfoSet,
  baselineStrategy,
  rootLabel,
}: DecisionTreeNodeProps) {
  const active = selectedGroupId === node.id;
  const isExpanded = expandedNodeIds.has(node.id);
  const hasChildren = node.children.length > 0;
  const isRoot = node.history === "root";
  const tableRows = showCards
    ? strategyViewAdapter.buildDecisionTableRows(strategy, node.cards, node.infoSetKeys)
    : [];
  const showTable = showCards && tableRows.length > 0 && (hasChildren ? isExpanded : true);
  const showBody = showTable || (hasChildren && isExpanded);

  return (
    <div className="tree-node" style={{ paddingLeft: `${depth * 0.95}rem` }}>
      <div className={`tree-node-row ${active ? "tree-node-row-active" : ""}`}>
        <button
          className={`tree-toggle ${!hasChildren ? "tree-toggle-static" : ""}`}
          type="button"
          onClick={() => hasChildren && onToggleNode(node.id)}
        >
          {hasChildren ? (isExpanded ? "−" : "+") : "•"}
        </button>
        <button className="tree-node-trigger" type="button" onClick={() => onSelectGroup(node)}>
          <span>
            <span className="tree-node-title">{isRoot ? rootLabel : node.branchLabel}</span>
            <span className="tree-node-meta">
              {node.pathLabel} • {node.cards.length} cards
            </span>
          </span>
          {!isRoot ? (
            <span className="tree-node-history">{node.history ?? "unknown"}</span>
          ) : null}
        </button>
      </div>

      {showBody ? (
        <div className="tree-node-body">
          {showTable ? (
            <DecisionTable
              rows={tableRows}
              title={node.player === null ? "player ?" : `player ${node.player}`}
              selectedInfoSetKey={selectedInfoSetKey}
              onSelectInfoSet={(infoSetKey) => onSelectInfoSet(node, infoSetKey)}
              onSetActionProbabilities={onSetActionProbabilities}
              onSplitDrag={onSplitDrag}
              onToggleLock={onToggleLock}
              onResetInfoSet={onResetInfoSet}
              baselineStrategy={baselineStrategy}
              compact
            />
          ) : null}

          {node.children.map((child) => (
            <DecisionTreeNode
              key={child.id}
              node={child}
              strategy={strategy}
              strategyViewAdapter={strategyViewAdapter}
              depth={depth + 1}
              expandedNodeIds={expandedNodeIds}
              selectedGroupId={selectedGroupId}
              selectedInfoSetKey={selectedInfoSetKey}
              onToggleNode={onToggleNode}
              onSelectGroup={onSelectGroup}
              onSelectInfoSet={onSelectInfoSet}
              onSetActionProbabilities={onSetActionProbabilities}
              onSplitDrag={onSplitDrag}
              onToggleLock={onToggleLock}
              onResetInfoSet={onResetInfoSet}
              baselineStrategy={baselineStrategy}
              rootLabel={rootLabel}
              showCards={showCards}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DecisionTreePanel({
  strategy,
  strategyViewAdapter,
  decisionTree,
  visibleNodeCount,
  expandedNodeIds,
  selectedGroupId,
  selectedInfoSetKey,
  baselineStrategy,
  loadedStrategyLabel,
  showCards,
  onToggleShowCards,
  onToggleNode,
  onSelectGroup,
  onSelectInfoSet,
  onSetActionProbabilities,
  onSplitDrag,
  onToggleLock,
  onResetInfoSet,
}: DecisionTreePanelProps) {
  return (
    <aside className="panel explorer-panel">
      <div className="panel-heading">
        <div>
          <h2>Decision Tree</h2>
          <p>Navigate by history depth, then drill into specific card nodes.</p>
        </div>
        <div className="panel-heading-controls">
          <span className="pill">{visibleNodeCount} nodes</span>
          <label className="matrix-toggle">
            <span>Show decision tables</span>
            <SwitchToggle checked={showCards} onToggle={onToggleShowCards} />
          </label>
        </div>
      </div>

      <div className="tree-scroll">
        {strategy && decisionTree.length > 0 ? (
          decisionTree.map((node) => (
            <DecisionTreeNode
              key={node.id}
              node={node}
              strategy={strategy}
              strategyViewAdapter={strategyViewAdapter}
              depth={0}
              expandedNodeIds={expandedNodeIds}
              selectedGroupId={selectedGroupId}
              selectedInfoSetKey={selectedInfoSetKey}
              onToggleNode={onToggleNode}
              onSelectGroup={onSelectGroup}
              onSelectInfoSet={onSelectInfoSet}
              onSetActionProbabilities={onSetActionProbabilities}
              onSplitDrag={onSplitDrag}
              onToggleLock={onToggleLock}
              onResetInfoSet={onResetInfoSet}
              baselineStrategy={baselineStrategy}
              rootLabel={loadedStrategyLabel}
              showCards={showCards}
            />
          ))
        ) : (
          <div className="empty-panel">
            {strategy ? "No decision nodes available." : "Load a strategy file to explore the tree."}
          </div>
        )}
      </div>
    </aside>
  );
}
