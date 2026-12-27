/**
 * The heart's reactions and its voice (09.12.2026).
 *
 * Its pace: the wall's own (purchases in the last hour, shared/heartbeat.ts),
 * a beat for every frame someone else buys. Hover: it beats faster, glows
 * (easing in and out) and every beat sends blood down the vessels. A tap: one
 * beat and a wave. Held down (the easter egg): the pace climbs for EPIC_MS,
 * then the heart explodes by itself (let go earlier: a wave as strong as the
 * hold was long). The visitor's own frame: joy (confetti, a red wave, blood).
 * All motion rests when `still()`; the sound (if on) still plays.
 *
 * The heart has one voice: its own beats (quiet), the quicker beats under the
 * pointer, the beats of new purchases (louder), a tap and a hold all ask for a
 * beat in `voice`, and it never sounds two beats on top of each other. While
 * the purchase finale plays (canvas/monument.ts) the heart beats only from it.
 *
 * The component reads the state (waves, blood, drops, boom, joy) to draw it and
 * drops what is spent with prune; the flight and the finale set `lastBeat`.
 * Covered by tests/heartFx.test.ts.
 */
import { beatStep, purchasesLastHour } from '../shared/heartbeat.ts'
import { blast, drip, fanfareNotes, hum, knock, rustle, scratch, slam, sparkle, stampDown, stethoscope, whistle, whoosh } from './sound.ts'
import { clamp } from './motion.ts'
import type { Blood, Drop } from './layers/heart.ts'
import type { Wave } from './layers/waves.ts'

/** Shorter than this a press is a tap (the card opens). */
export const HOLD_MS = 600
/** The easter egg: the pace climbs for 12 s, then the heart explodes by itself. */
export const EPIC_MS = 12000
const HOLD_FULL_MS = EPIC_MS
/** The explosion: shake, flash, heart pump. */
export const BOOM_MS = 1400
/** How loud each kind of beat is. */
export const VOICE: Record<'wall' | 'hover' | 'buy' | 'tap', number> = { wall: 0.28, hover: 0.4, buy: 0.65, tap: 1 }
export type VoiceKind = 'wall' | 'hover' | 'hold' | 'buy' | 'tap'
/** The purchase finale's sounds besides the heart's beats (canvas/monument.ts). */
export type FinaleSound = 'tilt' | 'back' | 'sparkle' | 'hum' | 'whistle' | 'slam'
/** The flight's sounds (canvas/flight.ts): the air going up and coming down, the frame's knock, the heart's answer. */
export type FlightSound = 'up' | 'down' | 'knock' | 'answer'
/** The deed's sounds (components/PurchaseScroll.vue): the parchment rolling, the pen, and the sealing's (canvas/seal.ts). */
export type DeedSound = 'roll' | 'pen' | 'drip' | 'stamp' | 'beat'

export interface HeartFxDeps {
  /** Nothing moves (reduced motion or effects off). */
  still: () => boolean
  /** The size of a cell on screen, CSS px (blood and drops keep their screen speed in cells). */
  cellPx: () => number
  /** The heart's sound switch. */
  sound: () => boolean
  /** The purchase's sounds (on unless the visitor muted the heart). */
  ceremonySound: () => boolean
  /** The purchase finale is playing (canvas/monument.ts): the heart beats only from it. */
  finaleLive: () => boolean
  redraw: () => void
  now?: () => number
  /** The tab is hidden: nothing plays. */
  hidden?: () => boolean
  /** Makes the AudioContext (may throw: no Web Audio). None: silent (tests, the server). */
  newAudio?: () => AudioContext
}

/** What one drawn frame needs from the heart. */
export interface HeartFrame {
  /** Seconds between beats right now. */
  pace: number
  /** How stirred the heart is (0..1), eased. */
  stir: number
  /** The explosion's progress (1: none). */
  boomK: number
  /** How far the hold has climbed (0..1). */
  hk: number
  /** Shake of the whole wall, px. */
  shake: number
  /** Extra size of the heart (explosion, trembling hold). */
  pump: number
  /** The explosion's beat (0: none). */
  boomBeat: number
}

