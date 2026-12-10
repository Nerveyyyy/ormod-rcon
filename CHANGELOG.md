# Changelog

## [0.2.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.1.0...v0.2.0) (2026-12-10)


### Features

* **api:** add an mcp server for signed-in clients ([e2275aa](https://github.com/Nerveyyyy/ormod-rcon/commit/e2275aa298df2b3c3c60886ebef47b0430628d5d))
* **api:** add the env schema, logger and request ids ([a3d2498](https://github.com/Nerveyyyy/ormod-rcon/commit/a3d2498a0364ee929f473e2a2f7977d98e2fd421))
* **api:** add the health and ready routes ([d9a02ed](https://github.com/Nerveyyyy/ormod-rcon/commit/d9a02ed90acb0116c3ffffe1f6c1de0cbe8c4203))
* **api:** boot the app and serve the web build ([b89d3f5](https://github.com/Nerveyyyy/ormod-rcon/commit/b89d3f54fa4856b8568a2e56e6350c9f4b6cf9e2))
* **api:** connect to postgres and redis ([1cdb73d](https://github.com/Nerveyyyy/ormod-rcon/commit/1cdb73d44b6ebed36dfdfc6a668d7e4668836aa5))
* **api:** proxy /api/auth and check the session and origin per request ([a6c5f6c](https://github.com/Nerveyyyy/ormod-rcon/commit/a6c5f6c5f17b432529c24823b501286f68d93d2e))
* **api:** rate limit requests through redis ([900df5c](https://github.com/Nerveyyyy/ormod-rcon/commit/900df5c0e4a697dc6197bbb7eee64a5e8c5cfdf3))
* **api:** register helmet, compression, etag, swagger and under-pressure ([78579a2](https://github.com/Nerveyyyy/ormod-rcon/commit/78579a255f87d68f31636a6ee879d8e7c3c81914))
* **api:** set up better-auth in the app ([b93c7a3](https://github.com/Nerveyyyy/ormod-rcon/commit/b93c7a387d22646f4e498c1e208319f9d942e69e))
* **auth:** add owner, admin and member roles ([b8f1204](https://github.com/Nerveyyyy/ormod-rcon/commit/b8f120486608dbd7e4711168407e20bc54a6535e))
* **auth:** add the ormod-reset-owner command ([713c2c2](https://github.com/Nerveyyyy/ormod-rcon/commit/713c2c2c87ef0c3e8af197bb40ebe16bf020e050))
* **auth:** set up better-auth with organizations, passkeys, two-factor and mcp ([a4c0e19](https://github.com/Nerveyyyy/ormod-rcon/commit/a4c0e19344eb4077138ad3fdb77e37f6a407bbd3))
* **database:** add a seed script for local dev ([0a7a0c2](https://github.com/Nerveyyyy/ormod-rcon/commit/0a7a0c2931e7cdf9f8c59aacf4043348383c6d05))
* **database:** add the drizzle client and auth schema ([bdc7409](https://github.com/Nerveyyyy/ormod-rcon/commit/bdc7409013f831b74b8cafc091dc4c0f5d7687ef))
* **database:** encrypt stored secrets with aes-256-gcm ([36a533d](https://github.com/Nerveyyyy/ormod-rcon/commit/36a533dcbc11584b5fd28dc5de4cfc240a9187e1))
* **redis:** add the shared ioredis client ([ea2f1db](https://github.com/Nerveyyyy/ormod-rcon/commit/ea2f1dbbc04a35b72ad4401920d64150b6870488))
* **web:** add email, passkey and two-factor settings ([cd97a78](https://github.com/Nerveyyyy/ormod-rcon/commit/cd97a788978bbf0c6a012654319dbaabc6268c1b))
* **web:** add session queries and route guards ([e011be6](https://github.com/Nerveyyyy/ormod-rcon/commit/e011be6f3e267bba84f00b90fe7d3a8f9bd5b3c4))
* **web:** add the api client, auth client and error messages ([8946529](https://github.com/Nerveyyyy/ormod-rcon/commit/89465295bab7f814512947f1529cb6efe4b725f7))
* **web:** add the auth layout and error pages ([5c4f3cb](https://github.com/Nerveyyyy/ormod-rcon/commit/5c4f3cb58e8fd2c09150f775a869420d5fc96ef2))
* **web:** add the oauth consent screen ([f722049](https://github.com/Nerveyyyy/ormod-rcon/commit/f722049a089fa18d69b58c8f0ad37dfc6cf0640f))
* **web:** add the routes and the router entry ([16315f9](https://github.com/Nerveyyyy/ormod-rcon/commit/16315f91239aa8b94dfc0544c8ccd30b9b059e4b))
* **web:** add the sign-in, two-factor and change password forms ([f3b8e52](https://github.com/Nerveyyyy/ormod-rcon/commit/f3b8e521c74d178c184c2dfe0cbf3882e36c76b7))
* **web:** add the ui primitives and the dashboard shell ([9c6a858](https://github.com/Nerveyyyy/ormod-rcon/commit/9c6a858d497e33dc5d398d556738e55c625cb119))
* **web:** set up vite, react, tailwind and paraglide ([7cd070a](https://github.com/Nerveyyyy/ormod-rcon/commit/7cd070afc096fae7189b40d6cd2034ec45ade19b))
