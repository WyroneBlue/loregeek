<template>
    <!-- "Kijkplan maken" (l6SmiX mobile / Q00P2 desktop): scope, the titles in
         order, tempo with the finish date, reminders, one primary "Start
         kijkplan". "Direct instappen" stays a text link. -->
    <div class="pb-10 desktop:pt-10 desktop:pb-16" data-testid="plan-page" :data-target="target">
        <div v-if="!targetTitle || fullChain.length === 0" class="flex min-h-[70dvh] flex-col">
            <div class="pt-4 desktop:hidden">
                <UiIconButton :label="$t('plan.back')" :icon="X" class="-ms-3 text-fg" @click="goBack" />
            </div>
            <div class="flex flex-1 items-center justify-center">
                <UiEmptyState
                    :title="$t('plan.notFound.title')"
                    :body="$t('plan.notFound.body')"
                    heading-tag="h1"
                    data-testid="plan-not-found"
                >
                    <template #action>
                        <UiButton variant="secondary" to="/timeline">{{ $t('plan.notFound.action') }}</UiButton>
                    </template>
                </UiEmptyState>
            </div>
        </div>

        <div v-else class="flex flex-col gap-5 desktop:flex-row desktop:items-start desktop:gap-12">
            <!-- Left: what the plan covers. -->
            <div class="flex min-w-0 flex-col gap-5 desktop:flex-1 desktop:gap-4">
                <header class="-ms-3 flex h-16 items-center gap-1 desktop:ms-0 desktop:block desktop:h-auto">
                    <UiIconButton :label="$t('plan.back')" :icon="X" class="text-fg desktop:hidden" @click="goBack" />
                    <h1 class="type-display text-[2.125rem] leading-none text-fg desktop:text-5xl" data-testid="plan-heading">
                        <span class="desktop:hidden">{{ $t('plan.title') }}</span>
                        <span class="hidden desktop:inline">{{ $t('plan.titleWithTarget', { title: targetTitle.title }) }}</span>
                    </h1>
                </header>

                <!-- Mobile: goal row. -->
                <div class="flex items-center gap-3 desktop:hidden">
                    <span class="w-11 shrink-0">
                        <UiPoster :src="targetTitle.poster_url" alt="" size="fill" />
                    </span>
                    <p class="flex min-w-0 flex-col gap-0.5">
                        <span class="text-xs font-semibold text-accent">{{ $t('plan.goal') }}</span>
                        <span class="text-[1.0625rem] font-semibold text-fg">{{ targetTitle.title }}</span>
                        <span class="text-meta text-fg-muted" data-testid="plan-goal-meta">{{ goalMeta }}</span>
                    </p>
                </div>

                <!-- Desktop: intro line. -->
                <p class="hidden text-base text-fg-2 desktop:block" data-testid="plan-intro">{{ introLine }}</p>

                <div class="desktop:w-105">
                    <UiSegmentedControl
                        :model-value="scope"
                        :options="scopeOptions"
                        :label="$t('plan.scope.label')"
                        data-testid="plan-scope"
                        @update:model-value="scope = $event as PlanScope"
                    />
                </div>

                <PlanList :items="listItems" :goal="goalItem" />
            </div>

            <!-- Right: tempo, reminders and the one primary action. -->
            <div class="flex flex-col gap-5 desktop:w-90 desktop:shrink-0 desktop:gap-4 desktop:rounded-sheet desktop:bg-surface desktop:p-6">
                <section class="flex flex-col gap-2.5 rounded-card bg-surface p-4 desktop:gap-4 desktop:rounded-none desktop:bg-transparent desktop:p-0" :aria-labelledby="paceId">
                    <div class="flex items-center justify-between gap-3 desktop:flex-col desktop:items-start">
                        <h2 :id="paceId" class="text-ui font-semibold text-fg">{{ $t('plan.pace.title') }}</h2>
                        <div class="-me-1.5 flex items-center desktop:-ms-1.5 desktop:me-0">
                            <button
                                type="button"
                                class="group inline-flex size-11 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40"
                                :aria-label="$t('plan.pace.less')"
                                :data-tooltip="$t('plan.pace.less')"
                                :disabled="perWeek <= PER_WEEK_MIN"
                                data-testid="plan-pace-less"
                                @click="setPerWeek(perWeek - 1)"
                            >
                                <span class="inline-flex size-9 items-center justify-center rounded-full bg-surface-2 text-fg group-hover:bg-surface-hover">
                                    <Minus class="size-4" aria-hidden="true" />
                                </span>
                            </button>
                            <span class="w-24 text-center text-sm font-semibold text-fg desktop:w-28 desktop:text-ui" aria-live="polite" data-testid="plan-pace">{{ $t('plan.pace.perWeek', { n: perWeek }) }}</span>
                            <button
                                type="button"
                                class="group inline-flex size-11 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40"
                                :aria-label="$t('plan.pace.more')"
                                :data-tooltip="$t('plan.pace.more')"
                                :disabled="perWeek >= PER_WEEK_MAX"
                                data-testid="plan-pace-more"
                                @click="setPerWeek(perWeek + 1)"
                            >
                                <span class="inline-flex size-9 items-center justify-center rounded-full bg-surface-2 text-fg group-hover:bg-surface-hover">
                                    <Plus class="size-4" aria-hidden="true" />
                                </span>
                            </button>
                        </div>
                    </div>
                    <p class="text-sm font-semibold text-accent desktop:text-ui" aria-live="polite" data-testid="plan-finish-date">{{ $t('plan.pace.finish', { date: finishLabel }) }}</p>
                </section>

                <section class="flex flex-col gap-3" :aria-labelledby="reminderId">
                    <div class="flex items-center gap-3">
                        <p class="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span :id="reminderId" class="text-sm font-medium text-fg">{{ $t('plan.reminder.title') }}</span>
                            <span class="text-meta text-fg-muted" data-testid="plan-reminder-summary">{{ reminderSummary }}</span>
                        </p>
                        <UiToggleSwitch v-model="remindersOn" :label="$t('plan.reminder.toggle')" data-testid="plan-reminder-toggle" />
                    </div>
                    <template v-if="remindersOn">
                        <fieldset class="flex flex-col gap-2">
                            <legend class="mb-2 text-meta font-medium text-fg-2">{{ $t('plan.reminder.days') }}</legend>
                            <div class="flex gap-1">
                                <button
                                    v-for="day in weekdayOptions"
                                    :key="day.value"
                                    type="button"
                                    :aria-pressed="days.includes(day.value)"
                                    :aria-label="day.long"
                                    :class="[
                                        'h-11 min-w-0 flex-1 rounded-control-inner border text-meta font-semibold transition-colors duration-150',
                                        days.includes(day.value) ? 'border-accent bg-accent-soft text-fg' : 'border-border text-fg-muted hover:text-fg-2',
                                    ]"
                                    data-testid="plan-day"
                                    @click="toggleDay(day.value)"
                                >
                                    {{ day.short }}
                                </button>
                            </div>
                        </fieldset>
                        <label class="flex items-center justify-between gap-3">
                            <span class="text-meta font-medium text-fg-2">{{ $t('plan.reminder.time') }}</span>
                            <input
                                v-model="time"
                                type="time"
                                class="h-11 rounded-control-inner border border-border bg-surface-2 px-3 text-ui text-fg focus-visible:border-accent"
                                data-testid="plan-time"
                            >
                        </label>
                        <p v-if="showDaysError" class="text-sm text-danger" role="alert">{{ $t('plan.reminder.noDays') }}</p>
                    </template>
                </section>

                <div class="flex flex-col gap-2">
                    <UiButton block :loading="saving" data-testid="plan-start" @click="start">{{ $t('plan.start') }}</UiButton>
                    <p v-if="replacedTitle" class="text-center text-meta text-fg-muted" data-testid="plan-replaces">{{ $t('plan.replaces', { title: replacedTitle }) }}</p>
                </div>

                <button
                    type="button"
                    class="-mt-2 inline-flex min-h-11 items-center justify-center gap-1.5 self-center rounded-control-inner"
                    data-testid="plan-direct"
                    @click="jumpInOpen = true"
                >
                    <span class="text-sm font-semibold text-fg-2 underline-offset-4 hover:underline">{{ $t('jumpIn.sheet.direct') }}</span>
                    <span class="text-meta text-fg-muted">{{ $t('jumpIn.sheet.notRecommended') }}</span>
                </button>
            </div>

            <PlanJumpInSheet v-model:open="jumpInOpen" :slug="targetTitle.slug" start="confirm" @jumped="onJumped" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { CircleCheck, Minus, Plus, X } from 'lucide-vue-next'
