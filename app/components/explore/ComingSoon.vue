<template>
    <!-- Placeholder for the Ontdek pages phase 11 builds (multiverse, extras). -->
    <div class="pb-8 desktop:pt-10" data-testid="explore-soon">
        <header class="-ms-3 flex h-16 items-center gap-1 tablet:pt-6 desktop:pt-0">
            <UiIconButton :icon="ArrowLeft" mirror to="/explore" :label="$t('explore.back')" />
            <h1 class="type-display text-title leading-none text-fg">{{ title }}</h1>
        </header>
        <UiEmptyState :icon="icon" heading-tag="h2" :title="$t('explore.soon.title')" :body="$t('explore.soon.body')">
            <template #action>
                <UiButton variant="secondary" to="/explore">{{ $t('explore.back') }}</UiButton>
            </template>
        </UiEmptyState>
    </div>
</template>

<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import type { Component } from 'vue'

const props = defineProps<{ title: string, icon: Component }>()
useHead({ title: () => props.title })
</script>
