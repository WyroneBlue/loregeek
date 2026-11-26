<template>
    <!-- LOREGEEK: always font-brand, never switches with the franchise theme. -->
    <span :class="['font-brand font-extrabold uppercase leading-none tracking-brand text-fg', SIZE[size]]">{{ appName }}</span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    size?: 'sm' | 'md' | 'lg'
}>(), { size: 'md' })

const SIZE = { sm: 'text-xl', md: 'text-2xl', lg: 'text-4xl' } as const
const appName = useRuntimeConfig().public.appName as string
</script>
