"use client";

import { useState } from "react";

import { KuhnPractice } from "@/components/practice/kuhn-practice";
import { StrategyWorkbench } from "@/components/strategy-workbench";

type LabTab = "explore" | "practice";

export function StrategyLab({ initialTab }: { initialTab: LabTab }) {
  const [activeTab, setActiveTab] = useState<LabTab>(initialTab);
  const [mountedTabs, setMountedTabs] = useState<Record<LabTab, boolean>>({
    explore: initialTab === "explore",
    practice: initialTab === "practice",
  });

  function activateTab(tab: LabTab) {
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
    if (tab === "practice") {
      url.searchParams.set("tab", "practice");
    } else {
      url.searchParams.delete("tab");
    }
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="lab-root">
      <section className="lab-tab-shell">
        <div className="lab-tab-bar" role="tablist" aria-label="Strategy lab modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "explore"}
            className={`lab-tab-button ${activeTab === "explore" ? "lab-tab-button-active" : ""}`}
            onClick={() => activateTab("explore")}
          >
            <span className="lab-tab-kicker">Workbench</span>
            <span className="lab-tab-label">Explore</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "practice"}
            className={`lab-tab-button ${activeTab === "practice" ? "lab-tab-button-active" : ""}`}
            onClick={() => activateTab("practice")}
          >
            <span className="lab-tab-kicker">Simulator</span>
            <span className="lab-tab-label">Practice</span>
          </button>
        </div>
      </section>

      {mountedTabs.explore && (
        <div hidden={activeTab !== "explore"} aria-hidden={activeTab !== "explore"}>
          <StrategyWorkbench />
        </div>
      )}

      {mountedTabs.practice && (
        <div hidden={activeTab !== "practice"} aria-hidden={activeTab !== "practice"}>
          <KuhnPractice />
        </div>
      )}
    </div>
  );
}
