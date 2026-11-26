<template>
    <dl class="flex flex-col" :aria-label="$t('titlePage.facts.label')" data-testid="title-facts">
        <div
            v-for="fact in facts"
            :key="fact.key"
            :class="['flex items-baseline justify-between gap-4 border-b border-border py-3', fact.desktopOnly && 'hidden desktop:flex']"
        >
            <dt class="text-sm text-fg-muted">{{ fact.label }}</dt>
            <dd class="text-end text-sm font-medium text-fg">{{ fact.value }}</dd>
        </div>
    </dl>
</template>

<script setup lang="ts">
interface TitleFact {
    key: string
    label: string
    value: string
    /** Hidden below 1200 px, where the same info sits in a link (e.g. "Kijk op Disney+"). */
    desktopOnly?: boolean
}

defineProps<{ facts: readonly TitleFact[] }>()
</script>
