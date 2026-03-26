use std::{
    error::Error,
    fs,
    path::{Path, PathBuf},
};

use clap::{Args as ClapArgs, Parser, Subcommand, ValueEnum};

use holdem_cfr_kuhn::cfr::StrategyReport;
use holdem_cfr_kuhn::engine::{
    OptimizeRequest, ReplayRequest, TrainRequest, optimize, replay, train,
};
use holdem_cfr_kuhn::games::GameId;
use holdem_cfr_kuhn::replay::ReplayReport;

/// Train or replay a saved extensive-form game strategy exported as JSON.
#[derive(Debug, Parser)]
#[command(
    name = "holdem-cfr-kuhn",
    about = "Train or replay a poker strategy with Counterfactual Regret Minimization."
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

/// Train a new strategy and export it as JSON.
#[derive(Debug, ClapArgs)]
struct TrainArgs {
    /// Game identifier to train.
    #[arg(long, value_enum, default_value_t = GameId::KuhnTwoPlayer)]
    game: GameId,

    /// Number of full CFR iterations to run.
    #[arg(long, default_value_t = 100_000)]
    iterations: usize,

    /// Output JSON file path. Defaults to a game-specific strategy name.
    #[arg(long)]
    output: Option<PathBuf>,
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
    /// Train a strategy and export it as JSON.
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
    let output_path = args
        .output
        .unwrap_or_else(|| PathBuf::from(args.game.default_strategy_file_name()));
    let report = train(TrainRequest {
        game: args.game,
        iterations: args.iterations,
    })?;
    let json = serde_json::to_string_pretty(&report)?;

    if let Some(parent) = output_path
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
    {
        fs::create_dir_all(parent)?;
    }

    fs::write(&output_path, json)?;

    println!("Game: {}", report.game);
    println!("Iterations: {}", report.iterations);
    println!("Expected utilities: {:?}", report.expected_utilities);
    println!("Strategy report written to: {}", output_path.display());

    Ok(())
}

fn run_optimize(args: OptimizeArgs) -> Result<(), Box<dyn Error>> {
    let output_path = args.output.unwrap_or_else(|| args.input.clone());
    let json = fs::read_to_string(&args.input)?;
    let report: StrategyReport = serde_json::from_str(&json)?;
    let optimized_report = optimize(OptimizeRequest {
        iterations: args.iterations,
        strategy: report,
    })?;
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
    let json = fs::read_to_string(&args.input)?;
    let report: StrategyReport = serde_json::from_str(&json)?;
    let replay = replay(ReplayRequest {
        hands: args.hands,
        seed: args.seed,
        strategy: report,
    })?;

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
