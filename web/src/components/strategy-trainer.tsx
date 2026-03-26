"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { StrategyFilesPanel } from "@/components/strategy-files-panel";
import { executeEngineCommand } from "@/lib/engine-client";
import { gameDefinition, gameLabel, type GameId } from "@/lib/game-config";
import { buildStrategyPathSuggestion } from "@/lib/strategy-directory";
import { engineBackendLabel, type EngineBackend } from "@/lib/engine-types";
import { listStrategies } from "@/lib/strategy-storage";
import type { StrategyFileEntry } from "@/lib/strategy-types";
import { useLatestRequest } from "@/lib/use-latest-request";

type StrategyTrainerProps = {
  activeGame: GameId;
  isActive: boolean;
  engineBackend: EngineBackend;
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
};

const integerFormatter = new Intl.NumberFormat("en-US");

function formatInteger(value: number): string {
  return integerFormatter.format(value);
}

function MetricTile({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className={`metric-tile ${accent ? "metric-tile-accent" : ""}`}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  );
}

export function StrategyTrainer({
  activeGame,
  isActive,
  engineBackend,
  strategyDirectory,
  selectedStrategyPath,
  onSelectedStrategyPathChange,
}: StrategyTrainerProps) {
  const activeGameDefinition = gameDefinition(activeGame);
  const defaultOutputPath = buildStrategyPathSuggestion(
    strategyDirectory,
    activeGameDefinition.trainedFileName,
  );
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(selectedStrategyPath);
  const [outputPath, setOutputPath] = useState(defaultOutputPath);
  const [iterations, setIterations] = useState("100000");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { beginRequest, isLatestRequest } = useLatestRequest();
  const hasInitializedRef = useRef(false);
  const activeGameRef = useRef(activeGame);
  const strategyDirectoryRef = useRef(strategyDirectory);
  const selectedPathRef = useRef<string | null>(selectedStrategyPath);
  const previousDefaultOutputPathRef = useRef(defaultOutputPath);
  const wasActiveRef = useRef(isActive);

  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);

  useEffect(() => {
    const previousDefaultOutputPath = previousDefaultOutputPathRef.current;
    previousDefaultOutputPathRef.current = defaultOutputPath;

    setOutputPath((current) => {
      if (!current || current === previousDefaultOutputPath) {
        return defaultOutputPath;
      }

      return current;
    });
  }, [defaultOutputPath]);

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
          currentSelection && nextFiles.some((file) => file.path === currentSelection)
            ? currentSelection
            : nextFiles[0]?.path ?? null;

        selectedPathRef.current = nextSelection;
        setSelectedPath(nextSelection);

        if (nextSelection !== selectedStrategyPath) {
          onSelectedStrategyPathChange(nextSelection);
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(
          loadError instanceof Error ? loadError.message : "Failed to load strategy files.",
        );
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [
      beginRequest,
      activeGame,
      isLatestRequest,
      onSelectedStrategyPathChange,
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
    if (!hasInitializedRef.current || selectedStrategyPath === selectedPathRef.current) {
      return;
    }

    selectedPathRef.current = selectedStrategyPath;
    setSelectedPath(selectedStrategyPath);
  }, [selectedStrategyPath]);

  async function handleTrain() {
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const response = await executeEngineCommand(engineBackend, {
        command: "train",
        game: activeGame,
        path: outputPath,
        iterations: Number(iterations),
      });
      if (response.command !== "train") {
        throw new Error("Unexpected engine response.");
      }

      setOutputPath(response.path);
      await refreshFiles(response.path);
      setNotice(
        `Trained ${formatInteger(Number(iterations))} iterations with ${engineBackendLabel(
          engineBackend,
        )} and wrote ${response.path}.`,
      );
    } catch (trainError) {
      setError(trainError instanceof Error ? trainError.message : "Training failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(file: StrategyFileEntry) {
    selectedPathRef.current = file.path;
    setSelectedPath(file.path);
    setError(null);
    setNotice(`Selected ${file.name}.`);
    onSelectedStrategyPathChange(file.path);
  }

  return (
    <section className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Fresh Strategy Builder</p>
          <p className="hero-copy">
            Train a brand new {gameLabel(activeGame).toLowerCase()} strategy from scratch with
            the selected execution backend, write it into the workspace, and keep the existing
            strategy list visible while you decide where the next export should land.
          </p>
        </div>
        <div className="hero-metrics">
          <MetricTile label="Files" value={files.length.toString()} />
          <MetricTile label="Engine" value={engineBackendLabel(engineBackend)} />
          <MetricTile
            label="Iterations"
            value={formatInteger(Number(iterations) || 0)}
            accent
          />
        </div>
      </section>

      <section className="train-command-grid">
        <StrategyFilesPanel
          className="train-command-panel-files"
          description={
            strategyDirectory === "/"
              ? "Workspace scan across the full workspace root."
              : `Workspace scan rooted at ${strategyDirectory}.`
          }
          files={files}
          selectedPath={selectedPath}
          onRefresh={() => refreshFiles()}
          onSelect={(file) => handleSelect(file)}
        />

        <div className="panel command-panel-train">
          <div className="panel-heading">
            <div>
              <h2>Train</h2>
              <p>Run CFR from scratch and create a new JSON strategy file.</p>
            </div>
            <span className="pill">{engineBackendLabel(engineBackend)}</span>
          </div>

          <label className="field-label" htmlFor="train-iterations">
            Iterations
          </label>
          <input
            id="train-iterations"
            className="text-field"
            value={iterations}
            onChange={(event) => setIterations(event.target.value)}
            inputMode="numeric"
          />

          <label className="field-label" htmlFor="train-output-path">
            Output path
          </label>
          <input
            id="train-output-path"
            className="text-field"
            value={outputPath}
            onChange={(event) => setOutputPath(event.target.value)}
            placeholder={defaultOutputPath}
            spellCheck={false}
          />

          <p className="panel-note">
            The output must stay inside this workspace. Use a relative path like{" "}
            <strong>{`strategies/${activeGameDefinition.trainedFileName}`}</strong> or a
            workspace-root path like{" "}
            <strong>{`/strategies/${activeGameDefinition.trainedFileName}`}</strong>.
          </p>

          <button
            className="primary-button"
            type="button"
            onClick={() => void handleTrain()}
            disabled={!outputPath.trim() || loading}
          >
            Train Strategy
          </button>
        </div>
      </section>

      {(error || notice || loading) && (
        <section className={`status-strip ${error ? "status-strip-error" : ""}`}>
          {error ?? notice ?? (loading ? "Working..." : null)}
        </section>
      )}
    </section>
  );
}
