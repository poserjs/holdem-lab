<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes. Read the relevant guide in
`node_modules/next/dist/docs/` before writing code in `web/`, and pay attention
to deprecation notices.
<!-- END:nextjs-agent-rules -->

## Web Context

`web/` is the strategy lab for the shared Rust Kuhn poker engine. It is not a
mock UI. It actively:

- trains fresh strategies;
- edits and saves strategy JSON files inside the repo workspace;
- replays strategies for exact and sampled results;
- optimizes saved strategies;
- runs practice sessions against a loaded strategy.

## Important Invariants

- Default backend is `Browser WASM`, executed through
  `src/workers/engine.worker.ts`.
- `Server Native` goes through `src/app/api/engine/route.ts` and
  `src/lib/server/strategy-store.ts`.
- Strategy files must stay inside the workspace root. Root-style paths like
  `/strategies/foo.json` are workspace-relative, not OS-root absolute.
- Older strategy JSON may omit `locked`; TypeScript normalization should keep
  defaulting it to `false`.
- Practice mode only accepts `kuhn_poker` strategies.

## File Map

- `src/components/strategy-lab.tsx`: tabs, shared selection, persisted settings.
- `src/components/strategy-trainer.tsx`: train tab.
- `src/components/strategy-workbench.tsx`: explore tab with edit/save/replay/optimize flows.
- `src/components/practice/`: practice session UI and table rendering.
- `src/lib/engine-client.ts`: chooses browser or server engine execution.
- `src/lib/engine-types.ts`: engine request/response contract.
- `src/lib/strategy-types.ts`: strategy schema and normalization.
- `src/lib/server/workspace.ts`: workspace path containment rules.

## Exit Criteria

Do not consider work in `web/` complete until all of the following pass:

- `npm run build`
- `npm run lint`
- `npm test`
- `npm pack --dry-run`

If any check cannot be run, state that explicitly in the handoff.
