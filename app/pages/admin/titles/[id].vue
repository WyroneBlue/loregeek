<template>
    <!-- lIdMV: typed title form. Hard validation (shared Zod schema) blocks
         saving with inline errors; editorial rules are warnings (banner +
         under the field) and never block saving. One primary: Opslaan. -->
    <div class="flex flex-col gap-6" data-testid="admin-title-edit">
        <AdminPageHeader
            :title="isNew ? $t('admin.titleEdit.newTitle') : (original?.title ?? $t('admin.titleEdit.title'))"
            :subtitle="subtitle"
            back-to="/admin/titles"
            :back-label="$t('admin.nav.titles')"
        />

        <AdminLoadState :loading="loading" :error="failed" @retry="load">
            <div
                v-if="warnings.length > 0"
                class="flex items-center gap-3 rounded-card border border-accent bg-accent-soft px-4 py-3 text-ui text-fg"
                role="status"
                data-testid="admin-title-warning-banner"
            >
                <TriangleAlert class="size-5 shrink-0 text-accent" aria-hidden="true" />
                {{ $t('admin.titleEdit.warningBanner', { count: warnings.length }, warnings.length) }}
            </div>
            <div
                v-if="errorCount > 0"
                class="flex items-center gap-3 rounded-card border border-danger bg-danger/10 px-4 py-3 text-ui text-fg"
                role="alert"
                data-testid="admin-title-error-banner"
            >
                <CircleAlert class="size-5 shrink-0 text-danger" aria-hidden="true" />
                {{ $t('admin.titleEdit.errorBanner', { count: errorCount }, errorCount) }}
            </div>

            <form class="flex flex-col gap-8" novalidate data-testid="admin-title-form" @submit.prevent="save">
                <div class="grid gap-8 desktop:grid-cols-[minmax(0,1fr)_16.25rem]">
                    <div class="flex min-w-0 flex-col gap-5">
                        <AdminField v-model="form.title" name="title" :label="$t('admin.titleEdit.fields.title')" :error="errors.title" />
                        <div class="grid gap-5 tablet:grid-cols-3">
                            <AdminField v-model="form.type" name="type" :label="$t('admin.titleEdit.fields.type')" :options="typeOptions" :error="errors.type" />
                            <AdminField v-model="form.release_date" name="release_date" type="date" :label="$t('admin.titleEdit.fields.releaseDate')" :error="errors.release_date" />
                            <AdminField v-model="form.runtime_minutes" name="runtime_minutes" type="number" :label="$t('admin.titleEdit.fields.runtime')" :error="errors.runtime_minutes" />
                        </div>
                        <div class="grid gap-5 tablet:grid-cols-3">
                            <AdminField v-model="form.phase" name="phase" :label="$t('admin.titleEdit.fields.phase')" :options="phaseOptions" :error="errors.phase" :warning="warningFor('phase')" />
                            <AdminField v-model="form.saga" name="saga" :label="$t('admin.titleEdit.fields.saga')" :options="sagaOptions" :error="errors.saga" :warning="warningFor('saga')" />
                            <AdminField v-model="form.canon_level" name="canon_level" :label="$t('admin.titleEdit.fields.canon')" :options="canonOptions" :error="errors.canon_level" />
                        </div>
                        <AdminField
                            v-model="form.overview"
                            name="overview"
                            multiline
                            :rows="3"
                            :label="$t('admin.titleEdit.fields.overview')"
                            :hint="$t('admin.titleEdit.overviewHint')"
                            :error="errors.overview"
                        />
                    </div>

                    <aside class="flex flex-col gap-3" :aria-label="$t('admin.titleEdit.posterLabel')">
                        <p class="text-sm font-medium text-fg-2">{{ $t('admin.titleEdit.posterLabel') }}</p>
                        <div class="flex aspect-[2/3] w-full max-w-65 items-center justify-center overflow-hidden rounded-poster border border-border bg-surface">
                            <img
                                v-if="posterPreview && posterFailed !== posterPreview"
                                :src="posterPreview"
                                :alt="$t('admin.titleEdit.posterAlt', { title: form.title })"
                                class="size-full object-cover"
                                @error="posterFailed = posterPreview"
                            >
                            <ImageOff v-else class="size-8 text-fg-muted" aria-hidden="true" />
                        </div>
                        <UiButton
                            variant="secondary"
                            class="max-w-65"
                            :loading="enriching"
                            :disabled="isNew || !original?.tmdb_id"
                            data-testid="admin-title-enrich"
                            @click="enrich"
                        >
                            {{ $t('admin.titleEdit.fetchTmdb') }}
                        </UiButton>
                    </aside>
                </div>

                <fieldset class="flex flex-col gap-5 rounded-card border border-border p-5">
                    <legend class="px-2 text-ui font-semibold text-fg">{{ $t('admin.titleEdit.detailsLegend') }}</legend>
                    <div class="grid gap-5 tablet:grid-cols-2 desktop:grid-cols-3">
                        <AdminField v-model="form.slug" name="slug" :label="$t('admin.titleEdit.fields.slug')" :error="errors.slug" />
                        <AdminField v-model="form.tmdb_id" name="tmdb_id" type="number" :label="$t('admin.titleEdit.fields.tmdbId')" :error="errors.tmdb_id" />
                        <AdminField v-model="form.release_status" name="release_status" :label="$t('admin.titleEdit.fields.releaseStatus')" :options="releaseStatusOptions" :error="errors.release_status" />
                        <AdminField v-model="form.universe_code" name="universe_code" :label="$t('admin.titleEdit.fields.universe')" :options="universeOptions" :error="errors.universe_code" :warning="warningFor('universe_code')" />
                        <AdminField v-model="form.chronology_index" name="chronology_index" type="number" :label="$t('admin.titleEdit.fields.chronologyIndex')" :error="errors.chronology_index" />
                        <AdminField v-model="form.story_order" name="story_order" type="number" :label="$t('admin.titleEdit.fields.storyOrder')" :error="errors.story_order" />
                        <AdminField v-model="form.story_year" name="story_year" :label="$t('admin.titleEdit.fields.storyYear')" :error="errors.story_year" />
                        <AdminField v-model="form.series_key" name="series_key" :label="$t('admin.titleEdit.fields.seriesKey')" :error="errors.series_key" />
                        <AdminField v-model="form.season_number" name="season_number" type="number" :label="$t('admin.titleEdit.fields.seasonNumber')" :error="errors.season_number" />
                        <AdminField v-model="form.mcu_relevance_score" name="mcu_relevance_score" type="number" :label="$t('admin.titleEdit.fields.relevance')" :error="errors.mcu_relevance_score" />
                        <AdminField v-model="form.streaming_platform" name="streaming_platform" :label="$t('admin.titleEdit.fields.streamingPlatform')" :error="errors.streaming_platform" />
                        <AdminField v-model="form.streaming_url" name="streaming_url" type="url" :label="$t('admin.titleEdit.fields.streamingUrl')" :error="errors.streaming_url" />
                        <AdminField v-model="form.poster_url" name="poster_url" type="url" :label="$t('admin.titleEdit.fields.posterUrl')" :error="errors.poster_url" />
                        <AdminField v-model="form.backdrop_url" name="backdrop_url" type="url" :label="$t('admin.titleEdit.fields.backdropUrl')" :error="errors.backdrop_url" />
                        <AdminField v-model="form.trailer_url" name="trailer_url" type="url" :label="$t('admin.titleEdit.fields.trailerUrl')" :error="errors.trailer_url" />
                    </div>
                    <AdminField v-model="form.retcon_notes" name="retcon_notes" multiline :rows="2" :label="$t('admin.titleEdit.fields.retconNotes')" :error="errors.retcon_notes" />
                </fieldset>

                <div class="flex flex-col-reverse gap-4 border-t border-border pt-5 tablet:flex-row tablet:items-center tablet:justify-between">
                    <UiButton v-if="!isNew" variant="ghost" class="text-danger! tablet:-ms-3" :icon="Trash2" data-testid="admin-title-delete" @click="confirmDelete = true">
                        {{ $t('admin.titleEdit.delete') }}
                    </UiButton>
                    <span v-else />
                    <div class="flex gap-3">
                        <UiButton variant="secondary" to="/admin/titles">{{ $t('common.cancel') }}</UiButton>
                        <UiButton type="submit" :loading="saving" data-testid="admin-title-save">{{ $t('common.save') }}</UiButton>
                    </div>
                </div>
            </form>
        </AdminLoadState>

        <AdminConfirmDialog
            v-model:open="confirmDelete"
            :title="$t('admin.titleEdit.deleteTitle', { title: original?.title ?? '' })"
            :description="$t('admin.titleEdit.deleteBody')"
            :confirm-label="$t('admin.titleEdit.deleteConfirm')"
            :loading="deleting"
            @confirm="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { CircleAlert, ImageOff, TriangleAlert, Trash2 } from 'lucide-vue-next'
