<template>
    <!--
        Onboarding (QYLSd): 1 Welkom, 2 Hoeveel kijken, 3 Wat heb je gezien,
        4 Spoilers, 5 Account of Later. Steps 2–4 are saved on this device from
        the first tap (settings + progress stores) and move to the account on
        sign-in. The step lives in ?step= so the browser back button works.
    -->
    <div class="flex min-h-dvh flex-col bg-bg text-fg" data-testid="onboarding" :data-step="step">
        <a
            href="#main"
            class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-control focus:bg-accent focus:px-4 focus:font-semibold focus:text-on-accent"
        >{{ $t('nav.skipToContent') }}</a>

        <OnboardingStepWelcome v-if="step === 1" @start="go(2)" />

        <template v-else>
            <!-- Mobile/tablet top bar (56px) and desktop header (72px). -->
            <header class="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center px-2 desktop:h-18 desktop:border-b desktop:border-border desktop:px-12">
                <div class="flex items-center">
                    <UiIconButton :label="$t('onboarding.back')" :icon="ArrowLeft" class="text-fg desktop:hidden rtl:-scale-x-100" data-testid="onboarding-back" @click="go(step - 1)" />
                    <UiWordmark size="sm" class="hidden desktop:inline" />
                </div>
                <p class="text-sm font-medium text-fg-2" aria-live="polite" data-testid="onboarding-step">{{ $t('onboarding.stepOf', { step, total: ONBOARDING_STEPS }) }}</p>
                <div class="flex justify-end">
                    <UiButton v-if="step < ONBOARDING_STEPS" variant="ghost" size="sm" class="px-3" data-testid="onboarding-skip" @click="skip">{{ $t('onboarding.skip') }}</UiButton>
                </div>
            </header>

            <main id="main" tabindex="-1" class="flex-1 px-4 pt-2 pb-6 focus:outline-none tablet:pt-6 desktop:py-16">
                <div :class="['mx-auto w-full', step === 3 ? 'max-w-140 desktop:max-w-252' : step === 5 ? 'max-w-140 desktop:max-w-100' : 'max-w-140']">
                    <OnboardingStepMode v-if="step === 2" :mode="settings.mode" @update:mode="settings.setMode" />
                    <OnboardingStepWatched
                        v-else-if="step === 3"
                        :mode="settings.mode"
                        :picked="picked"
                        @toggle="togglePick"
                        @set-many="setPicks"
                    />
                    <OnboardingStepSpoilers v-else-if="step === 4" :filter-on="settings.spoilerFilter" @update:filter-on="settings.setSpoilerFilter" />
                    <OnboardingStepAccount v-else :picks="picked.size" @later="finish" @leave="markDone" />
                </div>
            </main>

            <!-- Footer: mobile "Verder" (full width); desktop "Terug" + "Verder". Step 5 has only "Terug" on desktop. -->
            <footer
                :class="[
                    'sticky bottom-0 border-t border-border bg-bg-raised px-4 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] desktop:flex desktop:h-21 desktop:items-center desktop:justify-between desktop:px-12 desktop:py-0',
                    step === ONBOARDING_STEPS && 'hidden',
                ]"
            >
                <UiButton variant="secondary" class="hidden! desktop:inline-flex!" @click="go(step - 1)">{{ $t('onboarding.back') }}</UiButton>
                <div v-if="step < ONBOARDING_STEPS" class="mx-auto flex max-w-140 flex-col items-center gap-2 desktop:mx-0 desktop:max-w-none desktop:flex-row desktop:gap-5">
                    <UiButton block class="desktop:order-last desktop:w-auto desktop:px-8" data-testid="onboarding-next" @click="go(step + 1)">{{ $t('onboarding.next') }}</UiButton>
                    <p v-if="step === 3" class="text-meta text-fg-muted desktop:text-sm" aria-live="polite" data-testid="picks-saved">{{ $t('onboarding.watched.saved', { n: picked.size }, picked.size) }}</p>
                </div>
            </footer>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import { DEFAULT_MODE } from '~/stores/settings'
import { clampStep, completeOnboarding, ONBOARDING_STEPS, readOnboarding, saveOnboardingStep, type OnboardingStep } from '~/utils/onboarding'
import { getStorage } from '~/utils/storage'

definePageMeta({ layout: false })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const settings = useSettingsStore()
const progress = useProgressStore()
const catalog = useCatalogStore()
const user = useSupabaseUser()

useHead({ title: () => t('onboarding.pageTitle') })

const step = computed<OnboardingStep>(() => clampStep(route.query.step))

// Resume where this device left off when /onboarding is opened without ?step=.
const stored = readOnboarding(getStorage())
onMounted(() => {
    if (!route.query.step && !stored.completed && stored.step > 1) void router.replace({ query: { step: String(stored.step) } })
})

watch(() => route.query.step, (value) => {
    if (value !== undefined) saveOnboardingStep(getStorage(), clampStep(value))
}, { immediate: true })

function go(next: number) {
    const target = clampStep(next)
    if (target === step.value) return
    // Already signed in: there is no account step.
    if (target === ONBOARDING_STEPS && user.value) {
        void finish()
        return
    }
    void router.push({ query: { step: String(target) } })
}

/** "Overslaan" uses the recommended default for that step. */
function skip() {
    if (step.value === 2) settings.setMode(DEFAULT_MODE)
    if (step.value === 4) settings.setSpoilerFilter(true)
    go(step.value + 1)
}

/** Watched titles in the chosen mode (also counts ticks made before onboarding). */
const picked = computed(() => {
    const set = new Set<string>()
    for (const title of catalog.forMode(settings.mode)) {
        if (progress.statusOf(title.slug) === 'watched') set.add(title.slug)
    }
    return set
})

function togglePick(slug: string) {
    progress.setStatus(slug, picked.value.has(slug) ? 'open' : 'watched')
}

function setPicks(slugs: string[], on: boolean) {
    for (const slug of slugs) progress.setStatus(slug, on ? 'watched' : 'open')
}

function markDone() {
    completeOnboarding(getStorage())
}

/** "Later": guest mode; the timeline shows the "only on this device" bar. */
async function finish() {
    markDone()
    await navigateTo('/timeline')
}
</script>
