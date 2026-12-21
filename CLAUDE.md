# remember-me-web

Frontend of remember.me ("The Living Wall"). Product brief: `../docs/brief.md`; redesign log and past UI decisions: `../docs/redesign.md`; backlog: `../docs/backlog.md`. The API is the sibling repo `../remember-me-api`; workspace overview, files shared with it and cross-repo rules: `../CLAUDE.md`.

- Nuxt 4, `app/` is the source dir. Vue 3 Composition API with `<script setup lang="ts">` only.
- No UI framework, no Tailwind: styles are scoped CSS plus tokens in `app/assets/main.css`.
- Wall rules are in `app/shared/wall.ts` and must stay identical to `src/domain/wall.ts` in `remember-me-api`. Change both together, with tests in both repos.
- The site is static (GitHub Pages). Do not add server routes; everything server-side belongs to the API repo.
- UI copy is English. Talk to the owner in Russian, short and to the point.

## Rules that matter

- **Never merge to `main` without the owner's explicit yes** ("вливай", "деплой", "выкати"). A merge is a deploy: Pages for this repo; in the API, Render runs migrations on start. Same rule for `remember-me-api`.
- "Коммить / пушь" = a branch from `main`, commit, push the branch. Nothing more.
- "Деплой" = `npm test` → PR (`gh pr create`) → squash merge (`gh pr merge --squash --delete-branch`) → wait for the Actions run on `main` (`gh run watch`) → check https://ramirkolesnik.github.io/remember-me-web/.
- Run `npm test` (`node --test tests/*.test.ts`) before every PR. Tests check icons and zone colours: when you change an icon or a zone colour, update `tests/pixelIcons.test.ts` / `tests/filter.test.ts` in the same change.
- Pure logic lives in `.ts` files outside `.vue` (tests import them with relative `.ts` paths) and gets a test.
- After a deploy, add a few lines to `../docs/redesign.md` (UI work) or the matching doc, and tick the item off in `../docs/backlog.md`.

## How we work

