<template>
    <!-- zvSYE: recap per title. "Concept laten schrijven" always stores a
         DRAFT (server enforces it); only "Publiceren" makes a recap visible.
         While a draft exists the published version stays live. -->
    <div class="flex flex-col gap-6" data-testid="admin-recaps">
        <AdminPageHeader
            :title="$t('admin.recaps.title')"
            :subtitle="mcuTitles.length ? $t('admin.recaps.subtitle', { done: publishedCount, total: mcuTitles.length }) : undefined"
        >
            <template #actions>
                <UiButton variant="secondary" :icon="Plus" :disabled="!firstMissing" @click="firstMissing && select(firstMissing.id)">{{ $t('admin.recaps.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <AdminLoadState :loading="loading" :error="failed" @retry="load">
            <div class="grid gap-6 desktop:grid-cols-[18.75rem_minmax(0,1fr)]">
                <nav :aria-label="$t('admin.recaps.listLabel')" class="max-h-[32rem] overflow-y-auto rounded-card border border-border bg-surface desktop:max-h-[calc(100dvh-12rem)]">
                    <ul>
                        <li v-for="title in mcuTitles" :key="title.id" class="border-b border-border last:border-b-0">
                            <button
                                type="button"
                                :aria-current="selectedId === title.id ? 'true' : undefined"
                                :class="['flex min-h-11 w-full items-center gap-3 px-3.5 py-2.5 text-start text-ui transition-colors duration-150', selectedId === title.id ? 'bg-surface-2 font-semibold text-fg' : 'text-fg hover:bg-surface-hover']"
                                :data-testid="`admin-recap-item-${title.slug}`"
                                @click="select(title.id)"
                            >
                                <span class="min-w-0 flex-1">{{ title.title }}</span>
                                <AdminStatusChip :tone="STATUS_TONE[statusOf(title.id)]">{{ $t(`admin.recaps.status.${statusOf(title.id)}`) }}</AdminStatusChip>
                            </button>
                        </li>
                    </ul>
                </nav>

                <section v-if="selectedTitle" class="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 tablet:p-6" data-testid="admin-recap-editor">
                    <header class="flex flex-wrap items-center justify-between gap-3">
                        <div class="flex min-w-0 items-center gap-3">
                            <h2 class="type-display text-[2rem] leading-none text-fg">{{ selectedTitle.title }}</h2>
                            <AdminStatusChip :tone="STATUS_TONE[statusOf(selectedTitle.id)]" data-testid="admin-recap-status">{{ $t(`admin.recaps.status.${statusOf(selectedTitle.id)}`) }}</AdminStatusChip>
                        </div>
                        <UiButton variant="secondary" size="sm" :icon="Sparkles" :loading="drafting" data-testid="admin-recap-draft" @click="writeDraft">
                            {{ $t('admin.recaps.writeDraft') }}
                        </UiButton>
                    </header>

                    <p v-if="draftRow && publishedRow" class="text-meta text-fg-2" data-testid="admin-recap-draft-note">{{ $t('admin.recaps.editingDraft') }}</p>

                    <div class="flex flex-col gap-1.5">
                        <p :id="prereqLabelId" class="text-sm font-medium text-fg-2">{{ $t('admin.recaps.fields.prerequisites') }}</p>
                        <div class="flex min-h-12 flex-wrap items-center gap-2 rounded-control border border-border-strong bg-surface-2 px-2.5 py-1.5" role="group" :aria-labelledby="prereqLabelId">
                            <span v-if="form.prerequisites.length === 0" class="px-1 text-ui text-fg-muted">{{ $t('admin.recaps.noPrerequisites', { title: selectedTitle.title }) }}</span>
                            <span v-for="id in form.prerequisites" :key="id" class="inline-flex items-center gap-1 rounded-full bg-surface ps-3 text-sm text-fg">
                                {{ titleName(id) }}
                                <UiIconButton :label="$t('admin.recaps.removePrerequisite', { title: titleName(id) })" :icon="X" size="sm" @click="form.prerequisites = form.prerequisites.filter(p => p !== id)" />
                            </span>
                        </div>
                        <AdminFilterSelect v-model="prereqToAdd" class="w-fit" :label="$t('admin.recaps.addPrerequisite')" :options="prereqOptions" />
                    </div>

                    <AdminField
                        v-model="form.summary_text"
                        name="summary_text"
                        multiline
                        :rows="4"
                        :label="$t('admin.recaps.fields.summary')"
                        :hint="$t('admin.recaps.summaryHint')"
                        :error="errors.summary_text"
                    />
                    <AdminField
                        v-model="form.key_events"
                        name="key_events"
                        multiline
                        :rows="3"
                        :label="$t('admin.recaps.fields.keyEvents')"
                        :hint="$t('admin.recaps.keyEventsHint')"
                        :error="errors.key_events"
                    />
                    <AdminField v-model="form.spoiler_level" name="spoiler_level" :label="$t('admin.recaps.fields.spoilerLevel')" :options="spoilerOptions" :error="errors.spoiler_level" />

                    <UiInfoBar>{{ $t('admin.recaps.draftInfo') }}</UiInfoBar>

                    <div class="flex flex-wrap justify-end gap-3">
                        <UiButton variant="secondary" :disabled="!dirty" @click="resetForm">{{ $t('common.cancel') }}</UiButton>
                        <template v-if="editingRow?.status === 'draft'">
                            <UiButton variant="secondary" :loading="saving" data-testid="admin-recap-save" @click="save">{{ $t('admin.recaps.saveDraft') }}</UiButton>
                            <UiButton :loading="publishing" data-testid="admin-recap-publish" @click="publish">{{ $t('admin.recaps.publish') }}</UiButton>
                        </template>
                        <UiButton v-else :loading="saving" data-testid="admin-recap-save" @click="save">{{ editingRow ? $t('common.save') : $t('admin.recaps.saveDraft') }}</UiButton>
                    </div>
                </section>
            </div>
        </AdminLoadState>
    </div>
</template>

<script setup lang="ts">
import { Plus, Sparkles, X } from 'lucide-vue-next'
import { adminSummaryCreateSchema, adminSummaryUpdateSchema, SPOILER_LEVELS } from '#shared/schemas'
import { fieldMessagesFromServer, fieldMessagesFromZod, splitList, type FieldMessages } from '~/utils/adminForm'
import type { AdminSummaryRow, AdminTitleRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

type RecapStatus = 'published' | 'draft' | 'missing'
const STATUS_TONE = { published: 'success', draft: 'info', missing: 'warning' } as const

const { t } = useI18n()
const toast = useToast()
const { request, loadOverview } = useAdmin()
useHead({ title: () => t('admin.recaps.title') })

const titles = ref<AdminTitleRow[]>([])
const summaries = ref<AdminSummaryRow[]>([])
const loading = ref(true)
const failed = ref(false)
const selectedId = ref<number | null>(null)

async function load() {
    loading.value = true
    failed.value = false
    try {
        const [titleRows, summaryRows] = await Promise.all([
            request<AdminTitleRow[]>('/api/admin/titles'),
            request<AdminSummaryRow[]>('/api/admin/summaries'),
        ])
        titles.value = titleRows
        summaries.value = summaryRows
        if (selectedId.value === null) selectedId.value = mcuTitles.value[0]?.id ?? null
        resetForm()
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

/** Recaps feed "Wat vooraf ging" on the main timeline: Earth-616 titles only. */
const mcuTitles = computed(() => titles.value.filter(title => !title.universe_code || title.universe_code === 'earth-616'))
const titleName = (id: number) => titles.value.find(title => title.id === id)?.title ?? String(id)

function rowsFor(titleId: number) {
    const rows = summaries.value.filter(row => row.title_id === titleId)
    return { draft: rows.find(row => row.status === 'draft') ?? null, published: rows.find(row => row.status === 'published') ?? null }
}

function statusOf(titleId: number): RecapStatus {
    const { draft, published } = rowsFor(titleId)
    if (draft) return 'draft'
    if (published?.summary_text) return 'published'
    return 'missing'
}

const publishedCount = computed(() => mcuTitles.value.filter(title => rowsFor(title.id).published?.summary_text).length)
const firstMissing = computed(() => mcuTitles.value.find(title => statusOf(title.id) === 'missing') ?? null)
const selectedTitle = computed(() => titles.value.find(title => title.id === selectedId.value) ?? null)
const draftRow = computed(() => (selectedId.value === null ? null : rowsFor(selectedId.value).draft))
const publishedRow = computed(() => (selectedId.value === null ? null : rowsFor(selectedId.value).published))
/** The editor works on the draft when there is one, otherwise on the published recap. */
const editingRow = computed(() => draftRow.value ?? publishedRow.value)

// ---------- form ----------

interface RecapForm {
    prerequisites: number[]
    summary_text: string
    key_events: string
    spoiler_level: string
}

const prereqLabelId = useId()
const form = reactive<RecapForm>({ prerequisites: [], summary_text: '', key_events: '', spoiler_level: 'safe' })
const errors = ref<FieldMessages>({})
const saving = ref(false)
const publishing = ref(false)
const drafting = ref(false)
const prereqToAdd = ref('')

function formFrom(row: AdminSummaryRow | null): RecapForm {
    return {
        prerequisites: [...(row?.prerequisite_title_ids ?? [])],
        summary_text: row?.summary_text ?? '',
        key_events: (row?.key_events ?? []).join('\n'),
        spoiler_level: row?.spoiler_level ?? 'safe',
    }
}

function resetForm() {
    Object.assign(form, formFrom(editingRow.value))
    errors.value = {}
}

const dirty = computed(() => JSON.stringify(formFrom(editingRow.value)) !== JSON.stringify(form))

function select(id: number) {
    selectedId.value = id
    resetForm()
}

const spoilerOptions = computed(() => SPOILER_LEVELS.map(value => ({ value, label: t(`admin.labels.spoilerLevel.${value}`) })))
const prereqOptions = computed(() => [
    { value: '', label: t('admin.recaps.addPrerequisite') },
    ...mcuTitles.value
        .filter(title => title.id !== selectedId.value && !form.prerequisites.includes(title.id))
        .map(title => ({ value: String(title.id), label: title.title })),
])
watch(prereqToAdd, (value) => {
    if (!value) return
    form.prerequisites = [...form.prerequisites, Number(value)]
    prereqToAdd.value = ''
})

function payload() {
    return {
        prerequisite_title_ids: form.prerequisites.length ? form.prerequisites : null,
        summary_text: form.summary_text.trim() || null,
        key_events: splitList(form.key_events, /\n/).length ? splitList(form.key_events, /\n/) : null,
        spoiler_level: form.spoiler_level,
    }
}

function upsertRow(row: AdminSummaryRow) {
    const index = summaries.value.findIndex(existing => existing.id === row.id)
    if (index >= 0) summaries.value.splice(index, 1, row)
    else summaries.value.push(row)
}

/** Saves the form; returns the saved row (or null when invalid / failed). */
async function persist(): Promise<AdminSummaryRow | null> {
    if (!selectedTitle.value) return null
    const row = editingRow.value
    const parsed = row
        ? adminSummaryUpdateSchema.safeParse(payload())
        : adminSummaryCreateSchema.safeParse({ ...payload(), title_id: selectedTitle.value.id, status: 'draft' })
    if (!parsed.success) {
        errors.value = fieldMessagesFromZod(parsed.error)
        return null
    }
    errors.value = {}
    try {
        const body = parsed.data as Record<string, unknown>
        const result = row
            ? await request<AdminWriteResponse<AdminSummaryRow>>(`/api/admin/summaries/${row.id}`, { method: 'PUT', body })
            : await request<AdminWriteResponse<AdminSummaryRow>>('/api/admin/summaries', { method: 'POST', body })
        upsertRow({ ...result.data, titles: row?.titles ?? null })
        return result.data
    }
    catch (error) {
        const fieldErrors = fieldMessagesFromServer(error)
        if (fieldErrors) errors.value = fieldErrors
        else toast.show({ tone: 'danger', message: t('admin.common.saveError') })
        return null
    }
}

async function save() {
    saving.value = true
    const saved = await persist()
    saving.value = false
    if (!saved) return
    resetForm()
    toast.show({ tone: 'success', message: t(saved.status === 'draft' ? 'admin.recaps.draftSaved' : 'admin.common.saved') })
    loadOverview()
}

async function publish() {
    const draft = draftRow.value
    if (!draft) return
    publishing.value = true
    try {
        if (dirty.value && !(await persist())) return
        await request('/api/admin/recaps/publish', { method: 'POST', body: { id: draft.id } })
        summaries.value = await request<AdminSummaryRow[]>('/api/admin/summaries')
        resetForm()
        toast.show({ tone: 'success', message: t('admin.recaps.published') })
        loadOverview()
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        publishing.value = false
    }
}

async function writeDraft() {
    if (!selectedTitle.value) return
    drafting.value = true
    try {
        // The status is fixed to 'draft'; the server rejects anything else.
        const result = await request<{ data: AdminSummaryRow, generated: boolean }>('/api/admin/recaps/draft', {
            method: 'POST',
            body: { title_id: selectedTitle.value.id, status: 'draft', locale: 'nl' },
        })
        upsertRow({ ...result.data, titles: null })
        resetForm()
        toast.show({ tone: 'success', message: t(result.generated ? 'admin.recaps.draftWritten' : 'admin.recaps.draftFallback') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.recaps.draftError') })
    }
    finally {
        drafting.value = false
    }
}
</script>
