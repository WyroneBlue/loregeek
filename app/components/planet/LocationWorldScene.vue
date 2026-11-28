<template>
    <primitive :object="scene" />
</template>

<script setup lang="ts">
/**
 * The location screen's world (uTVdg callout 3): one world centred in the
 * free zone. Dragging turns the world, pinch or wheel zooms within bounds,
 * and it spins slowly around its axis. `mist` draws the neutral mist sphere
 * instead (callout 9): the same for every place whose name is locked, and
 * the location is not even passed in then. Loaded lazily through
 * LocationWorldCanvas; never import this from a page. Under reduced motion
 * nothing spins, drifts or twinkles and zoom jumps.
 */
import { Group } from 'three'
import { useLoop, useTres } from '@tresjs/core'
import type { Location } from '#shared/schemas'
import type { CameraCommand } from '~/types/universe'
import type { QualityPreset, SceneColors, SceneMotion } from '~/utils/view3d'
import type { SceneInsets } from '~/utils/sceneFraming'
import { fitDistanceInZone } from '~/utils/sceneFraming'
import { createMistWorld, createWorldMesh, createWorldStarfield, type WorldMesh } from '~/utils/worldMesh'

const props = defineProps<{
    /** The world to draw; null in mist mode. */
    location: Pick<Location, 'id' | 'type' | 'color'> | null
    mist: boolean
    motion: SceneMotion
    preset: QualityPreset
    colors: SceneColors
    /** Pixels the HTML covers around the scene; the world lands in the rest. */
    insets: SceneInsets
    /** The camera rail: zoom in, zoom out, reset (turn and zoom back to rest). */
    command?: CameraCommand | null
    /** A new value (a timestamp) turns the world back to the front, keeping the zoom. */
    recentre?: number
    /** Turn the world around (the camera rail's play button); never under reduced motion. */
    autoRotate?: boolean
}>()

const emit = defineEmits<{
    /** What the scene shows (test hook: data attributes on the page). */
    state: [state: { world: 'mist' | 'world' | 'none' }]
    /** The zoom factor a command aims for (test hook of the camera rail). */
    zoom: [factor: number]
}>()

/** World radius in scene units. */
const RADIUS = 2
/** The world's diameter takes about 1 / FRAME of the free zone's shorter side at rest. */
const FRAME = 1.6
/** Zoom bounds, as factors of the resting (fitted) distance. */
const ZOOM = { min: 0.6, max: 1.8 }
/** Never inside the atmosphere. */
const MIN_DISTANCE = RADIUS * 1.7
const FOV = 45
/** Slow spin around the axis, radians per second. */
const SPIN = 0.08
const TILT_LIMIT = 0.6
/** Turn speed while auto-rotate plays, radians per second. */
const AUTO_TURN = 0.25
/** The resting turn (a little from above, facing the front). */
const REST_TURN = { x: 0.25, y: 0 }

const scene = new Group()
const starfield = createWorldStarfield(Math.round(props.preset.stars * 0.6), props.colors.stars)
scene.add(starfield.points)

/** Drag turns this pivot; the world inside it spins around its own axis. */
const pivot = new Group()
scene.add(pivot)
let world: WorldMesh | null = null

function buildWorld() {
    if (world) {
        pivot.remove(world.group)
        world.dispose()
        world = null
    }
    const options = { radius: RADIUS, segments: Math.max(32, props.preset.sphereSegments) }
    if (props.mist) world = createMistWorld(options)
    else if (props.location) world = createWorldMesh(props.location, options)
    if (world) pivot.add(world.group)
    emit('state', { world: props.mist ? 'mist' : world ? 'world' : 'none' })
}

buildWorld()
watch(() => [props.mist, props.location?.id ?? null, props.location?.color ?? null] as const, buildWorld)

// --- Camera and gestures ---

const { camera, renderer } = useTres()
const framing = useSceneFraming(() => props.insets, { anchor: 'zone-centre' })
const gesture = usePointerGesture(renderer.domElement)

const turn = { ...REST_TURN }
const turnGoal = { ...REST_TURN }
/** Zoom factor on the fitted distance (1 = the world fits the free zone). */
let zoom = 1
let zoomGoal = 1
let distance = 0
const momentum = { x: 0, y: 0 }
let wasDragging = false
let elapsed = 0
let spin = 0

