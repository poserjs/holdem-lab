use std::{error::Error, fs, path::PathBuf};

use clap::Parser;

use holdem_cfr_kuhn::cfr::CfrTrainer;
use holdem_cfr_kuhn::games::kuhn::KuhnPoker;

/// Train a simple Kuhn poker equilibrium with vanilla CFR and export it as JSON.
///
/// The CLI keeps the demo workflow deliberately short:
/// 1. build the Kuhn game;
/// 2. run some number of CFR iterations;
/// 3. export the average strategy so developers can inspect it.
#[derive(Debug, Parser)]
#[command(
    name = "holdem-cfr-kuhn",
    about = "Train a Kuhn poker strategy with Counterfactual Regret Minimization."
)]
struct Args {
    /// Number of full CFR iterations to run.
    #[arg(long, default_value_t = 100_000)]
    iterations: usize,

    /// Output JSON file path.
    #[arg(long, default_value = "kuhn_strategy.json")]
    output: PathBuf,
}

fn main() -> Result<(), Box<dyn Error>> {
    let args = Args::parse();

    // The CLI uses the reusable trainer exactly the same way downstream code
    // would, which makes `main` a good high-level example for new readers.
    let mut trainer = CfrTrainer::new(KuhnPoker);
    trainer.train(args.iterations);

    let report = trainer.export_average_strategy(args.iterations);
    let json = serde_json::to_string_pretty(&report)?;

    if let Some(parent) = args
        .output
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
    {
        fs::create_dir_all(parent)?;
    }

    fs::write(&args.output, json)?;

    println!("Game: {}", report.game);
    println!("Iterations: {}", report.iterations);
    println!("Expected utilities: {:?}", report.expected_utilities);
    println!("Strategy report written to: {}", args.output.display());

    Ok(())
}
