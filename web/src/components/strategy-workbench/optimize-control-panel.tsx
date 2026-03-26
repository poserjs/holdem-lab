"use client";

import { PrimaryActionButton } from "./primary-action-button";

type OptimizeControlPanelProps = {
  engineLabel: string;
  iterations: string;
  hydrated: boolean;
  disabled: boolean;
  onIterationsChange: (value: string) => void;
  onOptimize: () => void;
};

export function OptimizeControlPanel({
  engineLabel,
  iterations,
  hydrated,
  disabled,
  onIterationsChange,
  onOptimize,
}: OptimizeControlPanelProps) {
  return (
    <div className="panel command-panel-optimize">
      <div className="panel-heading">
        <div>
          <h2>Optimize</h2>
          <p>Run CFR from the currently loaded strategy file, save it, and reload it.</p>
        </div>
        <span className="pill">{engineLabel}</span>
      </div>
      <label className="field-label" htmlFor="optimize-iterations">
        Iterations
      </label>
      <input
        id="optimize-iterations"
        className="text-field"
        value={iterations}
        onChange={(event) => onIterationsChange(event.target.value)}
        inputMode="numeric"
      />
      <PrimaryActionButton
        hydrated={hydrated}
        label="Optimize Current Strategy"
        disabled={disabled}
        onClick={onOptimize}
      />
    </div>
  );
}
