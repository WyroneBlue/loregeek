<template>
    <!-- One quiz round per phase: question (qTbjQ / igbwv), answer feedback
         (lcvex) and result (huoq6). Answers are checked only by fn_answer_quiz;
         the client never sees an answer before it has answered. -->
    <div class="mx-auto flex min-h-dvh w-full max-w-180 flex-col tablet:min-h-[calc(100dvh-4rem)] desktop:min-h-0 desktop:pt-10 desktop:pb-18" data-testid="quiz-round" :data-step="step">
        <!-- Top bar: mobile back + heading; desktop breadcrumb, heading and Esc hint. -->
        <NuxtLink to="/quiz" class="hidden min-h-11 items-center gap-1.5 self-start rounded-control-inner text-sm font-medium text-fg-2 hover:text-fg desktop:mb-6 desktop:inline-flex">
            <ArrowLeft class="size-4 rtl:-scale-x-100" aria-hidden="true" />
            {{ $t('quiz.round.backToQuiz') }}
        </NuxtLink>
        <div class="-ms-3 flex h-16 items-center gap-1 desktop:ms-0 desktop:h-auto desktop:items-end desktop:justify-between desktop:gap-4 desktop:pb-6">
            <UiIconButton class="desktop:hidden" :label="$t('quiz.round.stop')" :icon="ArrowLeft" mirror @click="exit" />
            <h1 class="type-display truncate text-title leading-none text-fg desktop:text-[2.5rem]" data-testid="quiz-heading">
                <span class="desktop:hidden">{{ mobileHeading }}</span>
                <span class="hidden desktop:inline">{{ desktopHeading }}</span>
            </h1>
            <p v-if="state === 'ready' && step !== 'result'" class="hidden shrink-0 text-meta text-fg-muted desktop:block">{{ $t('quiz.round.escHint') }}</p>
        </div>

        <div v-if="state === 'loading'" class="flex flex-col gap-4 pt-1" aria-busy="true" :aria-label="$t('quiz.loading')">
            <UiSkeleton class="h-1 w-full" />
            <UiSkeleton class="h-20 w-full" />
            <UiSkeleton v-for="n in 4" :key="n" class="h-14 w-full rounded-control" />
        </div>

        <div v-else-if="state !== 'ready'" class="flex flex-1 items-center justify-center">
            <UiEmptyState
                :icon="state === 'offline' ? WifiOff : state === 'locked' ? Lock : CircleAlert"
                :title="unavailableTitle"
                :body="unavailableBody"
                data-testid="quiz-round-unavailable"
            >
                <template #action>
                    <UiButton v-if="state === 'error' || state === 'offline'" variant="secondary" @click="load">{{ $t('quiz.retry') }}</UiButton>
                    <UiButton v-else variant="secondary" to="/quiz">{{ $t('quiz.round.backToQuiz') }}</UiButton>
                </template>
            </UiEmptyState>
        </div>

        <!-- Question + feedback -->
        <template v-else-if="current && step !== 'result'">
            <div class="flex flex-1 flex-col gap-6 pt-1 pb-6">
                <div class="flex gap-1.5" role="progressbar" :aria-label="$t('quiz.round.progressLabel', { n: position + 1, total: questions.length })" aria-valuemin="1" :aria-valuemax="questions.length" :aria-valuenow="position + 1">
                    <span v-for="(q, i) in questions" :key="q.id" :class="['h-1 flex-1 rounded-full', i <= position ? 'bg-accent' : 'bg-surface-2']" />
                </div>

                <div class="flex items-center gap-2 desktop:gap-2.5">
                    <span class="w-7 shrink-0 desktop:w-8"><UiPoster :src="currentTitle?.poster_url" alt="" size="fill" /></span>
                    <p class="text-meta font-semibold text-fg-2 desktop:text-sm" data-testid="quiz-context">{{ $t('quiz.round.about', { title: currentTitle?.title ?? current.title_slug, phase: questionPhaseName }) }}</p>
                </div>

                <h2 :id="questionId" class="text-[1.375rem] leading-snug font-semibold text-fg desktop:text-[1.875rem]" data-testid="quiz-question">{{ current.question }}</h2>

                <div role="group" :aria-labelledby="questionId" class="grid grid-cols-1 gap-2.5 desktop:grid-cols-2 desktop:gap-3" data-testid="quiz-options">
                    <button
                        v-for="(option, i) in current.options"
                        :key="i"
                        type="button"
                        :disabled="step !== 'question' || answering"
                        :aria-pressed="step === 'feedback' ? i === lastAnswer?.chosen : undefined"
                        :class="['flex min-h-14 items-center gap-3.5 rounded-control border px-4 text-start desktop:min-h-16 desktop:px-4.5', optionClass(i)]"
                        data-testid="quiz-option"
                        :data-index="i"
                        :data-result="optionResult(i)"
                        @click="choose(i)"
                    >
                        <span :class="['flex size-7 shrink-0 items-center justify-center rounded-full text-meta font-bold desktop:size-7.5 desktop:text-sm', letterClass(i)]" aria-hidden="true">{{ letter(i) }}</span>
                        <span class="min-w-0 flex-1 text-base font-semibold text-fg desktop:text-[1.0625rem]">{{ option }}</span>
                        <CircleCheck v-if="optionResult(i) === 'correct'" class="size-5 shrink-0 text-watched" aria-hidden="true" />
                        <CircleX v-else-if="optionResult(i) === 'wrong'" class="size-5 shrink-0 text-danger" aria-hidden="true" />
                        <span v-else class="hidden shrink-0 text-xs text-fg-muted desktop:inline" aria-hidden="true">{{ i + 1 }}</span>
                    </button>
                </div>
                <p v-if="step === 'question'" class="hidden text-meta text-fg-muted desktop:block">{{ $t('quiz.round.keysHint', { max: current.options.length }) }}</p>
                <p v-if="answerError" class="text-sm text-danger" role="alert" data-testid="quiz-answer-error">{{ answerError }}</p>

                <div class="flex-1 desktop:hidden" />
            </div>

            <!-- Feedback (lcvex): bottom panel on mobile, a card under the options on desktop. -->
            <section
                v-if="step === 'feedback' && lastAnswer"
                ref="feedbackEl"
                tabindex="-1"
                :aria-labelledby="feedbackId"
                :class="[
                    'sticky bottom-0 -mx-gutter-m flex flex-col gap-3 border-t bg-bg-raised px-5 pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] focus:outline-none',
                    'tablet:-mx-gutter-d desktop:static desktop:mx-0 desktop:rounded-card desktop:border desktop:px-6 desktop:py-5',
                    lastAnswer.correct ? 'border-watched' : 'border-danger',
                ]"
                data-testid="quiz-feedback"
                :data-correct="lastAnswer.correct"
            >
                <div class="flex items-center gap-2.5">
                    <component :is="lastAnswer.correct ? CircleCheck : CircleX" :class="['size-6 shrink-0', lastAnswer.correct ? 'text-watched' : 'text-danger']" aria-hidden="true" />
                    <h2 :id="feedbackId" :class="['type-display text-[1.875rem] leading-none', lastAnswer.correct ? 'text-watched' : 'text-danger']">
                        {{ lastAnswer.correct ? $t('quiz.round.correct') : $t('quiz.round.wrong') }}
                    </h2>
                </div>
                <p v-if="!lastAnswer.correct" class="text-ui text-fg-2" data-testid="quiz-right-answer">{{ $t('quiz.round.rightAnswer', { answer: current.options[lastAnswer.correctOption] }) }}</p>
                <p v-if="lastAnswer.xp > 0" class="text-ui font-semibold text-accent" data-testid="quiz-xp">{{ $t('quiz.round.xp', { xp: lastAnswer.xp }) }}</p>
                <p v-else-if="lastAnswer.correct" class="text-ui text-fg-muted" data-testid="quiz-no-xp">{{ $t('quiz.round.noXp') }}</p>
                <UiButton block class="desktop:w-auto desktop:self-start" data-testid="quiz-next" @click="next">
                    {{ isLast ? $t('quiz.round.finish') : $t('quiz.round.next') }}
                </UiButton>
            </section>
        </template>

        <!-- Result (huoq6) -->
        <section v-else-if="step === 'result'" ref="resultEl" tabindex="-1" class="flex flex-col gap-6 pt-1 pb-9 focus:outline-none" :aria-labelledby="resultId" data-testid="quiz-result">
            <div class="flex flex-col items-center gap-1 pt-4 pb-2 text-center">
                <h2 :id="resultId" class="type-display text-[6rem] leading-none text-accent" data-testid="quiz-score">{{ $t('quiz.result.score', { correct: round.correct, total: questions.length }) }}</h2>
                <p class="text-base font-semibold text-fg-2" data-testid="quiz-score-xp">
                    {{ round.xp > 0 ? $t('quiz.result.scoreXp', { xp: round.xp }) : $t('quiz.result.scoreNoXp') }}
                </p>
            </div>

            <ul :aria-label="$t('quiz.result.reviewLabel')">
                <li v-for="item in reviewItems" :key="item.id" class="flex gap-3 border-b border-border py-3 last:border-b-0" data-testid="quiz-result-item" :data-correct="item.correct">
                    <component :is="item.correct ? CircleCheck : CircleX" :class="['mt-0.5 size-5.5 shrink-0', item.correct ? 'text-watched' : 'text-danger']" aria-hidden="true" />
                    <span class="sr-only">{{ item.correct ? $t('quiz.result.answerCorrect') : $t('quiz.result.answerWrong') }}</span>
                    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span class="text-[0.9375rem] font-semibold text-fg">{{ item.question }}</span>
                        <span v-if="item.correct" class="text-meta text-fg-muted">{{ item.answer }}</span>
                        <span v-else class="text-meta text-danger">{{ $t('quiz.result.yourAnswer', { chosen: item.chosen, answer: item.answer }) }}</span>
                    </span>
                </li>
            </ul>

            <p v-if="unlockNext" class="text-sm text-fg-muted" data-testid="quiz-unlock-next">{{ unlockNext }}</p>

            <div class="flex gap-2.5">
                <UiButton variant="secondary" class="flex-1" data-testid="quiz-again" @click="again">{{ $t('quiz.result.again') }}</UiButton>
                <UiButton class="flex-1" to="/quiz" data-testid="quiz-done">{{ $t('quiz.result.done') }}</UiButton>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, CircleAlert, CircleCheck, CircleX, Lock, WifiOff } from 'lucide-vue-next'
