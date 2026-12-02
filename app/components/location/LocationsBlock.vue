<template>
    <!-- Locations block (fxqS9): the way from a title to its places. At most
         two rows; when the chips do not fit, row 2 ends with "+N more", which
         expands in place (height + opacity, the list motion) and becomes
         "Show less". The page leaves it out for a title without places. -->
    <section v-if="items.length > 0" class="relative flex flex-col gap-3" aria-labelledby="locations-heading" data-testid="title-locations">
        <h2 id="locations-heading" class="type-display text-[1.375rem] leading-none text-fg desktop:text-[1.625rem]">{{ $t('titlePage.locations.heading') }}</h2>

        <!-- 36 px pills in 44 px targets: no row gap, so the pills sit 8 px apart. -->
        <ul :id="listId" ref="list" class="-my-1 flex flex-wrap gap-x-2" data-testid="title-locations-list">
            <li v-for="(item, index) in shown" :key="item.key" :data-extra="index >= visibleCount ? 'true' : undefined">
                <LocationChip
                    :id="locationChipDomId(item.key)"
                    :kind="item.kind"
                    :label="item.label"
                    :parent="item.parentLabel"
                    :to="item.to"
                    :aria-label="$t('titlePage.locations.open', { name: item.label })"
                    @click="rememberChip(item.key)"
                    @pointerenter="preload(item.to)"
                    @focus="preload(item.to)"
                    @touchstart.passive="preload(item.to)"
                />
            </li>
            <li v-if="overflow" key="toggle">
                <LocationChip
                    kind="more"
                    :label="expanded ? $t('titlePage.locations.less') : $t('titlePage.locations.more', { n: hiddenCount })"
                    :expanded="expanded"
                    :aria-controls="listId"
                    data-testid="title-locations-toggle"
                    @click="toggle"
                />
            </li>
        </ul>

        <!-- Measuring row: every chip and the widest "+N more" at their natural width.
             The clipping wrapper keeps the wider-than-screen row from widening the page on mobile. -->
        <div class="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden" aria-hidden="true" inert>
            <div ref="measure" class="flex w-max gap-x-2">
                <LocationChip
                    v-for="item in items"
                    :key="item.key"
                    :kind="item.kind"
                    :label="item.label"
                    :parent="item.parentLabel"
                    data-testid="location-chip-measure"
                />
                <LocationChip kind="more" :label="$t('titlePage.locations.more', { n: items.length })" data-testid="location-chip-measure" />
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { titleLocationChips, type TitleLocationChip } from '#shared/catalog'
import { useLocationTravelPreload } from '~/composables/useLocationTravel'
import { locations as allLocations } from '~/data/catalog'
import {
    fitChips,
    isLocationPath,
    locationChipDomId,
    readLocationChipReturn,
    writeLocationChipReturn,
} from '~/utils/locationChips'
import { locationLabel, locationScreenRoute } from '~/utils/locationScreen'
import { getSessionStorage } from '~/utils/timelinePosition'

const props = defineProps<{ slug: string }>()

const MAX_ROWS = 2

const { t } = useI18n()
/** Travel (note v6QQc): the location screen and its 3D chunk start loading on hover, focus or touchstart. */
const preload = useLocationTravelPreload()
const progress = useProgressStore()
const settings = useSettingsStore()

interface BlockItem {
    /** Route key; the alias for a locked place, so it is also safe in the DOM id. */
    key: string
    kind: TitleLocationChip['kind']
    label: string
    parentLabel: string | null
    to: ReturnType<typeof locationScreenRoute>
}

const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

const items = computed<BlockItem[]>(() => {
    const viewer = { watched: watched.value, spoilerFilterOn: settings.spoilerFilter }
    return titleLocationChips(props.slug, allLocations, viewer).flatMap((chip) => {
        const place = allLocations.find(entry => entry.id === chip.id)
        if (!place) return []
        const locked = chip.kind === 'locked'
        const label = !locked
            ? locationLabel(place, t)
            : chip.hiddenIndex === null ? t('location.hiddenName') : t('location.hiddenNameNumbered', { n: chip.hiddenIndex })
        return [{
            key: chip.key,
            kind: chip.kind,
            label,
            parentLabel: !locked && chip.onEarth ? t('location.onEarth') : null,
            to: locationScreenRoute(chip.key, props.slug),
        }]
    })
})

const listId = 'title-locations-list'
const list = ref<HTMLElement | null>(null)
const measure = ref<HTMLElement | null>(null)

// Measured sizes; only replaced when a value changes, so a measurement never re-renders for nothing.
const chipWidths = ref<number[]>([])
const moreWidth = ref(0)
const rowWidth = ref(0)
const gap = ref(8)

