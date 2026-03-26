//! Three-player Kuhn poker with a 4-card deck and one undealt card.
//!
//! Rules for this implementation:
//! - 3 players;
//! - 4 cards total: J, Q, K, A;
//! - 1 private card per player and 1 undealt card;
//! - 1 ante per player;
//! - 1 betting round;
//! - at most 1 bet, after which remaining players may only call or fold.

use std::fmt;

use crate::game::{ChanceOutcome, DecisionAction, ExtensiveGame, GameNode};
use crate::games::GameId;
use crate::games::kuhn::KuhnAction;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub enum Card {
    Jack,
    Queen,
    King,
    Ace,
}

impl Card {
    const ALL: [Card; 4] = [Card::Jack, Card::Queen, Card::King, Card::Ace];

    pub(crate) fn from_short_name(value: &str) -> Option<Self> {
        match value {
            "J" => Some(Card::Jack),
            "Q" => Some(Card::Queen),
            "K" => Some(Card::King),
            "A" => Some(Card::Ace),
            _ => None,
        }
    }

    fn short_name(self) -> &'static str {
        match self {
            Card::Jack => "J",
            Card::Queen => "Q",
            Card::King => "K",
            Card::Ace => "A",
        }
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.short_name())
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct HistoryEntry {
    player: usize,
    action: KuhnAction,
}

#[derive(Clone, Debug)]
pub struct KuhnThreePlayerState {
    cards: Option<[Card; 3]>,
    history: Vec<HistoryEntry>,
    contributions: [u8; 3],
    folded: [bool; 3],
    next_player: usize,
    responses_pending: Vec<usize>,
}

impl Default for KuhnThreePlayerState {
    fn default() -> Self {
        Self {
            cards: None,
            history: Vec::new(),
            contributions: [1, 1, 1],
            folded: [false, false, false],
            next_player: 0,
            responses_pending: Vec::new(),
        }
    }
}

impl KuhnThreePlayerState {
    fn dealt(cards: [Card; 3]) -> Self {
        Self {
            cards: Some(cards),
            history: Vec::new(),
            contributions: [1, 1, 1],
            folded: [false, false, false],
            next_player: 0,
            responses_pending: Vec::new(),
        }
    }

    fn with_action(&self, action: KuhnAction) -> Self {
        let player = self.next_player;
        let mut next_state = self.clone();
        next_state.history.push(HistoryEntry { player, action });

        if self.responses_pending.is_empty() {
            match action {
                KuhnAction::Check => {
                    next_state.next_player = (player + 1) % 3;
                }
                KuhnAction::Bet => {
                    next_state.contributions[player] += 1;
                    next_state.responses_pending = vec![(player + 1) % 3, (player + 2) % 3];
                    next_state.next_player = next_state.responses_pending[0];
                }
                KuhnAction::Call | KuhnAction::Fold => {
                    panic!("call/fold are not legal before a bet");
                }
            }
        } else {
            assert_eq!(
                next_state.responses_pending.first().copied(),
                Some(player),
                "response order must follow the pending list"
            );

            match action {
                KuhnAction::Call => {
                    next_state.contributions[player] += 1;
                }
                KuhnAction::Fold => {
                    next_state.folded[player] = true;
                }
                KuhnAction::Check | KuhnAction::Bet => {
                    panic!("check/bet are not legal after a bet");
                }
            }

            next_state.responses_pending.remove(0);
            if let Some(&next_player) = next_state.responses_pending.first() {
                next_state.next_player = next_player;
            }
        }

        next_state
    }
}

#[derive(Clone, Debug, Default)]
pub struct KuhnThreePlayerPoker;

