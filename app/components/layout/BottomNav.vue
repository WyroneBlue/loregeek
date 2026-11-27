<template>
    <!-- Mobile only (< 768). Four labelled tabs, safe-area padding. Own
         view-transition-name: stays put during screen transitions. -->
    <nav
        :aria-label="$t('nav.primary')"
        data-nav="bottom"
        class="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg-raised pb-safe [view-transition-name:app-tabbar] tablet:hidden"
    >
        <ul class="flex h-16">
            <li v-for="tab in tabs" :key="tab.to" class="flex flex-1">
                <NuxtLink
                    :to="tab.to"
                    :aria-current="isActive(tab.to) ? 'page' : undefined"
                    :class="[
                        'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-xs transition-colors duration-150',
                        isActive(tab.to) ? 'font-semibold text-accent' : 'font-medium text-fg-muted hover:text-fg-2',
                    ]"
                >
                    <component :is="tab.icon" class="size-5.5" aria-hidden="true" />
                    <span>{{ $t(tab.labelKey) }}</span>
                </NuxtLink>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
const { tabs, isActive } = useNavTabs()
</script>
