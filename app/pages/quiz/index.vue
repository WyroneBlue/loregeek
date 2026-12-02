<template>
    <!-- "Quiz" hub (soeRZ): one card per main phase. Questions unlock per
         watched title; a locked phase names only the one title that unlocks it
         ("Kijk eerst …"). Guests see the same hub with a sign-in bar: answers
         are checked by fn_answer_quiz, which needs an account. -->
    <div class="mx-auto flex w-full max-w-180 flex-col gap-6 pt-2 pb-10 desktop:gap-8 desktop:pt-10" data-testid="quiz-hub">
        <header class="flex flex-col gap-1">
            <div class="-ms-3 flex h-16 items-center gap-1 desktop:ms-0 desktop:h-auto">
                <UiIconButton class="desktop:hidden" :label="$t('quiz.back')" :icon="ArrowLeft" mirror @click="goBack" />
                <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('quiz.title') }}</h1>
            </div>
            <p class="text-[0.9375rem] text-fg-2 desktop:text-base">{{ $t('quiz.intro', { xp: XP_VALUES.quiz_correct }) }}</p>
        </header>

        <UiInfoBar v-if="!signedIn" :action-label="$t('quiz.guestAction')" :action-to="signInLink('/quiz')" data-testid="quiz-guest">
            {{ $t('quiz.guestBody') }}
        </UiInfoBar>

        <div v-if="state === 'loading'" class="flex flex-col gap-2.5" aria-busy="true" :aria-label="$t('quiz.loading')">
            <UiSkeleton v-for="n in 4" :key="n" class="h-28 w-full rounded-card" />
        </div>

        <UiEmptyState
            v-else-if="state === 'offline' || state === 'error'"
            :icon="state === 'offline' ? WifiOff : CircleAlert"
            :title="state === 'offline' ? $t('quiz.offlineTitle') : $t('quiz.errorTitle')"
            :body="state === 'offline' ? $t('quiz.offlineBody') : $t('quiz.errorBody')"
            data-testid="quiz-unavailable"
        >
            <template #action>
                <UiButton variant="secondary" @click="load(true)">{{ $t('quiz.retry') }}</UiButton>
            </template>
        </UiEmptyState>

        <template v-else>
            <!-- Totals over first attempts (quiz_answers); a retry never changes them. -->
            <section v-if="totals && totals.answered > 0" class="flex flex-col gap-2.5" :aria-label="$t('quiz.totals.label')" data-testid="quiz-totals">
                <dl class="grid grid-cols-3 gap-2.5">
                    <div v-for="stat in totalStats" :key="stat.key" class="flex flex-col gap-0.5 rounded-card bg-surface px-3.5 py-3" :data-testid="`quiz-total-${stat.key}`">
                        <dt class="order-2 text-meta text-fg-muted">{{ stat.label }}</dt>
                        <dd class="type-display order-1 text-[1.875rem] leading-none text-fg">{{ stat.value }}</dd>
                    </div>
                </dl>
                <p class="text-meta text-fg-muted">{{ $t('quiz.totals.note') }}</p>
            </section>

            <!-- "Alle fases": a mixed round from every phase, unanswered questions first. -->
            <div
                v-if="allCard.state !== 'empty'"
                :class="['flex items-center gap-3.5 rounded-card p-4', allCard.state === 'open' ? 'border border-accent bg-accent-soft' : 'bg-surface']"
                data-testid="quiz-all"
                :data-state="allCard.state"
            >
                <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                    <h2 :class="['type-display flex items-center gap-2 text-2xl leading-none', allCard.state === 'open' ? 'text-fg' : 'text-fg-2']">
                        <Shuffle class="size-4.5 shrink-0 text-accent" aria-hidden="true" />
                        {{ $t('quiz.all.title') }}
                    </h2>
                    <p class="text-meta text-fg-2" data-testid="quiz-all-status">{{ allCard.status }}</p>
                </div>
                <UiButton
                    v-if="allCard.state === 'open'"
                    size="sm"
                    :to="signedIn ? '/quiz/all' : signInLink('/quiz/all')"
                    :aria-label="$t('quiz.all.startLabel')"
                    data-testid="quiz-all-start"
                >
                    {{ $t('quiz.start') }}
                </UiButton>
                <template v-else>
                    <Lock class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    <span class="sr-only">{{ $t('quiz.locked') }}</span>
                </template>
            </div>

            <ul class="flex flex-col gap-2.5" :aria-label="$t('quiz.phasesLabel')">
                <li
                    v-for="card in cards"
                    :key="card.summary.phase"
                    class="flex items-center gap-3.5 rounded-card bg-surface p-4"
                    data-testid="quiz-phase"
                    :data-phase="card.number"
                    :data-state="card.state"
                >
                    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                        <h2 :class="['type-display text-2xl leading-none', card.state === 'open' ? 'text-fg' : 'text-fg-2']">{{ card.name }}</h2>
                        <UiProgressBar v-if="card.state !== 'empty'" :value="card.summary.unlocked" :max="card.summary.total" :label="card.name" />
                        <p class="text-meta text-fg-muted" data-testid="quiz-phase-status">{{ card.status }}</p>
                    </div>
                    <UiButton
                        v-if="card.state === 'open'"
                        size="sm"
                        :to="signedIn ? `/quiz/${card.number}` : signInLink(`/quiz/${card.number}`)"
                        :aria-label="$t('quiz.startLabel', { phase: card.name })"
                        data-testid="quiz-start"
                    >
                        {{ $t('quiz.start') }}
                    </UiButton>
                    <template v-else>
                        <Lock class="size-4.5 shrink-0 text-fg-muted" aria-hidden="true" />
                        <span class="sr-only">{{ $t('quiz.locked') }}</span>
                    </template>
                </li>
            </ul>
        </template>

        <!-- Hunt slot after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="quiz" spot="page_end" class="ms-auto" />
    </div>
