<template>
    <!--
        "Spoilers op je telefoon" (Android only): T3LI4R aan, Uo70z dienst uit,
        eTuRM niet geïnstalleerd. Driven by SpoilerGuardPlugin.getStatus().
        One primary action per state: download (eTuRM) or "Aanzetten in
        SpoilerGuard" (Uo70z); in T3LI4R "Open SpoilerGuard" is secondary.
    -->
    <div
        v-if="visible"
        class="mx-auto flex w-full max-w-[45rem] flex-col gap-6 pt-4 pb-10 desktop:gap-8 desktop:pt-12"
        data-testid="phone-protection-page"
        :data-state="state"
    >
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3" to="/settings" :label="$t('phoneProtection.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display text-[1.375rem] leading-none text-fg uppercase desktop:text-[2.5rem]">{{ $t('phoneProtection.title') }}</h1>
        </header>

        <div v-if="state === 'loading'" class="flex flex-col gap-4" role="status" :aria-label="$t('phoneProtection.loading')">
            <UiSkeleton class="h-36 w-full" />
            <UiSkeleton class="h-24 w-full" />
        </div>

        <!-- eTuRM: not installed, or too old for the integration. -->
        <template v-else-if="state === 'not-installed' || state === 'outdated'">
            <section class="flex flex-col gap-3" data-testid="phone-install">
                <span class="flex size-13 items-center justify-center rounded-control bg-accent-soft" aria-hidden="true">
                    <Shield class="size-6.5 text-accent" />
                </span>
                <h2 class="type-display text-[1.75rem] leading-tight text-fg uppercase">
                    {{ state === 'outdated' ? $t('phoneProtection.outdated.title') : $t('phoneProtection.install.title') }}
                </h2>
                <p class="text-ui text-fg-2 desktop:text-base">
                    {{ state === 'outdated' ? $t('phoneProtection.outdated.body') : $t('phoneProtection.install.body') }}
                </p>
            </section>

            <ol v-if="state === 'not-installed'" class="flex flex-col gap-4">
                <li v-for="(step, index) in INSTALL_STEPS" :key="step" class="flex items-center gap-3">
                    <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-semibold text-fg" aria-hidden="true">{{ index + 1 }}</span>
                    <span class="text-ui text-fg">{{ $t(`phoneProtection.install.steps.${step}`) }}</span>
                </li>
            </ol>

            <div class="flex flex-col items-center gap-3">
                <UiButton
                    v-if="phone.downloadUrl"
                    :to="phone.downloadUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    block
                    data-testid="phone-download"
                >
                    {{ state === 'outdated' ? $t('phoneProtection.outdated.download') : $t('phoneProtection.install.download') }}
                    <span class="sr-only">{{ $t('phoneProtection.install.newWindow') }}</span>
                </UiButton>
                <p
                    v-else
                    class="flex min-h-12 w-full items-center justify-center rounded-control border border-border px-5 text-ui font-semibold text-fg-muted"
                    data-testid="phone-not-public"
                >{{ $t('phoneProtection.install.notPublic') }}</p>
                <p class="text-meta text-fg-muted">{{ $t('phoneProtection.install.note') }}</p>
            </div>
        </template>

        <!-- T3LI4R (active), Uo70z (service off) and the revoked variant. -->
        <template v-else>
            <section class="flex flex-col gap-3 rounded-card bg-surface p-4" data-testid="phone-status" aria-live="polite">
                <div class="flex items-center gap-2.5">
                    <component :is="statusIcon" :class="['size-5.5 shrink-0', state === 'active' ? 'text-watched' : 'text-danger']" aria-hidden="true" />
                    <h2 class="text-base font-semibold text-fg">{{ $t(`phoneProtection.status.${statusKey}.title`) }}</h2>
                </div>
                <p class="text-ui text-fg-2">{{ $t(`phoneProtection.status.${statusKey}.body`) }}</p>
                <UiButton
                    :variant="state === 'active' ? 'secondary' : 'primary'"
                    size="sm"
                    block
                    data-testid="phone-open-app"
                    @click="openSpoilerGuard"
                >{{ $t(`phoneProtection.status.${statusKey}.action`) }}</UiButton>
            </section>

            <section class="flex flex-col gap-3" aria-labelledby="phone-blocked-heading">
                <h2 id="phone-blocked-heading" class="text-base font-semibold text-fg-2">
                    {{ state === 'active' ? $t('phoneProtection.sections.blocked') : $t('phoneProtection.sections.paused') }}
                </h2>
                <!-- Stays mounted when empty so the first blocked title grows in too. -->
                <TransitionGroup
                    tag="ul"
                    :css="false"
                    v-bind="listMotion"
                    class="flex flex-col divide-y divide-border overflow-hidden rounded-card bg-surface empty:hidden"
                    data-testid="phone-blocked-list"
                >
                    <li v-for="row in rows" :key="row.title.slug">
                        <NuxtLink
                            :to="`/title/${row.title.slug}`"
                            class="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-hover"
                        >
                            <span class="w-9 shrink-0">
                                <UiPoster :src="row.title.poster_url" alt="" size="fill" />
                            </span>
                            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span class="text-ui font-semibold text-fg">{{ row.title.title }}</span>
                                <span class="text-meta text-fg-muted">
                                    {{ state === 'active' ? $t('phoneProtection.row.blockedUntil', { date: shortDate(row.expires) }) : $t('phoneProtection.row.paused') }}
                                </span>
                            </span>
                            <ChevronRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                        </NuxtLink>
                    </li>
                </TransitionGroup>
                <Transition name="lg-fade">
                    <UiEmptyState
                        v-if="rows.length === 0"
                        :icon="Shield"
                        :title="$t('phoneProtection.row.emptyTitle')"
                        :body="$t('phoneProtection.row.emptyBody')"
                        heading-tag="h3"
                        size="sm"
                        class="rounded-card bg-surface"
                        data-testid="phone-blocked-empty"
                    />
                </Transition>
            </section>

            <SettingsSection v-if="state === 'active'" :title="$t('phoneProtection.sections.auto')">
                <SettingsToggleRow
                    :title="$t('phoneProtection.auto.releases')"
                    :meta="$t('phoneProtection.auto.releasesMeta')"
                    :model-value="phone.prefs.autoReleases"
                    testid="toggle-auto-releases"
                    @update:model-value="phone.setAutoReleases($event)"
                />
                <SettingsToggleRow
                    :title="$t('phoneProtection.auto.stopOnWatched')"
                    :model-value="phone.prefs.stopOnWatched"
                    testid="toggle-stop-on-watched"
                    @update:model-value="phone.setStopOnWatched($event)"
                />
            </SettingsSection>
        </template>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronRight, Shield, ShieldCheck, ShieldOff } from 'lucide-vue-next'

const INSTALL_STEPS = ['download', 'service', 'back'] as const

const { t } = useI18n()
const { formatDate } = useFormat()
const { phone, visible, state, rows, openSpoilerGuard } = usePhoneProtection()
const { hooks: listMotion } = useListMotion()

useHead({ title: () => t('phoneProtection.title') })

const statusKey = computed(() => (state.value === 'active' ? 'active' : state.value === 'revoked' ? 'revoked' : 'off'))
const statusIcon = computed(() => (state.value === 'active' ? ShieldCheck : ShieldOff))

function shortDate(date: Date): string {
    return formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' })
}

function refresh() {
    if (document.visibilityState === 'visible') void phone.refreshStatus()
}

onMounted(() => {
    // Web and iOS have no SpoilerGuard: this page does not exist there.
    if (!visible.value) {
        void navigateTo('/settings', { replace: true })
        return
    }
    void phone.refreshStatus()
    // Back from SpoilerGuard (service turned on): show the new state.
    document.addEventListener('visibilitychange', refresh)
})

onBeforeUnmount(() => document.removeEventListener('visibilitychange', refresh))
</script>
