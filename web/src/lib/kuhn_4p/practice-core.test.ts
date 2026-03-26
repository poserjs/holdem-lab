import test from "node:test";
import assert from "node:assert/strict";

import {
  applyHeroActionCore,
  createPracticeSessionCore,
  createStrategyLookup,
  dealNextHandCore,
  getHeroStrategyHintCore,
  type PracticeSession,
  type PracticeStateInspector,
} from "./practice-core";
import type { StrategyReport } from "../strategy-types";

function winnerFor(cards: ["T" | "J" | "Q" | "K" | "A", "T" | "J" | "Q" | "K" | "A", "T" | "J" | "Q" | "K" | "A", "T" | "J" | "Q" | "K" | "A"]): 0 | 1 | 2 | 3 {
  const cardRank = ["T", "J", "Q", "K", "A"];
  let winner: 0 | 1 | 2 | 3 = 0;

  for (const player of [1, 2, 3] as const) {
    if (cardRank.indexOf(cards[player]) > cardRank.indexOf(cards[winner])) {
      winner = player;
    }
  }

  return winner;
}

const inspectState: PracticeStateInspector = ({ cards, history }) => {
  const key = history.join(",");

  switch (key) {
    case "":
      return {
        history_key: "root",
        legal_actions: ["check", "bet"],
        next_player: 0,
        utility: null,
      };
    case "check":
      return {
        history_key: "p0:c",
        legal_actions: ["check", "bet"],
        next_player: 1,
        utility: null,
      };
    case "check,check":
      return {
        history_key: "p0:c/p1:c",
        legal_actions: ["check", "bet"],
        next_player: 2,
        utility: null,
      };
    case "check,check,check":
      return {
        history_key: "p0:c/p1:c/p2:c",
        legal_actions: ["check", "bet"],
        next_player: 3,
        utility: null,
      };
    case "check,check,check,check": {
      const winner = winnerFor(cards);
      return {
        history_key: "p0:c/p1:c/p2:c/p3:c",
        legal_actions: [],
        next_player: null,
        utility:
          winner === 0
            ? [3, -1, -1, -1]
            : winner === 1
              ? [-1, 3, -1, -1]
              : winner === 2
                ? [-1, -1, 3, -1]
                : [-1, -1, -1, 3],
      };
    }
    default:
      throw new Error(`unexpected test history: ${key}`);
  }
};

const baseSession: PracticeSession = {
  targetHands: 1,
  handsCompleted: 0,
  sequenceHandsDealt: 1,
  heroUtility: 0,
  robotUtility: 0,
  heroWins: 0,
  robotWins: 0,
  seed: 7,
  filters: { heroPlayer: "any", heroCard: "any" },
  rngState: 7,
  status: "hero-turn",
  activeHand: {
    handNumber: 1,
    heroPlayer: 0,
    cards: ["A", "Q", "K", "J"],
    undealtCard: "T",
    history: [],
    contributions: [1, 1, 1, 1],
    folded: [false, false, false, false],
    nextPlayer: 0,
    availableHeroActions: ["check", "bet"],
    log: ["Hand 1 begins."],
    summary: null,
    utility: null,
    warningKeys: [],
  },
  recentResults: [],
  warnings: [],
};

test("getHeroStrategyHintCore reports a fallback when no infoset exists", () => {
  const strategy = createStrategyLookup({
    format_version: 1,
    game: "kuhn_4p",
    players: ["player_0", "player_1", "player_2", "player_3"],
    iterations: 1,
    expected_utilities: [0, 0, 0, 0],
    info_sets: [],
  } satisfies StrategyReport);

  const hint = getHeroStrategyHintCore(inspectState, baseSession.activeHand, strategy);
  assert.ok(hint);
  assert.equal(hint.isFallback, true);
  assert.deepEqual(
    hint.actions.map((action) => action.action),
    ["check", "bet"],
  );
});

test("applyHeroActionCore advances through three robot turns using the injected inspector", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_4p",
    players: ["player_0", "player_1", "player_2", "player_3"],
    iterations: 1,
    expected_utilities: [0, 0, 0, 0],
    info_sets: [
      {
        key: "player=1|card=Q|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=K|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=3|card=J|history=p0:c/p1:c/p2:c",
        player: 3,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
    ],
  } satisfies StrategyReport);

  const nextSession = applyHeroActionCore(inspectState, baseSession, strategyLookup, "check");

  assert.equal(nextSession.status, "complete");
  assert.equal(nextSession.handsCompleted, 1);
  assert.equal(nextSession.heroUtility, 3);
  assert.equal(
    nextSession.activeHand.summary,
    "Showdown Player 0 (A) beats Player 1 (Q), Player 2 (K), and Player 3 (J). You win 3 chips.",
  );
});

test("dealNextHandCore rotates the hero seat when filters allow any player", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_4p",
    players: ["player_0", "player_1", "player_2", "player_3"],
    iterations: 1,
    expected_utilities: [0, 0, 0, 0],
    info_sets: [],
  } satisfies StrategyReport);

  const firstSession = createPracticeSessionCore(inspectState, strategyLookup, {
    seed: 7,
    targetHands: 3,
    filters: { heroPlayer: "any", heroCard: "any" },
  });

  const secondSession = dealNextHandCore(
    inspectState,
    {
      ...firstSession,
      status: "settled",
      handsCompleted: 1,
    },
    strategyLookup,
  );

  assert.equal(firstSession.activeHand.heroPlayer, 0);
  assert.equal(secondSession.activeHand.heroPlayer, 1);
});

test("createPracticeSessionCore honors the hero seat filter", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_4p",
    players: ["player_0", "player_1", "player_2", "player_3"],
    iterations: 1,
    expected_utilities: [0, 0, 0, 0],
    info_sets: [
      {
        key: "player=0|card=T|history=root",
        player: 0,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=0|card=J|history=root",
        player: 0,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=0|card=Q|history=root",
        player: 0,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=0|card=K|history=root",
        player: 0,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=0|card=A|history=root",
        player: 0,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=1|card=T|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=1|card=J|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=1|card=Q|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=1|card=K|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=1|card=A|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=T|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=J|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=Q|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=K|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
      {
        key: "player=2|card=A|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          { name: "check", average_probability: 1, cumulative_regret: 0 },
          { name: "bet", average_probability: 0, cumulative_regret: 0 },
        ],
      },
    ],
  } satisfies StrategyReport);

  const session = createPracticeSessionCore(inspectState, strategyLookup, {
    seed: 7,
    targetHands: 1,
    filters: { heroPlayer: 3, heroCard: "any" },
  });

  assert.equal(session.activeHand.heroPlayer, 3);
});
