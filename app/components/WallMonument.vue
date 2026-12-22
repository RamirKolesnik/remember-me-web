<script setup lang="ts">
/**
 * The 3D stage the wall tilts on: the purchase finale's (canvas/monument.ts)
 * and the flight's to a frame (canvas/flight.ts). While the wall is tilted it
 * covers the wall's canvas: a plane in perspective carries the wall's picture
 * (WallCanvas.vue draws it into the plane's canvas) and what stands on it: the
 * finale's heart standing up out of it and the visitor's frame in the air,
 * each with its shadow on the wall; the flight's pillar of light over its
 * frame. A flat canvas over them takes the finale's flash and grit.
 * WallCanvas drives it: prepare(plan) as either starts (the big canvas is
 * sized then, before the wall tilts), place(look) each frame while the wall
 * is tilted, hide() once it lies flat, release() at the end.
 * Glows and the pillar of light go with the effects switch; the shadows on
 * the wall are part of the scene the owner chose (22.12.2026).
 */
import { HEART } from '~/shared/wall'
import { heartImages } from '~/canvas/layers/heart'
import { ORIGIN_Y } from '~/canvas/monument'
import { onPlane, paintBeam, type StageGeo, type StageLook } from '~/canvas/stage'

/** Room round the standing heart's art for its glow, in art pixels (none under it: it stands on its base). */
const HEART_PAD = 3
/** Canvas px per art pixel of the standing heart, scaled up without smoothing. */
const HEART_ART_PX = 12
/** The plane's canvas has at most this many pixels: iOS Safari draws nothing on a canvas over 16.7 million. */
const PLANE_PX = 16e6

const root = ref<HTMLDivElement | null>(null)
const scene = ref<HTMLDivElement | null>(null)
const plane = ref<HTMLDivElement | null>(null)
const wall = ref<HTMLCanvasElement | null>(null)
const heart = ref<HTMLCanvasElement | null>(null)
const heartShadow = ref<HTMLDivElement | null>(null)
const tile = ref<HTMLCanvasElement | null>(null)
const tileShadow = ref<HTMLDivElement | null>(null)
const beam = ref<HTMLCanvasElement | null>(null)
const hud = ref<HTMLCanvasElement | null>(null)

let plan: StageGeo | null = null
let dpr = 1
/** The plane's own pixel ratio: lower than the screen's when the plane is huge. */
let pdpr = 1
let shown = false
let heartDrawn = false

/** Sizes the stage for a finale or a flight (the plane's big canvas first of all), still hidden. */
function prepare(p: StageGeo, screenDpr: number) {
  const w = wall.value, pl = plane.value, sc = scene.value, h = hud.value, t = tile.value, b = beam.value
  if (!w || !pl || !sc || !h || !t || !b) return
  plan = p
  dpr = screenDpr
  pdpr = Math.min(screenDpr, 1.5)
  while (p.PW * p.PH * pdpr * pdpr > PLANE_PX && pdpr > 0.5) pdpr -= 0.125
  w.width = Math.round(p.PW * pdpr)
  w.height = Math.round(p.PH * pdpr)
  w.style.width = `${p.PW}px`
  w.style.height = `${p.PH}px`
  pl.style.width = `${p.PW}px`
  pl.style.height = `${p.PH}px`
  pl.style.transformOrigin = `${p.AX}px ${p.AY}px`
  sc.style.perspective = `${p.perspective}px`
  sc.style.perspectiveOrigin = `50% ${ORIGIN_Y * 100}%`
  h.width = Math.round(p.W * dpr)
  h.height = Math.round(p.H * dpr)
  h.style.width = `${p.W}px`
  h.style.height = `${p.H}px`
  // The finale's frame in the air, over the anchor.
  if (p.B) {
    t.width = t.height = Math.round(p.B * dpr)
    t.style.width = t.style.height = `${p.B}px`
    t.style.left = `${p.AX - p.B / 2}px`
    t.style.top = `${p.AY - p.B / 2}px`
    drawHeartArt()
  }
  // The flight's pillar of light.
  if (p.beam) {
    b.width = Math.round(p.beam.w * dpr)
    b.height = Math.round(p.beam.h * dpr)
    b.style.width = `${p.beam.w}px`
    b.style.height = `${p.beam.h}px`
  }
}

