<template>
    <!-- Filter groups shared by the sheet (Ya8LK) and the desktop rail (UrceJ):
         mode, type, status, saga. -->
    <div :class="['flex flex-col', variant === 'sheet' ? 'gap-6' : 'gap-8']">
        <div :class="groupClass" role="group" :aria-labelledby="`${uid}-mode`">
            <p :id="`${uid}-mode`" :class="headingClass">{{ $t('timeline.mode.label') }}</p>
            <UiSegmentedControl
                :model-value="mode"
                :options="modeOptions"
                :label="$t('timeline.mode.label')"
                data-testid="mode-control"
                @update:model-value="$emit('update:mode', $event as ExperienceMode)"
            />
            <p v-if="variant === 'sheet'" class="text-meta text-fg-muted">
                {{ $t('timeline.mode.hint', { simple: modeCounts.simple, inDepth: modeCounts.in_depth, extreme: modeCounts.extreme }) }}
            </p>
        </div>

        <div :class="groupClass" role="group" :aria-labelledby="`${uid}-type`">
            <p :id="`${uid}-type`" :class="headingClass">{{ $t('timeline.filter.type') }}</p>
            <div :class="chipRowClass">
                <UiChip
                    v-for="type in availableTypes"
                    :key="type"
                    :selected="filters.types.includes(type)"
                    @update:selected="toggle('types', type)"
                >
                    {{ $t('timeline.filter.withCount', { label: $t(typesLabelKey(type)), n: typeCounts[type] }) }}
                </UiChip>
            </div>
        </div>

        <div :class="groupClass" role="group" :aria-labelledby="`${uid}-status`">
            <p :id="`${uid}-status`" :class="headingClass">{{ $t('timeline.filter.status') }}</p>
            <div :class="chipRowClass">
                <UiChip
                    v-for="status in STATUS_FILTERS"
                    :key="status"
                    :selected="filters.statuses.includes(status)"
                    @update:selected="toggle('statuses', status)"
                >
                    {{ $t(`timeline.statusFilter.${status}`) }}
                </UiChip>
            </div>
        </div>

        <div v-if="sagas.length > 1" :class="groupClass" role="group" :aria-labelledby="`${uid}-saga`">
            <p :id="`${uid}-saga`" :class="headingClass">{{ $t('timeline.filter.saga') }}</p>
            <div :class="chipRowClass">
                <UiChip
                    v-for="saga in sagas"
                    :key="saga"
                    :selected="filters.sagas.includes(saga)"
                    @update:selected="toggle('sagas', saga)"
                >
                    {{ $t(sagaLabelKey(saga)) }}
                </UiChip>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { EXPERIENCE_MODES, STATUS_FILTERS, type ExperienceMode, type TimelineFilters } from '#shared/catalog'
import { TITLE_TYPES, type Saga, type TitleType } from '#shared/schemas'

const props = withDefaults(defineProps<{
    filters: TimelineFilters
    mode: ExperienceMode
    typeCounts: Record<TitleType, number>
    modeCounts: Record<ExperienceMode, number>
    /** Sagas present in the current mode. */
    sagas: Saga[]
    variant?: 'sheet' | 'rail'
}>(), { variant: 'sheet' })

const emit = defineEmits<{
    'update:filters': [value: TimelineFilters]
    'update:mode': [value: ExperienceMode]
}>()

const { t } = useI18n()

const groupClass = computed(() => (props.variant === 'sheet' ? 'flex flex-col gap-2.5' : 'flex flex-col gap-3'))
const headingClass = computed(() => (props.variant === 'sheet' ? 'text-ui font-semibold text-fg' : 'text-sm font-semibold text-fg-2'))
const uid = `filter-${useId()}`
// The rail is 300px wide: a slightly tighter gap keeps the three type chips on one row (UrceJ).
const chipRowClass = computed(() => ['-my-1 flex flex-wrap', props.variant === 'sheet' ? 'gap-x-2' : 'gap-x-1.5'])

const modeOptions = computed(() => EXPERIENCE_MODES.map(value => ({ value, label: t(`timeline.mode.${value}`) })))
const availableTypes = computed(() => TITLE_TYPES.filter(type => props.typeCounts[type] > 0))

type ListKey = 'types' | 'statuses' | 'sagas'

function toggle<K extends ListKey>(key: K, value: TimelineFilters[K][number]): void {
    const list = props.filters[key] as string[]
    const next = list.includes(value) ? list.filter(item => item !== value) : [...list, value]
    emit('update:filters', { ...props.filters, [key]: next })
}
</script>
