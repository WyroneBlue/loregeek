<template>
    <section v-if="titles.length > 0" class="flex flex-col gap-3" :aria-labelledby="headingId" data-testid="related-titles">
        <div class="flex items-baseline justify-between gap-3">
            <h2 :id="headingId" class="type-display text-[1.375rem] leading-none text-fg desktop:text-[1.625rem]">{{ $t('titlePage.related.heading') }}</h2>
            <span class="text-meta text-fg-muted">{{ $t('titlePage.related.reason') }}</span>
        </div>
        <ul class="grid grid-cols-4 gap-2.5">
            <li v-for="title in titles" :key="title.slug">
                <NuxtLink :to="`/title/${title.slug}`" class="group flex min-h-11 flex-col gap-1.5 rounded-control-inner">
                    <span class="block aspect-[2/3] overflow-hidden rounded-poster bg-surface-2 desktop:aspect-[173/170]">
                        <img
                            v-if="title.poster_url"
                            :src="title.poster_url"
                            alt=""
                            loading="lazy"
                            decoding="async"
                            class="size-full object-cover"
                            @error="hideBrokenImage"
                        >
                    </span>
                    <span class="line-clamp-2 text-xs font-medium text-fg-2 group-hover:text-fg">{{ title.title }}</span>
                </NuxtLink>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
defineProps<{
    titles: ReadonlyArray<{ slug: string, title: string, poster_url?: string | null }>
}>()

const headingId = `related-${useId()}`
</script>
