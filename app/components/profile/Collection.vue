<template>
    <!-- "Je collectie": every title of the mode as a poster; watched ones in
         full colour, the rest dimmed (sYP7n 5 x 2, t7WkIb 6 x 3). -->
    <section class="flex flex-col gap-4" :aria-labelledby="headingId" data-testid="profile-collection">
        <div class="flex items-baseline justify-between gap-3">
            <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('profile.collection') }}</h2>
            <p class="text-base font-medium tabular-nums text-fg-2" data-testid="collection-count">{{ $t('profile.countOf', { count: watched, total: items.length }) }}</p>
        </div>
        <ul class="grid grid-cols-5 gap-2 desktop:grid-cols-6 desktop:gap-2.5">
            <li
                v-for="(item, index) in items"
                :key="item.title.slug"
                :class="[!expanded && index >= DESKTOP_COUNT && 'hidden', !expanded && index >= MOBILE_COUNT && index < DESKTOP_COUNT && 'hidden desktop:block']"
                :data-slug="item.title.slug"
                :data-watched="item.watched"
            >
                <NuxtLink
                    :to="`/title/${item.title.slug}`"
                    class="block rounded-poster"
                    :aria-label="$t(item.watched ? 'profile.posterWatched' : 'profile.posterOpen', { title: item.title.title })"
                >
                    <UiPoster :src="item.title.poster_url" alt="" size="fill" :class="!item.watched && 'opacity-30'" />
                </NuxtLink>
            </li>
        </ul>
        <p class="hidden text-sm text-fg-muted desktop:block">{{ $t('profile.collectionNote') }}</p>
        <button
            v-if="items.length > MOBILE_COUNT"
            type="button"
            :class="['inline-flex min-h-11 items-center gap-1.5 self-start text-base font-semibold text-accent hover:text-accent-hover', items.length <= DESKTOP_COUNT && 'desktop:hidden']"
            :aria-expanded="expanded"
            data-testid="collection-toggle"
            @click="expanded = !expanded"
        >
            {{ expanded ? $t('profile.showLess') : $t('profile.showAll', { total: items.length }) }}
            <ArrowRight v-if="!expanded" class="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </button>
    </section>
</template>

<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import type { CollectionItem } from '~/composables/useProfileOverview'

const props = defineProps<{ items: readonly CollectionItem[] }>()

const MOBILE_COUNT = 10
const DESKTOP_COUNT = 18

const headingId = `profile-collection-${useId()}`
const expanded = ref(false)
const watched = computed(() => props.items.filter(item => item.watched).length)
</script>
