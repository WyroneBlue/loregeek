<template>
    <!--
        Step 4: iAamN / Kftv0. The filter choice is the only decision here.
        SpoilerGuard gets one secondary line with a link to its website
        (browser extension or Android app), on every platform; without a URL
        it says "Binnenkort beschikbaar".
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

        <p class="text-sm text-fg-muted" data-testid="onboarding-spoilerguard">
            {{ $t('spoilerGuard.onboarding') }}
            <a
                v-if="url"
                :href="url"
                target="_blank"
                rel="noopener noreferrer"
                class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                data-testid="onboarding-spoilerguard-link"
            >{{ $t('spoilerGuard.open') }}<span class="sr-only"> {{ $t('spoilerGuard.newWindow') }}</span></a>
            <span v-else-if="loaded" data-testid="onboarding-spoilerguard-soon">{{ $t('spoilerGuard.soon') }}</span>
        </p>
    </div>
</template>

<script setup lang="ts">
defineProps<{ filterOn: boolean }>()
defineEmits<{ 'update:filterOn': [on: boolean] }>()

const { url, loaded, load } = useSpoilerGuardUrl()
onMounted(() => void load())
</script>
