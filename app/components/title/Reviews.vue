<template>
    <!-- "Cijfer en reviews" block of the title page (Jka4F, i4WEV): the own
         rating card, then the reviews with one secondary "Schrijf een review".
         Spoiler reviews collapse per shared/catalog/spoilers (shouldCollapseReview). -->
    <section class="flex flex-col gap-5" :aria-labelledby="headingId" data-testid="title-reviews">
        <TitleRating
            v-if="isWatched"
            :title="title"
            :rating="myRating"
            :stats="stats"
            :signed-in="signedIn"
            :saving="ratingSaving"
            :sign-in-link="signInLink"
            @rate="rate"
        />

        <p v-else class="text-meta text-fg-muted" data-testid="reviews-watch-first">{{ $t('reviews.watchFirst') }}</p>

        <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between gap-3">
                <h2 :id="headingId" class="type-display text-[1.375rem] leading-none text-fg" data-testid="reviews-heading">
                    {{ total > 0 ? $t('reviews.heading', { count: formatNumber(total) }) : $t('reviews.headingEmpty') }}
                </h2>
                <UiButton
                    v-if="isWatched"
                    variant="secondary"
                    size="sm"
                    :to="signedIn ? undefined : signInLink"
                    data-testid="reviews-write"
                    @click="signedIn && openSheet()"
                >
                    {{ myReview ? $t('reviews.edit') : $t('reviews.write') }}
                </UiButton>
            </div>

            <div v-if="loading" class="flex flex-col gap-3 py-3.5" :aria-label="$t('reviews.headingEmpty')" aria-busy="true">
                <UiSkeleton class="h-16 w-full" />
                <UiSkeleton class="h-16 w-full" />
            </div>
            <UiEmptyState
                v-else-if="loadError"
                :icon="CloudOff"
                :title="$t('reviews.loadError')"
                heading-tag="h3"
                size="sm"
                data-testid="reviews-error"
            />
            <template v-else>
                <!-- Stays mounted when empty so the first review grows in too. -->
                <TransitionGroup tag="ul" :css="false" v-bind="listMotion" class="empty:hidden" data-testid="reviews-list">
                    <TitleReviewCard
                        v-for="item in visibleItems"
                        :key="item.review.id"
                        :review="item.review"
                        :own="item.own"
                        :status="item.status"
                        :collapsed="isCollapsed(item.review)"
                        :reportable="signedIn && !item.own && !reported.has(item.review.id)"
                        @reveal="revealed.add(item.review.id)"
                        @report="reportTarget = item.review.id"
                    />
                </TransitionGroup>
                <Transition name="lg-fade">
                    <UiEmptyState
                        v-if="items.length === 0"
                        :icon="MessagesSquare"
                        :title="$t('reviews.empty')"
                        heading-tag="h3"
                        size="sm"
                        data-testid="reviews-empty"
                    />
                </Transition>
                <button
                    v-if="!showAll && items.length > PREVIEW_COUNT"
                    type="button"
                    class="inline-flex min-h-11 items-center self-start rounded-control-inner text-sm font-semibold text-accent hover:text-accent-hover"
                    data-testid="reviews-show-all"
                    @click="showAll = true"
                >
                    {{ $t('reviews.showAll', { count: formatNumber(total) }) }}
                </button>
            </template>
        </div>

        <TitleReviewSheet
            v-if="signedIn"
            v-model:open="sheetOpen"
            :title="title"
            :initial="draft"
            :existing="Boolean(myReview)"
            :submitting="submitting"
            :message="sheetMessage"
            :message-tone="sheetTone"
            @submit="submit"
            @delete="remove"
        />

        <UiDialog
            :open="reportTarget !== null"
            :title="$t('reviews.reportTitle')"
            :description="$t('reviews.reportBody')"
            data-testid="review-report-dialog"
            @update:open="reportTarget = $event ? reportTarget : null"
        >
            <template #actions="{ close }">
                <UiButton variant="ghost" @click="close">{{ $t('reviews.cancel') }}</UiButton>
                <UiButton data-testid="review-report-confirm" @click="report">{{ $t('reviews.reportConfirm') }}</UiButton>
            </template>
        </UiDialog>
    </section>
