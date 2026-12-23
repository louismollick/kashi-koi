# Kashi-Koi!

An iOS music player for learning Japanese song lines from your Navidrome library. Audio and synced lyrics come from Navidrome. Your review list, ranks and settings stay on the phone.

## Run

Requires iOS 26 or later, Node 24, Xcode with an iOS 26+ SDK and Simulator runtime, CocoaPods and Navidrome 0.56+ with the OpenSubsonic `songLyrics` extension. Use HTTPS with a system-trusted certificate. An explicit `http://localhost:4533` URL works for local simulator development.

```sh
npm ci
npm run ios
```

After the first native build, `npm start` starts Metro for the installed app. If port 8081 is occupied, use `npm run ios -- --port 8083`. Native dependency or plugin changes require `cd apps/mobile && npx expo prebuild --platform ios` followed by another native build.

```sh
npm run typecheck
npm test
npm run sprites
```

Sprite processing requires Pillow. Generated strips and metadata are included in `packages/design/sprites/`.

The Expo app, local native module and native-side tests live in `apps/mobile/`. Run workspace checks from the repository root. SideStore builds use `scripts/build-sidestore-ipa.sh`; `assets/sidestore-icon.png` remains as a compatibility copy for installed sources.

`packages/shared/` exports lyric ordering, fingerprints, analysis schemas and the Subsonic client as `@kashi-koi/shared/*` subpath modules. Its exports point directly to TypeScript source, which Metro and `tsx` consume without a separate build. The client takes caller-created token and salt values. `getLyricsBySongId` supports an optional `enhanced: true` parameter for future server callers. Mobile keeps its existing request without that parameter.

`packages/core/` holds everything platform-neutral in the app: domain types, lyrics, review and fog logic, the zustand stores, Navidrome sync and session, the analysis client, the downloads queue and the Node tests for all of it. It exports `@kashi-koi/core/<path under src>` (for example `store/appStore`) plus `fixtures` for tests. Each platform installs what core calls into at start: `setLibraryDb` (the library cache), `setSecrets` (secret storage and random bytes), `setTranslator`, `setDownloadRuntime`, `setAnalysisRuntime` and `setDefaultAnalysisServer`, and it supplies the transport. `audio/playback` has the play rules every transport shares (source choice, played at half or 240 s, scrobbles, going offline). Mobile installs SQLite, SecureStore and expo-audio versions in `apps/mobile/src/app/_layout.tsx`. Core imports nothing from React Native or Expo.

`packages/design/` holds colors, font names, `tint`, `stepped` and `steppedPolygon` (the same pixel corners as a CSS `clip-path`), icon path data, the mascot sprite strips and a Tailwind v4 `@theme` generator (`npx tsx packages/design/scripts/tokens-css.ts <out.css>`). Fonts stay in `apps/mobile/assets/fonts/`.

## Web app

`apps/web/` is a client-only React DOM app (Vite, TanStack Router, Tailwind v4) that reuses `@kashi-koi/core` and `@kashi-koi/design` and looks like the iOS app: the same colors, fonts and pixel corners, phone layout under 1024px and a three-column desktop layout above it (ADR 0005).

```sh
npm run web          # dev server on http://localhost:5191
npm run web:build    # apps/web/dist
```

Song analyses come from the Kashi server in `kashiServerUrl` (`packages/core/src/analysis/fetcher.ts`); Settings can point elsewhere, and that server must send CORS headers. An https page can only reach an https Navidrome server, except on localhost. The library cache is IndexedDB (`src/platform/db.ts`), learning state and the session are localStorage. After changing the design tokens, run `npm run tokens-css -w @kashi-koi/web`. Vercel uses `apps/web` as the project root, with `vercel.json` for the SPA rewrite and asset caching.

## Install builds

Add this source in SideStore: `https://github.com/louismollick/kashi-koi/releases/download/ios-source/source.json`

It lists the latest `main` build plus one app per PR labeled `ios-build`. PR apps install side by side with main. Removing the label or closing the PR removes its app from the source. See `.github/workflows/sidestore.yml`.

