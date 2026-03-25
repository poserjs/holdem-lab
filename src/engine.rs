use std::error::Error;
use std::fmt;

use serde::{Deserialize, Serialize};

use crate::cfr::{CfrTrainer, StrategyImportError, StrategyReport};
use crate::games::kuhn::KuhnPoker;
use crate::replay::{PolicyProfile, ReplayError, ReplayReport, replay_strategy};

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct TrainRequest {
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

#[derive(Debug)]
pub enum EngineError {
    InvalidIterations,
    InvalidHands,
    StrategyImport(StrategyImportError),
    Replay(ReplayError),
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidIterations => write!(f, "iterations must be greater than zero"),
            Self::InvalidHands => write!(f, "hands must be greater than zero"),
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
            Self::InvalidIterations | Self::InvalidHands => None,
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

#[cfg(test)]
mod tests {
    use super::{OptimizeRequest, ReplayRequest, TrainRequest, optimize, replay, train};

    #[test]
    fn train_requires_positive_iterations() {
        let error = train(TrainRequest { iterations: 0 }).expect_err("zero iterations should fail");
        assert_eq!(error.to_string(), "iterations must be greater than zero");
    }

    #[test]
    fn optimize_preserves_iteration_total() {
        let baseline = train(TrainRequest { iterations: 100 }).expect("training should succeed");
        let optimized = optimize(OptimizeRequest {
            iterations: 25,
            strategy: baseline.clone(),
        })
        .expect("optimization should succeed");

        assert_eq!(optimized.iterations, baseline.iterations + 25);
    }

    #[test]
    fn replay_requires_positive_hands() {
        let strategy = train(TrainRequest { iterations: 100 }).expect("training should succeed");
        let error = replay(ReplayRequest {
            hands: 0,
            seed: 7,
            strategy,
        })
        .expect_err("zero hands should fail");

        assert_eq!(error.to_string(), "hands must be greater than zero");
    }
}
