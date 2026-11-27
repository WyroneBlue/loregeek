import type { Ref } from 'vue'

interface PopoverOptions {
    open: Ref<boolean>
    /** Trigger plus panel: a press inside never counts as an outside click. */
    root: Ref<HTMLElement | null>
    /** Gets focus back when Esc closes the popover. */
    trigger?: Ref<HTMLElement | null>
    onClose: () => void
}

/**
 * One behaviour for every dropdown and popover (POLISH F8w5ta rule 5):
 * closes on a press outside (document listener with a contains-check) and on
 * Esc, which also returns focus to the trigger. The motion is the shared
 * `lg-popover` transition (assets/css/motion.css) on a panel that is mounted
 * only while open (v-if inside <Transition>).
 */
export function usePopover({ open, root, trigger, onClose }: PopoverOptions) {
    function onPointerDown(event: PointerEvent) {
        if (!open.value) return
        const target = event.target instanceof Node ? event.target : null
        if (target && root.value?.contains(target)) return
        onClose()
    }

    function onKeydown(event: KeyboardEvent) {
        if (!open.value || event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        onClose()
        trigger?.value?.focus()
    }

    onMounted(() => {
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeydown)
    })
    onBeforeUnmount(() => {
        document.removeEventListener('pointerdown', onPointerDown)
        document.removeEventListener('keydown', onKeydown)
    })
}
