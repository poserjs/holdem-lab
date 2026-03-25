"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { KuhnPracticeTable } from "@/components/practice/KuhnPracticeTable";
import {
  applyHeroAction,
  averageUtility,
  canDealNextHand,
  createPracticeSession,
  createStrategyLookup,
  dealNextHand,
  formatDelta,
  getHeroStrategyHint,
  type PracticeSession,
} from "@/lib/kuhn/practice";
import type { StrategyFileEntry, StrategyReport } from "@/lib/strategy-types";

type StrategiesResponse = {
  files: StrategyFileEntry[];
  error?: string;
};

type StrategyResponse = {
  strategy: StrategyReport;
  error?: string;
};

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

function fileStamp(updatedAt: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(updatedAt));
}

function strategyDisplayName(path: string | null): string {
  if (!path) {
    return "No strategy loaded";
  }

  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/\.json$/i, "") || fileName;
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

export function KuhnPractice() {
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [strategy, setStrategy] = useState<StrategyReport | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [targetHands, setTargetHands] = useState("100");
  const [seed, setSeed] = useState("7");
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showHandLog, setShowHandLog] = useState(false);
  const [showStrategyHints, setShowStrategyHints] = useState(false);
  const [topPanelCapHeight, setTopPanelCapHeight] = useState<number | null>(null);
  const commandGridRef = useRef<HTMLElement | null>(null);
  const setupPanelRef = useRef<HTMLDivElement | null>(null);
  const scorePanelRef = useRef<HTMLDivElement | null>(null);

  const strategyLookup = useMemo(
    () => (strategy ? createStrategyLookup(strategy) : null),
    [strategy],
  );

  const selectedLabel = strategyDisplayName(selectedPath);
  const configuredTargetHands = Number(targetHands) || 100;

  const loadStrategy = useCallback(async (path: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const data = await getJson<StrategyResponse>(
        `/api/strategies/content?path=${encodeURIComponent(path)}`,
      );

      if (data.strategy.game !== "kuhn_poker") {
        throw new Error("Practice mode currently supports only kuhn_poker strategies.");
      }

      setStrategy(data.strategy);
      setSelectedPath(path);
      setSession(null);
      setNotice(`Loaded ${path} for practice.`);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load strategy.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshFiles = useCallback(
    async (preferredPath?: string) => {
      setLoading(true);
      setError(null);

      try {
        const data = await getJson<StrategiesResponse>("/api/strategies");
        setFiles(data.files);

        const nextPath =
          preferredPath ??
          (selectedPath && data.files.some((file) => file.path === selectedPath)
            ? selectedPath
            : data.files[0]?.path ?? null);

        if (nextPath) {
          await loadStrategy(nextPath);
        } else {
          setStrategy(null);
          setSelectedPath(null);
          setSession(null);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load strategy files.");
      } finally {
        setLoading(false);
      }
    },
    [loadStrategy, selectedPath],
  );

  useEffect(() => {
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !commandGridRef.current ||
      !setupPanelRef.current ||
      !scorePanelRef.current
    ) {
      return;
    }

    const mediaQuery = window.matchMedia("(max-width: 1100px)");

    const updateCapHeight = () => {
      if (
        mediaQuery.matches ||
        !commandGridRef.current ||
        !setupPanelRef.current ||
        !scorePanelRef.current
      ) {
        setTopPanelCapHeight(null);
        return;
      }

      const gridStyles = window.getComputedStyle(commandGridRef.current);
      const rowGap = Number.parseFloat(gridStyles.rowGap || "0") || 0;
      const nextHeight =
        setupPanelRef.current.getBoundingClientRect().height +
        scorePanelRef.current.getBoundingClientRect().height +
        rowGap;

      setTopPanelCapHeight(Math.ceil(nextHeight));
    };

    updateCapHeight();

    const observer = new ResizeObserver(updateCapHeight);
    observer.observe(commandGridRef.current);
    observer.observe(setupPanelRef.current);
    observer.observe(scorePanelRef.current);
    mediaQuery.addEventListener("change", updateCapHeight);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener("change", updateCapHeight);
    };
  }, []);

  const startSession = useCallback(() => {
    if (!strategyLookup) {
      return;
    }

    const nextSession = createPracticeSession(strategyLookup, {
      seed: Number(seed),
      targetHands: Number(targetHands),
    });

    setSession(nextSession);
    setError(null);
    setNotice(`Session started with ${strategyDisplayName(selectedPath)}.`);
  }, [seed, selectedPath, strategyLookup, targetHands]);

  const handleHeroAction = useCallback(
    (action: "check" | "bet" | "call" | "fold") => {
      if (!strategyLookup) {
        return;
      }

      setSession((current) =>
        current ? applyHeroAction(current, strategyLookup, action) : current,
      );
    },
    [strategyLookup],
  );

  const handleDealNextHand = useCallback(() => {
    if (!strategyLookup) {
      return;
    }

    setSession((current) => (current ? dealNextHand(current, strategyLookup) : current));
  }, [strategyLookup]);

  const activeWarnings = session?.warnings ?? [];
  const heroStrategyHint = useMemo(
    () => getHeroStrategyHint(session?.activeHand ?? null, strategyLookup),
    [session?.activeHand, strategyLookup],
  );
  const cappedPanelStyle = topPanelCapHeight
    ? { maxHeight: `${topPanelCapHeight}px` }
    : undefined;

  return (
    <section className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Kuhn Practice Arena</p>
          <p className="hero-copy">
            Load a saved strategy, sit in the bottom seat, and play a fixed session
            against a robot that samples actions from the strategy you selected.
            The hero alternates between Player 0 and Player 1 across hands so the
            scoreboard is not biased by seat position.
          </p>
        </div>
        <div className="hero-metrics">
          <MetricTile label="Strategy" value={selectedPath ? "Loaded" : "Missing"} />
          <MetricTile
            label="Hands Played"
            value={session ? session.handsCompleted.toString() : "0"}
          />
          <MetricTile
            label="Net Score"
            value={session ? formatDelta(session.heroUtility) : "0"}
            accent
          />
        </div>
      </section>

      <section className="practice-command-grid" ref={commandGridRef}>
        <div className="panel practice-command-panel-files" style={cappedPanelStyle}>
          <div className="panel-heading">
            <div>
              <h2>Strategy Files</h2>
              <p>Choose the robot mix from any saved `kuhn_poker` export in the workspace.</p>
            </div>
            <button className="ghost-button" type="button" onClick={() => void refreshFiles()}>
              Refresh
            </button>
          </div>
          <div className="file-list">
            {files.map((file) => (
              <button
                key={file.path}
                className={`file-row ${selectedPath === file.path ? "file-row-active" : ""}`}
                type="button"
                onClick={() => void loadStrategy(file.path)}
              >
                <span>
                  <span className="file-name">{file.name}</span>
                  <span className="file-path">{file.path}</span>
                </span>
                <span className="file-meta">
                  {file.infoSetCount} infosets • {fileStamp(file.updatedAt)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel practice-command-panel-setup" ref={setupPanelRef}>
          <div className="panel-heading">
            <div>
              <h2>Session Setup</h2>
              <p>Start a fresh match against the loaded strategy and track your result.</p>
            </div>
            <span className="pill">{selectedLabel}</span>
          </div>

          <div className="field-grid">
            <label className="field">
              <span className="field-label">Target Hands</span>
              <input
                className="text-field"
                value={targetHands}
                onChange={(event) => setTargetHands(event.target.value)}
                inputMode="numeric"
              />
            </label>
            <label className="field">
              <span className="field-label">Seed</span>
              <input
                className="text-field"
                value={seed}
                onChange={(event) => setSeed(event.target.value)}
                inputMode="numeric"
              />
            </label>
          </div>

          <button
            className="primary-button"
            type="button"
            onClick={startSession}
            disabled={!strategyLookup || loading}
          >
            {session ? "Restart Session" : "Start Practice"}
          </button>

          <p className="panel-note">
            Loaded strategy: <strong>{selectedLabel}</strong>
          </p>
        </div>

        <div className="panel practice-command-panel-score" ref={scorePanelRef}>
          <div className="panel-heading">
            <div>
              <h2>Session Score</h2>
              <p>Score is measured in Kuhn chip utility across completed hands.</p>
            </div>
            <span className="pill">
              {session ? `${session.handsCompleted}/${session.targetHands}` : "0/0"}
            </span>
          </div>

          <div className="practice-stats-grid">
            <MetricTile
              label="Wins"
              value={session ? session.heroWins.toString() : "0"}
            />
            <MetricTile
              label="Losses"
              value={session ? session.robotWins.toString() : "0"}
            />
            <MetricTile
              label="Average"
              value={session ? averageUtility(session.heroUtility, session.handsCompleted) : "0.00"}
            />
            <MetricTile
              label="Warnings"
              value={activeWarnings.length.toString()}
              accent={activeWarnings.length > 0}
            />
          </div>

          <p className="panel-note">
            Opponent actions are sampled from the selected strategy. If an infoset is
            missing or empty, practice mode falls back to a uniform legal mix and logs
            the warning here.
          </p>

          {activeWarnings.length > 0 && (
            <div className="practice-warning-list">
              {activeWarnings.slice(0, 3).map((warning) => (
                <div key={warning} className="practice-warning-item">
                  {warning}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel practice-command-panel-recent" style={cappedPanelStyle}>
          <div className="panel-heading">
            <div>
              <h2>Recent Hands</h2>
              <p>Newest result first so it is easy to review the last few decisions.</p>
            </div>
          </div>

          <div className="practice-result-list">
            {session?.recentResults.length ? (
              session.recentResults.map((result) => (
                <div key={result.handNumber} className="practice-result-item">
                  <div className="practice-result-row">
                    <span className="practice-result-title">Hand {result.handNumber}</span>
                    <span
                      className={`pill ${
                        result.heroDelta >= 0 ? "" : "pill-warm"
                      }`}
                    >
                      {formatDelta(result.heroDelta)}
                    </span>
                  </div>
                  <p className="practice-result-copy">
                    You held {result.heroCard} as Player {result.heroPlayer}. Robot held{" "}
                    {result.robotCard}. Line: {result.history.join(" -> ") || "root"}.
                  </p>
                  <p className="practice-result-copy">{result.summary}</p>
                </div>
              ))
            ) : (
              <div className="empty-panel">
                Start a session to populate the running hand history.
              </div>
            )}
          </div>
        </div>
      </section>

      {(error || notice || loading) && (
        <section className={`status-strip ${error ? "status-strip-error" : ""}`}>
          {error ?? notice ?? (loading ? "Loading..." : null)}
        </section>
      )}

      <section className="practice-main-grid">
        <KuhnPracticeTable
          hand={session?.activeHand ?? null}
          status={session?.status ?? null}
          targetHands={session?.targetHands ?? configuredTargetHands}
          handsCompleted={session?.handsCompleted ?? 0}
          heroUtility={session?.heroUtility ?? 0}
          showHandLog={showHandLog}
          onShowHandLogChange={setShowHandLog}
          showStrategyHints={showStrategyHints}
          onShowStrategyHintsChange={setShowStrategyHints}
          heroStrategyHint={heroStrategyHint}
          onHeroAction={handleHeroAction}
          onDealNextHand={handleDealNextHand}
          canDealNextHand={session ? canDealNextHand(session) : false}
        />
      </section>
    </section>
  );
}
