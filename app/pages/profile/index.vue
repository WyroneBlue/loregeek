<template>
    <!-- sYP7n (mobile) / t7WkIb (desktop). On mobile the two column wrappers
         are `display: contents`, so the sections follow the mobile order
         (collection before badges); on desktop they form two columns. -->
    <div class="flex flex-col gap-9 pt-4 pb-10 desktop:grid desktop:grid-cols-2 desktop:items-start desktop:gap-x-16 desktop:pt-12" data-testid="profile-page">
        <div class="contents desktop:flex desktop:flex-col desktop:gap-10">
            <header class="order-1 flex flex-col gap-6 desktop:order-none">
                <div class="relative flex items-center justify-between gap-3 desktop:hidden">
                    <h1 class="type-display text-title leading-none text-fg">{{ $t('profile.title') }}</h1>
                    <!-- Hunt slot in the free middle of the title row, beside the settings button (out of the flow). -->
                    <EasterEggsCollectibleSlot area="profile" spot="header_side" class="absolute end-12 top-1/2 -translate-y-1/2" />
                    <UiIconButton class="-me-3" to="/settings" :label="$t('profile.settings')" :icon="Settings" data-testid="profile-settings-link" />
                </div>
                <h1 class="sr-only hidden desktop:block">{{ $t('profile.title') }}</h1>

                <div class="flex items-center gap-5">
                    <UiAvatar :src="avatarUrl" :alt="name" size="lg" class="desktop:size-24" />
                    <div class="flex min-w-0 flex-1 flex-col gap-1">
                        <p class="type-display truncate text-[2rem] leading-none text-fg desktop:text-[2.75rem]" data-testid="profile-name">{{ name }}</p>
                        <p v-if="since" class="text-base text-fg-2">{{ $t('profile.watchingSince', { date: since }) }}</p>
                        <NuxtLink
                            v-if="overview.signedIn.value"
                            to="/profile/edit"
                            class="-ms-1 inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-sm font-semibold text-accent hover:text-accent-hover"
                            data-testid="profile-edit-link"
                        >
                            <Pencil class="size-4" aria-hidden="true" />
                            {{ $t('profile.edit') }}
                        </NuxtLink>
                    </div>
                    <div class="hidden shrink-0 desktop:block">
                        <UiButton variant="secondary" to="/settings" data-testid="profile-settings-button">{{ $t('profile.settings') }}</UiButton>
                    </div>
                </div>

                <UiInfoBar v-if="!overview.signedIn.value" :action-label="$t('profile.guestAction')" action-to="/signup" data-testid="profile-guest-bar">
                    {{ $t('profile.guestBody') }}
                </UiInfoBar>
            </header>

            <ProfileLevelCard
                class="order-2 desktop:order-none"
                :name="overview.levelTitle.value"
                :level="overview.level.value.level"
                :xp="overview.xp.value"
                :current="overview.level.value.current"
                :needed="overview.level.value.needed"
            />

            <dl class="order-3 flex gap-12 desktop:order-none" data-testid="profile-stats">
                <div v-for="stat in stats" :key="stat.key" class="flex flex-col-reverse gap-1">
                    <dt class="text-base text-fg-2">{{ $t(`profile.stats.${stat.key}`) }}</dt>
                    <dd :class="['type-display text-[3.5rem] leading-none tabular-nums desktop:text-[4.5rem]', stat.key === 'watched' ? 'text-accent' : 'text-fg']" :data-stat="stat.key">{{ stat.value }}</dd>
                </div>
            </dl>

            <ShareButton
                v-if="overview.summary.value.watched > 0"
                class="order-3 self-start desktop:order-none"
                :milestone="shareMilestone"
                data-testid="profile-share"
            />

            <NuxtLink
                v-if="overview.journeyComplete.value"
                to="/journey-complete"
                class="order-3 flex min-h-14 items-center gap-4 rounded-card bg-accent-soft px-5 py-3.5 desktop:order-none"
                data-testid="profile-journey-link"
            >
                <Trophy class="size-6 shrink-0 text-accent" aria-hidden="true" />
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span class="text-ui font-semibold text-fg">{{ $t('profile.journey') }}</span>
                    <span class="text-meta text-fg-2">{{ $t('profile.journeyMeta') }}</span>
                </span>
                <ChevronRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
            </NuxtLink>

            <ProfilePhaseProgress class="order-4 desktop:order-none" :phases="overview.phases.value" />

            <ProfileBadgePreview
                class="order-6 desktop:order-none"
                :items="overview.badgePreview.value"
                :earned="overview.earnedCount.value"
                :total="overview.badgeEvaluations.value.length"
            />

            <!-- Community: friend and request counts, own place among friends. -->
            <section v-if="overview.signedIn.value" class="order-7 flex flex-col gap-4 desktop:order-none" aria-labelledby="profile-community" data-testid="profile-community">
                <h2 id="profile-community" class="type-display text-[1.75rem] leading-none text-fg desktop:text-[2.5rem]">{{ $t('profile.community') }}</h2>
                <div class="flex flex-col divide-y divide-border overflow-hidden rounded-card bg-surface">
                    <SettingsRow :title="$t('profile.friends')" :meta="friendsMeta" to="/friends" data-testid="profile-friends-row">
                        <template #leading><Users class="size-6 shrink-0 text-accent" aria-hidden="true" /></template>
                    </SettingsRow>
                    <SettingsRow :title="$t('profile.ranking')" :meta="rankingMeta" to="/leaderboard" data-testid="profile-ranking-row">
                        <template #leading><Trophy class="size-6 shrink-0 text-accent" aria-hidden="true" /></template>
                    </SettingsRow>
                </div>
            </section>
        </div>

        <div class="contents desktop:flex desktop:flex-col desktop:gap-10">
            <ProfileCollection class="order-5 desktop:order-none" :items="overview.collection.value" />
            <ProfileRecentList class="hidden desktop:flex" :items="overview.recent.value" />
        </div>

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="profile" spot="page_end" class="order-last ms-auto desktop:col-span-2" />
    </div>
