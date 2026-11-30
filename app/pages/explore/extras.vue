<template>
    <!-- Easter eggs (kYhDT / CZjH4). The collectibles per set (the
         admin's list, stores/collectibles.ts): a found one is named with its
         date, one that is still hidden is only a "?", never where it is (it
         hides somewhere else every day). Counts come from the extras store
         (local for guests, easter_egg_discoveries for accounts). -->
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

        <section
            v-for="group in groups"
            :key="group.key"
            class="flex flex-col gap-4"
            :aria-labelledby="`${uid}-set-${group.key}`"
            :data-testid="`extras-set-${group.key}`"
        >
            <div class="flex items-baseline justify-between gap-3">
                <h2 :id="`${uid}-set-${group.key}`" class="type-display text-[1.5rem] leading-none text-fg desktop:text-[1.875rem]">{{ group.title }}</h2>
                <p class="text-meta text-fg-muted desktop:text-sm" :data-testid="`extras-count-${group.key}`">
                    {{ $t('extras.stonesCount', { found: group.found, total: group.items.length }) }}
                </p>
            </div>
            <ul class="grid grid-cols-3 gap-2.5 desktop:grid-cols-6 desktop:gap-3">
                <li
                    v-for="item in group.items"
                    :key="item.code"
                    :class="[
                        'flex flex-col items-center gap-2 rounded-card border bg-surface px-2 py-4 text-center desktop:gap-2.5 desktop:py-5',
                        item.found ? 'border-(--item)' : 'border-transparent',
                    ]"
                    :style="{ '--item': item.colour }"
                    :data-testid="`extras-item-${item.code}`"
                    :data-found="item.found"
                >
                    <span :class="['flex size-13 items-center justify-center rounded-full desktop:size-16', item.found ? 'bg-(--item)/15' : 'bg-surface-2']">
                        <component :is="group.icon" v-if="item.found" class="size-6.5 text-(--item) desktop:size-7.5" aria-hidden="true" />
                        <Lock v-else class="size-6.5 text-fg-muted desktop:size-7.5" aria-hidden="true" />
                    </span>
                    <span :class="['font-poster text-lg leading-none font-extrabold uppercase desktop:text-[1.375rem]', item.found ? 'text-fg' : 'text-fg-muted']">
                        {{ item.found ? item.name : $t('extras.unknownName') }}
                    </span>
                    <span class="text-xs text-fg-muted desktop:text-meta">
                        {{ item.found ? $t('extras.foundOn', { date: item.date }) : $t('extras.notFoundStatus') }}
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

        <p class="text-meta text-fg-muted desktop:text-sm" data-testid="extras-footnote">
            <template v-if="snapSetStarted">{{ $t('extras.snapHint') }}{{ ' ' }}</template>{{ $t('extras.footnote') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronLeft, Eye, Gem, Glasses, Lock, Sparkles, Zap } from 'lucide-vue-next'
import { SNAP_SET } from '#shared/catalog/collectibles'
import { badges } from '~/data/catalog'

const { t, te } = useI18n()
const { formatDate } = useFormat()
const settings = useSettingsStore()
const extras = useExtrasStore()
const collectibles = useCollectiblesStore()
const uid = useId()

useHead({ title: () => t('extras.title') })

/** "25 nov": day and short month, without the trailing dot some languages add. */
function shortDate(value: string): string {
    return formatDate(value, { day: 'numeric', month: 'short' }).replace(/\.$/, '')
}

/** XP of the badge The Watcher earns (from its rule data, never hardcoded in the copy). */
const WATCHER_BADGE_XP = badges.find(badge => badge.rule.type === 'easter_egg' && badge.rule.code === 'the_watcher')?.xp ?? 0

/** Key of the group for sets that have no heading of their own (extras.sets.<set>). */
const OTHER_GROUP = 'other'

/**
 * The collectibles per set, in the admin's order. A set with a heading in
 * the locale files (extras.sets.<set>) is a group of its own; the others
 * share one group, so a single item never gives itself away in a heading.
 */
const groups = computed(() => {
    const out: Array<{ key: string, title: string, icon: typeof Gem, found: number, items: Array<{ code: string, colour: string, name: string, found: boolean, date: string }> }> = []
    for (const entry of collectibles.sets) {
        const named = te(`extras.sets.${entry.set}`)
        const key = named ? entry.set : OTHER_GROUP
        let group = out.find(candidate => candidate.key === key)
        if (!group) {
            group = { key, title: '', icon: entry.set === SNAP_SET ? Gem : Sparkles, found: 0, items: [] }
            out.push(group)
        }
        for (const item of entry.items) {
            const found = extras.discovery(item.code)
            if (found) group.found++
            group.items.push({ code: item.code, colour: item.colour, name: collectibles.name(item), found: found !== null, date: found ? shortDate(found.foundAt) : '' })
        }
    }
    // A set is only named once something in it has been found.
    for (const group of out) group.title = t(group.found > 0 || group.key === OTHER_GROUP ? `extras.sets.${group.key}` : 'extras.setHidden')
    return out
})

/** The reward for a full set is only mentioned once its first item has been found. */
const snapSetStarted = computed(() => collectibles.sets.some(entry => entry.set === SNAP_SET && entry.items.some(item => extras.discovery(item.code) !== null)))

const others = computed(() => {
    const watcher = extras.discovery('the_watcher')
    const stanLee = extras.discovery('stan_lee')
    const snap = extras.discovery('snap')
    const rows = [
        {
            code: 'the_watcher',
            icon: watcher ? Eye : Lock,
            name: watcher ? t('easterEggs.watcher') : t('extras.unknownName'),
            found: watcher !== null,
            text: watcher ? t('extras.watcherFound', { xp: WATCHER_BADGE_XP }) : t('extras.notFoundStatus'),
        },
        {
            code: 'stan_lee',
            icon: stanLee ? Glasses : Lock,
            name: stanLee ? t('easterEggs.stanLee') : t('extras.unknownName'),
            found: stanLee !== null,
            text: stanLee ? t('extras.stanLeeFound', { n: stanLee.count }) : t('extras.notFoundStatus'),
        },
    ]
    // The Snap only appears once it happened; before that it stays a surprise.
    if (snap) rows.push({ code: 'snap', icon: Zap, name: t('easterEggs.snap'), found: true, text: t('extras.snapFound', { date: shortDate(snap.foundAt) }) })
    return rows
})
</script>
