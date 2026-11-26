<template>
    <div class="min-h-dvh bg-bg text-fg">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-accent focus:px-4 focus:font-semibold focus:text-on-accent"
        >{{ $t('nav.skipToContent') }}</a>

        <template v-if="!focusMode">
            <LayoutDesktopNav />
            <LayoutTabletNav />
        </template>

        <main
            id="main"
            tabindex="-1"
            :class="[
                'focus:outline-none',
                fullWidth ? 'w-full' : 'mx-auto w-full max-w-content px-gutter-m tablet:px-gutter-d',
                focusMode || hideBottomNav ? '' : 'pb-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px))] tablet:pb-8',
            ]"
        >
            <slot />
        </main>

        <LayoutBottomNav v-if="!focusMode && !hideBottomNav" />
        <LayoutToastRegion :with-bottom-nav="!focusMode && !hideBottomNav" />
        <!-- DXUky: celebration when the server awarded a new badge. -->
        <BadgesBadgeEarned />

        <!-- Hidden-extra moments: De Watcher (LYouF) and the Snap (kStpo). -->
        <EasterEggsWatcherDiscovery />
        <EasterEggsSnapEffect />
    </div>
</template>

<script setup lang="ts">
const { focusMode } = useFocusMode()
const route = useRoute()

// Pages opt out of the 1124px content column with definePageMeta({ layoutWidth: 'full' })
// (legacy full-bleed pages such as the 3D timeline).
const fullWidth = computed(() => route.meta.layoutWidth === 'full')
const hideBottomNav = computed(() => route.meta.hideBottomNav === true)
</script>
