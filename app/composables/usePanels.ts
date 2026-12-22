import type { WallFrame } from '~/composables/useWall'
import type { PanelTab } from '~/components/WallPanel.vue'
import { escapeStep } from '~/shared/wallPage'

/**
 * What is open over the wall page, one thing at a time on each side:
 * - a panel (Live · Countries · Communities · Prices: a leather folio by the
 *   right edge on wide screens, a sheet on phones), closed by default; it and
 *   the settings over the corner's belt take turns;
 * - a card: a frame's, a gift's, the heart's, a free cell's or a community's plate;
 * - Find (⌘K or the search in the header) and the toast of a new frame.
 * The panel and a card share the side of the screen: opening one closes the other.
 */
export function usePanels() {
  const api = useApi()
  const mobile = useMobile()

  const panel = ref<PanelTab | null>(null)
  const selected = ref<WallFrame | null>(null)
  const heartOpen = ref(false)
  // A free cell tapped on the wall: its card offers to buy it or gift it.
  const emptyCell = ref<{ x: number; y: number } | null>(null)
  const emptyGhost = computed(() => emptyCell.value ? { ...emptyCell.value, size: 1, valid: true } : null)
  // Communities: a member's card lights its community's whole outline on the
  // wall and shows a line that opens its plate.
  const litCommunity = ref<number | null>(null)
  const communityOpen = ref(false)
  // Lines on a frame's card: the report sent, or what the gold rings are after a purchase.
  const reported = ref<string | null>(null)
  const notice = ref<string | null>(null)
  // The frame just bought or unwrapped: gold rings on the wall.
  const celebrate = ref<number | null>(null)

  function select(frame: WallFrame | null) {
    selected.value = frame
    litCommunity.value = frame?.community ?? null
    communityOpen.value = false
    emptyCell.value = null
    if (frame) panel.value = null
    heartOpen.value = false
    reported.value = null
    if (frame?.id !== celebrate.value) notice.value = null
  }

  /** Before a flight: no card, and on a phone no sheet over the wall. */
  function clearForFlight() {
    select(null)
    closeSheet()
  }

  /** On a phone the sheet would cover the wall: close it. */
  function closeSheet() {
    if (mobile.value) panel.value = null
  }

  function openEmpty(cell: { x: number; y: number }) {
    emptyCell.value = cell
    heartOpen.value = false
    panel.value = null
    litCommunity.value = null
    communityOpen.value = false
  }

  function openHeart() {
    select(null)
    heartOpen.value = true
    panel.value = null
  }

  /** Opens a community's plate; from a member's card that card stays, to go back to. */
  function openCommunity(id: number, fromCard = false) {
    if (!fromCard) selected.value = null
    emptyCell.value = null
    heartOpen.value = false
    litCommunity.value = id
    communityOpen.value = true
    closeSheet()
  }
  function closeCommunity() {
    communityOpen.value = false
    if (!selected.value) litCommunity.value = null
  }

  /** New frames since the Live tab was last looked at: a bead on its bookmark. */
  const liveUnseen = ref(0)
  watch(panel, (t) => { if (t === 'live') liveUnseen.value = 0 })
  function onArrived(n: number) {
    if (panel.value !== 'live') liveUnseen.value += n
  }
  /** Opens a panel (null closes it): the cards make way. */
  function setPanel(t: PanelTab | null) {
    panel.value = t
    if (t) {
      select(null)
      communityOpen.value = false
      litCommunity.value = null
    }
  }
  function togglePanel(t: PanelTab) {
    setPanel(panel.value === t ? null : t)
  }

  // The wall's settings (zones, effects) over the belt in the corner.
  const settingsOpen = ref(false)
  watch(settingsOpen, (o) => { if (o) panel.value = null })
  watch(panel, (t) => { if (t) settingsOpen.value = false })

  // A new frame on the wall: a toast for a few seconds ("Aziz just became
  // Heartbeat #1,051"), unless the Live tab is open and shows it anyway.
  const toast = ref<WallFrame | null>(null)
  let toastTimer: ReturnType<typeof setTimeout> | null = null
  function onLatest(f: WallFrame) {
    if (panel.value === 'live') return
    toast.value = f
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toast.value = null }, 7000)
  }
  /** The toast clicked: it goes, its frame is returned to fly to. */
  function takeToast(): WallFrame | null {
    const f = toast.value
    toast.value = null
    return f
  }
  onBeforeUnmount(() => { if (toastTimer) clearTimeout(toastTimer) })

  // Find: frames, tags, countries, communities.
  const findOpen = ref(false)
  watch(findOpen, (o) => { if (o) { panel.value = null; toast.value = null } })

  /** Esc: closes what is open (shared/wallPage.ts); false when nothing was. */
  function escape(): boolean {
    const step = escapeStep({ settings: settingsOpen.value, panel: !!panel.value, community: communityOpen.value, card: !!selected.value, spot: !!emptyCell.value })
    if (step === 'settings') settingsOpen.value = false
    else if (step === 'panel') panel.value = null
    else if (step === 'community') closeCommunity()
    else if (step === 'card') select(null)
    else if (step === 'spot') emptyCell.value = null
    return step !== null
  }

  async function report(frame: WallFrame) {
    if (api.live) {
      try {
        await api.frames.report(frame.id)
      } catch {
        reported.value = "Couldn't send the report. Try again later."
        return
      }
    }
    reported.value = `Thanks — the frame of ${frame.name} will be reviewed.`
  }

  return {
    mobile, panel, selected, heartOpen, emptyCell, emptyGhost, litCommunity, communityOpen,
    reported, notice, celebrate, liveUnseen, toast, findOpen, settingsOpen,
    select, clearForFlight, closeSheet, openEmpty, openHeart, openCommunity, closeCommunity,
    onArrived, setPanel, togglePanel, onLatest, takeToast, escape, report,
  }
}

export type Panels = ReturnType<typeof usePanels>
