<template>
    <!-- YVIR5 + H4n9wU: app_config. Turning a feature flag OFF asks for
         confirmation first (applies to every user at once); turning it on
         saves right away. No primary button: every row saves itself. -->
    <div class="flex flex-col gap-8" data-testid="admin-settings">
        <AdminPageHeader :title="$t('admin.settings.title')" :subtitle="$t('admin.settings.subtitle')" />

        <AdminLoadState :loading="loading" :error="failed" @retry="load">
            <section v-if="flags" class="flex flex-col gap-3" aria-labelledby="admin-flags-heading">
                <h2 id="admin-flags-heading" class="type-display text-[1.625rem] leading-none text-fg">{{ $t('admin.settings.features') }} <span class="normal-case">({{ FEATURES_KEY }})</span></h2>
                <ul class="overflow-hidden rounded-card border border-border bg-surface">
                    <li v-for="key in flagKeys" :key="key" class="flex min-h-16 items-center gap-4 border-b border-border px-5 py-2 last:border-b-0" :data-testid="`admin-flag-${key}`">
                        <div class="flex min-w-0 flex-1 flex-col">
                            <span class="text-base text-fg">{{ flagLabel(key) }}</span>
                            <span class="font-mono text-meta text-fg-muted">{{ key }}</span>
                        </div>
                        <UiToggleSwitch
                            :model-value="flags[key] ?? false"
                            :label="flagLabel(key)"
                            :disabled="savingFlag !== null"
                            :data-testid="`admin-flag-toggle-${key}`"
                            @update:model-value="toggleFlag(key, $event)"
                        />
                    </li>
                </ul>
                <p class="text-meta text-fg-2">{{ $t('admin.settings.featuresNote') }}</p>
            </section>

            <section v-if="modes" class="flex flex-col gap-3" aria-labelledby="admin-modes-heading">
                <h2 id="admin-modes-heading" class="type-display text-[1.625rem] leading-none text-fg">{{ $t('admin.settings.modes') }} <span class="normal-case">({{ MODES_KEY }})</span></h2>
                <ul class="overflow-hidden rounded-card border border-border bg-surface">
                    <li v-for="(mode, key) in modes" :key="key" class="flex min-h-16 items-center gap-4 border-b border-border px-5 py-2 last:border-b-0">
                        <div class="flex min-w-0 flex-1 flex-col">
                            <span class="text-base text-fg">{{ mode.label }}</span>
                            <span class="text-meta text-fg-2"><span class="font-mono">{{ key }}</span> · {{ mode.description }}</span>
                        </div>
                        <UiButton variant="secondary" size="sm" @click="openMode(String(key))">{{ $t('admin.settings.edit') }}</UiButton>
                    </li>
                </ul>
            </section>

            <section class="flex flex-col gap-3" aria-labelledby="admin-spoilerguard-heading">
                <h2 id="admin-spoilerguard-heading" class="type-display text-[1.625rem] leading-none text-fg">{{ $t('admin.settings.spoilerguard') }}</h2>
                <form class="flex flex-col gap-4 rounded-card border border-border bg-surface px-5 py-4 tablet:flex-row tablet:items-start" novalidate @submit.prevent="saveDownloadUrl">
                    <div class="flex min-w-0 flex-1 flex-col pt-1">
                        <label for="admin-spoilerguard-url" class="text-base text-fg">{{ $t('admin.settings.downloadLink') }}</label>
                        <span class="text-meta text-fg-2">{{ $t('admin.settings.downloadLinkMeta') }}</span>
                    </div>
                    <div class="flex flex-col gap-1.5 tablet:w-96">
                        <div class="flex gap-2">
                            <input
                                id="admin-spoilerguard-url"
                                v-model="downloadUrl"
                                type="url"
                                inputmode="url"
                                :placeholder="$t('admin.settings.downloadLinkPlaceholder')"
                                :aria-invalid="downloadError ? 'true' : undefined"
                                aria-describedby="admin-spoilerguard-message"
                                :class="['h-11 min-w-0 flex-1 rounded-control border bg-surface-2 px-3.5 text-ui text-fg placeholder:text-fg-muted', downloadError ? 'border-danger' : 'border-border-strong hover:border-border-hover']"
                                data-testid="admin-spoilerguard-url"
                            >
                            <UiButton type="submit" variant="secondary" size="sm" :loading="savingUrl" :disabled="downloadUrl === savedDownloadUrl">{{ $t('common.save') }}</UiButton>
                        </div>
                        <AdminFieldMessage id="admin-spoilerguard-message" :error="downloadError" />
                    </div>
                </form>
            </section>

            <section v-if="legacyRows.length" class="flex flex-col gap-3" aria-labelledby="admin-legacy-heading">
                <h2 id="admin-legacy-heading" class="type-display text-[1.625rem] leading-none text-fg">{{ $t('admin.settings.legacy') }}</h2>
                <ul class="overflow-hidden rounded-card border border-border bg-surface">
                    <li v-for="row in legacyRows" :key="row.key" class="flex min-h-16 flex-wrap items-center gap-3 border-b border-border px-5 py-2 last:border-b-0">
                        <div class="flex min-w-0 flex-1 flex-col">
                            <span class="font-mono text-base text-fg">{{ row.key }}</span>
                            <span class="text-meta text-fg-2">{{ $t(`admin.settings.legacyReason.${row.key}`) }}</span>
                        </div>
                        <AdminStatusChip>{{ $t('admin.settings.canGo') }}</AdminStatusChip>
                        <UiButton variant="ghost" size="sm" class="text-danger!" :icon="Trash2" @click="legacyToDelete = row.key">{{ $t('admin.settings.remove') }}</UiButton>
                    </li>
                </ul>
            </section>
        </AdminLoadState>

        <AdminConfirmDialog
            :open="pendingFlag !== null"
            :title="pendingFlag ? $t('admin.settings.flagOffTitle', { label: flagLabel(pendingFlag.key) }) : ''"
            :description="pendingFlag ? flagOffBody(pendingFlag.key) : ''"
            :confirm-label="$t('admin.settings.flagOffConfirm')"
            :loading="savingFlag !== null"
            data-testid="admin-flag-confirm"
            @update:open="(open) => { if (!open) pendingFlag = null }"
            @confirm="confirmFlag"
        />

        <AdminConfirmDialog
            :open="legacyToDelete !== null"
            :title="$t('admin.settings.removeTitle', { key: legacyToDelete ?? '' })"
            :description="$t('admin.settings.removeBody')"
            :confirm-label="$t('admin.settings.removeConfirm')"
            :loading="deletingLegacy"
            @update:open="(open) => { if (!open) legacyToDelete = null }"
            @confirm="removeLegacy"
        />

        <UiDialog :open="modeKey !== null" size="lg" :title="$t('admin.settings.modeTitle', { key: modeKey ?? '' })" @update:open="(open) => { if (!open) modeKey = null }">
            <form id="admin-mode-form" class="flex flex-col gap-5" novalidate @submit.prevent="saveMode">
                <AdminField v-model="modeForm.label" name="label" :label="$t('admin.settings.modeLabel')" :error="modeErrors.label" />
                <AdminField v-model="modeForm.description" name="description" multiline :rows="2" :label="$t('admin.settings.modeDescription')" :error="modeErrors.description" />
            </form>
            <template #actions="{ close }">
                <UiButton variant="secondary" @click="close">{{ $t('common.cancel') }}</UiButton>
                <UiButton type="submit" form="admin-mode-form" :loading="savingMode">{{ $t('common.save') }}</UiButton>
            </template>
        </UiDialog>
    </div>
