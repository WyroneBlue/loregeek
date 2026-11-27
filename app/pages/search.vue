
<template>
    <div class="flex flex-col gap-4 pb-6" data-testid="search-page">
        <!-- Mobile (YSu1y): back + field. Tablet reaches this screen from the nav icon. -->
        <div class="-mx-gutter-m flex items-center gap-1 border-b border-border px-2 py-2 tablet:-mx-gutter-d tablet:px-gutter-d tablet:py-4">
            <UiIconButton :label="$t('search.back')" :icon="ArrowLeft" class="rtl:rotate-180" @click="goBack" />
            <UiSearchField
                ref="fieldRef"
                v-model="query"
                class="min-w-0 flex-1"
                :label="$t('search.label')"
                :placeholder="$t('search.placeholder')"
                @submit="focusField"
            />
        </div>

        <h1 class="sr-only">{{ $t('search.title') }}</h1>

        <p v-if="!searching" class="py-10 text-center text-ui text-fg-2" data-testid="search-prompt">
            {{ $t('search.prompt', { mode: $t(`timeline.mode.${settings.mode}`) }) }}
        </p>

        <section v-else-if="results.length > 0" :aria-labelledby="headingId">
            <h2 :id="headingId" class="pb-1 text-meta font-semibold tracking-wide text-fg-muted uppercase">
                {{ $t('search.resultsHeading', { n: results.length }) }}
            </h2>
            <ul>
                <li v-for="result in results" :key="result.title.slug">
                    <SearchResultRow :result="result" />
                </li>
            </ul>
        </section>

        <!-- No result (Y1gAF): suggestion, then titles outside the current mode. -->
        <section v-else class="flex flex-col gap-4" data-testid="search-empty">
            <UiEmptyState :title="$t('search.empty.title', { query: trimmedQuery })" :body="$t('search.empty.body')" />

            <div v-if="suggestion" class="flex flex-col gap-2" data-testid="search-suggestion">
                <p class="text-ui font-semibold text-fg">{{ $t('search.empty.didYouMean', { title: suggestion.title.title }) }}</p>
                <SearchResultRow :result="suggestion" />
            </div>

            <div v-if="outOfMode.length > 0" class="flex flex-col gap-3" data-testid="search-mode-hint">
                <p class="text-ui text-fg-2">
                    {{ $t('search.empty.otherMode', { mode: $t('timeline.mode.extreme'), titles: listFormat(outOfMode.map(title => title.title)) }) }}
                </p>
                <UiButton variant="secondary" size="sm" class="self-start" @click="settings.setMode('extreme')">
                    {{ $t('search.empty.switchMode', { mode: $t('timeline.mode.extreme') }) }}
                </UiButton>
            </div>

            <p v-if="multiverse.length > 0" class="text-ui text-fg-2" data-testid="search-multiverse">
                <i18n-t keypath="search.empty.multiverse" scope="global">
                    <template #titles>
                        <template v-for="(entry, index) in multiverse" :key="entry.slug">
                            <span v-if="index > 0">{{ index === multiverse.length - 1 ? $t('search.empty.and') : ', ' }}</span>
                            <NuxtLink :to="`/title/${entry.slug}`" class="font-semibold text-fg underline underline-offset-2">{{ entry.title }}</NuxtLink>
                        </template>
                    </template>
                </i18n-t>
            </p>

            <!-- Hunt slot after the suggestions, so nothing moves. -->
            <EasterEggsCollectibleSlot area="search" spot="empty_state" class="mx-auto" />
        </section>

        <!-- Hunt slot under the prompt, the last thing on the empty page. -->
        <EasterEggsCollectibleSlot v-if="!searching" area="search" spot="prompt" class="mx-auto" />

        <p class="sr-only" role="status" aria-live="polite">{{ liveStatus }}</p>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const settings = useSettingsStore()

useHead({ title: () => t('search.title') })

const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
const fieldRef = ref<{ $el: HTMLElement } | null>(null)
const headingId = `search-results-${useId()}`

const { results, searching, suggestion, outOfMode, multiverse } = useSearch(query)
const trimmedQuery = computed(() => query.value.trim())

const liveStatus = computed(() => {
    if (!searching.value) return ''
    return results.value.length > 0 ? t('search.resultsHeading', { n: results.value.length }) : t('search.empty.status')
})

function listFormat(items: string[]): string {
    return new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(items)
}

function focusField() {
    fieldRef.value?.$el.querySelector('input')?.focus()
}

function goBack() {
    if (window.history.length > 1 && window.history.state?.back) router.back()
    else navigateTo('/')
}

// Keep the query in the URL (replace, so Back leaves the screen in one step).
watch(query, (value) => {
    const q = value.trim()
    router.replace({ query: q ? { q } : {} })
})

onMounted(focusField)
</script>
