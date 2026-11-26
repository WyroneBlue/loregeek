<template>
    <!-- "Wat vooraf ging": sheet on mobile (JxjbL), dialog on desktop (RQSEb).
         Opens on the default level ("Voor mij", or "Alleen gemist" for the
         jump-in target), or on `startLevel` from the title-page row, and
         never switches level by itself. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('recap.title')"
        :description="description"
        dialog-size="xl"
        data-testid="recap-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-5">
            <UiSegmentedControl
                :model-value="level"
                :options="levelOptions"
                :label="$t('recap.levels')"
                data-testid="recap-levels"
                @update:model-value="level = $event as RecapLevel"
            />
            <p class="text-xs text-fg-muted">{{ $t('recap.hint') }}</p>

            <ol v-if="items.length > 0" class="flex flex-col gap-5" data-testid="recap-items" :data-level="level">
                <li v-for="item in items" :key="item.slug" class="flex gap-3.5 desktop:gap-4">
                    <span class="w-12 shrink-0 desktop:w-14">
                        <UiPoster :src="item.title?.poster_url" alt="" size="fill" />
                    </span>
                    <div class="flex min-w-0 flex-1 flex-col gap-1">
                        <h3 class="text-ui font-semibold text-fg desktop:text-base">{{ item.title?.title ?? item.slug }}</h3>
                        <p v-if="item.summary" class="text-sm text-fg-2 desktop:text-ui">{{ item.summary }}</p>
                        <p v-else class="text-sm text-fg-muted">{{ $t('recap.noRecap') }}</p>
                        <p v-if="!item.watched" class="text-meta font-medium text-fg-muted">{{ $t('recap.notWatched') }}</p>
                    </div>
                </li>
            </ol>

            <UiEmptyState
                v-else
                :icon="emptyIcon"
                :title="$t(`recap.emptyTitle.${level}`)"
                :body="$t(`recap.empty.${level}`, { title: titleName })"
                heading-tag="h3"
                data-testid="recap-empty"
            />
        </div>

        <template #note>
            <p v-if="note" class="text-meta text-fg-muted">{{ note }}</p>
        </template>
        <template #actions="{ close }">
            <UiButton variant="secondary" class="desktop:w-auto" block @click="close">{{ $t('recap.done') }}</UiButton>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { BookOpenCheck, History } from 'lucide-vue-next'
import { recapNoteKey, type RecapLevel } from '#shared/catalog'

const props = defineProps<{
    open: boolean
    slug: string
    /** Level to open on (the title-page row passes the level it describes); default level otherwise. */
    startLevel?: RecapLevel | null
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const { t } = useI18n()
const catalog = useCatalogStore()
const slugRef = computed(() => props.slug)
const { levels, defaultLevel, minutesFor } = useRecap(slugRef)
const { record } = useRecapReads()

const level = ref<RecapLevel>(props.startLevel ?? defaultLevel.value)

// Every time the sheet opens it starts on the requested or default level; after that only the user changes it.
watch(() => props.open, (isOpen) => {
    if (isOpen) level.value = props.startLevel ?? defaultLevel.value
}, { immediate: true })

const titleName = computed(() => catalog.title(props.slug)?.title ?? props.slug)
const items = computed(() => levels.value[level.value])

const description = computed(() => {
    const shown = items.value.filter(item => item.summary)
    return shown.length > 0
        ? t('recap.sub', { title: titleName.value, min: minutesFor(shown) })
        : t('recap.subEmpty', { title: titleName.value })
})

const levelOptions = computed(() => [
    { value: 'for_me', label: t('recap.level.for_me') },
    { value: 'detailed', label: t('recap.level.detailed') },
    { value: 'missed', label: t('recap.level.missed', { n: levels.value.missed.length }) },
])

/** Only "Voor mij" is built from watched titles; the other levels can hold unwatched ones. */
const note = computed(() => {
    const key = recapNoteKey(level.value, items.value.length)
    return key ? t(`recap.${key}`) : ''
})

const emptyIcon = computed(() => (level.value === 'missed' ? BookOpenCheck : History))

// Signed-in users: the recaps on screen count as read (lore_master badge).
watch([() => props.open, items], ([isOpen]) => {
    if (isOpen) void record(items.value.filter(item => item.summary).map(item => item.slug))
}, { immediate: true })
</script>
