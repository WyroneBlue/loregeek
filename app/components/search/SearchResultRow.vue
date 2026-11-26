
<template>
    <!-- Title, meta line and watch status only: search never shows synopses. -->
    <component
        :is="asOption ? 'div' : NuxtLink"
        :to="asOption ? undefined : `/title/${result.title.slug}`"
        :class="[
            'flex min-h-11 items-center gap-3.5 rounded-control-inner',
            asOption ? 'px-3 py-2' : 'py-2',
            active && 'bg-surface-2',
        ]"
        :data-testid="asOption ? 'search-option' : 'search-result'"
        :data-slug="result.title.slug"
    >
        <UiPoster :src="result.title.poster_url" alt="" size="row" />
        <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="truncate text-base font-semibold text-fg">{{ result.title.title }}</span>
            <span class="truncate text-meta text-fg-muted">{{ result.meta }}</span>
        </span>
        <span
            v-if="result.status !== 'open'"
            :class="['flex shrink-0 items-center gap-1.5 text-meta font-semibold', STATUS_TONE[result.status]]"
        >
            <component :is="TITLE_STATUS_ICON[result.status]" class="size-3.5 shrink-0" aria-hidden="true" />
            {{ $t(titleStatusLabelKey(result.status)) }}
        </span>
    </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'
import type { SearchResult } from '~/composables/useSearch'

withDefaults(defineProps<{
    result: SearchResult
    /** Dropdown option: no link, the parent handles selection. */
    asOption?: boolean
    active?: boolean
}>(), { asOption: false, active: false })

const STATUS_TONE: Record<TitleStatus, string> = {
    open: 'text-fg-muted',
    watched: 'text-watched',
    queued: 'text-queued',
    skipped: 'text-skipped',
}
</script>
