//! A small, heavily commented implementation of vanilla Counterfactual Regret
//! Minimization (CFR).
//!
//! The central idea is:
//! 1. Walk the full game tree repeatedly.
//! 2. At every information set, compare each action against the node's average value.
//! 3. Accumulate "regret" for actions that would have done better.
//! 4. Convert positive regrets into the next strategy via regret matching.
//! 5. Average the strategies over time to approximate a Nash equilibrium.
//!
//! This implementation is deliberately straightforward instead of overly clever.
//! Kuhn poker is tiny, so clarity matters more than micro-optimizations here.
//!
//! If you are reading this file for the first time, the best order is:
//! 1. [`CfrTrainer::train`], which shows the outer loop.
//! 2. `CfrTrainer::cfr`, which performs one recursive pass over the tree.
//! 3. `InfoSet::current_strategy`, which turns regret into a policy.
//! 4. [`CfrTrainer::export_average_strategy`], which exposes the converged result.

use std::{
    collections::{BTreeMap, btree_map::Entry},
    error::Error,
    fmt,
};

use serde::{Deserialize, Serialize};

use crate::game::{ExtensiveGame, GameNode};
use crate::games::GameId;

fn current_strategy_format_version() -> u32 {
    1
}

/// Strategy data stored per information set.
///
/// An information set is "what a player knows when choosing".
/// In Kuhn poker that means:
/// - whose turn it is,
/// - the player's private card,
/// - the public betting history.
///
/// The arrays are intentionally parallel:
/// - `action_labels[i]` describes action `i`;
/// - `regret_sum[i]` stores cumulative regret for action `i`;
/// - `strategy_sum[i]` stores the cumulative average-strategy weight for action `i`.
#[derive(Clone, Debug)]
struct InfoSet {
    player: usize,
    action_labels: Vec<String>,
    regret_sum: Vec<f64>,
    strategy_sum: Vec<f64>,
    visits: usize,
    locked: bool,
}

impl InfoSet {
    /// Create empty running totals for a new information set.
    fn new(player: usize, action_labels: Vec<String>) -> Self {
        let action_count = action_labels.len();

        Self {
            player,
            action_labels,
            regret_sum: vec![0.0; action_count],
            strategy_sum: vec![0.0; action_count],
            visits: 0,
            locked: false,
        }
    }

    /// Regret matching:
    /// - negative regrets are treated as zero;
    /// - positive regrets are normalized into a probability distribution;
    /// - if all regrets are non-positive, we fall back to a uniform strategy.
    fn current_strategy(&self) -> Vec<f64> {
        let mut positive_regrets: Vec<f64> = self
            .regret_sum
            .iter()
            .map(|regret| regret.max(0.0))
            .collect();

        let normalizer: f64 = positive_regrets.iter().sum();
        if normalizer > 0.0 {
            for probability in &mut positive_regrets {
                *probability /= normalizer;
            }
            positive_regrets
        } else {
            uniform_strategy(self.action_labels.len())
        }
    }

    /// The average strategy is what we usually export and inspect.
    ///
    /// The instantaneous strategy from the last iteration is noisy.
    /// The average strategy is the quantity that converges toward equilibrium.
    fn average_strategy(&self) -> Vec<f64> {
        let normalizer: f64 = self.strategy_sum.iter().sum();
        if normalizer > 0.0 {
            self.strategy_sum
                .iter()
                .map(|value| value / normalizer)
                .collect()
        } else {
            uniform_strategy(self.action_labels.len())
        }
    }

    /// Add this iteration's contribution to the long-run average policy.
    ///
    /// The weight matters. If an information set is rarely reached, it should not
    /// dominate the average strategy.
    fn accumulate_strategy(&mut self, strategy: &[f64], realization_weight: f64) {
        for (sum, probability) in self.strategy_sum.iter_mut().zip(strategy.iter()) {
            *sum += realization_weight * probability;
        }
    }

    /// Add one regret delta per legal action.
    fn add_regrets(&mut self, regret_deltas: &[f64]) {
        for (regret_sum, delta) in self.regret_sum.iter_mut().zip(regret_deltas.iter()) {
            *regret_sum += delta;
        }
    }
}

/// Fallback strategy used before any action has positive regret.
fn uniform_strategy(action_count: usize) -> Vec<f64> {
    let probability = 1.0 / action_count as f64;
    vec![probability; action_count]
}

