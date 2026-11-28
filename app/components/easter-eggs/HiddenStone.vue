<template>
    <primitive :object="group" />
</template>

<script setup lang="ts">
/**
 * A hidden collectible in a 3D scene (inside a TresCanvas; an Infinity Stone
 * for the MCU): its real 3D model (utils/stoneModel.ts, the file and node the
 * collectible names, lit in its own colour), small and faint, somewhere
 * outside the layout, behind a world's rim or around the globe (stonePlacement), with one soft
 * glint that twinkles slowly. It spins slowly and bobs a little; under
 * reduced motion it stands still and only the reveal remains.
 *
 * The scenes are unlit, so the stone has no lights: its material's emissive
 * strength is all the light it has, dim while hidden, clearly bright while
 * the pointer (canvas) or its button (hover or keyboard focus) is on it
 * (`revealed`, stoneLook, stepReveal).
 *
 * Like The Watcher (TheWatcher.vue) it is found through a forgiving hit
 * sphere (STONE_HIT_RADIUS times its size) with a 5 px drag threshold,
 * reports whether the pointer is over it (`hover`, re-tested every frame,
 * because the camera moves under a pointer that stands still) and, only when
 * it changes, where it is on screen (`screen`), so the page can put a
 * labelled HTML button there (EasterEggs/SpotButton). On an Earth location screen the globe
 * hides a stone behind it: then it can neither be clicked nor gets a button.
 */
import {
    AdditiveBlending, CanvasTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, Raycaster, Vector2, Vector3,
} from 'three'
import type { MeshStandardMaterial } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import type { CollectibleModel } from '#shared/schemas/collectible'
import type { SceneMotion } from '~/utils/view3d'
import type { WatcherScreen } from '~/types/universe'
import { stepReveal } from '~/utils/watcherModel'
import {
    blockedBySphere, glintTint, loadCollectibleModel, shadeByFacing, stoneIdle, stoneLook, stonePlacement,
    STONE_EARTH, STONE_HIDDEN, STONE_HIT_RADIUS, type StoneScene, type StoneSeed,
} from '~/utils/stoneModel'

const props = withDefaults(defineProps<{
    code: string
    /** The file and node of its 3D model. */
    model: CollectibleModel
    /** Its light colour (`#RRGGBB`). */
    colour: string
    seed: StoneSeed
    scene: StoneScene
    /** How far the layout reaches from the scene centre; the stone stays outside it. */
    layoutRadius?: number
    motion: SceneMotion
    /** Pointer or keyboard focus is on it (canvas or its button). */
    revealed?: boolean
}>(), { layoutRadius: 0, revealed: false })

const emit = defineEmits<{
    found: []
    screen: [screen: WatcherScreen | null]
    /** The pointer is over it on the canvas (or no longer). */
    hover: [over: boolean]
}>()

const { camera, renderer } = useTres()

// group: the place and size in the scene; spinner: the slow turn of the gem.
const group = new Group()
const spinner = new Group()
group.add(spinner)

// One white radial texture for the glint; the tint comes from the material.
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

/** Size of the glint, in stone sizes. */
const GLINT_SIZE = 2.6
const glintTexture = createSoftDiscTexture()
const glintGeo = new PlaneGeometry(1, 1)
const glintMat = new MeshBasicMaterial({
    map: glintTexture, color: glintTint(props.colour), transparent: true, opacity: STONE_HIDDEN.glint,
    blending: AdditiveBlending, depthWrite: false,
})
const glint = new Mesh(glintGeo, glintMat)
glint.scale.setScalar(GLINT_SIZE)
group.add(glint)

// Place, size and hit sphere follow the props (a shape switch changes the layout radius).
const placement = computed(() => stonePlacement(props.scene, props.seed, props.layoutRadius))
const centre = new Vector3()
let hitRadius = 0
watchEffect(() => {
    const { position, size } = placement.value
    centre.set(...position)
    group.position.copy(centre)
    group.scale.setScalar(size)
    hitRadius = size * STONE_HIT_RADIUS
})
/** The globe hides what lies behind it (the Earth globe only; a world only covers part of its stone, by depth). */
const occluderRadius = computed(() => (props.scene === 'earth' ? STONE_EARTH.globeRadius : 0))

/** Whether the globe stands between the camera and the stone. */
function hiddenBehindGlobe(): boolean {
    const cam = camera.value
    return occluderRadius.value > 0 && !!cam && blockedBySphere(cam.position, centre, occluderRadius.value)
}

// The gem itself arrives once the model has loaded (cached after the first).
// Only its own copy of the material is disposed here; the geometry is shared.
let unmounted = false
let stoneMat: MeshStandardMaterial | null = null