function damp(factor: number, dt: number) {
    return 1 - Math.pow(1 - factor, dt * 60)
}

function clampZoom(value: number) {
    return Math.max(ZOOM.min, Math.min(ZOOM.max, value))
}

/** Camera distance at which the world sits comfortably in the free zone. */
function fittedDistance(): number {
    const { height } = framing.size()
    const zone = framing.zone()
    if (height === 0 || zone.width === 0 || zone.height === 0) return RADIUS * 4
    const span = RADIUS * 2 * FRAME
    return fitDistanceInZone({ worldWidth: span, worldHeight: span, fovDegrees: FOV, viewportHeight: height, zone })
}

function rotate(dx: number, dy: number, sens: number) {
    turnGoal.y += dx * sens
    turnGoal.x = Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, turnGoal.x + dy * sens))
}

/** Back to the front, the shortest way round (whole turns made by dragging are dropped). */
function faceFront() {
    const full = Math.PI * 2
    const offset = Math.round((turnGoal.y - REST_TURN.y) / full) * full
    turnGoal.x = REST_TURN.x
    turnGoal.y = REST_TURN.y + offset
    momentum.x = 0
    momentum.y = 0
}

watch(() => props.command, (command) => {
    if (!command) return
    if (command.kind === 'reset') {
        faceFront()
        zoomGoal = 1
    }
    else zoomGoal = clampZoom(zoomGoal * (command.kind === 'zoomIn' ? 0.8 : 1.25))
    emit('zoom', zoomGoal)
})

watch(() => props.recentre, (at) => {
    if (at) faceFront()
})

const { onBeforeRender } = useLoop()

onBeforeRender(({ delta }) => {
    const animate = props.motion.animateBackground
    const reduced = !props.motion.animateCamera
    if (animate) elapsed += delta
    const sens = 0.006 * (gesture.pointerType.value === 'touch' ? 1.5 : 1)

    if (gesture.isDragging.value) {
        const drag = gesture.consumeDrag()
        rotate(drag.x, drag.y, sens)
    }
    if (!gesture.isDragging.value && wasDragging && !reduced) {
        const velocity = gesture.getVelocity()
        momentum.x = velocity.x
        momentum.y = velocity.y
    }
    wasDragging = gesture.isDragging.value
    if (!gesture.isDragging.value && (Math.abs(momentum.x) > 0.0001 || Math.abs(momentum.y) > 0.0001)) {
        rotate(momentum.x, momentum.y, sens)
        const decay = Math.pow(0.92, delta * 60)
        momentum.x *= decay
        momentum.y *= decay
    }

    if (props.autoRotate && animate && !gesture.isDragging.value) turnGoal.y += delta * AUTO_TURN

    const wheel = gesture.consumeWheel()
    if (wheel.delta !== 0) zoomGoal = clampZoom(zoomGoal * (1 + wheel.delta * (wheel.ctrl ? 0.004 : 0.0015)))
    const pinch = gesture.consumePinch()
    if (pinch !== 0) zoomGoal = clampZoom(zoomGoal * (1 - pinch))
    gesture.consumeTap()

    const ease = reduced ? 1 : damp(0.1, delta)
    turn.x += (turnGoal.x - turn.x) * ease
    turn.y += (turnGoal.y - turn.y) * ease
    zoom += (zoomGoal - zoom) * ease
    const target = Math.max(MIN_DISTANCE, fittedDistance() * zoom)
    distance = distance === 0 ? target : distance + (target - distance) * ease
    pivot.rotation.set(turn.x, turn.y, 0)

    if (animate && !gesture.isDragging.value) spin += delta * SPIN
    if (world) {
        world.body.rotation.y = spin
        world.tick(elapsed)
    }
    starfield.tick(elapsed)

    if (camera.value) {
        camera.value.position.set(0, 0, distance)
        camera.value.lookAt(0, 0, 0)
        // Halo and fog planes face the camera whatever way the world is turned.
        for (const plane of world?.billboards ?? []) {
            plane.quaternion.copy(pivot.quaternion).invert().multiply(camera.value.quaternion)
        }
    }
})

onUnmounted(() => {
    world?.dispose()
    starfield.dispose()
})
</script>
