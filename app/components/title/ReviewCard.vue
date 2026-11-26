<template>
    <!-- One review (Jka4F, sv6rB / n1cJ8h). A spoiler review that collapses for
         this viewer shows only the "Bevat spoilers" bar: the text is not in the
         DOM until "Toon". -->
    <li class="flex flex-col gap-2 border-b border-border py-3.5 last:border-b-0" data-testid="review-card" :data-review-id="review.id" :data-collapsed="collapsed">
        <div class="flex items-center gap-2.5">
            <UiAvatar :src="avatar" alt="" size="sm" />
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                <p class="flex min-w-0 items-center gap-2">
                    <span class="truncate text-sm font-semibold text-fg" data-testid="review-name">{{ name }}</span>
                    <span v-if="own" class="shrink-0 text-xs font-semibold text-accent">{{ $t('reviews.yours') }}</span>
                    <span v-if="statusLabel" class="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs text-fg-2" data-testid="review-status">{{ statusLabel }}</span>
                </p>
                <p class="flex items-center gap-2">
                    <UiStarInput v-if="review.rating" :model-value="review.rating" readonly size="sm" />
                    <span class="text-xs text-fg-muted">{{ formatTimeAgo(review.created_at) }}</span>
                </p>
            </div>
            <UiIconButton
                v-if="reportable"
                :label="$t('reviews.more', { name })"
                :icon="Ellipsis"
                size="sm"
                class="-me-3 text-fg-muted"
                data-testid="review-more"
                @click="$emit('report')"
            />
        </div>

        <div
            v-if="collapsed"
            class="flex items-center gap-2 rounded-control bg-surface-2 py-0.5 ps-3 pe-1"
            data-testid="review-spoiler"
        >
            <EyeOff class="size-4 shrink-0 text-fg-2" aria-hidden="true" />
            <span class="min-w-0 flex-1 text-meta text-fg-2">{{ $t('reviews.spoiler') }}</span>
            <button
                type="button"
                class="inline-flex min-h-11 shrink-0 items-center rounded-control-inner px-2 text-meta font-semibold text-accent hover:text-accent-hover"
                :aria-label="$t('reviews.showLabel', { name })"
                data-testid="review-reveal"
                @click="$emit('reveal')"
            >
                {{ $t('reviews.show') }}
            </button>
        </div>
        <p v-else class="text-sm whitespace-pre-line text-fg-2" data-testid="review-body">{{ review.body }}</p>
    </li>
</template>

<script setup lang="ts">
import { Ellipsis, EyeOff } from 'lucide-vue-next'
import { avatarImageUrl } from '#shared/account'
import type { ReviewCardItem } from '~/types/reviews'

const props = defineProps<{
    review: ReviewCardItem
    collapsed: boolean
    own?: boolean
    /** Only for the own review while it is not approved. */
    status?: 'pending' | 'rejected' | null
    reportable?: boolean
}>()

defineEmits<{ reveal: [], report: [] }>()

const { t } = useI18n()
const { formatTimeAgo } = useFormat()

const name = computed(() => props.review.reviewer.display_name || props.review.reviewer.username || t('reviews.anonymous'))
const avatar = computed(() => avatarImageUrl(props.review.reviewer.avatar_url, 'w92'))
const statusLabel = computed(() => (props.status === 'pending' ? t('reviews.pending') : props.status === 'rejected' ? t('reviews.rejected') : null))
</script>