/** The standing heart: the wall's pixel heart, drawn once, big, with room round it for its glow. */
function drawHeartArt() {
  const c = heart.value
  if (heartDrawn || !c) return
  c.width = (HEART_PAD * 2 + HEART.w) * HEART_ART_PX
  c.height = (HEART_PAD + HEART.h) * HEART_ART_PX
  const g = c.getContext('2d')
  if (!g) return
  g.imageSmoothingEnabled = false
  g.drawImage(heartImages().art, HEART_PAD * HEART_ART_PX, HEART_PAD * HEART_ART_PX, HEART.w * HEART_ART_PX, HEART.h * HEART_ART_PX)
  heartDrawn = true
}

/** The tile's canvas and its side in px, to draw the frame's face on. */
function tileCanvas() {
  const t = tile.value
  const ctx = t?.getContext('2d')
  return t && ctx ? { ctx, size: t.width } : null
}

/**
 * One frame with the wall tilted: shows the stage, tilts the plane, stands the
 * heart, hangs the frame, stands the pillar of light. Returns the plane's
 * canvas to draw the wall on.
 */
function place(look: StageLook, o: { calm: boolean; still: boolean }) {
  const p = plan, r = root.value, pl = plane.value, sc = scene.value, w = wall.value
  const ctx = w?.getContext('2d')
  if (!p || !r || !pl || !sc || !ctx) return null
  if (!shown) {
    r.style.display = 'block'
    shown = true
  }
  pl.style.left = `${p.W / 2 - p.AX}px`
  pl.style.top = `${look.ay - p.AY}px`
  pl.style.transform = `rotateX(${look.alpha}rad)`
  const sh = o.still ? 0 : look.shake ?? 0
  const jolt = () => ((Math.random() * 2 - 1) * sh).toFixed(1)
  sc.style.transform = sh > 0.4 ? `translate(${jolt()}px, ${jolt()}px)` : ''
  placeTile(p, look, o.calm)
  placeHeart(look, o.calm)
  placeBeam(p, look, o.calm)
  return { ctx, dpr: pdpr }
}

/** The frame in the air over its cell: height, scale, tilt towards the viewer, turn; its shadow on the wall. */
function placeTile(p: StageGeo, look: StageLook, calm: boolean) {
  const t = tile.value, sh = tileShadow.value
  if (!t || !sh) return
  const tl = look.tile
  if (!tl) {
    t.style.display = 'none'
    sh.style.display = 'none'
    return
  }
  t.style.display = 'block'
  t.style.transform = `translateZ(${tl.h.toFixed(1)}px) rotateX(${tl.rot}rad) rotateZ(${tl.turn}rad) rotateY(${tl.spin}rad) scale(${tl.scale})`
  t.style.filter = calm ? 'none' : `drop-shadow(0 0 ${(4 + 14 * tl.glow).toFixed(1)}px rgba(255, 200, 100, ${(0.3 + 0.55 * tl.glow).toFixed(2)}))`
  const lift = Math.min(1, tl.h / Math.max(1, p.hover ?? 1))
  const z = look.s * (p.side ?? 1) * (1.3 + 2.2 * lift)
  sh.style.display = 'block'
  sh.style.width = sh.style.height = `${z}px`
  sh.style.left = `${p.AX - z / 2}px`
  sh.style.top = `${p.AY - z / 2}px`
  sh.style.opacity = String(0.9 - 0.5 * lift)
  sh.style.transform = `translateZ(0.5px) rotateZ(${tl.turn}rad)`
}

