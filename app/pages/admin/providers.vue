<template>
    <!-- YwzuE: ticket providers with an Actief switch (saved right away). -->
    <div class="flex flex-col gap-6" data-testid="admin-providers">
        <AdminPageHeader :title="$t('admin.providers.title')" :subtitle="providers.length ? $t('admin.providers.subtitle', { count: providers.length, countries: countryCount }) : undefined">
            <template #actions>
                <UiButton :icon="Plus" @click="openEditor(null)">{{ $t('admin.providers.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <AdminLoadState :loading="loading" :error="failed" :empty="providers.length === 0" :empty-text="$t('admin.providers.empty')" @retry="load">
            <div class="overflow-x-auto rounded-card border border-border bg-surface">
                <table class="w-full min-w-[38rem] text-ui">
                    <thead class="bg-surface-2 text-meta font-semibold text-fg-2">
                        <tr>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.providers.columns.name') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.providers.columns.countries') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.providers.columns.website') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.providers.columns.active') }}</th>
                            <th scope="col" class="w-16 px-4 py-3"><span class="sr-only">{{ $t('admin.common.actions') }}</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="provider in providers" :key="provider.id" class="border-t border-border" :data-testid="`admin-provider-${provider.code}`">
                            <td class="px-4 py-2 font-semibold text-fg">{{ provider.name }}</td>
                            <td class="px-4 py-2 text-fg-2">{{ provider.country_codes.join(', ') }}</td>
                            <td class="px-4 py-2 text-fg-2">{{ host(provider.base_url) }}</td>
                            <td class="px-4 py-1">
                                <UiToggleSwitch
                                    :model-value="provider.is_active"
                                    :label="$t('admin.providers.activeLabel', { name: provider.name })"
                                    :disabled="busyId === provider.id"
                                    @update:model-value="setActive(provider, $event)"
                                />
                            </td>
                            <td class="px-2 py-1 text-end">
                                <UiIconButton :label="$t('admin.providers.edit', { name: provider.name })" :icon="Pencil" size="md" @click="openEditor(provider)" />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </AdminLoadState>

        <UiDialog v-model:open="editorOpen" size="lg" :title="editing ? $t('admin.providers.editTitle') : $t('admin.providers.newTitle')">
            <form id="admin-provider-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
                <AdminField v-model="form.name" name="name" :label="$t('admin.providers.fields.name')" :error="errors.name" />
                <AdminField v-model="form.code" name="code" :label="$t('admin.providers.fields.code')" :error="errors.code" :disabled="!!editing" />
                <AdminField v-model="form.base_url" name="base_url" type="url" :label="$t('admin.providers.fields.baseUrl')" :error="errors.base_url" />
                <AdminField v-model="form.logo_url" name="logo_url" type="url" :label="$t('admin.providers.fields.logoUrl')" :error="errors.logo_url" />
                <AdminField v-model="form.country_codes" name="country_codes" :label="$t('admin.providers.fields.countries')" :hint="$t('admin.providers.countriesHint')" :error="countryError" />
            </form>
            <template #actions="{ close }">
                <UiButton v-if="editing" variant="ghost" class="me-auto text-danger!" :icon="Trash2" @click="confirmDelete = true">{{ $t('admin.providers.delete') }}</UiButton>
                <UiButton variant="secondary" @click="close">{{ $t('common.cancel') }}</UiButton>
                <UiButton type="submit" form="admin-provider-form" :loading="saving">{{ $t('common.save') }}</UiButton>
            </template>
        </UiDialog>

        <AdminConfirmDialog
            v-model:open="confirmDelete"
            :title="$t('admin.providers.deleteTitle', { name: editing?.name ?? '' })"
            :description="$t('admin.providers.deleteBody')"
            :confirm-label="$t('admin.providers.deleteConfirm')"
            :loading="deleting"
            @confirm="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { adminProviderCreateSchema, adminProviderUpdateSchema } from '#shared/schemas'
import { fieldMessagesFromServer, parseForm, splitList, type FieldMessage, type FieldMessages } from '~/utils/adminForm'
import type { AdminProviderRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const { t } = useI18n()
const toast = useToast()
const { request } = useAdmin()
useHead({ title: () => t('admin.providers.title') })

const providers = ref<AdminProviderRow[]>([])
const loading = ref(true)
const failed = ref(false)
const busyId = ref<number | null>(null)

async function load() {
    loading.value = true
    failed.value = false
    try {
        providers.value = await request<AdminProviderRow[]>('/api/admin/providers')
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const countryCount = computed(() => new Set(providers.value.flatMap(provider => provider.country_codes)).size)

function host(url: string | null): string {
    if (!url) return '–'
    try {
        return new URL(url).host.replace(/^www\./, '')
    }
    catch {
        return url
    }
}

async function setActive(provider: AdminProviderRow, isActive: boolean) {
    busyId.value = provider.id
    try {
        const result = await request<AdminWriteResponse<AdminProviderRow>>(`/api/admin/providers/${provider.id}`, { method: 'PUT', body: { is_active: isActive } })
        provider.is_active = result.data.is_active
        toast.show({ tone: 'success', message: t(isActive ? 'admin.providers.activated' : 'admin.providers.deactivated', { name: provider.name }) })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        busyId.value = null
    }
}

// ---------- editor ----------

const editorOpen = ref(false)
const editing = ref<AdminProviderRow | null>(null)
const form = reactive({ name: '', code: '', base_url: '', logo_url: '', country_codes: '' })
const errors = ref<FieldMessages>({})
const saving = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

const countryError = computed<FieldMessage | null>(() => {
    const entry = Object.entries(errors.value).find(([path]) => path === 'country_codes' || path.startsWith('country_codes.'))
    return entry?.[1] ?? null
})

function openEditor(provider: AdminProviderRow | null) {
    editing.value = provider
    Object.assign(form, provider
        ? { name: provider.name, code: provider.code, base_url: provider.base_url ?? '', logo_url: provider.logo_url ?? '', country_codes: provider.country_codes.join(', ') }
        : { name: '', code: '', base_url: '', logo_url: '', country_codes: '' })
    errors.value = {}
    editorOpen.value = true
}

async function save() {
    const schema = editing.value ? adminProviderUpdateSchema : adminProviderCreateSchema
    const parsed = parseForm(schema, { ...form, country_codes: splitList(form.country_codes).map(code => code.toUpperCase()) })
    if (parsed.errors) {
        errors.value = parsed.errors
        return
    }
    errors.value = {}
    saving.value = true
    try {
        const body = parsed.data as Record<string, unknown>
        if (editing.value) {
            const result = await request<AdminWriteResponse<AdminProviderRow>>(`/api/admin/providers/${editing.value.id}`, { method: 'PUT', body })
            Object.assign(editing.value, result.data)
        }
        else {
            const result = await request<AdminWriteResponse<AdminProviderRow>>('/api/admin/providers', { method: 'POST', body })
            providers.value.push(result.data)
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
        await request(`/api/admin/providers/${editing.value.id}`, { method: 'DELETE' })
        providers.value = providers.value.filter(provider => provider.id !== editing.value?.id)
        confirmDelete.value = false
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.providers.deleted') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        deleting.value = false
    }
}
</script>
