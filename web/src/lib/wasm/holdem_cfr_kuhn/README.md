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

Each information set now also carries a `locked` boolean. When `locked` is
`true`, the `optimize` command keeps that infoset's action mix fixed while CFR
continues updating the rest of the tree. Older JSON files that do not include
`locked` still load correctly and default to `false`.

## Web Strategy Lab

A Next.js strategy editor lives in [`web/`](./web). It can:

- scan the workspace for saved strategy JSON files;
- load a strategy into a tree explorer grouped by player and history;
- edit action probabilities with sliders;
- lock or unlock any information set directly in the editor;
- choose between a browser-side WASM worker by default and an optional server-native Rust backend;
- train a brand-new strategy file with the shared engine API;
- save the edited strategy to the same path or a new JSON file;
- optimize the loaded strategy with the selected backend and write the result back to disk;
- replay the edited strategy through the selected backend;
- show a range-style matrix for the selected decision spot;
- highlight locked infosets with a separate color treatment.

Run it with:

```bash
cd web
npm run dev
```

For the default production build that emits the browser WASM package before
building Next.js:

```bash
cd web
npm run build
```

If you also want the optional server-native executable available in that
deployment, build it explicitly:

```bash
cd web
npm run build:with-native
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
  - whether optimization should keep it locked;
  - average action probabilities;
  - cumulative regrets.

Example infoset entry:

```json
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
```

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
