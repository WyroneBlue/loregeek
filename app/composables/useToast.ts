import type { Component } from 'vue'

export type ToastTone = 'neutral' | 'success' | 'danger'

export interface ToastOptions {
    /** Already translated message. */
    message: string
    tone?: ToastTone
    /** Optional lucide icon; defaults per tone. */
    icon?: Component
    /** Shows an "Undo" action; called when the user taps it. */
    onUndo?: () => void
    /** Custom action instead of undo. */
    action?: { label: string, handler: () => void }
    /** Milliseconds before the toast hides itself. Default 4000. */
    duration?: number
}

export interface ToastItem extends ToastOptions {
    id: number
}

export const TOAST_DURATION_MS = 4000

let nextId = 1
let timer: ReturnType<typeof setTimeout> | undefined

/**
 * One toast at a time, shown above the bottom nav in the layout's toast region
 * (role="status"). A new toast replaces the current one.
 */
export function useToast() {
    const current = useState<ToastItem | null>('toast', () => null)

    function dismiss(id?: number) {
        if (id !== undefined && current.value?.id !== id) return
        current.value = null
        if (timer) clearTimeout(timer)
        timer = undefined
    }

    function show(options: ToastOptions): number {
        const id = nextId++
        if (timer) clearTimeout(timer)
        current.value = { tone: 'neutral', ...options, id }
        timer = setTimeout(() => dismiss(id), options.duration ?? TOAST_DURATION_MS)
        return id
    }

    function runAction(item: ToastItem) {
        if (item.onUndo) item.onUndo()
        else item.action?.handler()
        dismiss(item.id)
    }

    return { current, show, dismiss, runAction }
}
