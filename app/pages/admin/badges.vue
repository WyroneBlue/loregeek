<template>
    <!-- Uy3WX: 17 badges (artifacts + milestones). Icons are keys (no emoji);
         the rule is JSON, validated against the shared badge rule schema. -->
    <div class="flex flex-col gap-6" data-testid="admin-badges">
        <AdminPageHeader :title="$t('admin.badges.title')" :subtitle="badges.length ? $t('admin.badges.subtitle', { total: badges.length, artifacts: artifactCount, milestones: badges.length - artifactCount }) : undefined">
            <template #actions>
                <UiButton :icon="Plus" @click="openEditor(null)">{{ $t('admin.badges.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <AdminLoadState :loading="loading" :error="failed" :empty="badges.length === 0" :empty-text="$t('admin.badges.empty')" @retry="load">
            <div class="overflow-x-auto rounded-card border border-border bg-surface">
                <table class="w-full min-w-[44rem] text-ui">
                    <thead class="bg-surface-2 text-meta font-semibold text-fg-2">
                        <tr>
                            <th scope="col" class="w-14 px-4 py-3"><span class="sr-only">{{ $t('admin.badges.columns.icon') }}</span></th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.badges.columns.name') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.badges.columns.code') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.badges.columns.category') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.badges.columns.rule') }}</th>
                            <th scope="col" class="w-16 px-4 py-3"><span class="sr-only">{{ $t('admin.common.actions') }}</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="badge in badges" :key="badge.id" class="border-t border-border">
                            <td class="px-4 py-2.5"><component :is="badgeIcon(badge.icon ?? '')" class="size-5 text-accent" aria-hidden="true" /></td>
                            <td class="px-4 py-2.5 text-fg">{{ badge.name }}</td>
                            <td class="px-4 py-2.5 font-mono text-sm text-fg-2">{{ badge.code }}</td>
                            <td class="px-4 py-2.5 text-fg-2">{{ $t(`admin.labels.badgeCategory.${badge.category}`) }}</td>
                            <td class="px-4 py-2.5 text-fg-2">{{ ruleSummary(badge.rule) }}</td>
                            <td class="px-2 py-1 text-end">
                                <UiIconButton :label="$t('admin.badges.edit', { name: badge.name })" :icon="Pencil" size="md" @click="openEditor(badge)" />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </AdminLoadState>

        <UiDialog v-model:open="editorOpen" size="xl" :title="editing ? $t('admin.badges.editTitle') : $t('admin.badges.newTitle')" data-testid="admin-badge-editor">
            <form id="admin-badge-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
                <div class="grid gap-5 tablet:grid-cols-2">
                    <AdminField v-model="form.name" name="name" :label="$t('admin.badges.fields.name')" :error="errors.name" />
                    <AdminField v-model="form.code" name="code" :label="$t('admin.badges.fields.code')" :error="errors.code" :disabled="!!editing" />
                    <AdminField v-model="form.category" name="category" :label="$t('admin.badges.fields.category')" :options="categoryOptions" :error="errors.category" />
                    <div class="flex items-end gap-3">
                        <AdminField v-model="form.icon" class="flex-1" name="icon" :label="$t('admin.badges.fields.icon')" :options="iconOptions" :error="errors.icon" />
                        <span class="mb-1 flex size-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface-2">
                            <component :is="badgeIcon(form.icon)" class="size-5 text-accent" aria-hidden="true" />
                        </span>
                    </div>
                    <AdminField v-model="form.sort_order" name="sort_order" type="number" :label="$t('admin.badges.fields.sortOrder')" :error="errors.sort_order" />
                    <AdminField v-model="form.xp" name="xp" type="number" :label="$t('admin.badges.fields.xp')" :error="errors.xp" />
                </div>
                <AdminField v-model="form.description" name="description" multiline :rows="2" :label="$t('admin.badges.fields.description')" :error="errors.description" />
                <AdminField
                    v-model="form.rule"
                    name="rule"
                    multiline
                    mono
                    :rows="8"
                    :label="$t('admin.badges.fields.rule')"
                    :hint="$t('admin.badges.ruleHint')"
                    :error="ruleError"
                />
            </form>
            <template #actions="{ close }">
                <UiButton v-if="editing" variant="ghost" class="me-auto text-danger!" :icon="Trash2" @click="confirmDelete = true">{{ $t('admin.badges.delete') }}</UiButton>
                <UiButton variant="secondary" @click="close">{{ $t('common.cancel') }}</UiButton>
                <UiButton type="submit" form="admin-badge-form" :loading="saving">{{ $t('common.save') }}</UiButton>
            </template>
        </UiDialog>

        <AdminConfirmDialog
            v-model:open="confirmDelete"
            :title="$t('admin.badges.deleteTitle', { name: editing?.name ?? '' })"
            :description="$t('admin.badges.deleteBody')"
            :confirm-label="$t('admin.badges.deleteConfirm')"
            :loading="deleting"
            @confirm="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { adminBadgeCreateSchema, adminBadgeUpdateSchema, BADGE_CATEGORIES, badgeRuleSchema } from '#shared/schemas'
