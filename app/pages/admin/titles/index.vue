<template>
    <!-- xliJX: search + filters, table, pagination. One primary: Nieuwe titel. -->
    <div class="flex flex-col gap-6" data-testid="admin-titles">
        <AdminPageHeader
            :title="$t('admin.titles.title')"
            :subtitle="rows.length ? $t('admin.titles.subtitle', { mcu: mcuCount, other: rows.length - mcuCount }) : undefined"
        >
            <template #actions>
                <UiButton to="/admin/titles/new" :icon="Plus" data-testid="admin-title-new">{{ $t('admin.titles.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <div class="flex flex-wrap items-center gap-3">
            <label class="relative w-full tablet:w-80">
                <span class="sr-only">{{ $t('admin.titles.searchLabel') }}</span>
                <Search class="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4.5 text-fg-muted" aria-hidden="true" />
                <input
                    v-model="search"
                    type="search"
                    :placeholder="$t('admin.titles.searchPlaceholder')"
                    class="h-11 w-full rounded-control border border-border-strong bg-surface-2 ps-10 pe-3.5 text-ui text-fg placeholder:text-fg-muted hover:border-border-hover"
                    data-testid="admin-titles-search"
                >
            </label>
            <AdminFilterSelect v-model="universe" :label="$t('admin.titles.filters.universe')" :options="universeOptions" />
            <button
                type="button"
                :aria-pressed="posterMissing"
                :class="[
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150',
                    posterMissing ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-surface-2 text-fg hover:bg-surface-hover',
                ]"
                data-testid="admin-titles-poster-filter"
                @click="posterMissing = !posterMissing"
            >
                {{ $t('admin.titles.filters.noPoster', { count: withoutPoster }) }}
            </button>
            <AdminFilterSelect v-model="phase" :label="$t('admin.titles.filters.phase')" :options="phaseOptions" />
            <AdminFilterSelect v-model="type" :label="$t('admin.titles.filters.type')" :options="typeOptions" />
        </div>

        <AdminLoadState :loading="loading" :error="failed" :empty="filtered.length === 0" :empty-text="$t('admin.titles.empty')" @retry="load">
            <div class="overflow-x-auto rounded-card border border-border bg-surface">
                <table class="w-full min-w-[46rem] text-start text-ui" data-testid="admin-titles-table">
                    <thead class="bg-surface-2 text-meta font-semibold text-fg-2">
                        <tr>
                            <th scope="col" class="w-18 px-4 py-3"><span class="sr-only">{{ $t('admin.titles.columns.poster') }}</span></th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.title') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.type') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.phase') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.release') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.canon') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.titles.columns.status') }}</th>
                            <th scope="col" class="w-16 px-4 py-3"><span class="sr-only">{{ $t('admin.common.actions') }}</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="row in pageRows" :key="row.id" class="border-t border-border" :data-testid="`admin-title-row-${row.slug}`">
                            <td class="px-4 py-2.5">
                                <img
                                    v-if="row.poster_url && !brokenPosters.has(row.id)"
                                    :src="row.poster_url"
                                    alt=""
                                    class="h-12 w-8 rounded-poster bg-surface-2 object-cover"
                                    loading="lazy"
                                    @error="brokenPosters.add(row.id)"
                                >
                                <span v-else class="flex h-12 w-8 items-center justify-center rounded-poster border border-dashed border-border-strong">
                                    <ImageOff class="size-3.5 text-fg-muted" aria-hidden="true" />
                                </span>
                            </td>
                            <td class="px-4 py-2.5">
                                <NuxtLink :to="`/admin/titles/${row.id}`" class="font-semibold text-fg hover:text-accent">{{ row.title }}</NuxtLink>
                            </td>
                            <td class="px-4 py-2.5 text-fg-2">{{ $t(`admin.labels.type.${row.type}`) }}</td>
                            <td :class="['px-4 py-2.5', hasPhaseWarning(row) ? 'text-danger' : 'text-fg-2']">{{ shortPhase(row.phase) }}</td>
                            <td class="px-4 py-2.5 whitespace-nowrap text-fg-2">{{ row.release_date ? formatDate(row.release_date, { day: 'numeric', month: 'short', year: 'numeric' }) : '–' }}</td>
                            <td class="px-4 py-2.5 text-fg-2">{{ $t(`admin.labels.canon.${row.canon_level}`) }}</td>
                            <td class="px-4 py-2.5">
                                <AdminStatusChip :tone="statusOf(row).tone">{{ $t(`admin.titles.status.${statusOf(row).key}`) }}</AdminStatusChip>
                            </td>
                            <td class="px-2 py-1 text-end">
                                <UiIconButton :to="`/admin/titles/${row.id}`" :label="$t('admin.titles.edit', { title: row.title })" :icon="Pencil" size="md" />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <nav v-if="pageCount > 1" class="flex flex-wrap items-center gap-2 text-sm text-fg-2" :aria-label="$t('admin.titles.pagination')">
                <span>{{ $t('admin.titles.range', { from: pageStart + 1, to: pageStart + pageRows.length, total: filtered.length }) }}</span>
                <UiButton variant="ghost" size="sm" :disabled="page === 1" @click="page--">{{ $t('admin.titles.previous') }}</UiButton>
                <button
                    v-for="n in pageCount"
                    :key="n"
                    type="button"
                    :aria-current="n === page ? 'page' : undefined"
                    :class="['inline-flex size-11 items-center justify-center rounded-control', n === page ? 'bg-surface font-semibold text-fg' : 'hover:bg-surface/60']"
                    @click="page = n"
                >
                    {{ n }}
                </button>
                <UiButton variant="ghost" size="sm" :disabled="page === pageCount" @click="page++">{{ $t('admin.titles.next') }}</UiButton>
            </nav>
        </AdminLoadState>
    </div>
