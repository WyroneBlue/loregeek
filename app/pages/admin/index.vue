<template>
    <!-- v3Uh2X: what needs attention + the latest audited changes. No
         primary button: each attention row links to its section. -->
    <div class="flex flex-col gap-6" data-testid="admin-overview">
        <AdminPageHeader :title="$t('admin.overview.title')" :subtitle="$t('admin.overview.subtitle')" />

        <AdminLoadState :loading="loading && !overview" :error="failed && !overview" @retry="refresh">
            <template v-if="overview">
                <ul class="overflow-hidden rounded-card border border-border bg-surface" data-testid="admin-attention">
                    <li
                        v-for="row in attentionRows"
                        :key="row.key"
                        class="flex flex-col gap-3 border-b border-border px-5 py-4 last:border-b-0 tablet:flex-row tablet:items-center tablet:gap-4"
                    >
                        <component :is="row.icon" :class="['size-5.5 shrink-0', row.urgent ? 'text-accent' : 'text-fg-2']" aria-hidden="true" />
                        <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <p class="text-base font-semibold text-fg">{{ row.title }}</p>
                            <p class="text-meta text-fg-2">{{ row.meta }}</p>
                        </div>
                        <UiButton v-if="row.to" variant="secondary" size="sm" :to="row.to">{{ row.action }}</UiButton>
                    </li>
                </ul>

                <section class="flex flex-col gap-3" aria-labelledby="admin-recent-heading">
                    <h2 id="admin-recent-heading" class="text-ui font-semibold text-fg">{{ $t('admin.overview.recentTitle') }}</h2>
                    <p v-if="overview.recentChanges.length === 0" class="text-ui text-fg-2">{{ $t('admin.overview.recentEmpty') }}</p>
                    <ul v-else class="flex flex-col gap-3" data-testid="admin-recent">
                        <li v-for="change in overview.recentChanges" :key="change.id" class="flex gap-2 text-ui text-fg-2">
                            <span aria-hidden="true">·</span>
                            <span class="min-w-0">
                                <span class="text-fg">{{ change.summary ?? $t(`admin.overview.action.${change.action}`, { entity: change.entity }) }}</span>
                                —
                                <time :datetime="change.createdAt">{{ formatRelativeDays(change.createdAt) }}</time>
                                · {{ change.admin ?? $t('admin.overview.unknownAdmin') }}
                            </span>
                        </li>
                    </ul>
                </section>
            </template>
        </AdminLoadState>
    </div>
</template>

<script setup lang="ts">
import { History, ImageOff, MapPin, MessageSquareWarning } from 'lucide-vue-next'
import type { Component } from 'vue'

definePageMeta({ layout: 'admin', middleware: 'admin' })

const { t } = useI18n()
const { formatRelativeDays } = useFormat()
const { overview, loadOverview } = useAdmin()
useHead({ title: () => t('admin.overview.title') })

const loading = ref(false)
const failed = ref(false)

async function refresh() {
    loading.value = true
    failed.value = false
    const result = await loadOverview()
    failed.value = result === null
    loading.value = false
}
onMounted(refresh)

interface AttentionRow {
    key: string
    icon: Component
    title: string
    meta: string
    to?: string
    action?: string
    urgent?: boolean
}

const attentionRows = computed<AttentionRow[]>(() => {
    const data = overview.value
    if (!data) return []
    const { counts, attention } = data
    return [
        {
            key: 'reviews',
            icon: MessageSquareWarning,
            urgent: counts.reviewsToCheck > 0,
            title: t('admin.overview.reviewsTitle', { count: counts.reviewsToCheck }, counts.reviewsToCheck),
            meta: t('admin.overview.reviewsMeta', { ai: attention.reviewsFlaggedByAi, reported: attention.reviewsReported }),
            to: '/admin/reviews',
            action: t('admin.overview.reviewsAction'),
        },
        {
            key: 'posters',
            icon: ImageOff,
            title: t('admin.overview.postersTitle', { count: attention.titlesWithoutPoster }, attention.titlesWithoutPoster),
            meta: t('admin.overview.postersMeta', { mcu: attention.mcuTitlesWithoutPoster, other: attention.multiverseTitlesWithoutPoster }),
            to: '/admin/titles?poster=missing',
            action: t('admin.overview.titlesAction'),
        },
        {
            key: 'recaps',
            icon: History,
            title: t('admin.overview.recapsTitle', { count: attention.mcuTitlesWithoutRecap }, attention.mcuTitlesWithoutRecap),
            meta: t('admin.overview.recapsMeta', { done: attention.mcuTitlesWithRecap, total: counts.mcuTitles }),
            to: '/admin/recaps',
            action: t('admin.overview.recapsAction'),
        },
        {
            key: 'locations',
            icon: MapPin,
            title: t('admin.overview.locationsTitle', { count: attention.locationsWithoutSafeText }, attention.locationsWithoutSafeText),
            meta: t('admin.overview.locationsMeta'),
        },
    ]
})
</script>
