<template>
    <Teleport to="body">
        <!-- Bottom sheet (POLISH F8w5ta 1-4, Beweging 01/02): grip, a round
             close button that is always present (outside the replaceable
             header slot), one title style, max 92dvh with the safe area at
             the bottom. Slides up 300 ms / down 250 ms (assets/css/motion.css);
             grip and header (and the body at scrollTop 0) drag to dismiss. -->
        <dialog
            ref="dialogEl"
            v-bind="$attrs"
            :aria-labelledby="title || $slots.header ? titleId : undefined"
            :aria-label="title || $slots.header ? undefined : ariaLabel"
            class="lg-sheet fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[92dvh] w-full max-w-none overflow-visible bg-transparent p-0 text-fg tablet:max-w-xl"
            data-sheet
            @close="handleClose"
            @cancel="handleCancel"
            @click="handleBackdropClick"
        >
            <div ref="panelEl" :class="['lg-sheet-panel relative flex max-h-[92dvh] flex-col rounded-t-sheet border-t border-border bg-bg-raised pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]', fullHeight && 'h-[92dvh]']">
                <div ref="zoneEl" class="lg-sheet-drag-zone flex flex-col gap-4 px-4 tablet:px-5" data-sheet-drag-zone>
                    <div class="flex justify-center" aria-hidden="true" data-testid="sheet-grip">
                        <div class="h-1 w-9 rounded-full bg-border-strong" />
                    </div>
                    <!-- Header: padding-end 56 keeps the title clear of the close button;
                         centred header content (badges) gets the same padding at the start.
                         It takes focus when the sheet opens (Beweging 01: focus to the title). -->
                    <div class="min-h-8 pe-14 focus:outline-none has-[>.text-center]:ps-14" tabindex="-1" autofocus data-sheet-header>
                        <slot name="header" :title-id="titleId" :close="close">
                            <h2 v-if="title" :id="titleId" class="type-display text-[1.625rem] leading-tight text-fg">{{ title }}</h2>
                            <p v-if="description" class="mt-1 text-sm text-fg-muted">{{ description }}</p>
                        </slot>
                    </div>
                </div>
                <button
                    type="button"
                    :aria-label="$t('common.close')"
                    :data-tooltip="$t('common.close')"
                    class="absolute end-4 top-6 inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface-2 text-fg transition-colors duration-150 before:absolute before:-inset-0.5 hover:bg-surface-hover"
                    data-testid="sheet-close"
                    @click="close"
                >
                    <X class="size-5" aria-hidden="true" />
                </button>
                <div ref="bodyEl" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 tablet:px-5">
                    <slot :rendered="rendered" />
                </div>
                <div v-if="$slots.footer" class="px-4 pt-4 tablet:px-5" data-sheet-footer>
                    <slot name="footer" :close="close" />
                </div>
            </div>
        </dialog>
    </Teleport>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next'

// The root is a Teleport, so attributes (data-testid, ...) go on the <dialog>.
defineOptions({ inheritAttrs: false })

const props = defineProps<{
    open: boolean
    title?: string
    /** Sub line under the title (14px, muted). */
    description?: string
    /** Accessible name when there is no visible title. */
    ariaLabel?: string
    /** Always the full 92dvh, for content that changes height while open (tabs stay in place). */
    fullHeight?: boolean
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
    /** The exit animation has finished and the dialog is closed. */
    'closed': []
}>()

const dialogEl = ref<HTMLDialogElement | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const zoneEl = ref<HTMLElement | null>(null)
const bodyEl = ref<HTMLElement | null>(null)
const titleId = `sheet-title-${useId()}`

function close() {
    emit('update:open', false)
}

const { handleClose, handleCancel, handleBackdropClick, rendered } = useNativeDialog(
    dialogEl,
    () => props.open,
    close,
    { panel: panelEl, onClosed: () => emit('closed') },
)

useSheetDrag({ dialog: dialogEl, panel: panelEl, zone: zoneEl, body: bodyEl, onClose: close })
</script>
