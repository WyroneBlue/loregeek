<template>
    <!-- Signature layer of a travel (F9pCA): a 2D canvas between the scene
         and the UI, never over buttons, panels or text (note KHbga). -->
    <canvas
        ref="canvas"
        class="pointer-events-none size-full"
        aria-hidden="true"
        data-testid="travel-signature"
        :data-preset="layer.effect"
        :data-kind="layer.kind"
    />
</template>

<script setup lang="ts">
import type { SceneInsets } from '~/utils/sceneFraming'
import { easeIn, easeOut, easeTravel } from '~/utils/locationTravel'
import { travelRandom, signatureEnvelope, type SignatureLayer } from '~/utils/travelPresets'

/**
 * Draws one travel signature (utils/travelPresets.ts) frame by frame from the
 * travel clock: `progress()` is the signature window's progress (0..1), or
 * null once it is over. Generic particles, gradients, fog and light only.
 */
const props = defineProps<{
    layer: SignatureLayer
    progress: () => number | null
    /** What the HTML covers; effects centre on the free zone, where the world lands. */
    insets: SceneInsets
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
let context: CanvasRenderingContext2D | null = null
let frameId = 0
let width = 0
let height = 0

type Ctx = CanvasRenderingContext2D
interface Particle { a: number, b: number, c: number, d: number, e: number, f: number }

/** Stable particles per preset (seeded by the effect name). */
const particles: Particle[] = (() => {
    let seed = 7
    for (const char of props.layer.effect) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
    const random = travelRandom(seed)
    return Array.from({ length: props.layer.count }, () => ({ a: random(), b: random(), c: random(), d: random(), e: random(), f: random() }))
})()

const clamp01 = (value: number) => (value <= 0 ? 0 : value >= 1 ? 1 : value)
const span = (p: number, from: number, to: number) => clamp01((p - from) / (to - from))

function rgba(hex: string, alpha: number): string {
    const value = Number.parseInt(hex.slice(1), 16)
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`
}

function color(index: number): string {
    const list = props.layer.colors
    return list[index % list.length] ?? '#ffffff'
}

/** A soft round blob (radial gradient), the base of fog, glow and clouds. */
function blob(ctx: Ctx, x: number, y: number, radius: number, hex: string, alpha: number) {
    if (radius <= 0 || alpha <= 0) return
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, rgba(hex, alpha))
    gradient.addColorStop(1, rgba(hex, 0))
    ctx.fillStyle = gradient
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

interface Frame { w: number, h: number, m: number, fx: number, fy: number, p: number, env: number }

/** Vormir: three layers of tinted mist drift in (x −20% → 0), the camera pushes through, the mist parts to the edges. */
function drawMist(ctx: Ctx, { w, h, m, p, env }: Frame) {
    ctx.fillStyle = rgba(color(0), 0.22 * env)
    ctx.fillRect(0, 0, w, h)
    const drift = 1 - easeOut(span(p, 0, 0.4))
    const part = easeIn(span(p, 0.35, 1))
    const density = p < 0.4 ? 0.85 : p < 0.6 ? 0.85 - (p - 0.4) * 1.25 : 0.6 - (p - 0.6) * 0.75
    for (const q of particles) {
        const layer = Math.floor(q.a * 3)
        const parallax = [0.4, 0.7, 1][layer] ?? 1
        const side = q.b < 0.5 ? -1 : 1
        const x = q.b * w - drift * 0.2 * w * parallax + side * part * w * 0.6 * parallax
        const y = (0.1 + q.c * 0.8) * h
        blob(ctx, x, y, (0.28 + q.d * 0.3) * m * (1 + part * 0.4 * parallax), color(layer), env * density * (0.35 + 0.3 * parallax))
    }
}

/** Asgard: a narrow beam of prismatic light falls in from above, widens (6 → 46 px) and fades; stars stretch to streaks. */
function drawBeam(ctx: Ctx, { w, h, m, fx, p, env }: Frame) {
    const fall = easeOut(span(p, 0, 0.25)) * 0.6 + easeOut(span(p, 0.25, 0.45)) * 0.4
    const beamWidth = (6 + 40 * easeOut(span(p, 0.25, 0.6))) * Math.max(1, m / 700)
    const alpha = Math.min(1, p / 0.08) * (p < 0.6 ? 1 : 1 - span(p, 0.6, 1))
    const beamHeight = h * fall
    ctx.globalCompositeOperation = 'lighter'
    if (props.layer.glow) {
        const halo = ctx.createLinearGradient(fx - beamWidth * 2, 0, fx + beamWidth * 2, 0)
        halo.addColorStop(0, rgba(color(0), 0))
        halo.addColorStop(0.5, rgba(color(0), 0.1 * alpha))
        halo.addColorStop(1, rgba(color(0), 0))
        ctx.fillStyle = halo
        ctx.fillRect(fx - beamWidth * 2, 0, beamWidth * 4, beamHeight)
    }
    // Soft prismatic edges: the hues fade out at both sides, no hard bands.
    const prism = ctx.createLinearGradient(fx - beamWidth / 2, 0, fx + beamWidth / 2, 0)
    const hues = props.layer.colors.slice(1)
    prism.addColorStop(0, rgba(hues[0] ?? color(0), 0))
    hues.forEach((hex, index) => prism.addColorStop(0.1 + (0.8 * index) / Math.max(1, hues.length - 1), rgba(hex, 0.55 * alpha)))
    prism.addColorStop(1, rgba(hues.at(-1) ?? color(0), 0))
    ctx.fillStyle = prism
    ctx.fillRect(fx - beamWidth / 2, 0, beamWidth, beamHeight)
    ctx.fillStyle = rgba(color(0), 0.75 * alpha)
    ctx.fillRect(fx - beamWidth * 0.08, 0, beamWidth * 0.16, beamHeight)
    // Where the beam reaches: a small soft pool of light.
    blob(ctx, fx, beamHeight, beamWidth * 1.6, color(0), 0.2 * alpha * fall)
    const stretch = easeIn(span(p, 0.15, 0.55))
    ctx.lineCap = 'round'
    for (const q of particles) {
        const x = q.a * w
        const y = ((q.b + p * (0.4 + q.c * 0.6)) % 1) * h
        ctx.strokeStyle = rgba(color(0), (0.25 + 0.45 * q.d) * env)
        ctx.lineWidth = 1 + q.e
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + 2 + stretch * (20 + q.f * 50))
        ctx.stroke()
    }
}

/** Nidavellir: dark start; a nearly dead core flickers twice, flares (×6) and a warm wave sweeps over the forge rings. */
function drawCore(ctx: Ctx, { w, h, m, fx, fy, p, env }: Frame) {
    const dark = Math.min(1, p / 0.1) * (1 - easeOut(span(p, 0.55, 1)))
    ctx.fillStyle = rgba('#000000', 0.82 * dark)
    ctx.fillRect(0, 0, w, h)
    ctx.globalCompositeOperation = 'lighter'
    const flickerOff = (p > 0.07 && p < 0.1) || (p > 0.16 && p < 0.19)
    const flare = easeOut(span(p, 0.25, 0.45))
    const radius = 4 * (1 + 5 * flare)
    const coreAlpha = (flickerOff ? 0.08 : p < 0.25 ? 0.4 : 0.4 + 0.6 * flare) * Math.max(env, p < 0.4 ? 1 : 0)
    if (props.layer.glow) blob(ctx, fx, fy, radius * 7, color(1), 0.45 * coreAlpha)
    blob(ctx, fx, fy, radius * 2.2, color(0), coreAlpha)
    blob(ctx, fx, fy, radius, '#fff4dc', coreAlpha)
    const lit = span(p, 0.3, 0.55)
    const sweep = -Math.PI / 2 + Math.PI * 2 * easeTravel(span(p, 0.45, 0.95))
    ctx.lineCap = 'round'
    ;[0.2, 0.28, 0.36].forEach((size, index) => {
        const rx = m * size
        const ry = rx * 0.3
        ctx.strokeStyle = rgba(color(1), 0.18 * lit * env)
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.ellipse(fx, fy, rx, ry, -0.18, 0, Math.PI * 2)
        ctx.stroke()
        if (p > 0.45) {
            ctx.strokeStyle = rgba(color(0), 0.85 * env)
            ctx.lineWidth = 2.5 - index * 0.4
            ctx.beginPath()
            ctx.ellipse(fx, fy, rx, ry, -0.18, sweep - 0.9 + index * 0.25, sweep + index * 0.25)
            ctx.stroke()
        }
    })
}

/** Quantum: particles shoot outward from the point the title page shrank to (scale 1 → 5). */
function drawBurst(ctx: Ctx, { w, h, fx, fy, p, env }: Frame) {
    const reach = Math.hypot(w, h) * 0.6
    ctx.globalCompositeOperation = 'lighter'
    blob(ctx, fx, fy, 8 + 40 * easeOut(span(p, 0, 0.3)), color(2), 0.9 * env)
    ctx.lineCap = 'round'
    particles.forEach((q, index) => {
        const local = span(p, q.d * 0.35, 1)
        if (local <= 0) return
        const angle = q.a * Math.PI * 2
        const distance = easeIn(local) * reach * (0.45 + q.b * 0.75)
        const size = (0.8 + q.c * 1.6) * (1 + 4 * local)
        const length = size * 2 + distance * 0.12
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        ctx.strokeStyle = rgba(color(index % 2), (0.35 + 0.6 * local) * env)
        ctx.lineWidth = size
        ctx.beginPath()
        ctx.moveTo(fx + cos * Math.max(0, distance - length), fy + sin * Math.max(0, distance - length))
        ctx.lineTo(fx + cos * distance, fy + sin * distance)
        ctx.stroke()
    })
}

/** Sakaar: a round opening rushes at the camera (0.2 → 1.1 → past the edge) while debris tumbles past (180°/s). */
function drawPortal(ctx: Ctx, { m, fx, fy, p, env }: Frame) {
    const scale = p < 0.42 ? 0.2 + 0.9 * easeIn(p / 0.42) : 1.1 + 1.8 * easeIn(span(p, 0.42, 0.92))
    const radius = scale * m * 0.36
    ctx.fillStyle = rgba('#0a060c', 0.55 * env)
    ctx.beginPath()
    ctx.arc(fx, fy, radius * 0.86, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'lighter'
    const ring = ctx.createRadialGradient(fx, fy, radius * 0.7, fx, fy, radius * 1.15)
    ring.addColorStop(0, rgba(color(1), 0))
    ring.addColorStop(0.45, rgba(color(1), 0.55 * env))
    ring.addColorStop(0.62, rgba(color(0), 0.75 * env))
    ring.addColorStop(1, rgba(color(0), 0))
    ctx.fillStyle = ring
    ctx.beginPath()
    ctx.arc(fx, fy, radius * 1.15, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 2
    for (let i = 0; i < 5; i++) {
        const start = p * 5 + (i * Math.PI * 2) / 5
        ctx.strokeStyle = rgba(color(i % 2), 0.28 * env)
        ctx.beginPath()
        ctx.arc(fx, fy, radius * (0.3 + i * 0.1), start, start + 1.1)
        ctx.stroke()
    }
    ctx.globalCompositeOperation = 'source-over'
    const near = easeIn(p)
    const seconds = p * 0.6
    for (const q of particles) {
        const angle = q.a * Math.PI * 2
        const distance = (0.12 + q.b * 0.4) * m * (1 + 3.2 * near)
        const size = (4 + q.c * 10) * (1 + 5 * near)
        const rotation = q.d * Math.PI * 2 + (q.e < 0.5 ? -1 : 1) * Math.PI * seconds * (1 + q.f)
        const x = fx + Math.cos(angle) * distance
        const y = fy + Math.sin(angle) * distance
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rotation)
        ctx.fillStyle = rgba(color(2), 0.9 * env)
        ctx.strokeStyle = rgba(color(0), 0.5 * env)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(-size * (0.5 + q.e * 0.3), -size * 0.3)
        ctx.lineTo(size * 0.45, -size * (0.4 + q.f * 0.2))
        ctx.lineTo(size * (0.5 + q.d * 0.2), size * 0.35)
        ctx.lineTo(-size * 0.3, size * (0.45 + q.c * 0.2))
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
    }
}

/** Titan: ochre dust blows in diagonally (25°, from the upper right) in two bands, then settles (y +30%). */
function drawDust(ctx: Ctx, { w, h, m, p, env }: Frame) {
    const haze = ctx.createLinearGradient(w, 0, 0, h)
    haze.addColorStop(0, rgba(color(0), 0.3 * env))
    haze.addColorStop(1, rgba(color(1), 0.12 * env))
    ctx.fillStyle = haze
    ctx.fillRect(0, 0, w, h)
    const angle = (25 * Math.PI) / 180
    const dx = -Math.cos(angle)
    const dy = Math.sin(angle)
    const settle = easeOut(span(p, 0.5, 1))
    const travel = easeOut(span(p, 0, 0.6))
    const density = p < 0.42 ? 0.8 : 0.8 - 0.5 * span(p, 0.42, 0.92)
    ctx.lineCap = 'round'
    for (const q of particles) {
        const band = q.a < 0.5 ? 0.3 : 0.65
        const startX = w * (0.6 + q.b * 0.9)
        const startY = h * (band - 0.35 + q.c * 0.3)
        const distance = travel * (0.9 + q.d * 0.8) * (w + h) * 0.75
        const x = ((startX + dx * distance) % (w * 1.2) + w * 1.2) % (w * 1.2) - w * 0.1
        const y = startY + dy * distance + settle * h * 0.3
        if (y < -20 || y > h + 20) continue
        const length = (8 + q.e * 26) * (1 - settle * 0.8) * (m / 600 + 0.5)
        ctx.strokeStyle = rgba(color(Math.floor(q.f * 3)), density * env * (0.5 + 0.5 * q.e))
        ctx.lineWidth = 1 + q.f * 2
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - dx * length, y - dy * length)
        ctx.stroke()
    }
}

/** Knowhere: a dark mass looms out of the black; work lights switch on one by one (40 ms apart) and draw its shape. */
function drawLights(ctx: Ctx, { w, h, m, fx, fy, p }: Frame) {
    const fadeOut = 1 - span(p, 0.82, 1)
    const silhouette = Math.min(1, p / 0.12) * fadeOut
    ctx.fillStyle = rgba('#000000', 0.55 * silhouette)
    ctx.fillRect(0, 0, w, h)
    const radius = m * 0.3
    const points = 14
    ctx.fillStyle = rgba(color(2), 0.95 * silhouette)
    ctx.strokeStyle = rgba(color(0), 0.08 * silhouette)
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i <= points; i++) {
        const q = particles[i % particles.length]!
        const angle = (i / points) * Math.PI * 2
        const r = radius * (0.78 + q.a * 0.4) * (i % 2 ? 1 : 0.9)
        const x = fx + Math.cos(angle) * r * 1.15
        const y = fy + Math.sin(angle) * r * 0.85
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.globalCompositeOperation = 'lighter'
    const total = particles.length
    particles.forEach((q, index) => {
        const on = index < 2 ? index * 0.02 : 0.04 + ((index - 2) / Math.max(1, total - 2)) * 0.88
        const lit = span(p, on, on + 0.03)
        if (lit <= 0) return
        const angle = q.b * Math.PI * 2
        const r = radius * (0.15 + q.c * 0.7)
        const x = fx + Math.cos(angle) * r * 1.1
        const y = fy + Math.sin(angle) * r * 0.8
        const flicker = 0.85 + 0.15 * Math.sin(p * 40 * (1 + q.d) + q.e * 6)
        const alpha = lit * flicker * fadeOut
        if (props.layer.glow) blob(ctx, x, y, 12 + q.f * 6, color(1), 0.45 * alpha)
        blob(ctx, x, y, 3 + q.d * 1.5, color(0), alpha)
    })
}

/** Earth: the atmosphere rim brightens (0.3 → 0.9) as the globe comes closer, then a cloud veil passes (150 ms). */
function drawAtmosphere(ctx: Ctx, { w, h, m, fx, fy, p, env }: Frame) {
    const near = easeOut(span(p, 0, 0.5))
    const radius = m * 0.34 * (0.55 + 0.45 * near)
    const rim = (0.3 + 0.6 * easeOut(span(p, 0, 0.42))) * (1 - span(p, 0.7, 1))
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = rgba(color(1), 0.08 * rim)
    ctx.fillRect(0, 0, w, h)
    const ring = ctx.createRadialGradient(fx, fy, radius * 0.86, fx, fy, radius * 1.3)
    ring.addColorStop(0, rgba(color(0), 0))
    ring.addColorStop(0.15, rgba(color(0), 0.32 * rim))
    ring.addColorStop(0.4, rgba(color(1), 0.1 * rim))
    ring.addColorStop(1, rgba(color(0), 0))
    ctx.fillStyle = ring
    ctx.beginPath()
    ctx.arc(fx, fy, radius * 1.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    const veil = span(p, 0.72, 0.97)
    if (veil <= 0 || veil >= 1) return
    const veilAlpha = Math.sin(Math.PI * veil) * 0.8 * Math.max(env, 0.4)
    for (const q of particles) {
        const x = -0.35 * w + veil * 1.7 * w + (q.a - 0.5) * w * 0.5
        const y = (0.05 + q.b * 0.9) * h
        blob(ctx, x, y, (0.14 + q.c * 0.16) * m * 1.6, color(2), veilAlpha * (0.5 + 0.5 * q.d))
    }
}

/** Planet (type default): the camera comes in on an arc from the side; the day-night line slides over the sphere. */
function drawOrbit(ctx: Ctx, { m, fx, fy, w, h, p, env }: Frame) {
    const radius = m * 0.36
    const slide = easeTravel(span(p, 0, 0.9))
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    blob(ctx, fx - radius * 0.35, fy - radius * 0.1, radius * 1.1, color(0), 0.28 * env)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0, 0, 0, 1)'
    ctx.beginPath()
    ctx.arc(fx - radius * (1.6 - 1.3 * slide), fy, radius * 1.05, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.globalCompositeOperation = 'lighter'
    const sweep = Math.PI * 1.15 * easeOut(span(p, 0, 0.8))
    const start = Math.PI * 0.95
    ctx.strokeStyle = rgba(color(1), 0.5 * env)
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(fx, fy, w * 0.55, h * 0.18, -0.12, start, start + sweep)
    ctx.stroke()
    const head = start + sweep
    blob(ctx, fx + Math.cos(head) * w * 0.55, fy + Math.sin(head) * h * 0.18, 18, color(0), 0.8 * env)
}

/** Realm (type default): two veils of soft light part like a curtain. */
function drawVeil(ctx: Ctx, { w, h, p, env }: Frame) {
    const open = easeTravel(span(p, 0.1, 0.9)) * w * 0.55
    ctx.globalCompositeOperation = 'lighter'
    for (const side of [-1, 1]) {
        const inner = w / 2 + side * open
        const outer = side < 0 ? inner - w * 0.5 : inner + w * 0.5
        const gradient = ctx.createLinearGradient(outer, 0, inner, 0)
        gradient.addColorStop(0, rgba(color(1), 0))
        gradient.addColorStop(0.85, rgba(color(0), 0.4 * env))
        gradient.addColorStop(1, rgba(color(0), 0.7 * env))
        ctx.fillStyle = gradient
        ctx.fillRect(Math.min(inner, outer), 0, Math.abs(inner - outer), h)
    }
}

/** Dimension (type default): the picture breaks into mirrored planes that fold open into one whole. */
function drawFold(ctx: Ctx, { w, h, p, env }: Frame) {
    const strips = Math.max(3, particles.length)
    const stripWidth = w / strips
    const open = easeOut(span(p, 0, 0.7))
    ctx.lineWidth = 1
    for (let i = 0; i < strips; i++) {
        const mirror = i % 2 ? 1 : -1
        const visible = stripWidth * (0.2 + 0.8 * open)
        const x = i * stripWidth + (stripWidth - visible) / 2
        const tilt = (1 - open) * h * 0.12 * mirror
        ctx.fillStyle = rgba(color(0), 0.14 * env)
        ctx.strokeStyle = rgba(color(1), 0.4 * env)
        ctx.beginPath()
        ctx.moveTo(x, tilt)
        ctx.lineTo(x + visible, -tilt)
        ctx.lineTo(x + visible, h + tilt)
        ctx.lineTo(x, h - tilt)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
    }
}

/** Construct (type default): grid lines run to one point; the form goes from wireframe to solid. */
function drawGrid(ctx: Ctx, { w, h, fx, fy, p, env }: Frame) {
    const rays = particles.length
    ctx.strokeStyle = rgba(color(0), 0.45 * env)
    ctx.lineWidth = 1
    for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2
        const reach = easeOut(span(p, (i / rays) * 0.25, 0.45 + (i / rays) * 0.25))
        const far = Math.hypot(w, h)
        ctx.beginPath()
        ctx.moveTo(fx + Math.cos(angle) * far, fy + Math.sin(angle) * far)
        ctx.lineTo(fx + Math.cos(angle) * far * (1 - reach), fy + Math.sin(angle) * far * (1 - reach))
        ctx.stroke()
    }
    for (let j = 1; j <= 6; j++) {
        const shown = span(p, 0.15 + j * 0.06, 0.3 + j * 0.06)
        if (shown <= 0) continue
        const s = (j / 6) ** 2
        ctx.strokeStyle = rgba(color(0), 0.4 * env * shown)
        ctx.strokeRect(fx - (w / 2) * s, fy - (h / 2) * s, w * s, h * s)
    }
    const solid = span(p, 0.55, 0.85)
    if (solid > 0) {
        ctx.fillStyle = rgba(color(1), 0.12 * solid * env)
        ctx.fillRect(fx - w * 0.1, fy - h * 0.1, w * 0.2, h * 0.2)
    }
}

const DRAW: Record<SignatureLayer['kind'], (ctx: Ctx, frame: Frame) => void> = {
    mist: drawMist,
    beam: drawBeam,
    core: drawCore,
    burst: drawBurst,
    portal: drawPortal,
    dust: drawDust,
    lights: drawLights,
    atmosphere: drawAtmosphere,
    orbit: drawOrbit,
    veil: drawVeil,
    fold: drawFold,
    grid: drawGrid,
}

function resize() {
    const el = canvas.value
    if (!el) return
    const ratio = Math.min(window.devicePixelRatio || 1, props.layer.maxPixelRatio)
    width = el.clientWidth
    height = el.clientHeight
    el.width = Math.max(1, Math.round(width * ratio))
    el.height = Math.max(1, Math.round(height * ratio))
    context?.setTransform(ratio, 0, 0, ratio, 0, 0)
}

function draw() {
    const ctx = context
    if (!ctx) return
    const p = props.progress()
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, width, height)
    if (p === null) return
    const insets = props.insets
    const frame: Frame = {
        w: width,
        h: height,
        m: Math.min(width, height),
        fx: insets.left + Math.max(0, width - insets.left - insets.right) / 2,
        fy: insets.top + Math.max(0, height - insets.top - insets.bottom) / 2,
        p,
        env: signatureEnvelope(p),
    }
    DRAW[props.layer.kind](ctx, frame)
    ctx.globalCompositeOperation = 'source-over'
    frameId = requestAnimationFrame(draw)
}

onMounted(() => {
    context = canvas.value?.getContext('2d') ?? null
    resize()
    window.addEventListener('resize', resize)
    draw()
})

onBeforeUnmount(() => {
    cancelAnimationFrame(frameId)
    window.removeEventListener('resize', resize)
})
</script>
