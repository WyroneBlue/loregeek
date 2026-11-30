<template>
    <!-- 44px target with the 28px status ring from the design. -->
    <component
        :is="interactive ? 'button' : 'span'"
        :type="interactive ? 'button' : undefined"
        :aria-pressed="interactive ? status === 'watched' : undefined"
        :aria-label="accessibleLabel"
        :role="interactive ? undefined : 'img'"
        :data-tooltip="statusLabel"
        :disabled="interactive ? disabled : undefined"
        :data-status="status"
        class="group inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-40"
        @click="interactive && $emit('toggle')"
    >
        <span
            :class="[
                'inline-flex size-7 items-center justify-center rounded-full transition-colors duration-150',
                RING_CLASSES[status],
            ]"
        >
            <component :is="icon" v-if="icon" :class="status === 'watched' ? 'size-4' : 'size-3.5'" stroke-width="2.5" aria-hidden="true" />
        </span>
    </component>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    status: TitleStatus
    /** Title name for the accessible label ("Iron Man: Watched"). */
    title: string
    /** Button that toggles watched (tap on circle = watched). */
    interactive?: boolean
    disabled?: boolean
}>(), { interactive: true })

defineEmits<{ toggle: [] }>()

const { t } = useI18n()

const RING_CLASSES: Record<TitleStatus, string> = {
    open: 'border-2 border-border-strong group-hover:border-fg-2',
    watched: 'bg-watched text-bg',
    queued: 'border-2 border-queued text-queued',
    skipped: 'border-2 border-skipped text-skipped',
}

const icon = computed(() => TITLE_STATUS_ICON[props.status])
const statusLabel = computed(() => t(titleStatusLabelKey(props.status)))
const accessibleLabel = computed(() =>
    t('components.statusCheck.label', { title: props.title, status: statusLabel.value }),
)
</script>
