/**
 * Effective "reduce motion": the explicit "Minder beweging" choice from
 * settings when there is one, otherwise the OS preference.
 */
export function useReducedMotion() {
    const settings = useSettingsStore()
    const systemPrefers = ref(false)
    if (import.meta.client && typeof window.matchMedia === 'function') {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)')
        systemPrefers.value = query.matches
        const onChange = (event: MediaQueryListEvent) => {
            systemPrefers.value = event.matches
        }
        query.addEventListener?.('change', onChange)
        if (getCurrentInstance()) onScopeDispose(() => query.removeEventListener?.('change', onChange))
    }
    const reduced = computed(() => settings.reducedMotion ?? systemPrefers.value)
    return { reduced, systemPrefers }
}
