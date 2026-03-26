"use client";

import type { ReplayReport } from "@/lib/strategy-types";

import { formatInteger, formatUtility } from "./shared";

type ReplayResultsPanelProps = {
  replay: ReplayReport;
};

export function ReplayResultsPanel({ replay }: ReplayResultsPanelProps) {
  const metrics = [
    {
      title: "Saved expected",
      values: replay.saved_expected_utilities,
    },
    {
      title: "Exact expected",
      values: replay.exact_expected_utilities,
    },
    {
      title: "Sample average",
      values: replay.simulated_average_utilities,
    },
    {
      title: "Sample total",
      values: replay.simulated_total_utilities,
    },
  ];

  return (
    <section className="panel replay-results-panel">
      <div className="panel-heading">
        <div>
          <h2>Replay Results</h2>
          <p>
            Latest sampled run for {replay.game} with {formatInteger(replay.hands)} hands.
          </p>
        </div>
        <div className="panel-heading-controls">
          <span className="pill">Seed {replay.seed}</span>
          <span className="pill">Players {replay.players.length}</span>
        </div>
      </div>

      <div className="result-grid">
        {metrics.map((metric) => (
          <div key={metric.title} className="result-card">
            <h3>{metric.title}</h3>
            <div className="result-lines">
              {replay.players.map((player, index) => (
                <div key={`${metric.title}-${player}-${index}`} className="result-line">
                  <span className="result-player">{player}</span>
                  <span className="result-number">
                    {formatUtility(metric.values[index] ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
