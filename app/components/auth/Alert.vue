<template>
    <!-- Page-level auth message. role=alert so screen readers announce it. -->
    <p
        role="alert"
        :class="[
            'flex items-start gap-2 rounded-control border px-3.5 py-3 text-sm',
            tone === 'danger' ? 'border-danger text-danger' : 'border-border bg-surface text-fg-2',
        ]"
        data-testid="auth-alert"
    >
        <component :is="tone === 'danger' ? CircleAlert : Info" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span><slot /></span>
    </p>
</template>

<script setup lang="ts">
import { CircleAlert, Info } from 'lucide-vue-next'

withDefaults(defineProps<{ tone?: 'danger' | 'info' }>(), { tone: 'danger' })
</script>
