<template>
    <!-- Entry point to the share sheet: a labelled button plus the sheet.
         Used for a finished phase, an earned badge, the finished journey and
         the profile. Secondary by default: the screen's primary stays put. -->
    <UiButton
        :variant="variant"
        :block="block"
        :size="size"
        :icon="Share2"
        data-testid="share-open"
        v-bind="$attrs"
        @click="open = true"
    >
        <slot>{{ $t('share.open') }}</slot>
    </UiButton>
    <ShareCard v-model:open="open" :milestone="milestone" />
</template>

<script setup lang="ts">
import { Share2 } from 'lucide-vue-next'
import type { ShareMilestone } from '~/composables/useShareMilestones'

withDefaults(defineProps<{
    milestone: ShareMilestone
    variant?: 'primary' | 'secondary' | 'ghost'
    size?: 'md' | 'sm'
    block?: boolean
}>(), { variant: 'secondary', size: 'md', block: false })

defineOptions({ inheritAttrs: false })

const open = ref(false)
</script>