/// JSON-ready report written by the CLI.
///
/// This is intentionally verbose rather than compact so developers can inspect
/// the output without reverse engineering hidden state from the trainer.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct StrategyReport {
    /// Strategy JSON schema version.
    #[serde(default = "current_strategy_format_version")]
    pub format_version: u32,
    /// Stable game identifier supplied by the concrete implementation.
    pub game: GameId,
    /// Human-readable label for each strategic player.
    pub players: Vec<String>,
    /// Number of CFR iterations used to produce the report.
    pub iterations: usize,
    /// Expected value of the learned average strategy profile.
    pub expected_utilities: Vec<f64>,
    /// One exported row per information set, sorted by key.
    pub info_sets: Vec<InfoSetReport>,
}

/// One exported information set with its learned average strategy.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct InfoSetReport {
    /// Stable information-set identifier such as `player=0|card=J|history=root`.
    pub key: String,
    /// Which player acts at this information set.
    pub player: usize,
    /// Number of times the recursive trainer touched this information set.
    pub visits: usize,
    /// When true, CFR optimize keeps the current action weights fixed.
    #[serde(default)]
    pub locked: bool,
    /// Strategy and regret details for each legal action.
    pub actions: Vec<ActionReport>,
}

/// Per-action strategy and cumulative regret.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ActionReport {
    /// Action label supplied by the game implementation.
    pub name: String,
    /// Long-run probability from the average strategy.
    pub average_probability: f64,
    /// Raw cumulative regret total after training.
    pub cumulative_regret: f64,
}

/// Errors when seeding a trainer from a saved strategy report.
#[derive(Debug)]
pub enum StrategyImportError {
    GameMismatch {
        expected: GameId,
        found: GameId,
    },
    DuplicateInfoSet {
        key: String,
    },
    MissingInfoSet {
        key: String,
    },
    UnexpectedInfoSet {
        key: String,
    },
    PlayerMismatch {
        key: String,
        expected: usize,
        found: usize,
    },
    ActionListMismatch {
        key: String,
        expected: Vec<String>,
        found: Vec<String>,
    },
    InvalidProbability {
        key: String,
        action: String,
        value: f64,
    },
    EmptyStrategy {
        key: String,
    },
}

impl fmt::Display for StrategyImportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::GameMismatch { expected, found } => {
                write!(
                    f,
                    "strategy file is for game '{found}', expected '{expected}'"
                )
            }
            Self::DuplicateInfoSet { key } => {
                write!(
                    f,
                    "strategy file contains duplicate information-set key: {key}"
                )
            }
            Self::MissingInfoSet { key } => {
                write!(f, "strategy file is missing information set: {key}")
            }
            Self::UnexpectedInfoSet { key } => {
                write!(f, "strategy file contains unknown information set: {key}")
            }
            Self::PlayerMismatch {
                key,
                expected,
                found,
            } => write!(
                f,
                "strategy file stores player {found} for {key}, expected player {expected}"
            ),
            Self::ActionListMismatch {
                key,
                expected,
                found,
            } => write!(
                f,
                "strategy file action list for {key} does not match the game tree: expected {:?}, found {:?}",
                expected, found
            ),
            Self::InvalidProbability { key, action, value } => write!(
                f,
                "strategy file contains invalid weight {value} for action '{action}' in {key}"
            ),
            Self::EmptyStrategy { key } => write!(
                f,
                "strategy file has no positive action weight for information set: {key}"
            ),
        }
    }
}

impl Error for StrategyImportError {}

/// Reusable CFR engine.
///
/// The trainer owns both the game definition and the mutable information-set
/// table that CFR updates across iterations.
pub struct CfrTrainer<G: ExtensiveGame> {
    game: G,
    info_sets: BTreeMap<String, InfoSet>,
}

impl<G: ExtensiveGame> CfrTrainer<G> {
    /// Construct a trainer for a particular game tree.
    pub fn new(game: G) -> Self {
        Self {
            game,
            info_sets: BTreeMap::new(),
        }
    }

