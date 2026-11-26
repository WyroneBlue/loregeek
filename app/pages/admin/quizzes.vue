<template>
    <!-- Yfw2L: questions per title. The editor validates with the shared
         schema; the spoiler-term check (server) only warns. -->
    <div class="flex flex-col gap-6" data-testid="admin-quizzes">
        <AdminPageHeader :title="$t('admin.quizzes.title')" :subtitle="$t('admin.quizzes.subtitle', { count: questions.length })">
            <template #actions>
                <UiButton :icon="Plus" data-testid="admin-quiz-new" @click="openEditor(null)">{{ $t('admin.quizzes.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <AdminLoadState :loading="loading" :error="failed" :empty="questions.length === 0" :empty-text="$t('admin.quizzes.empty')" @retry="load">
            <div class="overflow-x-auto rounded-card border border-border bg-surface">
                <table class="w-full min-w-[40rem] text-ui">
                    <thead class="bg-surface-2 text-meta font-semibold text-fg-2">
                        <tr>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.quizzes.columns.question') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.quizzes.columns.title') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.quizzes.columns.phase') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.quizzes.columns.difficulty') }}</th>
                            <th scope="col" class="w-16 px-4 py-3"><span class="sr-only">{{ $t('admin.common.actions') }}</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="question in questions" :key="question.id" class="border-t border-border">
                            <td class="px-4 py-3 text-fg">{{ question.question }}</td>
                            <td class="px-4 py-3 text-fg-2">{{ question.titles?.title ?? titleName(question.title_id) }}</td>
                            <td class="px-4 py-3 text-fg-2">{{ shortPhaseLabel(titleById.get(question.title_id)?.phase ?? null) || '–' }}</td>
                            <td class="px-4 py-3 text-fg-2">{{ $t(`admin.labels.difficulty.${question.difficulty}`) }}</td>
                            <td class="px-2 py-1 text-end">
                                <UiIconButton :label="$t('admin.quizzes.edit')" :icon="Pencil" size="md" @click="openEditor(question)" />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </AdminLoadState>

        <UiDialog v-model:open="editorOpen" size="xl" :title="editing ? $t('admin.quizzes.editTitle') : $t('admin.quizzes.newTitle')" data-testid="admin-quiz-editor">
            <form id="admin-quiz-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
                <AdminField v-model="form.title_id" name="title_id" :label="$t('admin.quizzes.fields.title')" :options="titleOptions" :error="errors.title_id" />
                <AdminField v-model="form.question" name="question" multiline :rows="2" :label="$t('admin.quizzes.fields.question')" :error="errors.question" />

                <fieldset class="flex flex-col gap-2.5">
                    <legend class="mb-1.5 text-sm font-medium text-fg-2">{{ $t('admin.quizzes.fields.options') }}</legend>
                    <div v-for="(_, index) in form.options" :key="index" class="flex items-center gap-2">
                        <label class="inline-flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-surface-2">
                            <input
                                v-model="form.answer_index"
                                type="radio"
                                name="answer_index"
                                :value="index"
                                class="size-4.5 accent-accent"
                            >
                            <span class="sr-only">{{ $t('admin.quizzes.markCorrect', { n: index + 1 }) }}</span>
                        </label>
                        <label class="min-w-0 flex-1">
                            <span class="sr-only">{{ $t('admin.quizzes.optionLabel', { n: index + 1 }) }}</span>
                            <input
                                v-model="form.options[index]"
                                type="text"
                                :aria-invalid="errors[`options.${index}`] ? 'true' : undefined"
                                :class="[
                                    'h-11 w-full rounded-control border bg-surface-2 px-3.5 text-ui text-fg',
                                    errors[`options.${index}`] ? 'border-danger' : 'border-border-strong hover:border-border-hover',
                                ]"
                                :data-testid="`admin-quiz-option-${index}`"
                            >
                        </label>
                        <UiIconButton
                            :label="$t('admin.quizzes.removeOption', { n: index + 1 })"
                            :icon="X"
                            size="md"
                            :disabled="form.options.length <= 2"
                            @click="removeOption(index)"
                        />
                    </div>
                    <AdminFieldMessage id="admin-quiz-options-message" :error="errors.options ?? errors.answer_index ?? null" :hint="$t('admin.quizzes.optionsHint')" />
                    <UiButton v-if="form.options.length < 6" variant="ghost" size="sm" class="w-fit text-accent!" :icon="Plus" @click="form.options.push('')">
                        {{ $t('admin.quizzes.addOption') }}
                    </UiButton>
                </fieldset>

                <AdminField v-model="form.difficulty" name="difficulty" :label="$t('admin.quizzes.fields.difficulty')" :options="difficultyOptions" :error="errors.difficulty" />

                <div v-if="spoilerWarnings.length" class="flex flex-col gap-1.5 rounded-card border border-accent bg-accent-soft px-4 py-3" role="status" data-testid="admin-quiz-spoiler-warning">
                    <p class="flex items-center gap-2 text-ui font-semibold text-fg">
                        <TriangleAlert class="size-4.5 text-accent" aria-hidden="true" />{{ $t('admin.quizzes.spoilerTitle') }}
                    </p>
                    <p v-for="warning in spoilerWarnings" :key="warning.term" class="text-meta text-fg-2">
                        {{ $t('admin.quizzes.spoilerTerm', { term: warning.term, title: warning.introducedByTitle }) }}
                    </p>
                </div>
            </form>
            <template #actions="{ close }">
                <UiButton v-if="editing" variant="ghost" class="me-auto text-danger!" :icon="Trash2" @click="confirmDelete = true">{{ $t('admin.quizzes.delete') }}</UiButton>
                <UiButton variant="secondary" @click="close">{{ $t('common.cancel') }}</UiButton>
                <UiButton type="submit" form="admin-quiz-form" :loading="saving" data-testid="admin-quiz-save">{{ $t('common.save') }}</UiButton>
            </template>
        </UiDialog>

        <AdminConfirmDialog
            v-model:open="confirmDelete"
            :title="$t('admin.quizzes.deleteTitle')"
            :description="$t('admin.quizzes.deleteBody')"
            :confirm-label="$t('admin.quizzes.deleteConfirm')"
            :loading="deleting"
            @confirm="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2, TriangleAlert, X } from 'lucide-vue-next'
