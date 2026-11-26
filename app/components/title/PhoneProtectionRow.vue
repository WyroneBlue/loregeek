<template>
    <!--
        cyArJ "Geblokkeerd op je telefoon" row (Android only; renders nothing
        on web and iOS). Installed: opens the ga4Vw sheet. Not installed or
        too old: leads to the phone-protection page (eTuRM).
    -->
    <template v-if="visible && info && state !== 'loading'">
        <component
            :is="needsSetup ? NuxtLink : 'button'"
            v-bind="needsSetup ? { to: '/settings/phone-protection' } : { type: 'button', 'aria-haspopup': 'dialog' }"
            class="flex min-h-11 items-center gap-3.5 rounded-card bg-surface py-3.5 ps-4 pe-3 text-start transition-colors duration-150 hover:bg-surface-hover desktop:py-4 desktop:ps-4.5 desktop:pe-4"
            data-testid="phone-protection-row"
            :data-blocked="info.blocked ? 'true' : 'false'"
            @click="needsSetup ? undefined : (sheetOpen = true)"
        >
            <component :is="icon" :class="['size-5.5 shrink-0', iconClass]" aria-hidden="true" />
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="text-ui font-semibold text-fg desktop:text-base">{{ heading }}</span>
                <span class="text-meta text-fg-muted desktop:text-sm">{{ sub }}</span>
            </span>
            <ChevronRight class="size-5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
        </component>
        <TitlePhoneProtectionSheet v-if="!needsSetup" v-model:open="sheetOpen" :slug="slug" />
    </template>
</template>

<script setup lang="ts">
import { ChevronRight, Shield, ShieldCheck, ShieldOff } from 'lucide-vue-next'
import { NuxtLink } from '#components'

const props = defineProps<{ slug: string }>()

const { t } = useI18n()
const { formatDate } = useFormat()
const { phone, visible, state, info: infoFor } = usePhoneProtection()

const sheetOpen = ref(false)
watch(() => props.slug, () => {
    sheetOpen.value = false
})

const info = computed(() => {
    void phone.revision
    return infoFor(props.slug)
})

const needsSetup = computed(() => state.value === 'not-installed' || state.value === 'outdated')
const paused = computed(() => state.value === 'service-off' || state.value === 'revoked')

const icon = computed(() => {
    if (!info.value?.blocked) return Shield
    return paused.value ? ShieldOff : ShieldCheck
})
const iconClass = computed(() => {
    if (!info.value?.blocked) return 'text-accent'
    return paused.value ? 'text-danger' : 'text-watched'
})

const heading = computed(() => {
    if (!info.value?.blocked || needsSetup.value) return t('phoneProtection.titleRow.title')
    return paused.value ? t('phoneProtection.titleRow.paused') : t('phoneProtection.titleRow.blocked')
})

const sub = computed(() => {
    const entry = info.value
    if (!entry) return ''
    if (needsSetup.value) return state.value === 'outdated' ? t('phoneProtection.settingsRow.outdated') : t('phoneProtection.titleRow.installSub')
    if (!entry.blocked) return t('phoneProtection.titleRow.sub')
    if (paused.value) return t('phoneProtection.titleRow.pausedSub')
    return phone.prefs.stopOnWatched
        ? t('phoneProtection.titleRow.blockedSub')
        : t('phoneProtection.titleRow.blockedSubUntil', { date: formatDate(entry.expires, { day: 'numeric', month: 'long' }) })
})

onMounted(() => {
    if (visible.value && !phone.status) void phone.refreshStatus()
})
</script>
