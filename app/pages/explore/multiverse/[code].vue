<template>
    <!-- Universum detail (WLTrD): the titles of one universe with their watch
         status. Ticking them is allowed; they never count toward main progress. -->
    <div class="flex flex-col gap-5 pb-8 desktop:pt-8 desktop:pb-16" data-testid="universe-page">
        <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:ms-0 desktop:h-auto desktop:pt-0">
            <UiIconButton :icon="ArrowLeft" mirror to="/explore/multiverse" :label="$t('multiverse.back')" />
            <h1 v-if="entry" class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t(`multiverse.universe.${entry.code}.name`) }}</h1>
            <h1 v-else class="type-display text-title leading-none text-fg">{{ $t('multiverse.title') }}</h1>
        </header>

        <UiEmptyState v-if="!entry" :icon="GitBranch" heading-tag="h2" :title="$t('multiverse.notFound')" data-testid="universe-missing">
            <template #action>
                <UiButton variant="secondary" to="/explore/multiverse">{{ $t('multiverse.back') }}</UiButton>
            </template>
        </UiEmptyState>

        <template v-else>
            <div class="flex max-w-[45rem] flex-col gap-2">
                <p class="text-sm text-fg-muted" data-testid="universe-detail-meta">{{ detailMeta }}</p>
                <p class="text-ui text-fg-2">{{ $t(`multiverse.universe.${entry.code}.about`) }}</p>
            </div>

            <ul class="flex max-w-[45rem] flex-col" :aria-label="$t('multiverse.titles')" data-testid="universe-titles">
                <li v-for="title in shown" :key="title.slug" class="flex items-center gap-3 border-b border-border py-1" data-testid="universe-title">
                    <NuxtLink :to="`/title/${title.slug}`" class="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control-inner py-2">
                        <span class="w-12 shrink-0"><UiPoster :src="title.poster_url" alt="" size="fill" /></span>
                        <span class="flex min-w-0 flex-col">
                            <span class="truncate text-[0.9375rem] font-semibold text-fg">{{ title.title }}</span>
                            <span class="text-meta text-fg-muted">{{ rowMeta(title) }}</span>
                        </span>
                    </NuxtLink>
                    <UiStatusCheck :status="progress.statusOf(title.slug)" :title="title.title" @toggle="toggle(title)" />
                </li>
            </ul>
            <div v-if="entry.titles.length > LIMIT" class="max-w-[45rem]">
                <UiButton variant="ghost" block data-testid="universe-show-all" @click="showAll = !showAll">
                    {{ showAll ? $t('multiverse.showLess') : $t('multiverse.showAll', { n: entry.titles.length }) }}
                </UiButton>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, GitBranch } from 'lucide-vue-next'
import type { MultiverseTitle } from '#shared/schemas'

/** Rows shown before "Toon alle 13". */
const LIMIT = 4

const route = useRoute()
const { t } = useI18n()
const toast = useToast()
const progress = useProgressStore()
const { universe } = useUniverses()
const { formatRuntime } = useFormat()

const entry = computed(() => universe(String(route.params.code)))
const showAll = ref(false)
const shown = computed(() => (showAll.value ? entry.value?.titles ?? [] : (entry.value?.titles ?? []).slice(0, LIMIT)))

useHead({ title: () => (entry.value ? t(`multiverse.universe.${entry.value.code}.name`) : t('multiverse.title')) })

const detailMeta = computed(() => {
    const value = entry.value
    if (!value) return ''
    return t('multiverse.detailMeta', {
        films: t('multiverse.films', { n: value.count }, value.count),
        years: t('multiverse.years', { from: value.firstYear ?? '', to: value.lastYear ?? '' }),
    })
})

function rowMeta(title: MultiverseTitle): string {
    return [title.release_date.slice(0, 4), title.runtime_minutes ? formatRuntime(title.runtime_minutes) : null].filter(Boolean).join(' · ')
}

function toggle(title: MultiverseTitle) {
    const change = progress.toggleWatched(title.slug)
    toast.show({
        message: t(change.next === 'watched' ? 'timeline.toast.watched' : 'timeline.toast.unwatched', { title: title.title }),
        tone: change.next === 'watched' ? 'success' : 'neutral',
        onUndo: () => progress.setStatus(change.slug, change.previous),
    })
}
</script>
