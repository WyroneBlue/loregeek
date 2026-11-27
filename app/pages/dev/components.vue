<template>
    <div class="flex flex-col gap-10 py-8" data-testid="component-gallery">
        <header class="flex flex-col gap-2">
            <h1 class="type-display text-title">{{ t('dev.title') }}</h1>
            <p class="text-ui text-fg-2">{{ t('dev.intro') }}</p>
        </header>

        <!-- Status check -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-status">
            <h2 id="sec-status" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.statusCheck') }}</h2>
            <div class="flex flex-wrap gap-6">
                <UiStatusCheck
                    v-for="status in TITLE_STATUSES"
                    :key="status"
                    :status="status"
                    :title="t('dev.sample.title')"
                />
            </div>
        </section>

        <!-- Buttons: every variant in every state -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-buttons">
            <h2 id="sec-buttons" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.buttons') }}</h2>
            <div class="flex flex-wrap gap-4">
                <UiButton>{{ t('dev.sample.startWatching') }}</UiButton>
                <UiButton variant="secondary">{{ t('dev.sample.details') }}</UiButton>
                <UiButton variant="ghost">{{ t('dev.sample.skip') }}</UiButton>
                <UiButton variant="secondary" :icon="Play" size="sm">{{ t('dev.sample.startWatching') }}</UiButton>
            </div>
            <!-- min-w-0 + max-w-full keep the wide state table inside the column at 390 px; it scrolls instead. -->
            <div class="min-w-0 max-w-full overflow-x-auto" data-testid="button-state-table">
                <table class="border-separate border-spacing-x-3 border-spacing-y-2 text-start">
                    <thead>
                        <tr>
                            <td />
                            <th v-for="state in BUTTON_STATES" :key="state" scope="col" class="text-start text-meta font-normal text-fg-muted">
                                {{ t(`dev.states.${state}`) }}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="variant in BUTTON_VARIANTS" :key="variant">
                            <th scope="row" class="pe-2 text-start text-sm font-normal text-fg-2">{{ variant }}</th>
                            <td v-for="state in BUTTON_STATES" :key="state">
                                <UiButton
                                    :variant="variant"
                                    size="sm"
                                    :force-state="state === 'hover' || state === 'pressed' ? state : undefined"
                                    :disabled="state === 'disabled'"
                                    :loading="state === 'loading'"
                                    :data-gallery-state="state"
                                >
                                    {{ t('dev.sample.details') }}
                                </UiButton>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>

        <!-- Icon buttons -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-icon">
            <h2 id="sec-icon" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.iconButtons') }}</h2>
            <div class="flex flex-wrap items-center gap-4">
                <UiIconButton :label="t('nav.search')" :icon="Search" />
                <UiIconButton :label="t('dev.sample.notifications')" :icon="Bell" size="md" dot />
                <UiIconButton :label="t('common.close')" :icon="X" size="sm" />
                <UiIconButton :label="t('common.close')" :icon="X" disabled />
            </div>
        </section>

        <!-- Chips -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-chips">
            <h2 id="sec-chips" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.chips') }}</h2>
            <div class="flex flex-wrap gap-3">
                <UiChip v-model:selected="chipSeries">{{ t('dev.sample.series') }}</UiChip>
                <UiChip v-model:selected="chipFilms">{{ t('dev.sample.films') }}</UiChip>
            </div>
        </section>

        <!-- Progress -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-progress">
            <h2 id="sec-progress" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.progress') }}</h2>
            <div class="max-w-80">
                <UiProgressBar :value="22" :max="100" :label="t('dev.sections.progress')" />
            </div>
        </section>

        <!-- Title row -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-row">
            <h2 id="sec-row" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.titleRow') }}</h2>
            <div class="max-w-[22.375rem]">
                <UiListRow :title="t('dev.sample.title')" :meta="rowMeta" to="/dev/components">
                    <template #leading>
                        <UiPoster :src="null" alt="" size="row" />
                    </template>
                    <template #status>
                        <span class="flex items-center gap-1.5 text-meta font-semibold text-queued">
                            <Bookmark class="size-3.5" aria-hidden="true" />
                            {{ t('components.statusCheck.queued') }}
                        </span>
                    </template>
                    <template #trailing>
                        <UiStatusCheck :status="rowStatus" :title="t('dev.sample.title')" @toggle="toggleRow" />
                    </template>
                </UiListRow>
                <UiSkeleton variant="row" />
            </div>
        </section>

        <!-- Controls -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-controls">
            <h2 id="sec-controls" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.controls') }}</h2>
            <div class="max-w-[22.375rem]">
                <UiSegmentedControl
                    v-model="order"
                    :label="t('dev.sections.controls')"
                    :options="[
                        { value: 'release', label: t('dev.sample.release') },
                        { value: 'chronological', label: t('dev.sample.chronological') },
                    ]"
                />
            </div>
            <div class="flex flex-wrap items-center gap-4">
                <UiToggleSwitch v-model="toggleOn" :label="t('dev.sample.spoilerFilter')" />
                <UiToggleSwitch v-model="toggleOff" :label="t('dev.sample.reducedMotion')" />
                <UiToggleSwitch :model-value="false" :label="t('dev.states.disabled')" disabled />
            </div>
        </section>

        <!-- Spoiler cover -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-spoiler">
            <h2 id="sec-spoiler" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.spoiler') }}</h2>
            <div class="max-w-[22.375rem]">
                <UiSpoilerCover :covered="spoilerCovered" :body="t('dev.sample.spoilerBody', { n: 3 })" @reveal="spoilerCovered = false">
                    <p data-testid="spoiler-content" class="rounded-card bg-surface-2 p-4 text-sm text-fg-2">{{ t('dev.sample.spoilerContent') }}</p>
                </UiSpoilerCover>
            </div>
        </section>

        <!-- Fields -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-fields">
            <h2 id="sec-fields" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.fields') }}</h2>
            <div class="grid max-w-3xl gap-6 tablet:grid-cols-2">
                <UiInput v-model="email" type="email" autocomplete="email" :label="t('dev.sample.emailLabel')" :placeholder="t('dev.sample.emailPlaceholder')" :hint="t('dev.sample.emailHint')" />
                <UiInput v-model="password" type="password" autocomplete="current-password" :label="t('dev.sample.passwordLabel')" :error="t('dev.sample.passwordError')" />
                <UiInput v-model="email" type="email" :label="t('dev.sample.emailLabel')" force-state="hover" />
                <UiInput model-value="" :label="t('dev.sample.emailLabel')" :placeholder="t('dev.sample.emailPlaceholder')" disabled />
                <UiSearchField v-model="search" />
                <UiSearchField v-model="search" tone="overlay" />
            </div>
        </section>

        <!-- Feedback -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-feedback">
            <h2 id="sec-feedback" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.feedback') }}</h2>
            <div class="grid max-w-3xl items-start gap-6 tablet:grid-cols-2">
                <UiInfoBar v-if="infoVisible" :icon="CloudOff" :action-label="t('common.login')" dismissible @dismiss="infoVisible = false">
                    {{ t('dev.sample.infoLocal') }}
                </UiInfoBar>
                <UiEmptyState :title="t('dev.sample.emptyTitle')" :body="t('dev.sample.emptyBody')" heading-tag="h3">
                    <template #action>
                        <UiButton variant="secondary">{{ t('dev.sample.emptyAction') }}</UiButton>
                    </template>
                </UiEmptyState>
                <div class="flex flex-col gap-3">
                    <UiSkeleton class="h-4 w-48" />
                    <UiSkeleton class="h-3 w-32" />
                    <UiSkeleton variant="circle" class="size-11" />
                </div>
            </div>
        </section>

        <!-- Toast -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-toast">
            <h2 id="sec-toast" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.toast') }}</h2>
            <UiToast tone="success" :message="t('dev.sample.toastWatched', { title: 'Thor' })" :action-label="t('common.undo')" />
            <div>
                <UiButton variant="secondary" data-testid="show-toast" @click="showToast">{{ t('dev.sample.showToast') }}</UiButton>
            </div>
        </section>

        <!-- Social -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-social">
            <h2 id="sec-social" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.social') }}</h2>
            <div class="flex flex-wrap items-start gap-6">
                <UiBadgeMedal earned :name="t('dev.sample.badgeFirstWatch')" :sub="t('dev.sample.badgeFirstWatchDate')" />
                <UiBadgeMedal :name="t('dev.sample.badgeCapsShield')" :sub="t('dev.sample.badgeProgress', { n: 3, total: 6 })" :icon="Shield" />
                <UiAvatar :src="null" :alt="t('dev.sample.avatarAlt')" />
                <UiAvatar :src="null" :alt="t('dev.sample.avatarAlt')" size="lg" />
            </div>
        </section>

        <!-- Brand -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-brand">
            <h2 id="sec-brand" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.brand') }}</h2>
            <div class="flex flex-wrap items-end gap-8">
                <UiLogo class="h-20 w-auto" />
                <UiLogo class="h-10 w-auto text-fg" decorative />
                <UiWordmark size="lg" />
                <UiWordmark size="sm" />
            </div>
            <UiHeroTitle tag="p" :text="t('dev.sample.heroShort')" />
            <UiHeroTitle tag="p" :text="t('dev.sample.heroLong')" />
        </section>

        <!-- Poster -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-poster">
            <h2 id="sec-poster" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.poster') }}</h2>
            <div class="flex flex-wrap items-end gap-4">
                <UiPoster :src="null" :alt="t('dev.sample.posterAlt')" size="row" />
                <UiPoster :src="null" :alt="t('dev.sample.posterAlt')" size="sm" />
                <UiPoster :src="null" :alt="t('dev.sample.posterAlt')" size="md" />
            </div>
        </section>

        <!-- Rating + XP -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-rating">
            <h2 id="sec-rating" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.rating') }}</h2>
            <UiStarInput v-model="rating" :label="t('dev.sections.rating')" size="lg" />
            <UiStarInput :model-value="4" readonly size="sm" />
            <div class="max-w-80">
                <UiXPBar :xp="1240" :level="3" :level-name="t('dev.sample.levelName')" />
            </div>
        </section>

        <!-- Overlays -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-overlays">
            <h2 id="sec-overlays" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.overlays') }}</h2>
            <div class="flex flex-wrap gap-4">
                <UiButton variant="secondary" data-testid="open-sheet" @click="sheetOpen = true">{{ t('dev.sample.openSheet') }}</UiButton>
                <UiButton variant="secondary" data-testid="open-dialog" @click="dialogOpen = true">{{ t('dev.sample.openDialog') }}</UiButton>
            </div>
            <UiSheet v-model:open="sheetOpen" :title="t('dev.sample.sheetTitle')" :description="t('dev.sample.dialogBody')" data-testid="gallery-sheet">
                <p class="text-sm text-fg-2">{{ t('dev.sample.sheetBody') }}</p>
                <div class="mt-4 flex flex-wrap gap-3">
                    <UiChip v-model:selected="chipSeries">{{ t('dev.sample.series') }}</UiChip>
                    <UiChip v-model:selected="chipFilms">{{ t('dev.sample.films') }}</UiChip>
                </div>
                <template #footer>
                    <UiButton block variant="secondary" data-testid="sheet-show-toast" @click="showToast">{{ t('dev.sample.showToast') }}</UiButton>
                </template>
            </UiSheet>
            <UiDialog v-model:open="dialogOpen" :title="t('dev.sample.dialogTitle')" :description="t('dev.sample.dialogBody')" data-testid="gallery-dialog">
                <template #actions="{ close }">
                    <UiButton variant="ghost" @click="close">{{ t('common.cancel') }}</UiButton>
                    <UiButton @click="close">{{ t('common.remove') }}</UiButton>
                </template>
            </UiDialog>
        </section>

        <!-- List: rows grow in and collapse out; the container stays mounted when empty -->
        <section class="flex flex-col gap-4" aria-labelledby="sec-list">
            <h2 id="sec-list" class="text-meta font-medium text-fg-muted">{{ t('dev.sections.list') }}</h2>
            <div class="flex flex-wrap gap-4">
                <UiButton variant="secondary" data-testid="list-add" @click="addRow">{{ t('dev.sample.addRow') }}</UiButton>
                <UiButton variant="secondary" :disabled="rows.length === 0" data-testid="list-remove" @click="rows.shift()">{{ t('dev.sample.removeRow') }}</UiButton>
            </div>
            <div class="max-w-md rounded-card border border-border">
                <Transition name="lg-fade">
                    <UiEmptyState
                        v-if="rows.length === 0"
                        :icon="Bookmark"
                        :title="t('dev.sample.listEmptyTitle')"
                        :body="t('dev.sample.listEmptyBody')"
                        heading-tag="h3"
                        size="sm"
                        data-testid="list-empty"
                    />
                </Transition>
                <TransitionGroup tag="ul" :css="false" class="flex flex-col divide-y divide-border empty:hidden" data-testid="list-demo" v-bind="listMotion">
                    <li v-for="row in rows" :key="row" class="flex min-h-11 items-center px-4 text-sm text-fg" data-testid="list-row">{{ t('dev.sample.listRow', { n: row }) }}</li>
                </TransitionGroup>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { Bell, Bookmark, CloudOff, Play, Search, Shield, X } from 'lucide-vue-next'