- The owner runs `npm run dev` himself (http://localhost:3000, demo data, no API needed) and checks animations and looks himself. Do not try to verify animations in a browser unless asked; say what to look at instead (purchase flight and finale: `/?n=<number>&mine=1`).
- One feature per chat. Several tweaks in one message are welcome; do them together.
- Design options to choose from: 2–3, described in words first; build a prototype only of the one picked.
- Read only the part of a file you need (`WallCanvas.vue` is ~2500 lines): find it with grep first.
- Windows: the owner's working copy is CRLF; keep the files' existing line endings.

## Design rules

- Colours: accent `--accent` `#CF312A`, hover `#E0453A`, `--accent-ink` `#EE6A55`, `--heart` `#E5453A`; wall `#140B0F`, around it `#07050A`. Zones (`shared/tiers.ts`): Chambers `#CF312A`, Arteries `#4D8BFF`, Veins `#3FBF7A`, Capillaries `#C9C3C6`.
- Type: Doto (800, the pixel font) only for numbers and our own headings from 15–16 px; everything people write is Inter.
- Pixel corners only, from the tokens `--px-card` / `--px-soft` / `--px-round` / `--px-small` (each with `-in` / `-ring`); a ring is a `::before` with `clip-path`, and that element needs `isolation: isolate`. On canvas: `roundRectPath` / `pixelPlate` from `app/canvas/art.ts`.
- No shadows. Coloured glows are "Effects" and go off with that switch.
- Icons: Pixelarticons via `UiIcon` and `shared/pixelIcons.ts` (12 px uses the `SMALL_ICONS` bitmaps).
- Panels: one at a time. Wide screens: a leather folio by the right edge with its cloth bookmarks sticking out; phone: the bookmarks, the gift and Immortalize along the bottom edge, the panel a sheet from the bottom. Sound and settings: the leather belt in the corner.
- Motion: everything that moves stops when Effects is off or the system asks for reduced motion (`still()`); sound still plays.
- Sound: optional (`rm.wall.sound`). The heart has one voice (`fx.voice` in `canvas/heartFx.ts`), never two beats on top of each other, silent in a hidden tab. Purchase sounds (`ceremonySound`) play unless the visitor muted the heart.

## Where things are

- `app/pages/index.vue` — the wall page: the layout (wall, header, Find, panels, controls, one card) wired to composables: `usePanels` (what is open, one at a time: panel, the belt's settings, cards, Find, toast; Esc), `useWallFilter` (the yellow light: tag, country, My frames; pure rules in `shared/lit.ts`), `useMine` (the visitor's frames), `useWallSettings` (zones, effects, sound), `useWallFlights` (flights to frames, the purchase finale from `?n=…&mine=1`, `?tour=`, `?community=`; `WallHandle` = what WallCanvas exposes), `useUnwrapped` (gifts opened while the wall is open), `usePurchase` (the purchase book over the wall, `?buy=`). Pure rules of the page (Esc order, query parsing): `shared/wallPage.ts`; `tests/wallPage.test.ts`.
- `app/components/WallCanvas.vue` — the wall: state, drawing loop (`draw`), and what taps and presses mean.
- `app/canvas/heartFx.ts` — the heart's reactions and voice: `createHeartFx(deps)` → `fx` with the state (`lastBeat`, `hover`, `hold`, `waves`, `bloods`, `drops`, `boom`, `joy`, `stir`) and `fx.step(now)` once a frame (beats due, eased glow, shake, pump), `pointerOnHeart`, `press` / `release` (tap, hold → explosion), `celebrateAt`, `voice` (one voice, never two beats at once), ceremony sounds (`dropSound`, `fanfare`, `ceremonyThump`, `chime`), `clear()` for effects off; `tests/heartFx.test.ts`.
- `app/canvas/flight.ts` — the flight to a frame: `createFlights(deps)` → `flights` with `flight` / `arrival`, `flyTo`, `step(now)` once a frame (moves the camera; hands over to the game at the end of a purchase via `deps.game`, i.e. `canvas/finale.ts`), `skip`, `land` (the game is over), `onKey` / `onPress` (skip), `finaleState`; `planFlight` (phases, zooms, the game's view). Drawn by `layers/flight.ts` (`drawFlight`); `tests/canvasFlight.test.ts`.
- `app/canvas/finale.ts` — the purchase finale, "wake the heart" (three taps on the cell): `createFinale(deps)` → `game` with `step(flight, now)` (zoom out to the whole way, beats, blood back, auto-finish, zoom in, then `flights.land`), `tap`, `hit(px, py)`, `live`; `SyncState` (rides on `Flight.sync`), `cellBox`. Drawn by `layers/finale.ts` (`drawFinale`, on top of everything); `tests/finale.test.ts`.
- `app/canvas/sound.ts` — Web Audio recipes. `heartFx.ts` decides when a sound may play.
- `app/canvas/camera.ts` — the view (`cam`: center cell, cell size, canvas size) and pure functions on it: `toCell`, `zoomAt`, `pinTo` (pinch), `panBy`, `centerOn`, fits (`heartFitPx`, `fitSquarePx`, `boxView`), `visibleCells`, zoom limits; `tests/camera.test.ts`.
- `app/canvas/input.ts` — pointers, wheel and keys → gestures on the camera: `createGestures(cam, handlers)` tracks fingers (pan, pinch, tap) and asks the component what a press, a press moving (`pressMove`: heart hold) and a release mean; `wheelGesture`, `keyGesture`; `tests/input.test.ts`.
- `app/canvas/chunks.ts` — the frames by chunk of 64×64 cells: `indexFrames` (chunks, `byId`), `framesNear(index, scene)` (only the chunks on screen; drawFrames walks these when zoomed in), `changedChunks`. `app/canvas/tiles.ts` — the far view in pictures: below `SQUARE_PX` (6 px, frames are plain squares) each chunk is drawn once into a tile at a zoom level (`LEVELS`, ×1.25 apart) and laid down each frame; a tile is redrawn only when its frames, the filter or the level change. Live frames (selected, new, the flight's) are left out and drawn by drawFrames over them. `tests/chunks.test.ts`. The load test (`?demo=200000&bench`, `canvas/bench.ts`) also times draw() by layer (`lap(name)` calls in draw()).
- `app/canvas/photos.ts` — lazy photo loading and cache: `createPhotos(onLoaded)`, `photos.get(url)` returns the image once it is ready, else null (a failed photo is not asked for again); `tests/photos.test.ts`.
- `app/canvas/layers/` — `draw()`'s layers, each a function `drawX(ctx, scene, input)` that only reads: `scene.ts` (`makeScene(cam, open, beat, calm)`: cell → px, visible cells, open area and heart in px; `clipOpen`/`clipClosed`, `LOCKET`, `boxOf`), `grid.ts` (`drawGround`, `drawClosed`, `drawVessels`, `drawFence`, `drawEdge`; `openArea`, `VESSELS`), `frames.ts` (`drawFrames` → the new frames to light, `drawFresh`), `overlays.ts` (`drawHints`: suggested cells, filter rims; `drawMarks`: lit zone, closed-ring labels, ghost), `waves.ts` (`collectRings` → `drawRings`, `drawSplashes`: the beat, taps' waves, new frames' pulses), `heart.ts` (`drawHeart`, `drawLocket`, `drawFall`, `drawBlood`, `drawDrops`, `drawBoomFlash`, `drawHoldEdge`), `communities.ts` (`drawCommunities`), `ceremony.ts` (`drawCeremony`, `drawJoy`). The effects' state lives in `heartFx.ts` (waves, blood, drops) and the component (pulses of new frames); the component drops what is spent with `prune(list, xSpent)` from `scene.ts`. `tests/layers.test.ts`.
- `app/canvas/motion.ts` — easing and flight pacing (`cruise`, `smooth`, `wayScale`, `wayAt`, `beatShape`); `tests/motion.test.ts`.
- `app/canvas/art.ts` — colours, bitmaps, pure drawing helpers (`BLOOD`, `PIXEL_FONT`, `roundRectPath`, `pixelPlate`, gift box, drop, sleeping little heart, congratulation plate).
- `app/components/WallPanel.vue` — the panels (Live · Countries · Communities · Prices): a leather folio like Find's, its cloth bookmarks on its left edge (a phone: a sheet from the bottom, the bookmarks along its top edge next to the gift and the red Immortalize tab). Closed, it waits past the edge of the screen and only the bookmarks show; another bookmark turns the page; as tall as its page. `WallControls.vue` — the corner's leather belt: two pewter bosses (the heart's sound, the settings) and the settings' small folio with levers (Zones, Effects). Art and sizes: `canvas/folio.ts` (`panelLayout`, `panelHeight`, `panelGeo`, `paintSheet`, `paintBelt`, `roundBoss`); `tests/folio.test.ts`. The tabs: `RecentFeed.vue` (Live), `WallCountries.vue`, `WallCommunities.vue`, `WallStats.vue` (Prices); their bars are ribbons in grooves (`PixelBar.vue`).
- `app/components/UiIcon.vue`, `HeartArt.vue`.
- `app/shared/` — logic shared with tests and the API (`wall.ts`, `flight.ts`, `vessels.ts`, `heartbeat.ts`, `tiers.ts`, `tags.ts`, `pixelIcons.ts` …).
- `app/assets/main.css` — tokens and primitives.
- `app/composables/` — `useApi.ts` (every API endpoint as a typed call: `api.wall.cells()`, `api.me.profile()` …, types from `shared/api.ts`, the contract shared with the API; `live` is false without `NUXT_PUBLIC_API_BASE`, then the site uses demo data), `useWall.ts` (the wall loads light from `GET /wall/cells` — columns, no notes — through `fromCells` in `shared/frames.ts`, where `fromApi` lives too; such frames carry `light: true`), `useFrameDetail.ts` (the card's frame whole: fetches the note of a light frame by id), `useLive.ts` (one poll of `/wall/live` per tab: prices, Live feed, unwrapped gifts, countries, communities' top), `usePricing.ts`, `useReserve.ts` (hold → checkout), `useProfile.ts`, `useCommunities.ts`, `useCountries.ts`, `useDraft.ts` (purchase form draft, kept in sessionStorage), `usePhotoUpload.ts` (the draft's photo: crop, upload, moderation errors), `usePurchase.ts` (the purchase book's state: mode, spot, rings, folding to the wall, pay), `useLegacyBuy.ts` (old `/immortalize` links → `/?buy=`). Pure rules of the purchase (name, note, photo file, `spotProblem`: can a cell be bought now): `shared/draft.ts`; `tests/draft.test.ts`.
- `app/components/PurchaseBook.vue` — the purchase: a pixel-art book over the wall, opened by `/?buy=me|gift|1` (plus `at`, `near`, `join`, `cancelled`; build links with `buyLink()` from `shared/buy.ts`). Tab Immortalize, bookmarks For me / Gift, steps as pages (For me: details → spot → pay; Gift: spot → pay) that turn; "Pick the exact cell on the wall" folds the book into a ribbon while WallCanvas is in placing mode. Art, layout (`bookLayout`: the art pixel snapped to device pixels; a phone shows one page, as tall as its text needs) and the page turn: `canvas/book.ts`. URL scheme, steps, turn direction, `numberRuns`: `shared/buy.ts`. Numbers in the book are Inter through `NumText.vue` (the pixel font's 5 looks like an S). `tests/book.test.ts`, `tests/buy.test.ts`.
- `app/components/FindPalette.vue` — Find (⌘K; opened by the leather strap in the header, `FindStrap.vue`): a small leather folio in the book's style, as tall as its words, the list scrolling inside when the screen is short. What is lit up shows as the book's red ribbon under the header (`FilterPill.vue`). Art, sizes and sprites: `canvas/folio.ts` (`folioLayout`: the art pixel snapped like the book's; `paintCover`, `paintFolioPages`, `paintStrap`, `spritePaths`); the tags' 7×7 pixel glyphs: `shared/glyphs.ts` + `TagGlyph.vue`; a frame's zone and tags: `framePills` in `shared/tags.ts`. `tests/folio.test.ts`, `tests/glyphs.test.ts`.
- Other pages: `pages/immortalize/` (`index.vue` and `spot.vue` only send old links into the book; `done.vue` is where the API brings the buyer back after paying), `pages/gift/`, `pages/me.vue` (My frames, owner key), `pages/p/` (profiles), `pages/f/[n].vue` (frame link → wall).
- `tests/` — `node --test`, one file per `shared/` or `canvas/` module.
- Build: `npx nuxt generate`; the Pages workflow sets `NUXT_APP_BASE_URL=/remember-me-web/` and `NUXT_PUBLIC_API_BASE` (Render). Static only: no server routes.

## Known open items

- API `story.ts` (story card) still has the old zone colours: a separate API deploy, with the owner's yes.
- The API allows `http://localhost:3000` in CORS by config, but a local run against the Render API has not been tried.
