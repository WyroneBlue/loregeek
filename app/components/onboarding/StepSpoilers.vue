<template>
    <!--
        Step 4: iAamN / Kftv0. The SpoilerGuard toggle in the mobile frame is
        Android-only (native app, phase 13); on web and iOS it is left out, as
        the flow note in QYLSd says. Desktop shows the informational note.
    -->
    <div class="flex flex-col gap-3 desktop:gap-6" data-testid="onboarding-step-4">
        <OnboardingStepHeading :title="$t('onboarding.spoilers.title')" />
        <div role="radiogroup" :aria-label="$t('onboarding.spoilers.label')" class="flex flex-col gap-3">
            <OnboardingOptionCard
                name="spoiler-filter"
                value="hide"
                :label="$t('onboarding.spoilers.hide.name')"
                :description="$t('onboarding.spoilers.hide.desc')"
                :tag="$t('onboarding.recommended')"
                :checked="filterOn"
                data-testid="spoilers-hide"
                @select="$emit('update:filterOn', true)"
            />
            <OnboardingOptionCard
                name="spoiler-filter"
                value="show"
                :label="$t('onboarding.spoilers.show.name')"
                :description="$t('onboarding.spoilers.show.desc')"
                :checked="!filterOn"
                data-testid="spoilers-show"
                @select="$emit('update:filterOn', false)"
            />
        </div>
        <p class="hidden text-sm text-fg-muted desktop:block">{{ $t('onboarding.spoilers.androidNote') }}</p>
    </div>
</template>

<script setup lang="ts">
defineProps<{ filterOn: boolean }>()
defineEmits<{ 'update:filterOn': [on: boolean] }>()
</script>
