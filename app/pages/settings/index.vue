<template>
    <!-- zJDEI (mobile) / FXCI5 (desktop). No primary button on this screen:
         every row is one setting; destructive rows (sign out, delete) sit at
         the bottom of Account, delete behind its own confirmation page. -->
    <div class="mx-auto flex w-full max-w-[45rem] flex-col gap-8 pt-4 pb-10 desktop:gap-10 desktop:pt-12" data-testid="settings-page">
        <header class="flex items-center gap-2">
            <UiIconButton class="-ms-3 desktop:hidden" to="/profile" :label="$t('settings.back')" :icon="ArrowLeft" mirror data-testid="settings-back" />
            <h1 class="type-display text-title leading-none text-fg desktop:text-[3.5rem]">{{ $t('settings.title') }}</h1>
        </header>

        <SettingsSection :title="$t('settings.sections.spoilers')">
            <SettingsToggleRow
                :title="$t('settings.hideSummaries')"
                :meta="$t('settings.hideSummariesMeta')"
                :model-value="settings.spoilerFilter"
                testid="toggle-spoiler-filter"
                @update:model-value="settings.setSpoilerFilter($event)"
            />
            <SettingsToggleRow
                :title="$t('settings.creditScenes')"
                :meta="$t('settings.creditScenesMeta')"
                :model-value="settings.creditScenes"
                testid="toggle-credit-scenes"
                @update:model-value="settings.setCreditScenes($event)"
            />
            <!-- "Spoilers buiten Loregeek": a link to the SpoilerGuard website, on every platform. -->
            <SettingsRow
                :title="$t('spoilerGuard.title')"
                :meta="$t('spoilerGuard.rowMeta')"
                button
                aria-haspopup="dialog"
                data-testid="settings-spoilerguard"
                @click="spoilerGuardOpen = true"
            >
                <template #trailing>
                    <ChevronRight class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
                </template>
            </SettingsRow>
        </SettingsSection>

        <SettingsSection v-if="signedIn" :title="$t('settings.sections.notifications')">
            <SettingsRow :title="$t('settings.notifications')" :meta="$t('settings.notificationsMeta')" to="/settings/notifications" data-testid="settings-notifications" />
        </SettingsSection>

        <SettingsSection :title="$t('settings.sections.display')">
            <div class="flex min-h-16 items-center gap-3 px-5 py-2">
                <span :id="languageLabelId" class="min-w-0 flex-1 text-[1.0625rem] text-fg desktop:text-base">{{ $t('settings.language') }}</span>
                <button
                    type="button"
                    :aria-label="$t('settings.languageChange', { language: currentLanguage })"
                    aria-haspopup="dialog"
                    class="-me-2 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-[1.0625rem] text-fg-2 desktop:text-base hover:text-fg desktop:me-0 desktop:border desktop:border-border-strong desktop:px-4 desktop:text-fg"
                    data-testid="language-open"
                    @click="languageOpen = true"
                >
                    <span :lang="settings.locale" dir="auto">{{ currentLanguage }}</span>
                    <ChevronRight class="size-4.5 text-fg-muted desktop:hidden rtl:-scale-x-100" aria-hidden="true" />
                    <ChevronDown class="hidden size-4.5 text-fg-2 desktop:block" aria-hidden="true" />
                </button>
            </div>
            <SettingsToggleRow
                :title="$t('settings.reducedMotion')"
                :meta="$t('settings.reducedMotionMeta')"
                :model-value="reducedMotion"
                testid="toggle-reduced-motion"
                @update:model-value="settings.setReducedMotion($event)"
            />
            <SettingsToggleRow
                :title="$t('settings.hiddenExtras')"
                :meta="$t('settings.hiddenExtrasMeta')"
                :model-value="settings.hiddenExtras"
                testid="toggle-hidden-extras"
                @update:model-value="settings.setHiddenExtras($event)"
            />
        </SettingsSection>

        <SettingsSection :title="$t('settings.sections.about')">
            <!-- Hunt slot in the free end of the heading row (out of the flow). -->
            <template #aside>
                <EasterEggsCollectibleSlot area="settings" spot="about_end" class="absolute end-0 -top-3" />
            </template>
            <SettingsRow :title="$t('settings.version')" :value="APP_VERSION" />
            <div class="flex items-start gap-4 px-5 py-4 desktop:items-center">
                <a
                    :href="TMDB_URL"
                    target="_blank"
                    rel="noopener noreferrer"
                    :aria-label="$t('settings.tmdbLink')"
                    class="inline-flex min-h-11 shrink-0 items-center rounded-control-inner border border-border-strong px-3 text-sm font-bold text-fg-2 hover:text-fg"
                    data-testid="tmdb-link"
                >{{ $t('settings.tmdbLogo') }}</a>
                <p class="text-sm text-fg-2 desktop:text-ui" data-testid="tmdb-notice">{{ $t('settings.tmdbNotice') }}</p>
            </div>
            <!-- CC BY 4.0 attribution for The Watcher's 3D model (public/models/watcher/CREDITS.txt). -->
            <i18n-t keypath="settings.modelCredit" tag="p" scope="global" class="px-5 py-4 text-sm text-fg-2 desktop:text-ui" data-testid="model-credit">
                <template #model>
                    <a
                        :href="WATCHER_MODEL_CREDIT.model.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: WATCHER_MODEL_CREDIT.model.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ WATCHER_MODEL_CREDIT.model.label }}</a>
                </template>
                <template #author>
                    <a
                        :href="WATCHER_MODEL_CREDIT.author.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: WATCHER_MODEL_CREDIT.author.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ WATCHER_MODEL_CREDIT.author.label }}</a>
                </template>
                <template #license>
                    <a
                        :href="WATCHER_MODEL_CREDIT.license.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: WATCHER_MODEL_CREDIT.license.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ WATCHER_MODEL_CREDIT.license.label }}</a>
                </template>
            </i18n-t>
            <!-- CC BY 4.0 attribution for the Infinity Stones' 3D model (public/models/stones/CREDITS.txt). -->
            <i18n-t keypath="settings.stonesCredit" tag="p" scope="global" class="px-5 py-4 text-sm text-fg-2 desktop:text-ui" data-testid="stones-credit">
                <template #model>
                    <a
                        :href="STONES_MODEL_CREDIT.model.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: STONES_MODEL_CREDIT.model.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ STONES_MODEL_CREDIT.model.label }}</a>
                </template>
                <template #author>
                    <a
                        :href="STONES_MODEL_CREDIT.author.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: STONES_MODEL_CREDIT.author.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ STONES_MODEL_CREDIT.author.label }}</a>
                </template>
                <template #license>
                    <a
                        :href="STONES_MODEL_CREDIT.license.href"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-label="$t('settings.externalLink', { label: STONES_MODEL_CREDIT.license.label })"
                        class="font-semibold text-fg underline underline-offset-2 hover:text-accent"
                    >{{ STONES_MODEL_CREDIT.license.label }}</a>
                </template>
            </i18n-t>
            <SettingsRow :title="$t('settings.terms')" to="/terms" />
            <SettingsRow :title="$t('settings.privacyPolicy')" to="/privacy" />
        </SettingsSection>

        <template v-if="signedIn">
            <SettingsSection :title="$t('settings.sections.privacy')">
                <SettingsToggleRow
                    :title="$t('settings.rankingPublic')"
                    :meta="$t('settings.rankingPublicMeta')"
                    :model-value="profile.profile?.showInGlobalRanking ?? false"
                    :disabled="!profile.profile"
                    testid="toggle-ranking-public"
                    @update:model-value="savePrivacy({ showInGlobalRanking: $event })"
                />
                <SettingsToggleRow
                    :title="$t('settings.shareProgress')"
                    :meta="$t('settings.shareProgressMeta')"
                    :model-value="profile.profile?.shareProgressWithFriends ?? true"
                    :disabled="!profile.profile"
                    testid="toggle-share-progress"
                    @update:model-value="savePrivacy({ shareProgressWithFriends: $event })"
                />
            </SettingsSection>

            <SettingsSection :title="$t('settings.sections.account')">
                <SettingsRow :title="$t('settings.email')" :value="email" />
                <SettingsRow :title="$t('settings.download')" :meta="$t('settings.downloadMeta')" to="/settings/data" data-testid="settings-download" />
                <SettingsRow :title="$t('settings.signOut')" tone="danger" button data-testid="settings-sign-out" @click="signOut" />
                <SettingsRow
                    :title="$t('settings.deleteAccount')"
                    :meta="$t('settings.deleteAccountMeta')"
                    tone="danger"
                    to="/settings/delete-account"
                    data-testid="settings-delete-account"
                />
            </SettingsSection>
        </template>

        <SettingsSection v-else :title="$t('settings.sections.account')">
            <SettingsRow :title="$t('settings.signIn')" :meta="$t('settings.signInMeta')" :to="{ path: '/login', query: { redirect: '/settings' } }" data-testid="settings-sign-in" />
        </SettingsSection>

        <SettingsLanguageSheet v-model:open="languageOpen" />
        <SettingsSpoilerGuardSheet v-model:open="spoilerGuardOpen" />

        <!-- Sign-out with changes that could not be sent: say so before they are dropped. -->
        <UiDialog v-model:open="signOutOpen" :title="$t('settings.signOutConfirm.title')" data-testid="sign-out-dialog">
            <p class="text-ui text-fg-2" data-testid="sign-out-unsaved">{{ $t('settings.signOutConfirm.unsaved', { n: unsavedCount }, unsavedCount) }}</p>
            <p class="text-ui text-fg-2">{{ $t('settings.signOutConfirm.body') }}</p>
            <template #actions="{ close }">
                <UiButton variant="secondary" @click="close">{{ $t('settings.signOutConfirm.cancel') }}</UiButton>
                <UiButton variant="danger" :loading="signingOut" data-testid="sign-out-confirm" @click="confirmSignOut">{{ $t('settings.signOutConfirm.confirm') }}</UiButton>
            </template>
        </UiDialog>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-vue-next'
