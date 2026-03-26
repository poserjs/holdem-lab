"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Kuhn4pPracticeTable } from "@/components/practice/Kuhn4pPracticeTable";
import { StrategyFilesPanel } from "@/components/strategy-files-panel";
import { PrimaryActionButton } from "@/components/strategy-workbench/primary-action-button";
import { fetchJson } from "@/lib/http";
import {
  applyHeroAction,
  averageUtility,
  canDealNextHand,
  createPracticeSession,
  createStrategyLookup,
  dealNextHand,
  describeHistory,
  formatDelta,
  getHeroStrategyHint,
  type PracticeCardFilter,
  type PracticePlayerFilter,
  type PracticeSession,
} from "@/lib/kuhn_4p/practice";
import type { StrategyFileEntry, StrategyReport } from "@/lib/strategy-types";
import { useLatestRequest } from "@/lib/use-latest-request";

type StrategiesResponse = { files: StrategyFileEntry[] };

type StrategyResponse = { strategy: StrategyReport };

function strategyDisplayName(path: string | null): string {
  if (!path) {
    return "No strategy loaded";
  }

  const fileName = path.split("/").pop() ?? path;
  return fileName.replace(/\.json$/i, "") || fileName;
}

function practicePlayerFilterLabel(filter: PracticePlayerFilter): string {
  if (filter === 0) {
    return "Player 0";
  }

  if (filter === 1) {
    return "Player 1";
  }

  if (filter === 2) {
    return "Player 2";
  }

  if (filter === 3) {
    return "Player 3";
  }

  return "Any player";
}

function practiceCardFilterLabel(filter: PracticeCardFilter): string {
  return filter === "any" ? "Any card" : filter;
}

