<template>
    <!-- Desktop 3D timeline, variant A (Rwxnh): one tick per title, grouped
         per phase (width by its number of titles). Green = watched; orange
         with a cross = missed (passed without watching); grey struck through
         = skipped on purpose; grey = still ahead; a pin over "Hier ben je"
         (right after the last watched title); a tall light tick with a caret
         = the title shown above. The ticks are
         one slider for assistive tech and the keyboard; hovering one shows
         its title; the phase names jump to their first title. -->
    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <div
            ref="trackEl"
            role="slider"
            tabindex="0"
            :aria-label="$t('timeline.title')"
            :aria-valuemin="1"
            :aria-valuemax="items.length"
            :aria-valuenow="focusedIndex + 1"
            :aria-valuetext="items[focusedIndex]?.title.title"
            class="flex h-11 cursor-pointer touch-none items-end gap-2.5 rounded-control-inner pt-4"
            data-testid="scene-scrubber"
            @pointerdown="onPointer"
            @keydown="onKey"
        >
            <div v-for="group in ticks" :key="group.key" class="flex h-full min-w-0 items-end justify-between gap-px" :style="{ flex: `${group.rows.length} 1 0` }">
                <span
                    v-for="row in group.rows"
                    :key="row.index"
                    :data-index="row.index"
                    :data-here="row.here ? 'true' : undefined"
                    :title="row.tooltip"
                    class="relative flex w-0.75 shrink-0 justify-center"
                >
                    <X
                        v-if="row.missed && row.index !== focusedIndex"
                        class="absolute bottom-full mb-0.5 size-2.5 text-accent"
                        stroke-width="3.5"
                        aria-hidden="true"
                    />
                    <MapPin
                        v-if="row.here"
                        class="absolute bottom-full mb-0.5 size-4 fill-accent text-bg-raised"
                        stroke-width="2.5"
                        aria-hidden="true"
                        data-testid="scrubber-here-pin"
                    />
                    <span
                        :class="[
                            'block w-full rounded-full transition-[height,background-color] duration-150',
                            row.index === focusedIndex ? 'h-6 bg-fg'
                            : row.here ? 'h-5 bg-accent'
                                : row.watched ? 'h-3.5 bg-watched'
                                    : row.missed ? 'h-3.5 bg-accent'
                                        : row.skipped ? 'h-3.5 bg-border-strong opacity-40' : 'h-3.5 bg-border-strong',
                        ]"
                        aria-hidden="true"
                    />
                    <span
                        v-if="row.skipped && row.index !== focusedIndex"
                        class="absolute bottom-1.5 h-px w-2 bg-fg-muted"
                        aria-hidden="true"
                    />
                    <span
                        v-if="row.index === focusedIndex"
                        class="absolute top-full mt-0.5 size-0 border-x-[0.25rem] border-b-[0.3125rem] border-x-transparent border-b-fg"
                        aria-hidden="true"
                    />
                </span>
            </div>
        </div>
        <div class="flex gap-2.5" data-testid="scrubber-phases">
            <div v-for="cell in labelCells" :key="cell.key" class="flex min-w-0 justify-between gap-2" :style="{ flex: cell.flex }">
                <button
                    v-for="group in cell.groups"
                    :key="group.key"
                    type="button"
                    :class="[
                        'block min-w-0 truncate rounded-control-inner text-start text-xs transition-colors duration-150 hover:text-fg',
                        group.key === focusedKey ? 'font-semibold text-fg' : 'text-fg-muted',
                    ]"
                    :aria-current="group.key === focusedKey ? 'true' : undefined"
                    :aria-label="shortLabel(group) !== group.label ? group.label : undefined"
                    :data-tooltip="shortLabel(group) !== group.label ? group.label : undefined"
                    @click="$emit('focus', group.rows[0]!.index)"
                >
                    {{ shortLabel(group) }}
                </button>
            </div>
        </div>
        <!-- Legend: what the marks mean. -->
        <ul class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted" data-testid="scrubber-legend">
            <li class="flex items-center gap-1.5"><span class="h-2.5 w-0.75 rounded-full bg-watched" aria-hidden="true" />{{ $t('timeline.statusFilter.watched') }}</li>
            <li class="flex items-center gap-1.5"><span class="relative flex h-4 w-0.75 flex-col items-center justify-end" aria-hidden="true"><X class="absolute -top-0.5 size-2.5 text-accent" stroke-width="3.5" /><span class="h-2 w-full rounded-full bg-accent" /></span>{{ $t('timeline.row.missed') }}</li>
            <li class="flex items-center gap-1.5"><span class="relative flex h-2.5 w-0.75 items-center justify-center" aria-hidden="true"><span class="h-full w-full rounded-full bg-border-strong opacity-40" /><span class="absolute h-px w-2 bg-fg-muted" /></span>{{ $t('components.statusCheck.skipped') }}</li>
            <li class="flex items-center gap-1.5"><span class="h-2.5 w-0.75 rounded-full bg-border-strong" aria-hidden="true" />{{ $t('timeline.statusFilter.unwatched') }}</li>
            <li class="flex items-center gap-1.5"><MapPin class="size-3.5 fill-accent text-bg-raised" stroke-width="2.5" aria-hidden="true" />{{ $t('timeline.here.label') }}</li>
            <li class="flex items-center gap-1.5"><span class="h-3.5 w-0.75 rounded-full bg-fg" aria-hidden="true" />{{ $t('timeline.overview.selected') }}</li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { MapPin, X } from 'lucide-vue-next'
