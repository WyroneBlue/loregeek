<template>
    <!-- Ontdek hub (u7ZLCF / gqSgh): Werelden as the large card, then quiz,
         multiverse and hidden extras. Aarde is reached through the
         Ruimte | Aarde switch inside Werelden. -->
    <div class="pb-8 desktop:pt-10 desktop:pb-16" data-testid="explore-hub">
        <header class="flex h-16 items-center tablet:h-auto tablet:pt-6 tablet:pb-5 desktop:pt-0 desktop:pb-6">
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('explore.title') }}</h1>
        </header>

        <div class="flex flex-col gap-4 pt-1 desktop:flex-row desktop:gap-6 desktop:pt-0">
            <section
                class="relative flex h-80 flex-col justify-end gap-2 overflow-hidden rounded-card border border-border bg-bg-raised p-5 desktop:h-auto desktop:min-h-130 desktop:flex-1 desktop:p-8"
                :aria-labelledby="`${uid}-worlds`"
                data-testid="hub-worlds"
            >
                <!-- Decorative orbits in place of the 3D render (h8FzR); nothing 3D loads here. -->
                <svg class="absolute -end-16 -top-20 h-[26rem] w-[26rem] text-border desktop:-end-10 desktop:-top-24 desktop:h-[40rem] desktop:w-[40rem]" viewBox="0 0 400 400" fill="none" aria-hidden="true">
                    <circle cx="200" cy="200" r="190" stroke="currentColor" stroke-width="1" />
                    <circle cx="200" cy="200" r="140" stroke="currentColor" stroke-width="1" />
                    <circle cx="200" cy="200" r="90" stroke="currentColor" stroke-width="1" />
                    <circle cx="200" cy="200" r="34" class="fill-surface-2" />
                    <circle cx="340" cy="200" r="10" class="fill-accent" />
                    <circle cx="263" cy="137" r="7" class="fill-fg-2" />
                    <circle cx="200" cy="10" r="6" class="fill-fg-muted" />
                </svg>
                <h2 :id="`${uid}-worlds`" class="relative font-poster text-[2.75rem] leading-[0.92] font-extrabold tracking-display text-fg uppercase desktop:text-[4.5rem]">
                    {{ $t('explore.worlds.title') }}
                </h2>
                <p class="relative text-sm text-fg-2 desktop:max-w-130 desktop:text-base">{{ $t('explore.worlds.body', { n: locationCount }) }}</p>
                <NuxtLink to="/explore/worlds" class="relative -my-1.5 inline-flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover desktop:hidden" data-testid="hub-worlds-link">
                    {{ $t('explore.worlds.open') }}
                    <ArrowRight class="size-4 rtl:-scale-x-100" aria-hidden="true" />
                </NuxtLink>
                <div class="relative mt-2 hidden desktop:block">
                    <UiButton to="/explore/worlds" variant="primary" data-testid="hub-worlds-button">
                        {{ $t('explore.worlds.open') }}
                    </UiButton>
                </div>
            </section>

            <!-- At least as tall as the Werelden card; a card whose title wraps makes both columns taller instead of sticking out. -->
            <ul class="flex flex-col gap-4 desktop:min-h-130 desktop:w-95 desktop:shrink-0">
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
        </div>

        <!-- A place where the hunt can hide a collectible: after everything else, so nothing moves. -->
        <EasterEggsCollectibleSlot area="explore" spot="page_end" class="mt-6 ms-auto" />
    </div>
</template>

<script setup lang="ts">
import { ArrowRight, Brain, GitBranch, Sparkles } from 'lucide-vue-next'
import { MULTIVERSE_UNIVERSE_CODES } from '#shared/schemas'
import type { QuizIndexEntry } from '#shared/catalog'
import { locations } from '~/data/catalog'

const { t } = useI18n()
useHead({ title: () => t('explore.title') })

const uid = useId()
const progress = useProgressStore()
const extras = useExtrasStore()
const { fetchIndex } = useQuiz()
const { online } = useOnlineStatus()

const locationCount = locations.length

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
