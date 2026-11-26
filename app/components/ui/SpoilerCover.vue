<template>
    <!-- While covered the slot is NOT rendered, so spoilers never reach the DOM. -->
    <section
        v-if="covered"
        v-bind="$attrs"
        class="flex flex-col items-start gap-3 rounded-card bg-surface-2 p-4"
        :aria-labelledby="headingId"
    >
        <div class="flex items-center gap-2">
            <EyeOff class="size-4.5 text-fg-2" aria-hidden="true" />
            <h3 :id="headingId" class="text-ui font-semibold text-fg">{{ title ?? $t('components.spoiler.title') }}</h3>
        </div>
        <p v-if="body" class="text-sm text-fg-2">{{ body }}</p>
        <UiButton variant="secondary" size="sm" @click="$emit('reveal')">
            {{ revealLabel ?? $t('components.spoiler.reveal') }}
        </UiButton>
    </section>
    <slot v-else />
</template>

<script setup lang="ts">
import { EyeOff } from 'lucide-vue-next'

// Attributes (e.g. data-testid) belong on the cover itself; the revealed slot renders without a wrapper.
defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
    covered: boolean
    title?: string
    body?: string
    revealLabel?: string
}>(), { title: undefined, body: undefined, revealLabel: undefined })

defineEmits<{ reveal: [] }>()

const headingId = `spoiler-${useId()}`
</script>