import { adminQuizCreateSchema, QUIZ_DIFFICULTIES, type AdminQuizSpoilerWarning } from '#shared/schemas'
import { fieldMessagesFromServer, fieldMessagesFromZod, type FieldMessages } from '~/utils/adminForm'
import { shortPhaseLabel } from '~/utils/adminTitleForm'
import type { AdminQuizRow, AdminTitleRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const { t } = useI18n()
const toast = useToast()
const { request, loadOverview } = useAdmin()
useHead({ title: () => t('admin.quizzes.title') })

const questions = ref<AdminQuizRow[]>([])
const titles = ref<AdminTitleRow[]>([])
const loading = ref(true)
const failed = ref(false)

async function load() {
    loading.value = true
    failed.value = false
    try {
        const [quizRows, titleRows] = await Promise.all([
            request<AdminQuizRow[]>('/api/admin/quizzes'),
            request<AdminTitleRow[]>('/api/admin/titles'),
        ])
        questions.value = quizRows
        titles.value = titleRows
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const titleById = computed(() => new Map(titles.value.map(title => [title.id, title])))
const titleName = (id: number) => titleById.value.get(id)?.title ?? ''
const titleOptions = computed(() => [
    { value: '', label: t('admin.quizzes.chooseTitle') },
    ...titles.value.map(title => ({ value: String(title.id), label: title.title })),
])
const difficultyOptions = computed(() => QUIZ_DIFFICULTIES.map(value => ({ value, label: t(`admin.labels.difficulty.${value}`) })))

// ---------- editor ----------

interface QuizForm {
    title_id: string
    question: string
    options: string[]
    answer_index: number
    difficulty: string
}

const editorOpen = ref(false)
const editing = ref<AdminQuizRow | null>(null)
const form = reactive<QuizForm>({ title_id: '', question: '', options: ['', ''], answer_index: 0, difficulty: 'easy' })
const errors = ref<FieldMessages>({})
const saving = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)
const spoilerWarnings = ref<AdminQuizSpoilerWarning[]>([])

function openEditor(question: AdminQuizRow | null) {
    editing.value = question
    Object.assign(form, question
        ? { title_id: String(question.title_id), question: question.question, options: [...question.options], answer_index: question.answer_index, difficulty: question.difficulty }
        : { title_id: '', question: '', options: ['', '', ''], answer_index: 0, difficulty: 'easy' })
    errors.value = {}
    spoilerWarnings.value = []
    editorOpen.value = true
}

function removeOption(index: number) {
    form.options.splice(index, 1)
    if (form.answer_index >= form.options.length) form.answer_index = form.options.length - 1
    else if (form.answer_index > index) form.answer_index--
}

function payload() {
    return {
        title_id: form.title_id ? Number(form.title_id) : null,
        question: form.question,
        options: form.options.map(option => option.trim()),
        answer_index: Number(form.answer_index),
        difficulty: form.difficulty,
    }
}

// Spoiler-term check (warning only), debounced while typing.
let checkTimer: ReturnType<typeof setTimeout> | undefined
watch(() => [form.title_id, form.question, ...form.options], () => {
    if (!editorOpen.value) return
    if (checkTimer) clearTimeout(checkTimer)
    checkTimer = setTimeout(checkSpoilers, 500)
})
onBeforeUnmount(() => checkTimer && clearTimeout(checkTimer))

async function checkSpoilers() {
    const body = payload()
    if (!body.title_id || (!body.question.trim() && body.options.every(option => !option))) {
        spoilerWarnings.value = []
        return
    }
    try {
        const result = await request<{ warnings: AdminQuizSpoilerWarning[] }>('/api/admin/quizzes/check', { method: 'POST', body })
        spoilerWarnings.value = result.warnings
    }
    catch {
        // The check is advisory; a failed check never blocks the editor.
    }
}

async function save() {
    const parsed = adminQuizCreateSchema.safeParse(payload())
    if (!parsed.success) {
        errors.value = fieldMessagesFromZod(parsed.error)
        return
    }
    errors.value = {}
    saving.value = true
    try {
        const body = parsed.data as unknown as Record<string, unknown>
        if (editing.value) {
            const result = await request<AdminWriteResponse<AdminQuizRow>>(`/api/admin/quizzes/${editing.value.id}`, { method: 'PUT', body })
            Object.assign(editing.value, result.data)
        }
        else {
            const result = await request<AdminWriteResponse<AdminQuizRow>>('/api/admin/quizzes', { method: 'POST', body })
            questions.value.push(result.data)
            loadOverview()
        }
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.common.saved') })
    }
    catch (error) {
        const fieldErrors = fieldMessagesFromServer(error)
        if (fieldErrors) errors.value = fieldErrors
        else toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        saving.value = false
    }
}

async function remove() {
    if (!editing.value) return
    deleting.value = true
    try {
        await request(`/api/admin/quizzes/${editing.value.id}`, { method: 'DELETE' })
        questions.value = questions.value.filter(question => question.id !== editing.value?.id)
        confirmDelete.value = false
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.quizzes.deleted') })
        loadOverview()
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        deleting.value = false
    }
}
</script>