function practiceFilterSummary(
  playerFilter: PracticePlayerFilter,
  cardFilter: PracticeCardFilter,
): string {
  return `${practicePlayerFilterLabel(playerFilter)} • ${practiceCardFilterLabel(cardFilter)}`;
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

type KuhnFourPlayerPracticeProps = {
  isActive: boolean;
  strategyDirectory: string;
  selectedStrategyPath: string | null;
  onSelectedStrategyPathChange: (path: string | null) => void;
};

export function KuhnFourPlayerPractice({
  isActive,
  strategyDirectory,
  selectedStrategyPath,
  onSelectedStrategyPathChange,
}: KuhnFourPlayerPracticeProps) {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [strategy, setStrategy] = useState<StrategyReport | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [targetHands, setTargetHands] = useState("100");
  const [seed, setSeed] = useState("7");
  const [heroPlayerFilter, setHeroPlayerFilter] = useState<PracticePlayerFilter>("any");
  const [heroCardFilter, setHeroCardFilter] = useState<PracticeCardFilter>("any");
  const [session, setSession] = useState<PracticeSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { beginRequest, isLatestRequest } = useLatestRequest();
  const [showHandLog, setShowHandLog] = useState(false);
  const [showStrategyHints, setShowStrategyHints] = useState(false);
  const [topPanelCapHeight, setTopPanelCapHeight] = useState<number | null>(null);
  const hasInitializedRef = useRef(false);
  const strategyDirectoryRef = useRef(strategyDirectory);
  const selectedPathRef = useRef<string | null>(null);
  const wasActiveRef = useRef(isActive);
  const commandGridRef = useRef<HTMLElement | null>(null);
  const setupPanelRef = useRef<HTMLDivElement | null>(null);
  const scorePanelRef = useRef<HTMLDivElement | null>(null);

  const strategyLookup = useMemo(
    () => (strategy ? createStrategyLookup(strategy) : null),
    [strategy],
  );

  const selectedLabel = strategyDisplayName(selectedPath);
  const configuredTargetHands = Number(targetHands) || 100;
  const configuredFilterSummary = practiceFilterSummary(heroPlayerFilter, heroCardFilter);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);

  const clearLoadedStrategy = useCallback(
    ({ syncSelection = false }: { syncSelection?: boolean } = {}) => {
      selectedPathRef.current = null;
      setStrategy(null);
      setSelectedPath(null);
      setSession(null);

      if (syncSelection) {
        onSelectedStrategyPathChange(null);
      }
    },
    [onSelectedStrategyPathChange],
  );

  const loadStrategy = useCallback(
    async (path: string, { syncSelection = true }: { syncSelection?: boolean } = {}) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const data = await fetchJson<StrategyResponse>(
          `/api/strategies/content?path=${encodeURIComponent(path)}`,
        );
        if (!isLatestRequest(requestId)) {
          return;
        }

        if (data.strategy.game !== "kuhn_4p") {
          throw new Error("Practice mode currently supports only kuhn_4p strategies.");
        }

        selectedPathRef.current = path;
        setStrategy(data.strategy);
        setSelectedPath(path);
        setSession(null);
        setNotice(`Loaded ${path} for practice.`);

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
    [beginRequest, isLatestRequest, onSelectedStrategyPathChange],
  );

  const refreshFiles = useCallback(
    async (preferredPath?: string) => {
      const requestId = beginRequest();
      setLoading(true);
      setError(null);

      try {
        const data = await fetchJson<StrategiesResponse>(
          `/api/strategies?directory=${encodeURIComponent(strategyDirectory)}&game=kuhn_4p`,
        );
        if (!isLatestRequest(requestId)) {
          return;
        }
        setFiles(data.files);

        const currentSelection = preferredPath ?? selectedStrategyPath ?? selectedPathRef.current;
        const nextPath =
          currentSelection && data.files.some((file) => file.path === currentSelection)
            ? currentSelection
            : data.files[0]?.path ?? null;

        if (nextPath) {
          await loadStrategy(nextPath, { syncSelection: nextPath !== selectedStrategyPath });
        } else {
          clearLoadedStrategy({ syncSelection: selectedStrategyPath !== null });
        }
      } catch (loadError) {
        if (!isLatestRequest(requestId)) {
          return;
        }
        setError(loadError instanceof Error ? loadError.message : "Failed to load strategy files.");
      } finally {
        if (isLatestRequest(requestId)) {
          setLoading(false);
        }
      }
    },
    [
      beginRequest,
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

    if (!selectedStrategyPath) {
      clearLoadedStrategy();
      return;
    }

    void loadStrategy(selectedStrategyPath, { syncSelection: false });
  }, [clearLoadedStrategy, loadStrategy, selectedStrategyPath]);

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
      filters: {
        heroPlayer: heroPlayerFilter,
        heroCard: heroCardFilter,
      },
    });

    setSession(nextSession);
    setError(null);
    setNotice(
      `Session started with ${strategyDisplayName(selectedPath)}. Filter: ${configuredFilterSummary}.`,
    );
  }, [
    configuredFilterSummary,
    heroCardFilter,
    heroPlayerFilter,
    seed,
    selectedPath,
    strategyLookup,
    targetHands,
  ]);

  useEffect(() => {
    if (!isActive || loading || !strategyLookup || session) {
      return;
    }

    startSession();
  }, [isActive, loading, session, startSession, strategyLookup]);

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
  const cappedPanelStyle = topPanelCapHeight ? { maxHeight: `${topPanelCapHeight}px` } : undefined;

  return (
    <section className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Kuhn Practice Arena</p>
          <p className="hero-copy">
            Load a saved four-player strategy, sit in the anchored bottom seat, and play one
            seat against three robots that sample actions from the selected profile. The deal
            stream stays seed-driven, and seat rotation follows the configured filter when you
            allow any hero position.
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
        <StrategyFilesPanel
          className="practice-command-panel-files"
          style={cappedPanelStyle}
          description={
            strategyDirectory === "/"
              ? "Choose the robot mix from any saved `kuhn_4p` export in the workspace."
              : `Choose the robot mix from saved \`kuhn_4p\` exports under ${strategyDirectory}.`
          }
          files={files}
          selectedPath={selectedPath}
          onRefresh={() => refreshFiles()}
          onSelect={(file) => loadStrategy(file.path)}
        />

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
            <label className="field">
              <span className="field-label">Hero Player</span>
              <select
                className="text-field"
                value={String(heroPlayerFilter)}
                onChange={(event) => {
                  const value = event.target.value;
                  setHeroPlayerFilter(
                    value === "0"
                      ? 0
                      : value === "1"
                        ? 1
                        : value === "2"
                          ? 2
                          : value === "3"
                            ? 3
                            : "any",
                  );
                }}
              >
                <option value="any">Any player</option>
                <option value="0">Player 0</option>
                <option value="1">Player 1</option>
                <option value="2">Player 2</option>
                <option value="3">Player 3</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Starting Card</span>
              <select
                className="text-field"
                value={heroCardFilter}
                onChange={(event) => {
                  const value = event.target.value;
                  setHeroCardFilter(
                    value === "T" ||
                      value === "J" ||
                      value === "Q" ||
                      value === "K" ||
                      value === "A"
                      ? value
                      : "any",
                  );
                }}
              >
                <option value="any">Any card</option>
                <option value="T">T</option>
                <option value="J">J</option>
                <option value="Q">Q</option>
                <option value="K">K</option>
                <option value="A">A</option>
              </select>
            </label>
          </div>

          <PrimaryActionButton
            hydrated={hasHydrated}
            label={session ? "Restart Session" : "Start Practice"}
            disabled={!strategyLookup || loading}
            onClick={startSession}
          />

          <p className="panel-note">
            Loaded strategy: <strong>{selectedLabel}</strong>. Practice filter:{" "}
            <strong>
              {session
                ? practiceFilterSummary(session.filters.heroPlayer, session.filters.heroCard)
                : configuredFilterSummary}
            </strong>.
            The seed still drives the full sequence; non-matching hands are skipped.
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
            <MetricTile label="Wins" value={session ? session.heroWins.toString() : "0"} />
            <MetricTile label="Losses" value={session ? session.robotWins.toString() : "0"} />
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
            Opponent actions are sampled from the selected strategy. If an infoset is missing or
            empty, practice mode falls back to a uniform legal mix and logs the warning here.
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
              session.recentResults.map((result) => {
                const heroCard = result.cards[result.heroPlayer];
                const opponentCards = result.cards
                  .map((card, player) => ({ card, player }))
                  .filter((entry) => entry.player !== result.heroPlayer)
                  .map((entry) => `P${entry.player} ${entry.card}`)
                  .join(", ");

                return (
                  <div key={result.handNumber} className="practice-result-item">
                    <div className="practice-result-row">
                      <span className="practice-result-title">Hand {result.handNumber}</span>
                      <span className={`pill ${result.heroDelta >= 0 ? "" : "pill-warm"}`}>
                        {formatDelta(result.heroDelta)}
                      </span>
                    </div>
                    <p className="practice-result-copy">
                      You held {heroCard} as Player {result.heroPlayer}. Opponents showed{" "}
                      {opponentCards}. Line: {describeHistory(result.history)}.
                    </p>
                    <p className="practice-result-copy">{result.summary}</p>
                  </div>
                );
              })
            ) : (
              <div className="empty-panel">Start a session to populate the running hand history.</div>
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
        <Kuhn4pPracticeTable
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
