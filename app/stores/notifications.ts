/**
 * In-app notifications of the signed-in user (papEw / qp6sb). Rows are read
 * through an attached remote; clients may only flip `read` (column grant).
 * Text is rendered from type + data (utils/notifications.ts). Guests have no
 * notifications. Kept in memory only (nothing per account on disk).
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { parseNotification, type AppNotification, type NotificationRow } from '~/utils/notifications'

/** Supabase adapter; implemented in plugins/social-sync.client.ts. */
export interface NotificationsRemote {
    list(limit: number): Promise<NotificationRow[]>
    /** update notifications set read = true where id in (...). */
    markRead(ids: number[]): Promise<void>
}

export type NotificationsStatus = 'idle' | 'loading' | 'ready' | 'error'

export const NOTIFICATIONS_LIMIT = 50

export const useNotificationsStore = defineStore('notifications', () => {
    const items = ref<AppNotification[]>([])
    const status = ref<NotificationsStatus>('idle')
    let remote: NotificationsRemote | null = null
    let token = 0

    const unreadCount = computed(() => items.value.filter(item => !item.read).length)

    async function refresh(): Promise<void> {
        if (!remote) return
        const current = remote
        const mine = ++token
        if (status.value !== 'ready') status.value = 'loading'
        try {
            const rows = await current.list(NOTIFICATIONS_LIMIT)
            if (mine !== token || remote !== current) return
            items.value = rows.map(parseNotification).filter((item): item is AppNotification => item !== null)
            status.value = 'ready'
        }
        catch {
            if (mine !== token) return
            if (status.value !== 'ready') status.value = 'error'
        }
    }

    async function attach(next: NotificationsRemote): Promise<void> {
        remote = next
        items.value = []
        status.value = 'idle'
        await refresh()
    }

    function detach(): void {
        remote = null
        token++
        items.value = []
        status.value = 'idle'
    }

    function setRead(ids: ReadonlySet<number>, read: boolean): void {
        items.value = items.value.map(item => (ids.has(item.id) ? { ...item, read } : item))
    }

    /** Optimistic; rolled back when the write fails. */
    async function markRead(ids: readonly number[]): Promise<void> {
        if (!remote) return
        const unread = new Set(ids.filter(id => items.value.some(item => item.id === id && !item.read)))
        if (unread.size === 0) return
        setRead(unread, true)
        try {
            await remote.markRead([...unread])
        }
        catch {
            setRead(unread, false)
        }
    }

    async function markAllRead(): Promise<void> {
        await markRead(items.value.filter(item => !item.read).map(item => item.id))
    }

    return { items, status, unreadCount, refresh, attach, detach, markRead, markAllRead }
})
