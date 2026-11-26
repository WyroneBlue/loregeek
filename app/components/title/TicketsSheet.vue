<template>
    <!-- Tickets: sheet on mobile (yLQzc), dialog on desktop (M4uuqe). Links go
         to the cinema chains' own sites; Loregeek sells nothing itself. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('tickets.title', { title: shortName })"
        dialog-size="lg"
        data-testid="tickets-sheet"
        @update:open="emit('update:open', $event)"
    >
        <div class="flex flex-col gap-4">
            <p class="text-sm text-fg-2">{{ $t('tickets.from', { date: releaseDate }) }}</p>

            <div class="flex items-center justify-between gap-3">
                <label :for="selectId" class="text-sm text-fg-2">{{ $t('tickets.country') }}</label>
                <div class="relative">
                    <select
                        :id="selectId"
                        v-model="country"
                        class="h-11 appearance-none rounded-control border border-border-strong bg-surface-2 ps-3 pe-9 text-sm font-semibold text-fg"
                        data-testid="tickets-country"
                    >
                        <option v-for="code in countries" :key="code" :value="code">{{ countryName(code) }}</option>
                    </select>
                    <ChevronDown class="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-fg-2" aria-hidden="true" />
                </div>
            </div>

            <ul v-if="visible.length > 0" class="overflow-hidden rounded-card bg-surface" data-testid="tickets-list">
                <li v-for="provider in visible" :key="provider.code" class="border-b border-border last:border-b-0">
                    <a
                        :href="provider.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex min-h-16 items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-surface-hover"
                        :aria-label="$t('tickets.open', { name: provider.name, host: provider.host })"
                    >
                        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span class="text-ui font-semibold text-fg">{{ provider.name }}</span>
                            <span class="text-meta text-fg-muted">{{ provider.host }}</span>
                        </span>
                        <SquareArrowOutUpRight class="size-4.5 shrink-0 text-accent rtl:-scale-x-100" aria-hidden="true" />
                    </a>
                </li>
            </ul>
            <p v-else class="text-sm text-fg-muted">{{ $t('tickets.empty') }}</p>
        </div>

        <template #note>
            <p class="text-meta text-fg-muted">{{ $t('tickets.note', { app: appName }) }}</p>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { ChevronDown, SquareArrowOutUpRight } from 'lucide-vue-next'
import { parseIsoDate, shortTitle } from '#shared/catalog'

const props = defineProps<{
    open: boolean
    title: string
    releaseDate: string
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

const { locale } = useI18n()
const { formatDate } = useFormat()
const appName = useRuntimeConfig().public.appName as string
const { providers, load } = useTicketProviders()
const selectId = `tickets-country-${useId()}`

const shortName = computed(() => shortTitle(props.title))
const releaseDate = computed(() => formatDate(parseIsoDate(props.releaseDate), { day: 'numeric', month: 'long' }))
const countries = computed(() => providerCountries(providers.value))

/** Default country from the UI language (nl -> NL), else the first one listed. */
function defaultCountry(): string {
    const fromLocale = locale.value === 'nl' ? 'NL' : locale.value.toUpperCase()
    return countries.value.includes(fromLocale) ? fromLocale : countries.value[0] ?? ''
}

const country = ref(defaultCountry())
watch(countries, () => {
    if (!countries.value.includes(country.value)) country.value = defaultCountry()
})

const visible = computed(() => providers.value.filter(provider => provider.countries.includes(country.value)))

function countryName(code: string): string {
    try {
        return new Intl.DisplayNames([locale.value], { type: 'region' }).of(code) ?? code
    }
    catch {
        return code
    }
}

watch(() => props.open, (isOpen) => {
    if (isOpen) void load()
}, { immediate: true })
</script>
