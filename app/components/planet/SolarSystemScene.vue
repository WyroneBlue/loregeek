<template>
    <primitive :object="scene" />
</template>

<script setup lang="ts">
/**
 * Werelden (o782P / gdXg9): the worlds of the MCU as planets, realms,
 * dimensions and constructs in one of nine layouts (orbital rings by
 * default). Loaded lazily through WorldsCanvas; never import this from a page.
 *
 * Labels come in translated (`labels`); the type filter hides the other
 * worlds. The scene theme colours the background, stars and nebulae. Under
 * reduced motion the camera jumps and nothing drifts, spins or twinkles.
 */
import {
    Group, Mesh, SphereGeometry, PlaneGeometry, BufferGeometry,
    Float32BufferAttribute, Points, ShaderMaterial, MeshBasicMaterial,
    AdditiveBlending, Color, Vector3, Raycaster, Vector2,
    DoubleSide, CanvasTexture, LinearFilter, FrontSide, IcosahedronGeometry,
} from 'three'
import { useLoop, useTres } from '@tresjs/core'
import gsap from 'gsap'
import type { Location, LocationType } from '#shared/schemas'
import type { CameraCommand, UniverseSceneState } from '~/types/universe'
import {
    driftOffset, flightDuration, nebulaTint,
    type QualityPreset, type SceneBehaviour, type SceneColors, type SceneMotion, type WorldsLayout,
} from '~/utils/view3d'
import { worldsLayoutPositions } from '~/composables/usePlanetLayout'
import { boundsOf, overviewDistance } from '~/utils/timelineLayout'
import { createPlanetSurfaceTexture } from '~/composables/usePlanetSurface'
import type { SceneInsets } from '~/utils/sceneFraming'

const props = defineProps<{
    worlds: Location[]
    /** Second label line per world id ("7 titels · Rijk"). */
    labels: Record<string, string>
    /** World ids that still have unwatched titles (soft pulse). */
    unwatched: string[]
    hoveredCode: string | null
    selectedCode: string | null
    filterType: LocationType | null
    motion: SceneMotion
    preset: QualityPreset
    command: CameraCommand | null
    layout: WorldsLayout
    colors: SceneColors
    behaviour: SceneBehaviour
    /** Pixels the HTML covers around the scene; the camera target lands in the rest. */
    insets: SceneInsets
}>()

const emit = defineEmits<{
    hover: [code: string | null]
    select: [code: string | null]
    /** What the scene shows right now (test hook: data attributes on the page). */
    state: [state: UniverseSceneState]
}>()

const TYPE_COLORS: Record<string, string> = {
    planet: '#4299E1',
    realm: '#D69E2E',
    dimension: '#9F7AEA',
    construct: '#ED8936',
    region: '#48BB78',
}

function rgbOf(hex: string) {
    const c = new Color(hex)
    return { r: Math.round(c.r * 255), g: Math.round(c.g * 255), b: Math.round(c.b * 255) }
}

function createHaloTexture(color: string): CanvasTexture {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const { r, g, b } = rgbOf(color)
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        grad.addColorStop(0, `rgba(${r},${g},${b},0.7)`)
        grad.addColorStop(0.15, `rgba(${r},${g},${b},0.3)`)
        grad.addColorStop(0.4, `rgba(${r},${g},${b},0.08)`)
        grad.addColorStop(0.7, `rgba(${r},${g},${b},0.02)`)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
    }
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    return tex
}

function createLabelTexture(name: string, color: string, sublabel: string): CanvasTexture {
    const w = 256
    const h = 72
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (ctx) {
        ctx.font = 'bold 20px system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = 'rgba(0,0,0,0.5)'
        ctx.fillText(name.toUpperCase(), w / 2 + 1, h / 2 - 7, w - 8)
        ctx.fillStyle = color
        ctx.fillText(name.toUpperCase(), w / 2, h / 2 - 8, w - 8)
        ctx.globalAlpha = 0.6
        ctx.font = '13px system-ui'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(sublabel, w / 2, h / 2 + 14, w - 8)
    }
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    return tex
}

// --- Shaders per location type ---

const planetVertexShader = `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;
    varying vec2 vUv;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        vPosition = position;
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
    }
`

