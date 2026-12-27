# Changelog

## [0.8.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.7.0...v0.8.0) (2026-12-27)


### Features

* last 30 days and custom dates on the heat map ([9d2e013](https://github.com/Nerveyyyy/ormod-rcon/commit/9d2e01351fcacbb435054ff5a021a5304208a383))
* pick servers on the heat map ([67e948f](https://github.com/Nerveyyyy/ormod-rcon/commit/67e948feff8deec7eb267b978d5c84525555f98c))
* **web:** remember map choices ([88bbf46](https://github.com/Nerveyyyy/ormod-rcon/commit/88bbf46199caaff03910d25cd85df50f511c6c1b))


### Bug Fixes

* **api:** prepare metric series of disabled servers at boot ([1ab22d5](https://github.com/Nerveyyyy/ormod-rcon/commit/1ab22d54a3abd9a9425e0a553f9119d14d1fc281))

## [0.7.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.6.0...v0.7.0) (2026-12-18)


### Features

* allow a 1 second position poll ([bd6a208](https://github.com/Nerveyyyy/ormod-rcon/commit/bd6a2083a8c61930226cf6e4a49f35cb9c9c5574))
* **api:** backfill hits from old combat log snapshots ([a818407](https://github.com/Nerveyyyy/ormod-rcon/commit/a8184071c8f65c543aa215954750e5698cff9536))
* **api:** record day, weather and version changes ([6ddf9e8](https://github.com/Nerveyyyy/ormod-rcon/commit/6ddf9e8b661dce54fefe8a7f0fddb621e2e75bac))
* **api:** store bases ([fa9b521](https://github.com/Nerveyyyy/ormod-rcon/commit/fa9b5216b4e88261fc6d9bdad78844c4e9ea002c))
* **api:** store family-share owner and look and vehicle per poll ([59f715d](https://github.com/Nerveyyyy/ormod-rcon/commit/59f715d94e3283019644375def69a54de8299c10))
* **api:** store hits ([3b1d6c2](https://github.com/Nerveyyyy/ormod-rcon/commit/3b1d6c23eadb4aca2688e0f0f77c2beb2109b96e))
* **api:** store team radio frequency ([23dab24](https://github.com/Nerveyyyy/ormod-rcon/commit/23dab247d5a38e44148be28af9c4d74c1d05e489))
* base routes and the player page ([cd26534](https://github.com/Nerveyyyy/ormod-rcon/commit/cd265346d7abc48209f518cba20183daefe9fa49))
* flag players who share a base with a banned player ([f3e4694](https://github.com/Nerveyyyy/ormod-rcon/commit/f3e469411a7bd5e11e9f06f8aed2da0a96c970c3))
* mutes ([cf6f909](https://github.com/Nerveyyyy/ormod-rcon/commit/cf6f90971beb632e79e4218d3f6171c35560abfe))
* **rcon:** add base events and the bases command ([1caa657](https://github.com/Nerveyyyy/ormod-rcon/commit/1caa6579c9f1a54b5159326ba15083a39b3074d6))
* **rcon:** add hit, mute and new player fields to the client ([b026d62](https://github.com/Nerveyyyy/ormod-rcon/commit/b026d62c2eb5e148b2cade8ebdfdc8eacec521d4))
* replace the combat log snapshot with hits ([9780332](https://github.com/Nerveyyyy/ormod-rcon/commit/9780332b8e3177ba72da1da95ae4ae323cefc303))
* show base events in the timeline ([84c52ea](https://github.com/Nerveyyyy/ormod-rcon/commit/84c52ea77cfa7a99f592beab240861d2d9edd46e))
* show how many players the community has seen on the home page ([3a03f9e](https://github.com/Nerveyyyy/ormod-rcon/commit/3a03f9e5ff10bd67f2ad731c70328f9fbb9e06aa))
* show players still loading ([a8dd6ec](https://github.com/Nerveyyyy/ormod-rcon/commit/a8dd6ec99dfa788a4ac85e1e9d33e919b95edbaa))
* **web:** add a timeline to the player map ([fd6fa95](https://github.com/Nerveyyyy/ormod-rcon/commit/fd6fa95a50e32ac8378723c08f6ff001060724f2))
* **web:** bases layer on the map ([f7f0d68](https://github.com/Nerveyyyy/ormod-rcon/commit/f7f0d6893bd99737635aa4263d0a5593e3e65ab9))
* **web:** draw players larger on the map ([3c59f2c](https://github.com/Nerveyyyy/ormod-rcon/commit/3c59f2c7dd2d538445cf06eeb9a19f80260d6f9f))
* **web:** highlight the team of the selected player on the live map ([134343b](https://github.com/Nerveyyyy/ormod-rcon/commit/134343b4a8794d64f2c85bdc80046c151582a8a2))
* **web:** open a player's Steam profile from their page ([7aedfe8](https://github.com/Nerveyyyy/ormod-rcon/commit/7aedfe890b979314bfc3dcc2b076af33a79bb0c5))


### Bug Fixes

* **api:** keep an unmute on an offline server ([8519951](https://github.com/Nerveyyyy/ormod-rcon/commit/851995128a1dc08c4ab8101764a364b1bcb5d4fe))
* **api:** keep panel mutes when the reapply fails or the game had the mute first ([fe7f609](https://github.com/Nerveyyyy/ormod-rcon/commit/fe7f609cad8d53ecdfca4cafc3d39f817db04cab))
* **api:** keep repeated identical lines in one combat log snapshot as separate hits ([061476d](https://github.com/Nerveyyyy/ormod-rcon/commit/061476d49ad0fc4bce8b723b7c886321b10d721b))
* **api:** keep storing positions and team events from older game builds ([8071175](https://github.com/Nerveyyyy/ormod-rcon/commit/8071175875afb6edd603f4355e259634a70b6d17))
* **api:** store unknown hit positions as null ([c537ea8](https://github.com/Nerveyyyy/ormod-rcon/commit/c537ea873145ee33d6fbfbf553d977925a170c3f))

## [0.6.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.5.0...v0.6.0) (2026-12-17)


### Features

* keep a history of every player's teams ([e939ea3](https://github.com/Nerveyyyy/ormod-rcon/commit/e939ea391e4a84fe1e0f9d48c1d50dde6f581ffb))

## [0.5.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.4.0...v0.5.0) (2026-12-16)


### Features

* add heat maps of deaths, visitors and time spent ([08f9a84](https://github.com/Nerveyyyy/ormod-rcon/commit/08f9a8463d6aadf1532945eb0fd012662c8903f0))
* filter heat maps by player, cause of death and longest stay ([a54b36d](https://github.com/Nerveyyyy/ormod-rcon/commit/a54b36dec3c89b03b71f8f291499802bdd713974))
* move a server's pages to a bar at the top ([4ad5741](https://github.com/Nerveyyyy/ormod-rcon/commit/4ad574153ffa92353b50812cfaca68cf447c2324))
* set in-game admins for every server at once ([9fc0a1b](https://github.com/Nerveyyyy/ormod-rcon/commit/9fc0a1ba868f02d35fa838491331a8eb4c8fd450))

## [0.4.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.3.0...v0.4.0) (2026-12-16)


### Features

* add a community setting for how often positions are saved ([8146971](https://github.com/Nerveyyyy/ormod-rcon/commit/814697103a61075d5234d6c0f9105eca6472b531))
* add a live player map ([1f82038](https://github.com/Nerveyyyy/ormod-rcon/commit/1f82038d2588ec7437444fd2544ad0e1c527c30a))
* chart the worst frame instead of average fps ([d9be005](https://github.com/Nerveyyyy/ormod-rcon/commit/d9be005dd123374a5537e00290a97976a50d3c62))
* store player positions every 10 seconds ([51d201d](https://github.com/Nerveyyyy/ormod-rcon/commit/51d201d4cc17fa4d0eb8fcdd7211a496288bb547))

## [0.3.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.2.0...v0.3.0) (2026-12-15)


### Features

* add a community setting to require 2FA or a passkey ([20231be](https://github.com/Nerveyyyy/ormod-rcon/commit/20231be014b682e1cc9249101778197e9c8aeb03))
* add a discord webhook for in-game commands ([6682c22](https://github.com/Nerveyyyy/ormod-rcon/commit/6682c225d173d8f3864331afbea8bec4a55b32da))
* add an unstuck action for players ([c2f8b8f](https://github.com/Nerveyyyy/ormod-rcon/commit/c2f8b8fd43084165df896343bfbb2a481456117d))
* add the MCP address and steps to the account page ([2b34dd2](https://github.com/Nerveyyyy/ormod-rcon/commit/2b34dd2769c7d3ece9c1d97b78671232e41f44bc))
* **api:** list stored player snapshots and keep one when the data changed ([a71c597](https://github.com/Nerveyyyy/ormod-rcon/commit/a71c5974b7e14cce71a2ad3c801ae712b407dcf2))
* ask for Turnstile on the invite sign-up ([bd4bac5](https://github.com/Nerveyyyy/ormod-rcon/commit/bd4bac5a8ff60cab5aa0b8a2a840b77847011dad))
* let owners and admins force a password change ([ea331bf](https://github.com/Nerveyyyy/ormod-rcon/commit/ea331bf9ba8ff5eb7277b4990a39717e242c8b83))
* offer a passkey on the 2FA step ([fa7dc75](https://github.com/Nerveyyyy/ormod-rcon/commit/fa7dc753f0052bf81dc3e5b9232361a1c2942f2e))
* serve item pictures ([b3a11be](https://github.com/Nerveyyyy/ormod-rcon/commit/b3a11be962c9c5462acab4e7d805e3373b32e903))
* show who has 2FA or a passkey on the members page ([6f5c1c8](https://github.com/Nerveyyyy/ormod-rcon/commit/6f5c1c870fc547fd87f5d72d7fbb58e27997ea9c))
* **web:** add a switch to disable a server ([2aa71ca](https://github.com/Nerveyyyy/ormod-rcon/commit/2aa71ca3469adc81a2dabfa66cb6820a7fca8317))
* **web:** give each player flag its own colour and icon ([3073864](https://github.com/Nerveyyyy/ormod-rcon/commit/3073864182109f4f7e5e0b6603c6447e0cd7f80d))
* **web:** group the combat log into fights ([0b656c1](https://github.com/Nerveyyyy/ormod-rcon/commit/0b656c1c1c020c67e49d2b89968c4de2e3b5b23c))
* **web:** list online servers first and fold disabled ones ([8b9ef27](https://github.com/Nerveyyyy/ormod-rcon/commit/8b9ef27213a7e61893b2f2581fd7d6787e1df28a))
* **web:** show player inventories with pictures and compare snapshots ([90d185b](https://github.com/Nerveyyyy/ormod-rcon/commit/90d185bd58ca95140949ee2369680a2d08cbcae6))
* **web:** show when party members joined and left ([f320e56](https://github.com/Nerveyyyy/ormod-rcon/commit/f320e56742e1fd153f57c10ea20224cfcf25d203))
* **web:** teleport players to coordinates ([29885f1](https://github.com/Nerveyyyy/ormod-rcon/commit/29885f1baf97fbcaca9aa33f0184260550c05d66))


### Bug Fixes

* **api:** ignore private addresses a game server reports for players ([625a720](https://github.com/Nerveyyyy/ormod-rcon/commit/625a720f9d4651e3148279b6b9e91e420bcc659c))
* **web:** let accounts with 2FA sign in to connect an MCP client ([d3f07b2](https://github.com/Nerveyyyy/ormod-rcon/commit/d3f07b2fcb456ba5f23e6a9d6de17a373e733ff4))
* **web:** say when a forced password change ends the session ([c58d8fa](https://github.com/Nerveyyyy/ormod-rcon/commit/c58d8fa5f8d5405bcb67c2b68a69c0c545df696e))
* **web:** show IP details on the player page without a refresh ([e3c2bf2](https://github.com/Nerveyyyy/ormod-rcon/commit/e3c2bf294c0ecc747c651e845aad27dbacc86c70))
* **web:** take the maximum health from the server settings ([de5bc10](https://github.com/Nerveyyyy/ormod-rcon/commit/de5bc10789963a7ee93d20a1f5d251767ab5da2e))

## [0.2.0](https://github.com/Nerveyyyy/ormod-rcon/compare/v0.1.0...v0.2.0) (2026-12-15)


### Features

* add the first-boot setup wizard ([b47be29](https://github.com/Nerveyyyy/ormod-rcon/commit/b47be29547b93821ced004b1e947627bd3d78bf4))
* **api:** add an mcp server for signed-in clients ([e2275aa](https://github.com/Nerveyyyy/ormod-rcon/commit/e2275aa298df2b3c3c60886ebef47b0430628d5d))
* **api:** add bans with game sync and join enforcement ([f5cb027](https://github.com/Nerveyyyy/ormod-rcon/commit/f5cb0273c4ca5f69671a4c23a9fa4f265808ea2d))
* **api:** add job queue, lookups, player flags and discord webhooks ([6c475bd](https://github.com/Nerveyyyy/ormod-rcon/commit/6c475bd09b2e9b0175e8bbaef5fc0857b38e3c70))
* **api:** add player search, profiles, notes, community, server logs and the audit log ([fa12537](https://github.com/Nerveyyyy/ormod-rcon/commit/fa12537d154442a8934493208d0d0a6292aab1d0))
* **api:** add server, player, whitelist and admin actions ([bcc56c8](https://github.com/Nerveyyyy/ormod-rcon/commit/bcc56c8153791cfa9aab42a04b6fe4953140fa5c))
* **api:** add steam and ip lookup env vars ([1c29450](https://github.com/Nerveyyyy/ormod-rcon/commit/1c29450e4ef3b34ea98ae8ae675dbe405944b6ea))
* **api:** add the env schema, logger and request ids ([a3d2498](https://github.com/Nerveyyyy/ormod-rcon/commit/a3d2498a0364ee929f473e2a2f7977d98e2fd421))
* **api:** add the health and ready routes ([d9a02ed](https://github.com/Nerveyyyy/ormod-rcon/commit/d9a02ed90acb0116c3ffffe1f6c1de0cbe8c4203))
* **api:** add the servers routes and cursor list helpers ([4b81acf](https://github.com/Nerveyyyy/ormod-rcon/commit/4b81acfa070587a35616084630f44f19a4fde2b0))
* **api:** boot the app and serve the web build ([b89d3f5](https://github.com/Nerveyyyy/ormod-rcon/commit/b89d3f54fa4856b8568a2e56e6350c9f4b6cf9e2))
* **api:** connect to game servers over rcon ([fbceb23](https://github.com/Nerveyyyy/ormod-rcon/commit/fbceb238bfa21990a39c21bc667a4df69b5ac790))
* **api:** connect to postgres and redis ([1cdb73d](https://github.com/Nerveyyyy/ormod-rcon/commit/1cdb73d44b6ebed36dfdfc6a668d7e4668836aa5))
* **api:** filter players, stream server info and return more server fields ([c9b0fb4](https://github.com/Nerveyyyy/ormod-rcon/commit/c9b0fb4d42f161b5ed9abb71bf2c68026941dde5))
* **api:** ingest game events into postgres and a live bus ([523a624](https://github.com/Nerveyyyy/ormod-rcon/commit/523a624209f6e1763aec64c9145110b72555a7e8))
* **api:** mirror bans from the game and send only on user action ([96491de](https://github.com/Nerveyyyy/ormod-rcon/commit/96491de27f66dc10a684a318a58a6e4c9fd0d66c))
* **api:** proxy /api/auth and check the session and origin per request ([a6c5f6c](https://github.com/Nerveyyyy/ormod-rcon/commit/a6c5f6c5f17b432529c24823b501286f68d93d2e))
* **api:** rate limit requests through redis ([900df5c](https://github.com/Nerveyyyy/ormod-rcon/commit/900df5c0e4a697dc6197bbb7eee64a5e8c5cfdf3))
* **api:** register helmet, compression, etag, swagger and under-pressure ([78579a2](https://github.com/Nerveyyyy/ormod-rcon/commit/78579a255f87d68f31636a6ee879d8e7c3c81914))
* **api:** run server and player actions on a schedule ([1942243](https://github.com/Nerveyyyy/ormod-rcon/commit/1942243c9f9443862fafae649db89d517f8c49b0))
* **api:** set up better-auth in the app ([b93c7a3](https://github.com/Nerveyyyy/ormod-rcon/commit/b93c7a387d22646f4e498c1e208319f9d942e69e))
* **api:** show names and online servers, return deleted resources ([009be3b](https://github.com/Nerveyyyy/ormod-rcon/commit/009be3b93c62aab5ade6ae95dee7f82f08a5d319))
* **api:** stream live server changes and serve metrics ([e722a0a](https://github.com/Nerveyyyy/ormod-rcon/commit/e722a0ae7a85d50fe7d2aa859116b416318f253d))
* **api:** watch players and snapshot them while they are online ([e4063d8](https://github.com/Nerveyyyy/ormod-rcon/commit/e4063d8b1f40131d98bf2ba147d500a329cfa8e6))
* **auth:** add owner, admin and member roles ([b8f1204](https://github.com/Nerveyyyy/ormod-rcon/commit/b8f120486608dbd7e4711168407e20bc54a6535e))
* **auth:** add permission statements for game actions, bans, webhooks and schedules ([382f4bc](https://github.com/Nerveyyyy/ormod-rcon/commit/382f4bc77f9a7d9aee11f172bb134d1550493454))
* **auth:** add server permissions and a database-free permissions export ([6ff2538](https://github.com/Nerveyyyy/ormod-rcon/commit/6ff2538bfa121137bad60b50d8ba0acdaa0094b1))
* **auth:** add the ormod-reset-owner command ([713c2c2](https://github.com/Nerveyyyy/ormod-rcon/commit/713c2c2c87ef0c3e8af197bb40ebe16bf020e050))
* **auth:** add turnstile to email sign-in ([b6a5768](https://github.com/Nerveyyyy/ormod-rcon/commit/b6a5768ff102ecc4943c74526e7ef9b5e4389903))
* **auth:** set up better-auth with organizations, passkeys, two-factor and mcp ([a4c0e19](https://github.com/Nerveyyyy/ormod-rcon/commit/a4c0e19344eb4077138ad3fdb77e37f6a407bbd3))
* **database:** add a seed script for local dev ([0a7a0c2](https://github.com/Nerveyyyy/ormod-rcon/commit/0a7a0c2931e7cdf9f8c59aacf4043348383c6d05))
* **database:** add inventory and party snapshots and keep audit rows of deleted servers ([cdf7002](https://github.com/Nerveyyyy/ormod-rcon/commit/cdf7002407d868b50d9918c0280f1952fc2ec0a9))
* **database:** add the drizzle client and auth schema ([bdc7409](https://github.com/Nerveyyyy/ormod-rcon/commit/bdc7409013f831b74b8cafc091dc4c0f5d7687ef))
* **database:** add the rcon schema ([228559f](https://github.com/Nerveyyyy/ormod-rcon/commit/228559f5f1802b960e2a54e28f57f99945aae832))
* **database:** add the server table ([8bb3b36](https://github.com/Nerveyyyy/ormod-rcon/commit/8bb3b36818132b106414414d7fe81cca2b0125e7))
* **database:** encrypt stored secrets with aes-256-gcm ([36a533d](https://github.com/Nerveyyyy/ormod-rcon/commit/36a533dcbc11584b5fd28dc5de4cfc240a9187e1))
* **database:** export isNotNull and sql ([5fe297c](https://github.com/Nerveyyyy/ormod-rcon/commit/5fe297cafdea7243fc5e3a7f2989cd430dcb7ea1))
* **database:** track ban state and history per server ([9f5c7be](https://github.com/Nerveyyyy/ormod-rcon/commit/9f5c7bebae7f63e87d3c7ca3072dee3a932da4d7))
* give members a role on each server ([826bc41](https://github.com/Nerveyyyy/ormod-rcon/commit/826bc4148f425ba972a8c0137969c6514e876099))
* invite people to the community with a link ([ccc00a8](https://github.com/Nerveyyyy/ormod-rcon/commit/ccc00a80f985f99ca3e6ca27aa0d6ba58189fe7d))
* **redis:** add the shared ioredis client ([ea2f1db](https://github.com/Nerveyyyy/ormod-rcon/commit/ea2f1dbbc04a35b72ad4401920d64150b6870488))
* set dev and docker ports from PUBLIC_URL and PORT ([a3becf4](https://github.com/Nerveyyyy/ormod-rcon/commit/a3becf44351205af7fd3db003c88bd8b1ef6857d))
* **web:** add already banned error message ([5a884bd](https://github.com/Nerveyyyy/ormod-rcon/commit/5a884bd75d649cc8281a6fe2e26876d894c03f3d))
* **web:** add automation and the audit log ([d7c2e00](https://github.com/Nerveyyyy/ormod-rcon/commit/d7c2e007985af41ae3de741201ad86d993370228))
* **web:** add ban error messages ([db2ddd6](https://github.com/Nerveyyyy/ormod-rcon/commit/db2ddd6971381a84f6cdd14765b7a018ff84f007))
* **web:** add email, passkey and two-factor settings ([cd97a78](https://github.com/Nerveyyyy/ormod-rcon/commit/cd97a788978bbf0c6a012654319dbaabc6268c1b))
* **web:** add password change to account and harden redirects ([42b17fb](https://github.com/Nerveyyyy/ormod-rcon/commit/42b17fb995b5829539519e8259f4231a9ff0c317))
* **web:** add server and community settings and restyle the account page ([17499f4](https://github.com/Nerveyyyy/ormod-rcon/commit/17499f4ffe085b6f7887c309164c42bb4c186560))
* **web:** add server players, logs and team pages ([f6845a4](https://github.com/Nerveyyyy/ormod-rcon/commit/f6845a4d2938fc6fc93336081887fcf285ec88aa))
* **web:** add session queries and route guards ([e011be6](https://github.com/Nerveyyyy/ormod-rcon/commit/e011be6f3e267bba84f00b90fe7d3a8f9bd5b3c4))
* **web:** add shared form fields, setting rows and page messages ([fd054bf](https://github.com/Nerveyyyy/ormod-rcon/commit/fd054bff182e8c9b0703e23d1d91e176a224c277))
* **web:** add the api client, auth client and error messages ([8946529](https://github.com/Nerveyyyy/ormod-rcon/commit/89465295bab7f814512947f1529cb6efe4b725f7))
* **web:** add the auth layout and error pages ([5c4f3cb](https://github.com/Nerveyyyy/ormod-rcon/commit/5c4f3cb58e8fd2c09150f775a869420d5fc96ef2))
* **web:** add the bans page ([20214ab](https://github.com/Nerveyyyy/ormod-rcon/commit/20214ab1a39c136d9412d94814d22da230c5470e))
* **web:** add the oauth consent screen ([f722049](https://github.com/Nerveyyyy/ormod-rcon/commit/f722049a089fa18d69b58c8f0ad37dfc6cf0640f))
* **web:** add the players list and player profile ([01e2a1b](https://github.com/Nerveyyyy/ormod-rcon/commit/01e2a1b948b114f27bfc324afe172db8cc65daf9))
* **web:** add the routes and the router entry ([16315f9](https://github.com/Nerveyyyy/ormod-rcon/commit/16315f91239aa8b94dfc0544c8ccd30b9b059e4b))
* **web:** add the servers pages and the data table ([e038530](https://github.com/Nerveyyyy/ormod-rcon/commit/e03853098ac554d2d75bb0971f49ed558ea35463))
* **web:** add the sign-in, two-factor and change password forms ([f3b8e52](https://github.com/Nerveyyyy/ormod-rcon/commit/f3b8e521c74d178c184c2dfe0cbf3882e36c76b7))
* **web:** add the ui primitives and the dashboard shell ([9c6a858](https://github.com/Nerveyyyy/ormod-rcon/commit/9c6a858d497e33dc5d398d556738e55c625cb119))
* **web:** collapse the sidebar into a drawer on phones ([acd64a4](https://github.com/Nerveyyyy/ormod-rcon/commit/acd64a4ed8fb6c1420f9a627c1a3cf78a6dbdf9f))
* **web:** drop the dashboard preview from the auth screens ([699fe9e](https://github.com/Nerveyyyy/ormod-rcon/commit/699fe9e9f813f5477534f9c0dad43c99a4e94eba))
* **web:** fit the sidebar and home to any server count and read live info from one stream ([ffa7972](https://github.com/Nerveyyyy/ormod-rcon/commit/ffa79725ebb5ffd06920b90bf455d848834f9d5e))
* **web:** gate actions by server role and manage members and their server access ([c5f8d99](https://github.com/Nerveyyyy/ormod-rcon/commit/c5f8d9906e9f5b74fc712615382b4d5003576c25))
* **web:** redesign tokens, shell with community and server scopes, home and server overview ([bf97d1f](https://github.com/Nerveyyyy/ormod-rcon/commit/bf97d1f40aae0503d90508b0bca0499905aced0e))
* **web:** set up vite, react, tailwind and paraglide ([7cd070a](https://github.com/Nerveyyyy/ormod-rcon/commit/7cd070afc096fae7189b40d6cd2034ec45ade19b))


### Bug Fixes

* **api:** close setup when another replica finished it ([40c506b](https://github.com/Nerveyyyy/ormod-rcon/commit/40c506b13a9d8231bd1686ac4d03a5d61532351f))
* **api:** listen on loopback unless HOST says otherwise ([e292f32](https://github.com/Nerveyyyy/ormod-rcon/commit/e292f3216ed53c6eb663e156f2d6c574d6c69ab9))
* **api:** mark panel kicks before sending and post scheduled kicks once ([bb2fa48](https://github.com/Nerveyyyy/ormod-rcon/commit/bb2fa4832db91c44b9d0d5a346f3edd01ebcc0e1))
* **api:** match chat webhooks on keywords instead of a regex ([8b513c3](https://github.com/Nerveyyyy/ormod-rcon/commit/8b513c3bc3a9b6cf6d5f6030b7380f75d5932619))
* **api:** pretty logs in development and one line per client error ([1e5e64f](https://github.com/Nerveyyyy/ormod-rcon/commit/1e5e64ff54e8f976c62978eef01a48e762d84b9d))
* **api:** reject NUL in setup names ([36860fe](https://github.com/Nerveyyyy/ormod-rcon/commit/36860feded09fcab861d9196063acd7a194203be))
* **api:** tighten bans, webhooks, schedules and players ([3415853](https://github.com/Nerveyyyy/ormod-rcon/commit/3415853969b2c35aa770b1618334815d03e269ab))
* **auth:** keep users with other memberships and scope mcp tokens ([f892eed](https://github.com/Nerveyyyy/ormod-rcon/commit/f892eedafe04d1519b2643e15d3e88cd687bb84d))
* **auth:** make reset-owner all-or-nothing ([a143b6e](https://github.com/Nerveyyyy/ormod-rcon/commit/a143b6e1a792fe29938d355fa0eb8df3aaa4f2ca))
* **auth:** refuse a password change to the same password ([15841a1](https://github.com/Nerveyyyy/ormod-rcon/commit/15841a1abe0d042d5bea417712b3462b8b3fbbf2))
* **auth:** turn off better-auth endpoints the app does not use ([a63fbeb](https://github.com/Nerveyyyy/ormod-rcon/commit/a63fbeb47ad071a584accd0d29799ba3ed98cca8))
* **deps:** move to ioredis 6 on resp2, @types/node 26 and a 7 day release age ([68d83c2](https://github.com/Nerveyyyy/ormod-rcon/commit/68d83c27d7614e4969d3dd5490f6f1e5e08caac7))
* keep the server admin level and the admin role with the owner ([a5491c5](https://github.com/Nerveyyyy/ormod-rcon/commit/a5491c5b466ebebcf6ec62645c3020f7b51eb6b7))
* **web:** adapt to server roles and new api fields after rebase ([1923dce](https://github.com/Nerveyyyy/ormod-rcon/commit/1923dce905b18ea520049c749bb0bbf8dab506d1))
* **web:** guard server creation, notice on lost session, stricter form checks ([3a8086a](https://github.com/Nerveyyyy/ormod-rcon/commit/3a8086a9236c049416a48af319f8dd3b8b582bc9))
* **web:** keep the 2fa step on reload and stop auth redirects piling up history ([c6dbe49](https://github.com/Nerveyyyy/ormod-rcon/commit/c6dbe49efcf87b4058f6a1abb621742a1db442cc))
* **web:** keep the invite email field usable on phones ([54e8bb5](https://github.com/Nerveyyyy/ormod-rcon/commit/54e8bb5fdaadfbbf747255653a6434b7f44c5150))
* **web:** readable audit details, scrolling tabs and full-width empty table rows ([286303d](https://github.com/Nerveyyyy/ormod-rcon/commit/286303db338387c6b6896ba37ff71b0ec78508f3))
* **web:** show not-found inside the dashboard when signed in ([3f1523a](https://github.com/Nerveyyyy/ormod-rcon/commit/3f1523a8492f467af1f5a8973269c899dd6977f1))
* **web:** show the password step after an oauth sign-in for forced accounts ([fe5ba55](https://github.com/Nerveyyyy/ormod-rcon/commit/fe5ba55533ae12ac998d025c0dd770f6d93cba39))
* **web:** use api names and online servers, hold new log rows and pause streams in hidden tabs ([eea0d29](https://github.com/Nerveyyyy/ormod-rcon/commit/eea0d29126da1ee519a9f5e77b1ddd07d515adbc))


### Performance Improvements

* **web:** load the session and role once instead of on every focus ([97c7e32](https://github.com/Nerveyyyy/ormod-rcon/commit/97c7e3208f0e5f68246af5ea3f34629678b313c9))