</template>

<script setup lang="ts">
import { CircleCheck, CloudOff, MessagesSquare } from 'lucide-vue-next'
import { reviewOrderSlugs, shouldCollapseReview } from '#shared/catalog'
import type { AnyTitle } from '#shared/schemas'
import type { PublicReview, RatingStats } from '#shared/reviews'
import type { MyReview } from '~/composables/useReviews'
import type { ReviewCardItem, ReviewDraft } from '~/types/reviews'
import { multiverseTitles } from '~/data/catalog'

const props = defineProps<{
    slug: string
    title: string
}>()

/** Reviews shown before "Toon alle N reviews". */
const PREVIEW_COUNT = 3

const { t, locale } = useI18n()
const route = useRoute()
const user = useSupabaseUser()
const catalog = useCatalogStore()
const settings = useSettingsStore()
const progress = useProgressStore()
const toast = useToast()
const rewards = useRewardsSyncRequest()
const { formatNumber } = useFormat()
const { getReviews, getMyReview, submitReview, reportReview, deleteMyReview } = useReviews()
const { getMyRating, setRating } = useRatings()
const { hooks: listMotion } = useListMotion()

const headingId = `reviews-${useId()}`
const signedIn = computed(() => Boolean(user.value))
const signInLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

const loading = ref(true)
const loadError = ref(false)
const titleId = ref<number | null>(null)
const reviews = ref<PublicReview[]>([])
const total = ref(0)
const stats = ref<RatingStats | null>(null)
const myReview = ref<MyReview | null>(null)
const myRating = ref<number | null>(null)
const ratingSaving = ref(false)
const showAll = ref(false)
const revealed = reactive(new Set<number>())
const reported = reactive(new Set<number>())
const reportTarget = ref<number | null>(null)

const sheetOpen = ref(false)
const submitting = ref(false)
const sheetMessage = ref<string | null>(null)
const sheetTone = ref<'error' | 'info'>('info')

interface ListItem {
    review: ReviewCardItem
    own: boolean
    status: 'pending' | 'rejected' | null
}

/** Own review first (also while pending or rejected, visible only to its author), then the rest. */
const items = computed<ListItem[]>(() => {
    const mine = myReview.value
    const list: ListItem[] = reviews.value
        .filter(review => review.id !== mine?.id)
        .map(review => ({ review, own: false, status: null }))
    if (mine) {
        const fromServer = reviews.value.find(review => review.id === mine.id)
        const status = mine.status === 'approved' ? null : mine.status === 'rejected' ? 'rejected' : 'pending'
        list.unshift({
            own: true,
            status,
            review: fromServer ?? {
                id: mine.id,
                body: mine.body,
                created_at: mine.created_at,
                rating: myRating.value,
                contains_spoilers: mine.contains_spoilers,
                reviewer: { display_name: null, username: null, avatar_url: null },
            },
        })
    }
    return list
})
const visibleItems = computed(() => (showAll.value ? items.value : items.value.slice(0, PREVIEW_COUNT)))

/**
 * Released titles in viewing order (the collapse rule's "later" titles): the
 * active mode, or the whole catalogue plus multiverse for a title outside it.
 */
const orderedSlugs = computed(() => reviewOrderSlugs<AnyTitle>(props.slug, catalog.forMode(settings.mode), [...catalog.titles, ...multiverseTitles]))
const watched = computed(() => {
    const set = new Set<string>()
    for (const [slug, status] of progress.statusMap) if (status === 'watched') set.add(slug)
    return set
})

const isWatched = computed(() => watched.value.has(props.slug))

/** The own review never collapses; the viewer's spoiler filter does not matter (reviewer decision). */
function isCollapsed(review: { id: number, contains_spoilers: boolean }): boolean {
    if (revealed.has(review.id) || review.id === myReview.value?.id) return false
    return shouldCollapseReview(
        { title_slug: props.slug, contains_spoilers: review.contains_spoilers },
        { watched: watched.value, orderedSlugs: orderedSlugs.value },
    )
}

