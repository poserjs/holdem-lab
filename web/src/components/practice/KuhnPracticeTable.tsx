"use client";

import Image from "next/image";

import type {
  ActivePracticeHand,
  KuhnAction,
  PracticeSeat,
  PracticeStrategyHint,
  PracticeStatus,
} from "@/lib/kuhn/practice";
import {
  describeHistory,
  formatDelta,
  heroSeat,
  practiceSeatLabel,
  seatToPlayer,
} from "@/lib/kuhn/practice";
import styles from "@/components/practice/KuhnPracticeTable.module.css";

type KuhnPracticeTableProps = {
  hand: ActivePracticeHand | null;
  status: PracticeStatus | null;
  targetHands: number;
  handsCompleted: number;
  heroUtility: number;
  showHandLog: boolean;
  onShowHandLogChange: (checked: boolean) => void;
  showStrategyHints: boolean;
  onShowStrategyHintsChange: (checked: boolean) => void;
  heroStrategyHint: PracticeStrategyHint | null;
  onHeroAction: (action: KuhnAction) => void;
  onDealNextHand: () => void;
  canDealNextHand: boolean;
};

type TablePlayer = {
  seat: PracticeSeat;
  name: string;
  icon: string;
  roleLabel: string;
  sessionLabel: string;
  card: string;
  committed: number;
  isHero: boolean;
  isActing: boolean;
  isFolded: boolean;
  lastAction: string;
  badge: string;
};

type ResultBanner = {
  headline: string;
  detail: string;
  tone: "win" | "loss" | "neutral";
};

const TABLE_PLAYERS = {
  1: {
    name: "Robot",
    icon: "/avatars/male-4.png",
  },
  2: {
    name: "You",
    icon: "/avatars/female-2.png",
  },
} as const;

const CARD_SUITS: Record<string, string> = {
  J: "♠",
  Q: "♥",
  K: "♣",
};

function classes(...tokens: Array<string | false | undefined>): string {
  return tokens.filter(Boolean).join(" ");
}

function SwitchToggle({
  checked,
  onToggle,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`matrix-switch ${checked ? "matrix-switch-on" : ""}`}
      onClick={() => onToggle(!checked)}
    >
      <span className="matrix-switch-track" aria-hidden />
      <span className="matrix-switch-thumb" aria-hidden />
    </button>
  );
}

function actionLabel(action: KuhnAction): string {
  if (action === "check") {
    return "Check";
  }

  if (action === "bet") {
    return "Bet";
  }

  if (action === "call") {
    return "Call";
  }

  return "Fold";
}

function pastTense(action: KuhnAction): string {
  if (action === "check") {
    return "Checked";
  }

  if (action === "bet") {
    return "Bet";
  }

  if (action === "call") {
    return "Called";
  }

  return "Folded";
}

function formatCard(card: string) {
  return {
    rank: card,
    suit: CARD_SUITS[card] ?? "•",
    isRed: card === "Q",
  };
}

function formatChipCount(value: number): string {
  return `${value} ${value === 1 ? "chip" : "chips"}`;
}

function buildResultBanner(hand: ActivePracticeHand): ResultBanner | null {
  if (!hand.summary || !hand.utility) {
    return null;
  }

  const heroDelta = hand.utility[hand.heroPlayer];
  const amount = Math.abs(heroDelta);

  if (heroDelta > 0) {
    return {
      headline: `You won ${formatChipCount(amount)}`,
      detail: hand.summary,
      tone: "win",
    };
  }

  if (heroDelta < 0) {
    return {
      headline: `You lost ${formatChipCount(amount)}`,
      detail: hand.summary,
      tone: "loss",
    };
  }

  return {
    headline: "Hand complete",
    detail: hand.summary,
    tone: "neutral",
  };
}

