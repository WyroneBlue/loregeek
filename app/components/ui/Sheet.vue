<template>
    <Teleport to="body">
        <dialog
            ref="dialogEl"
            :aria-labelledby="title ? titleId : undefined"
            :aria-label="title ? undefined : ariaLabel"
            class="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-none bg-transparent p-0 text-fg tablet:max-w-xl"
            @close="handleClose"
            @cancel="handleCancel"
            @click="handleBackdropClick"
        >
            <div class="flex max-h-[85dvh] flex-col rounded-t-sheet border-t border-border bg-bg-raised pb-safe">
                <div class="flex justify-center pt-3 pb-1" aria-hidden="true">
                    <div class="h-1 w-9 rounded-full bg-border-strong" />
                </div>
                <div class="flex items-center justify-between gap-2 ps-5 pe-2">
                    <h2 v-if="title" :id="titleId" class="text-base font-semibold text-fg">{{ title }}</h2>
                    <span v-else />
                    <UiIconButton :label="$t('common.close')" :icon="X" size="md" @click="close" />
                </div>
                <div class="overflow-y-auto px-5 pt-2 pb-5">
                    <slot />
                </div>
                <div v-if="$slots.footer" class="border-t border-border px-5 py-3">
                    <slot name="footer" />
                </div>
            </div>
        </dialog>
    </Teleport>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next'

const props = defineProps<{
    open: boolean
    title?: string
    /** Accessible name when there is no visible title. */
    ariaLabel?: string
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const dialogEl = ref<HTMLDialogElement | null>(null)
const titleId = `sheet-title-${useId()}`

function close() {
    emit('update:open', false)
}

const { handleClose, handleCancel, handleBackdropClick } = useNativeDialog(dialogEl, () => props.open, close)
</script>
