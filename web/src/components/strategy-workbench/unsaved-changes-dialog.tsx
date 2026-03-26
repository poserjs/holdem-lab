"use client";

import type {
  UnsavedChangesChoice,
  UnsavedChangesPrompt,
} from "@/lib/strategy-workbench/use-unsaved-changes-guard";

type UnsavedChangesDialogProps = {
  prompt: UnsavedChangesPrompt;
  saveDisabled: boolean;
  busy: boolean;
  onChoose: (choice: UnsavedChangesChoice) => void;
};

export function UnsavedChangesDialog({
  prompt,
  saveDisabled,
  busy,
  onChoose,
}: UnsavedChangesDialogProps) {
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
