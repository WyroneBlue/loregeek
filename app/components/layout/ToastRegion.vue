<template>
    <!-- Live region stays mounted so screen readers announce new toasts. -->
    <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        :aria-label="$t('components.toast.region')"
        :class="[
            'pointer-events-none fixed inset-x-0 z-40 flex justify-center px-gutter-m',
            withBottomNav ? 'bottom-[calc(var(--lg-nav-height)+env(safe-area-inset-bottom,0px)+0.75rem)] tablet:bottom-6' : 'bottom-6',
        ]"
    >
        <UiToast
            v-if="current"
            :key="current.id"
            class="pointer-events-auto"
            :message="current.message"
            :tone="current.tone"
            :icon="current.icon"
            :action-label="current.onUndo ? $t('common.undo') : current.action?.label"
            @action="runAction(current)"
        />
    </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    /** Lift the toast above the mobile bottom nav. */
    withBottomNav?: boolean
}>(), { withBottomNav: true })

const { current, runAction } = useToast()
</script>
