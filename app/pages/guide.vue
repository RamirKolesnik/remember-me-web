<script setup lang="ts">
import { CHAPTERS, chapterOf, chapterTitle, GUIDE_PARTS, guideLink, PRICE_STEPS, readingAt, ringRows, type ChapterId } from '~/shared/guide'
import { GUIDE, type GuideLayout } from '~/canvas/guide'
import { buyLink } from '~/shared/buy'
import { COMMUNITY_THRESHOLD } from '~/shared/community'
import { meLink, SEAL_ORDER, SEAL_WORDS } from '~/shared/profileBook'
import { ranksLink } from '~/shared/ranks'
import { formatUsd, HEART_PRICE_FROM, NAME_MAX, NOTE_MAX, WALL_SIZE } from '~/shared/wall'

// The guide (28.12.2026, the owner's pick of three): what can be done on the
// site, with pictures, how the wall works and its rules, on one long scroll of
// parchment (GuideScroll.vue). The chapters and what comes from the wall's
// rules: shared/guide.ts; the pictures: canvas/guideArt.ts. Links to a chapter:
// guideLink('community'). Say here only what the site already does.
const DESCRIPTION = 'How The Living Wall works: claim a cell, give one as a gift, start a community. Prices, rules, privacy and what forever means.'
useHead({
  title: 'The guide — The Living Wall',
  meta: [{ name: 'description', content: DESCRIPTION }],
  // The prerendered page wakes up without its hash (as pages/me.vue): noted before that.
  script: [{ key: 'rm-guide-hash', innerHTML: 'window.__rmGuideHash = location.hash' }],
})
// Effects switched off on the wall stand still here too.
useWallSettings()

const rings = ringRows()
const fmt = (n: number) => n.toLocaleString('en-US')
const parts = GUIDE_PARTS.map((p) => ({ ...p, chapters: CHAPTERS.filter((c) => c.part === p.id) }))
/** A picture beside the words; on a phone as wide as they are. */
const beside = (lay: GuideLayout) => (lay.phone ? lay.words : GUIDE.picture)

// ---- where the reader is ----
const reading = ref<ChapterId | null>(null)
/** Past the contents: a narrow screen gets a way back to them. */
const past = ref(false)
let raf = 0
function look() {
  raf = 0
  const tops = CHAPTERS.map((c) => ({ id: c.id, top: document.getElementById(c.id)?.getBoundingClientRect().top ?? Infinity }))
  const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
  reading.value = end ? CHAPTERS.at(-1)!.id : readingAt(tops, window.innerHeight * 0.4)
  past.value = (document.getElementById('contents')?.getBoundingClientRect().bottom ?? 1) < 0
}
const wake = () => { if (!raf) raf = requestAnimationFrame(look) }

// ---- a link to a chapter ----
const route = useRoute()
let asked: ChapterId | null = null
/** Esc puts the guide away, like everything else on the site. */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented) void navigateTo('/')
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  const w = window as { __rmGuideHash?: string }
  asked = chapterOf(route.hash) ?? chapterOf(w.__rmGuideHash ?? '') ?? chapterOf(window.location.hash)
  w.__rmGuideHash = undefined
  window.addEventListener('scroll', wake, { passive: true })
  window.addEventListener('resize', wake)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', wake)
  window.removeEventListener('resize', wake)
})
async function onReady() {
  wake()
  await nextTick()
  const el = asked && document.getElementById(asked)
  if (!el) return
  el.scrollIntoView()
  // The fonts move the words a little when they come: once more, unless the reader has moved on.
  const at = window.scrollY
  await document.fonts?.ready
  await nextTick()
  if (Math.abs(window.scrollY - at) < 4) el.scrollIntoView()
}
</script>

