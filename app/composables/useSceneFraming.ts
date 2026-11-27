import { useLoop, useTres } from '@tresjs/core'
import type { Camera, PerspectiveCamera } from 'three'
import { focusPoint, freeZone, sameInsets, viewOffsetFor, type SceneInsets, type Zone } from '~/utils/sceneFraming'

function isPerspective(camera: Camera | undefined): camera is PerspectiveCamera {
    return Boolean(camera && (camera as PerspectiveCamera).isPerspectiveCamera)
}

/**
 * Keeps the camera's view offset in line with the HTML around the scene, so
 * whatever the camera looks at lands at the focus point of the free zone
 * (utils/sceneFraming.ts). Only for components inside a TresCanvas; runs
 * before the scene's own frame callbacks and only recomputes when the canvas
 * size or the insets change.
 */
export function useSceneFraming(insets: () => SceneInsets) {
    const { camera, sizes } = useTres()
    const { onBeforeRender } = useLoop()

    let applied: { camera: PerspectiveCamera, width: number, height: number, insets: SceneInsets } | null = null

    /** Free zone of the current canvas, in canvas pixels. */
    function zone(): Zone {
        return freeZone(sizes.width.value, sizes.height.value, insets())
    }

    onBeforeRender(() => {
        const cam = camera.value
        const width = sizes.width.value
        const height = sizes.height.value
        if (!isPerspective(cam) || width === 0 || height === 0) return
        const next = insets()
        if (applied && applied.camera === cam && applied.width === width && applied.height === height && sameInsets(applied.insets, next)) return
        const offset = viewOffsetFor(width, height, focusPoint(width, height, next))
        cam.aspect = width / height
        cam.setViewOffset(offset.fullWidth, offset.fullHeight, offset.x, offset.y, offset.width, offset.height)
        applied = { camera: cam, width, height, insets: { ...next } }
    }, -100)

    onUnmounted(() => {
        applied?.camera.clearViewOffset()
        applied = null
    })

    /** Canvas size in CSS pixels. */
    function size(): { width: number, height: number } {
        return { width: sizes.width.value, height: sizes.height.value }
    }

    return { zone, size }
}
