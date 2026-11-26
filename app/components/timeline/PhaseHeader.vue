<template>
    <!-- Phase header (w6jgO / UrceJ): diamond on the timeline line, "FASE 1",
         saga, and "3 van 6" (skipped titles left out of the denominator). -->
    <div
        :id="anchorId"
        class="flex scroll-mt-24 items-center gap-3 pt-5 pb-2.5 tablet:gap-4 tablet:pt-6 tablet:pb-2 desktop:border-b desktop:border-border desktop:py-3"
    >
        <span class="flex w-5 shrink-0 justify-center" aria-hidden="true">
            <span class="block size-3 rotate-45 rounded-[0.1875rem] bg-accent" />
        </span>
        <div class="flex min-w-0 flex-1 items-baseline justify-between gap-3">
            <span class="flex min-w-0 items-baseline gap-2.5">
                <h2 :id="headingId" tabindex="-1" class="type-display text-section leading-none text-fg tablet:text-2xl tablet:font-bold desktop:text-[1.625rem]">
                    {{ label }}
                </h2>
                <span v-if="saga" class="truncate text-meta text-fg-muted desktop:text-sm">{{ saga }}</span>
            </span>
            <span class="shrink-0 text-meta font-semibold text-fg-2 tabular-nums desktop:text-sm desktop:font-medium" data-testid="phase-count">
                {{ $t('timeline.phaseCount', { watched, total }) }}
            </span>
        </div>
    </div>
</template>

<script setup lang="ts">
const props = defineProps<{
    /** Stable phase key (p1, pre4, ...), used for the jump anchor. */
    phaseKey: string
    label: string
    saga?: string
    watched: number
    total: number
}>()

const anchorId = computed(() => `phase-${props.phaseKey}`)
const headingId = computed(() => `phase-heading-${props.phaseKey}`)
</script>
