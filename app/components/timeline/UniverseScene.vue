<template>
    <primitive :object="scene" />
</template>

<script setup lang="ts">
/**
 * The 3D timeline (LRGUI / nPwc3): one poster per title in one of the nine
 * layouts, in the timeline's own order, with a softly lit path between them.
 * Loaded lazily through UniverseCanvas; never import this from a page.
 *
 * The graphics preset caps the star, nebula and sparkle counts and the scene
 * theme sets the colours (the canvas remounts the scene when one of them
 * changes). Camera flights follow the chosen transition (utils/view3d.ts,
 * flightProfile); under reduced motion the camera jumps instead of flying and
 * stars, nebulae and posters stand still (no drift either).
 *
 * Framing: the camera target lands at the centre of the free zone
 * (useSceneFraming, anchor 'zone-centre'). The focused poster eases out of
 * its bob and layout drift, so it stays at that point, and zooming is a dolly
 * towards it (Per titel) or towards the cursor (Vrij), which keeps it there.
 */
import {
    Group, Mesh, PlaneGeometry, MeshBasicMaterial, BufferGeometry,
    Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending,
    Color, Vector3, Raycaster, Vector2, CatmullRomCurve3,
    TubeGeometry, DoubleSide, CanvasTexture, SRGBColorSpace,
    LinearFilter, FrontSide, Plane,
} from 'three'
import type { WebGLRenderer } from 'three'
import { gsap } from 'gsap'
import { useLoop, useTres } from '@tresjs/core'
import type { PhaseLabel } from '#shared/schemas'
import { boundsOf, overviewDistance, stepIndex, timelinePositions } from '~/utils/timelineLayout'
import { scrollSteps } from '~/utils/touchIntent'
import {
    clampDollyFactor, dollyToward, orbitPosition, timelineFocusMinDistance, timelineFocusPose,
    TIMELINE_CARD, TIMELINE_FOV, TIMELINE_MAX_DISTANCE,
    type FocusPose, type SceneInsets,
} from '~/utils/sceneFraming'
import {
    driftOffset, flightProfile, nebulaTint, OVERVIEW_FLIGHT_SECONDS, TITLE_FLIGHT_SECONDS,
    type QualityPreset, type SceneBehaviour, type SceneColors, type SceneControls, type SceneMotion,
    type View3dMovement, type View3dShape, type View3dTransition,
} from '~/utils/view3d'
import type { CameraCommand, PhaseMarker, ScreenRect, UniverseItem, UniverseSceneState } from '~/types/universe'

const props = defineProps<{
    items: UniverseItem[]
    focusedIndex: number
    hoveredSlug: string | null
    shape: View3dShape
    movement: View3dMovement
    motion: SceneMotion
    preset: QualityPreset
    command: CameraCommand | null
    colors: SceneColors
    behaviour: SceneBehaviour
    /** "Besturing": wheel and swipe steps, scroll speed. */
    controls: SceneControls
    /** Camera flight style ("Overgang"). */
    transition: View3dTransition
    /** Poster scale; fixed at 1 since 3D settings v3 (the framing maths keep the factor). */
    cardScale: number
    /** Translated phase names at the first poster of each phase; empty = off. */
    phaseMarkers: PhaseMarker[]
    /** Pixels the HTML covers around the scene; the focus point sits in the rest (v2 callout 6). */
    insets: SceneInsets
    /** Layout mirrored left to right ("Vorm spiegelen"). */
    mirrored: boolean
}>()

const emit = defineEmits<{
    hover: [slug: string | null]
    select: [index: number]
    'update:focusedIndex': [index: number]
    /** What the scene shows right now (test hook: data attributes on the page). */
    state: [state: UniverseSceneState]
    /** Dev/E2E builds only: the focused poster's height on screen as a share of the canvas. */
    focusY: [ratio: number]
    /** Where the focused poster sits on screen (CSS px), for the poster morph to the title page. */
    focusRect: [rect: ScreenRect]
    /** Touch in "Per titel": a held finger now rotates the camera (true) or no longer does (false). */
    rotating: [active: boolean]
}>()

const { showFps, sample } = useRenderStats()

interface PhaseColors { primary: string, bg: string, dark: string }

const NEUTRAL: PhaseColors = { primary: '#6B7280', bg: '#1e2028', dark: '#13141a' }
const PHASE_COLORS: Partial<Record<PhaseLabel, PhaseColors>> = {
    'Phase 1': { primary: '#EF4444', bg: '#3a1218', dark: '#1e0a0e' },
    'Phase 2': { primary: '#F97316', bg: '#3a1e0c', dark: '#1e1006' },
    'Phase 3': { primary: '#EAB308', bg: '#3a2e0a', dark: '#1e1805' },
    'Phase 4': { primary: '#8B5CF6', bg: '#28186a', dark: '#160e38' },
    'Phase 5': { primary: '#A78BFA', bg: '#2c1468', dark: '#180c38' },
    'Phase 6': { primary: '#14B8A6', bg: '#0a3a38', dark: '#061e1d' },
    'Pre-Phase 1': { primary: '#B45309', bg: '#2e1a06', dark: '#1a0e03' },
    'Pre-Phase 4': { primary: '#DC2626', bg: '#2e0a0a', dark: '#1a0505' },
    'Phase 1-5': { primary: '#6366F1', bg: '#1e1e3a', dark: '#10101e' },
}

function phaseColors(phase: PhaseLabel | null): PhaseColors {
    return (phase && PHASE_COLORS[phase]) || NEUTRAL
}

function rgbOf(hex: string) {
    const c = new Color(hex)
    return { r: Math.round(c.r * 255), g: Math.round(c.g * 255), b: Math.round(c.b * 255) }
}

const posterImageCache = new Map<string, HTMLImageElement>()

/** TMDB images go through the same-origin proxy so the canvas stays untainted. */
function posterProxyUrl(tmdbUrl: string): string {
    const match = tmdbUrl.match(/\/t\/p\/(w\d+\/.+\.jpg)/)
    return match ? `/api/poster/${match[1]}` : tmdbUrl
}

function loadPosterImage(url: string): Promise<HTMLImageElement> {
    const proxyUrl = posterProxyUrl(url)
    const cached = posterImageCache.get(proxyUrl)
    if (cached) return Promise.resolve(cached)
    return new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => {
            posterImageCache.set(proxyUrl, img)
            resolve(img)
        }
        img.onerror = reject
        img.src = proxyUrl
    })
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = []
    let current = ''
    for (const word of text.split(' ')) {
        const candidate = current ? `${current} ${word}` : word
        if (ctx.measureText(candidate).width > maxWidth && current) {
            lines.push(current)
            current = word
        }
        else {
            current = candidate
        }
    }
    if (current) lines.push(current)
    return lines
}

