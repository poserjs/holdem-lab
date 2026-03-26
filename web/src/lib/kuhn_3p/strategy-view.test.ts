import test from "node:test";
import assert from "node:assert/strict";

import type { StrategyReport } from "@/lib/strategy-types";
import { kuhnThreePlayerStrategyViewAdapter } from "@/lib/kuhn_3p/strategy-view";

const strategy: StrategyReport = {
  format_version: 1,
  game: "kuhn_3p",
  players: ["player_0", "player_1", "player_2"],
  iterations: 10,
  expected_utilities: [0.1, -0.05, -0.05],
  info_sets: [
    {
      key: "player=0|card=J|history=root",
      player: 0,
      visits: 1,
      locked: false,
      actions: [
        { name: "check", average_probability: 0.5, cumulative_regret: 0 },
        { name: "bet", average_probability: 0.5, cumulative_regret: 0 },
      ],
    },
    {
      key: "player=0|card=A|history=root",
      player: 0,
      visits: 1,
      locked: false,
      actions: [
        { name: "check", average_probability: 0.2, cumulative_regret: 0 },
        { name: "bet", average_probability: 0.8, cumulative_regret: 0 },
      ],
    },
    {
      key: "player=2|card=K|history=p0:c/p1:b",
      player: 2,
      visits: 1,
      locked: false,
      actions: [
        { name: "call", average_probability: 0.7, cumulative_regret: 0 },
        { name: "fold", average_probability: 0.3, cumulative_regret: 0 },
      ],
    },
  ],
};

test("kuhnThreePlayerStrategyViewAdapter groups infosets by actor-tagged history", () => {
  const groups = kuhnThreePlayerStrategyViewAdapter.buildDecisionGroups(strategy);

  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.id, "player:0|history:root");
  assert.deepEqual(groups[0]?.cards, ["A", "J"]);
  assert.equal(groups[1]?.history, "p0:c/p1:b");
});

test("kuhnThreePlayerStrategyViewAdapter builds tree paths and rows", () => {
  const tree = kuhnThreePlayerStrategyViewAdapter.buildDecisionTree(strategy);
  const root = tree[0];

  assert.equal(root?.pathLabel, "Opening action");

  const rows = kuhnThreePlayerStrategyViewAdapter.buildDecisionTableRows(
    strategy,
    [],
    root?.infoSetKeys ?? [],
  );

  assert.deepEqual(
    rows.map((row) => row.card),
    ["A", "J"],
  );
});
