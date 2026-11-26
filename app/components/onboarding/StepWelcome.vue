<template>
    <!-- Step 1: yhqhg (mobile, hero image on top) / G4Cat (desktop, full-bleed image, text bottom-start). -->
    <div class="relative flex min-h-dvh flex-col desktop:justify-end desktop:px-60 desktop:pb-30" data-testid="onboarding-step-1">
        <div class="relative h-95 shrink-0 overflow-hidden bg-bg-raised desktop:absolute desktop:inset-0 desktop:h-auto">
            <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover" decoding="async" @error="hideBrokenImage">
            <div class="scrim-welcome absolute inset-0" aria-hidden="true" />
        </div>

        <div class="relative flex flex-1 flex-col desktop:flex-none desktop:gap-6">
            <main id="main" tabindex="-1" class="flex w-full flex-col gap-4 px-4 pt-2 pb-6 focus:outline-none tablet:mx-auto tablet:max-w-140 desktop:mx-0 desktop:max-w-180 desktop:gap-6 desktop:p-0">
                <UiWordmark size="sm" class="text-[1.1875rem] text-accent! desktop:text-[1.375rem]" />
                <div class="flex flex-col gap-2 desktop:gap-6">
                    <h1 ref="heading" tabindex="-1" class="type-display text-title leading-none text-fg focus:outline-none desktop:text-[3.875rem]">{{ $t('onboarding.welcome.title') }}</h1>
                    <p class="text-ui text-fg-2 desktop:max-w-140 desktop:text-lg">{{ $t('onboarding.welcome.body') }}</p>
                </div>
            </main>

            <div class="mt-auto flex flex-col gap-1 bg-bg-raised px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] tablet:px-[max(1rem,calc((100%-35rem)/2))] desktop:mt-0 desktop:flex-row desktop:gap-3 desktop:bg-transparent desktop:p-0">
                <UiButton block class="desktop:w-auto desktop:px-8" data-testid="onboarding-start" @click="$emit('start')">{{ $t('onboarding.welcome.start') }}</UiButton>
                <UiButton variant="ghost" block class="desktop:hidden" to="/login">{{ $t('onboarding.welcome.hasAccount') }}</UiButton>
                <UiButton variant="secondary" class="hidden! desktop:inline-flex!" to="/login">{{ $t('onboarding.welcome.hasAccount') }}</UiButton>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { hideBrokenImage } from '~/utils/images'

defineEmits<{ start: [] }>()

const catalog = useCatalogStore()
const backdrop = computed(() => catalog.title('avengers-endgame')?.backdrop_url ?? null)
const heading = ref<HTMLElement | null>(null)

defineExpose({ focus: () => heading.value?.focus() })
</script>
