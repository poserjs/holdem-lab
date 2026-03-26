# Web Strategy Lab

This app is the browser UI for the shared `holdem_cfr_kuhn` Rust engine. It is
not just a viewer: it can train, edit, save, replay, optimize, and practice
against Kuhn poker strategies from inside the workspace.

## Requirements

- Node.js and npm;
- `wasm-pack` for the browser engine package;
- Rust toolchain if you want the optional `Server Native` backend.

Install dependencies:

```bash
npm install
```

## Run Locally

Start the development server:

```bash
npm run dev
```

That command builds the browser WASM package first, then starts Next.js.

Open [http://localhost:3000](http://localhost:3000).

## App Structure

The home page exposes four tabs:

- `Train`: run CFR from scratch and write a new JSON strategy file.
- `Explore`: load a strategy, inspect the decision tree, edit probabilities,
  lock infosets, save variants, replay, and optimize.
- `Practice`: play filtered hands against the currently loaded strategy.
- `Settings`: persist the default strategy directory and execution backend in
  browser storage.

The selected strategy path is shared across tabs, so a file trained in `Train`
can be opened immediately in `Explore` or `Practice`.

## Execution Backends

The app supports two engine modes:

- `Browser WASM`: default. Runs the Rust engine inside a Web Worker in the
  current browser tab.
- `Server Native`: optional. Runs engine commands through Next.js server code,
  using either `target/release/holdem-cfr-kuhn` when available or a
  `cargo run --release --` fallback.

Behavior differences:

- `Train`, `Optimize`, and `Replay` all go through the selected backend.
- Browser-WASM `train` and `optimize` still save JSON through the server-side
  workspace API after the computation finishes.
- `Replay` returns results only and does not write a file.

## Strategy Files And Paths

All file operations stay inside the repository workspace root.

Accepted path styles:

- `/` for the workspace root;
- `strategies` for a relative subdirectory;
- `/strategies/kuhn` for a workspace-root-relative directory;
- `strategies/kuhn_strategy.json` or `/strategies/kuhn_strategy.json` for files.

Important rules:

- absolute-looking paths are interpreted relative to the repo root, not your
  machine filesystem root;
- writes outside the workspace are rejected;
- strategy scans ignore `.git`, `.next`, `node_modules`, and `target`;
- only valid strategy JSON exports appear in the file picker.

## Explore Tab Highlights

- grouped decision-tree explorer by action history;
- range-style decision tables for the active branch;
- per-infoset sliders for probability editing;
- per-infoset lock/unlock controls;
- reset-to-file controls for locally edited infosets;
- unsaved-change guard when switching away or loading another file;
- replay panel with saved, exact, and sampled utilities.

## Practice Mode Highlights

- loads the active game's strategies for `kuhn_2p`, `kuhn_3p`, and `kuhn_4p`;
- deals repeatable sessions from a seed;
- filters by hero player (`Player 0`, `Player 1`, `Player 2`, `Player 3` when applicable, or `Any`) and hero card;
- optional hand log and strategy hints;
- recent results and running utility tracking.

## Scripts

```bash
npm run dev
npm run build
npm run build:with-native
npm run build:engine:wasm
npm run build:engine:native
npm run lint
npm test
```

Notes:

- `build` emits the browser WASM package and the Next.js production build;
- `build:with-native` also builds the release Rust binary first;
- `test` uses Node's built-in test runner.

## Key Files

- `src/app/page.tsx`: tab routing via `?tab=`.
- `src/components/strategy-lab.tsx`: top-level tab shell and persisted settings.
- `src/components/strategy-trainer.tsx`: training UI.
- `src/components/strategy-workbench.tsx`: editing, replay, optimize, and save UI.
- `src/components/practice/`: practice mode table and controller.
- `src/lib/engine-client.ts`: backend selection layer.
- `src/lib/browser-engine-client.ts`: Web Worker transport for WASM execution.
- `src/workers/engine.worker.ts`: browser worker entrypoint.
- `src/lib/server/strategy-store.ts`: workspace IO and native engine execution.
- `src/app/api/engine/route.ts`: server endpoint for native engine commands.
- `src/app/api/strategies/`: list, load, and save workspace strategy files.
