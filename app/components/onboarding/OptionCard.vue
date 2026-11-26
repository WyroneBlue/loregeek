<template>
    <!-- Radio card (steps 2 and 4). A native radio keeps arrow keys and form semantics. -->
    <label
        :class="[
            'flex cursor-pointer gap-3.5 rounded-card border bg-surface p-4 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent desktop:gap-4 desktop:p-5',
            checked ? 'border-accent' : 'border-border hover:border-border-strong',
        ]"
        :data-checked="checked ? 'true' : 'false'"
    >
        <input
            type="radio"
            class="sr-only"
            :name="name"
            :value="value"
            :checked="checked"
            @change="$emit('select', value)"
        >
        <span
            :class="[
                'mt-0.5 inline-flex size-5.5 shrink-0 items-center justify-center rounded-full border-2',
                checked ? 'border-accent' : 'border-border-strong',
            ]"
            aria-hidden="true"
        >
            <span v-if="checked" class="size-2.5 rounded-full bg-accent" />
        </span>
        <span class="flex min-w-0 flex-1 flex-col gap-1">
            <span class="flex flex-wrap items-center gap-2">
                <span class="text-base font-semibold text-fg desktop:text-[1.0625rem]">{{ label }}</span>
                <span v-if="tag" class="rounded-poster bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">{{ tag }}</span>
            </span>
            <span class="text-sm text-fg-2 desktop:text-ui">{{ description }}</span>
            <span v-if="meta" class="text-meta font-medium text-fg-muted desktop:text-sm" data-testid="option-meta">{{ meta }}</span>
        </span>
    </label>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    name: string
    value: string
    label: string
    description: string
    meta?: string
    tag?: string
    checked: boolean
}>(), { meta: undefined, tag: undefined })

defineEmits<{ select: [value: string] }>()
</script>
