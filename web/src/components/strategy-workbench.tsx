"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

import type {
  ReplayReport,
  StrategyDecisionGroup,
  StrategyFileEntry,
  StrategyInfoSetReport,
  StrategyReport,
} from "@/lib/strategy-types";
import {
  actionTone,
  buildDecisionGroups,
  buildDecisionTree,
  describeHistory,
  describePlayer,
  findInfoSet,
  formatPercent,
  formatUtility,
  parseInfoSetKey,
  setActionProbability,
  setInfoSetLocked,
  sortActionsLeastToMostAggressive,
} from "@/lib/strategy-utils";
import type { StrategyHistoryTreeNode } from "@/lib/strategy-utils";

type StrategiesResponse = {
  files: StrategyFileEntry[];
  error?: string;
};

type StrategyResponse = {
  strategy: StrategyReport;
  error?: string;
};

type SaveResponse = {
  path: string;
  error?: string;
};

type ReplayResponse = {
  replay: ReplayReport;
  error?: string;
};

type OptimizeResponse = {
  path: string;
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

function infoSetMixLabel(infoSet: StrategyInfoSetReport): string {
  return infoSet.actions
    .map(
      (action) =>
        `${action.name.slice(0, 1).toUpperCase()} ${Math.round(action.average_probability * 100)}`,
    )
    .join(" / ");
}

function formatRegret(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

function actionPercent(
  actions: StrategyInfoSetReport["actions"] | undefined,
  name: "bet" | "call" | "check",
): string {
  const action = actions?.find((item) => item.name === name);
  return action ? formatPercent(action.average_probability) : "—";
}

function filterTreeNodes(
  nodes: StrategyHistoryTreeNode[],
  query: string,
): StrategyHistoryTreeNode[] {
  if (!query) {
    return nodes;
  }

  return nodes.flatMap((node) => {
    const childMatches = filterTreeNodes(node.children, query);
    const nodeMatches =
      node.label.toLowerCase().includes(query) ||
      node.pathLabel.toLowerCase().includes(query) ||
      node.infoSetKeys.some((infoSetKey) => infoSetKey.toLowerCase().includes(query)) ||
      node.cards.some((card) => card.toLowerCase().includes(query));

    if (!nodeMatches && childMatches.length === 0) {
      return [];
    }

    return [
      {
        ...node,
        children: childMatches,
      },
    ];
  });
}

function countTreeNodes(nodes: StrategyHistoryTreeNode[]): number {
  return nodes.reduce((count, node) => count + 1 + countTreeNodes(node.children), 0);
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

function SwitchToggle({
  checked,
  onToggle,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
}) {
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

function DecisionTreeNode({
  node,
  strategy,
  depth,
  forceExpanded,
  expandedNodeIds,
  selectedGroupId,
  selectedInfoSetKey,
  onToggleNode,
  onSelectGroup,
  onSelectInfoSet,
  showCards,
}: {
  node: StrategyHistoryTreeNode;
  strategy: StrategyReport;
  depth: number;
  forceExpanded: boolean;
  expandedNodeIds: Set<string>;
  selectedGroupId: string | null;
  selectedInfoSetKey: string | null;
  onToggleNode: (nodeId: string) => void;
  onSelectGroup: (group: StrategyDecisionGroup) => void;
  onSelectInfoSet: (group: StrategyDecisionGroup, infoSetKey: string) => void;
  showCards: boolean;
}) {
  const active = selectedGroupId === node.id;
  const isExpanded = forceExpanded || expandedNodeIds.has(node.id);
  const hasChildren = node.children.length > 0;

  return (
    <div className="tree-node" style={{ paddingLeft: `${depth * 0.95}rem` }}>
      <div className={`tree-node-row ${active ? "tree-node-row-active" : ""}`}>
        <button
          className={`tree-toggle ${!hasChildren ? "tree-toggle-static" : ""}`}
          type="button"
          onClick={() => hasChildren && onToggleNode(node.id)}
        >
          {hasChildren ? (isExpanded ? "−" : "+") : "•"}
        </button>
        <button
          className="tree-node-trigger"
          type="button"
          onClick={() => onSelectGroup(node)}
        >
          <span>
            <span className="tree-node-title">
              {node.history === "root" ? "Root" : node.branchLabel}
            </span>
            <span className="tree-node-meta">
              {node.pathLabel} • {node.cards.length} cards
            </span>
          </span>
          <span className="tree-node-history">{node.history ?? "unknown"}</span>
        </button>
      </div>

      {isExpanded ? (
        <div className="tree-node-body">
          {showCards && node.infoSetKeys.length > 0 ? (
            <div className="tree-leaf-list">
              {node.infoSetKeys.map((infoSetKey) => {
                const infoSet = findInfoSet(strategy, infoSetKey);
                if (!infoSet) {
                  return null;
                }

                const parsed = parseInfoSetKey(infoSetKey);
                const rowMeta = `Bet ${actionPercent(infoSet.actions, "bet")} • Call ${actionPercent(infoSet.actions, "call")} • Check ${actionPercent(infoSet.actions, "check")}`;
                const selected = selectedInfoSetKey === infoSetKey;

                return (
                  <button
                    key={infoSetKey}
                    className={`info-set-button ${selected ? "info-set-button-active" : ""} ${infoSet.locked ? "info-set-button-locked" : ""}`}
                    type="button"
                    onClick={() => onSelectInfoSet(node, infoSetKey)}
                  >
                    <span className="info-set-card">{parsed.card ?? "?"}</span>
                    <span className="info-set-copy">
                      <span className="info-set-line">
                        <span className="info-set-key">{parsed.card ?? "?"}</span>
                        {infoSet.locked ? (
                          <span className="pill pill-locked">Locked</span>
                        ) : null}
                      </span>
                      <span className="info-set-meta">{rowMeta}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {node.children.map((child) => (
            <DecisionTreeNode
              key={child.id}
              node={child}
              strategy={strategy}
              depth={depth + 1}
              forceExpanded={forceExpanded}
              expandedNodeIds={expandedNodeIds}
              selectedGroupId={selectedGroupId}
              selectedInfoSetKey={selectedInfoSetKey}
              onToggleNode={onToggleNode}
              onSelectGroup={onSelectGroup}
              onSelectInfoSet={onSelectInfoSet}
              showCards={showCards}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RangeMatrix({
  strategy,
  group,
  selectedInfoSetKey,
  onSelectInfoSet,
  showRegrets,
  onToggleRegrets,
}: {
  strategy: StrategyReport;
  group: StrategyDecisionGroup | null;
  selectedInfoSetKey: string | null;
  onSelectInfoSet: (infoSetKey: string) => void;
  showRegrets: boolean;
  onToggleRegrets: (checked: boolean) => void;
}) {
  if (!group) {
    return (
      <div className="empty-panel">
        Select a decision spot in the tree to inspect its range view.
      </div>
    );
  }

  const rowInfoSets = group.cards.map((card) => {
    const infoSetKey =
      group.infoSetKeys.find((candidate) => parseInfoSetKey(candidate).card === card) ?? null;
    return {
      card,
      infoSet: findInfoSet(strategy, infoSetKey),
    };
  });

  return (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Decision Table</h2>
          <p>
            {describePlayer(group.player, strategy.players)} • {describeHistory(group.history)}
          </p>
        </div>
        <span className="pill">{rowInfoSets.length} card rows</span>
      </div>

      <div className="decision-table-shell">
        <table className="decision-table">
          <thead>
            <tr>
              <th>Card</th>
              <th>Action mix</th>
            </tr>
          </thead>
          <tbody>
            {rowInfoSets.map(({ card, infoSet }) => {
              const selected = infoSet?.key === selectedInfoSetKey;
              const sortedActions = infoSet
                ? sortActionsLeastToMostAggressive(infoSet.actions)
                : [];
              const locked = infoSet?.locked ?? false;

              return (
                <tr
                  key={card}
                  className={`${selected ? "decision-row-selected" : ""} ${locked ? "decision-row-locked" : ""}`}
                >
                  <th scope="row" className="decision-card-cell">
                    <span className="decision-card-pill">{card}</span>
                  </th>
                  <td className="decision-actions-cell">
                    {infoSet ? (
                      <button
                        className={`decision-cell-button ${selected ? "decision-cell-button-selected" : ""} ${locked ? "decision-cell-button-locked" : ""}`}
                        type="button"
                        onClick={() => onSelectInfoSet(infoSet.key)}
                      >
                        <span className="decision-row-body">
                          <span className="decision-bar" aria-hidden>
                            {sortedActions.map((action) => (
                              <span
                                key={action.name}
                                className="decision-bar-segment"
                                style={{
                                  width: `${Math.max(action.average_probability * 100, 0)}%`,
                                  backgroundColor: actionTone(action.name),
                                }}
                              >
                                {action.average_probability >= 0.16 ? (
                                  <span className="decision-bar-label">
                                    {action.name} {formatPercent(action.average_probability)}
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </span>
                          <span className="decision-summary-line">
                            <span className="decision-summary">{infoSetMixLabel(infoSet)}</span>
                            {locked ? <span className="pill pill-locked">Locked</span> : null}
                          </span>
                          {showRegrets ? (
                            <span className="matrix-regrets">
                              {sortedActions
                                .map(
                                  (action) =>
                                    `${action.name}: ${formatRegret(action.cumulative_regret)}`,
                                )
                                .join(" / ")}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    ) : (
                      <span className="decision-empty">No data for this card.</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="panel-note">
        Each row shows the acting player&apos;s private card at the selected node. The
        split bar allocates space by action probability, so wider sections mean the
        action is taken more often.
        <label className="matrix-toggle">
          <span>Show regrets</span>
          <SwitchToggle checked={showRegrets} onToggle={onToggleRegrets} />
        </label>
      </p>
    </div>
  );
}

function ReplayPanel({ replay }: { replay: ReplayReport | null }) {
  if (!replay) {
    return (
      <div className="empty-panel">
        Run replay to compare the loaded strategy against sampled outcomes.
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <div>
          <h2>Replay Result</h2>
          <p>
            {replay.hands.toLocaleString()} hands • seed {replay.seed}
          </p>
        </div>
        <span className="pill">Rust replay engine</span>
      </div>

      <div className="result-grid">
        {replay.players.map((player, index) => (
          <div key={player} className="result-card">
            <h3>{player}</h3>
            <MetricTile
              label="Saved EV"
              value={formatUtility(replay.saved_expected_utilities[index] ?? 0)}
            />
            <MetricTile
              label="Exact EV"
              value={formatUtility(replay.exact_expected_utilities[index] ?? 0)}
              accent
            />
            <MetricTile
              label="Sample Avg"
              value={formatUtility(replay.simulated_average_utilities[index] ?? 0)}
            />
            <MetricTile
              label="Sample Total"
              value={formatUtility(replay.simulated_total_utilities[index] ?? 0)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function StrategyWorkbench() {
  const [hasMounted, setHasMounted] = useState(false);
  const [files, setFiles] = useState<StrategyFileEntry[]>([]);
  const [strategy, setStrategy] = useState<StrategyReport | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [savePath, setSavePath] = useState("");
  const [optimizeInputPath, setOptimizeInputPath] = useState("");
  const [optimizeOutputPath, setOptimizeOutputPath] = useState("");
  const [optimizeIterations, setOptimizeIterations] = useState("100000");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedInfoSetKey, setSelectedInfoSetKey] = useState<string | null>(null);
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());
  const [showRegretValues, setShowRegretValues] = useState(false);
  const [showCardsAndPercentages, setShowCardsAndPercentages] = useState(true);
  const [hands, setHands] = useState("100000");
  const [seed, setSeed] = useState("7");
  const [replay, setReplay] = useState<ReplayReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [isPending, startTransition] = useTransition();
  const selectedPathRef = useRef<string | null>(null);

  const deferredFilterQuery = useDeferredValue(filterQuery);
  const decisionGroups = useMemo(() => buildDecisionGroups(strategy), [strategy]);
  const decisionTree = useMemo(() => buildDecisionTree(strategy), [strategy]);
  const selectedGroup =
    decisionGroups.find((group) => group.id === selectedGroupId) ?? decisionGroups[0] ?? null;
  const selectedInfoSet = findInfoSet(strategy, selectedInfoSetKey);
  const normalizedQuery = deferredFilterQuery.trim().toLowerCase();
  const filteredTree = useMemo(
    () => filterTreeNodes(decisionTree, normalizedQuery),
    [decisionTree, normalizedQuery],
  );
  const visibleNodeCount = countTreeNodes(filteredTree);
  const filterActive = normalizedQuery.length > 0;

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    selectedPathRef.current = selectedPath;
  }, [selectedPath]);

  const loadStrategy = useCallback(
    async (path: string) => {
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const data = await getJson<StrategyResponse>(
          `/api/strategies/content?path=${encodeURIComponent(path)}`,
        );
        const rootId = buildDecisionTree(data.strategy)[0]?.id;
        startTransition(() => {
          setStrategy(data.strategy);
          setSelectedPath(path);
          setSavePath(path);
          setOptimizeInputPath(path);
          setOptimizeOutputPath(path);
          setOptimizeIterations((current) => current || data.strategy.iterations.toString());
          setExpandedNodeIds(new Set(rootId ? [rootId] : []));
          setReplay(null);
          setDirty(false);
        });
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load strategy.");
      } finally {
        setLoading(false);
      }
    },
    [startTransition],
  );

  const refreshFiles = useCallback(
    async (preferredPath?: string) => {
      setError(null);

      try {
        const data = await getJson<StrategiesResponse>("/api/strategies");
        setFiles(data.files);

        const currentSelection = selectedPathRef.current;
        const nextSelection =
          preferredPath ??
          (currentSelection && data.files.some((file) => file.path === currentSelection)
            ? currentSelection
            : data.files[0]?.path ?? null);

        if (nextSelection) {
          await loadStrategy(nextSelection);
        } else {
          setStrategy(null);
          setSelectedPath(null);
          setSavePath("");
          setOptimizeInputPath("");
          setOptimizeOutputPath("");
          setOptimizeIterations("100000");
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load files.");
      }
    },
    [loadStrategy],
  );

  useEffect(() => {
    void refreshFiles();
  }, [refreshFiles]);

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

  async function handleSave() {
    if (!strategy) {
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const data = await getJson<SaveResponse>("/api/strategies/save", {
        method: "POST",
        body: JSON.stringify({
          path: savePath,
          strategy,
        }),
      });

      await refreshFiles(data.path);
      setNotice(`Saved to ${data.path}`);
      setDirty(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save strategy.");
    } finally {
      setLoading(false);
    }
  }

  async function handleReplay() {
    if (!strategy) {
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const data = await getJson<ReplayResponse>("/api/replay", {
        method: "POST",
        body: JSON.stringify({
          hands: Number(hands),
          seed: Number(seed),
          strategy,
        }),
      });
      setReplay(data.replay);
      setNotice("Replay finished.");
    } catch (replayError) {
      setError(replayError instanceof Error ? replayError.message : "Replay failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleOptimize() {
    if (!strategy) {
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const data = await getJson<OptimizeResponse>("/api/optimize", {
        method: "POST",
        body: JSON.stringify({
          inputPath: optimizeInputPath,
          outputPath: optimizeOutputPath,
          iterations: Number(optimizeIterations),
          strategy,
        }),
      });

      await refreshFiles(data.path);
      setNotice(`Optimized and reloaded ${data.path}`);
      setDirty(false);
    } catch (optimizeError) {
      setError(
        optimizeError instanceof Error ? optimizeError.message : "Optimization failed.",
      );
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

  function handleProbabilityChange(actionName: string, value: string) {
    if (!strategy || !selectedInfoSet) {
      return;
    }

    const actionIndex = selectedInfoSet.actions.findIndex(
      (action) => action.name === actionName,
    );
    if (actionIndex === -1) {
      return;
    }

    const nextStrategy = setActionProbability(
      strategy,
      selectedInfoSet.key,
      actionIndex,
      Number(value) / 100,
    );

    startTransition(() => {
      setStrategy(nextStrategy);
      setDirty(true);
    });
  }

  function handleLockedChange(locked: boolean) {
    if (!strategy || !selectedInfoSet) {
      return;
    }

    const nextStrategy = setInfoSetLocked(strategy, selectedInfoSet.key, locked);

    startTransition(() => {
      setStrategy(nextStrategy);
      setDirty(true);
    });
  }

  if (!hasMounted) {
    return (
      <main className="workbench-shell">
        <div className="felt-orbit felt-orbit-left" />
        <div className="felt-orbit felt-orbit-right" />

        <section className="hero-band">
          <div>
            <p className="eyebrow">Hold&apos;em Strategy Lab</p>
            <p className="hero-copy">
              Load any saved JSON strategy from this workspace, inspect its decision
              tree, tune action probabilities with sliders, save a new variant,
              optimize it with another CFR pass, and replay it through the existing
              Rust engine.
            </p>
          </div>
          <div className="hero-metrics">
            <MetricTile label="Files" value="0" />
            <MetricTile label="Infosets" value="0" />
            <MetricTile label="Iterations" value="0" accent />
          </div>
        </section>

        <section className="command-grid">
          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Strategy Files</h2>
                <p>Workspace scan across `artifacts/` and any other subdirectory.</p>
              </div>
            </div>
            <div className="empty-panel">Loading strategy files...</div>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Save Variant</h2>
                <p>Overwrite the current file or write a new JSON alongside it.</p>
              </div>
            </div>
            <label className="field-label" htmlFor="save-path-loading">
              Target path
            </label>
            <input
              id="save-path-loading"
              className="text-field"
              value=""
              readOnly
              placeholder="artifacts/kuhn_strategy_variant.json"
            />
            <button className="primary-button" type="button" disabled>
              Save Strategy
            </button>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Replay</h2>
                <p>Run the currently edited strategy through the Rust replay command.</p>
              </div>
            </div>
            <div className="field-grid">
              <label className="field">
                <span className="field-label">Hands</span>
                <input className="text-field" value="100000" readOnly />
              </label>
              <label className="field">
                <span className="field-label">Seed</span>
                <input className="text-field" value="7" readOnly />
              </label>
            </div>
            <button className="primary-button" type="button" disabled>
              Replay Current Strategy
            </button>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Optimize</h2>
                <p>Run CFR from the currently edited strategy and overwrite the file.</p>
              </div>
            </div>
            <label className="field">
              <span className="field-label">Input path</span>
              <input className="text-field" value="" readOnly />
            </label>
            <label className="field">
              <span className="field-label">Output path</span>
              <input className="text-field" value="" readOnly />
            </label>
            <label className="field-label" htmlFor="optimize-iterations-loading">
              Iterations
            </label>
            <input
              id="optimize-iterations-loading"
              className="text-field"
              value="100000"
              readOnly
            />
            <button className="primary-button" type="button" disabled>
              Optimize Current Strategy
            </button>
          </div>
        </section>

        <section className="main-grid">
          <aside className="panel explorer-panel">
            <div className="panel-heading">
              <div>
                <h2>Decision Tree</h2>
                <p>Navigate by history depth, then drill into specific card nodes.</p>
              </div>
              <span className="pill">0 nodes</span>
            </div>
            <div className="empty-panel">Loading strategy tree...</div>
          </aside>

          <section className="detail-stack">
            <div className="empty-panel">
              Loading selected information set...
            </div>
            <div className="empty-panel">Loading range matrix...</div>
            <div className="empty-panel">Loading replay panel...</div>
          </section>
        </section>
      </main>
    );
  }

  return (
    <main className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Hold&apos;em Strategy Lab</p>
          <p className="hero-copy">
            Load any saved JSON strategy from this workspace, inspect its decision
            tree, tune action probabilities with sliders, save a new variant,
            optimize it with another CFR pass, and replay it through the existing
            Rust engine.
          </p>
        </div>
        <div className="hero-metrics">
          <MetricTile label="Files" value={files.length.toString()} />
          <MetricTile
            label="Infosets"
            value={strategy ? strategy.info_sets.length.toString() : "0"}
          />
          <MetricTile
            label="Iterations"
            value={strategy ? strategy.iterations.toLocaleString() : "0"}
            accent
          />
        </div>
      </section>

      <section className="command-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Strategy Files</h2>
              <p>Workspace scan across `artifacts/` and any other subdirectory.</p>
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

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Save Variant</h2>
              <p>Overwrite the current file or write a new JSON alongside it.</p>
            </div>
            <span className={`pill ${dirty ? "pill-warm" : ""}`}>
              {dirty ? "Unsaved edits" : "Synced"}
            </span>
          </div>
          <label className="field-label" htmlFor="save-path">
            Target path
          </label>
          <input
            id="save-path"
            className="text-field"
            value={savePath}
            onChange={(event) => setSavePath(event.target.value)}
            placeholder="artifacts/kuhn_strategy_variant.json"
          />
          <button
            className="primary-button"
            type="button"
            onClick={() => void handleSave()}
            disabled={!strategy || !savePath || loading}
          >
            Save Strategy
          </button>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Replay</h2>
              <p>Run the currently edited strategy through the Rust replay command.</p>
            </div>
            <span className="pill">Exact + sampled</span>
          </div>
          <div className="field-grid">
            <label className="field">
              <span className="field-label">Hands</span>
              <input
                className="text-field"
                value={hands}
                onChange={(event) => setHands(event.target.value)}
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
            onClick={() => void handleReplay()}
            disabled={!strategy || loading}
          >
            Replay Current Strategy
          </button>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Optimize</h2>
              <p>Run CFR from the currently edited strategy, save it, and reload it.</p>
            </div>
            <span className="pill">Starts from current mix</span>
          </div>
          <label className="field">
            <span className="field-label">Input path</span>
            <input
              className="text-field"
              value={optimizeInputPath}
              onChange={(event) => setOptimizeInputPath(event.target.value)}
              placeholder="artifacts/kuhn_strategy.json"
            />
          </label>
          <label className="field">
            <span className="field-label">Output path</span>
            <input
              className="text-field"
              value={optimizeOutputPath}
              onChange={(event) => setOptimizeOutputPath(event.target.value)}
              placeholder="artifacts/kuhn_strategy.json"
            />
          </label>
          <label className="field-label" htmlFor="optimize-iterations">
            Iterations
          </label>
          <input
            id="optimize-iterations"
            className="text-field"
            value={optimizeIterations}
            onChange={(event) => setOptimizeIterations(event.target.value)}
            inputMode="numeric"
          />
          <button
            className="primary-button"
            type="button"
            onClick={() => void handleOptimize()}
            disabled={!strategy || !optimizeInputPath || !optimizeOutputPath || loading}
          >
            Optimize Current Strategy
          </button>
        </div>
      </section>

      {(error || notice || loading || isPending) && (
        <section className={`status-strip ${error ? "status-strip-error" : ""}`}>
          {error ?? notice ?? (loading || isPending ? "Working..." : null)}
        </section>
      )}

      <section className="main-grid">
        <aside className="panel explorer-panel">
          <div className="panel-heading">
            <div>
              <h2>Decision Tree</h2>
              <p>Navigate by history depth, then drill into specific card nodes.</p>
            </div>
            <div className="panel-heading-controls">
              <span className="pill">{visibleNodeCount} nodes</span>
              <label className="matrix-toggle">
                <span>Show cards</span>
                <SwitchToggle
                  checked={showCardsAndPercentages}
                  onToggle={setShowCardsAndPercentages}
                />
              </label>
            </div>
          </div>

          <label className="field-label" htmlFor="tree-filter">
            Filter by history, card, or key
          </label>
          <input
            id="tree-filter"
            className="text-field"
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
            placeholder="root | check | bet | K"
          />

          <div className="tree-scroll">
            {strategy && filteredTree.length > 0 ? (
              filteredTree.map((node) => (
                <DecisionTreeNode
                  key={node.id}
                  node={node}
                  strategy={strategy}
                  depth={0}
                  forceExpanded={filterActive}
                  expandedNodeIds={expandedNodeIds}
                  selectedGroupId={selectedGroupId}
                  selectedInfoSetKey={selectedInfoSetKey}
                  onToggleNode={handleToggleNode}
                  onSelectGroup={handleGroupSelection}
                  onSelectInfoSet={handleInfoSetSelection}
                  showCards={showCardsAndPercentages}
                />
              ))
            ) : (
              <div className="empty-panel">
                {strategy
                  ? "No decision nodes match the current filter."
                  : "Load a strategy file to explore the tree."}
              </div>
            )}
          </div>
        </aside>

        <section className="detail-stack">
          <div className="panel">
            <div className="panel-heading">
              <div>
                <h2>Selected Information Set</h2>
                <p>
                  {selectedInfoSet
                    ? `${describePlayer(selectedInfoSet.player, strategy?.players ?? [])} • ${selectedInfoSet.key}`
                    : "Choose a leaf in the tree or any matrix cell."}
                </p>
              </div>
              {selectedInfoSet && (
                <div className="panel-heading-controls">
                  <span className={`pill ${selectedInfoSet.locked ? "pill-locked" : ""}`}>
                    {selectedInfoSet.locked
                      ? "Locked during optimize"
                      : "Editable during optimize"}
                  </span>
                  <span className="pill">
                    {selectedInfoSet.visits.toLocaleString()} trainer visits
                  </span>
                  <label className="matrix-toggle">
                    <span>Lock infoset</span>
                    <SwitchToggle
                      checked={selectedInfoSet.locked}
                      onToggle={handleLockedChange}
                    />
                  </label>
                </div>
              )}
            </div>

            {selectedInfoSet ? (
              <div className="slider-stack">
                {selectedInfoSet.locked ? (
                  <div className="locked-banner">
                    CFR optimize will keep this infoset&apos;s current action mix fixed.
                  </div>
                ) : null}
                {sortActionsLeastToMostAggressive(selectedInfoSet.actions).map((action) => (
                  <label
                    key={action.name}
                    className={`slider-card ${selectedInfoSet.locked ? "slider-card-locked" : ""}`}
                  >
                    <div className="slider-head">
                      <span
                        className="action-dot"
                        style={{ backgroundColor: actionTone(action.name) }}
                      />
                      <span className="slider-title">{action.name}</span>
                      <span className="slider-value">
                        {formatPercent(action.average_probability)}
                      </span>
                    </div>
                    <input
                      className="probability-slider"
                      type="range"
                      min="0"
                      max="100"
                      step="0.1"
                      value={(action.average_probability * 100).toFixed(1)}
                      onChange={(event) =>
                        handleProbabilityChange(action.name, event.target.value)
                      }
                    />
                    <div className="slider-foot">
                      <span>Normalized probability</span>
                      <span>
                        Regret {action.cumulative_regret >= 0 ? "+" : ""}
                        {action.cumulative_regret.toFixed(2)}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="empty-panel">
                The slider editor appears once you select a concrete card node.
              </div>
            )}
          </div>

          {strategy ? (
            <RangeMatrix
              strategy={strategy}
              group={selectedGroup}
              selectedInfoSetKey={selectedInfoSetKey}
              onSelectInfoSet={(infoSetKey) => {
                if (!selectedGroup) {
                  return;
                }
                setSelectedGroupId(selectedGroup.id);
                setSelectedInfoSetKey(infoSetKey);
              }}
              showRegrets={showRegretValues}
              onToggleRegrets={setShowRegretValues}
            />
          ) : null}

          <ReplayPanel replay={replay} />
        </section>
      </section>
    </main>
  );
}
