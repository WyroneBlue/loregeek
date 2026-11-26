<template>
    <!-- Minimal error shell; the full 404 screen arrives in phase 5. -->
    <div class="flex min-h-dvh flex-col bg-bg text-fg">
        <header class="flex h-16 items-center px-gutter-m tablet:px-gutter-d">
            <UiWordmark size="sm" />
        </header>
        <main id="main" class="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-gutter-m pb-16 text-center">
            <p class="type-display text-stat text-accent">{{ error?.statusCode ?? 500 }}</p>
            <h1 class="type-display text-title text-fg">
                {{ isNotFound ? $t('common.error.notFoundTitle') : $t('common.error.genericTitle') }}
            </h1>
            <p class="text-ui text-fg-2">
                {{ isNotFound ? $t('common.error.notFoundBody') : $t('common.error.genericBody') }}
            </p>
            <UiButton class="mt-2" @click="goHome">{{ $t('common.error.backHome') }}</UiButton>
        </main>
    </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError | null }>()

const isNotFound = computed(() => props.error?.statusCode === 404)

function goHome() {
    clearError({ redirect: '/' })
}
</script>
