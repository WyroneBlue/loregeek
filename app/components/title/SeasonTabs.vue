<template>
    <!-- Seasons of one series (series_key); each season is its own title and
         is marked separately. Links, so every season has its own URL. -->
    <nav :aria-label="$t('titlePage.season.tabs')" data-testid="season-tabs">
        <ul class="flex gap-0.5 rounded-control bg-surface-2 p-0.75">
            <li v-for="season in seasons" :key="season.slug" class="flex flex-1">
                <NuxtLink
                    :to="`/title/${season.slug}`"
                    replace
                    :aria-current="season.slug === current ? 'page' : undefined"
                    :class="[
                        'flex h-11 flex-1 items-center justify-center rounded-control-inner border px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150',
                        season.slug === current ? 'border-border bg-surface text-fg' : 'border-transparent text-fg-muted hover:text-fg-2',
                    ]"
                >
                    {{ $t('titlePage.season.label', { n: season.season_number }) }}
                </NuxtLink>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
defineProps<{
    seasons: ReadonlyArray<{ slug: string, season_number: number }>
    current: string
}>()
</script>
