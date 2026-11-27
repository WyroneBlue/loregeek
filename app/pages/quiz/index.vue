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

        <ul v-else class="flex flex-col gap-2.5" :aria-label="$t('quiz.phasesLabel')">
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
import { ArrowLeft, CircleAlert, Lock, WifiOff } from 'lucide-vue-next'
import { phaseNumber, phaseQuizState, phaseQuizSummaries, sortTitles, type QuizIndexEntry } from '#shared/catalog'
import { XP_VALUES } from '#shared/xp'

const { t } = useI18n()
const router = useRouter()
const user = useSupabaseUser()
const catalog = useCatalogStore()
const progress = useProgressStore()
const { online } = useOnlineStatus()
const { fetchIndex } = useQuiz()

useHead({ title: () => t('quiz.pageTitle') })

const signedIn = computed(() => Boolean(user.value))
const signInLink = (redirect: string) => ({ path: '/login', query: { redirect } })

const index = ref<QuizIndexEntry[]>([])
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
    }
    catch {
        state.value = online.value ? 'error' : 'offline'
    }
}
onMounted(() => load())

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

function goBack() {
    if (window.history.state?.back) router.back()
    // The quiz lives under Ontdek (phase 10).
    else void navigateTo('/explore')
}
</script>
