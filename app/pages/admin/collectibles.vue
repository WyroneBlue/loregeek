<template>
    <!-- Collectibles (the Infinity Stones and later items): what exists, how
         it looks in 3D and where it hides. "Random" hides it in another part
         of the app every day; "fixed" pins it to an area and a slot that
         exist in code (COLLECTIBLE_AREAS). Players never see these places. -->
    <div class="flex flex-col gap-6" data-testid="admin-collectibles">
        <AdminPageHeader :title="$t('admin.collectibles.title')" :subtitle="items.length ? $t('admin.collectibles.subtitle', { total: items.length, enabled: enabledCount }) : undefined">
            <template #actions>
                <UiButton :icon="Plus" @click="openEditor(null)">{{ $t('admin.collectibles.new') }}</UiButton>
            </template>
        </AdminPageHeader>

        <AdminLoadState :loading="loading" :error="failed" :empty="items.length === 0" :empty-text="$t('admin.collectibles.empty')" @retry="load">
            <div class="overflow-x-auto rounded-card border border-border bg-surface">
                <table class="w-full min-w-[46rem] text-ui">
                    <thead class="bg-surface-2 text-meta font-semibold text-fg-2">
                        <tr>
                            <th scope="col" class="w-14 px-4 py-3"><span class="sr-only">{{ $t('admin.collectibles.columns.colour') }}</span></th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.collectibles.columns.name') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.collectibles.columns.code') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.collectibles.columns.set') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.collectibles.columns.placement') }}</th>
                            <th scope="col" class="px-4 py-3 text-start">{{ $t('admin.collectibles.columns.enabled') }}</th>
                            <th scope="col" class="w-16 px-4 py-3"><span class="sr-only">{{ $t('admin.common.actions') }}</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in items" :key="item.code" class="border-t border-border" :data-testid="`admin-collectible-${item.code}`">
                            <td class="px-4 py-2"><span class="block size-5 rounded-full border border-border-strong" :style="{ backgroundColor: item.colour }" aria-hidden="true" /></td>
                            <td class="px-4 py-2 font-semibold text-fg">{{ collectibleName(item.names, locale) }}</td>
                            <td class="px-4 py-2 font-mono text-sm text-fg-2">{{ item.code }}</td>
                            <td class="px-4 py-2 font-mono text-sm text-fg-2">{{ item.set }}</td>
                            <td class="px-4 py-2 text-fg-2">{{ placementSummary(item.placement) }}</td>
                            <td class="px-4 py-1">
                                <UiToggleSwitch
                                    :model-value="item.enabled"
                                    :label="$t('admin.collectibles.enabledLabel', { name: collectibleName(item.names, locale) })"
                                    :disabled="busyCode === item.code"
                                    @update:model-value="setEnabled(item, $event)"
                                />
                            </td>
                            <td class="px-2 py-1 text-end">
                                <UiIconButton :label="$t('admin.collectibles.edit', { name: collectibleName(item.names, locale) })" :icon="Pencil" size="md" @click="openEditor(item)" />
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </AdminLoadState>

        <UiDialog v-model:open="editorOpen" size="xl" :title="editing ? $t('admin.collectibles.editTitle') : $t('admin.collectibles.newTitle')" data-testid="admin-collectible-editor">
            <form id="admin-collectible-form" class="flex flex-col gap-5" novalidate @submit.prevent="save">
                <div class="grid gap-5 tablet:grid-cols-2">
                    <AdminField v-model="form.names.en" name="name_en" :label="$t('admin.collectibles.fields.name')" :error="errors['names.en']" />
                    <AdminField v-model="form.code" name="code" :label="$t('admin.collectibles.fields.code')" :error="errors.code" :disabled="!!editing" />
                    <AdminField v-model="form.set" name="set" :label="$t('admin.collectibles.fields.set')" :hint="$t('admin.collectibles.hints.set')" :error="errors.set" />
                    <AdminField v-model="form.sort_order" name="sort_order" type="number" :label="$t('admin.collectibles.fields.sortOrder')" :error="errors.sort_order" />
                </div>

                <fieldset class="flex flex-col gap-2.5">
                    <legend class="mb-1.5 text-sm font-medium text-fg-2">{{ $t('admin.collectibles.fields.otherNames') }}</legend>
                    <div class="grid grid-cols-2 gap-3 tablet:grid-cols-4">
                        <AdminField
                            v-for="code in OTHER_LOCALES"
                            :key="code"
                            v-model="form.names[code]"
                            :name="`name_${code}`"
                            :label="$t(`admin.collectibles.locales.${code}`)"
                            :error="errors[`names.${code}`]"
                        />
                    </div>
                    <p class="text-meta text-fg-muted">{{ $t('admin.collectibles.hints.otherNames') }}</p>
                </fieldset>

                <div class="grid gap-5 tablet:grid-cols-2">
                    <AdminField v-model="form.model_url" name="model_url" :label="$t('admin.collectibles.fields.modelUrl')" :hint="$t('admin.collectibles.hints.modelUrl')" :error="errors['model.url']" />
                    <AdminField v-model="form.model_node" name="model_node" :label="$t('admin.collectibles.fields.modelNode')" :hint="$t('admin.collectibles.hints.modelNode')" :error="errors['model.node']" />
                    <div class="flex items-start gap-3">
                        <AdminField v-model="form.colour" class="flex-1" name="colour" :label="$t('admin.collectibles.fields.colour')" :hint="$t('admin.collectibles.hints.colour')" :error="errors.colour" />
                        <span class="mt-7 flex size-12 shrink-0 items-center justify-center rounded-control border border-border bg-surface-2">
                            <span class="size-6 rounded-full border border-border-strong" :style="swatchStyle" aria-hidden="true" />
                        </span>
                    </div>
                    <div class="flex min-w-0 flex-col gap-1.5">
                        <span :id="enabledLabelId" class="text-sm font-medium text-fg-2">{{ $t('admin.collectibles.fields.enabled') }}</span>
                        <div class="flex h-12 items-center">
                            <UiToggleSwitch v-model="form.enabled" :aria-labelledby="enabledLabelId" data-testid="admin-collectible-enabled" />
                        </div>
                    </div>
                </div>

                <fieldset class="flex flex-col gap-3">
                    <legend class="mb-1.5 text-sm font-medium text-fg-2">{{ $t('admin.collectibles.fields.placement') }}</legend>
                    <UiSegmentedControl v-model="form.placement_mode" :options="modeOptions" :label="$t('admin.collectibles.fields.placement')" data-testid="admin-collectible-placement" />
                    <p v-if="form.placement_mode === 'random'" class="text-meta text-fg-muted">{{ $t('admin.collectibles.placement.randomHint') }}</p>
                    <div v-else class="grid gap-5 tablet:grid-cols-2">
                        <AdminField v-model="form.placement_area" name="placement_area" :label="$t('admin.collectibles.fields.area')" :options="areaOptions" :error="errors['placement.area']" />
                        <AdminField v-model="form.placement_slot" name="placement_slot" :label="$t('admin.collectibles.fields.slot')" :options="slotOptions" :error="errors['placement.slot']" :disabled="!form.placement_area" />
                    </div>
                </fieldset>
            </form>
            <template #actions="{ close }">
                <UiButton v-if="editing" variant="ghost" class="me-auto text-danger!" :icon="Trash2" @click="confirmDelete = true">{{ $t('admin.collectibles.delete') }}</UiButton>
                <UiButton variant="secondary" @click="close">{{ $t('common.cancel') }}</UiButton>
                <UiButton type="submit" form="admin-collectible-form" :loading="saving">{{ $t('common.save') }}</UiButton>
            </template>
        </UiDialog>

        <AdminConfirmDialog
            v-model:open="confirmDelete"
            :title="$t('admin.collectibles.deleteTitle', { name: editing ? collectibleName(editing.names, locale) : '' })"
            :description="$t('admin.collectibles.deleteBody')"
            :confirm-label="$t('admin.collectibles.deleteConfirm')"
            :loading="deleting"
            @confirm="remove"
        />
    </div>