function drawWatchedMark(ctx: CanvasRenderingContext2D, w: number) {
    ctx.fillStyle = 'rgba(52,211,153,0.9)'
    ctx.beginPath()
    ctx.arc(w - 18, 18, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#070A12'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(w - 23, 18)
    ctx.lineTo(w - 19.5, 21.5)
    ctx.lineTo(w - 13, 14.5)
    ctx.stroke()
}

function createPosterTexture(item: UniverseItem, img?: HTMLImageElement): CanvasTexture {
    const w = 280
    const h = 400
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    if (!ctx) return tex

    const colors = phaseColors(item.phase)
    const rgb = rgbOf(colors.primary)
    const name = item.title.toUpperCase()

    if (img) {
        const imgAspect = img.width / img.height
        const canvasAspect = w / h
        let sx = 0, sy = 0, sw = img.width, sh = img.height
        if (imgAspect > canvasAspect) {
            sw = img.height * canvasAspect
            sx = (img.width - sw) / 2
        }
        else {
            sh = img.width / canvasAspect
            sy = (img.height - sh) / 2
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)

        // The title is always drawn on the poster (a fixed choice since 3D settings v3).
        const shade = ctx.createLinearGradient(0, h * 0.55, 0, h)
        shade.addColorStop(0, 'rgba(0,0,0,0)')
        shade.addColorStop(0.4, 'rgba(0,0,0,0.6)')
        shade.addColorStop(1, 'rgba(0,0,0,0.92)')
        ctx.fillStyle = shade
        ctx.fillRect(0, h * 0.55, w, h * 0.45)
        ctx.font = 'bold 16px system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        const lines = wrapLines(ctx, name, w - 30).slice(0, 2)
        lines.forEach((line, i) => {
            const y = h - 14 - (lines.length - 1 - i) * 20
            ctx.fillStyle = '#ffffff'
            ctx.fillText(line, w / 2, y, w - 30)
        })
    }
    else {
        // No image (offline, blocked or missing): a phase-tinted card that
        // always carries the title, otherwise it could not be told apart.
        const fill = ctx.createLinearGradient(0, 0, 0, h)
        fill.addColorStop(0, colors.bg)
        fill.addColorStop(0.5, colors.dark)
        fill.addColorStop(1, colors.bg)
        ctx.fillStyle = fill
        ctx.fillRect(0, 0, w, h)
        ctx.font = 'bold 18px system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        const lines = wrapLines(ctx, name, w - 40).slice(0, 3)
        const top = h / 2 - (lines.length * 23) / 2
        lines.forEach((line, i) => {
            ctx.fillStyle = '#ffffff'
            ctx.fillText(line, w / 2, top + i * 23, w - 40)
        })
    }

    ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.5)`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(1, 1, w - 2, h - 2, 6)
    ctx.stroke()
    if (item.status === 'watched') drawWatchedMark(ctx, w)
    tex.needsUpdate = true
    return tex
}

// Textures are cached per (title, watched, has-image); only the watched mark
// changes the drawing, so the other statuses share one texture.
const posterTexCache = new Map<string, CanvasTexture>()

function posterTexture(item: UniverseItem, img?: HTMLImageElement): CanvasTexture {
    const key = `${item.slug}:${item.status === 'watched' ? 'w' : 'o'}:${img ? 'img' : 'flat'}`
    let tex = posterTexCache.get(key)
    if (!tex) {
        tex = createPosterTexture(item, img)
        posterTexCache.set(key, tex)
    }
    return tex
}

// One white radial texture shared by every halo and nebula; the tint comes
// from MeshBasicMaterial.color.
function createSoftDiscTexture(): CanvasTexture {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        grad.addColorStop(0, 'rgba(255,255,255,0.6)')
        grad.addColorStop(0.2, 'rgba(255,255,255,0.25)')
        grad.addColorStop(0.5, 'rgba(255,255,255,0.06)')
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
    }
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    return tex
}

/**
 * Resting opacity of a poster that is neither focused nor hovered (the
 * focused one is never dimmed). Watched titles are slightly dimmed (3D
 * settings v3, no setting), so what is still to watch stands out; their
 * check mark and brighter halo stay, so dimming is never the only signal.
 * Skipped ones fade much further.
 */
function restingOpacity(status: UniverseItem['status'] | undefined): number {
    if (status === 'skipped') return 0.25
    if (status === 'watched') return 0.62
    return 0.88
}

const scene = new Group()
const raycaster = new Raycaster()
const pointerVec = new Vector2()

interface CardEntry {
    card: Mesh
    halo: Mesh
    slug: string
    basePos: Vector3
    index: number
    /** 0..1: how far the poster has eased out of its idle motion (1 while focused). */
    still: number
}

const cardMeshes: CardEntry[] = []
let clickTargets: Mesh[] = []
let positions: Vector3[] = []

const CARD_W = TIMELINE_CARD.width
const CARD_H = TIMELINE_CARD.height
const FOV = TIMELINE_FOV
const cardGeo = new PlaneGeometry(CARD_W, CARD_H)
const haloGeo = new PlaneGeometry(CARD_W * 3, CARD_H * 2.8)
const nebulaGeo = new PlaneGeometry(1, 1)
const softDiscTex = createSoftDiscTexture()

// Stars (count from the quality preset and the particle density).
const starTint = props.colors.stars ? new Color(props.colors.stars) : null
const starCount = props.preset.stars
const starGeo = new BufferGeometry()
const starPositions = new Float32Array(starCount * 3)
const starSizes = new Float32Array(starCount)
const starColors = new Float32Array(starCount * 3)
for (let i = 0; i < starCount; i++) {
    const r = 60 + Math.random() * 300
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.5
    starPositions[i * 3 + 2] = r * Math.cos(phi)
    starSizes[i] = Math.random() * 2 + 0.4
    const temp = Math.random()
    const natural = [
        temp < 0.3 ? 0.7 : temp < 0.6 ? 1.0 : 0.9,
        temp < 0.3 ? 0.85 : temp < 0.6 ? 0.95 : 0.92,
        temp < 0.3 ? 1.0 : temp < 0.6 ? 0.85 : 0.95,
    ] as const
    // A scene theme tints most stars; a third keeps its natural colour.
    const mix = starTint && i % 3 !== 0 ? 0.65 : 0
    starColors[i * 3] = natural[0] * (1 - mix) + (starTint?.r ?? 0) * mix
    starColors[i * 3 + 1] = natural[1] * (1 - mix) + (starTint?.g ?? 0) * mix
    starColors[i * 3 + 2] = natural[2] * (1 - mix) + (starTint?.b ?? 0) * mix
}
starGeo.setAttribute('position', new Float32BufferAttribute(starPositions, 3))
starGeo.setAttribute('aSize', new Float32BufferAttribute(starSizes, 1))
starGeo.setAttribute('aColor', new Float32BufferAttribute(starColors, 3))

const starTime = { value: 0 }
const starMat = new ShaderMaterial({
    vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        varying float vAlpha;
        varying vec3 vColor;
        uniform float uTime;
        void main() {
            vColor = aColor;
            float twinkle = sin(uTime * 1.5 + position.x * 0.06 + position.z * 0.09) * 0.4 + 0.6;
            vAlpha = (0.35 + aSize * 0.3) * twinkle;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (70.0 / -mvPos.z);
            gl_Position = projectionMatrix * mvPos;
        }
    `,
    fragmentShader: `
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = 1.0 - smoothstep(0.0, 0.1, d);
            float halo = 1.0 - smoothstep(0.0, 0.5, d);
            vec3 col = mix(vColor, vec3(1.0), core * 0.7);
            gl_FragColor = vec4(col, (halo * 0.55 + core * 0.55) * vAlpha);
        }
    `,
    uniforms: { uTime: starTime },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
})
const stars = new Points(starGeo, starMat)
scene.add(stars)

