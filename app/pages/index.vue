<template>
    <div class="relative" data-testid="home">
        <!-- Mobile top bar over the hero: wordmark + notifications (signed in only). -->
        <div class="absolute inset-x-0 top-0 z-10 flex h-16 items-center justify-between px-5 pt-[env(safe-area-inset-top,0px)] tablet:hidden">
            <UiWordmark size="sm" />
            <UiIconButton
                v-if="!progress.isGuest"
                to="/notifications"
                :label="notifications.unreadCount > 0 ? $t('social.notifications.bellUnread', { n: notifications.unreadCount }, notifications.unreadCount) : $t('nav.notifications')"
                :icon="Bell"
                :dot="notifications.unreadCount > 0"
                class="bg-overlay text-fg"
            />
        </div>

        <div v-if="loading" class="flex flex-col gap-6 pb-10" role="status" :aria-label="$t('home.loading')" data-testid="home-loading">
            <UiSkeleton class="h-[33.75rem] w-full rounded-none tablet:h-96 desktop:h-[40rem]" />
            <div class="mx-auto flex w-full max-w-content flex-col gap-4 px-5 tablet:px-gutter-d">
                <UiSkeleton class="h-32 w-full" />
                <UiSkeleton class="h-40 w-full" />
            </div>
        </div>

        <template v-else>
            <div class="tablet:mx-auto tablet:max-w-content tablet:px-gutter-d tablet:pt-8 desktop:max-w-none desktop:px-0 desktop:pt-0">
                <!-- Release day (LD68K): one primary action, tickets. -->
                <HomeNextUpCard
                    v-if="releaseDay"
                    variant="release"
                    :title="releaseDay.title"
                    :meta="releaseMeta"
                    :label="$t('home.releaseDay.label')"
                    :heading="$t('home.releaseDay.label')"
                    :backdrop="releaseKeyArt ? releaseDay.backdrop_url : null"
                >
                    <template #actions>
                        <UiButton class="flex-1 tablet:flex-none desktop:px-7" data-testid="release-tickets" @click="ticketsOpen = true">
                            {{ $t('home.releaseDay.tickets') }}
                        </UiButton>
                        <UiButton
                            v-if="hereTitle"
                            variant="secondary"
                            class="flex-1 border-border bg-overlay tablet:flex-none tablet:bg-surface-2 desktop:bg-overlay"
                            :to="`/title/${hereTitle.slug}`"
                        >
                            {{ $t('home.releaseDay.continue', { title: hereTitle.title }) }}
                        </UiButton>
                    </template>
                </HomeNextUpCard>

                <!-- "Kijk hierna" (C44ko2 / e2k0Ij / ygmiY), or the plan's next title (OtqhL): one primary action, mark as watched. -->
                <HomeNextUpCard
                    v-else-if="heroTitle"
                    variant="next"
                    :title="heroTitle.title"
                    :meta="hereMeta"
                    :label="hereLabel"
                    :heading="$t('home.nextUp.label')"
                    :backdrop="heroTitle.backdrop_url"
                    :data-plan="plan ? plan.targetSlug : undefined"
                >
                    <template #actions>
                        <UiButton class="flex-1 tablet:flex-none desktop:px-7" data-testid="next-up-watched" @click="markHereWatched">
                            {{ $t('home.nextUp.markWatched') }}
                        </UiButton>
                        <UiButton
                            variant="secondary"
                            class="border-border bg-overlay tablet:bg-surface-2 desktop:bg-overlay"
                            :to="`/title/${heroTitle.slug}`"
                            :aria-label="$t('home.nextUp.detailsLabel', { title: heroTitle.title })"
                            data-testid="next-up-details"
                        >
                            {{ $t('home.nextUp.details') }}
                        </UiButton>
                    </template>
                </HomeNextUpCard>

                <!-- Nothing left in this mode. -->
                <section v-else class="mx-auto max-w-content px-5 pt-24 tablet:px-0 tablet:pt-0 desktop:px-gutter-d desktop:pt-16" data-testid="home-done">
                    <UiEmptyState
                        :icon="PartyPopper"
                        :title="$t('home.done.title')"
                        :body="$t('home.done.body', { mode: $t(`timeline.mode.${settings.mode}`) })"
                        heading-tag="h2"
                    >
                        <template #action>
                            <UiButton to="/timeline">{{ $t('home.done.action') }}</UiButton>
                        </template>
                    </UiEmptyState>
                </section>
            </div>

            <div class="mx-auto flex max-w-content flex-col gap-9 px-5 pt-2 pb-9 tablet:gap-9 tablet:px-gutter-d tablet:pt-9 tablet:pb-12 desktop:pt-4 desktop:pb-18">
                <h1 class="sr-only">{{ $t('home.pageTitle') }}</h1>

                <!-- Install prompt (cErMu): floats above the bottom nav on mobile. -->
                <HomeInstallCard />

                <!-- Watch plan (OtqhL): above the countdown on every width. -->
                <HomePlanCard
                    v-if="plan"
                    class="-mb-1 tablet:mb-0"
                    :target-slug="plan.targetSlug"
                    :target-title="plan.targetTitle"
                    :days="plan.week"
                    :finish="plan.finish"
                    @stop="stopPlan"
                />

                <!-- Signed out (f4HOeX / I3AUo). -->
                <UiInfoBar
                    v-if="showGuestBar"
                    class="-mb-5 tablet:mb-0"
                    :icon="CloudOff"
                    :action-label="$t('home.guest.login')"
                    action-to="/login"
                    dismissible
                    data-testid="guest-bar"
                    @dismiss="settings.dismissGuestBar(progress.ticks)"
                >
                    <span class="desktop:hidden">{{ $t('home.guest.short') }}</span>
                    <span class="hidden desktop:inline">{{ $t('home.guest.long') }}</span>
                </UiInfoBar>

                <!-- Tablet: progress row (e2k0Ij). -->
                <section class="hidden flex-col gap-2.5 tablet:flex desktop:hidden" aria-labelledby="home-progress">
                    <div class="flex items-center justify-between gap-3">
                        <h2 id="home-progress" class="text-base font-semibold text-fg">{{ $t('home.progress.count', { watched: overall.watched, total: overall.total }) }}</h2>
                        <NuxtLink to="/timeline" class="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover">
                            {{ $t('home.phase.toTimeline') }}
                            <ArrowRight class="size-4 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                        </NuxtLink>
                    </div>
                    <UiProgressBar :value="overall.watched" :max="Math.max(overall.total, 1)" :label="$t('home.progress.label')" />
                </section>

                <div class="flex flex-col gap-9 tablet:grid tablet:grid-cols-[minmax(0,1fr)_13.75rem] tablet:gap-8 desktop:flex desktop:flex-row-reverse desktop:items-start desktop:gap-12">
                    <!-- Countdown (mobile above the strip; desktop right column; tablet "Binnenkort"). -->
                    <HomeCountdownCard
                        v-if="countdown && !releaseDay"
                        class="tablet:order-2 desktop:w-75 desktop:shrink-0"
                        :title="countdown.title"
                        :days="countdown.days"
                        :readiness="countdown.readiness"
                        :show-art="countdown.showArt"
                    />

                    <!-- Tablet: "Daarna". -->
                    <section v-if="afterHere.length > 0" class="relative hidden flex-col gap-3.5 tablet:order-1 tablet:flex desktop:hidden" aria-labelledby="home-after">
                        <h2 id="home-after" class="text-ui font-semibold text-fg-2">{{ $t('home.after') }}</h2>
                        <!-- Hunt slot in the free end of the heading row (out of the flow). -->
                        <EasterEggsCollectibleSlot area="home" spot="section_heading" class="absolute end-0 -top-3.5" />
                        <ul class="grid grid-cols-3 gap-3">
                            <li v-for="title in afterHere" :key="title.slug">
                                <NuxtLink :to="`/title/${title.slug}`" class="group flex flex-col gap-2 rounded-poster">
                                    <UiPoster :src="title.poster_url" alt="" size="fill" />
                                    <span class="line-clamp-2 text-meta font-medium text-fg-2 group-hover:text-fg">{{ title.title }}</span>
                                </NuxtLink>
                            </li>
                        </ul>
                    </section>

                    <HomePhaseProgressCard
                        v-if="currentPhase"
                        class="tablet:hidden desktop:flex desktop:min-w-0 desktop:flex-1"
                        :phase-label="$t(phaseLabelKey(currentPhase))"
                        :items="phaseItems"
                        :watched="phaseSummary.watched"
                        :total="phaseSummary.total"
                        :all-watched="overall.watched"
                        :all-total="overall.total"
                        :timeline-link="`/timeline#phase-${phaseKey(currentPhase)}`"
                        :share-phase="phaseNumber(currentPhase) ?? undefined"
                    />
                </div>

                <!-- Hunt slot after everything else, so nothing moves. -->
                <EasterEggsCollectibleSlot area="home" spot="page_end" class="-mt-3 ms-auto" />
            </div>

            <TitleTicketsSheet
                v-if="releaseDay"
                v-model:open="ticketsOpen"
                :title="releaseDay.title"
                :release-date="releaseDay.release_date"
            />
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowRight, Bell, CloudOff, PartyPopper } from 'lucide-vue-next'
import { parseIsoDate, phaseNumber } from '#shared/catalog'
import { isFirstLaunch } from '~/utils/onboarding'
import { getStorage } from '~/utils/storage'

