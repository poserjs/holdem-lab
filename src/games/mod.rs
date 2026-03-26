use std::fmt;

use clap::ValueEnum;
use serde::{Deserialize, Serialize};

pub mod kuhn;
pub mod kuhn_3p;
pub mod kuhn_4p;

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize, ValueEnum)]
pub enum GameId {
    #[serde(rename = "kuhn_2p", alias = "kuhn_poker")]
    #[value(name = "kuhn_2p", alias = "kuhn_poker")]
    KuhnTwoPlayer,
    #[serde(rename = "kuhn_3p")]
    #[value(name = "kuhn_3p")]
    KuhnThreePlayer,
    #[serde(rename = "kuhn_4p")]
    #[value(name = "kuhn_4p")]
    KuhnFourPlayer,
}

impl GameId {
    pub const fn strategy_format_version(self) -> u32 {
        match self {
            Self::KuhnTwoPlayer => 1,
            Self::KuhnThreePlayer => 1,
            Self::KuhnFourPlayer => 1,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::KuhnTwoPlayer => "Kuhn Poker (2 players)",
            Self::KuhnThreePlayer => "Kuhn Poker (3 players)",
            Self::KuhnFourPlayer => "Kuhn Poker (4 players)",
        }
    }

    pub fn default_strategy_file_name(self) -> &'static str {
        match self {
            Self::KuhnTwoPlayer => "kuhn_2p_strategy.json",
            Self::KuhnThreePlayer => "kuhn_3p_strategy.json",
            Self::KuhnFourPlayer => "kuhn_4p_strategy.json",
        }
    }
}

impl fmt::Display for GameId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::KuhnTwoPlayer => "kuhn_2p",
            Self::KuhnThreePlayer => "kuhn_3p",
            Self::KuhnFourPlayer => "kuhn_4p",
        };
        f.write_str(value)
    }
}