function formatHintPercentage(percentage: number): string {
  const rounded = Math.round(percentage * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function hintSummary(hint: PracticeStrategyHint): string {
  return hint.actions
    .map(({ action, percentage }) => `${actionLabel(action)} ${formatHintPercentage(percentage)}`)
    .join(" • ");
}

function hintAriaLabel(hint: PracticeStrategyHint): string {
  const sourceLabel = hint.isFallback ? "Uniform fallback" : "Suggested mix";
  return `${sourceLabel}. ${hintSummary(hint)}. With ${hint.card} after ${hint.history}.`;
}

function cardBack() {
  return (
    <div className={styles.cardBack}>
      <span>?</span>
    </div>
  );
}

function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampCoordinate(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function chipOffsetBySeatCount(totalSeats: number): number {
  if (totalSeats >= 5) {
    return 7;
  }

  return 8;
}

function buildSeatPositions(
  orderedSeats: number[],
  anchoredHeroSeat: number | null,
): Map<number, { x: number; y: number }> {
  const positions = new Map<number, { x: number; y: number }>();
  const total = orderedSeats.length;
  if (total === 0) {
    return positions;
  }

  const centerX = 50;
  const centerY = 50;
  const radiusX = total > 2 ? 34 : 0;
  const radiusY = 37;
  const heroIndex = anchoredHeroSeat !== null ? orderedSeats.indexOf(anchoredHeroSeat) : -1;
  const anchorIndex = heroIndex >= 0 ? heroIndex : 0;
  const angleStep = (2 * Math.PI) / total;

  orderedSeats.forEach((seat, index) => {
    const offsetIndex = (index - anchorIndex + total) % total;
    const angle = Math.PI / 2 + offsetIndex * angleStep;
    const anchorInsetY = offsetIndex === 0 ? 3 : 0;
    positions.set(seat, {
      x: roundCoordinate(clampCoordinate(centerX + radiusX * Math.cos(angle), 8, 92)),
      y: roundCoordinate(clampCoordinate(centerY + radiusY * Math.sin(angle) - anchorInsetY, 10, 90)),
    });
  });

  return positions;
}

function playerFolded(player: 0 | 1, history: KuhnAction[]): boolean {
  if (history.at(-1) !== "fold") {
    return false;
  }

  return player === 1 ? history.length === 2 : history.length === 3;
}

function playerLastAction(player: 0 | 1, history: KuhnAction[], status: PracticeStatus | null): string {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const actor = (index % 2) as 0 | 1;
    if (actor !== player) {
      continue;
    }

    const action = history[index];
    return status === "complete" || status === "settled"
      ? actionLabel(action)
      : pastTense(action);
  }

  return "Waiting";
}

function buildPlayers(
  hand: ActivePracticeHand,
  status: PracticeStatus | null,
  heroUtility: number,
): TablePlayer[] {
  const seats: PracticeSeat[] = [1, 2];

  return seats.map((seat) => {
    const player = seatToPlayer(seat, hand.heroPlayer);
    const isHero = seat === heroSeat();
    const revealCard = isHero || hand.utility !== null;
    const card = revealCard ? hand.cards[player] : "";
    const nextPlayer = hand.nextPlayer;
    const roleLabel = `Player ${player}`;
    const sessionLabel = `Session ${formatDelta(isHero ? heroUtility : -heroUtility)}`;
    const acting = nextPlayer === player;
    const folded = playerFolded(player, hand.history);
    const badge = player === 0 ? "P0" : "P1";

    return {
      seat,
      name: TABLE_PLAYERS[seat].name,
      icon: TABLE_PLAYERS[seat].icon,
      roleLabel,
      sessionLabel,
      card,
      committed: hand.contributions[player],
      isHero,
      isActing: acting,
      isFolded: folded,
      lastAction:
        acting && hand.utility === null
          ? isHero
            ? "Your move"
            : "Robot acting"
          : hand.utility
            ? folded
              ? "Folded"
              : "Showdown"
            : playerLastAction(player, hand.history, status),
      badge,
    };
  });
}

export function KuhnPracticeTable({
  hand,
  status,
  targetHands,
  handsCompleted,
  heroUtility,
  showHandLog,
  onShowHandLogChange,
  showStrategyHints,
  onShowStrategyHintsChange,
  heroStrategyHint,
  onHeroAction,
  onDealNextHand,
  canDealNextHand,
}: KuhnPracticeTableProps) {
  if (!hand) {
    return (
      <section className={styles.shell}>
        <div className={styles.emptyState}>
          Load a strategy and start a session to deal the first hand.
        </div>
      </section>
    );
  }

  const players = buildPlayers(hand, status, heroUtility);
  const seatPositions = buildSeatPositions(
    players.map((player) => player.seat),
    heroSeat(),
  );
  const chipOffset = chipOffsetBySeatCount(players.length);
  const pot = hand.contributions[0] + hand.contributions[1];
  const historyLabel = describeHistory(hand.history);
  const progressLabel = `${handsCompleted}/${targetHands}`;
  const resultBanner = buildResultBanner(hand);

  return (
    <section className={styles.shell}>
      <header className={styles.header}>
        <div>
          <h2>Kuhn Poker Practice</h2>
          <p>
            Hand <strong>{hand.handNumber}</strong> of <strong>{targetHands}</strong> ·
            History <strong>{historyLabel}</strong>
          </p>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.headerStatus}>
            <span>Completed {progressLabel}</span>
            <span>Total {formatDelta(heroUtility)}</span>
          </div>
          <label className="matrix-toggle">
            <span>Show hand log</span>
            <SwitchToggle checked={showHandLog} onToggle={onShowHandLogChange} />
          </label>
          <label className="matrix-toggle">
            <span>Strategy hints</span>
            <SwitchToggle checked={showStrategyHints} onToggle={onShowStrategyHintsChange} />
          </label>
        </div>
      </header>

      <div className={classes(styles.contentArea, !showHandLog && styles.contentAreaWide)}>
        <div className={styles.replayArea}>
          <div className={classes(styles.tableWrap, !showHandLog && styles.tableWrapWide)}>
            <div
              className={classes(styles.table, !showHandLog && styles.tableWide)}
              data-seat-count={players.length}
            >
              <div className={styles.centerArea}>
                <div className={styles.potLabel}>Pot</div>
                <div className={styles.potValue}>{pot}</div>
                <div className={styles.historyLine}>{historyLabel}</div>
                {resultBanner && (
                  <div
                    className={classes(
                      styles.summaryBadge,
                      resultBanner.tone === "win" && styles.summaryBadgeWin,
                      resultBanner.tone === "loss" && styles.summaryBadgeLoss,
                    )}
                  >
                    <span className={styles.summaryHeadline}>{resultBanner.headline}</span>
                    <span className={styles.summaryDetail}>{resultBanner.detail}</span>
                  </div>
                )}
              </div>

              {players.map((player) => {
                const pos = seatPositions.get(player.seat) ?? { x: 50, y: 50 };
                const toCenterX = 50 - pos.x;
                const toCenterY = 50 - pos.y;
                const toCenterMagnitudeX = Math.hypot(toCenterX, toCenterY) * 0.54 || 1;
                const toCenterMagnitudeY = Math.hypot(toCenterX, toCenterY) * 0.48 || 1;
                const chipX = roundCoordinate(pos.x + (toCenterX / toCenterMagnitudeX) * chipOffset);
                const chipY = roundCoordinate(pos.y + (toCenterY / toCenterMagnitudeY) * chipOffset);
                const card = player.card ? formatCard(player.card) : null;

                return (
                  <div key={player.seat}>
                    <div
                      className={styles.betChip}
                      style={{ left: `${chipX}%`, top: `${chipY}%` }}
                      aria-label={`${practiceSeatLabel(player.seat)} committed ${player.committed}`}
                    >
                      {player.committed}
                    </div>
                    <article
                      className={classes(
                        styles.seat,
                        player.isActing && styles.nextToAct,
                        player.isFolded && styles.folded,
                      )}
                      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    >
                      <div className={styles.dealerBadgeWrap}>
                        <span
                          className={classes(
                            styles.dealerOnSeat,
                            player.isHero && showStrategyHints && !!heroStrategyHint
                              ? styles.dealerOnSeatHintable
                              : undefined,
                          )}
                          tabIndex={
                            player.isHero && showStrategyHints && heroStrategyHint ? 0 : undefined
                          }
                          aria-describedby={
                            player.isHero && showStrategyHints && heroStrategyHint
                              ? `hero-strategy-hint-${hand.handNumber}`
                              : undefined
                          }
                          aria-label={
                            player.isHero && showStrategyHints && heroStrategyHint
                              ? hintAriaLabel(heroStrategyHint)
                              : undefined
                          }
                        >
                          {player.badge}
                        </span>
                        {player.isHero && showStrategyHints && heroStrategyHint && (
                          <div
                            id={`hero-strategy-hint-${hand.handNumber}`}
                            role="tooltip"
                            className={styles.strategyTooltip}
                          >
                            <span className={styles.strategyTooltipLabel}>
                              {heroStrategyHint.isFallback
                                ? "Uniform fallback"
                                : "Suggested mix"}
                            </span>
                            <span className={styles.strategyTooltipSummary}>
                              {hintSummary(heroStrategyHint)}
                            </span>
                            <span className={styles.strategyTooltipMeta}>
                              With {heroStrategyHint.card} after {heroStrategyHint.history}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className={styles.avatarWrap}>
                        {player.isHero && <span className={styles.heroBadge}>Hero</span>}
                        <Image
                          src={player.icon}
                          alt={`${player.name} avatar`}
                          className={styles.avatar}
                          width={52}
                          height={52}
                          unoptimized
                        />
                      </div>
                      <div className={styles.meta}>
                        <p className={styles.name}>{player.name}</p>
                        <p className={styles.stack}>{player.roleLabel}</p>
                      </div>
                      <div className={styles.holeCards}>
                        {card ? (
                          <div className={classes(styles.card, styles.hole, card.isRed && styles.red)}>
                            <span className={styles.cardRank}>{card.rank}</span>
                            <span className={styles.cardSuit}>{card.suit}</span>
                          </div>
                        ) : (
                          cardBack()
                        )}
                      </div>
                      <div className={styles.bottomRow}>
                        <p className={styles.lastAction}>{player.lastAction}</p>
                        <p className={styles.lastActionSecondary}>{player.sessionLabel}</p>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>

          <footer className={styles.controls}>
            {status === "hero-turn" &&
              hand.availableHeroActions.map((action) => (
                <button
                  key={action}
                  type="button"
                  className={styles.actionButton}
                  onClick={() => onHeroAction(action)}
                >
                  {actionLabel(action)}
                </button>
              ))}

            {status !== "hero-turn" && (
              <button
                type="button"
                className={styles.actionButton}
                onClick={onDealNextHand}
                disabled={!canDealNextHand}
              >
                {canDealNextHand ? "Deal Next Hand" : "Session Complete"}
              </button>
            )}
          </footer>
        </div>

        {showHandLog && (
          <aside className={styles.logPanel}>
            <h3>Hand Log</h3>
            <ol>
              {hand.log.map((entry, index) => (
                <li key={`${hand.handNumber}-${index}`} className={styles.logItem}>
                  <span className={styles.logIndex}>{index + 1}</span>
                  <span>{entry}</span>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </section>
  );
}
