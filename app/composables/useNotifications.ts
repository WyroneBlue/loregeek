import {
    isFriendRequest,
    notificationGroup,
    notificationTarget,
    notificationText,
    notificationTimeLabel,
    type AppNotification,
    type NotificationGroup,
} from '~/utils/notifications'

export interface NotificationView {
    item: AppNotification
    text: string
    time: string
    group: NotificationGroup
    to: string | null
    /** Friend request: shows "Bekijk verzoek". */
    request: boolean
}

/**
 * View model for the notification list (papEw), the empty state (QNmlV) and
 * the desktop dropdown (qp6sb). Text is rendered from type + data in the
 * current language; names of other users come from the friends list.
 */
export function useNotifications() {
    const store = useNotificationsStore()
    const friends = useFriendsStore()
    const catalog = useCatalogStore()
    const { xp } = useLevel()
    const { t, locale } = useI18n()

    const now = ref(new Date())
    let timer: ReturnType<typeof setInterval> | undefined
    onMounted(() => {
        timer = setInterval(() => (now.value = new Date()), 60_000)
    })
    onBeforeUnmount(() => clearInterval(timer))

    const views = computed<NotificationView[]>(() => store.items.map(item => ({
        item,
        text: notificationText(item, {
            t: (key, values, plural) => (plural === undefined ? t(key, values ?? {}) : t(key, values ?? {}, plural)),
            titleName: slug => catalog.title(slug)?.title ?? null,
            titleNameById: id => {
                const slug = catalog.slugById.get(id)
                return slug ? catalog.title(slug)?.title ?? null : null
            },
            badgeName: code => t(`badgeNames.${code}`),
            personName: userId => friends.nameOf(userId),
            currentXp: xp.value,
        }),
        time: notificationTimeLabel(item.createdAt, now.value, locale.value, (key, values, plural) => (plural === undefined ? t(key, values ?? {}) : t(key, values ?? {}, plural))),
        group: notificationGroup(item.createdAt, now.value),
        to: notificationTarget(item),
        request: isFriendRequest(item),
    })))

    const groups = computed(() => {
        const order: NotificationGroup[] = ['today', 'week', 'earlier']
        return order
            .map(group => ({ group, items: views.value.filter(view => view.group === group) }))
            .filter(entry => entry.items.length > 0)
    })

    // Friend notifications need names: load the friends list once when one is there.
    watch(() => store.items.some(item => item.type === 'friend') && friends.status === 'idle', (needed) => {
        if (needed) void friends.refresh()
    }, { immediate: true })

    return {
        views,
        groups,
        status: computed(() => store.status),
        unreadCount: computed(() => store.unreadCount),
        markRead: (id: number) => store.markRead([id]),
        markAllRead: () => store.markAllRead(),
        refresh: () => store.refresh(),
    }
}
