import { CircleUserRound, House, ListVideo, Orbit } from 'lucide-vue-next'
import type { Component } from 'vue'

export interface NavTab {
    to: string
    labelKey: string
    icon: Component
}

const EXPLORE_ICONS: Record<string, Component> = { orbit: Orbit }

/** The four primary tabs shared by BottomNav, TabletNav and DesktopNav. */
export function useNavTabs() {
    const route = useRoute()
    const { theme } = useFranchise()

    const tabs = computed<NavTab[]>(() => [
        { to: '/', labelKey: 'nav.home', icon: House },
        { to: '/timeline', labelKey: 'nav.timeline', icon: ListVideo },
        { to: '/explore', labelKey: 'nav.explore', icon: EXPLORE_ICONS[theme.value.iconExplore] ?? Orbit },
        { to: '/profile', labelKey: 'nav.profile', icon: CircleUserRound },
    ])

    function isActive(to: string): boolean {
        if (to === '/') return route.path === '/'
        // Title pages belong to the timeline tab (design: Fg5Ht, QXBPz).
        if (to === '/timeline' && route.path.startsWith('/title/')) return true
        return route.path === to || route.path.startsWith(`${to}/`)
    }

    return { tabs, isActive }
}
