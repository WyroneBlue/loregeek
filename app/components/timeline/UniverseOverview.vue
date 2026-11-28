<template>
    <!-- Desktop 3D timeline, variant A (Rwxnh): the floating "Overzicht"
         panel. Phases grouped by saga, each with its progress; the phase of
         the focused title is open and lists its titles (watched, Hier ben je,
         the rest). A phase jumps to its first title, a title focuses it. -->
    <section class="flex min-h-0 flex-col" :aria-labelledby="`${uid}-title`">
        <header class="flex items-baseline justify-between gap-3 px-6 pt-5 pb-3">
            <h1 :id="`${uid}-title`" class="type-display text-[1.75rem] leading-none text-fg">{{ $t('timeline.overview.title') }}</h1>
            <p class="shrink-0 text-sm whitespace-nowrap text-fg-2" data-testid="overview-progress">{{ $t('timeline.jump.countLabel', { watched, total }) }}</p>
        </header>

        <nav class="min-h-0 overflow-y-auto overscroll-contain px-3 pb-4" :aria-labelledby="`${uid}-title`">
            <div v-for="section in sections" :key="section.key" class="flex flex-col">
                <h2 v-if="section.label" class="px-3 pt-3 pb-1.5 text-xs font-semibold tracking-[0.08em] text-fg-muted uppercase">{{ section.label }}</h2>
                <ul class="flex flex-col">
                    <li v-for="group in section.groups" :key="group.key">
                        <button
                            type="button"
                            :disabled="group.firstIndex < 0"
                            :aria-current="group.key === focusedKey ? 'true' : undefined"
                            :aria-expanded="group.key === focusedKey"
                            :class="[
                                'flex min-h-11 w-full items-center gap-3 rounded-control-inner px-3 text-start transition-colors duration-150 hover:bg-surface/70 disabled:opacity-40',
                                group.key === focusedKey ? 'font-semibold text-fg' : 'font-medium text-fg-2',
                            ]"
                            data-testid="overview-phase"
                            @click="$emit('jump', group.key)"
                        >
                            <svg class="size-4 shrink-0 -rotate-90" viewBox="0 0 16 16" aria-hidden="true">
                                <circle cx="8" cy="8" r="6.5" fill="none" class="stroke-border-strong" stroke-width="1.5" />
                                <circle
                                    v-if="group.watched > 0"
                                    cx="8"
                                    cy="8"
                                    r="6.5"
                                    fill="none"
                                    class="stroke-accent"
                                    stroke-width="2"
                                    stroke-linecap="round"
                                    :stroke-dasharray="`${ringLength * group.watched / Math.max(1, group.total)} ${ringLength}`"
                                />
                            </svg>
                            <span class="min-w-0 flex-1 truncate text-ui">{{ group.label }}</span>
                            <span class="text-meta font-normal text-fg-muted tabular-nums" :aria-label="$t('timeline.jump.countLabel', { watched: group.watched, total: group.total })">
                                {{ $t('timeline.jump.count', { watched: group.watched, total: group.total }) }}
                            </span>
                            <ChevronDown v-if="group.key === focusedKey" class="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                            <ChevronRight v-else class="size-4 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                        </button>

                        <ul v-if="group.key === focusedKey" class="flex flex-col pb-2" data-testid="overview-titles">
                            <li v-for="row in focusedRows" :key="row.slug">
                                <button
                                    type="button"
                                    :aria-current="row.index === focusedIndex ? 'true' : undefined"
                                    :class="[
                                        'flex min-h-11 w-full items-center gap-3 rounded-control-inner px-3 text-start text-sm transition-colors duration-150',
                                        row.index === focusedIndex ? 'bg-surface text-fg' : 'text-fg-2 hover:bg-surface/70 hover:text-fg',
                                    ]"
                                    @click="$emit('focus', row.index)"
                                >
                                    <span class="flex size-4 shrink-0 items-center justify-center" aria-hidden="true">
                                        <Check v-if="row.watched" class="size-3.5 text-watched" />
                                        <MapPin v-else-if="row.here" class="size-4 fill-accent text-bg-raised" stroke-width="2.5" />
                                        <X v-else-if="row.missed" class="size-3.5 text-accent" stroke-width="3" />
                                        <span v-else :class="['size-1.5 rounded-full', row.skipped ? 'bg-border-strong' : 'bg-fg-muted']" />
                                    </span>
                                    <span :class="['min-w-0 flex-1 truncate', row.skipped && 'text-fg-muted line-through']">{{ row.title }}</span>
                                    <span v-if="row.watched" class="sr-only">{{ $t('timeline.statusFilter.watched') }}</span>
                                    <span v-else-if="row.skipped" class="sr-only">{{ $t('components.statusCheck.skipped') }}</span>
                                    <span v-if="row.here" class="shrink-0 text-meta font-semibold text-accent">{{ $t('timeline.here.label') }}</span>
                                    <span v-else-if="row.missed" class="shrink-0 text-meta font-semibold text-accent">{{ $t('timeline.row.missed') }}</span>
                                </button>
                            </li>
                        </ul>
                    </li>
                </ul>
            </div>
        </nav>
    </section>
</template>

<script setup lang="ts">
import { Check, ChevronDown, ChevronRight, MapPin, X } from 'lucide-vue-next'
import type { PhaseLabel, Saga } from '#shared/schemas'
import type { TimelineItem } from '~/composables/useTimeline'

export interface OverviewGroup {
    key: string
    label: string
    watched: number
    total: number
    /** Index of the group's first title in `items`; -1 when filtered away. */
    firstIndex: number
}

const props = defineProps<{
    items: TimelineItem[]
    groups: OverviewGroup[]
    focusedIndex: number
    hereSlug: string | null
}>()

defineEmits<{ jump: [key: string], focus: [index: number] }>()

const { t } = useI18n()
const uid = useId()
const ringLength = 2 * Math.PI * 6.5

const keyOf = (entry: TimelineItem) => phaseKey((entry.title.phase ?? null) as PhaseLabel | null)
const focusedKey = computed(() => {
    const entry = props.items[props.focusedIndex]
    return entry ? keyOf(entry) : null
})

const watched = computed(() => props.items.filter(entry => entry.status === 'watched').length)
const total = computed(() => props.items.length)

/** Consecutive phases of the same saga under one heading (phases without a saga get none). */
const sections = computed(() => {
    const result: Array<{ key: string, label: string | null, groups: OverviewGroup[] }> = []
    for (const group of props.groups) {
        const saga = (props.items[group.firstIndex]?.title.saga ?? null) as Saga | null
        const key = saga ?? `none-${group.key}`
        const last = result.at(-1)
        if (last && last.key === key) last.groups.push(group)
        else result.push({ key, label: saga ? t(sagaLabelKey(saga)) : null, groups: [group] })
    }
    return result
})

const focusedRows = computed(() => {
    const key = focusedKey.value
    if (!key) return []
    return props.items
        .map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => keyOf(entry) === key)
        .map(({ entry, index }) => ({
            index,
            slug: entry.title.slug,
            title: entry.title.title,
            watched: entry.status === 'watched',
            skipped: entry.status === 'skipped',
            missed: entry.missed,
            here: entry.title.slug === props.hereSlug,
        }))
})
</script>
