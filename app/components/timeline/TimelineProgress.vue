<template>
    <!-- Mobile (w6jgO): big count + "van 61 gezien" / "nog ± 173 uur te gaan". -->
    <div v-if="variant === 'big'" class="flex items-center gap-3" data-testid="timeline-progress">
        <span
            :class="['type-display text-[2.75rem] leading-none tabular-nums', loading ? 'text-surface-2' : 'text-accent']"
            data-testid="watched-count"
        >{{ loading ? '–' : watched }}</span>
        <p v-if="loading" class="text-ui font-semibold text-fg-muted">{{ $t('timeline.progress.loading') }}</p>
        <p v-else class="flex min-w-0 flex-col gap-0.5">
            <span class="text-ui font-semibold text-fg" data-testid="watched-total">{{ $t('timeline.progress.watchedOf', { total }) }}</span>
            <span class="text-meta text-fg-muted">{{ $t('timeline.progress.remaining', { h: hours }) }}</span>
        </p>
    </div>

    <!-- Tablet (VJxpe): one line next to the title. -->
    <p v-else-if="variant === 'inline'" class="text-sm text-fg-2" data-testid="timeline-progress-inline">
        <template v-if="loading">{{ $t('timeline.progress.loading') }}</template>
        <template v-else>
            {{ $t('timeline.progress.count', { watched, total }) }} · {{ $t('timeline.progress.remainingShort', { h: hours }) }}
        </template>
    </p>

    <!-- Desktop rail (UrceJ): text row + bar. -->
    <div v-else class="flex flex-col gap-2" data-testid="timeline-progress-rail">
        <p v-if="loading" class="text-ui font-semibold text-fg-muted">{{ $t('timeline.progress.loading') }}</p>
        <p v-else class="flex items-baseline justify-between gap-3">
            <span class="text-ui font-semibold text-fg">{{ $t('timeline.progress.count', { watched, total }) }}</span>
            <span class="text-meta text-fg-muted">{{ $t('timeline.progress.remainingShort', { h: hours }) }}</span>
        </p>
        <UiProgressBar :value="loading ? 0 : watched" :max="Math.max(total, 1)" :label="$t('timeline.progress.label')" />
    </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    watched: number
    /** Denominator without skipped titles ("2 van 60"). */
    total: number
    /** Remaining hours, already rounded; always shown with "±". */
    hours: number
    loading?: boolean
    variant?: 'big' | 'inline' | 'bar'
}>(), { variant: 'big' })
</script>
