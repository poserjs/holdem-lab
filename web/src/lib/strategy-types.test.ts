import test from "node:test";
import assert from "node:assert/strict";

import { parseStrategyReport } from "./strategy-types";

test("parseStrategyReport normalizes valid reports", () => {
  const report = parseStrategyReport({
    game: "kuhn_poker",
    players: ["player_0", "player_1"],
    iterations: 12,
    expected_utilities: [0, 0],
    info_sets: [
      {
        key: "player=0|card=J|history=root",
        player: 0,
        visits: 10,
        actions: [
          {
            name: "check",
            average_probability: 0.5,
            cumulative_regret: 0,
          },
          {
            name: "bet",
            average_probability: 0.5,
            cumulative_regret: 0,
          },
        ],
      },
    ],
  });

  assert.equal(report.game, "kuhn_2p");
  assert.equal(report.format_version, 1);
  assert.equal(report.info_sets[0].locked, false);
  assert.equal(report.info_sets[0].actions[0].name, "check");
});

test("parseStrategyReport rejects malformed nested fields", () => {
  assert.throws(
    () =>
      parseStrategyReport({
        game: "kuhn_poker",
        players: ["player_0", "player_1"],
        iterations: 12,
        expected_utilities: [0, 0],
        info_sets: [
          {
            key: "player=0|card=J|history=root",
            player: 0,
            visits: 10,
            actions: [
              {
                name: "check",
                average_probability: "0.5",
                cumulative_regret: 0,
              },
            ],
          },
        ],
      }),
    /average_probability must be a finite number\./,
  );
});
