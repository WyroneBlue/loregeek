<template>
    <!-- Badge preview: earned first, then the nearest locked ones (4 on
         mobile, 8 on desktop). The full badge screen arrives in phase 8. -->
    <section class="flex flex-col gap-4" :aria-labelledby="headingId" data-testid="profile-badges">
        <div class="flex items-baseline justify-between gap-3">
            <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('profile.badges') }}</h2>
            <p class="text-base font-medium tabular-nums text-fg-2">{{ $t('profile.countOf', { count: earned, total }) }}</p>
        </div>
        <ul class="grid grid-cols-4 gap-x-1 gap-y-6 desktop:gap-x-2">
            <li v-for="(item, index) in items" :key="item.badge.code" :class="['flex min-w-0 justify-center', index >= 4 && 'hidden desktop:flex']" :data-code="item.badge.code" :data-earned="item.earned">
                <UiBadgeMedal
                    class="w-full! max-w-24"
                    :name="$t(`badgeNames.${item.badge.code}`)"
                    :sub="sub(item)"
                    :earned="item.earned"
                    :icon="badgeIcon(item.badge.icon)"
                />
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import type { BadgeEvaluation } from '#shared/catalog'
import { badgeIcon } from '~/utils/badgeIcons'

defineProps<{
    items: readonly BadgeEvaluation[]
    earned: number
    total: number
}>()

const { t } = useI18n()
const headingId = `profile-badges-${useId()}`

function sub(item: BadgeEvaluation): string {
    if (item.earned) return t('profile.badgeEarned')
    const values = { done: item.done, total: item.total }
    if (item.badge.rule.type === 'universe_count') return t('profile.badgeUniverses', values)
    if (item.badge.rule.type === 'recap_read_all') return t('profile.badgeRecaps', values)
    return t('profile.badgeProgress', values)
}
</script>