const nebulaGroup = new Group()
scene.add(nebulaGroup)

const staticDisposables: { dispose: () => void }[] = [starGeo, starMat, softDiscTex, cardGeo, haloGeo, nebulaGeo]

const NEBULAE: Array<[number, number, number, string, number]> = [
    [0, 2, -15, '#EF4444', 40],
    [25, 5, -20, '#F97316', 35],
    [-20, 2, -28, '#A78BFA', 40],
    [40, 6, -45, '#14B8A6', 35],
    [15, 10, -35, '#805AD5', 55],
    [50, 0, -10, '#EAB308', 45],
    [-35, -3, 5, '#6B7280', 30],
    [-45, 4, -18, '#B45309', 25],
    [-30, 10, -38, '#DC2626', 30],
    [60, 2, 5, '#6366F1', 28],
]
NEBULAE.slice(0, props.preset.nebulae).forEach(([x, y, z, own, size], index) => {
    const mat = new MeshBasicMaterial({
        map: softDiscTex, color: nebulaTint(props.colors, index, own), transparent: true, opacity: 0.12,
        blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    })
    staticDisposables.push(mat)
    const m = new Mesh(nebulaGeo, mat)
    m.position.set(x, y, z)
    m.scale.set(size, size, 1)
    m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0)
    nebulaGroup.add(m)
})

const pathGroup = new Group()
scene.add(pathGroup)
const cardGroup = new Group()
scene.add(cardGroup)

const cardDisposables: { dispose: () => void }[] = []
const pathDisposables: { dispose: () => void }[] = []
const pathOpacity = { value: 1 }
const pathTime = { value: 0 }
const pathOpacityUniform = { value: 1 }
const pathFrom = { value: new Color(props.colors.pathFrom) }
const pathTo = { value: new Color(props.colors.pathTo) }

function computePositions(): Vector3[] {
    return timelinePositions(props.shape, props.items.length, props.items.map(item => item.phase), props.mirrored)
        .map(([x, y, z]) => new Vector3(x, y, z))
}

function clearGroup(group: Group) {
    while (group.children.length > 0) {
        const child = group.children[0]
        if (child) group.remove(child)
    }
}

function buildPath(points: Vector3[]) {
    clearGroup(pathGroup)
    pathDisposables.forEach(d => d.dispose())
    pathDisposables.length = 0
    if (points.length < 2) return

    const curve = new CatmullRomCurve3(points.map(p => p.clone()), false, 'catmullrom', 0.3)
    const tubeGeo = new TubeGeometry(curve, points.length * 12, 0.015, 6, false)
    const tubeMat = new ShaderMaterial({
        vertexShader: `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform float uOpacity;
            uniform vec3 uFrom;
            uniform vec3 uTo;
            varying vec2 vUv;
            void main() {
                float energy = sin(vUv.x * 50.0 - uTime * 3.5) * 0.5 + 0.5;
                float alpha = 0.05 + energy * 0.18;
                vec3 color = mix(uFrom, uTo, vUv.x);
                gl_FragColor = vec4(color, alpha * uOpacity);
            }
        `,
        uniforms: { uTime: pathTime, uOpacity: pathOpacityUniform, uFrom: pathFrom, uTo: pathTo },
        transparent: true, blending: AdditiveBlending, depthWrite: false,
    })
    pathDisposables.push(tubeGeo, tubeMat)
    pathGroup.add(new Mesh(tubeGeo, tubeMat))

    const dotCount = points.length * props.preset.pathDotsPerTitle
    if (dotCount === 0) return
    const dotGeo = new BufferGeometry()
    const dPos = new Float32Array(dotCount * 3)
    const dSizes = new Float32Array(dotCount)
    const dProgress = new Float32Array(dotCount)
    for (let i = 0; i < dotCount; i++) {
        const t = i / dotCount
        const p = curve.getPoint(t)
        dPos[i * 3] = p.x
        dPos[i * 3 + 1] = p.y
        dPos[i * 3 + 2] = p.z
        dSizes[i] = 1.0 + Math.random() * 1.5
        dProgress[i] = t
    }
    dotGeo.setAttribute('position', new Float32BufferAttribute(dPos, 3))
    dotGeo.setAttribute('aSize', new Float32BufferAttribute(dSizes, 1))
    dotGeo.setAttribute('aProgress', new Float32BufferAttribute(dProgress, 1))
    const dotMat = new ShaderMaterial({
        vertexShader: `
            attribute float aSize;
            attribute float aProgress;
            uniform float uTime;
            varying float vAlpha;
            void main() {
                float wave = sin(aProgress * 70.0 - uTime * 4.5) * 0.5 + 0.5;
                vAlpha = 0.15 + wave * 0.5;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = aSize * (0.4 + wave * 0.6) * (25.0 / -mvPos.z);
                gl_Position = projectionMatrix * mvPos;
            }
        `,
        fragmentShader: `
            uniform float uOpacity;
            uniform vec3 uFrom;
            varying float vAlpha;
            void main() {
                float d = length(gl_PointCoord - vec2(0.5));
                if (d > 0.5) discard;
                float soft = 1.0 - smoothstep(0.0, 0.5, d);
                gl_FragColor = vec4(uFrom, soft * vAlpha * uOpacity);
            }
        `,
        uniforms: { uTime: pathTime, uOpacity: pathOpacityUniform, uFrom: pathFrom },
        transparent: true, blending: AdditiveBlending, depthWrite: false,
    })
    pathDisposables.push(dotGeo, dotMat)
    pathGroup.add(new Points(dotGeo, dotMat))
}

