<template>
    <!-- Tablet only (768-1199): top nav; the search icon opens the search screen. -->
    <header data-nav="tablet" class="sticky top-0 z-30 hidden h-16 border-b border-border bg-bg-raised tablet:block desktop:hidden">
        <div class="flex h-full items-center gap-6 ps-8 pe-6">
            <NuxtLink to="/" class="flex min-h-11 items-center rounded-control-inner" :aria-label="$t('nav.homeLink', { app: appName })">
                <UiWordmark size="sm" aria-hidden="true" />
            </NuxtLink>
            <nav :aria-label="$t('nav.primary')" class="flex h-full flex-1">
                <ul class="flex h-full gap-1">
                    <li v-for="tab in tabs" :key="tab.to" class="flex">
                        <NuxtLink
                            :to="tab.to"
                            :aria-current="isActive(tab.to) ? 'page' : undefined"
                            :class="[
                                'flex min-w-11 items-center border-b-2 px-3 text-ui transition-colors duration-150',
                                isActive(tab.to) ? 'border-accent font-semibold text-fg' : 'border-transparent font-medium text-fg-muted hover:text-fg-2',
                            ]"
                        >
                            {{ $t(tab.labelKey) }}
                        </NuxtLink>
                    </li>
                </ul>
            </nav>
            <UiIconButton to="/search" :label="$t('nav.search')" :icon="Search" />
        </div>
    </header>
</template>

<script setup lang="ts">
import { Search } from 'lucide-vue-next'

const { tabs, isActive } = useNavTabs()
const appName = useRuntimeConfig().public.appName as string
</script>
