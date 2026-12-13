import type { Ref } from 'vue'
import type { Milestones, TagId } from '~/shared/wall'
import { SPOTLIGHT_COLOR, tagCounts } from '~/shared/tags'
import { escapeLit, litFrames, litLabel, type Lit } from '~/shared/lit'
import type { Panels } from '~/composables/usePanels'

/**
 * The yellow light on the wall: a tag (a chip in Find, a tag on a frame card),
 * a country (the Countries widget), a community (the Communities widget: its
 * outline, not its frames) or "My frames". One at a time: picking one clears
 * the others. The view stays where the visitor is: the filter only lights
 * things up.
 */
export function useWallFilter(panels: Panels, mine: Ref<number[]>, milestones: Ref<Milestones | null>) {
  const { frames } = useWall()
  const filter = ref<TagId | null>(null)
  const countryFilter = ref<string | null>(null)
  const communityFilter = ref<number | null>(null)
  const myFilter = ref(false)

  const lit = (): Lit => ({ tag: filter.value, country: countryFilter.value, community: communityFilter.value, mine: myFilter.value })
  function set(l: Lit) {
    filter.value = l.tag
    countryFilter.value = l.country
    communityFilter.value = l.community
    myFilter.value = l.mine
  }

  // The lit community's name and size for the pill: from the top, else its plate.
  const { top: communityTop, info: communityInfo, membersOf } = useCommunities()
  const communityPlate = ref<{ id: number; name: string; members: number } | null>(null)
  watch(communityFilter, async (id) => {
    if (!id || communityPlate.value?.id === id) return
    const c = await communityInfo(id)
    if (c && communityFilter.value === id) communityPlate.value = { id, name: c.name, members: c.members }
  })
  const litCommunity = computed(() => {
    const id = communityFilter.value
    if (!id) return null
    const row = communityTop.value?.communities.find((c) => c.id === id)
    if (row) return { name: row.name, members: row.members }
    if (communityPlate.value?.id === id) return communityPlate.value
    return { name: '', members: membersOf(id).length }
  })

  const counts = computed(() => tagCounts(frames.value, milestones.value))
  const myFrames = computed(() => {
    const own = new Set(mine.value)
    return frames.value.filter((f) => own.has(f.id))
  })
  const filtered = computed(() => litFrames(frames.value, lit(), myFrames.value, milestones.value))
  const spotlight = computed(() => filter.value || countryFilter.value || myFilter.value
    ? { ids: new Set(filtered.value.map((f) => f.id)), color: SPOTLIGHT_COLOR }
    : null)
  /** The pill under the header. */
  const label = computed(() => litCommunity.value
    ? litLabel(lit(), litCommunity.value.members, litCommunity.value.name)
    : litLabel(lit(), filtered.value.length))

  /** Turns one kind of light on (clearing the others), or off. */
  function only(l: Partial<Lit>) {
    set({ tag: null, country: null, community: null, mine: false, ...l })
    panels.select(null)
  }
  function applyTag(id: TagId | null) {
    if (id) only({ tag: id })
    else filter.value = null
  }
  function applyCountry(code: string | null) {
    if (!code) { countryFilter.value = null; return }
    only({ country: code })
    panels.closeSheet()
  }
  function applyCommunity(id: number | null) {
    if (!id) { communityFilter.value = null; return }
    only({ community: id })
    panels.closeSheet()
  }
  function applyMine(on: boolean) {
    if (on && myFrames.value.length > 0) only({ mine: true })
    else myFilter.value = false
  }
  function clear() {
    set({ tag: null, country: null, community: null, mine: false })
  }
  /** Esc: one kind of light at a time. */
  function escape() {
    set(escapeLit(lit()))
  }

  return { filter, countryFilter, communityFilter, myFilter, counts, myFrames, spotlight, label, applyTag, applyCountry, applyCommunity, applyMine, clear, escape }
}
