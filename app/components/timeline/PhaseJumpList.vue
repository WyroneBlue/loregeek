<template>
    <!-- "Spring naar" (UrceJ rail): one entry per phase with its count. -->
    <nav :aria-labelledby="headingId" class="flex flex-col gap-3">
        <p :id="headingId" class="text-sm font-semibold text-fg-2">{{ $t('timeline.jump.label') }}</p>
        <ul class="flex flex-col gap-1">
            <li v-for="group in groups" :key="group.key">
                <button
                    type="button"
                    :aria-current="group.key === currentKey ? 'location' : undefined"
                    :class="[
                        'flex min-h-11 w-full items-center justify-between gap-3 rounded-control-inner px-3 text-start text-sm transition-colors duration-150',
                        group.key === currentKey ? 'bg-surface font-semibold text-fg' : 'font-medium text-fg-2 hover:bg-surface-2/50 hover:text-fg',
                    ]"
                    @click="$emit('jump', group.key)"
                >
                    <span>{{ group.label }}</span>
                    <span class="text-meta font-normal text-fg-muted tabular-nums" aria-hidden="true">
                        {{ $t('timeline.jump.count', { watched: group.watched, total: group.total }) }}
                    </span>
                    <span class="sr-only">{{ $t('timeline.jump.countLabel', { watched: group.watched, total: group.total }) }}</span>
                </button>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
defineProps<{
    groups: Array<{ key: string, label: string, watched: number, total: number }>
    /** Phase that holds the "Hier ben je" title. */
    currentKey?: string | null
}>()

defineEmits<{ jump: [key: string] }>()

const headingId = `jump-${useId()}`
</script>
