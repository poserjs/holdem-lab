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
    case "check,check,check": {
      const winner = cards[0] === "A" ? 0 : cards[1] === "A" ? 1 : 2;
      return {
        history_key: "p0:c/p1:c/p2:c",
        legal_actions: [],
        next_player: null,
        utility:
          winner === 0 ? [2, -1, -1] : winner === 1 ? [-1, 2, -1] : [-1, -1, 2],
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
    cards: ["A", "Q", "K"],
    undealtCard: "J",
    history: [],
    contributions: [1, 1, 1],
    folded: [false, false, false],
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
    game: "kuhn_3p",
    players: ["player_0", "player_1", "player_2"],
    iterations: 1,
    expected_utilities: [0, 0, 0],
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

test("applyHeroActionCore advances through two robot turns using the injected inspector", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_3p",
    players: ["player_0", "player_1", "player_2"],
    iterations: 1,
    expected_utilities: [0, 0, 0],
    info_sets: [
      {
        key: "player=1|card=Q|history=p0:c",
        player: 1,
        visits: 1,
        locked: false,
        actions: [
          {
            name: "check",
            average_probability: 1,
            cumulative_regret: 0,
          },
          {
            name: "bet",
            average_probability: 0,
            cumulative_regret: 0,
          },
        ],
      },
      {
        key: "player=2|card=K|history=p0:c/p1:c",
        player: 2,
        visits: 1,
        locked: false,
        actions: [
          {
            name: "check",
            average_probability: 1,
            cumulative_regret: 0,
          },
          {
            name: "bet",
            average_probability: 0,
            cumulative_regret: 0,
          },
        ],
      },
    ],
  } satisfies StrategyReport);

  const nextSession = applyHeroActionCore(inspectState, baseSession, strategyLookup, "check");

  assert.equal(nextSession.status, "complete");
  assert.equal(nextSession.handsCompleted, 1);
  assert.equal(nextSession.heroUtility, 2);
  assert.equal(
    nextSession.activeHand.summary,
    "Showdown Player 0 (A) beats Player 1 (Q) and Player 2 (K). You win 2 chips.",
  );
});

test("dealNextHandCore rotates the hero seat when filters allow any player", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_3p",
    players: ["player_0", "player_1", "player_2"],
    iterations: 1,
    expected_utilities: [0, 0, 0],
    info_sets: [],
  } satisfies StrategyReport);

  const firstSession = createPracticeSessionCore(inspectState, strategyLookup, {
    seed: 7,
    targetHands: 3,
    filters: { heroPlayer: "any", heroCard: "any" },
  });

  const secondSession = dealNextHandCore(inspectState, {
    ...firstSession,
    status: "settled",
    handsCompleted: 1,
  }, strategyLookup);

  assert.equal(firstSession.activeHand.heroPlayer, 0);
  assert.equal(secondSession.activeHand.heroPlayer, 1);
});