impl KuhnThreePlayerPoker {
    pub(crate) fn legal_actions(&self, state: &KuhnThreePlayerState) -> &'static [KuhnAction] {
        if self.terminal_utilities_from_state(state).is_some() {
            &[]
        } else if state.responses_pending.is_empty() {
            &[KuhnAction::Check, KuhnAction::Bet]
        } else {
            &[KuhnAction::Call, KuhnAction::Fold]
        }
    }

    pub(crate) fn next_player(&self, state: &KuhnThreePlayerState) -> usize {
        state.next_player
    }

    pub(crate) fn history_key(&self, history: &[KuhnAction]) -> String {
        if history.is_empty() {
            return "root".to_string();
        }

        self.history_entries_from_actions(history)
            .map(|entries| self.history_key_from_entries(&entries))
            .unwrap_or_else(|| "root".to_string())
    }

    pub(crate) fn state_from_history(
        &self,
        cards: [Card; 3],
        history: &[KuhnAction],
    ) -> Option<KuhnThreePlayerState> {
        let mut state = KuhnThreePlayerState::dealt(cards);

        for action in history {
            if self.terminal_utilities_from_state(&state).is_some() {
                return None;
            }

            if !self.legal_actions(&state).contains(action) {
                return None;
            }

            state = state.with_action(*action);
        }

        Some(state)
    }

    pub(crate) fn terminal_utilities(
        &self,
        cards: [Card; 3],
        history: &[KuhnAction],
    ) -> Option<Vec<f64>> {
        let state = self.state_from_history(cards, history)?;
        self.terminal_utilities_from_state(&state)
    }

    fn history_key_from_entries(&self, history: &[HistoryEntry]) -> String {
        if history.is_empty() {
            "root".to_string()
        } else {
            history
                .iter()
                .map(|entry| format!("p{}:{}", entry.player, entry.action.history_code()))
                .collect::<Vec<_>>()
                .join("/")
        }
    }

    fn history_entries_from_actions(&self, history: &[KuhnAction]) -> Option<Vec<HistoryEntry>> {
        let mut state = KuhnThreePlayerState::dealt([Card::Jack, Card::Queen, Card::King]);
        let mut entries = Vec::with_capacity(history.len());

        for action in history {
            if self.terminal_utilities_from_state(&state).is_some()
                || !self.legal_actions(&state).contains(action)
            {
                return None;
            }

            let player = state.next_player;
            entries.push(HistoryEntry {
                player,
                action: *action,
            });
            state = state.with_action(*action);
        }

        Some(entries)
    }

    fn terminal_utilities_from_state(&self, state: &KuhnThreePlayerState) -> Option<Vec<f64>> {
        let cards = state.cards?;
        let everyone_checked = state.responses_pending.is_empty()
            && state.history.len() == 3
            && state
                .history
                .iter()
                .all(|entry| entry.action == KuhnAction::Check);
        let bet_round_closed = state.responses_pending.is_empty()
            && state
                .history
                .iter()
                .any(|entry| entry.action == KuhnAction::Bet);

        if !(everyone_checked || bet_round_closed) {
            return None;
        }

        Some(self.settle_hand(cards, state.contributions, state.folded))
    }

    fn settle_hand(&self, cards: [Card; 3], contributions: [u8; 3], folded: [bool; 3]) -> Vec<f64> {
        let winner = (0..3)
            .filter(|player| !folded[*player])
            .max_by_key(|player| cards[*player])
            .expect("at least one player must remain active");
        let pot: i32 = contributions.iter().map(|value| i32::from(*value)).sum();

        (0..3)
            .map(|player| {
                if player == winner {
                    f64::from(pot - i32::from(contributions[player]))
                } else {
                    -f64::from(i32::from(contributions[player]))
                }
            })
            .collect()
    }

    fn chance_outcomes(&self) -> Vec<ChanceOutcome<KuhnThreePlayerState>> {
        let mut outcomes = Vec::new();

        for &player_zero_card in &Card::ALL {
            for &player_one_card in &Card::ALL {
                if player_one_card == player_zero_card {
                    continue;
                }

                for &player_two_card in &Card::ALL {
                    if player_two_card == player_zero_card || player_two_card == player_one_card {
                        continue;
                    }

                    outcomes.push(ChanceOutcome {
                        label: format!("{player_zero_card}{player_one_card}{player_two_card}"),
                        probability: 1.0 / 24.0,
                        next_state: KuhnThreePlayerState::dealt([
                            player_zero_card,
                            player_one_card,
                            player_two_card,
                        ]),
                    });
                }
            }
        }

        outcomes
    }
}

impl ExtensiveGame for KuhnThreePlayerPoker {
    type State = KuhnThreePlayerState;
    type Action = KuhnAction;

    fn game_id(&self) -> GameId {
        GameId::KuhnThreePlayer
    }

    fn num_players(&self) -> usize {
        3
    }

    fn initial_state(&self) -> Self::State {
        KuhnThreePlayerState::default()
    }

    fn node(&self, state: &Self::State) -> GameNode<Self::State, Self::Action> {
        let Some(cards) = state.cards else {
            return GameNode::Chance {
                outcomes: self.chance_outcomes(),
            };
        };

        if let Some(utilities) = self.terminal_utilities_from_state(state) {
            return GameNode::Terminal { utilities };
        }

        let player = self.next_player(state);
        let info_set_key = format!(
            "player={player}|card={}|history={}",
            cards[player],
            self.history_key_from_entries(&state.history)
        );
        let actions = self
            .legal_actions(state)
            .iter()
            .copied()
            .map(|action| DecisionAction {
                action,
                next_state: state.with_action(action),
            })
            .collect();

        GameNode::Decision {
            player,
            info_set_key,
            actions,
        }
    }

