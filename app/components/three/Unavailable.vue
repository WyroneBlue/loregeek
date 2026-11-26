<template>
    <!-- zEyZR: shown when WebGL is missing or the scene failed. -->
    <div class="flex flex-1 flex-col justify-center p-4" data-testid="three-unavailable">
        <UiEmptyState
            :icon="Box"
            :title="$t('three.unavailable.title')"
            :body="body ?? $t('three.unavailable.body')"
        >
            <template #action>
                <UiButton variant="primary" :to="actionTo" @click="actionTo ? undefined : $emit('action')">
                    {{ actionLabel ?? $t('three.unavailable.action') }}
                </UiButton>
            </template>
        </UiEmptyState>
    </div>
</template>

<script setup lang="ts">
import { Box } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

withDefaults(defineProps<{
    body?: string
    actionLabel?: string
    /** Link target; without it the button emits `action`. */
    actionTo?: RouteLocationRaw
}>(), { body: undefined, actionLabel: undefined, actionTo: undefined })

defineEmits<{ action: [] }>()
</script>
