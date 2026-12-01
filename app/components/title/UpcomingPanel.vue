<template>
    <!-- Upcoming title (d3TY0 / A6lU0): release date, readiness and queue.
         Primary = "Maak een kijkplan · N titels" (prerequisites + the title) when the
         prerequisites are known, otherwise "Zet in wachtrij". -->
    <div class="flex flex-col gap-7 desktop:gap-5" data-testid="upcoming-panel">
        <div class="flex items-center gap-3 rounded-card bg-surface px-4 py-3.5 desktop:bg-transparent desktop:p-0">
            <CalendarDays class="size-5.5 shrink-0 text-accent" aria-hidden="true" />
            <p class="flex min-w-0 flex-col gap-0.5">
                <span class="text-ui font-semibold text-fg desktop:hidden">{{ whereLabel }}</span>
                <span class="text-meta text-fg-muted desktop:hidden">{{ $t('titlePage.upcoming.inDays', days) }}</span>
                <span class="hidden text-ui text-fg desktop:inline">{{ platform ? `${whereLabel} · ${$t('titlePage.upcoming.inDays', days)}` : $t('titlePage.upcoming.inCinemasInDays', { date: dateLabel, n: days }, days) }}</span>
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
                    :to="planLink"
                    data-testid="readiness-plan"
                >
                    {{ $t('plan.make', { n: readiness.remaining + 1 }, readiness.remaining + 1) }}
                </UiButton>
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

            <UiButton
                variant="ghost"
                :block="!isDesktop"
                :icon="CalendarPlus"
                data-testid="calendar-open"
                @click="calendarOpen = true"
            >
                {{ $t('calendar.open') }}
            </UiButton>
            <TitleCalendarSheet v-model:open="calendarOpen" :event="event" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { Bookmark, CalendarDays, CalendarPlus } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'
import type { ReadinessCount } from '#shared/catalog'
import type { CalendarEvent } from '#shared/ics'

const props = defineProps<{
    shortName: string
    dateLabel: string
    /** Streaming service of a series or special; null for a film (in cinemas). */
    platform: string | null
    days: number
    readiness: ReadinessCount
    /** The watch plan for this title (/plan/new?target=...). */
    planLink: RouteLocationRaw
    queued: boolean
    /** Title and release date for the calendar entry (nothing else). */
    event: CalendarEvent
}>()

defineEmits<{ toggleQueue: [] }>()

const { t } = useI18n()
/** "In de bioscoop op 18 december" or "Op Disney+ vanaf 13 januari 2027". */
const whereLabel = computed(() => (props.platform
    ? t('titlePage.upcoming.streamingFrom', { platform: props.platform, date: props.dateLabel })
    : t('titlePage.upcoming.inCinemas', { date: props.dateLabel })))

const { width } = useViewport()
const isDesktop = computed(() => width.value >= 1200)
const calendarOpen = ref(false)
const uid = useId()
const readyId = `ready-${uid}`

/** Without a readiness card (or when everything is watched) the queue button is the primary action. */
const primaryQueue = computed(() => props.readiness.total === 0 || props.readiness.remaining === 0)
</script>
