<template>
    <!-- Badge preview: earned first, then the nearest locked ones (4 on
         mobile, 8 on desktop). Each medal opens that badge on the badge
         screen (dcwhr); "Alle 17 badges" opens the whole list. -->
    <section class="flex flex-col gap-4" :aria-labelledby="headingId" data-testid="profile-badges">
        <div class="flex items-baseline justify-between gap-3">
            <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('profile.badges') }}</h2>
            <p class="text-base font-medium tabular-nums text-fg-2">{{ $t('profile.countOf', { count: earned, total }) }}</p>
        </div>
        <ul class="grid grid-cols-4 gap-x-1 gap-y-6 desktop:gap-x-2">
            <li v-for="(item, index) in items" :key="item.code" :class="['flex min-w-0 justify-center', index >= 4 && 'hidden desktop:flex']" :data-code="item.code" :data-earned="item.earned">
                <NuxtLink
                    :to="{ path: '/profile/badges', query: { badge: item.code } }"
                    class="flex w-full max-w-24 justify-center rounded-card transition-colors duration-150 hover:bg-surface/60"
                    :aria-label="$t('badges.open', { name: name(item.code), status: sub(item) })"
                >
                    <UiBadgeMedal
                        class="w-full!"
                        :name="name(item.code)"
                        :sub="sub(item)"
                        :earned="item.earned"
                        :icon="badgeIcon(item.badge.icon)"
                    />
                </NuxtLink>
            </li>
        </ul>
        <NuxtLink
            to="/profile/badges"
            class="-ms-1 inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-sm font-semibold text-accent hover:text-accent-hover"
            data-testid="profile-badges-all"
        >
            {{ $t('profile.allBadges', { total }) }}
            <ArrowRight class="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </NuxtLink>
    </section>
</template>

<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import type { BadgeView } from '~/composables/useBadges'
import { badgeIcon } from '~/utils/badgeIcons'

defineProps<{
    items: readonly BadgeView[]
    earned: number
    total: number
}>()

const { name, sub } = useBadges()
const headingId = `profile-badges-${useId()}`
</script>
