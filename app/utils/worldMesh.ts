/**
 * One world for the location screen (uTVdg callout 3): the planet, realm,
 * dimension and construct looks, copied out of the retired Werelden scene
 * (SolarSystemScene.vue, removed in phase 6), plus the neutral mist sphere for
 * places whose name is locked (callout 9: the same silhouette in fog for every
 * hidden place) and a star field. three.js only: import this from the lazily
 * loaded scene components, never from a page.
 */
import {
    AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide,
    Float32BufferAttribute, FrontSide, Group, IcosahedronGeometry, LinearFilter,
    Mesh, MeshBasicMaterial, PlaneGeometry, Points, ShaderMaterial, SphereGeometry,
} from 'three'
import type { Location } from '#shared/schemas'
import { createPlanetSurfaceTexture } from '~/composables/usePlanetSurface'

const TYPE_COLORS: Record<string, string> = {
    planet: '#4299E1',
    realm: '#D69E2E',
    dimension: '#9F7AEA',
    construct: '#ED8936',
    region: '#48BB78',
}

/** Neutral fog of the mist sphere: no hue, so it never hints at the place. */
const MIST_COLOR = '#9AA3B5'
const MIST_CORE = '#0B0F18'

function rgbOf(hex: string) {
    const c = new Color(hex)
    return { r: Math.round(c.r * 255), g: Math.round(c.g * 255), b: Math.round(c.b * 255) }
}

