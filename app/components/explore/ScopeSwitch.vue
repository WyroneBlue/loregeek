<template>
    <!-- "Ruimte | Aarde" (o782P / zsPX2): two links that look like a
         segmented control; the current one carries aria-current. -->
    <nav :aria-label="$t('explore.scope.label')">
        <ul :class="['flex gap-0.5 rounded-control bg-surface-2/90 p-0.75', block ? 'w-full' : 'w-fit']">
            <li v-for="option in options" :key="option.value" :class="block && 'flex-1'">
                <NuxtLink
                    :to="option.to"
                    replace
                    :aria-current="current === option.value ? 'page' : undefined"
                    :class="[
                        'flex h-11 min-w-11 items-center justify-center rounded-control-inner border px-3 text-meta font-semibold transition-colors duration-150',
                        block && 'text-sm',
                        current === option.value ? 'border-border bg-surface text-fg' : 'border-transparent text-fg-muted hover:text-fg-2',
                    ]"
                    :data-testid="`scope-${option.value}`"
                >
                    {{ option.label }}
                </NuxtLink>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    current: 'space' | 'earth'
    block?: boolean
}>(), { block: false })

const { t } = useI18n()
const options = computed(() => [
    { value: 'space' as const, label: t('explore.scope.space'), to: '/explore/worlds' },
    { value: 'earth' as const, label: t('explore.scope.earth'), to: '/explore/earth' },
])
</script>
