"use client";

import { useCallback, useMemo, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

import type { StrategyActionReport } from "@/lib/strategy-types";
import { actionTone, formatPercent } from "@/lib/strategy-utils";

import { EDGE_SNAP_EPSILON, type ActionProbabilityEntry } from "./shared";

type DecisionBarProps = {
  infoSetKey: string;
  sortedActions: StrategyActionReport[];
  selected: boolean;
  locked: boolean;
  canEdit: boolean;
  onSetActionProbabilities?: (infoSetKey: string, next: ActionProbabilityEntry[]) => void;
  onSplitDrag?: (dragging: boolean) => void;
};

export function DecisionBar({
  infoSetKey,
  sortedActions,
  selected,
  locked,
  canEdit,
  onSetActionProbabilities,
  onSplitDrag,
}: DecisionBarProps) {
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
