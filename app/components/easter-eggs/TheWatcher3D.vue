<template>
    <primitive :object="group" />
</template>

<script setup lang="ts">
/**
 * The Watcher as a 3D model (watcherStyle "3d"), design "De Watcher · buste
 * in de scène": only his bust shows (head, collar, shoulders), large and deep
 * in the background; below the chest he dissolves into the haze. He hides: a
 * dark shade with a thin rim of light along his outline, two small eye
 * lights and soft haze in the scene's nebula tints. With the pointer or
 * keyboard focus on him (`revealed`) the rim, his own cool key and fill
 * light and the eyes come up and the haze thins; he never shows full colour
 * (utils/watcherModel.ts: WATCHER_BUST, watcherLook, stepReveal).
 *
 * The textured model is loaded from public/models/watcher, lazily on the
 * first spawn and cached (utils/watcherModel.ts). The figure built from
 * primitives below (robe, mantle, high collar, bald head) shows at once as a
 * placeholder, with the same treatment, and stays if the model cannot load.
 * The model has bones but no animations, so the movement is made here: a
 * slow breath and bob, the head that turns a little after the pointer
 * (`gaze`) and looks straight at you when revealed, eye lights that pulse
 * and blink. Under reduced motion he stands still; only the reveal remains.
 * He always turns to face the camera.
 *
 * Model: "Watcher(Textured)(Rigged)" by 3D MODELS (@3dworldz, Sketchfab),
 * CC BY 4.0, optimised. See public/models/watcher/CREDITS.txt and Settings > Over.
 */
import {
    Group, Mesh, SkinnedMesh, LatheGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, Vector2, Vector3, Object3D,
    MeshStandardMaterial, MeshBasicMaterial, HemisphereLight, DirectionalLight, DoubleSide,
    CanvasTexture, LinearFilter, AdditiveBlending, Color, Quaternion, Euler, Matrix4,
} from 'three'
import type { Material } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import { DEFAULT_SCENE_BG } from '~/utils/view3d'
import type { SceneColors, SceneMotion } from '~/utils/view3d'
import type { WatcherVariant } from '~/types/universe'
import {
    loadWatcherModel, stepReveal, watcherIdle, watcherLook, WATCHER_BUST, WATCHER_HIDDEN,
} from '~/utils/watcherModel'

const props = withDefaults(defineProps<{
    position: [number, number, number]
    scale?: number
    motion?: SceneMotion
    /** Pointer or keyboard focus is on him: he comes out of the dark. */
    revealed?: boolean
    /** Scene theme colours; the haze takes the nebula tints. */
    colors?: SceneColors | null
    /**
     * Where the pointer is relative to him, -1..1 per axis (x right, y up),
     * 0 when there is none. Read every frame, so the parent changes it in place.
     */
    gaze?: { x: number, y: number }
}>(), {
    scale: 8.0,
    motion: () => ({ animateCamera: true, animateBackground: true }),
    revealed: false,
    colors: null,
    gaze: () => ({ x: 0, y: 0 }),
})

const emit = defineEmits<{
    /** "figure" while the placeholder shows (loading, or the model failed), "model" once it is in. */
    variant: [variant: Extract<WatcherVariant, 'model' | 'figure'>]
}>()

const group = new Group()
group.position.set(...props.position)
const s = props.scale
group.scale.setScalar(s)

// Breath and bob move this inner group; the outer one only turns to the camera.
const body = new Group()
group.add(body)

const placeholder = new Group()
body.add(placeholder)

// Robe: wide hem, narrowing over the body to the shoulders and neck (4 units tall, like the sprite).
const robeGeo = new LatheGeometry([
    new Vector2(0.0, 0.0),
    new Vector2(0.88, 0.02),
    new Vector2(0.82, 0.6),
    new Vector2(0.66, 1.6),
    new Vector2(0.6, 2.35),
    new Vector2(0.56, 2.7),
    new Vector2(0.34, 2.92),
    new Vector2(0.2, 3.02),
    new Vector2(0.0, 3.04),
], 32)
const robeMat = new MeshStandardMaterial({ color: 'rgb(38, 45, 98)', roughness: 0.85, metalness: 0.05 })
const robe = new Mesh(robeGeo, robeMat)
placeholder.add(robe)

