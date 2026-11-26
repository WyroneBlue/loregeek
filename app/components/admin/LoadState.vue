<template>
    <!-- Loading / error / empty states for admin lists. -->
    <div v-if="loading" class="flex flex-col gap-2" aria-busy="true">
        <span class="sr-only">{{ $t('common.loading') }}</span>
        <UiSkeleton v-for="i in 4" :key="i" class="h-14 w-full rounded-card" />
    </div>
    <div v-else-if="error" class="flex flex-col items-start gap-3 rounded-card border border-border bg-surface p-5" role="alert" data-testid="admin-load-error">
        <p class="text-ui text-fg">{{ $t('admin.common.loadError') }}</p>
        <UiButton variant="secondary" size="sm" @click="$emit('retry')">{{ $t('admin.common.retry') }}</UiButton>
    </div>
    <p v-else-if="empty" class="rounded-card border border-border bg-surface p-5 text-ui text-fg-2">{{ emptyText }}</p>
    <slot v-else />
</template>

<script setup lang="ts">
defineProps<{
    loading: boolean
    error: boolean
    empty?: boolean
    emptyText?: string
}>()

defineEmits<{ retry: [] }>()
</script>
