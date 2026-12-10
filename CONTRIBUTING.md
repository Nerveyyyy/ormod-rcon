# Contributing to ormod-rcon

Thanks for your interest in contributing. ormod-rcon is source-available under the [Elastic License 2.0](LICENSE) (ELv2): you can use, modify, fork and run it for your own community, including a paid one, but you can't offer it to others as a hosted or managed service. The RCON client in `packages/rcon` is MIT.

## Contribution license

By submitting a contribution, you license it under the license of the part of the project it changes, and you also grant the maintainer a perpetual, worldwide, non-exclusive, royalty-free, irrevocable license to use, modify, sublicense and relicense it, including in hosted services. You keep your copyright. Your DCO sign-off on each commit confirms you agree to these terms.

## Developer Certificate of Origin (DCO)

All commits to this repository must be signed off under the [Developer Certificate of Origin](https://developercertificate.org/). The sign-off is a line at the bottom of each commit message that looks like this:

```
Signed-off-by: Your Name <your.email@example.com>
```

Add it automatically by committing with the `-s` flag:

```bash
git commit -s -m "your message"
```

The sign-off asserts that you wrote the code (or have the right to submit it) and that you agree to license it under the project's license. Pull requests missing sign-offs will be blocked by the DCO check until every commit carries one.

Contributors retain copyright to their contributions. The DCO itself does not transfer copyright or grant relicensing rights. The contribution license above grants the maintainer those rights.

## How to contribute

### Reporting bugs

Open an [issue](https://github.com/Nerveyyyy/ormod-rcon/issues) using the **Bug report** template. Include steps to reproduce, expected vs actual behavior, environment details, and any relevant logs.

### Suggesting features

Open an [issue](https://github.com/Nerveyyyy/ormod-rcon/issues) using the **Feature request** template. Describe the problem you're solving and your proposed approach.

### Submitting code

1. Open an issue first to discuss the approach before writing code
2. Fork the repo and create a feature branch from `main`
3. Make your changes (sign every commit off with `-s`)
4. Open a pull request against `main`

### Commit messages

This repo follows [Conventional Commits](https://www.conventionalcommits.org/). Release tooling parses commit messages to decide version bumps and generate the changelog, so the format is required, not just a style preference.

Each message starts with a type, an optional scope, and a short imperative summary:

```
feat(web): add player kick confirmation dialog
fix(web): correct wipe backup path on Windows
chore(ci): pin the pnpm version
```

Common types: `feat` for a new feature (minor version bump), `fix` for a bug fix (patch bump), plus `chore`, `docs`, `refactor`, `test`, `ci`, `build`, and `perf`. For a breaking change, append `!` after the type (for example `feat!:`) or add a `BREAKING CHANGE:` footer to trigger a major bump.

## Development

### Prerequisites

- Node.js 26 or newer
- pnpm 12 (`corepack enable` picks the pinned version)
- Docker with Compose, for Postgres and Redis

### First-time setup

1. Install dependencies and copy the env file:

   ```
   pnpm install
   cp .env.example .env
   ```

2. Generate the secrets, the passwords and the connection URLs, and replace the matching lines in `.env`:

   ```
   docker run --rm alpine sh -c 'r() { head -c 32 /dev/urandom | base64 | tr /+ _- | tr -d =; }; p=$(r); q=$(r); echo BETTER_AUTH_SECRET=$(r); echo ORMOD_SECRET_KEY=$(r); echo POSTGRES_PASSWORD=$p; echo REDIS_PASSWORD=$q; echo DATABASE_URL=postgres://postgres:$p@postgres:5432/ormod; echo REDIS_URL=redis://:$q@redis:6379'
   ```

3. For `pnpm dev`, change the hostnames in `DATABASE_URL` and `REDIS_URL` in `.env` from `postgres` and `redis` to `localhost`:

   ```
   DATABASE_URL=postgres://postgres:<POSTGRES_PASSWORD>@localhost:5432/ormod
   REDIS_URL=redis://:<REDIS_PASSWORD>@localhost:6379
   ```

4. Start Postgres and Redis. `compose.dev.yaml` publishes their ports on `127.0.0.1`:

   ```
   docker compose -f compose.yaml -f compose.dev.yaml up -d postgres redis
   ```

5. Build the packages. The api applies the migrations when it starts:

   ```
   pnpm build
   ```

6. Start the api and the web app, then open http://localhost:5173:

   ```
   pnpm dev
   ```

The api creates no account on its own, so there is nothing to sign in with yet. Optional: `pnpm --filter @ormod/database db:seed` adds sample users. They have no password. Give one a one-time password, then sign in with it:

```
pnpm exec dotenvx run -- node packages/auth/dist/scripts/reset-owner.js <email>
```

This needs `pnpm build` first. The command makes that user an owner.

### Everyday commands

| Command                       | What it does                                           |
| ----------------------------- | ------------------------------------------------------ |
| `pnpm dev`                    | api (`tsx watch`, port 3000) and web (Vite, port 5173) |
| `pnpm build`                  | Build every package and app                            |
| `pnpm typecheck`              | Type-check every package and app                       |
| `pnpm test`                   | Unit tests (Vitest)                                    |
| `pnpm lint` / `pnpm lint:fix` | Biome check, with or without fixes                     |

### Things to know

- Keep `PUBLIC_URL=http://localhost:3000` in development, even though you browse http://localhost:5173. The Vite dev server proxies `/api` to the api and rewrites the `Origin` header to `http://localhost:3000`, and the api checks it against `PUBLIC_URL`. Setting it to the Vite address makes sign-in answer 403.
- `pnpm dev` and the tests load workspace packages from source through the `@ormod/source` export condition, so edits under `packages/` need no rebuild. `pnpm build` and the Docker image use the built `dist` folders.

### Tests

`pnpm test` runs the unit tests. Integration tests are skipped unless `RUN_DB_TESTS=1` is set. They start their own Postgres and Redis with Testcontainers, so they need Docker running but not the compose datastores:

```
RUN_DB_TESTS=1 pnpm vitest run apps/api/test/reset-owner.integration.test.ts
```

### Generated code

- `apps/web/src/routeTree.gen.ts` is committed. The Vite plugin rewrites it while `pnpm dev` or `pnpm build` runs. To regenerate it without Vite, run `pnpm --filter @ormod/web routes:generate`. CI fails if it is out of date.
- `apps/web/src/paraglide` is git-ignored. The Vite plugin compiles it from `apps/web/messages` on `pnpm dev` and `pnpm build`, and `pnpm typecheck` compiles it too.

## Questions?

Open a [discussion](https://github.com/Nerveyyyy/ormod-rcon/discussions) or reach out via the issue tracker.
