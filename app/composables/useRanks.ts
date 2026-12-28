import type { BuyersTop, CommunityTop, MyRankAnswer } from '~/shared/api'
import { readOwnerKey } from '~/shared/owner'
import { ranksOf, ranksQuery, buyerRow, communityRows, countryRows, demoRanks, type RankPage, type RankRow } from '~/shared/ranks'

/** How many buyers and communities the pages list. */
const LIST = 50
/** A page opened again sooner than this keeps what it had (the API shares its answer as long). */
const FRESH_MS = 15_000

// One set of ranks per browser tab.
const state = {
  buyers: shallowRef<BuyersTop | null>(null),
  me: shallowRef<MyRankAnswer | null>(null),
  communities: shallowRef<CommunityTop | null>(null),
  /** The visitor's community when it is not on the list. */
  far: shallowRef<RankRow | null>(null),
  failed: reactive({ countries: false, communities: false, buyers: false }),
  at: { communities: 0, buyers: 0 },
  /** The owner key `me` was asked for with. */
  key: null as string | null,
  /** How far each page's list is scrolled while the book is open, px. */
  scroll: { countries: 0, communities: 0, buyers: 0 } as Record<RankPage, number>,
}

/**
 * The ranks in the book (/?ranks=…, shared/ranks.ts): the page follows the
 * address, as the profile's do. Countries come with the shared poll
 * (useCountries); the longer top of communities, the buyers and the owner
 * key's own place are asked for when their page opens. Demo: worked out from
 * the demo wall and this tab's demo frames.
 */
export function useRanks() {
  const route = useRoute()
  const api = useApi()
  const me = useMe()
  const { frames } = useWall()
  const people = useDemoPeople()
  const { stats, mine: myCountry } = useCountries()
  const { top: shortTop, info } = useCommunities()

  const page = computed(() => ranksOf(route.query))
  function go(p: RankPage) {
    navigateTo({ query: ranksQuery(route.query, p) as Record<string, string> }, { replace: true })
  }

  async function loadBuyers() {
    state.key = readOwnerKey()
    const [buyers, mine] = await Promise.all([
      api.ranks.buyers(LIST),
      state.key ? api.me.rank() : Promise.resolve(null),
    ])
    state.buyers.value = buyers
    state.me.value = mine
  }
  /** Asks for what a page shows, unless it is fresh. */
  async function load(p: RankPage, force = false) {
    if (!api.live || p === 'countries') return
    const sameKey = p !== 'buyers' || state.key === readOwnerKey()
    if (!force && sameKey && Date.now() - state.at[p] < FRESH_MS) return
    state.at[p] = Date.now()
    state.failed[p] = false
    try {
      if (p === 'buyers') await loadBuyers()
      else state.communities.value = await api.communities(LIST)
    } catch {
      state.failed[p] = true
      state.at[p] = 0
    }
  }

  // Demo: the wall's people; the visitor's own frames are the ones of the demo profile.
  const demo = computed(() => {
    if (api.live || !frames.value.length) return null
    return demoRanks(people.value, LIST)
  })
  const buyers = computed(() => (api.live ? state.buyers.value : demo.value))
  const myRank = computed(() => (api.live ? state.me.value : demo.value?.mine)?.rank ?? null)

  // The communities the visitor heads; the short top of the poll shows until the long one comes.
  const heads = computed(() => new Set(me.communities.value.map((c) => c.id)))
  const communities = computed(() => (api.live ? state.communities.value ?? shortTop.value : shortTop.value))

  const rows = computed<Record<RankPage, RankRow[] | null>>(() => ({
    countries: stats.value && countryRows(stats.value, myCountry.value),
    communities: communities.value && communityRows(communities.value.communities.slice(0, LIST), heads.value),
    buyers: buyers.value && buyers.value.buyers.map((b) => buyerRow(b, myRank.value?.handle ?? null)),
  }))
  /** How many there are in all, listed or not. */
  const totals = computed<Record<RankPage, number>>(() => ({
    countries: rows.value.countries?.length ?? 0,
    communities: communities.value?.total ?? 0,
    buyers: buyers.value?.total ?? 0,
  }))

  // A community of the visitor's that the list does not reach: its plate says where it stands.
  watch([heads, () => rows.value.communities], async ([ids, list]) => {
    const id = [...ids][0]
    if (!id || !list || list.some((r) => r.mine)) { state.far.value = null; return }
    const c = await info(id)
    if (c && heads.value.has(id)) {
      state.far.value = communityRows([{ id: c.id, name: c.name, members: c.members, place: c.place, photoUrl: c.photoUrl, head: c.head }], heads.value)[0]!
    }
  }, { immediate: true })

  /** The visitor's own line on each page, listed or not; null when they have none. */
  const own = computed<Record<RankPage, RankRow | null>>(() => ({
    countries: rows.value.countries?.find((r) => r.mine) ?? null,
    communities: rows.value.communities?.find((r) => r.mine) ?? state.far.value,
    buyers: myRank.value && buyerRow(myRank.value, myRank.value.handle),
  }))

  return { page, go, load, rows, totals, own, myRank, myCountry, stats, failed: state.failed, scroll: state.scroll }
}
