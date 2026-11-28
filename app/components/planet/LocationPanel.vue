<template>
    <!-- Location panel (o782P / gdXg9 posters, zsPX2 / f4RRnq rows). The
         spoiler-free base text always shows; the extended text only once
         spoiler_after_slug is watched or the spoiler filter is off. "Toch
         tonen" reveals it for this panel only. Hidden text is never in the DOM.
         Name lock (uTVdg rule 9): the heading shows "Verborgen plek" and the
         neutral locked text replaces even the base text, until "Toch tonen"
         reveals the name, the text and the world at once. -->
    <section
        data-zoomable
        :aria-labelledby="headingId"
        :class="[
            'flex flex-col gap-3 bg-bg-raised desktop:gap-5',
            asPage
                ? 'rounded-sheet border border-border p-5 desktop:p-6'
                : 'max-h-[min(60dvh,32rem)] overflow-y-auto rounded-t-sheet border-t border-border px-5 pt-2.5 pb-4 tablet:px-8 tablet:pb-7 desktop:max-h-[calc(100dvh-8.75rem)] desktop:rounded-sheet desktop:border desktop:border-border desktop:p-6',
        ]"
        data-testid="location-panel"
        :data-variant="variant"
    >
        <div v-if="!asPage" class="flex justify-center desktop:hidden" aria-hidden="true">
            <div class="h-1 w-9 rounded-full bg-border-strong" />
        </div>
        <div class="flex items-end justify-between gap-2 desktop:items-start">
            <div class="flex min-w-0 flex-col gap-0.5 desktop:gap-1">
                <component
                    :is="headingTag"
                    :id="headingId"
                    ref="headingEl"
                    tabindex="-1"
                    class="type-display text-title leading-none text-balance text-fg focus:outline-none desktop:text-[3.25rem]"
                    data-testid="location-heading"
                >
                    {{ showLocked ? hiddenLabel : locationLabel(location, t) }}
                </component>
                <p class="text-meta font-medium text-fg-2 desktop:text-sm">{{ meta }}</p>
            </div>
            <!-- An action at the end of the head ("Hele aarde" on the globe). -->
            <slot name="head-end" />
            <UiIconButton v-if="closable" :icon="X" :label="$t('location.close')" size="md" class="-me-2 shrink-0" @click="$emit('close')" />
            <!-- The location screen: the panel folds to its head (a chevron on touch, the panel icon on desktop). -->
            <button
                v-if="collapsible"
                type="button"
                class="-me-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control-inner text-fg-2 transition-colors duration-150 hover:bg-surface hover:text-fg"
                :aria-expanded="!collapsed"
                :aria-controls="bodyId"
                :aria-label="collapsed ? $t('location.infoShow') : $t('location.infoHide')"
                :title="collapsed ? $t('location.infoShow') : $t('location.infoHide')"
                data-testid="location-panel-toggle"
                @click="collapsed = !collapsed"
            >
                <component :is="collapsed ? ChevronUp : ChevronDown" class="size-5 desktop:hidden" aria-hidden="true" />
                <component :is="collapsed ? PanelRightOpen : PanelRightClose" class="hidden size-5 desktop:block rtl:-scale-x-100" aria-hidden="true" />
            </button>
        </div>

        <!-- Everything below the head; folded away while collapsed (the head keeps the name, type and counts). -->
        <div v-show="!collapsed" :id="bodyId" class="contents" data-testid="location-panel-body">
        <template v-if="showLocked">
            <p class="text-sm text-fg-2 desktop:text-[0.9375rem]" data-testid="location-locked-text">{{ lockedText }}</p>
            <div class="flex items-center">
                <button
                    type="button"
                    class="-my-2 inline-flex min-h-11 items-center text-meta font-semibold text-accent hover:text-accent-hover"
                    data-testid="location-reveal"
                    @click="revealed = true"
                >
                    {{ $t('location.reveal') }}
                </button>
            </div>
        </template>
        <template v-else>
            <p class="text-sm text-fg-2 desktop:text-[0.9375rem]" data-testid="location-safe">{{ texts.safe }}</p>
            <p v-if="extended" class="text-sm text-fg-2 desktop:text-[0.9375rem]" data-testid="location-extended">{{ extended }}</p>
            <div v-else-if="hiddenBy" class="flex items-center gap-2" data-testid="location-hidden">
                <EyeOff class="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
                <p class="flex-1 text-meta text-fg-muted" data-testid="location-hidden-text">{{ lockText }}</p>
                <button
                    type="button"
                    class="-my-2 inline-flex min-h-11 items-center text-meta font-semibold text-accent hover:text-accent-hover"
                    data-testid="location-reveal"
                    @click="revealed = true"
                >
                    {{ $t('location.reveal') }}
                </button>
            </div>
        </template>

        <!-- Werelden: posters (5 per row on mobile, 4 on desktop). -->
        <ul v-if="variant === 'posters' && titles.length > 0" class="grid grid-cols-5 gap-2 desktop:grid-cols-4" :aria-label="$t('location.posters')">
            <li v-for="title in titles" :key="title.slug">
                <NuxtLink :to="`/title/${title.slug}`" class="block rounded-poster" :aria-label="title.slug === originSlug ? `${title.title}, ${$t('location.cameFrom')}` : title.title" :data-origin="title.slug === originSlug ? 'true' : undefined">
                    <UiPoster :src="title.poster_url" alt="" size="fill" />
                </NuxtLink>
            </li>
        </ul>

        <!-- Aarde: rows with a watched toggle. -->
        <template v-else-if="variant === 'rows' && titles.length > 0">
            <ul class="flex flex-col" :aria-label="$t('location.posters')">
                <li v-for="title in shownRows" :key="title.slug" class="flex items-center gap-3 py-1">
                    <NuxtLink :to="`/title/${title.slug}`" class="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control-inner">
                        <span class="w-9 shrink-0"><UiPoster :src="title.poster_url" alt="" size="fill" /></span>
                        <span class="flex min-w-0 flex-col">
                            <span class="truncate text-[0.9375rem] font-semibold text-fg">{{ title.title }}</span>
                            <span class="text-meta text-fg-muted">{{ rowMeta(title) }}</span>
                        </span>
                    </NuxtLink>
                    <UiStatusCheck :status="progress.statusOf(title.slug)" :title="title.title" @toggle="toggle(title)" />
                </li>
            </ul>
            <UiButton v-if="titles.length > rowLimit" variant="ghost" block @click="showAllRows = !showAllRows">
                {{ showAllRows ? $t('location.showLess') : $t('location.showAll', { n: titles.length }) }}
            </UiButton>
        </template>

        <UiEmptyState
            v-else-if="allTitles.length === 0"
            :icon="Film"
            :title="$t('location.noTitles')"
            heading-tag="h3"
            size="sm"
            data-testid="location-empty"
        />

        <!-- Later titles are only counted, never named (no names, no posters). -->
        <p v-if="hiddenCount > 0" class="text-meta text-fg-muted" data-testid="location-later">{{ $t('location.laterTitles', { n: hiddenCount }, hiddenCount) }}</p>
        </div>
    </section>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, EyeOff, Film, PanelRightClose, PanelRightOpen, X } from 'lucide-vue-next'
