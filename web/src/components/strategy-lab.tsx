"use client";

import { useRef, useState, useSyncExternalStore } from "react";

import { KuhnPractice } from "@/components/practice/kuhn-practice";
import { KuhnThreePlayerPractice } from "@/components/practice/kuhn-3p-practice";
import { KuhnFourPlayerPractice } from "@/components/practice/kuhn-4p-practice";
import { StrategyTrainer } from "@/components/strategy-trainer";
import {
  DEFAULT_GAME_ID,
  GAME_OPTIONS,
  gameDefinition,
  gameLabel,
  normalizeGameId,
  type GameId,
} from "@/lib/game-config";
import {
  persistExecutionBackend,
  readStoredExecutionBackend,
  subscribeToStoredExecutionBackend,
} from "@/lib/execution-backend";
import { normalizeStrategyDirectory } from "@/lib/strategy-directory";
import {
  DEFAULT_ENGINE_BACKEND,
  ENGINE_BACKEND_OPTIONS,
  engineBackendLabel,
  type EngineBackend,
} from "@/lib/engine-types";
import {
  StrategyWorkbench,
  type StrategyWorkbenchHandle,
} from "@/components/strategy-workbench";

type LabTab = "train" | "explore" | "practice" | "settings";

const ACTIVE_GAME_STORAGE_KEY = "holdem-cfr-kuhn.active-game";
const ACTIVE_GAME_STORAGE_EVENT = "holdem-cfr-kuhn:active-game";
const STRATEGY_DIRECTORY_STORAGE_KEY_PREFIX = "holdem-cfr-kuhn.strategy-directory";
const STRATEGY_DIRECTORY_STORAGE_EVENT = "holdem-cfr-kuhn:strategy-directory";

function strategyDirectoryStorageKey(game: GameId): string {
  return `${STRATEGY_DIRECTORY_STORAGE_KEY_PREFIX}.${game}`;
}

function readStoredActiveGame(): GameId {
  if (typeof window === "undefined") {
    return DEFAULT_GAME_ID;
  }

  const stored = window.localStorage.getItem(ACTIVE_GAME_STORAGE_KEY);
  return stored ? normalizeGameId(stored) : DEFAULT_GAME_ID;
}

function subscribeToStoredActiveGame(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorageChange = () => onStoreChange();
  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(ACTIVE_GAME_STORAGE_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(ACTIVE_GAME_STORAGE_EVENT, handleStorageChange);
  };
}

function persistActiveGame(game: GameId) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(ACTIVE_GAME_STORAGE_KEY, game);
  window.dispatchEvent(new Event(ACTIVE_GAME_STORAGE_EVENT));
}

function readStoredStrategyDirectory(game: GameId): string {
  if (typeof window === "undefined") {
    return gameDefinition(game).defaultStrategyDirectory;
  }

  return normalizeStrategyDirectory(
    window.localStorage.getItem(strategyDirectoryStorageKey(game)) ??
      gameDefinition(game).defaultStrategyDirectory,
  );
}

function subscribeToStoredStrategyDirectory(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorageChange = () => onStoreChange();
  window.addEventListener("storage", handleStorageChange);
  window.addEventListener(STRATEGY_DIRECTORY_STORAGE_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener("storage", handleStorageChange);
    window.removeEventListener(STRATEGY_DIRECTORY_STORAGE_EVENT, handleStorageChange);
  };
}

function persistStrategyDirectory(game: GameId, directory: string) {
  if (typeof window === "undefined") {
    return;
  }

  const normalizedDirectory = normalizeStrategyDirectory(directory);
  window.localStorage.setItem(strategyDirectoryStorageKey(game), normalizedDirectory);
  window.dispatchEvent(new Event(STRATEGY_DIRECTORY_STORAGE_EVENT));
}

function subscribeToHydrationState(): () => void {
  return () => {};
}

