<template>
    <div class="py-8">
        <UiEmptyState
            :title="t('quiz.soonTitle')"
            :body="t('quiz.soonBody')"
            :icon="Sparkles"
            heading-tag="h1"
        />
    </div>
</template>

<script setup lang="ts">
/**
 * Placeholder until phase 9. The old page bundled data/quiz-questions.json,
 * answers included; the new quiz loads questions from the database without
 * correct_index and checks answers through fn_answer_quiz.
 */
import { Sparkles } from 'lucide-vue-next'

const { t } = useI18n()
</script>