function createHaloTexture(color: string, stops: Array<[number, number]>): CanvasTexture {
    const size = 256
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const { r, g, b } = rgbOf(color)
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(${r},${g},${b},${alpha})`)
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
    }
    const tex = new CanvasTexture(canvas)
    tex.minFilter = LinearFilter
    return tex
}

const HALO_STOPS: Array<[number, number]> = [[0, 0.7], [0.15, 0.3], [0.4, 0.08], [0.7, 0.02]]

// --- Shaders per location type (as in the retired Werelden scene) ---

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

const NOISE = `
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
    ${NOISE}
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

const atmosphereVertexShader = `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
    }
`

const atmosphereFragmentShader = `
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
`

/** Fog shell of the mist sphere: drifting noise, densest around the silhouette. */
const mistFragmentShader = `
    uniform vec3 uColor;
    uniform float uTime;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vPosition;
    ${NOISE}
    void main() {
        float facing = abs(dot(vNormal, vViewDir));
        float n = noise(vPosition * 1.6 + vec3(uTime * 0.05, uTime * 0.03, 0.0)) * 0.6
                + noise(vPosition * 3.4 - vec3(0.0, uTime * 0.04, uTime * 0.02)) * 0.3
                + noise(vPosition * 7.0 + uTime * 0.06) * 0.1;
        // Fades out towards the shell's own outline, so no hard ring shows.
        float soft = smoothstep(0.0, 0.75, facing);
        float alpha = soft * (0.06 + n * 0.28);
        gl_FragColor = vec4(uColor * (0.7 + n * 0.45), clamp(alpha, 0.0, 0.5));
    }
`

/** Dark core of the mist sphere with a faint neutral rim (the silhouette). */
const mistCoreFragmentShader = `
    uniform vec3 uColor;
    uniform vec3 uRim;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
        float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 3.0);
        gl_FragColor = vec4(mix(uColor, uRim, fresnel * 0.35), 1.0);
    }
`

function fragmentShaderFor(type: string): string {
    switch (type) {
        case 'realm': return realmFragmentShader
        case 'dimension': return dimensionFragmentShader
        case 'construct': return constructFragmentShader
        default: return planetFragmentShader
    }
}

function geometryFor(type: string, radius: number, segments: number): SphereGeometry | IcosahedronGeometry {
    if (type === 'dimension') return new IcosahedronGeometry(radius, 4)
    if (type === 'construct') return new IcosahedronGeometry(radius, 3)
    return new SphereGeometry(radius, segments, segments)
}

type Uniforms = Record<string, { value: unknown }>

export interface WorldMeshOptions {
    /** World radius in scene units. */
    radius: number
    /** Sphere segments (quality preset). */
    segments: number
}

export interface WorldMesh {
    /** Add this to the scene; rotate it to turn the world. */
    group: Group
    /** The part that spins around its own axis. */
    body: Mesh
    /** Billboards (halo) that should face the camera. */
    billboards: Mesh[]
    /** Advances shader time. */
    tick: (elapsed: number) => void
    dispose: () => void
}

/** The world of a location: textured planet or realm, or an abstract energy form. */
export function createWorldMesh(location: Pick<Location, 'id' | 'type' | 'color'>, options: WorldMeshOptions): WorldMesh {
    const disposables: { dispose: () => void }[] = []
    const group = new Group()
    const color = location.color || TYPE_COLORS[location.type] || '#ffffff'
    const { radius } = options

    const textured = location.type === 'planet' || location.type === 'realm' || location.type === 'region'
    const geometry = geometryFor(location.type, radius, options.segments)
    const uniforms: Uniforms = {
        uColor: { value: new Color(color) },
        uTime: { value: 0 },
        uHover: { value: 0 },
        uSelected: { value: 0.35 },
        uHasUnwatched: { value: 0 },
    }
    if (textured) {
        const surface = createPlanetSurfaceTexture(location.id, color)
        disposables.push(surface)
        uniforms.uMap = { value: surface }
    }
    const material = new ShaderMaterial({
        vertexShader: planetVertexShader,
        fragmentShader: textured ? texturedPlanetFragmentShader : fragmentShaderFor(location.type),
        uniforms,
        transparent: !textured,
        depthWrite: true,
        side: FrontSide,
    })
    const body = new Mesh(geometry, material)
    body.renderOrder = 1
    group.add(body)

    const atmosGeometry = new SphereGeometry(radius * 1.3, 32, 32)
    const atmosMaterial = new ShaderMaterial({
        vertexShader: atmosphereVertexShader,
        fragmentShader: atmosphereFragmentShader,
        uniforms: { uColor: { value: new Color(color) }, uHover: { value: 0 }, uSelected: { value: 0.35 } },
        transparent: true,
        depthWrite: false,
        side: FrontSide,
    })
    const atmosphere = new Mesh(atmosGeometry, atmosMaterial)
    atmosphere.renderOrder = 2
    group.add(atmosphere)

    const haloTexture = createHaloTexture(color, HALO_STOPS)
    const haloGeometry = new PlaneGeometry(radius * 6, radius * 6)
    const haloMaterial = new MeshBasicMaterial({ map: haloTexture, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
    const halo = new Mesh(haloGeometry, haloMaterial)
    halo.renderOrder = 0
    group.add(halo)

    disposables.push(geometry, material, atmosGeometry, atmosMaterial, haloTexture, haloGeometry, haloMaterial)

    return {
        group,
        body,
        billboards: [halo],
        tick(elapsed) {
            (uniforms.uTime as { value: number }).value = elapsed
        },
        dispose() {
            disposables.forEach(item => item.dispose())
        },
    }
}

/** The neutral mist sphere: a dark silhouette in grey fog, the same for every locked place. */
export function createMistWorld(options: WorldMeshOptions): WorldMesh {
    const group = new Group()
    const { radius } = options

    const coreGeometry = new SphereGeometry(radius, options.segments, options.segments)
    const coreMaterial = new ShaderMaterial({
        vertexShader: atmosphereVertexShader,
        fragmentShader: mistCoreFragmentShader,
        uniforms: { uColor: { value: new Color(MIST_CORE) }, uRim: { value: new Color(MIST_COLOR) } },
    })
    const body = new Mesh(coreGeometry, coreMaterial)
    body.renderOrder = 1
    group.add(body)

    const time = { value: 0 }
    const shells: Mesh[] = []
    const disposables: { dispose: () => void }[] = [coreGeometry, coreMaterial]
    for (const scale of [1.12, 1.35]) {
        const geometry = new SphereGeometry(radius * scale, 48, 48)
        const material = new ShaderMaterial({
            vertexShader: planetVertexShader,
            fragmentShader: mistFragmentShader,
            uniforms: { uColor: { value: new Color(MIST_COLOR) }, uTime: time },
            transparent: true,
            depthWrite: false,
            side: FrontSide,
        })
        const shell = new Mesh(geometry, material)
        shell.renderOrder = 2
        group.add(shell)
        shells.push(shell)
        disposables.push(geometry, material)
    }

    const fogTexture = createHaloTexture(MIST_COLOR, [[0, 0.32], [0.3, 0.18], [0.6, 0.06], [0.85, 0.015]])
    const fogGeometry = new PlaneGeometry(radius * 7, radius * 7)
    const fogMaterial = new MeshBasicMaterial({ map: fogTexture, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide })
    const fog = new Mesh(fogGeometry, fogMaterial)
    fog.renderOrder = 0
    group.add(fog)
    disposables.push(fogTexture, fogGeometry, fogMaterial)

    return {
        group,
        body,
        billboards: [fog],
        tick(elapsed) {
            time.value = elapsed
            shells.forEach((shell, index) => {
                shell.rotation.y = elapsed * (index === 0 ? 0.02 : -0.015)
            })
        },
        dispose() {
            disposables.forEach(item => item.dispose())
        },
    }
}

export interface WorldStarfield {
    points: Points
    tick: (elapsed: number) => void
    dispose: () => void
}

/** Background stars (count from the quality preset, tinted by the scene theme). */
export function createWorldStarfield(count: number, tint: string | null): WorldStarfield {
    const tintColor = tint ? new Color(tint) : null
    const geometry = new BufferGeometry()
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
        const r = 40 + Math.random() * 160
        const theta = Math.random() * Math.PI * 2
        const phi = Math.acos(2 * Math.random() - 1)
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
        positions[i * 3 + 2] = r * Math.cos(phi)
        sizes[i] = Math.random() * 2 + 0.3
        const temp = Math.random()
        const mix = tintColor && i % 3 !== 0 ? 0.65 : 0
        colors[i * 3] = (temp < 0.3 ? 0.7 : temp < 0.6 ? 1.0 : 0.9) * (1 - mix) + (tintColor?.r ?? 0) * mix
        colors[i * 3 + 1] = (temp < 0.3 ? 0.85 : temp < 0.6 ? 0.95 : 0.92) * (1 - mix) + (tintColor?.g ?? 0) * mix
        colors[i * 3 + 2] = (temp < 0.3 ? 1.0 : temp < 0.6 ? 0.85 : 0.95) * (1 - mix) + (tintColor?.b ?? 0) * mix
    }
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1))
    geometry.setAttribute('aColor', new Float32BufferAttribute(colors, 3))

    const time = { value: 0 }
    const material = new ShaderMaterial({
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
        uniforms: { uTime: time },
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
    })

    return {
        points: new Points(geometry, material),
        tick(elapsed) {
            time.value = elapsed
        },
        dispose() {
            geometry.dispose()
            material.dispose()
        },
    }
}