</template>

<script setup lang="ts">
import { Trash2 } from 'lucide-vue-next'
import { CONFIG_VALUE_SCHEMAS } from '#shared/schemas'
import { fieldMessagesFromZod, type FieldMessage, type FieldMessages } from '~/utils/adminForm'
import { isKnownFeatureFlag, orderedFlagKeys, planFlagChange, type FeatureFlags } from '~/utils/adminFlags'
import type { AdminConfigRow } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

/** Keys the redesign no longer uses (the migration removes them on a fresh run). */
const LEGACY_KEYS = ['theme', 'badge_icons'] as const
/** Config keys shown next to the section headings (YVIR5). */
const FEATURES_KEY = 'features'
const MODES_KEY = 'experience_modes'

interface ModeValue { label: string, description: string }

const { t } = useI18n()
const toast = useToast()
const { request } = useAdmin()
useHead({ title: () => t('admin.settings.title') })

const rows = ref<AdminConfigRow[]>([])
const loading = ref(true)
const failed = ref(false)

const flags = ref<FeatureFlags | null>(null)
const modes = ref<Record<string, ModeValue> | null>(null)
const downloadUrl = ref('')
const savedDownloadUrl = ref('')

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function load() {
    loading.value = true
    failed.value = false
    try {
        rows.value = await request<AdminConfigRow[]>('/api/admin/config')
        const value = (key: string) => rows.value.find(row => row.key === key)?.value
        const features = value('features')
        flags.value = isRecord(features) ? Object.fromEntries(Object.entries(features).filter(([, v]) => typeof v === 'boolean')) as FeatureFlags : null
        const experience = value('experience_modes')
        modes.value = isRecord(experience) ? experience as Record<string, ModeValue> : null
        const url = value('spoilerguard_download_url')
        savedDownloadUrl.value = typeof url === 'string' ? url : ''
        downloadUrl.value = savedDownloadUrl.value
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

async function putConfig(key: string, value: unknown) {
    return request<{ data: AdminConfigRow }>(`/api/admin/config/${key}`, { method: 'PUT', body: { value } as Record<string, unknown> })
}

// ---------- feature flags ----------

const flagKeys = computed(() => (flags.value ? orderedFlagKeys(flags.value) : []))
const pendingFlag = ref<{ key: string, flags: FeatureFlags } | null>(null)
const savingFlag = ref<string | null>(null)

function flagLabel(key: string): string {
    return isKnownFeatureFlag(key) ? t(`admin.settings.flags.${key}.label`) : key
}

function flagOffBody(key: string): string {
    return isKnownFeatureFlag(key) ? t(`admin.settings.flags.${key}.offBody`) : t('admin.settings.flagOffBody')
}

async function saveFlags(key: string, next: FeatureFlags) {
    savingFlag.value = key
    try {
        await putConfig('features', next)
        flags.value = next
        toast.show({ tone: 'success', message: t(next[key] ? 'admin.settings.flagOn' : 'admin.settings.flagOff', { label: flagLabel(key) }) })
        pendingFlag.value = null
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        savingFlag.value = null
    }
}

function toggleFlag(key: string, next: boolean) {
    if (!flags.value) return
    const plan = planFlagChange(flags.value, key, next)
    if (plan.kind === 'save') saveFlags(key, plan.flags)
    else if (plan.kind === 'confirm') pendingFlag.value = { key, flags: plan.flags }
}

function confirmFlag() {
    if (pendingFlag.value) saveFlags(pendingFlag.value.key, pendingFlag.value.flags)
}

// ---------- experience modes ----------

const modeKey = ref<string | null>(null)
const modeForm = reactive({ label: '', description: '' })
const modeErrors = ref<FieldMessages>({})
const savingMode = ref(false)

function openMode(key: string) {
    const mode = modes.value?.[key]
    modeForm.label = mode?.label ?? ''
    modeForm.description = mode?.description ?? ''
    modeErrors.value = {}
    modeKey.value = key
}

async function saveMode() {
    if (!modes.value || modeKey.value === null) return
    const errors: FieldMessages = {}
    if (!modeForm.label.trim()) errors.label = { key: 'admin.errors.required' }
    if (!modeForm.description.trim()) errors.description = { key: 'admin.errors.required' }
    modeErrors.value = errors
    if (Object.keys(errors).length) return
    const next = { ...modes.value, [modeKey.value]: { ...modes.value[modeKey.value], label: modeForm.label.trim(), description: modeForm.description.trim() } }
    savingMode.value = true
    try {
        await putConfig('experience_modes', next)
        modes.value = next
        modeKey.value = null
        toast.show({ tone: 'success', message: t('admin.common.saved') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        savingMode.value = false
    }
}

// ---------- SpoilerGuard download link ----------

const downloadError = ref<FieldMessage | null>(null)
const savingUrl = ref(false)

async function saveDownloadUrl() {
    const value = downloadUrl.value.trim()
    const parsed = CONFIG_VALUE_SCHEMAS.spoilerguard_download_url!.safeParse(value)
    if (!parsed.success) {
        downloadError.value = fieldMessagesFromZod(parsed.error)._ ?? { key: 'admin.errors.httpsUrl' }
        return
    }
    downloadError.value = null
    savingUrl.value = true
    try {
        await putConfig('spoilerguard_download_url', value)
        savedDownloadUrl.value = value
        downloadUrl.value = value
        toast.show({ tone: 'success', message: t('admin.common.saved') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        savingUrl.value = false
    }
}

// ---------- legacy keys ----------

const legacyRows = computed(() => rows.value.filter(row => (LEGACY_KEYS as readonly string[]).includes(row.key)))
const legacyToDelete = ref<string | null>(null)
const deletingLegacy = ref(false)

async function removeLegacy() {
    if (!legacyToDelete.value) return
    deletingLegacy.value = true
    try {
        await request(`/api/admin/config/${legacyToDelete.value}`, { method: 'DELETE' })
        rows.value = rows.value.filter(row => row.key !== legacyToDelete.value)
        legacyToDelete.value = null
        toast.show({ tone: 'success', message: t('admin.settings.removed') })
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        deletingLegacy.value = false
    }
}
</script>
