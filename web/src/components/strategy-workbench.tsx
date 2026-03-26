"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { Lock, LockOpen, RotateCcw } from "lucide-react";

import { StrategyFilesPanel } from "@/components/strategy-files-panel";
import { executeEngineCommand } from "@/lib/engine-client";
import { buildStrategyPathSuggestion } from "@/lib/strategy-directory";
import { engineBackendLabel, type EngineBackend } from "@/lib/engine-types";
import {
  listStrategies,
  loadStrategy as loadStrategyFile,
  saveStrategy as saveStrategyFile,
} from "@/lib/strategy-storage";
import type {
  ReplayReport,
  StrategyDecisionGroup,
  StrategyFileEntry,
  StrategyActionReport,
  StrategyInfoSetReport,
  StrategyReport,
} from "@/lib/strategy-types";
import {
  actionTone,
  buildDecisionGroups,
  buildDecisionTree,
  describeHistory,
  findInfoSet,
  formatPercent,
  parseInfoSetKey,
  setActionProbabilities,
  setInfoSetLocked,
  sortActionsLeastToMostAggressive,
  sortCards,
} from "@/lib/strategy-utils";
import type { StrategyHistoryTreeNode } from "@/lib/strategy-utils";
import { useLatestRequest } from "@/lib/use-latest-request";

type UnsavedChangesChoice = "save" | "discard" | "cancel";

type UnsavedChangesPrompt = {
  actionLabel: string;
  description: string;
};

const integerFormatter = new Intl.NumberFormat("en-US");

export type StrategyWorkbenchHandle = {
  confirmNavigateAway: (options: UnsavedChangesPrompt) => Promise<boolean>;
};

type StrategyWorkbenchProps = {
  engineBackend: EngineBackend;
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
};

function strategyDisplayName(path: string | null): string {
  if (!path) {
    return "Strategy";
  }

  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/\.json$/i, "") || fileName;
}

function formatRegret(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

function formatUtility(value: number): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  return `${normalized >= 0 ? "+" : ""}${normalized.toFixed(4)}`;
}

function formatInteger(value: number): string {
  return integerFormatter.format(value);
}