import {
    allPhasesSummary,
    emptyRound,
    MAIN_PHASES,
    mixedRoundQuestions,
    phaseQuizSummaries,
    recordAnswer,
    retryRound,
    roundQuestions,
    sortTitles,
    type QuizIndexEntry,
    type QuizQuestionView,
    type QuizRound,
    type QuizRoundAnswer,
} from '#shared/catalog'

definePageMeta({ middleware: 'auth', hideBottomNav: true })

const { t } = useI18n()
const route = useRoute()
const catalog = useCatalogStore()
const progress = useProgressStore()
const rewards = useRewardsSyncRequest()
const { online } = useOnlineStatus()
const user = useSupabaseUser()
const { fetchIndex, fetchQuestions, fetchAnswerStats, answer } = useQuiz()

/** /quiz/all: one round over every phase ("Alle fases"). */
const isAll = computed(() => route.params.phase === 'all')
const phase = computed(() => {
    const n = Number(route.params.phase)
    return Number.isInteger(n) && n >= 1 && n <= MAIN_PHASES.length ? MAIN_PHASES[n - 1]! : null
})
const phaseName = computed(() => {
    if (isAll.value) return t('quiz.all.title')
    return phase.value ? t(phaseLabelKey(phase.value)) : ''
})

const uid = useId()
const questionId = `quiz-question-${uid}`
const feedbackId = `quiz-feedback-${uid}`
const resultId = `quiz-result-${uid}`

