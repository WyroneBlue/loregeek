<template>
    <!-- "Per fase": a row of six short bars on mobile (sYP7n), one labelled
         bar per phase on desktop (t7WkIb). -->
    <section class="flex flex-col gap-4" :aria-labelledby="headingId" data-testid="phase-progress">
        <h2 :id="headingId" class="type-display text-[1.75rem] leading-none text-fg">{{ $t('profile.perPhase') }}</h2>
        <ol class="grid grid-cols-6 gap-1.5 desktop:hidden">
            <li v-for="row in phases" :key="row.n" class="flex min-w-0 flex-col gap-2">
                <UiProgressBar :value="row.watched" :max="Math.max(row.total, 1)" :label="$t('profile.phaseAria', { n: row.n, watched: row.watched, total: row.total })" />
                <span :class="['whitespace-nowrap text-xs tracking-tight tabular-nums', row.watched > 0 ? 'font-semibold text-fg' : 'text-fg-muted']" aria-hidden="true">
                    {{ $t('profile.phaseShort', { n: row.n }) }} · {{ $t('profile.phaseCount', { watched: row.watched, total: row.total }) }}
                </span>
            </li>
        </ol>
        <ol class="hidden flex-col gap-3 desktop:flex">
            <li v-for="row in phases" :key="row.n" class="grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-4">
                <span class="text-base text-fg-2">{{ $t('profile.phase', { n: row.n }) }}</span>
                <UiProgressBar :value="row.watched" :max="Math.max(row.total, 1)" :label="$t('profile.phaseAria', { n: row.n, watched: row.watched, total: row.total })" />
                <span class="text-end text-base tabular-nums text-fg-2" aria-hidden="true">{{ $t('profile.phaseCount', { watched: row.watched, total: row.total }) }}</span>
            </li>
        </ol>
    </section>
</template>

<script setup lang="ts">
import type { PhaseRow } from '~/composables/useProfileOverview'

defineProps<{ phases: readonly PhaseRow[] }>()
const headingId = `profile-phases-${useId()}`
</script>