import type { PhaseLabel } from '#shared/schemas'
import type { TimelineItem } from '~/composables/useTimeline'

const props = defineProps<{
    items: TimelineItem[]
    groups: Array<{ key: string, label: string }>
    focusedIndex: number
    hereSlug: string | null
}>()

const emit = defineEmits<{ focus: [index: number] }>()

const { t } = useI18n()

const trackEl = ref<HTMLElement | null>(null)
const keyOf = (entry: TimelineItem) => phaseKey((entry.title.phase ?? null) as PhaseLabel | null)
const focusedKey = computed(() => {
    const entry = props.items[props.focusedIndex]
    return entry ? keyOf(entry) : null
})

/** The titles per phase, in timeline order (labels come from `groups`). */
const ticks = computed(() => {
    const labels = new Map(props.groups.map(group => [group.key, group.label]))
    const result: Array<{ key: string, label: string, rows: Array<{ index: number, watched: boolean, missed: boolean, skipped: boolean, here: boolean, tooltip: string }> }> = []
    props.items.forEach((entry, index) => {
        const key = keyOf(entry)
        let group = result.at(-1)
        if (!group || group.key !== key) {
            group = { key, label: labels.get(key) ?? '', rows: [] }
            result.push(group)
        }
        const watched = entry.status === 'watched'
        const skipped = entry.status === 'skipped'
        const here = entry.title.slug === props.hereSlug
        const state = here
            ? t('timeline.here.label')
            : watched ? t('timeline.statusFilter.watched')
                : entry.missed ? t('timeline.row.missed')
                    : skipped ? t('components.statusCheck.skipped') : t('timeline.statusFilter.unwatched')
        group.rows.push({ index, watched, missed: entry.missed, skipped, here, tooltip: `${entry.title.title} · ${state}` })
    })
    return result
})

/**
 * One cell per phase name, as wide as its ticks. The titles after Phase 6 are
 * too few for their name, so it shares a cell with the phase before it: that
 * one at the start, this one at the end, with a shorter name in the languages
 * where the full one does not fit (shortLabel). The flex basis makes up for the gap
 * between the two groups, so every name stays under its own ticks.
 */
const labelCells = computed(() => {
    const cells = ticks.value.map(group => ({ key: group.key, flex: `${group.rows.length} 1 0`, groups: [group] }))
    const last = ticks.value.at(-1)
    const before = ticks.value.at(-2)
    if (!last || !before || last.key !== phaseKey(null)) return cells
    return [
        ...cells.slice(0, -2),
        { key: `${before.key}-${last.key}`, flex: `${before.rows.length + last.rows.length} 1 0.625rem`, groups: [before, last] },
    ]
})

/** The name in the bar; a shorter one has the full name as its tooltip and accessible name. */
function shortLabel(group: { key: string, label: string }): string {
    return group.key === phaseKey(null) ? t('timeline.phase.noneShort') : group.label
}

/** The tick nearest to the pointer: click, or press and drag to scrub. */
function indexAt(clientX: number): number | null {
    let best: { index: number, distance: number } | null = null
    for (const mark of trackEl.value?.querySelectorAll<HTMLElement>('[data-index]') ?? []) {
        const box = mark.getBoundingClientRect()
        const distance = Math.abs(box.left + box.width / 2 - clientX)
        if (!best || distance < best.distance) best = { index: Number(mark.dataset.index), distance }
    }
    return best?.index ?? null
}

function onPointer(event: PointerEvent) {
    const pick = (x: number) => {
        const index = indexAt(x)
        if (index !== null && index !== props.focusedIndex) emit('focus', index)
    }
    pick(event.clientX)
    const move = (e: PointerEvent) => pick(e.clientX)
    const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
}

function onKey(event: KeyboardEvent) {
    const rtl = document.documentElement.dir === 'rtl'
    const delta: Record<string, number> = {
        ArrowRight: rtl ? -1 : 1, ArrowUp: 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: -1, PageUp: 5, PageDown: -5,
    }
    let target: number | null = null
    if (event.key in delta) target = props.focusedIndex + delta[event.key]!
    else if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = props.items.length - 1
    if (target === null) return
    event.preventDefault()
    // The scene's window-level arrow keys would step a second time.
    event.stopPropagation()
    emit('focus', Math.max(0, Math.min(props.items.length - 1, target)))
}
</script>
