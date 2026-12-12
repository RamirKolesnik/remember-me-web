import type { Ref } from 'vue'
import type { Milestones, TagId } from '~/shared/wall'
import { SPOTLIGHT_COLOR, tagCounts } from '~/shared/tags'
import { escapeLit, litFrames, litLabel, type Lit } from '~/shared/lit'
import type { Panels } from '~/composables/usePanels'

/**
 * The yellow light on the wall: a tag (a chip in Find, a tag on a frame card),
 * a country (the Countries widget) or "My frames". One at a time: picking one
 * clears the others. The view stays where the visitor is: the filter only
 * lights frames up.
 */
export function useWallFilter(panels: Panels, mine: Ref<number[]>, milestones: Ref<Milestones | null>) {
  const { frames } = useWall()
  const filter = ref<TagId | null>(null)
  const countryFilter = ref<string | null>(null)
  const myFilter = ref(false)

  const lit = (): Lit => ({ tag: filter.value, country: countryFilter.value, mine: myFilter.value })
  function set(l: Lit) {
    filter.value = l.tag
    countryFilter.value = l.country
    myFilter.value = l.mine
  }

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
  const label = computed(() => litLabel(lit(), filtered.value.length))

  function applyTag(id: TagId | null) {
    filter.value = id
    if (id) {
      countryFilter.value = null
      myFilter.value = false
      panels.select(null)
    }
  }
  function applyCountry(code: string | null) {
    countryFilter.value = code
    if (code) {
      filter.value = null
      myFilter.value = false
      panels.select(null)
      panels.closeSheet()
    }
  }
  function applyMine(on: boolean) {
    myFilter.value = on && myFrames.value.length > 0
    if (myFilter.value) {
      filter.value = null
      countryFilter.value = null
      panels.select(null)
    }
  }
  function clear() {
    set({ tag: null, country: null, mine: false })
  }
  /** Esc: one kind of light at a time. */
  function escape() {
    set(escapeLit(lit()))
  }

  return { filter, countryFilter, myFilter, counts, myFrames, spotlight, label, applyTag, applyCountry, applyMine, clear, escape }
}
