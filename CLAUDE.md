# remember-me-web

Frontend of remember.me. The product brief lives in the claude.ai project "remember.me" (`claude/brief.md`); the redesign log and decisions in `claude/redesign.md`.

- Nuxt 4, `app/` is the source dir. Vue 3 Composition API with `<script setup lang="ts">` only.
- No UI framework, no Tailwind: styles are scoped CSS plus tokens in `app/assets/main.css`.
- Wall rules are in `app/shared/wall.ts` and must stay identical to `src/domain/wall.ts` in `remember-me-api`. Change both together, with tests (`npm test`).
- The site is static (GitHub Pages). Do not add server routes; everything server-side belongs to the API repo.
- UI copy is English.

## Working with the owner

- **Never merge to `main` without the owner's explicit yes.** A merge is a deploy (Pages; the API on Render runs migrations on start). "Commit / push" = a branch from `main`, commit, push the branch. "Deploy / ship / merge" = PR via REST (`gh api repos/ramirkolesnik/remember-me-web/pulls`; GraphQL is blocked) → squash merge (`gh api -X PUT …/pulls/N/merge -f merge_method=squash`) → wait for the Actions run on `main` → check https://ramirkolesnik.github.io/remember-me-web/.
- The owner runs `npm run dev` on Windows in `C:\Users\Ramiraz\Desktop\proj\remember-me-web` (demo data, no API). Their files are CRLF, the repo is LF: write files there as CRLF (`sed 's/$/\r/'`).
- `npm test` (`node --test tests/*.test.ts`) before every PR. Tests import with relative `.ts` paths, so pure code lives outside `.vue` files.
- Visual checks of animations: the owner usually looks himself; check in the browser only when asked or when a bug cannot be seen otherwise. Use a new tab, never the owner's.
  - A hidden browser pane throttles `requestAnimationFrame`: patch it with `setTimeout`, then hop routes with `document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router` so the wall remounts.
  - Dev state of the wall: `canvas.__vueParentComponent` up to `WallCanvas`, `.setupState` (`s`, `cx`, `cy`, `flight`, `flight.sync`, `syncCell`, `syncTap`).
  - The purchase flight and finale: `/?n=<number>&mine=1`.

## Where things are

- `app/components/WallCanvas.vue` — the wall: state, drawing loop (`draw`), input, the heart's reactions, flights (`flyTo`, `stepFlight`) and the purchase finale (`stepSync`, `drawSync`).
- `app/canvas/sound.ts` — Web Audio recipes (stethoscope beat, blast, drop, fanfare, finale beat and chime). The component decides when sound may play (`audioCtx`, `ceremonyCtx`, `heartVoice`).
- `app/canvas/motion.ts` — easing and flight pacing (`cruise`, `smooth`, `wayScale`, `wayAt`, `beatShape`); tested in `tests/motion.test.ts`.
- `app/canvas/art.ts` — colours, bitmaps and pure drawing helpers (`BLOOD`, `PIXEL_FONT`, pixel corners `roundRectPath` / `pixelPlate`, the gift box, the drop, the sleeping little heart, the congratulation plate).
- `app/shared/` — logic shared with tests and the API (`wall.ts`, `flight.ts`, `vessels.ts`, `heartbeat.ts`, `tiers.ts`, `pixelIcons.ts` …).
