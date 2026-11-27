<template>
    <!-- Live region stays mounted so screen readers announce new toasts. It is a
         popover="manual" element, so it lives in the top layer: every new toast
         (and every modal that opens while one shows) re-raises it above open
         sheets and dialogs (POLISH u5Fvj). With a sheet open it sits 8px above
         the sheet footer. One toast at a time; a new one replaces the old. -->
    <div
        ref="regionEl"
        popover="manual"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        :aria-label="$t('components.toast.region')"
        :style="sheetOffset === null ? undefined : { bottom: `${sheetOffset}px` }"
        :class="[
            'pointer-events-none fixed inset-x-0 top-auto m-0 grid w-auto max-w-none place-items-center overflow-visible border-0 bg-transparent px-gutter-m py-0 text-fg',
            withBottomNav ? 'bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px)+0.5rem)] tablet:bottom-6' : 'bottom-6',
        ]"
        data-toast-region
    >
        <Transition name="lg-toast">
            <UiToast
                v-if="current"
                :key="current.id"
                class="pointer-events-auto col-start-1 row-start-1"
                :message="current.message"
                :tone="current.tone"
                :icon="current.icon"
                :action-label="current.onUndo ? $t('common.undo') : current.action?.label"
                data-testid="toast"
                @action="runAction(current)"
            />
        </Transition>
    </div>
</template>

<script setup lang="ts">
import { TOP_LAYER_EVENT } from '~/composables/useNativeDialog'

withDefaults(defineProps<{
    /** Lift the toast above the mobile bottom nav. */
    withBottomNav?: boolean
}>(), { withBottomNav: true })

const { current, runAction } = useToast()
const regionEl = ref<HTMLElement | null>(null)
/** Distance from the viewport bottom while a sheet with a footer is open. */
const sheetOffset = ref<number | null>(null)

const SHEET_FOOTER_GAP_PX = 8

function measureSheetOffset() {
    const sheets = [...document.querySelectorAll<HTMLDialogElement>('dialog[data-sheet][open]:not([data-closing])')]
    const footer = sheets.at(-1)?.querySelector<HTMLElement>('[data-sheet-footer]')
    sheetOffset.value = footer ? Math.max(0, window.innerHeight - footer.getBoundingClientRect().top + SHEET_FOOTER_GAP_PX) : null
}

/** (Re)shows the region so it is the topmost top-layer element. */
function raise() {
    const el = regionEl.value
    if (!el || typeof el.showPopover !== 'function') return
    measureSheetOffset()
    if (el.matches(':popover-open')) el.hidePopover()
    el.showPopover()
}

function onTopLayerChange() {
    if (current.value) raise()
}

watch(() => current.value?.id, (id) => {
    if (id !== undefined) raise()
}, { flush: 'post' })

onMounted(() => {
    raise()
    window.addEventListener(TOP_LAYER_EVENT, onTopLayerChange)
})
onBeforeUnmount(() => window.removeEventListener(TOP_LAYER_EVENT, onTopLayerChange))
</script>
