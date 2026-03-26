# Kuhn Poker CFR Strategy Lab

This repository contains a shared Rust engine plus a Next.js strategy lab for
Kuhn poker. The same core engine powers:

- a Rust CLI for training, optimizing, and replaying strategies;
- a browser-side WASM worker used by the web app;
- an optional server-native execution path for the web app.

The code stays intentionally small and explicit. The CFR implementation is
generic, while Kuhn poker rules live in a separate game module so the project
can grow later without rewriting the trainer.

## Current Capabilities

- train fresh 2-player, 3-player, or 4-player Kuhn poker strategies with vanilla CFR;
- continue training from a saved JSON strategy with `optimize`;
- replay a saved strategy with exact and sampled utility reports;
- edit action probabilities in the web workbench and save variants;
- lock individual infosets so optimization keeps those action mixes fixed;
- inspect the decision tree by history and card;
- view range-style decision tables for the selected spot;
- practice against loaded `kuhn_2p`, `kuhn_3p`, or `kuhn_4p` strategies in the browser with optional hints;
- switch web execution between browser WASM and server-native Rust.

## Requirements

Rust work:

- Rust toolchain with `cargo`, `rustfmt`, and `clippy`.

Web work:

- Node.js and npm;
- `wasm-pack` for `web` build scripts.

## CLI Usage

Train a new strategy:

```bash
cargo run --release -- train \
  --game kuhn_2p \
  --iterations 100000 \
  --output strategies/kuhn_2p_strategy.json
```

Use `--game kuhn_3p` or `--game kuhn_4p` to train the multiplayer variants. If `--output` is omitted, the CLI now picks a game-specific default file name.

Continue CFR from a saved strategy:

```bash
cargo run --release -- optimize \
  --input strategies/kuhn_2p_strategy.json \
  --iterations 100000 \
  --output strategies/kuhn_2p_strategy_optimized.json
```

Replay a saved strategy with sampled hands:

```bash
cargo run --release -- replay \
  --input strategies/kuhn_2p_strategy.json \
  --hands 100000 \
  --seed 7
```

Emit replay output as JSON:

```bash
cargo run --release -- replay \
  --input strategies/kuhn_2p_strategy.json \
  --hands 100000 \
  --seed 7 \
  --format json
```

Notes:

- `optimize` defaults to overwriting the input file if `--output` is omitted;
- replay normalizes stored action weights, so hand-edited probabilities still
  work as long as they stay finite and non-negative;
- infosets include a `locked` flag, and locked infosets keep their current mix
  during optimization.

## Web Strategy Lab

The web app lives in [`web/`](./web) and exposes four main tabs:

- `Train`: create a new strategy file from scratch;
- `Explore`: load, edit, save, replay, and optimize strategy files;
- `Practice`: play repeated hands against a loaded strategy;
- `Settings`: choose the active game, default strategy directory, and execution backend.

Run it locally:

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app defaults to `Browser WASM`, which runs the Rust engine inside a Web
Worker and then saves resulting strategy JSON through the Next.js workspace API.
You can switch to `Server Native` in Settings if the deployment has access to
the Rust executable or can fall back to `cargo run --release --`.

Production builds:

```bash
cd web
npm run build
```

```bash
cd web
npm run build:with-native
```

`build` emits the browser WASM package and the Next.js app. `build:with-native`
also builds the release Rust executable first.

## Strategy JSON

Saved strategies contain:

- `format_version`;
- `game`, currently `kuhn_2p`, `kuhn_3p`, or `kuhn_4p`;
- `players`;
- total `iterations`;
- `expected_utilities`;
- one `info_sets` entry per decision point.

Each infoset entry includes:

- `key`;
- `player`;
- `visits`;
- `locked`;
- `actions`, each with `name`, `average_probability`, and `cumulative_regret`.

Example:

```json
{
  "format_version": 1,
  "game": "kuhn_2p",
  "players": ["player_0", "player_1"],
  "iterations": 100000,
  "expected_utilities": [-0.0556, 0.0556],
  "info_sets": [
    {
      "key": "player=0|card=J|history=root",
      "player": 0,
      "visits": 100000,
      "locked": false,
      "actions": [
        {
          "name": "check",
          "average_probability": 0.667,
          "cumulative_regret": 12.34
        },
        {
          "name": "bet",
          "average_probability": 0.333,
          "cumulative_regret": -5.67
        }
      ]
    }
  ]
}
```

Older JSON that does not include `locked` still loads correctly and defaults to `false`. Older
files that still use the legacy game ID `kuhn_poker` are normalized to `kuhn_2p` on load.

Replay reports contain:

- saved expected utilities from the source file;
- exact expected utilities recomputed from the loaded strategy;
- sampled total and average utilities;
- the replay seed and hand count.

## Project Layout

- `src/game.rs`: generic extensive-form game interface.
- `src/cfr.rs`: reusable vanilla CFR trainer and strategy import/export.
- `src/games/kuhn.rs`: Kuhn poker rules and tests.
- `src/games/kuhn_3p.rs`: three-player Kuhn poker rules and tests.
- `src/games/kuhn_4p.rs`: four-player Kuhn poker rules and tests.
- `src/engine.rs`: shared train/optimize/replay request layer.
- `src/replay.rs`: strategy validation, exact evaluation, and sampled replay.
- `src/wasm.rs`: WASM bindings used by the browser worker.
- `src/main.rs`: CLI entrypoint.
- `web/src/components/strategy-trainer.tsx`: train tab UI.
- `web/src/components/strategy-workbench.tsx`: explore tab UI.
- `web/src/components/practice/`: practice mode UI.
- `web/src/lib/server/strategy-store.ts`: workspace file IO plus native engine execution.
- `web/src/workers/engine.worker.ts`: browser WASM execution worker.

## Development Checks

Rust:

```bash
cargo fmt
cargo build
cargo test
cargo clippy --all-targets --all-features -- -D warnings
```

Web:

```bash
cd web
npm run build
npm run lint
npm test
```