import {
    adminTitleCreateSchema,
    adminTitleUpdateSchema,
    ADMIN_TITLE_TYPES,
    ADMIN_UNIVERSE_CODES,
    CANON_LEVELS,
    httpsUrlSchema,
    PHASE_LABELS,
    RELEASE_STATUSES,
    SAGAS,
    titleEditorialWarnings,
    type EditorialWarning,
} from '#shared/schemas'
import { fieldMessagesFromServer, parseForm, type FieldMessages } from '~/utils/adminForm'
import { emptyTitleForm, expectedPhaseForYear, shortPhaseLabel, titleToForm, TITLE_NUMERIC_FIELDS, type TitleForm } from '~/utils/adminTitleForm'
import type { AdminTitleRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const { request, loadOverview } = useAdmin()

const isNew = computed(() => route.params.id === 'new')
const titleId = computed(() => Number(route.params.id))

const original = ref<AdminTitleRow | null>(null)
const form = reactive<TitleForm>(emptyTitleForm())
const errors = ref<FieldMessages>({})
const loading = ref(true)
const failed = ref(false)
const saving = ref(false)
const enriching = ref(false)
const deleting = ref(false)
const confirmDelete = ref(false)

useHead({ title: () => original.value?.title ?? t('admin.titleEdit.title') })

async function load() {
    if (isNew.value) {
        loading.value = false
        return
    }
    loading.value = true
    failed.value = false
    try {
        const rows = await request<AdminTitleRow[]>('/api/admin/titles')
        const row = rows.find(r => r.id === titleId.value)
        if (!row) throw new Error('not found')
        original.value = row
        Object.assign(form, titleToForm(row))
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const subtitle = computed(() => {
    if (isNew.value || !original.value) return undefined
    const tmdb = original.value.tmdb_id ? t('admin.titleEdit.tmdbMeta', { id: original.value.tmdb_id }) : null
    return [original.value.slug, tmdb].filter(Boolean).join(' · ')
})

const posterPreview = computed(() => (httpsUrlSchema.safeParse(form.poster_url).success ? form.poster_url : null))
const posterFailed = ref<string | null>(null)

const option = (value: string, label: string) => ({ value, label })
const typeOptions = computed(() => ADMIN_TITLE_TYPES.map(value => option(value, t(`admin.labels.type.${value}`))))
const phaseOptions = computed(() => [option('', t('admin.labels.none')), ...PHASE_LABELS.map(label => option(label, label))])
const sagaOptions = computed(() => [option('', t('admin.labels.none')), ...SAGAS.map(saga => option(saga, saga))])
const canonOptions = computed(() => CANON_LEVELS.map(value => option(value, t(`admin.labels.canon.${value}`))))
const releaseStatusOptions = computed(() => RELEASE_STATUSES.map(value => option(value, t(`admin.labels.releaseStatus.${value}`))))
const universeOptions = computed(() => ADMIN_UNIVERSE_CODES.map(code => option(code, t(`admin.labels.universe.${code}`))))

/** Editorial warnings, live from the form (same rules as the server response). */
const warnings = computed<EditorialWarning[]>(() => titleEditorialWarnings({
    phase: form.phase || null,
    saga: form.saga || null,
    release_date: form.release_date || null,
    universe_code: form.universe_code || null,
}))

function warningText(warning: EditorialWarning): string {
    const params = warning.params ?? {}
    if (warning.code === 'phaseReleaseYearMismatch') {
        const expected = expectedPhaseForYear(Number(params.year))
        return expected
            ? t('admin.warnings.phaseReleaseYearMismatch', { year: params.year, expected: t('admin.labels.phaseName', { n: shortPhaseLabel(expected) }) })
            : t('admin.warnings.phaseReleaseYearOutside', { year: params.year, phase: String(params.phase) })
    }
    if (warning.code === 'sagaPhaseMismatch') return t('admin.warnings.sagaPhaseMismatch', { phase: String(params.phase), expected: String(params.expected) })
    if (warning.code === 'multiverseWithPhase') return t('admin.warnings.multiverseWithPhase')
    return t('admin.warnings.generic')
}

function warningFor(field: string): string | null {
    const warning = warnings.value.find(w => w.field === field)
    return warning ? warningText(warning) : null
}

const errorCount = computed(() => Object.keys(errors.value).length)

function payloadInput(): Record<string, unknown> {
    const values: Record<string, unknown> = { ...form }
    // The main timeline is stored as null (as the seed does).
    if (values.universe_code === 'earth-616') values.universe_code = ''
    return values
}

async function focusFirstError() {
    await nextTick()
    const field = document.querySelector<HTMLElement>('[data-testid="admin-title-form"] [aria-invalid="true"]')
    field?.focus()
}

async function save() {
    const schema = isNew.value ? adminTitleCreateSchema : adminTitleUpdateSchema
    const parsed = parseForm(schema, payloadInput(), TITLE_NUMERIC_FIELDS)
    if (parsed.errors) {
        errors.value = parsed.errors
        await focusFirstError()
        return
    }
    errors.value = {}
    saving.value = true
    try {
        const result = isNew.value
            ? await request<AdminWriteResponse<AdminTitleRow>>('/api/admin/titles', { method: 'POST', body: parsed.data as Record<string, unknown> })
            : await request<AdminWriteResponse<AdminTitleRow>>(`/api/admin/titles/${titleId.value}`, { method: 'PUT', body: parsed.data as Record<string, unknown> })
        original.value = result.data
        Object.assign(form, titleToForm(result.data))
        toast.show({
            tone: 'success',
            message: result.warnings.length > 0
                ? t('admin.common.savedWithWarnings', { count: result.warnings.length }, result.warnings.length)
                : t('admin.common.saved'),
        })
        loadOverview()
        if (isNew.value) await navigateTo(`/admin/titles/${result.data.id}`, { replace: true })
    }
    catch (error) {
        const fieldErrors = fieldMessagesFromServer(error)
        if (fieldErrors) {
            errors.value = fieldErrors
            await focusFirstError()
        }
        else {
            toast.show({ tone: 'danger', message: t('admin.common.saveError') })
        }
    }
    finally {
        saving.value = false
    }
}

async function enrich() {
    if (!original.value) return
    enriching.value = true
    try {
        await request('/api/tmdb/enrich', { method: 'POST', body: { title_id: original.value.id } })
        await load()
        toast.show({ tone: 'success', message: t('admin.titleEdit.fetched') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.titleEdit.fetchError') })
    }
    finally {
        enriching.value = false
    }
}

async function remove() {
    if (!original.value) return
    deleting.value = true
    try {
        await request(`/api/admin/titles/${original.value.id}`, { method: 'DELETE' })
        confirmDelete.value = false
        toast.show({ tone: 'success', message: t('admin.titleEdit.deleted', { title: original.value.title }) })
        loadOverview()
        await navigateTo('/admin/titles')
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        deleting.value = false
    }
}
</script>