function StrategySettings({
  activeGame,
  draftGame,
  activeDirectory,
  draftDirectory,
  activeExecutionBackend,
  draftExecutionBackend,
  onApplyGame,
  onApply,
  onDraftGameChange,
  onDraftDirectoryChange,
  onDraftExecutionBackendChange,
  onApplyExecutionBackend,
  onResetGame,
  onResetExecutionBackend,
  onReset,
}: {
  activeGame: GameId;
  draftGame: GameId;
  activeDirectory: string;
  draftDirectory: string;
  activeExecutionBackend: EngineBackend;
  draftExecutionBackend: EngineBackend;
  onApplyGame: () => void;
  onApply: () => void;
  onDraftGameChange: (value: GameId) => void;
  onDraftDirectoryChange: (value: string) => void;
  onDraftExecutionBackendChange: (value: EngineBackend) => void;
  onApplyExecutionBackend: () => void;
  onResetGame: () => void;
  onResetExecutionBackend: () => void;
  onReset: () => void;
}) {
  return (
    <section className="workbench-shell">
      <div className="felt-orbit felt-orbit-left" />
      <div className="felt-orbit felt-orbit-right" />

      <section className="hero-band">
        <div>
          <p className="eyebrow">Strategy Lab Settings</p>
          <p className="hero-copy">
            Set the default directory the lab should use when it scans for saved strategies and
            when it suggests a save target for new variants.
          </p>
        </div>
        <div className="hero-metrics">
          <div className="metric-tile">
            <span className="metric-label">Active Game</span>
            <span className="metric-value">{gameLabel(activeGame)}</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Active Directory</span>
            <span className="metric-value">{activeDirectory}</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Active Engine</span>
            <span className="metric-value">
              {engineBackendLabel(activeExecutionBackend)}
            </span>
          </div>
        </div>
      </section>

      <section className="settings-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Active Game</h2>
              <p>Select which game this workspace view should train, filter, and explore.</p>
            </div>
            <span className="pill">Stored in this browser</span>
          </div>

          <label className="field-label" htmlFor="active-game">
            Game
          </label>
          <select
            id="active-game"
            className="text-field"
            value={draftGame}
            onChange={(event) => onDraftGameChange(normalizeGameId(event.target.value))}
          >
            {GAME_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>

          <div className="settings-actions">
            <button className="primary-button settings-primary-button" type="button" onClick={onApplyGame}>
              Apply Game
            </button>
            <button className="ghost-button" type="button" onClick={onResetGame}>
              Reset to Default
            </button>
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Strategy Directory</h2>
              <p>
                Use <strong>/</strong> for the workspace root, a subdirectory like{" "}
                <strong>strategies</strong>, or a workspace-root path like{" "}
                <strong>/strategies/kuhn</strong>.
              </p>
            </div>
            <span className="pill">Stored in this browser</span>
          </div>

          <label className="field-label" htmlFor="strategy-directory">
            Default directory
          </label>
          <input
            id="strategy-directory"
            className="text-field"
            value={draftDirectory}
            onChange={(event) => onDraftDirectoryChange(event.target.value)}
            placeholder={gameDefinition(draftGame).defaultStrategyDirectory}
            spellCheck={false}
          />

          <div className="settings-actions">
            <button
              className="primary-button settings-primary-button"
              type="button"
              onClick={onApply}
            >
              Apply Directory
            </button>
            <button className="ghost-button" type="button" onClick={onReset}>
              Reset to Default
            </button>
          </div>

          <p className="panel-note">
            The lab keeps strategy paths inside the current workspace. Root-style entries such as{" "}
            <strong>/strategies</strong> are interpreted relative to this project root, not your
            machine&apos;s filesystem root.
          </p>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Execution Backend</h2>
              <p>
                Choose whether Train, Replay, and Optimize should use the native server
                executable or the in-browser WASM worker.
              </p>
            </div>
          </div>

          <label className="field-label" htmlFor="execution-backend">
            Engine selection
          </label>
          <select
            id="execution-backend"
            className="text-field"
            value={draftExecutionBackend}
            onChange={(event) =>
              onDraftExecutionBackendChange(event.target.value as EngineBackend)
            }
          >
            {ENGINE_BACKEND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <div className="settings-actions">
            <button
              className="primary-button settings-primary-button"
              type="button"
              onClick={onApplyExecutionBackend}
            >
              Apply Backend
            </button>
            <button className="ghost-button" type="button" onClick={onResetExecutionBackend}>
              Reset to Default
            </button>
          </div>

          <p className="panel-note">
            {ENGINE_BACKEND_OPTIONS.find((option) => option.value === draftExecutionBackend)
              ?.description ?? ""}
          </p>
        </div>
      </section>
    </section>
  );
}

export function StrategyLab({ initialTab }: { initialTab: LabTab }) {
  const [activeTab, setActiveTab] = useState<LabTab>(initialTab);
  const [selectedStrategyPaths, setSelectedStrategyPaths] = useState<Record<GameId, string | null>>(
    {
      kuhn_2p: null,
      kuhn_3p: null,
      kuhn_4p: null,
    },
  );
  const activeGame = useSyncExternalStore(
    subscribeToStoredActiveGame,
    readStoredActiveGame,
    () => DEFAULT_GAME_ID,
  );
  const strategyDirectory = useSyncExternalStore(
    subscribeToStoredStrategyDirectory,
    () => readStoredStrategyDirectory(activeGame),
    () => gameDefinition(DEFAULT_GAME_ID).defaultStrategyDirectory,
  );
  const executionBackend = useSyncExternalStore(
    subscribeToStoredExecutionBackend,
    readStoredExecutionBackend,
    readStoredExecutionBackend,
  );
  const hasHydratedSettings = useSyncExternalStore(
    subscribeToHydrationState,
    () => true,
    () => false,
  );
  const [activeGameDraft, setActiveGameDraft] = useState<GameId | null>(null);
  const [strategyDirectoryDraft, setStrategyDirectoryDraft] = useState<string | null>(null);
  const [executionBackendDraft, setExecutionBackendDraft] = useState<EngineBackend | null>(null);
  const workbenchRef = useRef<StrategyWorkbenchHandle | null>(null);
  const activeGameValue = hasHydratedSettings ? activeGame : DEFAULT_GAME_ID;
  const activeStrategyDirectory = hasHydratedSettings
    ? strategyDirectory
    : gameDefinition(DEFAULT_GAME_ID).defaultStrategyDirectory;
  const activeExecutionBackend = hasHydratedSettings
    ? executionBackend
    : DEFAULT_ENGINE_BACKEND;
  const activeSelectedStrategyPath = selectedStrategyPaths[activeGameValue] ?? null;
  const activeGameInput = activeGameDraft ?? activeGameValue;
  const strategyDirectoryInput = strategyDirectoryDraft ?? activeStrategyDirectory;
  const executionBackendInput = executionBackendDraft ?? activeExecutionBackend;

  function setActiveSelectedStrategyPath(path: string | null) {
    setSelectedStrategyPaths((current) => ({
      ...current,
      [activeGameValue]: path,
    }));
  }

  async function activateTab(tab: LabTab) {
    if (tab === activeTab) {
      return;
    }

    if (activeTab === "explore" && tab !== "explore") {
      const canLeaveExplore =
        (await workbenchRef.current?.confirmNavigateAway({
          actionLabel: `switch to ${
            tab === "train" ? "Train" : tab === "practice" ? "Practice" : "Settings"
          }`,
          description:
            tab === "train"
              ? "Training will hide the Explore workbench until you come back."
              : tab === "practice"
              ? "Practice mode will hide the Explore workbench until you come back."
              : "Settings will hide the Explore workbench until you come back.",
        })) ?? true;

      if (!canLeaveExplore) {
        return;
      }
    }

    setActiveTab(tab);

    const url = new URL(window.location.href);
    if (tab === "explore") {
      url.searchParams.delete("tab");
    } else {
      url.searchParams.set("tab", tab);
    }
    window.history.replaceState(null, "", url);
  }

  function applyStrategyDirectory() {
    persistStrategyDirectory(activeGameInput, strategyDirectoryInput);
    setStrategyDirectoryDraft(null);
  }

  function applyActiveGame() {
    persistActiveGame(activeGameInput);
    setActiveGameDraft(null);
    setStrategyDirectoryDraft(null);
  }

  function applyExecutionBackend() {
    persistExecutionBackend(executionBackendInput);
    setExecutionBackendDraft(null);
  }

  function resetStrategyDirectory() {
    persistStrategyDirectory(
      activeGameInput,
      gameDefinition(activeGameInput).defaultStrategyDirectory,
    );
    setStrategyDirectoryDraft(null);
  }

  function resetActiveGame() {
    persistActiveGame(DEFAULT_GAME_ID);
    setActiveGameDraft(null);
    setStrategyDirectoryDraft(null);
  }

  function resetExecutionBackend() {
    persistExecutionBackend(DEFAULT_ENGINE_BACKEND);
    setExecutionBackendDraft(null);
  }

  return (
    <div className="lab-root">
      <section className="lab-tab-shell">
        <div className="lab-tab-bar" role="tablist" aria-label="Strategy lab modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "train"}
            className={`lab-tab-button ${activeTab === "train" ? "lab-tab-button-active" : ""}`}
            onClick={() => void activateTab("train")}
          >
            <span className="lab-tab-kicker">Builder</span>
            <span className="lab-tab-label">Train</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "explore"}
            className={`lab-tab-button ${activeTab === "explore" ? "lab-tab-button-active" : ""}`}
            onClick={() => void activateTab("explore")}
          >
            <span className="lab-tab-kicker">Workbench</span>
            <span className="lab-tab-label">Explore</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "practice"}
            className={`lab-tab-button ${activeTab === "practice" ? "lab-tab-button-active" : ""}`}
            onClick={() => void activateTab("practice")}
          >
            <span className="lab-tab-kicker">Simulator</span>
            <span className="lab-tab-label">Practice</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "settings"}
            className={`lab-tab-button ${activeTab === "settings" ? "lab-tab-button-active" : ""}`}
            onClick={() => void activateTab("settings")}
          >
            <span className="lab-tab-kicker">Config</span>
            <span className="lab-tab-label">Settings</span>
          </button>
        </div>
      </section>

      <div hidden={activeTab !== "train"} aria-hidden={activeTab !== "train"}>
        <StrategyTrainer
          activeGame={activeGameValue}
          isActive={activeTab === "train"}
          engineBackend={activeExecutionBackend}
          strategyDirectory={activeStrategyDirectory}
          selectedStrategyPath={activeSelectedStrategyPath}
          onSelectedStrategyPathChange={setActiveSelectedStrategyPath}
        />
      </div>

      <div hidden={activeTab !== "explore"} aria-hidden={activeTab !== "explore"}>
        <StrategyWorkbench
          ref={workbenchRef}
          activeGame={activeGameValue}
          isActive={activeTab === "explore"}
          engineBackend={activeExecutionBackend}
          strategyDirectory={activeStrategyDirectory}
          selectedStrategyPath={activeSelectedStrategyPath}
          onSelectedStrategyPathChange={setActiveSelectedStrategyPath}
        />
      </div>

      <div hidden={activeTab !== "practice"} aria-hidden={activeTab !== "practice"}>
        {activeGameValue === "kuhn_2p" ? (
          <KuhnPractice
            isActive={activeTab === "practice"}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={activeSelectedStrategyPath}
            onSelectedStrategyPathChange={setActiveSelectedStrategyPath}
          />
        ) : activeGameValue === "kuhn_3p" ? (
          <KuhnThreePlayerPractice
            isActive={activeTab === "practice"}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={activeSelectedStrategyPath}
            onSelectedStrategyPathChange={setActiveSelectedStrategyPath}
          />
        ) : activeGameValue === "kuhn_4p" ? (
          <KuhnFourPlayerPractice
            isActive={activeTab === "practice"}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={activeSelectedStrategyPath}
            onSelectedStrategyPathChange={setActiveSelectedStrategyPath}
          />
        ) : (
          <section className="workbench-shell">
            <div className="panel">
              Practice mode is not available yet for {gameLabel(activeGameValue)}.
            </div>
          </section>
        )}
      </div>

      <div hidden={activeTab !== "settings"} aria-hidden={activeTab !== "settings"}>
        <StrategySettings
          activeGame={activeGameValue}
          draftGame={activeGameInput}
          activeDirectory={activeStrategyDirectory}
          draftDirectory={strategyDirectoryInput}
          activeExecutionBackend={activeExecutionBackend}
          draftExecutionBackend={executionBackendInput}
          onApplyGame={applyActiveGame}
          onApply={applyStrategyDirectory}
          onDraftGameChange={setActiveGameDraft}
          onDraftDirectoryChange={setStrategyDirectoryDraft}
          onDraftExecutionBackendChange={setExecutionBackendDraft}
          onResetGame={resetActiveGame}
          onApplyExecutionBackend={applyExecutionBackend}
          onResetExecutionBackend={resetExecutionBackend}
          onReset={resetStrategyDirectory}
        />
      </div>
    </div>
  );
}
