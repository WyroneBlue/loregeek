import type { ComponentPublicInstance, Ref, WatchSource } from 'vue'
import { freeZone, NO_INSETS, type SceneInsets } from '~/utils/sceneFraming'

type ElementRef = Readonly<Ref<HTMLElement | ComponentPublicInstance | null>>

export interface SceneInsetSources {
    /** The scene host; insets are measured relative to its box. */
    container: ElementRef
    /** Bands at the top (mobile and desktop variants; hidden ones are skipped). */
    top?: ElementRef[]
    /** Panels or docks at the bottom. */
    bottom?: ElementRef[]
    /** Panels on the start side (desktop). */
    left?: ElementRef[]
    /** Panels on the end side (desktop). */
    right?: ElementRef[]
    /** Extra reasons to measure again (focus mode, a panel opening). */
    deps?: WatchSource[]
    /**
     * While true, measurements keep the last value (the location screen's
     * travel moves the panels with a transform; list it in `deps` too, so the
     * insets are measured again when it ends).
     */
    paused?: () => boolean
}

/** Breathing room between the HTML and the free scene zone (design: 4-16 px). */
const GAP = 8

function elementOf(target: HTMLElement | ComponentPublicInstance | null): HTMLElement | null {
    if (!target) return null
    if (target instanceof HTMLElement) return target
    const el = (target as ComponentPublicInstance).$el
    return el instanceof HTMLElement ? el : null
}

/** Box of the first visible element (display:none and v-show hidden ones measure 0 x 0). */
function visibleBox(refs: ElementRef[] | undefined): DOMRect | null {
    for (const ref of refs ?? []) {
        const el = elementOf(ref.value)
        if (!el) continue
        const box = el.getBoundingClientRect()
        if (box.width > 0 && box.height > 0) return box
    }
    return null
}

/**
 * Measures how much of a 3D scene the HTML around it covers (3D timeline v2,
 * callout 6), so the camera can put its focus point in the free zone
 * (useSceneFraming). Re-measures on resize, on size changes of the panels
 * and when one of `deps` changes.
 */
export function useSceneInsets(sources: SceneInsetSources) {
    const insets = shallowRef<SceneInsets>({ ...NO_INSETS })
    const all = [sources.container, ...(sources.top ?? []), ...(sources.bottom ?? []), ...(sources.left ?? []), ...(sources.right ?? [])]

    function measure() {
        if (sources.paused?.()) return
        const host = elementOf(sources.container.value)
        if (!host) return
        const box = host.getBoundingClientRect()
        if (box.width === 0 || box.height === 0) return
        const top = visibleBox(sources.top)
        const bottom = visibleBox(sources.bottom)
        const left = visibleBox(sources.left)
        const right = visibleBox(sources.right)
        const rtl = document.documentElement.dir === 'rtl'
        const start = left ? (rtl ? box.right - left.left : left.right - box.left) + GAP : 0
        const end = right ? (rtl ? right.right - box.left : box.right - right.left) + GAP : 0
        insets.value = {
            top: top ? Math.max(0, top.bottom - box.top) + GAP / 2 : 0,
            bottom: bottom ? Math.max(0, box.bottom - bottom.top) + GAP / 2 : 0,
            left: rtl ? end : start,
            right: rtl ? start : end,
        }
    }

    let observer: ResizeObserver | null = null
    let frame = 0
    const schedule = () => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(measure)
    }

    function observeAll() {
        if (!observer) return
        observer.disconnect()
        for (const ref of all) {
            const el = elementOf(ref.value)
            if (el) observer.observe(el)
        }
        schedule()
    }

    onMounted(() => {
        observer = new ResizeObserver(schedule)
        window.addEventListener('resize', schedule)
        observeAll()
    })

    // Elements can appear later (v-if panels): observe whatever is there.
    watch(() => all.map(ref => elementOf(ref.value)), observeAll, { flush: 'post' })

    if (sources.deps?.length) watch(sources.deps, () => nextTick(schedule), { flush: 'post' })

    onUnmounted(() => {
        cancelAnimationFrame(frame)
        observer?.disconnect()
        window.removeEventListener('resize', schedule)
    })

    /** Whether a client-pixel point lies in the free zone (not under the band or a panel). */
    function inFreeZone(clientX: number, clientY: number): boolean {
        const host = elementOf(sources.container.value)
        if (!host) return false
        const box = host.getBoundingClientRect()
        const zone = freeZone(box.width, box.height, insets.value)
        const x = clientX - box.left
        const y = clientY - box.top
        return x >= zone.left && x <= zone.left + zone.width && y >= zone.top && y <= zone.top + zone.height
    }

    /**
     * Distance in pixels from a viewport point to the nearest edge of the free
     * zone; negative or 0 when the point lies outside it.
     */
    function freeZoneClearance(clientX: number, clientY: number): number {
        const host = elementOf(sources.container.value)
        if (!host) return 0
        const box = host.getBoundingClientRect()
        const zone = freeZone(box.width, box.height, insets.value)
        const x = clientX - box.left
        const y = clientY - box.top
        return Math.min(x - zone.left, zone.left + zone.width - x, y - zone.top, zone.top + zone.height - y)
    }

    // Test hook (dev and E2E builds only): "top,right,bottom,left" in pixels.
    const config = useRuntimeConfig()
    const testHooks = import.meta.dev || config.public.nativeStub === true
    const insetsAttr = computed(() => (testHooks ? [insets.value.top, insets.value.right, insets.value.bottom, insets.value.left].map(n => Math.round(n)).join(',') : undefined))

    return { insets, measure, inFreeZone, freeZoneClearance, insetsAttr }
}
