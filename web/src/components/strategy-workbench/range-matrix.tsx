"use client";

import type { StrategyDecisionGroup, StrategyReport } from "@/lib/strategy-types";
import type { StrategyViewAdapter } from "@/lib/strategy-view-types";

import { DecisionTable } from "./decision-table";
import { type ActionProbabilityEntry } from "./shared";
import { SwitchToggle } from "./switch-toggle";

type RangeMatrixProps = {
  strategy: StrategyReport;
  strategyViewAdapter: StrategyViewAdapter;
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
};

export function RangeMatrix({
  strategy,
  strategyViewAdapter,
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
}: RangeMatrixProps) {
  if (!group) {
    return (
      <div className="empty-panel">
        Select a decision spot in the tree to inspect its range view.
      </div>
    );
  }

  const rowInfoSets = strategyViewAdapter.buildDecisionTableRows(
    strategy,
    group.cards,
    group.infoSetKeys,
  );

  return (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Decision Table</h2>
          <p>{strategyViewAdapter.describeHistory(group.history)}</p>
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
