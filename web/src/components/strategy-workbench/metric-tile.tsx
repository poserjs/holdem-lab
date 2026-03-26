"use client";

type MetricTileProps = {
  label: string;
  value: string;
  accent?: boolean;
};

export function MetricTile({ label, value, accent = false }: MetricTileProps) {
  return (
    <div className={`metric-tile ${accent ? "metric-tile-accent" : ""}`}>
      <span className="metric-label">{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  );
}