// Dev/E2E only: nuxt.config.ts strips /dev/* routes from production builds.
const { t } = useI18n()
const { formatRuntime } = useFormat()
const toast = useToast()

const BUTTON_VARIANTS = ['primary', 'secondary', 'ghost'] as const
const BUTTON_STATES = ['default', 'hover', 'pressed', 'disabled', 'loading'] as const

const chipSeries = ref(false)
const chipFilms = ref(true)
const order = ref('release')
const toggleOn = ref(true)
const toggleOff = ref(false)
const spoilerCovered = ref(true)
const email = ref('')
const password = ref('')
const search = ref('')
const infoVisible = ref(true)
const rating = ref<number | null>(4)
const sheetOpen = ref(false)
const dialogOpen = ref(false)
const rowStatus = ref<TitleStatus>('queued')
const rows = ref<number[]>([])
let nextRow = 1
const { hooks: listMotion } = useListMotion()

function addRow() {
    rows.value.unshift(nextRow++)
}

const rowMeta = computed(() => ['2008', formatRuntime(126), t('dev.sample.type')].join(' · '))

function toggleRow() {
    rowStatus.value = rowStatus.value === 'watched' ? 'queued' : 'watched'
}

function showToast() {
    toast.show({
        message: t('dev.sample.toastWatched', { title: 'Thor' }),
        tone: 'success',
        onUndo: () => {},
    })
}
</script>
