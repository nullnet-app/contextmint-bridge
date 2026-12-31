# Changelog

## [1.9.2](https://github.com/nullnet-app/contextmint-bridge/compare/v1.9.1...v1.9.2) (2026-12-31)


### Bug Fixes

* **deps:** bump @fetchproxy/protocol from 3.9.0 to 3.10.0 in the production-dependencies group ([#148](https://github.com/nullnet-app/contextmint-bridge/issues/148)) ([a98935c](https://github.com/nullnet-app/contextmint-bridge/commit/a98935c851df266bb5097f422f5910277e458c9f))
* **deps:** bump @fetchproxy/protocol to 3.10.1 ([#150](https://github.com/nullnet-app/contextmint-bridge/issues/150)) ([b0b9eff](https://github.com/nullnet-app/contextmint-bridge/commit/b0b9eff21710d7fee18cef9985d6e055bf6e1234))

## [1.9.1](https://github.com/nullnet-app/contextmint-bridge/compare/v1.9.0...v1.9.1) (2026-12-18)


### Bug Fixes

* **deps:** bump @fetchproxy/protocol ([#140](https://github.com/nullnet-app/contextmint-bridge/issues/140)) ([a37f408](https://github.com/nullnet-app/contextmint-bridge/commit/a37f4085b5d6e47971fe5f6d317120b5ece94dc9))
* reconnect within seconds when a dial to a bridge goes unanswered ([#143](https://github.com/nullnet-app/contextmint-bridge/issues/143)) ([74dba2f](https://github.com/nullnet-app/contextmint-bridge/commit/74dba2f6cf1b7060c1215bfb381d4496a00a5288))

## [1.9.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.8.0...v1.9.0) (2026-11-09)


### Features

* **extension-core:** open tabs only for the domains an MCP names ([#127](https://github.com/nullnet-app/contextmint-bridge/issues/127)) ([60552ae](https://github.com/nullnet-app/contextmint-bridge/commit/60552ae5098b69a2f4ef9ca7945c3e31b212c784))


### Documentation

* **release:** list every Google API the Chrome Web Store setup needs ([#125](https://github.com/nullnet-app/contextmint-bridge/issues/125)) ([6bdddad](https://github.com/nullnet-app/contextmint-bridge/commit/6bdddad4981cc39ed26f513d24e28d4fc51d3df9))

## [1.8.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.7.4...v1.8.0) (2026-11-07)


### Features

* **extension-core:** serve binary fetch from the background for hosted file downloads ([#122](https://github.com/nullnet-app/contextmint-bridge/issues/122)) ([6d0ffe2](https://github.com/nullnet-app/contextmint-bridge/commit/6d0ffe2ec31231923ec22e99dfde2ddf37fd537a))


### Bug Fixes

* **deps:** bump @fetchproxy/protocol ([#120](https://github.com/nullnet-app/contextmint-bridge/issues/120)) ([b50dd82](https://github.com/nullnet-app/contextmint-bridge/commit/b50dd823968442ea7fb0db16d212f96119af8358))

## [1.7.4](https://github.com/nullnet-app/contextmint-bridge/compare/v1.7.3...v1.7.4) (2026-10-30)


### Bug Fixes

* **deps:** bump @fetchproxy/protocol ([#111](https://github.com/nullnet-app/contextmint-bridge/issues/111)) ([87a04c2](https://github.com/nullnet-app/contextmint-bridge/commit/87a04c2c7c0621fbc8d7dcec3ba1dbaeccd2fa46))
* **deps:** bump @fetchproxy/protocol ([#117](https://github.com/nullnet-app/contextmint-bridge/issues/117)) ([10fbcf1](https://github.com/nullnet-app/contextmint-bridge/commit/10fbcf1ffa81baa2a5d958330fc421d40db48c19))

## [1.7.3](https://github.com/nullnet-app/contextmint-bridge/compare/v1.7.2...v1.7.3) (2026-10-17)


### Bug Fixes

* **deps:** bump @fetchproxy/protocol ([#106](https://github.com/nullnet-app/contextmint-bridge/issues/106)) ([edc4697](https://github.com/nullnet-app/contextmint-bridge/commit/edc46976d2f4e92eff0d2433029510ca13c6cb9f))

## [1.7.2](https://github.com/nullnet-app/contextmint-bridge/compare/v1.7.1...v1.7.2) (2026-10-06)


### Bug Fixes

* **extension-core:** clear the toolbar badge once nothing needs attention ([#99](https://github.com/nullnet-app/contextmint-bridge/issues/99)) ([8112db2](https://github.com/nullnet-app/contextmint-bridge/commit/8112db29f707c6f85d339090857b2b9cbda2c24f))

## [1.7.1](https://github.com/nullnet-app/contextmint-bridge/compare/v1.7.0...v1.7.1) (2026-10-06)


### Bug Fixes

* **extension-core:** revive a restored tab that has no content script instead of failing ([#92](https://github.com/nullnet-app/contextmint-bridge/issues/92)) ([c361f92](https://github.com/nullnet-app/contextmint-bridge/commit/c361f922db12315caf773998391d1840862f6e63))
* **extension-core:** revive a script-less restored tab in Safari too ([#96](https://github.com/nullnet-app/contextmint-bridge/issues/96)) ([265e986](https://github.com/nullnet-app/contextmint-bridge/commit/265e986cfcf5a6a800d1d5205ed3dc930c53f3e0))


### Documentation

* **extension-chrome:** note the tab revive's reload and script injection ([#95](https://github.com/nullnet-app/contextmint-bridge/issues/95)) ([b9303ff](https://github.com/nullnet-app/contextmint-bridge/commit/b9303ffd262cd40b22bd4b17a100707b25d0c9d7))
* **store-assets:** add the Chrome Web Store marquee promo tile ([#98](https://github.com/nullnet-app/contextmint-bridge/issues/98)) ([cf22d65](https://github.com/nullnet-app/contextmint-bridge/commit/cf22d651e1004ec63a6784a85112e93b404d2b0c))
* **store-assets:** justify scripting for reviving a restored tab ([#97](https://github.com/nullnet-app/contextmint-bridge/issues/97)) ([479d9fd](https://github.com/nullnet-app/contextmint-bridge/commit/479d9fde64c66927bc103ae95fbaa9730a152d2a))

## [1.7.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.6.1...v1.7.0) (2026-10-06)


### Features

* **extension-core:** explain the browser limit and say desktop or mobile at Connect ([#87](https://github.com/nullnet-app/contextmint-bridge/issues/87)) ([1578003](https://github.com/nullnet-app/contextmint-bridge/commit/1578003cd98707dc7a2ddd3e36a990a164c3a6e8))
* **extension-core:** heartbeat each remote bridge link ([#88](https://github.com/nullnet-app/contextmint-bridge/issues/88)) ([c47fbcd](https://github.com/nullnet-app/contextmint-bridge/commit/c47fbcd3b389fa358cb99eba02fef55df369d489))
* **extension-core:** serve the account from this browser ([#91](https://github.com/nullnet-app/contextmint-bridge/issues/91)) ([775e4dc](https://github.com/nullnet-app/contextmint-bridge/commit/775e4dcbaf9c1bca34f0265d550a510bc956ba19))
* **extension-core:** show whether this browser serves the account ([#90](https://github.com/nullnet-app/contextmint-bridge/issues/90)) ([92c966e](https://github.com/nullnet-app/contextmint-bridge/commit/92c966e69a14280718c8498942aac3fe82433d2b))


### Bug Fixes

* **safari:** show a connected bridge as connected in the popup ([#85](https://github.com/nullnet-app/contextmint-bridge/issues/85)) ([28b2c75](https://github.com/nullnet-app/contextmint-bridge/commit/28b2c75c5121c480404955bf3e4bb8c91b9306db))


### Refactor

* **extension-core:** correct the pre-G7 Connect retry's cost and tidy X4's types ([#89](https://github.com/nullnet-app/contextmint-bridge/issues/89)) ([330e46b](https://github.com/nullnet-app/contextmint-bridge/commit/330e46b45726bc0b45993cf6b8c7f61d5aff32f9))

## [1.6.1](https://github.com/nullnet-app/contextmint-bridge/compare/v1.6.0...v1.6.1) (2026-10-05)


### Bug Fixes

* **apple:** list ContextMint Bridge under Productivity ([#81](https://github.com/nullnet-app/contextmint-bridge/issues/81)) ([912ccf2](https://github.com/nullnet-app/contextmint-bridge/commit/912ccf21d5e825bd36e94a70b824b35e03281457))
* **store:** drop trademarked keywords; say "Mac" and no "terminal" in the popup ([#79](https://github.com/nullnet-app/contextmint-bridge/issues/79)) ([3ab73e8](https://github.com/nullnet-app/contextmint-bridge/commit/3ab73e8bcb2004e0d28873777cef2172a861edbf))


### Documentation

* **store:** App Review gets a Connect demo video, not a demo account ([#82](https://github.com/nullnet-app/contextmint-bridge/issues/82)) ([396d676](https://github.com/nullnet-app/contextmint-bridge/commit/396d67639767eb5f90c93151465c894af5645032))
* **store:** App Store listing for ContextMint Bridge ([#77](https://github.com/nullnet-app/contextmint-bridge/issues/77)) ([635ea98](https://github.com/nullnet-app/contextmint-bridge/commit/635ea9846ece08e3a89b322f1bab45577c72cd37))
* **store:** keywords no longer repeat the subtitle ([#83](https://github.com/nullnet-app/contextmint-bridge/issues/83)) ([3cc4896](https://github.com/nullnet-app/contextmint-bridge/commit/3cc4896af893b43e8b5ec64cb9fe87fb27789d0e))

## [1.6.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.5.0...v1.6.0) (2026-10-05)


### Features

* **safari:** add the ContextMint Bridge container app for the App Store ([#71](https://github.com/nullnet-app/contextmint-bridge/issues/71)) ([3f3e966](https://github.com/nullnet-app/contextmint-bridge/commit/3f3e9665916e1bc2cc64e5d26b9bb65502728a9b))
* **safari:** stop asking the ContextMint app for a bridge ([#70](https://github.com/nullnet-app/contextmint-bridge/issues/70)) ([846b90c](https://github.com/nullnet-app/contextmint-bridge/commit/846b90cc6bb6ac6c01b88f9206fc9cbfc26d09eb))


### Bug Fixes

* **popup:** don't offer Connect when this browser is already connected ([#67](https://github.com/nullnet-app/contextmint-bridge/issues/67)) ([e10242f](https://github.com/nullnet-app/contextmint-bridge/commit/e10242f95562ee1ae27d2fb350e9501ee4e21de3))


### Documentation

* **plan:** ship the Safari extension as its own App Store app ([#69](https://github.com/nullnet-app/contextmint-bridge/issues/69)) ([d0a01e7](https://github.com/nullnet-app/contextmint-bridge/commit/d0a01e7ccb77e27a07f3e4940e9b0c317007b6e6))
* **safari:** ContextMint Bridge for Safari is its own App Store app ([#72](https://github.com/nullnet-app/contextmint-bridge/issues/72)) ([3531731](https://github.com/nullnet-app/contextmint-bridge/commit/35317314720ff26d3fe60c9221a9a8466d4da1e9))

## [1.5.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.4.3...v1.5.0) (2026-10-05)


### Features

* **popup:** rebuild the popup on the Nullnet design system ([#65](https://github.com/nullnet-app/contextmint-bridge/issues/65)) ([53e77b9](https://github.com/nullnet-app/contextmint-bridge/commit/53e77b94a424274053b5350a0c12739e20faf5bf))

## [1.4.3](https://github.com/nullnet-app/contextmint-bridge/compare/v1.4.2...v1.4.3) (2026-10-04)


### Bug Fixes

* **extension-core:** dial a newly connected bridge without waiting for a restart ([#63](https://github.com/nullnet-app/contextmint-bridge/issues/63)) ([0d99429](https://github.com/nullnet-app/contextmint-bridge/commit/0d99429e90230ce1b6afa76417ad96d3bd8b6dfa))
* **extension-core:** reconnecting a browser replaces its old bridge instead of keeping a revoked one ([#64](https://github.com/nullnet-app/contextmint-bridge/issues/64)) ([91715c6](https://github.com/nullnet-app/contextmint-bridge/commit/91715c6c94fff04393fc3ce9c5f06a68bc3df33d))


### Refactor

* **popup:** put the S-SEC-3 pairing-queue comment back above the queue ([#61](https://github.com/nullnet-app/contextmint-bridge/issues/61)) ([907fe2c](https://github.com/nullnet-app/contextmint-bridge/commit/907fe2c0c10b42cd23abe528b11753a7108f56de))

## [1.4.2](https://github.com/nullnet-app/contextmint-bridge/compare/v1.4.1...v1.4.2) (2026-10-02)


### Bug Fixes

* **vault:** never let the popup reset pairings, and announce a lost vault ([#56](https://github.com/nullnet-app/contextmint-bridge/issues/56)) ([8228f93](https://github.com/nullnet-app/contextmint-bridge/commit/8228f933c0dafd2784d393952e67b62fb24d602a))
* **vault:** request unlimitedStorage so pairing keys are not evicted ([#59](https://github.com/nullnet-app/contextmint-bridge/issues/59)) ([3dbd5d0](https://github.com/nullnet-app/contextmint-bridge/commit/3dbd5d03aef48776df0ac1c110b892c5612f4346))

## [1.4.1](https://github.com/nullnet-app/contextmint-bridge/compare/v1.4.0...v1.4.1) (2026-10-02)


### Documentation

* **store-assets:** name the popup's real Connect button in the listing ([#54](https://github.com/nullnet-app/contextmint-bridge/issues/54)) ([b226279](https://github.com/nullnet-app/contextmint-bridge/commit/b226279c984991e26b15c848debfb166ff5c035e)), closes [#43](https://github.com/nullnet-app/contextmint-bridge/issues/43)

## [1.4.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.3.0...v1.4.0) (2026-09-30)


### Features

* **extension-core:** add account labels and approval notices ([#49](https://github.com/nullnet-app/contextmint-bridge/issues/49)) ([0314bdc](https://github.com/nullnet-app/contextmint-bridge/commit/0314bdc4dfde2abeafcd56b91d0264c37066a43b))
* **extension-core:** honor account attestations in hello decisions ([#47](https://github.com/nullnet-app/contextmint-bridge/issues/47)) ([6e9f9d2](https://github.com/nullnet-app/contextmint-bridge/commit/6e9f9d260c09f266289e2e1339fd0a430cadcdf7))
* **extension-core:** store trusted accounts in vault ([#44](https://github.com/nullnet-app/contextmint-bridge/issues/44)) ([4737078](https://github.com/nullnet-app/contextmint-bridge/commit/4737078711cd4184c1c922de541fb32ef7fe2c6c))
* **extension:** connect browser pairing from the popup ([#39](https://github.com/nullnet-app/contextmint-bridge/issues/39)) ([bb2ef10](https://github.com/nullnet-app/contextmint-bridge/commit/bb2ef10d4d80118aaf9132c14805c44531b5e7ee))


### Bug Fixes

* **extension-core:** clean account derived records on token removal ([#46](https://github.com/nullnet-app/contextmint-bridge/issues/46)) ([08de409](https://github.com/nullnet-app/contextmint-bridge/commit/08de409bb728ba5d8490b6fc63e5160b038ed90d))
* **extension-core:** finish account-forget follow-ups ([#51](https://github.com/nullnet-app/contextmint-bridge/issues/51)) ([8b8a7b7](https://github.com/nullnet-app/contextmint-bridge/commit/8b8a7b78cfbfc388275168983d5d07997eeddbbe))


### Documentation

* **extension:** retire obsolete pairing flows ([#42](https://github.com/nullnet-app/contextmint-bridge/issues/42)) ([ff1d54d](https://github.com/nullnet-app/contextmint-bridge/commit/ff1d54d2b96b1e4088af8f0b735f83777e611d39))

## [1.3.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.2.0...v1.3.0) (2026-09-28)


### Features

* **extension-core:** wake on a page load of an approved site, so a Safari session refresh runs in one tap ([#36](https://github.com/nullnet-app/contextmint-bridge/issues/36)) ([7a8d867](https://github.com/nullnet-app/contextmint-bridge/commit/7a8d8672ce6ee8f05400191fdfd5c8cf4810d5bf)), closes [#32](https://github.com/nullnet-app/contextmint-bridge/issues/32)


### Bug Fixes

* **extension-core:** stop a page-load wake from waiting forever when boot fails, and pin its sender check ([#38](https://github.com/nullnet-app/contextmint-bridge/issues/38)) ([b83e685](https://github.com/nullnet-app/contextmint-bridge/commit/b83e685da8c23d7866d514eaf33a178f4b8705ca))

## [1.2.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.1.1...v1.2.0) (2026-09-27)


### Features

* **extension-core:** bind the extension identity at redeem and on connect ([#33](https://github.com/nullnet-app/contextmint-bridge/issues/33)) ([0909586](https://github.com/nullnet-app/contextmint-bridge/commit/0909586aba5d5365438d32841c4a4bf7aef055b8))
* **extension-core:** confirm this browser for its account from the popup ([#35](https://github.com/nullnet-app/contextmint-bridge/issues/35)) ([d23a759](https://github.com/nullnet-app/contextmint-bridge/commit/d23a759b42d7021eecefb570d1176f0909ebf396))

## [1.1.1](https://github.com/nullnet-app/contextmint-bridge/compare/v1.1.0...v1.1.1) (2026-09-27)


### Bug Fixes

* **safari:** keep the extension description within the App Store's 112-character limit ([#31](https://github.com/nullnet-app/contextmint-bridge/issues/31)) ([4800925](https://github.com/nullnet-app/contextmint-bridge/commit/48009251ac19ba48f5b5609e2c7d73d4561c4bfa))


### Documentation

* **plan:** record the second live Safari check ([#26](https://github.com/nullnet-app/contextmint-bridge/issues/26)) ([d614c31](https://github.com/nullnet-app/contextmint-bridge/commit/d614c310f5d42d883255fdd0c7745a0ba0b9d98e))
* **store:** Chrome Web Store listing assets for ContextMint Bridge ([#29](https://github.com/nullnet-app/contextmint-bridge/issues/29)) ([f709642](https://github.com/nullnet-app/contextmint-bridge/commit/f709642058486d39063560b6dfa3c665d7a61709))

## [1.1.0](https://github.com/nullnet-app/contextmint-bridge/compare/v1.0.0...v1.1.0) (2026-09-27)


### Features

* **extension:** grant the capabilities this browser can serve instead of refusing the MCP ([#25](https://github.com/nullnet-app/contextmint-bridge/issues/25)) ([9d5f0fc](https://github.com/nullnet-app/contextmint-bridge/commit/9d5f0fc961988ec472031a09cafe60b31cb48339))
* **extension:** refuse capabilities this browser cannot serve when an MCP says hello ([#18](https://github.com/nullnet-app/contextmint-bridge/issues/18)) ([da9f889](https://github.com/nullnet-app/contextmint-bridge/commit/da9f88955dd0bb4f41b874196c283d837efc9ace))
* **safari:** build ContextMint Bridge as a Safari web extension ([#15](https://github.com/nullnet-app/contextmint-bridge/issues/15)) ([939cf33](https://github.com/nullnet-app/contextmint-bridge/commit/939cf331f053b3ef0a4366e2989b4e47e97ef906))
* **safari:** take the ContextMint bridge target from the app ([#22](https://github.com/nullnet-app/contextmint-bridge/issues/22)) ([bfbb444](https://github.com/nullnet-app/contextmint-bridge/commit/bfbb44422cd9bccff57505059c83354c6a98b14f))


### Bug Fixes

* **extension:** give each ContextMint hand-off failure its own advice ([#23](https://github.com/nullnet-app/contextmint-bridge/issues/23)) ([44ad014](https://github.com/nullnet-app/contextmint-bridge/commit/44ad0143cc93ceab62f6bcef00d3420dcfdb9e3e))
* **extension:** keep the identity keys where Safari's IndexedDB can hold them ([#11](https://github.com/nullnet-app/contextmint-bridge/issues/11)) ([04bdf0e](https://github.com/nullnet-app/contextmint-bridge/commit/04bdf0e2e7b11065d3a9defd1a517d0687f26dc4))
* **extension:** stop keeping the unused X25519 private key ([#21](https://github.com/nullnet-app/contextmint-bridge/issues/21)) ([3eec5c4](https://github.com/nullnet-app/contextmint-bridge/commit/3eec5c4e95ad198921232c6966e5c443498b114d))
* **safari:** require Safari 27, the version the build was proven on ([#20](https://github.com/nullnet-app/contextmint-bridge/issues/20)) ([5f9f9b6](https://github.com/nullnet-app/contextmint-bridge/commit/5f9f9b63ceb8f2189bd43154a89be2efbd28c6e1))


### Refactor

* **extension:** make the hand-off advice mapping exhaustive ([#24](https://github.com/nullnet-app/contextmint-bridge/issues/24)) ([d120e31](https://github.com/nullnet-app/contextmint-bridge/commit/d120e31f72e3c0ba82689836b9facd6048d0961d))
* **extension:** share the esbuild entry points between browser builds ([#13](https://github.com/nullnet-app/contextmint-bridge/issues/13)) ([3d4cf33](https://github.com/nullnet-app/contextmint-bridge/commit/3d4cf333dd3460f6f608076a18ec8d76c572a559))


### Documentation

* **claude:** name every build script the tests typecheck covers ([#19](https://github.com/nullnet-app/contextmint-bridge/issues/19)) ([f691063](https://github.com/nullnet-app/contextmint-bridge/commit/f691063cdb66ff2154d4471bac55aff0654a4cde))
* **plan:** the Safari target for ContextMint Bridge ([#9](https://github.com/nullnet-app/contextmint-bridge/issues/9)) ([b407322](https://github.com/nullnet-app/contextmint-bridge/commit/b407322c06a71d1a8816a6bd1917531afbe3dc13))

## 1.0.0 (2026-09-25)


### Features

* **extension:** rename the extension to ContextMint Bridge ([#2](https://github.com/nullnet-app/contextmint-bridge/issues/2)) ([a1b3b7a](https://github.com/nullnet-app/contextmint-bridge/commit/a1b3b7a145c3798ff7d2d94c9f4571f0625b2a7c))
* **extension:** use the ContextMint Bridge icon ([#6](https://github.com/nullnet-app/contextmint-bridge/issues/6)) ([72a11e4](https://github.com/nullnet-app/contextmint-bridge/commit/72a11e428d05f51d8ee0a93572315982969c4ae1))


### Bug Fixes

* **extension:** call chrome APIs bound so Safari's tabs.query returns tabs ([#7](https://github.com/nullnet-app/contextmint-bridge/issues/7)) ([17dead7](https://github.com/nullnet-app/contextmint-bridge/commit/17dead752c9049d3aca66c45c4c984eb58a148c2))


### Refactor

* **extension:** take the hello's platform from the build target ([#1](https://github.com/nullnet-app/contextmint-bridge/issues/1)) ([da4d5c8](https://github.com/nullnet-app/contextmint-bridge/commit/da4d5c8183ca99e9de8cacff132230407bc8552c))


### Documentation

* add a CLAUDE.md for the bridge repo ([51c1345](https://github.com/nullnet-app/contextmint-bridge/commit/51c1345cafeb38800db70d3c26b88175415ddf4c))
* qualify the remaining chrischall/fetchproxy path references ([f540255](https://github.com/nullnet-app/contextmint-bridge/commit/f54025508b92dd63be1f3b92109c3301c6926ba1))