    /// Construct a trainer seeded from the probabilities stored in a strategy report.
    ///
    /// The report's action probabilities become both the starting policy and the
    /// initial average strategy. This makes "optimize an edited strategy" behave
    /// the way users expect: the next CFR pass starts from the edited mix instead
    /// of from stale cumulative regret totals saved earlier.
    pub fn from_strategy_report(
        game: G,
        report: &StrategyReport,
    ) -> Result<Self, StrategyImportError> {
        let mut trainer = Self::new(game);

        if report.game != trainer.game.game_id() {
            return Err(StrategyImportError::GameMismatch {
                expected: trainer.game.game_id(),
                found: report.game,
            });
        }

        trainer.initialize_info_sets();

        let mut imported_info_sets = BTreeMap::new();
        for info_set in &report.info_sets {
            if imported_info_sets
                .insert(info_set.key.clone(), info_set)
                .is_some()
            {
                return Err(StrategyImportError::DuplicateInfoSet {
                    key: info_set.key.clone(),
                });
            }
        }

        for (key, info_set) in &mut trainer.info_sets {
            let imported = imported_info_sets
                .remove(key)
                .ok_or_else(|| StrategyImportError::MissingInfoSet { key: key.clone() })?;

            if imported.player != info_set.player {
                return Err(StrategyImportError::PlayerMismatch {
                    key: key.clone(),
                    expected: info_set.player,
                    found: imported.player,
                });
            }

            let imported_action_labels: Vec<String> = imported
                .actions
                .iter()
                .map(|action| action.name.clone())
                .collect();
            if imported_action_labels != info_set.action_labels {
                return Err(StrategyImportError::ActionListMismatch {
                    key: key.clone(),
                    expected: info_set.action_labels.clone(),
                    found: imported_action_labels,
                });
            }

            let probabilities = normalized_imported_probabilities(imported)?;
            let strategy_mass = imported.visits.max(1) as f64;

            info_set.regret_sum = probabilities.clone();
            info_set.strategy_sum = probabilities
                .iter()
                .map(|probability| probability * strategy_mass)
                .collect();
            info_set.visits = imported.visits;
            info_set.locked = imported.locked;
        }

        if let Some((key, _)) = imported_info_sets.iter().next() {
            return Err(StrategyImportError::UnexpectedInfoSet { key: key.clone() });
        }

        Ok(trainer)
    }

    /// Run `iterations` full CFR passes over the game tree.
    ///
    /// Each pass starts at the root with reach probability 1.0 for every player.
    /// Over many passes, cumulative regrets steer each information set toward a
    /// strategy that no player wants to deviate from.
    pub fn train(&mut self, iterations: usize) {
        let root = self.game.initial_state();
        let reach_probs = vec![1.0; self.game.num_players()];

        for _ in 0..iterations {
            self.cfr(root.clone(), &reach_probs, 1.0);
        }
    }

    /// Export the average strategy as pretty JSON-friendly data.
    ///
    /// The returned expected utilities are computed by traversing the tree under
    /// the average strategy profile, not under the final single-iteration policy.
    pub fn export_average_strategy(&self, iterations: usize) -> StrategyReport {
        let info_sets = self
            .info_sets
            .iter()
            .map(|(key, info_set)| {
                let average_strategy = info_set.average_strategy();
                let actions = info_set
                    .action_labels
                    .iter()
                    .cloned()
                    .zip(average_strategy)
                    .zip(info_set.regret_sum.iter().copied())
                    .map(
                        |((name, average_probability), cumulative_regret)| ActionReport {
                            name,
                            average_probability,
                            cumulative_regret,
                        },
                    )
                    .collect();

                InfoSetReport {
                    key: key.clone(),
                    player: info_set.player,
                    visits: info_set.visits,
                    locked: info_set.locked,
                    actions,
                }
            })
            .collect();

        StrategyReport {
            format_version: self.game.game_id().strategy_format_version(),
            game: self.game.game_id(),
            players: (0..self.game.num_players())
                .map(|player| self.game.player_label(player))
                .collect(),
            iterations,
            expected_utilities: self.evaluate_average_strategy(self.game.initial_state()),
            info_sets,
        }
    }

