<template>
    <!-- "Wat vooraf ging" (design: RECAP · JOUW VERHAAL): sheet on mobile,
         dialog on desktop. Tabs "Jouw verhaal" (AI, only when it is on) and
         "Per titel" (curated list). Opens on the story when its tab is shown,
         on the list otherwise, and never switches tab by itself. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('recap.title')"
        :description="description"
        dialog-size="xl"
        data-testid="recap-sheet"
        :data-tab="tab"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-5">
            <UiSegmentedControl
                v-if="storyTabShown"
                :model-value="tab"
                :options="tabOptions"
                :label="$t('recap.tabs')"
                data-testid="recap-tabs"
                @update:model-value="tab = $event as RecapTab"
            />

            <template v-if="tab === 'story'">
                <div v-if="storyState === 'loading'" class="flex flex-col gap-3" role="status" data-testid="recap-story-loading">
                    <UiSkeleton v-for="width in ['w-11/12', 'w-full', 'w-10/12', 'w-full', 'w-5/12']" :key="width" :class="['h-3', width]" />
                    <p class="mt-2 text-ui font-semibold text-fg">{{ $t('recap.story.loadingTitle') }}</p>
                    <p class="-mt-2 text-sm text-fg-muted">{{ $t('recap.story.loadingBody') }}</p>
                </div>

                <article v-else-if="storyState === 'ready' && story" class="flex flex-col gap-4.5" data-testid="recap-story">
                    <p v-if="spoilerLine" class="flex items-start gap-2 text-xs text-fg-muted">
                        <Eye class="mt-px size-4 shrink-0" aria-hidden="true" />
                        <span>{{ spoilerLine }}</span>
                    </p>
                    <section v-for="(segment, i) in story.segments" :key="i" class="flex flex-col gap-1.5" :data-kind="segment.kind">
                        <h3 class="flex items-center gap-2">
                            <span
                                :class="[
                                    'shrink-0 rounded-sm px-1.5 py-0.5 text-[0.625rem] font-bold tracking-wider uppercase',
                                    segment.kind === 'missed' ? 'bg-accent-soft text-accent' : 'bg-surface-2 text-fg-muted',
                                ]"
                            >{{ segment.kind === 'missed' ? $t('recap.story.missed') : $t('recap.story.seen') }}</span>
                            <span :class="['min-w-0 text-sm font-semibold', segment.kind === 'missed' ? 'text-fg' : 'text-fg-muted']">{{ names(segment.slugs) }}</span>
                        </h3>
                        <p :class="segment.kind === 'missed' ? 'text-ui leading-relaxed text-fg' : 'text-sm leading-relaxed text-fg-2'">{{ segment.text }}</p>
                        <TitleClipList
                            v-model:active-key="activeClip"
                            :items="moments.forSegment(segment.slugs, segment.kind)"
                            :muted="segment.kind === 'seen'"
                            :offline-note="false"
                            :label="$t('recap.clips.listLabel', { title: names(segment.slugs) })"
                        />
                    </section>
                </article>

                <UiEmptyState
                    v-else-if="storyEmpty"
                    :icon="storyEmpty.icon"
                    :title="storyEmpty.title"
                    :body="storyEmpty.body"
                    heading-tag="h3"
                    :data-testid="`recap-story-${storyState}`"
                >
                    <template #action>
                        <div class="flex flex-col items-center gap-1">
                            <UiButton v-if="storyState === 'guest'" :to="signInLink">{{ $t('recap.story.signIn') }}</UiButton>
                            <UiButton v-else-if="storyState === 'failed' || storyState === 'offline'" variant="secondary" :disabled="!online" @click="loadStory">
                                {{ $t('recap.story.retry') }}
                            </UiButton>
                            <button type="button" class="min-h-11 px-2 text-sm font-semibold text-fg-2 underline underline-offset-4" data-testid="recap-to-per-title" @click="tab = 'per_title'">
                                {{ $t('recap.story.perTitle') }}
                            </button>
                        </div>
                    </template>
                </UiEmptyState>
            </template>

            <template v-else>
                <div v-if="items.length > 0" class="-my-1 flex flex-wrap gap-1" role="group" :aria-label="$t('recap.filter.label')" data-testid="recap-filter">
                    <UiChip :selected="!onlyMissed" @update:selected="onlyMissed = false">{{ $t('recap.filter.all', { n: items.length }) }}</UiChip>
                    <UiChip :selected="onlyMissed" :disabled="missedCount === 0" @update:selected="onlyMissed = true">{{ $t('recap.filter.missed', { n: missedCount }) }}</UiChip>
                </div>

                <ol v-if="listed.length > 0" class="flex flex-col gap-5" data-testid="recap-items" :data-filter="onlyMissed ? 'missed' : 'all'">
                    <li v-for="item in listed" :key="item.slug" class="flex gap-3.5 desktop:gap-4">
                        <span class="w-12 shrink-0 desktop:w-14">
                            <UiPoster :src="item.title?.poster_url" alt="" size="fill" />
                        </span>
                        <div class="flex min-w-0 flex-1 flex-col gap-1">
                            <h3 class="text-ui font-semibold text-fg desktop:text-base">{{ item.title?.title ?? item.slug }}</h3>
                            <p v-if="item.summary" class="text-sm text-fg-2 desktop:text-ui">{{ item.summary }}</p>
                            <p v-else class="text-sm text-fg-muted">{{ $t('recap.noRecap') }}</p>
                            <p v-if="!item.watched" class="text-meta font-medium text-accent">{{ $t('recap.notWatched') }}</p>
                            <TitleClipList
                                v-model:active-key="activeClip"
                                class="pt-1.5"
                                :items="moments.forTitle(item.slug)"
                                :offline-note="false"
                                :label="$t('recap.clips.listLabel', { title: item.title?.title ?? item.slug })"
                            />
                        </div>
                    </li>
                </ol>

                <UiEmptyState
                    v-else
                    :icon="onlyMissed ? BookOpenCheck : History"
                    :title="$t(`recap.emptyTitle.${onlyMissed ? 'missed' : 'all'}`)"
                    :body="$t(`recap.empty.${onlyMissed ? 'missed' : 'all'}`, { title: titleName })"
                    heading-tag="h3"
                    data-testid="recap-empty"
                />
            </template>
        </div>

        <template #note>
            <div v-if="noteLines.length > 0" class="flex flex-col gap-1.5" data-testid="recap-note">
                <p v-for="line in noteLines" :key="line" class="text-meta text-fg-muted">{{ line }}</p>
            </div>
        </template>
        <template #actions="{ close }">
            <UiButton variant="secondary" class="desktop:w-auto" block @click="close">{{ $t('recap.done') }}</UiButton>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { BookOpenCheck, CloudOff, Eye, History, Hourglass, UserRound, WifiOff } from 'lucide-vue-next'
