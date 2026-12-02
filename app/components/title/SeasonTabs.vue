<template>
    <!-- Seasons of one series (series_key); each season is its own title and
         is marked separately. Links, so every season has its own URL.
         Many seasons (Agents of S.H.I.E.L.D.: 7) do not fit a phone: the row
         then scrolls sideways edge to edge instead of widening the page. -->
    <nav
        ref="scroller"
        :aria-label="$t('titlePage.season.tabs')"
        class="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] tablet:mx-0 tablet:px-0"
        data-testid="season-tabs"
    >
        <ul class="flex w-max min-w-full gap-0.5 rounded-control bg-surface-2 p-0.75">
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
const props = defineProps<{
    seasons: ReadonlyArray<{ slug: string, season_number: number }>
    current: string
}>()

const scroller = ref<HTMLElement | null>(null)

// Keep the current season in view when the row scrolls (later seasons sit off-screen on a phone).
function revealCurrent() {
    const row = scroller.value
    const active = row?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!row || !active || row.scrollWidth <= row.clientWidth) return
    const rowBox = row.getBoundingClientRect()
    const activeBox = active.getBoundingClientRect()
    row.scrollLeft += activeBox.left + activeBox.width / 2 - (rowBox.left + rowBox.width / 2)
}

onMounted(revealCurrent)
watch(() => props.current, () => nextTick(revealCurrent))
</script>
