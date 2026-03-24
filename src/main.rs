use std::{
    error::Error,
    fs,
    path::{Path, PathBuf},
};

use clap::{Args as ClapArgs, Parser, Subcommand, ValueEnum};

use holdem_cfr_kuhn::cfr::{CfrTrainer, StrategyReport};
use holdem_cfr_kuhn::games::kuhn::KuhnPoker;
use holdem_cfr_kuhn::replay::{PolicyProfile, ReplayReport, replay_strategy};

/// Train or replay a Kuhn poker strategy exported as JSON.
#[derive(Debug, Parser)]
#[command(
    name = "holdem-cfr-kuhn",
    about = "Train or replay a Kuhn poker strategy with Counterfactual Regret Minimization."
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

/// Train a new strategy and export it as JSON.
#[derive(Debug, ClapArgs)]
struct TrainArgs {
    /// Number of full CFR iterations to run.
    #[arg(long, default_value_t = 100_000)]
    iterations: usize,

    /// Output JSON file path.
    #[arg(long, default_value = "kuhn_strategy.json")]
    output: PathBuf,
}

/// Continue CFR from a saved strategy file and export the refreshed result.
#[derive(Debug, ClapArgs)]
struct OptimizeArgs {
    /// Input JSON strategy file path.
    #[arg(long)]
    input: PathBuf,

    /// Number of additional full CFR iterations to run.
    #[arg(long, default_value_t = 100_000)]
    iterations: usize,

    /// Output JSON file path. Defaults to overwriting the input file.
    #[arg(long)]
    output: Option<PathBuf>,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// Train a Kuhn poker strategy and export it as JSON.
    Train(TrainArgs),
    /// Continue CFR from a saved JSON strategy and export the refreshed result.
    Optimize(OptimizeArgs),
    /// Load a saved JSON strategy and replay it for N sampled hands.
    Replay(ReplayArgs),
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, ValueEnum)]
enum ReplayFormat {
    #[default]
    Text,
    Json,
}

#[derive(Debug, ClapArgs)]
struct ReplayArgs {
    /// Input JSON strategy file path.
    #[arg(long)]
    input: PathBuf,

    /// Number of sampled hands to replay.
    #[arg(long, visible_alias = "games", default_value_t = 100_000)]
    hands: usize,

    /// RNG seed used for chance events and sampled actions.
    #[arg(long, default_value_t = 0)]
    seed: u64,

    /// Output format written to stdout.
    #[arg(long, value_enum, default_value_t = ReplayFormat::Text)]
    format: ReplayFormat,
}

fn main() -> Result<(), Box<dyn Error>> {
    let cli = Cli::parse();

    match cli.command {
        Command::Train(args) => run_training(args),
        Command::Optimize(args) => run_optimize(args),
        Command::Replay(args) => run_replay(args),
    }
}

fn run_training(args: TrainArgs) -> Result<(), Box<dyn Error>> {
    if args.iterations == 0 {
        return Err("iterations must be greater than zero".into());
    }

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

fn run_optimize(args: OptimizeArgs) -> Result<(), Box<dyn Error>> {
    if args.iterations == 0 {
        return Err("iterations must be greater than zero".into());
    }

    let output_path = args.output.unwrap_or_else(|| args.input.clone());
    let json = fs::read_to_string(&args.input)?;
    let report: StrategyReport = serde_json::from_str(&json)?;

    let mut trainer = CfrTrainer::from_strategy_report(KuhnPoker, &report)?;
    trainer.train(args.iterations);

    let total_iterations = report.iterations.saturating_add(args.iterations);
    let optimized_report = trainer.export_average_strategy(total_iterations);
    let optimized_json = serde_json::to_string_pretty(&optimized_report)?;

    if let Some(parent) = output_path
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
    {
        fs::create_dir_all(parent)?;
    }

    fs::write(&output_path, optimized_json)?;

    println!("Game: {}", optimized_report.game);
    println!("Input strategy: {}", args.input.display());
    println!("Additional iterations: {}", args.iterations);
    println!("Total iterations: {}", optimized_report.iterations);
    println!(
        "Expected utilities: {:?}",
        optimized_report.expected_utilities
    );
    println!("Optimized strategy written to: {}", output_path.display());

    Ok(())
}

fn run_replay(args: ReplayArgs) -> Result<(), Box<dyn Error>> {
    if args.hands == 0 {
        return Err("hands must be greater than zero".into());
    }

    let json = fs::read_to_string(&args.input)?;
    let report: StrategyReport = serde_json::from_str(&json)?;
    let profile = PolicyProfile::try_from(report)?;
    let replay = replay_strategy(&KuhnPoker, &profile, args.hands, args.seed)?;

    match args.format {
        ReplayFormat::Text => print_replay_text(&args.input, &replay),
        ReplayFormat::Json => {
            let json = serde_json::to_string_pretty(&replay)?;
            println!("{json}");
        }
    }

    Ok(())
}

fn print_replay_text(input: &Path, replay: &ReplayReport) {
    println!("Game: {}", replay.game);
    println!("Strategy file: {}", input.display());
    println!("Hands: {}", replay.hands);
    println!("Seed: {}", replay.seed);
    println!(
        "Saved expected utilities: {:?}",
        replay.saved_expected_utilities
    );
    println!(
        "Exact expected utilities from loaded strategy: {:?}",
        replay.exact_expected_utilities
    );
    println!(
        "Simulated average utilities: {:?}",
        replay.simulated_average_utilities
    );
    println!(
        "Simulated total utilities: {:?}",
        replay.simulated_total_utilities
    );
}
