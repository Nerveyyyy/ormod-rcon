# ormod-rcon

Typed WebSocket RCON client for Ormod: Directive dedicated servers. Needs Node 24.16 or later.

## Install

```sh
npm install ormod-rcon
```

## Quick start

```ts
import { Rcon } from 'ormod-rcon'

const rcon = new Rcon({
  host: '127.0.0.1',
  port: 28016,
  password: 'your-password',
})

rcon.on('ready', ({ serverName }) => {
  console.log(`connected to ${serverName}`)
})

await rcon.connect()

const { players } = await rcon.players.list()
await rcon.server.announce(`${players.length} players online`)
await rcon.players.kick('76561198000000000', 'AFK')
```

## Options

| Option                         | Default           | Description                                    |
| ------------------------------ | ----------------- | ---------------------------------------------- |
| `host`, `port`, `password`     | required          | Server address, RCON port and password.        |
| `secure`                       | `false`           | Use `wss://`, for a TLS proxy.                 |
| `reconnect`                    | `true`            | Reconnect after a dropped connection.          |
| `timeoutMs`                    | `5_000`           | Timeout for a command and a pong.              |
| `handshakeTimeoutMs`           | `5_000`           | Timeout for connect and auth.                  |
| `pingIntervalMs`               | `30_000`          | Time between keepalive pings.                  |
| `minBackoffMs`, `maxBackoffMs` | `1_000`, `30_000` | Reconnect wait range, doubles per failure.     |
| `maxPendingCommands`           | `128`             | Commands awaiting a reply, then `SERVER_BUSY`. |
| `maxMessageLength`             | `65_536`          | Largest command or raw message, in bytes.      |
| `maxInboundLength`             | `16_777_216`      | Largest server message, in characters.         |

The game queues up to 256 commands, shared by every RCON connection, so keep `maxPendingCommands` low if you open several.

## Events

- `ready`: `{ serverName, version }`, after every successful auth, including reconnects.
- `disconnect`: `{ code, reconnecting }`, when the socket closes.
- `event`: `(event, timestamp, id)` for every game event.
- `message`: every parsed server message, before the client handles it.
- `player.join`, `server.save` and the rest: one typed event per game event name, same arguments as `event`.

## Commands

| Group            | Helpers                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `rcon.server`    | `info`, `settings`, `setSetting`, `announce`, `setTime`, `setWeather`, `respawnLoot`, `shutdown`, `watchFrames` |
| `rcon.players`   | `list`, `get`, `inventory`, `party`, `combatLog`, `message`, `kick`, `teleport`                                 |
| `rcon.bans`      | `list`, `add`, `remove`                                                                                         |
| `rcon.whitelist` | `list`, `add`, `remove`                                                                                         |
| `rcon.mutes`     | `list`, `add`, `remove`                                                                                         |
| `rcon.admins`    | `list`, `set`, `remove`                                                                                         |
| `rcon.bases`     | `list`                                                                                                          |

For a command without a helper, use `send<T>(cmd, data)`. It resolves with the reply data, typed as `T`:

```ts
const result = await rcon.send<{ ok: boolean }>('somecommand', { steamId })
```

`sendRaw(message)` sends any message and expects no reply.

## Errors

Commands reject with an `RconError` that has a `code`.

- From the server: `UNKNOWN_COMMAND`, `INVALID_ARGS`, `INTERNAL_ERROR`, `PLAYER_NOT_ONLINE`, `PLAYER_NOT_FOUND`, `SERVER_BUSY`.
- From the client: `NOT_CONNECTED`, `TIMEOUT`, `DISCONNECTED`, `AUTH_FAILED`, `CONNECT_FAILED`, `UNKNOWN_ERROR`.

## Reconnect

The client reconnects with backoff after a dropped connection. An `AUTH_FAILED` stops all retries. `disconnect()` closes the socket, rejects pending commands and stops reconnecting until you call `connect()` again.

## Good to know

- Steam IDs are strings. They do not fit in a JavaScript number.
- `watchFrames` resets on reconnect, so call it in your `ready` handler.
- The server allows 8 RCON connections.
- A listener that throws does not break the client. It reports a warning instead.
- Missing values arrive as `''`, `-1` or `0`, not as missing keys.

## License

MIT, see [`LICENSE`](./LICENSE). This client library is intentionally MIT so anyone can build bots and tooling on it. It is licensed separately from the ORMOD RCON dashboard, which is source-available under the Elastic License 2.0.
