<template>
    <!-- "Laatst gezien" (t7WkIb, desktop only): the three latest watched titles. -->
    <section class="flex flex-col gap-4" :aria-labelledby="headingId" data-testid="profile-recent">
        <h2 :id="headingId" class="type-display text-[2.5rem] leading-none text-fg">{{ $t('profile.recent') }}</h2>
        <ul v-if="items.length" class="flex flex-col gap-4">
            <li v-for="item in items" :key="item.title.slug">
                <UiListRow :title="item.title.title" :meta="formatRelativeDays(item.at)" :to="`/title/${item.title.slug}`">
                    <template #leading>
                        <UiPoster :src="item.title.poster_url" alt="" size="row" />
                    </template>
                    <template #trailing>
                        <span class="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-watched text-bg">
                            <Check class="size-4.5" stroke-width="3" aria-hidden="true" />
                            <span class="sr-only">{{ $t('profile.watched') }}</span>
                        </span>
                    </template>
                </UiListRow>
            </li>
        </ul>
        <p v-else class="text-ui text-fg-muted">{{ $t('profile.recentEmpty') }}</p>
    </section>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import type { RecentItem } from '~/composables/useProfileOverview'

defineProps<{ items: readonly RecentItem[] }>()
const { formatRelativeDays } = useFormat()
const headingId = `profile-recent-${useId()}`
</script>
