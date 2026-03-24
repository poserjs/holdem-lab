# Kuhn Poker CFR Demo

This project is a very small Rust demo that trains an approximate Nash strategy for Kuhn poker with vanilla Counterfactual Regret Minimization (CFR).

The code is intentionally organized so the CFR engine is generic and the Kuhn rules live in a separate module. That makes it easier to extend later with:

- more cards;
- more players;
- extra actions such as multiple raises;
- multiple betting rounds;
- additional chance events such as board cards.

## Run

```bash
cargo run --release -- train --iterations 100000 --output artifacts/kuhn_strategy.json
```

## Replay A Saved Strategy

Once you have a JSON export, you can replay it over sampled hands with a fixed seed:

```bash
cargo run --release -- replay \
  --input artifacts/kuhn_strategy.json \
  --hands 100000 \
  --seed 7
```

For machine-readable output, emit the replay summary as JSON:

```bash
cargo run --release -- replay \
  --input artifacts/kuhn_strategy.json \
  --hands 100000 \
  --seed 7 \
  --format json
```

Replay normalizes the per-action weights stored in each information set, so you
can edit the exported probabilities by hand to explore how the strategy value
changes. Weights must still be finite and non-negative.

## Web Strategy Lab

A Next.js strategy editor lives in [`web/`](./web). It can:

- scan the workspace for saved strategy JSON files;
- load a strategy into a tree explorer grouped by player and history;
- edit action probabilities with sliders;
- save the edited strategy to the same path or a new JSON file;
- replay the edited strategy through the existing Rust `replay` command;
- show a range-style matrix for the selected decision spot.

Run it with:

```bash
cd web
npm run dev
```

## What gets exported

The JSON report includes:

- the game name;
- player labels;
- iteration count;
- expected utilities under the learned average strategy;
- one entry per information set with:
  - its key;
  - which player acts there;
  - how often CFR visited it;
  - average action probabilities;
  - cumulative regrets.

The replay output includes:

- the saved expected utilities from the input file;
- the exact expected utilities recomputed from the loaded weights;
- the realized total and per-hand utilities from the sampled replay;
- the RNG seed and hand count used to generate the sample.

## Project layout

- `src/game.rs`: reusable extensive-form game interface.
- `src/cfr.rs`: generic vanilla CFR trainer.
- `src/games/kuhn.rs`: Kuhn poker rules and tests.
- `src/main.rs`: command-line entry point and JSON writer.
