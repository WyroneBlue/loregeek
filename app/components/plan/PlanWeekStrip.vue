<template>
    <!-- This week's planned slots (OtqhL): Monday to Sunday, a filled dot for
         a title planned today, an outlined dot for a later planned day. -->
    <ol class="flex gap-1.5" :aria-label="$t('plan.card.week')" data-testid="plan-week">
        <li
            v-for="day in labelled"
            :key="day.weekday"
            class="flex flex-1 flex-col items-center gap-1"
            data-testid="plan-week-day"
            :data-state="day.state"
        >
            <span :class="['text-xs', day.state === 'today' ? 'font-semibold text-accent' : 'text-fg-muted']" aria-hidden="true">{{ day.short }}</span>
            <span
                :class="[
                    'size-2.5 rounded-full',
                    day.state === 'today' && 'bg-accent',
                    day.state === 'planned' && 'border border-accent',
                    day.state === 'past' && 'bg-accent/40',
                    day.state === 'none' && 'bg-surface-2',
                ]"
                aria-hidden="true"
            />
            <span class="sr-only">{{ day.label }}</span>
        </li>
    </ol>
</template>

<script setup lang="ts">
import type { WeekDay } from '#shared/catalog'

const props = defineProps<{
    days: readonly WeekDay[]
}>()

const { t } = useI18n()
const { formatDate } = useFormat()

const labelled = computed(() => props.days.map(day => ({
    ...day,
    short: formatDate(day.date, { weekday: 'short' }).replace(/\.$/, ''),
    label: t(`plan.card.${day.state}`, { day: formatDate(day.date, { weekday: 'long' }) }),
})))
</script>
