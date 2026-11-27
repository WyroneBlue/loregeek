<template>
    <!-- dcwhr (mobile) / OO3KV (desktop): all 17 badges in two groups. No
         primary button; every medal opens the badge sheet (kEP3S). -->
    <div class="flex flex-col gap-8 pt-4 pb-10 desktop:gap-10 desktop:pt-12" data-testid="badges-page">
        <header class="flex flex-col gap-4">
            <div class="flex items-center gap-2">
                <UiIconButton class="-ms-3 desktop:hidden" to="/profile" :label="$t('badges.back')" :icon="ArrowLeft" mirror />
                <h1 class="type-display text-title leading-none text-fg desktop:text-[4.5rem]" data-testid="badges-title">
                    {{ $t('badges.title', { count: earnedCount, total: views.length }) }}
                </h1>
            </div>
            <p class="max-w-2xl text-base text-fg-2 desktop:text-lg">{{ $t('badges.intro', { xp: XP_VALUES.badge }) }}</p>
            <UiInfoBar v-if="isGuest" :action-label="$t('badges.guestAction')" action-to="/signup" data-testid="badges-guest">
                {{ $t('badges.guestBody') }}
            </UiInfoBar>
        </header>

        <BadgesBadgeGrid group="artifact" :items="artifacts" @select="openBadge" />
        <BadgesBadgeGrid group="milestone" :items="milestones" @select="openBadge" />

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="badges" spot="page_end" class="ms-auto" />

        <BadgesBadgeSheet v-model:open="sheetOpen" :code="selected" />
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { XP_VALUES } from '#shared/xp'

const { t } = useI18n()
const route = useRoute()
const { views, artifacts, milestones, earnedCount, isGuest } = useBadges()

useHead({ title: () => t('badges.pageTitle') })

const selected = ref<string | null>(null)
const sheetOpen = ref(false)

function openBadge(code: string) {
    selected.value = code
    sheetOpen.value = true
}

// /profile/badges?badge=caps_shield opens that badge (links from the profile preview).
onMounted(() => {
    const code = typeof route.query.badge === 'string' ? route.query.badge : null
    if (code && views.value.some(view => view.code === code)) openBadge(code)
})
</script>
