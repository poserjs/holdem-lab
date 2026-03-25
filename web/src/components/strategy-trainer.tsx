"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { StrategyFilesPanel } from "@/components/strategy-files-panel";
import { buildStrategyPathSuggestion } from "@/lib/strategy-directory";
import type { StrategyFileEntry } from "@/lib/strategy-types";

type StrategiesResponse = {
  files: StrategyFileEntry[];
  error?: string;
};

type TrainResponse = {
  path: string;
  error?: string;
};

type StrategyTrainerProps = {
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
};

const integerFormatter = new Intl.NumberFormat("en-US");

async function getJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? "Request failed.");
  }

  return body;
}

function strategyDisplayName(path: string | null): string {
  if (!path) {
    return "None";
  }

  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/\.json$/i, "") || fileName;
}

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
  strategyDirectory,
  selectedStrategyPath,
  onSelectedStrategyPathChange,
}: StrategyTrainerProps) {
  const defaultOutputPath = buildStrategyPathSuggestion(
    strategyDirectory,
    "kuhn_strategy_trained.json",
  );
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(selectedStrategyPath);
  const [outputPath, setOutputPath] = useState(defaultOutputPath);
  const [iterations, setIterations] = useState("100000");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const hasInitializedRef = useRef(false);
  const strategyDirectoryRef = useRef(strategyDirectory);
  const selectedPathRef = useRef<string | null>(selectedStrategyPath);
  const previousDefaultOutputPathRef = useRef(defaultOutputPath);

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
      setLoading(true);
      setError(null);

      try {
        const data = await getJson<StrategiesResponse>(
          `/api/strategies?directory=${encodeURIComponent(strategyDirectory)}`,
        );
        setFiles(data.files);

        const currentSelection = preferredPath ?? selectedStrategyPath ?? selectedPathRef.current;
        const nextSelection =
          currentSelection && data.files.some((file) => file.path === currentSelection)
            ? currentSelection
            : data.files[0]?.path ?? null;

        selectedPathRef.current = nextSelection;
        setSelectedPath(nextSelection);

        if (nextSelection !== selectedStrategyPath) {
          onSelectedStrategyPathChange(nextSelection);
        }
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : "Failed to load strategy files.",
        );
      } finally {
        setLoading(false);
      }
    },
    [onSelectedStrategyPathChange, selectedStrategyPath, strategyDirectory],
  );

  useEffect(() => {
    if (hasInitializedRef.current) {
      return;
    }

    hasInitializedRef.current = true;
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (!hasInitializedRef.current || strategyDirectoryRef.current === strategyDirectory) {
      return;
    }

    strategyDirectoryRef.current = strategyDirectory;
    void refreshFiles();
  }, [refreshFiles, strategyDirectory]);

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
      const data = await getJson<TrainResponse>("/api/train", {
        method: "POST",
        body: JSON.stringify({
          path: outputPath,
          iterations: Number(iterations),
        }),
      });

      setOutputPath(data.path);
      await refreshFiles(data.path);
      setNotice(
        `Trained ${formatInteger(Number(iterations))} iterations and wrote ${data.path}.`,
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
            Train a brand new Kuhn strategy from scratch with the Rust engine, write it
            into the workspace, and keep the existing strategy list visible while you decide
            where the next export should land.
          </p>
        </div>
        <div className="hero-metrics">
          <MetricTile label="Files" value={files.length.toString()} />
          <MetricTile label="Selected" value={strategyDisplayName(selectedPath)} />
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
            <span className="pill">Fresh run</span>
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
            <strong>strategies/kuhn_strategy.json</strong> or a workspace-root path like{" "}
            <strong>/strategies/kuhn_strategy.json</strong>.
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
