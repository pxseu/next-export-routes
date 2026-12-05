# next-export-routes

![NPM Version](https://img.shields.io/npm/v/next-export-routes) ![License](https://img.shields.io/npm/l/next-export-routes) [![Tests](https://github.com/pxseu/next-export-routes/actions/workflows/test.yml/badge.svg)](https://github.com/pxseu/next-export-routes/actions/workflows/test.yml)

Your `headers()`, `redirects()` and `rewrites()`, but for Next.js static exports.

With `output: "export"` Next.js warns you and then drops all three, since there's no server left to apply them. **next-export-routes** is a [build adapter](https://nextjs.org/docs/app/api-reference/config/next-config-js/adapterPath) that writes them into the export as `_headers` and `_redirects` files instead, so static hosts that read those can apply them at the edge.

## Table of Contents

- [Features](#features)
- [Why next-export-routes?](#why-next-export-routes)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Options](#options)
- [What can't be converted](#what-cant-be-converted)
- [Hosts](#hosts)
- [Caveats](#caveats)
- [Development](#development)
- [License](#license)

## Features

- Keeps your rules in `next.config`, so `next dev` and the export behave the same
- `_headers` from `headers()`, `_redirects` from `redirects()` and `rewrites()`
- Long cache headers for the hashed assets in `/_next/static/*`, same as `next start`
- Rules that can't be converted are reported instead of quietly turned into something else
- Plays nice with hand-written `public/_headers` and `public/_redirects`
- Zero dependencies

## Why next-export-routes?

**vs. writing `public/_headers` by hand**

- You end up with the same rules in two places, and they drift
- A hand-written file can't use env vars, so something like a CSP with your API origin has to be hardcoded
- `next dev` doesn't read `_headers`, so your dev server and production behave differently

**vs. dropping `output: "export"`**

- Running `next start` just to send a few headers is a whole server for a static site

## Installation

```bash
bun add next-export-routes
# or
npm install next-export-routes
# or
yarn add next-export-routes
# or
pnpm add next-export-routes
```

Needs Next.js 16.2 or newer (16.x for now).

## Quick Start

Wrap your config with `withExportRoutes`:

```ts
// next.config.ts
import { withExportRoutes } from "next-export-routes";

export default withExportRoutes({
	output: "export",
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [{ key: "X-Frame-Options", value: "DENY" }],
			},
		];
	},
	async redirects() {
		return [{ source: "/old-about", destination: "/about", permanent: true }];
	},
});
```

After `next build`:

```text
# out/_headers
/*
  X-Frame-Options: DENY

/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
```

```text
# out/_redirects
/old-about /about 308
```

The `/_next/static/*` rule is added by default. If you set your own `Cache-Control` on those files, turn it off with `immutableAssets: false`, since hosts merge duplicate headers instead of overriding them.

Already have a `public/_headers` or `public/_redirects`? Those are kept, and the generated rules go after them.

Builds without `output: "export"` are left alone, and config functions work too.

## Options

```ts
export default withExportRoutes(config, {
	immutableAssets: true, // the /_next/static/* cache rule
	force: false, // add ! to redirects and beforeFiles rewrites (for Netlify)
	onUnsupported: "warn", // or "error" to fail the build, "ignore" to keep quiet
});
```

## What can't be converted

`_headers` and `_redirects` only understand exact paths, `:name` segments and a trailing `*`. So `/blog/:slug` and `/docs/:path*` are fine. A `:path*` wildcard becomes `/docs/*` plus an extra `/docs` rule (Next matches the bare prefix too, not every host does), and the wildcard shows up as `:splat` in the destination.

These get skipped:

- regex params like `/:id(\\d+)` or `/(.*)`
- optional params like `/:lang?`
- wildcards in the middle, like `/:path*/edit`
- param names that don't start with a letter (`/:_id`) or repeat (`/:id/:id`)
- `has` / `missing` conditions
- params inside header names or values, like `X-User-:id`

Redirects keep their status code (308/307 from `permanent`), and rewrites become `200`s. A few rules Next adds on its own are skipped: the trailing slash redirect (your host has a setting for that), the `assetPrefix` rewrite and the skew protection cookie.

## Hosts

Hosts read these files a bit differently, so here's what to watch out for:

- **Netlify** doesn't support `307`, so use `statusCode: 302` for temporary redirects. A file at the same path wins over a rule unless it's forced, so set `force: true` to get Next's behaviour.
- **Cloudflare Pages** applies redirects before files, so a catch-all fallback rewrite (`/* /index.html 200`) takes over your assets too. It doesn't accept `!` (keep `force` off) and can't rewrite to another domain.
- **Railway** reads `_headers` on its newer static hosting. Check that your setup does, `_redirects` support isn't confirmed.

Next keeps `/_next` out of redirects and rewrites, but the files can't, so a catch-all like `/:path* → https://new.example/:path*` also hits your assets. You'll get a warning for those.

## Caveats

- When two rules set the same header, Next uses the last one. Hosts join them instead, so `DENY` on `/*` and `SAMEORIGIN` on `/embed` ends up as both on `/embed`.
- Rewrites run once, so a chain like `/a → /b → /about` that Next would follow stops at `/b`.
- With `basePath`, the export still needs to be served under that prefix.
- Next.js only allows one adapter, so this can't sit next to another one. `withExportRoutes` throws if `adapterPath` (or `NEXT_ADAPTER_PATH`) is already set.
- Next.js still prints its "headers will not automatically work with output: export" warning. It doesn't know about the adapter, you can ignore it.
- The rules come from `.next/routes-manifest.json`, which isn't a public API. If a Next.js release breaks it, please open an issue.

## Development

The repo is a Bun workspace: the package lives in [`packages/next-export-routes`](https://github.com/pxseu/next-export-routes/tree/senpai/packages/next-export-routes), and [`examples/basic`](https://github.com/pxseu/next-export-routes/tree/senpai/examples/basic) is a tiny Next.js app that uses it through `workspace:*`.

```bash
# install deps for every workspace package
bun install

# tests, typecheck and biome
bun t
bun tc
bun run lint

# build the package, then the example, and look at examples/basic/out
bun run build
bun run example
```

To see what would get published, run `NPM_CONFIG_TOKEN=stub bun publish --dry-run` in `packages/next-export-routes`. That also typechecks, builds and tests the package.

### Publishing

Releases are published by GitHub Actions when a `v*` tag is pushed, see [publish.yml](https://github.com/pxseu/next-export-routes/blob/senpai/.github/workflows/publish.yml).

## License

MIT License, see [LICENSE](https://github.com/pxseu/next-export-routes/blob/senpai/LICENSE) for details.