// Solid, film-themed surface for planets and realms: the procedural texture
// carries the location's look (usePlanetSurface), the shader adds soft
// lighting, an accent-coloured rim and the hover/selection/unwatched cues.
const texturedPlanetFragmentShader = `
    uniform sampler2D uMap;
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uHover;
    uniform float uSelected;
    uniform float uHasUnwatched;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec2 vUv;

    void main() {
        vec3 surf = texture2D(uMap, vUv).rgb;
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.5);
        float pulse = uHasUnwatched > 0.5 ? sin(uTime * 2.0) * 0.08 + 1.0 : 1.0;

        float light = 0.72 + 0.28 * max(0.0, dot(vNormal, normalize(vec3(0.5, 0.45, 0.8))));
        vec3 col = surf * light * (1.0 + uHover * 0.18 + uSelected * 0.28);
        col += uColor * fresnel * (0.35 + uHover * 0.25 + uSelected * 0.35) * pulse;

        gl_FragColor = vec4(col, 1.0);
    }
`

const planetFragmentShader = `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uHover;
    uniform float uSelected;
    uniform float uHasUnwatched;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;

    float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }

    void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 3.0);

        float n = noise(vPosition * 3.0 + uTime * 0.1) * 0.5
                + noise(vPosition * 6.0 - uTime * 0.05) * 0.25
                + noise(vPosition * 12.0 + uTime * 0.15) * 0.125;

        float pulse = uHasUnwatched > 0.5 ? sin(uTime * 2.0) * 0.08 + 1.0 : 1.0;

        float rim = fresnel * (0.7 + uHover * 0.3 + uSelected * 0.4) * pulse;
        float core = (0.12 + n * 0.15 + uHover * 0.1 + uSelected * 0.15) * pulse;

        vec3 col = uColor * (core + rim);
        col += vec3(1.0) * fresnel * 0.15;

        float alpha = core + rim * 0.8;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }
`

const realmFragmentShader = `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uHover;
    uniform float uSelected;
    uniform float uHasUnwatched;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;

    void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.5);
        float pulse = sin(uTime * 1.8 + vPosition.y * 4.0) * 0.15 + 0.85;
        float energyPulse = uHasUnwatched > 0.5 ? sin(uTime * 2.5) * 0.1 + 1.0 : 1.0;

        float runePattern = sin(vPosition.x * 8.0 + uTime) * sin(vPosition.y * 8.0 - uTime * 0.7) * sin(vPosition.z * 8.0 + uTime * 0.5);
        runePattern = smoothstep(0.3, 0.5, abs(runePattern)) * 0.3;

        float rim = fresnel * (0.8 + uHover * 0.3 + uSelected * 0.4) * pulse * energyPulse;
        float core = (0.1 + runePattern + uHover * 0.1 + uSelected * 0.15) * pulse * energyPulse;

        vec3 col = uColor * (core + rim);
        col += uColor * runePattern * 0.5;

        float alpha = core + rim * 0.8;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }
`

const dimensionFragmentShader = `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uHover;
    uniform float uSelected;
    uniform float uHasUnwatched;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;

    void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.0);
        float energyPulse = uHasUnwatched > 0.5 ? sin(uTime * 2.0) * 0.08 + 1.0 : 1.0;

        float crystal = abs(sin(vPosition.x * 12.0 + uTime * 0.5))
                      * abs(sin(vPosition.y * 12.0 - uTime * 0.3))
                      * abs(sin(vPosition.z * 12.0 + uTime * 0.7));
        crystal = smoothstep(0.2, 0.8, crystal) * 0.4;

        float shimmer = sin(dot(vPosition, vec3(4.0, 6.0, 5.0)) + uTime * 3.0) * 0.1 + 0.9;

        float rim = fresnel * (0.9 + uHover * 0.3 + uSelected * 0.4) * shimmer * energyPulse;
        float core = (0.08 + crystal + uHover * 0.1 + uSelected * 0.15) * shimmer * energyPulse;

        vec3 col = uColor * (core + rim);
        vec3 iridescence = vec3(
            sin(fresnel * 3.14 + uTime) * 0.15,
            sin(fresnel * 3.14 + uTime + 2.094) * 0.15,
            sin(fresnel * 3.14 + uTime + 4.189) * 0.15
        );
        col += iridescence;

        float alpha = core + rim * 0.8;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }
`

