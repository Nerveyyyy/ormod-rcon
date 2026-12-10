# ormod-rcon

Lightweight WebSocket RCON client for Ormod: Directive dedicated servers. Typed commands and events. Needs Node 24.16 or later.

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

rcon.on('player.join', (event) => {
  console.log(`${event.displayName} joined`)
})

rcon.on('player.chat', (event, timestamp) => {
  console.log(`[${timestamp}] ${event.displayName}: ${event.message}`)
})

await rcon.connect()

const { players } = await rcon.players.list()
await rcon.server.announce(`${players.length} players online`)
await rcon.players.kick('76561198000000000', 'AFK')
```

## Options

| Option               | Type      | Default      | Description                                                                                                                                                                                               |
| -------------------- | --------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `host`               | `string`  |              | Server address.                                                                                                                                                                                           |
| `port`               | `number`  |              | The server's RCON port.                                                                                                                                                                                   |
| `password`           | `string`  |              | The RCON password.                                                                                                                                                                                        |
| `secure`             | `boolean` | `false`      | Use `wss://`, for a TLS proxy in front of the server.                                                                                                                                                     |
| `reconnect`          | `boolean` | `true`       | Reconnect after a dropped connection.                                                                                                                                                                     |
| `timeoutMs`          | `number`  | `5_000`      | Timeout for each command, the connect handshake and the pong deadline.                                                                                                                                    |
| `pingIntervalMs`     | `number`  | `30_000`     | Time between keepalive pings.                                                                                                                                                                             |
| `minBackoffMs`       | `number`  | `1_000`      | First wait before a reconnect attempt. The wait doubles after each failure.                                                                                                                               |
| `maxBackoffMs`       | `number`  | `30_000`     | Cap for the reconnect wait. Each wait is a random time between half and all of the current backoff.                                                                                                       |
| `maxPendingCommands` | `number`  | `128`        | Cap on commands awaiting a reply on this connection. Past it, `send()` rejects with `SERVER_BUSY` without contacting the server. `Infinity` turns it off.                                                 |
| `maxMessageLength`   | `number`  | `65_536`     | Cap on the size of a command or raw message in bytes. Past it, `send()` rejects with `INVALID_ARGS` and `sendRaw()` throws `INVALID_ARGS` without contacting the server, which would drop the connection. |
| `maxInboundLength`   | `number`  | `16_777_216` | Cap on the length of a message from the server, in characters. A longer message is dropped with a `process.emitWarning`, the connection stays up and a command it answered times out.                     |

The game runs 2 commands per frame and queues up to 256, shared by every RCON connection, and answers `SERVER_BUSY` when the queue is full. With the default of 128, two connections to one server together stay within that queue.

## Lifecycle events

| Event                             | Arguments                 | When                                                                                                      |
| --------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `ready`                           | `{ serverName, version }` | After every successful auth, including each reconnect.                                                    |
| `disconnect`                      | `{ code, reconnecting }`  | The socket closed or was dropped. `code` is `AUTH_FAILED`, `CONNECT_FAILED`, `DISCONNECTED` or `TIMEOUT`. |
| `event`                           | `(event, timestamp, id)`  | Every game event, including names this package does not know.                                             |
| `player.join`, `server.save`, ... | `(event, timestamp, id)`  | One typed event per game event name. See the exported `Events` type.                                      |

The `id` is the same for one game event on every connection to that server, so you can use it to dedupe across connections.

The client never emits `error`. Failures show up as rejected promises and as `disconnect` events. Ignoring the promise from `connect()` is safe for that reason.

A listener that throws or returns a rejected promise does not stop the other listeners or the client. The client catches the error and reports it with `process.emitWarning`.

Game events named `error`, `ready`, `disconnect`, `event`, `newListener` or `removeListener` collide with the emitter's own events, so they only reach the `event` listener.

## Errors

Rejected promises carry an `RconError` with a `code`.

- From the server: `UNKNOWN_COMMAND`, `INVALID_ARGS`, `INTERNAL_ERROR`, `PLAYER_NOT_ONLINE`, `PLAYER_NOT_FOUND`, `SERVER_BUSY`.
- From the client: `NOT_CONNECTED`, `TIMEOUT`, `DISCONNECTED`, `AUTH_FAILED`, `CONNECT_FAILED`, and `SERVER_BUSY` when `maxPendingCommands` is reached, `INVALID_ARGS` when a command is over `maxMessageLength`, and `UNKNOWN_ERROR` when the server sends an error code this package does not know (the message then starts with that code).

