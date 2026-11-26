<template>
    <!-- i008x "Zet in je agenda": sheet below 1200 px, dialog on desktop.
         The calendar entry holds only the title and the release date (all day,
         reminder one day before in the .ics): no synopsis, nothing spoilery. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('calendar.title')"
        dialog-size="lg"
        data-testid="calendar-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-4">
            <div class="flex flex-col gap-1 rounded-card bg-surface p-3.5">
                <p class="text-base font-semibold text-fg" data-testid="calendar-event-title">{{ event.title }}</p>
                <p class="text-ui text-fg-2 first-letter:uppercase">{{ $t('calendar.when', { date: dateLabel }) }}</p>
                <p class="text-meta text-fg-muted">{{ $t('calendar.reminder') }}</p>
            </div>

            <ul class="overflow-hidden rounded-card bg-surface">
                <li class="border-b border-border">
                    <a
                        :href="googleUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex min-h-14 items-center gap-3 px-4 py-3 text-ui font-medium text-fg transition-colors duration-150 hover:bg-surface-hover"
                        data-testid="calendar-google"
                    >
                        <CalendarPlus class="size-4.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="min-w-0 flex-1">{{ $t('calendar.google') }}</span>
                        <SquareArrowOutUpRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </a>
                </li>
                <li class="border-b border-border">
                    <button
                        type="button"
                        class="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start text-ui font-medium text-fg transition-colors duration-150 hover:bg-surface-hover"
                        data-testid="calendar-apple"
                        @click="downloadFile"
                    >
                        <Apple class="size-4.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="min-w-0 flex-1">{{ $t('calendar.apple') }}</span>
                        <Download class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    </button>
                </li>
                <li class="border-b border-border">
                    <a
                        :href="outlookUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex min-h-14 items-center gap-3 px-4 py-3 text-ui font-medium text-fg transition-colors duration-150 hover:bg-surface-hover"
                        data-testid="calendar-outlook"
                    >
                        <Mail class="size-4.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="min-w-0 flex-1">{{ $t('calendar.outlook') }}</span>
                        <SquareArrowOutUpRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </a>
                </li>
                <li>
                    <button
                        type="button"
                        class="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start text-ui font-medium text-fg transition-colors duration-150 hover:bg-surface-hover"
                        data-testid="calendar-ics"
                        @click="downloadFile"
                    >
                        <FileDown class="size-4.5 shrink-0 text-accent" aria-hidden="true" />
                        <span class="min-w-0 flex-1">{{ $t('calendar.file') }}</span>
                        <Download class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    </button>
                </li>
            </ul>
        </div>

        <template #note>
            <p class="text-meta text-fg-muted">{{ $t('calendar.note') }}</p>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { Apple, CalendarPlus, Download, FileDown, Mail, SquareArrowOutUpRight } from 'lucide-vue-next'
import { parseIsoDate } from '#shared/catalog'
import { buildIcs, googleCalendarUrl, icsFileName, outlookCalendarUrl, type CalendarEvent } from '#shared/ics'

const props = defineProps<{
    open: boolean
    /** Title only; the release date as YYYY-MM-DD. */
    event: CalendarEvent
}>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { formatDate } = useFormat()
/** Long date with weekday and year, e.g. "vrijdag 18 december 2026". */
const dateLabel = computed(() => formatDate(parseIsoDate(props.event.date), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
const googleUrl = computed(() => googleCalendarUrl(props.event))
const outlookUrl = computed(() => outlookCalendarUrl(props.event))

/** Apple Calendar (and any other app) opens a downloaded .ics, so both rows use the same file. */
function downloadFile() {
    const blob = new Blob([buildIcs(props.event)], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = icsFileName(props.event)
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
</script>
