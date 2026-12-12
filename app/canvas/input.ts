/**
 * The wall's input: pointers, wheel and keys turned into gestures on the
 * camera. One pointer pans, two pinch-zoom, a short press without moving is a
 * tap. The component (WallCanvas.vue) decides what a press, a tap or a release
 * means (the heart, a frame, a community); this module only tracks the fingers
 * and moves the view. No DOM here: points are CSS px inside the canvas.
 * Covered by tests/input.test.ts.
 */
import { clampCenter, pinTo, toCell, type Camera } from './camera.ts'

export interface Point {
  x: number
  y: number
}

/** 'rest' is the idle cursor, which the component picks (grab or crosshair). */
export type Cursor = 'grabbing' | 'pointer' | 'rest'

export interface GestureHandlers {
  /** The first pointer went down. */
  press(p: Point): void
  /** A second pointer joined: a pinch starts, the press is no tap any more. */
  pinchStart(): void
  /**
   * A press that has not moved yet is moving. 'hold' ignores the move (the
   * press stays put), 'drag' turns it into a drag at once, nothing: the usual
   * 5 px threshold.
   */
  pressMove(p: Point): 'hold' | 'drag' | void
  /**
   * A pointer went up. `tap`: it was the only one and never moved. Return
   * true to end the gesture there (a heart hold): no panning on with a
   * finger left, the cursor turns to 'pointer'.
   */
  release(p: Point, tap: boolean): boolean | void
  /** The view moved (a drag or a pinch): redraw. */
  moved(): void
  cursor(c: Cursor): void
}

/** How far (|dx| + |dy|, CSS px) a press moves before it is a drag. */
export const DRAG_PX = 5

/** Distance between two fingers (never 0) and the point between them. */
export function pinchOf(a: Point, b: Point) {
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
}

export function createGestures(cam: Camera, h: GestureHandlers) {
  const pointers = new Map<number, Point>()
  let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  let pinch: { dist: number; s: number; fx: number; fy: number } | null = null

  function startPinch() {
    const [a, b] = [...pointers.values()]
    if (!a || !b) return
    const { dist, mid } = pinchOf(a, b)
    const cell = toCell(cam, mid.x, mid.y)
    pinch = { dist, s: cam.s, fx: cell.fx, fy: cell.fy }
  }

  function down(id: number, p: Point) {
    pointers.set(id, p)
    if (pointers.size === 1) {
      drag = { x: p.x, y: p.y, cx: cam.cx, cy: cam.cy, moved: false }
      h.press(p)
    } else if (pointers.size === 2) {
      if (drag) drag.moved = true
      h.pinchStart()
      startPinch()
    }
  }

  /** A move of a pointer that is down (check `has` first: the rest is hover). */
  function move(id: number, p: Point) {
    if (!pointers.has(id)) return
    pointers.set(id, p)
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()]
      const { dist, mid } = pinchOf(a!, b!)
      pinTo(cam, pinch.fx, pinch.fy, mid.x, mid.y, pinch.s * (dist / pinch.dist))
      h.moved()
      return
    }
    if (!drag) return
    const dx = p.x - drag.x, dy = p.y - drag.y
    if (!drag.moved) {
      const r = h.pressMove(p)
      if (r === 'hold') return
      if (r === 'drag' || Math.abs(dx) + Math.abs(dy) > DRAG_PX) drag.moved = true
    }
    if (drag.moved) {
      cam.cx = drag.cx - dx / cam.s
      cam.cy = drag.cy - dy / cam.s
      clampCenter(cam)
      h.cursor('grabbing')
      h.moved()
    }
  }

  function reset(c: Cursor) {
    drag = null
    pinch = null
    h.cursor(c)
  }

  /** A pointer went up (or was cancelled). */
  function up(id: number, p: Point) {
    const tap = pointers.size === 1 && !!drag && !drag.moved
    pointers.delete(id)
    if (h.release(p, tap)) {
      if (pointers.size === 0) reset('pointer')
      return
    }
    if (pointers.size === 1) {
      // Pinch ended with one finger still down: keep panning from here.
      const [rest] = [...pointers.values()]
      drag = { x: rest!.x, y: rest!.y, cx: cam.cx, cy: cam.cy, moved: true }
      pinch = null
    } else if (pointers.size === 0) {
      reset('rest')
    }
  }

  return {
    down,
    move,
    up,
    /** Is this pointer down on the wall? */
    has: (id: number) => pointers.has(id),
    /** How many pointers are down. */
    get count() {
      return pointers.size
    },
  }
}

export type Gestures = ReturnType<typeof createGestures>

/** A wheel turn: a zoom factor, or a sideways pan in px (trackpad swipe). */
export function wheelGesture(dx: number, dy: number, ctrl: boolean): { zoom: number } | { panX: number } {
  // Ctrl + wheel is a trackpad pinch: it zooms faster per unit.
  if (ctrl || Math.abs(dy) >= Math.abs(dx)) return { zoom: Math.exp(-dy * (ctrl ? 0.01 : 0.0015)) }
  return { panX: dx }
}

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** A key: an arrow step (in cells for placing, ×80 px for panning), a zoom, or nothing. */
export function keyGesture(key: string): { step: [number, number] } | { zoom: number } | null {
  if (Object.hasOwn(STEPS, key)) return { step: STEPS[key]! }
  if (key === '+' || key === '=') return { zoom: 1.25 }
  if (key === '-') return { zoom: 0.8 }
  return null
}
