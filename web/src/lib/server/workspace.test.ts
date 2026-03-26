import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  discoverWorkspaceRoot,
  resetWorkspaceRootCache,
  workspaceRoot,
} from "./workspace";

test("discoverWorkspaceRoot finds the project root from a nested web directory", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-root-"));
  const nestedWebDir = path.join(tempRoot, "web", "src", "app");
  fs.mkdirSync(nestedWebDir, { recursive: true });
  fs.writeFileSync(path.join(tempRoot, "Cargo.toml"), "[package]\nname = \"test\"\n");
  fs.mkdirSync(path.join(tempRoot, "web"), { recursive: true });
  fs.writeFileSync(path.join(tempRoot, "web", "package.json"), "{\"name\":\"web\"}\n");

  assert.equal(discoverWorkspaceRoot(nestedWebDir), tempRoot);

  fs.rmSync(tempRoot, { recursive: true, force: true });
});

test("workspaceRoot honors the explicit environment override", () => {
  const overrideRoot = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-override-"));
  const previous = process.env.HOLDEM_CFR_WORKSPACE_ROOT;

  try {
    process.env.HOLDEM_CFR_WORKSPACE_ROOT = overrideRoot;
    resetWorkspaceRootCache();
    assert.equal(workspaceRoot(), overrideRoot);
  } finally {
    if (previous === undefined) {
      delete process.env.HOLDEM_CFR_WORKSPACE_ROOT;
    } else {
      process.env.HOLDEM_CFR_WORKSPACE_ROOT = previous;
    }
    resetWorkspaceRootCache();
    fs.rmSync(overrideRoot, { recursive: true, force: true });
  }
});
