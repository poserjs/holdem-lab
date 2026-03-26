"use client";

import { inspectKuhnState } from "@/lib/kuhn/engine-rules";
import {
  applyHeroActionCore,
  averageUtility,
  canDealNextHand,
  createPracticeSessionCore,
  createStrategyLookup,
  dealNextHandCore,
  describeHistory,
  formatDelta,
  getHeroStrategyHintCore,
  heroSeat,
  playerToSeat,
  practiceSeatLabel,
  robotSeat,
  seatToPlayer,
} from "@/lib/kuhn/practice-core";

export type {
  ActivePracticeHand,
  PracticeActor,
  PracticeCardFilter,
  PracticeFilters,
  PracticeHandResult,
  PracticePlayerFilter,
  PracticeSeat,
  PracticeSession,
  PracticeStateInspector,
  PracticeStateSnapshot,
  PracticeStatus,
  PracticeStrategyHint,
  StrategyLookup,
  KuhnAction,
  KuhnCard,
  KuhnPlayer,
} from "@/lib/kuhn/practice-core";

export {
  averageUtility,
  canDealNextHand,
  createStrategyLookup,
  describeHistory,
  formatDelta,
  heroSeat,
  playerToSeat,
  practiceSeatLabel,
  robotSeat,
  seatToPlayer,
};

export function createPracticeSession(
  strategyLookup: Parameters<typeof createPracticeSessionCore>[1],
  options: Parameters<typeof createPracticeSessionCore>[2],
) {
  return createPracticeSessionCore(inspectKuhnState, strategyLookup, options);
}

export function dealNextHand(
  session: Parameters<typeof dealNextHandCore>[1],
  strategyLookup: Parameters<typeof dealNextHandCore>[2],
) {
  return dealNextHandCore(inspectKuhnState, session, strategyLookup);
}

export function applyHeroAction(
  session: Parameters<typeof applyHeroActionCore>[1],
  strategyLookup: Parameters<typeof applyHeroActionCore>[2],
  action: Parameters<typeof applyHeroActionCore>[3],
) {
  return applyHeroActionCore(inspectKuhnState, session, strategyLookup, action);
}

export function getHeroStrategyHint(
  hand: Parameters<typeof getHeroStrategyHintCore>[1],
  strategyLookup: Parameters<typeof getHeroStrategyHintCore>[2],
) {
  return getHeroStrategyHintCore(inspectKuhnState, hand, strategyLookup);
}
