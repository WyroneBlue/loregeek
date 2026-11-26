<template>
    <!-- A settings row: a link (chevron), a button, or static text with an
         optional trailing value. `tone="danger"` is for sign-out and delete. -->
    <component
        :is="tag"
        v-bind="linkAttrs"
        :class="[
            'flex min-h-16 w-full items-center gap-3 px-5 py-4 text-start',
            interactive && 'transition-colors duration-150 hover:bg-surface-hover focus-visible:bg-surface-hover',
        ]"
        @click="emit('click', $event)"
    >
        <slot name="leading" />
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span :class="['text-[1.0625rem] desktop:text-base', tone === 'danger' ? 'text-danger' : 'text-fg']">{{ title }}</span>
            <span v-if="meta" class="text-ui text-fg-muted desktop:text-sm">{{ meta }}</span>
        </span>
        <slot name="trailing">
            <span v-if="value" class="min-w-0 truncate text-ui text-fg-2" dir="auto">{{ value }}</span>
        </slot>
        <ChevronRight v-if="chevron" class="size-4.5 shrink-0 text-fg-muted rtl:-scale-x-100" aria-hidden="true" />
        <ExternalLink v-else-if="href" class="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
    </component>
</template>

<script setup lang="ts">
import { ChevronRight, ExternalLink } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
    title: string
    meta?: string
    value?: string
    to?: RouteLocationRaw
    /** External link (opens in a new tab). */
    href?: string
    /** Render as a button (emits click). */
    button?: boolean
    tone?: 'default' | 'danger'
}>(), { meta: undefined, value: undefined, to: undefined, href: undefined, tone: 'default' })

const emit = defineEmits<{ click: [event: MouseEvent] }>()

const tag = computed(() => {
    if (props.to) return NuxtLink
    if (props.href) return 'a'
    if (props.button) return 'button'
    return 'div'
})
const interactive = computed(() => !!(props.to || props.href || props.button))
const chevron = computed(() => !!props.to)
const linkAttrs = computed(() => {
    if (props.to) return { to: props.to }
    if (props.href) return { href: props.href, target: '_blank', rel: 'noopener noreferrer' }
    if (props.button) return { type: 'button' }
    return {}
})
</script>
