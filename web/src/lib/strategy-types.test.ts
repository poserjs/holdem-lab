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

test("parseStrategyReport accepts kuhn_3p reports", () => {
  const report = parseStrategyReport({
    game: "kuhn_3p",
    players: ["player_0", "player_1", "player_2"],
    iterations: 24,
    expected_utilities: [0.1, -0.05, -0.05],
    info_sets: [
      {
        key: "player=2|card=A|history=p0:c/p1:b",
        player: 2,
        visits: 10,
        locked: false,
        actions: [
          {
            name: "call",
            average_probability: 0.7,
            cumulative_regret: 0,
          },
          {
            name: "fold",
            average_probability: 0.3,
            cumulative_regret: 0,
          },
        ],
      },
    ],
  });

  assert.equal(report.game, "kuhn_3p");
  assert.equal(report.players.length, 3);
  assert.equal(report.info_sets[0].actions[0].name, "call");
});

test("parseStrategyReport accepts kuhn_4p reports", () => {
  const report = parseStrategyReport({
    game: "kuhn_4p",
    players: ["player_0", "player_1", "player_2", "player_3"],
    iterations: 120,
    expected_utilities: [0.1, -0.02, -0.03, -0.05],
    info_sets: [
      {
        key: "player=3|card=A|history=p0:c/p1:c/p2:b",
        player: 3,
        visits: 12,
        locked: false,
        actions: [
          {
            name: "call",
            average_probability: 0.8,
            cumulative_regret: 0,
          },
          {
            name: "fold",
            average_probability: 0.2,
            cumulative_regret: 0,
          },
        ],
      },
    ],
  });

  assert.equal(report.game, "kuhn_4p");
  assert.equal(report.players.length, 4);
  assert.equal(report.info_sets[0].actions[0].name, "call");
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