const constructFragmentShader = `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uHover;
    uniform float uSelected;
    uniform float uHasUnwatched;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;

    void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.5);
        float energyPulse = uHasUnwatched > 0.5 ? sin(uTime * 2.0) * 0.08 + 1.0 : 1.0;

        float grid = step(0.9, fract(vPosition.x * 5.0 + uTime * 0.2))
                   + step(0.9, fract(vPosition.y * 5.0 - uTime * 0.15))
                   + step(0.9, fract(vPosition.z * 5.0 + uTime * 0.1));
        grid = min(grid, 1.0) * 0.3;

        float rim = fresnel * (0.7 + uHover * 0.3 + uSelected * 0.4) * energyPulse;
        float core = (0.1 + grid + uHover * 0.1 + uSelected * 0.15) * energyPulse;

        vec3 col = uColor * (core + rim);
        col += uColor * grid * 0.4;

        float alpha = core + rim * 0.8;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }
`

function getFragmentShader(type: string): string {
    switch (type) {
        case 'realm': return realmFragmentShader
        case 'dimension': return dimensionFragmentShader
        case 'construct': return constructFragmentShader
        default: return planetFragmentShader
    }
}

function getGeometry(type: string, radius: number): SphereGeometry | IcosahedronGeometry {
    if (type === 'dimension') return new IcosahedronGeometry(radius, 4)
    if (type === 'construct') return new IcosahedronGeometry(radius, 3)
    return new SphereGeometry(radius, props.preset.sphereSegments, props.preset.sphereSegments)
}

type Uniforms = Record<string, { value: unknown }>

function uniform(material: ShaderMaterial, name: string): { value: number } {
    return (material.uniforms as Uniforms)[name] as { value: number }
}

// --- Scene setup ---

const scene = new Group()
const raycaster = new Raycaster()
const pointerVec = new Vector2()

interface LocationEntry {
    sphere: Mesh
    atmosphere: Mesh
    halo: Mesh
    label: Mesh
    code: string
    type: LocationType
    basePos: Vector3
    radius: number
    index: number
}

const locationMeshes: LocationEntry[] = []
const disposables: { dispose: () => void }[] = []

