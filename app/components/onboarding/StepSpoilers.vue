<template>
    <!--
        Step 4: iAamN / Kftv0. The SpoilerGuard card (switch "Ook spoilers in
        andere apps blokkeren") exists only in the Android app; on web and iOS
        it is left out, as the flow note in QYLSd says, and desktop web shows
        the informational note instead. The switch turns on "Nieuwe releases
        blokkeren" (stores/phoneProtection.ts); SpoilerGuard itself is set up
        later from Settings when it is not installed yet.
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

        <section v-if="phone.visible" class="flex flex-col gap-2 rounded-card bg-surface p-4" data-testid="onboarding-spoilerguard">
            <div class="flex items-center gap-3">
                <Shield class="size-5.5 shrink-0 text-accent" aria-hidden="true" />
                <h3 :id="guardLabelId" class="min-w-0 flex-1 text-ui font-semibold text-fg">{{ $t('phoneProtection.onboarding.title') }}</h3>
                <UiToggleSwitch
                    :model-value="phone.prefs.autoReleases"
                    :aria-labelledby="guardLabelId"
                    :aria-describedby="guardBodyId"
                    data-testid="onboarding-spoilerguard-toggle"
                    @update:model-value="phone.setAutoReleases($event)"
                />
            </div>
            <p :id="guardBodyId" class="text-sm text-fg-2">{{ $t('phoneProtection.onboarding.body') }}</p>
            <p class="text-meta text-fg-muted">{{ $t('phoneProtection.onboarding.note') }}</p>
        </section>
        <p v-else class="hidden text-sm text-fg-muted desktop:block">{{ $t('onboarding.spoilers.androidNote') }}</p>
    </div>
</template>

<script setup lang="ts">
import { Shield } from 'lucide-vue-next'

defineProps<{ filterOn: boolean }>()
defineEmits<{ 'update:filterOn': [on: boolean] }>()

const phone = usePhoneProtectionStore()
phone.ensureHydrated()

const uid = useId()
const guardLabelId = `spoilerguard-label-${uid}`
const guardBodyId = `spoilerguard-body-${uid}`
</script>
