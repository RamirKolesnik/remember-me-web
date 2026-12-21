import { legacyBuyQuery } from '~/shared/buy'

/**
 * The old purchase pages (/immortalize, /immortalize/spot) only send their
 * visitors on to the book over the wall (21.12.2026), with what the link
 * carried. /immortalize/spot is also where the payment page sends a buyer
 * who cancelled. On a direct load the query shows up only after hydration,
 * so it is read from the address the page was opened with too.
 */
export function useLegacyBuy(spotStep: boolean) {
  const route = useRoute()
  onMounted(() => {
    const nav = performance.getEntriesByType?.('navigation')[0]
    const url = new URL(nav ? nav.name : location.href)
    const opened = url.pathname.includes('/immortalize') ? Object.fromEntries(url.searchParams) : {}
    navigateTo({ path: '/', query: legacyBuyQuery({ ...opened, ...route.query }, spotStep) }, { replace: true })
  })
}
