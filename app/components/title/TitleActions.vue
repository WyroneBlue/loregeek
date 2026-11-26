<template>
    <!-- Status block of a released title. One primary action per state:
         open/queued/skipped -> "Markeer als gezien" (Fg5Ht, QXBPz);
         watched -> "Volgende: …" with "Markeer als niet gezien" (G5tCIq, lgn8O). -->
    <div class="flex flex-col gap-2.5" data-testid="title-actions" :data-state="status">
        <template v-if="status === 'watched'">
            <div class="flex items-center gap-3 rounded-card border border-watched bg-surface py-3 ps-4 pe-2 desktop:max-w-[45rem]">
                <span class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-watched text-bg" aria-hidden="true">
                    <Check class="size-4" stroke-width="2.5" />
                </span>
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span class="text-ui font-semibold text-fg">{{ $t('titlePage.actions.watched') }}</span>
                    <span v-if="watchedOn" class="text-meta text-fg-muted">{{ $t('titlePage.actions.watchedOn', { date: watchedOn }) }}</span>
                </span>
                <UiButton variant="ghost" size="sm" class="px-2.5 text-accent!" data-testid="unwatch" @click="$emit('set', 'open')">
                    {{ $t('titlePage.actions.unwatch') }}
                </UiButton>
            </div>
            <NuxtLink
                v-if="next"
                :to="`/title/${next.slug}`"
                class="inline-flex min-h-11 items-center gap-1.5 self-start rounded-control-inner text-sm font-semibold text-accent hover:text-accent-hover desktop:text-ui"
                data-testid="next-title"
            >
                {{ $t('titlePage.actions.next', { title: next.title }) }}
                <ArrowRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            </NuxtLink>
        </template>

        <template v-else>
            <div class="flex flex-col gap-2.5 desktop:flex-row desktop:flex-wrap desktop:items-center desktop:gap-3">
                <UiButton class="desktop:px-5" :block="!isDesktop" data-testid="mark-watched" @click="$emit('set', 'watched')">
                    {{ seasonNumber ? $t('titlePage.season.markWatched', { n: seasonNumber }) : $t('titlePage.actions.markWatched') }}
                </UiButton>
                <div class="grid grid-cols-2 gap-2 desktop:flex desktop:gap-3">
                    <button
                        v-for="option in toggles"
                        :key="option.status"
                        type="button"
                        :aria-pressed="status === option.status"
                        :class="[
                            'inline-flex h-12 items-center justify-center gap-2 rounded-control border px-4.5 text-sm font-semibold transition-colors duration-150 desktop:text-ui',
                            status === option.status
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-border-strong bg-surface text-fg hover:bg-surface-hover',
                        ]"
                        :data-testid="`toggle-${option.status}`"
                        @click="$emit('set', status === option.status ? 'open' : option.status)"
                    >
                        <component :is="option.icon" class="size-4.5 shrink-0" aria-hidden="true" />
                        {{ status === option.status ? option.activeLabel : option.label }}
                    </button>
                </div>
                <slot name="inline" />
            </div>
            <p class="text-meta text-fg-muted desktop:text-sm">
                {{ seasonNumber ? $t('titlePage.season.hint') : $t('titlePage.actions.skipHint') }}
            </p>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowRight, Bookmark, Check, SkipForward } from 'lucide-vue-next'

defineProps<{
    status: TitleStatus
    /** Formatted date of the watched tick ("24 november"), if known. */
    watchedOn?: string | null
    /** Season number for series seasons ("Markeer seizoen 1 als gezien"). */
    seasonNumber?: number | null
    /** The next title to watch after this one. */
    next?: { slug: string, title: string } | null
}>()

defineEmits<{ set: [status: TitleStatus] }>()

const { t } = useI18n()
const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)

const toggles = computed(() => [
    { status: 'queued' as const, icon: Bookmark, label: t('titlePage.actions.queue'), activeLabel: t('titlePage.actions.queued') },
    { status: 'skipped' as const, icon: SkipForward, label: t('titlePage.actions.skip'), activeLabel: t('titlePage.actions.skipped') },
])
</script>