// Stars (count from the quality preset and the particle density; tinted by the scene theme).
const starTint = props.colors.stars ? new Color(props.colors.stars) : null
const starCount = props.preset.stars
const starGeo = new BufferGeometry()
const starPositions = new Float32Array(starCount * 3)
const starSizes = new Float32Array(starCount)
const starColors = new Float32Array(starCount * 3)
for (let i = 0; i < starCount; i++) {
    const r = 60 + Math.random() * 200
    const theta = Math.random() * Math.PI * 2
    const phi = Math.acos(2 * Math.random() - 1)
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
    starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.5
    starPositions[i * 3 + 2] = r * Math.cos(phi)
    starSizes[i] = Math.random() * 2 + 0.3
    const temp = Math.random()
    const mix = starTint && i % 3 !== 0 ? 0.65 : 0
    starColors[i * 3] = (temp < 0.3 ? 0.7 : temp < 0.6 ? 1.0 : 0.9) * (1 - mix) + (starTint?.r ?? 0) * mix
    starColors[i * 3 + 1] = (temp < 0.3 ? 0.85 : temp < 0.6 ? 0.95 : 0.92) * (1 - mix) + (starTint?.g ?? 0) * mix
    starColors[i * 3 + 2] = (temp < 0.3 ? 1.0 : temp < 0.6 ? 0.85 : 0.95) * (1 - mix) + (starTint?.b ?? 0) * mix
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
            float twinkle = sin(uTime * 1.2 + position.x * 0.05 + position.z * 0.08) * 0.4 + 0.6;
            vAlpha = (0.3 + aSize * 0.25) * twinkle;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (60.0 / -mvPos.z);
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
            float soft = 1.0 - smoothstep(0.0, 0.5, d);
            vec3 col = mix(vColor, vec3(1.0), core * 0.6);
            gl_FragColor = vec4(col, (soft * 0.5 + core * 0.5) * vAlpha);
        }
    `,
    uniforms: { uTime: starTime },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
})
const stars = new Points(starGeo, starMat)
scene.add(stars)

// Nebulae (count capped by the quality preset).
const nebulaGroup = new Group()
scene.add(nebulaGroup)
const staticDisposables: { dispose: () => void }[] = [starGeo, starMat]

const NEBULAE: Array<[number, number, number, string, number]> = [
    [0, 8, -15, '#D69E2E', 40],
    [-12, -8, 5, '#9F7AEA', 35],
    [15, -5, -18, '#4299E1', 45],
    [-18, -3, -10, '#ED8936', 30],
    [8, -10, 5, '#48BB78', 32],
]
for (const [index, [x, y, z, own, size]] of NEBULAE.slice(0, props.preset.nebulae).entries()) {
    const tex = createHaloTexture(nebulaTint(props.colors, index, own))
    const geo = new PlaneGeometry(size, size)
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.06, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
    staticDisposables.push(tex, geo, mat)
    const m = new Mesh(geo, mat)
    m.position.set(x, y, z)
    m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0)
    nebulaGroup.add(m)
}

const locationGroup = new Group()
scene.add(locationGroup)

function clearLocations() {
    while (locationGroup.children.length > 0) {
        const child = locationGroup.children[0]
        if (child) locationGroup.remove(child)
    }
    locationMeshes.length = 0
    disposables.forEach(d => d.dispose())
    disposables.length = 0
}

function buildLocations() {
    clearLocations()
    const worlds = props.worlds
    const layout = worldsLayoutPositions(props.layout, worlds)
    const unwatched = new Set(props.unwatched)

    worlds.forEach((loc, index) => {
        const color = loc.color || TYPE_COLORS[loc.type] || '#ffffff'
        const titleCount = loc.title_slugs.length
        const baseRadius = Math.max(0.3, loc.radius * (0.6 + titleCount * 0.04))
        const [x, y, z] = layout[index] ?? loc.position_3d
        const pos = new Vector3(x, y, z)

        // Planets and realms get a solid, film-themed surface; dimensions and
        // constructs stay abstract energy forms.
        const textured = loc.type === 'planet' || loc.type === 'realm'
        const sphereGeo = getGeometry(loc.type, baseRadius)
        const uniforms: Uniforms = {
            uColor: { value: new Color(color) },
            uTime: { value: 0 },
            uHover: { value: 0 },
            uSelected: { value: 0 },
            uHasUnwatched: { value: unwatched.has(loc.id) ? 1.0 : 0.0 },
        }
        if (textured) {
            const surfaceTex = createPlanetSurfaceTexture(loc.id, color)
            disposables.push(surfaceTex)
            uniforms.uMap = { value: surfaceTex }
        }
        const sphereMat = new ShaderMaterial({
            vertexShader: planetVertexShader,
            fragmentShader: textured ? texturedPlanetFragmentShader : getFragmentShader(loc.type),
            uniforms,
            transparent: !textured,
            depthWrite: true,
            side: FrontSide,
        })
        const sphere = new Mesh(sphereGeo, sphereMat)
        sphere.position.copy(pos)
        sphere.renderOrder = 1
        sphere.userData.code = loc.id
        locationGroup.add(sphere)

        // Atmosphere: soft fresnel shell.
        const atmosGeo = new SphereGeometry(baseRadius * 1.3, 24, 24)
        const atmosMat = new ShaderMaterial({
            vertexShader: `
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    vNormal = normalize(normalMatrix * normal);
                    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                    vViewDir = normalize(-mvPos.xyz);
                    gl_Position = projectionMatrix * mvPos;
                }
            `,
            fragmentShader: `
                uniform vec3 uColor;
                uniform float uHover;
                uniform float uSelected;
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 4.0);
                    float intensity = fresnel * (0.3 + uHover * 0.2 + uSelected * 0.3);
                    gl_FragColor = vec4(uColor, intensity * 0.5);
                }
            `,
            uniforms: { uColor: { value: new Color(color) }, uHover: { value: 0 }, uSelected: { value: 0 } },
            transparent: true,
            depthWrite: false,
            side: FrontSide,
        })
        const atmosphere = new Mesh(atmosGeo, atmosMat)
        atmosphere.position.copy(pos)
        atmosphere.renderOrder = 2
        locationGroup.add(atmosphere)

        const haloTex = createHaloTexture(color)
        const haloGeo = new PlaneGeometry(baseRadius * 6, baseRadius * 6)
        const haloMat = new MeshBasicMaterial({ map: haloTex, transparent: true, opacity: 0.25, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
        const halo = new Mesh(haloGeo, haloMat)
        halo.position.copy(pos)
        halo.renderOrder = 3
        locationGroup.add(halo)

        const labelTex = createLabelTexture(loc.name, color, props.labels[loc.id] ?? '')
        const labelGeo = new PlaneGeometry(3.5, 1.0)
        const labelMat = new MeshBasicMaterial({ map: labelTex, transparent: true, opacity: 0.7, depthWrite: false, side: DoubleSide })
        const label = new Mesh(labelGeo, labelMat)
        label.position.set(pos.x, pos.y + baseRadius + 1.0, pos.z)
        label.renderOrder = 4
        locationGroup.add(label)

        disposables.push(sphereGeo, sphereMat, atmosGeo, atmosMat, haloTex, haloGeo, haloMat, labelTex, labelGeo, labelMat)
        locationMeshes.push({ sphere, atmosphere, halo, label, code: loc.id, type: loc.type, basePos: pos, radius: baseRadius, index })
    })
    applyFilter()
}

function applyFilter() {
    for (const entry of locationMeshes) {
        const visible = props.filterType === null || entry.type === props.filterType
        entry.sphere.visible = visible
        entry.atmosphere.visible = visible
        entry.halo.visible = visible
        entry.label.visible = visible
    }
}

buildLocations()

watch(() => [props.worlds.map(w => w.id).join(','), JSON.stringify(props.labels), props.unwatched.join(',')], buildLocations)
watch(() => props.filterType, applyFilter)

/** Centre and camera distance that frame the whole layout. */
function overview(): { center: Vector3, distance: number } {
    const { center, radius } = boundsOf(locationMeshes.map(e => [e.basePos.x, e.basePos.y, e.basePos.z]))
    return { center: new Vector3(...center), distance: Math.max(OVERVIEW_DISTANCE, overviewDistance(radius, 50, 12, 80)) }
}

/** Moves the existing worlds to another layout (animated unless reduced motion). */
function applyLayout() {
    const targets = worldsLayoutPositions(props.layout, props.worlds)
    const seconds = flightDuration(props.motion, 1.2)
    for (const entry of locationMeshes) {
        const [x, y, z] = targets[entry.index] ?? [entry.basePos.x, entry.basePos.y, entry.basePos.z]
        gsap.killTweensOf(entry.basePos)
        if (seconds === 0) entry.basePos.set(x, y, z)
        else gsap.to(entry.basePos, { x, y, z, duration: seconds, ease: 'power3.inOut', delay: entry.index * 0.008 })
    }
}

function reportState() {
    emit('state', { layout: props.layout, background: props.colors.background, cards: locationMeshes.length })
}
onMounted(reportState)

// --- Camera ---

const { camera, renderer } = useTres()
// The camera target lands in the free zone between the HTML band and panels.
useSceneFraming(() => props.insets)
const canvasEl = renderer.domElement
const gesture = usePointerGesture(canvasEl)

const OVERVIEW_DISTANCE = 35
const cameraState = { angleX: 0.15, angleY: 0, distance: OVERVIEW_DISTANCE, target: new Vector3() }
const cameraGoal = { angleX: 0.15, angleY: 0, distance: OVERVIEW_DISTANCE, target: new Vector3() }
let idleTime = 0
const momentum = { x: 0, y: 0 }
let wasDragging = false

function damp(factor: number, dt: number) {
    return 1 - Math.pow(1 - factor, dt * 60)
}

function killFlights() {
    gsap.killTweensOf(cameraGoal.target)
    gsap.killTweensOf(cameraGoal)
}

/** Moves the camera goal; under reduced motion the camera jumps there. */
function flyGoal(target: Vector3, distance: number, seconds: number) {
    killFlights()
    idleTime = 0
    const duration = flightDuration(props.motion, seconds)
    if (duration === 0) {
        cameraGoal.target.copy(target)
        cameraGoal.distance = distance
        cameraState.target.copy(target)
        cameraState.distance = distance
        return
    }
    gsap.to(cameraGoal.target, { x: target.x, y: target.y, z: target.z, duration, ease: 'power3.inOut' })
    gsap.to(cameraGoal, { distance, duration, ease: 'power3.inOut' })
}

function flyToOverview() {
    // Uses the layout's target positions, so a layout switch frames where the worlds are going.
    const targets = worldsLayoutPositions(props.layout, props.worlds)
    const { center, radius } = boundsOf(targets)
    flyGoal(new Vector3(...center), Math.max(OVERVIEW_DISTANCE, overviewDistance(radius, 50, 12, 80)), 1.0)
}

// The camera follows the chosen world unless "Automatisch terugzetten" is off.
watch(() => props.selectedCode, (code) => {
    if (!props.behaviour.follow) return
    const entry = code ? locationMeshes.find(e => e.code === code) : undefined
    if (entry) flyGoal(entry.basePos.clone(), Math.max(6, entry.radius * 8), 1.2)
    else flyToOverview()
})

watch(() => props.layout, () => {
    applyLayout()
    flyToOverview()
    reportState()
})

watch(() => props.command, (command) => {
    if (!command) return
    if (command.kind === 'reset') {
        flyToOverview()
        return
    }
    killFlights()
    const factor = command.kind === 'zoomIn' ? 0.75 : 1.33
    cameraGoal.distance = Math.max(5, Math.min(80, cameraGoal.distance * factor))
})

// A non-orbital layout opens framed on its own bounds.
if (props.layout !== 'orbital') {
    const start = overview()
    cameraGoal.target.copy(start.center)
    cameraState.target.copy(start.center)
    cameraGoal.distance = start.distance
    cameraState.distance = start.distance
}

function pick(): string | null {
    if (!camera.value) return null
    pointerVec.set(gesture.pointer.x, gesture.pointer.y)
    raycaster.setFromCamera(pointerVec, camera.value)
    const targets = locationMeshes.filter(e => e.sphere.visible).map(e => e.sphere)
    const hit = raycaster.intersectObjects(targets, false)[0]
    return hit ? (hit.object.userData.code as string) : null
}

// --- Render loop ---

const { onBeforeRender } = useLoop()
let elapsed = 0
const NO_DRIFT: [number, number, number] = [0, 0, 0]

onBeforeRender(({ delta }) => {
    const animate = props.motion.animateBackground
    if (animate) elapsed += delta
    idleTime += delta
    starTime.value = elapsed

    const sens = 0.005 * (gesture.pointerType.value === 'touch' ? 1.5 : 1)

    if (gesture.isDragging.value) {
        const drag = gesture.consumeDrag()
        cameraGoal.angleY -= drag.x * sens
        cameraGoal.angleX = Math.max(-0.5, Math.min(0.8, cameraGoal.angleX + drag.y * sens))
        idleTime = 0
    }

    const wheel = gesture.consumeWheel()
    if (wheel.delta !== 0) {
        killFlights()
        const speed = wheel.ctrl ? 0.003 : 0.015
        cameraGoal.distance = Math.max(5, Math.min(80, cameraGoal.distance + wheel.delta * speed))
        idleTime = 0
    }

    const pinch = gesture.consumePinch()
    if (pinch !== 0) {
        killFlights()
        cameraGoal.distance = Math.max(5, Math.min(80, cameraGoal.distance * (1 - pinch)))
        idleTime = 0
    }

    if (!gesture.isDragging.value && wasDragging) {
        const vel = gesture.getVelocity()
        momentum.x = vel.x
        momentum.y = vel.y
    }
    wasDragging = gesture.isDragging.value

    if (!gesture.isDragging.value && (Math.abs(momentum.x) > 0.0001 || Math.abs(momentum.y) > 0.0001)) {
        cameraGoal.angleY -= momentum.x * sens
        cameraGoal.angleX = Math.max(-0.5, Math.min(0.8, cameraGoal.angleX + momentum.y * sens))
        const decay = Math.pow(0.92, delta * 60)
        momentum.x *= decay
        momentum.y *= decay
    }

    if (gesture.isPointerDirty()) {
        gesture.clearPointerDirty()
        const code = pick()
        if (code !== props.hoveredCode) emit('hover', code)
    }

    if (gesture.consumeTap()) emit('select', pick())

    // Slow idle rotation (never under reduced motion).
    if (animate && idleTime > 3.0 && !gesture.isDragging.value && !props.selectedCode) {
        cameraGoal.angleY += delta * 0.04
    }

    if (camera.value) {
        const reduced = !props.motion.animateCamera
        const af = reduced ? 1 : damp(0.08, delta)
        cameraState.angleX += (cameraGoal.angleX - cameraState.angleX) * af
        cameraState.angleY += (cameraGoal.angleY - cameraState.angleY) * af
        cameraState.distance += (cameraGoal.distance - cameraState.distance) * af
        cameraState.target.lerp(cameraGoal.target, reduced ? 1 : damp(0.06, delta))
        const d = cameraState.distance
        camera.value.position.set(
            cameraState.target.x + Math.sin(cameraState.angleY) * Math.cos(cameraState.angleX) * d,
            cameraState.target.y + Math.sin(cameraState.angleX) * d,
            cameraState.target.z + Math.cos(cameraState.angleY) * Math.cos(cameraState.angleX) * d,
        )
        camera.value.lookAt(cameraState.target)
    }

    if (animate) {
        nebulaGroup.children.forEach((child) => {
            child.rotation.z += delta * 0.006
            const mat = (child as Mesh).material as MeshBasicMaterial
            mat.opacity = 0.06 + Math.sin(elapsed * 0.3 + child.position.x) * 0.02
        })
    }

    const drift = animate && props.behaviour.drift
    for (const entry of locationMeshes) {
        const isHovered = entry.code === props.hoveredCode
        const isSelected = entry.code === props.selectedCode

        const sphereMat = entry.sphere.material as ShaderMaterial
        const hover = uniform(sphereMat, 'uHover')
        const selected = uniform(sphereMat, 'uSelected')
        uniform(sphereMat, 'uTime').value = elapsed
        hover.value += ((isHovered ? 1 : 0) - hover.value) * 0.1
        selected.value += ((isSelected ? 1 : 0) - selected.value) * 0.1
        const atmosMat = entry.atmosphere.material as ShaderMaterial
        uniform(atmosMat, 'uHover').value = hover.value
        uniform(atmosMat, 'uSelected').value = selected.value

        const bob = animate ? Math.sin(elapsed * (0.3 + (entry.index % 5) * 0.06) + entry.basePos.x * 0.2 + entry.index * 0.9) * (0.06 + (entry.index % 3) * 0.02) : 0
        const [dx, dy, dz] = drift ? driftOffset(entry.index, elapsed) : NO_DRIFT
        entry.sphere.position.set(entry.basePos.x + dx, entry.basePos.y + bob + dy, entry.basePos.z + dz)
        entry.atmosphere.position.copy(entry.sphere.position)
        entry.halo.position.copy(entry.sphere.position)
        entry.label.position.set(entry.basePos.x + dx, entry.basePos.y + entry.radius + 1.0 + bob + dy, entry.basePos.z + dz)

        if (animate) {
            if (entry.type === 'dimension') {
                entry.sphere.rotation.y += delta * 0.15
                entry.sphere.rotation.x += delta * 0.05
            }
            else if (entry.type === 'planet' || entry.type === 'realm') {
                entry.sphere.rotation.y += delta * 0.05
            }
        }

        const targetScale = isSelected ? 1.35 : isHovered ? 1.15 : 1.0
        const scale = entry.sphere.scale.x + (targetScale - entry.sphere.scale.x) * 0.08
        entry.sphere.scale.setScalar(scale)
        entry.atmosphere.scale.setScalar(scale)

        const haloMat = entry.halo.material as MeshBasicMaterial
        const pulse = isSelected && animate ? Math.sin(elapsed * 2.0) * 0.06 : 0
        haloMat.opacity = (isSelected ? 0.45 : isHovered ? 0.35 : 0.2) + pulse

        if (camera.value) {
            entry.halo.quaternion.copy(camera.value.quaternion)
            entry.label.quaternion.copy(camera.value.quaternion)
        }
        ;(entry.label.material as MeshBasicMaterial).opacity = isSelected || isHovered ? 0.95 : 0.6
    }
})

onUnmounted(() => {
    killFlights()
    locationMeshes.forEach(entry => gsap.killTweensOf(entry.basePos))
    clearLocations()
    staticDisposables.forEach(d => d.dispose())
})
</script>