const state = ref<'loading' | 'ready' | 'locked' | 'missing' | 'offline' | 'error'>('loading')
const step = ref<'question' | 'feedback' | 'result'>('question')
const questions = ref<QuizQuestionView[]>([])
const indexEntries = ref<QuizIndexEntry[]>([])
const position = ref(0)
const round = ref<QuizRound>(emptyRound())
const answering = ref(false)
const answerError = ref<string | null>(null)
const feedbackEl = ref<HTMLElement | null>(null)
const resultEl = ref<HTMLElement | null>(null)

const current = computed(() => questions.value[position.value] ?? null)
const currentTitle = computed(() => (current.value ? catalog.title(current.value.title_slug) : undefined))
const isLast = computed(() => position.value >= questions.value.length - 1)
/** The phase of the current question: in "Alle fases" each question names its own phase. */
const questionPhaseName = computed(() => {
    const label = currentTitle.value?.phase
    if (!isAll.value) return phaseName.value
    return label ? t(phaseLabelKey(label)) : ''
})
const lastAnswer = computed<QuizRoundAnswer | null>(() => (current.value ? round.value.answers.find(a => a.questionId === current.value!.id) ?? null : null))

const ordered = computed(() => sortTitles(catalog.titles, 'release'))
const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

const mobileHeading = computed(() => {
    if (step.value === 'result') return t('quiz.result.heading', { phase: phaseName.value })
    if (state.value !== 'ready') return t('quiz.title')
    return t('quiz.round.questionOf', { n: position.value + 1, total: questions.value.length })
})
const desktopHeading = computed(() => {
    if (step.value === 'result' || state.value !== 'ready') return t('quiz.result.heading', { phase: phaseName.value })
    return t('quiz.round.desktopHeading', { phase: phaseName.value, n: position.value + 1, total: questions.value.length })
})
useHead({ title: () => `${desktopHeading.value} · ${t('quiz.pageTitle')}` })

