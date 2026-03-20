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
cargo run --release -- --iterations 100000 --output artifacts/kuhn_strategy.json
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

## Project layout

- `src/game.rs`: reusable extensive-form game interface.
- `src/cfr.rs`: generic vanilla CFR trainer.
- `src/games/kuhn.rs`: Kuhn poker rules and tests.
- `src/main.rs`: command-line entry point and JSON writer.
