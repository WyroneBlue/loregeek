<template>
    <!-- Keyed on the placement: TheWatcher3D reads position and scale once
         (group transform, fade uniforms), so a shape or mode switch that moves
         the bust remounts it (the model is cached, so this is cheap) and the
         hit area never detaches from the visible bust. -->
    <TheWatcher3D
        v-if="watcherStyle === '3d'"
        :key="`${bust.position.join(',')}:${bust.scale}`"
        :position="bust.position"
        :scale="bust.scale"
        :motion="motion"
        :revealed="revealed"
        :colors="colors"
        :gaze="gaze"
        @variant="$emit('variant', $event)"
    />
    <TheWatcherSprite v-else :position="spot" :scale="scale" :motion="motion" />
</template>

<script setup lang="ts">
/**
 * The Watcher in a 3D scene (inside a TresCanvas): sprite or 3D model (with
 * its primitive figure while the model loads or when it cannot), a
 * forgiving click/tap area and, every frame, where he is on screen. The page
 * puts a labelled HTML button there (EasterEggs/WatcherButton), so he can be
 * reached with the keyboard and a screen reader while he is in view.
 * He also reports whether the pointer is over him on the canvas (`hover`);
 * the page adds its button's hover and focus and hands back `revealed`, which
 * brings the 3D model out of the dark.
 *
 * The sprite stands at the spawn spot itself. The 3D model is a bust in the
 * background in the spot's direction, at the spawn's own depth
 * (utils/watcherModel.ts: watcherBustPlacement); its head follows the pointer.
 */
import { Raycaster, Vector2, Vector3 } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import TheWatcherSprite from './TheWatcherSprite.vue'
import TheWatcher3D from './TheWatcher3D.vue'
import type { SceneColors, SceneMotion, WatcherStyle } from '~/utils/view3d'
import type { WatcherScreen, WatcherVariant } from '~/types/universe'
import { WATCHER_BUST, watcherBustPlacement } from '~/utils/watcherModel'
import type { WatcherPlace } from '~/utils/watcherSpawn'

const props = withDefaults(defineProps<{
    /** The spawn spot, for an unforced spawn followed by the depth of the bust. */
    position: WatcherPlace
    watcherStyle?: WatcherStyle
    motion: SceneMotion
    scale?: number
    /** Pointer or keyboard focus is on him (canvas or his button). */
    revealed?: boolean
    /** Scene theme colours, for the haze around the 3D model. */
    colors?: SceneColors | null
    /** How far the layout reaches from the scene centre; the bust stands behind it. */
    layoutRadius?: number
}>(), { watcherStyle: 'sprite', scale: 5.0, revealed: false, colors: null, layoutRadius: 0 })

const emit = defineEmits<{
    found: []
    screen: [screen: WatcherScreen | null]
    /** What is actually shown (test hook data-watcher-variant). */
    variant: [variant: WatcherVariant]
    /** The pointer is over him on the canvas (or no longer). */
    hover: [over: boolean]
}>()

watch(() => props.watcherStyle, (style) => {
    if (style !== '3d') emit('variant', 'sprite')
}, { immediate: true })

const { camera, renderer } = useTres()

const spot = computed<[number, number, number]>(() => [props.position[0], props.position[1], props.position[2]])
const bust = computed(() => watcherBustPlacement(spot.value, props.layoutRadius, props.position[3]))

// Click detection: instead of raycasting the actual meshes, test the ray
// against a generous sphere around the figure's visual centre (forgiving
// for something deliberately hidden in the far background): the middle of
// the sprite, or of the bust.
const raycaster = new Raycaster()
const pointer = new Vector2()
const centre = new Vector3()
let hitRadius = 0
watchEffect(() => {
    if (props.watcherStyle === '3d') {
        const { position, scale } = bust.value
        centre.set(position[0], position[1] + scale * WATCHER_BUST.centre, position[2])
        hitRadius = scale * WATCHER_BUST.radius
    }
    else {
        centre.set(spot.value[0], spot.value[1] + props.scale * 2, spot.value[2])
        hitRadius = props.scale * 1.4
    }
})
let downAt = { x: 0, y: 0 }

function onPointerDown(e: PointerEvent) {
    downAt = { x: e.clientX, y: e.clientY }
}

/** Whether the ray through this point of the page passes his hit sphere. */
function overHim(clientX: number, clientY: number): boolean {
    const canvas = renderer.domElement
    if (!canvas || !camera.value) return false
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return false
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera.value)
    return raycaster.ray.distanceToPoint(centre) < hitRadius
}

// Hover: where the pointer last was on the canvas (null = not on it). Tested
// every frame, because the camera moves under a pointer that stands still.
let pointerAt: { x: number, y: number } | null = null
let hovering = false

// Where the pointer is relative to him (-1..1 per axis, y up): the 3D model's
// head follows it. Changed in place every frame, never replaced.
const gaze = { x: 0, y: 0 }

function updateGaze(screen: WatcherScreen | null) {
    const canvas = renderer.domElement
    if (!pointerAt || !screen || !canvas) {
        gaze.x = 0
        gaze.y = 0
        return
    }
    const rect = canvas.getBoundingClientRect()
    const reach = Math.max(1, Math.min(rect.width, rect.height) / 2)
    gaze.x = Math.max(-1, Math.min(1, (pointerAt.x - screen.x) / reach))
    gaze.y = Math.max(-1, Math.min(1, (screen.y - pointerAt.y) / reach))
}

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
    if (overHim(e.clientX, e.clientY)) emit('found')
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
onUnmounted(() => {
    listening?.removeEventListener('pointerdown', onPointerDown)
    listening?.removeEventListener('pointerup', onPointerUp)
    listening?.removeEventListener('pointermove', onPointerMove)
    listening?.removeEventListener('pointerleave', onPointerGone)
    listening?.removeEventListener('pointercancel', onPointerGone)
    listening = null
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
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    // Size: project a point one hit radius to the camera's right.
    _right.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(hitRadius * 0.6)
    _edge.copy(centre).add(_right).project(cam)
    const radiusPx = Math.abs(_edge.x - _projected.x) * rect.width / 2
    return {
        x: rect.left + (_projected.x + 1) / 2 * rect.width,
        y: rect.top + (1 - _projected.y) / 2 * rect.height,
        size: Math.max(44, Math.min(160, radiusPx * 2)),
    }
}

const { onBeforeRender } = useLoop()
onBeforeRender(() => {
    const over = pointerAt !== null && overHim(pointerAt.x, pointerAt.y)
    if (over !== hovering) {
        hovering = over
        emit('hover', over)
    }
    const next = measure()
    updateGaze(next)
    if (sameScreen(next, last)) return
    last = next
    emit('screen', next)
})

onUnmounted(() => {
    if (last) emit('screen', null)
    if (hovering) emit('hover', false)
})
</script>