import {
    approxHoursLabel,
    buildPrerequisiteIndex,
    DEFAULT_PER_WEEK,
    DEFAULT_REMINDER_TIME,
    finishDate,
    ISO_WEEKDAYS,
    isPlanScope,
    normalizeReminderTime,
    normalizeWeekdays,
    orderIndex,
    PER_WEEK_MAX,
    PER_WEEK_MIN,
    planChain,
    runtimeTotal,
    spreadWeekdays,
    startOfIsoWeek,
    addDays,
    type PlanScope,
} from '#shared/catalog'
import { contextSummaries } from '~/data/catalog'

const prerequisiteIndex = buildPrerequisiteIndex(contextSummaries)

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const catalog = useCatalogStore()
const progress = useProgressStore()
const watchPlan = useWatchPlanStore()
const toast = useToast()
const { formatRuntime, formatDate } = useFormat()

useHead({ title: () => t('plan.pageTitle') })

const target = computed(() => String(route.query.target ?? ''))
const targetTitle = computed(() => catalog.title(target.value))
const today = new Date()

const uid = useId()
const paceId = `plan-pace-${uid}`
const reminderId = `plan-reminder-${uid}`

const watched = computed(() => {
    const set = new Set<string>()
    for (const [key, status] of progress.statusMap) if (status === 'watched') set.add(key)
    return set
})
const order = computed(() => orderIndex(catalog.titles, 'release'))

