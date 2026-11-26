<template>
    <!-- Error (blocks saving) > warning (editorial, saving allowed) > hint. -->
    <p v-if="error" :id="id" class="flex items-start gap-1.5 text-meta text-danger" data-field-error>
        <CircleAlert class="mt-px size-4 shrink-0" aria-hidden="true" />
        <span>{{ $t(error.key, error.params ?? {}) }}</span>
    </p>
    <p v-else-if="warning" :id="id" class="flex items-start gap-1.5 text-meta text-accent" data-field-warning>
        <TriangleAlert class="mt-px size-4 shrink-0" aria-hidden="true" />
        <span>{{ warning }}</span>
    </p>
    <p v-else-if="hint" :id="id" class="text-meta text-fg-muted">{{ hint }}</p>
</template>

<script setup lang="ts">
import { CircleAlert, TriangleAlert } from 'lucide-vue-next'
import type { FieldMessage } from '~/utils/adminForm'

defineProps<{
    id: string
    error?: FieldMessage | null
    warning?: string | null
    hint?: string | null
}>()
</script>
