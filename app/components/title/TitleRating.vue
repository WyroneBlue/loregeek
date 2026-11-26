<template>
    <!-- "Jouw cijfer" card (Jka4F, X7aMn9): the own star rating, +25 XP on the
         first rating, and the community average from title_rating_stats.
         Guests see a sign-in link instead of the stars. -->
    <div class="flex flex-col gap-2.5 rounded-card bg-surface p-4" data-testid="title-rating">
        <div class="flex items-center justify-between gap-3">
            <h3 class="type-display text-[1.375rem] leading-none text-fg">{{ $t('ratings.heading') }}</h3>
            <span v-if="signedIn && rating === null" class="text-meta font-semibold text-accent">{{ $t('ratings.firstXp', { xp: XP_VALUES.rating }) }}</span>
        </div>

        <UiStarInput
            v-if="signedIn"
            :model-value="rating"
            :label="$t('ratings.starsLabel', { title })"
            :disabled="saving"
            size="lg"
            data-testid="title-rating-stars"
            @update:model-value="$emit('rate', $event)"
        />
        <NuxtLink
            v-else
            :to="signInLink"
            class="inline-flex min-h-11 items-center self-start rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover"
            data-testid="title-rating-sign-in"
        >
            {{ $t('ratings.signIn') }}
        </NuxtLink>

        <p class="text-meta text-fg-muted" data-testid="title-rating-average">
            <template v-if="stats">{{ $t('ratings.average', { avg: formatNumber(stats.avg, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), count: formatNumber(stats.count) }, stats.count) }}</template>
            <template v-else>{{ $t('ratings.none') }}</template>
        </p>
    </div>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { RatingStats } from '#shared/reviews'
import { XP_VALUES } from '#shared/xp'

defineProps<{
    title: string
    rating: number | null
    stats: RatingStats | null
    signedIn: boolean
    saving?: boolean
    signInLink: RouteLocationRaw
}>()

defineEmits<{ rate: [value: number] }>()

const { formatNumber } = useFormat()
</script>