import { isOriginOf, locationLockPhase, locationTexts, splitLocationTitles } from '#shared/catalog'
import type { Location, McuTitle } from '#shared/schemas'
import { locationLabel } from '~/utils/locationScreen'

const props = withDefaults(defineProps<{
    location: Location
    variant?: 'posters' | 'rows'
    /** The title the screen was opened from (?from=); only counts when this place lists it. */
    fromSlug?: string | null
    /** The name lock holds (isNameLocked): "Verborgen plek" and the neutral text until revealed. */
    nameLocked?: boolean
    /** "Verborgen plek" or "Verborgen plek 2" while the name is locked. */
    hiddenLabel?: string
    /** Shows the × (Werelden). Temporary: removed with Werelden in phase 6. */
    closable?: boolean
    headingTag?: 'h1' | 'h2'
    /** The panel is the page (no WebGL): no drag handle, no height cap. */
    asPage?: boolean
    /** Shows the fold toggle (the location screen); `v-model:collapsed` holds the state. */
    collapsible?: boolean
}>(), { variant: 'posters', fromSlug: null, nameLocked: false, hiddenLabel: '', closable: true, headingTag: 'h2', asPage: false, collapsible: false })

/** "Toch tonen" for this panel: reveals the extended text and, while locked, the name and the world. */
const revealed = defineModel<boolean>('revealed', { default: false })
/** Folded to its head (only with `collapsible`). */
const collapsed = defineModel<boolean>('collapsed', { default: false })