    fn action_label(&self, action: &Self::Action) -> String {
        action.label().to_string()
    }

    fn player_label(&self, player: usize) -> String {
        format!("player_{player}")
    }
}

#[cfg(test)]
mod tests {
    use super::{Card, KuhnThreePlayerPoker, KuhnThreePlayerState};
    use crate::cfr::CfrTrainer;
    use crate::game::{ExtensiveGame, GameNode};
    use crate::games::kuhn::KuhnAction;

    #[test]
    fn root_state_starts_as_undealt_chance_node() {
        let state = KuhnThreePlayerState::default();
        assert!(state.cards.is_none());
        assert!(state.history.is_empty());
    }

    #[test]
    fn root_chance_node_deals_twenty_four_ordered_hands() {
        let game = KuhnThreePlayerPoker;
        let GameNode::Chance { outcomes } = game.node(&game.initial_state()) else {
            panic!("initial state should be a chance node");
        };

        assert_eq!(outcomes.len(), 24);
        assert!(
            outcomes
                .iter()
                .all(|outcome| (outcome.probability - (1.0 / 24.0)).abs() < 1e-12)
        );
    }

    #[test]
    fn legal_actions_follow_three_player_betting_flow() {
        let game = KuhnThreePlayerPoker;
        let cards = [Card::Jack, Card::Queen, Card::King];

        let root = game
            .state_from_history(cards, &[])
            .expect("root should be valid");
        assert_eq!(game.next_player(&root), 0);
        assert_eq!(
            game.legal_actions(&root),
            &[KuhnAction::Check, KuhnAction::Bet]
        );

        let after_two_checks = game
            .state_from_history(cards, &[KuhnAction::Check, KuhnAction::Check])
            .expect("state should be valid");
        assert_eq!(game.next_player(&after_two_checks), 2);
        assert_eq!(
            game.legal_actions(&after_two_checks),
            &[KuhnAction::Check, KuhnAction::Bet]
        );

        let after_bet = game
            .state_from_history(cards, &[KuhnAction::Check, KuhnAction::Bet])
            .expect("state should be valid");
        assert_eq!(game.next_player(&after_bet), 2);
        assert_eq!(
            game.legal_actions(&after_bet),
            &[KuhnAction::Call, KuhnAction::Fold]
        );

        let facing_close_action = game
            .state_from_history(
                cards,
                &[KuhnAction::Check, KuhnAction::Bet, KuhnAction::Fold],
            )
            .expect("state should be valid");
        assert_eq!(game.next_player(&facing_close_action), 0);
        assert_eq!(
            game.legal_actions(&facing_close_action),
            &[KuhnAction::Call, KuhnAction::Fold]
        );
    }

    #[test]
    fn terminal_utilities_match_three_player_kuhn_rules() {
        let game = KuhnThreePlayerPoker;

        let checked_down = game.terminal_utilities(
            [Card::Ace, Card::Queen, Card::Jack],
            &[KuhnAction::Check, KuhnAction::Check, KuhnAction::Check],
        );
        assert_eq!(checked_down, Some(vec![2.0, -1.0, -1.0]));

        let bet_and_two_folds = game.terminal_utilities(
            [Card::Queen, Card::King, Card::Ace],
            &[KuhnAction::Bet, KuhnAction::Fold, KuhnAction::Fold],
        );
        assert_eq!(bet_and_two_folds, Some(vec![2.0, -1.0, -1.0]));

        let bet_one_call_one_fold = game.terminal_utilities(
            [Card::King, Card::Ace, Card::Queen],
            &[
                KuhnAction::Check,
                KuhnAction::Bet,
                KuhnAction::Fold,
                KuhnAction::Call,
            ],
        );
        assert_eq!(bet_one_call_one_fold, Some(vec![-2.0, 3.0, -1.0]));

        let bet_two_calls = game.terminal_utilities(
            [Card::Queen, Card::King, Card::Ace],
            &[
                KuhnAction::Check,
                KuhnAction::Check,
                KuhnAction::Bet,
                KuhnAction::Call,
                KuhnAction::Call,
            ],
        );
        assert_eq!(bet_two_calls, Some(vec![-2.0, -2.0, 4.0]));
    }

    #[test]
    fn cfr_exports_three_player_zero_sum_results() {
        let mut trainer = CfrTrainer::new(KuhnThreePlayerPoker);
        trainer.train(1_000);

        let report = trainer.export_average_strategy(1_000);

        assert_eq!(report.players.len(), 3);
        assert_eq!(report.expected_utilities.len(), 3);
        assert!(report.expected_utilities.iter().sum::<f64>().abs() < 1e-9);
        assert!(!report.info_sets.is_empty());
    }
}
