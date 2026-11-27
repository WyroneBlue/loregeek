
<template>
    <!-- Desktop nav search (avToc / vaMR2): combobox + listbox. Arrow up/down
         choose, Enter opens, Esc closes; Enter without a choice shows all results.
         Shared dropdown (POLISH siHJi): grows from the field (origin top end),
         200 ms in / 150 ms out, mounted only while open (like the
         notifications menu), closes on outside press and Esc. -->
    <div ref="rootEl" class="relative" @focusout="onFocusOut">
        <form role="search" :aria-label="$t('nav.search')" @submit.prevent="submitAll">
            <label :for="inputId" class="sr-only">{{ $t('search.label') }}</label>
            <Search class="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-fg-2" aria-hidden="true" />
            <input
                :id="inputId"
                ref="inputEl"
                v-model="query"
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                :aria-expanded="open ? 'true' : 'false'"
                :aria-controls="listId"
                :aria-activedescendant="activeId"
                enterkeyhint="search"
                autocomplete="off"
                :placeholder="$t('search.placeholder')"
                class="h-11 w-full rounded-control border border-transparent bg-surface-2 ps-9 pe-3 text-sm text-fg transition-colors duration-150 placeholder:text-fg-2 hover:border-border-strong"
                data-testid="search-combobox"
                @focus="expanded = true"
                @input="onInput"
                @keydown="onKeydown"
            >
        </form>

        <Transition name="lg-popover">
            <div
                v-if="open"
                class="surface-popover absolute end-0 top-full z-40 mt-2 w-[26rem] max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rtl:origin-top-left"
                data-testid="search-dropdown"
            >
                <p v-if="results.length > 0" :id="headingId" class="px-3 pt-3 pb-1 text-meta font-semibold tracking-wide text-fg-muted uppercase">
                    {{ $t('search.resultsHeading', { n: results.length }) }}
                </p>
                <div v-else :id="headingId">
                    <UiEmptyState
                        :icon="SearchX"
                        :title="$t('search.empty.title', { query: query.trim() })"
                        :body="$t('search.empty.body')"
                        heading-tag="p"
                        size="sm"
                    />
                </div>
                <ul :id="listId" role="listbox" :aria-labelledby="headingId" class="flex flex-col px-1">
                    <li
                        v-for="(result, index) in visible"
                        :id="optionId(index)"
                        :key="result.title.slug"
                        role="option"
                        :aria-selected="index === activeIndex ? 'true' : 'false'"
                        class="cursor-pointer"
                        @mousedown.prevent
                        @mousemove="activeIndex = index"
                        @click="openResult(result)"
                    >
                        <SearchResultRow :result="result" as-option :active="index === activeIndex" />
                    </li>
                </ul>
                <div class="flex flex-col border-t border-border px-3 pb-2">
                    <NuxtLink
                        :to="allResultsRoute"
                        class="inline-flex min-h-11 items-center self-start text-ui font-semibold whitespace-nowrap text-accent"
                        data-testid="search-see-all"
                        @click="close"
                    >
                        {{ $t('search.dropdown.seeAll') }}
                    </NuxtLink>
                    <p class="text-meta text-fg-muted">{{ $t('search.dropdown.keys') }}</p>
                </div>
            </div>
        </Transition>

        <p class="sr-only" role="status" aria-live="polite">{{ liveStatus }}</p>
    </div>
</template>

<script setup lang="ts">
import { Search, SearchX } from 'lucide-vue-next'
import type { SearchResult } from '~/composables/useSearch'

const MAX_VISIBLE = 5

const { t } = useI18n()
const route = useRoute()
const query = ref('')
const expanded = ref(false)
const activeIndex = ref(-1)
const rootEl = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)
const uid = useId()
const inputId = `search-${uid}`
const listId = `search-list-${uid}`
const headingId = `search-heading-${uid}`

const { results, searching } = useSearch(query)
const visible = computed(() => results.value.slice(0, MAX_VISIBLE))
const open = computed(() => expanded.value && searching.value)
const optionId = (index: number) => `${listId}-opt-${index}`
const activeId = computed(() => (open.value && activeIndex.value >= 0 ? optionId(activeIndex.value) : undefined))
const allResultsRoute = computed(() => ({ path: '/search', query: { q: query.value.trim() } }))
const liveStatus = computed(() => !open.value ? '' : (results.value.length > 0 ? t('search.resultsHeading', { n: results.value.length }) : t('search.empty.status')))

function close() {
    expanded.value = false
    activeIndex.value = -1
}

function onInput() {
    expanded.value = true
    activeIndex.value = -1
}

function openResult(result: SearchResult) {
    close()
    query.value = ''
    navigateTo(`/title/${result.title.slug}`)
}

function submitAll() {
    const active = visible.value[activeIndex.value]
    if (active) return openResult(active)
    if (!searching.value) return
    const q = query.value.trim()
    close()
    navigateTo({ path: '/search', query: { q } })
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
        if (open.value) {
            event.preventDefault()
            close()
        }
        return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    if (!searching.value) return
    expanded.value = true
    const count = visible.value.length
    if (count === 0) return
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = activeIndex.value === -1 ? (step === 1 ? 0 : count - 1) : (activeIndex.value + step + count) % count
}

function onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null
    if (!next || !rootEl.value?.contains(next)) close()
}

usePopover({ open, root: rootEl, trigger: inputEl, onClose: close })

// A navigation (also via "see all") ends with the dropdown closed.
watch(() => route.fullPath, close)
</script>
