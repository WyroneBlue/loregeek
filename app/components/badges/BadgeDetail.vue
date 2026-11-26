<template>
    <!-- Badge detail (kEP3S): status, how to earn it, progress and, only for
         badges whose set is public, the next title. Lists only titles the
         user has watched, never the rest of a set (spoiler-safe). -->
    <div class="flex flex-col items-center gap-4 text-center" data-testid="badge-detail" :data-code="view.code">
        <p class="text-base text-fg-muted" data-testid="badge-status">
            {{ view.earned ? (view.awardedAt ? $t('badges.earnedOn', { date: earnedDate }) : $t('badges.earned')) : $t('badges.locked') }}
        </p>
        <p class="text-ui text-fg-2 desktop:text-base" data-testid="badge-how">{{ view.earned ? earnedLine(view.code) : howTo(view.code) }}</p>

        <div class="flex w-full flex-col gap-2.5">
            <div class="flex items-baseline justify-between gap-3 text-sm font-semibold">
                <span class="text-fg" data-testid="badge-progress">{{ progressLabel }}</span>
                <span class="text-accent">{{ $t('badges.xp', { xp: view.badge.xp }) }}</span>
            </div>
            <UiProgressBar :value="view.done" :max="view.total" :label="$t('badges.progressAria', { name: name(view.code) })" />
        </div>

        <p v-if="watchedNames.length > 0" class="text-sm text-fg-muted" data-testid="badge-watched">
            {{ $t('badges.watchedList', { titles: watchedNames.join(', ') }) }}
        </p>

        <NuxtLink
            v-if="nextTitle"
            :to="`/title/${nextTitle.slug}`"
            class="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-hover"
            data-testid="badge-next"
        >
            {{ $t('badges.next', { title: nextTitle.title }) }}
            <ArrowRight class="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </NuxtLink>

        <UiInfoBar v-if="isGuest" class="w-full text-start" :action-label="$t('badges.guestAction')" action-to="/signup" data-testid="badge-guest">
            {{ $t('badges.guestBody') }}
        </UiInfoBar>
    </div>
</template>

<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import type { BadgeView } from '~/composables/useBadges'

const props = defineProps<{ view: BadgeView }>()

const { name, howTo, earnedLine, next, watchedTitles, isGuest } = useBadges()
const catalog = useCatalogStore()
const { formatDate } = useFormat()
const { t } = useI18n()

const earnedDate = computed(() => (props.view.awardedAt ? formatDate(props.view.awardedAt, { day: 'numeric', month: 'long', year: 'numeric' }) : ''))

const progressLabel = computed(() => {
    const values = { done: props.view.done, total: props.view.total }
    const rule = props.view.badge.rule
    if (rule.type === 'universe_count') return t('badges.progressUniverses', values)
    if (rule.type === 'recap_read_all') return t('badges.progressRecaps', values)
    if (rule.type === 'easter_egg') return t(props.view.earned ? 'badges.found' : 'badges.notFound')
    return t('badges.progressWatched', values)
})

const nextTitle = computed(() => {
    const slug = next(props.view)
    const title = slug ? catalog.title(slug) : undefined
    return title ? { slug: title.slug, title: title.title } : null
})

const watchedNames = computed(() => watchedTitles(props.view)
    .map(slug => catalog.title(slug)?.title)
    .filter((title): title is string => !!title))
</script>
