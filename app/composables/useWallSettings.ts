// The wall's switches (WallControls), remembered in the browser:
// zone tints, effects and the heart's sound.
const ZONES_KEY = 'rm.wall.zones'
const EFFECTS_KEY = 'rm.wall.effects'
const SOUND_KEY = 'rm.wall.sound'

function save(key: string, on: boolean) {
  try { localStorage.setItem(key, on ? '1' : '0') } catch { /* private mode */ }
}

/** Does nothing move now: Effects are off, or the system asks for less motion? Only in the browser. */
export const isCalm = () =>
  document.documentElement.classList.contains('rm-calm') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function useWallSettings() {
  // Zone tints and borders: hidden by default.
  const showZones = ref(false)
  // The wall's effects (heartbeat, glow, pulses of new frames): on by default.
  // Off also stills the animated cards and the live feed (class on <html>).
  const effects = ref(true)
  // The heart's sound (a tap or a hold on it): off until the visitor turns it on.
  const sound = ref(false)
  // The visitor turned the heart off on purpose ('0' saved): then the sounds of
  // their own purchase (the drop, the fanfare) stay silent too. Never asked: they play.
  const soundMuted = ref(false)

  function toggleZones() {
    showZones.value = !showZones.value
    save(ZONES_KEY, showZones.value)
  }
  function toggleEffects() {
    effects.value = !effects.value
    save(EFFECTS_KEY, effects.value)
  }
  function toggleSound() {
    sound.value = !sound.value
    soundMuted.value = !sound.value
    save(SOUND_KEY, sound.value)
  }

  watch(effects, (on) => {
    if (import.meta.client) document.documentElement.classList.toggle('rm-calm', !on)
  })
  onBeforeUnmount(() => {
    if (import.meta.client) document.documentElement.classList.remove('rm-calm')
  })
  onMounted(() => {
    try { showZones.value = localStorage.getItem(ZONES_KEY) === '1' } catch { /* private mode */ }
    try { effects.value = localStorage.getItem(EFFECTS_KEY) !== '0' } catch { /* private mode */ }
    try {
      const saved = localStorage.getItem(SOUND_KEY)
      sound.value = saved === '1'
      soundMuted.value = saved === '0'
    } catch { /* private mode */ }
    document.documentElement.classList.toggle('rm-calm', !effects.value)
  })

  return { showZones, effects, sound, soundMuted, toggleZones, toggleEffects, toggleSound }
}
