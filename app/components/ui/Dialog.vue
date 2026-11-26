<template>
    <Teleport to="body">
        <dialog
            ref="dialogEl"
            :aria-labelledby="titleId"
            :aria-describedby="description ? descriptionId : undefined"
            class="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 text-fg"
            @close="handleClose"
            @cancel="handleCancel"
            @click="handleBackdropClick"
        >
            <div class="flex flex-col gap-4 rounded-card border border-border bg-bg-raised p-6">
                <div class="flex items-start justify-between gap-2">
                    <h2 :id="titleId" class="type-display text-2xl text-fg">{{ title }}</h2>
                    <UiIconButton class="-me-3 -mt-2" :label="$t('common.close')" :icon="X" size="md" @click="close" />
                </div>
                <p v-if="description" :id="descriptionId" class="text-ui text-fg-2">{{ description }}</p>
                <slot />
                <div v-if="$slots.actions" class="flex flex-wrap justify-end gap-3">
                    <slot name="actions" :close="close" />
                </div>
            </div>
        </dialog>
    </Teleport>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next'

const props = defineProps<{
    open: boolean
    title: string
    description?: string
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const dialogEl = ref<HTMLDialogElement | null>(null)
const uid = useId()
const titleId = `dialog-title-${uid}`
const descriptionId = `dialog-desc-${uid}`

function close() {
    emit('update:open', false)
}

const { handleClose, handleCancel, handleBackdropClick } = useNativeDialog(dialogEl, () => props.open, close)
</script>
