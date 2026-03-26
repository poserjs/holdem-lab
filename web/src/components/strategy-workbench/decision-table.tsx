"use client";

import { Lock, LockOpen, RotateCcw } from "lucide-react";

import type { StrategyReport } from "@/lib/strategy-types";
import { findInfoSet, sortActionsLeastToMostAggressive } from "@/lib/strategy-utils";
import type { StrategyDecisionTableRow } from "@/lib/strategy-view-types";

import { DecisionBar } from "./decision-bar";
import {
  formatRegret,
  isActivationKey,
  probabilityEquals,
  type ActionProbabilityEntry,
} from "./shared";

type DecisionTableProps = {
  rows: StrategyDecisionTableRow[];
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
};

export function DecisionTable({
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
}: DecisionTableProps) {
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
            const originalInfoSet =
              infoSet && baselineStrategy ? findInfoSet(baselineStrategy, infoSet.key) : null;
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
                      title={
                        infoSet
                          ? `${locked ? "Unlock" : "Lock"} infoset`
                          : "No infoset to lock"
                      }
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
