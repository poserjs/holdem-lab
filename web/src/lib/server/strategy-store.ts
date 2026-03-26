import { promisify } from "node:util";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { GameId } from "@/lib/game-config";
import type {
  ReplayReport,
  StrategyFileEntry,
  StrategyReport,
} from "@/lib/strategy-types";
import { parseStrategyReport } from "@/lib/strategy-types";
import {
  isIgnoredDirectory,
  normalizeRelativePath,
  resolveWorkspacePath,
  toWorkspaceRelativePath,
  workspaceRoot,
} from "@/lib/server/workspace";

const execFileAsync = promisify(execFile);

async function readStrategyFile(absolutePath: string): Promise<StrategyReport | null> {
  try {
    const content = await fs.readFile(absolutePath, "utf8");
    const parsed: unknown = JSON.parse(content);
    return parseStrategyReport(parsed);
  } catch {
    return null;
  }
}

function normalizeStrategyPath(relativePath: string): string {
  const requestedPath = relativePath.trim().endsWith(".json")
    ? relativePath.trim()
    : `${relativePath.trim()}.json`;
  const absolutePath = resolveWorkspacePath(requestedPath);
  return normalizeRelativePath(toWorkspaceRelativePath(absolutePath));
}

async function walkJsonFiles(directory: string, output: string[]): Promise<void> {
  const entries = await fs.readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (isIgnoredDirectory(entry.name)) {
        continue;
      }

      await walkJsonFiles(path.join(directory, entry.name), output);
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".json")) {
      output.push(path.join(directory, entry.name));
    }
  }
}

export async function listStrategies(
  directory = "/",
  game?: GameId,
): Promise<StrategyFileEntry[]> {
  const files: string[] = [];
  const absoluteDirectory = resolveWorkspacePath(directory);

  try {
    const stats = await fs.stat(absoluteDirectory);
    if (!stats.isDirectory()) {
      throw new Error("Strategy directory must point to a directory inside the workspace.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }

    throw error;
  }

  await walkJsonFiles(absoluteDirectory, files);

  const entries = await Promise.all(
    files.map(async (absolutePath) => {
      const strategy = await readStrategyFile(absolutePath);
      if (!strategy || (game && strategy.game !== game)) {
        return null;
      }

      const stats = await fs.stat(absolutePath);
      const relativePath = normalizeRelativePath(toWorkspaceRelativePath(absolutePath));

      return {
        path: relativePath,
        name: path.basename(relativePath),
        game: strategy.game,
        iterations: strategy.iterations,
        infoSetCount: strategy.info_sets.length,
        updatedAt: stats.mtime.toISOString(),
      } satisfies StrategyFileEntry;
    }),
  );

  return entries
    .filter((entry): entry is StrategyFileEntry => entry !== null)
    .sort((left, right) => left.path.localeCompare(right.path));
}

export async function loadStrategy(relativePath: string): Promise<StrategyReport> {
  const absolutePath = resolveWorkspacePath(relativePath);
  const strategy = await readStrategyFile(absolutePath);

  if (!strategy) {
    throw new Error("Selected file is not a valid strategy export.");
  }

  return strategy;
}

export async function saveStrategy(
  relativePath: string,
  strategy: StrategyReport,
): Promise<string> {
  const normalizedPath = normalizeStrategyPath(relativePath);
  const absolutePath = resolveWorkspacePath(normalizedPath);

  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, `${JSON.stringify(strategy, null, 2)}\n`, "utf8");

  return normalizedPath;
}

async function rustExecutable(): Promise<{ command: string; argsPrefix: string[] }> {
  const root = workspaceRoot();
  const compiledBinary = path.join(root, "target", "release", "holdem-cfr-kuhn");

  try {
    await fs.access(compiledBinary);
    return { command: compiledBinary, argsPrefix: [] };
  } catch {
    return {
      command: "cargo",
      argsPrefix: ["run", "--release", "--"],
    };
  }
}

export async function replayStrategy(
  strategy: StrategyReport,
  hands: number,
  seed: number,
): Promise<ReplayReport> {
  const root = workspaceRoot();
  const tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "strategy-replay-"));
  const tempPath = path.join(tempDirectory, "strategy.json");
  const { command, argsPrefix } = await rustExecutable();

  await fs.writeFile(tempPath, JSON.stringify(strategy, null, 2), "utf8");

  try {
    const { stdout } = await execFileAsync(
      command,
      [
        ...argsPrefix,
        "replay",
        "--input",
        tempPath,
        "--hands",
        String(hands),
        "--seed",
        String(seed),
        "--format",
        "json",
      ],
      {
        cwd: root,
        maxBuffer: 10 * 1024 * 1024,
      },
    );

    return JSON.parse(stdout) as ReplayReport;
  } finally {
    await fs.rm(tempDirectory, { recursive: true, force: true });
  }
}

export async function optimizeStrategy(
  strategy: StrategyReport,
  strategyPath: string,
  iterations: number,
): Promise<string> {
  const root = workspaceRoot();
  const normalizedPath = await saveStrategy(strategyPath, strategy);
  const normalizedOutputPath = normalizeStrategyPath(normalizedPath);
  const absoluteInputPath = resolveWorkspacePath(normalizedPath);
  const absoluteOutputPath = resolveWorkspacePath(normalizedOutputPath);
  const { command, argsPrefix } = await rustExecutable();

  await execFileAsync(
    command,
    [
      ...argsPrefix,
      "optimize",
      "--input",
      absoluteInputPath,
      "--iterations",
      String(iterations),
      "--output",
      absoluteOutputPath,
    ],
    {
      cwd: root,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  return normalizedOutputPath;
}

export async function trainStrategy(
  strategyPath: string,
  iterations: number,
  game: GameId,
): Promise<string> {
  const root = workspaceRoot();
  const normalizedOutputPath = normalizeStrategyPath(strategyPath);
  const absoluteOutputPath = resolveWorkspacePath(normalizedOutputPath);
  const { command, argsPrefix } = await rustExecutable();

  await execFileAsync(
    command,
    [
      ...argsPrefix,
      "train",
      "--game",
      game,
      "--iterations",
      String(iterations),
      "--output",
      absoluteOutputPath,
    ],
    {
      cwd: root,
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  return normalizedOutputPath;
}
