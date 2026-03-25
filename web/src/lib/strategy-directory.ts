export const DEFAULT_STRATEGY_DIRECTORY = "strategies";

export function normalizeStrategyDirectory(input: string): string {
  const normalized = input.trim().replaceAll("\\", "/").replace(/\/{2,}/g, "/");

  if (!normalized) {
    return DEFAULT_STRATEGY_DIRECTORY;
  }

  if (normalized === "/") {
    return "/";
  }

  const withoutTrailingSlash = normalized.replace(/\/+$/, "");
  return withoutTrailingSlash || "/";
}

export function buildStrategyPathSuggestion(
  directory: string,
  fileName = "kuhn_strategy_variant.json",
): string {
  const normalizedDirectory = normalizeStrategyDirectory(directory);

  if (normalizedDirectory === "/") {
    return `/${fileName}`;
  }

  return `${normalizedDirectory}/${fileName}`;
}
