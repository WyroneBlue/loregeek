import type { Ref } from 'vue'

/**
 * Drives a native <dialog> as a modal from a boolean `open` prop.
 * showModal() makes the rest of the page inert (focus stays inside, which is
 * the focus trap), sets aria-modal semantics, and closes on Esc via the
 * `cancel` event. Focus returns to the opener when the dialog closes.
 */
export function useNativeDialog(
    dialog: Ref<HTMLDialogElement | null>,
    open: () => boolean,
    onClose: () => void,
) {
    let opener: HTMLElement | null = null

    function sync(isOpen: boolean) {
        const el = dialog.value
        if (!el) return
        if (isOpen && !el.open) {
            opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
            el.showModal()
            document.documentElement.style.overflow = 'hidden'
        }
        else if (!isOpen && el.open) {
            el.close()
        }
    }

    function handleClose() {
        document.documentElement.style.overflow = ''
        opener?.focus()
        opener = null
        if (open()) onClose()
    }

    function handleCancel(event: Event) {
        event.preventDefault()
        onClose()
    }

    /** Closes when the backdrop (the dialog element itself) is clicked. */
    function handleBackdropClick(event: MouseEvent) {
        if (event.target === dialog.value) onClose()
    }

    onMounted(() => sync(open()))
    watch(open, sync, { flush: 'post' })
    onBeforeUnmount(() => {
        if (dialog.value?.open) dialog.value.close()
        document.documentElement.style.overflow = ''
    })

    return { handleClose, handleCancel, handleBackdropClick }
}