/** Moves the existing posters to the active shape; meshes are never rebuilt for a shape switch. */
function applyShape(animated: boolean) {
    positions = computePositions()
    for (const entry of cardMeshes) {
        const target = positions[entry.index]
        if (!target) continue
        gsap.killTweensOf(entry.basePos)
        if (animated) {
            gsap.to(entry.basePos, { x: target.x, y: target.y, z: target.z, duration: 1.2, ease: 'power3.inOut', delay: entry.index * 0.006 })
        }
        else {
            entry.basePos.copy(target)
        }
    }
    gsap.killTweensOf(pathOpacity)
    if (animated) {
        // The tube cannot morph: fade out, rebuild at the destination, fade in.
        gsap.to(pathOpacity, {
            value: 0, duration: 0.3, ease: 'power1.out',
            onComplete: () => {
                buildPath(positions)
                gsap.to(pathOpacity, { value: 1, duration: 0.6, ease: 'power1.in', delay: 0.9 })
            },
        })
    }
    else {
        pathOpacity.value = 1
        buildPath(positions)
    }
}

let lastStatus = new Map<string, string>()

function buildCards() {
    clearGroup(cardGroup)
    cardMeshes.length = 0
    cardDisposables.forEach(d => d.dispose())
    cardDisposables.length = 0
    posterTexCache.forEach(tex => tex.dispose())
    posterTexCache.clear()

    positions = computePositions()
    props.items.forEach((item, index) => {
        const pos = positions[index] ?? new Vector3()
        const cardMat = new MeshBasicMaterial({
            map: posterTexture(item), transparent: true,
            opacity: index === props.focusedIndex ? 1 : restingOpacity(item.status),
            side: FrontSide, depthWrite: false,
        })
        cardDisposables.push(cardMat)
        const card = new Mesh(cardGeo, cardMat)
        card.renderOrder = 2
        card.position.copy(pos)
        card.userData.index = index
        cardGroup.add(card)

        if (item.posterUrl) {
            loadPosterImage(item.posterUrl).then((img) => {
                const current = props.items[index]
                if (!current || current.slug !== item.slug) return
                cardMat.map = posterTexture(current, img)
                cardMat.needsUpdate = true
            }).catch(() => {})
        }

        const haloMat = new MeshBasicMaterial({
            map: softDiscTex, color: phaseColors(item.phase).primary, transparent: true,
            opacity: item.status === 'watched' ? 0.2 : 0.08,
            blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
        })
        cardDisposables.push(haloMat)
        const halo = new Mesh(haloGeo, haloMat)
        halo.renderOrder = 1
        halo.position.copy(pos)
        cardGroup.add(halo)

        cardMeshes.push({ card, halo, slug: item.slug, basePos: pos.clone(), index, still: index === props.focusedIndex ? 1 : 0 })
    })
    clickTargets = cardMeshes.map(entry => entry.card)
    lastStatus = new Map(props.items.map(item => [item.slug, item.status]))
    buildPath(positions)
}

const signature = (items: UniverseItem[]) => items.map(item => item.slug).join(',')

watch(() => props.items, (next, prev) => {
    if (signature(next) !== signature(prev ?? [])) {
        buildCards()
        buildPhaseLabels()
        flyToCard(props.focusedIndex)
        return
    }
    // Status changes only swap the affected poster texture.
    for (const entry of cardMeshes) {
        const item = next[entry.index]
        if (!item || lastStatus.get(item.slug) === item.status) continue
        const img = item.posterUrl ? posterImageCache.get(posterProxyUrl(item.posterUrl)) : undefined
        const mat = entry.card.material as MeshBasicMaterial
        mat.map = posterTexture(item, img)
        mat.needsUpdate = true
    }
    lastStatus = new Map(next.map(item => [item.slug, item.status]))
})

watch(() => props.shape, () => {
    applyShape(props.motion.animateCamera)
    flyToOverview()
    reportState()
})

// "Vorm spiegelen" mirrors the layout; the camera stays on the focused title.
watch(() => props.mirrored, () => {
    applyShape(props.motion.animateCamera)
    flyToCard(props.focusedIndex)
})

buildCards()

// Phase labels (Fase-labels): one small name plate above the first poster of each phase.
const labelGroup = new Group()
scene.add(labelGroup)
const labelDisposables: { dispose: () => void }[] = []
interface LabelEntry { mesh: Mesh, index: number }
const labelEntries: LabelEntry[] = []

function createLabelTexture(text: string): { tex: CanvasTexture, aspect: number } {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const font = '600 30px system-ui'
    let width = 160
    if (ctx) {
        ctx.font = font
        width = Math.ceil(ctx.measureText(text).width) + 36
    }
    canvas.width = width
    canvas.height = 52
    if (ctx) {
        ctx.fillStyle = 'rgba(7,10,18,0.78)'
        ctx.beginPath()
        ctx.roundRect(0, 0, width, 52, 26)
        ctx.fill()
        ctx.font = font
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(text, width / 2, 27)
    }
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    tex.minFilter = LinearFilter
    return { tex, aspect: width / 52 }
}

function buildPhaseLabels() {
    clearGroup(labelGroup)
    labelDisposables.forEach(d => d.dispose())
    labelDisposables.length = 0
    labelEntries.length = 0
    for (const marker of props.phaseMarkers) {
        if (!cardMeshes[marker.index]) continue
        const { tex, aspect } = createLabelTexture(marker.text)
        const height = 0.55
        const geo = new PlaneGeometry(height * aspect, height)
        const mat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: DoubleSide })
        labelDisposables.push(tex, geo, mat)
        const mesh = new Mesh(geo, mat)
        mesh.renderOrder = 3
        labelGroup.add(mesh)
        labelEntries.push({ mesh, index: marker.index })
    }
}
buildPhaseLabels()
watch(() => props.phaseMarkers.map(m => `${m.index}:${m.text}`).join('|'), buildPhaseLabels)

