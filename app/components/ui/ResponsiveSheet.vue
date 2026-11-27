<template>
    <!-- Sheet below 1200 px, centred dialog from 1200 px (desktop). The content
         slot is rendered from opening until the exit animation has finished,
         so nothing reaches the DOM before and it does not collapse while it
         animates out. Optional `leading` slot: media next to the heading
         (poster in JumpInSheet). The sheet keeps its close button. -->
    <UiDialog
        v-if="isDesktop"
        :open="open"
        :title="title"
        :description="description"
        :size="dialogSize"
        data-variant="dialog"
        @update:open="emit('update:open', $event)"
        @closed="onClosed"
    >
        <template v-if="$slots.leading" #leading>
            <slot name="leading" />
        </template>
        <slot v-if="contentShown" />
        <template v-if="$slots.note" #note>
            <slot name="note" />
        </template>
        <template v-if="$slots.actions" #actions="{ close }">
            <slot name="actions" :close="close" />
        </template>
    </UiDialog>
    <UiSheet
        v-else
        :open="open"
        data-variant="sheet"
        @update:open="emit('update:open', $event)"
        @closed="onClosed"
    >
        <template #header="{ titleId }">
            <div class="flex items-center gap-3.5">
                <slot name="leading" />
                <div class="flex min-w-0 flex-1 flex-col">
                    <h2 :id="titleId" class="type-display text-[1.625rem] leading-tight text-fg">{{ title }}</h2>
                    <p v-if="description" class="mt-1 text-sm text-fg-muted">{{ description }}</p>
                </div>
            </div>
        </template>
        <slot v-if="contentShown" />
        <template v-if="$slots.note || $slots.actions" #footer="{ close }">
            <div class="flex flex-col gap-4">
                <slot name="note" />
                <slot name="actions" :close="close" />
            </div>
        </template>
    </UiSheet>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
    open: boolean
    title: string
    description?: string
    dialogSize?: 'md' | 'lg' | 'xl' | 'video'
}>(), { description: undefined, dialogSize: 'lg' })

const emit = defineEmits<{
    'update:open': [value: boolean]
}>()

/** True from opening until the exit animation has finished. */
const contentShown = ref(props.open)
watch(() => props.open, (open) => {
    if (open) contentShown.value = true
})

function onClosed() {
    if (!props.open) contentShown.value = false
}

const { width } = useViewport()
/** Matches the `desktop` breakpoint (75rem) in main.css. */
const isDesktop = computed(() => width.value >= 1200)
</script>
