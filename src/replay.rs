//! Replay utilities for executing a saved strategy profile against the Kuhn game.
//!
//! The trainer exports a human-readable JSON report. This module turns that
//! export back into an executable policy profile so developers can:
//! - replay a saved strategy with a fixed RNG seed;
//! - estimate the realized payoff over `N` sampled hands;
//! - compare the sample result against the exact expected value of the profile.

use std::collections::{BTreeMap, BTreeSet};
use std::error::Error;
use std::fmt;

use rand::{Rng, SeedableRng, rngs::StdRng};
use serde::Serialize;

use crate::cfr::StrategyReport;
use crate::game::{ExtensiveGame, GameNode};
use crate::games::GameId;

#[derive(Clone, Debug)]
struct PolicyInfoSet {
    player: usize,
    action_weights: BTreeMap<String, f64>,
}

/// Executable version of a JSON strategy export.
#[derive(Clone, Debug)]
pub struct PolicyProfile {
    game: GameId,
    players: Vec<String>,
    saved_expected_utilities: Vec<f64>,
    info_sets: BTreeMap<String, PolicyInfoSet>,
}

/// Aggregate result of replaying one saved strategy.
#[derive(Clone, Debug, Serialize)]
pub struct ReplayReport {
    /// Game name from the loaded strategy file.
    pub game: GameId,
    /// Human-readable player labels carried through from the source report.
    pub players: Vec<String>,
    /// Number of sampled hands.
    pub hands: usize,
    /// RNG seed used for the replay.
    pub seed: u64,
    /// Expected utilities saved in the input JSON.
    pub saved_expected_utilities: Vec<f64>,
    /// Exact expected utilities recomputed from the loaded action weights.
    pub exact_expected_utilities: Vec<f64>,
    /// Total realized utility across all sampled hands.
    pub simulated_total_utilities: Vec<f64>,
    /// Per-hand realized utility across all sampled hands.
    pub simulated_average_utilities: Vec<f64>,
}

/// Validation and replay failures for saved strategies.
#[derive(Debug)]
pub enum ReplayError {
    DuplicateInfoSetKey {
        key: String,
    },
    DuplicateActionName {
        key: String,
        action: String,
    },
    GameMismatch {
        expected: GameId,
        found: GameId,
    },
    MissingInfoSet {
        key: String,
    },
    PlayerMismatch {
        key: String,
        expected: usize,
        found: usize,
    },
    ActionMismatch {
        key: String,
        expected: Vec<String>,
        found: Vec<String>,
    },
    InvalidActionWeight {
        key: String,
        action: String,
        value: f64,
    },
}

impl fmt::Display for ReplayError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::DuplicateInfoSetKey { key } => {
                write!(
                    f,
                    "strategy file contains duplicate information-set key: {key}"
                )
            }
            Self::DuplicateActionName { key, action } => {
                write!(
                    f,
                    "strategy file contains duplicate action '{action}' in {key}"
                )
            }
            Self::GameMismatch { expected, found } => {
                write!(
                    f,
                    "strategy file is for game '{found}', expected '{expected}'"
                )
            }
            Self::MissingInfoSet { key } => {
                write!(f, "strategy file is missing information set: {key}")
            }
            Self::PlayerMismatch {
                key,
                expected,
                found,
            } => write!(
                f,
                "strategy file stores player {found} for {key}, expected player {expected}"
            ),
            Self::ActionMismatch {
                key,
                expected,
                found,
            } => write!(
                f,
                "strategy file action list for {key} does not match the game tree: expected {:?}, found {:?}",
                expected, found
            ),
            Self::InvalidActionWeight { key, action, value } => write!(
                f,
                "strategy file contains invalid weight {value} for action '{action}' in {key}"
            ),
        }
    }
}

impl Error for ReplayError {}

impl TryFrom<StrategyReport> for PolicyProfile {
    type Error = ReplayError;

