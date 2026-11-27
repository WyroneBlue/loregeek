<template>
    <TheWatcher3D v-if="watcherStyle === '3d'" :position="position" :scale="scale" :motion="motion" @variant="$emit('variant', $event)" />
    <TheWatcherSprite v-else :position="position" :scale="scale" :motion="motion" />
</template>

<script setup lang="ts">
/**
 * The Watcher in a 3D scene (inside a TresCanvas): sprite or 3D model (with
 * its primitive figure while the model loads or when it cannot), a
 * forgiving click/tap area and, every frame, where he is on screen. The page
 * puts a labelled HTML button there (EasterEggs/WatcherButton), so he can be
 * reached with the keyboard and a screen reader while he is in view.
 */
import { Raycaster, Vector2, Vector3 } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import TheWatcherSprite from './TheWatcherSprite.vue'
import TheWatcher3D from './TheWatcher3D.vue'
import type { SceneMotion, WatcherStyle } from '~/utils/view3d'
import type { WatcherScreen, WatcherVariant } from '~/types/universe'

const props = withDefaults(defineProps<{
    position: [number, number, number]
    watcherStyle?: WatcherStyle
    motion: SceneMotion
    scale?: number
}>(), { watcherStyle: 'sprite', scale: 5.0 })

const emit = defineEmits<{
    found: []
    screen: [screen: WatcherScreen | null]
    /** What is actually shown (test hook data-watcher-variant). */
    variant: [variant: WatcherVariant]
}>()

watch(() => props.watcherStyle, (style) => {
    if (style !== '3d') emit('variant', 'sprite')
}, { immediate: true })

const { camera, renderer } = useTres()

// Click detection: instead of raycasting the actual meshes, test the ray
// against a generous sphere around the figure's visual centre (forgiving
// for something deliberately hidden in the far background).
const raycaster = new Raycaster()
const pointer = new Vector2()
const centre = new Vector3(props.position[0], props.position[1] + props.scale * 2, props.position[2])
const hitRadius = props.scale * 1.4
let downAt = { x: 0, y: 0 }

function onPointerDown(e: PointerEvent) {
    downAt = { x: e.clientX, y: e.clientY }
}

function onPointerUp(e: PointerEvent) {
    if (Math.abs(e.clientX - downAt.x) > 5 || Math.abs(e.clientY - downAt.y) > 5) return
    const canvas = renderer.domElement
    if (!canvas || !camera.value) return
    const rect = canvas.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera.value)
    if (raycaster.ray.distanceToPoint(centre) < hitRadius) emit('found')
}

let listening: HTMLCanvasElement | null = null
onMounted(() => {
    listening = renderer.domElement
    listening?.addEventListener('pointerdown', onPointerDown)
    listening?.addEventListener('pointerup', onPointerUp)
})
onUnmounted(() => {
    listening?.removeEventListener('pointerdown', onPointerDown)
    listening?.removeEventListener('pointerup', onPointerUp)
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
    const next = measure()
    if (sameScreen(next, last)) return
    last = next
    emit('screen', next)
})

onUnmounted(() => {
    if (last) emit('screen', null)
})
</script>
