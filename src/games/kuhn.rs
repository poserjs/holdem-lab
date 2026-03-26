//! Kuhn poker implemented on top of the generic game interface.
//!
//! Kuhn poker is deliberately tiny:
//! - 2 players;
//! - 3 cards total: J, Q, K;
//! - 1 private card per player;
//! - 1 betting round;
//! - actions are check, bet, call, fold.
//!
//! Despite its size, it still contains bluffing, value betting, hidden
//! information, and mixed strategies, so it is the classic first CFR example.
//!
//! This module is worth reading side by side with [`crate::cfr`]:
//! - this file explains the rules of the game tree;
//! - the trainer explains how regrets are updated over that tree.
//!
//! A nice mental model is:
//! - `KuhnState` stores "where we are in the hand";
//! - [`ExtensiveGame::node`] converts that state into a chance, decision, or
//!   terminal node;
//! - the trainer recursively processes those nodes.

use std::fmt;

use crate::game::{ChanceOutcome, DecisionAction, ExtensiveGame, GameNode};
use crate::games::GameId;

/// The 3 cards in Kuhn poker ordered by rank.
///
/// Ordinal comparison is enough because Kuhn poker has no suits and no ties.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub enum Card {
    Jack,
    Queen,
    King,
}

impl Card {
    /// The whole deck used by the root chance node.
    const ALL: [Card; 3] = [Card::Jack, Card::Queen, Card::King];

    pub(crate) fn from_short_name(value: &str) -> Option<Self> {
        match value {
            "J" => Some(Card::Jack),
            "Q" => Some(Card::Queen),
            "K" => Some(Card::King),
            _ => None,
        }
    }

    fn short_name(self) -> &'static str {
        match self {
            Card::Jack => "J",
            Card::Queen => "Q",
            Card::King => "K",
        }
    }
}

impl fmt::Display for Card {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.short_name())
    }
}

/// Betting actions available in the game.
///
/// Kuhn poker has only one bet size, so we only need the logical action names.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum KuhnAction {
    Check,
    Bet,
    Call,
    Fold,
}

impl KuhnAction {
    pub(crate) fn from_label(value: &str) -> Option<Self> {
        match value {
            "check" => Some(KuhnAction::Check),
            "bet" => Some(KuhnAction::Bet),
            "call" => Some(KuhnAction::Call),
            "fold" => Some(KuhnAction::Fold),
            _ => None,
        }
    }

    /// Stable action label used in JSON exports.
    pub(crate) fn label(self) -> &'static str {
        match self {
            KuhnAction::Check => "check",
            KuhnAction::Bet => "bet",
            KuhnAction::Call => "call",
            KuhnAction::Fold => "fold",
        }
    }

    /// Compact one-character code used inside information-set keys.
    pub(crate) fn history_code(self) -> &'static str {
        match self {
            KuhnAction::Check => "c",
            KuhnAction::Bet => "b",
            KuhnAction::Call => "k",
            KuhnAction::Fold => "f",
        }
    }
}

/// Full game state.
///
/// `cards = None` means we are still at the root chance node before dealing.
/// Once cards are dealt we keep the public betting history as a small action list.
///
/// This struct is intentionally tiny, but the pattern scales. A richer poker
/// state could add stacks, pot, board cards, raise counters, street number, and
/// an action log while keeping the same external trainer API.
#[derive(Clone, Debug, Default)]
pub struct KuhnState {
    cards: Option<[Card; 2]>,
    history: Vec<KuhnAction>,
}

impl KuhnState {
    /// Build a post-deal state with an empty betting history.
    fn dealt(cards: [Card; 2]) -> Self {
        Self {
            cards: Some(cards),
            history: Vec::new(),
        }
    }

    /// Return a new state with one more action appended to the public history.
    fn with_action(&self, action: KuhnAction) -> Self {
        let mut next_state = self.clone();
        next_state.history.push(action);
        next_state
    }
}

/// Zero-sized game descriptor. Rules live entirely in methods below.
#[derive(Clone, Debug, Default)]
pub struct KuhnPoker;