function probabilityEquals(left: StrategyActionReport[], right: StrategyActionReport[]): boolean {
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

function isActivationKey(event: ReactKeyboardEvent<HTMLElement>): boolean {
  return event.key === "Enter" || event.key === " ";
}

type DecisionTableRow = {
  card: string;
  infoSet: StrategyInfoSetReport | null;
};

type ActionProbabilityEntry = {
  name: string;
  probability: number;
};

const EDGE_SNAP_EPSILON = 0.003;

function buildDecisionTableRows(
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

function countTreeNodes(nodes: StrategyHistoryTreeNode[]): number {
  return nodes.reduce((count, node) => count + 1 + countTreeNodes(node.children), 0);
}

function MetricTile({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={`metric-tile ${accent ? "metric-tile-accent" : ""}`}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">{value}</span>
  </div>
  );
}

function SwitchToggle({
  checked,
  onToggle,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`matrix-switch ${checked ? "matrix-switch-on" : ""}`}
      onClick={() => onToggle(!checked)}
    >
      <span className="matrix-switch-track" aria-hidden />
      <span className="matrix-switch-thumb" aria-hidden />
    </button>
  );
}

function UnsavedChangesDialog({
  prompt,
  saveDisabled,
  busy,
  onChoose,
}: {
  prompt: UnsavedChangesPrompt;
  saveDisabled: boolean;
  busy: boolean;
  onChoose: (choice: UnsavedChangesChoice) => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-title"
        aria-describedby="unsaved-changes-copy"
      >
        <p className="eyebrow modal-eyebrow">Unsaved changes</p>
        <h2 id="unsaved-changes-title">Save before you {prompt.actionLabel}?</h2>
        <p id="unsaved-changes-copy" className="modal-copy">
          {prompt.description} Your in-memory edits have not been written to disk yet.
        </p>
        <div className="modal-actions">
          <button
            className="ghost-button modal-button"
            type="button"
            onClick={() => onChoose("cancel")}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="ghost-button modal-button modal-button-danger"
            type="button"
            onClick={() => onChoose("discard")}
            disabled={busy}
          >
            Discard Changes
          </button>
          <button
            className="primary-button modal-button"
            type="button"
            onClick={() => onChoose("save")}
            disabled={busy || saveDisabled}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

function DecisionTreeNode({
  node,
  strategy,
  depth,
  expandedNodeIds,
  selectedGroupId,
  selectedInfoSetKey,
  onToggleNode,
  onSelectGroup,
  onSelectInfoSet,
  showCards,
  onSetActionProbabilities,
  onSplitDrag,
  onToggleLock,
  onResetInfoSet,
  baselineStrategy,
  rootLabel,
}: {
  node: StrategyHistoryTreeNode;
  strategy: StrategyReport;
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
}) {
  const active = selectedGroupId === node.id;
  const isExpanded = expandedNodeIds.has(node.id);
  const hasChildren = node.children.length > 0;
  const isRoot = node.history === "root";
  const tableRows = showCards
    ? buildDecisionTableRows(strategy, node.cards, node.infoSetKeys)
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
        <button
          className="tree-node-trigger"
          type="button"
          onClick={() => onSelectGroup(node)}
        >
          <span>
            <span className="tree-node-title">
              {isRoot ? rootLabel : node.branchLabel}
            </span>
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

function DecisionTable({
  rows,
  selectedInfoSetKey,
  onSelectInfoSet,
  onSetActionProbabilities,
  onSplitDrag,
  onToggleLock,
  onResetInfoSet,
  baselineStrategy,
  title,
  showRegrets = false,
  compact = false,
}: {
  rows: DecisionTableRow[];
  selectedInfoSetKey: string | null;
  onSelectInfoSet: (infoSetKey: string) => void;
  onSetActionProbabilities?: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  onSplitDrag?: (dragging: boolean) => void;
  onToggleLock: (infoSetKey: string, locked: boolean) => void;
  onResetInfoSet: (infoSetKey: string) => void;
  baselineStrategy: StrategyReport | null;
  title?: string;
  showRegrets?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`decision-table-shell ${compact ? "decision-table-shell-compact" : ""}`}>
      {title ? <div className="decision-table-title">{title}</div> : null}
      <table className={`decision-table ${compact ? "decision-table-compact" : ""}`}>
        <thead>
          <tr>
            <th>Card</th>
            <th>Action mix</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ card, infoSet }) => {
            const selected = infoSet?.key === selectedInfoSetKey;
            const sortedActions = infoSet
              ? sortActionsLeastToMostAggressive(infoSet.actions)
              : [];
            const locked = infoSet?.locked ?? false;
            const originalInfoSet = infoSet && baselineStrategy
              ? findInfoSet(baselineStrategy, infoSet.key)
              : null;
            const canReset =
              infoSet && originalInfoSet
                ? !probabilityEquals(infoSet.actions, originalInfoSet.actions)
                : false;

            return (
              <tr
                key={card}
                className={`${selected ? "decision-row-selected" : ""} ${locked ? "decision-row-locked" : ""}`}
              >
                <th scope="row" className="decision-card-cell">
                  <span className="decision-card-pill">{card}</span>
                </th>
                <td className="decision-actions-cell">
                  {infoSet ? (
                    <div
                      className={`decision-cell-button ${selected ? "decision-cell-button-selected" : ""} ${locked ? "decision-cell-button-locked" : ""}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={selected}
                      onClick={() => onSelectInfoSet(infoSet.key)}
                      onKeyDown={(event) => {
                        if (!isActivationKey(event)) {
                          return;
                        }
                        event.preventDefault();
                        onSelectInfoSet(infoSet.key);
                      }}
                    >
                      <span className="decision-row-body">
                        <DecisionBar
                          infoSetKey={infoSet.key}
                          sortedActions={sortedActions}
                          selected={selected}
                          locked={locked}
                          canEdit={Boolean(onSetActionProbabilities)}
                          onSetActionProbabilities={onSetActionProbabilities}
                          onSplitDrag={onSplitDrag}
                        />
                        {showRegrets ? (
                          <span className="matrix-regrets">
                            {sortedActions
                              .map(
                                (action) =>
                                  `${action.name}: ${formatRegret(action.cumulative_regret)}`,
                              )
                              .join(" / ")}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ) : (
                    <span className="decision-empty">No data for this card.</span>
                  )}
                </td>
                <td className="decision-actions-buttons-cell">
                  <div className="decision-actions-buttons">
                    <button
                      className={`decision-action-btn decision-action-btn-lock ${
                        locked
                          ? "decision-action-btn-lock-active"
                          : "decision-action-btn-lock-inactive"
                      }`}
                      type="button"
                      disabled={!infoSet}
                      title={infoSet ? `${locked ? "Unlock" : "Lock"} infoset` : "No infoset to lock"}
                      aria-label={
                        infoSet
                          ? `${locked ? "Unlock" : "Lock"} ${infoSet.key}`
                          : "No infoset to lock"
                      }
                      onClick={(event) => {
                        event.stopPropagation();
                        if (infoSet) {
                          onToggleLock(infoSet.key, !locked);
                        }
                      }}
                    >
                      {infoSet && locked ? (
                        <Lock className="decision-action-icon" strokeWidth={2.1} />
                      ) : (
                        <LockOpen className="decision-action-icon" strokeWidth={2.1} />
                      )}
                    </button>
                    <button
                      className={`decision-action-btn decision-action-btn-reset ${
                        canReset
                          ? "decision-action-btn-reset-active"
                          : "decision-action-btn-reset-inactive"
                      }`}
                      type="button"
                      disabled={!canReset}
                      title="Reset to file values"
                      aria-label={`Reset ${infoSet?.key ?? "infoset"} to file values`}
                      onClick={(event) => {
                        event.stopPropagation();
                        if (!infoSet || !canReset) {
                          return;
                        }
                        onResetInfoSet(infoSet.key);
                      }}
                    >
                      <RotateCcw className="decision-action-icon" strokeWidth={2.1} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DecisionBar({
  infoSetKey,
  sortedActions,
  selected,
  locked,
  canEdit,
  onSetActionProbabilities,
  onSplitDrag,
}: {
  infoSetKey: string;
  sortedActions: StrategyActionReport[];
  selected: boolean;
  locked: boolean;
  canEdit: boolean;
  onSetActionProbabilities?: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  onSplitDrag?: (dragging: boolean) => void;
}) {
  const canResize = canEdit && !locked && sortedActions.length > 1;
  const barRef = useRef<HTMLDivElement>(null);
  const activeBoundaryRef = useRef<number | null>(null);

  const boundaries = useMemo(() => {
    const next: number[] = [];
    let runningTotal = 0;

    for (const action of sortedActions) {
      runningTotal += Math.max(0, Math.min(1, action.average_probability));
      next.push(runningTotal);
    }

    return next;
  }, [sortedActions]);

  const handleBoundaryMove = useCallback(
    (boundaryIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!canResize || !barRef.current || !onSetActionProbabilities) {
        return;
      }

      const rectangle = barRef.current.getBoundingClientRect();
      if (rectangle.width <= 0) {
        return;
      }

      const before = boundaryIndex > 0 ? boundaries[boundaryIndex - 1] ?? 0 : 0;
      const after = 1 - (boundaries[boundaryIndex + 1] ?? 1);

      const pointerX = Math.min(Math.max(event.clientX - rectangle.left, 0), rectangle.width);
      const normalizedPointer = pointerX / rectangle.width;
      const clamped = Math.min(Math.max(normalizedPointer, before), 1 - after);
      let leftWidth = Math.max(0, clamped - before);
      let rightWidth = Math.max(0, 1 - clamped - after);

      // Snap hard to the edge so the rendered bar does not leave a tiny residual sliver.
      if (leftWidth <= EDGE_SNAP_EPSILON) {
        leftWidth = 0;
      }
      if (rightWidth <= EDGE_SNAP_EPSILON) {
        rightWidth = 0;
      }

      const combinedWidth = leftWidth + rightWidth;
      if (combinedWidth > 0) {
        leftWidth /= combinedWidth;
        rightWidth /= combinedWidth;
      }

      const next = sortedActions.map((action) => ({
        name: action.name,
        probability: action.average_probability,
      }));
      next[boundaryIndex] = {
        ...next[boundaryIndex],
        probability: leftWidth,
      };
      next[boundaryIndex + 1] = {
        ...next[boundaryIndex + 1],
        probability: rightWidth,
      };

      onSetActionProbabilities(infoSetKey, next);
    },
    [canResize, onSetActionProbabilities, boundaries, infoSetKey, sortedActions],
  );

  const handleBoundaryStart = useCallback(
    (boundaryIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!canResize) {
        return;
      }

      activeBoundaryRef.current = boundaryIndex;
      onSplitDrag?.(true);
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [canResize, onSplitDrag],
  );

  const handleBoundaryStop = useCallback(() => {
    if (activeBoundaryRef.current === null) {
      return;
    }

    activeBoundaryRef.current = null;
    onSplitDrag?.(false);
  }, [onSplitDrag]);

  const handleBoundaryDrag = useCallback(
    (boundaryIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (activeBoundaryRef.current !== boundaryIndex) {
        return;
      }

      handleBoundaryMove(boundaryIndex, event);
    },
    [handleBoundaryMove],
  );

  return (
    <div className={`decision-bar ${selected ? "decision-bar-selected" : ""}`} ref={barRef}>
      {sortedActions.map((action, index) => {
        const normalizedProbability =
          action.average_probability <= EDGE_SNAP_EPSILON
            ? 0
            : action.average_probability >= 1 - EDGE_SNAP_EPSILON
              ? 1
              : action.average_probability;
        const collapsed = normalizedProbability === 0;
        const unlabeled = normalizedProbability < 0.16;
        const hideLeadingDivider =
          index > 0 &&
          ((sortedActions[index - 1]?.average_probability ?? 0) <= EDGE_SNAP_EPSILON ||
            normalizedProbability <= EDGE_SNAP_EPSILON);

        return (
          <span
            key={action.name}
            className={`decision-bar-segment ${hideLeadingDivider ? "decision-bar-segment-no-divider" : ""} ${collapsed ? "decision-bar-segment-collapsed" : ""} ${unlabeled ? "decision-bar-segment-unlabeled" : ""}`}
            title={`${action.name} ${formatPercent(normalizedProbability)}`}
            aria-label={`${action.name} ${formatPercent(normalizedProbability)}`}
            style={{
              width: `${Math.max(normalizedProbability * 100, 0)}%`,
              backgroundColor: actionTone(action.name),
            }}
          >
            {normalizedProbability >= 0.16 ? (
              <span className="decision-bar-label">
                {action.name} {formatPercent(normalizedProbability)}
              </span>
            ) : null}
          </span>
        );
      })}
      {canResize
        ? sortedActions.slice(0, -1).map((_, boundaryIndex) => (
            <button
              key={`${infoSetKey}-split-${boundaryIndex}`}
              type="button"
              className="decision-bar-boundary"
              aria-label={`Adjust split between ${sortedActions[boundaryIndex].name} and ${sortedActions[boundaryIndex + 1].name}`}
              style={{ left: `${(boundaries[boundaryIndex] ?? 0) * 100}%` }}
              onPointerDown={(event) => handleBoundaryStart(boundaryIndex, event)}
              onPointerMove={(event) => handleBoundaryDrag(boundaryIndex, event)}
              onPointerUp={handleBoundaryStop}
              onPointerCancel={handleBoundaryStop}
              onClick={(event) => event.stopPropagation()}
            >
              <span className="decision-bar-boundary-thumb" />
            </button>
          ))
        : null}
    </div>
  );
}

function RangeMatrix({
  strategy,
  group,
  selectedInfoSetKey,
  onSelectInfoSet,
  onSetActionProbabilities,
  onSplitDrag,
  onToggleLock,
  onResetInfoSet,
  baselineStrategy,
  showRegrets,
  onToggleRegrets,
}: {
  strategy: StrategyReport;
  group: StrategyDecisionGroup | null;
  selectedInfoSetKey: string | null;
  onSelectInfoSet: (infoSetKey: string) => void;
  onSetActionProbabilities?: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  onSplitDrag?: (dragging: boolean) => void;
  onToggleLock: (infoSetKey: string, locked: boolean) => void;
  onResetInfoSet: (infoSetKey: string) => void;
  baselineStrategy: StrategyReport | null;
  showRegrets: boolean;
  onToggleRegrets: (checked: boolean) => void;
}) {
  if (!group) {
    return (
      <div className="empty-panel">
        Select a decision spot in the tree to inspect its range view.
      </div>
    );
  }

  const rowInfoSets = buildDecisionTableRows(strategy, group.cards, group.infoSetKeys);

  return (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Decision Table</h2>
          <p>{describeHistory(group.history)}</p>
        </div>
        <span className="pill">{rowInfoSets.length} card rows</span>
      </div>

      <DecisionTable
        rows={rowInfoSets}
        title={group.player === null ? "player ?" : `player ${group.player}`}
        selectedInfoSetKey={selectedInfoSetKey}
        onSelectInfoSet={onSelectInfoSet}
        onSetActionProbabilities={onSetActionProbabilities}
        onSplitDrag={onSplitDrag}
        onToggleLock={onToggleLock}
        onResetInfoSet={onResetInfoSet}
        baselineStrategy={baselineStrategy}
        showRegrets={showRegrets}
      />

      <p className="panel-note">
        Each row shows the acting player&apos;s private card at the selected node. Drag split
        boundaries in the bar to edit action probabilities.
        <label className="matrix-toggle">
          <span>Show regrets</span>
          <SwitchToggle checked={showRegrets} onToggle={onToggleRegrets} />
        </label>
      </p>
    </div>
  );
}

function ReplayResultsPanel({ replay }: { replay: ReplayReport }) {
  const metrics = [
    {
      title: "Saved expected",
      values: replay.saved_expected_utilities,
    },
    {
      title: "Exact expected",
      values: replay.exact_expected_utilities,
    },
    {
      title: "Sample average",
      values: replay.simulated_average_utilities,
    },
    {
      title: "Sample total",
      values: replay.simulated_total_utilities,
    },
  ];

  return (
    <section className="panel replay-results-panel">
      <div className="panel-heading">
        <div>
          <h2>Replay Results</h2>
          <p>
            Latest sampled run for {replay.game} with {formatInteger(replay.hands)} hands.
          </p>
        </div>
        <div className="panel-heading-controls">
          <span className="pill">Seed {replay.seed}</span>
          <span className="pill">Players {replay.players.length}</span>
        </div>
      </div>

      <div className="result-grid">
        {metrics.map((metric) => (
          <div key={metric.title} className="result-card">
            <h3>{metric.title}</h3>
            <div className="result-lines">
              {replay.players.map((player, index) => (
                <div key={`${metric.title}-${player}-${index}`} className="result-line">
                  <span className="result-player">{player}</span>
                  <span className="result-number">
                    {formatUtility(metric.values[index] ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export const StrategyWorkbench = forwardRef<StrategyWorkbenchHandle, StrategyWorkbenchProps>(
  function StrategyWorkbench(
    {
      engineBackend,
      strategyDirectory,
      selectedStrategyPath,
      onSelectedStrategyPathChange,
    },
    ref,
  ) {
  const defaultSavePath = buildStrategyPathSuggestion(strategyDirectory);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [strategy, setStrategy] = useState<StrategyReport | null>(null);
  const [baselineStrategy, setBaselineStrategy] = useState<StrategyReport | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [savePath, setSavePath] = useState(defaultSavePath);
  const [optimizeIterations, setOptimizeIterations] = useState("100000");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedInfoSetKey, setSelectedInfoSetKey] = useState<string | null>(null);
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());
  const [showRegretValues, setShowRegretValues] = useState(false);
  const [showCardsAndPercentages, setShowCardsAndPercentages] = useState(true);
  const [hands, setHands] = useState("100000");
  const [seed, setSeed] = useState("7");
  const [replayReport, setReplayReport] = useState<ReplayReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [unsavedChangesPrompt, setUnsavedChangesPrompt] = useState<UnsavedChangesPrompt | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  const { beginRequest, isLatestRequest } = useLatestRequest();
  const hasInitializedRef = useRef(false);
  const strategyDirectoryRef = useRef(strategyDirectory);
  const selectedPathRef = useRef<string | null>(null);
  const unsavedChangesResolverRef = useRef<((choice: UnsavedChangesChoice) => void) | null>(
    null,
  );

  const decisionGroups = useMemo(() => buildDecisionGroups(strategy), [strategy]);
  const decisionTree = useMemo(() => buildDecisionTree(strategy), [strategy]);
  const selectedGroup =
    decisionGroups.find((group) => group.id === selectedGroupId) ?? decisionGroups[0] ?? null;
  const visibleNodeCount = countTreeNodes(decisionTree);
  const loadedStrategyLabel = strategyDisplayName(selectedPath);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);

  useEffect(() => {
    if (!dirty) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    return () => {
      unsavedChangesResolverRef.current?.("cancel");
      unsavedChangesResolverRef.current = null;
    };
  }, []);

  const resolveUnsavedChangesPrompt = useCallback((choice: UnsavedChangesChoice) => {
    const resolver = unsavedChangesResolverRef.current;
    unsavedChangesResolverRef.current = null;
    setUnsavedChangesPrompt(null);
    resolver?.(choice);
  }, []);

  const promptForUnsavedChanges = useCallback(
    (actionLabel: string, description: string) =>
      new Promise<UnsavedChangesChoice>((resolve) => {
        unsavedChangesResolverRef.current = resolve;
        setUnsavedChangesPrompt({ actionLabel, description });
      }),
    [],
  );

  const clearLoadedStrategy = useCallback(
    ({ syncSelection = false }: { syncSelection?: boolean } = {}) => {
      selectedPathRef.current = null;
      setStrategy(null);
      setBaselineStrategy(null);
      setSelectedPath(null);
      setSavePath(defaultSavePath);
      setOptimizeIterations("100000");
      setReplayReport(null);
      setDirty(false);

      if (syncSelection) {
        onSelectedStrategyPathChange(null);
      }
    },
    [defaultSavePath, onSelectedStrategyPathChange],
  );

  const loadStrategy = useCallback(
    async (path: string, { syncSelection = true }: { syncSelection?: boolean } = {}) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const strategy = await loadStrategyFile(path);
        if (!isLatestRequest(requestId)) {
          return;
        }

        const rootId = buildDecisionTree(strategy)[0]?.id;
        selectedPathRef.current = path;
        startTransition(() => {
          setStrategy(strategy);
          setBaselineStrategy(strategy);
          setSelectedPath(path);
          setSavePath(path);
          setOptimizeIterations((current) => current || strategy.iterations.toString());
          setExpandedNodeIds(new Set(rootId ? [rootId] : []));
          setReplayReport(null);
          setDirty(false);
        });

        if (syncSelection) {
          onSelectedStrategyPathChange(path);
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load strategy.");
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [beginRequest, isLatestRequest, onSelectedStrategyPathChange, startTransition],
  );

  const refreshFiles = useCallback(
    async (preferredPath?: string) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);

      try {
        const nextFiles = await listStrategies(strategyDirectory);
        if (!isLatestRequest(requestId)) {
          return;
        }

        setFiles(nextFiles);

        const currentSelection = preferredPath ?? selectedStrategyPath ?? selectedPathRef.current;
        const nextSelection =
          (currentSelection && nextFiles.some((file) => file.path === currentSelection)
            ? currentSelection
            : nextFiles[0]?.path ?? null);

        if (nextSelection) {
          await loadStrategy(nextSelection, {
            syncSelection: nextSelection !== selectedStrategyPath,
          });
        } else {
          clearLoadedStrategy({ syncSelection: selectedStrategyPath !== null });
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load files.");
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [
      beginRequest,
      clearLoadedStrategy,
      isLatestRequest,
      loadStrategy,
      selectedStrategyPath,
      strategyDirectory,
    ],
  );

  useEffect(() => {
    if (hasInitializedRef.current) {
      return;
    }

    hasInitializedRef.current = true;
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (!hasInitializedRef.current || strategyDirectoryRef.current === strategyDirectory) {
      return;
    }

    strategyDirectoryRef.current = strategyDirectory;
    void refreshFiles();
  }, [refreshFiles, strategyDirectory]);

  useEffect(() => {
    if (selectedPathRef.current) {
      return;
    }

    setSavePath(defaultSavePath);
  }, [defaultSavePath]);

  useEffect(() => {
    if (!hasInitializedRef.current || selectedStrategyPath === selectedPathRef.current) {
      return;
    }

    if (!selectedStrategyPath) {
      clearLoadedStrategy();
      return;
    }

    void loadStrategy(selectedStrategyPath, { syncSelection: false });
  }, [clearLoadedStrategy, loadStrategy, selectedStrategyPath]);

  useEffect(() => {
    if (decisionGroups.length === 0) {
      if (selectedGroupId !== null) {
        setSelectedGroupId(null);
      }
      if (selectedInfoSetKey !== null) {
        setSelectedInfoSetKey(null);
      }
      return;
    }

    const nextGroup =
      decisionGroups.find((group) => group.id === selectedGroupId) ?? decisionGroups[0];

    if (nextGroup.id !== selectedGroupId) {
      setSelectedGroupId(nextGroup.id);
    }

    if (!selectedInfoSetKey || !nextGroup.infoSetKeys.includes(selectedInfoSetKey)) {
      setSelectedInfoSetKey(nextGroup.infoSetKeys[0] ?? null);
    }
  }, [decisionGroups, selectedGroupId, selectedInfoSetKey]);

  const saveCurrentStrategy = useCallback(
    async ({ preferredNotice }: { preferredNotice?: string } = {}) => {
      if (!strategy) {
        return false;
      }

      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const path = await saveStrategyFile(savePath, strategy);

        await refreshFiles(path);

        setNotice(preferredNotice ?? `Saved to ${path}`);
        setDirty(false);
        return true;
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Failed to save strategy.");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [refreshFiles, savePath, strategy],
  );

  const discardCurrentStrategyChanges = useCallback(
    async ({ preferredNotice }: { preferredNotice?: string } = {}) => {
      if (!baselineStrategy) {
        return;
      }

      setError(null);
      setNotice(preferredNotice ?? "Changes discarded.");
      setStrategy(baselineStrategy);
      setDirty(false);
      setReplayReport(null);
    },
    [baselineStrategy],
  );

  const confirmUnsavedChanges = useCallback(
    async (
      actionLabel: string,
      description: string,
      {
        onDiscard,
        saveNotice,
      }: {
        onDiscard?: () => void | Promise<void>;
        saveNotice?: string;
      } = {},
    ) => {
      if (!dirty) {
        return true;
      }

      const choice = await promptForUnsavedChanges(actionLabel, description);
      if (choice === "cancel") {
        return false;
      }

      if (choice === "save") {
        const saved = await saveCurrentStrategy({ preferredNotice: saveNotice ?? "Changes saved." });
        if (!saved) {
          return false;
        }
      }

      if (choice === "discard") {
        await onDiscard?.();
      }

      return true;
    },
    [dirty, promptForUnsavedChanges, saveCurrentStrategy],
  );

  const runWithUnsavedChangesGuard = useCallback(
    async (
      actionLabel: string,
      description: string,
      action: () => Promise<void>,
      {
        onDiscard,
        saveNotice,
      }: {
        onDiscard?: () => void | Promise<void>;
        saveNotice?: string;
      } = {},
    ) => {
      const confirmed = await confirmUnsavedChanges(actionLabel, description, {
        onDiscard,
        saveNotice,
      });
      if (!confirmed) {
        return;
      }

      await action();
    },
    [confirmUnsavedChanges],
  );

  useImperativeHandle(
    ref,
    () => ({
      confirmNavigateAway: (options) =>
        confirmUnsavedChanges(options.actionLabel, options.description, {
          onDiscard: () =>
            discardCurrentStrategyChanges({
              preferredNotice: "Changes discarded before leaving Explore.",
            }),
        }),
    }),
    [confirmUnsavedChanges, discardCurrentStrategyChanges],
  );

  async function handleSave() {
    if (!strategy) {
      return;
    }

    await saveCurrentStrategy();
  }

  async function handleReplay() {
    if (!strategy) {
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const response = await executeEngineCommand(engineBackend, {
        command: "replay",
        hands: Number(hands),
        seed: Number(seed),
        strategy,
      });
      if (response.command !== "replay") {
        throw new Error("Unexpected engine response.");
      }

      setReplayReport(response.replay);
      setNotice(
        `Replay finished for ${formatInteger(response.replay.hands)} hands with ${engineBackendLabel(
          engineBackend,
        )}.`,
      );
    } catch (replayError) {
      setError(replayError instanceof Error ? replayError.message : "Replay failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOptimize() {
    const path = selectedPathRef.current;
    if (!strategy || !path) {
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const response = await executeEngineCommand(engineBackend, {
        command: "optimize",
        path,
        iterations: Number(optimizeIterations),
        strategy,
      });
      if (response.command !== "optimize") {
        throw new Error("Unexpected engine response.");
      }

      await refreshFiles(response.path);
      setNotice(
        `Optimized and reloaded ${response.path} with ${engineBackendLabel(engineBackend)}.`,
      );
      setDirty(false);
    } catch (optimizeError) {
      setError(
        optimizeError instanceof Error ? optimizeError.message : "Optimization failed.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleGroupSelection(group: StrategyDecisionGroup) {
    setSelectedGroupId(group.id);
    setSelectedInfoSetKey(group.infoSetKeys[0] ?? null);
    setExpandedNodeIds((current) => {
      const next = new Set(current);
      next.add(group.id);
      return next;
    });
  }

  function handleInfoSetSelection(group: StrategyDecisionGroup, infoSetKey: string) {
    setSelectedGroupId(group.id);
    setSelectedInfoSetKey(infoSetKey);
  }

  function handleToggleNode(nodeId: string) {
    setExpandedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }

  function handleActionProbabilitiesChange(
    infoSetKey: string,
    actionProbabilities: ActionProbabilityEntry[],
  ) {
    if (!strategy) {
      return;
    }

    const nextStrategy = setActionProbabilities(strategy, infoSetKey, actionProbabilities);
    const changed = findInfoSet(nextStrategy, infoSetKey);
    if (!changed) {
      return;
    }

    startTransition(() => {
      setStrategy(nextStrategy);
      setDirty(true);
      setSelectedInfoSetKey(infoSetKey);
      setReplayReport(null);
    });
  }

  function handleInfoSetLockChange(infoSetKey: string, locked: boolean) {
    if (!strategy) {
      return;
    }

    const nextStrategy = setInfoSetLocked(strategy, infoSetKey, locked);
    setStrategy(nextStrategy);
    setDirty(true);
    setSelectedInfoSetKey(infoSetKey);
    setReplayReport(null);
  }

  function handleResetInfoSet(infoSetKey: string) {
    if (!strategy || !baselineStrategy) {
      return;
    }

    const original = findInfoSet(baselineStrategy, infoSetKey);
    if (!original) {
      return;
    }

    const nextStrategy = setActionProbabilities(
      strategy,
      infoSetKey,
      original.actions.map((action) => ({
        name: action.name,
        probability: action.average_probability,
      })),
    );

    setStrategy(nextStrategy);
    setDirty(true);
    setSelectedInfoSetKey(infoSetKey);
    setReplayReport(null);
  }

  function renderPrimaryActionButton({
    label,
    disabled,
    onClick,
  }: {
    label: string;
    disabled: boolean;
    onClick: () => void;
  }) {
    if (!hasHydrated) {
      return (
        <div className="primary-button primary-button-shell primary-button-shell-disabled" aria-hidden="true">
          {label}
        </div>
      );
    }

    return (
      <button className="primary-button" type="button" onClick={onClick} disabled={disabled}>
        {label}
      </button>
    );
  }

  return (
    <section className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Hold&apos;em Strategy Lab</p>
          <p className="hero-copy">
            Load any saved JSON strategy from this workspace, inspect its decision
            tree, tune action probabilities by dragging split bars, save a new variant,
            optimize it with another CFR pass, and replay it through the selected
            {` ${engineBackendLabel(engineBackend)} backend.`}
          </p>
        </div>
        <div className="hero-metrics">
          <MetricTile label="Files" value={files.length.toString()} />
          <MetricTile
            label="Engine"
            value={engineBackendLabel(engineBackend)}
          />
          <MetricTile
            label="Iterations"
            value={strategy ? formatInteger(strategy.iterations) : "0"}
            accent
          />
        </div>
      </section>

      <section className="command-grid">
        <StrategyFilesPanel
          className="command-panel-files"
          description={
            strategyDirectory === "/"
              ? "Workspace scan across the full workspace root."
              : `Workspace scan rooted at ${strategyDirectory}.`
          }
          files={files}
          selectedPath={selectedPath}
          onRefresh={() =>
            runWithUnsavedChangesGuard(
              "reload the strategy list",
              "Refreshing will rescan the workspace and reload the selected strategy from disk.",
              async () => refreshFiles(),
            )
          }
          onSelect={(file) =>
            runWithUnsavedChangesGuard(
              "load another strategy file",
              `Loading ${file.name} will replace the current strategy in the workbench.`,
              async () => loadStrategy(file.path),
            )
          }
        />

        <div className="panel command-panel-save">
          <div className="panel-heading">
            <div>
              <h2>Save Variant</h2>
              <p>Overwrite the current file or write a new JSON alongside it.</p>
            </div>
            <span className={`pill ${dirty ? "pill-warm" : ""}`}>
              {dirty ? "Unsaved edits" : "Synced"}
            </span>
          </div>
          <label className="field-label" htmlFor="save-path">
            Target path
          </label>
          <input
            id="save-path"
            className="text-field"
            value={savePath}
            onChange={(event) => setSavePath(event.target.value)}
            placeholder={defaultSavePath}
          />
          <p className="panel-note">
            Default strategy directory: <strong>{strategyDirectory}</strong>. You can save with a
            workspace-relative path like <strong>strategies/kuhn_strategy.json</strong> or a
            workspace-root path like <strong>/strategies/kuhn_strategy.json</strong>.
          </p>
          {renderPrimaryActionButton({
            label: "Save Strategy",
            disabled: !strategy || !savePath || loading,
            onClick: () => void handleSave(),
          })}
        </div>

        <div className="panel command-panel-replay">
          <div className="panel-heading">
            <div>
              <h2>Replay</h2>
              <p>
                Run the currently edited strategy through the selected replay
                backend.
              </p>
            </div>
            <span className="pill">{engineBackendLabel(engineBackend)}</span>
          </div>
          <div className="field-grid">
            <label className="field">
              <span className="field-label">Hands</span>
              <input
                className="text-field"
                value={hands}
                onChange={(event) => setHands(event.target.value)}
                inputMode="numeric"
              />
            </label>
            <label className="field">
              <span className="field-label">Seed</span>
              <input
                className="text-field"
                value={seed}
                onChange={(event) => setSeed(event.target.value)}
                inputMode="numeric"
              />
            </label>
          </div>
          {renderPrimaryActionButton({
            label: "Replay Current Strategy",
            disabled: !strategy || loading,
            onClick: () =>
              void runWithUnsavedChangesGuard(
                "replay the current strategy",
                "Replay uses the strategy exactly as it exists right now.",
                handleReplay,
              ),
          })}
        </div>

        <div className="panel command-panel-optimize">
          <div className="panel-heading">
            <div>
              <h2>Optimize</h2>
              <p>Run CFR from the currently loaded strategy file, save it, and reload it.</p>
            </div>
            <span className="pill">{engineBackendLabel(engineBackend)}</span>
          </div>
          <label className="field-label" htmlFor="optimize-iterations">
            Iterations
          </label>
          <input
            id="optimize-iterations"
            className="text-field"
            value={optimizeIterations}
            onChange={(event) => setOptimizeIterations(event.target.value)}
            inputMode="numeric"
          />
          {renderPrimaryActionButton({
            label: "Optimize Current Strategy",
            disabled: !strategy || !selectedPath || loading,
            onClick: () =>
              void runWithUnsavedChangesGuard(
                "optimize the current strategy",
                "Optimization will continue from the current mix and then reload the result.",
                handleOptimize,
              ),
          })}
        </div>
      </section>

      {(error || notice || loading || (isPending && !isDraggingSplit)) && (
        <section className={`status-strip ${error ? "status-strip-error" : ""}`}>
          {error ??
            notice ??
            (loading || (isPending && !isDraggingSplit) ? "Working..." : null)}
        </section>
      )}

      <section className="main-grid">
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
                <SwitchToggle
                  checked={showCardsAndPercentages}
                  onToggle={setShowCardsAndPercentages}
                />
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
                  depth={0}
                  expandedNodeIds={expandedNodeIds}
                  selectedGroupId={selectedGroupId}
                  selectedInfoSetKey={selectedInfoSetKey}
                  onToggleNode={handleToggleNode}
                  onSelectGroup={handleGroupSelection}
                  onSelectInfoSet={handleInfoSetSelection}
                  onSetActionProbabilities={handleActionProbabilitiesChange}
                  onSplitDrag={setIsDraggingSplit}
                  onToggleLock={handleInfoSetLockChange}
                  onResetInfoSet={handleResetInfoSet}
                  baselineStrategy={baselineStrategy}
                  rootLabel={loadedStrategyLabel}
                  showCards={showCardsAndPercentages}
                />
              ))
            ) : (
              <div className="empty-panel">
                {strategy
                  ? "No decision nodes available."
                  : "Load a strategy file to explore the tree."}
              </div>
            )}
          </div>
        </aside>

        <section className="detail-stack">
          {strategy ? (
            <RangeMatrix
              strategy={strategy}
              group={selectedGroup}
              selectedInfoSetKey={selectedInfoSetKey}
              onSelectInfoSet={(infoSetKey) => {
                if (!selectedGroup) {
                  return;
                }
                setSelectedGroupId(selectedGroup.id);
                setSelectedInfoSetKey(infoSetKey);
              }}
              onSetActionProbabilities={handleActionProbabilitiesChange}
              onSplitDrag={setIsDraggingSplit}
              onToggleLock={handleInfoSetLockChange}
              onResetInfoSet={handleResetInfoSet}
              baselineStrategy={baselineStrategy}
              showRegrets={showRegretValues}
              onToggleRegrets={setShowRegretValues}
            />
          ) : null}
        </section>
      </section>

      {replayReport ? <ReplayResultsPanel replay={replayReport} /> : null}

      {unsavedChangesPrompt ? (
        <UnsavedChangesDialog
          prompt={unsavedChangesPrompt}
          saveDisabled={!strategy || !savePath}
          busy={loading}
          onChoose={resolveUnsavedChangesPrompt}
        />
      ) : null}
    </section>
  );
});
