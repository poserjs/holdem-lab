# AGENT.md

## Repository Summary

This repo has two connected surfaces:

- a Rust crate and CLI for Kuhn poker CFR;
- a Next.js strategy lab in `web/` that uses the same Rust engine through WASM
  or a server-native bridge.

The shared engine supports three commands end to end:

- `train`: create a fresh strategy from scratch;
- `optimize`: continue CFR from a saved strategy;
- `replay`: evaluate a saved strategy exactly and by sampled hands.

## What Matters Most

- The strategy JSON schema is shared across Rust, WASM, and Next.js.
- `locked` infosets are first-class and must survive load, edit, save, and
  optimize flows.
- Backward compatibility matters: older JSON without `locked` should still load
  as `locked: false`.
- The web app treats all strategy paths as workspace-relative, even when they
  start with `/`.
- Practice mode only supports strategies whose `game` is `kuhn_poker`.

## Main Code Map

Rust:

- `src/cfr.rs`: trainer, export types, import validation, locked-infoset behavior.
- `src/engine.rs`: shared request layer for train/optimize/replay.
- `src/replay.rs`: exact evaluation and sampled replay.
- `src/wasm.rs`: WASM bindings for the browser worker.
- `src/main.rs`: CLI commands and file output.

Web:

- `web/src/components/strategy-lab.tsx`: tab shell, shared selected strategy, persisted settings.
- `web/src/components/strategy-trainer.tsx`: train tab.
- `web/src/components/strategy-workbench.tsx`: load/edit/save/replay/optimize tab.
- `web/src/components/practice/`: practice mode.
- `web/src/lib/engine-types.ts`: TS command and response contract.
- `web/src/lib/strategy-types.ts`: TS strategy schema normalization.
- `web/src/lib/server/strategy-store.ts`: workspace file IO and native engine execution.
- `web/src/workers/engine.worker.ts`: browser WASM execution.

## Architecture Notes

- `Browser WASM` is the default web backend. It runs engine work in a Web Worker
  and then persists strategy files through `/api/strategies/save`.
- `Server Native` runs through `/api/engine`, which calls the Rust executable if
  `target/release/holdem-cfr-kuhn` exists, otherwise falls back to
  `cargo run --release --`.
- The web app has four tabs: `Train`, `Explore`, `Practice`, `Settings`.
- `Settings` persists the strategy directory and execution backend in browser
  storage.
- `Explore` keeps unsaved in-memory edits and prompts before navigation that
  would discard them.

## Change Guardrails

- If you change engine request or response shapes, keep Rust and TypeScript in
  sync across `src/engine.rs`, `src/wasm.rs`, `web/src/lib/engine-types.ts`,
  `web/src/workers/engine.worker.ts`, and `web/src/lib/server/engine.ts`.
- If you change strategy JSON fields, update both Rust and TypeScript schema
  handling, plus any docs and tests that depend on the format.
- Do not break workspace path containment in the web server helpers.
- Preserve the small, readable style of the Rust code. The repo favors explicit
  types and straightforward control flow over clever abstractions.

## Typical Commands

```bash
cargo run --release -- train --iterations 100000 --output strategies/kuhn_strategy.json
cargo run --release -- optimize --input strategies/kuhn_strategy.json --iterations 100000
cargo run --release -- replay --input strategies/kuhn_strategy.json --hands 100000 --seed 7
cargo fmt
cargo build
cargo test
cargo clippy --all-targets --all-features -- -D warnings
```

If work touches `web/`:

```bash
cd web
npm run build
npm run lint
npm test
npm pack --dry-run
```

## Finish Criteria

Rust changes are not complete until these pass:

- `cargo fmt`
- `cargo build`
- `cargo test`
- `cargo clippy --all-targets --all-features -- -D warnings`

If work touches `web/`, also run:

- `cd web && npm run build`
- `cd web && npm run lint`
- `cd web && npm test`
- `cd web && npm pack --dry-run`

If any check is skipped or fails, call it out explicitly in the handoff.
