"use client";

import { MetricTile } from "./metric-tile";

type WorkbenchHeroProps = {
  fileCount: number;
  engineLabel: string;
  iterations: string;
};

export function WorkbenchHero({
  fileCount,
  engineLabel,
  iterations,
}: WorkbenchHeroProps) {
  return (
    <section className="hero-band">
      <div>
        <p className="eyebrow">Hold&apos;em Strategy Lab</p>
        <p className="hero-copy">
          Load any saved JSON strategy from this workspace, inspect its decision tree, tune
          action probabilities by dragging split bars, save a new variant, optimize it with
          another CFR pass, and replay it through the selected {engineLabel} backend.
        </p>
      </div>
      <div className="hero-metrics">
        <MetricTile label="Files" value={fileCount.toString()} />
        <MetricTile label="Engine" value={engineLabel} />
        <MetricTile label="Iterations" value={iterations} accent />
      </div>
    </section>
  );
}
