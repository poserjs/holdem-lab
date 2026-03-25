# Web Strategy Lab

This Next.js app is the browser UI for the Kuhn CFR demo. It can run engine
tasks through either:

- the server-native Rust executable; or
- a browser-side WASM worker built from the same Rust crate.

## Getting Started

Run the development server:

```bash
npm run dev
```

That command also builds the browser WASM package before starting Next.js.

Open [http://localhost:3000](http://localhost:3000). The lab defaults to
`Browser WASM`, and you can switch to `Server Native` later if you set up the
native engine on the server.

## Production Build

Build the browser WASM package and the Next.js app:

```bash
npm run build
```

If you also want the faster server-side Rust executable, build the full stack
explicitly:

```bash
npm run build:with-native
```

## Notes

- The generated WASM package lives in `src/lib/wasm/holdem_cfr_kuhn/`.
- The browser worker lives in `src/workers/engine.worker.ts`.
- Strategy files are still saved through the server-side workspace APIs so the
  browser backend can write results into the repo workspace.
- `Server Native` is optional and requires manual native engine setup on the
  deployment target.

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