    fn try_from(report: StrategyReport) -> Result<Self, Self::Error> {
        let mut info_sets = BTreeMap::new();

        for info_set in report.info_sets {
            let mut action_weights = BTreeMap::new();

            for action in info_set.actions {
                if action_weights
                    .insert(action.name.clone(), action.average_probability)
                    .is_some()
                {
                    return Err(ReplayError::DuplicateActionName {
                        key: info_set.key.clone(),
                        action: action.name,
                    });
                }
            }

            if info_sets
                .insert(
                    info_set.key.clone(),
                    PolicyInfoSet {
                        player: info_set.player,
                        action_weights,
                    },
                )
                .is_some()
            {
                return Err(ReplayError::DuplicateInfoSetKey { key: info_set.key });
            }
        }

        Ok(Self {
            game: report.game,
            players: report.players,
            saved_expected_utilities: report.expected_utilities,
            info_sets,
        })
    }
}

impl PolicyProfile {
    pub(crate) fn game_id(&self) -> GameId {
        self.game
    }

    fn normalized_strategy(
        &self,
        key: &str,
        player: usize,
        action_labels: &[String],
    ) -> Result<Vec<f64>, ReplayError> {
        let info_set = self
            .info_sets
            .get(key)
            .ok_or_else(|| ReplayError::MissingInfoSet {
                key: key.to_string(),
            })?;

        if info_set.player != player {
            return Err(ReplayError::PlayerMismatch {
                key: key.to_string(),
                expected: player,
                found: info_set.player,
            });
        }

        let expected: BTreeSet<String> = action_labels.iter().cloned().collect();
        let found: BTreeSet<String> = info_set.action_weights.keys().cloned().collect();
        if expected != found {
            return Err(ReplayError::ActionMismatch {
                key: key.to_string(),
                expected: action_labels.to_vec(),
                found: info_set.action_weights.keys().cloned().collect(),
            });
        }

        let mut weights = Vec::with_capacity(action_labels.len());
        for action in action_labels {
            let weight = *info_set
                .action_weights
                .get(action)
                .expect("action presence was validated above");

            if !weight.is_finite() || weight < 0.0 {
                return Err(ReplayError::InvalidActionWeight {
                    key: key.to_string(),
                    action: action.clone(),
                    value: weight,
                });
            }

            weights.push(weight);
        }

        let normalizer: f64 = weights.iter().sum();
        if normalizer > 0.0 {
            for weight in &mut weights {
                *weight /= normalizer;
            }
            Ok(weights)
        } else {
            Ok(vec![1.0 / action_labels.len() as f64; action_labels.len()])
        }
    }
}

/// Replay a saved policy over `hands` sampled runs and return both exact and
/// realized values.
pub fn replay_strategy<G: ExtensiveGame>(
    game: &G,
    profile: &PolicyProfile,
    hands: usize,
    seed: u64,
) -> Result<ReplayReport, ReplayError> {
    if profile.game != game.game_id() {
        return Err(ReplayError::GameMismatch {
            expected: game.game_id(),
            found: profile.game,
        });
    }

    let exact_expected_utilities = evaluate_profile(game, profile, game.initial_state())?;

    let mut rng = StdRng::seed_from_u64(seed);
    let mut simulated_total_utilities = vec![0.0; game.num_players()];

    for _ in 0..hands {
        let hand_utility = sample_hand(game, profile, game.initial_state(), &mut rng)?;
        for (total, hand_value) in simulated_total_utilities
            .iter_mut()
            .zip(hand_utility.iter())
        {
            *total += hand_value;
        }
    }

    let simulated_average_utilities = simulated_total_utilities
        .iter()
        .map(|value| value / hands as f64)
        .collect();

    Ok(ReplayReport {
        game: profile.game,
        players: profile.players.clone(),
        hands,
        seed,
        saved_expected_utilities: profile.saved_expected_utilities.clone(),
        exact_expected_utilities,
        simulated_total_utilities,
        simulated_average_utilities,
    })
}