import { fieldMessagesFromServer, parseForm, type FieldMessage, type FieldMessages } from '~/utils/adminForm'
import { BADGE_ICONS, badgeIcon } from '~/utils/badgeIcons'
import type { AdminBadgeRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const { t } = useI18n()
const toast = useToast()
const { request, loadOverview } = useAdmin()
useHead({ title: () => t('admin.badges.title') })

const badges = ref<AdminBadgeRow[]>([])
const loading = ref(true)
const failed = ref(false)

async function load() {
    loading.value = true
    failed.value = false
    try {
        badges.value = await request<AdminBadgeRow[]>('/api/admin/badges')
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const artifactCount = computed(() => badges.value.filter(badge => badge.category === 'artifact').length)
const categoryOptions = computed(() => BADGE_CATEGORIES.map(value => ({ value, label: t(`admin.labels.badgeCategory.${value}`) })))
const iconOptions = computed(() => Object.keys(BADGE_ICONS).map(key => ({ value: key, label: key })))

/** Short human summary of a rule for the table ("Alle 4 titels", "Easter egg: the_watcher"). */
function ruleSummary(rule: unknown): string {
    const parsed = badgeRuleSchema.safeParse(rule)
    if (!parsed.success) return t('admin.badges.rules.invalid')
    const value = parsed.data
    switch (value.type) {
        case 'watch_all': return t('admin.badges.rules.watchAll', { count: value.slugs.length })
        case 'watch_count': return t('admin.badges.rules.watchCount', { count: value.count, total: value.slugs.length })
        case 'watch_any': return t('admin.badges.rules.watchAny', { count: value.count }, value.count)
        case 'universe_count': return t('admin.badges.rules.universeCount', { count: value.count })
        case 'recap_read_all': return t('admin.badges.rules.recapReadAll', { count: value.slugs.length })
        case 'easter_egg': return t('admin.badges.rules.easterEgg', { code: value.code })
    }
}

// ---------- editor ----------

const editorOpen = ref(false)
const editing = ref<AdminBadgeRow | null>(null)
const form = reactive({ name: '', code: '', category: 'milestone', icon: 'trophy', sort_order: '', xp: '200', description: '', rule: '' })
const errors = ref<FieldMessages>({})
const saving = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

/** Rule errors from nested paths (rule.slugs, ...) or invalid JSON show under the rule field. */
const ruleError = computed<FieldMessage | null>(() => {
    const entry = Object.entries(errors.value).find(([path]) => path === 'rule' || path.startsWith('rule.'))
    if (!entry) return null
    return entry[0] === 'rule' ? entry[1] : { key: 'admin.badges.ruleFieldError', params: { path: entry[0].slice(5), message: t(entry[1].key, entry[1].params ?? {}) } }
})

function openEditor(badge: AdminBadgeRow | null) {
    editing.value = badge
    Object.assign(form, badge
        ? {
                name: badge.name,
                code: badge.code,
                category: badge.category,
                icon: badge.icon ?? '',
                sort_order: badge.sort_order === null ? '' : String(badge.sort_order),
                xp: String(badge.xp),
                description: badge.description ?? '',
                rule: JSON.stringify(badge.rule, null, 2),
            }
        : { name: '', code: '', category: 'milestone', icon: 'trophy', sort_order: String(badges.value.length + 1), xp: '200', description: '', rule: '{\n  "type": "watch_any",\n  "count": 1\n}' })
    errors.value = {}
    editorOpen.value = true
}

async function save() {
    let rule: unknown
    try {
        rule = JSON.parse(form.rule)
    }
    catch {
        errors.value = { rule: { key: 'admin.errors.json' } }
        return
    }
    const schema = editing.value ? adminBadgeUpdateSchema : adminBadgeCreateSchema
    const parsed = parseForm(schema, { ...form, rule }, ['sort_order', 'xp'])
    if (parsed.errors) {
        errors.value = parsed.errors
        return
    }
    errors.value = {}
    saving.value = true
    try {
        const body = parsed.data as Record<string, unknown>
        if (editing.value) {
            const result = await request<AdminWriteResponse<AdminBadgeRow>>(`/api/admin/badges/${editing.value.id}`, { method: 'PUT', body })
            Object.assign(editing.value, result.data)
        }
        else {
            const result = await request<AdminWriteResponse<AdminBadgeRow>>('/api/admin/badges', { method: 'POST', body })
            badges.value.push(result.data)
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
        await request(`/api/admin/badges/${editing.value.id}`, { method: 'DELETE' })
        badges.value = badges.value.filter(badge => badge.id !== editing.value?.id)
        confirmDelete.value = false
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.badges.deleted') })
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
