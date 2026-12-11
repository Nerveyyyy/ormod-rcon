# Changelog

## [0.3.0](https://github.com/Nerveyyyy/ormod-rcon/compare/ormod-rcon-v0.2.0...ormod-rcon-v0.3.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* **rcon:** requires Node 24.16+, error codes are plain strings, and unknown codes map to UNKNOWN_ERROR.

### Features

* **rcon:** add handshakeTimeoutMs so a longer command timeout can't outlast the server's auth window ([a4cfe3c](https://github.com/Nerveyyyy/ormod-rcon/commit/a4cfe3c6505f244c1e5274a329f283c9b42cd724))
* **rcon:** limit message sizes and tolerate unknown game responses ([c38fae5](https://github.com/Nerveyyyy/ormod-rcon/commit/c38fae5c947230d237816cae8da0a94ce5844863))


### Bug Fixes

* **rcon:** add the player.leave reason and narrow admin permission and weather types ([ce92900](https://github.com/Nerveyyyy/ormod-rcon/commit/ce9290003ede528094f150d3228aeec5e70b7ecf))

## [0.2.0](https://github.com/Nerveyyyy/ormod-rcon/compare/ormod-rcon-v0.1.0...ormod-rcon-v0.2.0) (2026-12-09)


### Features

* **rcon:** add the message protocol and command types ([ec409be](https://github.com/Nerveyyyy/ormod-rcon/commit/ec409be60fef3747008b8d10d2dc33446e8189d4))
* **rcon:** add the websocket client ([89efe3a](https://github.com/Nerveyyyy/ormod-rcon/commit/89efe3a041d4f0414c63c2d639554c5d3d5376ca))
