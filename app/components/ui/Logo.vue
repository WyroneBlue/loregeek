<template>
    <!-- Brand mark (bookmark with glasses), one evenodd path from the design
         component "Logo" (V5vKdC). Follows the theme via currentColor. -->
    <svg
        viewBox="0 -7.171 126.856 158.571"
        fill="currentColor"
        :role="decorative ? undefined : 'img'"
        :aria-hidden="decorative ? 'true' : undefined"
        :aria-label="decorative ? undefined : $t('components.logo.label', { app: appName })"
        focusable="false"
        class="text-accent"
    >
        <path fill-rule="evenodd" clip-rule="evenodd" :d="LOGO_PATH" />
    </svg>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
    /** Hide from assistive tech when a visible name sits next to the mark. */
    decorative?: boolean
}>(), { decorative: false })

const appName = useRuntimeConfig().public.appName as string
</script>