// The canvas clears with the theme background (TresCanvas clear-color); the
// renderer instance is fixed for the canvas' lifetime in Tres 5.
const { camera, renderer } = useTres()

// The focus point is the centre of the free zone between the HTML band, the
// panel or dock and (desktop) the side panel.
const framing = useSceneFraming(() => props.insets, { anchor: 'zone-centre' })
const config = useRuntimeConfig()
const testHooks = import.meta.dev || config.public.nativeStub === true

function reportState() {
    emit('state', { layout: props.shape, background: props.colors.background, cards: cardMeshes.length })
}
onMounted(reportState)

// Camera rig: cameraCenter + camState are composed in the frame callback. GSAP owns them
// while `cameraTweening`; drag/wheel targets take over again afterwards.
const canvasEl = renderer.domElement
// Touch in "Per titel": a drag scrolls through the titles, hold-then-drag rotates.
const gesture = usePointerGesture(canvasEl, { holdToRotate: () => props.movement === 'snap' })
watch(() => gesture.touchMode.value === 'rotate', active => emit('rotating', active))
const momentum = { x: 0, y: 0 }
let wasDraggingPrev = false
/** Finger travel of the current scrolling touch not yet turned into a title step. */
let scrollTravel = 0
/** The current touch already stepped by scrolling, so its release flick adds nothing. */
let scrolledThisGesture = false

const camState = { distance: 18, angleX: 0, angleY: 0.15 }
const targetAngle = { x: 0, y: 0.15 }
let targetDistance = 18
const cameraCenter = new Vector3(0, 0, 0)
const targetCenter = new Vector3(0, 0, 0)
let lastHoveredSlug: string | null = null
let idleTime = 0
let cameraTweening = false
let camTl: gsap.core.Timeline | null = null
/** Where the running flight ends, so a zoom can take it over instead of stopping it halfway. */
const flightEnd = { center: new Vector3(), distance: 18, angleX: 0, angleY: 0.15 }
const MIN_DISTANCE = 4
const MAX_DISTANCE = TIMELINE_MAX_DISTANCE

function shortestAngle(from: number, to: number) {
    return from + ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
}

function syncTargetsAndRelease() {
    targetCenter.copy(cameraCenter)
    targetDistance = camState.distance
    targetAngle.x = camState.angleX
    targetAngle.y = camState.angleY
    cameraTweening = false
}

function killCameraTweens() {
    if (camTl) {
        camTl.kill()
        camTl = null
    }
    if (cameraTweening) syncTargetsAndRelease()
}

/** Stops a running flight but lets the damped follow finish it: the camera still ends where it was going. */
function handOverFlight() {
    if (!camTl || !cameraTweening) return
    camTl.kill()
    camTl = null
    targetCenter.copy(flightEnd.center)
    targetDistance = flightEnd.distance
    targetAngle.x = flightEnd.angleX
    targetAngle.y = flightEnd.angleY
    cameraTweening = false
}

interface FlyTarget {
    center?: Vector3
    distance?: number
    angleX?: number
    angleY?: number
    /** Base duration in seconds (the "smooth" look); the transition scales it. */
    duration?: number
    /** Rapid stepping: capped short flight (RAPID_FLIGHT_SECONDS). */
    rapid?: boolean
}

function flyTo(opts: FlyTarget) {
    killCameraTweens()
    idleTime = 0
    const { duration, ease } = flightProfile(props.transition, props.motion, opts.duration ?? 1.1, opts.rapid)
    const angleX = opts.angleX != null ? shortestAngle(camState.angleX, opts.angleX) : undefined
    if (duration === 0) {
        // Reduced motion or "Direct": the camera jumps to the end state.
        if (opts.center) cameraCenter.copy(opts.center)
        if (opts.distance != null) camState.distance = opts.distance
        if (opts.angleY != null) camState.angleY = opts.angleY
        if (angleX != null) camState.angleX = angleX
        syncTargetsAndRelease()
        return
    }
    cameraTweening = true
    flightEnd.center.copy(opts.center ?? cameraCenter)
    flightEnd.distance = opts.distance ?? camState.distance
    flightEnd.angleX = angleX ?? camState.angleX
    flightEnd.angleY = opts.angleY ?? camState.angleY
    camTl = gsap.timeline({ onComplete: () => {
        camTl = null
        syncTargetsAndRelease()
    } })
    if (opts.center) camTl.to(cameraCenter, { x: opts.center.x, y: opts.center.y, z: opts.center.z, duration, ease }, 0)
    const stateTarget: Record<string, number> = {}
    if (opts.distance != null) stateTarget.distance = opts.distance
    if (opts.angleY != null) stateTarget.angleY = opts.angleY
    if (angleX != null) stateTarget.angleX = angleX
    if (Object.keys(stateTarget).length > 0) camTl.to(camState, { ...stateTarget, duration, ease }, 0)
}

/** The camera pose that frames the poster in the free zone (utils/sceneFraming.ts). */
function focusPose(entry: CardEntry): FocusPose {
    const { width, height } = framing.size()
    return timelineFocusPose(entry.basePos.toArray(), props.cardScale, width, height, props.insets)
}

// Rapid prev/next stepping shortens the flight so the camera keeps pace.
let lastFlyAt = 0

function flyToCard(index: number) {
    const entry = cardMeshes[index]
    if (!entry) return
    const now = performance.now()
    const rapid = now - lastFlyAt < 700
    lastFlyAt = now
    const pose = focusPose(entry)
    flyTo({
        center: new Vector3(...pose.center),
        distance: pose.distance,
        angleX: pose.angleX,
        angleY: pose.angleY,
        duration: TITLE_FLIGHT_SECONDS,
        rapid,
    })
}

function flyToOverview() {
    const { center, radius } = boundsOf(positions.map(p => [p.x, p.y, p.z]))
    flyTo({ center: new Vector3(...center), distance: overviewDistance(radius, FOV), angleY: 0.28, duration: OVERVIEW_FLIGHT_SECONDS })
}

// The camera always follows the focused title (a fixed choice since 3D settings v3).
watch(() => props.focusedIndex, (index) => {
    flyToCard(index)
})

