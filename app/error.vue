<template>
    <!-- EwDEu (mobile) / BdYHq (desktop): inside the normal app shell (nav
         stays), one icon, one heading, one line, one primary action. -->
    <NuxtLayout>
        <div class="flex min-h-[calc(100dvh-var(--lg-nav-height)-4rem)] flex-col items-center justify-center gap-4 py-16 text-center tablet:min-h-[calc(100dvh-10rem)]" data-testid="error-page" :data-status="statusCode">
            <component :is="isNotFound ? MapPinOff : TriangleAlert" class="size-12 text-fg-muted desktop:size-10" aria-hidden="true" />
            <h1 class="type-display text-[2.125rem] leading-none text-fg desktop:text-[2rem]">
                {{ isNotFound ? $t('common.error.notFoundTitle') : $t('common.error.genericTitle') }}
            </h1>
            <p class="max-w-[26rem] text-lg text-fg-2 desktop:text-base">
                {{ isNotFound ? $t('common.error.notFoundBody') : $t('common.error.genericBody') }}
            </p>
            <UiButton class="mt-1" data-testid="error-home" @click="goHome">{{ $t('common.error.backHome') }}</UiButton>
        </div>
    </NuxtLayout>
</template>

<script setup lang="ts">
import { MapPinOff, TriangleAlert } from 'lucide-vue-next'
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError | null }>()

const statusCode = computed(() => props.error?.statusCode ?? 500)
const isNotFound = computed(() => statusCode.value === 404)

const { t } = useI18n()
useHead({ title: () => (isNotFound.value ? t('common.error.notFoundTitle') : t('common.error.genericTitle')) })

function goHome() {
    clearError({ redirect: '/' })
}
</script>
