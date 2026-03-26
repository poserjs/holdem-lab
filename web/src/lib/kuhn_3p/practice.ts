"use client";

import { inspectKuhn3pState } from "@/lib/kuhn_3p/engine-rules";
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
  practiceSeats,
  seatToPlayer,
} from "@/lib/kuhn_3p/practice-core";

export type {
  ActivePracticeHand,
  PracticeActor,
  PracticeCardFilter,
  PracticeFilters,
  PracticeHandResult,
  PracticeHistoryEntry,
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
} from "@/lib/kuhn_3p/practice-core";

export {
  averageUtility,
  canDealNextHand,
  createStrategyLookup,
  describeHistory,
  formatDelta,
  heroSeat,
  playerToSeat,
  practiceSeatLabel,
  practiceSeats,
  seatToPlayer,
};

export function createPracticeSession(
  strategyLookup: Parameters<typeof createPracticeSessionCore>[1],
  options: Parameters<typeof createPracticeSessionCore>[2],
) {
  return createPracticeSessionCore(inspectKuhn3pState, strategyLookup, options);
}

export function dealNextHand(
  session: Parameters<typeof dealNextHandCore>[1],
  strategyLookup: Parameters<typeof dealNextHandCore>[2],
) {
  return dealNextHandCore(inspectKuhn3pState, session, strategyLookup);
}

export function applyHeroAction(
  session: Parameters<typeof applyHeroActionCore>[1],
  strategyLookup: Parameters<typeof applyHeroActionCore>[2],
  action: Parameters<typeof applyHeroActionCore>[3],
) {
  return applyHeroActionCore(inspectKuhn3pState, session, strategyLookup, action);
}

export function getHeroStrategyHint(
  hand: Parameters<typeof getHeroStrategyHintCore>[1],
  strategyLookup: Parameters<typeof getHeroStrategyHintCore>[2],
) {
  return getHeroStrategyHintCore(inspectKuhn3pState, hand, strategyLookup);
}
