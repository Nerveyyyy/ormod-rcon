# Contributing to ormod-rcon

Thanks for your interest in contributing. ormod-rcon is source-available under the [Elastic License 2.0](LICENSE) (ELv2): you can use, modify, fork and run it for your own community, including a paid one, but you can't offer it to others as a hosted or managed service. The RCON client in `packages/rcon` is MIT.

## Contribution license

By submitting a contribution, you license it under the license of the part of the project it changes. You also grant the copyright holder named in [LICENSE](LICENSE) and their successors and assigns a perpetual, worldwide, non-exclusive, royalty-free, irrevocable, transferable license to use, modify, distribute, sublicense and relicense it, including in hosted services. You keep your copyright. Your DCO sign-off on each commit records your agreement.

## Sign your commits

Every commit needs a `Signed-off-by` line under the [Developer Certificate of Origin](https://developercertificate.org/). The `-s` flag adds it. The DCO check blocks pull requests that lack it. The DCO grants no copyright or relicensing rights, the contribution license above does.

```bash
git commit -s -m "your message"
```

## How to contribute

- Report bugs and suggest features through the [issue templates](https://github.com/Nerveyyyy/ormod-rcon/issues).
- Open an issue before you write a large change.
- Fork the repo and open a pull request against `main`.
- Title the pull request as a [Conventional Commit](https://www.conventionalcommits.org/), for example `fix(web): correct wipe backup path`. PRs are squash-merged and release-please reads the title: `feat` bumps minor, `fix` bumps patch, `!` marks a breaking change.

## Development

Prerequisites:

- Node.js 26 or newer
- pnpm 12 (`npm i -g corepack && corepack enable`)
- Docker with Compose

Setup:

1. Install dependencies and copy the env file:

   ```
   pnpm install
   cp .env.example .env
   ```

2. Generate the secrets, passwords and connection URLs, and replace the matching lines in `.env`:

   ```
   docker run --rm alpine sh -c 'r() { head -c 32 /dev/urandom | base64 | tr /+ _- | tr -d =; }; p=$(r); q=$(r); echo BETTER_AUTH_SECRET=$(r); echo ORMOD_SECRET_KEY=$(r); echo POSTGRES_PASSWORD=$p; echo REDIS_PASSWORD=$q; echo DATABASE_URL=postgres://postgres:$p@postgres:5432/ormod; echo REDIS_URL=redis://:$q@redis:6379'
   ```

3. For `pnpm dev`, change the hostnames in `DATABASE_URL` and `REDIS_URL` from `postgres` and `redis` to `localhost`.

4. Start Postgres and Redis:

   ```
   docker compose -f compose.yaml -f compose.dev.yaml up -d postgres redis
   ```

5. Build, then start the api and web app at http://localhost:5173:

   ```
   pnpm build
   pnpm dev
   ```

To sign in, run `pnpm --filter @ormod/database db:seed` to add sample users without passwords.
Then give one a one-time password and make it an owner: `node --env-file=.env packages/auth/dist/scripts/reset-owner.js <email>`.

| Command                       | What it does                        |
| ----------------------------- | ----------------------------------- |
| `pnpm dev`                    | api (port 3000) and web (port 5173) |
| `pnpm build`                  | Build every package and app         |
| `pnpm test`                   | Unit tests                          |
| `pnpm test:integration`       | Integration tests (needs Docker)    |
| `pnpm lint` / `pnpm lint:fix` | Biome check, with or without fixes  |
| `pnpm verify`                 | Everything CI runs                  |

Gotchas:

- Keep `PUBLIC_URL=http://localhost:3000` in development, even though you browse http://localhost:5173. The api checks the `Origin` header the Vite proxy sends against it, and any other value makes sign-in answer 403.
- `apps/web/src/routeTree.gen.ts` is committed and CI fails if it is stale. Regenerate it with `pnpm --filter @ormod/web routes:generate`.

## Questions?

Ask on [Discord](https://discord.gg/ormoddirective).