export type HeartFx = ReturnType<typeof createHeartFx>

export function createHeartFx(deps: HeartFxDeps) {
  const now = deps.now ?? (() => performance.now())
  const hidden = deps.hidden ?? (() => false)

  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let audio: AudioContext | null = null
  let lastVoiceAt = -Infinity
  let quietUntil = 0
  let lastStepAt = 0
  /** Beats waiting for new frames bought by someone else (ms timestamps). */
  const beatQueue: number[] = []

  const fx = {
    /** Seconds between the wall's own beats. */
    beatEvery: 10,
    lastBeat: -Infinity,
    hover: false,
    hold: null as { at: number } | null,
    /** The heart has already exploded under this press: letting go does nothing more. */
    holdSpent: false,
    /** Waves across the wall: from the heart, or (x, y in cells) from a frame just bought. */
    waves: [] as Wave[],
    /** Blood sent down the vessels. */
    bloods: [] as Blood[],
    /** Pixel drops: the explosion's blood, or the celebration's confetti. */
    drops: [] as Drop[],
    boom: null as { at: number } | null,
    joy: null as { at: number; x: number; y: number } | null,
    stir: 0,

    /** The pace follows purchases in the last hour. */
    countPurchases(frames: Parameters<typeof purchasesLastHour>[0], nowMs: number) {
      fx.beatEvery = beatStep(purchasesLastHour(frames, nowMs)).every
    },
    /** A frame someone else bought: the heart beats for it at `at`. */
    queueBeat(at: number) {
      beatQueue.push(at)
    },

    holdK(t: number) {
      return fx.hold ? clamp((t - fx.hold.at) / HOLD_FULL_MS, 0, 1) : 0
    },
    /** Seconds between beats right now: the wall's own pace, quicker while the visitor is on the heart. */
    paceNow(t: number) {
      if (deps.finaleLive()) return 1e6
      if (fx.hold && t - fx.hold.at > HOLD_MS) {
        const k = fx.holdK(t)
        return 0.85 - 0.6 * (1 - (1 - k) ** 2)
      }
      if (fx.hover || fx.hold) return Math.min(fx.beatEvery, 0.9)
      return fx.beatEvery
    },
    /** 0..1: how much the visitor wants the heart stirred right now. */
    stirTarget(t: number) {
      if (fx.hold && t - fx.hold.at > HOLD_MS) return 0.55 + 0.45 * fx.holdK(t)
      return fx.hover || fx.hold ? 0.55 : 0
    },
    /** A beat starts now; while the visitor is on the heart it sends blood down the vessels. */
    beatNow(t: number) {
      fx.lastBeat = t
      if (!deps.still() && (fx.hover || fx.hold)) fx.sendBlood(t, fx.hold ? 1 + fx.holdK(t) : 1)
    },
    sendBlood(t: number, power = 1) {
      // Screen px per second, kept in cells so zooming does not change the path.
      fx.bloods.push({ at: t, speed: (360 + 120 * power) / deps.cellPx(), power })
    },

    /** One frame: beats due, the eased glow, the explosion's and the hold's shake. */
    step(t: number): HeartFrame {
      let bought = false
      while (beatQueue.length && beatQueue[0]! <= t) {
        fx.lastBeat = beatQueue.shift()!
        bought = true
      }
      if (bought) fx.voice(VOICE.buy, 'buy')
      const still = deps.still()
      const pace = fx.paceNow(t)
      if (!still && t - fx.lastBeat >= pace * 1000) {
        fx.beatNow(t)
        // Every beat is heard (if the sound is on): quietly at the wall's own pace,
        // a little louder under the pointer, louder still as a hold climbs.
        if (fx.hold && t - fx.hold.at > HOLD_MS) fx.voice(0.35 + 0.65 * fx.holdK(t), 'hold', pace)
        else fx.voice(fx.hover || fx.hold ? VOICE.hover : VOICE.wall, fx.hover || fx.hold ? 'hover' : 'wall')
      }
      // The glow eases towards what the visitor asks for, in and out.
      const dt = lastStepAt ? Math.min(0.1, (t - lastStepAt) / 1000) : 0
      lastStepAt = t
      const target = still ? 0 : fx.stirTarget(t)
      fx.stir += (target - fx.stir) * (1 - Math.exp(-dt / 0.35))
      if (Math.abs(target - fx.stir) < 0.004) fx.stir = target
      // The explosion: a short shake of the whole wall.
      const boomK = fx.boom ? (t - fx.boom.at) / BOOM_MS : 1
      if (fx.boom && boomK >= 1) fx.boom = null
      const hk = fx.holdK(t)
      const shake = still ? 0 : (fx.boom ? 16 * (1 - boomK) ** 2 : fx.hold ? 2.5 * hk * hk : 0)
      const pump = still ? 0 : (fx.boom ? 0.16 * Math.max(0, 1 - boomK * 2.2) : 0) + (fx.hold ? 0.012 * hk * Math.sin(t / 38) : 0)
      const boomBeat = fx.boom ? 1.6 * (1 - boomK) : 0
      return { pace, stir: fx.stir, boomK, hk, shake, pump, boomBeat }
    },
    /** Something of the heart's still moves: keep drawing. */
    moving() {
      return !!(fx.waves.length || fx.bloods.length || fx.drops.length || fx.boom || fx.joy || fx.hold || fx.stir > 0)
    },

    /** The pointer over the heart (or not): the heart notices it at once with a beat. */
    pointerOnHeart(on: boolean) {
      if (on && !fx.hover && !fx.hold && !deps.still() && now() - fx.lastBeat > 450) {
        fx.hover = true
        fx.beatNow(now())
      }
      fx.hover = on
    },
    /** A press starts, on the heart (a hold begins) or elsewhere. */
    press(onHeart: boolean) {
      fx.holdSpent = false
      if (onHeart) {
        fx.startHold()
        deps.redraw()
      } else {
        fx.endHold()
      }
    },
    startHold() {
      fx.hold = { at: now() }
      fx.holdSpent = false
      if (holdTimer) clearTimeout(holdTimer)
      holdTimer = setTimeout(() => {
        holdTimer = null
        if (!fx.hold) return
        fx.hold = null
        fx.holdSpent = true
        boomSound()
        quietUntil = now() + 1500
        if (!deps.still()) fx.explode(now())
        deps.redraw()
      }, EPIC_MS)
    },
    endHold() {
      fx.hold = null
      if (holdTimer) clearTimeout(holdTimer)
      holdTimer = null
    },
    /**
     * A pointer went up. The heart, tapped: one beat and a wave (no second beat
     * if it is already mid-beat from the pointer arriving). Let go after a hold:
     * a wave as strong as the hold was long. True when the heart took the
     * gesture (a hold is play, so the heart's card stays closed); a short tap
     * on the heart goes on to open it.
     */
    release(wasTap: boolean): boolean {
      const held = wasTap && fx.hold ? now() - fx.hold.at : -1
      const spent = fx.holdSpent
      fx.endHold()
      fx.holdSpent = false
      if (spent) return true
      if (held < 0) return false
      const t = now()
      const k = held < HOLD_MS ? 0 : clamp(held / EPIC_MS, 0, 1)
      fx.voice(VOICE.tap + 0.4 * k, 'tap')
      if (!deps.still()) {
        if (t - fx.lastBeat > 450) fx.lastBeat = t
        fx.sendBlood(t, 1 + k)
        fx.waves.push({ at: t, speed: 700 + 300 * k, max: 1600 + 1200 * k, a: 0.5 + 0.25 * k, w: 8 + 6 * k, rgb: '255, 110, 125' })
      }
      deps.redraw()
      return held >= HOLD_MS
    },

    /** The end of the easter egg: flash, shake, shock waves, a burst of drops and blood. */
    explode(t: number) {
      fx.boom = { at: t }
      fx.lastBeat = t
      const s = deps.cellPx()
      const waves = [
        { d: 0, speed: 1300, w: 22, a: 0.85, rgb: '255, 230, 230' },
        { d: 140, speed: 1050, w: 16, a: 0.75, rgb: '255, 90, 110' },
        { d: 320, speed: 850, w: 12, a: 0.6, rgb: '255, 70, 95' },
        { d: 600, speed: 650, w: 8, a: 0.45, rgb: '255, 140, 150' },
      ]
      for (const w of waves) fx.waves.push({ at: t + w.d, speed: w.speed, max: 4200, a: w.a, w: w.w, rgb: w.rgb })
      for (let k = 0; k < 4; k++) fx.bloods.push({ at: t + k * 160, speed: (900 - k * 120) / s, power: 2.4 - k * 0.4 })
      const palette = ['#FF4A5C', '#E5453A', '#CF312A', '#FF8A8A', '#FFD0D0', '#8E1B22']
      for (let i = 0; i < 180; i++) {
        const a = Math.random() * Math.PI * 2
        const sp = (250 + Math.random() * 1100) / s // cells per second
        fx.drops.push({
          at: t + Math.random() * 120,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1100 + Math.random() * 1500,
          size: 3 + Math.floor(Math.random() * 4) * 2,
          color: palette[i % palette.length]!,
        })
      }
    },
    /**
     * The visitor's own frame is born (a purchase) or unwrapped (a gift): joy.
     * A golden flash from the frame, confetti bursting out of it and drifting
     * down, one red wave across the wall lighting every frame it passes,
     * the heart's big beat with blood surging down every vessel.
     */
    celebrateAt(x: number, y: number, at: number) {
      const s = deps.cellPx()
      fx.joy = { at, x, y }
      fx.lastBeat = at
      fx.bloods.push({ at, speed: 700 / s, power: 2.2 }, { at: at + 220, speed: 560 / s, power: 1.6 })
      // One red wave, like the heart's (owner, 09.12.2026: not a lot of golden ones).
      fx.waves.push({ at, speed: 820, max: 3000, a: 0.7, w: 26, rgb: '255, 80, 105', x, y })
      fx.confettiAt(x, y, at)
    },
    /** Confetti bursting out of the visitor's frame (x, y in cells) and drifting down. */
    confettiAt(x: number, y: number, at: number) {
      const s = deps.cellPx()
      const palette = ['#FFD27A', '#FFE9A8', '#FFFFFF', '#FF6B6B', '#CF312A', '#4D8BFF', '#3FBF7A', '#FFB347']
      for (let i = 0; i < 240; i++) {
        const a = -Math.PI / 2 + (Math.random() * 2 - 1) * Math.PI * 0.95
        const sp = (220 + Math.random() * 900) / s
        fx.drops.push({
          at: at + Math.random() * 180,
          ox: x, oy: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          g: 260 / s,
          life: 1600 + Math.random() * 1600,
          size: 3 + Math.floor(Math.random() * 3) * 2,
          color: palette[i % palette.length]!,
        })
      }
    },
    /** Effects off: what is on its way is dropped, not paused. */
    clear() {
      beatQueue.length = 0
      fx.waves.length = 0
      fx.bloods.length = 0
      fx.drops.length = 0
      fx.boom = null
    },

    /**
     * The heart's one voice. A beat asked for while the last one still sounds
     * (a lub-dub is ~0.36 s) is dropped, the heart has just beaten; a tap may
     * follow sooner. After the explosion and under the fanfare it is silent.
     * Nothing plays in a hidden tab. True when the beat sounded.
     */
    voice(level: number, kind: VoiceKind, pace = 1): boolean {
      if (!deps.sound() || hidden()) return false
      const t = now()
      if (t < quietUntil) return false
      // Held, the heart races: every quickened beat is heard, each a shorter lub-dub.
      const gap = kind === 'hold' ? Math.min(420, pace * 1000 * 0.8) : kind === 'tap' ? 250 : 420
      if (t - lastVoiceAt < gap) return false
      lastVoiceAt = t
      const ac = heartAudio()
      if (ac) stethoscope(ac, level, kind === 'hold' ? pace : 1)
      return true
    },
    /** Browsers keep sound off until the visitor touches the page: wake it then. */
    wakeAudio() {
      if (deps.sound() && audio?.state === 'suspended') void audio.resume()
      else if (deps.sound() && !audio) heartAudio()
    },
    /** The sound switched on (a click, so audio may start): one soft beat says hello. */
    soundOn() {
      fx.wakeAudio()
      lastVoiceAt = -Infinity
      fx.voice(VOICE.hover, 'tap')
    },
    /** The celebration's fanfare; the heart's voice keeps quiet under it. */
    fanfare() {
      const ac = ceremonyAudio()
      if (!ac) return
      fanfareNotes(ac)
      quietUntil = now() + 1800
    },
    /** The purchase finale's heartbeat, `level` 0.2..1.5; it is the heart's one voice for a moment. */
    thump(level: number) {
      const ac = ceremonyAudio()
      if (!ac) return
      stethoscope(ac, level)
      lastVoiceAt = now()
    },
    /** The purchase finale's other sounds; `secs` how long the hum and the whistle last. */
    finaleSound(kind: FinaleSound, secs = 1) {
      const ac = ceremonyAudio()
      if (!ac) return
      if (kind === 'tilt') whoosh(ac, 1.1, 120, 700, 0.1)
      else if (kind === 'back') whoosh(ac, 1.0, 700, 160, 0.08)
      else if (kind === 'sparkle') sparkle(ac)
      else if (kind === 'hum') hum(ac, secs)
      else if (kind === 'whistle') whistle(ac, secs)
      else slam(ac)
    },
    /**
     * The flight's sounds, only with the heart's sound on (like its beats): the
     * air as the view rises and as it comes down (`level` 0.5..1: louder for a
     * long flight), the frame's knock as it hops, the heart's answer (its one voice).
     */
    flightSound(kind: FlightSound, level = 1) {
      if (kind === 'answer') {
        fx.voice(0.95, 'tap')
        return
      }
      const ac = hidden() ? null : heartAudio()
      if (!ac) return
      if (kind === 'up') whoosh(ac, 0.9, 140, 820, 0.075 * level)
      else if (kind === 'down') whoosh(ac, 0.75, 820, 170, 0.06 * level)
      else knock(ac)
    },
    /**
     * The deed's sounds: the parchment and the pen only with the heart's sound
     * on, like the flight's; the wax, the stamp and the beat of the heart in the
     * seal belong to the purchase. The wall's heart beats with the seal's.
     */
    deedSound(kind: DeedSound) {
      if (kind === 'beat') {
        fx.thump(1)
        if (!deps.still()) fx.lastBeat = now()
        deps.redraw()
        return
      }
      if (kind === 'roll' || kind === 'pen') {
        const ac = hidden() ? null : heartAudio()
        if (!ac) return
        if (kind === 'roll') rustle(ac, 0.6)
        else scratch(ac)
        return
      }
      const ac = ceremonyAudio()
      if (!ac) return
      if (kind === 'drip') drip(ac)
      else stampDown(ac)
    },
  }

  function openAudio(): AudioContext | null {
    if (!deps.newAudio) return null
    try {
      audio ??= deps.newAudio()
      if (audio.state === 'suspended') void audio.resume()
      return audio
    } catch {
      return null // no Web Audio here: the heart beats in silence
    }
  }
  /** The heart's own sounds: only when its sound is on. */
  const heartAudio = () => (deps.sound() ? openAudio() : null)
  /** Ceremony sounds: unless the visitor muted the heart, and not in a hidden tab. */
  const ceremonyAudio = () => (deps.ceremonySound() && !hidden() ? openAudio() : null)
  function boomSound() {
    const ac = heartAudio()
    if (ac) blast(ac)
  }

  return fx
}