impl KuhnPoker {
    /// Legal actions for the current public history.
    ///
    /// Because Kuhn poker has only one betting round, the legal-action table is
    /// tiny and can be expressed directly as a match on history.
    pub(crate) fn legal_actions(&self, history: &[KuhnAction]) -> &'static [KuhnAction] {
        match history {
            [] => &[KuhnAction::Check, KuhnAction::Bet],
            [KuhnAction::Check] => &[KuhnAction::Check, KuhnAction::Bet],
            [KuhnAction::Bet] => &[KuhnAction::Call, KuhnAction::Fold],
            [KuhnAction::Check, KuhnAction::Bet] => &[KuhnAction::Call, KuhnAction::Fold],
            _ => &[],
        }
    }

    /// Determine whose turn it is for a non-terminal history.
    pub(crate) fn next_player(&self, history: &[KuhnAction]) -> usize {
        match history {
            [] => 0,
            [KuhnAction::Check] => 1,
            [KuhnAction::Bet] => 1,
            [KuhnAction::Check, KuhnAction::Bet] => 0,
            _ => panic!("asked for next player in a terminal state"),
        }
    }

    /// Human-readable key fragment for the public action history.
    ///
    /// Examples:
    /// - `root`: no action yet;
    /// - `c`: player 0 checked;
    /// - `cb`: player 0 checked and player 1 bet.
    pub(crate) fn history_key(&self, history: &[KuhnAction]) -> String {
        if history.is_empty() {
            "root".to_string()
        } else {
            history.iter().map(|action| action.history_code()).collect()
        }
    }

    /// Terminal payoff table for Kuhn poker.
    ///
    /// Utilities are net chip gains relative to the antes already posted.
    pub(crate) fn terminal_utilities(
        &self,
        cards: [Card; 2],
        history: &[KuhnAction],
    ) -> Option<Vec<f64>> {
        match history {
            // Both players checked. Nobody added money beyond the antes, so the
            // showdown winner earns 1 net chip.
            [KuhnAction::Check, KuhnAction::Check] => Some(self.showdown_utilities(cards, 1.0)),

            // Player 0 bet and player 1 folded. The bettor wins the 1-chip ante
            // from the opponent, which is +1 net.
            [KuhnAction::Bet, KuhnAction::Fold] => Some(vec![1.0, -1.0]),

            // Player 0 bet and player 1 called. Both players now have 2 chips in
            // the pot, so the showdown winner earns 2 net chips.
            [KuhnAction::Bet, KuhnAction::Call] => Some(self.showdown_utilities(cards, 2.0)),

            // Player 0 checked, player 1 bet, player 0 folded.
            [KuhnAction::Check, KuhnAction::Bet, KuhnAction::Fold] => Some(vec![-1.0, 1.0]),

            // Player 0 checked, player 1 bet, player 0 called.
            [KuhnAction::Check, KuhnAction::Bet, KuhnAction::Call] => {
                Some(self.showdown_utilities(cards, 2.0))
            }

            _ => None,
        }
    }

    /// Utility helper for terminal showdowns.
    fn showdown_utilities(&self, cards: [Card; 2], winner_reward: f64) -> Vec<f64> {
        if cards[0] > cards[1] {
            vec![winner_reward, -winner_reward]
        } else {
            vec![-winner_reward, winner_reward]
        }
    }

    /// Enumerate the six ordered private-card deals.
    ///
    /// This is the only chance node in Kuhn poker.
    fn chance_outcomes(&self) -> Vec<ChanceOutcome<KuhnState>> {
        let mut outcomes = Vec::new();

        // The deal order matters because player 0 and player 1 receive different
        // private cards. There are 3 * 2 = 6 ordered deals in total.
        for &player_zero_card in &Card::ALL {
            for &player_one_card in &Card::ALL {
                if player_zero_card == player_one_card {
                    continue;
                }

                outcomes.push(ChanceOutcome {
                    label: format!("{player_zero_card}{player_one_card}"),
                    probability: 1.0 / 6.0,
                    next_state: KuhnState::dealt([player_zero_card, player_one_card]),
                });
            }
        }

        outcomes
    }
}

impl ExtensiveGame for KuhnPoker {
    type State = KuhnState;
    type Action = KuhnAction;

    fn game_id(&self) -> GameId {
        GameId::KuhnTwoPlayer
    }

    fn num_players(&self) -> usize {
        2
    }

    fn initial_state(&self) -> Self::State {
        KuhnState::default()
    }

    /// Translate a concrete state into one generic game-tree node for the trainer.
    ///
    /// This is the key bridge between "poker rules" and "generic CFR engine".
    fn node(&self, state: &Self::State) -> GameNode<Self::State, Self::Action> {
        let Some(cards) = state.cards else {
            return GameNode::Chance {
                outcomes: self.chance_outcomes(),
            };
        };

        if let Some(utilities) = self.terminal_utilities(cards, &state.history) {
            return GameNode::Terminal { utilities };
        }

        let player = self.next_player(&state.history);
        // The information-set key intentionally contains only the acting
        // player's private card and the shared betting history.
        //
        // It does not include the opponent's card because that card is hidden
        // information. That is exactly what makes this an imperfect-information
        // game and exactly what CFR is designed for.
        let info_set_key = format!(
            "player={player}|card={}|history={}",
            cards[player],
            self.history_key(&state.history)
        );

        let actions = self
            .legal_actions(&state.history)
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

    /// Export-friendly action label.
    fn action_label(&self, action: &Self::Action) -> String {
        action.label().to_string()
    }

    fn player_label(&self, player: usize) -> String {
        format!("player_{player}")
    }
}

#[cfg(test)]
mod tests {
    use super::{Card, KuhnAction, KuhnPoker, KuhnState};
    use crate::cfr::CfrTrainer;

    #[test]
    fn terminal_payoffs_match_kuhn_rules() {
        let game = KuhnPoker;

        let checked_down = game.terminal_utilities(
            [Card::King, Card::Jack],
            &[KuhnAction::Check, KuhnAction::Check],
        );
        assert_eq!(checked_down, Some(vec![1.0, -1.0]));

        let bet_and_fold = game.terminal_utilities(
            [Card::Jack, Card::King],
            &[KuhnAction::Bet, KuhnAction::Fold],
        );
        assert_eq!(bet_and_fold, Some(vec![1.0, -1.0]));

        let bet_and_call = game.terminal_utilities(
            [Card::Queen, Card::King],
            &[KuhnAction::Bet, KuhnAction::Call],
        );
        assert_eq!(bet_and_call, Some(vec![-2.0, 2.0]));
    }

    #[test]
    fn cfr_converges_close_to_the_known_game_value() {
        let mut trainer = CfrTrainer::new(KuhnPoker);
        trainer.train(50_000);

        let report = trainer.export_average_strategy(50_000);

        // The theoretical value for player 0 in Kuhn poker is -1/18.
        assert!((report.expected_utilities[0] + (1.0 / 18.0)).abs() < 0.02);
        assert_eq!(report.info_sets.len(), 12);
    }

    #[test]
    fn root_state_starts_as_undealt_chance_node() {
        let state = KuhnState::default();
        assert!(state.cards.is_none());
        assert!(state.history.is_empty());
    }
}