defineEmits<{ close: [] }>()

const { t } = useI18n()
const catalog = useCatalogStore()
const progress = useProgressStore()
const settings = useSettingsStore()
const toast = useToast()
const { width } = useViewport()
const headingId = `location-${useId()}`
const bodyId = `${headingId}-body`
const headingEl = ref<HTMLElement | null>(null)

const showAllRows = ref(false)
watch(() => props.location.id, () => {
    revealed.value = false
    showAllRows.value = false
})

const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

const texts = computed(() => locationTexts(props.location, { watched: watched.value, spoilerFilterOn: settings.spoilerFilter }))
const extended = computed(() => texts.value.extended ?? (revealed.value ? props.location.description : null))

/** The name lock is showing (not yet revealed in this panel). */
const showLocked = computed(() => props.nameLocked && !revealed.value)

// The lock never names the title that unlocks the text, only its phase.
const hiddenBy = computed(() => props.location.spoiler_after_slug)
const lockPhase = computed(() => locationLockPhase(props.location, slug => catalog.title(slug)?.phase ?? null))
const lockText = computed(() => (lockPhase.value === null
    ? t('location.hiddenMoreOther')
    : t('location.hiddenMore', { phase: lockPhase.value })))
/** Replaces the base text while the name is locked: it may describe the name. */
const lockedText = computed(() => (lockPhase.value === null
    ? t('location.lockedTextOther')
    : t('location.lockedText', { phase: lockPhase.value })))

/** Earth-616 titles at this place, in story order (multiverse titles are not in the catalogue). */
const allTitles = computed<McuTitle[]>(() =>
    props.location.title_slugs
        .map(slug => catalog.title(slug))
        .filter((title): title is McuTitle => Boolean(title))
        .sort((a, b) => a.chronology_index - b.chronology_index),
)

/** "Hier ben je" (next up, from the jump-in anchor when there is one): visible by name, never in "+N latere titels". */
const here = useHereSlug()
/** The origin title (?from=) is always listed, but only when this place really lists it. */
const originSlug = computed(() => (isOriginOf(props.fromSlug, props.location) ? props.fromSlug : null))
const split = computed(() => splitLocationTitles(allTitles.value, {
    watched: watched.value,
    spoilerFilterOn: settings.spoilerFilter,
    hereSlug: here.value,
    ...(originSlug.value ? { fromSlug: originSlug.value } : {}),
}))
/** Titles shown by name and poster; the rest is just "+N latere titels". */
const titles = computed(() => split.value.visible)
const hiddenCount = computed(() => split.value.hidden)

const watchedCount = computed(() => allTitles.value.filter(title => watched.value.has(title.slug)).length)

const meta = computed(() => t('location.meta', {
    type: t(`location.type_${props.location.type}`),
    titles: t('location.titles', { n: allTitles.value.length }, allTitles.value.length),
    watched: t('location.watched', { n: watchedCount.value }),
}))

const rowLimit = computed(() => (width.value >= 1200 ? 5 : 3))
const shownRows = computed(() => (showAllRows.value ? titles.value : titles.value.slice(0, rowLimit.value)))

function rowMeta(title: McuTitle): string {
    const parts = [title.release_date.slice(0, 4), t(typeLabelKey(title.type))]
    if (title.slug === originSlug.value) parts.push(t('location.cameFrom'))
    return parts.join(' · ')
}

function toggle(title: McuTitle) {
    const change = progress.toggleWatched(title.slug)
    toast.show({
        message: t(change.next === 'watched' ? 'timeline.toast.watched' : 'timeline.toast.unwatched', { title: title.title }),
        tone: change.next === 'watched' ? 'success' : 'neutral',
        onUndo: () => progress.setStatus(change.slug, change.previous),
    })
}

/** Moves focus to the heading (after a keyboard selection). */
function focusHeading() {
    headingEl.value?.focus()
}

defineExpose({ focusHeading })
</script>