import type { Component } from 'vue'
import { defaultRecapTab, filterRecapList, recapListNote, type RecapTab } from '#shared/catalog'

const props = defineProps<{
    open: boolean
    slug: string
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const { t, locale } = useI18n()
const route = useRoute()
const catalog = useCatalogStore()
const { formatDate } = useFormat()
const { online } = useOnlineStatus()
const slugRef = computed(() => props.slug)
const { items, missedCount, minutesFor } = useRecap(slugRef)
const { record } = useRecapReads()
const ai = useAiRecapsAvailable()
const { state: storyState, story, savedAt, load: loadStory, reset: resetStory } = useRecapStory(slugRef)

/** The story tab exists only while AI recaps are on; guests see it with a sign-in prompt. */
const storyTabShown = computed(() => ai.available.value === true)

const tab = ref<RecapTab>(defaultRecapTab(storyTabShown.value))
const onlyMissed = ref(false)
const moments = useKeyMoments()
/** The one clip that plays (design: one player per sheet); closes on tab switch, filter change and close. */
const activeClip = ref<string | null>(null)
watch([() => props.open, tab, onlyMissed, slugRef], () => {
    activeClip.value = null
})

// Every time the sheet opens it starts on the default tab; after that only the user changes it.
watch(() => props.open, (isOpen) => {
    if (!isOpen) return
    void ai.check()
    tab.value = defaultRecapTab(storyTabShown.value)
    onlyMissed.value = false
    resetStory()
}, { immediate: true })

// The status check can finish after opening: show the story tab then, but only while nothing was chosen yet.
watch(storyTabShown, (shown) => {
    if (!props.open) return
    if (shown && storyState.value === 'idle') tab.value = 'story'
    if (!shown && tab.value === 'story') tab.value = 'per_title'
})

// The story loads when its tab is shown; a new title starts over.
watch([() => props.open, tab, slugRef], ([isOpen, current, slug], previous) => {
    if (previous && slug !== previous[2]) resetStory()
    if (isOpen && current === 'story' && storyState.value === 'idle') void loadStory()
}, { immediate: true })

const titleName = computed(() => catalog.title(props.slug)?.title ?? props.slug)
const listed = computed(() => filterRecapList(items.value, onlyMissed.value))

function names(slugs: readonly string[]): string {
    const list = slugs.map(slug => catalog.title(slug)?.title ?? slug)
    return new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(list)
}

const storyWords = computed(() => story.value?.segments.reduce((sum, s) => sum + s.text.split(/\s+/).filter(Boolean).length, 0) ?? 0)

const description = computed(() => {
    if (tab.value === 'story' && storyState.value === 'ready' && story.value) {
        return t('recap.sub', { title: titleName.value, min: Math.max(1, Math.ceil(storyWords.value / 100)) })
    }
    const shown = items.value.filter(item => item.summary)
    return tab.value === 'per_title' && shown.length > 0
        ? t('recap.sub', { title: titleName.value, min: minutesFor(shown) })
        : t('recap.subEmpty', { title: titleName.value })
})

const tabOptions = computed(() => [
    { value: 'story', label: t('recap.tab.story') },
    { value: 'per_title', label: t('recap.tab.perTitle') },
])

const spoilerLine = computed(() => {
    const missed = story.value?.missed.filter(slug => story.value?.segments.some(s => s.slugs.includes(slug))) ?? []
    return missed.length > 0 ? t('recap.story.spoiler', { n: missed.length, titles: names(missed) }, missed.length) : ''
})

const signInLink = computed(() => ({ path: '/login', query: { redirect: `${route.path}?recap=1` } }))

const storyEmpty = computed<{ icon: Component, title: string, body: string } | null>(() => {
    switch (storyState.value) {
        case 'guest': return { icon: UserRound, title: t('recap.story.guestTitle'), body: t('recap.story.guestBody') }
        case 'failed': return { icon: CloudOff, title: t('recap.story.failedTitle'), body: t('recap.story.failedBody') }
        case 'quota': return { icon: Hourglass, title: t('recap.story.quotaTitle'), body: t('recap.story.quotaBody') }
        case 'offline': return { icon: WifiOff, title: t('recap.story.offlineTitle'), body: t('recap.story.offlineBody') }
        case 'empty': return { icon: History, title: t('recap.story.emptyTitle'), body: t('recap.story.emptyBody', { title: titleName.value }) }
        default: return null
    }
})

const noteLines = computed(() => {
    if (tab.value === 'story') {
        if (storyState.value !== 'ready' || !story.value) return []
        const lines: string[] = []
        if (story.value.notCovered.length > 0) lines.push(t('recap.story.notCovered', { titles: names(story.value.notCovered) }))
        if (savedAt.value) lines.push(t('recap.story.savedOn', { date: formatDate(savedAt.value, { day: 'numeric', month: 'long' }) }))
        if (story.value.segments.some(segment => moments.forSegment(segment.slugs, segment.kind).length > 0)) lines.push(t(online.value ? 'recap.clips.note' : 'recap.clips.offline'))
        lines.push(t('recap.story.aiNote'))
        return lines
    }
    const key = recapListNote(listed.value)
    const lines = key ? [t(`recap.${key}`)] : []
    if (listed.value.some(item => moments.forTitle(item.slug).length > 0)) lines.push(t(online.value ? 'recap.clips.note' : 'recap.clips.offline'))
    return lines
})

// Signed-in users: the recaps on screen count as read (lore_master badge), in the story too.
watch([() => props.open, tab, listed, story], ([isOpen]) => {
    if (!isOpen) return
    const slugs = tab.value === 'story'
        ? story.value?.segments.flatMap(s => s.slugs) ?? []
        : listed.value.filter(item => item.summary).map(item => item.slug)
    if (slugs.length > 0) void record(slugs)
}, { immediate: true })
</script>
