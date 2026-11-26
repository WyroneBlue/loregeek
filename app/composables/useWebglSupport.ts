/**
 * WebGL detection for the 3D views. Without WebGL the views show the
 * "3D werkt hier niet" fallback (zEyZR) and three.js is never downloaded.
 */

interface CanvasFactory {
    createElement(tag: 'canvas'): { getContext(id: string): unknown }
}

const CONTEXT_IDS = ['webgl2', 'webgl', 'experimental-webgl'] as const

/** True when a WebGL context can be created. Never throws. */
export function detectWebglSupport(doc: CanvasFactory | null | undefined = typeof document === 'undefined' ? null : document): boolean {
    if (!doc) return false
    try {
        const canvas = doc.createElement('canvas')
        for (const id of CONTEXT_IDS) {
            const context = canvas.getContext(id) as { getExtension?: (name: string) => { loseContext?: () => void } | null } | null
            if (context) {
                // Hand the probe context back right away; browsers cap live contexts.
                context.getExtension?.('WEBGL_lose_context')?.loseContext?.()
                return true
            }
        }
        return false
    }
    catch {
        return false
    }
}

let cached: boolean | null = null

/** Detects once per page load (client only); null until known. */
export function useWebglSupport() {
    const supported = ref<boolean | null>(cached)
    if (import.meta.client && cached === null) {
        cached = detectWebglSupport()
        supported.value = cached
    }
    return { supported: readonly(supported) }
}

/** Test hook: forget the cached result. */
export function resetWebglSupportCache(): void {
    cached = null
}