The main app gets JS and asset changes as over-the-air updates. Each push to main publishes one; the app checks on launch, when it comes back to the foreground (at most every 10 minutes) and from Check for updates in Settings, never in Offline mode. A downloaded update runs from the next launch, or right away with Restart to update in Settings; an Update tag beside the settings button says one is waiting. SideStore only offers a new main build when native code changes, by the Expo fingerprint of the native project, or when `scripts/build-sidestore-ipa.sh` does. The app compares its runtime version with the `runtime.txt` of the `ios-main` release, and shows a SideStore tag instead when they differ, since that build's over-the-air updates have stopped. PR apps don't update over the air. Manifests reach the app through `apps/web/api/ios-update.ts`, because expo-updates needs a response header that GitHub release downloads can't send.

## Use

- Log in with your server URL, username and password. The app offers the Japanese to English language download, then syncs the library and checks songs for synced lyrics. Translation continues on the phone while the app is open, with the playing song and its queue first. Retry the language download in Settings.
- Home fits on one screen: your four newest songs (in Navidrome's own recently-added order), up to six mixes (the moods, then your biggest genre families), and four songs you've played a lot but haven't aced. On the first load each shelf holds its place with blank tiles until it can show its final songs: the song shelves within seconds, the mixes once every song's lyrics are checked. A mix opens a page listing every Energetic or Chill song, or every song in one genre family, with Play and Shuffle: genre tags group into families like Rock (rock, j-rock, hard rock) or Math & prog (math rock, progressive rock), listed in `packages/core/src/data/genreFamilies.ts`. Moods come from the files' MOOD tag, which liked-music-syncer writes from the audio; offline, mixes use downloaded songs only. Library shows artists, albums, songs, and your Navidrome playlists beside every mix (Mixes' "More ▶" opens that list). The Library's language menu picks which songs Library, Home and queues show: one language (Japanese by default), judged from each song's synced lyrics, only songs with No lyrics, or All songs.
- Play an album, artist, playlist or song. Long-press a song, album or artist to Play next or Add to queue. In the full player, drag Up next rows by their handle, long-press one to remove it, or Clear the rest. Repeat song in the song menu replays the playing song until you skip. The speed button in either player's header cycles 1x, 0.75x and 0.5x. The queue and position come back, paused, after a relaunch.
- Lyrics follow audio, including repeated lines, with the current line centred. Tap a line or drag the coral line above the player to seek. Audio continues in the background with lock-screen and headphone play, pause, seek, next and previous controls.
- REVIEW LATER adds the current Japanese line to your review list. UNDO lasts three seconds. Repeated chorus occurrences share one review entry.
- Turn on Translations in listen mode to show English translations and furigana. Quiz mode always shows furigana and asks you to choose a Line's translation in Meaning Match. Choices come from the same song and are shuffled. Unanswered Japanese lines pause at their end until you answer, then resume after 0.8 seconds. Settings offers Answer time: No limit, 10s, 5s, 3s or 0s to keep playing. A timed-out line counts as missed. The coral refresh button replays a stopped line; its Answer time starts again when the replay ends. Quiz mode keeps its layout during the intro before the first line. Lines without Japanese stay outside grading and review.
- Results shows missed Lines and their translations. Review groups due, new and due-later Lines by song; edit one to study a different Line of its song or remove it. A right answer schedules a Line one day out and doubles the gap each time; a wrong answer makes it due again. Review Lyrics plays each translated due Line's clip in the quiz layout, keeps each first answer, and moves on 0.8 seconds after you answer. Its play button resumes a paused clip or replays a finished one.
- Settings offers Sync library, Rescan lyrics and Log out. Sync library retries unchecked and failed songs. Rescan lyrics checks every song. Log out clears local account, library and learning state.

Song analyses are fetched and cached from https://kashi.louismollick.com, or the server URL saved in Settings. They group lines into sentences and supply contextual translations for learning. Without an analysis, each Japanese line is its own sentence and Apple translations remain the fallback. With an admin token saved in Settings, the song menu offers Analyze song and Re-analyze song. The server is documented in `apps/server/README.md`.

Translations and furigana are cached by Japanese text and survive Rescan lyrics. Apple translates each Line without the rest of the song; translations and dictionary readings can miss what is sung. The Simulator uses `EN: <Japanese text>` translations with the native furigana tokenizer. Real translations and language downloads require a phone.

Playlists are read-only. Songs with synced Japanese lyrics can be downloaded for offline use from the song menu or Settings; Offline mode then limits browsing and queues to downloaded songs (ADR 0004). Node tests use translated fixtures and an injected translator, without loading native modules.
