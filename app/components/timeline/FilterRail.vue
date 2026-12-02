<template>
    <!-- Desktop rail (UrceJ): title, progress, order, filters (applied at once)
         and the phase jump list. Sticky below the top bar. -->
    <aside class="sticky top-[calc(var(--lg-nav-height)+2.5rem)] flex max-h-[calc(100dvh-var(--lg-nav-height)-3.5rem)] flex-col gap-8 overflow-y-auto pb-6" data-testid="filter-rail">
        <div class="relative flex flex-col gap-8">
            <h1 class="type-display text-[2.375rem] leading-none text-fg">{{ $t('timeline.title') }}</h1>
            <!-- Hunt slot in the free end of the title row (out of the flow). -->
            <EasterEggsCollectibleSlot area="timeline_list" spot="progress_header" class="absolute end-0 top-0" />
            <TimelineProgress :watched="watched" :total="total" :hours="hours" :loading="loading" variant="bar" />
        </div>

        <!-- List | 3D toggle (phase 10). -->
        <slot name="view" />

        <div class="flex flex-col gap-3" role="group" :aria-labelledby="orderId">
            <p :id="orderId" class="text-sm font-semibold text-fg-2">{{ $t('timeline.order.label') }}</p>
            <UiSegmentedControl
                :model-value="order"
                :options="orderOptions"
                :label="$t('timeline.order.label')"
                @update:model-value="$emit('update:order', $event as SortOrder)"
            />
        </div>

        <TimelineFilterFields
            :filters="filters"
            :mode="mode"
            :type-counts="typeCounts"
            :mode-counts="modeCounts"
            :sagas="sagas"
            :character-options="people.characterOptions.value"
            :team-options="people.teamOptions.value"
            variant="rail"
            @update:filters="$emit('update:filters', $event)"
            @update:mode="$emit('update:mode', $event)"
        />

        <TimelinePhaseJumpList
            v-if="jumpGroups.length > 0"
            :groups="jumpGroups"
            :current-key="currentKey"
            @jump="$emit('jump', $event)"
        />
    </aside>
</template>

<script setup lang="ts">
import type { ExperienceMode, SortOrder, TimelineFilters } from '#shared/catalog'
import type { Saga, TitleType } from '#shared/schemas'

const props = defineProps<{
    watched: number
    total: number
    hours: number
    loading: boolean
    order: SortOrder
    mode: ExperienceMode
    filters: TimelineFilters
    typeCounts: Record<TitleType, number>
    modeCounts: Record<ExperienceMode, number>
    sagas: Saga[]
    jumpGroups: Array<{ key: string, label: string, watched: number, total: number }>
    currentKey?: string | null
}>()

defineEmits<{
    'update:order': [value: SortOrder]
    'update:mode': [value: ExperienceMode]
    'update:filters': [value: TimelineFilters]
    'jump': [key: string]
}>()

const people = useTimelinePeople(() => props.mode)

const { t } = useI18n()
const orderId = `order-${useId()}`
const orderOptions = computed(() => [
    { value: 'release', label: t('timeline.order.release') },
    { value: 'story', label: t('timeline.order.story') },
])
</script>