const visibleCount = computed(() => fitChips(chipWidths.value, rowWidth.value, gap.value, moreWidth.value, MAX_ROWS))
const overflow = computed(() => visibleCount.value < items.value.length)
const hiddenCount = computed(() => items.value.length - visibleCount.value)
const expanded = ref(false)
const shown = computed(() => (expanded.value || !overflow.value ? items.value : items.value.slice(0, visibleCount.value)))

function measureNow() {
    const row = list.value
    const layer = measure.value
    if (!row || !layer) return
    const widths = Array.from(layer.children, child => child.getBoundingClientRect().width)
    const more = widths.pop() ?? 0
    if (widths.length !== chipWidths.value.length || widths.some((width, index) => width !== chipWidths.value[index])) chipWidths.value = widths
    if (more !== moreWidth.value) moreWidth.value = more
    const width = row.getBoundingClientRect().width
    if (width !== rowWidth.value) rowWidth.value = width
    const columnGap = Number.parseFloat(getComputedStyle(row).columnGap)
    if (Number.isFinite(columnGap) && columnGap !== gap.value) gap.value = columnGap
}

// Labels change with the language or the name lock: measure again once they render. A string
// source, so the watch only fires when a label really changes.
watch(() => items.value.map(item => `${item.kind}:${item.label}:${item.parentLabel ?? ''}`).join('|'), () => measureNow(), { flush: 'post' })

/** Expands or collapses in place: the row block grows or shrinks, the revealed chips fade in. */
async function toggle() {
    const row = list.value
    const before = row?.getBoundingClientRect().height ?? 0
    const opening = !expanded.value
    expanded.value = opening
    await nextTick()
    if (!row || typeof row.animate !== 'function') return
    const after = row.getBoundingClientRect().height
    if (before === after) return
    const { duration, easing } = listMotionTiming(opening ? 'enter' : 'leave')
    row.style.overflow = 'hidden'
    const animation = row.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration, easing })
    const finish = () => {
        row.style.overflow = ''
    }
    animation.onfinish = finish
    animation.oncancel = finish
    if (!opening) return
    for (const extra of row.querySelectorAll<HTMLElement>('[data-extra]')) extra.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing })
}

/*
 * Back from the location screen (a history back or a push to this title):
 * focus returns to the chip that was opened and the scroll position comes
 * back. The page skips its scroll-to-top for that case (definePageMeta).
 */
const session = getSessionStorage()
let leavingViaChip = false

function rememberChip(key: string) {
    leavingViaChip = true
    writeLocationChipReturn(session, { slug: props.slug, key, scroll: window.scrollY, expanded: expanded.value })
}

let stopRestore: (() => void) | undefined
function restoreScroll(target: number) {
    const apply = () => window.scrollTo({ top: target, behavior: 'instant' })
    apply()
    if (Math.abs(window.scrollY - target) <= 2) return
    // The page may still be growing (credits, posters): keep applying for at most a second.
    const observer = new ResizeObserver(() => {
        apply()
        if (Math.abs(window.scrollY - target) <= 2) stopRestore?.()
    })
    const timer = setTimeout(() => stopRestore?.(), 1000)
    const userScroll = () => stopRestore?.()
    stopRestore = () => {
        observer.disconnect()
        clearTimeout(timer)
        window.removeEventListener('wheel', userScroll)
        window.removeEventListener('touchstart', userScroll)
        stopRestore = undefined
    }
    observer.observe(document.body)
    window.addEventListener('wheel', userScroll, { passive: true, once: true })
    window.addEventListener('touchstart', userScroll, { passive: true, once: true })
}

async function restoreChipFocus() {
    const entry = readLocationChipReturn(session)
    const state = window.history.state as { back?: unknown, forward?: unknown } | null
    if (!entry || entry.slug !== props.slug) return
    if (!isLocationPath(state?.back) && !isLocationPath(state?.forward)) return
    const index = items.value.findIndex(item => item.key === entry.key)
    if (index < 0) return
    if (entry.expanded || index >= visibleCount.value) expanded.value = true
    await nextTick()
    restoreScroll(entry.scroll)
    const chip = document.getElementById(locationChipDomId(entry.key))
    if (!chip) return
    chip.focus({ preventScroll: true })
    const box = chip.getBoundingClientRect()
    if (box.top < 0 || box.bottom > window.innerHeight) chip.scrollIntoView({ block: 'nearest' })
}

let observer: ResizeObserver | undefined
onMounted(() => {
    measureNow()
    observer = new ResizeObserver(() => measureNow())
    if (list.value) observer.observe(list.value)
    // Web fonts arriving change the chip widths.
    if (measure.value) observer.observe(measure.value)
    void restoreChipFocus()
})

onBeforeUnmount(() => {
    observer?.disconnect()
    stopRestore?.()
    // The return target is used up once the viewer leaves the title another way.
    if (!leavingViaChip) writeLocationChipReturn(session, null)
})
</script>