fn evaluate_profile<G: ExtensiveGame>(
    game: &G,
    profile: &PolicyProfile,
    state: G::State,
) -> Result<Vec<f64>, ReplayError> {
    match game.node(&state) {
        GameNode::Terminal { utilities } => Ok(utilities),
        GameNode::Chance { outcomes } => {
            let mut node_utility = vec![0.0; game.num_players()];

            for outcome in outcomes {
                let child_utility = evaluate_profile(game, profile, outcome.next_state)?;
                for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter()) {
                    *utility += outcome.probability * child_value;
                }
            }

            Ok(node_utility)
        }
        GameNode::Decision {
            player,
            info_set_key,
            actions,
        } => {
            let action_labels: Vec<String> = actions
                .iter()
                .map(|action| game.action_label(&action.action))
                .collect();
            let strategy = profile.normalized_strategy(&info_set_key, player, &action_labels)?;

            let mut node_utility = vec![0.0; game.num_players()];
            for (action_index, action) in actions.into_iter().enumerate() {
                let child_utility = evaluate_profile(game, profile, action.next_state)?;
                for (utility, child_value) in node_utility.iter_mut().zip(child_utility.iter()) {
                    *utility += strategy[action_index] * child_value;
                }
            }

            Ok(node_utility)
        }
    }
}

fn sample_hand<G: ExtensiveGame>(
    game: &G,
    profile: &PolicyProfile,
    state: G::State,
    rng: &mut StdRng,
) -> Result<Vec<f64>, ReplayError> {
    match game.node(&state) {
        GameNode::Terminal { utilities } => Ok(utilities),
        GameNode::Chance { outcomes } => {
            let probabilities: Vec<f64> =
                outcomes.iter().map(|outcome| outcome.probability).collect();
            let chosen_index = sample_index(&probabilities, rng);
            sample_hand(
                game,
                profile,
                outcomes[chosen_index].next_state.clone(),
                rng,
            )
        }
        GameNode::Decision {
            player,
            info_set_key,
            actions,
        } => {
            let action_labels: Vec<String> = actions
                .iter()
                .map(|action| game.action_label(&action.action))
                .collect();
            let strategy = profile.normalized_strategy(&info_set_key, player, &action_labels)?;
            let chosen_index = sample_index(&strategy, rng);
            sample_hand(game, profile, actions[chosen_index].next_state.clone(), rng)
        }
    }
}

fn sample_index(probabilities: &[f64], rng: &mut StdRng) -> usize {
    if probabilities.len() == 1 {
        return 0;
    }

    let draw = rng.gen_range(0.0..1.0);
    let mut cumulative = 0.0;

    for (index, probability) in probabilities.iter().enumerate() {
        cumulative += probability;
        if draw <= cumulative || index == probabilities.len() - 1 {
            return index;
        }
    }

    0
}

#[cfg(test)]
mod tests {
    use super::{PolicyProfile, replay_strategy};
    use crate::cfr::CfrTrainer;
    use crate::games::kuhn::KuhnPoker;

    #[test]
    fn replay_is_deterministic_for_a_fixed_seed() {
        let mut trainer = CfrTrainer::new(KuhnPoker);
        trainer.train(20_000);

        let strategy = trainer.export_average_strategy(20_000);
        let profile =
            PolicyProfile::try_from(strategy).expect("strategy export should be replayable");

        let replay_a =
            replay_strategy(&KuhnPoker, &profile, 10_000, 7).expect("replay should succeed");
        let replay_b =
            replay_strategy(&KuhnPoker, &profile, 10_000, 7).expect("replay should succeed");

        assert_eq!(
            replay_a.exact_expected_utilities,
            replay_b.exact_expected_utilities
        );
        assert_eq!(
            replay_a.simulated_total_utilities,
            replay_b.simulated_total_utilities
        );
        assert_eq!(
            replay_a.simulated_average_utilities,
            replay_b.simulated_average_utilities
        );
    }

    #[test]
    fn replay_tracks_exact_value_over_many_hands() {
        let mut trainer = CfrTrainer::new(KuhnPoker);
        trainer.train(50_000);

        let strategy = trainer.export_average_strategy(50_000);
        let saved_expected = strategy.expected_utilities.clone();
        let profile =
            PolicyProfile::try_from(strategy).expect("strategy export should be replayable");

        let replay =
            replay_strategy(&KuhnPoker, &profile, 200_000, 11).expect("replay should succeed");

        assert!((replay.exact_expected_utilities[0] - saved_expected[0]).abs() < 1e-12);
        assert!((replay.exact_expected_utilities[0] + (1.0 / 18.0)).abs() < 0.02);
        assert!(
            (replay.simulated_average_utilities[0] - replay.exact_expected_utilities[0]).abs()
                < 0.03
        );
    }
}