// Shoulder mantle: gives the figure its broad, caped silhouette.
const mantleGeo = new SphereGeometry(0.72, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2)
const mantleMat = new MeshStandardMaterial({ color: 'rgb(44, 50, 112)', roughness: 0.8, metalness: 0.05, side: DoubleSide })
const mantle = new Mesh(mantleGeo, mantleMat)
mantle.scale.set(1.15, 0.55, 0.85)
mantle.position.y = 2.62
placeholder.add(mantle)

// High collar behind the head (open at the front).
const collarGeo = new LatheGeometry([
    new Vector2(0.32, 2.8),
    new Vector2(0.42, 3.05),
    new Vector2(0.56, 3.5),
    new Vector2(0.6, 3.62),
], 24, Math.PI * 0.35, Math.PI * 1.3)
const collarMat = new MeshStandardMaterial({ color: 'rgb(44, 50, 112)', roughness: 0.75, metalness: 0.05, side: DoubleSide })
const collar = new Mesh(collarGeo, collarMat)
placeholder.add(collar)

// Sash at the waist (dull gold, not emissive).
const sashGeo = new TorusGeometry(0.665, 0.035, 8, 40)
const sashMat = new MeshStandardMaterial({ color: 'rgb(156, 132, 67)', roughness: 0.55, metalness: 0.35 })
const sash = new Mesh(sashGeo, sashMat)
sash.rotation.x = Math.PI / 2
sash.position.y = 1.62
placeholder.add(sash)

// Head: face plus the large cranium.
const skinMat = new MeshStandardMaterial({ color: 'rgb(217, 211, 197)', roughness: 0.6, metalness: 0 })
const faceGeo = new SphereGeometry(0.34, 24, 18)
const face = new Mesh(faceGeo, skinMat)
face.scale.set(1, 1.12, 0.95)
face.position.set(0, 3.32, 0.04)
placeholder.add(face)
const craniumGeo = new SphereGeometry(0.44, 28, 20)
const cranium = new Mesh(craniumGeo, skinMat)
cranium.scale.set(1, 0.95, 1.05)
cranium.position.set(0, 3.6, -0.06)
placeholder.add(cranium)

// Eyes: pale and plain; their light is the eye lights further down.
const eyeGeo = new SphereGeometry(0.055, 12, 10)
const eyeMat = new MeshStandardMaterial({ color: 'rgb(238, 241, 247)', roughness: 0.3, metalness: 0 })
for (const side of [-1, 1]) {
    const eye = new Mesh(eyeGeo, eyeMat)
    eye.position.set(side * 0.13, 3.36, 0.34)
    placeholder.add(eye)
}

// The bust treatment, shared by the model's and the placeholder's materials:
// - below the chest he dissolves: towards the cut his colour runs into the
//   scene's background colour and a dithered cut lets the stars through, so
//   the materials stay opaque (no sorting) and no edge shows in the open sky;
// - his own colour is pulled to a cool grey shade (uColour brings some back);
// - a rim of light along the outline (fresnel), added as emissive light.
const RIM_COLOUR = new Color(0.107, 0.164, 0.32)
const RIM_POWER = 3.2
const bustUniforms = {
    uWatcherRim: { value: RIM_COLOUR.clone().multiplyScalar(WATCHER_HIDDEN.rim) },
    uWatcherRimPower: { value: RIM_POWER },
    uWatcherColour: { value: WATCHER_HIDDEN.colour },
    uWatcherFadeFrom: { value: props.position[1] + s * WATCHER_BUST.fadeFrom },
    uWatcherFadeTo: { value: props.position[1] + s * WATCHER_BUST.fadeTo },
    uWatcherBackground: { value: new Color(props.colors?.background ?? DEFAULT_SCENE_BG) },
}

function asBust<T extends Material>(material: T): T {
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, bustUniforms)
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vWatcherY;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvWatcherY = (modelMatrix * vec4(transformed, 1.0)).y;')
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
uniform vec3 uWatcherRim;
uniform float uWatcherRimPower;
uniform float uWatcherColour;
uniform float uWatcherFadeFrom;
uniform float uWatcherFadeTo;
uniform vec3 uWatcherBackground;
varying float vWatcherY;
float watcherThere() {
    return smoothstep(uWatcherFadeTo, uWatcherFadeFrom, vWatcherY);
}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
{
    float watcherDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (watcherThere() <= watcherDither) discard;
    float watcherGrey = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2));
    diffuseColor.rgb = mix(watcherGrey * vec3(0.55, 0.65, 1.0), diffuseColor.rgb, uWatcherColour);
}`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += uWatcherRim * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), uWatcherRimPower);`)
            // After tone mapping, before the colour space: the same path as the canvas clear colour.
            .replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>
