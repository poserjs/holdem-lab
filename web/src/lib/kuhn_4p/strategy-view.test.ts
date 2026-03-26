import test from "node:test";
import assert from "node:assert/strict";

import type { StrategyReport } from "@/lib/strategy-types";
import { kuhnFourPlayerStrategyViewAdapter } from "@/lib/kuhn_4p/strategy-view";

const strategy: StrategyReport = {
  format_version: 1,
  game: "kuhn_4p",
  players: ["player_0", "player_1", "player_2", "player_3"],
  iterations: 10,
  expected_utilities: [0.1, -0.02, -0.03, -0.05],
  info_sets: [
    {
      key: "player=0|card=T|history=root",
      player: 0,
      visits: 1,
      locked: false,
      actions: [
        { name: "check", average_probability: 0.7, cumulative_regret: 0 },
        { name: "bet", average_probability: 0.3, cumulative_regret: 0 },
      ],
    },
    {
      key: "player=0|card=A|history=root",
      player: 0,
      visits: 1,
      locked: false,
      actions: [
        { name: "check", average_probability: 0.1, cumulative_regret: 0 },
        { name: "bet", average_probability: 0.9, cumulative_regret: 0 },
      ],
    },
    {
      key: "player=3|card=K|history=p0:c/p1:c/p2:b",
      player: 3,
      visits: 1,
      locked: false,
      actions: [
        { name: "call", average_probability: 0.8, cumulative_regret: 0 },
        { name: "fold", average_probability: 0.2, cumulative_regret: 0 },
      ],
    },
  ],
};

test("kuhnFourPlayerStrategyViewAdapter groups infosets by actor-tagged history", () => {
  const groups = kuhnFourPlayerStrategyViewAdapter.buildDecisionGroups(strategy);

  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.id, "player:0|history:root");
  assert.deepEqual(groups[0]?.cards, ["A", "T"]);
  assert.equal(groups[1]?.history, "p0:c/p1:c/p2:b");
});

test("kuhnFourPlayerStrategyViewAdapter builds tree paths and rows", () => {
  const tree = kuhnFourPlayerStrategyViewAdapter.buildDecisionTree(strategy);
  const root = tree[0];

  assert.equal(root?.pathLabel, "Opening action");

  const rows = kuhnFourPlayerStrategyViewAdapter.buildDecisionTableRows(
    strategy,
    [],
    root?.infoSetKeys ?? [],
  );

  assert.deepEqual(
    rows.map((row) => row.card),
    ["A", "T"],
  );
});
