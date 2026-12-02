<template>
    <!-- One timeline item: the line column on the start side, then the row.
         Tap on the row opens the title page; tap on the circle marks watched. -->
    <li class="flex gap-3 desktop:gap-4" :data-slug="title.slug" :data-status="status" data-testid="title-row">
        <span class="flex w-5 shrink-0 flex-col items-center" aria-hidden="true">
            <span :class="['block w-0.5 flex-1', line === 'todo' ? 'bg-border' : 'bg-accent']" />
            <span v-if="line === 'here'" class="block size-4 shrink-0 rounded-full border-[3px] border-accent bg-bg" />
            <span :class="['block w-0.5 flex-1', line === 'done' ? 'bg-accent' : 'bg-border']" />
        </span>

        <component :is="here ? TimelineHereMarker : 'div'" class="min-w-0 flex-1" v-bind="here ? { label: hereLabel } : {}">
            <div class="flex items-center gap-3.5 py-2 desktop:gap-5 desktop:py-2.5">
                <NuxtLink
                    :to="`/title/${title.slug}`"
                    class="flex min-h-11 min-w-0 flex-1 items-center gap-3.5 rounded-control-inner desktop:gap-5"
                >
                    <span :class="['shrink-0', here ? 'w-16' : 'w-12 desktop:w-14', status === 'skipped' && 'opacity-35']" :style="posterStyle(title.slug)">
                        <UiPoster :src="title.poster_url" alt="" size="fill" />
                    </span>
                    <span class="flex min-w-0 flex-1 flex-col gap-1">
                        <span
                            :class="[
                                'line-clamp-2 font-semibold',
                                here ? 'text-lg desktop:text-xl' : 'text-base desktop:text-[1.0625rem]',
                                TITLE_TONE[status],
                            ]"
                            data-testid="row-title"
                        >{{ title.title }}</span>
                        <span class="text-meta text-fg-muted desktop:text-sm">{{ meta }}</span>
                        <!-- Which season this row is; one block per season, filled when watched. -->
                        <span v-if="season" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta font-medium text-fg-2" data-testid="row-season">
                            <span class="whitespace-nowrap" data-testid="row-season-label">{{ $t('timeline.row.season', { n: season.number, total: season.total }) }}</span>
                            <span class="flex gap-1" aria-hidden="true">
                                <span
                                    v-for="block in season.blocks"
                                    :key="block.number"
                                    :class="[
                                        'block h-2 rounded-full border',
                                        season.total > 4 ? 'w-2' : 'w-4',
                                        block.watched ? 'border-accent bg-accent' : block.number === season.number ? 'border-fg-2' : 'border-border-strong',
                                    ]"
                                    :data-watched="block.watched"
                                />
                            </span>
                        </span>
                        <span v-if="missed" class="flex items-center gap-1.5 text-meta font-semibold text-accent" data-testid="row-missed">
                            <CircleX class="size-3.5 shrink-0" aria-hidden="true" />
                            {{ $t('timeline.row.missed') }}
                        </span>
                        <span
                            v-else-if="status === 'queued' || status === 'skipped'"
                            :class="['flex items-center gap-1.5 text-meta font-semibold', status === 'queued' ? 'text-queued' : 'text-skipped']"
                        >
                            <component :is="TITLE_STATUS_ICON[status]" class="size-3.5 shrink-0" aria-hidden="true" />
                            {{ $t(status === 'queued' ? 'timeline.row.queued' : 'timeline.row.skipped') }}
                        </span>
                        <!-- Only when both titles of a retcon are watched (hasVisibleRetcon). -->
                        <span v-if="retcon" class="flex items-center gap-1.5 text-meta font-semibold text-queued" data-testid="row-retcon">
                            <RotateCcw class="size-3.5 shrink-0" aria-hidden="true" />
                            {{ $t('timeline.row.retcon') }}
                        </span>
                    </span>
                </NuxtLink>
                <UiStatusCheck :status="status" :title="title.title" @toggle="$emit('toggle')" />
            </div>
        </component>
    </li>
</template>

<script setup lang="ts">
import { CircleX, RotateCcw } from 'lucide-vue-next'
import type { McuTitle } from '#shared/schemas'
import type { TimelineSeason } from '~/composables/useTimeline'
import { TimelineHereMarker } from '#components'

withDefaults(defineProps<{
    title: McuTitle
    status: TitleStatus
    /** Already formatted meta line ("2008 · 2u 6m · Film"). */
    meta: string
    /** Set when the show has more than one season. */
    season?: TimelineSeason | null
    /** Renders the "Hier ben je" card around the row. */
    here?: boolean
    /** Passed without watching (before the last watched title). */
    missed?: boolean
    /** "Later aangepast" tag. */
    retcon?: boolean
    hereLabel?: string
    /** Line segment colour: done = before the marker, here = the marker, todo = after it. */
    line?: 'done' | 'here' | 'todo'
}>(), { season: null, here: false, missed: false, retcon: false, hereLabel: '', line: 'todo' })

defineEmits<{ toggle: [] }>()

const { posterStyle } = useSharedPoster()

const TITLE_TONE: Record<TitleStatus, string> = {
    open: 'text-fg',
    queued: 'text-fg',
    watched: 'text-fg-2',
    skipped: 'text-fg-muted',
}
</script>
