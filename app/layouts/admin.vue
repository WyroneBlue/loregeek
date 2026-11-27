<template>
    <!-- Admin shell (v3Uh2X and siblings): sidebar with the sections
         and their counts, "Terug naar de app" at the bottom. Below 768 the
         sidebar becomes a wrapping top bar. Until the server has granted
         access (route middleware) only a bare shell renders, so the error
         page for a non-admin never shows the admin navigation. -->
    <div class="min-h-dvh bg-bg text-fg tablet:flex">
        <a
            href="#admin-main"
            class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-accent focus:px-4 focus:font-semibold focus:text-on-accent"
        >{{ $t('nav.skipToContent') }}</a>

        <aside
            v-if="granted"
            class="border-b border-border bg-bg-raised tablet:w-56 tablet:shrink-0 tablet:border-e tablet:border-b-0 desktop:w-62"
            data-testid="admin-sidebar"
        >
            <div class="flex flex-col gap-4 px-4 py-4 tablet:sticky tablet:top-0 tablet:h-dvh tablet:gap-6 tablet:py-6">
                <NuxtLink to="/admin" class="flex w-fit flex-col gap-0.5 rounded-control-inner px-2" :aria-label="$t('admin.nav.home')">
                    <UiWordmark size="sm" />
                    <span class="text-meta font-semibold text-accent">{{ $t('admin.nav.badge') }}</span>
                </NuxtLink>

                <nav :aria-label="$t('admin.nav.label')" class="tablet:flex-1">
                    <ul class="flex flex-wrap gap-1 tablet:flex-col">
                        <li v-for="item in items" :key="item.to">
                            <NuxtLink
                                :to="item.to"
                                :aria-current="isActive(item.to) ? 'page' : undefined"
                                :class="[
                                    'flex min-h-11 items-center gap-3 rounded-control px-2.5 text-ui transition-colors duration-150',
                                    isActive(item.to) ? 'bg-surface font-semibold text-fg' : 'text-fg-2 hover:bg-surface/60 hover:text-fg',
                                ]"
                                :data-testid="`admin-nav-${item.key}`"
                            >
                                <component :is="item.icon" :class="['size-4.5 shrink-0', isActive(item.to) ? 'text-accent' : 'text-fg-2']" aria-hidden="true" />
                                <span class="min-w-0 flex-1">{{ $t(`admin.nav.${item.key}`) }}</span>
                                <span
                                    v-if="item.count !== undefined"
                                    :class="['text-meta tabular-nums', item.highlight ? 'font-semibold text-accent' : 'text-fg-muted']"
                                >
                                    <span class="sr-only">{{ $t('admin.nav.countLabel', { count: item.count }) }}</span>
                                    <span aria-hidden="true">{{ item.count }}</span>
                                </span>
                            </NuxtLink>
                        </li>
                    </ul>
                </nav>

                <NuxtLink to="/" class="flex min-h-11 w-fit items-center gap-2 rounded-control px-2 text-sm text-fg-2 hover:text-fg" data-testid="admin-back-to-app">
                    <ArrowLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
                    {{ $t('admin.nav.backToApp') }}
                </NuxtLink>
            </div>
        </aside>

        <main id="admin-main" tabindex="-1" class="min-w-0 flex-1 px-4 py-6 focus:outline-none tablet:px-8 tablet:py-8 desktop:px-10">
            <div class="mx-auto w-full max-w-[70rem]">
                <slot />
            </div>
        </main>

        <LayoutToastRegion :with-bottom-nav="false" />
    </div>
</template>

<script setup lang="ts">
import {
    ArrowLeft,
    Award,
    Brain,
    Clapperboard,
    Gem,
    History,
    LayoutDashboard,
    MessageSquare,
    Settings,
    Ticket,
} from 'lucide-vue-next'
import type { Component } from 'vue'

interface NavItem {
    key: string
    to: string
    icon: Component
    count?: number
    highlight?: boolean
}

const route = useRoute()
const { granted, overview, loadOverview } = useAdmin()

watch(granted, (value) => {
    if (value && !overview.value) loadOverview()
}, { immediate: true })

const items = computed<NavItem[]>(() => {
    const counts = overview.value?.counts
    return [
        { key: 'overview', to: '/admin', icon: LayoutDashboard },
        { key: 'titles', to: '/admin/titles', icon: Clapperboard, count: counts?.titles },
        { key: 'reviews', to: '/admin/reviews', icon: MessageSquare, count: counts?.reviewsToCheck, highlight: (counts?.reviewsToCheck ?? 0) > 0 },
        { key: 'quizzes', to: '/admin/quizzes', icon: Brain, count: counts?.quizQuestions },
        { key: 'recaps', to: '/admin/recaps', icon: History },
        { key: 'badges', to: '/admin/badges', icon: Award, count: counts?.badges },
        { key: 'collectibles', to: '/admin/collectibles', icon: Gem },
        { key: 'providers', to: '/admin/providers', icon: Ticket },
        { key: 'settings', to: '/admin/settings', icon: Settings },
    ]
})

function isActive(to: string): boolean {
    if (to === '/admin') return route.path === '/admin' || route.path === '/admin/'
    return route.path === to || route.path.startsWith(`${to}/`)
}

useHead({ titleTemplate: title => (title ? `${title} · Loregeek` : 'Loregeek') })
</script>
