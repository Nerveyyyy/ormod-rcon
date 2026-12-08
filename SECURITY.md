# Security Policy

## Reporting a vulnerability

**Do not open a public issue.** Use GitHub's private vulnerability reporting:

1. Go to https://github.com/Nerveyyyy/ormod-rcon/security/advisories/new
2. Fill in what you found, how to reproduce it, and the potential impact

### What to expect

- Initial response within **72 hours**.
- We'll coordinate a fix with you privately before any public disclosure.
- Target window from first contact to a released fix is **90 days**. If a fix needs longer we'll say so and explain why.
- Once a fix is released, we'll publish a GitHub Security Advisory crediting you (unless you prefer to stay anonymous).

## Supported versions

Only the latest release gets security fixes. The project is pre-1.0.

## Scope

This policy covers vulnerabilities in ormod-rcon itself:

- API (`apps/api/`)
- Web dashboard (`apps/web/`)
- Shared packages under `packages/`
- The compose files, the `docker/` folder and the images the release workflow publishes to ghcr.io ([verifying a release](.github/verifying-releases.md))
- Authentication, sessions and roles

Vulnerabilities in third-party dependencies we ship are in scope. Report them here and we'll coordinate with upstream if needed.

**Out of scope:**

- Your own self-hosted deployment misconfigurations (weak secrets, missing TLS, etc.)
- The ORMOD: Directive game server itself. Report those to the game's developer.

## Best practices for self-hosters

- Generate the secrets as the [README](README.md#install) shows. Never commit your `.env` file.
- Keep the dashboard on `127.0.0.1` and reach it through HTTPS or an SSH tunnel. Do not expose it on plain HTTP.
- The game's RCON is plain WebSocket. Its login handshake can be cracked offline from a captured exchange, and anyone on the path sees every command and event, player IPs included. Keep the RCON port on the same host, a private network or a VPN, never open to the internet, and use a long random RCON password.
- Keep `BETTER_AUTH_SECRET` and `ORMOD_SECRET_KEY` unchanged. If the api cannot decrypt a 2FA secret, sign-in fails instead of falling back to the password alone, and the owner password reset command clears 2FA for that account. A new `ORMOD_SECRET_KEY` leaves stored RCON passwords unreadable, and those servers have to be deleted and added again.
- Back up the database together with `.env`, since the dump is useless without the secrets. See [Backups and upgrades](README.md#backups-and-upgrades).
- Keep the host patched. Update the images with `docker compose pull --ignore-buildable`, then `docker compose up -d --build`.