</template>

<script setup lang="ts">
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { COLLECTIBLE_AREA_IDS, COLLECTIBLE_AREAS, isCollectibleArea, isCollectibleSlot } from '#shared/catalog/collectibles'
import {
    adminCollectibleSchema,
    COLLECTIBLE_LOCALES,
    collectibleName,
    hexColorSchema,
    type Collectible,
    type CollectibleLocale,
    type CollectiblePlacement,
} from '#shared/schemas'
import { fieldMessagesFromServer, parseForm, serverStatus, type FieldMessages } from '~/utils/adminForm'
import type { AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

/** The app serves one franchise today; new items belong to it. */
const FRANCHISE = 'mcu'
/** Slot choice "a random slot of this area" (null in the contract); not a valid slot code. */
const RANDOM_SLOT = '*'
const OTHER_LOCALES = COLLECTIBLE_LOCALES.filter(code => code !== 'en')

const { t, locale } = useI18n()
const toast = useToast()
const { request } = useAdmin()
useHead({ title: () => t('admin.collectibles.title') })

const items = ref<Collectible[]>([])
const loading = ref(true)
const failed = ref(false)
const busyCode = ref<string | null>(null)

async function load() {
    loading.value = true
    failed.value = false
    try {
        items.value = await request<Collectible[]>('/api/admin/collectibles')
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const enabledCount = computed(() => items.value.filter(item => item.enabled).length)

function areaLabel(area: string): string {
    return isCollectibleArea(area) ? t(`admin.collectibles.areas.${area}`) : area
}

function slotLabel(area: string, slot: string): string {
    return isCollectibleArea(area) && isCollectibleSlot(area, slot) ? t(`admin.collectibles.slots.${slot}`) : slot
}

/** "Willekeurig", or the area with its slot, for the table. */
function placementSummary(placement: CollectiblePlacement): string {
    if (placement.mode === 'random') return t('admin.collectibles.placement.random')
    return t('admin.collectibles.placement.summary', {
        area: areaLabel(placement.area),
        slot: placement.slot === null ? t('admin.collectibles.placement.randomSlot') : slotLabel(placement.area, placement.slot),
    })
}

async function setEnabled(item: Collectible, enabled: boolean) {
    busyCode.value = item.code
    try {
        const result = await request<AdminWriteResponse<Collectible>>(`/api/admin/collectibles/${item.code}`, { method: 'PUT', body: { ...item, enabled } })
        Object.assign(item, result.data)
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        busyCode.value = null
    }
}

// ---------- editor ----------

interface CollectibleForm {
    code: string
    set: string
    names: Record<CollectibleLocale, string>
    model_url: string
    model_node: string
    colour: string
    sort_order: string
    enabled: boolean
    /** 'random' or 'fixed' (a string: the segmented control emits strings). */
    placement_mode: string
    placement_area: string
    placement_slot: string
}

function emptyNames(): Record<CollectibleLocale, string> {
    return Object.fromEntries(COLLECTIBLE_LOCALES.map(code => [code, ''])) as Record<CollectibleLocale, string>
}

function emptyForm(): CollectibleForm {
    return {
        code: '',
        set: '',
        names: emptyNames(),
        model_url: '',
        model_node: '',
        colour: '',
        sort_order: String(items.value.length + 1),
        enabled: true,
        placement_mode: 'random',
        placement_area: '',
        placement_slot: RANDOM_SLOT,
    }
}

function toForm(item: Collectible): CollectibleForm {
    const fixed = item.placement.mode === 'fixed' ? item.placement : null
    return {
        code: item.code,
        set: item.set,
        names: { ...emptyNames(), ...item.names },
        model_url: item.model.url,
        model_node: item.model.node,
        colour: item.colour,
        sort_order: String(item.sort_order),
        enabled: item.enabled,
        placement_mode: item.placement.mode,
        placement_area: fixed?.area ?? '',
        placement_slot: fixed?.slot ?? RANDOM_SLOT,
    }
}

const editorOpen = ref(false)
const editing = ref<Collectible | null>(null)
const form = reactive<CollectibleForm>(emptyForm())
const errors = ref<FieldMessages>({})
const saving = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)
const enabledLabelId = useId()

const modeOptions = computed(() => [
    { value: 'random', label: t('admin.collectibles.placement.random') },
    { value: 'fixed', label: t('admin.collectibles.placement.fixed') },
])
const areaOptions = computed(() => COLLECTIBLE_AREA_IDS.map(area => ({ value: area, label: areaLabel(area) })))
const slotOptions = computed(() => {
    const area = form.placement_area
    const slots: readonly string[] = isCollectibleArea(area) ? COLLECTIBLE_AREAS[area].slots : []
    return [
        { value: RANDOM_SLOT, label: t('admin.collectibles.placement.randomSlot') },
        ...slots.map(slot => ({ value: slot, label: slotLabel(area, slot) })),
    ]
})

// A slot belongs to one area: another area starts at "a random slot".
watch(() => form.placement_area, (area) => {
    if (form.placement_slot === RANDOM_SLOT) return
    if (!isCollectibleArea(area) || !isCollectibleSlot(area, form.placement_slot)) form.placement_slot = RANDOM_SLOT
})

/** The swatch only takes a valid #RRGGBB value; anything else leaves it empty. */
const swatchStyle = computed(() => (hexColorSchema.safeParse(form.colour.trim()).success ? { backgroundColor: form.colour.trim() } : undefined))

function openEditor(item: Collectible | null) {
    editing.value = item
    Object.assign(form, item ? toForm(item) : emptyForm())
    errors.value = {}
    editorOpen.value = true
}

/** The form as the contract shape; empty optional names are left out. */
function formInput(): Record<string, unknown> {
    const names: Record<string, string> = { en: form.names.en }
    for (const code of OTHER_LOCALES) {
        const name = form.names[code].trim()
        if (name) names[code] = name
    }
    return {
        code: form.code,
        franchise: editing.value?.franchise ?? FRANCHISE,
        set: form.set,
        names,
        model: { url: form.model_url.trim(), node: form.model_node },
        colour: form.colour.trim(),
        placement: form.placement_mode === 'fixed'
            ? { mode: 'fixed', area: form.placement_area || null, slot: form.placement_slot === RANDOM_SLOT ? null : form.placement_slot }
            : { mode: 'random' },
        sort_order: form.sort_order,
        enabled: form.enabled,
    }
}

async function save() {
    const parsed = parseForm(adminCollectibleSchema, formInput(), ['sort_order'])
    if (parsed.errors) {
        errors.value = parsed.errors
        return
    }
    errors.value = {}
    saving.value = true
    try {
        const body = parsed.data as Record<string, unknown>
        if (editing.value) {
            const result = await request<AdminWriteResponse<Collectible>>(`/api/admin/collectibles/${editing.value.code}`, { method: 'PUT', body })
            Object.assign(editing.value, result.data)
        }
        else {
            const result = await request<AdminWriteResponse<Collectible>>('/api/admin/collectibles', { method: 'POST', body })
            items.value.push(result.data)
        }
        items.value.sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code))
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.common.saved') })
    }
    catch (error) {
        const fieldErrors = fieldMessagesFromServer(error)
        if (fieldErrors) errors.value = fieldErrors
        else if (!editing.value && serverStatus(error) === 409) errors.value = { code: { key: 'admin.collectibles.codeTaken' } }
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
        await request(`/api/admin/collectibles/${editing.value.code}`, { method: 'DELETE' })
        items.value = items.value.filter(item => item.code !== editing.value?.code)
        confirmDelete.value = false
        editorOpen.value = false
        toast.show({ tone: 'success', message: t('admin.collectibles.deleted') })
    }
    catch (error) {
        // Found by players: the server refuses the delete (409); disabling is the way out.
        const blocked = serverStatus(error) === 409
        if (blocked) confirmDelete.value = false
        toast.show({ tone: 'danger', message: t(blocked ? 'admin.collectibles.deleteBlocked' : 'admin.common.saveError') })
    }
    finally {
        deleting.value = false
    }
}
</script>
