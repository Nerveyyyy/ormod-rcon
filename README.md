<p align="center">
  <h1 align="center">ORMOD RCON Dashboard</h1>
  <p align="center">
    Self-hosted server management dashboard for <strong>ORMOD: Directive</strong> dedicated servers.
    <br />
    <a href="https://github.com/Nerveyyyy/ormod-rcon/wiki"><strong>Read the Wiki</strong></a>
    &nbsp;&middot;&nbsp;
    <a href="https://github.com/Nerveyyyy/ormod-rcon/issues">Report Bug</a>
    &nbsp;&middot;&nbsp;
    <a href="https://discord.gg/ormoddirective">Discord</a>
  </p>
</p>

<p align="center">
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-Elastic%202.0-green" alt="License" />
  </a>
</p>

---

## Install with Docker

### Requirements

- git
- Docker with Compose v2
- Disk for the images: app 372 MB, Postgres 446 MB, Redis 174 MB
- Memory at idle: api about 150 MiB, Postgres about 32 MiB, Redis about 6 MiB

Run every `docker compose` command below from the repo root.

### Install

```sh
git clone https://github.com/Nerveyyyy/ormod-rcon.git
cd ormod-rcon
cp .env.example .env
```

On cmd, use `copy .env.example .env`. Bash and PowerShell both run `cp`.

Generate the secrets, the two passwords and the two connection URLs. This works in bash and PowerShell, not cmd:

```sh
docker run --rm alpine sh -c 'r() { head -c 32 /dev/urandom | base64 | tr /+ _- | tr -d =; }; p=$(r); q=$(r); echo BETTER_AUTH_SECRET=$(r); echo ORMOD_SECRET_KEY=$(r); echo POSTGRES_PASSWORD=$p; echo REDIS_PASSWORD=$q; echo DATABASE_URL=postgres://postgres:$p@postgres:5432/ormod; echo REDIS_URL=redis://:$q@redis:6379'
```

It prints six complete lines. Replace the matching lines in `.env` with them. If you pick your own passwords, use letters, digits, `-` and `_` only, because they go into the connection URLs, and write the same password into `DATABASE_URL` or `REDIS_URL`. Compose refuses to start without these keys. Keep them:

- `BETTER_AUTH_SECRET` signs sessions and encrypts 2FA secrets. Changing it signs everyone out and locks users with 2FA out of password sign-in. The owner reset command below clears 2FA for an owner.
- `ORMOD_SECRET_KEY` encrypts stored RCON passwords. It must be 32 random bytes in base64, as the command makes. Changing it leaves those passwords unreadable, so you would delete and add the servers again.
- `POSTGRES_PASSWORD` only takes effect when the database volume is first created. Editing it in `.env` later breaks the connection, and so does a `DATABASE_URL` that no longer matches it.
- `REDIS_PASSWORD` protects Redis, which holds a session cache and rate limit counters. To change it, edit the password in `REDIS_URL` too.