<template>
  <div class="gd">
    <SiteHeader />
    <main>
      <GuideScroll @ready="onReady">
        <template #side="{ lay }">
          <nav v-if="lay.marks" class="gd__marks" aria-label="Chapters">
            <template v-for="p in parts" :key="p.id">
              <NuxtLink
                v-for="c in p.chapters"
                :key="c.id"
                :to="guideLink(c.id)"
                class="gd__mark"
                :class="{ 'gd__mark--on': reading === c.id }"
                :aria-current="reading === c.id ? 'true' : undefined"
              >{{ c.mark }}</NuxtLink>
              <i class="gd__marks-gap" aria-hidden="true" />
            </template>
          </nav>
        </template>

        <template #default="{ lay }">
          <article class="gd__words" :class="{ 'gd__words--phone': lay.phone }" :style="{ '--pic': GUIDE.picture, '--gap': GUIDE.gap }">
            <header class="gd__head">
              <h1 class="gd__title">The Guide</h1>
              <p class="gd__lead">What you can do on The Living Wall, how it works, and its rules.</p>
            </header>

            <nav v-if="!lay.marks" id="contents" class="gd__contents" aria-label="Contents">
              <div v-for="p in parts" :key="p.id">
                <h2 class="gd__contents-part">{{ p.title }}</h2>
                <ul>
                  <li v-for="c in p.chapters" :key="c.id"><NuxtLink :to="guideLink(c.id)">{{ c.title }}</NuxtLink></li>
                </ul>
              </div>
            </nav>

            <!-- What you can do. -->
            <section id="wall" class="gd__ch">
              <GuidePicture id="heart" :w="lay.words" alt="The heart in the middle of the wall, a beat running out over the frames around it" />
              <h2 class="gd__h">{{ chapterTitle('wall') }}</h2>
              <p>The wall is {{ fmt(WALL_SIZE) }} cells wide and {{ fmt(WALL_SIZE) }} cells tall. A cell holds one person: a photo, a name and a few words. In the middle is a heart, and it beats faster when more people join.</p>
              <div class="gd__row">
                <GuidePicture id="frame" :w="beside(lay)" alt="One frame raised off the wall in a pewter border" />
                <dl class="gd__do">
                  <div><dt>Move</dt><dd>Drag the wall. Zoom with the wheel, or pinch.</dd></div>
                  <div><dt>Open a frame</dt><dd>Press it. Its card shows the photo, the name and the words.</dd></div>
                  <div><dt>Touch the heart</dt><dd>It answers with a beat. Hold it, and it beats harder.</dd></div>
                  <div><dt>Go back</dt><dd>The logo at the top brings you back to the heart.</dd></div>
                </dl>
              </div>
              <p>The belt in the corner has the heart’s sound and two switches: Zones colours the rings by price, Effects turns the movement on and off.</p>
            </section>

            <section id="find" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('find') }}</h2>
              <div class="gd__row gd__row--flip">
                <GuidePicture id="find" :w="beside(lay)" alt="A number typed into Find, and a pillar of light over that frame" />
                <div>
                  <p>Press the search at the top{{ lay.phone ? '' : ', or Ctrl K (⌘ K on a Mac),' }} and type what you know:</p>
                  <ul class="gd__list">
                    <li><b>A number</b>, like #4,812: the wall flies you to that frame.</li>
                    <li><b>A country or a tag</b>: all its frames light up.</li>
                    <li><b>A community</b>: you fly to where it grows.</li>
                  </ul>
                  <p>The cross on the red ribbon puts the light out{{ lay.phone ? '' : ', and so does Esc' }}.</p>
                </div>
              </div>
              <p>The bookmarks at the edge of the wall open four more pages: <b>Live</b> with the newest frames, <b>Countries</b>, <b>Communities</b> and <b>Prices</b>.</p>
            </section>

            <section id="claim" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('claim') }}</h2>
              <div class="gd__row">
                <GuidePicture id="deed" :w="beside(lay)" alt="The deed on its scroll, signed and sealed with red wax" />
                <ol class="gd__steps">
                  <li><b>Pick a cell.</b> Press a free one, then “Claim this spot”. Or press “Immortalize yourself” and choose a ring.</li>
                  <li><b>Fill in the deed.</b> Your name, a photo and, if you like, a few words. Sign it.</li>
                  <li><b>Pay.</b> The cell is held for you for 15 minutes.</li>
                  <li><b>Watch it land.</b> The deed gets its seal and your frame drops into its cell.</li>
                </ol>
              </div>
              <p>Every frame gets a number, its heartbeat. Numbers go in the order people pay, so nobody can choose one.</p>
              <p class="gd__note"><b>Look twice before you pay.</b> The photo, the name and the words can’t be changed afterwards. A name has up to {{ NAME_MAX }} characters, the words up to {{ NOTE_MAX }}.</p>
              <p><NuxtLink :to="buyLink()" class="gd__go">Claim a cell</NuxtLink></p>
            </section>

            <section id="gift" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('gift') }}</h2>
              <div class="gd__row gd__row--flip">
                <GuidePicture id="gift" :w="beside(lay)" alt="A sealed chest in a cell of the wall; it opens, and somebody’s photo is in it" />
                <ol class="gd__steps">
                  <li><b>Choose the gift.</b> Press “Gift this spot” on a free cell, or the gift button on the wall, and pay.</li>
                  <li><b>Get the link.</b> A sealed chest takes the cell until it is opened.</li>
                  <li><b>Send it.</b> They open the chest and add their own photo, name and words.</li>
                </ol>
              </div>
              <p>The chest waits as long as it has to. Until it is opened, its link is in your profile, under Gifts. Whoever has the link can open the chest, so send it to one person only.</p>
              <p>The wall never shows who gave a frame to whom.</p>
              <p><NuxtLink :to="buyLink({ gift: true })" class="gd__go">Give a cell</NuxtLink></p>
            </section>

            <section id="share" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('share') }}</h2>
              <div class="gd__row">
                <GuidePicture id="share" :w="beside(lay)" alt="A frame’s card on a phone, hearts rising beside it" />
                <div>
                  <p>When your frame is on the wall, a postcard slides out: a tall picture made for stories. Share it, download it or copy your link.</p>
                  <p>The link opens the wall and flies to your frame.</p>
                  <p>You can come back for the postcard at any time: open your profile, then Frames, and press Share.</p>
                </div>
              </div>
            </section>

            <section id="key" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('key') }}</h2>
              <div class="gd__row gd__row--flip">
                <GuidePicture id="key" :w="beside(lay)" alt="A portrait in a pewter frame, and a key" />
                <div>
                  <p>There are no accounts and no email. Your browser keeps a secret key, and your frames, seals and gifts belong to it.</p>
                  <p>Your profile makes itself with your first frame. You can change its name, its @handle, its photo and the line about you.</p>
                  <p>To open it on another device, copy your key and paste it there.</p>
                </div>
              </div>
              <p class="gd__note"><b>Save your key.</b> If you clear this browser and have no copy, your frames stay on the wall, but we can’t give you your profile back. Never show the key to anyone: whoever has it is you.</p>
              <p><NuxtLink :to="meLink()" class="gd__go">Open your profile</NuxtLink></p>
            </section>

            <section id="community" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('community') }}</h2>
              <div class="gd__row">
                <GuidePicture id="community" :w="beside(lay)" alt="Frames settle around one frame until the group gets a pewter border and its own seal" />
                <ol class="gd__steps">
                  <li><b>Share your frame</b> and ask people to settle by it. On its card they press “Claim a spot nearby”.</li>
                  <li><b>Let it grow.</b> A new frame counts when it touches yours or one that already belongs.</li>
                  <li><b>Name it.</b> With {{ COMMUNITY_THRESHOLD + 1 }} people around you a charter unrolls. Give the community a name and a picture, and sign.</li>
                </ol>
              </div>
              <p>From far away a community shows on the wall as one picture. Anyone can join: open its card and press “Join this community”, or buy a cell that touches it and tick “Settle with” on the deed.</p>
              <p>A frame belongs to one community only. Gifts don’t join communities.</p>
            </section>

            <!-- How it works. -->
            <section id="prices" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('prices') }}</h2>
              <div class="gd__row gd__row--flip">
                <GuidePicture id="rings" :w="beside(lay)" alt="The whole wall from above: four square rings around the heart, to scale" />
                <div>
                  <p>The wall has four rings. The closer a ring is to the heart, the more a cell costs.</p>
                  <p>Each ring has {{ PRICE_STEPS }} prices. Every time another fifth of the ring is sold, the price goes up one step. It never goes down.</p>
                </div>
              </div>
              <table class="gd__table">
                <thead><tr><th>Ring</th><th>From</th><th>Up to</th><th>On sale</th></tr></thead>
                <tbody>
                  <tr v-for="r in rings" :key="r.id">
                    <th scope="row"><i :style="{ background: r.color }" aria-hidden="true" />{{ r.name }}</th><td>{{ r.from }}</td><td>{{ r.to }}</td><td class="gd__opens">{{ r.opens }}</td>
                  </tr>
                </tbody>
              </table>
              <p>The wall opens from the heart outwards, so the first people stand close together. The heart itself goes to one person, by arrangement, from {{ formatUsd(HEART_PRICE_FROM * 100) }}.</p>
            </section>

            <section id="seals" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('seals') }}</h2>
              <p>Some frames carry wax seals under their card. A seal can’t be bought on its own: it comes with the number or the place.</p>
              <ul class="gd__seals">
                <li v-for="id in SEAL_ORDER" :key="id">
                  <PixelSprite :sprite="{ kind: 'wax', id }" />
                  <span><b>{{ SEAL_WORDS[id].label }}</b>{{ SEAL_WORDS[id].title }}</span>
                </li>
              </ul>
              <p>Press a seal on a card, and every frame that has it lights up on the wall. Your own are in your profile, under Seals.</p>
            </section>

            <section id="ranks" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('ranks') }}</h2>
              <p>The book keeps three rankings: countries by their frames, communities by their members, buyers by their points.</p>
              <p>Points come from the ring a frame is in, whatever it cost:</p>
              <ul class="gd__points">
                <li v-for="r in rings" :key="r.id"><i :style="{ background: r.color }" aria-hidden="true" /><span>{{ r.name }}</span><b>{{ r.points }}</b></li>
              </ul>
              <p>Between two buyers with the same points, the one who got there first stands higher. Gifts give points to nobody.</p>
              <p><NuxtLink :to="ranksLink()" class="gd__go">See the ranks</NuxtLink></p>
            </section>

            <!-- The rules. -->
            <section id="content" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('content') }}</h2>
              <p>Anyone may open the wall, children too. So:</p>
              <div class="gd__two">
                <div>
                  <h3 class="gd__sub">Welcome</h3>
                  <ul class="gd__ticks">
                    <li>Your own photo</li>
                    <li>Someone who agreed to be here</li>
                    <li>A pet, a place or a drawing of yours</li>
                    <li>Your words, in any language</li>
                    <li>An @handle in your words</li>
                  </ul>
                </div>
                <div>
                  <h3 class="gd__sub">Not allowed</h3>
                  <ul class="gd__ticks gd__ticks--no">
                    <li>Someone’s photo without their consent</li>
                    <li>Pretending to be somebody else</li>
                    <li>Nudity, sexual content or gore</li>
                    <li>Hate, threats or bullying</li>
                    <li>Links and advertising</li>
                    <li>Anything illegal</li>
                  </ul>
                </div>
              </div>
              <p>The same rules hold for profiles and communities.</p>
              <p><b>See something wrong?</b> Every frame’s card has a small flag. Press it to report the frame.</p>
              <p><b>A frame that breaks the rules can be hidden.</b> Then nobody sees its photo, name or words, and its cell is not sold again.</p>
            </section>

            <section id="privacy" class="gd__ch">
              <h2 class="gd__h">{{ chapterTitle('privacy') }}</h2>
              <p>The wall is public. Everybody can see:</p>
              <ul class="gd__list">
                <li><b>Your frame</b>: the photo, the name, the words, its number, its cell and the month it came.</li>
                <li><b>Your country</b>: its flag is next to your name in Live, and your frame lights up with it. We work it out from your internet address when you buy a cell or open a gift.</li>
                <li><b>Your profile</b>, with all the frames that belong to your key.</li>
                <li><b>Your community</b>, if your frame is in one.</li>
              </ul>
              <p>The wall never shows your key. The signature on the deed never leaves your browser.</p>
              <p class="gd__small">This product includes GeoLite2 data created by MaxMind, available from <a href="https://www.maxmind.com" rel="noopener">maxmind.com</a>.</p>
            </section>

            <section id="forever" class="gd__ch gd__ch--last">
              <GuidePicture id="seal" :w="68" class="gd__wax" alt="A seal of red wax with the wall’s heart in it" />
              <h2 class="gd__h">{{ chapterTitle('forever') }}</h2>
              <ul class="gd__list">
                <li><b>You pay once.</b> There is no subscription and nothing to renew.</li>
                <li><b>Your cell stays yours.</b> It is never sold again or given to somebody else.</li>
                <li><b>Your number stays yours.</b> #4,812 will always be #4,812.</li>
                <li><b>Everybody gets the same frame.</b> A bigger or brighter one can’t be bought. Only the place is different.</li>
              </ul>
              <p class="gd__end"><NuxtLink to="/" class="gd__go gd__go--red">Back to the wall</NuxtLink></p>
            </section>
          </article>
        </template>
      </GuideScroll>
    </main>
    <NuxtLink v-show="past" :to="{ path: '/guide', hash: '#contents' }" class="gd__up">Contents</NuxtLink>
  </div>
</template>

<style scoped src="../assets/guide.css"></style>