/** The full chain (watched included): no chain at all means there is nothing to plan. */
const fullChain = computed(() => planChain(target.value, prerequisiteIndex, 'all'))
const chainFor = (value: PlanScope) => planChain(target.value, prerequisiteIndex, value, { watched: watched.value, order: order.value })

// Start from the active plan when it is for the same title, otherwise from the defaults.
const existing = watchPlan.plan?.targetSlug === target.value ? watchPlan.plan : null
const queryScope = route.query.scope
const scope = ref<PlanScope>(existing?.scope ?? (isPlanScope(queryScope) ? queryScope : 'all'))
const perWeek = ref(existing?.perWeek ?? DEFAULT_PER_WEEK)
const remindersOn = ref(existing ? existing.reminderDays.length > 0 : true)
const days = ref<number[]>(existing && existing.reminderDays.length > 0 ? [...existing.reminderDays] : spreadWeekdays(perWeek.value))
const time = ref(existing?.reminderTime ?? DEFAULT_REMINDER_TIME)
/** Until the user picks days themselves, the days follow the tempo (3 -> Mon/Wed/Fri). */
const daysTouched = ref(Boolean(existing && existing.reminderDays.length > 0))
const showDaysError = ref(false)
const saving = ref(false)
const jumpInOpen = ref(false)

const items = computed(() => chainFor(scope.value))
const scopeOptions = computed(() => [
    { value: 'all', label: t('plan.scope.all', { n: chainFor('all').length }) },
    { value: 'direct', label: t('plan.scope.direct', { n: chainFor('direct').length }) },
])

function listItem(slug: string) {
    const entry = catalog.title(slug)
    return {
        slug,
        title: entry?.title ?? slug,
        poster: entry?.poster_url ?? null,
        runtime: formatRuntime(entry?.runtime_minutes),
    }
}

