import { fetchJson } from "@/lib/http";
import type { StrategyFileEntry, StrategyReport } from "@/lib/strategy-types";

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

export async function listStrategies(directory: string): Promise<StrategyFileEntry[]> {
  const data = await fetchJson<StrategiesResponse>(
    `/api/strategies?directory=${encodeURIComponent(directory)}`,
  );
  return data.files;
}

export async function loadStrategy(path: string): Promise<StrategyReport> {
  const data = await fetchJson<StrategyResponse>(
    `/api/strategies/content?path=${encodeURIComponent(path)}`,
  );
  return data.strategy;
}

export async function saveStrategy(
  path: string,
  strategy: StrategyReport,
): Promise<string> {
  const data = await fetchJson<SaveResponse>("/api/strategies/save", {
    method: "POST",
    body: JSON.stringify({
      path,
      strategy,
    }),
  });
  return data.path;
}
