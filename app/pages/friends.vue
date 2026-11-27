<template>
    <!-- WGqbT / QwKCf (mobile, tablet). On desktop this is the Community page
         (W4fQ4r): friends on the left, the ranking card on the right. -->
    <div class="flex flex-col gap-6 pt-4 pb-10 desktop:gap-8 desktop:pt-10" data-testid="friends-page">
        <NuxtLink to="/profile" class="-ms-1 hidden min-h-11 items-center gap-2 self-start px-1 text-base text-fg-2 hover:text-fg desktop:inline-flex">
            <ArrowLeft class="size-4.5 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('social.community.back') }}
        </NuxtLink>
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3 desktop:hidden" to="/profile" :label="$t('social.community.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[4.5rem]">{{ isDesktop ? $t('social.community.title') : $t('social.friends.title') }}</h1>
        </header>

        <div class="desktop:grid desktop:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] desktop:items-start desktop:gap-12">
            <CommunityFriendsPanel />
            <CommunityRankingPanel v-if="isDesktop" card />
        </div>

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="community" spot="page_end" class="ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const store = useFriendsStore()
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)

useHead({ title: () => (isDesktop.value ? t('social.community.pageTitle') : t('social.friends.pageTitle')) })

onMounted(() => {
    void store.refresh()
})
</script>
