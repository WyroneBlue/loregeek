<template>
    <!-- "Doorgaan met …" row (48px, surface-2, border). A link when `to` is set. -->
    <component
        :is="to ? NuxtLink : 'button'"
        :to="to"
        :type="to ? undefined : 'button'"
        :disabled="to ? undefined : loading"
        :aria-busy="loading ? 'true' : undefined"
        class="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-control border border-border bg-surface-2 px-4 text-ui font-semibold text-fg transition-colors duration-150 hover:bg-surface-hover active:bg-surface disabled:pointer-events-none disabled:opacity-60"
    >
        <LoaderCircle v-if="loading" class="size-5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <AuthProviderIcon v-else-if="provider" :provider="provider" class="size-5 shrink-0" />
        <component :is="icon" v-else-if="icon" class="size-5 shrink-0" aria-hidden="true" />
        <span>{{ label }}</span>
    </component>
</template>

<script setup lang="ts">
import { LoaderCircle } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'
import type { OAuthProvider } from '~/composables/useAuth'

withDefaults(defineProps<{
    label: string
    provider?: OAuthProvider
    icon?: Component
    to?: RouteLocationRaw
    loading?: boolean
}>(), { provider: undefined, icon: undefined, to: undefined })
</script>
