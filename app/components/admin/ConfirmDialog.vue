<template>
    <!-- Destructive confirmation (H4n9wU): cancel + one danger button. -->
    <UiDialog :open="open" :title="title" :description="description" data-testid="admin-confirm" @update:open="$emit('update:open', $event)">
        <template #actions="{ close }">
            <UiButton variant="secondary" :disabled="loading" data-testid="admin-confirm-cancel" @click="close">{{ $t('common.cancel') }}</UiButton>
            <UiButton variant="danger" :loading="loading" data-testid="admin-confirm-ok" @click="$emit('confirm')">{{ confirmLabel }}</UiButton>
        </template>
    </UiDialog>
</template>

<script setup lang="ts">
defineProps<{
    open: boolean
    title: string
    description: string
    confirmLabel: string
    loading?: boolean
}>()

defineEmits<{
    'update:open': [value: boolean]
    'confirm': []
}>()
</script>