definePageMeta({
    layoutWidth: 'full',
    navOverlay: true,
    // First launch on this device (nothing stored, not signed in): start with onboarding.
    middleware: [async () => {
        if (import.meta.server || !isFirstLaunch(getStorage())) return
        if (await useAuth().currentUser()) return
        return navigateTo('/onboarding', { replace: true })
    }],
})

const { t } = useI18n()
useHead({ title: () => t('home.pageTitle') })

const settings = useSettingsStore()
const progress = useProgressStore()
const notifications = useNotificationsStore()
const { formatRuntime, formatDate } = useFormat()

const {
    loading,
    hereTitle,
    heroTitle,
    plan,
    planShortTitle,
    stopPlan,
    herePosition,
    releaseDay,
    releaseKeyArt,
    countdown,
    overall,
    currentPhase,
    phaseItems,
    phaseSummary,
    afterHere,
    markHereWatched,
} = useHome()

const ticketsOpen = ref(false)

const showGuestBar = computed(() => progress.isGuest && settings.isGuestBarVisible(progress.ticks))

const hereLabel = computed(() => {
    if (plan.value) return t('plan.hero', { title: planShortTitle.value, index: plan.value.position, total: plan.value.total })
    const position = herePosition.value
    if (!position) return t('home.nextUp.label')
    return t(position.allMovies ? 'home.nextUp.positionMovie' : 'home.nextUp.positionTitle', {
        phase: t(phaseLabelKey(position.phase)),
        index: position.index,
        total: position.total,
    })
})

const hereMeta = computed(() => {
    const title = heroTitle.value
    if (!title) return ''
    return [title.release_date.slice(0, 4), formatRuntime(title.runtime_minutes), t(typeLabelKey(title.type)), title.streaming_platform]
        .filter(Boolean)
        .join(' · ')
})

const releaseMeta = computed(() => {
    const title = releaseDay.value
    if (!title) return ''
    const date = formatDate(parseIsoDate(title.release_date), { day: 'numeric', month: 'long', year: 'numeric' })
    return [date, t(typeLabelKey(title.type)), title.phase ? t(phaseLabelKey(title.phase)) : ''].filter(Boolean).join(' · ')
})
</script>
