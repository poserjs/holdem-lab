import path from "node:path";

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".next",
  "node_modules",
  "target",
]);

export function workspaceRoot(): string {
  return path.resolve(process.cwd(), "..");
}

export function isIgnoredDirectory(name: string): boolean {
  return IGNORED_DIRECTORIES.has(name);
}

export function normalizeRelativePath(relativePath: string): string {
  return relativePath.replaceAll("\\", "/");
}

export function resolveWorkspacePath(relativePath: string): string {
  const trimmed = relativePath.trim();
  if (!trimmed) {
    throw new Error("A file path is required.");
  }

  const root = workspaceRoot();
  const resolved = path.resolve(root, trimmed);
  const relative = path.relative(root, resolved);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Path must stay inside the workspace.");
  }

  return resolved;
}

export function toWorkspaceRelativePath(absolutePath: string): string {
  return normalizeRelativePath(path.relative(workspaceRoot(), absolutePath));
}
