<template>
    <!-- Row with a switch; the whole row is the label (one 44px+ target). -->
    <div class="flex min-h-16 items-center gap-3 px-5 py-2.5">
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span :id="labelId" class="text-[1.0625rem] text-fg desktop:text-base">{{ title }}</span>
            <span v-if="meta" :id="metaId" class="text-ui text-fg-muted desktop:text-sm">{{ meta }}</span>
        </span>
        <UiToggleSwitch
            :model-value="modelValue"
            :disabled="disabled"
            :aria-labelledby="labelId"
            :aria-describedby="meta ? metaId : undefined"
            :data-testid="testid"
            @update:model-value="emit('update:modelValue', $event)"
        />
    </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    title: string
    meta?: string
    modelValue: boolean
    disabled?: boolean
    testid?: string
}>(), { meta: undefined, testid: undefined })

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const uid = useId()
const labelId = `toggle-label-${uid}`
const metaId = `toggle-meta-${uid}`
</script>
