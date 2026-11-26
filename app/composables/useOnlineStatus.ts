/** Reactive navigator.onLine, shared by every caller. */
export function useOnlineStatus() {
    const online = useState('online-status', () => (typeof navigator === 'undefined' ? true : navigator.onLine))

    onMounted(() => {
        const update = () => {
            online.value = navigator.onLine
        }
        update()
        window.addEventListener('online', update)
        window.addEventListener('offline', update)
        onBeforeUnmount(() => {
            window.removeEventListener('online', update)
            window.removeEventListener('offline', update)
        })
    })

    return { online: readonly(online) }
}
