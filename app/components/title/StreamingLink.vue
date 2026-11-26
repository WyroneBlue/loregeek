<template>
    <a
        v-if="url"
        :href="url"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex min-h-11 items-center gap-1.5 rounded-control-inner text-ui font-semibold text-accent hover:text-accent-hover"
        data-testid="streaming-link"
    >
        <SquareArrowOutUpRight class="size-4.5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
        {{ $t('titlePage.links.watchOn', { platform }) }}
        <span class="sr-only">{{ $t('titlePage.links.newWindow') }}</span>
    </a>
</template>

<script setup lang="ts">
import { SquareArrowOutUpRight } from 'lucide-vue-next'

const props = defineProps<{
    platform: string
}>()

const url = computed(() => streamingUrl(props.platform))
</script>
