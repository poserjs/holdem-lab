//! Generic extensive-form game abstractions.
//!
//! CFR works over game trees. Each node in the tree is one of three things:
//! - a terminal state, which already has a payoff;
//! - a chance node, where the environment deals cards or reveals public data;
//! - a decision node, where one player chooses an action from an information set.
//!
//! The goal of this module is to keep the trainer independent from Kuhn poker.
//! If you later add more cards, multiple rounds, more players, or extra bet sizes,
//! the trainer does not need to change. Only the game implementation changes.
//!
//! In other words, this module answers "what shape of tree does CFR need?".
//! It does not say anything poker-specific.

/// One chance branch such as "deal K to player 0 and J to player 1".
///
/// The `label` is not used by the trainer itself. It exists so game
/// implementations can keep chance branches easy to inspect while debugging or
/// while building richer exports in the future.
#[derive(Clone, Debug)]
pub struct ChanceOutcome<S> {
    /// Human-readable description of the chance event.
    pub label: String,
    /// Probability of taking this branch. The sum across the node should be 1.0.
    pub probability: f64,
    /// The child state reached after this chance event happens.
    pub next_state: S,
}

/// One action available to the acting player at a decision node.
///
/// The trainer uses the action value only to ask the game for a stable label.
/// The actual tree traversal moves through the `next_state`.
#[derive(Clone, Debug)]
pub struct DecisionAction<A, S> {
    /// Opaque action payload chosen by the concrete game.
    pub action: A,
    /// Child state reached after applying the action.
    pub next_state: S,
}

/// The three node types that appear in an extensive-form game tree.
///
/// This is the entire contract that the CFR trainer needs:
/// - terminal nodes for payoffs,
/// - chance nodes for random events,
/// - decision nodes for strategic choices.
#[derive(Clone, Debug)]
pub enum GameNode<S, A> {
    /// A finished hand with one utility value per player.
    Terminal {
        /// Utilities are expressed from each player's own perspective.
        utilities: Vec<f64>,
    },
    /// A random event outside of player control.
    Chance {
        /// All mutually exclusive outcomes available at the node.
        outcomes: Vec<ChanceOutcome<S>>,
    },
    /// A strategic choice by one player at one information set.
    Decision {
        /// Index of the acting player.
        player: usize,
        /// Stable key identifying what the acting player can currently observe.
        ///
        /// If two states belong to the same information set, they must share the
        /// same key and the same legal actions.
        info_set_key: String,
        /// Outgoing actions from this decision node.
        actions: Vec<DecisionAction<A, S>>,
    },
}

/// Trait implemented by any game that wants to be trainable with CFR.
///
/// The associated `State` type can be as simple or as rich as you need. For a
/// more complex poker game it might contain:
/// - private cards;
/// - public board cards;
/// - pot size and per-player commitments;
/// - current betting round;
/// - action history for the whole hand.
pub trait ExtensiveGame {
    type State: Clone;
    type Action: Clone;

    /// Stable identifier used in exported strategy JSON.
    fn game_id(&self) -> GameId;

    /// Number of strategic players in the game.
    fn num_players(&self) -> usize;

    /// Root of the game tree. This is often a chance node.
    fn initial_state(&self) -> Self::State;

    /// Describe the node that corresponds to `state`.
    ///
    /// This is where the concrete game encodes its rules. The trainer simply asks
    /// the game to classify the state and then performs the correct CFR logic for
    /// that node type.
    fn node(&self, state: &Self::State) -> GameNode<Self::State, Self::Action>;

    /// Stable action label used in JSON output.
    ///
    /// In simple games this can be a fixed string such as `"bet"` or `"fold"`.
    /// In richer games you might emit labels like `"raise_to_8"` or
    /// `"deal_turn_As"`.
    fn action_label(&self, action: &Self::Action) -> String;

    /// Optional human-readable label for each player.
    fn player_label(&self, player: usize) -> String {
        format!("player_{player}")
    }
}
use crate::games::GameId;