watch(() => props.command, (command) => {
    if (!command) return
    if (command.kind === 'reset') {
        flyToOverview()
        return
    }
    // The buttons have no cursor: towards the focused poster, or straight ahead in Vrij.
    zoomBy(command.kind === 'zoomIn' ? 0.75 : 1.33, props.movement === 'snap' ? 'focused' : 'ahead')
})

/** Opens on the focused title ("Hier ben je") without a flight, once the camera knows its aspect. */
let framesUntilPlaced = 3
function placeOnFocused() {
    const entry = cardMeshes[props.focusedIndex]
    if (!entry) return
    const pose = focusPose(entry)
    cameraCenter.set(...pose.center)
    camState.distance = pose.distance
    camState.angleX = pose.angleX
    camState.angleY = pose.angleY
    syncTargetsAndRelease()
}
onMounted(placeOnFocused)

onUnmounted(() => {
    camTl?.kill()
    gsap.killTweensOf(pathOpacity)
    cardMeshes.forEach(entry => gsap.killTweensOf(entry.basePos))
    cardDisposables.forEach(d => d.dispose())
    pathDisposables.forEach(d => d.dispose())
    labelDisposables.forEach(d => d.dispose())
    staticDisposables.forEach(d => d.dispose())
    posterTexCache.forEach(tex => tex.dispose())
    posterTexCache.clear()
})

let wheelAccum = 0
/** performance.now() until which the wheel is ignored after a title step (scroll speed "Rustig"). */
let wheelCooldownUntil = 0

/** One title forward (+1) or back (-1) from the focused one, as the user asked by wheel or flick. */
function stepFocus(delta: number) {
    const next = stepIndex(props.focusedIndex, delta, cardMeshes.length)
    if (next !== props.focusedIndex) emit('update:focusedIndex', next)
}

const _rigCam: [number, number, number] = [0, 0, 0]
const _dollyPoint = new Vector3()
const _viewDir = new Vector3()
const _zoomPlane = new Plane()
const _zoneProbe = new Vector3()

/** True when `point` lies in front of the camera and inside the free zone on screen. */
function inFreeZone(point: Vector3): boolean {
    const cam = camera.value
    if (!cam) return false
    cam.updateMatrixWorld()
    _zoneProbe.copy(point).project(cam)
    if (_zoneProbe.z > 1 || _zoneProbe.z < -1) return false
    const { width, height } = framing.size()
    const zone = framing.zone()
    const x = ((_zoneProbe.x + 1) / 2) * width
    const y = ((1 - _zoneProbe.y) / 2) * height
    return x >= zone.left && x <= zone.left + zone.width && y >= zone.top && y <= zone.top + zone.height
}

/** The world point under the cursor: the poster it points at, else that spot at the depth of the camera target. */
function pointUnderCursor(out: Vector3): boolean {
    const cam = camera.value
    if (!cam) return false
    pointerVec.set(gesture.pointer.x, gesture.pointer.y)
    raycaster.setFromCamera(pointerVec, cam)
    const hit = raycaster.intersectObjects(clickTargets, false)[0]
    if (hit) {
        out.copy(hit.point)
        return true
    }
    cam.getWorldDirection(_viewDir)
    _zoomPlane.setFromNormalAndCoplanarPoint(_viewDir, cameraCenter)
    return raycaster.ray.intersectPlane(_zoomPlane, out) !== null
}

/**
 * Zooms by `rawFactor` (< 1 = in) as a dolly (utils/sceneFraming.ts):
 * - 'focused' (Per titel): towards the focused poster, which keeps its spot
 *   on screen (the free-zone centre once framed) and never grows past the
 *   free zone. Not in view (behind the camera, off to a side): straight ahead.
 * - 'cursor' (Vrij, wheel): towards the point under the cursor.
 * - 'ahead': along the view axis, towards the camera target.
 * A running flight is handed over to the damped follow first, so a zoom right
 * after prev/next still ends on the poster.
 */
function zoomBy(rawFactor: number, toward: 'focused' | 'cursor' | 'ahead') {
    handOverFlight()
    idleTime = 0
    let point: Vector3 | null = null
    let pointMin: number | undefined
    if (toward === 'focused') {
        const entry = cardMeshes[props.focusedIndex]
        if (entry && inFreeZone(entry.basePos)) {
            point = _dollyPoint.copy(entry.basePos)
            const { width, height } = framing.size()
            pointMin = timelineFocusMinDistance(props.cardScale, width, height, props.insets)
        }
    }
    else if (toward === 'cursor' && pointUnderCursor(_dollyPoint)) {
        point = _dollyPoint
    }
    const center = targetCenter.toArray() as [number, number, number]
    const target = point ? (point.toArray() as [number, number, number]) : center
    orbitPosition(center, targetAngle.x, targetAngle.y, targetDistance, _rigCam)
    const pointDistance = Math.hypot(_rigCam[0] - target[0], _rigCam[1] - target[1], _rigCam[2] - target[2])
    const factor = clampDollyFactor(rawFactor, { distance: targetDistance, min: MIN_DISTANCE, max: MAX_DISTANCE, pointDistance, pointMin })
    if (factor === 1) return
    const rig = dollyToward(center, targetDistance, target, factor)
    targetCenter.fromArray(rig.center)
    targetDistance = rig.distance
}

/** Frame-rate independent smoothing. */
function damp(factor: number, dt: number) {
    return 1 - Math.pow(1 - factor, dt * 60)
}

// Scratch objects: the loop must not allocate.
const _billboardDir = new Vector3()
const _toCard = new Vector3()
const _toFocused = new Vector3()
const _scaleTarget = new Vector3()
const ZERO_DRIFT: [number, number, number] = [0, 0, 0]
/** Seconds the focused poster takes to come to rest (about one camera flight). */
const STILL_SECONDS = 0.8
const _center: [number, number, number] = [0, 0, 0]
const _orbit: [number, number, number] = [0, 0, 0]
const _projected = new Vector3()
let focusReportIn = 0
let lastFocusY = -1
const _corner = new Vector3()
let rectReportIn = 0
let lastRectKey = ''
const CARD_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const

/** Below this opacity a poster has faded out of the way (it stands in front of the focused one) and lets taps through. */
const PICKABLE_OPACITY = 0.15