</template>

<script setup lang="ts">
import { ImageOff, Pencil, Plus, Search } from 'lucide-vue-next'
import { ADMIN_TITLE_TYPES, ADMIN_UNIVERSE_CODES, PHASE_LABELS, titleEditorialWarnings } from '#shared/schemas'
import { shortPhaseLabel } from '~/utils/adminTitleForm'
import type { AdminTitleRow } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const PAGE_SIZE = 20

const { t } = useI18n()
const route = useRoute()
const { formatDate } = useFormat()
const { request } = useAdmin()
useHead({ title: () => t('admin.titles.title') })

const rows = ref<AdminTitleRow[]>([])
const loading = ref(true)
const failed = ref(false)

const search = ref('')
const universe = ref('')
const phase = ref('')
const type = ref('')
const posterMissing = ref(route.query.poster === 'missing')
const page = ref(1)
/** Posters that failed to load show the placeholder instead of a broken image. */
const brokenPosters = reactive(new Set<number>())

async function load() {
    loading.value = true
    failed.value = false
    try {
        rows.value = await request<AdminTitleRow[]>('/api/admin/titles')
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const isMcu = (row: AdminTitleRow) => row.universe_code === null || row.universe_code === 'earth-616'
const mcuCount = computed(() => rows.value.filter(isMcu).length)
const withoutPoster = computed(() => rows.value.filter(row => !row.poster_url).length)

const universeOptions = computed(() => [
    { value: '', label: t('admin.titles.filters.allUniverses') },
    ...ADMIN_UNIVERSE_CODES.map(code => ({ value: code, label: t(`admin.labels.universe.${code}`) })),
])
const phaseOptions = computed(() => [
    { value: '', label: t('admin.titles.filters.allPhases') },
    ...PHASE_LABELS.map(label => ({ value: label, label })),
])
const typeOptions = computed(() => [
    { value: '', label: t('admin.titles.filters.allTypes') },
    ...ADMIN_TITLE_TYPES.map(value => ({ value, label: t(`admin.labels.type.${value}`) })),
])

const filtered = computed(() => {
    const query = search.value.trim().toLowerCase()
    return rows.value.filter((row) => {
        if (query && !row.title.toLowerCase().includes(query) && !row.slug.includes(query)) return false
        if (universe.value && (row.universe_code ?? 'earth-616') !== universe.value) return false
        if (phase.value && row.phase !== phase.value) return false
        if (type.value && row.type !== type.value) return false
        if (posterMissing.value && row.poster_url) return false
        return true
    })
})
watch([search, universe, phase, type, posterMissing], () => { page.value = 1 })

const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / PAGE_SIZE)))
const pageStart = computed(() => (page.value - 1) * PAGE_SIZE)
const pageRows = computed(() => filtered.value.slice(pageStart.value, pageStart.value + PAGE_SIZE))

function shortPhase(label: string | null): string {
    return shortPhaseLabel(label) || '–'
}

function hasPhaseWarning(row: AdminTitleRow): boolean {
    return titleEditorialWarnings(row).some(warning => warning.field === 'phase')
}

type StatusKey = 'complete' | 'phaseMismatch' | 'check' | 'upcoming' | 'noPoster'

function statusOf(row: AdminTitleRow): { key: StatusKey, tone: 'success' | 'danger' | 'info' | 'warning' } {
    const warnings = titleEditorialWarnings(row)
    if (warnings.some(warning => warning.field === 'phase')) return { key: 'phaseMismatch', tone: 'danger' }
    if (warnings.length > 0) return { key: 'check', tone: 'danger' }
    if (row.release_status !== 'released') return { key: 'upcoming', tone: 'info' }
    if (!row.poster_url) return { key: 'noPoster', tone: 'warning' }
    return { key: 'complete', tone: 'success' }
}
</script>
