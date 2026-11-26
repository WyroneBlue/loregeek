<template>
    <!-- Step 2: q0ghF / FXKza. Counts and hours come from the catalogue (40 / 61 / 68). -->
    <div class="flex flex-col gap-3 desktop:gap-6" data-testid="onboarding-step-2">
        <OnboardingStepHeading :title="$t('onboarding.mode.title')" :body="$t('onboarding.mode.body')" />
        <div role="radiogroup" :aria-label="$t('onboarding.mode.label')" class="flex flex-col gap-3">
            <OnboardingOptionCard
                v-for="option in options"
                :key="option.mode"
                name="experience-mode"
                :value="option.mode"
                :label="$t(`onboarding.mode.${option.mode}.name`)"
                :description="$t(`onboarding.mode.${option.mode}.desc`)"
                :meta="$t('onboarding.mode.meta', { n: option.count, hours: option.hours }, option.count)"
                :tag="option.mode === DEFAULT_MODE ? $t('onboarding.recommended') : undefined"
                :checked="mode === option.mode"
                :data-testid="`mode-${option.mode}`"
                @select="$emit('update:mode', $event as ExperienceMode)"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { approxHoursLabel, EXPERIENCE_MODES, runtimeTotal, type ExperienceMode } from '#shared/catalog'
import { DEFAULT_MODE } from '~/stores/settings'

defineProps<{ mode: ExperienceMode }>()
defineEmits<{ 'update:mode': [mode: ExperienceMode] }>()

const catalog = useCatalogStore()

const options = computed(() => EXPERIENCE_MODES.map((mode) => {
    const titles = catalog.forMode(mode)
    return { mode, count: titles.length, hours: approxHoursLabel(runtimeTotal(titles)) }
}))
</script>
