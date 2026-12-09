# remember-me-web

Frontend of remember.me ("The Living Wall"). Product brief: claude.ai project "remember.me", `claude/brief.md`; redesign log and past decisions: `claude/redesign.md` there. The API is the sibling repo `../remember-me-api`.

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
- After a deploy, add a few lines to `claude/redesign.md` in the claude.ai project if that tool is available; otherwise tell the owner what to note.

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
- Panels: one at a time. Phone: controls in the bottom dock, panels as bottom sheets.
- Motion: everything that moves stops when Effects is off or the system asks for reduced motion (`still()`); sound still plays.
- Sound: optional (`rm.wall.sound`). The heart has one voice (`heartVoice`), never two beats on top of each other, silent in a hidden tab. Purchase sounds (`ceremonySound`) play unless the visitor muted the heart.

## Where things are

- `app/pages/index.vue` — the wall page: panels, search, sound switch, purchase flight from `?n=…&mine=1`.
- `app/components/WallCanvas.vue` — the wall: state, drawing loop (`draw`), input, the heart's reactions (hover, tap, hold → explosion), flights (`flyTo`, `stepFlight`) and the purchase finale (three taps on the cell: `stepSync`, `syncTap`, `drawSync`).
- `app/canvas/sound.ts` — Web Audio recipes. The component decides when a sound may play (`audioCtx`, `ceremonyCtx`, `heartVoice`).
- `app/canvas/motion.ts` — easing and flight pacing (`cruise`, `smooth`, `wayScale`, `wayAt`, `beatShape`); `tests/motion.test.ts`.
- `app/canvas/art.ts` — colours, bitmaps, pure drawing helpers (`BLOOD`, `PIXEL_FONT`, `roundRectPath`, `pixelPlate`, gift box, drop, sleeping little heart, congratulation plate).
- `app/components/WallControls.vue` (sound + settings), `RecentFeed.vue` (Live tab), `UiIcon.vue`, `HeartArt.vue`.
- `app/shared/` — logic shared with tests and the API (`wall.ts`, `flight.ts`, `vessels.ts`, `heartbeat.ts`, `tiers.ts`, `tags.ts`, `pixelIcons.ts` …).
- `app/assets/main.css` — tokens and primitives.

## Known open items

- API `story.ts` (story card) still has the old zone colours: a separate API deploy, with the owner's yes.
- CORS of the API for `localhost:3000` is not checked.

## When working from claude.ai instead of the console

There is no shell on the owner's computer there: clone the repo in the cloud, edit there, write files back to `C:\Users\Ramiraz\Desktop\proj\remember-me-web` as CRLF (`sed 's/$/\r/'`), and use REST for PRs (`gh api repos/ramirkolesnik/remember-me-web/pulls`, then `gh api -X PUT …/pulls/N/merge -f merge_method=squash`; GraphQL is blocked). If a browser check is really needed, use a new tab, never the owner's; a hidden pane throttles `requestAnimationFrame` (patch it with `setTimeout`, then hop routes via `document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router` so the wall remounts); the wall's dev state is on `canvas.__vueParentComponent` → `WallCanvas` → `setupState`.
