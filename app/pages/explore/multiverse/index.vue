<template>
    <!-- Multiverse (L023zT / sVENi): the five universes outside the Sacred
         Timeline (counts from multiverse-titles.json) and the timeline
         branches. A branch is named only after the title it comes from is
         watched; a locked one says which phase unlocks it and nothing else. -->
    <div class="flex flex-col gap-6 pb-8 desktop:pt-8 desktop:pb-16" data-testid="multiverse-page">
        <NuxtLink
            to="/explore"
            class="hidden min-h-11 w-fit items-center gap-1.5 text-sm text-fg-2 hover:text-fg desktop:inline-flex"
            data-testid="multiverse-breadcrumb"
        >
            <ChevronLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('extras.breadcrumb') }}
        </NuxtLink>

        <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:ms-0 desktop:h-auto desktop:flex-col desktop:items-start desktop:gap-2 desktop:pt-0">
            <UiIconButton class="desktop:hidden" :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('multiverse.title') }}</h1>
            <p class="hidden text-base text-fg-2 desktop:block">{{ $t('multiverse.intro') }}</p>
        </header>
        <p class="text-ui text-fg-2 desktop:hidden">{{ $t('multiverse.intro') }}</p>

        <section class="flex flex-col gap-4" :aria-labelledby="`${uid}-universes`">
            <h2 :id="`${uid}-universes`" class="type-display text-[1.5rem] leading-none text-fg desktop:text-[1.75rem]">
                {{ $t('multiverse.universesHeading', { n: universes.length }) }}
            </h2>
            <ul class="flex flex-col gap-3 desktop:grid desktop:grid-cols-5 desktop:gap-4">
                <li v-for="entry in universes" :key="entry.code">
                    <NuxtLink
                        :to="`/explore/multiverse/${entry.code}`"
                        class="flex items-center gap-3.5 rounded-card bg-surface p-3 transition-colors duration-150 hover:bg-surface-hover desktop:h-full desktop:flex-col desktop:items-stretch desktop:gap-3 desktop:p-0 desktop:pb-4"
                        :data-testid="`universe-${entry.code}`"
                    >
                        <span class="w-11 shrink-0 desktop:hidden"><UiPoster :src="posterOf(entry)" alt="" size="fill" /></span>
                        <span class="hidden h-62.5 overflow-hidden rounded-t-card desktop:block"><UiPoster :src="posterOf(entry)" alt="" size="fill" /></span>
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5 desktop:flex-none desktop:px-4">
                            <span class="text-base font-semibold text-fg desktop:text-[0.9375rem]" data-testid="universe-name">{{ $t(`multiverse.universe.${entry.code}.name`) }}</span>
                            <span class="text-meta text-fg-muted" data-testid="universe-meta">{{ metaOf(entry) }}</span>
                        </span>
                        <ChevronRight class="size-5 shrink-0 text-fg-muted rtl:-scale-x-100 desktop:hidden" aria-hidden="true" />
                    </NuxtLink>
                </li>
            </ul>
        </section>

        <section class="flex flex-col gap-3" :aria-labelledby="`${uid}-branches`" data-testid="branches">
            <h2 :id="`${uid}-branches`" class="type-display text-[1.5rem] leading-none text-fg desktop:text-[1.75rem]">
                {{ $t('multiverse.branches.heading', { n: summary.total }) }}
            </h2>
            <p class="text-sm text-fg-2 desktop:text-[0.9375rem]" data-testid="branches-intro">
                {{ $t('multiverse.branches.intro', { unlocked: summary.unlockedCount, total: summary.total }) }}
            </p>
            <ul class="flex flex-col gap-2 desktop:flex-row desktop:flex-wrap desktop:gap-3">
                <li
                    v-for="branch in summary.unlocked"
                    :key="branch.id"
                    class="flex items-start gap-3 rounded-card border border-accent bg-surface px-4 py-3 desktop:flex-1"
                    data-testid="branch-unlocked"
                >
                    <GitBranch class="mt-0.5 size-4.5 shrink-0 text-accent" aria-hidden="true" />
                    <span class="flex min-w-0 flex-col gap-0.5">
                        <span class="text-sm font-semibold text-fg">{{ branch.name }}</span>
                        <span class="text-meta text-fg-muted">{{ $t('multiverse.branches.from', { title: sourceTitleName(branch.sourceSlug) }) }}</span>
                    </span>
                </li>
                <li
                    v-for="branch in summary.lockedShown"
                    :key="branch.id"
                    class="flex items-center gap-3 rounded-card bg-surface px-4 py-3 desktop:flex-1"
                    data-testid="branch-locked"
                >
                    <Lock class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    <span class="text-sm text-fg-2">{{ lockedText(branch.phase) }}</span>
                </li>
                <li v-if="summary.lockedRest > 0" class="flex items-center gap-3 rounded-card bg-surface px-4 py-3 desktop:flex-1" data-testid="branches-rest">
                    <Lock class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    <span class="text-sm text-fg-2 desktop:hidden">{{ restText('Mobile') }}</span>
                    <span class="hidden text-sm text-fg-2 desktop:inline">{{ restText('Desktop') }}</span>
                </li>
            </ul>
        </section>

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="multiverse" spot="page_end" class="ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronLeft, ChevronRight, GitBranch, Lock } from 'lucide-vue-next'
import type { UniverseSummary } from '#shared/catalog'

const { t, locale } = useI18n()
const uid = useId()
const { universes, branchSummary: summary, sourceTitleName } = useUniverses()

useHead({ title: () => t('multiverse.title') })

function posterOf(entry: UniverseSummary): string | null {
    return entry.titles[0]?.poster_url ?? null
}

function metaOf(entry: UniverseSummary): string {
    return t('multiverse.universeMeta', {
        films: t('multiverse.films', { n: entry.count }, entry.count),
        years: t('multiverse.years', { from: entry.firstYear ?? '', to: entry.lastYear ?? '' }),
    })
}

/** Locked branches say which phase unlocks them, never the title. */
function lockedText(phase: number | null): string {
    return phase === null ? t('multiverse.branches.lockedOther') : t('multiverse.branches.lockedPhase', { phase })
}

function restText(variant: 'Mobile' | 'Desktop'): string {
    const { lockedRest, lockedRestPhases } = summary.value
    if (lockedRestPhases.length === 0) return t(variant === 'Mobile' ? 'multiverse.branches.restNoPhase' : 'multiverse.branches.restNoPhaseDesktop', { n: lockedRest })
    const phases = new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(lockedRestPhases.map(String))
    return t(`multiverse.branches.rest${variant}`, { n: lockedRest, phases })
}
</script>