const draft = computed<ReviewDraft>(() => ({
    body: myReview.value?.body ?? '',
    rating: myRating.value,
    containsSpoilers: myReview.value?.contains_spoilers ?? false,
}))

async function loadList() {
    const list = await getReviews(props.slug)
    titleId.value = list.title_id
    reviews.value = list.reviews
    total.value = list.total
    stats.value = list.stats
}

async function loadOwn() {
    if (!user.value || titleId.value === null) {
        myReview.value = null
        myRating.value = null
        return
    }
    const [review, rating] = await Promise.all([
        getMyReview(titleId.value).catch(() => null),
        getMyRating(titleId.value).catch(() => null),
    ])
    myReview.value = review
    myRating.value = rating
}

async function load() {
    loading.value = true
    loadError.value = false
    showAll.value = false
    revealed.clear()
    try {
        await loadList()
        await loadOwn()
    }
    catch {
        loadError.value = true
    }
    finally {
        loading.value = false
    }
}

onMounted(load)
watch(() => props.slug, load)
watch(() => user.value?.id ?? null, () => void loadOwn())

async function saveRating(value: number): Promise<boolean> {
    if (titleId.value === null || value === myRating.value) return true
    const wasFirst = myRating.value === null
    const previous = myRating.value
    myRating.value = value
    try {
        await setRating(titleId.value, value)
        // The first rating's XP comes from a trigger: refetch XP (level-up toast).
        if (wasFirst) rewards.value++
        return true
    }
    catch {
        myRating.value = previous
        return false
    }
}

async function rate(value: number) {
    ratingSaving.value = true
    const ok = await saveRating(value)
    ratingSaving.value = false
    if (!ok) {
        toast.show({ message: t('ratings.saveError'), tone: 'danger' })
        return
    }
    try {
        await loadList()
    }
    catch { /* stats refresh failed; the own rating is saved */ }
}

function openSheet() {
    sheetMessage.value = null
    sheetOpen.value = true
}

async function submit(input: ReviewDraft) {
    submitting.value = true
    sheetMessage.value = null
    try {
        if (input.rating !== null) await saveRating(input.rating)
        const { review, status } = await submitReview({ slug: props.slug, body: input.body, locale: locale.value, containsSpoilers: input.containsSpoilers })
        myReview.value = review
        if (status === 'rejected') {
            sheetTone.value = 'error'
            sheetMessage.value = t('reviews.sheet.rejected')
            return
        }
        sheetOpen.value = false
        if (status === 'approved') rewards.value++
        toast.show({
            message: status === 'approved' ? t('reviews.sheet.posted') : t('reviews.sheet.held'),
            tone: status === 'approved' ? 'success' : 'neutral',
            icon: status === 'approved' ? CircleCheck : undefined,
        })
        await loadList().catch(() => undefined)
    }
    catch (error) {
        const status = (error as { statusCode?: number, status?: number })?.statusCode ?? (error as { status?: number })?.status
        sheetTone.value = 'error'
        sheetMessage.value = status === 429 ? t('reviews.sheet.rateLimited') : t('reviews.sheet.error')
    }
    finally {
        submitting.value = false
    }
}

async function remove() {
    const mine = myReview.value
    if (!mine) return
    submitting.value = true
    try {
        await deleteMyReview(mine.id)
        myReview.value = null
        sheetOpen.value = false
        toast.show({ message: t('reviews.sheet.deleted'), tone: 'neutral' })
        await loadList().catch(() => undefined)
    }
    catch {
        sheetTone.value = 'error'
        sheetMessage.value = t('reviews.sheet.error')
    }
    finally {
        submitting.value = false
    }
}

async function report() {
    const id = reportTarget.value
    reportTarget.value = null
    if (id === null) return
    reported.add(id)
    try {
        await reportReview(id)
        toast.show({ message: t('reviews.reported'), tone: 'neutral' })
    }
    catch {
        reported.delete(id)
    }
}
</script>
