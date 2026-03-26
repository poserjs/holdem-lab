import fs from "node:fs";
import path from "node:path";

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  "node_modules",
  "target",
]);

const WORKSPACE_ROOT_ENV_VAR = "HOLDEM_CFR_WORKSPACE_ROOT";

type PathExists = (targetPath: string) => boolean;

function isWorkspaceRootCandidate(rootPath: string, pathExists: PathExists): boolean {
  return (
    pathExists(path.join(rootPath, "Cargo.toml")) &&
    pathExists(path.join(rootPath, "web", "package.json"))
  );
}

export function discoverWorkspaceRoot(
  startDir = process.cwd(),
  pathExists: PathExists = fs.existsSync,
): string {
  const configuredRoot = process.env[WORKSPACE_ROOT_ENV_VAR]?.trim();
  if (configuredRoot) {
    return path.resolve(configuredRoot);
  }

  let current = path.resolve(startDir);
  while (true) {
    if (isWorkspaceRootCandidate(current, pathExists)) {
      return current;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }

    current = parent;
  }

  throw new Error(
    `Could not discover the workspace root from ${startDir}. Set ${WORKSPACE_ROOT_ENV_VAR} to override it.`,
  );
}

let cachedWorkspaceRoot: string | null = null;

export function workspaceRoot(): string {
  cachedWorkspaceRoot ??= discoverWorkspaceRoot();
  return cachedWorkspaceRoot;
}

export function resetWorkspaceRootCache() {
  cachedWorkspaceRoot = null;
}

export function isIgnoredDirectory(name: string): boolean {
  return IGNORED_DIRECTORIES.has(name);
}

export function normalizeRelativePath(relativePath: string): string {
  return relativePath.replaceAll("\\", "/");
}

export function resolveWorkspacePath(relativePath: string): string {
  const trimmed = normalizeRelativePath(relativePath.trim());
  if (!trimmed) {
    throw new Error("A file path is required.");
  }

  const root = workspaceRoot();
  const workspaceRelativePath =
    trimmed === "/" ? "." : trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
  const resolved = path.resolve(root, workspaceRelativePath);
  const relative = path.relative(root, resolved);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Path must stay inside the workspace.");
  }

  return resolved;
}

export function toWorkspaceRelativePath(absolutePath: string): string {
  return normalizeRelativePath(path.relative(workspaceRoot(), absolutePath));
}
