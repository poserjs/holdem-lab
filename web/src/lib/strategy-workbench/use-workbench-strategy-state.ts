"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { GameId } from "@/lib/game-config";
import {
  listStrategies,
  loadStrategy as loadStrategyFile,
  saveStrategy as saveStrategyFile,
} from "@/lib/strategy-storage";
import type {
  ReplayReport,
  StrategyFileEntry,
  StrategyReport,
} from "@/lib/strategy-types";
import { getStrategyViewAdapter } from "@/lib/strategy-view";
import { useLatestRequest } from "@/lib/use-latest-request";

type StrategyStateOptions = {
  activeGame: GameId;
  isActive: boolean;
  defaultSavePath: string;
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
  startTransition: (callback: () => void) => void;
};

export function useWorkbenchStrategyState({
  activeGame,
  isActive,
  defaultSavePath,
  strategyDirectory,
  selectedStrategyPath,
  onSelectedStrategyPathChange,
  startTransition,
}: StrategyStateOptions) {
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [strategy, setStrategy] = useState<StrategyReport | null>(null);
  const [baselineStrategy, setBaselineStrategy] = useState<StrategyReport | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [savePath, setSavePath] = useState(defaultSavePath);
  const [optimizeIterations, setOptimizeIterations] = useState("100000");
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());
  const [replayReport, setReplayReport] = useState<ReplayReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { beginRequest, isLatestRequest } = useLatestRequest();
  const hasInitializedRef = useRef(false);
  const activeGameRef = useRef(activeGame);
  const strategyDirectoryRef = useRef(strategyDirectory);
  const selectedPathRef = useRef<string | null>(null);
  const wasActiveRef = useRef(isActive);

  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);

  const clearLoadedStrategy = useCallback(
    ({ syncSelection = false }: { syncSelection?: boolean } = {}) => {
      selectedPathRef.current = null;
      setStrategy(null);
      setBaselineStrategy(null);
      setSelectedPath(null);
      setSavePath(defaultSavePath);
      setOptimizeIterations("100000");
      setReplayReport(null);
      setDirty(false);

      if (syncSelection) {
        onSelectedStrategyPathChange(null);
      }
    },
    [defaultSavePath, onSelectedStrategyPathChange],
  );

  const loadStrategy = useCallback(
    async (path: string, { syncSelection = true }: { syncSelection?: boolean } = {}) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const nextStrategy = await loadStrategyFile(path);
        if (!isLatestRequest(requestId)) {
          return;
        }

        const rootId = getStrategyViewAdapter(nextStrategy.game).buildDecisionTree(nextStrategy)[0]?.id;
        selectedPathRef.current = path;
        startTransition(() => {
          setStrategy(nextStrategy);
          setBaselineStrategy(nextStrategy);
          setSelectedPath(path);
          setSavePath(path);
          setOptimizeIterations((current) => current || nextStrategy.iterations.toString());
          setExpandedNodeIds(new Set(rootId ? [rootId] : []));
          setReplayReport(null);
          setDirty(false);
        });

        if (syncSelection) {
          onSelectedStrategyPathChange(path);
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load strategy.");
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [beginRequest, isLatestRequest, onSelectedStrategyPathChange, startTransition],
  );

  const refreshFiles = useCallback(
    async (preferredPath?: string) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);

      try {
        const nextFiles = await listStrategies(strategyDirectory, activeGame);
        if (!isLatestRequest(requestId)) {
          return;
        }

        setFiles(nextFiles);

        const currentSelection = preferredPath ?? selectedStrategyPath ?? selectedPathRef.current;
        const nextSelection =
          (currentSelection && nextFiles.some((file) => file.path === currentSelection)
            ? currentSelection
            : nextFiles[0]?.path ?? null);

        if (nextSelection) {
          await loadStrategy(nextSelection, {
            syncSelection: nextSelection !== selectedStrategyPath,
          });
        } else {
          clearLoadedStrategy({ syncSelection: selectedStrategyPath !== null });
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load files.");
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [
      beginRequest,
      activeGame,
      clearLoadedStrategy,
      isLatestRequest,
      loadStrategy,
      selectedStrategyPath,
      strategyDirectory,
    ],
  );

  useEffect(() => {
    if (hasInitializedRef.current) {
      return;
    }

    hasInitializedRef.current = true;
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (!hasInitializedRef.current || activeGameRef.current === activeGame) {
      return;
    }

    activeGameRef.current = activeGame;
    void refreshFiles();
  }, [activeGame, refreshFiles]);

  useEffect(() => {
    if (!hasInitializedRef.current || strategyDirectoryRef.current === strategyDirectory) {
      return;
    }

    strategyDirectoryRef.current = strategyDirectory;
    void refreshFiles();
  }, [refreshFiles, strategyDirectory]);

  useEffect(() => {
    const wasActive = wasActiveRef.current;
    wasActiveRef.current = isActive;

    if (!hasInitializedRef.current || !isActive || wasActive) {
      return;
    }

    void refreshFiles();
  }, [isActive, refreshFiles]);

  useEffect(() => {
    if (selectedPathRef.current) {
      return;
    }

    setSavePath(defaultSavePath);
  }, [defaultSavePath]);

  useEffect(() => {
    if (!hasInitializedRef.current || selectedStrategyPath === selectedPathRef.current) {
      return;
    }

    if (!selectedStrategyPath) {
      clearLoadedStrategy();
      return;
    }

    void loadStrategy(selectedStrategyPath, { syncSelection: false });
  }, [clearLoadedStrategy, loadStrategy, selectedStrategyPath]);

  const saveCurrentStrategy = useCallback(
    async ({ preferredNotice }: { preferredNotice?: string } = {}) => {
      if (!strategy) {
        return false;
      }

      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const path = await saveStrategyFile(savePath, strategy);
        await refreshFiles(path);
        setNotice(preferredNotice ?? `Saved to ${path}`);
        setDirty(false);
        return true;
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Failed to save strategy.");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [refreshFiles, savePath, strategy],
  );

  const discardCurrentStrategyChanges = useCallback(
    async ({ preferredNotice }: { preferredNotice?: string } = {}) => {
      if (!baselineStrategy) {
        return;
      }

      setError(null);
      setNotice(preferredNotice ?? "Changes discarded.");
      setStrategy(baselineStrategy);
      setDirty(false);
      setReplayReport(null);
    },
    [baselineStrategy],
  );

  return {
    files,
    strategy,
    setStrategy,
    baselineStrategy,
    selectedPath,
    savePath,
    setSavePath,
    optimizeIterations,
    setOptimizeIterations,
    expandedNodeIds,
    setExpandedNodeIds,
    replayReport,
    setReplayReport,
    error,
    setError,
    notice,
    setNotice,
    loading,
    setLoading,
    dirty,
    setDirty,
    selectedPathRef,
    clearLoadedStrategy,
    loadStrategy,
    refreshFiles,
    saveCurrentStrategy,
    discardCurrentStrategyChanges,
  };
}
