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
            <li v-for="title in current" :key="title.slug">
                <button
                    type="button"
                    :aria-pressed="isPicked(title.slug)"
                    class="group flex w-full flex-col gap-2 text-start desktop:gap-2.5"
                    :data-testid="`pick-${title.slug}`"
                    @click="$emit('toggle', title.slug)"
                >
                    <span
                        :class="[
                            'relative block w-full overflow-hidden rounded-poster border-2 transition-colors duration-150',
                            isPicked(title.slug) ? 'border-accent' : 'border-transparent group-hover:border-border-strong',
                        ]"
                    >
                        <UiPoster :src="title.poster_url" alt="" size="fill" />
                        <span
                            v-if="isPicked(title.slug)"
                            class="absolute start-1.5 top-1.5 inline-flex size-6.5 items-center justify-center rounded-full bg-accent text-on-accent desktop:start-2 desktop:top-2 desktop:size-7"
                            aria-hidden="true"
                        >
                            <Check class="size-4 desktop:size-4.5" />
                        </span>
                    </span>
                    <span :class="['line-clamp-2 text-meta desktop:text-sm', isPicked(title.slug) ? 'font-semibold text-fg' : 'font-medium text-fg-2']">{{ title.title }}</span>
                </button>
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import { groupByPhase, sortTitles, type ExperienceMode } from '#shared/catalog'
import type { PhaseLabel } from '#shared/schemas'
import { phaseKey, phaseLabelKey } from '~/utils/timelineLabels'

const props = defineProps<{
    mode: ExperienceMode
    picked: ReadonlySet<string>
}>()

const emit = defineEmits<{ toggle: [slug: string], setMany: [slugs: string[], picked: boolean] }>()

const { t } = useI18n()
const catalog = useCatalogStore()

const groups = computed(() => {
    const released = sortTitles(catalog.forMode(props.mode), 'release').filter(title => title.release_status === 'released')
    return [...groupByPhase(released)].map(([phase, titles]) => ({ phase, key: phaseKey(phase), titles }))
})

const currentPhase = ref<PhaseLabel | null>(null)
watch(groups, (list) => {
    if (!list.some(group => group.phase === currentPhase.value)) currentPhase.value = list[0]?.phase ?? null
}, { immediate: true })

const current = computed(() => groups.value.find(group => group.phase === currentPhase.value)?.titles ?? [])
const phaseName = computed(() => (currentPhase.value ? t(phaseLabelKey(currentPhase.value)) : ''))

function isPicked(slug: string): boolean {
    return props.picked.has(slug)
}

const pickedInPhase = computed(() => current.value.filter(title => isPicked(title.slug)).length)
const allPicked = computed(() => current.value.length > 0 && pickedInPhase.value === current.value.length)

function toggleAll() {
    emit('setMany', current.value.map(title => title.slug), !allPicked.value)
}
</script>
