<template>
    <!-- Ontdek hub (m5Zfm mobile / OCyUX desktop): quiz, multiverse and hidden
         extras. The places of the MCU are reached from each title page
         (/location/<id>), so the hub no longer has a Werelden card. -->
    <div class="pb-8 desktop:pt-10 desktop:pb-16" data-testid="explore-hub">
        <header class="flex h-16 items-center tablet:h-auto tablet:pt-6 tablet:pb-5 desktop:pt-0 desktop:pb-6">
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('explore.title') }}</h1>
        </header>

        <ul class="flex flex-col gap-4 pt-1 desktop:flex-row desktop:gap-6 desktop:pt-0">
            <li class="desktop:flex-1">
                <ExploreHubCard to="/quiz" :icon="Brain" :title="$t('explore.quiz.title')" :body="$t('explore.quiz.body')" :meta="quizMeta" testid="hub-quiz" />
            </li>
            <li class="desktop:flex-1">
                <ExploreHubCard
                    to="/explore/multiverse"
                    :icon="GitBranch"
                    :title="$t('explore.multiverse.title')"
                    :body="$t('explore.multiverse.body')"
                    :meta="$t('explore.multiverse.meta', { n: MULTIVERSE_UNIVERSE_CODES.length })"
                    testid="hub-multiverse"
                />
            </li>
            <li class="desktop:flex-1">
                <ExploreHubCard
                    to="/explore/extras"
                    :icon="Sparkles"
                    :title="$t('explore.extras.title')"
                    :body="$t('explore.extras.body')"
                    :meta="$t('explore.extras.meta', { found: extras.counts.itemsFound, total: extras.counts.itemsTotal })"
                    testid="hub-extras"
                />
            </li>
        </ul>

        <!-- A place where the hunt can hide a collectible: after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="explore" spot="page_end" class="mt-6 ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { Brain, GitBranch, Sparkles } from 'lucide-vue-next'
import { MULTIVERSE_UNIVERSE_CODES } from '#shared/schemas'
import type { QuizIndexEntry } from '#shared/catalog'

const { t } = useI18n()
useHead({ title: () => t('explore.title') })

const progress = useProgressStore()
const extras = useExtrasStore()
const { fetchIndex } = useQuiz()
const { online } = useOnlineStatus()

// Quiz meta: questions unlocked by watched titles. Hidden until the index
// loads (offline or on an error the card simply has no count).
const quizIndex = ref<QuizIndexEntry[] | null>(null)
onMounted(async () => {
    if (!online.value) return
    try {
        quizIndex.value = await fetchIndex()
    }
    catch {
        quizIndex.value = null
    }
})

const quizMeta = computed(() => {
    if (!quizIndex.value) return undefined
    const unlocked = quizIndex.value.filter(entry => progress.statusOf(entry.title_slug) === 'watched').length
    return t('explore.quiz.meta', { n: unlocked }, unlocked)
})
</script>
