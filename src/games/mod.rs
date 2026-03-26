use std::fmt;

use clap::ValueEnum;
use serde::{Deserialize, Serialize};

pub mod kuhn;

#[derive(Clone, Copy, Debug, Deserialize, Eq, Hash, PartialEq, Serialize, ValueEnum)]
pub enum GameId {
    #[serde(rename = "kuhn_2p", alias = "kuhn_poker")]
    #[value(name = "kuhn_2p", alias = "kuhn_poker")]
    KuhnTwoPlayer,
}

impl GameId {
    pub const fn strategy_format_version(self) -> u32 {
        match self {
            Self::KuhnTwoPlayer => 1,
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::KuhnTwoPlayer => "Kuhn Poker (2 players)",
        }
    }
}

impl fmt::Display for GameId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let value = match self {
            Self::KuhnTwoPlayer => "kuhn_2p",
        };
        f.write_str(value)
    }
}
