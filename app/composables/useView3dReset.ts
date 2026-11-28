import type { View3dSettings } from '~/utils/view3d'

/**
 * "Standaard herstellen" in the 3D settings: every 3D setting back to its
 * default, with a toast whose "Ongedaan maken" brings the previous choices
 * back. "Minder beweging" and hidden extras are app-wide settings and stay.
 *
 * The mobile settings sheet is a modal <dialog>: the toast shows above it
 * but cannot be tapped there (everything outside a modal dialog is inert),
 * so `undoPending` lets the sheet offer the same undo inline for as long as
 * the toast shows (RESET_UNDO_MS, longer than a normal toast: it is a choice).
 */
export const RESET_UNDO_MS = 10_000

export function useView3dReset() {
    const store = useView3dStore()
    const toast = useToast()
    const { t } = useI18n()
    const before = ref<View3dSettings | null>(null)
    let toastId: number | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    function clearTimer() {
        if (timer) clearTimeout(timer)
        timer = undefined
    }

    function clearPending() {
        before.value = null
        clearTimer()
    }

    function undoReset() {
        if (!before.value) return
        store.update(before.value)
        clearPending()
        if (toastId !== null) toast.dismiss(toastId)
        toastId = null
    }

    function resetSettings() {
        // A second reset while the undo is still pending keeps the first
        // snapshot: otherwise "Ongedaan maken" would restore the defaults.
        const original = before.value
        clearTimer()
        const previous = store.reset()
        before.value = original ?? previous
        toastId = toast.show({ message: t('three.settings.resetDone'), onUndo: undoReset, duration: RESET_UNDO_MS })
        timer = setTimeout(clearPending, RESET_UNDO_MS)
    }

    if (getCurrentInstance()) onScopeDispose(clearPending)

    const undoPending = computed(() => before.value !== null)

    return { resetSettings, undoReset, undoPending }
}