const listItems = computed(() => items.value.map(listItem))
const goalItem = computed(() => listItem(target.value))

const goalMeta = computed(() => {
    const titles = [...items.value, target.value].map(slug => catalog.title(slug)).filter(entry => entry !== undefined)
    const n = items.value.length + 1
    return t('plan.goalMeta', { n, hours: approxHoursLabel(runtimeTotal(titles)) }, n)
})

const introLine = computed(() => {
    const name = targetTitle.value?.title ?? ''
    const open = items.value.length
    const intro = open > 0 ? t('plan.intro', { title: name, n: open }, open) : t('plan.introNone', { title: name })
    return `${intro} ${goalMeta.value}.`
})

/** Days the schedule uses: reminder days, or the even spread when reminders are off. */
const scheduleDays = computed(() => (remindersOn.value ? normalizeWeekdays(days.value) : []))

const finishLabel = computed(() => {
    const date = finishDate({ count: items.value.length + 1, perWeek: perWeek.value, days: scheduleDays.value, start: today })
    return formatDate(date, { weekday: 'short', day: 'numeric', month: 'long' }).replace(/\.(?=\s)/, '')
})

/** Weekday names from Intl (Monday first). */
const weekdayOptions = computed(() => {
    const monday = startOfIsoWeek(today)
    return ISO_WEEKDAYS.map((value) => {
        const date = addDays(monday, value - 1)
        return {
            value,
            short: formatDate(date, { weekday: 'short' }).replace(/\.$/, ''),
            long: formatDate(date, { weekday: 'long' }),
        }
    })
})

const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase(locale.value) + value.slice(1)

const reminderSummary = computed(() => {
    const chosen = normalizeWeekdays(days.value)
    if (!remindersOn.value || chosen.length === 0) return t('plan.reminder.off')
    const names = chosen.map(value => weekdayOptions.value[value - 1]?.short ?? '')
    const list = new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(names)
    return t('plan.reminder.summary', { days: capitalize(list), time: normalizeReminderTime(time.value) ?? DEFAULT_REMINDER_TIME })
})

const replacedTitle = computed(() => {
    const current = watchPlan.plan
    if (!current || current.targetSlug === target.value) return null
    return catalog.title(current.targetSlug)?.title ?? current.targetSlug
})

function setPerWeek(value: number) {
    perWeek.value = Math.min(PER_WEEK_MAX, Math.max(PER_WEEK_MIN, value))
    if (!daysTouched.value) days.value = spreadWeekdays(perWeek.value)
}

function toggleDay(value: number) {
    daysTouched.value = true
    days.value = days.value.includes(value) ? days.value.filter(day => day !== value) : normalizeWeekdays([...days.value, value])
    if (days.value.length > 0) showDaysError.value = false
}

function timezone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    }
    catch {
        return 'UTC'
    }
}

async function start() {
    const entry = targetTitle.value
    if (!entry) return
    if (remindersOn.value && normalizeWeekdays(days.value).length === 0) {
        showDaysError.value = true
        return
    }
    saving.value = true
    try {
        await watchPlan.create({
            targetSlug: entry.slug,
            scope: scope.value,
            perWeek: perWeek.value,
            reminderDays: scheduleDays.value,
            reminderTime: remindersOn.value ? normalizeReminderTime(time.value) ?? DEFAULT_REMINDER_TIME : null,
            timezone: timezone(),
        })
    }
    finally {
        saving.value = false
    }
    toast.show({ message: t('plan.started', { title: entry.title }), tone: 'success', icon: CircleCheck })
    await navigateTo('/')
}

/** After "Direct instappen" the title opens with "Wat vooraf ging" (the story, or the list without AI). */
function onJumped(slug: string) {
    void navigateTo({ path: `/title/${slug}`, query: { recap: '1' } })
}

function goBack() {
    if (window.history.state?.back) router.back()
    else void navigateTo(target.value && targetTitle.value ? `/title/${target.value}` : '/timeline')
}
</script>
