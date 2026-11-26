<template>
    <!-- pbjJL: moderation tabs + review cards with Afwijzen / Goedkeuren.
         Rejecting is reversible (Afgewezen tab), so it needs no confirmation. -->
    <div class="flex flex-col gap-6" data-testid="admin-reviews">
        <AdminPageHeader :title="$t('admin.reviews.title')" :subtitle="$t('admin.reviews.subtitle')" />

        <div role="tablist" :aria-label="$t('admin.reviews.tabsLabel')" class="flex gap-1 overflow-x-auto border-b border-border">
            <button
                v-for="tab in tabs"
                :key="tab.key"
                type="button"
                role="tab"
                :aria-selected="activeTab === tab.key"
                :class="[
                    '-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3.5 text-ui transition-colors duration-150',
                    activeTab === tab.key ? 'border-accent font-semibold text-fg' : 'border-transparent text-fg-2 hover:text-fg',
                ]"
                :data-testid="`admin-reviews-tab-${tab.key}`"
                @click="activeTab = tab.key"
            >
                {{ tab.count !== undefined ? $t('admin.reviews.tabWithCount', { label: $t(`admin.reviews.tabs.${tab.key}`), count: tab.count }) : $t(`admin.reviews.tabs.${tab.key}`) }}
            </button>
        </div>

        <AdminLoadState :loading="loading" :error="failed" :empty="visible.length === 0" :empty-text="$t('admin.reviews.empty')" @retry="load">
            <ul class="flex flex-col gap-4">
                <li
                    v-for="review in visible"
                    :key="review.id"
                    class="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 tablet:flex-row tablet:items-start"
                    :data-testid="`admin-review-${review.id}`"
                >
                    <div class="flex min-w-0 flex-1 gap-3.5">
                        <UiAvatar alt="" size="md" />
                        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                            <p class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span class="text-base font-semibold text-fg">{{ reviewer(review) }}</span>
                                <span class="text-meta text-fg-2">{{ $t('admin.reviews.about', { title: review.titles?.title ?? '' }) }}</span>
                            </p>
                            <p class="text-ui whitespace-pre-line text-fg">{{ review.body }}</p>
                            <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                                <span v-if="review.contains_spoilers" class="inline-flex items-center gap-1.5 text-meta text-accent" data-testid="admin-review-spoilers">
                                    <EyeOff class="size-4" aria-hidden="true" />{{ $t('admin.reviews.containsSpoilers') }}
                                </span>
                                <span v-if="review.moderation?.source === 'ai' && review.moderation.reason" :class="['inline-flex items-center gap-1.5 text-meta', review.status === 'flagged' ? 'text-accent' : 'text-fg-2']">
                                    <Flag class="size-4" aria-hidden="true" />{{ $t('admin.reviews.aiFlag', { reason: review.moderation.reason }) }}
                                </span>
                                <span v-else-if="review.moderation?.reason" class="inline-flex items-center gap-1.5 text-meta text-fg-2">
                                    <Flag class="size-4" aria-hidden="true" />{{ $t('admin.reviews.ruleFlag', { reason: review.moderation.reason }) }}
                                </span>
                                <span v-if="review.report_count > 0" class="inline-flex items-center gap-1.5 text-meta text-danger">
                                    <Flag class="size-4" aria-hidden="true" />{{ $t('admin.reviews.reported', { count: review.report_count }, review.report_count) }}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div class="flex shrink-0 gap-3 tablet:ps-0 ps-14">
                        <UiButton
                            v-if="review.status !== 'rejected'"
                            variant="secondary"
                            size="sm"
                            :loading="busyId === review.id && busyStatus === 'rejected'"
                            :disabled="busyId === review.id"
                            :data-testid="`admin-review-reject-${review.id}`"
                            @click="setStatus(review, 'rejected')"
                        >
                            {{ $t('admin.reviews.reject') }}
                        </UiButton>
                        <UiButton
                            v-if="review.status !== 'approved'"
                            size="sm"
                            :loading="busyId === review.id && busyStatus === 'approved'"
                            :disabled="busyId === review.id"
                            :data-testid="`admin-review-approve-${review.id}`"
                            @click="setStatus(review, 'approved')"
                        >
                            {{ $t('admin.reviews.approve') }}
                        </UiButton>
                    </div>
                </li>
            </ul>
        </AdminLoadState>
    </div>
</template>

<script setup lang="ts">
import { EyeOff, Flag } from 'lucide-vue-next'
import type { AdminReviewRow, AdminWriteResponse } from '~/utils/adminTypes'

definePageMeta({ layout: 'admin', middleware: 'admin' })

type TabKey = 'toCheck' | 'reported' | 'approved' | 'rejected'

const { t } = useI18n()
const toast = useToast()
const { request, loadOverview } = useAdmin()
useHead({ title: () => t('admin.reviews.title') })

const reviews = ref<AdminReviewRow[]>([])
const loading = ref(true)
const failed = ref(false)
const activeTab = ref<TabKey>('toCheck')
const busyId = ref<number | null>(null)
const busyStatus = ref<'approved' | 'rejected' | null>(null)

async function load() {
    loading.value = true
    failed.value = false
    try {
        reviews.value = await request<AdminReviewRow[]>('/api/admin/reviews')
    }
    catch {
        failed.value = true
    }
    finally {
        loading.value = false
    }
}
onMounted(load)

const FILTERS: Record<TabKey, (review: AdminReviewRow) => boolean> = {
    toCheck: review => review.status === 'pending' || review.status === 'flagged',
    reported: review => review.report_count > 0 && review.status !== 'rejected',
    approved: review => review.status === 'approved',
    rejected: review => review.status === 'rejected',
}

const tabs = computed(() => (['toCheck', 'reported', 'approved', 'rejected'] as const).map(key => ({
    key,
    count: key === 'toCheck' || key === 'reported' ? reviews.value.filter(FILTERS[key]).length : undefined,
})))

const visible = computed(() => reviews.value.filter(FILTERS[activeTab.value]))

function reviewer(review: AdminReviewRow): string {
    return review.profiles?.display_name ?? review.profiles?.username ?? t('common.anonymous')
}

async function setStatus(review: AdminReviewRow, status: 'approved' | 'rejected') {
    busyId.value = review.id
    busyStatus.value = status
    try {
        const result = await request<AdminWriteResponse<AdminReviewRow>>(`/api/admin/reviews/${review.id}`, { method: 'PUT', body: { status } })
        review.status = result.data.status
        toast.show({ tone: 'success', message: t(status === 'approved' ? 'admin.reviews.approved' : 'admin.reviews.rejected') })
        loadOverview()
    }
    catch {
        toast.show({ tone: 'danger', message: t('admin.common.saveError') })
    }
    finally {
        busyId.value = null
        busyStatus.value = null
    }
}
</script>
