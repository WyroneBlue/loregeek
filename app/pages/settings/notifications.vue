<template>
    <!-- IQRAc: notification settings. Every switch saves right away
         (notification_preferences); no primary button on this screen. -->
    <div class="mx-auto flex w-full max-w-[45rem] flex-col gap-8 pt-4 pb-10 desktop:gap-10 desktop:pt-12" data-testid="notification-settings">
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3" to="/settings" :label="$t('notificationSettings.back')" :icon="ArrowLeft" mirror />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('notificationSettings.title') }}</h1>
        </header>

        <div v-if="status === 'loading'" class="flex flex-col gap-4" role="status" :aria-label="$t('notificationSettings.loading')">
            <UiSkeleton v-for="n in 3" :key="n" class="h-24 w-full" />
        </div>

        <UiEmptyState
            v-else-if="status === 'error'"
            :icon="CloudOff"
            :title="$t('notificationSettings.errorTitle')"
            :body="$t('notificationSettings.errorBody')"
        >
            <template #action>
                <UiButton variant="secondary" @click="load">{{ $t('notificationSettings.retry') }}</UiButton>
            </template>
        </UiEmptyState>

        <template v-else>
            <SettingsSection :title="$t('notificationSettings.sections.push')">
                <SettingsToggleRow
                    :title="$t('notificationSettings.push')"
                    :meta="$t('notificationSettings.pushMeta')"
                    :model-value="prefs.push_enabled"
                    testid="toggle-push_enabled"
                    @update:model-value="update({ push_enabled: $event })"
                />
                <template #note>{{ $t('notificationSettings.pushNote') }}</template>
            </SettingsSection>

            <SettingsSection :title="$t('notificationSettings.sections.topics')">
                <SettingsToggleRow
                    v-for="type in PREFERENCE_TYPES"
                    :key="type"
                    :title="$t(`notificationSettings.types.${type}.title`)"
                    :meta="META_TYPES.includes(type) ? $t(`notificationSettings.types.${type}.meta`) : undefined"
                    :model-value="prefs[type]"
                    :testid="`toggle-${type}`"
                    @update:model-value="update({ [type]: $event })"
                />
            </SettingsSection>

            <SettingsSection :title="$t('notificationSettings.sections.quiet')">
                <SettingsRow
                    :title="$t('notificationSettings.quiet')"
                    :meta="$t('notificationSettings.quietMeta')"
                    button
                    data-testid="quiet-hours-row"
                    @click="openQuiet"
                >
                    <template #trailing>
                        <span class="text-ui text-fg-2 tabular-nums" dir="ltr">{{ quietLabel }}</span>
                        <ChevronRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                    </template>
                </SettingsRow>
            </SettingsSection>
        </template>

        <UiResponsiveSheet
            v-model:open="quietOpen"
            :title="$t('notificationSettings.quiet')"
            :description="$t('notificationSettings.quietMeta')"
            dialog-size="md"
            data-testid="quiet-hours-sheet"
        >
            <div class="flex gap-4">
                <label class="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span class="text-sm font-medium text-fg-2">{{ $t('notificationSettings.quietFrom') }}</span>
                    <input v-model="quietStart" type="time" class="h-12 w-full rounded-control border border-border-strong bg-surface-2 px-3.5 text-ui text-fg" data-testid="quiet-start">
                </label>
                <label class="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span class="text-sm font-medium text-fg-2">{{ $t('notificationSettings.quietUntil') }}</span>
                    <input v-model="quietEnd" type="time" class="h-12 w-full rounded-control border border-border-strong bg-surface-2 px-3.5 text-ui text-fg" data-testid="quiet-end">
                </label>
            </div>
            <template #actions="{ close }">
                <div class="flex w-full flex-col-reverse gap-2 desktop:w-auto desktop:flex-row">
                    <UiButton v-if="prefs.quiet_hours_start" variant="ghost" @click="saveQuiet(null, null, close)">{{ $t('notificationSettings.quietOff') }}</UiButton>
                    <UiButton :disabled="!quietStart || !quietEnd" data-testid="quiet-save" @click="saveQuiet(quietStart, quietEnd, close)">{{ $t('notificationSettings.quietSave') }}</UiButton>
                </div>
            </template>
        </UiResponsiveSheet>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronRight, CloudOff } from 'lucide-vue-next'
import { PREFERENCE_TYPES, type NotificationPreferences, type PreferenceType } from '~/composables/useNotificationPreferences'
import { requestReminderRefresh } from '~/plugins/native/bridges'

definePageMeta({ middleware: 'auth' })

/** Types with a second line in IQRAc. */
const META_TYPES: readonly PreferenceType[] = ['new_release', 'ticket_available', 'plan_reminder']

const { t } = useI18n()
const toast = useToast()
const { prefs, status, load, save } = useNotificationPreferences()

useHead({ title: () => t('notificationSettings.pageTitle') })
onMounted(load)

async function update(patch: Partial<NotificationPreferences>) {
    try {
        await save(patch)
        // Android: plan reminders follow plan_reminder and the quiet hours (no-op on web).
        requestReminderRefresh()
    }
    catch {
        toast.show({ message: t('notificationSettings.saveFailed'), tone: 'danger' })
    }
}

const quietLabel = computed(() => (prefs.value.quiet_hours_start && prefs.value.quiet_hours_end
    ? t('notificationSettings.quietRange', { from: prefs.value.quiet_hours_start, until: prefs.value.quiet_hours_end })
    : t('notificationSettings.quietNone')))

const quietOpen = ref(false)
const quietStart = ref('22:00')
const quietEnd = ref('08:00')

function openQuiet() {
    quietStart.value = prefs.value.quiet_hours_start ?? '22:00'
    quietEnd.value = prefs.value.quiet_hours_end ?? '08:00'
    quietOpen.value = true
}

async function saveQuiet(start: string | null, end: string | null, close: () => void) {
    await update({ quiet_hours_start: start, quiet_hours_end: end })
    close()
}
</script>
