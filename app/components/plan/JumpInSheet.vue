<template>
    <!-- "Instappen bij <titel>" (xUfE6) and the "Direct instappen" confirmation
         (V93qA) in one sheet (dialog on desktop). The plan is the one primary
         action; jumping in is a text link and, after that, a ghost button. -->
    <UiResponsiveSheet
        :open="open"
        :title="step === 'choose' ? $t('jumpIn.sheet.title') : $t('jumpIn.confirm.title')"
        :description="step === 'choose' ? meta : undefined"
        dialog-size="lg"
        data-testid="jump-in-sheet"
        :data-step="step"
        @update:open="emit('update:open', $event)"
    >
        <template v-if="step === 'choose' && title" #leading>
            <span class="w-14 shrink-0">
                <UiPoster :src="title.poster_url" alt="" size="fill" />
            </span>
        </template>

        <div v-if="title && step === 'choose'" class="flex flex-col gap-3.5">
            <p class="text-ui text-fg-2">{{ $t('jumpIn.sheet.body', { title: title.title, n: remaining }, remaining) }}</p>
            <UiButton block data-testid="jump-in-plan" @click="goToPlan">
                {{ $t('plan.make', { n: remaining + 1 }, remaining + 1) }}
            </UiButton>
            <button
                type="button"
                class="inline-flex min-h-11 items-center gap-1.5 self-start rounded-control-inner text-start"
                data-testid="jump-in-direct"
                @click="step = 'confirm'"
            >
                <span class="text-sm font-semibold text-fg-2 underline-offset-4 hover:underline">{{ $t('jumpIn.sheet.direct') }}</span>
                <span class="text-meta text-fg-muted">{{ $t('jumpIn.sheet.notRecommended') }}</span>
            </button>
        </div>

        <div v-else-if="title" class="flex flex-col gap-3.5">
            <p class="text-ui text-fg-2">{{ $t('jumpIn.confirm.body', { title: title.title, n: remaining }, remaining) }}</p>
            <section class="rounded-card bg-surface p-3.5" :aria-label="$t('jumpIn.confirm.what')">
                <ul class="flex flex-col gap-2">
                    <li v-for="line in consequences" :key="line" class="flex gap-2.5 text-sm text-fg">
                        <CornerDownRight class="mt-0.5 size-4 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                        <span>{{ line }}</span>
                    </li>
                </ul>
            </section>
            <UiButton block data-testid="jump-in-confirm-plan" @click="goToPlan">{{ $t('jumpIn.confirm.plan') }}</UiButton>
            <UiButton variant="ghost" block data-testid="jump-in-confirm" @click="confirm">{{ $t('jumpIn.confirm.jump') }}</UiButton>
        </div>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { CornerDownRight } from 'lucide-vue-next'
import { buildPrerequisiteIndex, planChain } from '#shared/catalog'
import { contextSummaries } from '~/data/catalog'

const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)

const props = withDefaults(defineProps<{
    open: boolean
    slug: string
    /** 'confirm' opens straight on the confirmation (from the plan page). */
    start?: 'choose' | 'confirm'
}>(), { start: 'choose' })

const emit = defineEmits<{
    'update:open': [value: boolean]
    /** After a confirmed jump; the caller opens "Wat vooraf ging" on the title (the plan page goes there first). */
    'jumped': [slug: string]
}>()

const { t } = useI18n()
const route = useRoute()
const catalog = useCatalogStore()
const settings = useSettingsStore()
const progress = useProgressStore()
const profile = useProfileStore()
const deferredToast = useDeferredToast()
const ai = useAiRecapsAvailable()

const step = ref<'choose' | 'confirm'>(props.start)
watch(() => props.open, (isOpen) => {
    if (!isOpen) return
    step.value = props.start
    void ai.check()
})

const title = computed(() => catalog.title(props.slug))

const watched = computed(() => {
    const set = new Set<string>()
    for (const [key, status] of progress.statusMap) if (status === 'watched') set.add(key)
    return set
})

/** "Alles wat nodig is" minus watched (the body's "7 titels"); the plan adds the goal ("· 8 titels"). */
const remaining = computed(() => planChain(props.slug, prerequisiteIndex, 'all', { watched: watched.value }).length)

const meta = computed(() => {
    const entry = title.value
    if (!entry) return ''
    return entry.phase ? t('jumpIn.sheet.meta', { title: entry.title, phase: t(phaseLabelKey(entry.phase)) }) : entry.title
})

const consequences = computed(() => {
    const name = title.value?.title ?? ''
    return [
        t('jumpIn.confirm.here', { title: name }),
        t('jumpIn.confirm.open', { n: remaining.value }, remaining.value),
        // After the jump the recap opens: the story when AI is on, the per-title list otherwise.
        t(ai.available.value === true ? 'jumpIn.confirm.recapStory' : 'jumpIn.confirm.recapList'),
    ]
})

function goToPlan() {
    emit('update:open', false)
    if (route.path === '/plan/new') return
    void navigateTo({ path: '/plan/new', query: { target: props.slug } })
}

async function confirm() {
    const entry = title.value
    if (!entry) return
    const undo = await jumpInAt({ settings, profile, progress }, entry.slug)
    // Both callers open "Wat vooraf ging" right after the jump (a modal sheet), so the "Undo" toast
    // waits until that sheet closes; behind it, it could not be clicked (title page flushes it).
    deferredToast.defer({
        message: t('jumpIn.done', { title: entry.title }),
        onUndo: () => {
            void undo()
        },
    })
    emit('update:open', false)
    emit('jumped', entry.slug)
}
</script>
