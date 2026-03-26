<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes. Read the relevant guide in
`node_modules/next/dist/docs/` before writing code in `web/`, and pay attention
to deprecation notices.
<!-- END:nextjs-agent-rules -->

## Web Context

`web/` is the strategy lab for the shared Rust CFR engine. It is not a mock UI.
It actively:

- trains fresh strategies;
- edits and saves strategy JSON files inside the repo workspace;
- replays strategies for exact and sampled results;
- optimizes saved strategies;
- runs practice sessions against a loaded strategy.

The current supported games are `kuhn_2p` and `kuhn_3p`, and the app is wired
around an active-game selection and per-game adapters so more games can be
added.

## Important Invariants

- Default backend is `Browser WASM`, executed through
  `src/workers/engine.worker.ts`.
- `Server Native` goes through `src/app/api/engine/route.ts` and
  `src/lib/server/strategy-store.ts`.
- Strategy JSON is authoritative about the game. The web schema expects
  `format_version` and `game`.
- The canonical two-player Kuhn game ID is `kuhn_2p`. Legacy files that still
  use `kuhn_poker` should normalize to `kuhn_2p`.
- The canonical three-player Kuhn game ID is `kuhn_3p`.
- Strategy files must stay inside the workspace root. Root-style paths like
  `/strategies/foo.json` are workspace-relative, not OS-root absolute.
- Older strategy JSON may omit `locked`; TypeScript normalization should keep
  defaulting it to `false`.
- The app persists active game, per-game strategy directory, and execution
  backend in browser storage.
- Strategy file lists in the lab are filtered by the active game.
- Shared workbench code must not rely on Kuhn-specific infoset parsing; that
  behavior belongs in a per-game adapter.
- Practice mode is game-specific and currently supports both `kuhn_2p` and
  `kuhn_3p`.

## File Map

- `src/components/strategy-lab.tsx`: tabs, shared selection, persisted settings.
- `src/components/strategy-trainer.tsx`: train tab.
- `src/components/strategy-workbench.tsx`: explore tab with edit/save/replay/optimize flows.
- `src/components/practice/`: practice session UI and table rendering.
- `src/lib/game-config.ts`: active-game registry and per-game defaults.
- `src/lib/engine-client.ts`: chooses browser or server engine execution.
- `src/lib/engine-types.ts`: engine request/response contract.
- `src/lib/strategy-types.ts`: strategy schema and normalization.
- `src/lib/strategy-view.ts`: per-game workbench adapter lookup.
- `src/lib/kuhn/strategy-view.ts`: Kuhn-specific workbench adapter.
- `src/lib/server/workspace.ts`: workspace path containment rules.

## Change Guardrails

- If you add or rename a game, update `src/lib/game-config.ts`, the Rust-side
  game registry, and the workbench adapter lookup together.
- If you change the engine request shape, keep `src/lib/engine-types.ts`,
  `src/lib/engine-client.ts`, `src/workers/engine.worker.ts`, and the server
  engine route in sync.
- If you touch strategy parsing, preserve normalization for legacy
  `kuhn_poker` files and older JSON missing `locked`.
- Keep practice as an explicitly game-specific surface instead of pushing those
  rules into shared workbench utilities.

## Exit Criteria

Do not consider work in `web/` complete until all of the following pass:

- `npm run build`
- `npm run lint`
- `npm test`
- `npm pack --dry-run`

If any check cannot be run, state that explicitly in the handoff.
