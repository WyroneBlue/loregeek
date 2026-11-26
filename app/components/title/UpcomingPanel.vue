<template>
    <!-- Upcoming title (d3TY0 / A6lU0): release date, readiness and queue.
         Primary = "Bekijk de N titels" when the prerequisites are known,
         otherwise "Zet in wachtrij". -->
    <div class="flex flex-col gap-7 desktop:gap-5" data-testid="upcoming-panel">
        <div class="flex items-center gap-3 rounded-card bg-surface px-4 py-3.5 desktop:bg-transparent desktop:p-0">
            <CalendarDays class="size-5.5 shrink-0 text-accent" aria-hidden="true" />
            <p class="flex min-w-0 flex-col gap-0.5">
                <span class="text-ui font-semibold text-fg desktop:hidden">{{ $t('titlePage.upcoming.inCinemas', { date: dateLabel }) }}</span>
                <span class="text-meta text-fg-muted desktop:hidden">{{ $t('titlePage.upcoming.inDays', days) }}</span>
                <span class="hidden text-ui text-fg desktop:inline">{{ $t('titlePage.upcoming.inCinemasInDays', { date: dateLabel, n: days }, days) }}</span>
            </p>
        </div>

        <div class="flex flex-col gap-2.5 desktop:items-start">
            <section
                v-if="readiness.total > 0"
                class="flex flex-col gap-3 self-stretch rounded-card border border-accent bg-surface p-4"
                :aria-labelledby="readyId"
                data-testid="readiness"
            >
                <h2 :id="readyId" class="type-display text-[1.375rem] leading-none text-fg">{{ $t('titlePage.upcoming.readyTitle', { date: dateLabel }) }}</h2>
                <p class="text-sm text-fg-2">
                    {{ readiness.remaining > 0
                        ? $t('titlePage.upcoming.readyBody', { n: readiness.total, title: shortName, watched: readiness.total - readiness.remaining }, readiness.total)
                        : $t('titlePage.upcoming.readyDone', { n: readiness.total, title: shortName }) }}
                </p>
                <UiButton
                    v-if="readiness.remaining > 0"
                    block
                    :aria-expanded="listOpen"
                    :aria-controls="listId"
                    data-testid="readiness-toggle"
                    @click="listOpen = !listOpen"
                >
                    {{ listOpen ? $t('titlePage.upcoming.readyHide') : $t('titlePage.upcoming.readyAction', { n: readiness.total }, readiness.total) }}
                </UiButton>
                <ol v-if="listOpen" :id="listId" class="flex flex-col" :aria-label="$t('titlePage.upcoming.readyList', { title: shortName })">
                    <li v-for="entry in chain" :key="entry.slug">
                        <UiListRow :title="entry.title" :meta="entry.meta" :to="`/title/${entry.slug}`">
                            <template #leading>
                                <UiPoster :src="entry.poster" alt="" size="row" />
                            </template>
                            <template #trailing>
                                <UiStatusCheck :status="entry.status" :title="entry.title" :interactive="false" />
                            </template>
                        </UiListRow>
                    </li>
                </ol>
            </section>

            <UiButton
                :variant="primaryQueue ? 'primary' : 'secondary'"
                :block="!isDesktop"
                :aria-pressed="queued"
                data-testid="queue-upcoming"
                @click="$emit('toggleQueue')"
            >
                <Bookmark v-if="queued" class="size-4.5" aria-hidden="true" />
                {{ queued ? $t('titlePage.upcoming.queued') : $t('titlePage.upcoming.queue') }}
            </UiButton>
        </div>
    </div>
</template>

<script setup lang="ts">
import { Bookmark, CalendarDays } from 'lucide-vue-next'
import type { ReadinessCount } from '#shared/catalog'

const props = defineProps<{
    shortName: string
    dateLabel: string
    days: number
    readiness: ReadinessCount
    chain: ReadonlyArray<{ slug: string, title: string, meta: string, poster: string | null, status: TitleStatus }>
    queued: boolean
}>()

defineEmits<{ toggleQueue: [] }>()

const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
const uid = useId()
const readyId = `ready-${uid}`
const listId = `ready-list-${uid}`
const listOpen = ref(false)

/** Without a readiness card (or when everything is watched) the queue button is the primary action. */
const primaryQueue = computed(() => props.readiness.total === 0 || props.readiness.remaining === 0)
</script>
