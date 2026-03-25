"use client";

import { useRef, useState, useSyncExternalStore } from "react";

import { KuhnPractice } from "@/components/practice/kuhn-practice";
import { StrategyTrainer } from "@/components/strategy-trainer";
import {
  persistExecutionBackend,
  readStoredExecutionBackend,
  subscribeToStoredExecutionBackend,
} from "@/lib/execution-backend";
import {
  DEFAULT_STRATEGY_DIRECTORY,
  buildStrategyPathSuggestion,
  normalizeStrategyDirectory,
} from "@/lib/strategy-directory";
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

const STRATEGY_DIRECTORY_STORAGE_KEY = "holdem-cfr-kuhn.strategy-directory";
const STRATEGY_DIRECTORY_STORAGE_EVENT = "holdem-cfr-kuhn:strategy-directory";

function readStoredStrategyDirectory(): string {
  if (typeof window === "undefined") {
    return DEFAULT_STRATEGY_DIRECTORY;
  }

  return normalizeStrategyDirectory(
    window.localStorage.getItem(STRATEGY_DIRECTORY_STORAGE_KEY) ?? DEFAULT_STRATEGY_DIRECTORY,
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

function persistStrategyDirectory(directory: string) {
  if (typeof window === "undefined") {
    return;
  }

  const normalizedDirectory = normalizeStrategyDirectory(directory);
  window.localStorage.setItem(STRATEGY_DIRECTORY_STORAGE_KEY, normalizedDirectory);
  window.dispatchEvent(new Event(STRATEGY_DIRECTORY_STORAGE_EVENT));
}

function subscribeToHydrationState(): () => void {
  return () => {};
}

function StrategySettings({
  activeDirectory,
  draftDirectory,
  activeExecutionBackend,
  draftExecutionBackend,
  onApply,
  onDraftDirectoryChange,
  onDraftExecutionBackendChange,
  onApplyExecutionBackend,
  onReset,
}: {
  activeDirectory: string;
  draftDirectory: string;
  activeExecutionBackend: EngineBackend;
  draftExecutionBackend: EngineBackend;
  onApply: () => void;
  onDraftDirectoryChange: (value: string) => void;
  onDraftExecutionBackendChange: (value: EngineBackend) => void;
  onApplyExecutionBackend: () => void;
  onReset: () => void;
}) {
  const previewDirectory = normalizeStrategyDirectory(draftDirectory);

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
            <span className="metric-label">Active Directory</span>
            <span className="metric-value">{activeDirectory}</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Engine Backend</span>
            <span className="metric-value">
              {engineBackendLabel(activeExecutionBackend)}
            </span>
          </div>
          <div className="metric-tile metric-tile-accent">
            <span className="metric-label">Save Suggestion</span>
            <span className="metric-value">
              {buildStrategyPathSuggestion(previewDirectory)}
            </span>
          </div>
        </div>
      </section>

      <section className="settings-grid">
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
            placeholder={DEFAULT_STRATEGY_DIRECTORY}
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

          <div className="settings-preview-list settings-preview-list-spaced">
            <div className="metric-tile">
              <span className="metric-label">Active Backend</span>
              <span className="metric-value">
                {engineBackendLabel(activeExecutionBackend)}
              </span>
            </div>
            <div className="metric-tile">
              <span className="metric-label">Pending Backend</span>
              <span className="metric-value">
                {engineBackendLabel(draftExecutionBackend)}
              </span>
            </div>
          </div>

          <button
            className="primary-button settings-primary-button"
            type="button"
            onClick={onApplyExecutionBackend}
          >
            Apply Backend
          </button>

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
  const [mountedTabs, setMountedTabs] = useState<Record<LabTab, boolean>>({
    train: initialTab === "train",
    explore: initialTab === "explore",
    practice: initialTab === "practice",
    settings: initialTab === "settings",
  });
  const [selectedStrategyPath, setSelectedStrategyPath] = useState<string | null>(null);
  const strategyDirectory = useSyncExternalStore(
    subscribeToStoredStrategyDirectory,
    readStoredStrategyDirectory,
    () => DEFAULT_STRATEGY_DIRECTORY,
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
  const [strategyDirectoryDraft, setStrategyDirectoryDraft] = useState<string | null>(null);
  const [executionBackendDraft, setExecutionBackendDraft] = useState<EngineBackend | null>(null);
  const workbenchRef = useRef<StrategyWorkbenchHandle | null>(null);
  const activeStrategyDirectory = hasHydratedSettings
    ? strategyDirectory
    : DEFAULT_STRATEGY_DIRECTORY;
  const activeExecutionBackend = hasHydratedSettings
    ? executionBackend
    : DEFAULT_ENGINE_BACKEND;
  const strategyDirectoryInput = strategyDirectoryDraft ?? activeStrategyDirectory;
  const executionBackendInput = executionBackendDraft ?? activeExecutionBackend;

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

    setMountedTabs((current) =>
      current[tab]
        ? current
        : {
            ...current,
            [tab]: true,
          },
    );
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
    persistStrategyDirectory(strategyDirectoryInput);
    setStrategyDirectoryDraft(null);
  }

  function applyExecutionBackend() {
    persistExecutionBackend(executionBackendInput);
    setExecutionBackendDraft(null);
  }

  function resetStrategyDirectory() {
    persistStrategyDirectory(DEFAULT_STRATEGY_DIRECTORY);
    setStrategyDirectoryDraft(null);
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

      {mountedTabs.train && (
        <div hidden={activeTab !== "train"} aria-hidden={activeTab !== "train"}>
          <StrategyTrainer
            engineBackend={activeExecutionBackend}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={selectedStrategyPath}
            onSelectedStrategyPathChange={setSelectedStrategyPath}
          />
        </div>
      )}

      {mountedTabs.explore && (
        <div hidden={activeTab !== "explore"} aria-hidden={activeTab !== "explore"}>
          <StrategyWorkbench
            ref={workbenchRef}
            engineBackend={activeExecutionBackend}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={selectedStrategyPath}
            onSelectedStrategyPathChange={setSelectedStrategyPath}
          />
        </div>
      )}

      {mountedTabs.practice && (
        <div hidden={activeTab !== "practice"} aria-hidden={activeTab !== "practice"}>
          <KuhnPractice
            isActive={activeTab === "practice"}
            strategyDirectory={activeStrategyDirectory}
            selectedStrategyPath={selectedStrategyPath}
            onSelectedStrategyPathChange={setSelectedStrategyPath}
          />
        </div>
      )}

      {mountedTabs.settings && (
        <div hidden={activeTab !== "settings"} aria-hidden={activeTab !== "settings"}>
          <StrategySettings
            activeDirectory={activeStrategyDirectory}
            draftDirectory={strategyDirectoryInput}
            activeExecutionBackend={activeExecutionBackend}
            draftExecutionBackend={executionBackendInput}
            onApply={applyStrategyDirectory}
            onDraftDirectoryChange={setStrategyDirectoryDraft}
            onDraftExecutionBackendChange={setExecutionBackendDraft}
            onApplyExecutionBackend={applyExecutionBackend}
            onReset={resetStrategyDirectory}
          />
        </div>
      )}
    </div>
  );
}
