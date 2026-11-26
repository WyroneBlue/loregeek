<template>
    <!-- "Review schrijven" (DuUq6): stars, text, the "Bevat spoilers" switch and
         one primary "Plaatsen". Sheet below 1200 px, dialog on desktop. -->
    <UiResponsiveSheet
        :open="open"
        :title="$t('reviews.sheet.title', { title })"
        dialog-size="lg"
        data-testid="review-sheet"
        @update:open="emit('update:open', $event)"
    >
        <form :id="formId" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
            <UiStarInput
                v-model="stars"
                :label="$t('reviews.sheet.starsLabel')"
                size="lg"
                data-testid="review-sheet-stars"
            />

            <div class="flex flex-col gap-2">
                <label :for="bodyId" class="sr-only">{{ $t('reviews.sheet.bodyLabel') }}</label>
                <textarea
                    :id="bodyId"
                    v-model="body"
                    :placeholder="$t('reviews.sheet.placeholder')"
                    :maxlength="REVIEW_MAX_LENGTH"
                    :aria-describedby="`${bodyId}-meta`"
                    rows="6"
                    class="min-h-37.5 w-full resize-y rounded-control border border-border-strong bg-surface-2 p-3.5 text-ui text-fg placeholder:text-fg-muted focus:border-accent focus:outline-none"
                    data-testid="review-sheet-body"
                />
                <div :id="`${bodyId}-meta`" class="flex justify-between gap-3 text-xs text-fg-muted">
                    <span>{{ $t('reviews.sheet.min', { min: REVIEW_MIN_LENGTH }) }}</span>
                    <span class="tabular-nums">{{ $t('reviews.sheet.count', { count: body.length, max: REVIEW_MAX_LENGTH }) }}</span>
                </div>
            </div>

            <div class="flex items-center gap-3">
                <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span :id="spoilerId" class="text-ui font-medium text-fg">{{ $t('reviews.sheet.spoilerTitle') }}</span>
                    <span :id="`${spoilerId}-body`" class="text-meta text-fg-muted">{{ $t('reviews.sheet.spoilerBody') }}</span>
                </div>
                <UiToggleSwitch
                    v-model="containsSpoilers"
                    :aria-labelledby="spoilerId"
                    :aria-describedby="`${spoilerId}-body`"
                    data-testid="review-sheet-spoilers"
                />
            </div>

            <p class="text-meta text-fg-muted">{{ $t('reviews.sheet.note') }}</p>
            <p v-if="message" :class="['text-sm', messageTone === 'error' ? 'text-danger' : 'text-fg-2']" role="status" data-testid="review-sheet-message">{{ message }}</p>
        </form>

        <template #actions>
            <div class="flex flex-col gap-2 desktop:flex-row-reverse desktop:items-center desktop:justify-start desktop:gap-3">
                <UiButton
                    type="submit"
                    :form="formId"
                    :loading="submitting"
                    :disabled="!canSubmit"
                    block
                    class="desktop:w-auto"
                    data-testid="review-sheet-post"
                >
                    {{ $t('reviews.sheet.post') }}
                </UiButton>
                <UiButton v-if="existing" variant="ghost" :disabled="submitting" data-testid="review-sheet-delete" @click="emit('delete')">
                    {{ $t('reviews.sheet.delete') }}
                </UiButton>
            </div>
        </template>
    </UiResponsiveSheet>
</template>

<script setup lang="ts">
import { REVIEW_MAX_LENGTH, REVIEW_MIN_LENGTH } from '#shared/reviews'
import type { ReviewDraft } from '~/types/reviews'

const props = defineProps<{
    open: boolean
    title: string
    /** Prefill: the own review and rating, if any. */
    initial: ReviewDraft
    existing: boolean
    submitting: boolean
    message: string | null
    messageTone: 'error' | 'info'
}>()

const emit = defineEmits<{
    'update:open': [value: boolean]
    submit: [draft: ReviewDraft]
    delete: []
}>()

const uid = useId()
const formId = `review-form-${uid}`
const bodyId = `review-body-${uid}`
const spoilerId = `review-spoiler-${uid}`

const body = ref('')
const stars = ref<number | null>(null)
const containsSpoilers = ref(false)

watch(() => props.open, (open) => {
    if (!open) return
    body.value = props.initial.body
    stars.value = props.initial.rating
    containsSpoilers.value = props.initial.containsSpoilers
}, { immediate: true })

const canSubmit = computed(() => {
    const length = body.value.trim().length
    return length >= REVIEW_MIN_LENGTH && length <= REVIEW_MAX_LENGTH
})

function submit() {
    if (!canSubmit.value || props.submitting) return
    emit('submit', { body: body.value.trim(), rating: stars.value, containsSpoilers: containsSpoilers.value })
}
</script>
