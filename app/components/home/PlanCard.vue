<template>
    <!-- Home with a watch plan (OtqhL): the plan's target, this week's slots
         and the day the target is planned. "Stoppen" ends the plan (undo). -->
    <section
        class="flex flex-col gap-3 rounded-card border border-accent bg-surface p-4"
        :aria-labelledby="headingId"
        data-testid="plan-card"
        :data-target="targetSlug"
    >
        <div class="flex items-end justify-between gap-3">
            <h2 :id="headingId" class="type-display min-w-0 text-[1.375rem] leading-none text-fg">{{ $t('plan.card.title', { title: targetTitle }) }}</h2>
            <button
                type="button"
                class="-my-3 -me-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control-inner px-2 text-sm font-semibold text-fg-muted hover:text-fg"
                :aria-label="$t('plan.stopLabel', { title: targetTitle })"
                data-testid="plan-stop"
                @click="$emit('stop')"
            >
                {{ $t('plan.stop') }}
            </button>
        </div>
        <PlanWeekStrip :days="days" />
        <p class="text-ui font-semibold text-fg" data-testid="plan-finish">{{ $t('plan.card.finish', { title: targetTitle, date: finishLabel }) }}</p>
    </section>
</template>

<script setup lang="ts">
import type { WeekDay } from '#shared/catalog'

const props = defineProps<{
    targetSlug: string
    targetTitle: string
    days: readonly WeekDay[]
    finish: Date
}>()

defineEmits<{ stop: [] }>()

const { formatDate } = useFormat()
const headingId = `plan-card-${useId()}`

const finishLabel = computed(() => formatDate(props.finish, { weekday: 'short', day: 'numeric', month: 'long' }).replace(/\.(?=\s)/, ''))
</script>
