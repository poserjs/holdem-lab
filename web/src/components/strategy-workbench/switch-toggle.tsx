"use client";

type SwitchToggleProps = {
  checked: boolean;
  onToggle: (checked: boolean) => void;
};

export function SwitchToggle({ checked, onToggle }: SwitchToggleProps) {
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