loadCollectibleModel(props.code, props.model, props.colour).then((stone) => {
    if (unmounted) {
        stone.material.dispose()
        return
    }
    stoneMat = stone.material
    shadeByFacing(stoneMat)
    stoneMat.emissive.set(props.colour)
    stoneMat.emissiveIntensity = STONE_HIDDEN.emissive
    spinner.add(stone.object)
}, (error: unknown) => {
    // Offline or missing file: only the glint stays, and the item can still be found.
    if (import.meta.dev) console.info('[collectibles] 3D model unavailable, only the glint shows', error)
})

// Click detection: a generous sphere around the stone instead of its mesh.
const raycaster = new Raycaster()
const pointer = new Vector2()
let downAt = { x: 0, y: 0 }

function onPointerDown(e: PointerEvent) {
    downAt = { x: e.clientX, y: e.clientY }
}

/** Whether the ray through this point of the page passes the hit sphere (and the globe does not hide it). */
function overStone(clientX: number, clientY: number): boolean {
    const canvas = renderer.domElement
    if (!canvas || !camera.value) return false
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return false
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera.value)
    return raycaster.ray.distanceToPoint(centre) < hitRadius && !hiddenBehindGlobe()
}

// Hover: where the pointer last was on the canvas (null = not on it).
let pointerAt: { x: number, y: number } | null = null
let hovering = false

function onPointerMove(e: PointerEvent) {
    pointerAt = { x: e.clientX, y: e.clientY }
}

function onPointerGone() {
    pointerAt = null
}

function onPointerUp(e: PointerEvent) {
    // A finger that lifts is gone; a mouse stays where it is.
    if (e.pointerType === 'touch') pointerAt = null
    if (Math.abs(e.clientX - downAt.x) > 5 || Math.abs(e.clientY - downAt.y) > 5) return
    if (overStone(e.clientX, e.clientY)) emit('found')
}

let listening: HTMLCanvasElement | null = null
onMounted(() => {
    listening = renderer.domElement
    listening?.addEventListener('pointerdown', onPointerDown)
    listening?.addEventListener('pointerup', onPointerUp)
    listening?.addEventListener('pointermove', onPointerMove)
    listening?.addEventListener('pointerleave', onPointerGone)
    listening?.addEventListener('pointercancel', onPointerGone)
})

// Screen position for the HTML button: only reported when it changes.
const _projected = new Vector3()
const _edge = new Vector3()
const _right = new Vector3()
let last: WatcherScreen | null = null

function sameScreen(a: WatcherScreen | null, b: WatcherScreen | null): boolean {
    if (!a || !b) return a === b
    return Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.size - b.size) < 1
}

function measure(): WatcherScreen | null {
    const cam = camera.value
    const canvas = renderer.domElement
    if (!cam || !canvas) return null
    _projected.copy(centre).project(cam)
    if (_projected.z > 1 || Math.abs(_projected.x) > 1 || Math.abs(_projected.y) > 1) return null
    if (hiddenBehindGlobe()) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    // Size: project a point one hit radius to the camera's right.
    _right.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(hitRadius)
    _edge.copy(centre).add(_right).project(cam)
    const radiusPx = Math.abs(_edge.x - _projected.x) * rect.width / 2
    return {
        x: rect.left + (_projected.x + 1) / 2 * rect.width,
        y: rect.top + (1 - _projected.y) / 2 * rect.height,
        size: Math.max(44, Math.min(96, radiusPx * 2)),
    }
}

const { onBeforeRender } = useLoop()
let elapsed = 0
let reveal = 0

onBeforeRender(({ delta }) => {
    if (props.motion.animateBackground) elapsed += delta
    const idle = stoneIdle(elapsed)
    spinner.rotation.y = idle.spin
    spinner.position.y = idle.bob

    reveal = stepReveal(reveal, props.revealed, delta)
    const look = stoneLook(reveal)
    if (stoneMat) stoneMat.emissiveIntensity = look.emissive
    glintMat.opacity = Math.min(1, look.glint * idle.twinkle)
    if (camera.value) glint.quaternion.copy(camera.value.quaternion)

    const over = pointerAt !== null && overStone(pointerAt.x, pointerAt.y)
    if (over !== hovering) {
        hovering = over
        emit('hover', over)
    }
    const next = measure()
    if (sameScreen(next, last)) return
    last = next
    emit('screen', next)
})

onUnmounted(() => {
    unmounted = true
    listening?.removeEventListener('pointerdown', onPointerDown)
    listening?.removeEventListener('pointerup', onPointerUp)
    listening?.removeEventListener('pointermove', onPointerMove)
    listening?.removeEventListener('pointerleave', onPointerGone)
    listening?.removeEventListener('pointercancel', onPointerGone)
    listening = null
    if (last) emit('screen', null)
    if (hovering) emit('hover', false)
    stoneMat?.dispose()
    glintTexture.dispose()
    glintMat.dispose()
    glintGeo.dispose()
})
</script>