const unavailableTitle = computed(() => ({
    offline: t('quiz.offlineTitle'),
    error: t('quiz.errorTitle'),
    locked: t('quiz.round.unavailableTitle'),
    missing: t('quiz.round.unavailableTitle'),
    loading: '',
    ready: '',
})[state.value])
const unavailableBody = computed(() => ({
    offline: t('quiz.offlineBody'),
    error: t('quiz.errorBody'),
    locked: t('quiz.round.unavailableBody'),
    missing: t('quiz.round.unavailableBody'),
    loading: '',
    ready: '',
})[state.value])

async function load() {
    const target = phase.value
    if (!target && !isAll.value) {
        state.value = 'missing'
        return
    }
    if (!online.value) {
        state.value = 'offline'
        return
    }
    state.value = 'loading'
    try {
        // fn_answer_quiz checks progress in the database: send pending ticks first.
        await progress.flushPending().catch(() => undefined)
        const index = await fetchIndex()
        indexEntries.value = index
        const ids = target
            ? roundQuestions(index, ordered.value, target, watched.value).map(q => q.id)
            : mixedRoundQuestions(index, ordered.value, watched.value, await answeredIds(), Date.now() % 2147483647).map(q => q.id)
        if (ids.length === 0) {
            state.value = 'locked'
            return
        }
        const loaded = await fetchQuestions(ids)
        const byId = new Map(loaded.map(q => [q.id, q]))
        questions.value = ids.map(id => byId.get(id)).filter((q): q is QuizQuestionView => Boolean(q))
        if (questions.value.length === 0) {
            state.value = 'locked'
            return
        }
        position.value = 0
        round.value = emptyRound()
        step.value = 'question'
        state.value = 'ready'
    }
    catch {
        state.value = online.value ? 'error' : 'offline'
    }
}
/** Questions answered before, so "Alle fases" can put new ones first (empty when this fails). */
async function answeredIds(): Promise<Set<number>> {
    const id = user.value?.id
    if (!id) return new Set()
    try {
        return new Set((await fetchAnswerStats(id)).map(row => row.question_id))
    }
    catch {
        return new Set()
    }
}

