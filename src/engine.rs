use std::error::Error;
use std::fmt;

use serde::{Deserialize, Serialize};

use crate::cfr::{CfrTrainer, StrategyImportError, StrategyReport};
use crate::games::GameId;
use crate::games::kuhn::{Card, KuhnAction, KuhnPoker};
use crate::replay::{PolicyProfile, ReplayError, ReplayReport, replay_strategy};

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct TrainRequest {
    pub game: GameId,
    pub iterations: usize,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct OptimizeRequest {
    pub iterations: usize,
    pub strategy: StrategyReport,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ReplayRequest {
    pub hands: usize,
    pub seed: u64,
    pub strategy: StrategyReport,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct InspectKuhnStateRequest {
    pub cards: [String; 2],
    pub history: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct InspectKuhnStateResponse {
    pub history_key: String,
    pub legal_actions: Vec<String>,
    pub next_player: Option<usize>,
    pub utility: Option<Vec<f64>>,
}

#[derive(Debug)]
pub enum EngineError {
    InvalidIterations,
    InvalidHands,
    InvalidCard(String),
    InvalidAction(String),
    InvalidHistory,
    StrategyImport(StrategyImportError),
    Replay(ReplayError),
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidIterations => write!(f, "iterations must be greater than zero"),
            Self::InvalidHands => write!(f, "hands must be greater than zero"),
            Self::InvalidCard(card) => write!(f, "invalid Kuhn card '{card}'"),
            Self::InvalidAction(action) => write!(f, "invalid Kuhn action '{action}'"),
            Self::InvalidHistory => write!(f, "history is not valid for Kuhn poker"),
            Self::StrategyImport(error) => error.fmt(f),
            Self::Replay(error) => error.fmt(f),
        }
    }
}

impl Error for EngineError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::StrategyImport(error) => Some(error),
            Self::Replay(error) => Some(error),
            Self::InvalidIterations
            | Self::InvalidHands
            | Self::InvalidCard(_)
            | Self::InvalidAction(_)
            | Self::InvalidHistory => None,
        }
    }
}

impl From<StrategyImportError> for EngineError {
    fn from(error: StrategyImportError) -> Self {
        Self::StrategyImport(error)
    }
}

impl From<ReplayError> for EngineError {
    fn from(error: ReplayError) -> Self {
        Self::Replay(error)
    }
}

pub fn train(request: TrainRequest) -> Result<StrategyReport, EngineError> {
    if request.iterations == 0 {
        return Err(EngineError::InvalidIterations);
    }

    let mut trainer = CfrTrainer::new(KuhnPoker);
    trainer.train(request.iterations);

    Ok(trainer.export_average_strategy(request.iterations))
}

pub fn optimize(request: OptimizeRequest) -> Result<StrategyReport, EngineError> {
    if request.iterations == 0 {
        return Err(EngineError::InvalidIterations);
    }

    let total_iterations = request
        .strategy
        .iterations
        .saturating_add(request.iterations);
    let mut trainer = CfrTrainer::from_strategy_report(KuhnPoker, &request.strategy)?;
    trainer.train(request.iterations);

    Ok(trainer.export_average_strategy(total_iterations))
}

pub fn replay(request: ReplayRequest) -> Result<ReplayReport, EngineError> {
    if request.hands == 0 {
        return Err(EngineError::InvalidHands);
    }

    let profile = PolicyProfile::try_from(request.strategy)?;
    Ok(replay_strategy(
        &KuhnPoker,
        &profile,
        request.hands,
        request.seed,
    )?)
}

pub fn inspect_kuhn_state(
    request: InspectKuhnStateRequest,
) -> Result<InspectKuhnStateResponse, EngineError> {
    let game = KuhnPoker;
    let cards = [
        Card::from_short_name(&request.cards[0])
            .ok_or_else(|| EngineError::InvalidCard(request.cards[0].clone()))?,
        Card::from_short_name(&request.cards[1])
            .ok_or_else(|| EngineError::InvalidCard(request.cards[1].clone()))?,
    ];
    let history: Vec<KuhnAction> = request
        .history
        .iter()
        .map(|action| {
            KuhnAction::from_label(action).ok_or_else(|| EngineError::InvalidAction(action.clone()))
        })
        .collect::<Result<_, _>>()?;

    let utility = game.terminal_utilities(cards, &history);
    let legal_actions = game.legal_actions(&history);
    let next_player = if utility.is_some() {
        None
    } else if legal_actions.is_empty() {
        return Err(EngineError::InvalidHistory);
    } else {
        Some(game.next_player(&history))
    };

    Ok(InspectKuhnStateResponse {
        history_key: game.history_key(&history),
        legal_actions: legal_actions
            .iter()
            .map(|action| action.label().to_string())
            .collect(),
        next_player,
        utility,
    })
}

#[cfg(test)]
mod tests {
    use super::{
        InspectKuhnStateRequest, OptimizeRequest, ReplayRequest, TrainRequest, inspect_kuhn_state,
        optimize, replay, train,
    };
    use crate::games::GameId;

    #[test]
    fn train_requires_positive_iterations() {
        let error = train(TrainRequest {
            game: GameId::KuhnTwoPlayer,
            iterations: 0,
        })
        .expect_err("zero iterations should fail");
        assert_eq!(error.to_string(), "iterations must be greater than zero");
    }

    #[test]
    fn optimize_preserves_iteration_total() {
        let baseline = train(TrainRequest {
            game: GameId::KuhnTwoPlayer,
            iterations: 100,
        })
        .expect("training should succeed");
        let optimized = optimize(OptimizeRequest {
            iterations: 25,
            strategy: baseline.clone(),
        })
        .expect("optimization should succeed");

        assert_eq!(optimized.iterations, baseline.iterations + 25);
    }

    #[test]
    fn replay_requires_positive_hands() {
        let strategy = train(TrainRequest {
            game: GameId::KuhnTwoPlayer,
            iterations: 100,
        })
        .expect("training should succeed");
        let error = replay(ReplayRequest {
            hands: 0,
            seed: 7,
            strategy,
        })
        .expect_err("zero hands should fail");

        assert_eq!(error.to_string(), "hands must be greater than zero");
    }

    #[test]
    fn inspect_kuhn_state_returns_shared_rule_snapshot() {
        let snapshot = inspect_kuhn_state(InspectKuhnStateRequest {
            cards: ["J".to_string(), "K".to_string()],
            history: vec!["check".to_string(), "bet".to_string()],
        })
        .expect("snapshot should be computed");

        assert_eq!(snapshot.history_key, "cb");
        assert_eq!(snapshot.legal_actions, vec!["call", "fold"]);
        assert_eq!(snapshot.next_player, Some(0));
        assert_eq!(snapshot.utility, None);
    }
}
