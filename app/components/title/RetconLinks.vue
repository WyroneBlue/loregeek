<template>
    <!-- "Aangepast door" / "Past aan" inside the "Later aangepast" card (pjXj4 /
         CxuNm). Only links where both titles are watched (visibleRetconLinks). -->
    <div v-if="groups.length > 0" class="flex flex-col gap-3" data-testid="retcon-links">
        <div v-for="group in groups" :key="group.key" class="flex flex-col gap-2" :data-testid="`retcon-${group.key}`">
            <h3 class="text-[0.6875rem] font-semibold tracking-wider text-fg-muted uppercase">{{ group.heading }}</h3>
            <ul class="flex flex-col gap-3">
                <li v-for="item in group.items" :key="item.slug" class="flex flex-col gap-2">
                    <NuxtLink
                        :to="`/title/${item.slug}`"
                        class="flex min-h-11 items-center gap-3 rounded-control bg-surface-2 p-2 transition-colors duration-150 hover:bg-surface-hover"
                        :aria-label="$t('components.retconLinks.link', { title: item.title })"
                        data-testid="retcon-link"
                    >
                        <span class="w-9 shrink-0"><UiPoster :src="item.poster" alt="" size="fill" /></span>
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span class="truncate text-ui font-semibold text-fg">{{ item.title }}</span>
                            <span class="text-meta text-fg-muted">{{ item.meta }}</span>
                        </span>
                        <ChevronRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </NuxtLink>
                    <p class="text-sm text-fg-2">{{ item.description }}</p>
                </li>
            </ul>
        </div>
        <p class="text-meta text-fg-muted">{{ $t('components.retconLinks.seen') }}</p>
    </div>
</template>

<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { retconLinkKey, visibleRetconLinks } from '#shared/catalog'
import type { Retcon } from '#shared/schemas'
import { retcons } from '~/data/catalog'

const props = defineProps<{ slug: string }>()

const { t, te } = useI18n()
const catalog = useCatalogStore()
const progress = useProgressStore()

const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

function lookup(slug: string) {
    return catalog.title(slug) ?? catalog.multiverse.find(title => title.slug === slug)
}

function itemFor(link: Retcon, other: string) {
    const title = lookup(other)
    const key = `components.retconLinks.items.${retconLinkKey(link)}`
    const parts = [title ? t(typeLabelKey(title.type)) : null, title?.release_date.slice(0, 4) ?? null, t(`components.retconLinks.types.${link.retcon_type}`)]
    return {
        slug: other,
        title: title?.title ?? other,
        poster: title?.poster_url ?? null,
        meta: parts.filter(Boolean).join(' · '),
        // The data text is Dutch; the translated text is the normal case.
        description: te(key) ? t(key) : link.description,
    }
}

const groups = computed(() => {
    const { changedBy, changes } = visibleRetconLinks(props.slug, retcons, watched.value)
    return [
        { key: 'changed-by', heading: t('components.retconLinks.changedBy'), items: changedBy.map(link => itemFor(link, link.source_slug)) },
        { key: 'changes', heading: t('components.retconLinks.changes'), items: changes.map(link => itemFor(link, link.affected_slug)) },
    ].filter(group => group.items.length > 0)
})
</script>
