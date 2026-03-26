"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
  useTransition,
} from "react";

import { StrategyFilesPanel } from "@/components/strategy-files-panel";
import { DecisionTreePanel } from "@/components/strategy-workbench/decision-tree-panel";
import { OptimizeControlPanel } from "@/components/strategy-workbench/optimize-control-panel";
import { RangeMatrix } from "@/components/strategy-workbench/range-matrix";
import { ReplayControlPanel } from "@/components/strategy-workbench/replay-control-panel";
import { ReplayResultsPanel } from "@/components/strategy-workbench/replay-results-panel";
import { SaveVariantPanel } from "@/components/strategy-workbench/save-variant-panel";
import {
  countTreeNodes,
  formatInteger,
  strategyDisplayName,
  type ActionProbabilityEntry,
} from "@/components/strategy-workbench/shared";
import { UnsavedChangesDialog } from "@/components/strategy-workbench/unsaved-changes-dialog";
import { WorkbenchHero } from "@/components/strategy-workbench/workbench-hero";
import { executeEngineCommand } from "@/lib/engine-client";
import { gameDefinition, type GameId } from "@/lib/game-config";
import { buildStrategyPathSuggestion } from "@/lib/strategy-directory";
import { engineBackendLabel, type EngineBackend } from "@/lib/engine-types";
import type { StrategyDecisionGroup } from "@/lib/strategy-types";
import { getStrategyViewAdapter } from "@/lib/strategy-view";
import {
  findInfoSet,
  setActionProbabilities,
  setInfoSetLocked,
} from "@/lib/strategy-utils";
import {
  useUnsavedChangesGuard,
  type UnsavedChangesPrompt,
} from "@/lib/strategy-workbench/use-unsaved-changes-guard";
import { useWorkbenchStrategyState } from "@/lib/strategy-workbench/use-workbench-strategy-state";

export type StrategyWorkbenchHandle = {
  confirmNavigateAway: (options: UnsavedChangesPrompt) => Promise<boolean>;
};

type StrategyWorkbenchProps = {
  activeGame: GameId;
  isActive: boolean;
  engineBackend: EngineBackend;
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
};

