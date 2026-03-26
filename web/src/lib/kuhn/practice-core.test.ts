import test from "node:test";
import assert from "node:assert/strict";

import {
  applyHeroActionCore,
  createStrategyLookup,
  getHeroStrategyHintCore,
  type PracticeSession,
  type PracticeStateInspector,
} from "./practice-core";
import type { StrategyReport } from "../strategy-types";

function cardRank(card: "J" | "Q" | "K"): number {
  return card === "J" ? 0 : card === "Q" ? 1 : 2;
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
        history_key: "c",
        legal_actions: ["check", "bet"],
        next_player: 1,
        utility: null,
      };
    case "check,check":
      return {
        history_key: "cc",
        legal_actions: [],
        next_player: null,
        utility:
          cardRank(cards[0]) > cardRank(cards[1]) ? [1, -1] : [-1, 1],
      };
    case "check,bet":
      return {
        history_key: "cb",
        legal_actions: ["call", "fold"],
        next_player: 0,
        utility: null,
      };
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
    cards: ["K", "J"],
    history: [],
    contributions: [1, 1],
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
    game: "kuhn_2p",
    players: ["player_0", "player_1"],
    iterations: 1,
    expected_utilities: [0, 0],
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

test("applyHeroActionCore advances through robot turns using the injected state inspector", () => {
  const strategyLookup = createStrategyLookup({
    format_version: 1,
    game: "kuhn_2p",
    players: ["player_0", "player_1"],
    iterations: 1,
    expected_utilities: [0, 0],
    info_sets: [
      {
        key: "player=1|card=J|history=c",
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
    ],
  } satisfies StrategyReport);

  const nextSession = applyHeroActionCore(inspectState, baseSession, strategyLookup, "check");

  assert.equal(nextSession.status, "complete");
  assert.equal(nextSession.handsCompleted, 1);
  assert.equal(nextSession.heroUtility, 1);
  assert.equal(nextSession.activeHand.summary, "Showdown K beats J. You win 1 chip.");
});
