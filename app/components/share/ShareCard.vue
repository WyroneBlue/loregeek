<template>
    <!-- Share sheet (U7KkSB / wWQXb): previews the rendered card, lets the user
         pick story or square and shares it (Web Share with files, else a
         download). One primary action. Only watched titles are ever drawn. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('share.title')"
        dialog-size="lg"
        data-testid="share-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-4">
            <UiSegmentedControl
                v-model="format"
                :options="formatOptions"
                :label="$t('share.format.label')"
            />

            <div
                class="mx-auto flex w-full items-center justify-center"
                :class="format === 'story' ? 'max-w-48' : 'max-w-64'"
                data-testid="share-preview"
            >
                <img
                    v-if="previewUrl"
                    :src="previewUrl"
                    :alt="$t('share.previewAlt')"
                    class="w-full rounded-card border border-border"
                    :data-format="format"
                    data-testid="share-preview-image"
                >
                <UiSkeleton v-else-if="!failed" :class="['w-full rounded-card', format === 'story' ? 'aspect-9/16' : 'aspect-square']" />
                <p v-else class="text-sm text-fg-muted" role="alert">{{ $t('share.failed') }}</p>
            </div>

            <p class="text-meta text-fg-muted">{{ $t('share.note') }}</p>
        </div>

        <template #actions="{ close }">
            <div class="flex flex-col gap-2 desktop:flex-row desktop:justify-end">
                <UiButton
                    block
                    class="desktop:w-auto"
                    :icon="canShareFiles ? Share2 : Download"
                    :loading="busy"
                    :disabled="!blob"
                    data-testid="share-action"
                    @click="onShare(close)"
                >
                    {{ canShareFiles ? $t('share.share') : $t('share.download') }}
                </UiButton>
            </div>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { Download, Share2 } from 'lucide-vue-next'
import type { ShareFormat } from '#shared/share'
import type { ShareMilestone } from '~/composables/useShareMilestones'

const props = defineProps<{
    open: boolean
    milestone: ShareMilestone
}>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { t } = useI18n()
const toast = useToast()
const shareCard = useShareCard()
const milestones = useShareMilestones()

const format = ref<ShareFormat>('story')
const blob = shallowRef<Blob | null>(null)
const previewUrl = ref<string | null>(null)
const failed = ref(false)
const busy = ref(false)
const canShareFiles = ref(false)

const formatOptions = computed(() => [
    { value: 'story', label: t('share.format.story') },
    { value: 'square', label: t('share.format.square') },
])

function clearPreview() {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
    blob.value = null
}

let renderToken = 0
async function renderPreview() {
    const token = ++renderToken
    clearPreview()
    failed.value = false
    try {
        const rendered = await shareCard.render(milestones.content(props.milestone), format.value)
        if (token !== renderToken) return
        blob.value = rendered
        previewUrl.value = URL.createObjectURL(rendered)
    }
    catch {
        if (token === renderToken) failed.value = true
    }
}

async function onShare(close: () => void) {
    if (!blob.value) return
    busy.value = true
    try {
        const outcome = await shareCard.share(milestones.content(props.milestone), format.value, blob.value)
        if (outcome === 'downloaded') toast.show({ message: t('share.downloaded'), tone: 'success' })
        if (outcome !== 'cancelled') close()
    }
    catch {
        toast.show({ message: t('share.failed'), tone: 'danger' })
    }
    finally {
        busy.value = false
    }
}

watch([() => props.open, format], ([isOpen]) => {
    if (isOpen) void renderPreview()
    else {
        renderToken++
        clearPreview()
    }
}, { immediate: true })

onMounted(() => {
    canShareFiles.value = typeof navigator.canShare === 'function'
        && navigator.canShare({ files: [new File([''], 'probe.png', { type: 'image/png' })] })
})

onBeforeUnmount(clearPreview)
</script>
