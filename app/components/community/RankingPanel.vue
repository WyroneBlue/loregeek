<template>
    <!-- nj606 (page) / right card of W4fQ4r. "Iedereen" only lists users who
         opted in (fn_leaderboard('global')); without opting in the user gets
         an explanation and a link to the privacy switch. -->
    <section :class="['flex flex-col gap-5', card && 'rounded-sheet bg-surface p-6 desktop:p-8']" :aria-labelledby="card ? headingId : undefined" data-testid="ranking-panel">
        <div :class="['flex flex-col gap-4', card && 'desktop:flex-row desktop:flex-wrap desktop:items-center desktop:justify-between']">
            <h2 v-if="card" :id="headingId" class="type-display text-[2.5rem] leading-none text-fg">{{ $t('social.ranking.title') }}</h2>
            <UiSegmentedControl
                :model-value="scope"
                :options="options"
                :label="$t('social.ranking.scopeLabel')"
                :class="card && 'desktop:w-auto desktop:min-w-56'"
                data-testid="ranking-scope"
                @update:model-value="setScope"
            />
        </div>

        <div v-if="notice.optInExplanation" class="flex flex-col gap-3 rounded-card border border-border bg-surface-2 p-4" data-testid="ranking-optin">
            <p class="text-ui text-fg">{{ $t('social.ranking.optInTitle') }}</p>
            <p class="text-sm text-fg-2">{{ $t('social.ranking.optInBody') }}</p>
            <UiButton variant="secondary" size="sm" class="self-start" to="/settings" data-testid="ranking-optin-link">{{ $t('social.ranking.optInAction') }}</UiButton>
        </div>

        <div v-if="loading" class="flex flex-col gap-3" role="status" :aria-label="$t('social.ranking.loading')">
            <UiSkeleton v-for="n in 4" :key="n" class="h-20 w-full" />
        </div>
        <UiEmptyState
            v-else-if="failed"
            :icon="CloudOff"
            :title="$t('social.ranking.errorTitle')"
            :body="$t('social.ranking.errorBody')"
            :heading-tag="card ? 'h3' : 'h2'"
            size="sm"
            data-testid="ranking-error"
        />
        <UiEmptyState
            v-else-if="rows.length === 0"
            :icon="Trophy"
            :title="$t('social.ranking.emptyTitle')"
            :body="$t(`social.ranking.empty.${scope}`)"
            :heading-tag="card ? 'h3' : 'h2'"
            size="sm"
            data-testid="ranking-empty"
        />
        <ol v-else :class="['flex flex-col', card ? 'gap-2' : 'gap-3']" data-testid="ranking-list">
            <li
                v-for="row in rows"
                :key="row.userId"
                :class="[
                    'flex min-h-16 items-center gap-4 rounded-card px-4 py-3 desktop:px-5',
                    row.isSelf ? 'border border-accent bg-accent-soft' : card ? '' : 'bg-surface',
                ]"
                :aria-current="row.isSelf ? 'true' : undefined"
                :data-self="row.isSelf"
                data-testid="ranking-row"
            >
                <span :class="['type-display w-10 shrink-0 text-[2.5rem] leading-none tabular-nums', row.rank === 1 || row.isSelf ? 'text-accent' : 'text-fg-2']">{{ row.rank }}</span>
                <UiAvatar :src="avatarImageUrl(row.avatarPath, 'w185')" alt="" size="md" class="desktop:size-14" />
                <div class="flex min-w-0 flex-1 flex-col">
                    <p class="truncate text-base font-semibold text-fg" dir="auto">{{ row.isSelf ? $t('social.ranking.you') : rowName(row) }}</p>
                    <p class="truncate text-sm text-fg-muted">{{ $t('social.ranking.level', { levelName: $t(`profile.levelNames.${levelName(row.level)}`), level: row.level }) }}</p>
                </div>
                <p :class="['shrink-0 text-base font-semibold tabular-nums', row.isSelf ? 'text-accent' : 'text-fg-2']">{{ $t('social.ranking.xp', { xp: formatNumber(row.xp) }) }}</p>
            </li>
        </ol>

        <p v-if="notice.footerNote" class="text-sm text-fg-muted" data-testid="ranking-note">
            {{ $t('social.ranking.note') }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { CloudOff, Trophy } from 'lucide-vue-next'
import { avatarImageUrl } from '#shared/account'
import { rankingNotice, type RankingScope } from '#shared/social'
import { levelName } from '#shared/xp'
import { personLabel, type RankingEntry } from '~/stores/friends'

withDefaults(defineProps<{
    /** Card inside the desktop Community page (W4fQ4r) with its own heading. */
    card?: boolean
}>(), { card: false })

const store = useFriendsStore()
const profile = useProfileStore()
const { t, locale } = useI18n()
const headingId = `ranking-${useId()}`

const scope = ref<RankingScope>('friends')
const options = computed(() => [
    { value: 'friends', label: t('social.ranking.friends') },
    { value: 'global', label: t('social.ranking.global') },
])

const optedIn = computed(() => profile.profile?.showInGlobalRanking === true)
const notice = computed(() => rankingNotice(scope.value, optedIn.value))
const rows = computed(() => store.ranking[scope.value])
const loading = computed(() => ['idle', 'loading'].includes(store.rankingStatus[scope.value]) && rows.value.length === 0)
const failed = computed(() => store.rankingStatus[scope.value] === 'error')

function setScope(value: string) {
    scope.value = value === 'global' ? 'global' : 'friends'
}

function rowName(row: RankingEntry): string {
    return personLabel(row) ?? t('social.friends.unknown')
}

function formatNumber(value: number): string {
    return new Intl.NumberFormat(locale.value).format(value)
}

watch(scope, value => void store.loadRanking(value), { immediate: true })
</script>