onMounted(load)
watch(() => route.params.phase, load)

async function choose(option: number) {
    const question = current.value
    if (!question || step.value !== 'question' || answering.value) return
    answering.value = true
    answerError.value = null
    try {
        const result = await answer(question.id, option)
        round.value = recordAnswer(round.value, question.id, option, result)
        step.value = 'feedback'
        if (round.value.answers.at(-1)?.xp) rewards.value++
        await nextTick()
        feedbackEl.value?.focus()
    }
    catch (error) {
        const code = (error as { code?: string } | null)?.code
        const message = (error as { message?: string } | null)?.message ?? ''
        answerError.value = code === '42501' || message.includes('title_not_watched') ? t('quiz.round.notWatched') : t('quiz.round.answerError')
    }
    finally {
        answering.value = false
    }
}

async function next() {
    if (isLast.value) {
        step.value = 'result'
        await nextTick()
        resultEl.value?.focus()
        return
    }
    position.value++
    step.value = 'question'
    answerError.value = null
}

/** "Opnieuw": the same questions from the start; the server gives no XP for any of them now. */
function again() {
    round.value = retryRound()
    position.value = 0
    step.value = 'question'
    answerError.value = null
}

function exit() {
    void navigateTo('/quiz')
}

const reviewItems = computed(() => questions.value.flatMap((q) => {
    const a = round.value.answers.find(entry => entry.questionId === q.id)
    if (!a) return []
    return [{ id: q.id, question: q.question, correct: a.correct, chosen: q.options[a.chosen] ?? '', answer: q.options[a.correctOption] ?? '' }]
}))

/** "Kijk Thor om de volgende 2 vragen van Fase 1 vrij te spelen": the one title the hub also names. */
const unlockNext = computed(() => {
    const titleOf = (slug: string) => catalog.title(slug)?.title ?? slug
    if (isAll.value) {
        const summary = allPhasesSummary(phaseQuizSummaries(indexEntries.value, ordered.value, watched.value))
        return summary.nextSlug ? t('quiz.result.unlockNextAll', { title: titleOf(summary.nextSlug) }) : null
    }
    if (!phase.value) return null
    const summary = phaseQuizSummaries(indexEntries.value, ordered.value, watched.value).find(entry => entry.phase === phase.value)
    return unlockNextText(summary, phaseName.value, t, slug => catalog.title(slug)?.title ?? slug)
})

const LETTERS = 'ABCDEF'
const letter = (i: number) => LETTERS[i] ?? String(i + 1)

function optionResult(i: number): 'correct' | 'wrong' | null {
    const a = lastAnswer.value
    if (step.value !== 'feedback' || !a) return null
    if (i === a.correctOption) return 'correct'
    if (i === a.chosen) return 'wrong'
    return null
}

function optionClass(i: number): string {
    const result = optionResult(i)
    if (result === 'correct') return 'border-watched bg-watched/10'
    if (result === 'wrong') return 'border-danger bg-danger/10'
    // Hover fades only while choosing; the result colours appear at once.
    return step.value === 'question' ? 'border-border-strong bg-surface transition-colors duration-150 hover:bg-surface-hover' : 'border-border-strong bg-surface'
}

function letterClass(i: number): string {
    const result = optionResult(i)
    if (result === 'correct') return 'bg-watched text-bg'
    if (result === 'wrong') return 'bg-danger text-bg'
    return 'bg-surface-2 text-fg-2'
}

/** Keys 1–n choose an option, Esc stops (igbwv: "Esc om te stoppen"). */
function onKeydown(event: KeyboardEvent) {
    if (state.value !== 'ready' || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target as HTMLElement | null
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
    if (event.key === 'Escape' && step.value !== 'result') {
        event.preventDefault()
        exit()
        return
    }
    const n = Number(event.key)
    if (step.value === 'question' && current.value && Number.isInteger(n) && n >= 1 && n <= current.value.options.length) {
        event.preventDefault()
        void choose(n - 1)
    }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>