</template>

<script setup lang="ts">
import { ChevronRight, Pencil, Settings, Trophy, Users } from 'lucide-vue-next'
import { avatarImageUrl } from '#shared/account'
import type { ShareMilestone } from '~/composables/useShareMilestones'

const { t } = useI18n()
const profile = useProfileStore()
const overview = useProfileOverview()
const { formatDate } = useFormat()

useHead({ title: () => t('profile.pageTitle') })

const name = computed(() => {
    if (!overview.signedIn.value) return t('profile.guestName')
    return profile.profile?.displayName || profile.profile?.username || t('profile.guestName')
})
const avatarUrl = computed(() => avatarImageUrl(profile.profile?.avatarPath, 'w185'))
const since = computed(() => {
    const createdAt = overview.signedIn.value ? profile.profile?.createdAt : null
    return createdAt ? formatDate(createdAt, { month: 'long', year: 'numeric' }) : null
})

/** Share the biggest finished milestone: the journey, else the latest finished phase, else plain progress. */
const shareMilestones = useShareMilestones()
const shareMilestone = computed<ShareMilestone>(() => {
    if (overview.journeyComplete.value) return { kind: 'journey' }
    const latest = shareMilestones.completedPhases.value.at(-1)
    return latest ? { kind: 'phase', n: latest } : { kind: 'progress' }
})

const friends = useFriendsStore()
onMounted(() => {
    if (!overview.signedIn.value) return
    void friends.refresh()
    void friends.loadRanking('friends')
})

const friendsMeta = computed(() => {
    if (friends.status !== 'ready') return t('profile.friendsMeta')
    const n = friends.accepted.length
    const requests = friends.incoming.length
    const base = t('profile.friendsCount', { n }, n)
    return requests > 0 ? `${base} · ${t('profile.requestsCount', { n: requests }, requests)}` : base
})
const rankingMeta = computed(() => {
    const self = friends.ranking.friends.find(row => row.isSelf)
    if (!self || friends.ranking.friends.length < 2) return t('profile.rankingMeta')
    return t('profile.rankingPlace', { rank: self.rank, total: friends.ranking.friends.length })
})

const stats = computed(() => [
    { key: 'watched', value: overview.summary.value.watched },
    { key: 'hours', value: overview.hoursWatched.value },
    { key: 'remaining', value: overview.remaining.value },
] as const)
</script>