A `CONNECT_FAILED` message includes the WebSocket's error text when the runtime provides one. Node's WebSocket refuses the fetch spec's bad ports (6000, 6665 to 6669 and others) and gives no text, so such a port fails like any unreachable host and retries.

`connect()` returns a promise that settles on the next `ready` or when the attempt fails. A failed attempt rejects with `AUTH_FAILED` (the server closes the socket on a wrong password) or `CONNECT_FAILED`. Calling it while a connection is in progress, including while the client waits to reconnect, joins that attempt.

With `reconnect` on, the client retries after a dropped connection with a backoff from `minBackoffMs` to `maxBackoffMs`, with jitter. If the first attempt fails for a reason other than auth, it keeps retrying in the background and emits `ready` when it gets through. An `AUTH_FAILED` stops all retries. `disconnect()` closes the socket, rejects pending commands with `DISCONNECTED` and stops reconnecting until you call `connect()` again.

## Commands

Helpers are grouped by area:

| Group            | Helpers                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `rcon.server`    | `info`, `settings`, `setSetting`, `announce`, `setTime`, `setWeather`, `respawnLoot`, `shutdown`, `watchFrames` |
| `rcon.players`   | `list`, `get`, `inventory`, `party`, `combatLog`, `message`, `kick`, `teleport`                                 |
| `rcon.bans`      | `list`, `add`, `remove`                                                                                         |
| `rcon.whitelist` | `list`, `add`, `remove`                                                                                         |
| `rcon.admins`    | `list`, `set`, `remove`                                                                                         |

```ts
rcon.server.info()
rcon.server.setSetting('MaxPlayers', 16)
rcon.players.teleport(steamId, { x: 0, y: 0, z: 0 })
rcon.bans.add(steamId, 'cheating')
```

For a command the package does not have a helper for, use `send<T>(cmd, data)`. It resolves with the `data` the server returns, typed as `T` (default `unknown`):

```ts
const result = await rcon.send<{ ok: boolean }>('somecommand', { steamId })
```

## Raw messages

Every parsed server message (`hello`, `auth_ok`, `pong`, `result`, `event`) is emitted on `message` before the client handles it. Game events named `message` only reach the `event` listener.

```ts
rcon.on('message', (message) => {
  console.log(message.type)
})

// a command the package has no helper for
await rcon.send('somecmd', { steamId })

// a message type the package does not know
rcon.sendRaw({ type: 'something', value: 1 })
```

`send` is for commands with a reply, `sendRaw` is for anything else. `sendRaw` throws `NOT_CONNECTED` before the client is ready.

## Extending the types

When the game adds an event before this package does, add it with declaration merging:

```ts
declare module 'ormod-rcon' {
  interface Events {
    'player.revive': { name: 'player.revive'; steamId: string }
  }
}
```

## Several servers

Create one `Rcon` per server. Clients share no state.

## Notes

- Steam IDs are 17-digit strings. They do not fit in a JavaScript number.
- `server.frames` events carry a `frames` array. Each entry is one frame time in microseconds.
- `server.setTime` takes 0 to 2400.
- `server.watchFrames(true)` is per connection and resets on reconnect. Call it again in your `ready` handler:

```ts
rcon.on('ready', () => rcon.server.watchFrames(true))
```

- The server accepts 8 RCON connections. Past that it closes new sockets before the handshake, so the client sees `CONNECT_FAILED` and retries.
- The server drops the connection when a message from the client is over 64 KiB. `maxMessageLength` stops such a message before it is sent.
- Messages the client does not recognise are ignored. Unknown event names and extra fields reach your `event` listener.
- Commands without a result, such as `kick`, resolve with `{}`.
- Events need a game build that sends an event `id`. The client drops events without one.
- Fields the server has no value for arrive as `''`, `-1` or `0`, not as missing keys.

## License

MIT, see [`LICENSE`](./LICENSE). This client library is intentionally MIT so anyone can build bots and tooling on it. It is licensed separately from the ORMOD RCON dashboard, which is source-available under the Elastic License 2.0.
