<template>
    <!-- Desktop only (>= 1200): logo + wordmark, tabs, notifications, search field. -->
    <!-- On pages with navOverlay (home, ygmiY) the bar floats over the hero
         and turns solid once the page scrolls. -->
    <header
        data-nav="desktop"
        :data-overlay="overlay ? 'true' : undefined"
        :class="[
            'sticky top-0 z-30 hidden h-16 border-b transition-colors duration-150 desktop:block',
            overlay ? '-mb-16 border-transparent bg-transparent' : 'border-border bg-bg-raised',
        ]"
    >
        <div class="mx-auto flex h-full max-w-content items-center gap-6 px-gutter-d">
            <NuxtLink to="/" class="flex min-h-11 items-center gap-2.5 rounded-control-inner" :aria-label="$t('nav.homeLink', { app: appName })">
                <UiLogo decorative class="h-8 w-auto" />
                <UiWordmark size="md" aria-hidden="true" />
            </NuxtLink>
            <nav :aria-label="$t('nav.primary')" class="flex h-full flex-1">
                <ul class="flex h-full gap-2">
                    <li v-for="tab in tabs" :key="tab.to" class="flex">
                        <NuxtLink
                            :to="tab.to"
                            :aria-current="isActive(tab.to) ? 'page' : undefined"
                            :class="[
                                'flex min-w-11 items-center border-b-2 px-3 text-ui transition-colors duration-150',
                                isActive(tab.to) ? 'border-accent font-semibold text-fg' : 'border-transparent font-medium text-fg-2 hover:text-fg',
                            ]"
                        >
                            {{ $t(tab.labelKey) }}
                        </NuxtLink>
                    </li>
                </ul>
            </nav>
            <UiIconButton to="/notifications" :label="$t('nav.notifications')" :icon="Bell" size="md" />
            <UiSearchField v-model="query" class="w-70" @submit="onSearch" />
        </div>
    </header>
</template>

<script setup lang="ts">
import { Bell } from 'lucide-vue-next'

const { tabs, isActive } = useNavTabs()
const route = useRoute()
const scrolled = ref(false)
const overlay = computed(() => route.meta.navOverlay === true && !scrolled.value)

function onScroll() {
    scrolled.value = window.scrollY > 8
}

onMounted(() => {
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
const appName = useRuntimeConfig().public.appName as string
const query = ref('')

// The search dropdown arrives in phase 7; until then submit opens /search.
function onSearch(q: string) {
    navigateTo({ path: '/search', query: q ? { q } : undefined })
}
</script>
