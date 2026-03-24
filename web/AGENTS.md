<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Exit Criteria

Do not consider work in `web/` complete until all of the following have been run successfully:

- `npm run build`
- `npm run lint`
- `npm test`
- `npm pack --dry-run`

If any of those cannot be run, call that out explicitly in the final handoff.