    /// Standard CFR recursion.
    ///
    /// `reach_probs[p]` is the probability that player `p` reaches this node under
    /// the current strategy profile. `chance_reach` tracks the probability mass of
    /// chance events that happened earlier in the path.
    ///
    /// The return value is a vector of expected utilities, one number per player,
    /// measured from the current state downward.
    fn cfr(&mut self, state: G::State, reach_probs: &[f64], chance_reach: f64) -> Vec<f64> {
        match self.game.node(&state) {
            GameNode::Terminal { utilities } => utilities,
            GameNode::Chance { outcomes } => {
                let mut node_utility = vec![0.0; self.game.num_players()];

                for outcome in outcomes {
                    // Chance nodes are simple expectation: recurse into the child
                    // and weight its utility by the branch probability.
                    let child_utility = self.cfr(
                        outcome.next_state,
                        reach_probs,
                        chance_reach * outcome.probability,
                    );

                    for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter())
                    {
                        *utility += outcome.probability * child_value;
                    }
                }

                node_utility
            }
            GameNode::Decision {
                player,
                info_set_key,
                actions,
            } => {
                let action_labels: Vec<String> = actions
                    .iter()
                    .map(|entry| self.game.action_label(&entry.action))
                    .collect();

                self.ensure_info_set(&info_set_key, player, &action_labels);

                let (strategy, locked) = {
                    let info_set = self
                        .info_sets
                        .get(&info_set_key)
                        .expect("information set must exist after ensure");
                    (info_set.current_strategy(), info_set.locked)
                };

                // The average strategy should be weighted by how often the acting
                // player actually reaches this information set.
                if !locked {
                    let realization_weight = chance_reach * reach_probs[player];
                    self.info_sets
                        .get_mut(&info_set_key)
                        .expect("information set must exist after ensure")
                        .accumulate_strategy(&strategy, realization_weight);
                }

                let mut action_utilities = Vec::with_capacity(actions.len());
                let mut node_utility = vec![0.0; self.game.num_players()];

                for (action_index, action_entry) in actions.into_iter().enumerate() {
                    let mut next_reach = reach_probs.to_vec();
                    next_reach[player] *= strategy[action_index];

                    // "What would happen if we chose this action and then kept
                    // playing according to the current strategy everywhere else?"
                    let child_utility =
                        self.cfr(action_entry.next_state, &next_reach, chance_reach);

                    for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter())
                    {
                        *utility += strategy[action_index] * child_value;
                    }

                    action_utilities.push(child_utility);
                }

                // Counterfactual regret is weighted by the reach probability of
                // everybody except the acting player, plus any earlier chance events.
                let counterfactual_reach = chance_reach
                    * reach_probs
                        .iter()
                        .enumerate()
                        .filter(|(index, _)| *index != player)
                        .map(|(_, value)| *value)
                        .product::<f64>();

                let regret_deltas: Vec<f64> = action_utilities
                    .iter()
                    // If an action would have done better than the node average,
                    // it gets positive regret and becomes more likely next time.
                    .map(|utility| counterfactual_reach * (utility[player] - node_utility[player]))
                    .collect();

                let info_set = self
                    .info_sets
                    .get_mut(&info_set_key)
                    .expect("information set must exist after ensure");
                info_set.visits += 1;
                if !info_set.locked {
                    info_set.add_regrets(&regret_deltas);
                }

                node_utility
            }
        }
    }

    fn ensure_info_set(&mut self, key: &str, player: usize, action_labels: &[String]) {
        match self.info_sets.entry(key.to_string()) {
            Entry::Vacant(entry) => {
                entry.insert(InfoSet::new(player, action_labels.to_vec()));
            }
            Entry::Occupied(entry) => {
                let info_set = entry.into_mut();
                // Reusing a key for a different player or a different action list
                // would silently corrupt the training results, so we fail fast.
                assert_eq!(
                    info_set.player, player,
                    "information set key reused for a different player: {key}"
                );
                assert_eq!(
                    info_set.action_labels, action_labels,
                    "information set key reused with a different action list: {key}"
                );
            }
        }
    }

    fn initialize_info_sets(&mut self) {
        let root = self.game.initial_state();
        self.visit_info_sets(root);
    }

    fn visit_info_sets(&mut self, state: G::State) {
        match self.game.node(&state) {
            GameNode::Terminal { .. } => {}
            GameNode::Chance { outcomes } => {
                for outcome in outcomes {
                    self.visit_info_sets(outcome.next_state);
                }
            }
            GameNode::Decision {
                player,
                info_set_key,
                actions,
            } => {
                let action_labels: Vec<String> = actions
                    .iter()
                    .map(|entry| self.game.action_label(&entry.action))
                    .collect();
                self.ensure_info_set(&info_set_key, player, &action_labels);

                for action_entry in actions {
                    self.visit_info_sets(action_entry.next_state);
                }
            }
        }
    }

    /// Evaluate the learned average strategy profile instead of the current regret
    /// matched strategy. This is what most developers want to inspect.
    ///
    /// This method does not update regrets or strategy sums. It is a pure read of
    /// the already trained model.
    fn evaluate_average_strategy(&self, state: G::State) -> Vec<f64> {
        match self.game.node(&state) {
            GameNode::Terminal { utilities } => utilities,
            GameNode::Chance { outcomes } => {
                let mut node_utility = vec![0.0; self.game.num_players()];

                for outcome in outcomes {
                    let child_utility = self.evaluate_average_strategy(outcome.next_state);
                    for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter())
                    {
                        *utility += outcome.probability * child_value;
                    }
                }

                node_utility
            }
            GameNode::Decision {
                info_set_key,
                actions,
                ..
            } => {
                let strategy = self
                    .info_sets
                    .get(&info_set_key)
                    .map(|info_set| info_set.average_strategy())
                    .unwrap_or_else(|| uniform_strategy(actions.len()));

                let mut node_utility = vec![0.0; self.game.num_players()];

                for (action_index, action_entry) in actions.into_iter().enumerate() {
                    let child_utility = self.evaluate_average_strategy(action_entry.next_state);
                    for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter())
                    {
                        *utility += strategy[action_index] * child_value;
                    }
                }

                node_utility
            }
        }
    }
}

