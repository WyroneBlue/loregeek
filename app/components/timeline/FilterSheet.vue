<template>
    <!-- Mobile and tablet filter sheet (Ya8LK). Changes are a draft until
         "Toon N titels"; closing without applying keeps the old filters. -->
    <UiSheet :open="open" @update:open="$emit('update:open', $event)">
        <template #header="{ titleId }">
            <div class="flex items-center justify-between gap-3">
                <h2 :id="titleId" class="type-display text-[1.625rem] leading-tight text-fg">{{ $t('timeline.filter.title') }}</h2>
                <UiButton variant="ghost" size="sm" class="px-1" @click="clearDraft">{{ $t('timeline.filter.clear') }}</UiButton>
            </div>
            <p class="mt-1 text-sm text-fg-muted">{{ $t('timeline.filter.convention') }}</p>
        </template>
        <div class="flex flex-col gap-6" data-testid="filter-sheet">
            <TimelineFilterFields
                v-model:filters="draft"
                v-model:mode="draftMode"
                :type-counts="typeCounts"
                :mode-counts="modeCounts"
                :sagas="sagas"
                :character-options="people.characterOptions.value"
                :team-options="people.teamOptions.value"
                variant="sheet"
            />
        </div>
        <template #footer>
            <UiButton block data-testid="filter-apply" @click="apply">
                {{ resultCount > 0 ? $t('timeline.filter.apply', { n: resultCount }, resultCount) : $t('timeline.filter.applyNone') }}
            </UiButton>
        </template>
    </UiSheet>
</template>

<script setup lang="ts">
import {
    applyFilters,
    countByType,
    emptyFilters,
    EXPERIENCE_MODES,
    pruneFilters,
    sagasIn,
    type ExperienceMode,
    type TimelineFilters,
} from '#shared/catalog'

const props = defineProps<{
    open: boolean
    filters: TimelineFilters
    mode: ExperienceMode
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
    'apply': [value: { mode: ExperienceMode, filters: TimelineFilters }]
}>()

const catalog = useCatalogStore()
const progress = useProgressStore()

const draft = ref<TimelineFilters>(emptyFilters())
const draftMode = ref<ExperienceMode>(props.mode)

watch(() => props.open, (open) => {
    if (!open) return
    draft.value = structuredClone(toRaw(props.filters))
    draftMode.value = props.mode
}, { immediate: true })

const modeTitles = computed(() => catalog.forMode(draftMode.value))
const people = useTimelinePeople(draftMode)
const typeCounts = computed(() => countByType(modeTitles.value))
const sagas = computed(() => sagasIn(modeTitles.value))
const modeCounts = computed(() =>
    Object.fromEntries(EXPERIENCE_MODES.map(mode => [mode, catalog.forMode(mode).length])) as Record<ExperienceMode, number>,
)

// A mode switch can leave filter values the new mode cannot match.
watch(draftMode, () => {
    draft.value = pruneFilters(draft.value, modeTitles.value, people.optionKeys.value)
})

const resultCount = computed(() => applyFilters(modeTitles.value, draft.value, progress.watchStatusOf, people.allowed.value).length)

function clearDraft() {
    draft.value = emptyFilters()
}

function apply() {
    emit('apply', { mode: draftMode.value, filters: draft.value })
    emit('update:open', false)
}
</script>
