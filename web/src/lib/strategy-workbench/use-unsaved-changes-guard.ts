"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type UnsavedChangesChoice = "save" | "discard" | "cancel";

export type UnsavedChangesPrompt = {
  actionLabel: string;
  description: string;
};

type ConfirmUnsavedChangesOptions = {
  onDiscard?: () => void | Promise<void>;
  saveNotice?: string;
};

export function useUnsavedChangesGuard({
  dirty,
  saveChanges,
}: {
  dirty: boolean;
  saveChanges: (options?: { preferredNotice?: string }) => Promise<boolean>;
}) {
  const [unsavedChangesPrompt, setUnsavedChangesPrompt] =
    useState<UnsavedChangesPrompt | null>(null);
  const resolverRef = useRef<((choice: UnsavedChangesChoice) => void) | null>(null);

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
      resolverRef.current?.("cancel");
      resolverRef.current = null;
    };
  }, []);

  const resolveUnsavedChangesPrompt = useCallback((choice: UnsavedChangesChoice) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setUnsavedChangesPrompt(null);
    resolver?.(choice);
  }, []);

  const promptForUnsavedChanges = useCallback(
    (actionLabel: string, description: string) =>
      new Promise<UnsavedChangesChoice>((resolve) => {
        resolverRef.current = resolve;
        setUnsavedChangesPrompt({ actionLabel, description });
      }),
    [],
  );

  const confirmUnsavedChanges = useCallback(
    async (
      actionLabel: string,
      description: string,
      { onDiscard, saveNotice }: ConfirmUnsavedChangesOptions = {},
    ) => {
      if (!dirty) {
        return true;
      }

      const choice = await promptForUnsavedChanges(actionLabel, description);
      if (choice === "cancel") {
        return false;
      }

      if (choice === "save") {
        const saved = await saveChanges({
          preferredNotice: saveNotice ?? "Changes saved.",
        });
        if (!saved) {
          return false;
        }
      }

      if (choice === "discard") {
        await onDiscard?.();
      }

      return true;
    },
    [dirty, promptForUnsavedChanges, saveChanges],
  );

  const runWithUnsavedChangesGuard = useCallback(
    async (
      actionLabel: string,
      description: string,
      action: () => Promise<void>,
      options: ConfirmUnsavedChangesOptions = {},
    ) => {
      const confirmed = await confirmUnsavedChanges(actionLabel, description, options);
      if (!confirmed) {
        return;
      }

      await action();
    },
    [confirmUnsavedChanges],
  );

  return {
    unsavedChangesPrompt,
    resolveUnsavedChangesPrompt,
    confirmUnsavedChanges,
    runWithUnsavedChangesGuard,
  };
}