gl_FragColor.rgb = mix(uWatcherBackground, gl_FragColor.rgb, watcherThere());`)
    }
    material.needsUpdate = true
    return material
}
for (const material of [robeMat, mantleMat, collarMat, sashMat, skinMat, eyeMat]) asBust(material)

// Own soft lighting (nothing else in the scenes is lit): a cool hemisphere
// fill and a cool key from the front. Hidden, both are all but off and only
// the rim of light is left; revealed, they bring out his face a little
// (watcherLook sets the intensities every frame).
const fill = new HemisphereLight('rgb(150, 175, 255)', 'rgb(10, 12, 24)', WATCHER_HIDDEN.fill)
group.add(fill)
const lightTarget = new Object3D()
lightTarget.position.set(0, WATCHER_BUST.centre, 0)
group.add(lightTarget)
const key = new DirectionalLight('rgb(190, 215, 255)', WATCHER_HIDDEN.key)
key.position.set(1.2, WATCHER_BUST.centre + 2.3, 5)
key.target = lightTarget
group.add(key)

// One white radial texture for the eye lights and the haze; the tint comes from the material.
function createSoftDiscTexture(): CanvasTexture {
    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (ctx) {
        const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
        grad.addColorStop(0.2, 'rgba(255, 255, 255, 0.85)')
        grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.3)')
        grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.06)')
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, size, size)
    }
    const texture = new CanvasTexture(canvas)
    texture.minFilter = LinearFilter
    return texture
}
const softDisc = createSoftDiscTexture()
const discGeo = new PlaneGeometry(1, 1)

// Eye lights: per eye a small pale core in a wider, cooler halo, both facing
// the camera. They start at the placeholder's eyes and follow the model's eye
// bones once it is in, so they turn and tilt with his head. The bones sit
// inside the head, so each light is drawn towards the camera from its eye
// (same place on screen, in front of the face).
const EYE_FORWARD = 0.5
const EYE_HALO = 0.45
const EYE_HALO_SIZE: [number, number] = [0.62, 0.26]
const EYE_CORE_SIZE: [number, number] = [0.26, 0.11]
const eyeCoreMat = new MeshBasicMaterial({
    map: softDisc, color: 'rgb(235, 248, 255)', transparent: true, opacity: WATCHER_HIDDEN.eyes,
    blending: AdditiveBlending, depthWrite: false,
})
const eyeHaloMat = new MeshBasicMaterial({
    map: softDisc, color: 'rgb(120, 200, 255)', transparent: true, opacity: WATCHER_HIDDEN.eyes * EYE_HALO,
    blending: AdditiveBlending, depthWrite: false,
})
const eyeLights = [-1, 1].map((side) => {
    const light = new Group()
    const halo = new Mesh(discGeo, eyeHaloMat)
    halo.scale.set(EYE_HALO_SIZE[0], EYE_HALO_SIZE[1], 1)
    const core = new Mesh(discGeo, eyeCoreMat)
    core.scale.set(EYE_CORE_SIZE[0], EYE_CORE_SIZE[1], 1)
    light.add(halo, core)
    light.position.set(side * 0.13, 3.36, 0.34)
    body.add(light)
    return light
})
/** The eyes themselves, in the body's space. */
const eyeCentres = eyeLights.map(eye => eye.position.clone())

// Structural types: @pmndrs/pointer-events (Tres 5) augments Object3D, which
// the nodes handed to traverse() do not pick up (see utils/watcherModel.ts).
type Traversable = Pick<Object3D, 'traverse'>
type Turnable = Pick<Object3D, 'quaternion' | 'getWorldQuaternion' | 'getWorldPosition' | 'updateWorldMatrix'> & {
    parent: Pick<Object3D, 'getWorldQuaternion'> | null
}

/** The first node whose name starts with `prefix` (bone names carry a number suffix). */
function findNode(root: Traversable, prefix: string): Turnable | null {
    const hits: Turnable[] = []
    root.traverse((node) => {
        if (hits.length === 0 && node.name.startsWith(prefix)) hits.push(node)
    })
    return hits[0] ?? null
}

// The model's eye bones (left, right); empty while the placeholder shows.
let eyeBones: Turnable[] = []

function findEyeBones(model: Traversable) {
    const bones = (['Left', 'Right'] as const).map(side => findNode(model, `${side}Eye`))
    eyeBones = bones.every(bone => bone !== null) ? bones as Turnable[] : []
    followEyeBones()
}

/** Moves the eye centres to where the eye bones are now (they move with the head). */
function followEyeBones() {
    for (const [index, bone] of eyeBones.entries()) {
        const centre = eyeCentres[index]
        if (centre) body.worldToLocal(bone.getWorldPosition(centre))
    }
}

// Head: turned in the body's space (y up, z towards the camera), whatever the
// rig's own bone axes are. The rest pose is read once, when the model is in.
let head: Turnable | null = null
const headRest = new Quaternion()
const headParentRest = new Quaternion()
const headTurn = new Quaternion()
const headEuler = new Euler(0, 0, 0, 'YXZ')
let headYaw = 0
let headPitch = 0

function readHeadRest(model: Traversable) {
    const bone = findNode(model, 'Head')
    if (!bone?.parent) return
    const bodyInverse = body.getWorldQuaternion(new Quaternion()).invert()
    headRest.copy(bodyInverse).multiply(bone.getWorldQuaternion(new Quaternion()))
    headParentRest.copy(bodyInverse).multiply(bone.parent.getWorldQuaternion(new Quaternion()))
    head = bone
}

// Haze: soft additive clouds over the chest, where he dissolves, and around
// the shoulders, in the scene's nebula tints, so he sinks into the background
// instead of standing on it. All of it lies in front of him: haze behind him
// would light the sky around the dissolving chest and make its shape show.
const HAZE: ReadonlyArray<{ at: [number, number, number], size: number, opacity: number }> = [
    { at: [0, 2.05, 0.9], size: 3.4, opacity: 0.09 },
    { at: [-1.1, 2.4, 0.6], size: 2.6, opacity: 0.07 },
    { at: [1.1, 2.5, 0.6], size: 2.6, opacity: 0.06 },
    { at: [0, 3.1, 0.9], size: 2.4, opacity: 0.035 },
    { at: [-1.4, 3.2, 0.6], size: 2.8, opacity: 0.06 },
    { at: [1.4, 3.4, 0.6], size: 2.6, opacity: 0.05 },
]
const DEFAULT_HAZE_TINTS = ['rgb(99, 102, 241)', 'rgb(20, 184, 166)', 'rgb(128, 90, 213)']
const hazeTints = props.colors?.nebulae?.length ? props.colors.nebulae : DEFAULT_HAZE_TINTS
const hazeMats: MeshBasicMaterial[] = []
const haze = HAZE.map(({ at, size, opacity }, index) => {
    const material = new MeshBasicMaterial({
        map: softDisc, color: hazeTints[index % hazeTints.length], transparent: true, opacity,
        blending: AdditiveBlending, depthWrite: false,
    })
    hazeMats.push(material)
    const puff = new Mesh(discGeo, material)
    puff.position.set(...at)
    puff.scale.set(size, size, 1)
    group.add(puff)
    return puff
})

function disposeFigure(root: Traversable) {
    root.traverse((node) => {
        if (!(node instanceof Mesh)) return
        node.geometry.dispose()
        const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material]
        for (const material of materials) {
            if (material instanceof MeshStandardMaterial) material.map?.dispose()
            material.dispose()
        }
        if (node instanceof SkinnedMesh) node.skeleton.dispose()
    })
}

let unmounted = false
emit('variant', 'figure')

// The parsed model is cached and its clones share geometry, materials and
// textures. Each clone gets its own copies of the materials for the bust
// treatment (the textures stay shared); only those copies and the
// placeholder are disposed here, never the model itself.
const bustMats: Material[] = []
loadWatcherModel().then((model) => {
    if (unmounted) return
    model.traverse((node) => {
        if (!(node instanceof Mesh) || Array.isArray(node.material)) return
        const material = asBust((node.material as Material).clone())
        bustMats.push(material)
        node.material = material
    })
    body.remove(placeholder)
    disposeFigure(placeholder)
    body.add(model)
    body.updateWorldMatrix(true, true)
    findEyeBones(model)
    readHeadRest(model)
    emit('variant', 'model')
}, (error: unknown) => {
    // Offline or missing file: the placeholder figure stays.
    if (import.meta.dev) console.info('[watcher] 3D model unavailable, the placeholder figure stays', error)
})

const { camera } = useTres()
const { onBeforeRender } = useLoop()
let elapsed = 0
let reveal = 0
const toCamera = new Vector3()
const eyeLine = new Vector3()
const eyeUp = new Vector3()
const eyeBasis = new Matrix4()

// Blink: every 6 to 10 seconds the eye lights close for a moment.
const BLINK_SECONDS = 0.18
let nextBlink = 4 + Math.random() * 4

/** How open the eye lights are (1 = open), `since` seconds after a blink began. */
function eyesOpen(since: number): number {
    if (since < 0 || since >= BLINK_SECONDS) return 1
    return 1 - Math.sin(Math.PI * since / BLINK_SECONDS)
}

onBeforeRender(({ delta }) => {
    const animate = props.motion.animateBackground
    if (animate) elapsed += delta
    const { breath, bob } = watcherIdle(elapsed, animate)
    body.scale.set(1, breath, 1)
    body.position.y = bob

    reveal = stepReveal(reveal, props.revealed, delta)
    const look = watcherLook(reveal)
    fill.intensity = look.fill
    key.intensity = look.key
    bustUniforms.uWatcherRim.value.copy(RIM_COLOUR).multiplyScalar(look.rim)
    bustUniforms.uWatcherColour.value = look.colour

    if (animate && elapsed > nextBlink + BLINK_SECONDS) nextBlink = elapsed + 6 + Math.random() * 4
    const open = animate ? eyesOpen(elapsed - nextBlink) : 1
    const pulse = animate ? 1 + Math.sin(elapsed * 0.35 * Math.PI * 2) * 0.08 : 1
    eyeCoreMat.opacity = Math.min(1, look.eyes * pulse)
    eyeHaloMat.opacity = Math.min(1, look.eyes * EYE_HALO * pulse)

    for (const [index, puff] of haze.entries()) {
        const spec = HAZE[index]
        const material = hazeMats[index]
        if (!spec || !material) continue
        material.opacity = spec.opacity * look.haze
        // A slow drift, each cloud on its own phase.
        puff.position.x = spec.at[0] + Math.sin(elapsed * 0.05 * Math.PI * 2 + index * 1.7) * 0.12
        puff.position.y = spec.at[1] + Math.sin(elapsed * 0.04 * Math.PI * 2 + index * 2.3) * 0.08
    }

    if (head) {
        // He follows the pointer a little; revealed, he looks straight at you.
        const follow = animate ? 1 - reveal : 0
        const wantYaw = Math.max(-1, Math.min(1, props.gaze.x)) * WATCHER_BUST.headYaw * follow
        const wantPitch = -Math.max(-1, Math.min(1, props.gaze.y)) * WATCHER_BUST.headPitch * follow
        const ease = animate ? 1 - Math.exp(-delta * 2.5) : 1
        headYaw += (wantYaw - headYaw) * ease
        headPitch += (wantPitch - headPitch) * ease
        headTurn.setFromEuler(headEuler.set(headPitch, headYaw, 0))
        head.quaternion.copy(headParentRest).invert().multiply(headTurn).multiply(headRest)
        // The eye lights sit on the eye bones: bring those up to date with the turned head.
        head.updateWorldMatrix(false, true)
        followEyeBones()
    }

    if (camera.value) {
        const dx = camera.value.position.x - group.position.x
        const dz = camera.value.position.z - group.position.z
        group.rotation.y = Math.atan2(dx, dz)
        const [left, right] = eyeCentres
        for (const [index, eye] of eyeLights.entries()) {
            const centre = eyeCentres[index]
            if (!centre || !left || !right) continue
            body.worldToLocal(toCamera.copy(camera.value.position)).sub(centre).normalize()
            eye.position.copy(centre).addScaledVector(toCamera, EYE_FORWARD)
            // Facing the camera, with the long side along the line between his
            // eyes as the camera sees it: the lights tilt with his head.
            eyeLine.copy(right).sub(left)
            eyeLine.addScaledVector(toCamera, -eyeLine.dot(toCamera)).normalize()
            eyeUp.crossVectors(toCamera, eyeLine)
            eye.quaternion.setFromRotationMatrix(eyeBasis.makeBasis(eyeLine, eyeUp, toCamera))
            eye.scale.set(1, open, 1)
        }
    }
})

onUnmounted(() => {
    unmounted = true
    disposeFigure(placeholder)
    for (const material of bustMats) material.dispose()
    key.dispose(); fill.dispose()
    softDisc.dispose(); discGeo.dispose(); eyeCoreMat.dispose(); eyeHaloMat.dispose()
    for (const material of hazeMats) material.dispose()
})
</script>
