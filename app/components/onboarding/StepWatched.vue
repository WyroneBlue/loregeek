<template>
    <!-- Step 3: BEwTq / p1EenD. Only released titles from the mode picked in step 2, per phase. -->
    <div class="flex flex-col gap-5 desktop:gap-6" data-testid="onboarding-step-3">
        <OnboardingStepHeading :title="$t('onboarding.watched.title')">
            <template #body>
                <span class="desktop:hidden">{{ $t('onboarding.watched.bodyTouch') }}</span>
                <span class="hidden desktop:inline">{{ $t('onboarding.watched.bodyPointer') }}</span>
            </template>
        </OnboardingStepHeading>

        <div class="flex flex-col gap-1 desktop:flex-row desktop:items-center desktop:justify-between desktop:gap-4">
            <div class="-mx-4 overflow-x-auto px-3 desktop:mx-0 desktop:px-0" role="group" :aria-label="$t('onboarding.watched.phases')">
                <div class="flex w-max gap-0.5 desktop:gap-1">
                    <UiChip
                        v-for="group in groups"
                        :key="group.phase"
                        :selected="group.phase === currentPhase"
                        :data-testid="`phase-${group.key}`"
                        @update:selected="currentPhase = group.phase"
                    >
                        {{ $t(phaseLabelKey(group.phase)) }}
                    </UiChip>
                </div>
            </div>
            <div class="flex items-center justify-between gap-3 desktop:justify-end">
                <span class="text-sm text-fg-muted desktop:hidden" data-testid="phase-count">{{ $t('onboarding.watched.count', { picked: pickedInPhase, total: current.length }) }}</span>
                <button
                    type="button"
                    class="inline-flex min-h-11 items-center rounded-control-inner px-1 text-sm font-semibold text-accent hover:text-accent-hover"
                    data-testid="select-all"
                    @click="toggleAll"
                >
                    {{ allPicked ? $t('onboarding.watched.clearAll', { phase: phaseName }) : $t('onboarding.watched.selectAll', { phase: phaseName }) }}
                </button>
            </div>
        </div>

        <ul class="grid grid-cols-3 gap-3 desktop:grid-cols-6 desktop:gap-4" :aria-label="$t('onboarding.watched.titles', { phase: phaseName })" data-testid="pick-grid">
            <li v-for="card in cards" :key="card.lead.slug">
                <!-- Only the seasons of this phase. With more than one, the poster ticks all of them and the chips one each. -->
                <button
                    type="button"
                    :aria-pressed="cardState(card)"
                    class="group flex w-full flex-col gap-2 text-start desktop:gap-2.5"
                    :data-testid="`pick-${card.lead.slug}`"
                    @click="toggleCard(card)"
                >
                    <span
                        :class="[
                            'relative block w-full overflow-hidden rounded-poster border-2 transition-colors duration-150',
                            cardState(card) === false ? 'border-transparent group-hover:border-border-strong' : 'border-accent',
                        ]"
                    >
                        <UiPoster :src="card.lead.poster_url" alt="" size="fill" />
                        <span
                            v-if="cardState(card) !== false"
                            class="absolute start-1.5 top-1.5 inline-flex size-6.5 items-center justify-center rounded-full bg-accent text-on-accent desktop:start-2 desktop:top-2 desktop:size-7"
                            aria-hidden="true"
                        >
                            <component :is="cardState(card) === 'mixed' ? Minus : Check" class="size-4 desktop:size-4.5" />
                        </span>
                    </span>
                    <span :class="['line-clamp-2 text-meta desktop:text-sm', cardState(card) === false ? 'font-medium text-fg-2' : 'font-semibold text-fg']">{{ card.show.title }}</span>
                    <span
                        v-if="card.seasons.length === 1"
                        class="-mt-1 text-meta text-fg-muted"
                        :data-testid="`season-label-${card.lead.slug}`"
                    >{{ $t('onboarding.watched.season', { n: card.lead.season_number }) }}</span>
                </button>
                <div
                    v-if="card.seasons.length > 1"
                    class="mt-1 flex flex-wrap gap-1"
                    role="group"
                    :aria-label="$t('onboarding.watched.seasons', { title: card.show.title })"
                    :data-testid="`seasons-${card.lead.slug}`"
                >
                    <button
                        v-for="season in card.seasons"
                        :key="season.slug"
                        type="button"
                        :aria-pressed="isPicked(season.slug)"
                        :aria-label="$t('onboarding.watched.season', { n: season.season_number })"
                        class="group inline-flex min-h-11 min-w-11 items-center justify-center"
                        :data-testid="`season-${season.slug}`"
                        @click="$emit('toggle', season.slug)"
                    >
                        <span
                            :class="[
                                'inline-flex h-8 w-full items-center justify-center rounded-full border px-2 text-meta font-semibold transition-colors duration-150',
                                isPicked(season.slug)
                                    ? 'border-accent bg-accent text-on-accent'
                                    : 'border-border-strong bg-surface-2 text-fg-2 group-hover:bg-surface-hover',
                            ]"
                        >{{ $t('onboarding.watched.seasonShort', { n: season.season_number }) }}</span>
                    </button>
                </div>
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { Check, Minus } from 'lucide-vue-next'
import { groupByPhase, groupTitleCards, sortTitles, type ExperienceMode, type TitleCard } from '#shared/catalog'
import type { McuTitle, PhaseLabel } from '#shared/schemas'
import { phaseKey, phaseLabelKey } from '~/utils/timelineLabels'

const props = defineProps<{
    mode: ExperienceMode
    picked: ReadonlySet<string>
}>()

const emit = defineEmits<{ toggle: [slug: string], setMany: [slugs: string[], picked: boolean] }>()

const { t } = useI18n()
const catalog = useCatalogStore()

const released = computed(() => sortTitles(catalog.forMode(props.mode), 'release').filter(title => title.release_status === 'released'))
const groups = computed(() => {
    return [...groupByPhase(released.value)].map(([phase, titles]) => ({ phase, key: phaseKey(phase), titles }))
})

const currentPhase = ref<PhaseLabel | null>(null)
watch(groups, (list) => {
    if (!list.some(group => group.phase === currentPhase.value)) currentPhase.value = list[0]?.phase ?? null
}, { immediate: true })

const current = computed(() => groups.value.find(group => group.phase === currentPhase.value)?.titles ?? [])
/** Cards hold only the seasons of this phase; the full list supplies the show name. */
const cards = computed(() => groupTitleCards(current.value, released.value))
const phaseName = computed(() => (currentPhase.value ? t(phaseLabelKey(currentPhase.value)) : ''))

function isPicked(slug: string): boolean {
    return props.picked.has(slug)
}

function cardSlugs(card: TitleCard<McuTitle>): string[] {
    return card.seasons.length ? card.seasons.map(season => season.slug) : [card.lead.slug]
}

function cardState(card: TitleCard<McuTitle>): boolean | 'mixed' {
    const slugs = cardSlugs(card)
    const count = slugs.filter(isPicked).length
    if (count === 0) return false
    return count === slugs.length ? true : 'mixed'
}

function toggleCard(card: TitleCard<McuTitle>) {
    if (card.seasons.length) emit('setMany', cardSlugs(card), cardState(card) !== true)
    else emit('toggle', card.lead.slug)
}

const pickedInPhase = computed(() => current.value.filter(title => isPicked(title.slug)).length)
const allPicked = computed(() => current.value.length > 0 && pickedInPhase.value === current.value.length)

function toggleAll() {
    emit('setMany', current.value.map(title => title.slug), !allPicked.value)
}
</script>