import type { PrivacySettings } from '~/stores/profile'
import { APP_VERSION, STONES_MODEL_CREDIT, TMDB_URL, WATCHER_MODEL_CREDIT } from '~/utils/appInfo'

const { t } = useI18n()
const settings = useSettingsStore()
const profile = useProfileStore()
const progress = useProgressStore()
const watchPlan = useWatchPlanStore()
const { user, signOut: authSignOut } = useAuth()
const toast = useToast()
const { reduced: reducedMotion } = useReducedMotion()

useHead({ title: () => t('settings.pageTitle') })

const spoilerGuardOpen = ref(false)
const languageOpen = ref(false)
const languageLabelId = `language-label-${useId()}`

const signedIn = computed(() => !!user.value)
const email = computed(() => user.value?.email ?? '')
const currentLanguage = computed(() => t(`language.native.${settings.locale}`))

async function savePrivacy(patch: Partial<PrivacySettings>) {
    try {
        await profile.savePrivacy(patch)
    }
    catch {
        toast.show({ message: t('settings.privacySaveFailed'), tone: 'danger' })
    }
}

const signOutOpen = ref(false)
const signingOut = ref(false)
const unsavedCount = ref(0)

function pendingChanges(): number {
    return progress.pendingCount + (watchPlan.pending ? 1 : 0)
}

async function finishSignOut() {
    signingOut.value = true
    try {
        await authSignOut()
        toast.show({ message: t('settings.signedOut') })
    }
    finally {
        signingOut.value = false
        signOutOpen.value = false
    }
}

/**
 * Unsent changes are never dropped silently: try one flush first; when some
 * are still pending (offline), ask before signing out.
 */
async function signOut() {
    if (pendingChanges() > 0) {
        await Promise.all([progress.flushPending(), watchPlan.flush()])
    }
    unsavedCount.value = pendingChanges()
    if (unsavedCount.value > 0) {
        signOutOpen.value = true
        return
    }
    await finishSignOut()
}

async function confirmSignOut() {
    await finishSignOut()
}
</script>