</template>

<script setup lang="ts">
/**
 * The quiz hub. Only the question index (id + title) is loaded here, with
 * explicit columns; question text is fetched for unlocked questions only when
 * a round starts (/quiz/[phase]). Nothing about the quiz is bundled.
 */
import { ArrowLeft, CircleAlert, Lock, Shuffle, WifiOff } from 'lucide-vue-next'
import { allPhasesSummary, freshUnlockedCount, MIXED_ROUND_SIZE, phaseNumber, phaseQuizState, phaseQuizSummaries, quizTotals, sortTitles, type QuizIndexEntry, type QuizTotals } from '#shared/catalog'
import { XP_VALUES } from '#shared/xp'

const { t } = useI18n()
const router = useRouter()
const user = useSupabaseUser()
const catalog = useCatalogStore()
const progress = useProgressStore()
const { online } = useOnlineStatus()
const { fetchIndex, fetchAnswerStats } = useQuiz()

useHead({ title: () => t('quiz.pageTitle') })

const signedIn = computed(() => Boolean(user.value))
const signInLink = (redirect: string) => ({ path: '/login', query: { redirect } })

const index = ref<QuizIndexEntry[]>([])
const totals = ref<QuizTotals | null>(null)
const answeredIds = ref<Set<number>>(new Set())
const state = ref<'loading' | 'ready' | 'offline' | 'error'>('loading')

async function load(force = false) {
    if (!online.value) {
        state.value = 'offline'
        return
    }
    state.value = 'loading'
    try {
        index.value = await fetchIndex(force)
        state.value = 'ready'
        void loadTotals()
    }
    catch {
        state.value = online.value ? 'error' : 'offline'
    }
}
onMounted(() => load())

/** Totals are a bonus: when they fail to load the hub still works, just without them. */
async function loadTotals() {
    const id = user.value?.id
    if (!id) {
        totals.value = null
        answeredIds.value = new Set()
        return
    }
    try {
        const rows = await fetchAnswerStats(id)
        totals.value = quizTotals(rows)
        answeredIds.value = new Set(rows.map(row => row.question_id))
    }
    catch {
        totals.value = null
    }
}

const totalStats = computed(() => {
    const value = totals.value
    if (!value) return []
    return [
        { key: 'answered', label: t('quiz.totals.answered'), value: String(value.answered) },
        { key: 'correct', label: t('quiz.totals.correct'), value: String(value.correct) },
        { key: 'score', label: t('quiz.totals.score'), value: value.score === null ? '–' : `${value.score}%` },
    ]
})

const ordered = computed(() => sortTitles(catalog.titles, 'release'))
const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

const titleOf = (slug: string) => catalog.title(slug)?.title ?? slug

const cards = computed(() => phaseQuizSummaries(index.value, ordered.value, watched.value).map((summary) => {
    const number = phaseNumber(summary.phase) ?? 0
    const name = t(phaseLabelKey(summary.phase))
    const cardState = phaseQuizState(summary)
    const status = phaseStatusText(summary, t, titleOf)
    return { summary, number, name, state: cardState, status }
}))

const allCard = computed(() => {
    const summary = allPhasesSummary(cards.value.map(card => card.summary))
    const cardState = summary.total === 0 ? 'empty' : summary.unlocked > 0 ? 'open' : 'locked'
    let status: string
    if (cardState === 'locked' && summary.nextSlug) status = t('quiz.all.locked', { title: titleOf(summary.nextSlug) })
    else {
        const fresh = signedIn.value ? freshUnlockedCount(index.value, ordered.value, watched.value, answeredIds.value) : 0
        const size = Math.min(MIXED_ROUND_SIZE, summary.unlocked)
        status = fresh > 0
            ? t('quiz.all.statusFresh', { n: size, fresh }, fresh)
            : t('quiz.all.status', { n: size }, size)
    }
    return { state: cardState, status }
})

function goBack() {
    if (window.history.state?.back) router.back()
    // The quiz lives under Ontdek (phase 10).
    else void navigateTo('/explore')
}
</script>
