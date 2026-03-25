//! Library entry point for the Kuhn poker CFR demo.
//!
//! This crate is meant to be read by humans first and optimized second.
//! The implementation is intentionally small enough that a new reader can trace a
//! complete CFR pass from the root chance node all the way to terminal payoffs.
//!
//! The code is split into three main parts:
//! - [`game`]: a tiny generic interface for extensive-form games.
//! - [`cfr`]: a reusable vanilla CFR trainer that only depends on that interface.
//! - [`games::kuhn`]: the concrete Kuhn poker rules used by the demo CLI.
//!
//! The architecture is important: if you later add more cards, public board
//! cards, more players, multiple raises, or multiple betting rounds, the CFR
//! algorithm does not need to change. You only need to describe a richer game
//! tree through the [`game::ExtensiveGame`] trait.
//!
//! Typical usage from Rust code looks like this:
//!
//! ```no_run
//! use holdem_cfr_kuhn::cfr::CfrTrainer;
//! use holdem_cfr_kuhn::games::kuhn::KuhnPoker;
//!
//! let mut trainer = CfrTrainer::new(KuhnPoker);
//! trainer.train(100_000);
//! let report = trainer.export_average_strategy(100_000);
//!
//! println!("{:?}", report.expected_utilities);
//! ```

pub mod cfr;
pub mod engine;
pub mod game;
pub mod games;
pub mod replay;

#[cfg(target_arch = "wasm32")]
mod wasm;
