<template>
    <!-- Verborgen extra's (kYhDT / CZjH4). Found extras are named with a date;
         unfound ones only get a spoiler-safe hint about where to look. Counts
         come from the extras store (local for guests, easter_egg_discoveries
         for accounts). -->
    <div class="flex flex-col gap-6 pb-8 desktop:pt-8 desktop:pb-16" data-testid="extras-page">
        <NuxtLink
            to="/explore"
            class="hidden min-h-11 w-fit items-center gap-1.5 text-sm text-fg-2 hover:text-fg desktop:inline-flex"
            data-testid="extras-breadcrumb"
        >
            <ChevronLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('extras.breadcrumb') }}
        </NuxtLink>

        <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:ms-0 desktop:h-auto desktop:flex-col desktop:items-start desktop:gap-2 desktop:pt-0">
            <UiIconButton class="desktop:hidden" :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
            <h1 class="type-display text-[1.875rem] leading-none text-fg tablet:text-title desktop:text-[3.5rem]">{{ $t('extras.title') }}</h1>
            <p class="hidden text-base text-fg-2 desktop:block" data-testid="extras-intro-desktop">{{ $t('extras.intro') }}</p>
        </header>

        <p class="text-ui text-fg-2 desktop:hidden" data-testid="extras-intro">{{ $t('extras.intro') }}</p>

        <p v-if="!settings.hiddenExtras" class="flex flex-wrap items-center gap-x-2 rounded-card bg-surface px-4 py-3 text-sm text-fg-2" data-testid="extras-off">
            {{ $t('extras.off') }}
            <NuxtLink to="/settings" class="inline-flex min-h-11 items-center font-semibold text-accent hover:text-accent-hover">{{ $t('extras.settingsLink') }}</NuxtLink>
        </p>

        <section class="flex flex-col gap-4" :aria-labelledby="`${uid}-stones`">
            <div class="flex items-baseline justify-between gap-3">
                <h2 :id="`${uid}-stones`" class="type-display text-[1.5rem] leading-none text-fg desktop:text-[1.875rem]">{{ $t('extras.stonesHeading') }}</h2>
                <p class="text-meta text-fg-muted desktop:text-sm" data-testid="extras-stone-count">
                    {{ $t('extras.stonesCount', { found: counts.stonesFound, total: counts.stonesTotal }) }}
                </p>
            </div>
            <ul class="grid grid-cols-3 gap-2.5 desktop:grid-cols-6 desktop:gap-3">
                <li
                    v-for="stone in stones"
                    :key="stone.code"
                    :class="[
                        'flex flex-col items-center gap-2 rounded-card border bg-surface px-2 py-4 text-center desktop:gap-2.5 desktop:py-5',
                        stone.found ? STONE_STYLE[stone.code].border : 'border-transparent',
                    ]"
                    :data-testid="`extras-stone-${stone.code}`"
                    :data-found="stone.found"
                >
                    <span :class="['flex size-13 items-center justify-center rounded-full desktop:size-16', stone.found ? STONE_STYLE[stone.code].bg : 'bg-surface-2']">
                        <Gem v-if="stone.found" :class="['size-6.5 desktop:size-7.5', STONE_STYLE[stone.code].text]" aria-hidden="true" />
                        <Lock v-else class="size-6.5 text-fg-muted desktop:size-7.5" aria-hidden="true" />
                    </span>
                    <span :class="['font-poster text-lg leading-none font-extrabold uppercase desktop:text-[1.375rem]', stone.found ? 'text-fg' : 'text-fg-muted']">
                        {{ stone.found ? $t(`extras.stones.${stone.code}.short`) : $t('extras.unknownName') }}
                        <span v-if="!stone.found" class="sr-only">{{ $t('extras.notFoundStatus') }}</span>
                    </span>
                    <span class="text-xs text-fg-muted desktop:text-meta">
                        {{ stone.found ? $t('extras.foundOn', { date: stone.date }) : $t(`extras.stones.${stone.code}.hint`) }}
                    </span>
                </li>
            </ul>
        </section>

        <section class="flex flex-col gap-2 desktop:gap-3" :aria-labelledby="`${uid}-others`">
            <h2 :id="`${uid}-others`" class="type-display text-[1.5rem] leading-none text-fg desktop:text-[1.875rem]">{{ $t('extras.othersHeading') }}</h2>
            <ul class="flex flex-col desktop:flex-row desktop:gap-3">
                <li
                    v-for="row in others"
                    :key="row.code"
                    class="flex items-center gap-3 border-b border-border py-3.5 desktop:flex-1 desktop:gap-3.5 desktop:rounded-card desktop:border-0 desktop:bg-surface desktop:p-5"
                    :data-testid="`extras-row-${row.code}`"
                    :data-found="row.found"
                >
                    <component :is="row.icon" :class="['size-5.5 shrink-0 desktop:size-6', row.found ? 'text-accent' : 'text-fg-muted']" aria-hidden="true" />
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span class="text-[0.9375rem] font-semibold text-fg desktop:text-base">{{ row.name }}</span>
                        <span class="text-meta text-fg-muted desktop:text-sm">{{ row.text }}</span>
                    </span>
                </li>
            </ul>
        </section>

        <p class="text-meta text-fg-muted desktop:text-sm" data-testid="extras-footnote">{{ $t('extras.footnote') }}</p>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronLeft, Eye, Gem, Glasses, Lock, Zap } from 'lucide-vue-next'
import { STONE_CODES } from '#shared/catalog'
import { STONE_STYLE } from '~/composables/useEasterEggs'
import { badges } from '~/data/catalog'

const { t } = useI18n()
const { formatDate } = useFormat()
const settings = useSettingsStore()
const extras = useExtrasStore()
const uid = useId()

useHead({ title: () => t('extras.title') })

const counts = computed(() => extras.counts)

/** "25 nov": day and short month, without the trailing dot some languages add. */
function shortDate(value: string): string {
    return formatDate(value, { day: 'numeric', month: 'short' }).replace(/\.$/, '')
}

/** XP of the badge The Watcher earns (from its rule data, never hardcoded in the copy). */
const WATCHER_BADGE_XP = badges.find(badge => badge.rule.type === 'easter_egg' && badge.rule.code === 'the_watcher')?.xp ?? 0

const stones = computed(() => STONE_CODES.map((code) => {
    const found = extras.discovery(code)
    return { code, found: found !== null, date: found ? shortDate(found.foundAt) : '' }
}))

const others = computed(() => {
    const watcher = extras.discovery('the_watcher')
    const stanLee = extras.discovery('stan_lee')
    const snap = extras.discovery('snap')
    const rows = [
        {
            code: 'the_watcher',
            icon: Eye,
            name: t('easterEggs.watcher'),
            found: watcher !== null,
            text: watcher ? t('extras.watcherFound', { xp: WATCHER_BADGE_XP }) : t('extras.watcherHint'),
        },
        {
            code: 'stan_lee',
            icon: Glasses,
            name: t('easterEggs.stanLee'),
            found: stanLee !== null,
            text: stanLee ? t('extras.stanLeeFound', { n: stanLee.count }) : t('extras.stanLeeHint'),
        },
    ]
    // The Snap only appears once it happened; before that it stays a surprise.
    if (snap) rows.push({ code: 'snap', icon: Zap, name: t('easterEggs.snap'), found: true, text: t('extras.snapFound', { date: shortDate(snap.foundAt) }) })
    return rows
})
</script>
