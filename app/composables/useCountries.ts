import { countryFromLocale, demoStats, type CountryStats } from '~/shared/countries'

const state = {
  /** The visitor's own country: from the API (by IP), else the browser language. */
  mine: shallowRef<string | null>(null),
  mineAsked: false,
}
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/**
 * Frames per country. Live: from the shared poll (useLive, once a minute
 * while the tab is visible). Demo: worked out from the demo wall. Null until known.
 */
export function useCountries() {
  const api = useApi()
  const { frames } = useWall()
  const live = useLive()

  async function findMine() {
    if (state.mineAsked) return
    state.mineAsked = true
    // On localhost the visitor is always in the US: the plaque then shows a
    // country that is on the wall, whatever the developer's own language.
    if (LOCAL_HOSTS.has(location.hostname)) {
      state.mine.value = 'US'
      return
    }
    const guess = countryFromLocale(navigator.languages?.find((l) => countryFromLocale(l)) ?? navigator.language)
    state.mine.value = guess
    if (!api.live) return
    try {
      const res = await api.me.country()
      if (res.country) state.mine.value = res.country
    } catch {
      // The browser's guess stays.
    }
  }
  if (import.meta.client) findMine()

  const stats = computed<CountryStats | null>(() => (api.live ? live.countries.value : demoStats(frames.value)))
  return { stats, mine: state.mine }
}
