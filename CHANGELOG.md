# Changelog

## [0.2.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.1.0...v0.2.0) (2026-12-11)


### Features

* add the first-boot setup wizard ([b47be29](https://github.com/Nerveyyyy/ormod-rcon/commit/b47be29547b93821ced004b1e947627bd3d78bf4))
* **api:** add an mcp server for signed-in clients ([e2275aa](https://github.com/Nerveyyyy/ormod-rcon/commit/e2275aa298df2b3c3c60886ebef47b0430628d5d))
* **api:** add steam and ip lookup env vars ([1c29450](https://github.com/Nerveyyyy/ormod-rcon/commit/1c29450e4ef3b34ea98ae8ae675dbe405944b6ea))
* **api:** add the env schema, logger and request ids ([a3d2498](https://github.com/Nerveyyyy/ormod-rcon/commit/a3d2498a0364ee929f473e2a2f7977d98e2fd421))
* **api:** add the health and ready routes ([d9a02ed](https://github.com/Nerveyyyy/ormod-rcon/commit/d9a02ed90acb0116c3ffffe1f6c1de0cbe8c4203))
* **api:** add the servers routes and cursor list helpers ([4b81acf](https://github.com/Nerveyyyy/ormod-rcon/commit/4b81acfa070587a35616084630f44f19a4fde2b0))
* **api:** boot the app and serve the web build ([b89d3f5](https://github.com/Nerveyyyy/ormod-rcon/commit/b89d3f54fa4856b8568a2e56e6350c9f4b6cf9e2))
* **api:** connect to game servers over rcon ([fbceb23](https://github.com/Nerveyyyy/ormod-rcon/commit/fbceb238bfa21990a39c21bc667a4df69b5ac790))
* **api:** connect to postgres and redis ([1cdb73d](https://github.com/Nerveyyyy/ormod-rcon/commit/1cdb73d44b6ebed36dfdfc6a668d7e4668836aa5))
* **api:** ingest game events into postgres and a live bus ([523a624](https://github.com/Nerveyyyy/ormod-rcon/commit/523a624209f6e1763aec64c9145110b72555a7e8))
* **api:** proxy /api/auth and check the session and origin per request ([a6c5f6c](https://github.com/Nerveyyyy/ormod-rcon/commit/a6c5f6c5f17b432529c24823b501286f68d93d2e))
* **api:** rate limit requests through redis ([900df5c](https://github.com/Nerveyyyy/ormod-rcon/commit/900df5c0e4a697dc6197bbb7eee64a5e8c5cfdf3))
* **api:** register helmet, compression, etag, swagger and under-pressure ([78579a2](https://github.com/Nerveyyyy/ormod-rcon/commit/78579a255f87d68f31636a6ee879d8e7c3c81914))
* **api:** set up better-auth in the app ([b93c7a3](https://github.com/Nerveyyyy/ormod-rcon/commit/b93c7a387d22646f4e498c1e208319f9d942e69e))
* **auth:** add owner, admin and member roles ([b8f1204](https://github.com/Nerveyyyy/ormod-rcon/commit/b8f120486608dbd7e4711168407e20bc54a6535e))
* **auth:** add server permissions and a database-free permissions export ([6ff2538](https://github.com/Nerveyyyy/ormod-rcon/commit/6ff2538bfa121137bad60b50d8ba0acdaa0094b1))
* **auth:** add the ormod-reset-owner command ([713c2c2](https://github.com/Nerveyyyy/ormod-rcon/commit/713c2c2c87ef0c3e8af197bb40ebe16bf020e050))
* **auth:** add turnstile to email sign-in ([b6a5768](https://github.com/Nerveyyyy/ormod-rcon/commit/b6a5768ff102ecc4943c74526e7ef9b5e4389903))
* **auth:** set up better-auth with organizations, passkeys, two-factor and mcp ([a4c0e19](https://github.com/Nerveyyyy/ormod-rcon/commit/a4c0e19344eb4077138ad3fdb77e37f6a407bbd3))
* **database:** add a seed script for local dev ([0a7a0c2](https://github.com/Nerveyyyy/ormod-rcon/commit/0a7a0c2931e7cdf9f8c59aacf4043348383c6d05))
* **database:** add the drizzle client and auth schema ([bdc7409](https://github.com/Nerveyyyy/ormod-rcon/commit/bdc7409013f831b74b8cafc091dc4c0f5d7687ef))
* **database:** add the rcon schema ([228559f](https://github.com/Nerveyyyy/ormod-rcon/commit/228559f5f1802b960e2a54e28f57f99945aae832))
* **database:** add the server table ([8bb3b36](https://github.com/Nerveyyyy/ormod-rcon/commit/8bb3b36818132b106414414d7fe81cca2b0125e7))
* **database:** encrypt stored secrets with aes-256-gcm ([36a533d](https://github.com/Nerveyyyy/ormod-rcon/commit/36a533dcbc11584b5fd28dc5de4cfc240a9187e1))
* **redis:** add the shared ioredis client ([ea2f1db](https://github.com/Nerveyyyy/ormod-rcon/commit/ea2f1dbbc04a35b72ad4401920d64150b6870488))
* set dev and docker ports from PUBLIC_URL and PORT ([a3becf4](https://github.com/Nerveyyyy/ormod-rcon/commit/a3becf44351205af7fd3db003c88bd8b1ef6857d))
* **web:** add email, passkey and two-factor settings ([cd97a78](https://github.com/Nerveyyyy/ormod-rcon/commit/cd97a788978bbf0c6a012654319dbaabc6268c1b))
* **web:** add password change to account and harden redirects ([42b17fb](https://github.com/Nerveyyyy/ormod-rcon/commit/42b17fb995b5829539519e8259f4231a9ff0c317))
* **web:** add session queries and route guards ([e011be6](https://github.com/Nerveyyyy/ormod-rcon/commit/e011be6f3e267bba84f00b90fe7d3a8f9bd5b3c4))
* **web:** add the api client, auth client and error messages ([8946529](https://github.com/Nerveyyyy/ormod-rcon/commit/89465295bab7f814512947f1529cb6efe4b725f7))
* **web:** add the auth layout and error pages ([5c4f3cb](https://github.com/Nerveyyyy/ormod-rcon/commit/5c4f3cb58e8fd2c09150f775a869420d5fc96ef2))
* **web:** add the oauth consent screen ([f722049](https://github.com/Nerveyyyy/ormod-rcon/commit/f722049a089fa18d69b58c8f0ad37dfc6cf0640f))
* **web:** add the routes and the router entry ([16315f9](https://github.com/Nerveyyyy/ormod-rcon/commit/16315f91239aa8b94dfc0544c8ccd30b9b059e4b))
* **web:** add the servers pages and the data table ([e038530](https://github.com/Nerveyyyy/ormod-rcon/commit/e03853098ac554d2d75bb0971f49ed558ea35463))
* **web:** add the sign-in, two-factor and change password forms ([f3b8e52](https://github.com/Nerveyyyy/ormod-rcon/commit/f3b8e521c74d178c184c2dfe0cbf3882e36c76b7))
* **web:** add the ui primitives and the dashboard shell ([9c6a858](https://github.com/Nerveyyyy/ormod-rcon/commit/9c6a858d497e33dc5d398d556738e55c625cb119))
* **web:** collapse the sidebar into a drawer on phones ([acd64a4](https://github.com/Nerveyyyy/ormod-rcon/commit/acd64a4ed8fb6c1420f9a627c1a3cf78a6dbdf9f))
* **web:** drop the dashboard preview from the auth screens ([699fe9e](https://github.com/Nerveyyyy/ormod-rcon/commit/699fe9e9f813f5477534f9c0dad43c99a4e94eba))
* **web:** set up vite, react, tailwind and paraglide ([7cd070a](https://github.com/Nerveyyyy/ormod-rcon/commit/7cd070afc096fae7189b40d6cd2034ec45ade19b))


### Bug Fixes

* **api:** close setup when another replica finished it ([40c506b](https://github.com/Nerveyyyy/ormod-rcon/commit/40c506b13a9d8231bd1686ac4d03a5d61532351f))
* **api:** listen on loopback unless HOST says otherwise ([e292f32](https://github.com/Nerveyyyy/ormod-rcon/commit/e292f3216ed53c6eb663e156f2d6c574d6c69ab9))
* **api:** pretty logs in development and one line per client error ([1e5e64f](https://github.com/Nerveyyyy/ormod-rcon/commit/1e5e64ff54e8f976c62978eef01a48e762d84b9d))
* **api:** reject NUL in setup names ([36860fe](https://github.com/Nerveyyyy/ormod-rcon/commit/36860feded09fcab861d9196063acd7a194203be))
* **auth:** keep users with other memberships and scope mcp tokens ([f892eed](https://github.com/Nerveyyyy/ormod-rcon/commit/f892eedafe04d1519b2643e15d3e88cd687bb84d))
* **auth:** make reset-owner all-or-nothing ([a143b6e](https://github.com/Nerveyyyy/ormod-rcon/commit/a143b6e1a792fe29938d355fa0eb8df3aaa4f2ca))
* **auth:** refuse a password change to the same password ([15841a1](https://github.com/Nerveyyyy/ormod-rcon/commit/15841a1abe0d042d5bea417712b3462b8b3fbbf2))
* **auth:** turn off better-auth endpoints the app does not use ([a63fbeb](https://github.com/Nerveyyyy/ormod-rcon/commit/a63fbeb47ad071a584accd0d29799ba3ed98cca8))
* **web:** guard server creation, notice on lost session, stricter form checks ([3a8086a](https://github.com/Nerveyyyy/ormod-rcon/commit/3a8086a9236c049416a48af319f8dd3b8b582bc9))
* **web:** keep the 2fa step on reload and stop auth redirects piling up history ([c6dbe49](https://github.com/Nerveyyyy/ormod-rcon/commit/c6dbe49efcf87b4058f6a1abb621742a1db442cc))
* **web:** show not-found inside the dashboard when signed in ([3f1523a](https://github.com/Nerveyyyy/ormod-rcon/commit/3f1523a8492f467af1f5a8973269c899dd6977f1))
* **web:** show the password step after an oauth sign-in for forced accounts ([fe5ba55](https://github.com/Nerveyyyy/ormod-rcon/commit/fe5ba55533ae12ac998d025c0dd770f6d93cba39))


### Performance Improvements

* **web:** load the session and role once instead of on every focus ([97c7e32](https://github.com/Nerveyyyy/ormod-rcon/commit/97c7e3208f0e5f68246af5ea3f34629678b313c9))
