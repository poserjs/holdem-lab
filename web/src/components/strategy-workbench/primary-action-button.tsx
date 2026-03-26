"use client";

type PrimaryActionButtonProps = {
  hydrated: boolean;
  label: string;
  disabled: boolean;
  onClick: () => void;
};

export function PrimaryActionButton({
  hydrated,
  label,
  disabled,
  onClick,
}: PrimaryActionButtonProps) {
  if (!hydrated) {
    return (
      <div
        className="primary-button primary-button-shell primary-button-shell-disabled"
        aria-hidden="true"
      >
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
