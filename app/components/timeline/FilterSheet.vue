<template>
    <!-- Mobile and tablet filter sheet (Ya8LK). Changes are a draft until
         "Toon N titels"; closing without applying keeps the old filters. -->
    <UiSheet :open="open" :aria-label="$t('timeline.filter.title')" @update:open="$emit('update:open', $event)">
        <div class="flex flex-col gap-6" data-testid="filter-sheet">
            <div class="-mt-2 flex flex-col gap-6">
                <div class="flex items-center justify-between gap-3">
                    <h2 class="type-display text-[1.625rem] leading-none text-fg">{{ $t('timeline.filter.title') }}</h2>
                    <UiButton variant="ghost" size="sm" class="px-1" @click="clearDraft">{{ $t('timeline.filter.clear') }}</UiButton>
                </div>
                <p class="text-meta text-fg-muted">{{ $t('timeline.filter.convention') }}</p>
            </div>
            <TimelineFilterFields
                v-model:filters="draft"
                v-model:mode="draftMode"
                :type-counts="typeCounts"
                :mode-counts="modeCounts"
                :sagas="sagas"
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
const typeCounts = computed(() => countByType(modeTitles.value))
const sagas = computed(() => sagasIn(modeTitles.value))
const modeCounts = computed(() =>
    Object.fromEntries(EXPERIENCE_MODES.map(mode => [mode, catalog.forMode(mode).length])) as Record<ExperienceMode, number>,
)

// A mode switch can leave filter values the new mode cannot match.
watch(draftMode, () => {
    draft.value = pruneFilters(draft.value, modeTitles.value)
})

const resultCount = computed(() => applyFilters(modeTitles.value, draft.value, progress.watchStatusOf).length)

function clearDraft() {
    draft.value = emptyFilters()
}

function apply() {
    emit('apply', { mode: draftMode.value, filters: draft.value })
    emit('update:open', false)
}
</script>
