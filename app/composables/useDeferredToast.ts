import type { ToastOptions } from './useToast'

/** One toast waiting for a sheet to close (module state: it holds an undo callback). */
const pending = shallowRef<ToastOptions | null>(null)

/**
 * A toast that waits until a modal sheet closes. A modal dialog makes the
 * rest of the page inert, so a toast shown behind it (like "Undo" after
 * "Direct instappen", when "Wat vooraf ging" opens right away) could not be
 * clicked. The title page shows it when the recap sheet closes.
 */
export function useDeferredToast() {
    const toast = useToast()

    function defer(options: ToastOptions): void {
        pending.value = options
    }

    function flush(): void {
        const options = pending.value
        pending.value = null
        if (options) toast.show(options)
    }

    return { defer, flush }
}
