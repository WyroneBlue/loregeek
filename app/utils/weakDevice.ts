/**
 * First-visit graphics auto-pick (3D settings v3): a device that renders
 * WebGL in software, or asks to save data, starts on "Licht" instead of
 * "Standaard". Only used while no 3D settings are stored yet. Pure apart
 * from readWebglRenderer, which takes the document as an argument.
 */

/** Renderer strings of software rasterisers (Chrome's SwiftShader, Mesa's llvmpipe/softpipe, Windows' Basic Render). */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i

export function isSoftwareRenderer(renderer: string | null | undefined): boolean {
    return typeof renderer === 'string' && SOFTWARE_RENDERER.test(renderer)
}

export interface DeviceSignals {
    /** WebGL renderer string (unmasked when the browser allows it); null when unknown. */
    renderer: string | null
    /** navigator.connection.saveData. */
    saveData: boolean
}

export function looksWeakDevice(signals: DeviceSignals): boolean {
    return signals.saveData || isSoftwareRenderer(signals.renderer)
}

interface CanvasFactory {
    createElement(tag: 'canvas'): { getContext(id: string): unknown }
}

interface ProbeContext {
    RENDERER: number
    getParameter(name: number): unknown
    getExtension(name: string): unknown
}

/** The WebGL renderer string; the probe context is handed back right away. Never throws. */
export function readWebglRenderer(doc: CanvasFactory | null | undefined = typeof document === 'undefined' ? null : document): string | null {
    if (!doc) return null
    try {
        const canvas = doc.createElement('canvas')
        const gl = (canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')) as ProbeContext | null
        if (!gl) return null
        const debug = gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null
        const renderer = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        ;(gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null)?.loseContext?.()
        return typeof renderer === 'string' ? renderer : null
    }
    catch {
        return null
    }
}

/** The signals of this browser (client only). */
export function readDeviceSignals(): DeviceSignals {
    const connection = typeof navigator === 'undefined' ? undefined : (navigator as { connection?: { saveData?: boolean } }).connection
    return { renderer: readWebglRenderer(), saveData: connection?.saveData === true }
}
