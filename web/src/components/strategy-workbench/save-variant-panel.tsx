"use client";

import { PrimaryActionButton } from "./primary-action-button";

type SaveVariantPanelProps = {
  dirty: boolean;
  savePath: string;
  defaultSavePath: string;
  strategyDirectory: string;
  hydrated: boolean;
  disabled: boolean;
  onSavePathChange: (value: string) => void;
  onSave: () => void;
};

export function SaveVariantPanel({
  dirty,
  savePath,
  defaultSavePath,
  strategyDirectory,
  hydrated,
  disabled,
  onSavePathChange,
  onSave,
}: SaveVariantPanelProps) {
  return (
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
        onChange={(event) => onSavePathChange(event.target.value)}
        placeholder={defaultSavePath}
      />
      <p className="panel-note">
        Default strategy directory: <strong>{strategyDirectory}</strong>. You can save with a
        workspace-relative path like <strong>{defaultSavePath.replace(/^\//, "")}</strong> or a
        workspace-root path like <strong>{`/${defaultSavePath.replace(/^\//, "")}`}</strong>.
      </p>
      <PrimaryActionButton
        hydrated={hydrated}
        label="Save Strategy"
        disabled={disabled}
        onClick={onSave}
      />
    </div>
  );
}