function pick(): number | null {
    if (!camera.value) return null
    pointerVec.set(gesture.pointer.x, gesture.pointer.y)
    raycaster.setFromCamera(pointerVec, camera.value)
    const hit = raycaster.intersectObjects(clickTargets, false).find(i =>
        typeof i.object.userData.index === 'number'
        && ((i.object as Mesh).material as MeshBasicMaterial).opacity >= PICKABLE_OPACITY)
    return hit ? (hit.object.userData.index as number) : null
}

const { onBeforeRender } = useLoop()
let elapsed = 0

onBeforeRender(({ delta }) => {
    if (framesUntilPlaced > 0 && --framesUntilPlaced === 0 && !cameraTweening) placeOnFocused()
    const animate = props.motion.animateBackground
    if (animate) elapsed += delta
    starTime.value = elapsed
    pathTime.value = elapsed
    pathOpacityUniform.value = pathOpacity.value

    const sens = 0.004 * (gesture.pointerType.value === 'touch' ? 1.5 : 1)

    if (gesture.isDragging.value && !wasDraggingPrev) {
        scrollTravel = 0
        scrolledThisGesture = false
    }
    const scroll = gesture.consumeScroll()
    if (scroll !== 0) {
        idleTime = 0
        scrollTravel += scroll
        const { steps, rest } = scrollSteps(scrollTravel)
        if (steps !== 0) {
            momentum.x = 0
            momentum.y = 0
            stepFocus(steps * props.controls.swipeStep)
            scrollTravel = rest
            scrolledThisGesture = true
        }
    }

    if (gesture.isDragging.value) {
        const drag = gesture.consumeDrag()
        killCameraTweens()
        idleTime = 0
        targetAngle.x -= drag.x * sens
        targetAngle.y = Math.max(-0.6, Math.min(0.6, targetAngle.y + drag.y * sens))
    }

    const wheel = gesture.consumeWheel()
    if (wheel.delta !== 0) {
        idleTime = 0
        if (wheel.ctrl) {
            // Trackpad pinch or ctrl + wheel: the old step (delta * 0.004 units) as a factor.
            zoomBy(Math.max(0.05, 1 + (wheel.delta * 0.004) / Math.max(1, targetDistance)), props.movement === 'snap' ? 'focused' : 'cursor')
        }
        else if (props.movement === 'snap') {
            // Per titel: wheel pixels add up to one step ("Scrollsnelheid"); the
            // direction setting decides which way is forward. During the
            // cooldown after a step the rest of a long trackpad swipe is dropped.
            const { step, cooldownMs } = props.controls.scroll
            const now = performance.now()
            if (now < wheelCooldownUntil) {
                wheelAccum = 0
            }
            else {
                wheelAccum += wheel.delta
                if (Math.abs(wheelAccum) >= step) {
                    stepFocus((wheelAccum > 0 ? 1 : -1) * props.controls.wheelStep)
                    wheelAccum = 0
                    wheelCooldownUntil = now + cooldownMs
                }
            }
        }
        else {
            // A fast inward flick can push the factor to 0 or below; keep a small positive step (as pinch does).
            zoomBy(Math.max(0.05, 1 + (wheel.delta * 0.02 * props.controls.scroll.zoomFactor) / Math.max(1, targetDistance)), 'cursor')
        }
    }

    // Pinch: towards the focused poster in Per titel, straight ahead in Vrij
    // (the gesture tracks the last finger, not the pinch centre).
    const pinch = gesture.consumePinch()
    if (pinch !== 0) zoomBy(Math.max(0.05, 1 - pinch), props.movement === 'snap' ? 'focused' : 'ahead')

    // Release momentum only after rotating (never after scrolling through titles).
    if (!gesture.isDragging.value && wasDraggingPrev && gesture.didRotate()) {
        const vel = gesture.getVelocity()
        momentum.x = vel.x
        momentum.y = vel.y
    }
    wasDraggingPrev = gesture.isDragging.value

    // Swipe: a quick sideways touch flick steps one title in Per titel (its
    // short drag is undone by the flight); in Vrij it stays a rotation.
    const flick = gesture.consumeFlick()
    if (flick && props.movement === 'snap' && !scrolledThisGesture) {
        momentum.x = 0
        momentum.y = 0
        stepFocus(flick === 'left' ? props.controls.swipeStep : -props.controls.swipeStep)
    }

    if (!gesture.isDragging.value && !cameraTweening && (Math.abs(momentum.x) > 0.0001 || Math.abs(momentum.y) > 0.0001)) {
        targetAngle.x -= momentum.x * sens
        targetAngle.y = Math.max(-0.6, Math.min(0.6, targetAngle.y + momentum.y * sens))
        const decay = Math.pow(0.92, delta * 60)
        momentum.x *= decay
        momentum.y *= decay
    }

    if (gesture.consumeTap()) {
        const index = pick()
        if (index !== null) emit('select', index)
    }

    if (gesture.isPointerDirty()) {
        gesture.clearPointerDirty()
        const index = pick()
        const slug = index === null ? null : cardMeshes[index]?.slug ?? null
        if (slug !== lastHoveredSlug) {
            lastHoveredSlug = slug
            emit('hover', slug)
        }
    }

    if (!cameraTweening) {
        const reduced = !props.motion.animateCamera
        const af = reduced ? 1 : damp(0.08, delta)
        camState.angleX += (targetAngle.x - camState.angleX) * af
        camState.angleY += (targetAngle.y - camState.angleY) * af
        // Centre and distance ease at the same rate, so a dolly keeps its point on screen all the way.
        camState.distance += (targetDistance - camState.distance) * af
        cameraCenter.lerp(targetCenter, af)
    }

    idleTime += delta
    if (animate && idleTime > 6 && !cameraTweening && !gesture.isDragging.value) {
        targetAngle.x += delta * 0.04
    }

    if (camera.value) {
        orbitPosition(cameraCenter.toArray(_center), camState.angleX, camState.angleY, camState.distance, _orbit)
        camera.value.position.fromArray(_orbit)
        camera.value.lookAt(cameraCenter)
    }

    const focusedEntry = cardMeshes[props.focusedIndex]
    const drift = animate && props.behaviour.drift

    for (const entry of cardMeshes) {
        const { card, halo, slug, basePos, index } = entry
        const item = props.items[index]
        const hover = slug === props.hoveredSlug
        const focused = index === props.focusedIndex
        const cardMat = card.material as MeshBasicMaterial
        const haloMat = halo.material as MeshBasicMaterial

        // The focused poster eases out of its bob and drift (STILL_SECONDS) and
        // back in once another title takes over, so it holds the framed spot.
        entry.still = animate
            ? Math.min(1, Math.max(0, entry.still + (focused ? delta : -delta) / STILL_SECONDS))
            : (focused ? 1 : 0)
        const sway = 1 - entry.still * entry.still * (3 - 2 * entry.still)
        const bob = animate ? Math.sin(elapsed * (0.4 + (index % 5) * 0.08) + basePos.x * 0.3 + index * 1.1) * (0.08 + (index % 3) * 0.03) * sway : 0
        const [dx, dy, dz] = drift ? driftOffset(index, elapsed) : ZERO_DRIFT
        card.position.set(basePos.x + dx * sway, basePos.y + bob + dy * sway, basePos.z + dz * sway)
        halo.position.set(card.position.x, card.position.y, card.position.z - 0.15)

        if (camera.value) {
            _billboardDir.subVectors(camera.value.position, card.position)
            const angle = Math.atan2(_billboardDir.x, _billboardDir.z)
            card.rotation.y += (angle - card.rotation.y) * (animate ? damp(0.15, delta) : 1)
            halo.rotation.y = card.rotation.y
        }

        // Posters between the camera and the focused poster fade out of the way.
        let occlude = 0
        if (camera.value && focusedEntry && !focused) {
            const camPos = camera.value.position
            const distToCard = camPos.distanceTo(card.position)
            const distToFocused = camPos.distanceTo(focusedEntry.card.position)
            if (distToCard < distToFocused) {
                _toCard.subVectors(card.position, camPos).normalize()
                _toFocused.subVectors(focusedEntry.card.position, camPos).normalize()
                const dot = _toCard.dot(_toFocused)
                if (dot > 0.55) occlude = Math.min(1, (dot - 0.55) / 0.3)
            }
            if (occlude < 1 && distToCard < distToFocused * 0.85) {
                const proximity = 1 - Math.min(1, (distToFocused * 0.85 - distToCard) / 4)
                occlude = Math.max(occlude, 1 - proximity)
            }
        }

        const targetScale = (focused ? 1.2 : hover ? 1.08 : 1) * props.cardScale
        card.scale.lerp(_scaleTarget.set(targetScale, targetScale, 1), damp(focused ? 0.18 : 0.12, delta))
        halo.scale.copy(card.scale)

        const baseOpacity = focused || hover ? 1 : restingOpacity(item?.status)
        const targetOpacity = baseOpacity * (1 - occlude * 0.97)
        cardMat.opacity += (targetOpacity - cardMat.opacity) * damp(0.18, delta)

        const pulse = focused && animate ? Math.sin(elapsed * 2) * 0.06 : 0
        const baseHalo = focused ? 0.5 + pulse : hover ? 0.32 : item?.status === 'watched' ? 0.22 : 0.09
        haloMat.opacity += (baseHalo * (1 - occlude) - haloMat.opacity) * damp(0.14, delta)
    }

    for (const label of labelEntries) {
        const card = cardMeshes[label.index]?.card
        if (!card) continue
        label.mesh.position.set(card.position.x, card.position.y + (CARD_H * card.scale.y) / 2 + 0.55, card.position.z)
        if (camera.value) label.mesh.quaternion.copy(camera.value.quaternion)
    }

    if (animate) {
        stars.rotation.y = elapsed * 0.008
        stars.rotation.x = elapsed * 0.003
        nebulaGroup.children.forEach((n, i) => {
            n.rotation.z = elapsed * 0.012 * (i % 2 === 0 ? 1 : -1)
            const mat = (n as Mesh).material as MeshBasicMaterial
            mat.opacity = 0.12 + Math.sin(elapsed * 0.2 + i * 1.8) * 0.06
        })
    }

    // Test hook (dev/E2E builds): where the focused poster (and the next one) sit on screen.
    if (testHooks && focusedEntry && camera.value && (focusReportIn -= delta) <= 0) {
        focusReportIn = 0.2
        camera.value.updateMatrixWorld()
        _projected.copy(focusedEntry.card.position).project(camera.value)
        const ratio = Math.round(((1 - _projected.y) / 2) * 1000) / 1000
        // Both axes on the canvas itself (the host only carries data-focus-y).
        canvasEl.dataset.focusX = String(Math.round(((_projected.x + 1) / 2) * 1000) / 1000)
        canvasEl.dataset.focusY = String(ratio)
        // The next poster too, so poster-click tests can tap a title that is not focused.
        const nextEntry = cardMeshes[props.focusedIndex + 1]
        if (nextEntry) {
            _projected.copy(nextEntry.card.position).project(camera.value)
            canvasEl.dataset.nextX = String(Math.round(((_projected.x + 1) / 2) * 1000) / 1000)
            canvasEl.dataset.nextY = String(Math.round(((1 - _projected.y) / 2) * 1000) / 1000)
        }
        else {
            delete canvasEl.dataset.nextX
            delete canvasEl.dataset.nextY
        }
        if (ratio !== lastFocusY) {
            lastFocusY = ratio
            emit('focusY', ratio)
        }
    }

    // The focused poster's box on screen: the page lays an HTML copy over it
    // while it morphs into the title page (useSharedPoster).
    if (focusedEntry && camera.value && (rectReportIn -= delta) <= 0) {
        rectReportIn = 0.15
        camera.value.updateMatrixWorld()
        const card = focusedEntry.card
        card.updateMatrixWorld()
        const box = canvasEl.getBoundingClientRect()
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        let inFront = true
        for (const [cx, cy] of CARD_CORNERS) {
            _corner.set((cx * CARD_W) / 2, (cy * CARD_H) / 2, 0).applyMatrix4(card.matrixWorld).project(camera.value)
            if (_corner.z > 1) inFront = false
            const px = box.left + ((_corner.x + 1) / 2) * box.width
            const py = box.top + ((1 - _corner.y) / 2) * box.height
            minX = Math.min(minX, px)
            minY = Math.min(minY, py)
            maxX = Math.max(maxX, px)
            maxY = Math.max(maxY, py)
        }
        if (inFront) {
            const rect = { x: Math.round(minX), y: Math.round(minY), width: Math.round(maxX - minX), height: Math.round(maxY - minY) }
            const key = `${rect.x},${rect.y},${rect.width},${rect.height}`
            if (key !== lastRectKey) {
                lastRectKey = key
                emit('focusRect', rect)
            }
        }
    }

    if (import.meta.dev && showFps.value) sample(renderer as WebGLRenderer, delta)
})
</script>