export const StrategyWorkbench = forwardRef<StrategyWorkbenchHandle, StrategyWorkbenchProps>(
  function StrategyWorkbench(
    {
      activeGame,
      isActive,
      engineBackend,
      strategyDirectory,
      selectedStrategyPath,
      onSelectedStrategyPathChange,
    },
    ref,
  ) {
    const defaultSavePath = buildStrategyPathSuggestion(
      strategyDirectory,
      gameDefinition(activeGame).variantFileName,
    );
    const [hasHydrated, setHasHydrated] = useState(false);
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const [selectedInfoSetKey, setSelectedInfoSetKey] = useState<string | null>(null);
    const [showRegretValues, setShowRegretValues] = useState(false);
    const [showCardsAndPercentages, setShowCardsAndPercentages] = useState(true);
    const [hands, setHands] = useState("100000");
    const [seed, setSeed] = useState("7");
    const [isDraggingSplit, setIsDraggingSplit] = useState(false);
    const [isPending, startTransition] = useTransition();
    const {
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
      loadStrategy,
      refreshFiles,
      saveCurrentStrategy,
      discardCurrentStrategyChanges,
    } = useWorkbenchStrategyState({
      activeGame,
      isActive,
      defaultSavePath,
      strategyDirectory,
      selectedStrategyPath,
      onSelectedStrategyPathChange,
      startTransition,
    });

    const strategyViewAdapter = useMemo(
      () => getStrategyViewAdapter(strategy?.game ?? activeGame),
      [activeGame, strategy?.game],
    );
    const decisionGroups = useMemo(
      () => strategyViewAdapter.buildDecisionGroups(strategy),
      [strategy, strategyViewAdapter],
    );
    const decisionTree = useMemo(
      () => strategyViewAdapter.buildDecisionTree(strategy),
      [strategy, strategyViewAdapter],
    );
    const selectedGroup =
      decisionGroups.find((group) => group.id === selectedGroupId) ?? decisionGroups[0] ?? null;
    const visibleNodeCount = countTreeNodes(decisionTree);
    const loadedStrategyLabel = strategyDisplayName(selectedPath);
    const engineLabel = engineBackendLabel(engineBackend);

    useEffect(() => {
      setHasHydrated(true);
    }, []);

    useEffect(() => {
      if (decisionGroups.length === 0) {
        if (selectedGroupId !== null) {
          setSelectedGroupId(null);
        }
        if (selectedInfoSetKey !== null) {
          setSelectedInfoSetKey(null);
        }
        return;
      }

      const nextGroup =
        decisionGroups.find((group) => group.id === selectedGroupId) ?? decisionGroups[0];

      if (nextGroup.id !== selectedGroupId) {
        setSelectedGroupId(nextGroup.id);
      }

      if (!selectedInfoSetKey || !nextGroup.infoSetKeys.includes(selectedInfoSetKey)) {
        setSelectedInfoSetKey(nextGroup.infoSetKeys[0] ?? null);
      }
    }, [decisionGroups, selectedGroupId, selectedInfoSetKey]);

    const {
      unsavedChangesPrompt,
      resolveUnsavedChangesPrompt,
      confirmUnsavedChanges,
      runWithUnsavedChangesGuard,
    } = useUnsavedChangesGuard({
      dirty,
      saveChanges: saveCurrentStrategy,
    });

    useImperativeHandle(
      ref,
      () => ({
        confirmNavigateAway: (options) =>
          confirmUnsavedChanges(options.actionLabel, options.description, {
            onDiscard: () =>
              discardCurrentStrategyChanges({
                preferredNotice: "Changes discarded before leaving Explore.",
              }),
          }),
      }),
      [confirmUnsavedChanges, discardCurrentStrategyChanges],
    );

    async function handleSave() {
      if (!strategy) {
        return;
      }

      await saveCurrentStrategy();
    }

    async function handleReplay() {
      if (!strategy) {
        return;
      }

      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const response = await executeEngineCommand(engineBackend, {
          command: "replay",
          hands: Number(hands),
          seed: Number(seed),
          strategy,
        });
        if (response.command !== "replay") {
          throw new Error("Unexpected engine response.");
        }

        setReplayReport(response.replay);
        setNotice(
          `Replay finished for ${formatInteger(response.replay.hands)} hands with ${engineLabel}.`,
        );
      } catch (replayError) {
        setError(replayError instanceof Error ? replayError.message : "Replay failed.");
      } finally {
        setLoading(false);
      }
    }

    async function handleOptimize() {
      const path = selectedPathRef.current;
      if (!strategy || !path) {
        return;
      }

      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const response = await executeEngineCommand(engineBackend, {
          command: "optimize",
          path,
          iterations: Number(optimizeIterations),
          strategy,
        });
        if (response.command !== "optimize") {
          throw new Error("Unexpected engine response.");
        }

        await refreshFiles(response.path);
        setNotice(`Optimized and reloaded ${response.path} with ${engineLabel}.`);
        setDirty(false);
      } catch (optimizeError) {
        setError(optimizeError instanceof Error ? optimizeError.message : "Optimization failed.");
      } finally {
        setLoading(false);
      }
    }

    function handleGroupSelection(group: StrategyDecisionGroup) {
      setSelectedGroupId(group.id);
      setSelectedInfoSetKey(group.infoSetKeys[0] ?? null);
      setExpandedNodeIds((current) => {
        const next = new Set(current);
        next.add(group.id);
        return next;
      });
    }

    function handleInfoSetSelection(group: StrategyDecisionGroup, infoSetKey: string) {
      setSelectedGroupId(group.id);
      setSelectedInfoSetKey(infoSetKey);
    }

    function handleToggleNode(nodeId: string) {
      setExpandedNodeIds((current) => {
        const next = new Set(current);
        if (next.has(nodeId)) {
          next.delete(nodeId);
        } else {
          next.add(nodeId);
        }
        return next;
      });
    }

    function handleActionProbabilitiesChange(
      infoSetKey: string,
      actionProbabilities: ActionProbabilityEntry[],
    ) {
      if (!strategy) {
        return;
      }

      const nextStrategy = setActionProbabilities(strategy, infoSetKey, actionProbabilities);
      const changed = findInfoSet(nextStrategy, infoSetKey);
      if (!changed) {
        return;
      }

      startTransition(() => {
        setStrategy(nextStrategy);
        setDirty(true);
        setSelectedInfoSetKey(infoSetKey);
        setReplayReport(null);
      });
    }

    function handleInfoSetLockChange(infoSetKey: string, locked: boolean) {
      if (!strategy) {
        return;
      }

      const nextStrategy = setInfoSetLocked(strategy, infoSetKey, locked);
      setStrategy(nextStrategy);
      setDirty(true);
      setSelectedInfoSetKey(infoSetKey);
      setReplayReport(null);
    }

    function handleResetInfoSet(infoSetKey: string) {
      if (!strategy || !baselineStrategy) {
        return;
      }

      const original = findInfoSet(baselineStrategy, infoSetKey);
      if (!original) {
        return;
      }

      const nextStrategy = setActionProbabilities(
        strategy,
        infoSetKey,
        original.actions.map((action) => ({
          name: action.name,
          probability: action.average_probability,
        })),
      );

      setStrategy(nextStrategy);
      setDirty(true);
      setSelectedInfoSetKey(infoSetKey);
      setReplayReport(null);
    }

    return (
      <section className="workbench-shell">
        <div className="felt-orbit felt-orbit-left" />
        <div className="felt-orbit felt-orbit-right" />

        <WorkbenchHero
          fileCount={files.length}
          engineLabel={engineLabel}
          iterations={strategy ? formatInteger(strategy.iterations) : "0"}
        />

        <section className="command-grid">
          <StrategyFilesPanel
            className="command-panel-files"
            description={
              strategyDirectory === "/"
                ? "Workspace scan across the full workspace root."
                : `Workspace scan rooted at ${strategyDirectory}.`
            }
            files={files}
            selectedPath={selectedPath}
            onRefresh={() =>
              runWithUnsavedChangesGuard(
                "reload the strategy list",
                "Refreshing will rescan the workspace and reload the selected strategy from disk.",
                async () => refreshFiles(),
              )
            }
            onSelect={(file) =>
              runWithUnsavedChangesGuard(
                "load another strategy file",
                `Loading ${file.name} will replace the current strategy in the workbench.`,
                async () => loadStrategy(file.path),
              )
            }
          />

          <SaveVariantPanel
            dirty={dirty}
            savePath={savePath}
            defaultSavePath={defaultSavePath}
            strategyDirectory={strategyDirectory}
            hydrated={hasHydrated}
            disabled={!strategy || !savePath || loading}
            onSavePathChange={setSavePath}
            onSave={() => void handleSave()}
          />

          <ReplayControlPanel
            engineLabel={engineLabel}
            hands={hands}
            seed={seed}
            hydrated={hasHydrated}
            disabled={!strategy || loading}
            onHandsChange={setHands}
            onSeedChange={setSeed}
            onReplay={() =>
              void runWithUnsavedChangesGuard(
                "replay the current strategy",
                "Replay uses the strategy exactly as it exists right now.",
                handleReplay,
              )
            }
          />

          <OptimizeControlPanel
            engineLabel={engineLabel}
            iterations={optimizeIterations}
            hydrated={hasHydrated}
            disabled={!strategy || !selectedPath || loading}
            onIterationsChange={setOptimizeIterations}
            onOptimize={() =>
              void runWithUnsavedChangesGuard(
                "optimize the current strategy",
                "Optimization will continue from the current mix and then reload the result.",
                handleOptimize,
              )
            }
          />
        </section>

        {(error || notice || loading || (isPending && !isDraggingSplit)) && (
          <section className={`status-strip ${error ? "status-strip-error" : ""}`}>
            {error ??
              notice ??
              (loading || (isPending && !isDraggingSplit) ? "Working..." : null)}
          </section>
        )}

        <section className="main-grid">
          <DecisionTreePanel
            strategy={strategy}
            strategyViewAdapter={strategyViewAdapter}
            decisionTree={decisionTree}
            visibleNodeCount={visibleNodeCount}
            expandedNodeIds={expandedNodeIds}
            selectedGroupId={selectedGroupId}
            selectedInfoSetKey={selectedInfoSetKey}
            baselineStrategy={baselineStrategy}
            loadedStrategyLabel={loadedStrategyLabel}
            showCards={showCardsAndPercentages}
            onToggleShowCards={setShowCardsAndPercentages}
            onToggleNode={handleToggleNode}
            onSelectGroup={handleGroupSelection}
            onSelectInfoSet={handleInfoSetSelection}
            onSetActionProbabilities={handleActionProbabilitiesChange}
            onSplitDrag={setIsDraggingSplit}
            onToggleLock={handleInfoSetLockChange}
            onResetInfoSet={handleResetInfoSet}
          />

          <section className="detail-stack">
            {strategy ? (
              <RangeMatrix
                strategy={strategy}
                strategyViewAdapter={strategyViewAdapter}
                group={selectedGroup}
                selectedInfoSetKey={selectedInfoSetKey}
                onSelectInfoSet={(infoSetKey) => {
                  if (!selectedGroup) {
                    return;
                  }
                  setSelectedGroupId(selectedGroup.id);
                  setSelectedInfoSetKey(infoSetKey);
                }}
                onSetActionProbabilities={handleActionProbabilitiesChange}
                onSplitDrag={setIsDraggingSplit}
                onToggleLock={handleInfoSetLockChange}
                onResetInfoSet={handleResetInfoSet}
                baselineStrategy={baselineStrategy}
                showRegrets={showRegretValues}
                onToggleRegrets={setShowRegretValues}
              />
            ) : null}
          </section>
        </section>

        {replayReport ? <ReplayResultsPanel replay={replayReport} /> : null}

        {unsavedChangesPrompt ? (
          <UnsavedChangesDialog
            prompt={unsavedChangesPrompt}
            saveDisabled={!strategy || !savePath}
            busy={loading}
            onChoose={resolveUnsavedChangesPrompt}
          />
        ) : null}
      </section>
    );
  },
);
