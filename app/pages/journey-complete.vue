<template>
    <!-- G9cbK (mobile) / S1ndWV (desktop): shown once after the tick that
         completes Hoofdverhaal (plugins/journey-complete.client.ts), then
         reachable from the profile. One primary action: go on with "Alles". -->
    <div class="relative flex min-h-[calc(100dvh-var(--lg-nav-height))] flex-col justify-end overflow-x-clip tablet:min-h-[calc(100dvh-4rem)]" data-testid="journey-page">
        <div class="absolute inset-x-0 top-0 h-[26rem] overflow-hidden bg-bg-raised tablet:h-[34rem] desktop:inset-0 desktop:h-auto" aria-hidden="true">
            <img v-if="backdrop" :src="backdrop" alt="" class="size-full object-cover object-top" decoding="async" @error="hideBrokenImage">
            <div class="scrim-hero absolute inset-0" />
        </div>

        <div class="relative mx-auto flex w-full max-w-content flex-col gap-5 px-gutter-m pt-[22rem] pb-10 tablet:px-gutter-d tablet:pt-[28rem] desktop:pt-[24rem] desktop:pb-24">
            <h1 class="type-display text-[3.25rem] leading-[0.95] break-words text-fg desktop:max-w-[64rem] desktop:text-hero">{{ $t('journey.title') }}</h1>
            <p class="max-w-[38rem] text-lg text-fg-2 desktop:text-xl" data-testid="journey-body">{{ $t('journey.body', { count: mainCount, hours: mainHours }) }}</p>
            <div class="mt-2 flex flex-col gap-3 desktop:flex-row">
                <UiButton v-if="remainingAll > 0" block class="desktop:w-auto" data-testid="journey-continue" @click="continueWithAll">
                    {{ $t('journey.continue', { count: remainingAll }) }}
                </UiButton>
                <UiButton v-else block class="desktop:w-auto" to="/timeline" data-testid="journey-continue">{{ $t('journey.timeline') }}</UiButton>
                <UiButton variant="secondary" block class="desktop:w-auto" :to="upcomingLink" data-testid="journey-upcoming">{{ $t('journey.upcoming') }}</UiButton>
                <ShareButton variant="ghost" block class="desktop:w-auto" :milestone="{ kind: 'journey' }" data-testid="journey-share">{{ $t('share.open') }}</ShareButton>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { isJourneyComplete, JOURNEY_MODE, nextUpcomingRelease, runtimeTotal } from '#shared/catalog'
import { hideBrokenImage } from '~/utils/images'
import { getStorage, STORAGE_KEYS, writeJson } from '~/utils/storage'

definePageMeta({ layoutWidth: 'full' })

/** Avengers: Endgame key art, as in the frame. */
const BACKDROP_SLUG = 'avengers-endgame'

const { t } = useI18n()
const catalog = useCatalogStore()
const progress = useProgressStore()
const settings = useSettingsStore()

useHead({ title: () => t('journey.pageTitle') })

const mainTitles = computed(() => catalog.forMode(JOURNEY_MODE))
const mainCount = computed(() => mainTitles.value.length)
const mainHours = computed(() => Math.round(runtimeTotal(mainTitles.value).hours))
const remainingAll = computed(() => catalog.forMode('extreme').filter((title) => {
    const status = progress.watchStatusOf(title.slug)
    return status !== 'watched' && status !== 'skipped'
}).length)
const backdrop = computed(() => catalog.title(BACKDROP_SLUG)?.backdrop_url ?? null)
const upcomingLink = computed(() => {
    const next = nextUpcomingRelease(catalog.titles, new Date())
    return next ? `/title/${next.slug}` : '/'
})
const complete = computed(() => isJourneyComplete(catalog.titles, progress.statusMap))

// Opening the screen counts as "shown" (the automatic trigger never fires again).
onMounted(() => writeJson(getStorage(), STORAGE_KEYS.journeyShown, true))

// Not finished (yet): there is nothing to celebrate here.
watchEffect(() => {
    if (progress.ready && !complete.value) void navigateTo('/profile', { replace: true })
})

async function continueWithAll() {
    settings.setMode('extreme')
    await navigateTo('/timeline')
}
</script>
