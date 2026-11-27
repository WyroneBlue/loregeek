<template>
    <Teleport to="body">
        <dialog
            ref="dialogEl"
            v-bind="$attrs"
            :aria-labelledby="titleId"
            :aria-describedby="description ? descriptionId : undefined"
            :class="['lg-dialog m-auto w-[calc(100%-2rem)] overflow-visible bg-transparent p-0 text-fg', SIZE[size]]"
            data-dialog
            @close="handleClose"
            @cancel="handleCancel"
            @click="handleBackdropClick"
        >
            <!-- Fades and scales 0.95 → 1 in place, 150 ms (POLISH jQYlV, assets/css/motion.css). -->
            <div ref="panelEl" :class="['lg-dialog-panel flex max-h-[calc(100dvh-4rem)] flex-col gap-4 overflow-y-auto border border-border bg-bg-raised', size === 'md' ? 'rounded-card p-6' : 'gap-5 rounded-sheet p-7']">
                <div class="flex items-start justify-between gap-2">
                    <slot name="leading" />
                    <div class="flex min-w-0 flex-1 flex-col gap-1">
                        <h2 :id="titleId" :class="['type-display text-fg', size === 'md' ? 'text-2xl' : 'text-[1.8125rem] leading-tight']">{{ title }}</h2>
                        <p v-if="description && size !== 'md'" :id="descriptionId" class="text-sm text-fg-muted">{{ description }}</p>
                    </div>
                    <UiIconButton class="-me-3 -mt-2" :label="$t('common.close')" :icon="X" size="md" data-testid="dialog-close" @click="close" />
                </div>
                <p v-if="description && size === 'md'" :id="descriptionId" class="text-ui text-fg-2">{{ description }}</p>
                <slot />
                <div v-if="$slots.actions || $slots.note" class="flex flex-wrap items-center justify-end gap-3">
                    <div v-if="$slots.note" class="me-auto min-w-0">
                        <slot name="note" />
                    </div>
                    <slot name="actions" :close="close" />
                </div>
            </div>
        </dialog>
    </Teleport>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next'

// The root is a Teleport, so attributes (data-testid, ...) go on the <dialog>.
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
    open: boolean
    title: string
    description?: string
    /** md = 448 (confirmations), lg = 480 (lists such as tickets), xl = 560 (recap), video = 1024 (trailer). */
    size?: 'md' | 'lg' | 'xl' | 'video'
}>(), { description: undefined, size: 'md' })

const SIZE = { md: 'max-w-md', lg: 'max-w-[30rem]', xl: 'max-w-[35rem]', video: 'max-w-[64rem]' } as const

const emit = defineEmits<{
    'update:open': [value: boolean]
    /** The exit animation has finished and the dialog is closed. */
    'closed': []
}>()

const dialogEl = ref<HTMLDialogElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const uid = useId()
const titleId = `dialog-title-${uid}`
const descriptionId = `dialog-desc-${uid}`

function close() {
    emit('update:open', false)
}

const { handleClose, handleCancel, handleBackdropClick } = useNativeDialog(
    dialogEl,
    () => props.open,
    close,
    { panel: panelEl, onClosed: () => emit('closed') },
)
</script>