fn normalized_imported_probabilities(
    info_set: &InfoSetReport,
) -> Result<Vec<f64>, StrategyImportError> {
    let mut weights = Vec::with_capacity(info_set.actions.len());

    for action in &info_set.actions {
        let value = action.average_probability;
        if !value.is_finite() || value < 0.0 {
            return Err(StrategyImportError::InvalidProbability {
                key: info_set.key.clone(),
                action: action.name.clone(),
                value,
            });
        }

        weights.push(value);
    }

    let total: f64 = weights.iter().sum();
    if total <= 0.0 {
        return Err(StrategyImportError::EmptyStrategy {
            key: info_set.key.clone(),
        });
    }

    for weight in &mut weights {
        *weight /= total;
    }

    Ok(weights)
}

#[cfg(test)]
mod tests {
    use super::{CfrTrainer, StrategyReport};
    use crate::games::kuhn::KuhnPoker;

    fn set_pure_strategy(report: &mut StrategyReport, info_set_index: usize, action_index: usize) {
        let action_count = report.info_sets[info_set_index].actions.len();
        for (index, action) in report.info_sets[info_set_index]
            .actions
            .iter_mut()
            .enumerate()
        {
            action.average_probability = if index == action_index { 1.0 } else { 0.0 };
        }
        assert!(action_index < action_count, "action index must be valid");
    }

    #[test]
    fn deserializing_strategy_without_locked_defaults_to_false() {
        let json = r#"
        {
          "game": "kuhn_poker",
          "players": ["player_0", "player_1"],
          "iterations": 1,
          "expected_utilities": [0.0, 0.0],
          "info_sets": [
            {
              "key": "player=0|card=J|history=root",
              "player": 0,
              "visits": 1,
              "actions": [
                {
                  "name": "check",
                  "average_probability": 0.5,
                  "cumulative_regret": 0.0
                },
                {
                  "name": "bet",
                  "average_probability": 0.5,
                  "cumulative_regret": 0.0
                }
              ]
            }
          ]
        }
        "#;

        let report: StrategyReport =
            serde_json::from_str(json).expect("old strategy JSON should remain readable");

        assert!(!report.info_sets[0].locked);
    }

    #[test]
    fn locked_infosets_keep_their_action_weights_during_optimization() {
        let mut baseline_trainer = CfrTrainer::new(KuhnPoker);
        baseline_trainer.train(1);
        let mut report = baseline_trainer.export_average_strategy(1);

        report.info_sets[0].locked = true;
        set_pure_strategy(&mut report, 0, 0);
        set_pure_strategy(&mut report, 1, 0);

        let locked_key = report.info_sets[0].key.clone();
        let unlocked_key = report.info_sets[1].key.clone();

        let mut trainer =
            CfrTrainer::from_strategy_report(KuhnPoker, &report).expect("import should succeed");
        trainer.train(500);

        let optimized = trainer.export_average_strategy(report.iterations + 500);
        let locked_info_set = optimized
            .info_sets
            .iter()
            .find(|info_set| info_set.key == locked_key)
            .expect("locked info set should exist");
        let unlocked_info_set = optimized
            .info_sets
            .iter()
            .find(|info_set| info_set.key == unlocked_key)
            .expect("unlocked info set should exist");

        assert!(locked_info_set.locked);
        assert_eq!(locked_info_set.actions[0].average_probability, 1.0);
        assert_eq!(locked_info_set.actions[1].average_probability, 0.0);
        assert!(
            unlocked_info_set.actions[0].average_probability < 0.999,
            "unlocked infoset should continue changing under CFR"
        );
    }
}
