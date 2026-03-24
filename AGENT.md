# AGENT.md

## Project Summary

This repository is a small Rust demo for Kuhn poker using vanilla Counterfactual Regret Minimization (CFR).

Core responsibilities:

- train an approximate equilibrium strategy for Kuhn poker;
- export the average strategy as JSON artifacts, including per-infoset `locked`
  state;
- replay saved strategy JSON files with a fixed RNG seed and report exact plus sampled outcomes.

Important modules:

- `src/game.rs`: generic extensive-form game interface;
- `src/cfr.rs`: reusable CFR trainer and JSON export types;
- `src/games/kuhn.rs`: Kuhn poker rules and tests;
- `src/replay.rs`: strategy loading, validation, exact evaluation, and sampled replay;
- `src/main.rs`: CLI entrypoint with `train` and `replay` subcommands.

## Working Style

Treat this as a normal Rust project:

- prefer small, explicit types and straightforward control flow over clever abstractions;
- preserve the current style of human-readable comments and educational code;
- keep public JSON structures backward-compatible unless a format change is explicitly intended;
- preserve the `locked` infoset flag when loading, saving, or optimizing
  strategies;
- validate CLI and replay inputs with explicit errors instead of silent fallback behavior;
- keep changes local and composable rather than rewriting unrelated parts of the demo.

## Typical Workflow

When making changes:

1. Read the relevant module boundaries first.
2. Make the smallest coherent change that solves the task.
3. Update docs or CLI help when behavior changes.
4. Add or adjust tests when behavior is new or risky.

Useful commands:

```bash
cargo run --release -- train --iterations 100000 --output artifacts/kuhn_strategy.json
cargo run --release -- replay --input artifacts/kuhn_strategy.json --hands 100000 --seed 7
cargo fmt
cargo build
cargo test
cargo clippy --all-targets --all-features -- -D warnings
```

Rust toolchain requirements:

- keep `rustfmt` and `clippy` installed via the repository toolchain configuration.

If work touches the Next.js app in `web/`, also treat it as a normal package workflow:

```bash
cd web
npm run build
npm run lint
npm test
npm pack --dry-run
```

## Finish Criteria

Do not consider work complete until all of the following have been run successfully:

- `cargo fmt`
- `cargo build`
- `cargo test`
- `cargo clippy --all-targets --all-features -- -D warnings`

If work touches the Next.js app in `web/`, also run:

- `cd web && npm run build`
- `cd web && npm run lint`
- `cd web && npm test`
- `cd web && npm pack --dry-run`

If any of those cannot be run, call that out explicitly in the final handoff.