Leave `PUBLIC_URL` as `http://localhost:3000` to use the dashboard on the same machine. For any other address, see [Remote access](#remote-access).

Start the stack:

```sh
docker compose up -d
```

Compose pulls the published, signed images, then starts Postgres and Redis and the dashboard on `127.0.0.1:3000`. `compose.yaml` pins the dashboard version. To check its signature before you start, see [Verifying a release](.github/verifying-releases.md). The dashboard applies its database migrations on boot. It is ready when `docker compose ps` shows `api` as `healthy`. If `api` keeps restarting, `docker compose logs api` shows why.

The api writes JSON logs to stdout, and Docker rotates them. Read them with `docker compose logs api`.

### First sign-in

First-account setup is not in place yet, so a fresh install has no way to sign in. A setup flow for the first account is planned. The API docs are at `/api/docs` once you are signed in.

To reset the owner's password, run this on the host:

```sh
docker compose run --rm api ormod-reset-owner
```

It prints a one-time password, forces a password change at the next sign-in, clears 2FA and passkeys for that owner and signs them out everywhere. No email is sent. With several owners it lists their emails and exits with an error. It also exits with an error when no member exists. Pass an email to reset that member instead. A member who is not an owner becomes one:

```sh
docker compose run --rm api ormod-reset-owner owner@example.com
```

To start over with an empty database instead, run `docker compose down -v`.

### Remote access

`PUBLIC_URL` must match the address in the browser bar exactly, port included. With `PUBLIC_URL=http://localhost:3000`, opening `http://127.0.0.1:3000` does not sign you in.

Sign-in cookies are marked Secure, so browsers only accept them over HTTPS, or over plain HTTP on `localhost`. The dashboard listens on `127.0.0.1` only. To reach it from another machine, use an SSH tunnel or a reverse proxy.

SSH tunnel, no domain needed. Run this on your own machine, then open `http://localhost:3000`. Leave `PUBLIC_URL` as it is.

```sh
ssh -L 3000:127.0.0.1:3000 you@your-server
```

### HTTPS

The api speaks plain HTTP and has no TLS settings. Certificates expire and need renewing, and Secure cookies and passkeys only work with a certificate the browser trusts, so leave HTTPS to something that handles both. Pick one:

- Cloudflare Tunnel, or Cloudflare's proxied DNS in front of Caddy or nginx. Cloudflare issues and renews the certificate visitors see. See [Behind Cloudflare](#behind-cloudflare).
- Caddy, which gets and renews Let's Encrypt certificates on its own. See [Behind a reverse proxy](#behind-a-reverse-proxy).
- nginx with Let's Encrypt certificates from certbot, which renews them on a timer. Same section.

### Behind a reverse proxy

Run the proxy on the same machine, point it at `http://127.0.0.1:3000` and set this in `.env`:

```sh
PUBLIC_URL=https://dash.example.com
TRUSTED_PROXIES=172.31.250.1
```

Then run `docker compose up -d`. `PUBLIC_URL` must be the `https://` address people open. `compose.yaml` pins the compose network to `172.31.250.0/24` with gateway `172.31.250.1`. A proxy on the host reaches the api through that gateway, so the api trusts that one address to see the real client address.

Caddy, with automatic certificates. Keep the upstream keepalive below the api's 65 second timeout so Caddy never reuses a connection the api already closed:

```caddyfile
dash.example.com {
  reverse_proxy 127.0.0.1:3000 {
    transport http {
      keepalive 5s
    }
    header_up X-Forwarded-For {remote_host}
  }
}
```

nginx, with certificates from `certbot certonly`:

```nginx
server {
  listen 443 ssl;
  server_name dash.example.com;
  ssl_certificate     /etc/letsencrypt/live/dash.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/dash.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
  }
}
```

`TRUSTED_PROXIES` lists the proxies whose `X-Forwarded-For` header the api believes. Leave it unset when there is no proxy: the default, `127.0.0.0/8,::1/128`, trusts loopback only. A value you set replaces the default. If it is wrong behind a proxy, every user shares one rate limit bucket, and sign-in allows 3 tries per 10 seconds per address. The api logs a warning when a private address it does not trust sends `X-Forwarded-For`. That warning means `TRUSTED_PROXIES` is wrong.

Your proxy must overwrite `X-Forwarded-For` with the address it sees, never append to what the client sent. The api believes the header from a trusted proxy, so an appended value lets any visitor pick their own address. The Caddy and nginx snippets above overwrite it. When the proxy is not behind Cloudflare and you set `CLIENT_IP_HEADER`, overwrite that header too (`proxy_set_header CF-Connecting-IP $remote_addr;` in nginx).

### Behind Cloudflare

Cloudflare sends the visitor's address in a `CF-Connecting-IP` header. Set this in `.env` so rate limits, logs and sessions use it:

```sh
CLIENT_IP_HEADER=cf-connecting-ip
```

The api reads that header only on connections from an address in `TRUSTED_PROXIES` and ignores it from anyone else. So `TRUSTED_PROXIES` lists whatever connects to the api, which here is `cloudflared` or the proxy on this machine.

Cloudflare Tunnel needs no open ports. Run `cloudflared` on the same machine with the service `http://127.0.0.1:3000` and set `PUBLIC_URL` to the tunnel's hostname. `cloudflared` reaches the api through Docker's gateway like a local proxy, so set `TRUSTED_PROXIES=172.31.250.1`.

Cloudflare's proxied DNS in front of Caddy or nginx: set up the proxy as above with `TRUSTED_PROXIES=172.31.250.1`. Both pass `CF-Connecting-IP` through unchanged, and the proxy must still overwrite `X-Forwarded-For`. In your firewall, let only [Cloudflare's addresses](https://www.cloudflare.com/ips/) reach ports 80 and 443. Anyone who reaches the proxy directly can write their own `CF-Connecting-IP`, and the api would believe it.

### Ports and your own datastores

To publish a different host port, keep `PORT` at 3000 and create `compose.override.yaml` next to `compose.yaml`. Compose reads it automatically and git ignores it:

```yaml
services:
  api:
    ports: !override
      - "127.0.0.1:8080:3000"
```

Then update `PUBLIC_URL` to match.

To use an external Postgres or Redis, set `DATABASE_URL` and `REDIS_URL` for `api`, under `environment:` in `compose.override.yaml`. The bundled `postgres` and `redis` containers still start, because `api` depends on them.

Postgres and Redis do not publish host ports. `compose.dev.yaml` does that for development.

### Backups and upgrades

Back up the database:

```sh
docker compose exec postgres pg_dump -U postgres -Fc -f /tmp/ormod.dump ormod
docker compose cp postgres:/tmp/ormod.dump ./ormod.dump
```

Keep `.env` with the dump. The dump is useless without `ORMOD_SECRET_KEY` and `BETTER_AUTH_SECRET`.

Restore:

```sh
docker compose stop api
docker compose cp ./ormod.dump postgres:/tmp/ormod.dump
docker compose exec postgres pg_restore -U postgres -d ormod --clean --if-exists /tmp/ormod.dump
docker compose start api
```

In Git Bash on Windows, `/tmp` paths get rewritten. Run these in PowerShell, or set `MSYS_NO_PATHCONV=1`.

Watch [GitHub Releases](https://github.com/Nerveyyyy/ormod-rcon/releases) for new versions. To upgrade, take a dump, then run:

```sh
git pull
docker compose pull
docker compose up -d
```

`git pull` moves the pinned dashboard version in `compose.yaml`. `docker compose pull` also fetches Postgres and Redis patch updates. The api applies new migrations when it starts. A Postgres major version change (the `postgres` image tag in `compose.yaml`) needs a dump and a restore into a fresh volume.

### Rollback

A newer version may have added tables, so restore into an empty database. Take the dump before you upgrade, then run:

```sh
git checkout vX.Y.Z
docker compose pull
docker compose stop api
docker compose cp ./ormod.dump postgres:/tmp/ormod.dump
docker compose exec postgres dropdb -U postgres ormod
docker compose exec postgres createdb -U postgres ormod
docker compose exec postgres pg_restore -U postgres -d ormod /tmp/ormod.dump
docker compose up -d
```

Replace `vX.Y.Z` with the version you ran before. Run `git checkout main` to return to upgrades.

### Stop and reset

```sh
docker compose down             # stop, data is kept
docker compose up -d             # start again, after git pull or editing .env
docker compose down -v          # stop and delete all data
```

## Connect an MCP client (experimental)

`MCP_ENABLED=true` serves an MCP server at `PUBLIC_URL/mcp`. A client you connect acts on the dashboard API as the user who signs in and allows it, with that user's role. Set it in `.env` and run `docker compose up -d` again. Off by default. `PUBLIC_URL` must start with `https://`, unless it is `http://localhost`.

Any MCP client that supports HTTP transport and OAuth can connect. Add `https://dash.example.com/mcp` as the server URL in your client. Your browser opens the dashboard, you sign in, then allow access. Every API operation is a tool. Signing out of that browser session, or changing your password, disconnects the client until you connect it again.

A client that connects from the internet needs a public HTTPS address for the dashboard (see [Remote access](#remote-access)). A client that runs on your machine can use `localhost` or an SSH tunnel.

## Community

- **Discord:** [discord.gg/ormoddirective](https://discord.gg/ormoddirective), for help and questions
- **Issues:** [GitHub Issues](https://github.com/Nerveyyyy/ormod-rcon/issues)
- **Wiki:** [Full Documentation](https://github.com/Nerveyyyy/ormod-rcon/wiki)

## License

ORMOD RCON is source-available under the [Elastic License 2.0](LICENSE) (ELv2). You can use, modify, fork and run it for your own community, including a paid one. Nobody except the owner may offer it to others as a hosted or managed service, paid or free. For that, see [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).

The RCON client library in [`packages/rcon`](packages/rcon) is MIT.

Contributions are accepted under the [Developer Certificate of Origin](https://developercertificate.org/); see [CONTRIBUTING.md](CONTRIBUTING.md).
