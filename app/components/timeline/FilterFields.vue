<template>
    <!-- Filter groups shared by the sheet (Ya8LK) and the desktop rail (UrceJ):
         mode, type, status, saga, character and team (ie1Ly / ZBokE). -->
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

        <!-- Character and team: too many names for chips, so a searchable field
             that adds a name, and the chosen names as removable chips. -->
        <div v-for="group in peopleGroups" :key="group.kind" :class="groupClass" role="group" :aria-labelledby="`${uid}-${group.kind}`" :data-testid="`filter-${group.kind}`">
            <p :id="`${uid}-${group.kind}`" :class="headingClass">{{ group.heading }}</p>
            <UiCombobox
                :model-value="null"
                :options="group.options"
                searchable
                :aria-label="group.placeholder"
                :placeholder="group.placeholder"
                :empty-text="$t('timeline.filter.noMatch')"
                :test-id="`filter-${group.kind}-picker`"
                @update:model-value="add(group.kind, $event)"
            />
            <ul v-if="group.selected.length > 0" :class="chipRowClass" :aria-label="group.heading">
                <li v-for="chosen in group.selected" :key="chosen.key">
                    <button
                        type="button"
                        class="group inline-flex min-h-11 items-center"
                        :aria-label="$t('timeline.filter.remove', { label: chosen.label })"
                        :data-testid="`filter-${group.kind}-chip`"
                        @click="remove(group.kind, chosen.key)"
                    >
                        <span class="inline-flex h-9 items-center gap-1.5 rounded-full border border-accent bg-accent-soft ps-3.5 pe-2.5 text-meta font-medium text-accent">
                            {{ chosen.label }}
                            <X class="size-3.5" aria-hidden="true" />
                        </span>
                    </button>
                </li>
            </ul>
        </div>
        <p v-if="settings.spoilerFilter" class="flex gap-2 text-meta text-fg-muted" data-testid="filter-people-strict">
            <EyeOff class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {{ $t('timeline.filter.peopleStrict') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { EyeOff, X } from 'lucide-vue-next'
import { EXPERIENCE_MODES, STATUS_FILTERS, type ExperienceMode, type PeopleKind, type PeopleOption, type TimelineFilters } from '#shared/catalog'
import { TITLE_TYPES, type Saga, type TitleType } from '#shared/schemas'

const props = withDefaults(defineProps<{
    filters: TimelineFilters
    mode: ExperienceMode
    typeCounts: Record<TitleType, number>
    modeCounts: Record<ExperienceMode, number>
    /** Sagas present in the current mode. */
    sagas: Saga[]
    /** Names the viewer may pick (spoiler-gated, see useTimelinePeople). */
    characterOptions?: PeopleOption[]
    teamOptions?: PeopleOption[]
    variant?: 'sheet' | 'rail'
}>(), { variant: 'sheet', characterOptions: () => [], teamOptions: () => [] })

const emit = defineEmits<{
    'update:filters': [value: TimelineFilters]
    'update:mode': [value: ExperienceMode]
}>()

const { t } = useI18n()
const settings = useSettingsStore()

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

const peopleGroups = computed(() => (['characters', 'teams'] as const).map((kind) => {
    const all = kind === 'characters' ? props.characterOptions : props.teamOptions
    const chosen = new Set(props.filters[kind])
    return {
        kind,
        heading: t(`timeline.filter.${kind}`),
        placeholder: t(`timeline.filter.add.${kind}`),
        options: all.filter(option => !chosen.has(option.key)).map(option => ({ value: option.key, label: option.label })),
        selected: props.filters[kind].map(key => ({ key, label: all.find(option => option.key === key)?.label ?? key })),
    }
}))

function add(kind: PeopleKind, key: string | null): void {
    if (!key || props.filters[kind].includes(key)) return
    emit('update:filters', { ...props.filters, [kind]: [...props.filters[kind], key] })
}

function remove(kind: PeopleKind, key: string): void {
    emit('update:filters', { ...props.filters, [kind]: props.filters[kind].filter(value => value !== key) })
}
</script>