/** The heart standing up out of the wall: hinged at its base, it turns to face the viewer; its shadow round its base. */
function placeHeart(look: StageLook, calm: boolean) {
  const h = heart.value, sh = heartShadow.value
  if (!h || !sh) return
  const hr = look.heart
  if (!hr) {
    h.style.display = 'none'
    sh.style.display = 'none'
    return
  }
  const w = (hr.w * (HEART.w + 2 * HEART_PAD)) / HEART.w, ht = (hr.h * (HEART.h + HEART_PAD)) / HEART.h
  h.style.display = 'block'
  h.style.width = `${w}px`
  h.style.height = `${ht}px`
  h.style.left = `${hr.x - w / 2}px`
  h.style.top = `${hr.y - ht}px`
  h.style.opacity = String(Math.min(1, hr.rise * 3))
  const k = 1 + hr.pump + 0.035 * hr.beat
  h.style.transform = `translateZ(1px) rotateX(${hr.rot * hr.rise}rad) scale(${k.toFixed(3)})`
  h.style.filter = calm ? 'none' : `drop-shadow(0 0 ${(10 + 26 * hr.beat).toFixed(1)}px rgba(255, 50, 80, ${Math.min(1, 0.45 + 0.45 * hr.beat).toFixed(2)}))`
  const sw = hr.w * 1.5, shh = hr.w * 1.1
  sh.style.display = 'block'
  sh.style.width = `${sw}px`
  sh.style.height = `${shh}px`
  sh.style.left = `${hr.x - sw / 2}px`
  sh.style.top = `${hr.y - shh * 0.7}px`
  sh.style.opacity = String(Math.min(1, hr.rise) * 0.85)
}

/** The flight's pillar of light: standing on its cell in the plane, turned back up to face the viewer; none with the effects off. */
function placeBeam(p: StageGeo, look: StageLook, calm: boolean) {
  const b = beam.value
  if (!b) return
  const bm = look.beam
  if (!bm || !p.beam || calm) {
    b.style.display = 'none'
    return
  }
  const { w, h } = p.beam
  const at = onPlane(p, look, bm.x, bm.y)
  b.style.display = 'block'
  b.style.left = `${at.x - w / 2}px`
  b.style.top = `${at.y - h}px`
  b.style.opacity = bm.a.toFixed(3)
  b.style.transform = `translateZ(1px) rotateX(${-look.alpha}rad)`
  const g = b.getContext('2d')
  if (g) paintBeam(g, w, h, dpr, look.t)
}

/** The canvas over the tilted scene, cleared, in screen px. */
function hudContext() {
  const c = hud.value, p = plan
  const ctx = c?.getContext('2d')
  if (!ctx || !p) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, p.W, p.H)
  return ctx
}

/** The wall lies flat again: the stage goes (the wall's own canvas shows the same view). */
function hide() {
  if (!shown || !root.value) return
  root.value.style.display = 'none'
  shown = false
}

/** The finale or the flight is over: hide, and let go of the big canvases. */
function release() {
  hide()
  plan = null
  for (const c of [wall.value, hud.value, tile.value, beam.value]) {
    if (!c) continue
    c.width = 1
    c.height = 1
  }
}

onBeforeUnmount(release)

defineExpose({ prepare, tileCanvas, place, hudContext, hide, release })
</script>

<template>
  <div ref="root" class="monument" aria-hidden="true">
    <div ref="scene" class="monument__scene">
      <div ref="plane" class="monument__plane">
        <canvas ref="wall" class="monument__wall" />
        <div ref="heartShadow" class="monument__shadow" />
        <canvas ref="heart" class="monument__heart" />
        <div ref="tileShadow" class="monument__shadow monument__shadow--tile" />
        <canvas ref="tile" class="monument__tile" />
        <canvas ref="beam" class="monument__beam" />
      </div>
    </div>
    <canvas ref="hud" class="monument__hud" />
  </div>
</template>

<style scoped>
.monument {
  position: absolute;
  inset: 0;
  display: none;
  overflow: hidden;
  pointer-events: none;
  background: #07050A;
}
.monument__scene {
  position: absolute;
  inset: 0;
}
.monument__plane {
  position: absolute;
  left: 0;
  top: 0;
  transform-style: preserve-3d;
}
.monument__wall {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
}
.monument__heart,
.monument__tile,
.monument__beam,
.monument__shadow {
  position: absolute;
  display: none;
  transform-origin: 50% 50%;
  backface-visibility: hidden;
}
.monument__heart,
.monument__beam {
  transform-origin: 50% 100%;
  image-rendering: pixelated;
}
.monument__shadow {
  background: radial-gradient(closest-side, rgba(0, 0, 0, 0.7), rgba(0, 0, 0, 0.3) 60%, rgba(0, 0, 0, 0));
}
.monument__shadow--tile {
  background: radial-gradient(closest-side, rgba(0, 0, 0, 0.75), rgba(0, 0, 0, 0.35) 55%, rgba(0, 0, 0, 0));
}
.monument__hud {
  position: absolute;
  left: 0;
  top: 0;
}
</style>
