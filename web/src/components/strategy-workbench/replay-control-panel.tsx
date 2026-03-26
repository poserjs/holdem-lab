"use client";

import { PrimaryActionButton } from "./primary-action-button";

type ReplayControlPanelProps = {
  engineLabel: string;
  hands: string;
  seed: string;
  hydrated: boolean;
  disabled: boolean;
  onHandsChange: (value: string) => void;
  onSeedChange: (value: string) => void;
  onReplay: () => void;
};

export function ReplayControlPanel({
  engineLabel,
  hands,
  seed,
  hydrated,
  disabled,
  onHandsChange,
  onSeedChange,
  onReplay,
}: ReplayControlPanelProps) {
  return (
    <div className="panel command-panel-replay">
      <div className="panel-heading">
        <div>
          <h2>Replay</h2>
          <p>Run the currently edited strategy through the selected replay backend.</p>
        </div>
        <span className="pill">{engineLabel}</span>
      </div>
      <div className="field-grid">
        <label className="field">
          <span className="field-label">Hands</span>
          <input
            className="text-field"
            value={hands}
            onChange={(event) => onHandsChange(event.target.value)}
            inputMode="numeric"
          />
        </label>
        <label className="field">
          <span className="field-label">Seed</span>
          <input
            className="text-field"
            value={seed}
            onChange={(event) => onSeedChange(event.target.value)}
            inputMode="numeric"
          />
        </label>
      </div>
      <PrimaryActionButton
        hydrated={hydrated}
        label="Replay Current Strategy"
        disabled={disabled}
        onClick={onReplay}
      />
    </div>
  );
}
